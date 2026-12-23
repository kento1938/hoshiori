// らくがき式神：描いた絵を切り紙にして、目玉と手足をつけ、紙の生きものにする
//  絵　：{ n:名, s:[{ c:色, w:太さ, p:[[x,y]…] }], e:[[x,y,r]…] }  x,y は 0〜1（y は下向き）
//  性格：形で決まる　／　技の紋：いちばん多く使った色で決まる　（同じ絵なら、だれが見ても同じ子になる）
import * as THREE from 'three';
import { G, toonMesh } from './toon.js';
import { simplify } from './glyph.js';
import { v3, TAU, clamp, lerp, damp, smooth, rand, pick, merge, mat, outBack, outCubic } from './util.js';

export const INKS = [
  { id: null, c: '#2a2036', n: '墨' }, { id: 'tri', c: '#e2452b', n: '朱' }, { id: 'sq', c: '#2f8fd8', n: '藍' }, { id: 'bolt', c: '#f0b400', n: '山吹' },
  { id: 'spiral', c: '#2ba877', n: '若竹' }, { id: 'circle', c: '#f08fb0', n: '桜' }, { id: 'star', c: '#7a62d8', n: '藤' },
];
export const WIDTH = [.022, .05, .11], MAXP = 340, ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// ── 性格と技 ──
export const NATURE = {
  round: { n: 'まるい', job: 'はねかえし', art: '大玉ころがし', st: [3, 2, 2], do: '灯に近づいた妖を、一陣に一度だけはねかえす。', heads: ['もち', 'だんご', 'まんまる', 'ころ', 'ぽよ'], lines: ['ぽよん', 'ころがるの、とくい', 'おなかすいた'] },
  spiky: { n: 'とげとげ', job: 'きりこみ', art: 'きりもみ乱舞', st: [5, 4, 3], do: '力が強く、紋をふたつ解くことがある。', heads: ['いが', 'ぎざ', 'とんが', 'ばり', 'ちく'], lines: ['さわるな、キケン', 'とがってるね、って言われたい', 'シャキーン'] },
  tall: { n: 'のっぽ', job: 'たおれこみ', art: '大木たおし', st: [4, 1, 2], do: 'たおれた先の妖を、まとめてたたく。', heads: ['にょき', 'のっぽ', 'そびえ', 'たけ', 'はしご'], lines: ['上の空気、うすい', 'かがむと腰にくる', '見えてるよ、ぜんぶ'] },
  flat: { n: 'ひらべったい', job: 'すべりこみ', art: '空飛ぶ座布団', st: [2, 4, 2], do: '足もとをすくって、妖を遠くまで押しもどす。', heads: ['ぺた', 'のし', 'ざぶ', 'いた', 'ひら'], lines: ['ぺたー', 'ふまれるのは、なれてる', '横になると本気が出る'] },
  tiny: { n: 'ちいさい', job: 'ちょこまか', art: '三段ぴょんぴょん', st: [1, 5, 4], do: 'すぐに何度でも飛びだしていく。', heads: ['まめ', 'ちょび', 'ぽち', 'つぶ', 'ちょん'], lines: ['ちょこっ', 'ポケットに入れて', '声は大きいよ！！！'] },
  bits: { n: 'ばらばら', job: 'ぶんれつ', art: 'みんなでわっしょい', st: [3, 3, 5], do: '体がばらけて、何匹もの妖にぶつかる。', heads: ['ばら', 'なぞ', 'もや', 'ちり', 'がやがや'], lines: ['どれが本体だっけ', 'わいわい', 'ひとり足りない……？'] },
  thin: { n: 'ひょろい', job: 'くすぐり', art: 'こちょこちょ地獄', st: [1, 3, 4], do: 'くすぐって、しばらく足を止める。', heads: ['ひょろ', 'ふにゃ', 'くにゃ', 'へな', 'もやし'], lines: ['ふにゃ……', '風、つよくない？', '骨？ ないよ'] },
  plain: { n: 'なかなか立派', job: '頭つき', art: 'まごころ頭つき', st: [3, 3, 3], do: '強くも弱くもない。気持ちは、だれにも負けない。', heads: ['ぽん', 'どん', 'へのへの', 'ごん', 'なん'], lines: ['やるときは、やる', 'ふつうが、いちばんむずかしい', 'おっす'] },
};
const TAILS = ['まる', 'ごろう', 'のすけ', 'っぴ', 'のしん', 'ざえもん', 'たろう', 'ちゃん', 'べえ', 'ぞう', 'こ', 'どの', 'ひめ', 'せんせい'];
const LIKE = ['みたらしだんご', '消しゴムのかす', '夜ふかし', 'ふすまのすきま', '風呂あがりの風', '「いいね」と言われること', '月曜日', '紙ふぶき', '日なたのにおい', '相撲', '押し入れ', '新品のノート', 'しりとり'];
const HATE = ['雨', 'シュレッダー', 'はさみ', '強めの風', '「なにこれ」と言われること', '算数', '折り目', 'せんたく機', '早起き', '画びょう', 'くしゃみ'];

