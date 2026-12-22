// The city: tenements, square, quay, crane, bridges and everything in between.
// x runs east, z runs south, metres. The river starts at z = 30.
import * as THREE from 'three';
import { G, Batch, lit, rng, canvas, texture, sign, hdr, bakeLights, clamp, lerp, damp, ease, FONT, MONO } from './kit.js';
import { makeHalos, glow, FOG, FOG_D } from './env.js';

const SODIUM = '#ffae62', WARM = '#ffc27a';
const GLOWS = { SODIUM, WARM };

// ---------------------------------------------------------------- facade textures (8 windows x 4 floors)
function facade(stone, seed, modern) {
  const W = 1024, H = 576, cw = W / 8, ch = H / 4, r = rng(seed);
  const warm = ['#ffcf8a', '#ffb765', '#ffe0ad', '#f5a552', '#ffd9a0'];
  const cells = Array.from({ length: 32 }, () => ({ on: r() < (modern ? 0.3 : 0.36), c: r() < 0.1 ? '#8fc4e0' : warm[r() * 5 | 0], k: 0.55 + r() * 0.45, blind: r(), who: r() < 0.14, plant: r() < 0.3, cx: r() }));
  const paint = (glowOnly) => canvas(W, H, (g) => {
    g.fillStyle = glowOnly ? '#000' : stone; g.fillRect(0, 0, W, H);
    if (!glowOnly && !modern) for (let y = 0; y < H; y += 18) for (let x = (y / 18 % 2) * 22 - 22; x < W; x += 44) {
      g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,230,200'},${r() * 0.1})`; g.fillRect(x, y, 43, 17);
      g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, y + 17, 44, 1);
    }
    cells.forEach((c, i) => {
      const x = (i % 8) * cw, y = Math.floor(i / 8) * ch;
      const [wx, wy, ww, wh] = modern ? [x + 5, y + 14, cw - 10, ch - 30] : [x + 36, y + 30, cw - 72, ch - 56];
      if (!glowOnly) {
        if (!modern) {
          g.fillStyle = 'rgba(255,235,205,.2)'; g.fillRect(wx - 9, wy - 12, ww + 18, wh + 24);
          g.fillStyle = 'rgba(255,240,215,.22)'; g.fillRect(wx - 14, wy - 18, ww + 28, 8); g.fillRect(wx - 13, wy + wh + 6, ww + 26, 8);
          g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(wx - 13, wy + wh + 14, ww + 26, 4);
        }
        g.fillStyle = '#0b1116'; g.fillRect(wx, wy, ww, wh);
        const gr = g.createLinearGradient(wx, wy, wx + ww, wy + wh); gr.addColorStop(0, 'rgba(120,160,180,.28)'); gr.addColorStop(0.5, 'rgba(60,90,110,.05)'); g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
      }
      if (c.on) {
        g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip(); g.globalAlpha = c.k;
        const gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, c.c); gr.addColorStop(1, '#a85f28'); g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
        g.globalAlpha = 1; g.fillStyle = 'rgba(70,30,14,.75)';
        if (c.blind < 0.35) g.fillRect(wx, wy, ww, wh * c.blind);
        else if (c.blind < 0.75) { g.fillRect(wx, wy, ww * 0.2, wh); g.fillRect(wx + ww * 0.8, wy, ww * 0.2, wh); }
        g.fillStyle = '#1a0d08';
        if (c.who) { const px = wx + ww * (0.3 + c.cx * 0.4); g.beginPath(); g.arc(px, wy + wh * 0.62, 8, 0, 7); g.fill(); g.beginPath(); g.ellipse(px, wy + wh * 0.98, 17, wh * 0.28, 0, 0, 7); g.fill(); }
        else if (c.plant) { g.fillRect(wx + ww * 0.55, wy + wh - 12, 12, 12); for (let k = -2; k < 3; k++) { g.beginPath(); g.ellipse(wx + ww * 0.55 + 6 + k * 5, wy + wh - 19 + Math.abs(k) * 2, 3, 9, k * 0.4, 0, 7); g.fill(); } }
        g.restore();
      }
      g.fillStyle = glowOnly ? '#000' : modern ? '#1b242a' : '#d8d2c4';
      if (modern) { g.fillRect(wx + ww / 2 - 2, wy, 4, wh); } else { g.fillRect(wx, wy + wh / 2 - 2, ww, 5); g.fillRect(wx + ww / 2 - 1, wy, 3, wh / 2); if (!glowOnly) { g.strokeStyle = '#cfc8b8'; g.lineWidth = 4; g.strokeRect(wx, wy, ww, wh); } }
    });
  });
  const map = texture(paint(false), { repeat: true, aniso: 8 }), em = texture(paint(true), { repeat: true });
  return lit(new THREE.MeshLambertMaterial({ map, emissiveMap: em, emissive: new THREE.Color(1.15, 1.05, .95), vertexColors: true }));
}

const SHOPS = [
  ['THE CHIPPY', '#1d5c74', '#fff2cf', 'chips'], ['WHEESHT RECORDS', '#2a2322', '#ffb04a', 'records'], ['SLICE & ROLL', '#b8321f', '#fff4e0', 'cafe'], ['BLETHER BOOKS', '#1f4a3a', '#f3dfae', 'books'],
  ['THE DROOKIT DUG', '#5a1f1c', '#ffd27a', 'pub'], ['TAPS AFF LAUNDRETTE', '#d8cfb8', '#174a63', 'wash'], ['PAPER ROUND', '#d98a1c', '#20140a', 'news'], ['STAIRHEID STORES', '#3a4a52', '#f7f0df', 'shut'],
];
function shopfronts() {
  const cw = 256, H = 256, r = rng(9);
  const paint = (em) => canvas(cw * 8, H, (g) => {
    SHOPS.forEach(([name, bg, fg, kind], i) => {
      const x = i * cw; g.fillStyle = em ? '#000' : '#4c4038'; g.fillRect(x, 0, cw, H);
      g.fillStyle = em ? '#000' : bg; g.fillRect(x + 6, 10, cw - 12, H - 10);
      if (!em) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 6, 58, cw - 12, 6); }
      let fs = 34; g.font = `700 ${fs}px ${FONT}`; while (g.measureText(name).width > cw - 34) g.font = `700 ${--fs}px ${FONT}`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; g.globalAlpha = em ? 0.75 : 1; g.fillText(name, x + cw / 2, 35); g.globalAlpha = 1;
      const wy = 72, wh = 132, shut = kind === 'shut' || kind === 'news';
      const pane = (px, pw, ph, tall) => {
        if (shut) { if (!em) { g.fillStyle = '#6d7376'; g.fillRect(px, wy, pw, ph); for (let y = wy; y < wy + ph; y += 7) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(px, y, pw, 2); } if (!tall) { g.fillStyle = 'rgba(255,140,40,.8)'; g.font = `700 30px ${FONT}`; g.fillText(kind === 'news' ? 'PURE CLOSED' : 'BACK IN 5', px + pw / 2, wy + 66); } } return; }
        const c = { chips: ['#fff3cf', '#e9a63d'], records: ['#ffb067', '#8a2f1c'], cafe: ['#ffe2b0', '#c9762e'], books: ['#ffd998', '#9a5f24'], pub: ['#ffb04e', '#7a2c12'], wash: ['#d6f2ee', '#5fa9ad'] }[kind];
        const gr = g.createLinearGradient(0, wy, 0, wy + ph); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); g.fillStyle = gr; g.fillRect(px, wy, pw, ph);
        g.fillStyle = 'rgba(40,16,8,.8)';
        if (tall) return;
        if (kind === 'books' || kind === 'records') for (let s = 0; s < 3; s++) { g.fillRect(px, wy + 34 + s * 36, pw, 3); for (let b = px + 4; b < px + pw - 6; b += 7) { g.fillStyle = `hsl(${r() * 50 + (r() < .3 ? 170 : 5)},55%,${18 + r() * 24}%)`; const bh = 14 + r() * 14; g.fillRect(b, wy + 34 + s * 36 - bh, 5, bh); } g.fillStyle = 'rgba(40,16,8,.8)'; }
        if (kind === 'wash') for (let s = 0; s < 3; s++) { g.fillStyle = '#eef4f2'; g.fillRect(px + 8 + s * 50, wy + 66, 44, 60); g.fillStyle = '#28444c'; g.beginPath(); g.arc(px + 30 + s * 50, wy + 98, 15, 0, 7); g.fill(); }
        if (kind === 'pub' || kind === 'cafe' || kind === 'chips') { for (let s = 0; s < 3; s++) { const q = px + 28 + s * 48; g.beginPath(); g.arc(q, wy + 78, 10, 0, 7); g.fill(); g.beginPath(); g.ellipse(q, wy + 126, 19, 40, 0, 0, 7); g.fill(); } g.fillRect(px, wy + 112, pw, 20); }
      };
      pane(x + 20, 150, wh); pane(x + 184, 52, 176, true);
      if (!em) { g.strokeStyle = 'rgba(20,12,8,.8)'; g.lineWidth = 5; g.strokeRect(x + 20, wy, 150, wh); g.strokeRect(x + 184, wy, 52, 180); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 20, wy + wh + 6, 150, 40); }
    });
  });
  return lit(new THREE.MeshLambertMaterial({ map: texture(paint(false), { aniso: 8 }), emissiveMap: texture(paint(true)), emissive: new THREE.Color(1.25, 1.15, 1), vertexColors: true }));
}

