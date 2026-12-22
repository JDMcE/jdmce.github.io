// Shared rendering kit: global uniforms, baked light map, geometry batching, canvas textures.
import * as THREE from 'three';

export const G = {            // uniforms shared by every material in the scene
  uTime: { value: 0 },
  uWet: { value: 1 },         // 1 raining, 0 dry
  uLamp: { value: new THREE.Color(1, 1, 1) },
  uLM: { value: null },
  uScanPos: { value: new THREE.Vector3() },
  uScanR: { value: -1 },
};
export const LM = { x0: -75, z0: -55, w: 150, d: 100 };

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); if (draw) draw(g, w, h);
  return c;
}
export function texture(c, o = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = o.aniso || 4;
  if (o.pixel) { t.magFilter = THREE.NearestFilter; }
  return t;
}

// Every street lamp, sign and screen is baked into one top-down light map, so hundreds of
// "lights" cost a single texture read. Walls sample it just in front of themselves.
export function bakeLights(lights) {
  const S = 6;
  const c = canvas(LM.w * S, LM.d * S, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      const x = (l.x - LM.x0) * S, y = (l.z - LM.z0) * S, r = l.r * S;
      const col = new THREE.Color(l.c), k = l.i || 1;
      const s = (a) => `rgba(${col.r * 255 | 0},${col.g * 255 | 0},${col.b * 255 | 0},${a * k})`;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, s(0.62)); gr.addColorStop(0.2, s(0.4)); gr.addColorStop(0.5, s(0.13)); gr.addColorStop(1, s(0));
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const t = texture(c, { data: true }); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  G.uLM.value = t;
}

const SCAN = `
  float sd = distance(vWP, uScanPos);
  float ring = uScanR > 0. ? smoothstep(uScanR - 7., uScanR, sd) * step(sd, uScanR) : 0.;
  vec3 gl = abs(fract(vWP * .5) - .5);
  float grid = smoothstep(.47, .495, max(max(gl.x, gl.y), gl.z));
  vec3 scanCol = vec3(1., .42, .08) * (ring * ring * .55 + ring * grid * 1.1) * exp(-uScanR * .012);
`;
export const SCAN_UNI = `uniform vec3 uScanPos; uniform float uScanR;`;
export const SCAN_GLSL = SCAN;

// Adds the light map and scan pulse to a stock Lambert material.
export function lit(mat, o = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLM: G.uLM, uLamp: G.uLamp, uScanPos: G.uScanPos, uScanR: G.uScanR });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vWP = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; uniform sampler2D uLM; uniform vec3 uLamp; ${SCAN_UNI}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec2 lmuv = (vWP.xz + vWN.xz * 1.6 - vec2(${LM.x0.toFixed(1)}, ${LM.z0.toFixed(1)})) / vec2(${LM.w.toFixed(1)}, ${LM.d.toFixed(1)});
        vec3 lm = texture2D(uLM, clamp(lmuv, 0., 1.)).rgb * uLamp;
        float lh = 1. - smoothstep(2.5, ${(o.reach || 15).toFixed(1)}, vWP.y);
        totalEmissiveRadiance += diffuseColor.rgb * lm * lh * ${(o.gain || 1.75).toFixed(2)} * (.75 + .25 * vWN.y);
        ${SCAN}
        totalEmissiveRadiance += scanCol;`);
  };
  return mat;
}

// Collects primitives per material and merges them, keeping the whole city to a few draw calls.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
export class Batch {
  constructor(mats) { this.mats = mats; this.sets = new Map(); }
  set(key) {
    let s = this.sets.get(key);
    if (!s) this.sets.set(key, s = { p: [], n: [], c: [], u: [] });
    return s;
  }
  geo(key, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Sc.set(sx, sy, sz));
    return this.geoM(key, geo, color, M);
  }
  geoM(key, geo, color, m) {
    const s = this.set(key), g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    const c = color && color.isColor ? color : new THREE.Color(color == null ? '#fff' : color);
    const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv ? g.attributes.uv.array : null;
    for (let i = 0; i < p.length; i++) { s.p.push(p[i]); s.n.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) { s.c.push(c.r, c.g, c.b); s.u.push(u ? u[i * 2] : 0, u ? u[i * 2 + 1] : 0); }
    return this;
  }
  // y is the underside, so things sit on whatever they are placed on
  box(key, x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0) { return this.geo(key, BOX, color, x, y + h / 2, z, rx, ry, rz, w, h, d); }
  cyl(key, x, y, z, r0, r1, h, color, seg = 10, rx = 0, rz = 0) { return this.geo(key, cylinder(r1, r0, seg), color, x, y + h / 2, z, rx, 0, rz, 1, h, 1); }
  ball(key, x, y, z, r, color, sx = 1, sy = 1, sz = 1, seg = 10) { return this.geo(key, sphere(seg), color, x, y, z, 0, 0, 0, r * sx, r * sy, r * sz); }
  beam(key, a, b, t, color) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new THREE.Vector3(t, L, t));
    return this.geoM(key, BOX, color, m);
  }
  quad(key, a, b, c, d, uv, color = '#fff') { // a b c d anticlockwise from bottom-left; uv [u0,v0,u1,v1]
    const s = this.set(key), A = new THREE.Vector3(...a), n = new THREE.Vector3(...b).sub(A).cross(new THREE.Vector3(...d).sub(A)).normalize();
    const col = new THREE.Color(color), [u0, v0, u1, v1] = uv || [0, 0, 1, 1];
    for (const [p, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]]) { s.p.push(...p); s.n.push(n.x, n.y, n.z); s.c.push(col.r, col.g, col.b); s.u.push(u, v); }
    return this;
  }
  build(parent) {
    const out = [];
    for (const [k, s] of this.sets) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2));
      const m = new THREE.Mesh(g, this.mats[k]); m.matrixAutoUpdate = true;
      parent.add(m); out.push(m);
    }
    return out;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export const cylinder = (rt, rb, seg) => memo(`c${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
export const sphere = (seg) => memo('s' + seg, () => new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7)));

export function hdr(hex, k) { return new THREE.Color(hex).multiplyScalar(k); }

export function sign(draw, w, h, px = 64, o = {}) { // glowing canvas panel
  const c = canvas(Math.round(w * px), Math.round(h * px), draw), t = texture(c, o);
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: !!o.alpha, side: o.side || THREE.FrontSide, depthWrite: !o.alpha });
  mat.color.setScalar(o.gain || 1.4);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.userData = { c, t, g: c.getContext('2d') };
  return m;
}
export const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
export const MONO = '"IBM Plex Mono", ui-monospace, monospace';
