// 紋：手描きの線を読み取り、魔法陣へと結ぶ
import * as THREE from 'three';
import { G } from './toon.js';
import { TAU, v3, canvasTex, clamp, lerp, outBack } from './util.js';

const poly = (n, r = 1, a0 = -Math.PI / 2, step = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + i * step * TAU / n; return [Math.cos(a) * r, Math.sin(a) * r]; });
const spiral = (turns, dir = 1) => Array.from({ length: 60 }, (_, i) => { const t = i / 59, a = dir * t * turns * TAU - Math.PI / 2, r = .1 + t * .9; return [Math.cos(a) * r, Math.sin(a) * r]; });
const heart = Array.from({ length: 49 }, (_, i) => { const t = i / 48 * TAU; return [16 * Math.sin(t) ** 3 / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]; });
const starOut = Array.from({ length: 11 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .42 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; });

// y は下向き。line = 画面に描くお手本
export const GLYPHS = {
  tri: { id: 'tri', kanji: '焔', name: 'ほむら', shape: '三角', color: '#ff5b35', paper: ['#e8432d', '#ffc65c'], pat: 7, line: poly(3), rune: '焔よ祈りを焦がし闇を照らせ', hint: '広く燃える' },
  sq: { id: 'sq', kanji: '氷', name: 'こおり', shape: '四角', color: '#56c8ff', paper: ['#4fb4ea', '#eafaff'], pat: 1, line: [[-.8, -.8], [.8, -.8], [.8, .8], [-.8, .8], [-.8, -.8]], rune: '氷よ時を結び夢を留めよ', hint: '足を止める' },
  bolt: { id: 'bolt', kanji: '雷', name: 'いかづち', shape: 'いなずま', color: '#ffd21f', paper: ['#f5c01e', '#3b2f63'], pat: 6, line: [[-.62, -.9], [.6, -.9], [-.6, .9], [.62, .9]], rune: '雷よ迷いを裂き道を示せ', hint: '次々つながる', open: 1 },
  spiral: { id: 'spiral', kanji: '風', name: 'かぜ', shape: 'うずまき', color: '#3fe0a0', paper: ['#2fae7d', '#f3f7c9'], pat: 5, line: spiral(2.25), rune: '風よ想いを集め空へ還せ', hint: '吸い寄せる', open: 1 },
  star: { id: 'star', kanji: '星', name: 'ほし', shape: '星', color: '#8f8bff', paper: ['#3b49b8', '#ffd76a'], pat: 0, line: poly(5, 1, -Math.PI / 2, 2), rune: '星よ願いを数え夜を満たせ', hint: '流星がふる' },
  circle: { id: 'circle', kanji: '月', name: 'つき', shape: '丸', color: '#f3f0ff', paper: ['#f4efe2', '#e58aa4'], pat: 4, line: poly(40), rune: '月よ灯を抱き静けさを守れ', hint: '灯をまもる' },
  heart: { id: 'heart', kanji: '恋', name: 'こい', shape: '？？？', color: '#ff6fae', paper: ['#ff7fb2', '#fff'], pat: 4, line: heart, rune: '恋よ恋よ恋よ恋よ恋よ恋よ', hint: '……えっ？', secret: 1 },
};
export const ORDER = ['tri', 'sq', 'bolt', 'spiral', 'circle', 'star'];

