// セル画調の質感。2段の影・色つきの影・逆光のふち・色トレスの輪郭線
import * as THREE from 'three';
import { v3 } from './util.js';

// 画面に出す色をそのまま塗る（絵の具と同じ感覚で色を決めるため、色空間の変換はしない）
THREE.ColorManagement.enabled = false;

export const G = { uNightS: { value: 0 },
  uTime: { value: 0 },
  uL: { value: v3(-.5, .72, .48).normalize() },
  uRimDir: { value: v3(.25, .35, -.9).normalize() },
  uLight: { value: new THREE.Color(1, 1, 1) },
  uShade: { value: new THREE.Color(.6, .55, .82) },
  uRim: { value: new THREE.Color(1, .8, .6) },
  uFog: { value: new THREE.Color(1, .6, .4) },
  uFlash: { value: new THREE.Color(0, 0, 0) },
  uNz: { value: null }, uReal: { value: 1 }, // 素材の細かな凹凸に使うノイズ
  uNK: { value: 0 }, uDith: { value: 0 }, uLmp: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uDyn: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, uDynC: { value: [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1)] }, // 夜の暗さ・灯籠の灯・魔法の光
  uSM: { value: null }, uSMat: { value: new THREE.Matrix4() }, uSI: { value: new THREE.Vector4(.0006, .0009, .03, 0) }, // 太陽の影：ずれ・ぼけ・法線・濃さ
};
// 夜は青く沈め、灯籠と魔法の光で照らし返す（keep: 人物は沈めすぎない）
export const LAMP_GLSL = /* glsl */`
  uniform float uNK; uniform vec4 uLmp[8], uDyn[2]; uniform vec3 uDynC[2];
  vec3 lamplit(vec3 c, vec3 P, vec3 N, float gl, float keep){
    vec3 L = mix(vec3(1.), mix(vec3(.42,.49,.80), vec3(1.), keep), uNK);
    if (uNK > .01) for (int i = 0; i < 8; i++) { if (uLmp[i].w <= 0.) continue; vec3 d = uLmp[i].xyz - P; float r = dot(d, d); if (r < 260.) L += vec3(1.12,.66,.30) * uLmp[i].w * uNK * (.40 + .60 * max(dot(N, d) * inversesqrt(r + .01), 0.)) * (1. - r / 260.) / (1. + r * .085) * (1. - keep * .45); }
    for (int i = 0; i < 2; i++) { if (uDyn[i].w <= 0.) continue; vec3 d = uDyn[i].xyz - P; float r = dot(d, d); L += uDynC[i] * uDyn[i].w * (.35 + .65 * max(dot(N, d) * inversesqrt(r + .01), 0.)) / (1. + r * .11) * (1. - keep * 1.5); }
    L /= max(1., max(L.r, max(L.g, L.b)) / 1.5); // 白く飛ばさない
    return c * mix(L, vec3(1.), gl);
  }`;
// 太陽から見た奥行きを読んで、影の中かどうかを返す（1=日なた）
export const SHADOW_GLSL = /* glsl */`
  uniform highp sampler2D uSM; uniform mat4 uSMat; uniform vec4 uSI;
  float sunShadow(vec3 w, vec3 n){
    if (uSI.w <= 0.) return 1.; vec3 sn = normalize(n); vec3 q = (uSMat * vec4(w + sn * uSI.z * (1. + 1.6 * (1. - clamp(dot(sn, uL), 0., 1.))) + uL * uSI.z * .6, 1.)).xyz * .5 + .5; vec2 e = min(q.xy, 1. - q.xy); float edge = smoothstep(0., .08, min(e.x, e.y)); if (edge <= 0. || q.z > 1.) return 1.;
    float s = 0., r = uSI.y; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += step(q.z - uSI.x, texture2D(uSM, q.xy + vec2(float(i) + float(j) * .4, float(j) - float(i) * .4) * r * .8).r);
    return mix(1., smoothstep(.18, .82, s / 9.), edge * uSI.w);
  }`;
