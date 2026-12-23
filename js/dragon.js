// 千夜ノ墨龍：背骨の曲線に沿ってうねる、全長七十二歩の折り紙の龍。形はぜんぶ、ここで折る
import * as THREE from 'three';
import { G } from './toon.js';
import { PATTERN } from './origami.js';
import { PAPER_FS } from './chiyo.js';
import { TAU, v3, clamp, lerp, smooth, damp, seeded } from './util.js';

export const LEN = 72, NF = 112, SC = 1.42; const { sin, cos, PI, hypot } = Math;
const C = h => new THREE.Color(h).toArray(), mix3 = (a, b, t) => a.map((x, i) => lerp(x, b[i], t)), add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k), sub = (a, b) => a.map((x, i) => x - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const l = hypot(...a) || 1; return a.map(x => x / l); };
const INK = C('#1c2152'), INK2 = C('#2c2f74'), DEEP = C('#12122e'), RED = C('#c2352c'), CORAL = C('#ee7a4e'), GOLD = C('#e2ad4a'), WASHI = C('#f1e8da'), ROSE = C('#e8a48c'), EYE = C('#ffd264');
export const bodyR = s => { const K = [[0, 1.08], [.05, 1.12], [.16, 1.5], [.32, 1.78], [.55, 1.5], [.78, .84], [.93, .34], [1, .12]]; for (let i = 1; i < K.length; i++) if (s <= K[i][0]) { const t = smooth(K[i - 1][0], K[i][0], s); return lerp(K[i - 1][1], K[i][1], t); } return .12; };
export const PART = { horn: 1, clawR: 2, clawL: 3, ringA: 4, ringB: 5, ringC: 6, tail: 7 }, RINGS = [.30, .47, .64];

