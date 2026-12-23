// 登場人物：読み込み、アニメ調の陰影、動きの合成、髪と布の揺れ、表情、装身具
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { G, cel, toonMesh, LAMP_GLSL, SHADOW_GLSL } from './toon.js';
import { v3, clamp, lerp, damp, smooth, rand, pick, TAU, mat, merge, lathe, canvasTex } from './util.js';

const Q = THREE.Quaternion, ZERO = v3(), UP = v3(0, 1, 0);

// ── 陰影 ── 顔は専用の影、肌と布で影の色を変え、硬い縁の光と金の照りを入れる
const VS = /* glsl */`
  #include <common>
  #include <skinning_pars_vertex>
  #include <morphtarget_pars_vertex>
  varying vec3 vN, vW, vO; varying vec2 vUv; varying float vD; uniform float uWidth; uniform vec3 uLd;
  #ifdef V2
    attribute vec4 color; varying vec4 vC;
  #endif
  void main(){
    vUv = uv; vO = position;
    #ifdef V2
      vC = color;
    #endif
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    vec4 w = modelMatrix * vec4(transformed, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal);
    vec4 mv = viewMatrix * w; vD = -mv.z;
    #ifdef OUTLINE
      float o = uWidth * clamp(vD, .5, 22.);
      #if defined(V2)
        o *= mix(1., .55, smoothstep(2., 7., vD));
      #endif
      mv.xyz += normalize(mat3(viewMatrix) * vN) * o; mv.z -= o * .5;
    #endif
    #ifdef HSHADOW
      vec3 lv = normalize(mat3(viewMatrix) * uLd); mv.xyz += vec3(-lv.x * .016, -.019, .004);
    #endif
    gl_Position = projectionMatrix * mv;
  }`;
const FS = /* glsl */`
  uniform sampler2D map; uniform vec3 uL, uRimDir, uLight, uShade, uRim, uFog, uFlash, uHR, uHF, uTint, uCk; uniform float uTime, uFogD, uFade, uEmi, uHit, uInk;
  varying vec3 vN, vW, vO; varying vec2 vUv; varying float vD;
  float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  #ifdef V2
    varying vec4 vC; uniform vec3 uLine;
    vec3 envGold(vec3 R, vec3 N, vec3 V, vec3 b){ // 空と地平と足元が映る金
      float y = R.y; vec3 e = mix(b * vec3(.78,.58,.44), b * vec3(1.06,.95,.74), smoothstep(-.80, -.15, y)); e = mix(e, vec3(1.,.95,.80), smoothstep(-.06, .04, y) * (1. - smoothstep(.10, .34, y)) * .95); e = mix(e, mix(b * .86, uShade * 1.1, .18), smoothstep(.24, .55, y)); e = mix(e, b * 1.18 + .05, smoothstep(.62, .95, y));
      float sp = max(dot(R, uL), 0.); return e * mix(uLight, vec3(1.), .6) + vec3(1.,.93,.74) * (pow(sp, 60.) * 1.3 + pow(sp, 9.) * .22); }
  #endif
  ${SHADOW_GLSL}
  ${LAMP_GLSL}
  void main(){
    vec2 uv_ = vUv;
    #if defined(V2) && defined(IRIS)
      { vec3 Vv = normalize(cameraPosition - vW), U = normalize(cross(uHF, uHR)); vec2 q = vUv - .5; float dep = .050 * (1. - smoothstep(0., .5, length(q))); uv_ = vUv - vec2(dot(Vv, uHR), -dot(Vv, U)) * dep; }
    #endif
    vec4 t = texture2D(map, uv_); vec3 base = t.rgb;
    #if defined(V2) && defined(IRIS)
      t.a = texture2D(map, vUv).a;
    #endif
    #ifdef CUT
      if (t.a < .45) discard;
    #endif
    #ifdef HSHADOW
      gl_FragColor = vec4(mix(vec3(.90,.70,.74), uShade * 1.12, .30), 1.); return;
    #endif
    if (uFade < .995 && h1(floor(gl_FragCoord.xy)) > uFade) discard;
    #ifdef OUTLINE
      #ifdef V2
        #if defined(SKIN) || defined(FACE)
          vec3 ol = vec3(.62,.30,.30);
        #elif defined(HAIR)
          vec3 ol = mix(vec3(.40,.36,.62), base * vec3(.62,.34,.46), smoothstep(.06, .32, base.r - base.b));
        #else
          float ol_ = dot(base, vec3(.3,.59,.11)); vec3 ol = mix(base * base * .42 + vec3(.03,.015,.05), vec3(.44,.38,.58), smoothstep(.55, .9, ol_));
        #endif
      #else
        vec3 ol = mix(base * base * .5, vec3(.16,.07,.16), .35);
      #endif
      gl_FragColor = vec4(mix(ol * mix(vec3(1.), uLight, .5), uFog, clamp(vD / uFogD, 0., .85)), 1.); return;
    #else
    vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (!gl_FrontFacing) N = -N;
    vec3 warm = mix(uLight, vec3(1.), .45), c; float lit = 1., ao = 1.;
    #ifdef V2
      vec3 sT = normalize(cross(uL, vec3(.3,.9,.1))), sB = cross(uL, sT); float shd = 0.; for (int i = 0; i < 4; i++) { float a_ = float(i) * 1.5708 + .6; shd += sunShadow(vW + (sT * cos(a_) + sB * sin(a_)) * .011, N); } shd = smoothstep(.10, .90, shd * .25);
    #else
      float shd = sunShadow(vW, N);
    #endif
    #ifdef V2
      ao = vC.r;
      #ifdef CLOTH
        if (!gl_FrontFacing) { float lu = dot(base, vec3(.3,.59,.11)); base = uLine * (.72 + .36 * lu); }
        else { float fade = smoothstep(6., 1.2, vD); vec2 q = vUv * vec2(420., 520.); N = normalize(N + (vec3(sin(q.x + sin(q.y * .5) * 1.5), sin(q.y), sin(q.x - q.y)) * .012) * fade); }
      #endif
    #endif
    #if defined(FACE)
      vec2 l = normalize(vec2(dot(uL, uHR), dot(uL, uHF)) + 1e-4); float side = sign(l.x), x = vO.x * side / .078;
      float edge = mix(1.35, -1.25, smoothstep(-.75, .72, l.y)); x += .16 * smoothstep(.02, .0, abs(vO.x)) - .10 * smoothstep(0., .07, abs(vO.x)) * step(vO.x * side, 0.);
      lit = smoothstep(edge - .05, edge + .05, x) * mix(1., shd, .85);
      #ifdef V2
        lit *= smoothstep(.20, .42, ao + .12);
      #endif
      vec3 sh = base * mix(vec3(.93,.74,.76), uShade * 1.18, .28); float band = lit * (1. - lit) * 4.;
      c = mix(sh, base * warm, lit); c = mix(c, base * vec3(1.05,.70,.62), band * .30);
      vec2 ck = (vec2(abs(vO.x), vO.y) - uCk.xy) / vec2(.021, .011); c = mix(c, c * vec3(1.,.80,.80), exp(-dot(ck, ck)) * uCk.z);
      #ifdef V2
        c *= mix(vec3(.86,.66,.66), vec3(1.), smoothstep(.15, .85, ao)); { vec3 H = normalize(uL + V); c += vec3(1.,.93,.88) * pow(max(dot(N, H), 0.), 42.) * .10 * lit; }
      #endif
    #elif defined(EYE)
      c = base * mix(uLight, vec3(1.), .55);
      #if defined(V2) && defined(IRIS)
        { float r = length(vUv - .5) * 2.; vec2 lq = vec2(dot(uL, uHR), .55); float caus = smoothstep(.95, .25, r) * smoothstep(-.1, .9, dot(normalize(vUv - .5 + 1e-4), normalize(vec2(-lq.x, .9)))); c += base * caus * .55 + vec3(1.,.7,.55) * caus * .10; }
      #endif
      #if defined(WHITE) && !defined(V2)
        c *= mix(vec3(.74,.70,.88), vec3(1.), smoothstep(uCk.y + .040, uCk.y + .022, vO.y));
      #endif
    #else
      float d = dot(N, uL) * .5 + .5; d = min(d, mix(.36, 1., shd)); d -= (1. - ao) * .20;
      #if defined(V2) && defined(METAL)
        { vec3 R = reflect(-V, N); c = envGold(R, N, V, base) * mix(vec3(.74,.60,.58), vec3(1.), smoothstep(.05, .7, ao)) * mix(vec3(.80,.76,.90), vec3(1.), shd); lit = shd; c += base * uEmi; }
      #elif defined(V2) && defined(GEM)
        { float f0 = 1. - max(dot(N, V), 0.); vec3 R = reflect(-V, N); c = mix(base * .45, base * 1.25, smoothstep(.0, .9, d)) + base * pow(max(dot(-N, uL), 0.) * .6 + .3, 2.) * .8 + vec3(1.) * pow(max(dot(R, uL), 0.), 40.) + vec3(1.,.8,.85) * f0 * f0 * .35; c += base * uEmi; }
      #elif defined(SKIN)
        lit = smoothstep(.47, .51, d); vec3 sh = base * mix(vec3(.92,.72,.74), uShade * 1.15, .3); float band = smoothstep(.43, .48, d) * (1. - smoothstep(.48, .54, d));
        c = mix(sh, base * warm, lit); c = mix(c, base * vec3(1.05,.68,.60), band * .35);
        #ifdef V2
          c *= mix(vec3(.80,.62,.66), vec3(1.), smoothstep(.1, .85, ao)); c += vec3(1.,.93,.88) * pow(max(dot(N, normalize(uL + V)), 0.), 36.) * .10 * lit;
        #endif
      #else
        lit = smoothstep(.485, .515, d); float deep = smoothstep(.22, .27, d); vec3 sv = mix(uShade, vec3(.74,.70,.90), .45);
        vec3 sh = base * mix(sv * vec3(.80,.76,.92), sv, deep); c = mix(sh, base * warm, lit);
        #if defined(HAIR)
          float ny = N.y, st = sin(vUv.x * 95.) * .5 + sin(vUv.x * 41. + 1.7) * .5, ce = .52 + V.y * .30, w = .055 + .03 * st;
          float ring = smoothstep(w, w * .35, abs(ny - ce + st * .045)) * smoothstep(.15, .5, dot(N, V)); 
          #ifdef V2
            float st2 = sin(vUv.x * 610.) * .5 + sin(vUv.x * 263. + 1.3) * .5; ring *= .30; c = mix(c, c * vec3(.93,.92,1.02), smoothstep(.75, .1, vUv.y) * .5 * (1. - lit * .5)); float eg = vC.g; c *= mix(1., .80, smoothstep(.55, 1., eg)); c *= mix(vec3(.66,.60,.78), vec3(1.), smoothstep(.10, .80, ao)); c *= 1. + st2 * .018;
            vec3 T = normalize(vec3(0., -1., 0.) - N * dot(vec3(0., -1., 0.), N) + 1e-4), H = normalize(uL + V); float th = dot(normalize(T + N * (st * .10 + .10)), H), sA = pow(max(sqrt(1. - th * th), 0.), 90.) * smoothstep(-.1, .4, dot(N, uL)); float zz = abs(fract(vUv.x * 9.) - .5) * .10; float hb = smoothstep(.985 - zz * .3, .996, sqrt(max(1. - th * th, 0.))) * smoothstep(.0, .5, dot(N, uL)) * smoothstep(.75, .35, vUv.y); c += (base * .35 + .16) * sA * .20 * shd + (base * .3 + .12) * hb * .55 * shd;
            float tr = pow(max(dot(V, -uL), 0.), 3.) * (1. - max(dot(N, V), 0.)); c += base * uLight * tr * .5;
          #endif
          c += (base * .5 + .16) * ring * mix(.35, 1., lit);
        #else
          float gold = smoothstep(.10, .24, min(base.r, base.g) - base.b * 1.12) * step(.5, base.r); vec3 H = normalize(uL + V); float sp = dot(N, H), mv = dot(N, normalize(V + vec3(0.,.55,0.)));
          vec3 metal = base * mix(.62, 1.12, smoothstep(.52, .58, mv)) + vec3(1.,.92,.7) * smoothstep(.93, .95, sp) * .75; c = mix(c, metal, gold * .85); c += base * gold * uEmi;
          #ifdef V2
            c *= mix(vec3(.58,.50,.70), vec3(1.), smoothstep(.08, .88, ao)); float nv = max(dot(N, V), 0.); c += (gl_FrontFacing ? 1. : .25) * mix(uShade * .55, uLight * .5, lit) * pow(1. - nv, 3.2) * .34 * (.35 + dot(base, vec3(.33))) ; c += (base * .6 + .12) * pow(max(sp, 0.), 26.) * .20 * lit * (gl_FrontFacing ? 1. : 0.);
          #endif
        #endif
      #endif
    #endif
    #ifndef EYE
      float f = 1. - max(dot(N, V), 0.), rim = smoothstep(.62, .67, f) * smoothstep(-.10, .10, dot(N, uRimDir) + .12);
      #if defined(V2) && !defined(HAIR)
        rim *= smoothstep(.35, .75, ao) * (gl_FrontFacing ? 1. : 0.);
        #ifdef CLOTH
          rim *= .42;
        #endif
      #endif
      #ifdef FACE
        rim *= .5;
      #endif
      c = mix(c, max(uRim, base) , rim * .72); c += base * smoothstep(.70, .75, f) * .10;
    #endif
    c *= uTint; c += uFlash * .22; c = mix(c, vec3(1.,.95,.9), uHit * .7);
    #ifdef INKABLE
      if (uInk > 0.) { float n = h1(floor(vUv * 90.)) * .25 + sin(vUv.x * 31. + sin(vUv.y * 27. + uTime)) * .2 + .5; c = mix(c, vec3(.05,.03,.09) + vec3(.5,.05,.12) * smoothstep(.06, 0., abs(n - uInk)), smoothstep(n, n - .02, 1. - uInk) < .5 ? 1. : 0.); }
    #endif
    c = lamplit(c, vW, N, 0., .42);
    c = mix(c, uFog, clamp(vD / uFogD, 0., .85));
    gl_FragColor = vec4(c, t.a);
    #endif
  }`;

