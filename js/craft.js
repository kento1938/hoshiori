// 造形物の質感：16種の素材の絵と凹凸、焼き込んだ陰、縁の擦れ、苔。輪郭線は使わず、光と陰だけで形を見せる
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { G, SHADOW_GLSL, LAMP_GLSL } from './toon.js';

const DIR = new URL('../models/', import.meta.url).href;
const S = 512, NAMES = ['cloth', 'wood', 'lacquer', 'plaster', 'tile', 'stone', 'rock', 'bark', 'moss', 'metal', 'straw', 'paper', 'bamboo', 'dirt', 'grass', 'pave'];
export const LAYER = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const T = { // 1mあたりの繰り返し, 凹凸, 粗さ, 明暗の強さ, 苔のつきやすさ, 縁の擦れ
  cloth: [1.6, .5, .95, .8, 0, .1], wood: [.85, .75, .72, 1.25, .25, .55], lacquer: [.7, .35, .26, .8, .0, .35], plaster: [.36, .28, .92, .5, .05, .15], tile: [.9, .45, .40, 1., .42, .5], stone: [.42, .34, .82, .5, .5, .7], rock: [.24, .95, .84, 1.2, .95, .5], bark: [.55, 1.25, .9, 1.3, .75, 0],
  moss: [.6, 1., 1., 1.1, 0, 0], metal: [1.1, .4, .30, .6, .0, .5], straw: [.8, .9, .95, 1.2, .3, .2], paper: [.7, .4, .85, .8, 0, 0], bamboo: [.9, .5, .45, 1., .15, .3], dirt: [.45, 1., .95, 1.1, 0, 0], grass: [.5, 1., .95, 1.1, 0, 0], pave: [.30, 1., .8, 1.2, .5, 0],
};
const tab = i => `float[16](${NAMES.map(n => T[n][i].toFixed(3)).join(',')})`;
export const MATS_GLSL = /* glsl */`
  uniform highp sampler2DArray uMat;
  const float M_SC[16] = ${tab(0)}; const float M_NR[16] = ${tab(1)}; const float M_RG[16] = ${tab(2)}; const float M_CT[16] = ${tab(3)}; const float M_MS[16] = ${tab(4)}; const float M_ED[16] = ${tab(5)};
  vec4 mtex(vec2 uv, int m){ return texture(uMat, vec3(uv * M_SC[m], float(m))); } // 明るさ・傾きx・傾きy・高さ
  vec3 bumped(vec3 N, vec3 P, vec2 uv, vec2 g, float k){ vec3 a = dFdx(P), b = dFdy(P); vec2 ua = dFdx(uv), ub = dFdy(uv); vec3 p = cross(b, N), q = cross(N, a); vec3 X = p * ua.x + q * ub.x, Y = p * ua.y + q * ub.y; float s = inversesqrt(max(max(dot(X, X), dot(Y, Y)), 1e-12)); return normalize(N + (X * g.x + Y * g.y) * s * k); }`;