export const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const seedOf = d => hash(d.s.map(s => s.c + ':' + s.p.map(p => p.map(v => Math.round(v * 511)).join()).join(' ')).join('|'));

// ── 絵を整える（保存・便りのまえに、点の数と範囲をそろえる） ──
export function tidy(d) {
  let eps = .003, S; const src = d.s.filter(s => s.p.length), on = v => Math.abs(v * 511 - Math.round(v * 511)) < 1e-6;
  // 一度ととのえた絵は、もう間引かない（便りで送っても、性格も名前も変わらないように）
  if (src.reduce((a, s) => a + s.p.length, 0) <= MAXP && src.every(s => s.p.every(p => on(p[0]) && on(p[1])))) S = src; else do { S = src.map(s => ({ c: s.c, w: s.w, p: s.p.length > 2 ? simplify(s.p, eps) : s.p })); eps *= 1.35; } while (S.reduce((a, s) => a + s.p.length, 0) > MAXP && eps < .2);
  const q = v => Math.round(clamp(v) * 511) / 511; return { n: cleanText(d.n, 8), s: S.slice(0, 40).map(s => ({ c: s.c, w: s.w, p: s.p.map(p => [q(p[0]), q(p[1])]) })), e: (d.e || []).slice(0, 12).map(e => [q(e[0]), q(e[1]), Math.round(clamp(e[2], .02, .12) * 511) / 511]), ...(d.x ? { x: 1 } : {}) };
}
export const cleanText = (t, n) => [...String(t ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/[<>&"'`]/g, '').trim()].slice(0, n).join('');

// ── 切り抜き ──
const N = 120; let mc; const PADB = .032; // 紙の白い縁
function drawStrokes(g, S, W, extra = 0, ink) { g.lineCap = g.lineJoin = 'round'; for (const s of S) { const w = WIDTH[s.w] ?? WIDTH[1]; g.strokeStyle = g.fillStyle = ink || INKS[s.c]?.c || INKS[0].c; g.lineWidth = (w + extra * 2) * W; const p = s.p; if (p.length < 2) { g.beginPath(); g.arc(p[0][0] * W, p[0][1] * W, g.lineWidth / 2, 0, TAU); g.fill(); continue; } g.beginPath(); g.moveTo(p[0][0] * W, p[0][1] * W); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0] * W, p[i][1] * W, (p[i][0] + p[i + 1][0]) / 2 * W, (p[i][1] + p[i + 1][1]) / 2 * W); g.lineTo(p[p.length - 1][0] * W, p[p.length - 1][1] * W); g.stroke(); } }
function cutout(d) {
  mc ||= Object.assign(document.createElement('canvas'), { width: N, height: N }); const g = mc.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, N, N); g.save(); g.translate(N * .08, N * .08); drawStrokes(g, d.s, N * .84, PADB, '#000'); g.restore();
  const A = g.getImageData(0, 0, N, N).data, on = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) on[i] = A[i * 4 + 3] > 110 ? 1 : 0;
  const out = new Uint8Array(N * N), q = []; for (let i = 0; i < N; i++) for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (!on[k] && !out[k]) { out[k] = 1; q.push(k); }
  while (q.length) { const k = q.pop(), x = k % N; for (const j of [x ? k - 1 : -1, x < N - 1 ? k + 1 : -1, k - N, k + N]) if (j >= 0 && j < N * N && !on[j] && !out[j]) { out[j] = 1; q.push(j); } }
  let F = new Float32Array(N * N); for (let i = 0; i < N * N; i++) F[i] = out[i] ? 0 : 1; // 囲まれたところは紙のまま残す
  for (let r = 0; r < 2; r++) { const B = new Float32Array(N * N); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { let s = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) s += F[(y + b) * N + x + a]; B[y * N + x] = s / 9; } F = B; }
  return { F, loops: contour(F) };
}
// 等高線をたどって輪にする
function contour(F) {
  const next = new Map(), key = (x, y) => Math.round(x * 64) + ',' + Math.round(y * 64), L = .5, f = (a, b) => clamp((L - a) / (b - a || 1e-6));
  for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {
    const a = F[y * N + x], b = F[y * N + x + 1], c = F[(y + 1) * N + x + 1], d = F[(y + 1) * N + x], k = (a > L) | (b > L) << 1 | (c > L) << 2 | (d > L) << 3; if (!k || k === 15) continue;
    const T = [x + f(a, b), y], R = [x + 1, y + f(b, c)], B = [x + f(d, c), y + 1], E = [x, y + f(a, d)], seg = { 1: [[E, T]], 2: [[T, R]], 3: [[E, R]], 4: [[R, B]], 5: [[E, B], [R, T]], 6: [[T, B]], 7: [[E, B]], 8: [[B, E]], 9: [[B, T]], 10: [[T, E], [B, R]], 11: [[B, R]], 12: [[R, E]], 13: [[R, T]], 14: [[T, E]] }[k];
    for (const [p, q] of seg) next.set(key(...p), { p, q });
  }
  const loops = []; while (next.size) { const [k0, s0] = next.entries().next().value; let k = k0, s = s0; const l = []; while (s) { l.push(s.p); next.delete(k); k = key(...s.q); s = next.get(k); } if (l.length > 7) loops.push(l); }
  const area = l => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  const soft = l => { for (let r = 0; r < 3; r++) l = l.map((p, i) => { const a = l[(i - 1 + l.length) % l.length], b = l[(i + 1) % l.length]; return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4]; }); return l; };
  return loops.map(soft).map(l => ({ p: l, a: Math.abs(area(l)) })).filter(l => l.a > 14).sort((a, b) => b.a - a.a).slice(0, 14);
}

