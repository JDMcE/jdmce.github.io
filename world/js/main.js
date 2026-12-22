import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { G, clamp, lerp, damp, ease } from './kit.js';
import { makeSky, makeGround, makeWater, makeRain, Mirror, Fireworks, FOG, FOG_D } from './env.js';
import { buildCity } from './city.js';
import { Player } from './player.js';
import { HACKS, ORDER, h } from './hacks.js';
import { audio } from './audio.js';

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('jdmce-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('jdmce-' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

// ---------------------------------------------------------------- renderer and quality
// 3 high, 2 medium, 1 low, 0 basic. Steps down on its own if frames are slow.
const TIERS = [{ px: 0.8, ref: 0, bloom: 0, rain: 500 }, { px: 1, ref: 0.3, bloom: 0, rain: 900 }, { px: 1.4, ref: 0.4, bloom: 0.5, rain: 1500 }, { px: 1.75, ref: 0.6, bloom: 0.5, rain: 2600 }];
let q = params.has('q') ? clamp(+params.get('q') | 0, 0, 3) : touch ? 2 : 3;
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;
const scene = new THREE.Scene(); scene.background = null; scene.fog = new THREE.FogExp2(FOG, FOG_D);
const cam = new THREE.PerspectiveCamera(55, 1, 0.2, 900);
scene.add(new THREE.HemisphereLight('#6f9fb8', '#2c2018', 1.0));
const moon = new THREE.DirectionalLight('#8fb4c8', 0.35); moon.position.set(0.45, 0.6, 0.6); scene.add(moon);

await Promise.race([Promise.all(['600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"', '600 20px "IBM Plex Mono"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
const mirror = new Mirror(TIERS[q].ref);
const W = buildCity(scene);
const sky = makeSky(), ground = makeGround(mirror, q === 3), water = makeWater(mirror), rain = makeRain(TIERS[3].rain), fire = new Fireworks();
scene.add(sky, ground, water, rain, fire.mesh); mirror.hide.push(ground, water, rain);
const player = new Player(scene); player.pos.set(-24, 0, 19.6); player.face = 2.1;
W.camBoxes = [...W.boxes.map((b) => ({ ...b, y0: 0 })), { x0: -58, x1: -23, z0: -24, z1: 5.2, y0: 4, h: 21 }, { x0: 23, x1: 58, z0: -24, z1: 5.2, y0: 4, h: 21 }];

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 2 : 4 });
const composer = new EffectComposer(renderer, rt), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.6, 1);
composer.addPass(new RenderPass(scene, cam)); composer.addPass(bloom); composer.addPass(new OutputPass());

let VW = 1, VH = 1;
function resize() {
  VW = innerWidth; VH = innerHeight; const T = TIERS[q], px = Math.min(devicePixelRatio || 1, T.px);
  renderer.setPixelRatio(px); renderer.setSize(VW, VH, false); composer.setPixelRatio(px); composer.setSize(VW, VH);
  if (T.bloom) bloom.setSize(VW * px * T.bloom * 1.4, VH * px * T.bloom * 1.4);
  mirror.scale = T.ref; mirror.size(VW * px, VH * px); if (mirror.scale !== T.ref || mirror.enabled !== T.ref > 0) mirror.setScale(T.ref);
  rain.geometry.setDrawRange(0, T.rain * 6);
  cam.aspect = VW / VH; cam.fov = VW < VH ? 68 : 54; cam.updateProjectionMatrix();
  const ph = VH * px / (2 * Math.tan(cam.fov * Math.PI / 360)); W.halo3.userData.u.uH.value = ph; fire.u.uH.value = ph;
}
function setQ(n) { q = clamp(n, 0, 3); resize(); mirror.setScale(TIERS[q].ref); }
addEventListener('resize', resize); setQ(q);

// ---------------------------------------------------------------- state
let mode = 'title', target = null, zone = null, scanT = -1, camYaw = 0.55, camPitch = 0.24, camDist = 6.4, dragAge = 9, last = performance.now(), T = 0, cine = null, shift = 0, lift = 0, craneSpeed = 0;
let flags = store.get('flags', []).filter((f) => ORDER.includes(f)); let finaleT = -1;
const camPos = new THREE.Vector3(-30, 4, 27), camLook = new THREE.Vector3(12, 9, 2), V = new THREE.Vector3(), V2 = new THREE.Vector3();

const SPOTS = [
  { id: 'network', x: -20.3, z: 7.7, y: 1.6, verb: 'Hack', name: 'the traffic controller', cam: [-19.4, 1.75, 9.6], look: [-20.4, 1.1, 6.6] },
  { id: 'web', x: 19.4, z: -8.5, y: 1.9, verb: 'Hack', name: 'the billboard', cam: [9, 3, -2.5], look: [22, 7.4, -8.6] },
  { id: 'ad', x: -14.5, z: -15.2, y: 3.4, verb: 'Hack', name: 'the polis box', cam: [-11.5, 2.1, -11.8], look: [-14.5, 1.6, -17] },
  { id: 'cloud', x: -43, z: 24.6, y: 2.6, verb: 'Hack', name: 'the cloud', cam: [-34.5, 2.6, 28.2], look: [-43, 5, 23] },
  { id: 'mobile', x: -8, z: 20.1, y: 3.2, verb: 'Hack', name: 'the phone box', cam: [-4.7, 2.2, 18], look: [-8, 1.5, 21.5] },
  { id: 'crane', x: 36, z: 27, y: 2.2, verb: 'Hack', name: 'the crane' },
  { id: 'pc', x: -36.4, z: -2.3, y: 1.9, verb: 'Use', name: 'John’s computer', cam: [-36.4, 1.5, -2.9], look: [-36.4, 1.32, -4.8] },
  { id: 'tetris', x: 35.5, z: -3.3, y: 2.4, verb: 'Play', name: 'Tetris', cam: [35.5, 1.62, -3.2], look: [35.5, 1.42, -4.7] },
  { id: 'about', x: -31.2, z: -1.4, y: 2.9, verb: 'Read', name: 'the noticeboard', cam: [-33.4, 2, -1.4], look: [-30.1, 2, -1.4] },
  { id: 'duke', x: 0, z: -8.3, y: 1.6, verb: 'Read', name: 'the plaque', cam: [-3, 2.4, -4.4], look: [0, 4.4, -12] },
];
const spot = (id) => SPOTS.find((s) => s.id === id);

// ---------------------------------------------------------------- interface
const panel = $('panel'), body = $('panel-body');
function setFlags() {
  $('cones').replaceChildren(...ORDER.map((id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', flags.includes(id) ? 'on' : ''); s.innerHTML = '<path d="M3 20h18v2H3zM10.6 3h2.8l1.4 5H9.2zM8.4 11h7.2l1.1 4H7.3zM6.8 17h10.4l.6 2H6.2z"/>'; return s; }));
  $('count').textContent = `${flags.length} of 6 hacked`; for (const id of ORDER) W.own[id] = flags.includes(id);
  if (W.own.crane) { W.coneMesh.visible = true; player.cone.visible = true; }
}
let returnFocus = null;
function openPanel(title, kind, cls) { panel.className = cls || ''; panel.hidden = false; $('panel-kind').textContent = kind || ''; $('panel-title').textContent = title; body.replaceChildren(); body.scrollTop = 0; document.body.dataset.mode = 'panel'; returnFocus = document.activeElement; keys.clear(); stick.x = stick.y = 0; audio.open(); }
function closePanel() { if (panel.hidden) return; panel.hidden = true; body.replaceChildren(); $('hint').hidden = true; mode = 'play'; target = null; document.body.dataset.mode = 'play'; last = performance.now(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); }
$('panel-close').onclick = () => { audio.click(); closePanel(); };

function interact(s) {
  if (!s || mode !== 'play') return;
  if (s.id === 'crane') { flags.length - (flags.includes('crane') ? 1 : 0) >= 5 ? startCrane() : locked(s); return; }
  if (s.id === 'pc') return frame(s, 'John’s computer', 'classic.html');
  if (s.id === 'tetris') return frame(s, 'Tetris', 'tgm/index.html?cabinet');
  mode = 'focus'; target = s;
  if (s.id === 'about') return about();
  if (s.id === 'duke') { openPanel('The Duke', 'Local history', 'small'); body.append(h('p', {}, 'For decades, somebody has kept putting a traffic cone on the head of Glasgow’s Duke of Wellington statue. The council removes it. It comes back.'), h('p', {}, flags.includes('crane') ? 'Order has been restored. You did that.' : 'His head is currently bare, which is a public disgrace. The crane on the quay could reach him.')); return; }
  const H = HACKS[s.id]; openPanel(H.name, H.skill, 'hack');
  const first = H.build(body, () => win(s.id)); let n = 0; const hb = $('hint'); hb.hidden = false; hb.textContent = 'Hint'; const ht = h('p', { class: 'hint', role: 'status' }); body.append(ht);
  hb.onclick = () => { audio.click(); ht.textContent = H.hints[Math.min(n, 2)]; n++; hb.textContent = n >= 3 ? 'Solution shown' : 'Another hint'; ht.scrollIntoView({ block: 'nearest' }); };
  if (first && !touch) setTimeout(() => first.focus({ preventScroll: true }), 60);
}
function locked() { target = null; mode = 'focus'; openPanel('The crane', 'Locked', 'small'); const left = ORDER.slice(0, 5).filter((f) => !flags.includes(f)); body.append(h('p', {}, `The control system is behind five other networks, and ${left.length === 1 ? 'one is' : left.length + ' are'} still standing. Still to hack:`), h('ul', {}, left.map((f) => h('li', {}, `${HACKS[f].name} (${HACKS[f].skill})`))), h('button', { class: 'go', onclick: () => { closePanel(); scan(); } }, 'Scan for them')); }
function frame(s, title, src) {
  mode = 'focus'; target = s;
  setTimeout(() => { if (target !== s) return; openPanel(title, '', 'screen'); const f = h('iframe', { src, title, allow: 'autoplay; fullscreen' }); body.append(f); f.addEventListener('load', () => { f.focus(); try { f.contentWindow.focus(); } catch { /* ignore */ } }); }, calm ? 50 : 650);
}
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'jdmce-exit') closePanel(); });
function about() { openPanel('John', 'Penetration tester, Glasgow', 'about'); body.append($('about-src').content.cloneNode(true)); }
$('b-about').onclick = () => { if (mode === 'play') { mode = 'focus'; target = null; about(); } };
$('b-help').onclick = () => { if (mode !== 'play') return; mode = 'focus'; target = null; openPanel('How to play', '', 'small'); help(); };
function help() {
  body.append(h('p', {}, 'Find six things to hack around the quay. Each one uses a real technique, and each one changes the city.'),
    h('dl', {}, ...(touch ? [['Left thumb', 'Walk. Push further to run'], ['Right thumb', 'Look around'], ['Buttons', 'Hack or use what is in front of you, and scan']] : [['W A S D or arrows', 'Walk. Hold Shift to run'], ['Drag', 'Look around. Scroll to zoom'], ['E', 'Hack or use'], ['Q', 'Scan for things to hack'], ['Space', 'Jump, for morale']]).flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])),
    h('label', { class: 'slide', for: 'qual' }, 'Graphics quality'), (() => { const s = h('select', { id: 'qual', onchange: () => { auto = false; setQ(+s.value); } }, ...['Basic', 'Low', 'Medium', 'High'].map((n, i) => h('option', { value: i, selected: i === q }, n))); return s; })(),
    h('button', { class: 'plain', onclick: (e) => { const b = e.currentTarget; if (b.dataset.sure) { store.set('flags', []); location.reload(); } else { b.dataset.sure = 1; b.textContent = 'Tap again to un-hack the city'; } } }, 'Start again'));
}
$('b-sound').onclick = () => { audio.start(); audio.mute(audio.on); store.set('mute', !audio.on); soundLabel(); };
const soundLabel = () => { $('b-sound').textContent = audio.on ? 'Sound on' : 'Sound off'; $('b-sound').setAttribute('aria-pressed', audio.on); };
audio.on = !store.get('mute', false); soundLabel();

