// All sound is synthesised: rain, river, footsteps, machinery and interface.
import { clamp } from './kit.js';
let ac, master, noise, rainG, humG, trainG, craneG;
export const audio = {
  on: true,
  start() {
    if (ac) { ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); master = ac.createGain(); master.gain.value = this.on ? 0.8 : 0;
    const lim = ac.createDynamicsCompressor(); master.connect(lim).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q, v) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.value = v; s.connect(b).connect(g).connect(master); s.start(0, Math.random() * 3); return g; };
    rainG = [loop('bandpass', 2600, 0.4, 0.05), loop('highpass', 6500, 0.3, 0.012)]; humG = loop('lowpass', 150, 0.6, 0.13); trainG = loop('lowpass', 260, 2.5, 0); craneG = loop('bandpass', 320, 6, 0);
  },
  mute(m) { this.on = !m; if (ac) master.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.05); },
  tone(f, dur = 0.1, o = {}) {
    if (!ac || !this.on) return; const t = ac.currentTime + (o.at || 0), s = ac.createOscillator(), g = ac.createGain(); s.type = o.type || 'triangle'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v || 0.1, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(g).connect(master); s.start(t); s.stop(t + dur + 0.03);
  },
  hit(f, dur, v, type = 'lowpass', at = 0) { if (!ac || !this.on) return; const t = ac.currentTime + at, s = ac.createBufferSource(); s.buffer = noise; const b = ac.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(40, f * 0.3), t + dur); const g = ac.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(master); s.start(t, Math.random() * 2); s.stop(t + dur); },
  step(run) { this.hit(run ? 900 : 700, 0.09, 0.14); this.hit(3800, 0.05, 0.025, 'bandpass'); },
  key() { this.hit(3000, 0.025, 0.06, 'bandpass'); },
  click() { this.tone(620, 0.05, { v: 0.07 }); },
  open() { this.tone(330, 0.09, { v: 0.09 }); this.tone(495, 0.12, { v: 0.09, at: 0.07 }); },
  bad() { this.tone(170, 0.22, { type: 'sawtooth', v: 0.07, to: 110 }); },
  good() { this.tone(660, 0.1, { v: 0.09 }); this.tone(880, 0.16, { v: 0.09, at: 0.08 }); },
  scan() { this.tone(190, 1.1, { type: 'sine', v: 0.16, to: 1250 }); this.hit(500, 1, 0.09, 'bandpass'); },
  win() { [392, 494, 587, 784, 988].forEach((f, i) => { this.tone(f, 0.5, { v: 0.1, at: i * 0.09 }); this.tone(f / 2, 0.5, { v: 0.06, type: 'square', at: i * 0.09 }); }); },
  wheeze() { for (let i = 0; i < 9; i++) { this.tone(i % 2 ? 105 : 82, 1, { type: 'sawtooth', v: 0.05, to: i % 2 ? 185 : 145, at: i * 1.15 }); this.hit(700, 1, 0.06, 'bandpass', i * 1.15); } },
  boom() { this.hit(420, 1.1, 0.32); this.hit(5200, 0.7, 0.03, 'highpass', 0.15); },
  gull() { for (let i = 0; i < 3; i++) this.tone(1250, 0.17, { type: 'sawtooth', v: 0.014, to: 780, at: i * 0.23 }); },
  frame(W, craneSpeed) {
    if (!ac) return; const t = ac.currentTime, r = W.rain;
    rainG[0].gain.setTargetAtTime(0.055 * r, t, 0.2); rainG[1].gain.setTargetAtTime(0.014 * r, t, 0.2); trainG.gain.setTargetAtTime(0.5 * Math.pow(clamp(1 - W.trainD / 75, 0, 1), 2), t, 0.1); craneG.gain.setTargetAtTime(craneSpeed ? 0.2 : 0, t, 0.08);
    if (Math.random() < 0.0009) this.gull();
  },
};
