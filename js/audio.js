// 音はすべてその場で合成する。琴・笛・太鼓・鈴。描いた線も琴の音になる
let A = null, master, music, sfx, rev, vol = .8;
const mtof = m => 440 * 2 ** ((m - 69) / 12), bufs = {};
const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90, 93];
const CH = [[43, 59, 62, 66, 69], [45, 57, 61, 64, 71], [42, 57, 61, 64, 69], [47, 59, 62, 66, 69]]; // G A F#m Bm：王道の進行
const MEL = [[71, 2], [74, 2], [76, 4], [78, 6], [76, 2], [76, 4], [74, 2], [76, 2], [81, 6], [0, 2], [78, 4], [76, 2], [74, 2], [69, 6], [71, 2], [71, 12], [0, 4], [71, 2], [74, 2], [76, 4], [78, 4], [81, 4], [83, 6], [81, 2], [78, 4], [76, 4], [78, 3], [76, 1], [74, 4], [76, 4], [78, 4], [74, 12], [0, 4]];
const MELAT = (() => { const m = {}; let s = 0; for (const [n, l] of MEL) { if (n) m[s] = [n, l]; s += l; } return m; })();
const CR = [[47, 59, 62, 66, 71], [43, 59, 62, 67, 71], [50, 57, 62, 66, 69], [45, 57, 61, 64, 69]]; // 墨龍：Bm G D A
let level = 0, step = 0, nextT = 0, on = false, duck = 1;

function pluck(m, bright = .5) { // カープラス・ストロング法の琴
  const key = m + '|' + bright; if (bufs[key]) return bufs[key]; const sr = A.sampleRate, n = Math.floor(sr * 1.9), b = A.createBuffer(1, n, sr), d = b.getChannelData(0), L = Math.round(sr / mtof(m)), r = new Float32Array(L); let p = 0;
  for (let i = 0; i < L; i++) { p = p * (1 - bright) + (Math.random() * 2 - 1) * bright; r[i] = p; } let k = 0; const damp = .4985 - Math.max(0, 60 - m) * .00005;
  for (let i = 0; i < n; i++) { const j = (k + 1) % L; const v = r[k]; d[i] = v * Math.min(1, i / 40) * 1.4; r[k] = (r[k] + r[j]) * damp; k = j; } let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= .8 / mx * (1 - i / n) ** .4; return bufs[key] = b;
}
function noise() { if (bufs.n) return bufs.n; const b = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return bufs.n = b; }
function env(g, t, a, peak, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
function out(g, bus, wet = .25, pan = 0) { let n = g; if (pan) { const p = A.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); n = p; } n.connect(bus); if (wet) { const w = A.createGain(); w.gain.value = wet; n.connect(w); w.connect(rev); } }
function koto(m, t, v = .5, bus = sfx, wet = .35, pan = 0, bright = .5) { const s = A.createBufferSource(), g = A.createGain(); s.buffer = pluck(m, bright); g.gain.value = v; s.connect(g); out(g, bus, wet, pan); s.start(t); }
function tone(type, f0, f1, t, a, d, v, bus = sfx, wet = .3, pan = 0) { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d); env(g, t, a, v, d); o.connect(g); out(g, bus, wet, pan); o.start(t); o.stop(t + a + d + .05); }
function hiss(type, f0, f1, q, t, a, d, v, bus = sfx, wet = .3, pan = 0) { const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = noise(); s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, t, a, v, d); s.connect(f); f.connect(g); out(g, bus, wet, pan); s.start(t, Math.random()); s.stop(t + a + d + .05); }
function taiko(t, v = .8, f = 78, bus = music) { tone('sine', f * 2.1, f * .8, t, .003, .42, v, bus, .3); hiss('lowpass', 900, 200, .5, t, .002, .07, v * .5, bus, .2); }
function flute(m, t, len, v, bus = music) { const o = A.createOscillator(), o2 = A.createOscillator(), g = A.createGain(), l = A.createOscillator(), lg = A.createGain(), f = mtof(m); o.type = 'sine'; o2.type = 'triangle'; o.frequency.setValueAtTime(f * .97, t); o.frequency.exponentialRampToValueAtTime(f, t + .07); o2.frequency.value = f * 2; const g2 = A.createGain(); g2.gain.value = .16; l.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * .009, t + Math.min(.5, len)); l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .06); g.gain.setValueAtTime(v * .85, t + len * .75); g.gain.linearRampToValueAtTime(.0001, t + len + .12); o.connect(g); o2.connect(g2); g2.connect(g); out(g, bus, .6); for (const x of [o, o2, l]) { x.start(t); x.stop(t + len + .2); } hiss('bandpass', f * 2, f * 2, 3, t, .02, len * .5, v * .16, bus, .4); }
function pad(ns, t, len, v) { for (const n of ns) for (const d of [-5, 5]) { const o = A.createOscillator(), g = A.createGain(), f = A.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = d; f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1100 + level * 260, t + len * .5); f.frequency.linearRampToValueAtTime(500, t + len); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + len * .3); g.gain.linearRampToValueAtTime(.0001, t + len * 1.12); o.connect(f); f.connect(g); out(g, music, .5); o.start(t); o.stop(t + len * 1.15); } }