let toastT = 0; function toast(t, s = 5) { $('toast').textContent = t; $('toast').classList.add('on'); toastT = s; }

// ---------------------------------------------------------------- wins: watch the city change, then explain
const SHOTS = {
  network: { from: [-34, 5.5, 13.5], to: [-27, 4, 13], look: [0, 3.2, 10.5], d: 5, go: () => { W.party = 9; } },
  web: { from: [-2, 3, 0], to: [6, 4, -5], look: [22.6, 8.6, -8.5], d: 5 },
  ad: { from: [2, 2.6, -3], to: [0, 2, -4], look: null, d: 7, go: () => { W.boxT = 0; audio.wheeze(); } },
  cloud: { from: [-30, 3, 19], to: [-26, 3.4, 21], look: [22, 26, -40], d: 7 },
  mobile: { from: [-14, 3.4, 20], to: [-15, 3.8, 27], look: [-17, 32, 116], d: 5.5 },
  crane: { from: [-9, 5, 4], to: [6, 3, 6], look: [0, 9, -14], d: 11 },
};
function win(id) {
  const fresh = !flags.includes(id); if (fresh) { flags.push(id); store.set('flags', flags); }
  closePanel(); setFlags(); audio.win(); const s = SHOTS[id]; if (s.go) s.go(); if (id === 'crane') finaleT = 0;
  mode = 'cine'; document.body.dataset.mode = 'cine'; cine = { ...s, t: 0, id }; $('skip').hidden = false;
}
function endCine() { if (!cine) return; const id = cine.id; cine = null; $('skip').hidden = true; mode = 'focus'; target = null; card(id); }
$('skip').onclick = endCine;
function card(id) {
  const H = HACKS[id], end = id === 'crane'; openPanel(end ? 'The whole city is yours' : `${H.name}: hacked`, end ? 'All six' : `${H.skill}, ${flags.length} of 6`, 'small win');
  body.append(...[h('p', { class: 'lead' }, H.did), h('h3', {}, 'How to stop it'), h('p', {}, H.fix), h('h3', {}, end ? 'Seriously, though' : 'In real life'), h('p', {}, H.real),
    end ? h('p', {}, h('a', { class: 'go', href: 'https://www.linkedin.com/in/john-mcewan/', target: '_blank', rel: 'noopener' }, 'Message John on LinkedIn')) : null,
    h('button', { class: end ? 'plain' : 'go', onclick: () => { audio.click(); closePanel(); if (!end && flags.length === 5 && !flags.includes('crane')) toast('The crane is unlocked. The Duke is waiting.', 8); } }, end ? 'Keep exploring' : 'Back to the street')].filter(Boolean));
}