let GEO;
function build() {
  if (GEO) return GEO; const A = { position: [], normal: [], uv: [], aC: [], aK: [], aP: [], aS: [], aQ: [] }, rnd = seeded(77);
  // 頂点 = { p:[x,y,z], s, c, k:[金,0,光,陰], w } ／ o = { an, ph, part, pat }
  const rest = v => [v.p[0], v.p[1], v.p[2] - v.s * LEN];
  const face = (V, o, flip) => { const [a, b, c] = V.map(rest); let n = nrm(cross(sub(b, a), sub(c, a))); if (flip) n = n.map(x => -x); for (const v of flip ? [V[0], V[2], V[1]] : V) { A.position.push(...v.p); A.normal.push(...n); A.uv.push(...(v.uv || [0, 0])); A.aC.push(...v.c); A.aK.push(...(v.k || [0, 0, .25, 1])); A.aP.push(...(o.pat || [0, 0])); A.aS.push(v.s, o.an || 0, o.ph || 0, v.w || 0); A.aQ.push(o.part || 0); } };
  const quad = (a, b, c, d, o, two) => { face([a, b, c], o); face([a, c, d], o); if (two) { const t = q => ({ ...q, k: [q.k?.[0] || 0, 0, .15, (q.k?.[3] ?? 1) * .7] }), [e, f, g, h] = [a, b, c, d].map(t); face([e, f, g], o, true); face([e, g, h], o, true); } };
  const UV = .066;
  // 羽・ひれ・たてがみ：芯のある細長い紙
  function vane(o) { // p0 根もと, D 向き, S 幅の向き, L 長さ, W 幅, bend 反り, s 位置, ds 尾へ流す量
    const N = nrm(cross(o.S, o.D)), n = o.n || 5, ph = o.ph ?? rnd() * TAU, X = [-1, -.80, 0, .80, 1], rows = []; for (let i = 0; i <= n; i++) { const t = i / n, w = o.W * (o.shape ? o.shape(t) : Math.pow(sin(PI * (.12 + t * .88)), .8) * (1 - t * .25)), b = (o.bend || 0) * t * t, y = (o.up || 0) * t * t, cen = add(add(o.p0, o.D, o.L * t), N, b * o.L); cen[1] += y * o.L; rows.push(X.map(x => ({ p: add(add(cen, o.S, x * w * .5), N, (1 - Math.abs(x)) * w * .13), s: o.s + (o.ds || 0) * t, c: Math.abs(x) > .5 ? GOLD : mix3(o.c0, o.c1, smooth(.1, .95, t)), k: [Math.abs(x) > .5 ? 1 : 0, 0, (o.glow || .25) * (1 + t), lerp(.62, 1, t)], w: (o.sway || 0) * t * t, uv: [x * w * .5 * UV, t * o.L * UV] }))); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const rim = j === 0 || j === 3, q = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]].map(v => rim ? { ...v, c: GOLD, k: [1, 0, .1, v.k[3]] } : { ...v, c: mix3(o.c0, o.c1, smooth(.1, .95, (v === rows[i][j] || v === rows[i][j + 1] ? i : i + 1) / n)), k: [0, 0, v.k[2], v.k[3]] }); quad(q[0], q[1], q[2], q[3], { an: o.an ?? 2, ph, part: o.part, pat: rim ? [0, 0] : o.pat || [0, 0] }, true); }
  }
  // 輪切りの点をつないだ、面の立った立体
  function loft(secs, o) { const m = secs[0].length, col = o.col; for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < m; j++) { const j2 = (j + 1) % m, V = [[i, j], [i, j2], [i + 1, j2], [i + 1, j]].map(([a, b]) => { const [c, k] = col(i, j, a / (secs.length - 1)); return { p: secs[a][b], s: o.s || 0, c, k, uv: [(b === 0 && j2 === 0 ? m : b) * .4 * UV, a * .7 * UV] }; }); quad(V[3], V[2], V[1], V[0], { an: o.an, ph: o.ph, part: o.part, pat: o.pat?.(i, j) }); } if (o.cap) { const L = secs[secs.length - 1], cen = [0, 1, 2].map(q => L.reduce((s, p) => s + p[q], 0) / m), [c, k] = col(secs.length - 2, 0, 1); for (let j = 0; j < m; j++) face([{ p: cen, s: o.s || 0, c, k }, { p: L[(j + 1) % m], s: o.s || 0, c, k }, { p: L[j], s: o.s || 0, c, k }].reverse(), { an: o.an, ph: o.ph, part: o.part }); } }
  const tube = (P, R, n, o) => loft(P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], T = nrm(sub(b, a)), S = nrm(cross(Math.abs(T[1]) > .9 ? [1, 0, 0] : [0, 1, 0], T)), U = cross(T, S), r = R(i / (P.length - 1)); return Array.from({ length: n }, (_, j) => add(add(p, S, cos(j / n * TAU) * r), U, -sin(j / n * TAU) * r)); }), o);
  const curve = (P, n) => { const c = new THREE.CatmullRomCurve3(P.map(p => v3(...p))); return c.getPoints(n).map(p => p.toArray()); };

  // ── 胴 ── 蛇腹に折った紙の筒。背は青海波、腹は朱
  const F = 118, M = 14; for (let i = 0; i < F * 2; i++) for (let j = 0; j < M; j++) { const V = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => { const s = a / (F * 2), th = b / M * TAU, r = bodyR(s) * (a % 2 ? .87 : 1), be = cos(th) < -.5; return { p: [sin(th) * r * .94, cos(th) * r * 1.04, 0], s, c: be ? mix3(RED, CORAL, a % 2 ? 0 : .7) : a % 2 ? DEEP : INK, k: [0, 0, be ? .5 : .2, a % 2 ? .35 : .95], uv: [th * r * UV, s * LEN * UV] }; }), bel = cos((j + .5) / M * TAU) < -.5; quad(V[3], V[2], V[1], V[0], { pat: bel ? [0, 0] : [1, .5] }); }
  // うろこ：金の縁の折り紙を、背から脇へ五列
  const O6 = [[0, -.12, .05], [.5, .30, .10], [.40, .70, .22], [0, 1.0, .34], [-.40, .70, .22], [-.5, .30, .10]]; let n = 0;
  for (let i = 0; i < 74; i++) for (const q of [-2, -1, 0, 1, 2]) { const s0 = .035 + (i + (q & 1) * .5) * .0126; if (s0 > .955) continue; const r = bodyR(s0), th = q * .52, w = r * .62, L = r * .98 + .22, out = [sin(th), cos(th)], ar = [cos(th), -sin(th)], P = (a, l, h, c, k) => ({ p: [out[0] * (r + h * r * .7) * .94 + ar[0] * a * w, out[1] * (r + h * r * .7) * 1.04 + ar[1] * a * w, 0], s: s0 + l * L / LEN, c, k, uv: [a * w * UV, l * L * UV] }), base = (n++ % 7 === 3) ? INK2 : INK, o = { pat: [n % 5 ? 1 : 0, .85] }, cen = [0, .42];
    for (let e = 0; e < 6; e++) { const [a0, l0, h0] = O6[e], [a1, l1, h1] = O6[(e + 1) % 6], IN = (a, l) => [lerp(cen[0], a, .80), lerp(cen[1], l, .80)], [b0, m0] = IN(a0, l0), [b1, m1] = IN(a1, l1); quad(P(b0, m0, h0 + .03, GOLD, [1, 0, .1, .9]), P(a0, l0, h0, GOLD, [1, 0, .1, 1]), P(a1, l1, h1, GOLD, [1, 0, .1, 1]), P(b1, m1, h1 + .03, GOLD, [1, 0, .1, .9]), {}); face([P(0, .42, .30, base, [0, 0, .3, 1]), P(b0, m0, h0 + .03, base, [0, 0, .3, .8]), P(b1, m1, h1 + .03, base, [0, 0, .3, .8])], o); } }
  // 背びれ
  for (let i = 0; i < 64; i++) { const s = .045 + i / 64 * .90, r = bodyR(s); vane({ p0: [0, r * 1.06, 0], D: nrm([0, .80, -.62]), S: [0, .62, .80].map((x, i) => i ? x : 0), L: r * (1.15 + .25 * sin(i * 1.7)), W: r * .62, s, ds: 0, c0: RED, c1: CORAL, sway: .22, ph: i * .55, n: 4, up: .1, glow: .7, bend: .0 }); }

  // ── 頭 ── 前が +z
  const HS = [[-1.1, .62, 1.05, 1.02, .30, .80, -.62, 1.14, -.72], [-.1, .98, 1.34, 1.46, .42, 1.06, -.52, 1.50, -.62], [.9, .92, 1.30, 1.48, .40, 1.0, -.38, 1.40, -.46], [1.75, .52, .90, 1.04, .28, .74, -.22, 1.02, -.28], [2.8, .40, .74, .76, .22, .60, -.16, .84, -.20], [3.75, .48, .86, .84, .24, .60, -.16, .80, -.20], [4.45, .34, .62, .60, .16, .42, -.12, .64, -.16], [4.8, .16, .36, .30, .10, .22, -.06, .38, -.08]].map(([z, tw, ty, mw, my, bw, by, tc, bc]) => [[0, tc, z], [tw, ty, z], [mw, my, z], [bw, by, z], [0, bc, z], [-bw, by, z], [-mw, my, z], [-tw, ty, z]]);
  loft(HS, { cap: 1, col: (i, j) => j === 3 || j === 4 ? [RED, [0, 0, 1.4, .7]] : j === 0 || j === 7 ? [INK2, [0, 0, .3, 1]] : [INK, [0, 0, .3, .95]], pat: (i, j) => j === 3 || j === 4 ? [0, 0] : [i > 3 ? 1 : 0, .8] });
  const JS = [[.1, 1.0, -.55, .70, -1.12], [1.1, .92, -.46, .66, -1.10], [2.2, .66, -.36, .48, -.92], [3.3, .60, -.32, .42, -.84], [4.1, .40, -.24, .26, -.62], [4.35, .16, -.24, .10, -.40]].map(([z, tw, ty, bw, by]) => [[0, ty - .10, z], [tw, ty, z], [tw * .96, (ty + by) / 2, z], [bw, by, z], [0, by - .08, z], [-bw, by, z], [-tw * .96, (ty + by) / 2, z], [-tw, ty, z]]);
  loft(JS, { an: 1, cap: 1, col: (i, j) => j === 0 || j === 7 ? [RED, [0, 0, 1.6, .7]] : j === 3 || j === 4 ? [CORAL, [0, 0, .5, .9]] : [INK, [0, 0, .3, .9]], pat: (i, j) => j === 1 || j === 2 || j === 5 || j === 6 ? [1, .8] : [0, 0] });
  const cone = (p, d, l, r, an, c = WASHI) => tube([p, add(p, d, l * .5), add(p, d, l)], t => r * (1 - t) + .004, 5, { an, col: () => [c, [0, 0, .5, 1]] });
  for (const s of [1, -1]) {
    for (const [z, x, l] of [[4.45, .34, .42], [4.0, .54, .62], [3.4, .60, .34], [2.9, .60, .36], [2.4, .64, .30], [1.9, .70, .28]]) cone([x * s, -.12, z], nrm([0, -1, .12]), l, l * .24, 0); for (const [z, x, l] of [[4.0, .38, .5], [3.5, .52, .32], [2.9, .58, .3], [2.3, .62, .26]]) cone([x * s, -.30, z], nrm([0, 1, .1]), l, l * .24, 1);
    // 目：灯の入った金の菱形
    { const e = [1.20 * s, .80, 1.42], P = [[.05 * s, .30, .02], [-.02 * s, .02, .66], [.10 * s, -.24, .06], [.22 * s, .10, -.58]].map(q => add(e, q)), c = add(e, [.30 * s, .04, .04]), V = p => ({ p, s: 0, c: EYE, k: [0, 0, 7, 1] }); for (let i = 0; i < 4; i++) face([V(c), V(P[i]), V(P[(i + 1) % 4])], {}, s < 0); }
    vane({ p0: [.50 * s, 1.02, 2.15], D: nrm([.36 * s, .26, -1]), S: nrm([.8 * s, -.62, 0]), L: 2.5, W: .78, s: 0, c0: GOLD, c1: GOLD, an: 0, n: 5, up: .16 }); vane({ p0: [1.15 * s, .30, .8], D: nrm([.62 * s, .10, -1]), S: [0, 1, 0], L: 2.0, W: .9, s: 0, c0: INK2, c1: RED, an: 2, sway: .15, n: 5, pat: [0, .8] }); vane({ p0: [1.0 * s, -.25, .5], D: nrm([.55 * s, -.30, -1]), S: [0, 1, 0], L: 1.6, W: .7, s: 0, c0: WASHI, c1: RED, an: 2, sway: .15, n: 4 });
    // 鼻
    tube([[.30 * s, .84, 4.05], [.42 * s, 1.0, 4.0], [.46 * s, 1.04, 3.8]], t => lerp(.20, .10, t), 6, { col: () => [GOLD, [1, 0, .1, 1]], cap: 1 });
    // 角：枝わかれした鹿角（部位）
    const hp = curve([[.58 * s, 1.25, .2], [.98 * s, 2.35, -.75], [1.32 * s, 3.35, -2.25], [1.12 * s, 4.55, -3.6]], 14), hc = (i, j, t) => i % 4 === 1 ? [GOLD, [1, 0, .2, 1]] : [mix3(WASHI, ROSE, smooth(.4, 1, t)), [0, 0, .7, 1]]; tube(hp, t => lerp(.30, .035, t), 7, { part: PART.horn, col: hc, cap: 1 }); for (const [k, d, l] of [[4, [.75 * s, .75, .25], 1.35], [8, [-.35 * s, 1, .30], 1.25], [11, [.8 * s, .5, -.5], .95]]) { const p = hp[k], e = nrm(d); tube(curve([p, add(add(p, e, l * .5), [0, .05, .06]), add(add(p, e, l), [0, .28, -.12])], 6), t => lerp(.17, .02, t), 6, { part: PART.horn, col: hc, cap: 1 }); }
    // ひげ
    { const P = curve([[.52 * s, .42, 4.2], [1.5 * s, .75, 4.7], [3.1 * s, .55, 3.7], [4.5 * s, -.1, 1.0], [5.0 * s, .1, -2.6], [4.4 * s, .7, -5.6]], 22); for (let i = 0; i < 22; i++) { const w = t => .13 * (1 - t * .85), V = (k, y) => { const t = k / 22; return { p: add(P[k], [0, y * w(t), 0]), s: 0, c: t > .8 ? CORAL : GOLD, k: [t > .8 ? 0 : 1, 0, 1, 1], w: t * t * 1.5 }; }; quad(V(i, -1), V(i, 1), V(i + 1, 1), V(i + 1, -1), { an: 2, ph: s * 1.2 }, true); } }
  }
  for (let i = 0; i < 5; i++) vane({ p0: [(i - 2) * .16, -.95, 3.2 - Math.abs(i - 2) * .3], D: nrm([(i - 2) * .16, -.72, -.7]), S: [1, 0, 0], L: 1.3 - Math.abs(i - 2) * .18, W: .34, s: 0, c0: WASHI, c1: RED, an: 1, n: 4 });
  // たてがみ
  for (let r = 0; r < 5; r++) { const k = 15 - r, s = r * .0105; for (let i = 0; i < k; i++) { const th = ((i + (r & 1) * .5) / (k - 1) - .5) * 4.5, R = bodyR(s) * 1.0 + .02, o = [sin(th), cos(th), 0]; vane({ p0: [o[0] * R, o[1] * R * 1.02, 0], D: nrm([o[0] * (.85 - r * .1), o[1] * (.85 - r * .1), -1]), S: nrm([o[1], -o[0], 0]), L: (2.9 - r * .22) * (.85 + rnd() * .3), W: .74, s, ds: 0, c0: r % 2 ? WASHI : RED, c1: r % 2 ? CORAL : RED, sway: .5, n: 5, bend: -.12, pat: r % 2 ? [0, 0] : [4, .5], glow: .7 }); } }

  // ── 脚 ──
  for (const [s, big, part] of [[.215, 1, 1], [.535, .92, 0]]) for (const sd of [1, -1]) {
    const r = bodyR(s), pid = part ? (sd > 0 ? PART.clawR : PART.clawL) : 0, o = { an: 3, ph: sd * 1.3 + s * 9, s, part: pid }, hip = [sd * r * .72, -r * .42, 0], knee = [sd * (r + 1.15 * big), -1.7 * big - .1, -1.05 * big], ank = [sd * (r + 1.35 * big), -3.15 * big, .35 * big];
    tube(curve([hip, add(mix3(hip, knee, .5), [sd * .22, .12, 0]), knee], 6), t => lerp(.78, .40, t) * big, 8, { ...o, col: i => i === 4 ? [GOLD, [1, 0, .1, 1]] : [INK, [0, 0, .3, 1]], pat: () => [1, .8] }); tube(curve([knee, mix3(knee, ank, .5), ank], 5), t => lerp(.40, .25, t) * big, 8, { ...o, col: i => i === 3 ? [GOLD, [1, 0, .1, 1]] : [INK2, [0, 0, .3, 1]], pat: () => [0, .7] });
    for (const [a, l] of [[-.62, 1.15], [0, 1.35], [.62, 1.15], [PI, .8]]) { const d = nrm([sin(a) * .9, -.12, cos(a)]); tube(curve([add(ank, [0, .12, 0]), add(add(ank, d, l * .45 * big), [0, .10, 0]), add(add(ank, d, l * .85 * big), [0, -.16, 0]), add(add(ank, d, l * big), [0, -.55, 0])], 8), t => lerp(.24, .02, t * t) * big, 6, { ...o, col: (i, j, t) => t > .42 ? [GOLD, [1, 0, .4, 1]] : [INK, [0, 0, .3, 1]] }); }
    for (let i = 0; i < 6; i++) vane({ p0: add(knee, [sd * .1, .2 - i * .14, -.1]), D: nrm([sd * (.45 - i * .08), .55 - i * .22, -1]), S: nrm([sd * .3, 1, .4]), L: (1.9 - i * .16) * big, W: .46, s, c0: i % 2 ? WASHI : RED, c1: CORAL, an: 3, ph: o.ph, sway: 0, n: 4, part: pid, glow: .7 });
  }
  // ── 願いの輪 ── 胴にはまった、壊せる金の輪（部位）
  RINGS.forEach((s, q) => { const r = bodyR(s) * 1.16, part = PART.ringA + q; for (let j = 0; j < 12; j++) { const a0 = j / 12 * TAU, a1 = (j + 1) / 12 * TAU, V = (a, l, h, c, k) => ({ p: [sin(a) * (r + h), cos(a) * (r + h) * 1.05, 0], s: s + l / LEN, c, k }); const g = [1, 0, .3, 1], e = [0, 0, 5, 1]; quad(V(a0, -.55, .02, GOLD, g), V(a1, -.55, .02, GOLD, g), V(a1, -.24, .30, GOLD, g), V(a0, -.24, .30, GOLD, g), { part }); quad(V(a0, -.24, .30, EYE, e), V(a1, -.24, .30, EYE, e), V(a1, .24, .30, EYE, e), V(a0, .24, .30, EYE, e), { part }); quad(V(a0, .24, .30, GOLD, g), V(a1, .24, .30, GOLD, g), V(a1, .55, .02, GOLD, g), V(a0, .55, .02, GOLD, g), { part }); const am = (a0 + a1) / 2; if (j % 2 === 0) vane({ p0: [sin(am) * (r + .28), cos(am) * (r + .28) * 1.05, 0], D: nrm([sin(am), cos(am), -.9]), S: nrm([cos(am), -sin(am), 0]), L: 1.5, W: .8, s, c0: GOLD, c1: CORAL, an: 2, sway: .12, n: 4, part, glow: 1.4 }); } });
  // ── 尾 ──
  for (let i = 0; i < 9; i++) { const a = (i - 4) * .20; vane({ p0: [0, 0, 0], D: nrm([sin(a) * .35, sin(a) * 1.15, -1]), S: nrm([.15, 1, .2]), L: 4.4 - Math.abs(i - 4) * .42, W: .82, s: .985, c0: i % 2 ? WASHI : RED, c1: i % 2 ? CORAL : RED, an: 2, sway: .6, n: 6, part: PART.tail, pat: i % 2 ? [0, 0] : [4, .5], glow: 1 }); }
  const g = new THREE.BufferGeometry(); for (const [k, q] of [['position', 3], ['normal', 3], ['uv', 2], ['aC', 3], ['aK', 4], ['aP', 2], ['aS', 4], ['aQ', 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], q)); g.userData.tris = A.position.length / 9; return GEO = g;
}

