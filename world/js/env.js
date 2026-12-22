// Sky, wet ground, river, rain, planar mirror and fireworks.
import * as THREE from 'three';
import { G, LM, canvas, texture, SCAN_UNI, SCAN_GLSL, rng } from './kit.js';

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*ns(p); p = p*2.03+17.; a *= .5; } return s; }
`;
const LMFN = `vec3 lightAt(vec2 p){ return texture2D(uLM, clamp((p - vec2(${LM.x0}., ${LM.z0}.)) / vec2(${LM.w}., ${LM.d}.), 0., 1.)).rgb * uLamp; }`;
const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

export const FOG = new THREE.Color('#142630');
export const FOG_D = 0.0068;

// ---------------------------------------------------------------- sky
export function makeSky() {
  const u = { uTime: G.uTime, uClear: { value: 0 }, uAurora: { value: 0 }, uFog: { value: FOG } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vD; uniform float uTime, uClear, uAurora; uniform vec3 uFog; ${NOISE}
    void main(){
      vec3 d = normalize(vD); float y = max(d.y, 0.);
      vec3 col = mix(vec3(.017,.052,.075), vec3(.004,.011,.026), smoothstep(0., .6, y));
      vec2 p = d.xz / (y + .16);
      float cl = fbm(p * 1.1 + uTime * .012), cl2 = fbm(p * 2.6 - uTime * .02 + cl);
      float cover = smoothstep(mix(.28,.62,uClear), mix(.8,.95,uClear), cl * .7 + cl2 * .4);
      // stars and moon wait behind the cloud
      vec2 sp = d.xz / (1. + y) * 90.; vec2 id = floor(sp); float r = h21(id);
      float star = step(.965, r) * smoothstep(.22, .0, length(fract(sp) - .5 - (vec2(h21(id+3.), h21(id+7.)) - .5) * .5));
      col += star * uClear * (.6 + .5 * sin(uTime * 2. + r * 400.)) * smoothstep(.03,.2,y) * 1.3;
      vec3 md = normalize(vec3(.45,.42,-.78)); float mo = dot(d, md);
      float disc = smoothstep(.9986, .9989, mo);
      col += (disc * (.55 + .5 * fbm(d.xy * 60.)) * vec3(1.,.95,.82) + pow(max(mo,0.), 120.) * vec3(.12,.14,.16)) * (.12 + uClear * .85);
      vec3 cc = mix(vec3(.026,.058,.074), vec3(.19,.098,.045), exp(-y * 5.) * .75) * (.55 + cl2 * .9);
      col = mix(col, cc, cover * mix(1., .55, uClear));
      // city glow on the horizon
      col = mix(col, uFog + vec3(.055,.026,.008), exp(-y * 9.));
      if (uAurora > .01) {
        vec2 q = vec2(abs(atan(d.x * .36 + d.z * .93, d.z * .36 - d.x * .93)) * 3.2, y);
        float w = fbm(vec2(q.x * 1.2 + uTime * .05, uTime * .07));
        float band = 0.;
        for (int i = 0; i < 3; i++) { float fi = float(i); float b = .16 + fi * .13 + (w - .5) * .3 + .04 * sin(q.x * 3. + uTime * .3 + fi * 2.);
          float t = y - b; band += smoothstep(0., .02, t) * exp(-t * (6. + fi * 2.)) * (.5 + .7 * ns(vec2(q.x * 14. + fi * 9., uTime * .5))); }
        col += band * mix(vec3(.05,.85,.38), vec3(.5,.12,.5), smoothstep(.2,.75,y)) * uAurora * .75;
      }
      gl_FragColor = vec4(col, 1.); ${TAIL}
    }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), m);
  s.renderOrder = -10; s.frustumCulled = false; s.userData.u = u;
  return s;
}

// ---------------------------------------------------------------- mirror
export class Mirror {
  constructor(scale) {
    this.scale = scale; this.enabled = scale > 0;
    this.rt = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cam = new THREE.PerspectiveCamera(); this.hide = [];
    this.uniforms = { tRef: { value: this.rt.texture }, uRefM: { value: new THREE.Matrix4() }, uRefOn: { value: this.enabled ? 1 : 0 } };
  }
  setScale(s) { this.scale = s; this.enabled = s > 0; this.uniforms.uRefOn.value = this.enabled ? 1 : 0; this.size(this.w, this.h); }
  size(w, h) { this.w = w; this.h = h; if (this.enabled) this.rt.setSize(Math.max(64, w * this.scale | 0), Math.max(64, h * this.scale | 0)); }
  render(r, scene, cam) {
    if (!this.enabled) return;
    const c = this.cam;
    c.position.set(cam.position.x, -cam.position.y, cam.position.z);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); dir.y *= -1;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); up.y *= -1;
    c.up.copy(up); c.lookAt(dir.add(c.position)); c.updateMatrixWorld();
    c.projectionMatrix.copy(cam.projectionMatrix);
    this.uniforms.uRefM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // oblique near plane at y = 0 so nothing below ground leaks in
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.01).applyMatrix4(c.matrixWorldInverse);
    const v = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), p = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(v.x) + p[8]) / p[0], (Math.sign(v.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    v.multiplyScalar(2 / v.dot(q)); p[2] = v.x; p[6] = v.y; p[10] = v.z + 1; p[14] = v.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const vis = this.hide.map((o) => o.visible); this.hide.forEach((o) => (o.visible = false));
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(null);
    this.hide.forEach((o, i) => (o.visible = vis[i]));
  }
}

// ---------------------------------------------------------------- ground
// Mask channels: R paving slabs, G paint, B cobbles. Black is asphalt.
function groundMask() {
  const S = 14, W = LM.w * S, H = LM.d * S;
  return canvas(W, H, (g) => {
    const R = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect((x0 - LM.x0) * S, (z0 - LM.z0) * S, (x1 - x0) * S, (z1 - z0) * S); };
    R(-75, -55, 75, 45, '#ff0000');
    R(-23, -26, 23, 5, '#0000ff');                       // the square
    R(-75, 8, 75, 16, '#000');                           // road
    const P = '#00ff00';
    for (let x = -74; x < 74; x += 4.5) if (x < -21 || x > -9) R(x, 11.93, x + 2.4, 12.07, P);
    R(-75, 8.3, -21, 8.42, P); R(-7, 8.3, 75, 8.42, P); R(-75, 15.58, -21, 15.7, P); R(-7, 15.58, 75, 15.7, P);
    for (let z = 8.5; z < 15.6; z += 1.15) R(-16, z, -12, z + 0.6, P);   // zebra
    R(-18, 8.4, -17.6, 11.9, P); R(-10.4, 12.1, -10, 15.6, P);
    g.save(); g.fillStyle = P; g.font = `700 ${1.5 * S}px "Arial Narrow", sans-serif`; g.textAlign = 'center';
    g.translate((-26 - LM.x0) * S, (10.1 - LM.z0) * S); g.rotate(-Math.PI / 2); g.scale(1, 2.2); g.fillText('SLOW', 0, 0); g.restore();
    g.strokeStyle = '#ff0000'; g.lineWidth = 0.35 * S;   // rings around the statue
    for (const r of [5.5, 9]) { g.beginPath(); g.arc((0 - LM.x0) * S, (-12 - LM.z0) * S, r * S, 0, 7); g.stroke(); }
    R(-9, -25.9, 9, -20, '#ff0000');
  });
}
export function makeGround(mirror, high) {
  const t = texture(groundMask(), { data: true, aniso: 8 }); t.flipY = false;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...mirror.uniforms, uTime: G.uTime, uWet: G.uWet, uLM: G.uLM, uLamp: G.uLamp, uScanPos: G.uScanPos, uScanR: G.uScanR, tMask: { value: t }, uFog: { value: FOG } },
    defines: high ? { HIGH: 1 } : {},
    vertexShader: `varying vec3 vWP; varying vec4 vR; uniform mat4 uRefM;
      void main(){ vec4 w = modelMatrix * vec4(position,1.); vWP = w.xyz; vR = uRefM * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vWP; varying vec4 vR;
      uniform sampler2D tMask, tRef, uLM; uniform float uTime, uWet, uRefOn; uniform vec3 uLamp, uFog; ${SCAN_UNI}
      ${NOISE} ${LMFN}
      vec2 ripple(vec2 p, float s){ vec2 id = floor(p), f = fract(p) - .5; float r = h21(id + s); vec2 c = (vec2(r, h21(id + s + 9.)) - .5) * .5;
        float t = fract(uTime * (.9 + r * .5) + r * 7.); vec2 d = f - c; float l = length(d);
        float w = sin((l - t * .42) * 60.) * smoothstep(.07, .0, abs(l - t * .42)) * (1. - t); return d / (l + .001) * w; }
      void main(){
        vec2 p = vWP.xz; vec3 k = texture2D(tMask, (p - vec2(${LM.x0}., ${LM.z0}.)) / vec2(${LM.w}., ${LM.d}.)).rgb;
        float dist = distance(cameraPosition, vWP);
        float n = ns(p * 5.), n2 = fbm(p * .33), g = ns(p * 38.);
        vec3 col = vec3(.052,.056,.062) * (.7 + .6 * g) * (.8 + .4 * n2);
        // slabs and setts, with joints fading out before they alias
        float fade = 1. - smoothstep(18., 55., dist);
        vec2 sl = p / vec2(1.3, .9); sl.x += .5 * mod(floor(sl.y), 2.); vec2 sf = abs(fract(sl) - .5);
        float sj = smoothstep(.485, .47, sf.x) * smoothstep(.485, .465, sf.y); float st = h21(floor(sl));
        vec3 slab = vec3(.15,.142,.13) * (.72 + .4 * st + .22 * n) * mix(1., .45 + .55 * sj, fade);
        vec2 cb = p / vec2(.34, .22); cb.x += .5 * mod(floor(cb.y), 2.); vec2 cf = abs(fract(cb) - .5);
        float cj = smoothstep(.5, .36, cf.x) * smoothstep(.5, .32, cf.y); float ct = h21(floor(cb));
        vec3 cob = vec3(.125,.118,.112) * (.6 + .65 * mix(.5, ct, fade)) * mix(.78, .3 + .85 * cj, fade);
        col = mix(col, slab, k.r); col = mix(col, cob, k.b); col = mix(col, vec3(.62,.6,.5) * (.55 + .5 * n), k.g * .85);
        float pud = smoothstep(.5, .66, n2 + .16 * n) * uWet;
        float damp_ = mix(.35, 1., uWet);
        col *= mix(1., .62, damp_ * .8);
        vec3 L = vec3(.05,.09,.12) * 1.9 + lightAt(p) * 2.3;
        vec3 V = normalize(cameraPosition - vWP);
        vec2 nn = (vec2(ns(p * 9.), ns(p * 9. + 40.)) - .5) * .05 * (1. - pud) + (vec2(g, ns(p * 38. + 11.)) - .5) * .022 * (1. - pud * .95) * (1. - smoothstep(5., 20., dist));
        if (dist < 26.) nn += (ripple(p * 1.6, 0.) + ripple(p * 2.3 + 5., 3.)) * .035 * uWet * (1. - dist / 26.) * (.25 + pud);
        float fr = .055 + .945 * pow(1. - clamp(V.y, 0., 1.), 4.);
        fr *= mix(.42 * damp_ * mix(1., .45 + .55 * cj, k.b * fade), 1., pud);
        vec3 ref = vec3(.02,.04,.05);
        if (uRefOn > .5) {
          vec2 uv = vR.xy / vR.w + nn * vec2(1., 1.6);
          float sp = (1. - pud) * .02;
          ref = texture2D(tRef, uv).rgb * .4;
          #ifdef HIGH
            ref += texture2D(tRef, uv + vec2(0., sp)).rgb * .2 + texture2D(tRef, uv - vec2(0., sp)).rgb * .2;
            ref += texture2D(tRef, uv + vec2(sp * .3, sp * 2.2)).rgb * .1 + texture2D(tRef, uv - vec2(sp * .3, sp * 2.2)).rgb * .1;
          #else
            ref += texture2D(tRef, uv + vec2(0., sp * 1.4)).rgb * .3 + texture2D(tRef, uv - vec2(0., sp * 1.4)).rgb * .3;
          #endif
          ref = min(ref, vec3(3.));
        } else ref += lightAt(p - V.xz / (V.y + .25) * 2.5) * 1.1;
        vec3 o = col * L + ref * fr * 1.15;
        ${SCAN_GLSL}
        o += scanCol * 1.2;
        o = mix(uFog, o, exp(-pow(dist * ${FOG_D}, 2.)));
        gl_FragColor = vec4(o, 1.); ${TAIL}
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(320, 140), m);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, 0, -40);   // north bank ends at z = 30
  return mesh;
}

