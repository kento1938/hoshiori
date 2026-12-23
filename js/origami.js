// 折り紙の妖たち。三角の面をひとつずつ並べ、折り目と縁はシェーダーで描く
import * as THREE from 'three';
import { G, cel } from './toon.js';
import { TAU, v3, canvasTex, seeded, lerp } from './util.js';

// 千代紙の柄：麻の葉・青海波・七宝・市松・桜・雲・矢絣・鱗（白＝柄、黒＝地）
export const PATTERN = canvasTex(1024, 512, (g, W, H) => {
  const S = 256; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.strokeStyle = g.fillStyle = '#fff'; g.lineJoin = 'round';
  const at = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * S, (i >> 2) * S, S, S); g.clip(); g.translate((i % 4) * S, (i >> 2) * S); fn(); g.restore(); };
  at(0, () => { g.lineWidth = 5; const w = 64, h = 64; for (let y = -1; y < 5; y++) for (let x = -1; x < 5; x++) { const cx = x * w + (y & 1 ? w / 2 : 0), cy = y * h; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * 36, cy + Math.cos(a) * 36); g.lineTo(cx + Math.sin(a + Math.PI / 3) * 36, cy + Math.cos(a + Math.PI / 3) * 36); g.stroke(); } } });
  at(1, () => { for (let y = 0; y < 11; y++) for (let x = -1; x < 6; x++) { const cx = x * 64 + (y & 1 ? 32 : 0), cy = y * 32; g.fillStyle = '#000'; g.beginPath(); g.arc(cx, cy, 34, 0, TAU); g.fill(); g.lineWidth = 6; for (const r of [30, 19, 8]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); } } });
  at(2, () => { g.lineWidth = 6; for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) if ((x + y) % 2 === 0) { g.beginPath(); g.arc(x * 32, y * 32, 32, 0, TAU); g.stroke(); } });
  at(3, () => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 32, y * 32, 32, 32); });
  at(4, () => { const f = (x, y, s, r) => { g.save(); g.translate(x, y); g.rotate(r); for (let k = 0; k < 5; k++) { g.rotate(TAU / 5); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-s * .6, -s * .5, -s * .4, -s, -s * .1, -s); g.lineTo(0, -s * .85); g.lineTo(s * .1, -s); g.bezierCurveTo(s * .4, -s, s * .6, -s * .5, 0, 0); g.fill(); } g.restore(); }; f(64, 60, 46, .2); f(190, 96, 36, .8); f(96, 190, 34, 1.4); f(214, 214, 46, .5); f(20, 128, 22, 0); f(140, 24, 20, .3); });
  at(5, () => { g.lineWidth = 7; for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) { const X = x * 100 + (y & 1 ? 50 : 0) - 20, Y = y * 56 + 20; g.beginPath(); g.arc(X, Y, 16, .2, 5); g.stroke(); g.beginPath(); g.arc(X + 28, Y - 4, 22, 3.6, 6.8); g.stroke(); g.beginPath(); g.moveTo(X - 24, Y + 18); g.lineTo(X + 62, Y + 18); g.stroke(); } });
  at(6, () => { for (let x = 0; x < 4; x++) for (let y = -1; y < 5; y++) { const X = x * 64, Y = y * 64 + (x & 1 ? 32 : 0); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 32, Y + 26); g.lineTo(X + 64, Y); g.lineTo(X + 64, Y + 34); g.lineTo(X + 32, Y + 60); g.lineTo(X, Y + 34); g.fill(); } });
  at(7, () => { for (let y = 0; y < 6; y++) for (let x = -1; x < 6; x++) { const X = x * 51 + (y & 1 ? 25 : 0), Y = y * 44; g.beginPath(); g.moveTo(X, Y + 44); g.lineTo(X + 25.5, Y); g.lineTo(X + 51, Y + 44); g.fill(); } });
});