export function makeSun(renderer, size = 2048) { // 影を落とす物（レイヤー2）だけを、太陽の向きから描く
  const rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 400), over = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }), c = new THREE.Vector3(), m = new THREE.Matrix4(); cam.layers.set(2); G.uSM.value = rt.depthTexture;
  return { rt, cam, on: true, cast(o, v = true) { o.traverse(x => { if (x.isMesh) v ? x.layers.enable(2) : x.layers.disable(2); }); }, render(scene, at, R = 18, strength = .9) {
    if (!this.on) { G.uSI.value.w = 0; return; } const L = G.uL.value, D = 90; cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 1; cam.far = D * 2; cam.updateProjectionMatrix(); cam.position.copy(at).addScaledVector(L, D); cam.up.set(0, Math.abs(L.y) > .98 ? 0 : 1, Math.abs(L.y) > .98 ? 1 : 0); cam.lookAt(at); cam.updateMatrixWorld();
    { const px = R * 2 / size; c.copy(at).applyMatrix4(cam.matrixWorldInverse); const dx = Math.round(c.x / px) * px - c.x, dy = Math.round(c.y / px) * px - c.y; c.set(dx, dy, 0).applyQuaternion(cam.quaternion); cam.position.sub(c); cam.updateMatrixWorld(); } // 画素単位に揃えて、ちらつきを防ぐ
    const t = renderer.getRenderTarget(), ov = scene.overrideMaterial, ac = renderer.autoClear, xr = renderer.xr.enabled; renderer.xr.enabled = false; scene.overrideMaterial = over; renderer.setRenderTarget(rt); renderer.setScissorTest(false); renderer.autoClear = true; renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(t); scene.overrideMaterial = ov; renderer.autoClear = ac; renderer.xr.enabled = xr;
    G.uSMat.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); G.uSI.value.set(.00035 + R * .00001, 1.6 / size + .012 / R, .016 + R * .0013, strength);
  } };
}

const VERT = /* glsl */`
  attribute vec3 color; attribute float aExt;
  #ifdef OUTLINE
    attribute vec3 aSmooth; uniform float uWidth;
  #endif
  #ifdef IPARAM
    attribute vec4 aI;
  #endif
  uniform float uTime;
  varying vec3 vN, vW, vC, vO; varying vec2 vUv; varying float vD, vE;
  UNIFORMS_V
  void main(){
    vec3 p = position, n = normal; vC = color; vUv = uv; vE = aExt; vO = position;
    #ifdef OUTLINE
      vec3 sm = aSmooth;
    #endif
    VERTEX
    mat4 M = modelMatrix;
    #ifdef USE_INSTANCING
      M = M * instanceMatrix;
      #ifdef USE_INSTANCING_COLOR
        vC *= instanceColor;
      #endif
    #endif
    vec4 w = M * vec4(p, 1.);
    WORLD
    vW = w.xyz; vN = normalize(mat3(M) * n);
    vec4 mv = viewMatrix * w; vD = -mv.z;
    #ifdef OUTLINE
      vec3 sn = normalize(mat3(viewMatrix) * mat3(M) * sm);
      float o = uWidth * clamp(vD, .4, 60.);
      mv.xyz += sn * o; mv.z -= o * .6;
    #endif
    gl_Position = projectionMatrix * mv;
  }`;