export function makeWater(mirror) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...mirror.uniforms, uTime: G.uTime, uFog: { value: FOG }, uWet: G.uWet },
    vertexShader: `varying vec3 vWP; varying vec4 vR; uniform mat4 uRefM;
      void main(){ vec4 w = modelMatrix * vec4(position,1.); vWP = w.xyz; vR = uRefM * vec4(w.x, 0., w.z, 1.); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vWP; varying vec4 vR; uniform sampler2D tRef; uniform float uTime, uRefOn, uWet; uniform vec3 uFog; ${NOISE}
      void main(){
        vec2 p = vWP.xz; float dist = distance(cameraPosition, vWP); float t = uTime;
        vec2 q = p * vec2(.22, .55);
        float a = fbm(q + vec2(t * .16, t * .1)), b = fbm(q * 1.7 - vec2(t * .2, -t * .13) + 9.);
        vec2 nn = vec2(a - .47, b - .47);
        vec3 V = normalize(cameraPosition - vWP);
        float fr = .06 + .94 * pow(1. - clamp(V.y, 0., 1.), 3.2);
        vec3 ref = vec3(.02,.045,.055);
        if (uRefOn > .5) { vec2 uv = vR.xy / vR.w + nn * vec2(.05, .2);
          ref = (texture2D(tRef, uv).rgb * .5 + texture2D(tRef, uv + vec2(0.,.03)).rgb * .25 + texture2D(tRef, uv - vec2(0.,.03)).rgb * .25); ref = min(ref, vec3(3.)); }
        vec3 o = vec3(.004,.016,.02) + ref * fr * .95 + pow(max(a * b * 2.4 - .62, 0.), 2.) * .1;
        o = mix(uFog, o, exp(-pow(dist * ${FOG_D * 0.85}, 2.)));
        gl_FragColor = vec4(o, 1.); ${TAIL}
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(700, 78), m);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, -1.8, 69);
  return mesh;
}

// ---------------------------------------------------------------- rain: streaks brighten where the light map is bright
export function makeRain(count) {
  const r = rng(5), n = count, base = new Float32Array(n * 12), corner = new Float32Array(n * 8), idx = [];
  for (let i = 0; i < n; i++) {
    const x = r() * 36, y = r() * 18, z = r() * 36;
    for (let j = 0; j < 4; j++) { base.set([x, y, z], (i * 4 + j) * 3); corner.set([j % 2 ? 1 : -1, j > 1 ? 1 : 0], (i * 4 + j) * 2); }
    const a = i * 4; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('corner', new THREE.BufferAttribute(corner, 2)); g.setIndex(idx);
  const u = { uTime: G.uTime, uAmt: { value: 1 }, uLM: G.uLM, uLamp: G.uLamp };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 corner; uniform float uTime; uniform sampler2D uLM; uniform vec3 uLamp; varying vec3 vC; varying float vA; ${LMFN}
      void main(){ vec3 B = vec3(36.,18.,36.); vec3 c = cameraPosition;
        vec3 p = position + vec3(2.2, -17., .8) * uTime; vec3 o = vec3(c.x - 18., max(c.y - 9., 0.), c.z - 18.);
        p = o + mod(p - o, B);
        vC = vec3(.09,.13,.16) + lightAt(p.xz) * (1. - smoothstep(4., 11., p.y)) * .8;
        vA = corner.y; vec3 dir = normalize(vec3(2.2,-17.,.8)); vec3 side = normalize(cross(dir, p - c));
        float d = distance(p, c); p += side * corner.x * (.0025 + d * .0005) + dir * corner.y * .55;
        vC *= smoothstep(1.2, 3., d) * step(.02, p.y); float ax = abs(p.x) - 35.5; if (abs(ax) < 5.6 && p.z < 4.6 && p.y < 4.3) vC *= 0.; // dry indoors
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform float uAmt; varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC * uAmt * (.35 + .65 * vA) * 1.3, 1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.u = u; mesh.renderOrder = 20;
  return mesh;
}

// ---------------------------------------------------------------- soft additive glows
let glowTex;
export const glow = () => glowTex || (glowTex = texture(canvas(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, v] of [[0, 255], [.1, 130], [.25, 58], [.5, 18], [.75, 4], [1, 0]]) r.addColorStop(o, `rgb(${v},${v},${v})`);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
}), { data: true }));
export function makeHalos(list) { // [{x,y,z,c,s}]
  const g = new THREE.BufferGeometry(), c = new THREE.Color();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((l) => [l.x, l.y, l.z]), 3));
  g.setAttribute('col', new THREE.Float32BufferAttribute(list.flatMap((l) => { c.set(l.c); return [c.r, c.g, c.b]; }), 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(list.map((l) => l.s), 1));
  const u = { uT: { value: glow() }, uH: { value: 800 }, uLamp: G.uLamp };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 col; attribute float size; varying vec3 vC; uniform float uH; uniform vec3 uLamp; void main(){ vec4 v = modelViewMatrix * vec4(position,1.);
      vC = col * uLamp * exp(-pow(length(v.xyz) * ${FOG_D * 0.8}, 2.)); gl_PointSize = min(size * uH / max(-v.z, .1), 420.); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform sampler2D uT; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(uT, gl_PointCoord).r, 1.); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.userData.u = u; p.renderOrder = 10;
  return p;
}

// ---------------------------------------------------------------- fireworks
export class Fireworks {
  constructor() {
    this.N = 2400; this.i = 0;
    const g = this.g = new THREE.BufferGeometry(), a = (n, s) => { const b = new THREE.BufferAttribute(new Float32Array(this.N * s), s); g.setAttribute(n, b); return b; };
    this.pos = a('position', 3); this.vel = a('vel', 3); this.col = a('col', 3); this.t0 = a('t0', 1); this.t0.array.fill(-99);
    this.u = { uTime: G.uTime, uH: { value: 800 }, uT: { value: glow() } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 vel, col; attribute float t0; uniform float uTime, uH; varying vec3 vC; void main(){ float t = uTime - t0; float l = clamp(t / 2.6, 0., 1.);
        vec3 p = position + vel * (1. - exp(-t * 1.7)) / 1.7 + vec3(0., -1.6, 0.) * t * t; vec4 v = modelViewMatrix * vec4(p, 1.);
        vC = col * pow(1. - l, 1.6) * (1. + step(.55, l) * .8 * sin(uTime * 40. + position.x + vel.y * 9.)) * step(0., t);
        gl_PointSize = l >= 1. ? 0. : (1.5 * uH / max(-v.z, 1.)); gl_Position = l >= 1. ? vec4(9.,9.,9.,1.) : projectionMatrix * v; }`,
      fragmentShader: `uniform sampler2D uT; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(uT, gl_PointCoord).r * 2.2, 1.); }` }));
    this.mesh.frustumCulled = false;
  }
  burst(x, y, z, hex, n = 150, power = 20) {
    const c = new THREE.Color(hex);
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % this.N, u = Math.random() * 2 - 1, th = Math.random() * 6.283, s = Math.sqrt(1 - u * u), p = power * (.75 + Math.random() * .3);
      this.pos.setXYZ(i, x, y, z); this.vel.setXYZ(i, s * Math.cos(th) * p, u * p, s * Math.sin(th) * p);
      const w = Math.random() < .15 ? 1 : 0; this.col.setXYZ(i, w || c.r, w || c.g, w || c.b); this.t0.setX(i, G.uTime.value);
    }
    for (const b of [this.pos, this.vel, this.col, this.t0]) b.needsUpdate = true;
  }
}