// 三角形のならびから、縁か折り目かを自動で見分けてジオメトリにする
function fold(tris) {
  const pos = [], uv = [], col = [], ext = [], bary = [], edge = [], count = new Map();
  const K = p => p.map(x => Math.round(x * 1000)).join(), E = (a, b) => [K(a), K(b)].sort().join('|');
  for (const t of tris) for (let i = 0; i < 3; i++) { const e = E(t[(i + 1) % 3], t[(i + 2) % 3]); count.set(e, (count.get(e) || 0) + 1); }
  for (const t of tris) {
    const o = t[3] || {}, n = v3().crossVectors(v3(...t[1]).sub(v3(...t[0])), v3(...t[2]).sub(v3(...t[0]))).normalize(), ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    const f = [0, 1, 2].map(i => count.get(E(t[(i + 1) % 3], t[(i + 2) % 3])) > 1 ? 1 : 2);
    for (let i = 0; i < 3; i++) {
      const p = t[i]; pos.push(...p); uv.push(...(ax > ay && ax > az ? [p[2], p[1]] : ay > az ? [p[0], p[2]] : [p[0], p[1]]));
      col.push(o.plain ? 1 : 0, o.b ? 1 : 0, o.lit || 0); ext.push(o.w ? o.w(p) : 0); bary.push(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0); edge.push(...f);
    }
  }
  const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  A('position', pos, 3); A('uv', uv, 2); A('color', col, 3); A('aExt', ext, 1); A('aB', bary, 3); A('aF', edge, 3); g.computeVertexNormals(); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.6;
  return g;
}
const mir = (t, o) => [t, [t[0], t[2], t[1]].map(p => [-p[0], p[1], p[2]])].map((q, i) => [...q, o ?? t[3]]);
const both = (...ts) => ts.flatMap(t => mir(t.slice(0, 3), t[3]));