// 光：日なたはやわらかく回りこみ、日陰は空と地面の色で満たす。陰には色をつける
export const LIGHT_GLSL = /* glsl */`
  vec3 shine(vec3 base, vec3 N, vec3 Ng, vec3 V, vec3 P, float ao, float rough, float metal, float sheen){
    float nl = dot(N, uL), sh = sunShadow(P, Ng), s = smoothstep(-.12, .62, nl) * sh * mix(.35, 1., smoothstep(.05, .5, ao));
    float up = N.y * .5 + .5; vec3 sk = mix(uShade, vec3(dot(uShade, vec3(.33))), .30); vec3 amb = mix(sk * vec3(1.10,.98,.84), sk * vec3(.98,1.04,1.14), up) * mix(.86, 1.12, up); vec3 aoc = mix(vec3(.24,.17,.28), vec3(1.), pow(ao, .72));
    vec3 dif = base * (1. - metal * .75), c = dif * amb * aoc; c += dif * (uLight * vec3(1.06,1.01,.94) - amb * .82) * s * mix(.75, 1., ao); c += dif * uLight * vec3(.32,.12,.05) * smoothstep(0., .45, s) * smoothstep(1., .4, s) * ao;
    vec3 H = normalize(uL + V); float nh = max(dot(N, H), 0.), nv = max(dot(N, V), 0.), a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.) + 1., D = a2 / (3.14159 * d * d + 1e-5), f = pow(1. - nv, 5.); vec3 F0 = mix(vec3(.045), base, metal), F = F0 + (1. - F0) * f * (1. - rough * .75);
    c += uLight * F * min(D * .30, 5.) * smoothstep(0., .3, nl) * sh * ao;
    vec3 R = reflect(-V, N); float env = smoothstep(-.3, .8, R.y), hor = exp(-abs(R.y - .05) * 6.); vec3 er = mix(uShade * vec3(.52,.45,.58), mix(uFog, vec3(.70,.82,1.), .55), env) + uLight * hor * .42; c += er * F * mix(1.35, .55, rough) * (1. + metal * .75) * mix(.25, 1., ao);
    c += uRim * pow(1. - nv, 3.2) * smoothstep(-.1, .5, dot(N, uRimDir) + .15) * .30 * ao * sheen; return c;
  }`;