function tick() {
  if (!A || !on || A.state !== 'running') return; const bpm = [76, 92, 100, 108, 132, 146][level], S = 60 / bpm / 4; if (nextT < A.currentTime - .5) nextT = A.currentTime + .05;
  while (nextT < A.currentTime + .18) {
    const t = nextT, s16 = step % 16, bar = Math.floor(step / 16) % 8, c = (level === 5 ? CR : CH)[bar % 4], r = Math.random;
    if (s16 === 0) { pad(c.slice(1), t, S * 16, .013 + level * .002); if (level) tone('triangle', mtof(c[0]), mtof(c[0]), t, .01, S * 6, .26, music, .1); }
    if (level && (s16 === 6 || s16 === 10)) tone('triangle', mtof(c[0] + (s16 === 10 ? 12 : 0)), mtof(c[0] + (s16 === 10 ? 12 : 0)), t, .01, S * 3, .2, music, .1);
    const arp = [1, 2, 3, 4, 3, 2, 4, 3]; if (step % 2 === 0 && (level || s16 % 4 === 0 || r() < .35)) koto(c[arp[(step / 2) % 8]] + 12, t, (.12 + r() * .06) * (level >= 4 ? .8 : 1), music, .4, Math.sin(step) * .5, .42);
    if (level >= 1 && s16 % 4 === 2) hiss('highpass', 7000, 7000, .7, t, .002, .05, .035, music, .1);
    if (level >= 2) { if (s16 === 0 || s16 === 10) taiko(t, .42); if (s16 === 7 && bar % 2) taiko(t, .26, 104); if (s16 === 4 || s16 === 12) hiss('bandpass', 1900, 1200, 1.4, t, .002, .11, .13, music, .25); }
    if (level >= 3 && step % 2) hiss('highpass', 8500, 8500, .7, t, .001, .03, .028, music, .05);
    if (level === 5) { if (step % 2 === 0) tone('sawtooth', mtof(c[0] - (s16 % 8 === 6 ? 0 : 12)), mtof(c[0] - 12), t, .004, S * 1.5, .075, music, .08); if (s16 === 0) { for (const n of [c[1], c[2], c[3]]) tone('sawtooth', mtof(n), mtof(n), t, .05, S * 9, .035, music, .6); if (bar % 4 === 0) { taiko(t, .7, 52); tone('sine', 98, 96, t, .01, 2.4, .10, music, .7); } } if (bar % 4 === 3 && s16 >= 8) taiko(t, .16 + (s16 - 8) * .04, 96 + (s16 % 3) * 26); }
    if (level >= 4) { if (s16 % 4 === 0) taiko(t, .4, 66); if (s16 === 14 || s16 === 15) taiko(t, .3, 120); if (s16 % 8 === 3) taiko(t, .22, 140); }
    const m = MELAT[step % 128]; if (m && (level >= 1 || Math.floor(step / 128) % 2 === 0)) flute(m[0] + (level >= 4 && bar > 3 ? 12 : 0), t, m[1] * S * .92, level ? .085 : .055);
    if (level >= 3 && m) koto(m[0], t, .16, music, .4, .3, .7);
    step++; nextT += S;
  }
}