const SHAPES = {
  crane() {
    const w = p => Math.min(1, Math.max(0, (Math.abs(p[0]) - .08) / 1.2)), W = { w }, N = { plain: 1 };
    return fold([
      ...both([[0, -.26, 0], [.13, .02, .02], [0, .02, .36]], [[0, -.26, 0], [0, .02, -.36], [.13, .02, .02]], [[0, .17, 0], [0, .02, .36], [.13, .02, .02]], [[0, .17, 0], [.13, .02, .02], [0, .02, -.36]]),
      ...both([[.02, .0, .3], [0, -.12, .16], [0, .62, .74]], [[0, .62, .74], [.045, .58, .7], [0, .4, 1.02], N], [[.02, 0, .3], [0, .62, .74], [0, .1, .12]]),
      ...both([[.03, .0, -.28], [0, .72, -.92], [0, -.1, -.14]], [[.03, 0, -.28], [0, .1, -.1], [0, .72, -.92]]),
      ...both([[.08, .04, .42], [1.4, .24, .1], [.09, .12, 0], W], [[.09, .12, 0], [1.4, .24, .1], [.08, .04, -.44], W], [[.08, .04, -.44], [1.4, .24, .1], [.98, .1, -.6], { w, b: 1 }]),
    ]);
  },
  fox() {
    const L = { w: p => Math.max(0, .5 - p[1]) * (p[2] > 0 ? 1 : -1) }, P = { plain: 1 };
    return fold([
      ...both([[0, .74, 1.12], [.32, .98, .62], [0, 1.16, .56]], [[0, .74, 1.12], [0, .62, .62], [.32, .98, .62], P], [[0, 1.16, .56], [.32, .98, .62], [0, .92, .3]], [[.05, 1.13, .56], [.33, .97, .6], [.29, 1.58, .46]], [[.33, .97, .6], [.16, 1.02, .42], [.29, 1.58, .46], P]),
      ...both([[0, .92, .3], [.22, .55, .3], [0, .78, -.62]], [[.22, .55, .3], [.24, .5, -.6], [0, .78, -.62]], [[.22, .55, .3], [0, .32, .3], [.24, .5, -.6]], [[0, .32, .3], [0, .32, -.56], [.24, .5, -.6]], [[0, .92, .3], [0, .5, .58], [.22, .55, .3], P], [[0, .5, .58], [0, .32, .3], [.22, .55, .3], P]),
      ...both([[.22, .55, .34], [.12, .42, .08], [.2, -.02, .5], L], [[.24, .52, -.42], [.1, .42, -.66], [.22, -.02, -.52], L]),
      ...both([[0, .74, -.58], [.28, .92, -1.12], [0, 1.24, -1.3]], [[0, .74, -.58], [0, .68, -1.2], [.28, .92, -1.12]], [[0, 1.24, -1.3], [.28, .92, -1.12], [0, 1.66, -1.92], P], [[0, .68, -1.2], [0, 1.66, -1.92], [.28, .92, -1.12], P]),
      ...both([[.09, .955, .905], [.2, .985, .77], [.13, .985, .8], { lit: 1 }]),
    ]);
  },
  balloon() {
    const t = [], N = 8, M = 6, P = (i, j) => { const a = i / N * TAU, b = -Math.PI / 2 + j / M * Math.PI, r = Math.cos(b); return [Math.cos(a) * r, Math.sin(b) * .92, Math.sin(a) * r]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const o = { b: i % 2, plain: j === 0 || j === M - 1 ? 1 : 0 }, a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); if (j > 0) t.push([a, c, b, o]); if (j < M - 1) t.push([a, d, c, o]); }
    for (const s of [-1, 1]) t.push([[s * .22, .2, .965], [s * .4, .2, .905], [s * .31, .02, .955], { lit: 1 }]);
    return fold(t);
  },
  kabuto() {
    const P = { plain: 1 }, B = { b: 1 };
    return fold([
      ...both([[0, 1.15, 0], [0, .1, .72], [1.0, .06, 0]], [[0, 1.15, 0], [1.0, .06, 0], [0, .1, -.6]]),
      ...both([[0, .02, .82], [1.12, 0, .04], [1.08, .24, .02], B], [[0, .02, .82], [1.08, .24, .02], [0, .34, .72], B], [[1.12, 0, .04], [0, .02, -.66], [1.08, .24, .02], B], [[0, .02, -.66], [0, .34, -.58], [1.08, .24, .02], B]),
      ...both([[.04, .42, .68], [.34, .62, .5], [1.0, 1.72, .3], P], [[.34, .62, .5], [.62, .5, .36], [1.0, 1.72, .3], P]),
      ...both([[0, .34, .76], [.17, .56, .7], [0, .8, .6], { lit: 1 }]),
      ...both([[0, -.02, .5], [0, -.95, .3], [.5, -.05, 0], { b: 1 }], [[.5, -.05, 0], [0, -.95, .3], [.42, -.85, -.1], { b: 1 }], [[.5, -.05, 0], [.42, -.85, -.1], [0, -.1, -.5], { b: 1 }]),
      ...both([[.1, -.2, .5], [.34, -.12, .37], [.24, -.3, .4], { lit: 1 }]),
    ]);
  },
  shuriken() {
    const t = []; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, R = (x, y, z) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z], o = k % 2 ? { b: 1 } : { plain: 1 }; for (const z of [.09, -.09]) { const f = z > 0 ? q => q : q => [q[0], q[2], q[1]]; t.push([...f([R(-.26, .26, 0), R(.26, .26, 0), R(.12, 1.05, 0)]), o]); t.push([...f([R(0, 0, z), R(.26, .26, 0), R(-.26, .26, 0)]), o]); } } return fold(t);
  },
  whale() {
    const sec = [[5.9, .5, .55, -.35], [4.6, 2.0, 1.5, -1.25], [2.4, 2.75, 2.15, -2.05], [0, 2.7, 2.2, -2.0], [-2.4, 2.05, 1.75, -1.35], [-4.6, 1.15, 1.15, -.5], [-6.6, .42, .72, .12]];
    const w = p => Math.max(0, -p[2] + 1) / 8, up = { w }, belly = { w, plain: 1 };
    const ring = ([z, x, t, b]) => [[0, t, z], [x * .62, t * .72, z], [x, lerp(b, t, .42), z], [x * .74, b * .72 + .1, z], [0, b, z]], T = [];
    for (let i = 0; i < sec.length - 1; i++) { const a = ring(sec[i]), b = ring(sec[i + 1]); for (let j = 0; j < 4; j++) { const o = j < 2 ? up : belly; T.push(...both([a[j], a[j + 1], b[j + 1], o], [a[j], b[j + 1], b[j], o])); } }
    const n = ring(sec[0]); for (let j = 0; j < 4; j++) T.push(...both([[0, .05, 6.7], n[j + 1], n[j], j < 2 ? up : belly]));
    T.push(...both([[2.5, -.6, 2.6], [5.0, -1.9, .4], [2.4, -.9, .6], { w: p => p[0] > 4 ? 2 : 0 }], [[2.5, -.6, 2.6], [4.3, -1.0, 2.0], [5.0, -1.9, .4], { b: 1, w: p => p[0] > 4 ? 2 : 0 }]));
    T.push(...both([[0, .55, -6.2], [3.3, 1.1, -9.2], [0, .75, -8.0], up], [[0, .55, -6.2], [2.3, .85, -7.2], [3.3, 1.1, -9.2], { w, b: 1 }]));
    T.push(...both([[2.52, .34, 3.75], [2.44, .62, 4.05], [2.3, .34, 4.35], { lit: 1 }], [[2.52, .34, 3.75], [2.3, .34, 4.35], [2.44, .1, 4.05], { lit: 1 }]));
    return fold(T);
  },
};
const ANIM = {
  crane: `float f = sin(uTime * 5.2 + uPh) * .5 * aExt * uMove + .16 * aExt; p.y += abs(p.x) * f; p.x *= 1. - abs(f) * .28;`,
  fox: `p.z += sin(uTime * 9. + uPh + step(0., position.x) * 1.2) * .6 * aExt * uMove;`,
  balloon: `p *= 1. + sin(uTime * 2.2 + uPh + p.y * 2.) * .035 * uMove;`,
  kabuto: `p.y += sin(uTime * 2. + uPh + p.x) * .02 * uMove;`,
  shuriken: `float a = uTime * 13. * uMove + uPh; p.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xy;`,
  whale: `p.y += sin(uTime * 1.25 + p.z * .38) * aExt * .95 * uMove; p.x += cos(uTime * .7 + p.z * .3) * aExt * .3 * uMove;`,
};
const geos = {};
export function makePaper(kind) {
  const geometry = geos[kind] ||= SHAPES[kind]();
  const uniforms = { uPh: { value: Math.random() * 9 }, uMove: { value: 1 }, uA: { value: new THREE.Color('#e8452c') }, uB: { value: new THREE.Color('#ffd98a') }, uPat: { value: PATTERN }, uId: { value: 0 }, uPS: { value: kind === 'whale' ? .16 : .55 }, uHit: { value: 0 }, uIce: { value: 0 }, uCharm: { value: 0 }, uVoid: { value: 0 }, uSeen: { value: 1 } };
  const m = new THREE.Mesh(geometry, cel({
    flat: true, side: THREE.DoubleSide, fog: 210, rim: .25, step: .46, uniforms,
    uv: 'attribute vec3 aB, aF; varying vec3 vB, vF; uniform float uPh, uMove;', vertex: 'vB = aB; vF = aF; ' + ANIM[kind],
    uf: 'varying vec3 vB, vF; uniform vec3 uA, uB; uniform sampler2D uPat; uniform float uId, uPS, uHit, uIce, uCharm, uSeen, uVoid;',
    fragment: /* glsl */`
      if (vD < 3.6 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > vD * .42 - .5) discard; // 目の前をふさぐ妖は透かす
      vec2 q = fract(vUv * uPS) * .984 + .008; q = (q + vec2(mod(uId, 4.), 1. - floor(uId / 4.))) * vec2(.25, .5);
      float pt = textureGrad(uPat, q, dFdx(vUv * uPS) * vec2(.25,.5), dFdy(vUv * uPS) * vec2(.25,.5)).r;
      vec3 paper = mix(uA, uB, vC.g * .9); vec3 ink = mix(uB, uA, vC.g * .9);
      base = mix(paper, ink, pt * .82 * (1. - vC.r)); base = mix(base, vec3(1.,.965,.89), vC.r);
      if (!gl_FrontFacing) base = mix(base, base * vec3(.86,.84,.92), .8);
      base = mix(base, vec3(.62,.88,1.), uIce * .72); base = mix(base, vec3(1.,.62,.78), uCharm * .55);
      glow = max(max(vC.b, uHit), .36);`,
    late: /* glsl */`
      vec3 e = vB / max(fwidth(vB), 1e-5); float br = 99., cr = 99.;
      for (int i = 0; i < 3; i++) { if (vF[i] > 1.5) br = min(br, e[i]); else cr = min(cr, e[i]); }
      float far = smoothstep(120., 30., vD);
      c = mix(c, mix(c, vec3(1.), .62), (1. - smoothstep(.4, 1.5, cr)) * .8 * far);
      c = mix(c, vec3(.15,.09,.24), (1. - smoothstep(.9, 2.2, br)) * mix(.5, .95, far));
      c = mix(c, vec3(1.,.93,.55), vC.b); c = mix(c, vec3(1.), uHit * .85);
      if (uVoid > 0.) { float vn = sin(vO.x * 3. + uTime * 1.7) * sin(vO.y * 4. - uTime * 2.3) * sin(vO.z * 3. + uTime); c = mix(vec3(.045,.02,.10), vec3(.16,.07,.30), smoothstep(.0, .5, vn)); c = mix(c, vec3(.85,.16,.38), (1. - smoothstep(.3, 1.6, cr)) * .55); c = mix(c, vec3(1.,.55,.70), uHit * .8); glow = 1.; }`,
  }));
  return { mesh: m, u: uniforms };
}