// ── 魂：形と色から、名・性格・技・力を決める ──
export function soul(d) {
  const { loops } = cutout(d), seed = seedOf(d), r = k => ((Math.imul(seed ^ (k * 0x9E3779B1), 2654435761) >>> 0) % 10007) / 10007, pk = (a, k) => a[Math.floor(r(k) * a.length)];
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9, len = 0, turn = 0; const use = INKS.map(() => 0);
  for (const s of d.s) { const p = simplify(s.p, .012); for (let i = 0; i < p.length; i++) { x0 = Math.min(x0, p[i][0]); x1 = Math.max(x1, p[i][0]); y0 = Math.min(y0, p[i][1]); y1 = Math.max(y1, p[i][1]); if (i) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); len += l; use[s.c] = (use[s.c] || 0) + l * (WIDTH[s.w] || .05) + 1e-4; } else use[s.c] = (use[s.c] || 0) + 1e-4; if (i && i < p.length - 1) { let a = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]) - Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]); a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (a > 1.35) turn++; } } }
  const w = Math.max(.05, x1 - x0 + .06), h = Math.max(.05, y1 - y0 + .06), size = Math.max(w, h), big = loops[0]; let per = 0; if (big) for (let i = 0; i < big.p.length; i++) { const p = big.p[i], q = big.p[(i + 1) % big.p.length]; per += Math.hypot(p[0] - q[0], p[1] - q[1]); }
  const rd = big ? 4 * Math.PI * big.a / (per * per) : 0, fill = loops.reduce((s, l) => s + l.a, 0) / (w * h * (N * .84) ** 2), asp = h / w;
  const nat = loops.length >= 4 ? 'bits' : size < .42 ? 'tiny' : asp > 1.75 ? 'tall' : asp < .57 ? 'flat' : turn >= 8 || rd < .3 && turn >= 5 ? 'spiky' : fill < .36 ? 'thin' : rd > .70 ? 'round' : 'plain', K = NATURE[nat];
  let ink = 0; use.forEach((u, i) => { if (i && u > use[ink] * (ink ? 1 : .34)) ink = i; }); if (!use[ink]) ink = 0;
  const st = K.st.map((v, i) => clamp(v + Math.floor(r(11 + i) * 3) - 1, 1, 5)), el = INKS[ink].id;
  return { nat, el, ink, st, name: pk(K.heads, 1) + pk(TAILS, 2), like: pk(LIKE, 3), hate: pk(HATE, 4), line: pk(K.lines, 5), seed, box: [x0, y0, x1, y1], size, K };
}

// ── 目玉の置き場所：いちばん大きな紙の、上のほうの幅いちばん広いところ ──
export function autoEyes(d) {
  const { F, loops } = cutout(d); if (!loops.length) return []; const L = loops[0].p; let y0 = 1e9, y1 = -1e9; for (const p of L) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  let best = null; for (let k = .22; k <= .5; k += .04) { const y = Math.round(lerp(y0, y1, k)); let run = 0; for (let x = 0; x <= N; x++) { if (x < N && F[y * N + x] > .5) run++; else { if (run && (!best || run > best.w * 1.12)) best = { w: run, x: x - run / 2, y }; run = 0; } } }
  if (!best) return []; const u = v => (v / N - .08) / .84, h = (y1 - y0) / N, w = best.w / N, r = clamp(Math.min(w * .19, h * .17), .022, .075), c = u(best.x), y = u(best.y); if (w < .13) return [[c, y, Math.max(.034, r)]]; const g = Math.max(r * 1.12, w * .19); return [[c - g, y, r], [c + g, y, r]];
}