function charMat(kind, map, own, o = {}) {
  const d = {}; if (o.v2) d.V2 = 1; if (kind === 'cloth') d.CLOTH = 1; if (kind === 'iris') d.IRIS = 1; if (kind === 'gold') d.METAL = 1; if (kind === 'gem') d.GEM = 1; if (kind === 'white') d.WHITE = 1; if (kind === 'face') d.FACE = 1; else if (['iris', 'white', 'hi', 'line', 'lash', 'brow', 'mouth', 'teeth', 'tongue', 'crease'].includes(kind)) d.EYE = 1; else if (kind === 'body' || kind === 'nail') d.SKIN = 1; else if (/hair/.test(kind)) d.HAIR = 1;
  if (['body', 'cloth', 'hair', 'hairback', 'iris'].includes(kind)) d.CUT = 1; if (o.outline) d.OUTLINE = 1; if (o.shadow) d.HSHADOW = 1;
  const blend = !o.v2 && ['line', 'lash', 'brow', 'hi'].includes(kind);
  return new THREE.ShaderMaterial({ defines: d, uniforms: { ...G, ...own, uLd: G.uL, map: { value: map }, uFogD: { value: 420 }, uLine: { value: new THREE.Color(o.lining || '#ffffff') }, uWidth: { value: o.v2 ? .00068 : /hair/.test(kind) ? .0008 : .00105 } }, vertexShader: VS, fragmentShader: FS, side: o.outline ? THREE.BackSide : THREE.DoubleSide, transparent: blend || !!o.shadow, depthWrite: !blend && !o.shadow, stencilWrite: true, stencilRef: kind === 'face' || o.shadow ? 1 : 0, stencilFunc: o.shadow ? THREE.EqualStencilFunc : THREE.AlwaysStencilFunc, stencilZPass: o.shadow ? THREE.IncrementStencilOp : blend || d.EYE ? THREE.KeepStencilOp : THREE.ReplaceStencilOp, ...(o.shadow ? { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor } : {}) });
}