// ---------------------------------------------------------------- crane minigame
const cr = { drop: false, t: 0, msg: '' }; const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.7, 0.1), transparent: true, opacity: 0.75, depthWrite: false })); laser.visible = false; scene.add(laser);
const ringM = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.8, 0.1), side: THREE.DoubleSide, transparent: true, depthTest: false })); ringM.rotation.x = -Math.PI / 2; ringM.visible = false; scene.add(ringM);
function startCrane() { mode = 'crane'; document.body.dataset.mode = 'crane'; W.crane.hold = true; W.crane.drop = 0; W.crane.len = 15; if (flags.includes('crane')) { W.crane.ang = 3.2; W.crane.tr = 34; } cr.drop = false; cr.msg = ''; laser.visible = ringM.visible = true; keys.clear(); audio.open(); }
function endCrane() { mode = 'play'; document.body.dataset.mode = 'play'; laser.visible = ringM.visible = false; craneSpeed = 0; held.clear(); }
const held = new Set();
for (const b of document.querySelectorAll('[data-crane]')) { const k = b.dataset.crane; const on = (e) => { e.preventDefault(); if (k === 'drop') dropCone(); else if (k === 'quit') endCrane(); else held.add(k); }; b.addEventListener('pointerdown', on); b.addEventListener('contextmenu', (e) => e.preventDefault()); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => held.delete(k)); b.addEventListener('click', (e) => { if (e.detail === 0 && (k === 'drop' || k === 'quit')) on(e); }); }
function dropCone() { if (!cr.drop) { cr.drop = true; cr.t = 0; audio.click(); } }
function craneTick(dt) {
  const c = W.crane, k = (a, ...b) => held.has(a) || b.some((x) => keys.has(x)); craneSpeed = 0;
  if (!cr.drop) { const s = (k('left', 'KeyA', 'ArrowLeft') ? 1 : 0) - (k('right', 'KeyD', 'ArrowRight') ? 1 : 0), r = (k('out', 'KeyW', 'ArrowUp') ? 1 : 0) - (k('in', 'KeyS', 'ArrowDown') ? 1 : 0); cr.vs = damp(cr.vs || 0, s * 0.17, 4, dt); cr.vr = damp(cr.vr || 0, r * 7, 5, dt); c.ang = clamp(c.ang + cr.vs * dt, 1.6, 4.4); c.tr = clamp(c.tr + cr.vr * dt, 10, 55); craneSpeed = s || r ? 1 : 0; }
  W.hookPos(V); const dx = V.x - W.HEAD.x, dz = V.z - W.HEAD.z, off = Math.hypot(dx, dz);
  if (cr.drop) {
    cr.t += dt; const tgt = off < 1 ? V.y + c.drop - W.HEAD.y - 1.45 : V.y + c.drop - 3.2; c.drop = Math.min(tgt, c.drop + dt * (4 + cr.t * 8)); craneSpeed = 1;
    if (c.drop >= tgt - 0.01) { if (off < 1) { c.hold = false; W.bigCone.position.set(W.HEAD.x + 0.02, W.HEAD.y - 0.05, W.HEAD.z); W.bigCone.rotation.set(0.05, 0.3, -0.09); audio.hit(900, 0.2, 0.3); endCrane(); c.drop = 0; return win('crane'); } cr.drop = false; cr.back = true; audio.bad(); cr.msg = `Missed by ${off.toFixed(1)} m. The Duke remains unimpressed.`; }
  } else if (c.drop > 0) c.drop = Math.max(0, c.drop - dt * 14);
  const gy = off < 1.6 ? W.HEAD.y + 0.3 : 0.1, L = V.y - 1.5 - gy; laser.position.set(V.x, gy + L / 2, V.z); laser.scale.y = Math.max(0.01, L); ringM.position.set(W.HEAD.x, W.HEAD.y + 0.35, W.HEAD.z);
  $('crane-read').textContent = cr.msg && c.drop > 0 ? cr.msg : off < 1 ? 'Over the target. Drop it.' : `${off.toFixed(1)} m from the Duke’s head`; $('crane-read').className = off < 1 ? 'ok' : '';
  // look along the jib from above and behind the load, always keeping the Duke in frame
    const far = (15 + off * 0.8) * (VW < VH ? 1.35 : 1); wantLook.set(W.HEAD.x + dx * 0.5, 7.5, W.HEAD.z + dz * 0.5); wantPos.copy(wantLook).addScaledVector(V2.set(0.5, 0.5, 0.7).normalize(), far);
}