// ── 認識 ─────────────────────────
const N = 48;
function resample(p, n = N) {
  let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  const I = L / (n - 1), out = [[...p[0]]]; let D = 0; p = p.map(q => [...q]);
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (D + d >= I && d > 0) { const t = (I - D) / d, q = [lerp(p[i - 1][0], p[i][0], t), lerp(p[i - 1][1], p[i][1], t)]; out.push(q); p.splice(i, 0, q); D = 0; } else D += d; }
  while (out.length < n) out.push([...p[p.length - 1]]); return out.slice(0, n);
}
const rot = (p, a) => p.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
function norm(p, stretch) {
  let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9; for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  let w = x1 - x0 || 1e-6, h = y1 - y0 || 1e-6; const m = Math.max(w, h); if (stretch && Math.min(w, h) / m > .45) { /* 縦長・横長のくせを直す */ } else w = h = m;
  const q = p.map(([x, y]) => [x / w, y / h]); let cx = 0, cy = 0; for (const [x, y] of q) { cx += x; cy += y; } cx /= q.length; cy /= q.length; return q.map(([x, y]) => [x - cx, y - cy]);
}
const TPL = [];
const addT = (id, pts, closed, rots = [0]) => { for (const r of rots) TPL.push({ id, closed, p: norm(resample(rot(pts, r)), closed) }); };
const J = [-.3, -.15, 0, .15, .3];
addT('tri', poly(3), 1, J); addT('tri', poly(3, 1, Math.PI / 2), 1, J); addT('sq', GLYPHS.sq.line, 1, [-.3, -.15, 0, .15, .3]); addT('sq', poly(4), 1, [0]);
addT('circle', poly(40), 1); addT('star', GLYPHS.star.line, 1, J); addT('star', starOut, 1, J); addT('heart', heart, 1, [-.2, 0, .2]);
for (const w of [.45, .7, 1]) for (const k of [0, .35]) { addT('bolt', [[-w, -.9 + k * .4], [w, -.9 - k * .4], [-w, .9 + k * .4], [w, .9 - k * .4]], 0, [-.2, 0, .2]); addT('bolt', [[-.9, w], [-.9 + k * .3, -w], [.9 - k * .3, w], [.9, -w]], 0, [-.2, 0, .2]); addT('bolt', [[w, -.9], [-w, .05], [w, -.05], [-w, .9]], 0, [-.2, 0, .2]); addT('bolt', [[-w, -.9], [w, -.9 + k * .3], [-w, .9 - k * .3], [w, .9]].map(([x, y]) => [-x, y]), 0, [-.2, 0, .2]); }
for (const t of [1.6, 2, 2.5, 3.1, 3.8]) for (const d of [1, -1]) for (const a of [0, 1.57, 3.14, 4.71]) addT('spiral', rot(spiral(t, d), a), 0);

function turning(p) { let s = 0, abs = 0; for (let i = 1; i < p.length - 1; i++) { const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), b = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]); let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; s += d; abs += Math.abs(d); } return [Math.abs(s), abs]; }

// 曲がりが少数の角に集まっているか（四角と丸を見分ける）
function corners(p, k) { const n = p.length, t = []; for (let i = 0; i < n; i++) { const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n]; let d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; t.push(d); } const all = Math.abs(t.reduce((a, b) => a + b, 0)) || 1, w = t.map((_, i) => Math.abs(t[(i - 1 + n) % n] + t[i] + t[(i + 1) % n])); let s = 0; for (let j = 0; j < k; j++) { const i = w.indexOf(Math.max(...w)); s += w[i]; for (let e = -2; e <= 2; e++) w[(i + e + n) % n] = -1; } return s / all; }