// ── 動き ──
let AN = null;
async function loadAnim(base) {
  if (AN) return AN; const j = await (await fetch(base + 'chars/anim.json')).json(), s = atob(j.data), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return AN = { ...j, d: new Int16Array(u.buffer), n: j.bones.length, st: 3 + j.bones.length * 4 };
}
class Pose { constructor(n) { this.q = Array.from({ length: n }, () => new Q()); this.h = v3(); } copy(p) { p.q.forEach((q, i) => this.q[i].copy(q)); this.h.copy(p.h); return this; } }
const qa = new Q(), qb = new Q(), va = v3(), vb = v3(), vc = v3(), vd = v3(), m4 = new THREE.Matrix4();
function sample(name, t, loop, out) { // 24コマ/秒の動きを、なめらかに補間して読む
  const [o, F, dur] = AN.clips[name], x = loop ? ((t % dur) + dur) % dur * AN.fps : clamp(t, 0, dur) * AN.fps, a = Math.min(F - 1, Math.floor(x)), b = Math.min(F - 1, a + 1), k = x - a, d = AN.d, A = (o + a) * AN.st, B = (o + b) * AN.st;
  out.h.set(lerp(d[A], d[B], k) / 8000, lerp(d[A + 1], d[B + 1], k) / 8000, lerp(d[A + 2], d[B + 2], k) / 8000);
  for (let i = 0; i < AN.n; i++) { const p = A + 3 + i * 4, q = B + 3 + i * 4; qa.set(d[p], d[p + 1], d[p + 2], d[p + 3]).normalize(); qb.set(d[q], d[q + 1], d[q + 2], d[q + 3]).normalize(); out.q[i].copy(qa).slerp(qb, k); } return out;
}
const blendPose = (a, b, k, mask) => { a.h.lerp(b.h, mask ? 0 : k); for (let i = 0; i < a.q.length; i++) if (!mask || mask[i]) a.q[i].slerp(b.q[i], k); return a; };

