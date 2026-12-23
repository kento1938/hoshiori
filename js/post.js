// 後処理：接地の陰り・光の筋・にじみ・ぼけ・色の仕上げ・決めゴマ（Web版のみ。VRは速さを優先して直接描く）
import * as THREE from 'three';
import { G } from './toon.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export function makePost(renderer, scene, camera, sky) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const RT = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const dt = new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type); dt.format = THREE.DepthStencilFormat; dt.minFilter = dt.magFilter = THREE.NearestFilter;
  const main = RT(4, 4, { samples: 4, depthBuffer: true, stencilBuffer: true, depthTexture: dt }), mips = Array.from({ length: 5 }, () => RT(4, 4)), air = [RT(4, 4), RT(4, 4)], soft = RT(4, 4), cut = new THREE.WebGLRenderTarget(1536, 256, { samples: 4, stencilBuffer: true });
  const M = (uniforms, fragmentShader, o) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: VS, fragmentShader, ...o }), v2 = () => ({ value: new THREE.Vector2() });

  const mDown = M({ t: { value: null }, px: v2(), first: { value: 0 } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c = texture2D(t, vUv + o * px).rgb; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.98, 1.7, l); c = min(c, vec3(2.4)); } return c; } void main(){ gl_FragColor = vec4(s(vec2(0.)) * .5 + (s(vec2(1.,1.)) + s(vec2(-1.,1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,-1.))) * .125, 1.); }`);
  const mUp = M({ t: { value: null }, px: v2() }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; c += texture2D(t, vUv + vec2(cos(a), sin(a)) * px * (i % 2 == 0 ? 2. : 1.4)).rgb * .125; } gl_FragColor = vec4(c * .8, 1.); }`, { transparent: true, blending: THREE.AdditiveBlending });

  // 接地の陰り（r）と、太陽・月からの光の筋（g）をいっしょに求める
  const uD = { value: dt }, uPI = { value: new THREE.Matrix4() }, uP = { value: new THREE.Matrix4() }, uSunS = { value: new THREE.Vector3() };
  const mAir = M({ t: { value: null }, tD: uD, uPI, uP, uSunS, px: v2(), asp: { value: 1 } }, /* glsl */`
    varying vec2 vUv; uniform sampler2D t; uniform highp sampler2D tD; uniform mat4 uPI, uP; uniform vec3 uSunS; uniform vec2 px; uniform float asp;
    vec3 vp(vec2 u){ vec4 p = uPI * vec4(vec3(u, texture2D(tD, u).r) * 2. - 1., 1.); return p.xyz / p.w; }
    void main(){
      float z = texture2D(tD, vUv).r, n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), ao = 1., ray = 0.;
      if (z < 1.) { vec3 P = vp(vUv), r = vp(vUv + vec2(px.x, 0.)) - P, l = P - vp(vUv - vec2(px.x, 0.)), u = vp(vUv + vec2(0., px.y)) - P, d = P - vp(vUv - vec2(0., px.y));
        vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d)); float R = clamp(-P.z * .045, .16, 1.9), sr = R * uP[1][1] * .5 / -P.z, o = 0.;
        for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996 + n * 6.2832, q = sqrt((float(i) + .5) / 12.) * sr; vec3 Q = vp(vUv + vec2(cos(a) / asp, sin(a)) * q) - P; float L = length(Q) + 1e-4; o += max(dot(N, Q) / L - .10, 0.) * smoothstep(R * 1.7, R * .3, L); }
        ao = clamp(1. - o / 12. * 2.7, 0., 1.); ao = mix(ao, 1., smoothstep(60., 160., -P.z)); }
      if (uSunS.z > .01) { vec2 q = vUv, st = (uSunS.xy - vUv) / 18. * .92; q += st * n; float w = 1.; for (int i = 0; i < 18; i++) { if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { float k = step(.99999, texture2D(tD, q).r); ray += k * w * smoothstep(.55, 1.1, dot(texture2D(t, q).rgb, vec3(.4,.4,.2))); } w *= .955; q += st; } ray = ray / 12. * uSunS.z * smoothstep(1.25, .1, length((uSunS.xy - vUv) * vec2(asp, 1.))); }
      gl_FragColor = vec4(ao, ray, z, 1.); }`);
  const mBlur = M({ t: { value: null }, px: v2() }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec4 c = texture2D(t, vUv); float w = 1., k0 = 1. / max(1.0001 - c.b, 1e-5); vec2 s = c.rg; for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) { vec4 q = texture2D(t, vUv + (vec2(float(x), float(y)) + .5) * px * 1.15); float k = smoothstep(.12, .02, abs(1. / max(1.0001 - q.b, 1e-5) / k0 - 1.)); s += vec2(q.r * k, q.g * k); w += k; } gl_FragColor = vec4(s / w, c.b, 1.); }`);
  const mSoft = M({ t: { value: null }, px: v2() }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 22; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) + .5) * 1.75; vec3 q = min(texture2D(t, vUv + vec2(cos(a), sin(a)) * r * px).rgb, vec3(3.)); float k = 1. + dot(q, vec3(.6)); c += q * k; w += k; } gl_FragColor = vec4(c / w, 1.); }`);

  const u = { t: { value: main.texture }, b: { value: mips[0].texture }, sft: { value: soft.texture }, airT: { value: air[1].texture }, tD: uD, uPI, cutT: { value: cut.texture }, uTime: G.uTime, asp: { value: 1 }, imp: { value: 0 }, impC: { value: new THREE.Color() }, lines: { value: 0 }, flash: { value: 0 }, cutK: { value: 0 }, cutC: { value: new THREE.Color() }, dusk: { value: 1 }, px: v2(), hq: { value: 1 }, dof: { value: 0 }, foc: { value: 4 }, uAO: { value: new THREE.Color(.30, .22, .46) }, uRay: { value: new THREE.Color(1, .8, .55) }, fear: { value: 0 }, focus2: { value: 0 }, mono: { value: 0 } };
  const mPost = M(u, /* glsl */`
    varying vec2 vUv; uniform sampler2D t, b, cutT, sft, airT; uniform highp sampler2D tD; uniform mat4 uPI; uniform float uTime, asp, imp, lines, flash, cutK, dusk, hq, dof, foc, fear, focus2, mono; uniform vec3 impC, cutC, uAO, uRay; uniform vec2 px;
    float h(float x){ return fract(sin(x * 127.1) * 43758.5453); }
    float focus(vec2 q, float n, float in0){ float a = atan(q.y, q.x) / 6.28318 * n, id = floor(a), f = abs(fract(a) - .5); float r = length(q), s = in0 + h(id + floor(uTime * 22.)) * .55; return step(s, r) * smoothstep(.5, .1, f / max(.02, (r - s) * 2.4 + .02) * .1) * step(.35, h(id * 1.7 + floor(uTime * 22.))); }
    void main(){
      vec2 q = (vUv - .5) * vec2(asp, 1.); vec3 c = texture2D(t, vUv).rgb, g = texture2D(b, vUv).rgb; c = min(c, vec3(1.35));
      if (hq > .5) {
        vec4 ar = texture2D(airT, vUv); float lum = dot(c, vec3(.3,.59,.11));
        c *= mix(vec3(1.), mix(uAO, vec3(1.), ar.r), .72 * smoothstep(1.3, .85, lum));                                    // 隙間と接地に落ちる陰り
        if (dof > .01) { vec4 p = uPI * vec4(vec3(vUv, texture2D(tD, vUv).r) * 2. - 1., 1.); float z = min(-p.z / p.w, 400.), k = clamp((abs(z - foc) / z - .22) * 2.2, 0., 1.) * dof; c = mix(c, min(texture2D(sft, vUv).rgb, vec3(1.35)), k); }
        c += uRay * ar.g * .15 * (1.15 - min(lum, 1.));                                                                                             // 光の筋
      }
      c += g * .33;                                                                                                          // にじむ光
      c += vec3(1.,.55,.28) * smoothstep(.2, 1.3, vUv.y * .7 + (1. - abs(vUv.x - .56) * 1.4) * .5) * .05 * dusk;
      // 色の仕上げ：明るい所は暖かく、暗い所は藍へ。白は飛ばさず、なだらかに受ける
      float l0 = dot(c, vec3(.3,.59,.11)); c = mix(c, c * c * (3. - 2. * min(c, vec3(1.))), .26 * step(l0, 1.5)); c += mix(vec3(-.012,-.004,.030), vec3(.022,.010,-.014), smoothstep(.12, .75, l0));
      c = mix(c, .84 + .20 * (1. - exp(-(c - .84) / .20)), step(.84, c)); c = mix(vec3(dot(c, vec3(.3,.59,.11))), c, 1.10);
      float vg = smoothstep(.42, 1.05, length(q * vec2(.72, 1.))); c = mix(c, c * vec3(.70,.68,.90), vg);
      c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + floor(uTime * 24.) * 5.588, vec2(.06711056, .00583715)))) - .5) * .014;
      if (focus2 > .01) c = mix(c, c * vec3(.62,.66,.92), focus2 * smoothstep(.22, .62, length(q)));                       // 描いている間の集中
      if (mono > .01) c = mix(c, mix(vec3(.10,.07,.22), vec3(.93,.95,1.05), smoothstep(.1, .8, dot(c, vec3(.3,.59,.11)))), mono);
      if (fear > .01) { float e = smoothstep(.62 - fear * .26, 1., length(q * vec2(.66, 1.)) + .05 * sin(atan(q.y, q.x) * 9. + uTime * 1.6) + .03 * sin(atan(q.y, q.x) * 23. - uTime * 2.3)); c = mix(c, vec3(dot(c, vec3(.3,.59,.11))) * vec3(.74,.70,.95), fear * .55); c = mix(c, vec3(.045,.02,.10), e * fear); }
      if (lines > .01) { float f = focus(q, 90., .36); c = mix(c, vec3(1.), f * lines * .8); }
      if (cutK > .001) { // 目元のカットイン
        float in1 = smoothstep(0., .16, cutK), out1 = smoothstep(.84, 1., cutK), H = .15 * in1 * (1. - out1), y = vUv.y - .70 - (vUv.x - .5) * .10 * min(asp, 1.);
        if (abs(y) < H) { float v = y / .30 + .5, uu = (vUv.x - .5) * asp / (.30 * 6.) + .5 + (1. - in1) * .4 - out1 * .3 - (cutK - .5) * .03; float st = step(.55, h(floor(v * 46.) + floor(uTime * 30.) * 3.)) * step(.4, fract(vUv.x * 1.3 + h(floor(v * 46.)) + uTime * 5.)); vec3 bg = mix(cutC * .8, vec3(1.), st * .45 + smoothstep(.0, .5, abs(v - .5)) * .1); vec4 k = texture2D(cutT, vec2(uu, v)); if (uu < 0. || uu > 1.) k = vec4(0.); c = mix(bg, k.rgb, k.a); if (abs(y) > H - .006) c = vec3(1.,.97,.9); }
      }
      if (imp > .01) { vec2 z = vec2(1.6 / asp, 1.6) / 720.; vec3 av = (texture2D(t, vUv).rgb + texture2D(t, vUv + z).rgb + texture2D(t, vUv - z).rgb + texture2D(t, vUv + vec2(z.x, -z.y)).rgb + texture2D(t, vUv + vec2(-z.x, z.y)).rgb) * .2; float l = dot(av, vec3(.35,.5,.15)), e = length(vec2(dFdx(l), dFdy(l))) * 3.; float k = step(.5, l + focus(q, 60., .3) * .7 - e); if (imp > .55) k = 1. - k; c = mix(vec3(.10,.05,.20), mix(vec3(1.), impC, imp > .55 ? .0 : .35), k); }
      c = mix(c, vec3(1.,.98,.92), flash); gl_FragColor = vec4(c, 1.);
    }`);
  const pass = (mat, to, src) => { quad.material = mat; if (src) { mat.uniforms.t.value = src.texture; mat.uniforms.px.value.set(1 / src.width, 1 / src.height); } renderer.setRenderTarget(to); renderer.render(qs, qc); };
  const s3 = new THREE.Vector3();
  function sunPos() { // 画面の中の太陽（月）の場所
    const day = sky.U.uSunA.value, moon = day < .35, d = moon ? sky.U.uMoon.value : sky.U.uSun.value, k = moon ? sky.U.uMoonA.value * .5 : day; s3.copy(d).transformDirection(camera.matrixWorldInverse); const front = -s3.z; if (front < .05) { uSunS.value.z = 0; return; }
    s3.applyMatrix4(camera.projectionMatrix); uSunS.value.set(s3.x * .5 + .5, s3.y * .5 + .5, k * Math.min(1, (front - .05) * 2.2)); u.uRay.value.set(moon ? '#8fa8ff' : '#ffc07a');
  }
  return {
    u, main, cut, hq: true,
    resize(w, h) { main.setSize(w, h); mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); air.forEach(a => a.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1))); soft.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); u.asp.value = mAir.uniforms.asp.value = w / h; },
    render() {
      renderer.setRenderTarget(main); renderer.render(scene, camera); u.hq.value = this.hq ? 1 : 0;
      if (this.hq) { uP.value.copy(camera.projectionMatrix); uPI.value.copy(camera.projectionMatrixInverse); sunPos(); pass(mAir, air[0], main); pass(mBlur, air[1], air[0]); if (u.dof.value > .01) pass(mSoft, soft, main); }
      pass(mDown, mips[0], (mDown.uniforms.first.value = 1, main)); mDown.uniforms.first.value = 0; for (let i = 1; i < 5; i++) pass(mDown, mips[i], mips[i - 1]); renderer.autoClear = false; for (let i = 4; i > 0; i--) pass(mUp, mips[i - 1], mips[i]); renderer.autoClear = true;
      u.t.value = main.texture; quad.material = mPost; renderer.setRenderTarget(null); renderer.render(qs, qc);
    },
  };
}