let chO = null;
export const audio = {
  charge(on) { if (!A) return; const t = A.currentTime; if (chO) { const [o, o2, g] = chO; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .05); o.stop(t + .4); o2.stop(t + .4); chO = null; } if (on) { const o = A.createOscillator(), o2 = A.createOscillator(), g = A.createGain(), f = A.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.value = 92; o2.frequency.value = 276; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; g.gain.setTargetAtTime(.10, t, .3); o.connect(f); o2.connect(f); f.connect(g); out(g, sfx, .5); o.start(t); o2.start(t); chO = [o, o2, g, f]; } },
  chargeK(k) { if (!chO) return; const t = A.currentTime; chO[0].frequency.setTargetAtTime(92 + k * 128, t, .06); chO[1].frequency.setTargetAtTime(276 + k * 520, t, .06); chO[3].frequency.setTargetAtTime(500 + k * 2600, t, .06); },
  start() {
    if (A) { if (A.state === 'suspended') A.resume(); return; }
    try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const comp = A.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; master = A.createGain(); master.gain.value = vol; master.connect(comp); comp.connect(A.destination);
    music = A.createGain(); music.gain.value = .85; music.connect(master); sfx = A.createGain(); sfx.gain.value = .95; sfx.connect(master);
    rev = A.createConvolver(); const n = A.sampleRate * 2.4, b = A.createBuffer(2, n, A.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; } rev.buffer = b; const rg = A.createGain(); rg.gain.value = .55; rev.connect(rg); rg.connect(master);
    A.resume?.(); on = true; nextT = A.currentTime + .1; setInterval(tick, 50); document.addEventListener('visibilitychange', () => document.hidden ? A.suspend() : A.resume());
  },
  volume(v) { vol = v; if (A) master.gain.setTargetAtTime(v, A.currentTime, .05); }, level(l) { level = l; }, get ok() { return !!A; },
  pause(p) { if (A) p ? A.suspend() : A.resume(); },
  draw(i, pan) { if (A) koto(PENTA[(4 + i) % PENTA.length] + (i >= 10 ? 0 : 0), A.currentTime, .3, sfx, .5, pan, .6); },
  knot(n, q) { if (!A) return; const t = A.currentTime; [0, 2, 4].forEach((k, i) => koto(PENTA[3 + n * 2 + k] || 90, t + i * .045, .34, sfx, .6, 0, .75)); tone('sine', mtof(86 + n * 5), mtof(86 + n * 5), t + .1, .005, 1.1, .07 + q * .07, sfx, .8); hiss('bandpass', 2000, 7000, 2, t, .12, .3, .05, sfx, .5); },
  fizzle() { if (!A) return; const t = A.currentTime; koto(50, t, .3, sfx, .1, 0, .2); koto(51, t + .04, .25, sfx, .1, 0, .2); },
  fire(n) { if (!A) return; const t = A.currentTime; taiko(t, .7 + n * .12, 70, sfx); hiss('bandpass', 500, 5200, 1.1, t, .03, .3 + n * .1, .28, sfx, .4); tone('sawtooth', 220, 1300 + n * 300, t, .02, .22, .06, sfx, .4); if (n > 2) { tone('sine', 48, 30, t, .01, 1, .7, sfx, .3); [74, 78, 81, 86, 90].forEach((m, i) => koto(m, t + i * .03, .3, sfx, .7, 0, .8)); } },
  hit(id, pan = 0) { if (!A) return; const t = A.currentTime; ({ tri: () => { hiss('lowpass', 2600, 180, .7, t, .005, .8, .5, sfx, .3, pan); tone('sine', 110, 36, t, .004, .5, .5, sfx, .2, pan); }, sq: () => { for (let i = 0; i < 6; i++) tone('sine', 2200 + Math.random() * 2600, 2100 + Math.random() * 2400, t + i * .03, .002, .35, .06, sfx, .7, pan); hiss('highpass', 5000, 9000, 1, t, .003, .2, .12, sfx, .5, pan); }, bolt: () => { for (let i = 0; i < 3; i++) hiss('bandpass', 3800, 500, .8, t + i * .055, .002, .13, .42, sfx, .4, pan); tone('square', 70, 40, t, .004, .3, .1, sfx, .3, pan); }, spiral: () => { hiss('bandpass', 300, 1700, 2.2, t, .35, .8, .36, sfx, .4, pan); }, star: () => { for (let i = 0; i < 5; i++) tone('triangle', 2600 - i * 180, 700, t + i * .07, .004, .4, .06, sfx, .7, pan); tone('sine', 90, 40, t + .3, .004, .4, .4, sfx, .3, pan); }, circle: () => { [62, 69, 74, 78].forEach((m, i) => tone('sine', mtof(m), mtof(m), t + i * .06, .05, 1.4, .07, sfx, .8)); }, heart: () => { [81, 83, 86, 90, 93].forEach((m, i) => koto(m, t + i * .07, .3, sfx, .7, 0, .8)); } })[id]?.(); },
  unfold(i = 0) { if (!A) return; const t = A.currentTime; for (let k = 0; k < 7; k++) hiss('bandpass', 1500 + Math.random() * 3500, 2500, 1.8, t + k * .035 + Math.random() * .02, .002, .04, .16, sfx, .15); koto(PENTA[Math.min(13, 5 + i)], t + .05, .32, sfx, .6, 0, .6); },
  star() { if (!A) return; const t = A.currentTime; [90, 93, 98].forEach((m, i) => tone('sine', mtof(m), mtof(m), t + i * .06, .004, .9, .045, sfx, .9)); },
  hurt() { if (!A) return; const t = A.currentTime; tone('sine', 130, 44, t, .004, 1.3, .7, sfx, .5); hiss('lowpass', 1200, 90, .6, t, .003, .6, .5, sfx, .3); koto(49, t, .5, sfx, .5, 0, .3); koto(50, t, .5, sfx, .5, 0, .3); },
  block() { if (!A) return; const t = A.currentTime;[1, 2.76, 5.4].forEach((k, i) => tone('sine', 520 * k, 515 * k, t, .002, 1.4 / (i + 1), .12, sfx, .7)); },
  // 島の冒険
  blip(id) { if (!A) return; const f = { nagi: 330, chiyo: 620, koharu: 700, shizuku: 540, tokiwa: 210, subaru: 400, yosuga: 290, n: 0 }[id]; if (!f) return; const t = A.currentTime, k = f * (.94 + Math.random() * .14); tone('triangle', k, k * 1.04, t, .004, .045, .045, sfx, .12); },
  step(n) { if (!A) return; const t = A.currentTime; hiss('lowpass', 700 + Math.random() * 300, 240, .6, t, .003, .06, .07 * n, sfx, .08); if (n > 1) tone('sine', 110, 60, t, .003, .1, .09 * n, sfx, .1); },
  dash() { if (A) hiss('bandpass', 700, 3400, 1.1, A.currentTime, .03, .2, .22, sfx, .2); }, warn(pan) { if (!A) return; const t = A.currentTime; tone('triangle', 1180, 1180, t, .004, .09, .07, sfx, .2, pan); tone('triangle', 1480, 1480, t + .09, .004, .12, .07, sfx, .2, pan); },
  beat(k) { if (!A) return; const t = A.currentTime; tone('sine', 62, 38, t, .005, .16, .2 + k * .5, sfx, .1); tone('sine', 58, 36, t + .17, .005, .14, .14 + k * .35, sfx, .1); },
  ui() { if (A) koto(78, A.currentTime, .25, sfx, .3, 0, .6); },
  gong() { if (!A) return; const t = A.currentTime;[1, 1.48, 2.1, 2.9].forEach((k, i) => tone('sine', 98 * k, 96 * k, t, .01, 3.2 / (i + 1), .18, sfx, .7)); taiko(t, .7, 60, sfx); },
  win() { if (!A) return; const t = A.currentTime;[74, 76, 78, 81, 83, 86, 88, 90, 93].forEach((m, i) => koto(m, t + i * .09, .34, sfx, .8, 0, .7)); },
  roar(k = 1) { if (!A) return; const t = A.currentTime; for (const [f, v] of [[82, .30], [123, .20], [61, .28]]) tone('sawtooth', f * 1.7, f * .55, t, .10, 1.9 * k, v * .5 * k, sfx, .9); hiss('bandpass', 1500, 220, .8, t, .06, 1.8 * k, .5 * k, sfx, .7); hiss('lowpass', 700, 70, .7, t, .02, 2.2 * k, .6 * k, sfx, .6); },
  // らくがき式神・百鬼夜行・花火
  bonk(k = 1) { if (!A) return; const t = A.currentTime; tone('sine', 420 / k, 90 / k, t, .003, .13 * k, .34, sfx, .15); tone('square', 210 / k, 60, t, .002, .05, .07, sfx, .1); hiss('lowpass', 1400, 200, .7, t, .002, .07, .2, sfx, .1); },
  boing(k = 1) { if (!A) return; const t = A.currentTime; for (let i = 0; i < 4; i++) tone('triangle', (260 + i * 60) * k, (520 + i * 40) * k, t + i * .055, .004, .06, .13 - i * .025, sfx, .25); },
  born() { if (!A) return; const t = A.currentTime; [74, 78, 81, 86, 90].forEach((m, i) => koto(m, t + i * .05, .3, sfx, .6, 0, .7)); hiss('bandpass', 900, 5200, 1.1, t, .04, .3, .2, sfx, .4); tone('triangle', 300, 1200, t + .24, .01, .16, .16, sfx, .4); },
  fuda() { if (!A) return; const t = A.currentTime; hiss('highpass', 2600, 5200, .8, t, .002, .09, .26, sfx, .2); koto(69, t + .02, .32, sfx, .6, 0, .6); koto(76, t + .09, .28, sfx, .6, 0, .6); },
  tub() { if (!A) return; const t = A.currentTime; [1, 1.52, 2.31, 3.07, 4.4].forEach((k, i) => tone(i ? 'sine' : 'triangle', 318 * k, 306 * k, t, .002, 1.5 / (i * .6 + 1), .26 / (i * .5 + 1), sfx, .5)); hiss('bandpass', 3200, 1400, 1.2, t, .001, .09, .34, sfx, .2); },
  meow() { if (!A) return; const t = A.currentTime; tone('sawtooth', 520, 880, t, .06, .12, .10, sfx, .4); tone('sawtooth', 880, 430, t + .16, .02, .34, .10, sfx, .4); tone('sine', 1040, 860, t + .16, .02, .3, .06, sfx, .4); },
  achoo() { if (!A) return; const t = A.currentTime; hiss('bandpass', 1600, 700, .9, t, .012, .34, .6, sfx, .4); tone('triangle', 900, 300, t, .01, .16, .16, sfx, .3); },
  shoot(pan = 0) { if (!A) return; const t = A.currentTime; tone('sine', 640, 1750, t, .10, 1.0, .055, sfx, .6, pan); tone('sine', 655, 1690, t, .10, 1.0, .035, sfx, .6, pan); hiss('bandpass', 700, 2400, 2.2, t, .08, .9, .05, sfx, .3, pan); },
  boom(k = 1, pan = 0) { if (!A) return; const t = A.currentTime; tone('sine', 96, 30, t, .004, 1.1 * k, .62 * k, sfx, .7, pan); hiss('lowpass', 900, 70, .7, t, .003, 1.0 * k, .5 * k, sfx, .7, pan); for (let i = 0; i < 14; i++) hiss('highpass', 3800, 5200, .8, t + .45 + Math.random() * 1.1, .001, .03, .05, sfx, .3, pan); },
  whale() { if (!A) return; const t = A.currentTime; tone('sine', 190, 70, t, .4, 2.2, .3, sfx, .9); tone('triangle', 96, 150, t + .5, .5, 1.8, .16, sfx, .9); },
};