// ── 布 ──（マント・帯・羽衣）
class Cloth {
  constructor(scene, bone, o) {
    Object.assign(this, { bone, o, C: o.cols, R: o.rows }); const { C, R } = this, n = C * R; this.p = []; this.v = []; this.a = o.anchors; this.first = true;
    const g = this.g = new THREE.BufferGeometry(), uv = [], ix = [], col = new Float32Array(n * 3).fill(1); for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { this.p.push(v3()); this.v.push(v3()); uv.push(c / (C - 1), 1 - r / (R - 1)); if (r < R - 1 && c < C - 1) { const i = r * C + c; ix.push(i, i + C, i + 1, i + 1, i + C, i + C + 1); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aExt', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, cel({ keep: .42, map: o.map, side: THREE.DoubleSide, rim: .5, fog: 420, transparent: !!o.alpha, alpha: o.alpha || 1, depthWrite: !o.alpha, uf: 'uniform vec3 uBack; uniform float uInk;', uniforms: { uBack: { value: new THREE.Color(o.back || '#ffffff') } }, fragment: `${o.alpha ? '' : 'if (a < .5) discard; a = 1.;'} if (!gl_FrontFacing) base = mix(base * uBack, uBack, ${o.back ? '.8' : '0.'});` })); this.mesh.frustumCulled = false; scene.add(this.mesh); this.scene = scene;
  }
  anchor(c, out) { const A = this.a, x = c / (this.C - 1) * (A.length - 1), i = Math.min(A.length - 2, Math.floor(x)); out.copy(A[i]).lerp(A[i + 1], x - i); return out.applyMatrix4(this.bone.matrixWorld); }
  step(dt, body, wind) {
    const { C, R, p, v, o } = this, L = o.len / (R - 1), spread = o.flare || 1; if (dt <= 0) return;
    const back = vb.set(0, 0, 1).transformDirection(this.bone.matrixWorld);
    if (this.first || p[0].distanceToSquared(this.anchor(0, vc)) > 4) { for (let c = 0; c < C; c++) { this.anchor(c, vc); for (let r = 0; r < R; r++) { p[r * C + c].copy(vc); p[r * C + c].y -= L * r; p[r * C + c].addScaledVector(back, r * .015); v[r * C + c].set(0, 0, 0); } } this.first = false; }
    const prev = this.prev ||= p.map(q => q.clone()); const damping = Math.exp(-(o.drag || 2.6) * dt);
    for (let i = C; i < p.length; i++) { const q = p[i], pr = prev[i], r = Math.floor(i / C); vc.copy(q).sub(pr).multiplyScalar(damping); if (vc.lengthSq() > .09) vc.setLength(.3); pr.copy(q); q.add(vc); q.y -= 9 * (o.grav || 1) * dt * dt; const w = Math.sin(G.uTime.value * 1.9 + i * .7 + this.bone.id) * .5 + .7; q.addScaledVector(wind, dt * dt * w * (r / R) * (o.wind || 1)); }
    for (let c = 0; c < C; c++) { this.anchor(c, vc); p[c].copy(vc); prev[c].copy(vc); }
    for (let k = 0; k < 4; k++) {
      for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) { const a = p[(r - 1) * C + c], b = p[r * C + c]; vc.copy(b).sub(a); const l = vc.length() || 1e-5; b.addScaledVector(vc, (L - l) / l * (r === 1 ? 1 : .6)); if (r > 1) a.addScaledVector(vc, -(L - l) / l * .4); }
      for (let r = 1; r < R; r++) for (let c = 1; c < C; c++) { const a = p[r * C + c - 1], b = p[r * C + c], W0 = p[c - 1].distanceTo(p[c]) * lerp(1, spread, r / (R - 1)); vc.copy(b).sub(a); const l = vc.length() || 1e-5, e = (W0 - l) / l * .5 * (o.soft ?? .8); b.addScaledVector(vc, e); a.addScaledVector(vc, -e); }
      for (let i = C; i < p.length; i++) for (const [s, rad] of body) { vc.copy(p[i]).sub(s); const l = vc.length(); if (l < rad && l > 1e-4) p[i].addScaledVector(vc, (rad - l) / l); }
      if (o.behind !== undefined && this.hip) { vd.setFromMatrixPosition(this.hip.matrixWorld); for (let i = C; i < p.length; i++) { const z = vc.copy(p[i]).sub(vd).dot(back), m = o.behind + Math.floor(i / C) * .006; if (z < m) p[i].addScaledVector(back, m - z); } }
      const fl = this.floor ?? -1e9; for (let i = C; i < p.length; i++) if (p[i].y < fl + .02) p[i].y = fl + .02;
    }
    const P = this.g.attributes.position; p.forEach((q, i) => P.setXYZ(i, q.x, q.y, q.z)); P.needsUpdate = true; this.g.computeVertexNormals();
  }
  dispose() { this.scene.remove(this.mesh); this.g.dispose(); }
}

// ── 布の柄 ──
const fabric = (w, h, draw) => canvasTex(w, h, draw); const texs = {}, tex = (k, f) => texs[k] ||= f();
const stars = (g, n, W, H, c, seed = 1) => { g.fillStyle = c; let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H, q = 1.5 + r() * 5; g.beginPath(); g.moveTo(x, y - q); g.quadraticCurveTo(x, y, x + q, y); g.quadraticCurveTo(x, y, x, y + q); g.quadraticCurveTo(x, y, x - q, y); g.quadraticCurveTo(x, y, x, y - q); g.fill(); } };
const seigaiha = (g, W, y0, y1, c, s = 40) => { g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip(); g.strokeStyle = c; g.lineWidth = 2.4; for (let y = y1 + s; y > y0 - s; y -= s / 2) for (let x = (Math.round(y / (s / 2)) % 2) * s / 2 - s; x < W + s; x += s) for (const k of [.48, .32, .16]) { g.beginPath(); g.arc(x, y, s * k, Math.PI, TAU); g.stroke(); } g.restore(); };
const grad = (g, W, H, ...c) => { const q = g.createLinearGradient(0, 0, 0, H); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); g.fillStyle = q; g.fillRect(0, 0, W, H); };
const FAB = {
  haori: () => tex('haori', () => fabric(512, 768, (g, W, H) => { grad(g, W, H, '#25387e', '#2c4f9c', '#2f8fc0'); seigaiha(g, W, H * .62, H - 56, 'rgba(170,232,246,.75)', 60); stars(g, 34, W, H * .6, '#d8ecff', 7); g.strokeStyle = '#ffcf66'; g.lineWidth = 9; g.strokeRect(5, -20, W - 10, H + 4); g.fillStyle = '#ffcf66'; g.fillRect(0, H * .615, W, 6); g.fillStyle = '#f7f0e0'; g.fillRect(0, H - 48, W, 30); g.save(); g.translate(W / 2, H * .27); g.strokeStyle = '#ffcf66'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 84, 0, TAU); g.stroke(); g.fillStyle = '#ffcf66'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 27 : 66; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.restore(); })),
  scarf: () => tex('scarf', () => fabric(128, 512, (g, W, H) => { grad(g, W, H, '#c12f3d', '#d8404a', '#ff8a6a'); g.fillStyle = '#ffcf66'; g.fillRect(0, H - 44, W, 9); g.fillRect(0, H - 26, W, 5); })),
  night: () => tex('night', () => fabric(160, 640, (g, W, H) => { grad(g, W, H, '#1c2864', '#2a3f9a', '#6fa0ea'); stars(g, 40, W, H, '#ffe9a8', 3); g.strokeStyle = '#ffd27a'; g.lineWidth = 8; g.strokeRect(4, -10, W - 8, H + 6); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, H); g.lineTo(W / 2, H - 70); g.lineTo(W, H); g.fill(); })),
  copper: () => tex('copper', () => fabric(512, 512, (g, W, H) => { grad(g, W, H, '#5a3a30', '#7a4a34'); g.strokeStyle = '#e0914c'; g.lineWidth = 12; g.strokeRect(6, -20, W - 12, H + 12); for (let x = 30; x < W; x += 56) { g.fillStyle = '#ffc37a'; g.beginPath(); g.arc(x, H - 34, 7, 0, TAU); g.fill(); } })),
  sleeveN: () => tex('sleeveN', () => fabric(384, 512, (g, W, H) => { grad(g, W, H, '#2a4390', '#2f6fb4', '#45b0cf'); seigaiha(g, W, H * .5, H - 40, 'rgba(210,245,252,.8)', 56); g.fillStyle = '#ffcf66'; g.fillRect(0, H * .49, W, 7); g.fillRect(0, H - 40, W, 8); g.fillStyle = '#c8323c'; g.fillRect(0, H - 30, W, 30); })),
  sleeveS: () => tex('sleeveS', () => fabric(384, 768, (g, W, H) => { grad(g, W, H, '#ffffff', '#dcecff', '#8fb4f2', '#3f55b8'); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = 50 + (i * 137) % (W - 90), y = H * .42 + (i * 211) % (H * .5), r = 18 + (i * 7) % 20; g.lineWidth = 3.4; g.save(); g.translate(x, y); for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r); g.moveTo(-r * .3, -r * .85); g.lineTo(0, -r * .5); g.lineTo(r * .3, -r * .85); g.stroke(); } g.restore(); } g.fillStyle = '#ffe0a0'; g.fillRect(0, H - 22, W, 8); g.fillStyle = '#26327a'; g.fillRect(0, H - 14, W, 14); })),
  robeS: () => tex('robeS', () => fabric(1024, 640, (g, W, H) => { grad(g, W, H, '#26327a', '#3f5fc4', '#8fc0f4', '#eaf6ff'); stars(g, 70, W, H * .6, '#dff0ff', 11); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; for (let x = 60; x < W; x += 118) { g.save(); g.translate(x, H * .8); for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -40); g.moveTo(-12, -34); g.lineTo(0, -20); g.lineTo(12, -34); g.stroke(); } g.restore(); } g.strokeStyle = '#ffdf9a'; g.lineWidth = 12; g.strokeRect(6, -20, W - 12, H + 14); })),
  robeH: () => tex('robeH', () => fabric(1024, 640, (g, W, H) => { grad(g, W, H, '#182259', '#27398f', '#5a7fd8', '#ffc3c4'); stars(g, 90, W, H, '#ffefb8', 13); g.strokeStyle = '#ffd27a'; g.lineWidth = 11; g.strokeRect(6, -20, W - 12, H + 14); g.lineWidth = 3; for (let x = 50; x < W; x += 92) { g.beginPath(); g.arc(x, H - 46, 26, Math.PI, TAU); g.stroke(); g.beginPath(); g.arc(x, H - 46, 15, Math.PI, TAU); g.stroke(); } g.globalCompositeOperation = 'destination-out'; for (let x = 4; x < W; x += 92) { g.beginPath(); g.moveTo(x - 46, H + 2); g.lineTo(x, H - 26); g.lineTo(x + 46, H + 2); g.fill(); } })),
  coat: () => tex('coat', () => fabric(1024, 640, (g, W, H) => { grad(g, W, H, '#1f4f4c', '#23635a', '#2f8068'); g.strokeStyle = 'rgba(255,195,122,.5)'; g.lineWidth = 3; for (let y = H * .62; y < H - 40; y += 30) for (let x = (y / 30 % 2) * 26; x < W; x += 52) { g.strokeRect(x, y, 26, 15); } g.strokeStyle = '#e0914c'; g.lineWidth = 13; g.strokeRect(7, -20, W - 14, H + 13); g.fillStyle = '#ffc37a'; for (let x = 40; x < W; x += 60) { g.beginPath(); g.arc(x, H - 28, 6, 0, TAU); g.fill(); } })),
  veil: () => tex('veil', () => fabric(128, 768, (g, W, H) => { grad(g, W, H, '#f4fbff', '#cfe6ff', '#8fb0f5'); g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.strokeRect(3, -6, W - 6, H + 2); g.strokeStyle = 'rgba(110,150,240,.8)'; g.lineWidth = 3; for (let y = 60; y < H; y += 120) { g.save(); g.translate(W / 2, y); for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -28); g.moveTo(-8, -24); g.lineTo(0, -15); g.lineTo(8, -24); g.stroke(); } g.restore(); } })),
  snow: () => tex('snow', () => fabric(1024, 256, (g, W, H) => { grad(g, W, H, '#ffffff', '#eaf4ff', '#bcd8fb'); g.strokeStyle = '#7fa8ea'; g.lineWidth = 4; g.lineCap = 'round'; for (let x = 40; x < W; x += 105) { g.save(); g.translate(x, H * .62); for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -36); g.moveTo(-10, -30); g.lineTo(0, -19); g.lineTo(10, -30); g.stroke(); } g.restore(); } g.fillStyle = '#ffcf66'; g.fillRect(0, H - 26, W, 10); g.fillStyle = '#2b3a8a'; g.fillRect(0, H - 14, W, 14); })),
  cosmos: () => tex('cosmos', () => fabric(1024, 256, (g, W, H) => { grad(g, W, H, '#14123e', '#2a2880', '#6a4fc0'); stars(g, 90, W, H, '#fff0b8', 5); g.fillStyle = '#ffcf66'; g.fillRect(0, H - 16, W, 16); g.fillRect(0, H - 30, W, 5); })),
  ink: () => tex('ink', () => fabric(512, 768, (g, W, H) => { grad(g, W, H, '#15111f', '#1f1630', '#3a1230'); g.strokeStyle = '#c99a4a'; g.lineWidth = 6; g.strokeRect(5, -20, W - 10, H); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.strokeStyle = 'rgba(200,40,70,.55)'; for (let i = 0; i < 16; i++) { g.lineWidth = 1 + r() * 4; g.beginPath(); g.moveTo(r() * W, H); g.quadraticCurveTo(r() * W, H * .7, r() * W, H * (.3 + r() * .4)); g.stroke(); } g.globalCompositeOperation = 'destination-out'; for (let x = 0; x < W; x += 34) { g.beginPath(); g.moveTo(x, H + 2); g.lineTo(x + 17, H - 40 - r() * 130); g.lineTo(x + 34, H + 2); g.fill(); } })),
};