const FRAG = /* glsl */`
  uniform vec3 uL, uRimDir, uLight, uShade, uRim, uFog, uFlash;
  uniform float uTime, uRimAmt, uStep, uFogD, uGlow, uAlpha, uKeep;
  varying vec3 vN, vW, vC, vO; varying vec2 vUv; varying float vD, vE;
  #ifdef MAP
    uniform sampler2D map;
  #endif
  UNIFORMS_F
  ${SHADOW_GLSL}
  ${LAMP_GLSL}
  #ifdef REAL
    uniform sampler2D uNz; uniform float uReal;
    vec3 dent(vec3 N, float h, float k){ vec3 px = dFdx(vW), py = dFdy(vW), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * N - g * k + N * 1e-7); }
  #endif
  void main(){
    vec3 base = vC; float a = uAlpha, glow = uGlow, stepv = uStep;
    #ifdef MAP
      vec4 t = texture2D(map, vUv); base *= t.rgb; a *= t.a;
    #endif
    vec3 V = normalize(cameraPosition - vW);
    #ifdef FLAT
      vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
    #else
      vec3 N = normalize(vN); if (dot(N, V) < 0. && !gl_FrontFacing) N = -N;
    #endif
    FRAGMENT
    #ifdef OUTLINE
      gl_FragColor = vec4(mix(mix(base * base * .42, vec3(.10,.07,.20), .45), uFog, clamp(vD / uFogD, 0., .85)), 1.);
    #else
      #ifdef REAL
        // ── 素材の見分け：塗った色から、漆・金・木・石・布土を判じて艶と凹凸を変える ──
        float near = uReal * smoothstep(70., 12., vD), mx = max(base.r, max(base.g, base.b)), mn = min(base.r, min(base.g, base.b)), sat = (mx - mn) / max(mx, .01);
        float lacq = smoothstep(.62, .74, sat) * step(base.g * 1.9, base.r) * step(base.b * 1.6, base.r), gold = smoothstep(.40, .55, sat) * step(.78, base.r) * step(.58, base.g) * step(base.b, base.g * .75), wood = smoothstep(.22, .38, sat) * step(base.g, base.r * .82) * step(base.b, base.g * 1.02) * (1. - lacq) * (1. - gold) * step(mx, .80), stone = smoothstep(.30, .16, sat) * step(mx, .84) * step(.2, mx);
        vec3 an = abs(N); vec2 tp = an.y > max(an.x, an.z) ? vW.xz : (an.x > an.z ? vW.zy : vW.xy); vec2 gp = mix(tp, tp * vec2(1.6, .14), wood);
        float n1 = texture2D(uNz, gp * .23).r, n2 = texture2D(uNz, gp * .91 + .37).g, n3 = texture2D(uNz, tp * 3.1 + .11).r, h = (n1 - .5) * .5 + (n2 - .5) * .35 + (n3 - .5) * .22;
        float rough = mix(.62, 1.25, wood) + stone * .9 - lacq * .45 - gold * .3; base *= 1. + h * near * .52 * max(rough, .1); base = mix(base, base * vec3(.86,.90,.98), smoothstep(.50, .70, n1) * stone * near * .6);
        vec3 Nb = dent(N, h * near * rough, .020); N = normalize(mix(N, Nb, near));
        // ── 光：日なたはやわらかく、日陰は空と地面の照り返しで色づく ──
        float d = dot(N, uL) * .5 + .5, sd = sunShadow(vW, N), s = mix(smoothstep(stepv - .26, stepv + .26, d), smoothstep(stepv - .02, stepv + .02, d), .42) * sd;
        vec3 sky = uShade * mix(vec3(1.10,.94,.84), vec3(.95,1.02,1.14), N.y * .5 + .5) * mix(.80, 1.06, smoothstep(-.6, .9, N.y));
        vec3 c = mix(base * sky, base * uLight * mix(vec3(1.), vec3(1.05,1.01,.95), .8), s);
        c += base * uLight * vec3(.30,.13,.06) * smoothstep(.0, .5, s) * smoothstep(1., .45, s) * sd;           // 影ぎわの赤み
        vec3 H = normalize(uL + V); float nh = max(dot(N, H), 0.), f = 1. - max(dot(N, V), 0.), fr = f * f * f * f;
        c += uLight * (pow(nh, 70.) * lacq * .75 + pow(nh, 22.) * (wood * .10 + stone * .10 + lacq * .12)) * s;
        vec3 R = reflect(-V, N); float env = smoothstep(-.25, .75, R.y), hor = exp(-abs(R.y - .06) * 7.); vec3 er = mix(uShade * vec3(.55,.50,.62), mix(uFog, vec3(.72,.82,1.), .5), env) + uLight * hor * .45;
        c = mix(c, base * er * 1.55 + uLight * pow(nh, 46.) * 1.15 * sd, gold * .82); c = mix(c, er, lacq * (.05 + fr * .55)); c = mix(c, er, fr * .16 * (1. - gold));
        float rim = smoothstep(.55, .95, f) * smoothstep(-.05, .35, dot(N, uRimDir) + .15); c += uRim * rim * uRimAmt * .42;
      #else
        float d = dot(N, uL) * .5 + .5;
        float s = smoothstep(stepv - .015, stepv + .015, d);
        s *= sunShadow(vW, N);
        float s2 = smoothstep(stepv - .27, stepv - .23, d);
        vec3 sh = base * uShade;
        vec3 c = mix(mix(sh * vec3(.86,.84,.95), sh, s2), base * uLight, s);
        float f = 1. - max(dot(N, V), 0.);
        float rim = smoothstep(.60, .66, f) * smoothstep(-.05, .12, dot(N, uRimDir) + .15);
        c = mix(c, uRim, rim * uRimAmt);
      #endif
      c = mix(c, base, glow);
      c += uFlash * .35 * (1. - glow);
      LATE
      c = lamplit(c, vW, N, glow, uKeep);
      vec3 fogc = uFog + vec3(.16,.09,.02) * pow(max(dot(-V, uL), 0.), 5.); c = mix(c, fogc, clamp(1. - exp(-pow(vD / uFogD, 1.25) * 1.7), 0., .92) * (1. - glow * .7));
      gl_FragColor = vec4(min(c, vec3(1.)) * (1. + glow * .22), a);
    #endif
  }`;

