// The visitor: a small person in a yellow raincoat.
import * as THREE from 'three';
import { Batch, lit, damp, clamp, hdr } from './kit.js';

export class Player {
  constructor(scene) {
    const mats = { plain: lit(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#16110a' })), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    const Y = '#f2b61c', Yd = '#c98c10', D = '#1c2529';
    const part = (parent, x, y, z, fn) => { const g = new THREE.Group(); g.position.set(x, y, z); const q = new Batch(mats); fn(q); q.build(g); parent.add(g); return g; };
    this.g = new THREE.Group(); scene.add(this.g);
    this.body = part(this.g, 0, 0.62, 0, (q) => {
      q.cyl('plain', 0, 0, 0, 0.36, 0.2, 0.78, Y, 14); q.cyl('plain', 0, -0.02, 0, 0.375, 0.36, 0.07, Yd, 14);
      q.ball('plain', 0, 0.76, 0, 0.215, Y, 1.05, 0.6, 0.9, 12);
      q.box('plain', 0, 0.02, 0.29, 0.035, 0.7, 0.03, Yd, 0, -0.2); for (let i = 0; i < 3; i++) q.ball('plain', 0.055, 0.2 + i * 0.18, 0.3 - i * 0.045, 0.02, D);
      q.box('plain', 0, 0.2, -0.32, 0.38, 0.5, 0.2, '#28444a', 0, 0.12); q.box('plain', 0, 0.23, -0.44, 0.28, 0.24, 0.06, '#1d3238', 0, 0.12); q.box('glow', 0, 0.52, -0.425, 0.24, 0.03, 0.02, hdr('#ff7a1c', 2.2)); q.cyl('plain', 0.14, 0.66, -0.3, 0.012, 0.008, 0.45, '#111', 5); q.ball('glow', 0.14, 1.12, -0.3, 0.025, hdr('#ff3a1c', 4));
    });
    this.head = part(this.body, 0, 0.98, 0, (q) => {
      q.ball('plain', 0, 0.03, -0.02, 0.235, Y, 1, 1.05, 1, 16); q.geo('plain', new THREE.ConeGeometry(0.13, 0.22, 10), Y, 0, 0.2, -0.14, -0.9);
      q.ball('plain', 0, 0, 0.085, 0.175, '#0d1214', 1, 1.05, 0.95, 14); q.ball('plain', 0, -0.02, 0.12, 0.145, '#c99572', 1, 1, 0.95, 12); for (const s of [-1, 1]) q.ball('plain', s * 0.052, 0.01, 0.25, 0.02, '#141010'); q.ball('plain', 0, -0.035, 0.262, 0.022, '#b57a5a');
    });
    const arm = (s) => part(this.body, s * 0.23, 0.66, 0, (q) => { q.geo('plain', new THREE.CapsuleGeometry(0.075, 0.36, 4, 8), Y, s * 0.05, -0.2, 0, 0, 0, s * 0.16); q.ball('plain', s * 0.09, -0.46, 0, 0.065, '#c99572'); });
    const leg = (s) => part(this.g, s * 0.12, 0.66, 0, (q) => { q.cyl('plain', 0, -0.5, 0, 0.075, 0.085, 0.5, D, 8); q.cyl('plain', 0, -0.62, 0, 0.09, 0.095, 0.3, '#1f6a58', 9); q.box('plain', 0, -0.66, 0.05, 0.17, 0.11, 0.32, '#1f6a58'); });
    this.arms = [arm(-1), arm(1)]; this.legs = [leg(-1), leg(1)];
    this.cone = part(this.head, 0, 0.2, -0.02, (q) => { q.box('plain', 0, 0, 0, 0.36, 0.04, 0.36, '#d8480c'); q.cyl('plain', 0, 0.04, 0, 0.14, 0.03, 0.5, '#f0560f', 12); q.cyl('plain', 0, 0.18, 0, 0.11, 0.075, 0.15, '#f2efe6', 12); }); this.cone.visible = false;
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor = vec4(0.,0.,0., .6 * smoothstep(.5, .1, length(u))); }' })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.025; this.g.add(sh); this.shadow = sh;
    this.pos = this.g.position; this.vel = new THREE.Vector3(); this.face = 0; this.ph = 0; this.vy = 0; this.step = null;
  }
  jump() { if (this.pos.y <= 0) { this.vy = 5; } }
  update(dt, t, mx, mz, run, W) {
    const m = Math.hypot(mx, mz), sp = (run ? 7.6 : 4.3) * Math.min(1, m), k = m > 0.05 ? 1 / m : 0;
    this.vel.x = damp(this.vel.x, mx * k * sp, 11, dt); this.vel.z = damp(this.vel.z, mz * k * sp, 11, dt);
    const p = this.pos, n = Math.max(1, Math.ceil(dt * 60));
    for (let i = 0; i < n; i++) { p.x += this.vel.x * dt / n; p.z += this.vel.z * dt / n; this.collide(W); }
    this.vy -= 14 * dt; p.y = Math.max(0, p.y + this.vy * dt); if (p.y === 0) this.vy = Math.max(0, this.vy);
    const v = Math.hypot(this.vel.x, this.vel.z);
    if (v > 0.3) { const a = Math.atan2(this.vel.x, this.vel.z); let d = a - this.face; d = Math.atan2(Math.sin(d), Math.cos(d)); this.face += d * (1 - Math.exp(-12 * dt)); }
    this.g.rotation.y = this.face;
    const old = Math.sin(this.ph); this.ph += v * dt * 2.15; const s = Math.sin(this.ph), amp = clamp(v / 4.5, 0, 1.25);
    if (this.step && v > 0.6 && p.y === 0 && Math.sign(old) !== Math.sign(s)) this.step(run);
    const air = p.y > 0 ? 0.6 : 0;
    this.legs[0].rotation.x = s * 0.72 * amp - air; this.legs[1].rotation.x = -s * 0.72 * amp + air;
    this.arms[0].rotation.x = -s * 0.6 * amp - air; this.arms[1].rotation.x = s * 0.6 * amp - air;
    this.body.position.y = 0.62 + Math.abs(Math.cos(this.ph)) * 0.055 * amp + Math.sin(t * 2) * 0.006; this.body.rotation.x = amp * 0.11; this.body.rotation.z = s * 0.03 * amp;
    this.head.rotation.y = v < 0.3 ? Math.sin(t * 0.6) * 0.35 : 0; this.shadow.position.y = 0.025 - p.y;
  }
  collide(W) {
    const p = this.pos, r = 0.38;
    p.x = clamp(p.x, -60.8, 58.2); p.z = clamp(p.z, -26.5, 29);
    for (const b of W.boxes) {
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else { const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], i = o.indexOf(Math.min(...o)); if (i === 0) p.x = b.x0 - r; else if (i === 1) p.x = b.x1 + r; else if (i === 2) p.z = b.z0 - r; else p.z = b.z1 + r; }
    }
    for (const c of W.circles) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } }
  }
}