// ── 装身具 ──（座標は、人物の正面が +Z、右手が -X）
export const starGeo = (R = 1, k = .46, d = .28) => { // 折り紙の星（kは谷の深さ）
  const p = [], f = v3(0, 0, d), b = v3(0, 0, -d), q = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? R * k : R; return v3(Math.cos(a) * r, Math.sin(a) * r, 0); });
  for (let i = 0; i < 10; i++) { const a = q[i], c = q[(i + 1) % 10]; p.push(...f.toArray(), ...a.toArray(), ...c.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
};
const gold = '#ffc95c', ringGeo = (r, t, a = TAU, n = 40) => new THREE.TorusGeometry(r, t, 8, n, a);
const add = (av, bone, parts, o = {}) => { const h = new THREE.Group(); h.rotation.y = Math.PI; const m = toonMesh(merge(parts), { line: .0013, fog: 420, side: THREE.DoubleSide, ...o }); h.add(m); av.bones[bone].add(h); return m; };
const crescent = (r, w) => { const s = new THREE.Shape(); s.absarc(0, 0, r, .6, TAU - .6, false); s.absarc(r * .42, 0, r * .78, TAU - .82, .82, true); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: w * .4, bevelThickness: w * .4, bevelSegments: 1, curveSegments: 18 }); };
const brushParts = L => [{ geo: new THREE.CylinderGeometry(.013, .017, L, 12), color: '#8f2430', m: mat(0, .15 + L / 2, 0) }, { geo: new THREE.CylinderGeometry(.022, .022, .05, 12), color: gold, m: mat(0, .15, 0) }, { geo: new THREE.CylinderGeometry(.018, .018, .02, 12), color: gold, m: mat(0, .15 + L * .3, 0) }, { geo: new THREE.CylinderGeometry(.018, .018, .02, 12), color: gold, m: mat(0, .15 + L * .92, 0) }, { geo: lathe([[0, 0], [.012, .02], [.036, .075], [.026, .14]], 16), color: '#fbf4e4' }, { geo: lathe([[0, 0], [.012, .02], [.026, .055], [.02, .062]], 16), color: '#ff8a4a', m: mat(0, -.004, 0, 0, 0, 0, 1.04) }, { geo: starGeo(.045, .5, .02), color: gold, m: mat(0, .2 + L, 0) }];
const capelet = (av, map) => { const g = lathe([[.056, .225], [.078, .216], [.108, .203], [.14, .18], [.166, .146], [.184, .104], [.196, .062]], 56); { const P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const v = U.getY(i), a = Math.atan2(P.getX(i), P.getZ(i)), w = v * v * (Math.cos(a * 14) * .5 + .5); P.setY(i, P.getY(i) - w * .022 - v * v * .03 * Math.abs(Math.cos(a))); P.setX(i, P.getX(i) * (1 + w * .03)); P.setZ(i, P.getZ(i) * (1 + w * .03)); U.setY(i, 1 - v); } g.computeVertexNormals(); } const h = new THREE.Group(); h.rotation.y = Math.PI; const m = toonMesh(g, { map, line: .0012, fog: 420, side: THREE.DoubleSide, rim: .5 }); m.scale.set(1, 1, .66); const y = av.bones.neck.getWorldPosition(v3()).y - av.bones.chest.getWorldPosition(v3()).y; m.position.set(0, y - .178, -.018); h.add(m); av.bones.chest.add(h); };
const sleeve = (av, sc, map, back, len, o = {}) => { for (const [n, s] of [['left', 1], ['right', -1]]) av.cloth.push(new Cloth(sc, av.bones[n + 'LowerArm'], { cols: 5, rows: 6, len, flare: 1.25, map, back, drag: 4, wind: .7, anchors: [v3(-s * -.02, -.035, .01), v3(-s * .10, -.038, .012), v3(-s * .20, -.03, .01)], ...o })); };
const robe = (av, sc, map, back, len, o = {}) => { const a0 = o.open ?? .55, R = o.r || [.135, .125], n = 9; av.cloth.push(new Cloth(sc, av.bones.hips, { cols: o.cols || 15, rows: 9, len, flare: 2.1, map, back, drag: 3.4, wind: .8, anchors: Array.from({ length: n }, (_, i) => { const a = lerp(TAU - a0, a0, i / (n - 1)); return v3(Math.sin(a) * R[0], o.y ?? .06, -Math.cos(a) * R[1] + .012); }), ...o })); };
const DRESS = {
  hiori(av, sc) {
    av.arm = .24;
    const halo = new THREE.Group(); halo.rotation.y = Math.PI; av.bones.chest.add(halo); const h = toonMesh(merge([{ geo: ringGeo(.30, .0034, TAU, 96), color: gold }, { geo: ringGeo(.262, .0014, TAU, 96), color: '#fff0c0' }, ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU, b = i % 3 === 0; return { geo: starGeo(b ? .034 : .014, .42, .008), color: b ? '#fff3c4' : gold, m: mat(Math.cos(a) * .30, Math.sin(a) * .30, 0, 0, 0, a) }; })]), { line: .001, fog: 420, glow: .45, side: THREE.DoubleSide }); h.position.set(0, .20, -.30); halo.add(h); av.spinners.push([h, 'z', .22]);
  },
  nagi(av, sc) {
    av.brush = new THREE.Group(); av.brush.add(toonMesh(merge(brushParts(.95)), { line: .0014, fog: 420 }));
    add(av, 'hips', [{ geo: new THREE.CylinderGeometry(.033, .033, .19, 14), color: '#f7f0e0', m: mat(-.2, .03, -.02, .3, 0, 1.45) }, { geo: new THREE.CylinderGeometry(.036, .036, .035, 14), color: '#c8323c', m: mat(-.2, .03, -.02, .3, 0, 1.45) }, { geo: new THREE.SphereGeometry(.013, 8, 6), color: gold, m: mat(-.2, -.02, .02) }, { geo: new THREE.CylinderGeometry(.004, .012, .1, 7), color: '#c8323c', m: mat(-.2, -.08, .02) }]);
    sleeve(av, sc, FAB.sleeveN(), null, .30);
    av.cloth.push(new Cloth(sc, av.bones.chest, { cols: 7, rows: 10, len: .92, flare: 1.55, map: FAB.haori(), back: '#c8323c', behind: .10, anchors: [v3(-.17, .16, .02), v3(-.13, .19, .115), v3(0, .20, .15), v3(.13, .19, .115), v3(.17, .16, .02)], drag: 3 }));
    av.cloth.push(new Cloth(sc, av.bones.chest, { cols: 2, rows: 9, len: .66, flare: 1.4, map: FAB.scarf(), back: '#ffd0b0', anchors: [v3(.02, .235, .16), v3(.085, .22, .15)], drag: 2, wind: 2.2, grav: .65 }));
  },
  tokiwa(av, sc) {
    add(av, 'head', [{ geo: ringGeo(.034, .009, TAU, 20), color: '#e0914c', m: mat(-.043, .175, .088, -.75) }, { geo: ringGeo(.034, .009, TAU, 20), color: '#e0914c', m: mat(.043, .175, .088, -.75) }, { geo: new THREE.CircleGeometry(.031, 18), color: '#8fe0d0', m: mat(-.043, .177, .09, -.75) }, { geo: new THREE.CircleGeometry(.031, 18), color: '#8fe0d0', m: mat(.043, .177, .09, -.75) }, { geo: new THREE.BoxGeometry(.03, .012, .012), color: '#6b3f2a', m: mat(0, .177, .092, -.75) }]);
    add(av, 'rightLowerArm', [{ geo: new THREE.CylinderGeometry(.052, .044, .12, 14, 1, true), color: '#e0914c', m: mat(-.12, 0, 0, 0, 0, Math.PI / 2) }, { geo: ringGeo(.053, .008, TAU, 18), color: '#ffc37a', m: mat(-.06, 0, 0, 0, Math.PI / 2) }, { geo: ringGeo(.047, .008, TAU, 18), color: '#ffc37a', m: mat(-.18, 0, 0, 0, Math.PI / 2) }]);
    const g = add(av, 'rightLowerArm', [{ geo: new THREE.CylinderGeometry(.034, .034, .012, 12), color: '#ffc37a' }, ...Array.from({ length: 8 }, (_, i) => ({ geo: new THREE.BoxGeometry(.012, .012, .02), color: '#ffc37a', m: mat(Math.cos(i * TAU / 8) * .038, 0, Math.sin(i * TAU / 8) * .038, 0, -i * TAU / 8 + Math.PI / 2) }))]); g.position.set(-.12, .06, 0); av.spinners.push([g, 'y', 1.6]);
    robe(av, sc, FAB.coat(), '#6b3f2a', .66, { open: .75, r: [.15, .13], y: .07, flare: 1.75 });
    av.cloth.push(new Cloth(sc, av.bones.chest, { cols: 6, rows: 7, len: .58, flare: 1.35, map: FAB.copper(), back: '#2f7a66', anchors: [v3(-.06, .21, .13), v3(.08, .21, .13), v3(.19, .17, .05), v3(.2, .16, -.06)], drag: 3 }));
  },
  shizuku(av, sc) {
    av.arm = .26; capelet(av, FAB.snow()); add(av, 'chest', [{ geo: starGeo(.03, .5, .014), color: gold, m: mat(0, .15, .115) }, { geo: new THREE.OctahedronGeometry(.016), color: '#9fd4ff', m: mat(0, .15, .13) }]);
    add(av, 'head', [...[0, 1, 2, 3, 4, 5].map(i => ({ geo: new THREE.BoxGeometry(.007, .05, .006), color: '#eafaff', m: mat(-.1 - 0, .13, .045, 0, -1.1, 0).multiply(mat(0, 0, 0, 0, 0, i * TAU / 6)).multiply(mat(0, .024, 0)) })), { geo: starGeo(.017, .5, .01), color: gold, m: mat(-.104, .13, .047, 0, -1.1, 0) }, { geo: new THREE.CylinderGeometry(.002, .002, .11, 5), color: '#bfe4ff', m: mat(-.106, .055, .045) }, { geo: new THREE.OctahedronGeometry(.013), color: '#9fd4ff', m: mat(-.106, -.005, .045, 0, 0, 0, 1, 1.6, 1) }]);
    sleeve(av, sc, FAB.sleeveS(), null, .5); robe(av, sc, FAB.robeS(), '#cfe6ff', .74, { open: .5, y: .07 });
  },
  yosuga(av, sc) {
    const halo = new THREE.Group(); halo.rotation.y = Math.PI; av.bones.head.add(halo); const h = toonMesh(merge([[.1, 1.5], [1.9, 1.2], [3.5, 1.9]].map(([a, w]) => ({ geo: ringGeo(.21, .007, w), color: '#c99a4a', m: mat(0, 0, 0, 0, 0, a) })).concat(Array.from({ length: 7 }, (_, i) => ({ geo: starGeo(.02, .36, .007), color: i % 2 ? '#c01c38' : '#ffd27a', m: mat(Math.cos(i * .9) * .21, Math.sin(i * .9) * .21, 0, 0, 0, i) })))), { line: .001, fog: 420, glow: .3, side: THREE.DoubleSide }); h.position.set(0, .12, -.15); halo.add(h); av.spinners.push([h, 'z', -.16]);
    av.cloth.push(new Cloth(sc, av.bones.chest, { cols: 8, rows: 11, len: 1.2, flare: 2.1, map: FAB.ink(), back: '#7a1228', behind: .09, anchors: [v3(-.18, .15, -.01), v3(-.13, .18, .1), v3(0, .19, .13), v3(.13, .18, .1), v3(.18, .15, -.01)], drag: 2.4, wind: 1.8, grav: .8 }));
  },
  koharu(av) { av.arm = .22; add(av, 'head', [{ geo: new THREE.CylinderGeometry(.003, .003, .15, 6), color: '#b8864a', m: mat(-.09, .16, -.01, .2, 0, .9) }, ...['#ffb7c4', '#fff6e4', '#a8d08a'].map((c, i) => ({ geo: new THREE.SphereGeometry(.017, 12, 9), color: c, m: mat(-.112 - i * .022, .176 + i * .018, -.006) }))]); },
  subaru(av, sc) { av.arm = .24; capelet(av, FAB.cosmos()); av.cloth.push(new Cloth(sc, av.bones.chest, { cols: 6, rows: 11, len: 1.02, flare: 2, map: FAB.night(), back: '#ffcf66', behind: .1, anchors: [v3(-.13, .15, .08), v3(0, .17, .11), v3(.13, .15, .08)], drag: 2.2, wind: 2, grav: .7 })); add(av, 'chest', [{ geo: starGeo(.035, .46, .016), color: '#fff3c4', m: mat(0, .15, .115) }]); const o = new THREE.Group(); av.root.add(o); for (let i = 0; i < 5; i++) { const m = toonMesh(merge([{ geo: starGeo(.05 + i % 2 * .03, .45, .02), color: i % 2 ? '#fff3c4' : '#ffcf66' }]), { line: .001, fog: 420, glow: .8 }); o.add(m); av.orbit.push([m, i / 5 * TAU, .55 + i % 3 * .12, .7 + i * .16]); } av.own.uEmi.value = .7; },
};