const VS = /* glsl */`
  attribute vec3 aC; attribute vec4 aK, aS; attribute vec2 aP; attribute float aQ; varying vec3 vN, vW, vC; varying vec4 vK; varying vec2 vUv, vP; varying float vD, vS;
  uniform highp sampler2D uSp; uniform float uTime, uSc, uJaw, uWidth, uBr[8], uFlap;
  vec3 at(int i, int r){ return texelFetch(uSp, ivec2(clamp(i, 0, ${NF - 1}), r), 0).xyz; }
  void main(){ vUv = uv; vC = aC; vK = aK; vP = aP; vS = aS.x; vec3 p = position, n = normal; int an = int(aS.y + .5);
    if (an == 1) { float a = uJaw, c = cos(a), s = sin(a); vec3 q = p - vec3(0., -.45, .1); p = vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z) + vec3(0., -.45, .1); n = vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z); }
    if (an == 2) { float t = uTime * 2.6 + aS.z; p += vec3(sin(t), cos(t * .83 + 1.), 0.) * aS.w * (1. + uFlap); }
    if (an == 3) { float a = sin(uTime * 1.7 + aS.z) * .30 + .25 * uFlap, c = cos(a), s = sin(a); p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); n = vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z); }
    if (uBr[int(aQ + .5)] > .5) p *= .0;
    float f = aS.x * ${NF - 1}., k = fract(f); int i = int(floor(f)); vec3 P = mix(at(i, 0), at(i + 1, 0), k), T = normalize(mix(at(i, 1), at(i + 1, 1), k)), U = normalize(mix(at(i, 2), at(i + 1, 2), k)); vec3 R = normalize(cross(U, T)); U = cross(T, R);
    p *= uSc; vec3 w = P + R * p.x + U * p.y + T * p.z; vW = w; vN = normalize(R * n.x + U * n.y + T * n.z); vec4 mv = viewMatrix * vec4(w, 1.); vD = -mv.z;
    #ifdef OUTLINE
      mv.xyz += normalize(mat3(viewMatrix) * vN) * uWidth * clamp(vD, 2., 60.); mv.z -= .02;
    #endif
    gl_Position = projectionMatrix * mv; }`;
