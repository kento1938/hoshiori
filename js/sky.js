// 空・星・天の川・月・雲海・入道雲。t = 0 夕暮れ → 宵 → 真夜中 → 1 夜明け
import * as THREE from 'three';
import { G } from './toon.js';
import { seeded, TAU, v3, lerp, canvasTex } from './util.js';

const KEYS = [ // 時刻, 地平線から天頂までの5色, 雲の明・中・暗, 影の色, ふちの色, 太陽
  { t: 0, s: ['#ff9a62', '#ffc58c', '#c9a9c4', '#5f7fc4', '#223f8c'], c: ['#ffeed6', '#f9bfa8', '#8b78b6'], shade: '#a08cc8', light: '#fff4e6', rim: '#ffd9a0', sun: '#ffcf8a', sa: 1 },
  { t: .3, s: ['#ff7f7a', '#e88fa0', '#8a78bd', '#3a56a8', '#14245f'], c: ['#ffcabb', '#c48cba', '#54539a'], shade: '#7f78c0', light: '#ecdcf0', rim: '#ffb59a', sun: '#ff9a80', sa: .75 },
  { t: .55, s: ['#4f86b8', '#3b68a8', '#28488c', '#152c66', '#0a1440'], c: ['#a9cdea', '#5c7fc0', '#27386f'], shade: '#5566ae', light: '#aebff2', rim: '#a8d8ff', sun: '#6fb0dd', sa: .3 },
  { t: .82, s: ['#2f6f9f', '#25548e', '#1a376f', '#0e1f4d', '#060c2a'], c: ['#86b4dc', '#436ab0', '#1b2a5c'], shade: '#4c5ca6', light: '#a3b8f0', rim: '#8fd0ff', sun: '#4d98cc', sa: .2 },
  { t: 1, s: ['#ffb877', '#ffd9ae', '#b9cfe9', '#6f9fdb', '#3667b8'], c: ['#fff1dc', '#ffc3a2', '#8493cc'], shade: '#aab0dc', light: '#fffaf0', rim: '#ffeab8', sun: '#ffdf9a', sa: .8 },
];