// 図鑑の札や便りに貼る絵
export function thumb(d, W = 220, o = {}) { const c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d'), m = W * .08, w = W * .84; g.translate(m, m); if (o.cut !== false) { g.save(); g.shadowColor = '#1a1230a0'; g.shadowBlur = W * .03; g.shadowOffsetY = W * .012; const { loops } = cutout(d); g.fillStyle = '#fffaf0'; g.beginPath(); for (const l of loops) { l.p.forEach(([x, y], i) => { const X = (x / N - .08) / .84 * w, Y = (y / N - .08) / .84 * w; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); } g.fill(); g.restore(); } drawStrokes(g, d.s, w); for (const e of d.e) eye2d(g, e, w); return c; }
export function eye2d(g, [x, y, r], w) { g.save(); g.translate(x * w, y * w); const R = r * w; g.lineWidth = Math.max(1, R * .16); g.strokeStyle = '#2a2036'; g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#1b1426'; g.beginPath(); g.arc(R * .1, R * .3, R * .56, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-R * .12, R * .06, R * .17, 0, TAU); g.fill(); g.restore(); }
export { drawStrokes, cutout };

// ── 立体の体 ──
const BEND = 'float bx = p.x * .5; p.z += sin(uTime * uSp + p.y * 2.6 + uPh) * .045 * uWob + (bx * bx) * uCurl - p.y * p.y * uLean; p.x += sin(uTime * uSp * .5 + p.y * 1.8 + uPh) * .03 * uWob * (p.y + .5);';
const eyeG = merge([{ geo: new THREE.SphereGeometry(1, 20, 12), color: '#ffffff', m: mat(0, 0, 0, 0, 0, 0, 1, 1, .42) }]), pupG = merge([{ geo: new THREE.SphereGeometry(.56, 16, 10), color: '#17101f', m: mat(0, 0, .34, 0, 0, 0, 1, 1, .34) }, { geo: new THREE.SphereGeometry(.17, 8, 6), color: '#ffffff', m: mat(-.2, .24, .5, 0, 0, 0, 1, 1, .4) }]);
const footG = merge([{ geo: new THREE.BoxGeometry(.13, .024, .19), color: '#b7774a', m: mat(0, .045, .03) }, { geo: new THREE.BoxGeometry(.11, .04, .024), color: '#8a5532', m: mat(0, .018, .075) }, { geo: new THREE.BoxGeometry(.11, .04, .024), color: '#8a5532', m: mat(0, .018, -.025) }, { geo: new THREE.SphereGeometry(.052, 12, 8), color: '#fffaf0', m: mat(0, .078, .022, 0, 0, 0, .9, .62, 1.35) }, { geo: new THREE.TorusGeometry(.043, .011, 6, 14, Math.PI), color: '#d8402f', m: mat(0, .062, .05, 0, 0, 0) }]);
const limbG = merge([{ geo: new THREE.CylinderGeometry(.0135, .0135, 1, 7), color: '#2a2036', m: mat(0, -.5, 0) }]), handG = merge([{ geo: new THREE.SphereGeometry(.043, 12, 9), color: '#fffaf0' }]);
let blobT; const blobTex = () => blobT ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 4, 32, 32, 31); q.addColorStop(0, '#1a1040b0'); q.addColorStop(.6, '#1a104060'); q.addColorStop(1, '#1a104000'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

export class Shiki {
  constructor(scene, d, o = {}) {
    this.d = d; this.so = o.soul || soul(d); this.scene = scene; const T = o.tex || 512, cv = document.createElement('canvas'); cv.width = cv.height = T; const g = cv.getContext('2d'); g.fillStyle = '#fff7e8'; g.fillRect(0, 0, T, T);
    g.globalAlpha = .10; for (let i = 0; i < 90; i++) { const x = rand(T), y = rand(T), a = rand(TAU), l = rand(6, 26) * T / 512; g.strokeStyle = i % 3 ? '#b99a63' : '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } g.globalAlpha = 1;
    g.save(); g.translate(T * .08, T * .08); drawStrokes(g, d.s, T * .84); g.restore(); const tex = this.tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
    const { loops } = cutout(d); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const l of loops) for (const p of l.p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } if (!loops.length) { x0 = y0 = 40; x1 = y1 = 80; }
    const S = this.k = 1 / Math.max(x1 - x0, y1 - y0, N * .22), cx = (x0 + x1) / 2, X = x => (x - cx) * S, Y = y => (y1 - y) * S; this.h = (y1 - y0) * S; this.w = (x1 - x0) * S; const dep = .055, parts = [];
    for (const l of loops) { const pts = simplify([...l.p, l.p[0]], .16).slice(0, -1).map(([x, y]) => new THREE.Vector2(X(x), Y(y))); if (pts.length < 3) continue; const e = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: dep, bevelEnabled: true, bevelThickness: .011, bevelSize: .009, bevelSegments: 1, curveSegments: 1 }); e.translate(0, 0, -dep / 2); parts.push({ geo: e, color: '#ffffff' }); }
    const geo = parts.length ? merge(parts) : new THREE.BoxGeometry(.4, .4, .06).toNonIndexed(); { const P = geo.attributes.position, U = geo.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, (P.getX(i) / S + cx) / N, 1 - (y1 - P.getY(i) / S) / N); }
    const u = this.u = { uWob: { value: 1 }, uSp: { value: 3.4 }, uPh: { value: rand(9) }, uCurl: { value: .12 }, uLean: { value: 0 }, uHit: { value: 0 }, uDark: { value: 0 } }, opt = { map: tex, real: false, step: .40, rim: .35, line: .0032, uniforms: u, uv: 'uniform float uWob, uSp, uPh, uCurl, uLean;', vertex: BEND, uf: 'uniform float uHit, uDark;', fragment: 'glow = max(.42, uHit);', late: 'c = mix(c, vec3(1.), uHit * .7); c = mix(c, c * vec3(.62,.50,.86), uDark);' };
    this.body = toonMesh(geo, opt); this.geo = geo; this.pose = new THREE.Group(); this.pose.add(this.body); this.root = new THREE.Group(); this.root.add(this.pose);
    // 目玉
    this.eyes = d.e.map(([ex, ey, er]) => { const G0 = new THREE.Group(), R = er * .84 * N * S, w = toonMesh(eyeG, { real: false, line: .0038, glow: .75 }), p = toonMesh(pupG, { real: false, line: false, glow: .6 }); G0.add(w, p); G0.position.set(X((ex * .84 + .08) * N), Y((ey * .84 + .08) * N), dep / 2 + .02); G0.scale.setScalar(R); this.pose.add(G0); return { g: G0, X: G0.position.x, Y: G0.position.y, Z: dep / 2 + .026 + R * .06, p, x: 0, y: -.3, vx: 0, vy: 0, b: rand(1, 4) }; });
    // 手足：体の輪郭のいちばん下と、わきから生やす
    const span = y => { let a = 1e9, b = -1e9; for (const l of loops) for (const p of l.p) if (Math.abs(p[1] - y) < 2.2) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); } return a < b ? [X(a), X(b)] : null; }, low = x => { let b = -1e9; const px = x / S + cx; for (const l of loops) for (const p of l.p) if (Math.abs(p[0] - px) < 2.2) b = Math.max(b, p[1]); return b > 0 ? Y(b) : .02; };
    const ld = this.ld = clamp(.2 - this.h * .04, .12, .19), hx = clamp(this.w * .2, .06, .2); const limb = (x, y, z, l) => { const G0 = new THREE.Group(), m = toonMesh(limbG, { real: false, line: false }); m.scale.set(1, l, 1); G0.add(m); G0.position.set(x, y, z); this.pose.add(G0); return G0; };
    this.legs = [-1, 1].map(s => { const y = low(s * hx) + .035, l = y + ld, g0 = limb(s * hx, y, 0, l), f = toonMesh(footG, { line: .002, real: false }); f.position.y = -l; g0.add(f); return { g: g0, f, l }; }); const mid = span(lerp(y1, y0, .46)) || [-.2, .2]; this.arms = [-1, 1].map((s, i) => { const l = .19, g0 = limb(mid[i] - s * .02, this.h * .46, .01, l), h = toonMesh(handG, { line: .002, real: false }); h.position.y = -l; g0.add(h); return { g: g0, s }; });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false })); this.blob.rotation.x = -Math.PI / 2; this.blob.renderOrder = 3; scene.add(this.blob);
    this.p = v3(); this.v = v3(); this.last = v3(); this.vel = v3(); this.y = 0; this.gy = 0; this.yaw = 0; this.sc = o.size || 1; this.t = rand(5); this.act = null; this.sq = 0; this.sqv = 0; this.hopT = 0; this.grow = 0; this.flat = 0; this.spin = 0; this.roll = 0; this.want = null; this.vis = true; this.sp = lerp(1.7, 3.6, this.so.st[1] / 5); this.root.scale.setScalar(.001); scene.add(this.root); this.root.traverse(q => q.layers.enable(1));
  }
  get talkPos() { return v3(this.p.x, this.gy + this.y + (this.h + this.ld) * this.sc + .15, this.p.z); }
  at(x, y, z) { this.p.set(x, 0, z); this.gy = y; this.last.copy(this.root.position); return this; }
  squish(v = 3.4) { this.sqv -= v; }
  hit() { this.u.uHit.value = 1; this.squish(4); }
  // 演技：name, 長さ, 終わり
  play(n, sec, end) { this.act = { n, t: 0, d: sec, end }; }
  // 相手へ飛びかかって、帰ってくる。from は床の上の家、to() は動く相手の場所
  leap(to, sec, touch, done) { this.act = { n: 'leap', t: 0, d: sec, to, touch, done, a: this.root.position.clone(), hit: false }; this.squish(5); }
  update(dt, t) {
    this.t += dt; this.grow = Math.min(1, this.grow + dt * 2.1); const A = this.act, K = this.so.nat, R = this.root; let sy = 1, rx = 0, rz = 0, ry = 0, arm = .35 + Math.sin(this.t * 2.2) * .12, arm2 = arm, leg = 0, leg2 = 0, off = 0, free = false;
    // 歩く＝はねる
    if (!A && this.want) { const dx = this.want.x - this.p.x, dz = this.want.z - this.p.z, L = Math.hypot(dx, dz); if (L > (this.near || .12)) { const s = Math.min(L / dt, this.sp * (L > 5 ? 2.6 : L > 2.4 ? 1.7 : 1)); this.p.x += dx / L * s * dt; this.p.z += dz / L * s * dt; this.yaw = turnTo(this.yaw, Math.atan2(dx, dz), 9 * dt); const h0 = this.hopT; this.hopT += dt * (2.1 + s * .35); if (Math.floor(h0) !== Math.floor(this.hopT)) this.squish(2.3); const f = this.hopT % 1; off = Math.sin(f * Math.PI) * .17 * this.sc; leg = Math.sin(this.hopT * TAU) * .9; leg2 = -leg; arm = .5 + Math.sin(this.hopT * TAU) * .7; arm2 = .5 - Math.sin(this.hopT * TAU) * .7; rz = Math.sin(this.hopT * Math.PI) * .09; } else { this.hopT = 0; if (this.face !== undefined) this.yaw = turnTo(this.yaw, this.face, 6 * dt); } } else if (!A && this.face !== undefined) this.yaw = turnTo(this.yaw, this.face, 6 * dt);
    if (this.ground) this.gy = damp(this.gy, this.ground(this.p.x, this.p.z), 14, dt);
    if (A) {
      A.t += dt; const k = clamp(A.t / A.d);
      if (A.n === 'leap') { free = true; const go = .42, back = .60, B = A.to(), H = v3(this.p.x, this.gy, this.p.z); if (k < go) { const q = k / go, e = q * q * (1.6 - .6 * q); R.position.lerpVectors(A.a, B, e); R.position.y += Math.sin(q * Math.PI) * (1.6 + A.a.distanceTo(B) * .11); this.yaw = turnTo(this.yaw, Math.atan2(B.x - A.a.x, B.z - A.a.z), 12 * dt); if (K === 'round') this.roll -= dt * 15; else if (K === 'spiky' || K === 'bits') this.spin += dt * 22; else if (K === 'tall') rx = q * 1.5; else if (K === 'flat') rx = 1.35; else rx = .5 * q; arm = arm2 = 2.7; leg = .5; leg2 = -.5; } else { if (!A.hit) { A.hit = true; A.b = B.clone(); this.squish(9); A.touch?.(A.b); } const q = clamp((k - back) / (1 - back)), e = outCubic(q); R.position.lerpVectors(A.b, H, smooth(0, 1, q)); R.position.y += Math.sin(e * Math.PI) * (1.2 + A.b.distanceTo(H) * .10) + (k < back ? Math.sin((k - go) / (back - go) * Math.PI) * .7 : 0); this.spin = lerp(this.spin, Math.round(this.spin / TAU) * TAU, q); this.roll = lerp(this.roll, Math.round(this.roll / TAU) * TAU, q); rx = K === 'tall' ? 1.5 * (1 - q) : 0; arm = arm2 = 2.2; rz = Math.sin(this.t * 13) * .2 * (1 - q); } if (k >= 1) { this.act = null; this.squish(4); this.spin = this.roll = 0; A.done?.(); } }
      else if (A.n === 'dance') { const b = this.t * 7; off = Math.abs(Math.sin(b)) * .13 * this.sc; rz = Math.sin(b) * .24; ry = Math.sin(b * .5) * .5; arm = 1.6 + Math.sin(b * 2) * .9; arm2 = 1.6 - Math.sin(b * 2) * .9; leg = Math.max(0, Math.sin(b)) * .8; leg2 = Math.max(0, -Math.sin(b)) * -.8; }
      else if (A.n === 'spin') { ry = outCubic(k) * TAU * 3; off = Math.sin(k * Math.PI) * .5 * this.sc; arm = arm2 = 2.4; }
      else if (A.n === 'flop') { const f = smooth(0, .12, k) * (1 - smooth(.72, .86, k)); this.flat = f; } // ぺらっとたおれて、起きあがる
      else if (A.n === 'born') { off = Math.sin(smooth(0, .55, k) * Math.PI) * 1.1 * this.sc; ry = (1 - outCubic(k)) * 13; if (k > .55 && !A.l) { A.l = 1; this.squish(8); } arm = arm2 = 2.6 * (1 - smooth(.7, 1, k)) + .3; }
      if (k >= 1 && this.act === A) { this.act = null; this.flat = 0; A.end?.(); }
    }
    // ゴムのようにつぶれて、のびる
    this.sqv += (-this.sq * 190 - this.sqv * 11) * dt; this.sq = clamp(this.sq + this.sqv * dt, -.55, .45); sy = 1 + this.sq + Math.sin(this.t * 2.6) * .012; const g = outBack(this.grow) * this.sc; if (!free) R.position.set(this.p.x, this.gy + off + this.y, this.p.z);
    const fl = this.flat; R.scale.set(g * (1 - this.sq * .62) * (1 + fl * .12), g * sy, g); R.rotation.set(0, this.yaw + ry, 0); this.pose.rotation.set(rx - fl * 1.52, this.spin, rz); this.pose.position.set(0, this.ld, 0); if (this.roll) { const c = this.h * .5; this.pose.rotation.x = this.roll; this.pose.position.y = this.ld + c - Math.cos(this.roll) * c; this.pose.position.z = -Math.sin(this.roll) * c; }
    this.u.uWob.value = damp(this.u.uWob.value, K === 'thin' ? 2.4 : A ? 1.7 : 1, 4, dt); this.u.uHit.value = Math.max(0, this.u.uHit.value - dt * 4);
    this.arms.forEach((a, i) => { a.g.rotation.z = a.s * (i ? arm2 : arm); a.g.rotation.x = Math.sin(this.t * 3 + i) * .1; }); this.legs.forEach((l, i) => { l.g.rotation.x = i ? leg2 : leg; l.f.rotation.x = -(i ? leg2 : leg) * .5; });
    // ぎょろぎょろの目玉：体の揺れに、黒目がおくれてついてくる
    this.vel.copy(R.position).sub(this.last).divideScalar(Math.max(dt, .001)); this.last.copy(R.position); const ax = clamp(-(this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw)), -9, 9) * 2.4 - rz * 14 - (this.spin ? 20 : 0), ay = clamp(-this.vel.y, -9, 9) * 3 - 7; for (const e of this.eyes) { e.b -= dt; const bl = e.b < .12 ? Math.abs(e.b / .12) : 1; if (e.b < -.12) e.b = rand(1.6, 5); e.vx += (ax - e.x * 34 - e.vx * 4.2) * dt; e.vy += (ay - e.y * 26 - e.vy * 4.2) * dt; e.x += e.vx * dt; e.y += e.vy * dt; const L = Math.hypot(e.x, e.y), m = .36; if (L > m) { e.x *= m / L; e.y *= m / L; e.vx *= -.35; e.vy *= -.35; } e.p.position.set(e.x, e.y, 0); { const U = this.u, T = G.uTime.value * U.uSp.value, bx = e.X * .5; e.g.position.set(e.X + Math.sin(T * .5 + e.Y * 1.8 + U.uPh.value) * .03 * U.uWob.value * (e.Y + .5), e.Y, e.Z + Math.sin(T + e.Y * 2.6 + U.uPh.value) * .045 * U.uWob.value + bx * bx * U.uCurl.value - e.Y * e.Y * U.uLean.value); } e.g.scale.y = e.g.scale.x * Math.max(.12, bl); }
    const lift = Math.max(0, R.position.y - this.gy), bs = this.w * this.sc * 1.25 * clamp(1 - lift * .22, .2, 1); this.blob.position.set(R.position.x, this.gy + .012, R.position.z); this.blob.scale.set(bs, Math.max(.3, bs * .5), 1); this.blob.material.opacity = clamp(1 - lift * .4) * this.grow; this.blob.visible = this.vis && !this.noblob; R.visible = this.vis;
  }
  dispose() { this.scene.remove(this.root, this.blob); this.tex.dispose(); this.geo.dispose(); this.root.traverse(o => o.material?.dispose?.()); this.blob.material.dispose(); this.gone = true; }
}
const turnTo = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k); };