// ---------------------------------------------------------------- scan
const tags = new Map(); for (const s of SPOTS) { const e = h('button', { class: 'tag', tabindex: '-1', type: 'button' }, h('b', {}, ''), h('span', {})); e.onclick = () => { if (zone === s) interact(s); }; $('tags').append(e); tags.set(s.id, e); }
function scan() { if (mode !== 'play' || (scanT >= 0 && scanT < 1.2)) return; scanT = 0; G.uScanPos.value.copy(player.pos); audio.scan(); }
function drawTags() {
  const placed = [];
  for (const s of SPOTS) {
    const e = tags.get(s.id), d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z), hack = ORDER.includes(s.id), done = flags.includes(s.id); const scanOn = scanT >= 0 && scanT < 9 && scanT * 46 > d;
    const show = mode === 'play' && (scanOn || (hack && !done && d < 26) || (!hack && d < 12)) && zone !== s; if (!show) { if (e.style.display !== 'none') e.style.display = 'none'; continue; }
    V.set(s.x, s.y + 0.8, s.z).project(cam); let x = (V.x * 0.5 + 0.5) * VW, y = (-V.y * 0.5 + 0.5) * VH; const behind = V.z > 1; if (behind) { x = VW - x; y = VH - 90; }
    const off = behind || x < 40 || x > VW - 40 || y < 90 || y > VH - 60; if (off && !scanOn) { e.style.display = 'none'; continue; }
    x = clamp(x, 92, VW - 92); y = clamp(y, 110, VH - (touch ? 190 : 80));
    if (scanOn) { const dir = y > VH * 0.55 ? -37 : 37; for (let i = 0; i < placed.length; i++) if (Math.abs(placed[i][0] - x) < 170 && Math.abs(placed[i][1] - y) < 36) { y = placed[i][1] + dir; i = -1; } placed.push([x, y]); }
    e.style.display = 'flex'; e.className = 'tag' + (scanOn ? ' full' : '') + (done ? ' done' : hack ? ' hack' : ''); e.firstChild.textContent = hack ? HACKS[s.id].name + (done ? ': done' : '') : { pc: 'Computer', tetris: 'Tetris', about: 'Who is John?', duke: 'The Duke' }[s.id]; e.lastChild.textContent = Math.round(d) + ' m'; e.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`;
  }
}

// ---------------------------------------------------------------- input
const keys = new Set(), stick = { id: null, x: 0, y: 0 }, look = { id: null }; let pinch = 0; const cv = $('gl');
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
  if (e.code === 'Escape') { if (cine) endCine(); else if (mode === 'crane') endCrane(); else if (!panel.hidden) closePanel(); return; }
  if (!panel.hidden || typing || mode === 'title') return; if (/^(Arrow|Space)/.test(e.code)) { if (e.code !== 'Space' || e.target === document.body || mode === 'crane') e.preventDefault(); } if (e.repeat) return; keys.add(e.code);
  if (mode === 'crane') { if (e.code === 'Space' && e.target.tagName !== 'BUTTON') dropCone(); return; }
  if (mode === 'cine') { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); endCine(); } return; }
  if (e.code === 'KeyE') { e.preventDefault(); interact(zone); } else if (e.code === 'Enter' && e.target === document.body) interact(zone); else if (e.code === 'KeyQ') scan(); else if (e.code === 'Space' && e.target === document.body) player.jump();
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); held.clear(); });
cv.addEventListener('pointerdown', (e) => { if (mode !== 'play') return; if (document.activeElement !== document.body) document.activeElement.blur(); if (e.pointerType === 'touch' && e.clientX < VW * 0.45 && stick.id == null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; const s = $('stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); } else if (look.id == null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; } try { cv.setPointerCapture(e.pointerId); } catch { /* gone */ } });
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId === stick.id) { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } stick.x = m < 0.12 ? 0 : x; stick.y = m < 0.12 ? 0 : y; stick.run = m > 1.25; $('knob').style.transform = `translate(${x * 34}px,${y * 34}px)`; }
  else if (e.pointerId === look.id) { const k = e.pointerType === 'touch' ? 0.0062 : 0.0044; camYaw -= (e.clientX - look.x) * k; camPitch = clamp(camPitch + (e.clientY - look.y) * k, -0.32, 1.15); look.x = e.clientX; look.y = e.clientY; dragAge = 0; }
});
const up = (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; stick.run = false; $('stick').classList.remove('on'); $('knob').style.transform = ''; } if (e.pointerId === look.id) look.id = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('wheel', (e) => { if (mode === 'play') { camDist = clamp(camDist * (1 + Math.sign(e.deltaY) * 0.09), 3, 13); } e.preventDefault(); }, { passive: false });
$('act').onclick = () => interact(zone); $('b-scan').onclick = scan;

// ---------------------------------------------------------------- cameras
const wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
function clip(from, to) { // shorten the boom where a building is in the way
  let t = 1; const d = [to.x - from.x, to.y - from.y, to.z - from.z], o = [from.x, from.y, from.z];
  for (const b of W.camBoxes) { let a = 0, z = 1; const lo = [b.x0 - 0.3, b.y0 - 0.1, b.z0 - 0.3], hi = [b.x1 + 0.3, b.h, b.z1 + 0.3]; for (let i = 0; i < 3 && a <= z; i++) { if (Math.abs(d[i]) < 1e-6) { if (o[i] < lo[i] || o[i] > hi[i]) a = 2; continue; } let p = (lo[i] - o[i]) / d[i], r = (hi[i] - o[i]) / d[i]; if (p > r) [p, r] = [r, p]; a = Math.max(a, p); z = Math.min(z, r); } if (a <= z && a > 0.02) t = Math.min(t, a); }
  return t;
}
let boom = 1;
function camera(dt) {
  let k = 7, wantShift = 0; const wantLift = !panel.hidden && !panel.classList.contains('screen') && VW <= 700 ? 0.3 : mode === 'title' && VW <= 700 ? 0.16 : mode === 'crane' ? 0.14 : 0;
  if (mode === 'title') { const a = calm ? 0 : Math.sin(T * 0.09) * 4; wantPos.set(-24 + a, 2.6, 27.2); wantLook.set(16 + a * 0.4, 9.5, 2); k = 3; wantShift = VW > 900 ? -0.13 : 0; }
  else if (mode === 'crane') k = 3.2;
  else if (mode === 'cine' && cine) { const s = cine, e = ease(clamp(s.t / s.d, 0, 1)); wantPos.fromArray(s.from).lerp(V2.fromArray(s.to), e); if (s.look) wantLook.fromArray(s.look); else wantLook.copy(W.box.position).add(V2.set(0, 1.5, 0)); k = s.t < dt * 1.5 ? 1e3 : 6; }
  else if (target && target.cam) { wantPos.fromArray(target.cam); wantLook.fromArray(target.look); k = 5; wantShift = !panel.hidden && !panel.classList.contains('screen') && VW > 900 ? 0.22 : 0; if (VW < VH) { V.subVectors(wantPos, wantLook); wantPos.copy(wantLook).addScaledVector(V, target.id === 'pc' || target.id === 'tetris' ? 1.15 : 1.35); } }
  else {
    const p = player.pos, cp = Math.cos(camPitch); V.set(p.x, p.y + 1.55, p.z); wantPos.set(V.x + Math.sin(camYaw) * cp * camDist, V.y + Math.sin(camPitch) * camDist, V.z + Math.cos(camYaw) * cp * camDist);
    if (wantPos.y < 0.35) wantPos.y = 0.35; const t = clip(V, wantPos); boom = t < boom ? t : damp(boom, t, 4, dt); wantPos.lerpVectors(V, wantPos, Math.max(0.12, boom)); wantLook.set(p.x, p.y + 1.7 + 0.25 * camDist / 6, p.z); k = 14;
  }
  const f = 1 - Math.exp(-k * dt); camPos.lerp(wantPos, f); camLook.lerp(wantLook, f); shift = damp(shift, wantShift, 4, dt); lift = damp(lift, wantLift, 4, dt);
  if (window.__c) { camPos.fromArray(window.__c[0]); camLook.fromArray(window.__c[1]); }
  cam.position.copy(camPos); cam.lookAt(camLook); if (Math.abs(shift) + lift > 0.002) cam.setViewOffset(VW, VH, shift * VW, lift * VH, VW, VH); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
}

// ---------------------------------------------------------------- attract mode on the arcade cabinet: the real engine, played by a small bot
let bot = null;
function loadBot() {
  bot = { ready: false }; let ch = Promise.resolve(); for (const f of ['core', 'modes', 'render']) ch = ch.then(() => new Promise((ok, no) => document.head.append(h('script', { src: `tgm/js/${f}.js`, onload: ok, onerror: no }))));
  ch.then(() => { const TGM = window.TGM; bot.r = new TGM.Renderer(W.arcade.cv); W.arcade.cv.width = 320; W.arcade.cv.height = 370; bot.r.ctx.setTransform(0.5, 0, 0, 0.5, 0, 0); bot.ready = true; }).catch(() => {});
}
function plan(g) {
  let best = null; const p = g.piece; for (let r = 0; r < 4; r++) for (let x = -2; x < 10; x++) { if (g.collides(p.type, r, x, p.y)) continue; let y = p.y; while (!g.collides(p.type, r, x, y + 1)) y++; const cells = g.rule.shapes[p.type][r].map(([a, b]) => [x + a, y + b]), set = new Set(cells.map((c) => c[0] + ',' + c[1])); let holes = 0, agg = 0, bump = 0, lines = 0, prev = null; const full = (a, b) => g.field[b][a] || set.has(a + ',' + b); for (let a = 0; a < 10; a++) { let top = g.H; for (let b = 0; b < g.H; b++) { if (full(a, b)) { if (top === g.H) top = b; } else if (top < g.H) holes++; } const ht = g.H - top; agg += ht; if (prev != null) bump += Math.abs(prev - ht); prev = ht; } for (let b = 0; b < g.H; b++) { let n = 0; for (let a = 0; a < 10; a++) if (full(a, b)) n++; if (n === 10) lines++; } const s = lines * 7.6 - holes * 6 - agg * 0.51 - bump * 1.84; if (!best || s > best.s) best = { s, r, x }; } return best;
}
let botT = 0;
function botTick(dt) {
  if (Math.hypot(player.pos.x - 35.5, player.pos.z + 1) > 17 || mode === 'title') return; if (!bot) loadBot(); if (!bot.ready) return; botT += dt; if (botT < 1 / 24) return; const n = Math.min(4, Math.round(botT * 60)); botT = 0;
  if (!bot.g || (bot.g.state === 'over' && ++bot.o > 60)) { bot.g = new window.TGM.Game({ mode: 'ti-easy', rule: 'world' }); bot.p = null; bot.o = 0; }
  const g = bot.g; for (let i = 0; i < n; i++) { const inp = {}; if (g.state === 'active' && g.piece) { if (bot.p !== g.piece) { bot.p = g.piece; bot.plan = plan(g); bot.w = 0; } bot.w++; if (bot.plan && bot.w % 5 === 0) { const p = g.piece; if (p.rot !== bot.plan.r) inp.a = true; else if (p.x < bot.plan.x) inp.right = true; else if (p.x > bot.plan.x) inp.left = true; else if (bot.w > 24) inp.up = true; } if (bot.w > 160) inp.up = true; } g.step(inp); g.events.length = 0; }
  bot.r.draw(g, false); W.arcade.t.needsUpdate = true;
}

// ---------------------------------------------------------------- loop
player.step = (r) => audio.step(r); let auto = !params.has('q'), slow = 0, fast = 0, fwT = 0;
function tick(now) {
  requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; if (document.hidden) return; const dt = clamp(raw, 0.001, 0.05); 
  if (!panel.hidden && panel.classList.contains('screen')) return;      // a computer fills the screen: give it the whole GPU
  T += dt; G.uTime.value = T;
  if (auto && mode === 'play' && T > 6) { if (raw > 1 / 33 && raw < 0.4) slow += raw; else slow = Math.max(0, slow - raw * 0.7); if (slow > 2.2 && q > 0) { slow = 0; setQ(q - 1); } }
  let mx = 0, mz = 0, run = false;
  if (mode === 'play') {
    const k = (...c) => c.some((x) => keys.has(x)) ? 1 : 0; const ix = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x, iy = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + stick.y; run = keys.has('ShiftLeft') || keys.has('ShiftRight') || !!stick.run;
    const s = Math.sin(camYaw), c = Math.cos(camYaw); mx = ix * c + iy * s; mz = -ix * s + iy * c; dragAge += dt;
    if (dragAge > 1.2 && look.id == null && Math.abs(ix) > 0.1) camYaw -= clamp(ix, -1, 1) * dt * (touch ? 1 : 0.8); // drift round corners with the walker
  }
  player.update(dt, T, mx, mz, run, W);
  if (mode === 'crane') craneTick(dt);
  W.update(dt, T, player.pos); botTick(dt);
  if (cine) { cine.t += dt; if (cine.t > cine.d) endCine(); }
  if (scanT >= 0) { scanT += dt; G.uScanR.value = scanT < 3 ? scanT * 46 : -1; if (scanT > 9) scanT = -1; }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  // finale
  sky.userData.u.uClear.value = W.clear; sky.userData.u.uAurora.value = damp(sky.userData.u.uAurora.value, W.own.crane ? 1 : 0, 0.5, dt); rain.userData.u.uAmt.value = W.rain; rain.visible = W.rain > 0.02;
  if (finaleT >= 0) { finaleT += dt; fwT -= dt; if (fwT < 0) { fwT = 0.35 + Math.random() * 0.5; const c = ['#ff6a1c', '#ffd24a', '#3fe0a0', '#ff3a2a', '#8fd8ff'][Math.random() * 5 | 0]; fire.burst(-30 + Math.random() * 60, 34 + Math.random() * 20, -48 - Math.random() * 20, c); audio.boom(); } if (finaleT > 24) finaleT = -1; }
  if (mode === 'play') {
    let best = null, bd = 2.5; for (const s of SPOTS) { const d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z) - (s.id === 'duke' || s.id === 'crane' ? 0.8 : 0); if (d < bd) { bd = d; best = s; } }
    if (best !== zone) { zone = best; const a = $('act'); a.hidden = !best; if (best) { $('act-label').textContent = (flags.includes(best.id) ? 'Hack again: ' : best.verb + ' ') + best.name; } }
  }
  camera(dt); player.g.visible = !(target && ['pc', 'tetris', 'about'].includes(target.id)) && mode !== 'title';
  drawTags(); sky.position.set(cam.position.x, 0, cam.position.z);
  cam.updateMatrixWorld(); if (cam.position.y > 0) mirror.render(renderer, scene, cam);
  if (TIERS[q].bloom) composer.render(dt); else renderer.render(scene, cam);
  audio.frame(W, craneSpeed);
}

// ---------------------------------------------------------------- go
setFlags(); if (W.own.crane) { W.crane.hold = false; W.bigCone.position.set(W.HEAD.x + 0.02, W.HEAD.y - 0.05, W.HEAD.z); W.bigCone.rotation.set(0.05, 0.3, -0.09); } if (W.own.cloud) { W.rain = 0; W.clear = 1; G.uWet.value = 0.45; }
function enter() { audio.start(); audio.open(); mode = 'play'; document.body.dataset.mode = 'play'; $('title').inert = true; toast(flags.length ? 'Welcome back. The city remembers.' : touch ? 'Drag left to walk, right to look. Try Scan.' : 'WASD to walk, drag to look, Q to scan for things to hack.', 8); if (!flags.length) setTimeout(scan, 1600); $('enter').blur(); }
$('enter').onclick = enter; $('enter').disabled = false; $('enter').textContent = flags.length ? 'Back to the city' : 'Enter the city'; $('facts').onclick = () => { enter(); $('b-about').onclick(); };
document.body.classList.toggle('touch', touch); document.body.dataset.mode = 'title'; document.body.classList.add('ready');
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toast('The graphics card gave up. Reload the page to carry on.', 60); });
window.__w = { cam2(a, b) { window.__c = [a, b]; }, W, player, SPOTS, G, win, interact, spot, cam, get mode() { return mode; }, set yaw(v) { camYaw = v; }, set pitch(v) { camPitch = v; }, info: () => renderer.info, startCrane, setQ };
requestAnimationFrame(tick);