const MOOD = { smile: { fun: .22 }, happy: { joy: 1 }, blink: { blink: 1 }, talk: { fun: .2 }, brave: { angry: .45, fun: .1 }, worry: { sorrow: .6 }, sad: { sorrow: 1, blink: .15 }, wow: { surprised: 1 }, angry: { angry: 1 }, calm: {}, gentle: { fun: .55 } };
const UPPER = ['spine', 'chest', 'head', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand'];

// 立ち姿。x=前後、y=ひねり、z=上下（左右の腕で符号が逆）
export const STANCE = {
  title: { hips: [0, .10, .045], spine: [-.02, -.05, -.05, .012], chest: [-.04, -.07, -.03, .016], leftUpperLeg: [.05, .10, -.02], leftLowerLeg: [-.05, 0, 0], leftFoot: [0, 0, 0], rightUpperLeg: [.16, -.20, -.05], rightLowerLeg: [-.30, 0, 0], rightFoot: [.12, 0, .04], leftUpperArm: [.31, .80, 1.05, 0, .012], leftLowerArm: [-.45, -.44, .28, 0, .015], leftHand: [-.15, .13, .14], rightUpperArm: [-.92, 1.11, -.19, 0, .008], rightLowerArm: [.91, 2.10, -.25], rightHand: [.59, .09, -.58] },
  soft: { hips: [0, .06, .035], spine: [-.02, -.03, -.035, .012], chest: [-.04, -.04, -.02, .016], leftUpperLeg: [.03, .08, .01], leftLowerLeg: [-.04, 0, 0], leftFoot: [0, 0, 0], rightUpperLeg: [.10, -.14, -.03], rightLowerLeg: [-.20, 0, 0], rightFoot: [.09, 0, .02], leftUpperArm: [.31, .80, 1.05, 0, .014], leftLowerArm: [-.45, -.44, .28, 0, .02], leftHand: [-.15, .13, .14], rightUpperArm: [.31, -.80, -1.05, 0, .014], rightLowerArm: [-.45, .44, -.28, 0, .02], rightHand: [-.15, -.13, -.14] },
};
export class Avatar {
  constructor(id, scene) { this.id = id; this.scene = scene; this.root = new THREE.Group(); scene.add(this.root); this.cloth = []; this.spinners = []; this.orbit = []; this.own = { uHR: { value: v3(1, 0, 0) }, uCk: { value: v3(.034, 1.3, .55) }, uHF: { value: v3(0, 0, 1) }, uTint: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 1 }, uEmi: { value: 0 }, uHit: { value: 0 }, uInk: { value: 0 } };
    this.time = rand(9); this.phase = 0; this.speed = 0; this.act = null; this.up = null; this.look = null; this.lookQ = [0, 0]; this.exp = {}; this.moodName = 'smile'; this.moodT = 0; this.base = 'smile'; this.blinkT = rand(1, 4); this.talkT = 0; this.lean = 0; this.yawPrev = 0; this.air = 0; this.idleClip = 'idle'; this.wind = v3(.8, 0, .4); this.ready = false; this.vis = true; }
  async load(base = './') {
    await loadAnim(base); const gl = new GLTFLoader(); gl.register(p => { p.loadImageSource = i => { const C = p.sourceCache; if (C[i] !== undefined) return C[i].then(t => t.clone()); const d = p.json.images[i]; return C[i] = p.getDependency('bufferView', d.bufferView).then(b => createImageBitmap(new Blob([b], { type: d.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(m => { const t = new THREE.Texture(m); t.needsUpdate = true; t.userData.mimeType = d.mimeType; return t; }); }; return { name: 'direct' }; }); /* 絵は、blob: を経由せず直接ひらく */ const g = await gl.loadAsync(`${base}chars/${this.id}.glb`), j = g.parser.json, X = j.extras; this.model = g.scene; this.model.rotation.y = Math.PI; this.root.add(this.model);
    const node = await Promise.all(j.nodes.map((_, i) => g.parser.getDependency('node', i))); this.bones = {}; for (const [k, i] of Object.entries(X.bones)) this.bones[k] = node[i]; this.root.updateMatrixWorld(true);
    this.meshes = []; g.scene.traverse(o => { if (o.isMesh) this.meshes.push(o); }); const cache = new Map(), P = new Pose(AN.n);
    for (const m of this.meshes) { const nm = m.material.name, k = nm.split('_')[0], t = m.material.map, v2 = X.v === 2, lining = m.material.userData?.lining; m.userData.part = nm; if (!cache.has(m.material)) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = v2 ? 8 : 4; t.needsUpdate = true; cache.set(m.material, [charMat(k, t, this.own, { v2, lining }), ['face', 'body', 'cloth', 'hair', 'hairback'].includes(k) ? charMat(k, t, this.own, { outline: true, v2 }) : null, k === 'hair' ? charMat(k, t, this.own, { shadow: true, v2 }) : null]); }
      const [a, l, hs] = cache.get(m.material); m.material = a; m.frustumCulled = false; if (['cloth', 'hair', 'hairback', 'body', 'face'].includes(k)) m.layers.enable(2); m.renderOrder = { white: 1, iris: 2, hi: 5, line: 3, lash: 4, brow: 4 }[k] || 0; if (v2) m.renderOrder = { white: 1, iris: 2, hi: 3 }[k] || 0; if (k === 'face' && m.morphTargetDictionary) this.face = m;
      if (l) { const o = new THREE.SkinnedMesh(m.geometry, l); o.bind(m.skeleton, m.bindMatrix); o.frustumCulled = false; if (m.morphTargetInfluences) o.morphTargetInfluences = m.morphTargetInfluences; m.parent.add(o); (this.lines ||= []).push(o); }
      if (hs) { const o = new THREE.SkinnedMesh(m.geometry, hs); o.bind(m.skeleton, m.bindMatrix); o.frustumCulled = false; o.renderOrder = 6; m.parent.add(o); (this.lines ||= []).push(o); } }
    { const w = X.v === 2 ? null : this.meshes.find(m => m.material.defines.WHITE); if (X.v === 2) this.own.uCk.value.z = 0; if (w) { const P = w.geometry.attributes.position, ix = w.geometry.index; let y = 0, x = 0; for (let i = 0; i < ix.count; i++) { y += P.getY(ix.getX(i)); x += Math.abs(P.getX(ix.getX(i))); } this.own.uCk.value.set(x / ix.count * 1.12, y / ix.count - .027, .3); } }
    this.morph = this.meshes.filter(m => m.morphTargetInfluences); this.dict = this.morph[0]?.morphTargetDictionary || {};
    this.list = AN.bones.map(b => this.bones[b]); this.hip0 = this.bones.hips.position.clone(); this.pose = P; this.tmp = new Pose(AN.n); this.tmp2 = new Pose(AN.n); this.old = new Pose(AN.n); this.mask = AN.bones.map(b => UPPER.includes(b)); this.idx = Object.fromEntries(AN.bones.map((b, i) => [b, i]));
    for (const [s, z] of [['left', 1], ['right', -1]]) for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const [p, a] of [['Proximal', .32], ['Intermediate', .42], ['Distal', .25]]) this.bones[s + f + p]?.rotation.set(0, 0, z * a * (f === 'Index' ? .7 : 1)); for (const [s, z] of [['left', 1], ['right', -1]]) this.bones[s + 'ThumbProximal']?.rotation.set(0, z * -.3, z * .2);
    const h = v3(); this.bones.head.getWorldPosition(h); this.height = h.y - this.root.position.y;
    // 髪・スカートの揺れ
    this.col = X.colliders.map(c => ({ n: node[c.node], s: c.s.map(([x, y, z, r]) => [v3(x, y, z), r, v3()]) })); this.sp = [];
    for (const s of X.springs) for (const r of s.b) { const walk = b => { const ch = b.children.find(c => c.isBone || c.isObject3D && !c.isMesh); const tail = ch ? ch.position.clone() : b.position.clone().setLength(.07); if (tail.lengthSq() < 1e-8) return; b.updateWorldMatrix(true, false); const w = b.localToWorld(tail.clone()); this.sp.push({ b, tail: tail.clone().normalize(), len: tail.length(), rest: b.quaternion.clone(), cur: w.clone(), prev: w.clone(), k: s.k, d: s.d, g: s.g, r: s.r, bust: /bust/i.test(b.name + (s.n || '')) }); b.children.forEach(c => { if (!c.isMesh && !c.isSkinnedMesh) walk(c); }); }; walk(node[r]); }
    if (this.id === 'hiori') this.stance ??= 'soft';
    DRESS[this.id]?.(this, this.scene); this.prevPos = this.root.position.clone(); this.ready = true; this.update(1 / 60, 0); return this;
  }
  // ── 指示 ──
  play(name, o = {}) { if (!AN.clips[name]) return this; const c = { name, t: 0, loop: !!o.loop, speed: o.speed || 1, fade: o.fade ?? .12, hold: !!o.hold, dur: AN.clips[name][2], cut: o.cut || 0, end: o.end }; if (o.upper) { this.up = c; this.upW = 0; } else { this.old.copy(this.pose); this.oldW = 1; this.oldF = c.fade; this.act = c; } return this; }
  stop(f = .18) { if (this.act) { this.old.copy(this.pose); this.oldW = 1; this.oldF = f; this.act = null; } }
  mood(m, sec = 2) { this.moodName = m; this.moodT = sec; } say(sec) { this.talkT = sec; }
  visible(v) { if (this.vis === v) return; this.vis = v; this.root.visible = v; for (const c of this.cloth) { c.mesh.visible = v; c.first = true; } if (v) this.reset = true; }
  headPos(out = v3()) { return this.ready ? this.bones.head.getWorldPosition(out) : out.copy(this.root.position).setY(this.root.position.y + 1.4); }
  handPos(out = v3(), s = 'right') { return this.ready ? this.bones[s + 'Hand'].getWorldPosition(out) : out.copy(this.root.position); }
  update(dt, t) {
    if (!this.ready || !this.vis) return; this.time += dt; const { pose, tmp, tmp2 } = this, sp = this.speed;
    // 立つ・歩く・走る
    const wk = smooth(.15, 1.2, sp), rn = smooth(2.4, 4.4, sp), wd = AN.clips.walk[2], rd = AN.clips.run[2], rate = lerp(Math.max(sp, .4) / 1.55 / wd * .95, .5 + sp / 12.5 / rd * .98, rn); this.phase = (this.phase + dt * rate) % 1;
    sample(this.idleClip, this.time * .55, true, pose); if (wk > 0) { sample('walk', this.phase * wd, true, tmp); if (rn > 0) blendPose(tmp, sample('run', this.phase * rd, true, tmp2), rn); blendPose(pose, tmp, wk); }
    if (this.air > .01) blendPose(pose, sample('air', this.time, true, tmp), this.air);
    if (this.act) { const a = this.act; a.t += dt * a.speed; sample(a.name, a.t, a.loop, tmp); blendPose(pose, tmp, 1); if (!a.loop && !a.hold && a.t >= a.dur - a.cut) { this.old.copy(pose); this.oldW = 1; this.oldF = .2; const e = a.end; this.act = null; e && e(); } }
    if (this.up) { const a = this.up; a.t += dt * a.speed; this.upW = Math.min(1, this.upW + dt / .08); const out = a.loop || a.hold ? 1 : smooth(a.dur, a.dur - .22, a.t); blendPose(pose, sample(a.name, a.t, a.loop, tmp), this.upW * out, this.mask); if (!a.loop && !a.hold && a.t >= a.dur) this.up = null; }
    if (this.oldW > 0) { this.oldW -= dt / Math.max(.01, this.oldF); if (this.oldW > 0) blendPose(pose, this.old, smooth(0, 1, this.oldW)); }
    const calm = (1 - rn) * (this.act ? .35 : 1), I = this.idx, br = Math.sin(this.time * 1.7) * .018;
    // 頭身に合わせて腕を体へ寄せ、呼吸と傾きを足す
    for (const b of ['neck', 'head', 'spine', 'chest']) if (this.idx[b] === undefined) this.bones[b]?.quaternion.identity(); pose.q.forEach((q, i) => this.list[i].quaternion.copy(q)); const tw = this.lean; const rot = (b, x, y, z) => { qa.setFromEuler(E.set(x, y, z)); this.bones[b].quaternion.premultiply(qa); };
    const ps = this.stance ? (1 - wk) * (1 - this.air) * (this.act ? 0 : 1) : 0; this.psW = damp(this.psW ?? ps, ps, 7, dt); if (this.psW > .002) this.pose3(this.psW, I);
    rot('leftUpperArm', 0, 0, (this.arm ?? .3) * calm * (1 - this.psW) + .06 * (1 - this.psW)); rot('rightUpperArm', 0, 0, (-(this.arm ?? .3) * calm - .06) * (1 - this.psW)); rot('spine', br * .6 + rn * .02, 0, -tw * .5); rot('chest', br, 0, -tw * .3);
    const hs = this.hip0.y; this.bones.hips.position.set(this.hip0.x + pose.h.x * hs * .6, this.hip0.y + pose.h.y * hs * (this.act ? 1 : .75), this.hip0.z + pose.h.z * hs * .6);
    // 視線
    let ly = 0, lx = 0; if (this.look && !this.act?.noLook) { this.headPos(va); vb.copy(this.look).sub(va); const yaw = Math.atan2(vb.x, vb.z) - this.root.rotation.y; ly = Math.atan2(Math.sin(yaw), Math.cos(yaw)); lx = -Math.atan2(vb.y, Math.hypot(vb.x, vb.z)); if (Math.abs(ly) > 1.9) ly = lx = 0; ly = clamp(ly, -1.05, 1.05); lx = clamp(lx, -.45, .5); }
    this.lookQ[0] = damp(this.lookQ[0], ly, 6, dt); this.lookQ[1] = damp(this.lookQ[1], lx, 6, dt); const [Y, Xr] = this.lookQ; rot('neck', -Xr * .35, Y * .35, 0); rot('head', -Xr * .4, Y * .4, 0); for (const e of ['leftEye', 'rightEye']) this.bones[e]?.rotation.set(clamp(-Xr * .25, -.12, .12), clamp(Y * .22, -.16, .16), 0);
    const wasReset = this.reset; this.root.updateMatrixWorld(true); const H = this.bones.head.matrixWorld.elements; this.own.uHR.value.set(H[0], H[1], H[2]).normalize(); this.own.uHF.value.set(-H[8], -H[9], -H[10]).normalize();
    this.springs(Math.min(dt, 1 / 24)); this.faceUpdate(dt); this.own.uHit.value *= Math.exp(-7 * dt);
    for (const [m, ax, s] of this.spinners) m.rotation[ax] += s * dt; for (const [m, a, r, y] of this.orbit) { const q = a + this.time * .7; m.position.set(Math.cos(q) * r, y + Math.sin(this.time * 1.3 + a) * .08, Math.sin(q) * r); m.rotation.y += dt * 1.2; }
    if (this.cloth.length) { const b = this.bodyS ||= [['hips', .0, .135, 0], ['hips', -.10, .145, 0], ['spine', .06, .125, 0], ['chest', .06, .135, 0], ['leftUpperLeg', -.16, .105, 0], ['rightUpperLeg', -.16, .105, 0], ['leftLowerLeg', -.05, .09, 0], ['rightLowerLeg', -.05, .09, 0], ['leftLowerLeg', -.25, .085, 0], ['rightLowerLeg', -.25, .085, 0]].map(([n, y, r]) => [n, y, r, v3()]); const L = b.map(([n, y, r, p]) => [p.set(0, y, 0).applyMatrix4(this.bones[n].matrixWorld), r]); const sub = dt > .02 ? 2 : 1; for (const c of this.cloth) { c.floor = this.root.position.y; c.hip = this.bones.hips; if (wasReset) c.first = true; for (let k = 0; k < sub; k++) c.step(Math.min(dt, .04) / sub, L, this.wind); } }
    this.prevPos.copy(this.root.position);
  }
  springs(dt) {
    if (dt <= 0) return; const mv = va.copy(this.root.position).sub(this.prevPos), jump = this.reset || mv.lengthSq() > 4; this.reset = false; mv.multiplyScalar(jump ? 0 : .72); for (const c of this.col) for (const s of c.s) s[2].copy(s[0]).applyMatrix4(c.n.matrixWorld); const wind = Math.sin(this.time * 1.3) * .5 + .5;
    for (const s of this.sp) { const b = s.b, pm = b.parent.matrixWorld; b.quaternion.copy(s.rest); b.updateMatrix(); b.matrixWorld.multiplyMatrices(pm, b.matrix); vb.setFromMatrixPosition(b.matrixWorld); const dir = vc.copy(s.tail).transformDirection(b.matrixWorld);
      if (jump) { s.cur.copy(vb).addScaledVector(dir, s.len); s.prev.copy(s.cur); } s.cur.add(mv); s.prev.add(mv); vd.copy(s.cur).sub(s.prev).multiplyScalar(1 - clamp(s.d + .08)); s.prev.copy(s.cur); s.cur.add(vd).addScaledVector(dir, s.k * dt * 1.1); s.cur.y -= s.g * dt; if (!s.bust) s.cur.addScaledVector(this.wind, dt * dt * 3 * wind);
      vd.copy(s.cur).sub(vb).setLength(s.len); s.cur.copy(vb).add(vd); if (!s.bust) for (const c of this.col) for (const q of c.s) { vd.copy(s.cur).sub(q[2]); const R = q[1] + s.r, l = vd.length(); if (l < R) { s.cur.addScaledVector(vd, (R - l) / (l || 1)); vd.copy(s.cur).sub(vb).setLength(s.len); s.cur.copy(vb).add(vd); } }
      vd.copy(s.cur).sub(vb).normalize(); m4.copy(b.matrixWorld).invert(); vd.transformDirection(m4); qa.setFromUnitVectors(s.tail, vd); if (s.bust) qa.slerp(qb.identity(), .6); b.quaternion.multiply(qa); b.updateMatrix(); b.matrixWorld.multiplyMatrices(pm, b.matrix); }
    // 骨でない子（装身具）も追従させる
    for (const c of this.sp) for (const k of c.b.children) if (!k.isBone) k.updateMatrixWorld(true);
  }
  faceUpdate(dt) {
    if (this.moodT > 0) { this.moodT -= dt; if (this.moodT <= 0) this.moodName = this.base; } const M = { ...(MOOD[this.moodName] || {}) }; this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = rand(2, 5.5); if (this.blinkT < .15 && !M.joy) M.blink = Math.max(M.blink || 0, Math.sin(this.blinkT / .15 * Math.PI));
    if (this.talkT > 0) { this.talkT -= dt; const k = this.time * 11, v = ['aa', 'ih', 'ou', 'ee', 'oh'][Math.floor(k * .55) % 5]; M[v] = (.35 + .4 * Math.abs(Math.sin(k))) * (M.joy ? .5 : 1); }
    for (const [n, i] of Object.entries(this.dict)) { const e = this.exp[n] = damp(this.exp[n] || 0, M[n] || 0, n === 'blink' ? 40 : 16, dt); for (const m of this.morph) m.morphTargetInfluences[i] = e; }
  }
  hold(where) { if (!this.brush || this.held === where) return; this.held = where; const b = this.brush; if (where === 'hand') { this.bones.rightHand.add(b); b.position.set(.075, -.02, 0); b.rotation.set(-1.35, 0, .1); } else { this.bones.chest.add(b); b.position.set(.24, -.42, .17); b.rotation.set(0, 0, .55); } }
  pose3(w, I) { // 手で決めた立ち姿（名前 → 骨ごとの向き）へ、重み w で寄せる
    const S = STANCE[this.stance], b0 = Math.sin(this.time * 1.7), b1 = Math.sin(this.time * .55), up = this.up ? 1 - this.upW : 1; for (const k in S) { const b = this.bones[k]; if (!b) continue; const [x, y, z, br = 0, sw = 0] = S[k]; qa.setFromEuler(E.set(x + b0 * br, y, z + b1 * sw)); b.quaternion.slerp(qa, UPPER.includes(k) ? w * up : w); }
  }
  dispose() { this.scene.remove(this.root); this.cloth.forEach(c => c.dispose()); }
}
const E = new THREE.Euler();