// ── 一筆から、その場でうまれる子（描きそこないの線も、生きものになる） ──
export function fromStroke(raw, c = 0) { const xs = raw.map(p => p[0]), ys = raw.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), s = Math.max(x1 - x0, y1 - y0, 1e-3), k = .8 / s; const d = tidy({ n: '', s: [{ c, w: 1, p: raw.map(([x, y]) => [.5 + (x - (x0 + x1) / 2) * k, .5 + (y - (y0 + y1) / 2) * k]) }], e: [] }); d.e = autoEyes(d); return d; }

// ── はじめからいる、らくがきたち（親分役と、お手本） ──
const arc = (x, y, rx, ry = rx, a0 = 0, a1 = TAU, n = 26) => Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, i / (n - 1)); return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; }), P = Math.PI;
export const DOODLES = [
  { n: 'おむすび', s: [{ c: 0, w: 1, p: [[.5, .12], [.62, .2], [.78, .46], [.9, .72], [.86, .84], [.7, .88], [.3, .88], [.14, .84], [.1, .72], [.22, .46], [.38, .2], [.5, .12]] }, { c: 0, w: 2, p: [[.40, .72], [.40, .84]] }, { c: 0, w: 2, p: [[.50, .72], [.50, .84]] }, { c: 0, w: 2, p: [[.60, .72], [.60, .84]] }, { c: 1, w: 1, p: arc(.5, .57, .06, .045, .2, P - .2, 8) }], e: [[.38, .44, .065], [.62, .44, .065]] },
  { n: 'たこ入道', s: [{ c: 1, w: 1, p: [...arc(.5, .38, .3, .28, P * .86, P * 2.14, 22), [.92, .66], [.84, .74], [.74, .62], [.72, .84], [.62, .86], [.58, .66], [.5, .88], [.42, .66], [.38, .86], [.28, .84], [.26, .62], [.16, .74], [.08, .66], [.22, .49]] }, { c: 1, w: 1, p: arc(.5, .52, .055, .05, 0, TAU, 12) }, { c: 5, w: 2, p: [[.3, .5]] }, { c: 5, w: 2, p: [[.7, .5]] }], e: [[.4, .36, .07], [.6, .36, .07]] },
  { n: 'ねこまた', s: [{ c: 3, w: 1, p: [[.22, .42], [.2, .12], [.38, .24], [.62, .24], [.8, .12], [.78, .42], [.84, .6], [.72, .84], [.5, .9], [.28, .84], [.16, .6], [.22, .42]] }, { c: 0, w: 0, p: [[.44, .6], [.47, .66], [.5, .62], [.53, .66], [.56, .6]] }, { c: 0, w: 0, p: [[.1, .54], [.28, .57]] }, { c: 0, w: 0, p: [[.1, .66], [.28, .63]] }, { c: 0, w: 0, p: [[.9, .54], [.72, .57]] }, { c: 0, w: 0, p: [[.9, .66], [.72, .63]] }, { c: 1, w: 1, p: [[.5, .555]] }], e: [[.36, .46, .072], [.64, .46, .072]] },
  { n: 'からかさ', s: [{ c: 6, w: 1, p: [[.5, .06], [.14, .5], [.24, .56], [.34, .5], [.42, .56], [.5, .5], [.58, .56], [.66, .5], [.76, .56], [.86, .5], [.5, .06]] }, { c: 0, w: 1, p: [[.5, .54], [.5, .92]] }, { c: 1, w: 2, p: [[.5, .56], [.53, .68], [.51, .72]] }, { c: 6, w: 0, p: [[.5, .1], [.36, .5]] }, { c: 6, w: 0, p: [[.5, .1], [.64, .5]] }], e: [[.5, .33, .1]] },
  { n: 'おばけ', s: [{ c: 0, w: 1, p: [...arc(.5, .36, .28, .27, P, TAU, 18), [.8, .6], [.86, .84], [.72, .76], [.64, .9], [.52, .78], [.4, .9], [.32, .76], [.16, .86], [.22, .6], [.22, .36]] }, { c: 1, w: 2, p: [[.5, .55], [.5, .62]] }], e: [[.4, .38, .06], [.6, .38, .06]] },
  { n: 'だるま', s: [{ c: 1, w: 2, p: [...arc(.5, .5, .35, .36, -P / 2, P * 1.5, 30)] }, { c: 0, w: 1, p: [[.3, .36], [.44, .32]] }, { c: 0, w: 1, p: [[.7, .36], [.56, .32]] }, { c: 0, w: 1, p: [[.42, .62], [.5, .59], [.58, .62]] }, { c: 3, w: 1, p: [[.36, .74], [.5, .78], [.64, .74]] }], e: [[.38, .46, .08], [.62, .46, .05]] },
];