export function recognize(raw) {
  if (raw.length < 6) return null;
  const q = resample(raw), gap = Math.hypot(q[0][0] - q[N - 1][0], q[0][1] - q[N - 1][1]); let L = 0; for (let i = 1; i < N; i++) L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  const open = gap / L, [turn, wild] = turning(resample(raw, 32)), best = {};
  const A = norm(q, true), B = norm(q, false), soft = q.map((_, i) => [-1, 0, 1].reduce((a, k) => { const e = q[(i + k + N) % N]; return [a[0] + e[0] / 3, a[1] + e[1] / 3]; }, [0, 0])), conc = corners(soft, 4);
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys); if (Math.min(w, h) < Math.max(w, h) * .16) return { id: 'bolt', d: 1, margin: 0, ok: false, quality: 0 };
  for (const t of TPL) {
    const c = t.closed ? A : B; let m = 9;
    if (t.closed) { for (const dir of [1, -1]) for (let s = 0; s < N; s += 2) { let d = 0; for (let i = 0; i < N && d < m * N; i++) { const k = ((dir > 0 ? i + s : s - i) % N + N) % N, e = t.p[k]; d += Math.hypot(c[i][0] - e[0], c[i][1] - e[1]); } m = Math.min(m, d / N); } }
    else for (const dir of [1, -1]) { let d = 0; for (let i = 0; i < N; i++) { const e = t.p[dir > 0 ? i : N - 1 - i]; d += Math.hypot(c[i][0] - e[0], c[i][1] - e[1]); } m = Math.min(m, d / N); }
    if (t.closed) m += Math.max(0, open - .1) * .9;
    if (t.id === 'spiral') m += turn < 7.4 ? .25 : -.06; else if (t.id !== 'star' && turn > 9) m += .1;
    if (t.id === 'star') m += wild < 10.5 ? .1 : 0; if (t.id === 'heart') m -= .012;
    if (t.id === 'sq') m += Math.max(0, .62 - conc) * .3; if (t.id === 'circle') m += Math.max(0, conc - .62) * .3;
    if (t.id === 'bolt') m += (open < .12 ? .2 : 0) + (wild < 2.6 ? .2 : 0);
    if (t.id === 'circle' && turn > 8.8) m += .06;
    if (best[t.id] === undefined || m < best[t.id]) best[t.id] = m;
  }
  const [a, b] = Object.entries(best).sort((x, y) => x[1] - y[1]);
  return { id: a[0], d: a[1], margin: b[1] - a[1], ok: a[1] < (a[0] === 'spiral' ? .25 : .185), quality: clamp(1 - (a[1] - (a[0] === 'spiral' ? .07 : .025)) / .13) };
}

export function trace(g, line, s) { g.beginPath(); line.forEach(([x, y], i) => i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)); }
export const iconSVG = (id, w = 7) => { const g = GLYPHS[id]; return `<svg viewBox="-60 -60 120 120" aria-hidden="true"><path d="M${g.line.map(p => p.map(v => (v * 44).toFixed(1)).join(' ')).join('L')}" fill="none" stroke="${g.color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/></svg>`; };

// 頭上に浮かぶ紋の一覧（0-6 紋、7 照準）
export function iconAtlas() {
  return canvasTex(1024, 512, g => {
    Object.values(GLYPHS).forEach((G0, i) => {
      g.save(); g.translate((i % 4) * 256 + 128, (i >> 2) * 256 + 128); g.lineJoin = g.lineCap = 'round';
      g.fillStyle = 'rgba(24,16,48,.86)'; g.beginPath(); g.arc(0, 0, 112, 0, TAU); g.fill(); g.lineWidth = 9; g.strokeStyle = '#fff6e0'; g.stroke(); g.lineWidth = 5; g.strokeStyle = G0.color; g.beginPath(); g.arc(0, 0, 99, 0, TAU); g.stroke();
      g.translate(0, G0.id === 'tri' ? 13 : G0.id === 'star' ? 4 : 0); trace(g, G0.line, 62); g.lineWidth = 24; g.strokeStyle = G0.color; g.stroke(); g.lineWidth = 9; g.strokeStyle = '#fffbe9'; g.stroke(); g.restore();
    });
    g.translate(3 * 256 + 128, 256 + 128); g.strokeStyle = '#fff'; g.lineWidth = 9; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(0, 0, 104, k * Math.PI / 2 + .28, (k + 1) * Math.PI / 2 - .28); g.stroke(); g.save(); g.rotate(k * Math.PI / 2 + Math.PI / 4 * 0); g.beginPath(); g.moveTo(0, -118); g.lineTo(10, -98); g.lineTo(-10, -98); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.restore(); }
  });
}