// 継ぎ目なしのもこもこノイズ（ウォーリーノイズの重ね合わせ）
function bakeNoise(N = 512) {
  const r = seeded(7), out = new Uint8Array(N * N * 4);
  const worley = cells => {
    const px = [], py = [];
    for (let i = 0; i < cells * cells; i++) { px.push(r()); py.push(r()); }
    return (u, v) => {
      const x = u * cells, y = v * cells, cx = Math.floor(x), cy = Math.floor(y); let m = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const k = ((cy + j + cells) % cells) * cells + (cx + i + cells) % cells;
        const dx = cx + i + px[k] - x, dy = cy + j + py[k] - y, d = dx * dx + dy * dy; if (d < m) m = d;
      }
      return 1 - Math.min(1, Math.sqrt(m));
    };
  };
  const value = cells => {
    const g = Array.from({ length: cells * cells }, () => r());
    return (u, v) => {
      const x = u * cells, y = v * cells, X = Math.floor(x), Y = Math.floor(y); let a = x - X, b = y - Y;
      a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const q = (i, j) => g[((Y + j) % cells) * cells + (X + i) % cells];
      return lerp(lerp(q(0, 0), q(1, 0), a), lerp(q(0, 1), q(1, 1), a), b);
    };
  };
  const w = [worley(5), worley(11), worley(26), worley(52)], f = [value(6), value(13), value(29), value(61)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    out[i] = 255 * Math.min(1, w[0](u, v) * .56 + w[1](u, v) * .27 + w[2](u, v) * .13 + w[3](u, v) * .05);
    out[i + 1] = 255 * (f[0](u, v) * .5 + f[1](u, v) * .27 + f[2](u, v) * .15 + f[3](u, v) * .08);
    out[i + 2] = 255 * f[2](u, v); out[i + 3] = 255 * f[3](u, v);
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// 入道雲を絵筆のように、奥のかたまりから順に重ねて描く。明るさだけを描き、色は時刻で塗る
function paintClouds() {
  return canvasTex(2048, 2048, (g, W, H) => {
    const r = seeded(21);
    const puff = (x, y, s, lit) => {
      const q = g.createRadialGradient(x - s * .34, y - s * .42, s * .05, x, y, s);
      const c = (v, a = 1) => { v = Math.round(255 * Math.min(1, Math.max(0, v))); return `rgba(${v},${v},${v},${a})`; };
      q.addColorStop(0, c(lit + .2)); q.addColorStop(.4, c(lit + .09)); q.addColorStop(.75, c(lit - .03)); q.addColorStop(.9, c(lit - .07, .85)); q.addColorStop(1, c(lit - .08, 0));
      g.fillStyle = q; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
    };
    const heap = (cx, by, w, h, peak) => { // ひとつの雲の塔
      const list = [];
      for (let i = 0; i < 260; i++) {
        const u = r(-1, 1), top = Math.pow(Math.max(0, 1 - Math.abs(u - peak) ** 1.35), .85) * (0.78 + .22 * Math.sin(u * 7 + peak * 9));
        const v = Math.pow(r(), .75) * top;
        const s = (18 + 62 * (1 - v * .55)) * (.55 + r() * .75) * (h / 420);
        list.push([cx + u * w * .5, by - v * h, s, v]);
      }
      list.sort((a, b) => a[1] - b[1]);
      for (const [x, y, s, v] of list) {
        const lit = .3 + v * .52;
        for (let k = 0; k < 9; k++) { const a = r(-Math.PI * 1.05, .05); puff(x + Math.cos(a) * s * .82, y + Math.sin(a) * s * .8, s * r(.22, .44), lit + .13 - Math.max(0, Math.cos(a)) * .16); }
        puff(x, y, s, lit);
      }
    };
    const cell = (row, fn) => { // 4段に描く。下端は雲海へ溶かす
      const h = H / 4, y0 = row * h;
      g.save(); g.beginPath(); g.rect(0, y0 + 2, W, h - 4); g.clip(); fn(y0 + h * .98, h);
      g.globalCompositeOperation = 'destination-out';
      const q = g.createLinearGradient(0, y0 + h * .7, 0, y0 + h); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, '#000');
      g.fillStyle = q; g.fillRect(0, y0, W, h);
      for (const [a, b] of [[0, W * .06], [W, W * .94]]) { const e = g.createLinearGradient(a, 0, b, 0); e.addColorStop(0, '#000'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(Math.min(a, b), y0, W * .06, h); }
      g.restore();
    };
    cell(0, (b, h) => { heap(W * .3, b, W * .42, h * .55, .2); heap(W * .52, b, W * .46, h * .93, -.1); heap(W * .78, b, W * .34, h * .5, -.3); });
    cell(1, (b, h) => { heap(W * .66, b, W * .5, h * .86, .15); heap(W * .28, b, W * .4, h * .62, .1); });
    cell(2, (b, h) => { for (let i = 0; i < 5; i++) heap(W * (.14 + i * .18), b, W * .3, h * (.3 + r() * .28), r(-.3, .3)); });
    cell(3, (b, h) => { for (let i = 0; i < 6; i++) heap(W * (.12 + i * .15), b, W * .26, h * (.22 + r() * .24), r(-.3, .3)); });
  });
}

export function makeSky(scene) {
  const noise = bakeNoise(); G.uNz.value = noise;
  const U = {
    uTime: G.uTime, uNoise: { value: noise }, uSun: { value: v3(.18, .035, -1).normalize() }, uSunC: { value: new THREE.Color() }, uSunA: { value: 1 },
    uS: { value: Array.from({ length: 5 }, () => new THREE.Color()) }, uC: { value: Array.from({ length: 3 }, () => new THREE.Color()) },
    uStar: { value: 0 }, uMoon: { value: v3(-.42, .5, -.76).normalize() }, uMoonA: { value: 0 }, uFlashS: { value: 0 }, uCen: { value: new THREE.Vector2() }, uMin: { value: 0 }, uLift: { value: 0 },
  };

  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      varying vec3 vD; uniform vec3 uS[5], uC[3], uSun, uSunC, uMoon; uniform float uTime, uSunA, uStar, uMoonA, uFlashS; uniform sampler2D uNoise;
      float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      vec3 stars(vec3 d, float k, float dens){
        vec3 p = d * k, c = floor(p); float r = h13(c); if (r > dens) return vec3(0.);
        vec3 o = vec3(h13(c + 7.), h13(c + 13.), h13(c + 29.)) * .6 + .2; vec3 q = p - c - o; float l = length(q - d * dot(q, d));
        float m = h13(c + 41.); float tw = .65 + .35 * sin(uTime * (1. + m * 3.) + m * 40.);
        return smoothstep(.10 + m * .08, 0., l) * tw * mix(vec3(.7,.85,1.), vec3(1.,.85,.7), h13(c + 3.)) * (.45 + m);
      }
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        float side = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * .5 + .5;
        h += (1. - side) * .05;
        vec3 c = mix(uS[0], uS[1], smoothstep(-.02, .09, h)); c = mix(c, uS[2], smoothstep(.05, .25, h));
        c = mix(c, uS[3], smoothstep(.18, .5, h)); c = mix(c, uS[4], smoothstep(.42, .95, h));
        float s = max(dot(d, uSun), 0.);
        c += uSunC * (pow(s, 7.) * .16 + pow(s, 60.) * .34) * uSunA;
        c = min(c, vec3(.985)); c = mix(c, vec3(1.5, 1.4, 1.15), smoothstep(.99925, .9995, s) * step(.6, uSunA));
        // 絹雲：横に引いた筆の跡
        if (d.y > .02) {
          vec2 q = d.xz / (d.y + .22); q = mat2(.94, .34, -.34, .94) * q;
          float n = texture2D(uNoise, q * vec2(.035, .16) + vec2(uTime * .0006, 0.)).g; float n2 = texture2D(uNoise, q * vec2(.11, .5) + .3).g;
          float w = smoothstep(.5, .74, n * .72 + n2 * .34) * smoothstep(.03, .2, d.y) * smoothstep(1., .35, d.y);
          c = mix(c, mix(uC[1], uC[0], smoothstep(.55, .75, n)) , w * .55);
        }
        if (uStar > .001) {
          vec3 bn = normalize(vec3(.62, .42, .66)); float b = dot(d, bn);
          vec2 q = vec2(atan(d.x, -d.z) * 1.2, d.y * 1.6); float n = texture2D(uNoise, q * .33).g, n2 = texture2D(uNoise, q * .9 + .2).g;
          float band = exp(-b * b * 26.) ; float dust = smoothstep(.45, .75, n2 * .6 + n * .45);
          vec3 mw = mix(vec3(.25,.55,.95), vec3(1.,.62,.72), n) * band * (.25 + n * .8) * (1. - dust * .6) + vec3(1.,.9,.7) * exp(-b * b * 160.) * .28 * n;
          float up = smoothstep(.0, .22, d.y);
          c += mw * uStar * up * .85;
          c += (stars(d, 70., .10) + stars(d, 130., .10 + band * .22)) * uStar * up;
          c += stars(d, 38., .035) * 1.6 * min(1., uStar * 1.6) * up;
        }
        if (uMoonA > .01) {
          float m = distance(d, uMoon), m2 = distance(d, normalize(uMoon + vec3(.028, .016, 0.)));
          float disc = smoothstep(.0555, .0535, m) * smoothstep(.0500, .0525, m2);
          c += vec3(.75,.88,1.) * (exp(-m * 9.) * .35 + exp(-m * 32.) * .3) * uMoonA; c = mix(c, vec3(1.,.985,.9), disc * uMoonA);
        }
        c += uFlashS;
        gl_FragColor = vec4(c + (h13(d * 900.) - .5) / 200., 1.);
      }`,
  }));
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);

  // 雲海：近くは本当に盛り上がり、遠くは空へ溶ける
  const rings = 90, segs = 160, P = [], I = [];
  for (let j = 0; j <= rings; j++) { const r = 5 + Math.pow(j / rings, 2.6) * 780; for (let i = 0; i <= segs; i++) { const a = i / segs * TAU; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + segs + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setIndex(I);
  const sea = new THREE.Mesh(sg, new THREE.ShaderMaterial({
    uniforms: { ...U, uFlash: G.uFlash },
    vertexShader: /* glsl */`
      uniform sampler2D uNoise; uniform float uTime; uniform vec2 uCen; varying vec3 vW; varying float vH;
      void main(){ vec3 p = position; float r = length(p.xz); vec2 q = p.xz * .0062 + vec2(uTime * .0011, uTime * .0021);
        float h = texture2DLodEXT(uNoise, q, 1.).r; float h2 = texture2DLodEXT(uNoise, q * 3.1 + .37, 1.).r;
        p.xz += uCen; p.y += (h * 11. + h2 * 3.4 - 7.5) * smoothstep(3., 26., r) * mix(1., .55, smoothstep(120., 500., r));
        vW = p + vec3(0., modelMatrix[3].y, 0.); vH = h; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`.replaceAll('texture2DLodEXT', 'textureLod'),
    fragmentShader: /* glsl */`
      uniform sampler2D uNoise; uniform float uTime, uSunA; uniform vec3 uC[3], uS[5], uSun, uSunC, uFlash; uniform vec2 uCen; varying vec3 vW; varying float vH;
      float H(vec2 q){ return texture2D(uNoise, q).r + texture2D(uNoise, q * 3.1 + .37).r * .42 + texture2D(uNoise, q * 9.3 + .11).r * .13; }
      void main(){ vec2 q = vW.xz * .0062 + vec2(uTime * .0011, uTime * .0021); float r = length(vW.xz - uCen);
        float h = H(q); vec2 L = normalize(vec2(-.35, -.9)); float e = mix(.007, .02, smoothstep(30., 300., r));
        float l = (h - H(q + L * e)) * mix(1.5, 2.4, smoothstep(20., 250., r)) + (h - .82) * 2.1 + .5;
        vec3 c = mix(uC[2], uC[1], smoothstep(.05, .42, l)); c = mix(c, uC[0], smoothstep(.5, .74, l));
        float s = max(dot(normalize(vec3(vW.x, 0., vW.z)), normalize(vec3(uSun.x, 0., uSun.z))), 0.);
        c += uSunC * pow(s, 10.) * .22 * uSunA * smoothstep(.5, .9, l);
        c = mix(c, mix(uS[0], uC[1], .25), smoothstep(90., 560., r) * .92);
        c = min(c, vec3(.97)); c += uFlash * .3 * smoothstep(140., 0., r);
        gl_FragColor = vec4(c, 1.); }`,
  }));
  sea.position.y = -9; sea.frustumCulled = false; sea.renderOrder = -8; scene.add(sea);

  // 入道雲の書き割り。遠い順に並べて1回で描く
  const atlas = paintClouds(), r = seeded(5), cards = [];
  const add = (az, dist, w, h, row, y) => cards.push({ az, dist, w, h, row, y });
  for (let i = 0; i < 9; i++) add(.75 + i / 9 * (TAU - 1.5), r(560, 640), r(420, 620), r(130, 230), i % 2, -32);
  add(-.66, 520, 600, 330, 0, -34); add(.74, 540, 520, 220, 1, -30); add(.16, 640, 460, 92, 1, -24); add(-.2, 650, 420, 74, 2, -24);
  for (let i = 0; i < 15; i++) add(i / 15 * TAU + r(-.1, .1), r(300, 400), r(230, 330), r(46, 78), 2 + i % 2, -22);
  for (let i = 0; i < 13; i++) add(i / 13 * TAU + r(-.14, .14), r(120, 190), r(110, 160), r(17, 28), 2 + i % 2, -15);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + r(-.15, .15); add(a, r(46, 92), r(46, 76), r(8, 13.5), 2 + i % 2, -13.5); }
  cards.sort((a, b) => b.dist - a.dist);
  const cp = [], cu = [], cd = [], ci = [];
  cards.forEach((c, k) => {
    const x = Math.sin(c.az) * c.dist, z = -Math.cos(c.az) * c.dist, rx = Math.cos(c.az) * c.w / 2, rz = Math.sin(c.az) * c.w / 2, f = r() > .5 ? 1 : 0;
    const v0 = 1 - (c.row + 1) / 4 + .002, v1 = 1 - c.row / 4 - .002;
    [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([a, b]) => { cp.push(x + rx * a, c.y + b * c.h, z + rz * a); cu.push((a > 0) !== !!f ? 1 : 0, b ? v1 : v0); cd.push(c.dist); });
    ci.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
  });
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2)); cg.setAttribute('aD', new THREE.Float32BufferAttribute(cd, 1)); cg.setIndex(ci);
  const clouds = new THREE.Mesh(cg, new THREE.ShaderMaterial({
    uniforms: { ...U, map: { value: atlas } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute float aD; uniform vec2 uCen; uniform float uMin, uLift; varying vec2 vUv; varying float vDist; varying vec3 vW; void main(){ vUv = uv; vDist = aD; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + vec3(uCen.x, uLift, uCen.y), 1.); if (aD < uMin) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 uC[3], uS[5], uSun, uSunC; uniform float uSunA; varying vec2 vUv; varying float vDist; varying vec3 vW;
      void main(){ vec4 t = texture2D(map, vUv); if (t.a < .01) discard; float v = t.r / max(t.a, .001); v = t.r;
        vec3 c = mix(uC[2], uC[1], smoothstep(.14, .40, v)); c = mix(c, uC[0], smoothstep(.47, .70, v));
        vec3 d = normalize(vW); float s = max(dot(d, uSun), 0.);
        c += uSunC * pow(s, 8.) * .2 * uSunA;
        float up = clamp(vW.y / 220., 0., 1.);
        c = mix(c, mix(uS[0], uS[1], up), smoothstep(100., 640., vDist) * mix(.62, .22, up));
        gl_FragColor = vec4(min(c, vec3(.98)), t.a); }`,
  }));
  clouds.renderOrder = -7; clouds.frustumCulled = false; scene.add(clouds);

  const A = new THREE.Color(), B = new THREE.Color();
  function setTime(t) {
    let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
    const a = KEYS[i], b = KEYS[i + 1], k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
    const mix = (out, x, y) => out.copy(A.set(x)).lerp(B.set(y), k);
    U.uS.value.forEach((c, j) => mix(c, a.s[j], b.s[j])); U.uC.value.forEach((c, j) => mix(c, a.c[j], b.c[j]));
    mix(G.uShade.value, a.shade, b.shade); mix(G.uLight.value, a.light, b.light); mix(G.uRim.value, a.rim, b.rim); mix(U.uSunC.value, a.sun, b.sun);
    G.uFog.value.copy(U.uS.value[0]).lerp(U.uC.value[1], .35);
    U.uSunA.value = lerp(a.sa, b.sa, k); G.uNightS.value = Math.max(0, Math.min(1, .3 + t * 2.4, (1 - t) * 5)); U.uMoonA.value = t < .25 ? 0 : t < .5 ? (t - .25) * 4 : t < .85 ? 1 : Math.max(0, 1 - (t - .85) * 7);
  }
  setTime(0);
  // 島を歩くときは、雲海を島の中心へ移して低くする
  function world(on, x = 0, z = 0) { U.uCen.value.set(on ? x : 0, on ? z : 0); U.uMin.value = on ? 200 : 0; U.uLift.value = on ? -8 : 0; sea.position.y = on ? -17 : -9; }
  return { U, setTime, noise, sea, world };
}