const fill = (src, map) => Object.entries(map).reduce((s, [k, v]) => s.replace(new RegExp('^\\s*' + k + '\\s*$', 'm'), '\n' + (v || '') + '\n'), src);

export function cel(o = {}) {
  const defines = { ...(o.defines || {}) };
  if (o.map) defines.MAP = 1;
  if (o.flat) defines.FLAT = 1;
  if (o.outline) defines.OUTLINE = 1;
  if (o.iparam) defines.IPARAM = 1;
  if (o.real && !o.outline) defines.REAL = 1;
  return new THREE.ShaderMaterial({
    defines,
    uniforms: {
      ...G, map: { value: o.map || null }, uRimAmt: { value: o.rim ?? .75 }, uStep: { value: o.step ?? .52 },
      uFogD: { value: o.fog ?? 260 }, uGlow: { value: o.glow ?? 0 }, uKeep: { value: o.keep ?? 0 }, uAlpha: { value: o.alpha ?? 1 },
      uWidth: { value: o.width ?? .0021 }, ...(o.uniforms || {}),
    },
    vertexShader: fill(VERT, { UNIFORMS_V: o.uv, VERTEX: o.vertex, WORLD: o.world }),
    fragmentShader: fill(FRAG, { UNIFORMS_F: o.uf, FRAGMENT: o.fragment, LATE: o.late }),
    side: o.outline ? THREE.BackSide : (o.side ?? THREE.FrontSide),
    transparent: !!o.transparent, depthWrite: o.depthWrite ?? true,
    alphaTest: 0,
  });
}

// 輪郭線が角で割れないよう、同じ位置の頂点の法線を平均しておく
export function smoothNormals(geo) {
  if (geo.attributes.aSmooth) return geo;
  const P = geo.attributes.position, N = geo.attributes.normal, map = new Map();
  const key = i => `${Math.round(P.getX(i) * 2e3)},${Math.round(P.getY(i) * 2e3)},${Math.round(P.getZ(i) * 2e3)}`;
  for (let i = 0; i < P.count; i++) {
    const k = key(i), v = map.get(k) || [0, 0, 0];
    v[0] += N.getX(i); v[1] += N.getY(i); v[2] += N.getZ(i); map.set(k, v);
  }
  const out = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const v = map.get(key(i)), l = Math.hypot(...v) || 1;
    out[i * 3] = v[0] / l; out[i * 3 + 1] = v[1] / l; out[i * 3 + 2] = v[2] / l;
  }
  geo.setAttribute('aSmooth', new THREE.BufferAttribute(out, 3));
  return geo;
}

export function toonMesh(geo, o = {}) {
  if (!geo.attributes.color) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  if (!geo.attributes.aExt) geo.setAttribute('aExt', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
  const m = new THREE.Mesh(geo, cel({ real: !o.flat, ...o }));
  if (o.line !== false) {
    smoothNormals(geo);
    const l = new THREE.Mesh(geo, cel({ ...o, outline: true, width: o.line || .0021, flat: false }));
    m.add(l); m.userData.line = l;
  }
  return m;
}