// ── 魔法陣の図柄：赤=外輪 緑=中輪 青=中心の紋（別々に回す） ──
const KAN = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥'.split('');
function circleTex(id) {
  const GL = GLYPHS[id];
  return canvasTex(1024, 1024, (g, W) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, W); g.translate(W / 2, W / 2); g.globalCompositeOperation = 'lighter'; g.lineJoin = g.lineCap = 'round';
    const C = c => { g.strokeStyle = g.fillStyle = c; }, ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }, spin = (n, fn, a0 = 0) => { for (let i = 0; i < n; i++) { g.save(); g.rotate(a0 + i / n * TAU); fn(i); g.restore(); } };
    const text = (str, r, size, n) => { g.font = `${size}px "Yuji Boku", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const cs = [...str]; spin(n, i => g.fillText(cs[i % cs.length], 0, -r)); };
    C('#f00'); ring(500, 7); ring(488, 2); ring(420, 5); text(GL.rune, 454, 46, 32);
    spin(8, () => { g.beginPath(); g.arc(0, -420, 26, 0, TAU); g.lineWidth = 4; g.stroke(); g.beginPath(); g.arc(0, -420, 9, 0, TAU); g.fill(); });
    spin(96, i => { g.lineWidth = i % 4 ? 2 : 4; g.beginPath(); g.moveTo(0, -418); g.lineTo(0, i % 4 ? -408 : -398); g.stroke(); });
    C('#0f0'); ring(372, 4); ring(300, 6); ring(290, 2);
    const nb = { tri: 3, sq: 4, bolt: 6, spiral: 8, star: 5, circle: 12, heart: 6 }[id];
    if (id === 'bolt') spin(6, () => { g.lineWidth = 6; g.beginPath(); g.moveTo(-34, -372); g.lineTo(22, -344); g.lineTo(-20, -330); g.lineTo(34, -300); g.stroke(); });
    else if (id === 'spiral') spin(8, () => { g.lineWidth = 6; g.beginPath(); g.arc(0, -336, 30, 0, 4.6); g.arc(0, -336, 15, 4.6, 7.8); g.stroke(); });
    else if (id === 'circle' || id === 'heart') spin(nb, () => { g.lineWidth = 4; g.beginPath(); g.ellipse(0, -336, 34, 30, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(0, -336, 12, 26, 0, 0, TAU); g.stroke(); });
    else spin(nb * 4, i => { g.lineWidth = 5; g.beginPath(); if (id === 'tri') { g.moveTo(-26, -304); g.quadraticCurveTo(-20, -350, 6, -372); g.quadraticCurveTo(2, -340, 26, -304); } else if (id === 'sq') { g.moveTo(0, -368); g.lineTo(26, -336); g.lineTo(0, -304); g.lineTo(-26, -336); g.closePath(); } else { for (let k = 0; k <= 10; k++) { const a = k * Math.PI / 5, r = k % 2 ? 11 : 28; g.lineTo(Math.sin(a) * r, -336 - Math.cos(a) * r); } } g.stroke(); });
    text(KAN.join(''), 270 - 4, 26, 22);
    C('#00f'); ring(232, 3); const L = GL.line, off = id === 'tri' ? 0 : 0;
    g.save(); g.translate(0, off); trace(g, L, 226); g.lineWidth = 12; g.stroke(); if (id !== 'spiral') { trace(g, L, 196); g.lineWidth = 3; g.stroke(); } if (id !== 'spiral' && id !== 'bolt' && id !== 'heart') { g.save(); g.rotate(Math.PI / (id === 'star' ? 5 : id === 'sq' ? 4 : id === 'tri' ? 3 : 1)); trace(g, L, 226); g.lineWidth = 3; g.stroke(); g.restore(); } g.restore();
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.beginPath(); g.arc(0, 0, 74, 0, TAU); g.fill(); g.globalCompositeOperation = 'lighter'; C('#00f'); ring(76, 4); g.font = '104px "Yuji Boku", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(GL.kanji, 0, 6);
  });
}
const ctex = {}; export const getCircleTex = id => ctex[id] ||= circleTex(id);

const quad3 = (() => { const p = [], u = [], l = [], ix = []; for (let k = 0; k < 3; k++) { const z = [-.10, .02, .12][k]; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x, y, z); u.push(.5 - x * .5, y * .5 + .5); l.push(k); } ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aL', new THREE.Float32BufferAttribute(l, 1)); g.setIndex(ix); return g; })();

export function makeCircle(id) {
  const U = { uTime: G.uTime, map: { value: getCircleTex(id) }, uC: { value: new THREE.Color(GLYPHS[id].color) }, uOpen: { value: 0 }, uBurst: { value: 0 }, uDim: { value: 1 }, uGold: { value: 0 }, uSpin: { value: 1 } };
  const m = new THREE.Mesh(quad3, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute float aL; varying float vL; varying vec2 vUv; uniform float uBurst; void main(){ vL = aL; vUv = uv; vec3 p = position; p.xy *= 1. + uBurst * (.25 + aL * .42); p.z += uBurst * (aL - .4) * .9; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: /* glsl */`varying float vL; varying vec2 vUv; uniform sampler2D map; uniform vec3 uC; uniform float uTime, uOpen, uBurst, uDim, uGold, uSpin;
      void main(){ vec2 q = vUv - .5; float r = length(q) * 2.; if (r > 1.) discard; float a = vL < .5 ? uTime * .28 : vL < 1.5 ? -uTime * .42 : 0.; a *= uSpin; a += uBurst * (vL < 1.5 ? 1.5 : .2);
        vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * q + .5; vec3 t = texture2D(map, p).rgb, b = textureLod(map, p, 4.6).rgb;
        float s = vL < .5 ? t.r : vL < 1.5 ? t.g : t.b, h = vL < .5 ? b.r : vL < 1.5 ? b.g : b.b;
        float an = atan(q.x, q.y) / 6.28318 + .5; float o = vL < 1.5 ? smoothstep(an - .02, an + .02, uOpen * 1.15 - .05 - vL * .05) : smoothstep(r - .05, r + .02, uOpen * 1.1);
        vec3 col = mix(uC, vec3(1.,.86,.45), uGold * .55); vec3 c = col * (s * .82 + h * .62) + vec3(1.) * s * .34; float fade = (1. - uBurst) * uDim * o;
        float back = vL < .5 ? .34 * smoothstep(1., .96, r) * smoothstep(.0, .75, r) : 0.; c += vec3(.06,.05,.16) * back;
        gl_FragColor = vec4(c * fade, min(1., back + s * .8 + h * .3) * fade); }`,
  }));
  m.renderOrder = 20; return { mesh: m, u: U, id };
}

// ── 筆の線 ─────────────────────────
export class Ribbon {
  constructor(scene, max = 160, color = '#fff', o = {}) {
    this.max = max; this.n = 0; const g = new THREE.BufferGeometry(); this.g = g;
    this.P = new Float32Array(max * 6); this.D = new Float32Array(max * 6); this.S = new Float32Array(max * 4); // side, width
    const ix = []; for (let i = 0; i < max - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aD', new THREE.BufferAttribute(this.D, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aS', new THREE.BufferAttribute(this.S, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); g.setDrawRange(0, 0);
    this.u = { uTime: G.uTime, uC: { value: new THREE.Color(color) }, uA: { value: 1 }, uW: { value: o.width || .012 }, uCore: { value: o.core ?? .5 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, depthTest: o.depth ?? true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 aD; attribute vec2 aS; varying vec2 vS; uniform float uW; void main(){ vS = aS; vec4 w = modelMatrix * vec4(position, 1.); vec3 d = mat3(modelMatrix) * aD; vec3 s = normalize(cross(d, cameraPosition - w.xyz) + 1e-6); w.xyz += s * aS.x * aS.y * uW * 3.2; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec2 vS; uniform vec3 uC; uniform float uA, uCore; void main(){ float x = abs(vS.x) * 3.2; float core = smoothstep(1., .72, x); float halo = pow(max(0., 1. - x / 3.2), 2.4); vec3 c = mix(uC, vec3(1.), .62) * core + uC * halo * .55; gl_FragColor = vec4(c * uA, max(core, halo * .5) * uA * uCore); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order || 24; scene.add(this.mesh);
  }
  set(pts, width = () => 1) { // pts: Vector3[]
    const n = Math.min(this.max, pts.length); this.n = n; const { P, D, S } = this;
    for (let i = 0; i < n; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], w = width(i / Math.max(1, n - 1), i); for (let s = 0; s < 2; s++) { const k = (i * 2 + s) * 3, m = (i * 2 + s) * 2; P[k] = p.x; P[k + 1] = p.y; P[k + 2] = p.z; D[k] = b.x - a.x; D[k + 1] = b.y - a.y; D[k + 2] = b.z - a.z; S[m] = s ? 1 : -1; S[m + 1] = w; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.aD.needsUpdate = this.g.attributes.aS.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, n - 1) * 6); this.mesh.visible = n > 1;
  }
  clear() { this.n = 0; this.mesh.visible = false; }
}

// 線を少ない点に整理する（星座にするため）
export function simplify(p, eps) {
  if (p.length < 3) return p; let m = 0, k = 0; const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 1; i < p.length - 1; i++) { const d = L < 1e-6 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } }
  return m > eps ? [...simplify(p.slice(0, k + 1), eps).slice(0, -1), ...simplify(p.slice(k), eps)] : [a, b];
}

// お手本の点を、描いた線の始点と向きに合わせて並べかえる（線が魔法陣へ吸い付く動きに使う）
export function alignTo(raw, id) {
  const q = resample(raw), GL = GLYPHS[id], t = resample(GL.line), A = norm(q, true), T = norm(t, true); let best = 9e9, out = t;
  for (const dir of [1, -1]) for (let s = 0; s < (GL.open ? 1 : N); s++) { const o = i => GL.open ? (dir > 0 ? i : N - 1 - i) : ((dir > 0 ? i + s : s - i) % N + N) % N; let d = 0; for (let i = 0; i < N; i++) d += Math.hypot(A[i][0] - T[o(i)][0], A[i][1] - T[o(i)][1]); if (d < best) { best = d; out = q.map((_, i) => t[o(i)]); } }
  return { raw: q, ideal: out };
}
export { resample };

// 頭上の紋をまとめて描く板（1回の描画で全部）
export function makeMarks(scene, N = 80) {
  const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const A = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute(n, a); return a; }, P = A('aP'), M = A('aM'), C = A('aC'), col = new THREE.Color(); let i = 0;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { map: { value: iconAtlas() } }, vertexShader: 'attribute vec4 aP, aM, aC; varying vec2 vUv; varying vec4 vC; void main(){ vC = aC; vUv = (uv * .98 + .01 + vec2(mod(aM.x, 4.), 1. - floor(aM.x / 4.))) * vec2(.25, .5); vec4 mv = viewMatrix * vec4(aP.xyz, 1.); float c = cos(aM.w), s = sin(aM.w); mv.xy += mat2(c, s, -s, c) * position.xy * aP.w + aM.yz; gl_Position = projectionMatrix * mv; }', fragmentShader: 'varying vec2 vUv; varying vec4 vC; uniform sampler2D map; void main(){ vec4 t = texture2D(map, vUv); if (t.a < .01) discard; gl_FragColor = vec4(t.rgb * vC.rgb, t.a * vC.a); }' }));
  mesh.frustumCulled = false; mesh.renderOrder = 16; scene.add(mesh); const ids = Object.keys(GLYPHS);
  return { mesh, begin() { i = 0; }, put(p, size, id, ox = 0, oy = 0, c = '#fff', a = 1, r = 0) { if (i >= N) return; P.setXYZW(i, p.x, p.y, p.z, size); M.setXYZW(i, typeof id === 'string' ? ids.indexOf(id) : id, ox, oy, r); col.set(c); C.setXYZW(i, col.r, col.g, col.b, a); i++; }, end() { g.instanceCount = i; P.needsUpdate = M.needsUpdate = C.needsUpdate = true; } };
}