const VERT = /* glsl */`
  attribute vec4 color, _surf; varying vec3 vW, vN; varying vec2 vUv; varying vec4 vC; varying vec3 vS; flat varying int vM; varying float vD, vTop; uniform float uTime, uSize; UNIFORMS_V
  void main(){ vec3 p = position, n = normal; vC = color; vUv = uv / 1024.; vM = int(_surf.x + .5); vS = _surf.yzw / 255.; mat4 M = modelMatrix;
    #ifdef USE_INSTANCING
      M = M * instanceMatrix;
      #ifdef USE_INSTANCING_COLOR
        #ifdef TINTM
          if (vM == TINTM) vC.rgb *= instanceColor;
        #else
          vC.rgb *= instanceColor;
        #endif
      #endif
    #endif
    vec4 w = M * vec4(p, 1.); vN = normalize(mat3(M) * n); float sw = vS.z; w.xyz += sw * vec3(sin(uTime * 1.7 + w.x * 1.3 + w.y * 2.1) + sin(uTime * 3.1 + w.z * 2.), 0., cos(uTime * 1.4 + w.z * 1.1 + w.y * 1.7)) * .045;
    VERTEX
    vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const FRAG = /* glsl */`
  precision highp sampler2DArray; uniform vec3 uL, uRimDir, uLight, uShade, uRim, uFog, uFlash; uniform float uTime, uFogD, uKeep, uNightK; uniform sampler2D uNz;
  varying vec3 vW, vN; varying vec2 vUv; varying vec4 vC; varying vec3 vS; flat varying int vM; varying float vD; UNIFORMS_F uniform float uDith;
  ${SHADOW_GLSL} ${LAMP_GLSL} ${MATS_GLSL} ${LIGHT_GLSL}
  void main(){
    if (uDith > .5 && vD < 3.1 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > (vD - 1.95) * .87) discard; // カメラに近すぎる柱や梁は、網目で透かす
    vec3 V = normalize(cameraPosition - vW), Ng = normalize(vN); if (!gl_FrontFacing) Ng = -Ng; vec4 t = mtex(vUv, vM); float ao = vC.a, ct = M_CT[vM], rough = M_RG[vM], metal = vM == 9 ? 1. : 0.; vec3 base = vC.rgb; if (vM == 2) base = mix(vec3(dot(base, vec3(.3, .59, .11))), base, .84) * vec3(.94, .97, 1.);
    vec3 N = bumped(Ng, vW, vUv, (t.gb * 2. - 1.) * -1., M_NR[vM] * 1.05); float big = texture2D(uNz, vW.xz * .045 + vW.y * .031).r, mid = texture2D(uNz, vW.zy * .23 + vW.x * .17).g;
    float lum = 1. + (t.r - .5) * 1.75 * ct; base *= lum; base *= mix(vec3(1.), mix(vec3(.80,.74,.90), vec3(1.05,1.03,.98), smoothstep(.22, .66, t.a)), 1. - metal * .7); base *= mix(.90, 1.10, big);
    float e = smoothstep(.25, .95, vS.x * .85 + (t.a - .5) * .9 + (mid - .5) * .7) * M_ED[vM]; base = mix(base, base * 1.22 + .10, e); rough = mix(rough, min(1., rough + .15), e);
    float ms = M_MS[vM] * smoothstep(.40, .80, Ng.y + (t.a - .5) * .5) * smoothstep(.50, .66, big * .6 + mid * .4 + (1. - ao) * .12) * uMoss; if (ms > .01) { vec4 q = mtex(vUv + .37, 8); base = mix(base, mix(vec3(.30,.44,.22), vec3(.62,.74,.34), q.r) * (.7 + q.a * .5), ms); rough = mix(rough, 1., ms); metal *= 1. - ms; }
    FRAGMENT
    vec3 c = shine(base, N, Ng, V, vW, ao, rough, metal, 1.); float gl = vS.y * uLit;
    if (gl > .02) { float k = gl * mix(.66, 1., uNightK); vec3 lit = vC.rgb * lum * mix(vec3(1.10,1.02,.94), vec3(1.38,1.10,.74), uNightK) * mix(.72, 1.05, ao); c = mix(c, lit, k); gl = k; }
    c += uFlash * .35 * (1. - gl);
    LATE
    c = lamplit(c, vW, N, gl, uKeep); vec3 fogc = uFog + vec3(.16,.09,.02) * pow(max(dot(-V, uL), 0.), 5.); c = mix(c, fogc, clamp(1. - exp(-pow(vD / uFogD, 1.25) * 1.7), 0., .92) * (1. - gl * .5)); gl_FragColor = vec4(min(c, vec3(1.)) * (1. + gl * .22), 1.);
  }`;
const fill = (src, map) => Object.entries(map).reduce((s, [k, v]) => s.replace(new RegExp('\\b' + k + '\\b'), () => '\n' + (v || '') + '\n'), src);
export const matU = { uMat: { value: null } };
export function propMat(o = {}) { return new THREE.ShaderMaterial({ defines: { ...(o.defines || {}) }, uniforms: { ...G, ...matU, uFogD: { value: o.fog ?? 520 }, uKeep: { value: o.keep ?? 0 }, uNightK: o.night || { value: 0 }, uMoss: { value: o.moss ?? 1 }, uLit: { value: o.lit ?? 1 }, ...(o.uniforms || {}) }, vertexShader: fill(VERT, { UNIFORMS_V: o.uv, VERTEX: o.vertex }), fragmentShader: fill(FRAG, { UNIFORMS_F: 'uniform float uMoss, uLit;' + (o.uf || ''), FRAGMENT: o.fragment, LATE: o.late }), side: o.side ?? THREE.FrontSide }); }

// ── 読みこみ ──
const pix = async (url, n) => { const b = await (await fetch(url)).blob(), i = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, n, n); i.close?.(); return g.getImageData(0, 0, n, n).data; };
let texP; export const loadMats = (base = DIR) => texP ||= (async () => {
  const L = await Promise.all(['v', 'x', 'y', 'h'].map(k => pix(`${base}mat-${k}.webp`, S * 4))), d = new Uint8Array(S * S * 64);
  for (let k = 0; k < 4; k++) { const src = L[k]; for (let l = 0; l < 16; l++) { const ox = (l & 3) * S, oy = (l >> 2) * S; for (let y = 0; y < S; y++) { let a = ((oy + y) * S * 4 + ox) * 4, b = (l * S * S + y * S) * 4 + k; for (let x = 0; x < S; x++, a += 4, b += 4) d[b] = src[a]; } } }
  const t = new THREE.DataArrayTexture(d, S, S, 16); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; }; matU.uMat.value = t; return t;
})();
const lib = {}, packs = {}; // 名前 → [近景, 遠景]
export const loadPack = (name, base = DIR) => packs[name] ||= (async () => { const res = await fetch(`${base}${name}.glb`); if (!res.ok) throw new Error(`models/${name}.glb ${res.status}`); let buf = await res.arrayBuffer(); if (new Uint8Array(buf, 0, 2)[0] === 0x1f) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); const g = await new GLTFLoader().parseAsync(buf, ''); g.scene.updateMatrixWorld(true); g.scene.traverse(m => { if (!m.isMesh) return; const [n, l] = [m.name.slice(0, -1).replace(/\.$/, ''), +m.name.slice(-1)], geo = m.geometry, M = m.matrixWorld.clone(); geo.computeBoundingSphere(); (lib[n] ||= [])[l] = { geo, M, r: geo.boundingSphere.radius * M.getMaxScaleOnAxis(), c: geo.boundingSphere.center.clone().applyMatrix4(M) }; }); return lib; })();
export const model = (n, l = 0) => lib[n]?.[l] || lib[n]?.[0];
export function propMesh(n, mat, l = 0) { const q = model(n, l), m = new THREE.Mesh(q.geo, mat); m.matrixAutoUpdate = false; m.matrix.copy(q.M); const g = new THREE.Group(); g.add(m); return g; }

// ── 並べる ── 同じ造形をまとめて描き、近い物は精巧に、遠い物は軽く
const F = new THREE.Frustum(), PV = new THREE.Matrix4(), sp = new THREE.Sphere(), A = new THREE.Matrix4(), tc = new THREE.Color();
export class Field {
  constructor(root, mats) { this.root = root; this.mats = mats; this.kinds = new Map(); this.t = 0; this.k = 1; }
  put(n, M, o) { const q = model(n), s = M.getMaxScaleOnAxis(), i = { M, c: q.c.clone().applyMatrix4(M), r: q.r * s, tint: o.tint, far: o.far }; if (!this.kinds.has(n)) this.kinds.set(n, []); this.kinds.get(n).push(i); return i; }
  add(n, x, y, z, ry = 0, s = 1, o = {}) { if (!lib[n] && !lib[n + 'L']) { console.warn('no model', n); return; } const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, ry, o.rz || 0, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s)); if (lib[n]) this.put(n, M, o); if (lib[n + 'L']) this.put(n + 'L', M, { ...o, tint: o.leaf || (lib[n] ? null : o.tint) }); }
  build() { this.B = []; for (const [n, L] of this.kinds) { const mat = this.mats(n), tint = L.some(i => i.tint), mk = l => { const q = lib[n][l]; if (!q) return null; const m = new THREE.InstancedMesh(q.geo, mat, L.length); m.count = 0; m.frustumCulled = false; if (tint) m.setColorAt(0, tc.set('#fff')); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.visible = false; m.layers.enable(2); m.matrixAutoUpdate = false; this.root.add(m); return { m, M: q.M }; }, hi = mk(0), lo = mk(1); for (const i of L) { i.a = A.multiplyMatrices(i.M, hi.M).clone(); i.b = lo ? A.multiplyMatrices(i.M, lo.M).clone() : i.a; i.t = new THREE.Color(i.tint || '#fff'); } this.B.push({ n, L, hi, lo, tint }); } return this; }
  // 視界に入る物だけを選び直す。背後でも近ければ残す（影を落とすため）
  update(cam, dt, force) { if ((this.t -= dt) > 0 && !force) return; this.t = .10; cam.updateMatrixWorld(); PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); F.setFromProjectionMatrix(PV); const p = cam.getWorldPosition(EP), fk = Math.sqrt(this.k);
    for (const { L, hi, lo, tint } of this.B) { let a = 0, b = 0; for (const i of L) { const d = i.c.distanceTo(p) - i.r; if (d > (i.far || Math.min(520, 26 + i.r * 95)) * fk) continue; if (d > 24) { sp.center.copy(i.c); sp.radius = i.r * 1.4 + 2; if (!F.intersectsSphere(sp)) continue; } if (!lo || d < Math.min(46, 7 + i.r * 5) * this.k) { i.a.toArray(hi.m.instanceMatrix.array, a * 16); if (tint) i.t.toArray(hi.m.instanceColor.array, a * 3); a++; } else { i.b.toArray(lo.m.instanceMatrix.array, b * 16); if (tint) i.t.toArray(lo.m.instanceColor.array, b * 3); b++; } }
      for (const [q, n] of [[hi, a], [lo, b]]) if (q) { q.m.count = n; q.m.visible = n > 0; if (n) { q.m.instanceMatrix.needsUpdate = true; if (tint) q.m.instanceColor.needsUpdate = true; } } } }
}
const EP = new THREE.Vector3();
// 動かない少数の物：ひとまとめに描く
export function many(n, mat, list, l = 0) { const q = model(n, l), m = new THREE.InstancedMesh(q.geo, mat, list.length), X = new THREE.Matrix4(); list.forEach(([x, y, z, ry = 0, s = 1], i) => m.setMatrixAt(i, X.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)).multiply(q.M))); m.frustumCulled = false; return m; }

// ── 葉 ── 木全体がひとつの丸みとして光を受け、逆光で透ける
export const leafU = { uLeaf: { value: null } };
let leafP; export const loadLeaf = (base = DIR) => leafP ||= new Promise((ok, ng) => new THREE.TextureLoader().load(base + 'leaf.webp', t => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; leafU.uLeaf.value = t; ok(t); }, undefined, ng));
export function leafMat(o = {}) { const [a, b, c, d] = o.col; return new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: o.defines || {}, uniforms: { ...G, ...leafU, uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uC: { value: new THREE.Color(c) }, uD: { value: new THREE.Color(d || c) }, uNightK: o.night || { value: 0 }, uFogD: { value: o.fog ?? 520 }, uAmp: { value: o.amp ?? 1 }, uBack: { value: o.back ?? .8 }, uKeep: { value: 0 }, uNear: { value: o.near ?? 1 }, ...(o.uniforms || {}) },
  vertexShader: `attribute vec4 color, _surf; varying vec3 vW, vN, vT; varying vec2 vUv; varying vec4 vC; varying float vD, vR; uniform float uTime, uAmp;
    void main(){ vec3 p = position; mat4 M = modelMatrix; vT = vec3(1.);
      #ifdef USE_INSTANCING
        M = M * instanceMatrix;
        #ifdef USE_INSTANCING_COLOR
          vT = instanceColor;
        #endif
      #endif
      vC = color; vUv = uv / 1024.; vR = _surf.y / 255.; vec4 w = M * vec4(p, 1.); vN = normalize(mat3(M) * normal); float s = _surf.w / 255. * uAmp, g = sin(uTime * .55 + w.x * .06 + w.z * .05) * .5 + .5; g = .35 + g * g * 1.15; float ph = vR * 6.28; w.xyz += s * g * vec3(sin(uTime * 1.3 + w.x * .35 + w.y * .3), .35 * sin(uTime * 2.1 + ph), cos(uTime * 1.1 + w.z * .4 + w.y * .25)) * .10 + s * vec3(sin(uTime * 4.3 + ph + w.y * 3.), cos(uTime * 3.7 + ph * 1.7), sin(uTime * 3.9 + ph * 2.3)) * .016; vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform sampler2D uLeaf, uNz; uniform vec3 uL, uRimDir, uLight, uShade, uRim, uFog, uFlash, uA, uB, uC, uD; uniform float uTime, uFogD, uKeep, uNightK, uBack, uNear; varying vec3 vW, vN, vT; varying vec2 vUv; varying vec4 vC; varying float vD, vR; ${o.uf || ''}
    ${SHADOW_GLSL} ${LAMP_GLSL}
    void main(){ vec4 t = texture2D(uLeaf, vUv); vec2 dx = dFdx(vUv) * vec2(2048., 1024.), dy = dFdy(vUv) * vec2(2048., 1024.); float mip = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))); if (t.a * (1. + mip * .24) < .46) discard; float dz = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); if (uNear > .5 && vD < 4.2 && dz > vD * .32 - .35) discard;
      vec3 V = normalize(cameraPosition - vW), N = normalize(vN); float ao = vC.a, big = texture2D(uNz, vW.xz * .02).r; float v = t.r, k = clamp(ao * .62 + v * .62 - .22 + (big - .5) * .5, 0., 1.);
      vec3 base = mix(mix(uA, uB, smoothstep(.0, .55, k)), uC, smoothstep(.48, 1., k)); base = mix(base, uD, t.g * .55 * smoothstep(.2, .7, ao)); base *= vC.rgb * vT * (.80 + .36 * v);
      float nl = dot(N, uL) * .5 + .5, sh = sunShadow(vW + N * .25, N), s = smoothstep(.34, .80, nl + (v - .55) * .34) * mix(.30, 1., sh) * smoothstep(.10, .55, ao + (v - .5) * .3); float up = N.y * .5 + .5; vec3 sk = mix(uShade, vec3(dot(uShade, vec3(.33))), .25), amb = mix(sk * vec3(.98,.98,.92), sk * vec3(1.0,1.08,1.14), up) * mix(.78, 1.12, up); vec3 aoc = mix(vec3(.30,.28,.42), vec3(1.), smoothstep(.0, .75, ao));
      vec3 c = base * mix(amb * aoc, uLight * vec3(1.08,1.04,.92), s); float bk = pow(max(dot(-V, uL), 0.), 3.) * uBack; c += base * base * uLight * vec3(1.5,1.35,.7) * bk * mix(.25, 1., sh) * smoothstep(.15, .7, ao) * .9 * (1. - uNightK * .75); c += uRim * pow(1. - max(dot(N, V), 0.), 3.) * .10 * ao * s; c += uFlash * .3;
      ${o.late || ''}
      c = lamplit(c, vW, N, 0., uKeep); vec3 fogc = uFog + vec3(.16,.09,.02) * pow(max(dot(-V, uL), 0.), 5.); c = mix(c, fogc, clamp(1. - exp(-pow(vD / uFogD, 1.25) * 1.7), 0., .92)); gl_FragColor = vec4(min(c, vec3(1.)), 1.); }` }); }
export const LEAVES = { broad: ['#2d6b52', '#56a052', '#b2d765', '#d8e07a'], sakura: ['#b9608c', '#f59ab9', '#ffdfe8', '#ff86ac'], maple: ['#8c2433', '#e0492f', '#ffae4c', '#ffd25e'], pine: ['#1c4f52', '#3d8461', '#94c274', '#b9d27a'], sasa: ['#2f7a55', '#6db255', '#cbe27a', '#e6e38a'], cedar: ['#1b4a50', '#36765a', '#84b56a', '#a9c46e'], bush: ['#2a6a55', '#4d9a58', '#a5d06a', '#cfe080'], fern: ['#24654e', '#4c9c56', '#a9d56c', '#c8e07c'], susuki: ['#6a8a4c', '#a7b65a', '#e8d793', '#fff2d0'] };
export const leafKind = n => { n = n.replace(/L$/, ''); if (/^isle/.test(n)) return n.endsWith('p') ? 'pine' : 'sakura'; return ({ matsu: 'pine', sugi: 'cedar', take: 'sasa', tsuta: 'bush' })[n] || n.replace(/\d$/, ''); };