export function buildCity(scene, Q) {
  const mats = {
    plain: lit(new THREE.MeshLambertMaterial({ vertexColors: true })),
    tall: lit(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#0d1418' }), { reach: 48, gain: 1.5 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    red: facade('#8f4a37', 3), blonde: facade('#a78a63', 11), modern: facade('#3b4a52', 21, true), shop: shopfronts(),
  };
  const b = new Batch(mats), R = rng(77);
  const boxes = [], circles = [], lights = [], halos = [], cones = [];
  const solid = (x0, x1, z0, z1, h = 99) => boxes.push({ x0, x1, z0, z1, h });
  const post = (x, z, r) => circles.push({ x, z, r });
  const dyn = (fn, x = 0, y = 0, z = 0) => { const g = new THREE.Group(), q = new Batch(mats); fn(q); q.build(g); g.position.set(x, y, z); scene.add(g); return g; };
  const light = (x, z, r, c, i) => lights.push({ x, z, r, c, i });
  const halo = (x, y, z, s, c) => halos.push({ x, y, z, s, c });

  // ------------------------------------------------ buildings
  const TW = 25.6, TH = 14.4; // one facade tile in metres
  const face = (k, x0, z0, x1, z1, y0, y1, uo = 0, color) => { // wall from p0 to p1, seen with p0 on the left
    const L = Math.hypot(x1 - x0, z1 - z0);
    b.quad(k, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], [uo / 8, 0, uo / 8 + L / TW, (y1 - y0) / TH], color);
  };
  const STONE = { red: '#7a3f30', blonde: '#93795a', modern: '#2f3b42' };
  function block(x0, x1, z0, z1, floors, k, o = {}) {
    const y0 = o.y0 == null ? 4.2 : o.y0, y1 = y0 + floors * 3.6, st = STONE[k], sides = o.sides || 'snew', uo = o.uo || 0;
    if (sides.includes('s')) face(k, x0, z1, x1, z1, y0, y1, uo);
    if (sides.includes('n')) face(k, x1, z0, x0, z0, y0, y1, uo + 3);
    if (sides.includes('e')) face(k, x1, z1, x1, z0, y0, y1, uo + 5);
    if (sides.includes('w')) face(k, x0, z0, x0, z1, y0, y1, uo + 2);
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (y0 > 0 && !o.open) b.box('plain', cx, 0, cz, w, y0, d, st);
    if (k !== 'modern') {
      b.box('plain', cx, y1, cz, w + 0.9, 0.4, d + 0.9, st); b.box('plain', cx, y1 + 0.4, cz, w + 0.4, 0.5, d + 0.4, st);
      b.box('plain', cx, y0 - 0.25, cz, w + 0.5, 0.3, d + 0.5, st);
      b.box('plain', cx, y1 + 0.9, cz, w - 1.6, 1.1, d - 1.6, '#2a3238');
      for (let x = x0 + 3.2; x < x1 - 1; x += 9.6) { // chimney stacks
        b.box('plain', x, y1 + 0.8, z1 - 2.6, 2.6, 2.4, 0.9, st);
        for (let j = -1; j < 2; j++) b.cyl('plain', x + j * 0.75, y1 + 3.2, z1 - 2.6, 0.2, 0.16, 0.7, '#a8653f', 6);
      }
    } else b.box('plain', cx, y1, cz, w, 0.3, d, '#1b2328');
    if (o.bays) for (let x = x0 + 1.6 + 3.2 * (o.bay0 || 1); x < x1 - 2; x += 9.6) { // bay windows
      const n = 1.5, dp = 1.1;
      face(k, x - n, z1 + 0.02, x - n * 0.62, z1 + dp, y0, y1, uo + 0.25); face(k, x - n * 0.62, z1 + dp, x + n * 0.62, z1 + dp, y0, y1, uo + Math.round((x - x0) / 3.2) + 0.21); face(k, x + n * 0.62, z1 + dp, x + n, z1 + 0.02, y0, y1, uo + 4.25);
      b.box('plain', x, y1, z1 + 0.4, 3.2, 0.5, 1.8, st); b.box('plain', x, y0 - 0.3, z1 + 0.4, 3.2, 0.35, 1.7, st);
    }
  }
  function shops(x0, x1, z, first) {
    const n = Math.round((x1 - x0) / 4.3), w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const s = (first + i) % 8, x = x0 + i * w;
      b.quad('shop', [x, 0, z + 0.04], [x + w, 0, z + 0.04], [x + w, 3.95, z + 0.04], [x, 3.95, z + 0.04], [s / 8, 0, (s + 1) / 8, 1]);
      if (s !== 6 && s !== 7) light(x + w / 2, z + 1.6, 5.5, s === 5 ? '#9fe0dc' : WARM, 0.55);
    }
  }

  // main terrace, west: tenement flats over shops and the open workshop
  block(-58.2, -23, -24, 4, 4, 'red', { sides: 'se', bays: true, open: true, bay0: 1 });
  b.box('plain', -49.6, 0, -10, 17.2, 4.2, 28, STONE.red); b.box('plain', -26.5, 0, -10, 7, 4.2, 28, STONE.red); b.box('plain', -35.5, 0, -15, 11, 4.2, 18, STONE.red);
  shops(-58, -41, 4, 0); shops(-30, -23, 4, 4);
  solid(-58.2, -41, -24, 4, 20); solid(-30, -23, -24, 4, 20); solid(-41, -30, -24, -5.8, 20);
  // main terrace, east: the arcade underneath
  block(23, 58.2, -24, 4, 4, 'blonde', { sides: 'sw', bays: true, open: true, uo: 3, bay0: 1 });
  b.box('plain', 26.5, 0, -10, 7, 4.2, 28, STONE.blonde); b.box('plain', 49.6, 0, -10, 17.2, 4.2, 28, STONE.blonde); b.box('plain', 35.5, 0, -15, 11, 4.2, 18, STONE.blonde);
  shops(23, 30, 4, 2); shops(41, 58, 4, 5);
  solid(23, 30, -24, 4, 20); solid(41, 58.2, -24, 4, 20); solid(30, 41, -24, -5.8, 20);
  // blocks flanking the gallery, and a second row behind
  block(-36, -17, -52, -27, 5, 'blonde', { sides: 'se', uo: 1 }); solid(-36, -17, -52, -27);
  block(17, 36, -52, -27, 5, 'red', { sides: 'sw', uo: 6 }); solid(17, 36, -52, -27);
  solid(-23, -17, -40, -27); solid(17, 23, -40, -27);
  b.box('plain', -20, 0, -27.3, 6, 3, 0.5, '#4a4038'); b.box('plain', 20, 0, -27.3, 6, 3, 0.5, '#4a4038');
  block(-90, -62, -60, -30, 5, 'red', { sides: 'se' }); block(40, 75, -66, -34, 6, 'modern', { sides: 'sw', y0: 0 });
  block(-14, 12, -90, -66, 9, 'modern', { sides: 's', y0: 0, uo: 2 });
  block(-104, -72, -24, 4, 4, 'blonde', { sides: 'se', uo: 4 }); block(72, 104, -24, 4, 4, 'red', { sides: 'sw', uo: 5, bays: true }); shops(72, 104, 4, 1);
  block(80, 110, -70, -40, 11, 'modern', { sides: 'sw', y0: 0, uo: 3 });
  // gothic university tower on the hill behind
  { const x = -46, z = -120; b.box('plain', x, 0, z, 60, 22, 14, '#1b272c'); b.box('plain', x, 0, z, 11, 48, 11, '#223036');
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.geo('plain', new THREE.ConeGeometry(1.4, 9, 6), '#223036', x + i * 4.8, 52, z + j * 4.8);
    b.geo('plain', new THREE.ConeGeometry(4.6, 24, 8), '#28373d', x, 60, z); for (const y of [36, 40]) for (const i of [-2, 2]) b.box('glow', x + i, y, z + 5.6, 1.3, 3, 0.1, hdr('#ffb45e', 1)); }

  // ------------------------------------------------ gallery with portico
  {
    const z = -27, S = '#a89a80', up = '#d8c7a2';
    b.box('tall', 0, 0, -38, 30, 12.5, 20, '#8c7f69'); solid(-15, 15, -48, -28);
    for (let i = 0; i < 4; i++) b.box('plain', 0, i * 0.22, z + 2.2 - i * 0.35, 25 - i * 0.6, 0.22, 5.4 - i * 0.7, S);
    solid(-12.6, 12.6, -30, -22.4);
    for (let i = 0; i < 8; i++) { const x = -10.5 + i * 3; b.box('tall', x, 0.88, z + 1.6, 1.4, 0.35, 1.4, up); b.cyl('tall', x, 1.2, z + 1.6, 0.56, 0.44, 8, up, 12); b.box('tall', x, 9.2, z + 1.6, 1.35, 0.6, 1.35, up);
      if (i < 7) { b.box('glow', x + 1.5, 0.9, z + 0.2, 0.7, 0.1, 0.2, hdr(WARM, 2)); } }
    b.box('tall', 0, 9.8, z + 0.6, 24.6, 1.6, 4, up); b.box('tall', 0, 11.4, z + 0.6, 25.4, 0.4, 4.6, up);
    const sh = new THREE.Shape(); sh.moveTo(-12.5, 0); sh.lineTo(12.5, 0); sh.lineTo(0, 4); sh.closePath();
    b.geo('tall', new THREE.ExtrudeGeometry(sh, { depth: 4, bevelEnabled: false }), up, 0, 11.8, z - 1.4);
    b.box('glow', 0, 1, -27.98, 3.2, 5, 0.1, hdr('#ffb866', 1.3)); for (const x of [-6, 6]) b.box('glow', x, 3, -27.98, 1.8, 3.4, 0.1, hdr('#ffb866', 0.9));
    b.cyl('tall', 0, 12.5, -36, 4.6, 4.6, 2, up, 20); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.cyl('tall', Math.cos(a) * 3.8, 14.5, -36 + Math.sin(a) * 3.8, 0.28, 0.24, 4, up, 8); }
    b.cyl('glow', 0, 14.5, -36, 2.6, 2.6, 3.8, hdr('#ffb866', 1.0), 12); b.cyl('tall', 0, 18.5, -36, 4.5, 4.5, 0.6, up, 20); b.geo('tall', new THREE.SphereGeometry(4.1, 20, 8, 0, 7, 0, 1.57), '#5f8478', 0, 19.1, -36, 0, 0, 0, 1, 0.8, 1);
    for (let x = -10; x <= 10; x += 5) light(x, -24.6, 7, '#ffc98a', 0.9);
    const t = sign((g, w, h) => { g.fillStyle = '#e9dcc0'; g.font = `600 ${h * 0.8}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GALLERY  OF  MODERN  ATTACK  SURFACE', w / 2, h * 0.55); }, 17, 0.9, 64, { alpha: true, gain: 0.8 });
    t.position.set(0, 10.6, z + 2.65); scene.add(t);
  }

  // ------------------------------------------------ the Duke
  const DUKE = new THREE.Vector3(0, 0, -12);
  {
    const x = 0, z = -12, st = '#a99c88', br = '#4d6b5f', Bz = (f) => new THREE.Color(br).multiplyScalar(f || 1);
    b.box('plain', x, 0, z, 3.6, 0.4, 5.4, '#8d8272'); b.box('plain', x, 0.4, z, 3, 0.4, 4.8, st); b.box('plain', x, 0.8, z, 2.4, 2.2, 4.2, st); b.box('plain', x, 3, z, 2.8, 0.25, 4.6, st);
    const y = 3.25, T = 'tall';
    b.ball(T, x, y + 1.85, z, 0.62, Bz(), 0.9, 1, 1.9, 14); b.ball(T, x, y + 1.95, z - 0.85, 0.62, Bz(), 0.95, 1, 0.9, 12); b.ball(T, x, y + 1.95, z + 0.85, 0.58, Bz(), 0.9, 1.05, 0.9, 12);
    const leg = (lx, lz, a, c) => { b.beam(T, [x + lx, y + 1.6, z + lz], [x + lx, y + 0.8, z + lz + a], 0.27, Bz(0.9)); b.beam(T, [x + lx, y + 0.85, z + lz + a], [x + lx, y + 0.06 + c, z + lz + a + (c ? -0.25 : 0.05)], 0.17, Bz(0.9)); b.box(T, x + lx, y + c, z + lz + a + (c ? -0.2 : 0.08), 0.24, 0.14, 0.32, Bz(0.8)); };
    leg(-0.32, 1.1, 0.05, 0); leg(0.32, 1.1, 0.5, 0.5); leg(-0.32, -1.1, -0.1, 0); leg(0.32, -1.1, 0.15, 0);
    b.beam(T, [x, y + 2.1, z + 1.1], [x, y + 3.05, z + 1.75], 0.52, Bz()); b.beam(T, [x, y + 2.3, z + 0.95], [x, y + 3.3, z + 1.55], 0.18, Bz(0.7));
    b.beam(T, [x, y + 3.1, z + 1.6], [x, y + 2.55, z + 2.3], 0.34, Bz()); for (const s of [-1, 1]) b.geo(T, new THREE.ConeGeometry(0.08, 0.26, 5), Bz(), x + s * 0.12, y + 3.36, z + 1.58);
    b.beam(T, [x, y + 2.2, z - 1.35], [x, y + 1.0, z - 1.85], 0.2, Bz(0.8));
    b.box(T, x, y + 2.42, z - 0.1, 1.0, 0.14, 0.9, Bz(0.75));
    b.cyl(T, x, y + 2.45, z - 0.1, 0.34, 0.3, 0.95, Bz(1.1), 10); b.box(T, x, y + 3.2, z - 0.1, 0.86, 0.2, 0.4, Bz(1.1));
    for (const s of [-1, 1]) { b.beam(T, [x + s * 0.4, y + 2.5, z], [x + s * 0.62, y + 1.75, z + 0.35], 0.24, Bz()); b.beam(T, [x + s * 0.62, y + 1.8, z + 0.35], [x + s * 0.62, y + 1.05, z + 0.2], 0.19, Bz(0.8)); }
    b.beam(T, [x - 0.4, y + 3.3, z - 0.1], [x - 0.5, y + 2.75, z + 0.3], 0.17, Bz(1.1)); b.beam(T, [x - 0.5, y + 2.75, z + 0.3], [x - 0.1, y + 2.75, z + 0.7], 0.14, Bz(1.1)); b.beam(T, [x + 0.4, y + 3.3, z - 0.1], [x + 0.55, y + 2.75, z + 0.25], 0.17, Bz(1.1)); b.beam(T, [x + 0.55, y + 2.75, z + 0.25], [x + 0.15, y + 2.75, z + 0.75], 0.14, Bz(1.1));
    b.beam(T, [x + 0.1, y + 2.7, z + 0.75], [x, y + 2.75, z + 2.0], 0.04, Bz(0.6));
    b.ball(T, x, y + 3.68, z - 0.1, 0.23, Bz(1.2), 1, 1.15, 1, 10); b.geo(T, new THREE.SphereGeometry(0.42, 12, 6, 0, 7, 0, 1.6), Bz(0.7), x, y + 3.82, z - 0.1, 0, 0, 0, 1.25, 0.62, 0.55);
    solid(-1.9, 1.9, -14.8, -9.2, 7); light(0, -12, 9, '#ffe2b8', 1); for (const s of [-1, 1]) { b.box('glow', s * 2.4, 0, -9.6, 0.3, 0.2, 0.3, hdr(WARM, 3)); halo(s * 2.4, 0.4, -9.6, 1.3, '#5a3a18'); }
  }
  const HEAD = new THREE.Vector3(0, 3.25 + 3.98, -12.1);

  // ------------------------------------------------ street lamps
  const lampPts = [], coneGeo = [];
  function lamp(x, z, dx, dz, h = 5.6) {
    const c = '#1c2b2c'; b.cyl('plain', x, 0, z, 0.17, 0.13, 0.9, c, 8); b.cyl('plain', x, 0.9, z, 0.08, 0.06, h - 0.9, c, 6);
    b.beam('plain', [x, h - 0.1, z], [x + dx * 0.9, h + 0.15, z + dz * 0.9], 0.07, c); const lx = x + dx * 1.1, lz = z + dz * 1.1;
    b.box('plain', lx, h + 0.08, lz, 0.42, 0.14, 0.42, c); b.box('glow', lx, h, lz, 0.32, 0.09, 0.32, hdr('#ffb35c', 4));
    halo(lx, h, lz, 3.4, '#8a4a16'); light(lx, lz, 11, SODIUM, 1); post(x, z, 0.22); lampPts.push([lx, h, lz]); cones.push([lx, h + 0.22, lz, 0.6]);
  }
  for (let x = -52; x <= 56; x += 12) { if (Math.abs(x + 16) > 3) lamp(x, 7.3, 0, 1); }
  for (let x = -46; x <= 54; x += 14) lamp(x, 17, 0, -1);
  for (const [x, z, dx] of [[-19.5, -6, 1], [-19.5, -19, 1], [19.5, -19.5, -1], [19.5, 1, -1]]) lamp(x, z, dx, 0);
  for (let x = -50; x <= 56; x += 13.2) lamp(x, 28.6, 0, -1, 4.4);

  // ------------------------------------------------ quay
  for (let x = -58; x < 62; x += 2.4) { b.cyl('plain', x, 0, 29.7, 0.06, 0.06, 1.1, '#20363a', 6); }
  for (const y of [0.45, 0.78, 1.08]) b.box('plain', 2, y, 29.7, 120, 0.05, 0.05, '#20363a');
  solid(-70, 80, 29.4, 31, 1.2); b.box('plain', 2, -0.35, 30, 320, 0.45, 0.8, '#6d6a60');
  for (const x of [-38, -27, 4, 17, 50]) { b.box('plain', x, 0.42, 26.6, 2, 0.08, 0.5, '#7a4a28'); b.box('plain', x, 0.7, 26.95, 2, 0.4, 0.06, '#7a4a28'); for (const s of [-0.8, 0.8]) b.box('plain', x + s, 0, 26.6, 0.08, 0.45, 0.5, '#16211f'); solid(x - 1, x + 1, 26.3, 27, 1); }
  for (const x of [-52, -20, 10, 28, 55]) { b.cyl('plain', x, 0, 28.9, 0.26, 0.2, 0.55, '#15191a', 10); b.cyl('plain', x, 0.5, 28.9, 0.32, 0.32, 0.12, '#15191a', 10); post(x, 28.9, 0.3); }
  for (const [x, z] of [[-30, 21], [-4, 22.5], [16, 21.5], [52, 21], [-54, 21.5], [-17, -2], [16, -14]]) { // trees in planters
    b.box('plain', x, 0, z, 1.7, 0.55, 1.7, '#5c5a53'); b.cyl('plain', x, 0.5, z, 0.13, 0.08, 2.6, '#33261c', 6);
    for (let i = 0; i < 7; i++) b.geo('plain', new THREE.IcosahedronGeometry(0.6 + R() * 0.55, 0), new THREE.Color().setHSL(0.24 + R() * 0.07, 0.35, 0.13 + R() * 0.08), x + (R() - 0.5) * 1.7, 3 + R() * 1.6, z + (R() - 0.5) * 1.7, R() * 3, R() * 3); solid(x - 0.85, x + 0.85, z - 0.85, z + 0.85, 0.6); }

  // traffic cones: the city's unofficial emblem
  const cone = (q, x, y, z, s = 1, k = 'plain') => { q.box(k, x, y, z, 0.42 * s, 0.05 * s, 0.42 * s, '#d8480c'); q.cyl(k, x, y + 0.05 * s, z, 0.16 * s, 0.035 * s, 0.68 * s, '#f0560f', 12); q.cyl(k, x, y + 0.24 * s, z, 0.128 * s, 0.09 * s, 0.2 * s, '#f2efe6', 12); };
  for (let i = 0; i < 9; i++) { cone(b, 59 + (i % 2) * 0.5, 0, 5 + i * 3); post(59 + (i % 2) * 0.5, 5 + i * 3, 0.25); }
  for (const z of [6.2, 17.6, 22, 26.5]) { b.box('plain', 60.4, 0.55, z, 0.08, 0.35, 2.6, '#e0dbcf'); for (let i = 0; i < 4; i++) b.box('plain', 60.34, 0.56, z - 1 + i * 0.7, 0.08, 0.33, 0.34, '#c42a1a'); b.box('plain', 60.4, 0, z - 1.1, 0.5, 0.55, 0.08, '#333'); b.box('plain', 60.4, 0, z + 1.1, 0.5, 0.55, 0.08, '#333'); b.ball('glow', 60.4, 1.05, z - 1.1, 0.12, hdr('#ffa02a', 3)); halo(60.4, 1.05, z - 1.1, 1.4, '#7a3c08'); }

  // ------------------------------------------------ workshop (west)
  const screens = [];
  function room(x0, x1, z0, z1, wall, floorGlow) {
    b.box('plain', (x0 + x1) / 2, 0, z0 + 0.05, x1 - x0, 4.2, 0.1, wall); b.box('plain', x0 + 0.05, 0, (z0 + z1) / 2, 0.1, 4.2, z1 - z0, wall); b.box('plain', x1 - 0.05, 0, (z0 + z1) / 2, 0.1, 4.2, z1 - z0, wall); b.box('plain', (x0 + x1) / 2, 4.05, (z0 + z1) / 2, x1 - x0, 0.15, z1 - z0, '#1d1a18');
    solid(x0 - 0.1, x0 + 0.1, z0, z1, 4); solid(x1 - 0.1, x1 + 0.1, z0, z1, 4);
    for (const x of [x0 + 0.2, x1 - 0.2]) b.box('plain', x, 0, z1 + 0.05, 0.5, 4.2, 0.4, '#2a2624');
    floorGlow.forEach((f) => light(...f));
  }
  room(-41, -30, -5.8, 4, '#5a4636', [[-38, -2, 7, '#ffb46a', 0.8], [-33, -2, 7, '#ffb46a', 0.8], [-35.5, 5.5, 6, '#ff7a2c', 0.7]]);
  {
    b.box('plain', -36.4, 0.78, -4.5, 5, 0.08, 1.3, '#6b4527'); for (const x of [-38.7, -34.1]) b.box('plain', x, 0, -4.5, 0.08, 0.8, 1.1, '#222'); solid(-39, -33.8, -5.6, -3.8, 1.2);
    const mon = (x, w, h, ry, draw) => { b.box('plain', x, 0.86, -4.75, w + 0.1, h + 0.1, 0.07, '#111', ry); b.box('plain', x, 0.8, -4.75, 0.5, 0.06, 0.3, '#111'); const s = sign(draw, w, h, 160, { gain: 1.3 }); s.position.set(x, 0.91 + h / 2, -4.7); s.rotation.y = ry; s.translateZ(0.02); scene.add(s); return s; };
    mon(-36.4, 1.5, 0.95, 0, (g, w, h) => { g.fillStyle = '#008080'; g.fillRect(0, 0, w, h); g.fillStyle = '#c0c0c0'; g.fillRect(0, h - 14, w, 14); g.fillRect(50, 18, 150, 96); g.fillStyle = '#000080'; g.fillRect(52, 20, 146, 12); g.fillStyle = '#fff'; g.font = `600 9px ${MONO}`; g.fillText('JDMCE.exe', 56, 30); g.fillStyle = '#222'; for (let i = 0; i < 6; i++) g.fillRect(60, 44 + i * 10, 60 + (i * 37) % 70, 3); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(12, 14 + i * 28, 16, 14); });
    const code = (seed) => (g, w, h) => { const r = rng(seed); g.fillStyle = '#0c1210'; g.fillRect(0, 0, w, h); for (let y = 8; y < h - 6; y += 8) { let x = 8 + (r() * 3 | 0) * 10; while (x < w * 0.8 && r() < 0.8) { const l = 8 + r() * 34; g.fillStyle = ['#ffb35c', '#e8e2d2', '#7fae9e', '#d96b3a'][r() * 4 | 0]; g.fillRect(x, y, l, 3); x += l + 6; } } };
    mon(-38, 1.2, 0.8, 0.45, code(4)); mon(-34.8, 1.2, 0.8, -0.45, code(8));
    b.box('plain', -36.4, 0.86, -4.1, 0.9, 0.04, 0.3, '#d8d2c4'); b.cyl('plain', -35.4, 0.86, -4.15, 0.06, 0.06, 0.14, '#c8431d', 8); cone(b, -34.3, 0.86, -4.3, 0.45);
    b.cyl('plain', -36.4, 0, -3, 0.3, 0.3, 0.06, '#181818', 8); b.cyl('plain', -36.4, 0, -3, 0.04, 0.04, 0.5, '#444', 6); b.box('plain', -36.4, 0.48, -3, 0.56, 0.1, 0.56, '#c8431d'); b.box('plain', -36.4, 0.62, -2.72, 0.52, 0.7, 0.08, '#c8431d', 0, 0.12); post(-36.4, -3, 0.35);
    // racks
    for (let i = 0; i < 2; i++) { const x = -32.2 + i * 1.1; b.box('plain', x, 0, -5.1, 1, 2.3, 0.9, '#15191a'); for (let j = 0; j < 9; j++) { b.box('plain', x, 0.16 + j * 0.23, -4.64, 0.86, 0.17, 0.04, '#2b3233'); for (let k = 0; k < 5; k++) if (R() < 0.6) b.box('glow', x - 0.34 + k * 0.1, 0.22 + j * 0.23, -4.61, 0.035, 0.035, 0.02, hdr(R() < 0.7 ? '#58e07a' : '#ff8a2a', 2.5)); } } solid(-32.8, -30, -5.7, -4.6, 2.4);
    // sofa, shelves, corkboard
    b.box('plain', -40, 0.1, -1.2, 1.1, 0.4, 2.8, '#335a56'); b.box('plain', -40.45, 0.4, -1.2, 0.3, 0.6, 2.8, '#335a56'); for (const z of [-2.6, 0.2]) b.box('plain', -40, 0.1, z, 1.1, 0.65, 0.25, '#2b4c49'); solid(-40.9, -39.3, -2.8, 0.4, 1);
    const board = sign((g, w, h) => { g.fillStyle = '#9a6a3c'; g.fillRect(0, 0, w, h); const r = rng(2); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(50,25,8,${r() * .3})`; g.fillRect(r() * w, r() * h, 2, 2); }
      const card = (x, y, cw, ch, a, bg, t, s) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-cw / 2 + 4, -ch / 2 + 5, cw, ch); g.fillStyle = bg; g.fillRect(-cw / 2, -ch / 2, cw, ch); g.fillStyle = '#1a1512'; g.textAlign = 'center'; g.font = `700 ${s || 26}px ${FONT}`; t.forEach((l, i) => g.fillText(l, 0, (i - (t.length - 1) / 2) * (s || 26) * 1.02 + 8)); g.fillStyle = '#c8321c'; g.beginPath(); g.arc(0, -ch / 2 + 7, 5, 0, 7); g.fill(); g.restore(); };
      card(80, 66, 116, 84, -0.05, '#f4ecd8', ['CREST', 'CRT']); card(212, 60, 116, 76, 0.04, '#f5d76a', ['PraCSP']); card(346, 70, 120, 84, -0.02, '#f4ecd8', ['CHECK', 'TEAM MEMBER'], 21); card(110, 178, 150, 88, 0.05, '#d9e6e0', ['SC CLEARED']); card(306, 180, 200, 92, -0.04, '#f4ecd8', ['WHO IS JOHN?'], 34);
      g.strokeStyle = '#c8321c'; g.lineWidth = 2; g.beginPath(); g.moveTo(80, 31); g.lineTo(306, 141); g.lineTo(212, 29); g.moveTo(306, 141); g.lineTo(346, 35); g.moveTo(306, 141); g.lineTo(110, 141); g.stroke(); }, 3.4, 1.9, 128, { gain: 0.95 });
    board.position.set(-30.12, 2.05, -1.4); board.rotation.y = -Math.PI / 2; scene.add(board);
    const neon = sign((g, w, h) => { g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.86}px ${FONT}`; g.shadowColor = '#ff5a14'; g.shadowBlur = 26; g.strokeStyle = '#ff6a1c'; g.lineWidth = 11; g.strokeText('JDMCE', w / 2, h * 0.55); g.shadowBlur = 0; g.strokeStyle = '#ffe3c0'; g.lineWidth = 4; g.strokeText('JDMCE', w / 2, h * 0.55); }, 5.4, 1.7, 80, { alpha: true, gain: 2 });
    neon.position.set(-35.5, 5.05, 5.35); scene.add(neon); b.box('plain', -35.5, 4.15, 5.05, 7, 0.12, 0.7, '#1b1b1b'); halo(-35.5, 5, 5.7, 7, '#5a2208');
    for (const x of [-38, -33]) { b.box('glow', x, 3.9, -1, 1.6, 0.06, 0.16, hdr('#ffd9a0', 3)); }
  }

  // ------------------------------------------------ arcade (east)
  room(30, 41, -5.8, 4, '#2f7d80', [[32.5, -3, 9, '#ff9d4a', 1], [38.5, -3, 9, '#6ad8c8', 1], [35.5, 5.6, 7, '#ffb04a', 0.9]]);
  const arcade = { cv: canvas(320, 370, (g) => { g.fillStyle = '#07080d'; g.fillRect(0, 0, 320, 370); }) };
  {
    const cab = (x, z, col, ry, screen) => { const g = dyn((q) => {
      q.box('plain', 0, 0, 0, 0.95, 0.95, 0.9, '#17191c'); q.box('plain', 0, 0.9, 0.18, 0.95, 0.1, 0.62, col, 0, 0.18); q.box('plain', 0, 0.95, -0.25, 0.95, 1.05, 0.4, '#17191c');
      for (const s of [-0.5, 0.5]) { q.box('plain', s, 0, -0.05, 0.06, 2.2, 1, col); } q.box('plain', 0, 1.95, -0.05, 0.98, 0.28, 0.75, '#17191c'); q.box('glow', 0, 1.98, 0.335, 0.86, 0.2, 0.02, hdr(col, 1.6));
      q.cyl('plain', -0.24, 1.02, 0.28, 0.018, 0.018, 0.13, '#ddd', 6); q.ball('plain', -0.24, 1.17, 0.28, 0.045, '#d0301c'); for (let i = 0; i < 3; i++) q.cyl('glow', 0.06 + i * 0.12, 1.02, 0.28, 0.035, 0.035, 0.03, hdr(['#ffb030', '#40d0b0', '#ff5a30'][i], 1.2), 8);
      q.box('glow', 0, 0.42, 0.46, 0.18, 0.14, 0.02, hdr('#ff7a1c', 1)); }, x, 0, z); g.rotation.y = ry; if (screen) { screen.position.set(0, 1.45, 0.0); screen.rotation.x = -0.16; g.add(screen); } solid(x - 0.6, x + 0.6, z - 0.6, z + 0.6, 2.2); return g; };
    const t = arcade.t = texture(arcade.cv); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.95), new THREE.MeshBasicMaterial({ map: t })); scr.material.color.setScalar(1.5);
    cab(35.5, -4.7, '#e0581a', 0, scr);
    const dead = (a, c) => sign((g, w, h) => { g.fillStyle = '#0a1a1c'; g.fillRect(0, 0, w, h); g.fillStyle = c; g.font = `700 24px ${FONT}`; g.textAlign = 'center'; a.forEach((l, i) => g.fillText(l, w / 2, h * 0.42 + i * 26)); }, 0.82, 0.95, 160, { gain: 1.1 });
    cab(33.4, -4.7, '#1f9184', 0, dead(['OUT OF', 'ORDER'], '#5fd0c0')); cab(37.6, -4.7, '#c79a1e', 0, dead(['INSERT', 'COIN'], '#ffc84a')); cab(31.1, -2.4, '#8d2f1c', Math.PI / 2, dead(['SEAGULL', 'ATTACK'], '#ff8a5a')); cab(39.9, -2.4, '#2a6a72', -Math.PI / 2, dead(['HI-SCORE', 'AAA'], '#9fe0dc'));
    for (const y of [0.5, 0.9, 1.3]) { b.box('glow', 35.5, y + 1.95, -5.72, 10.6, 0.06, 0.03, hdr(['#ff6a2a', '#ffc24a', '#38d0bc'][Math.round((y - 0.5) / 0.4)], 1.5)); }
    const tg = sign((g, w, h) => { g.fillStyle = '#e0581a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff3dd'; g.font = `700 ${h * 0.82}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TETRIS', w / 2, h * 0.55); }, 1.5, 0.46, 160, { gain: 1.3 }); tg.position.set(35.5, 2.52, -4.4); scene.add(tg); b.box('plain', 35.5, 2.24, -4.55, 1.6, 0.56, 0.26, '#17191c');
    const s = sign((g, w, h) => { g.fillStyle = '#7a1a10'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffc24a'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = '#ffe6b0'; g.font = `700 ${h * 0.68}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('THE SHOWS', w / 2, h * 0.55); }, 7.6, 1.7, 80, { gain: 1.25 });
    s.position.set(35.5, 5.05, 5.35); scene.add(s); b.box('plain', 35.5, 4.15, 5.15, 7.8, 1.8, 0.3, '#2a0d08');
    for (let i = 0; i < 20; i++) for (const y of [4.14, 5.96]) b.ball('glow', 31.8 + i * 0.39, y, 5.36, 0.07, hdr('#ffd27a', 3), 1, 1, 1, 6); halo(35.5, 5, 5.7, 8, '#4a2408');
    for (let i = 0; i < 4; i++) b.box('glow', 35.5, 3.86, -4 + i * 2, 9, 0.05, 0.08, hdr(i % 2 ? '#38d0bc' : '#ff8a30', 2));
  }

  // ------------------------------------------------ billboard and its CMS kiosk
  const bill = sign(() => {}, 15, 7.5, 1, { gain: 1.35 });
  { const c = bill.userData.c; c.width = 960; c.height = 480; bill.userData.t.dispose(); bill.position.set(22.6, 10.4, -8.5); bill.rotation.y = -Math.PI / 2; scene.add(bill); b.box('plain', 22.85, 6.4, -8.5, 0.35, 8, 15.6, '#14191b'); light(18.5, -8.5, 10, '#d8b98a', 0.55); }
  dyn((q) => { q.box('plain', 0, 0, 0, 0.9, 1.7, 0.45, '#26383c'); q.box('glow', -0.0, 1.0, 0.235, 0.7, 0.5, 0.02, hdr('#ff9440', 1.3)); q.box('plain', 0, 1.7, 0.05, 1, 0.08, 0.6, '#1a2628'); }, 20.4, 0, -8.5).rotation.y = -Math.PI / 2; solid(20.1, 20.7, -9, -8, 1.7);

  // ------------------------------------------------ traffic signals
  const TL = { mats: {} }; for (const [k, c] of [['r', '#ff2a14'], ['a', '#ffa21a'], ['g', '#2cff72']]) { TL.mats[k] = new THREE.MeshBasicMaterial({ color: c }); TL.mats[k].userData.c = new THREE.Color(c); }
  for (const [x, z, ry] of [[-17.2, 7.2, -Math.PI / 2], [-10.4, 17, Math.PI / 2]]) {
    b.cyl('plain', x, 0, z, 0.07, 0.06, 3.3, '#20282a', 8); b.box('plain', x, 2.5, z, 0.42, 1.15, 0.42, '#0c0f10'); b.box('plain', x, 2.45, z, 0.06, 1.3, 0.75, '#0c0f10'); post(x, z, 0.2);
    'rag'.split('').forEach((k, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), TL.mats[k]); m.position.set(x + (ry < 0 ? -1 : 1) * 0.2, 3.42 - i * 0.35, z); m.scale.x = 0.4; scene.add(m); });
  }
  b.box('plain', -20.3, 0, 6.5, 1.3, 1.45, 0.55, '#4c6a5c'); b.box('plain', -20.3, 1.45, 6.5, 1.4, 0.08, 0.65, '#3a5247'); b.box('plain', -20.3, 0.1, 6.79, 0.02, 1.25, 0.02, '#26382f'); b.box('glow', -19.9, 1.1, 6.79, 0.09, 0.09, 0.02, hdr('#ff7a1c', 3)); solid(-21, -19.6, 6.2, 6.8, 1.5);
  { const s = sign((g, w, h) => { g.fillStyle = '#f5c518'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = `700 20px ${FONT}`; g.textAlign = 'center'; g.fillText('DANGER', w / 2, 24); g.font = `600 13px ${FONT}`; g.fillText('of default creds', w / 2, 42); }, 0.5, 0.26, 200, { gain: 0.6 }); s.position.set(-20.62, 1, 6.79); scene.add(s); }

  // ------------------------------------------------ police box
  const box = dyn((q) => {
    const c = '#123a5e', d = '#0c2a46'; q.box('plain', 0, 0, 0, 1.75, 0.12, 1.75, d); q.box('plain', 0, 0.12, 0, 1.45, 2.4, 1.45, c);
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) q.box('plain', i * 0.7, 0.1, j * 0.7, 0.18, 2.55, 0.18, c);
    for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), P = (u, y, o, w, h, k, col, dd = 0.03) => q.box(k, u * ca + o * sa, y, -u * sa + o * ca, w, h, dd, col, a);
      for (const s of [-0.31, 0.31]) { for (let r = 0; r < 3; r++) P(s, 0.25 + r * 0.55, 0.73, 0.46, 0.46, 'plain', d); P(s, 1.92, 0.74, 0.46, 0.42, 'glow', hdr('#fff0c8', 1.3)); P(s, 1.92, 0.76, 0.03, 0.42, 'plain', c); P(s, 2.12, 0.76, 0.46, 0.03, 'plain', c); }
      P(0, 2.43, 0.8, 1.3, 0.2, 'plain', '#05090d', 0.06); }
    q.box('plain', 0, 2.62, 0, 1.5, 0.12, 1.5, c); q.box('plain', 0, 2.74, 0, 1.25, 0.12, 1.25, c); q.cyl('plain', 0, 2.86, 0, 0.12, 0.1, 0.08, d, 8); q.cyl('glow', 0, 2.94, 0, 0.09, 0.09, 0.2, hdr('#9fd8ff', 3), 8); q.cyl('plain', 0, 3.14, 0, 0.11, 0.03, 0.07, d, 8);
  }, -14.5, 0, -17);
  for (let f = 0; f < 4; f++) { const s = sign((g, w, h) => { g.fillStyle = '#05090d'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${h * 0.7}px ${FONT}`; g.fillText('POLIS  DOMAIN  CONTROLLER', w / 2, h * 0.54); }, 1.28, 0.17, 256, { gain: 1.2 }); const a = f * Math.PI / 2; s.position.set(Math.sin(a) * 0.835, 2.53, Math.cos(a) * 0.835); s.rotation.y = a; box.add(s); }
  solid(-15.4, -13.6, -17.9, -16.1, 3); light(-14.5, -17, 6, '#9ec4e8', 0.55); halo(-14.5, 3.05, -17, 2.4, '#1d3a58');

  // ------------------------------------------------ phone box
  const PHONE = [-8, 21.5];
  { const [x, z] = PHONE, c = '#c4200f'; b.box('plain', x, 0, z, 1.05, 0.15, 1.05, '#5a0f08'); b.box('plain', x, 2.35, z, 1.08, 0.38, 1.08, c); b.geo('plain', new THREE.SphereGeometry(0.75, 12, 6, 0, 7, 0, 1.57), c, x, 2.72, z, 0, 0, 0, 0.7, 0.3, 0.7);
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box('plain', x + i * 0.47, 0.1, z + j * 0.47, 0.12, 2.3, 0.12, c);
    for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, sx = Math.sin(a), cz = Math.cos(a); for (let r = 0; r < 9; r++) b.box('plain', x + sx * 0.46, 0.3 + r * 0.25, z + cz * 0.46, 0.86, 0.03, 0.05, c, a); for (const u of [-0.24, 0.24]) b.box('plain', x + sx * 0.46 + u * cz, 0.15, z + cz * 0.46 - u * sx, 0.04, 2.2, 0.05, c, a);
      b.box('glow', x + sx * 0.545, 2.44, z + cz * 0.545, 0.8, 0.17, 0.02, hdr('#fff0cf', 1.4), a); }
    b.box('glow', x, 2.28, z, 0.5, 0.04, 0.5, hdr('#fff0cf', 3)); b.box('plain', x, 0.9, z - 0.3, 0.45, 0.8, 0.2, '#1a1a1a'); b.box('glow', x, 1.45, z - 0.18, 0.2, 0.14, 0.02, hdr('#46e0a0', 1.5)); solid(x - 0.6, x + 0.6, z - 0.6, z + 0.6, 2.8); light(x, z, 5, '#ffe6b8', 0.8); halo(x, 1.8, z, 3, '#4a3a20'); cones.push([x, 2.95, z, 0.9]); }

  // ------------------------------------------------ the cloud (someone else's computer)
  const CL = [-43, 23];
  const cloudMat = lit(new THREE.MeshLambertMaterial({ color: '#cfd8d8', emissive: '#2a3a40' }), { reach: 14, gain: 1.1 });
  const cloud = new THREE.Group(); cloud.position.set(CL[0], 8.4, CL[1]); scene.add(cloud);
  { const r = rng(12), puffs = [[0, 0, 0, 1.7], [1.7, -0.2, 0.2, 1.3], [-1.7, -0.25, 0, 1.25], [0.8, 0.8, -0.2, 1.2], [-0.8, 0.65, 0.3, 1.15], [2.8, -0.5, 0, 0.8], [-2.7, -0.5, 0.1, 0.75], [0.6, -0.2, 1, 1], [-0.7, -0.3, -1, 1]]; for (const [x, y, z, s] of puffs) { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 18, 14), cloudMat); m.position.set(x, y, z); m.scale.y = 0.8; cloud.add(m); }
    const [x, z] = CL; b.box('plain', x, 0, z, 1.6, 0.25, 1.3, '#4a4f50'); b.box('plain', x, 0.25, z, 1.2, 1.9, 0.9, '#1d2729'); for (let j = 0; j < 7; j++) { b.box('plain', x, 0.4 + j * 0.23, z + 0.46, 1, 0.16, 0.02, '#33474b'); for (let k = 0; k < 4; k++) b.box('glow', x - 0.4 + k * 0.1, 0.45 + j * 0.23, z + 0.48, 0.04, 0.04, 0.02, hdr(r() < 0.6 ? '#62d8ff' : '#ffa23a', 2.5)); }
    b.beam('plain', [x, 2.1, z], [x, 7.4, z], 0.05, '#10181a'); for (const s of [-1, 1]) b.beam('plain', [x + s * 0.5, 2.1, z], [x + s * 1.4, 7.6, z], 0.03, '#10181a'); solid(x - 0.8, x + 0.8, z - 0.65, z + 0.65, 2.2); light(x, z, 6, '#8fd4ee', 0.6);
    const s = sign((g, w, h) => { g.fillStyle = '#0d3b52'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 46px ${FONT}`; g.fillText('THE CLOUD', w / 2, 50); g.font = `600 21px ${FONT}`; g.fillText("(someone else's computer)", w / 2, 78); }, 1.9, 0.75, 128, { gain: 0.9 }); s.position.set(x + 1.9, 1.75, z); scene.add(s); b.box('plain', x + 1.9, 0, z - 0.05, 0.07, 1.8, 0.05, '#222'); post(x + 1.9, z, 0.2); }

  // ------------------------------------------------ the crane
  const CR = { x: 36, z: 24, y: 32, reach: 56 };
  const steel = '#5d6a6b', TK = 'tall';
  {
    const { x, z, y } = CR, w0 = 4.2, w1 = 2.6;
    const at = (h, i, j) => { const w = lerp(w0, w1, h / y); return [x + i * w, h, z + j * w]; };
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [i, j] of cs) { b.beam(TK, at(0, i, j), at(y, i, j), 0.5, steel); b.box('plain', x + i * w0, 0, z + j * w0, 1.4, 0.7, 1.4, '#6d6a60'); solid(x + i * w0 - 0.75, x + i * w0 + 0.75, z + j * w0 - 0.75, z + j * w0 + 0.75, 3); }
    for (let k = 0; k < 4; k++) { const h0 = k * 8 + (k ? 0 : 4), h1 = k * 8 + 8; for (let s = 0; s < 4; s++) { const [a, c] = [cs[s], cs[(s + 1) % 4]]; b.beam(TK, at(h1, ...a), at(h1, ...c), 0.3, steel); b.beam(TK, at(h0, ...a), at(h1, ...c), 0.2, steel); b.beam(TK, at(h0, ...c), at(h1, ...a), 0.2, steel); } }
    b.box(TK, x, y, z, 6.4, 0.8, 6.4, steel); b.box('plain', x, 0, z + 1.6, 1.4, 1.5, 0.7, '#c8521a'); b.box('glow', x, 0.85, z + 1.96, 1, 0.45, 0.02, hdr('#ffa23a', 1.4)); solid(x - 0.8, x + 0.8, z + 1.2, z + 2, 1.6); light(x, z, 13, '#ffd6a0', 1);
  }
  const jib = dyn((q) => {
    const L = CR.reach, B = 18, w = 1.5, h = 3.4; q.box(TK, 0, 0, 0, 5, 1.2, 5, steel);
    for (const s of [-1, 1]) { q.beam(TK, [-B, 1.2, s * w], [L, 1.2, s * w], 0.38, steel); q.beam(TK, [-B, 1.2 + h * 0.7, s * w], [0, 1.2 + h * 1.5, s * w], 0.3, steel); q.beam(TK, [0, 1.2 + h * 1.5, s * w], [L, 1.2 + 1.3, s * w], 0.3, steel);
      for (let x = -B; x < L; x += 4) { const top = (v) => (v < 0 ? lerp(h * 0.7, h * 1.5, (v + B) / B) : lerp(h * 1.5, 1.3, v / L)) + 1.2; q.beam(TK, [x, 1.2, s * w], [x + 2, top(x + 2), s * w], 0.17, steel); q.beam(TK, [x + 2, top(x + 2), s * w], [Math.min(L, x + 4), 1.2, s * w], 0.17, steel); } }
    for (let x = -B; x <= L; x += 4) q.box(TK, x, 1.1, 0, 0.2, 0.2, 3, steel);
    q.box(TK, -B + 3, 1.2, 0, 6, 4, 3.6, '#4a5152'); q.box(TK, 3.4, -1.6, 2.3, 2.6, 2.2, 1.8, '#c8521a'); q.box('glow', 4.72, -0.9, 2.3, 0.04, 1.1, 1.5, hdr('#ffd9a0', 1.6)); for (const x of [-B, L]) q.ball('glow', x, x < 0 ? 5.6 : 2.9, 0, 0.32, hdr('#ff2a14', 5));
    for (let x = 6; x < L; x += 7) for (const s of [-1, 1]) q.ball('glow', x, 1, s * w, 0.13, hdr('#ffd9a0', 4), 1, 1, 1, 6);
  }, CR.x, CR.y + 0.8, CR.z);
  const trolley = new THREE.Group(); jib.add(trolley);
  { const q = new Batch(mats); q.box(TK, 0, 0.7, 0, 1.6, 0.5, 2.6, '#c8521a'); q.build(trolley); }
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 5), new THREE.MeshBasicMaterial({ color: '#2a3436' })); trolley.add(rope);
  const hook = new THREE.Group(); trolley.add(hook); { const q = new Batch(mats); q.box(TK, 0, 0, 0, 0.5, 0.6, 0.4, '#e0a020'); q.beam(TK, [0, 0, 0], [0, -0.4, 0], 0.1, '#222'); q.build(hook); }
  const bigCone = new THREE.Group(); { const q = new Batch({ plain: lit(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a1204' }), { reach: 30 }) }); cone(q, 0, 0, 0, 1.55); q.build(bigCone); } scene.add(bigCone);

  // ------------------------------------------------ rail bridge and train
  {
    const x = -65; b.box('tall', x, 5.6, -30, 8, 1.6, 120, '#4a423b'); for (const s of [-3.9, 3.9]) b.box('tall', x + s, 7.2, -30, 0.35, 1, 120, '#5a5048');
    for (const [z0, z1] of [[-90, -30], [-24, 4], [19.5, 30.5]]) b.box('tall', x, 0, (z0 + z1) / 2, 7.4, 5.6, z1 - z0, '#54483e'); solid(-70, -61.2, -60, 7.2); solid(-70, -61.2, 17, 40); for (const z of [5.8, 18]) b.box('tall', x, 0, z, 7.9, 5.6, 2.6, '#6a5a4c');
    light(-61, 12, 8, SODIUM, 0.6);
    for (const s of [-4, 4]) { b.beam(TK, [x + s, 6, 30], [x + s, 6, 106], 0.6, '#3f5a58'); b.beam(TK, [x + s, 11.5, 34], [x + s, 11.5, 102], 0.45, '#3f5a58'); for (let z = 30; z < 104; z += 8) { b.beam(TK, [x + s, 6, z], [x + s, 11.5, z + 4], 0.3, '#3f5a58'); b.beam(TK, [x + s, 11.5, z + 4], [x + s, 6, z + 8], 0.3, '#3f5a58'); } }
    b.box(TK, x, 5.6, 68, 8, 0.8, 78, '#2c3b3b'); for (const z of [46, 68, 90]) b.box(TK, x, -4, z, 9, 9.6, 3, '#54483e'); for (let z = 38; z < 104; z += 8) { b.ball('glow', x + 4.3, 5.9, z, 0.13, hdr('#ff9a3c', 4), 1, 1, 1, 6); }
  }
  const train = dyn((q) => { for (let c = 0; c < 4; c++) { const z = c * 15.4; q.box('tall', 0, 0.5, z, 2.8, 2.9, 14.8, '#d9651f'); q.box('tall', 0, 0.5, z, 2.86, 0.8, 14.82, '#23282b'); q.box('tall', 0, 3.4, z, 2.4, 0.3, 14.6, '#c9cdc8'); for (let w = -3; w <= 3; w++) for (const s of [-1.42, 1.42]) q.box('glow', s, 1.75, z + w * 1.95, 0.04, 0.95, 1.5, hdr('#ffe0a8', 1.7)); } q.box('glow', 0, 1.6, 53.65, 2, 1.1, 0.05, hdr('#fff2d0', 2.5)); q.box('glow', 0, 1.6, -7.45, 1.6, 0.5, 0.05, hdr('#ff2a14', 2.5)); }, -65, 7.1, -300);

  // ------------------------------------------------ far bank
  {
    for (let x = -190, i = 0; x < 200; i++) { const w = 14 + R() * 20, h = 2 + (R() * R() * 7 | 0); if (Math.abs(x + w / 2 + 17) > 20 && !(x + w > 52 && x < 118)) block(x, x + w, 116, 134, h, ['modern', 'red', 'blonde'][i % 3], { sides: '', y0: 0 }), face(['modern', 'red', 'blonde'][i % 3], x + w, 116, x, 116, 0, h * 3.6, i * 3); x += w + 3; }
    b.box('plain', 0, -3, 121, 420, 3.2, 26, '#23302f'); for (let x = -180; x < 190; x += 13) { b.cyl('plain', x, 0, 109, 0.1, 0.08, 5, '#1a2424', 5); b.ball('glow', x, 5.1, 109, 0.3, hdr('#ff9a3c', 4), 1, 1, 1, 6); halo(x, 5.1, 109, 5, '#7a4214'); }
    // the shells
    const shell = (x, r, k) => { const g = new THREE.SphereGeometry(r, 26, 12, Math.PI, Math.PI, 0, Math.PI / 2); b.geo(TK, g, new THREE.Color('#93a3a4').multiplyScalar(k), x, 0, 122, 0, 0, 0, 0.62, 1.12, 0.9); for (let a = 0; a < 26; a++) { const t0 = a / 26 * Math.PI, t1 = (a + 1) / 26 * Math.PI, P = (t) => [x, Math.sin(t) * r * 1.12, 122 - Math.cos(t) * r * 0.9]; b.beam('glow', P(t0), P(t1), 0.28, hdr('#5fd8ff', 1.5)); } };
    for (let i = 0; i < 5; i++) shell(104 - i * 9.5, 13 + Math.sin(i / 4 * 3.14) * 6, 0.65 + i * 0.09);
    // needle tower
    b.cyl(TK, 136, 0, 122, 2, 0.5, 78, '#a8b4b4', 8); b.cyl(TK, 136, 58, 122, 3, 4, 4, '#a8b4b4', 12); b.cyl('glow', 136, 60, 122, 4.05, 4.05, 1, hdr('#ffd9a0', 2), 12); b.ball('glow', 136, 78.5, 122, 0.7, hdr('#ff2a14', 5));
    // paddle steamer
    const X = 16, Z = 98; b.box(TK, X, -1.8, Z, 40, 2.8, 6, '#141a1c'); b.geo(TK, new THREE.CylinderGeometry(3, 3, 2.8, 3, 1), '#141a1c', X - 21, -0.4, Z, 0, Math.PI / 2, 0, 1, 1, 1.6); b.box(TK, X, 1, Z, 34, 0.3, 6.2, '#caa97a'); b.box(TK, X + 2, 1.3, Z, 24, 2.2, 4.6, '#e4ddcc'); for (let i = 0; i < 13; i++) b.box('glow', X - 9 + i * 1.8, 1.9, Z - 2.33, 0.9, 0.8, 0.04, hdr('#ffcf8a', 1.8)); b.cyl(TK, X, -1.6, Z - 3.4, 3.2, 3.2, 1, '#e4ddcc', 18, 0); b.geo(TK, new THREE.CylinderGeometry(3, 3, 1.4, 18), '#d8c9a8', X, 0.8, Z - 3.6, Math.PI / 2);
    for (const f of [-4, 5]) { b.cyl(TK, X + f, 3.4, Z, 0.9, 0.9, 3.4, '#c4301a', 12); b.cyl(TK, X + f, 6.8, Z, 0.9, 0.9, 0.7, '#eee8d8', 12); b.cyl(TK, X + f, 7.5, Z, 0.9, 0.9, 1.1, '#111', 12); } for (const f of [-17, 16]) { b.cyl(TK, X + f, 1, Z, 0.12, 0.06, 12, '#c9a878', 5); } b.beam('glow', [X - 17, 13, Z], [X + 16, 13, Z], 0.05, hdr('#ffcf8a', 1.2)); for (let i = 0; i <= 16; i++) b.ball('glow', X - 17 + i * 2.06, 12.7 - Math.sin(i / 16 * 3.14) * 1.6, Z, 0.13, hdr('#ffcf8a', 4), 1, 1, 1, 5);
  }
  // squint arch bridge
  { const c = '#aebcbc', A = [92, 2, 24], Z0 = 26, Z1 = 112; b.box(TK, 92, 3, 69, 13, 1, 92, '#4b595a'); let prev = null; for (let i = 0; i <= 28; i++) { const t = i / 28, p = [lerp(83, 101, t), 3 + Math.sin(t * Math.PI) * 24, lerp(Z0, Z1, t)]; if (prev) { b.beam(TK, prev, p, 1.1, c); b.beam('glow', [prev[0], prev[1] - 0.7, prev[2]], [p[0], p[1] - 0.7, p[2]], 0.22, hdr('#ff8a3a', 2)); } if (i % 2 && i > 2 && i < 26) { b.beam(TK, p, [86, 4, p[2] - 3], 0.1, c); b.beam(TK, p, [98, 4, p[2] + 3], 0.1, c); } prev = p; } for (let z = 28; z < 112; z += 9) { b.ball('glow', 85.6, 5, z, 0.16, hdr('#ffd9a0', 4), 1, 1, 1, 5); } }
  // LED tower: a facade that doubles as a very large, very hackable display
  const led = { cv: canvas(96, 64), k: 0 }; led.g = led.cv.getContext('2d');
  { block(-30, -4, 116.5, 132, 14, 'modern', { sides: '', y0: 0 }); face('modern', -4, 116.5, -30, 116.5, 0, 30, 1); b.box(TK, -17, 30, 116.9, 26, 20, 1, '#11181a');
    led.t = texture(led.cv, { pixel: true }); led.t.generateMipmaps = false; led.t.minFilter = THREE.LinearFilter; const m = new THREE.Mesh(new THREE.PlaneGeometry(28, 18.7), new THREE.MeshBasicMaterial({ map: led.t })); m.material.color.setScalar(1.6); m.position.set(-17, 41, 116.2); m.rotation.y = Math.PI; scene.add(m); b.box(TK, -17, 31, 116.9, 29, 20, 0.8, '#0c1214'); }

  // light shafts beneath lamps
  {
    const n = lampPts.length, geo = new THREE.CylinderGeometry(0.2, 2.5, 1, 14, 1, true), m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: { uLamp: G.uLamp, uWet: G.uWet }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying float vY; varying float vF; void main(){ vY = uv.y; vec4 w = instanceMatrix * vec4(position,1.); vec3 n = normalize(mat3(instanceMatrix) * vec3(normal.x,0.,normal.z)); vec3 v = normalize(cameraPosition - w.xyz); vF = abs(dot(n, normalize(vec3(v.x,0.,v.z)))); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying float vY, vF; uniform vec3 uLamp; uniform float uWet; void main(){ gl_FragColor = vec4(vec3(1.,.5,.17) * uLamp * pow(max(vY, 0.), 2.2) * pow(max(vF, 0.), 1.5) * .16 * (.45 + .55 * uWet), 1.); }` }), n);
    const mt = new THREE.Matrix4(); lampPts.forEach(([x, h, z], i) => m.setMatrixAt(i, mt.makeScale(1, h, 1).setPosition(x, h / 2, z))); m.frustumCulled = false; m.renderOrder = 9; scene.add(m);
  }
  bakeLights(lights); b.build(scene);
  const halo3 = makeHalos(halos); scene.add(halo3);

  // ------------------------------------------------ moving things
  const cars = [[-40, 10, 1, '#101415', true], [10, 14, -1, '#6a2018'], [70, 14, -1, '#22454a'], [40, 10, 1, '#b9b4a6']].map(([x, z, dir, col, taxi]) => {
    const g = dyn((q) => { q.box('plain', 0, 0.35, 0, 4.2, 0.65, 1.75, col); q.box('plain', -0.15, 1, 0, 2.5, 0.62, 1.55, '#0c1214'); q.box('plain', -0.15, 1.58, 0, 2.3, 0.08, 1.5, col); for (const i of [-1.3, 1.3]) for (const j of [-0.8, 0.8]) q.geo('plain', new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), '#0a0a0a', i, 0.34, j, Math.PI / 2); for (const j of [-0.6, 0.6]) { q.box('glow', 2.1, 0.62, j, 0.05, 0.18, 0.36, hdr('#fff0cc', 5)); q.box('glow', -2.1, 0.65, j, 0.05, 0.14, 0.36, hdr('#ff2010', 2.5)); } if (taxi) q.box('glow', 0.3, 1.66, 0, 0.3, 0.16, 0.7, hdr('#ff9a20', 3)); }, x, 0, z);
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: glow(), color: '#6a5c3a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); beam.rotation.x = -Math.PI / 2; beam.position.set(5.6, 0.04, 0); g.add(beam);
    g.rotation.y = dir > 0 ? 0 : Math.PI; return { g, z, dir, v: 8, max: 7.5 + R() * 2.5 };
  });
  const walkers = [[-50, 18.2, 1, '#7a2a20', '#1c2a34'], [25, 6.4, -1, '#1f5a58', '#4a2c22'], [48, 20.5, -1, '#c9922a', '#23302f'], [0, 24.6, 1, '#28323a', '#5a3a28'], [-30, 6.2, 1, '#b8b0a0', '#2c1f2a'], [8, 2.5, -1, '#93301c', '#2a3a3c']].map(([x, z, dir, um, coat]) => {
    const g = dyn((q) => { q.cyl('plain', 0, 0.65, 0, 0.3, 0.17, 0.85, coat, 9); q.ball('plain', 0, 1.64, 0, 0.14, '#b98a6a'); q.ball('plain', 0, 1.71, -0.02, 0.15, '#2a1c14'); q.cyl('plain', 0.12, 1.2, 0.1, 0.015, 0.015, 1.05, '#222', 5); q.geo('plain', new THREE.SphereGeometry(0.72, 9, 4, 0, 7, 0, 1.15), um, 0.12, 1.62, 0.1); }, x, 0, z);
    const legs = [-0.1, 0.1].map((s) => { const p = new THREE.Group(); p.position.set(s, 0.72, 0); const q = new Batch(mats); q.box('plain', 0, -0.7, 0, 0.12, 0.7, 0.14, '#14181a'); q.box('plain', 0, -0.7, 0.05, 0.12, 0.08, 0.26, '#0a0a0a'); q.build(p); g.add(p); return p; });
    g.rotation.y = dir * Math.PI / 2; return { g, legs, dir, v: 0.9 + R() * 0.5, ph: R() * 6 };
  });
  const gulls = Array.from({ length: 7 }, (_, i) => { const g = new THREE.Group(), wm = new THREE.MeshBasicMaterial({ color: '#93a2a4', side: THREE.DoubleSide }); const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), wm); body.scale.z = 2.4; g.add(body); const wings = [-1, 1].map((s) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0, 0, -0.18, s * 1.0, 0, -0.2], 3)); geo.setIndex([0, 1, 2]); const m = new THREE.Mesh(geo, wm); g.add(m); return m; }); scene.add(g); return { g, wings, r: 12 + i * 4, y: 13 + i * 2.2, ph: i * 1.9, cx: i % 2 ? 4 : -25, cz: i % 2 ? 28 : 34 }; });

  // finale: a cone for every lamp post
  const coneMesh = (() => { const g = new THREE.Group(), q = new Batch({ plain: mats.plain }); for (const [x, y, z, s] of cones) cone(q, x, y, z, s); q.build(g); g.visible = false; scene.add(g); return g; })();

  // ------------------------------------------------ canvases
  function drawBill(own, t) {
    const { g, t: tx } = bill.userData, w = 960, h = 480;
    if (!own) { g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2c33'; g.fillRect(0, 330, w, 150); g.fillStyle = '#1b2c33'; g.font = `700 150px ${FONT}`; g.textAlign = 'left'; g.fillText('RAIN?', 50, 170); g.font = `600 58px ${FONT}`; g.fillText('Try our umbrellas.', 54, 250); g.fillStyle = '#efe6d2'; g.font = `600 40px ${FONT}`; g.fillText('Clyde Outdoor Media   /   this space: £9 a week', 54, 420); g.fillStyle = '#c8431d'; g.beginPath(); g.arc(740, 230, 130, Math.PI, 0); g.fill(); g.fillRect(735, 225, 10, 110); g.lineWidth = 10; g.strokeStyle = '#c8431d'; g.beginPath(); g.arc(722, 330, 18, 0, Math.PI); g.stroke(); }
    else { const p = Math.floor(t / 5) % 3; g.fillStyle = ['#e2511a', '#0d2c33', '#f1e4c8'][p]; g.fillRect(0, 0, w, h); g.textAlign = 'left'; g.fillStyle = ['#fff3dd', '#ffb35c', '#1b2c33'][p]; const L = [['JOHN', 'Penetration tester. Glasgow.'], ['0WNED', 'by the good guys, with permission'], ['BREAK IT', 'before someone else does']][p]; g.font = `700 230px ${FONT}`; g.fillText(L[0], 44, 270); g.font = `600 62px ${FONT}`; g.fillText(L[1], 52, 372); g.globalAlpha = 0.35; g.fillRect(52, 420, (w - 104) * ((t / 5) % 1), 8); g.globalAlpha = 1; }
    tx.needsUpdate = true;
  }
  function drawLed(own, t) {
    const g = led.g, W = 96, H = 64; g.fillStyle = '#050a0c'; g.fillRect(0, 0, W, H);
    if (!own) { g.fillStyle = '#3a4a4c'; g.font = '700 14px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('NO SIGNAL', 48, 36); }
    else { const s = 'WELCOME TO GLASGOW   /   PEOPLE MAKE IT   /   JDMCE WAS HERE   /   '; g.font = '700 40px "Barlow Condensed", sans-serif'; g.textAlign = 'left'; const w = g.measureText(s).width, o = (t * 26) % w; for (let y = 0; y < H; y += 2) { g.fillStyle = `hsl(${18 + 14 * Math.sin(y * .12 + t * 2)},95%,${18 + 10 * Math.sin(y * .2 - t * 3)}%)`; g.fillRect(0, y, W, 1); } g.fillStyle = '#fff2d6'; g.fillText(s, -o, 46); g.fillText(s, w - o, 46); }
    led.t.needsUpdate = true;
  }
  drawBill(false, 0); drawLed(false, 0);

  // ------------------------------------------------ state and update
  const W = {
    boxes, circles, HEAD, DUKE, CR, mats, arcade, box, cloud, train, coneMesh, halo3, bigCone,
    crane: { ang: 3.75, tr: 38, drop: 0, len: 12, hold: true },
    own: { network: false, web: false, ad: false, cloud: false, mobile: false, crane: false },
    rain: 1, clear: 0, boxT: -1, party: 0, trainX: 0,
    drawBill, drawLed,
    hookPos(v) { return hook.getWorldPosition(v); },
  };
  let billT = 0, ledT = 0, tz = -260, tlast = '';
  const lampTarget = new THREE.Color(1, 1, 1), tmp = new THREE.Vector3(), hue = new THREE.Color();
  W.update = (dt, t, player) => {
    const own = W.own;
    // signals and lamps
    let ph; if (own.network) ph = 'g'; else { const c = t % 22; ph = c < 10 ? 'g' : c < 12.5 ? 'a' : c < 20 ? 'r' : 'ra'; }
    if (ph !== tlast) { tlast = ph; for (const k of 'rag') TL.mats[k].color.copy(TL.mats[k].userData.c).multiplyScalar(ph.includes(k) ? 4 : 0.07); }
    if (W.party > 0) { W.party -= dt; hue.setHSL((t * 0.35) % 1, 0.75, 0.6); lampTarget.copy(hue).multiplyScalar(1.5); } else lampTarget.setRGB(1, 1, 1);
    G.uLamp.value.lerp(lampTarget, 1 - Math.exp(-5 * dt));
    // weather
    W.rain = damp(W.rain, own.cloud ? 0 : 1, 0.7, dt); W.clear = damp(W.clear, own.cloud ? 1 : 0, 0.35, dt);
    G.uWet.value = damp(G.uWet.value, own.cloud ? 0.45 : 1, 0.25, dt);
    cloud.position.y = 8.4 + Math.sin(t * 0.6) * 0.25; cloud.rotation.y = Math.sin(t * 0.2) * 0.2; cloudMat.emissive.setHex(own.cloud ? 0x7a5a30 : 0x2a3a40);
    // screens
    billT -= dt; if (billT < 0 && own.web) { billT = 0.12; drawBill(true, t); }
    ledT -= dt; if (ledT < 0 && own.mobile) { ledT = 0.05; drawLed(true, t); }
    // police box flight
    if (W.boxT >= 0) { W.boxT += dt; const k = W.boxT, e = k < 6 ? ease(clamp(k / 5, 0, 1)) : 1 - ease(clamp((k - 6) / 5, 0, 1)); box.position.y = e * 26; box.position.x = -14.5 + Math.sin(k * 1.1) * 6 * e; box.position.z = -17 + (1 - Math.cos(k * 1.1)) * 5 * e; box.rotation.y = k * 2.4 * Math.min(1, (11 - k)); box.rotation.z = Math.sin(k * 2) * 0.16 * e; if (k > 11) { W.boxT = -1; box.position.set(-14.5, 0, -17); box.rotation.set(0, 0, 0); } }
    // crane
    const c = W.crane; jib.rotation.y = c.ang; trolley.position.x = c.tr; const L = c.len + c.drop; rope.scale.y = L; rope.position.y = 0.7 - L / 2; hook.position.y = 0.7 - L;
    if (c.hold) { hook.getWorldPosition(tmp); bigCone.position.set(tmp.x, tmp.y - 1.55, tmp.z); bigCone.rotation.set(0, 0, Math.sin(t * 1.3) * 0.04); }
    // train
    tz += dt * 24; if (tz > 520) tz = -330; train.position.z = tz; W.trainD = Math.hypot(player.x + 65, clamp(player.z, tz, tz + 46) - player.z);
    // cars obey signals and pedestrians, which is optimistic for Glasgow
    for (const a of cars) {
      let v = a.max; const x = a.g.position.x, ahead = (px) => (px - x) * a.dir;
      if (!ph.includes('g')) { const s = ahead(a.dir > 0 ? -18.8 : -9.2); if (s > 1.5 && s < 14) v = Math.min(v, s < 3 ? 0 : s * 0.7); }
      const pd = ahead(player.x); if (Math.abs(player.z - a.z) < 1.9 && pd > -1 && pd < 11) v = Math.min(v, pd < 4.2 ? 0 : (pd - 4) * 1.2);
      for (const o of cars) if (o !== a && o.z === a.z) { const d = ahead(o.g.position.x); if (d > 0 && d < 14) v = Math.min(v, d < 6 ? 0 : d - 5); }
      a.v = damp(a.v, v, v < a.v ? 5 : 1.2, dt); a.g.position.x += a.v * a.dir * dt; if (a.g.position.x * a.dir > 125) a.g.position.x = -125 * a.dir;
    }
    for (const w of walkers) { const p = w.g.position; const near = Math.hypot(p.x - player.x, p.z - player.z) < 1; if (!near) { p.x += w.v * w.dir * dt; w.ph += dt * w.v * 4.4; } if (Math.abs(p.x) > 57) { w.dir = -Math.sign(p.x); w.g.rotation.y = w.dir * Math.PI / 2; } p.y = Math.abs(Math.sin(w.ph)) * 0.04; w.legs[0].rotation.x = near ? 0 : Math.sin(w.ph) * 0.5; w.legs[1].rotation.x = -w.legs[0].rotation.x; }
    for (const q of gulls) { const a = t * 0.22 + q.ph; q.g.position.set(q.cx + Math.cos(a) * q.r, q.y + Math.sin(t * 0.5 + q.ph) * 1.5, q.cz + Math.sin(a) * q.r); q.g.rotation.set(0, -a, 0.25); const f = Math.sin(t * 5 + q.ph) * 0.4 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.7 + q.ph))) + 0.15; q.wings[0].rotation.z = -f; q.wings[1].rotation.z = f; }
  };
  W.walkers = walkers;
  return W;
}