// 妖がほどけると現れる、一枚の願い
export function makeSheets(scene, n = 7) {
  const geo = new THREE.PlaneGeometry(1, 1, 8, 8);
  return Array.from({ length: n }, () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const map = new THREE.CanvasTexture(cv); map.anisotropy = 4;
    const uniforms = { uTime: G.uTime, map: { value: map }, uFold: { value: 1 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uPat: { value: PATTERN }, uId: { value: 0 }, uBurn: { value: 0 }, uShade: G.uShade };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, transparent: true,
      vertexShader: /* glsl */`uniform float uFold, uTime; varying vec2 vUv; varying float vL; float tri(float x){ return abs(fract(x) - .5) * 2.; }
        void main(){ vUv = uv; vec3 p = position; float a = uFold * 1.52, b = smoothstep(.25, 1., uFold) * 1.52; float tx = tri(p.x * 2. + .5), ty = tri(p.y * 2. + .5);
          p.z = tx * .25 * sin(a) + ty * .25 * sin(b); p.x *= cos(a); p.y *= cos(b); p.z += sin(uTime * 2.4 + p.x * 5. + p.y * 3.) * .018 * (1. - uFold);
          vL = 1. - (step(.5, fract(position.x * 2. + .25)) * .16 * sin(a) + step(.5, fract(position.y * 2. + .25)) * .16 * sin(b)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: /* glsl */`uniform sampler2D map, uPat; uniform vec3 uA, uB; uniform float uId, uBurn, uTime; varying vec2 vUv; varying float vL;
        void main(){ vec3 c; if (gl_FrontFacing) c = texture2D(map, vUv).rgb; else { vec2 q = (fract(vUv * 2.) * .98 + .01 + vec2(mod(uId, 4.), 1. - floor(uId / 4.))) * vec2(.25, .5); c = mix(uA, uB, texture2D(uPat, q).r * .8); }
          vec2 e = min(vUv, 1. - vUv); float b = min(e.x, e.y); c = mix(vec3(.2,.12,.28), c, smoothstep(.004, .010, b));
          float n = sin(vUv.x * 23. + sin(vUv.y * 17.) * 2.) * .5 + sin(vUv.y * 31. + vUv.x * 9.) * .5; float k = length(vUv - .5) * 1.5 + n * .09 + uBurn * 1.5 - 1.25;
          if (k > 0.) discard; c = mix(c, vec3(1.,.82,.4), smoothstep(-.09, -.03, k) * step(.001, uBurn)); gl_FragColor = vec4(c * vL, 1.); }`,
    }));
    mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh);
    return {
      mesh, u: uniforms, free: true,
      write(text, who) {
        const g = cv.getContext('2d'), r = seeded(text.length * 77); g.fillStyle = '#fff6e3'; g.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(190,150,110,${r(.05, .2)})`; g.lineWidth = r(.6, 1.8); g.beginPath(); const x = r(512), y = r(512); g.moveTo(x, y); g.quadraticCurveTo(x + r(-40, 40), y + r(-40, 40), x + r(-60, 60), y + r(-60, 60)); g.stroke(); }
        g.strokeStyle = 'rgba(160,120,140,.35)'; g.lineWidth = 2.5; g.beginPath(); for (const k of [128, 256, 384]) { g.moveTo(k, 0); g.lineTo(k, 512); g.moveTo(0, k); g.lineTo(512, k); } g.moveTo(0, 0); g.lineTo(512, 512); g.moveTo(512, 0); g.lineTo(0, 512); g.stroke();
        const lines = text.split('／'), fs = Math.min(84, 430 / Math.max(...lines.map(l => l.length))); g.fillStyle = '#2d2140'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${fs}px "Klee One", serif`;
        const gap = Math.min(118, 380 / lines.length); lines.forEach((l, i) => [...l].forEach((c, k) => { const x = 256 + ((lines.length - 1) / 2 - i) * gap + (lines.length < 4 ? 18 : 0), y = 42 + fs / 2 + k * fs * 1.0; if ('ー〜'.includes(c)) { g.save(); g.translate(x, y); g.rotate(Math.PI / 2); g.fillText(c, 0, 0); g.restore(); } else g.fillText(c, x + ('、。'.includes(c) ? fs * .6 : 'っゃゅょぁぃぅぇぉ'.includes(c) ? fs * .1 : 0), y - ('、。'.includes(c) ? fs * .55 : 0)); }));
        g.font = '600 32px "Klee One", serif'; g.fillStyle = '#c23d33'; [...who].forEach((c, k) => g.fillText(c, 42, 500 - (who.length - k) * 34)); map.needsUpdate = true;
      },
    };
  });
}

export const WISHES = [
  ['背があと５センチ／のびますように', '小四'], ['ポチが／帰ってきますように', '八歳'], ['カレーが／いいです', '五歳'], ['うちゅうひこうしに／なる', '六歳'], ['ピーマンが／ぜんめつしますように', '七歳'],
  ['おばあちゃんの／手がなおりますように', '九歳'], ['あの子と／同じクラスに', '中一'], ['締め切りが／のびますように', '三十四歳'], ['もういちど／ピアノを弾きたい', '七十八歳'], ['お父さんが／早く帰ってきますように', '六歳'],
  ['猫が／ひざに乗りますように', '四十歳'], ['妹に／やさしくなれますように', '十歳'], ['店が／続きますように', '六十二歳'], ['逆上がりが／できますように', '小二'], ['また四人で／海へ行けますように', '高三'],
  ['おこづかい／百万円', '小五'], ['ちゃんと／ごめんって言えますように', '十四歳'], ['世界中の人が／おなかいっぱい', '八歳'], ['初雪を／いっしょに見たい', '二十歳'], ['じいちゃんの／畑が豊作に', '十一歳'],
  ['恐竜に／あいたい', '四歳'], ['今度こそ／禁煙', '五十一歳'], ['夢で母に／会えますように', '六十九歳'], ['合格したら／髪を青くする', '浪人生'], ['友だちが／ひとりできますように', '転校生'],
  ['サンタさん／夏も来て', '五歳'], ['この町が／ずっとありますように', '八十五歳'], ['声が／届きますように', '歌手志望'], ['はやく／おとなになりたい', '七歳'], ['もう少し／子どもでいたい', '十九歳'],
  ['推しが／幸せでありますように', '二十六歳'], ['お弁当に／からあげ', '高一'], ['転ばない一年', '九十歳'], ['花火を／さいごまで見たい', '十二歳'], ['先生みたいな／先生になる', '大学生'], ['ひみつ', '九歳'],
];
export const LAST_WISH = ['もういちど／みんなで／星が見られますように', '千年まえの子'];
