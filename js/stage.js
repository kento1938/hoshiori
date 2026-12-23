// 舞台：雲の上の星見台。板を一枚ずつ張った床と象嵌の星図、高欄、願い灯、笹飾り、提灯、雲海をわたる鳥居の道、浮島
import * as THREE from 'three';
import { G, toonMesh } from './toon.js';
import { LEAVES, leafMat, loadLeaf, loadMats, loadPack, many, propMat, propMesh } from './craft.js';
import { seeded, TAU, v3, mat, merge, canvasTex, clamp, lerp } from './util.js';

export const glowTex = canvasTex(128, 128, (g, w) => {
  const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  q.addColorStop(0, '#fff'); q.addColorStop(.18, 'rgba(255,255,255,.62)'); q.addColorStop(.45, 'rgba(255,255,255,.18)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, w, w);
});
export function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size); return s;
}

const TANZAKU = ['星に届け', '家内安全', '世界一周', '背が伸びる', '両想い', '猫と暮らす', '満点', '大漁', '無病息災', '虹を見る', '歌手になる', '晴れますように'];
const WISH_COL = ['#ef5b4c', '#f7c64a', '#4fb7a5', '#5b86e5', '#f5f0e6', '#f08fb0'];
function tanzakuTex() {
  return canvasTex(1024, 256, (g, W, H) => {
    const w = W / 12;
    TANZAKU.forEach((t, i) => {
      g.fillStyle = WISH_COL[i % 6]; g.fillRect(i * w, 0, w, H);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(i * w + 6, 10, w - 12, 3); g.fillRect(i * w + 6, H - 13, w - 12, 3);
      g.fillStyle = i % 6 === 0 || i % 6 === 3 || i % 6 === 2 ? '#fff' : '#2b2440'; g.font = '600 34px "Klee One", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      [...t].forEach((c, k) => g.fillText(c, i * w + w / 2, H / 2 + (k - (t.length - 1) / 2) * 38));
    });
  });
}
export function flameMat(c0, c1, c2) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: G.uTime, uA: { value: new THREE.Color(c0) }, uB: { value: new THREE.Color(c1) }, uC: { value: new THREE.Color(c2) }, uP: { value: 1 }, uSeed: { value: Math.random() * 9 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 o = modelMatrix * vec4(0.,0.,0.,1.); vec3 f = cameraPosition - o.xyz; f.y = 0.; f = normalize(f); vec3 r = vec3(f.z, 0., -f.x);
      vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); vec3 w = o.xyz + r * position.x * s.x + vec3(0., position.y * s.y, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime, uP, uSeed; uniform vec3 uA, uB, uC;
      float n(vec2 p){ return sin(p.x * 3.1 + sin(p.y * 2.3 + uSeed)) * .5 + sin(p.x * 5.7 - p.y * 3.1) * .3; }
      void main(){ vec2 p = vUv * 2. - 1.; p.y = vUv.y; float t = uTime * 3.2 + uSeed; p.x += n(vec2(p.x * 1.2, p.y * 3. - t)) * .20 * p.y;
        float w = (1. - pow(p.y, 1.5)) * smoothstep(-.02, .24, p.y) * .78 * uP; float d = w - abs(p.x);
        float a = smoothstep(.0, .035, d); vec3 c = mix(uC, uB, smoothstep(.14, .17, d - p.y * .08)); c = mix(c, uA, smoothstep(.33, .36, d + (.3 - p.y) * .22));
        if (a < .01) discard; gl_FragColor = vec4(c, a); }`,
  });
}

export async function makeStage(scene) {
  await Promise.all([loadMats(), loadLeaf(), loadPack('stage0'), loadPack('stage1'), loadPack('stage2')]);
  const root = new THREE.Group(); scene.add(root);
  const r = seeded(11), CZ = -1.5, L0 = [0, 0, -4.45], night = G.uNightS, pm = o => propMat({ night, ...o }), put = (n, m, x, y, z, ry = 0, s = 1) => { const q = propMesh(n, m); q.position.set(x, y, z); q.rotation.y = ry; q.scale.setScalar(s); root.add(q); return q; };

  // 床：人と灯の足もとを陰らせ、灯のそばは橙に照らす
  const wood = pm({ moss: .5, late: `float q0 = length(vW.xz - vec2(0., -1.5)); float up = step(.7, Ng.y) * step(abs(vW.y), .3); c *= mix(vec3(1.), uShade, .42 * smoothstep(2.4, 4.6, q0) * up);
    float hx = length((vW.xz - vec2(1.35, -3.85)) * vec2(1., 1.5)); c *= mix(vec3(1.), mix(uShade * .92, vec3(1.), smoothstep(.10, .62, hx)), up); float hl = length((vW.xz - vec2(0., -4.45)) * vec2(1., 1.25)); c += base * vec3(1.15, .66, .28) * exp(-hl * 1.0) * step(vW.y, 2.) * (1. - gl);` });
  put('dai', wood, 0, 0, CZ); put('iwa', pm({ moss: 1.3 }), 0, 0, CZ);
  const lm = {}, leaf = (k, o = {}) => lm[k + (o.fog || '')] ||= leafMat({ col: k === 'sasa' ? ['#1f5f4c', '#458f50', '#93c465', '#c6da7c'] : LEAVES[k], night, ...o }); put('tsutaL', leaf('bush'), 0, 0, CZ);
  put('negai', pm({ moss: .7 }), ...L0);

  // 灯
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), flameMat('#fffbe0', '#ffd257', '#ff7b3a'));
  flame.scale.set(.40, .46, 1); flame.position.set(0, .82, L0[2]); flame.renderOrder = 3; root.add(flame);
  const halo = glow('#ffb060', 3.1, .7); halo.position.set(0, 1.05, L0[2]); root.add(halo);
  // 灯火の数＝残りの体力。願い灯のまわりを回る
  const lives = Array.from({ length: 5 }, () => { const g = new THREE.Group(); const f = new THREE.Mesh(flame.geometry, flameMat('#ffffff', '#bff4ff', '#4fc3f0')); f.scale.set(.15, .22, 1); f.renderOrder = 4; g.add(f); const h = glow('#66ccff', .6, .7); h.position.y = .08; g.add(h); g.userData = { f, h, on: 1 }; root.add(g); return g; });

  // 鳥居の道
  const path = [[-3.4, -4.6, -15, .16, .62], [-7, -5.6, -26, .12, .8], [-10, -6.4, -40, 0, .95], [-10.5, -7, -57, -.14, 1.1], [-6, -7.4, -78, -.22, 1.25], [2, -7.8, -104, -.2, 1.45], [12, -8, -138, -.1, 1.7]];
  const far = pm({ fog: 260 }), pathM = new THREE.Group(); root.add(pathM); path.forEach(([x, y, z, ry, s], i) => { const q = propMesh('torii', far, i < 3 ? 0 : 1); q.position.set(x, y, z); q.rotation.y = ry; q.scale.setScalar(s * 2); pathM.add(q); });

  // 浮島（窓あかりは夜ほど明るい）
  const islands = [[-46, 3, -92, .5, 1.25, 0], [58, 9, -120, 1.8, 1.5, 1], [96, -1, -70, 2.6, 1, 0], [-104, 14, -150, .2, 1.6, 1], [-60, -2, 46, 2, 1.3, 0], [70, 6, 84, 1, 1.5, 1]].map(([x, y, z, ry, s, k]) => {
    const m = new THREE.Group(), n = 'isle' + k; m.add(propMesh(n, far), propMesh(n + 'pL', leaf('pine', { fog: 260, near: 0 })), propMesh(n + 'sL', leaf('sakura', { fog: 260, near: 0 }))); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s); m.userData.y = y; root.add(m); return m;
  });

  // 笹飾りと短冊。短冊は、竹のしなりと同じ曲線の上に結ぶ
  const swayV = `float sw = aExt; p.x += sin(uTime * 1.1 + p.y * 1.3 + p.z) * .05 * sw; p.z += cos(uTime * .9 + p.x) * .035 * sw;`, bambooM = pm({ moss: .2 }), strips = [], knots = [];
  for (const [x, z, a, s] of [[-4.75, -4.15, Math.PI + .1, 1], [-4.7, -2.2, Math.PI - .35, .78], [4.9, -4.0, .12, 1], [4.8, -1.8, .4, .76]]) {
    put('sasa', bambooM, x, 0, z, a, s); put('sasaL', leaf('sasa'), x, 0, z, a, s); const H = 6.1; let px = 0, py = 0;
    for (let i = 0; i < 13; i++) { const q = .6 * (i / 13) ** 2 * 1.35; px -= Math.sin(q) * H / 13; py += Math.cos(q) * H / 13; if (i > 3) for (let b = 0; b < 3; b++) { const ba = r(TAU), bl = r(.3, .8) * (1.15 - i / 26), lx = (px + Math.cos(ba) * bl) * s, lz = Math.sin(ba) * bl * s, bx = x + Math.cos(a) * lx + Math.sin(a) * lz, bz = z - Math.sin(a) * lx + Math.cos(a) * lz, by = (py + r(-.15, .1)) * s; const g = new THREE.PlaneGeometry(.13, .4, 1, 4), id = Math.floor(r(12)), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setX(k, (id + (u.getX(k) * .96 + .02)) / 12); strips.push({ geo: g, m: mat(bx, by - .3, bz, 0, r(-.7, .7) + (x < 0 ? .5 : -.5), 0), ext: 1.4 }); knots.push({ geo: new THREE.CylinderGeometry(.003, .003, .12, 3), color: '#f5f0e6', m: mat(bx, by - .05, bz), ext: 1 }); } }
  }
  root.add(toonMesh(merge(knots), { vertex: swayV, line: false }));
  root.add(toonMesh(merge(strips), { map: tanzakuTex(), vertex: swayV + ` p.x += sin(uTime * 2.3 + position.y * 5. + position.z * 7.) * .025 * (1. - uv.y); p.z += sin(uTime * 1.9 + uv.y * 4. + position.x * 5.) * .03 * (1. - uv.y);`, side: THREE.DoubleSide, line: false, rim: 0, step: .3 }));

  // 提灯の列
  const A = v3(-4.75, 5.0, -4.7), B = v3(4.9, 5.0, -4.6), n = 11, at = t => v3(lerp(A.x, B.x, t), lerp(A.y, B.y, t) - Math.sin(t * Math.PI) * .52, lerp(A.z, B.z, t) - Math.sin(t * Math.PI) * .5), P = Array.from({ length: n }, (_, i) => at((i + .5) / n)), hang = Math.max(...P.map(() => 0));
  const lan = many('stringlamp', pm({ vertex: 'w.x += sin(uTime * 1.3 + w.x * 1.7) * .02; w.z += cos(uTime * 1.1 + w.x) * .02;' }), P.map((p, i) => [p.x, p.y - hang, p.z, i * 1.3, .86])); root.add(lan);
  root.add(toonMesh(merge([{ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => at(i / 11))), 40, .009, 4), color: '#2b2440' }]), { line: false }));
  const halos = P.map(p => { const h = glow('#ff7a3a', .95, .34); h.position.copy(p).y -= .24; root.add(h); return h; });

  const state = { lives: 5 };
  function update(dt, t) {
    islands.forEach((m, i) => { m.position.y = m.userData.y + Math.sin(t * .25 + i * 2) * .7; });
    halo.material.opacity = .55 + Math.sin(t * 5.1) * .05 + Math.sin(t * 8.3) * .04; flame.material.uniforms.uP.value = .55 + .45 * state.lives / 5;
    lives.forEach((g, i) => {
      const a = i / 5 * TAU + t * .55; g.position.set(Math.cos(a) * .82, 1.12 + Math.sin(t * 1.7 + i * 1.3) * .07, L0[2] + Math.sin(a) * .82);
      const u = g.userData; u.on = clamp(u.on + (i < state.lives ? dt * 2 : -dt * 3)); g.visible = u.on > .01; g.scale.setScalar(u.on * (1 + (1 - u.on) * 1.5)); u.h.material.opacity = .7 * u.on;
    });
  }
  return { root, update, state, world(on) { pathM.visible = !on; for (const m of islands) m.visible = !on; }, toriiTops: path.map(([x, y, z, , s]) => v3(x, y + 8.75 * s, z)), lives, lamp: v3(...L0).setY(1.05), flame, halo };
}