const FS = PAPER_FS.replace('void main(){', `uniform float uDis; varying float vS;
  void main(){ if (uDis > 0.) { float e = uDis * 1.25 - (1. - vS) - h1(floor(vW.xy * 5. + vW.z * 3.)) * .12; if (e > 0.) discard; if (e > -.03) { gl_FragColor = vec4(1.5, 1.15, .55, 1.); return; } }`);

export class Dragon {
  constructor(scene) {
    const g = build(), D = this.data = new Float32Array(NF * 3 * 4), tex = this.tex = new THREE.DataTexture(D, NF, 3, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; this.tris = g.userData.tris;
    this.sc = SC; this.u = { uSc: { value: SC }, uSp: { value: tex }, uJaw: { value: 0 }, uFlap: { value: 0 }, uBr: { value: new Array(8).fill(0) }, uDis: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 1 }, uEmi: { value: .25 }, uHit: { value: 0 }, uGlow: { value: 1 }, uGlowC: { value: new THREE.Color('#ffb04e') } };
    this.root = new THREE.Group(); scene.add(this.root); this.meshes = [[{}, THREE.FrontSide], [{ OUTLINE: 1 }, THREE.BackSide]].map(([d, side], i) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: d, uniforms: { ...G, ...this.u, uPat: { value: PATTERN }, uFogD: { value: 620 }, uWidth: { value: .0011 } }, vertexShader: VS, fragmentShader: FS, side })); m.frustumCulled = false; this.root.add(m); return m; });
    this.sh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial(), 56); this.sh.layers.set(2); this.sh.frustumCulled = false; this.root.add(this.sh); this.M = new THREE.Matrix4(); // 影だけを落とす、胴の代わり
    this.P = Array.from({ length: NF }, () => v3()); this.T = Array.from({ length: NF }, () => v3(0, 0, 1)); this.U = Array.from({ length: NF }, () => v3(0, 1, 0)); this.hist = []; this.t = 0; this.jaw = 0; this.look = null; this.lookK = 0; this.lk = v3(0, 0, 1); this.wave = 1; this.head = v3(); this.dir = v3(0, 0, 1);
  }
  visible(v) { this.root.visible = v; }
  place(path) { this.hist = path.map(p => p.clone()); this.head.copy(this.hist[0]); } // 頭から尾へ
  update(dt, head) { // head: 頭の新しい場所。胴は、頭の通った道をたどる
    this.t += dt; const H = this.hist; this.head.copy(head); if (!H.length) H.push(head.clone()); if (head.distanceTo(H[0]) > .35) { H.unshift(head.clone()); if (H.length > 620) H.length = 620; }
    const { P, T, U } = this, step = LEN * this.sc / (NF - 1); let i = 1, want = step, acc = 0, prev = head; P[0].copy(head); for (const h of H) { let d = prev.distanceTo(h); while (d > 1e-5 && acc + d >= want && i < NF) { P[i++].lerpVectors(prev, h, (want - acc) / d); want += step; } acc += d; prev = h; } if (i < NF) { const e = P[i - 1].clone(), q = v3().subVectors(e, P[Math.max(0, i - 3)]); if (q.lengthSq() < 1e-6) q.set(0, 0, -1); q.normalize(); for (let k = 1; i < NF; i++, k++) P[i].copy(e).addScaledVector(q, k * step); }
    for (let q = 0; q < 2; q++) for (let k = 1; k < NF - 1; k++) { const o = this.sm ||= P.map(() => v3()); o[k].copy(P[k - 1]).add(P[k + 1]).multiplyScalar(.25).addScaledVector(P[k], .5); if (k === NF - 2) for (let j = 1; j < NF - 1; j++) P[j].copy(o[j]); }
    const up = v3(0, 1, 0), a = v3(), r = v3(); let pu = v3(0, 1, 0); for (let k = 0; k < NF; k++) { T[k].subVectors(P[Math.max(0, k - 1)], P[Math.min(NF - 1, k + 1)]).normalize(); a.copy(up).addScaledVector(T[k], -T[k].y); const l = a.length(); r.copy(pu).addScaledVector(T[k], -pu.dot(T[k])).normalize(); if (l > .25) r.lerp(a.multiplyScalar(1 / l), clamp((l - .25) * .9)).normalize(); U[k].copy(r); pu = U[k]; }
    for (let k = 1; k < NF; k++) { const s = k / (NF - 1) * LEN, am = smooth(2, 14, s) * this.wave * (1 - smooth(60, 72, s) * .3), ph = s * .30 - this.t * 1.9; a.crossVectors(U[k], T[k]); P[k].addScaledVector(a, sin(ph) * .85 * am * this.sc).addScaledVector(U[k], cos(ph * .8 + 1) * .5 * am * this.sc); }
    for (let k = 0; k < NF; k++) T[k].subVectors(P[Math.max(0, k - 1)], P[Math.min(NF - 1, k + 1)]).normalize();
    this.lookK = damp(this.lookK, this.look ? 1 : 0, 4, dt); if (this.look) this.lk.lerp(a.subVectors(this.look, P[0]).normalize(), 1 - Math.exp(-6 * dt)).normalize(); if (this.lookK > .01) for (let k = 0; k < 7; k++) { T[k].lerp(this.lk, this.lookK * (1 - k / 7)).normalize(); U[k].lerp(a.set(0, 1, 0), this.lookK * (1 - k / 7) * .85); U[k].addScaledVector(T[k], -U[k].dot(T[k])).normalize(); }
    const D = this.data; for (let k = 0; k < NF; k++) { P[k].toArray(D, k * 4); T[k].toArray(D, (NF + k) * 4); U[k].toArray(D, (NF * 2 + k) * 4); } this.tex.needsUpdate = true; this.dir.copy(T[0]);
    for (let i = 0; i < 56; i++) { const k = i * 2, r = bodyR(k / (NF - 1)) * this.sc * (i < 3 ? 1.25 : 1) * (this.u.uDis.value > 1 - k / NF ? 0 : 1); this.sh.setMatrixAt(i, this.M.makeScale(r, r, r).setPosition(P[k])); } this.sh.instanceMatrix.needsUpdate = true;
    this.u.uJaw.value = damp(this.u.uJaw.value, this.jaw, 9, dt); this.u.uHit.value = Math.max(0, this.u.uHit.value - dt * 3.5);
  }
  at(s, x = 0, y = 0, z = 0, out = v3()) { x *= this.sc; y *= this.sc; z *= this.sc; const k = clamp(Math.round(s * (NF - 1)), 0, NF - 1), R = v3().crossVectors(this.U[k], this.T[k]); return out.copy(this.P[k]).addScaledVector(R, x).addScaledVector(this.U[k], y).addScaledVector(this.T[k], z); }
  mouth(out) { return this.at(0, 0, -.35, 4.2, out); }
  partPos(id, out) { switch (id) { case 1: return this.at(0, 0, 3.1, -1.4, out); case 2: return this.at(.215, 2.9, -2.3, 0, out); case 3: return this.at(.215, -2.9, -2.3, 0, out); case 4: case 5: case 6: return this.at(RINGS[id - 4], 0, 0, 0, out); case 7: return this.at(.985, 0, 0, -2.2, out); case 8: return this.at(0, 0, 1.75, 1.1, out); } return this.at(0, 0, -.9, 1.6, out); } // 0 は、のどの逆鱗
}
