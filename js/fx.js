// 魔法の演出：粒・光条・炸裂・氷柱・稲妻・旋風・流星・結界、そして夜空に残る星座
import * as THREE from 'three';
import { G, cel } from './toon.js';
import { Ribbon } from './glyph.js';
import { TAU, v3, canvasTex, rand, pick, clamp, lerp, smooth, outCubic, outBack } from './util.js';

const C = new THREE.Color(), PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

class Particles { // 0光 1きらめき 2花びら 3紙片 4けむり 5輪 6炎 7雪 8ハート
  constructor(scene, max) {
    this.max = max; this.list = []; this.free = [];
    const atlas = canvasTex(1152, 128, g => {
      const S = 128, at = (i, fn) => { g.save(); g.beginPath(); g.rect(i * S, 0, S, S); g.clip(); g.translate(i * S + 64, 64); g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = 'round'; fn(); g.restore(); };
      at(0, () => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 62); q.addColorStop(0, '#fff'); q.addColorStop(.25, 'rgba(255,255,255,.7)'); q.addColorStop(.6, 'rgba(255,255,255,.14)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-64, -64, S, S); });
      at(1, () => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 34); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-64, -64, S, S); g.fillStyle = '#fff'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? 7 : 60; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); });
      at(2, () => { g.beginPath(); g.moveTo(0, 48); g.bezierCurveTo(-46, 16, -36, -40, -8, -46); g.lineTo(0, -34); g.lineTo(8, -46); g.bezierCurveTo(36, -40, 46, 16, 0, 48); g.fill(); });
      at(3, () => { g.beginPath(); g.moveTo(-40, 34); g.lineTo(44, 20); g.lineTo(-6, -44); g.closePath(); g.fill(); g.fillStyle = 'rgba(120,110,160,.45)'; g.beginPath(); g.moveTo(-40, 34); g.lineTo(8, 4); g.lineTo(-6, -44); g.closePath(); g.fill(); });
      at(4, () => { for (const [x, y, r] of [[-20, 12, 34], [20, 14, 32], [0, -16, 36]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } g.fillStyle = 'rgba(110,100,160,.4)'; g.globalCompositeOperation = 'source-atop'; g.beginPath(); g.arc(22, 34, 46, 0, TAU); g.fill(); });
      at(5, () => { g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.stroke(); });
      at(6, () => { g.beginPath(); g.moveTo(0, 54); g.bezierCurveTo(-52, 44, -38, -4, -14, -20); g.bezierCurveTo(-12, -4, 0, -4, 0, -58); g.bezierCurveTo(38, -26, 52, 34, 0, 54); g.fill(); });
      at(7, () => { g.lineWidth = 7; g.lineCap = 'round'; for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -52); g.moveTo(-14, -44); g.lineTo(0, -30); g.lineTo(14, -44); g.stroke(); } });
      at(8, () => { g.beginPath(); g.moveTo(0, 48); g.bezierCurveTo(-78, -6, -42, -62, 0, -26); g.bezierCurveTo(42, -62, 78, -6, 0, 48); g.fill(); });
    });
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a.array; };
    this.a = A('aP', 4); this.c = A('aC', 4); this.m = A('aM', 3); this.g = g; g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, uniforms: { map: { value: atlas } },
      vertexShader: `attribute vec4 aP, aC; attribute vec3 aM; varying vec2 vUv; varying vec4 vC; varying float vA; void main(){ vC = aC; vA = aM.z; float c = cos(aM.x), s = sin(aM.x); vec2 q = mat2(c, s, -s, c) * position.xy * aP.w; vUv = (uv * .97 + .015 + vec2(aM.y, 0.)) * vec2(1. / 9., 1.); vec4 mv = viewMatrix * vec4(aP.xyz, 1.); mv.xy += q; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; varying float vA; uniform sampler2D map; void main(){ vec4 t = texture2D(map, vUv); float a = t.a * vC.a; if (a < .004) discard; gl_FragColor = vec4(vC.rgb * t.rgb * a, a * (1. - vA)); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 18; scene.add(this.mesh);
  }
  emit(p, v, o) { if (this.list.length >= this.max) this.list.shift(); C.set(o.color || '#fff'); this.list.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, r: C.r, g: C.g, b: C.b, t: 0, life: o.life || 1, size: o.size || .1, grow: o.grow ?? 0, rot: o.rot ?? rand(TAU), spin: o.spin ?? 0, f: o.frame || 0, add: o.add ?? 1, grav: o.grav || 0, drag: o.drag || 0, a: o.alpha ?? 1, home: o.home, delay: o.delay || 0 }); }
  update(dt) {
    let n = 0; const L = this.list; let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; if (p.delay > 0) { p.delay -= dt; L[w++] = p; continue; }
      p.t += dt; if (p.t >= p.life) continue; L[w++] = p; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.grav * dt; p.vz *= d;
      if (p.home) { p.vx += (p.home.x - p.x) * dt * 9; p.vy += (p.home.y - p.y) * dt * 9; p.vz += (p.home.z - p.z) * dt * 9; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; const k = p.t / p.life;
      this.a.set([p.x, p.y, p.z, Math.max(0, p.size * (1 + p.grow * k))], n * 4); this.c.set([p.r, p.g, p.b, p.a * smooth(0, .08, k) * (1 - smooth(.6, 1, k))], n * 4); this.m.set([p.rot, p.f, p.add], n * 3); n++;
    }
    L.length = w; this.g.instanceCount = n; for (const k of ['aP', 'aC', 'aM']) this.g.attributes[k].needsUpdate = true;
  }
}

const N3 = `float n3(vec3 p){ return sin(p.x*2.1+sin(p.y*1.7+p.z))*.35+sin(p.y*3.3-p.z*2.2+sin(p.x*2.9))*.3+sin(p.z*4.7+p.x*3.9)*.2+sin(p.x*8.3-p.y*7.1+p.z*6.7)*.15; }`;

export function makeFX(scene) {
  const P = new Particles(scene, 1600), act = [], pools = {};
  const get = (kind, make) => { const p = pools[kind] ||= []; let o = p.find(q => !q.busy); if (!o) { o = make(); p.push(o); } o.busy = true; o.mesh.visible = true; return o; };
  const run = (life, fn, end, delay = 0) => act.push({ t: -delay, life, fn, end });
  const drop = o => { o.busy = false; o.mesh.visible = false; };
  const add = m => { m.frustumCulled = false; scene.add(m); return m; };

  // セル画の爆発
  const sph = new THREE.IcosahedronGeometry(1, 5);
  const mkBurst = () => { const u = { uK: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uS: { value: 0 } }; const mesh = add(new THREE.Mesh(sph, new THREE.ShaderMaterial({ ...PRE, uniforms: u, side: THREE.DoubleSide,
    vertexShader: N3 + `varying vec3 vP; varying float vF; uniform float uK, uS; void main(){ vP = position; float d = n3(position * 2.2 + uS) * .32; vec3 p = position * (1. + d); vec4 w = modelMatrix * vec4(p, 1.); vF = abs(dot(normalize(cameraPosition - w.xyz), normalize(mat3(modelMatrix) * position))); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: N3 + `varying vec3 vP; varying float vF; uniform float uK, uS; uniform vec3 uA, uB; void main(){ float n = n3(vP * 3.1 + vec3(uS, -uK * 2.5, uS)) * .5 + .5; float cut = mix(-.1, 1.15, smoothstep(.12, 1., uK)); if (n < cut) discard; float e = n - cut; vec3 c = mix(uB, uA, smoothstep(.24, .27, e)); c = mix(c, vec3(1.), smoothstep(.62, .65, e) * step(uK, .4)); float a = mix(.95, .35, smoothstep(.0, .6, uK)); float rim = 1. - smoothstep(.25, .6, vF); gl_FragColor = vec4(c * a, a); }` }))); mesh.renderOrder = 12; return { mesh, u }; };
  function burst(pos, R, c1, c2, life = .6, delay = 0) { const o = get('burst', mkBurst); o.u.uA.value.set(c1); o.u.uB.value.set(c2); o.u.uS.value = rand(20); o.mesh.position.copy(pos); o.mesh.visible = false; run(life, k => { o.mesh.visible = true; o.u.uK.value = k; o.mesh.scale.setScalar(R * (.25 + .75 * outCubic(k))); }, () => drop(o), delay); }

  const plane = new THREE.PlaneGeometry(2, 2);
  const mkRing = () => { const u = { uK: { value: 0 }, uC: { value: new THREE.Color() } }; const mesh = add(new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform float uK; uniform vec3 uC; void main(){ float r = length(v); float w = mix(.26, .02, uK); float a = smoothstep(1. - w, 1. - w * .35, r) * smoothstep(1., .985, r); float an = atan(v.y, v.x); a *= mix(1., step(.25, fract(an * 3.1 + sin(an * 5.) * .4)), smoothstep(.3, 1., uK)); gl_FragColor = vec4(mix(uC, vec3(1.), .35) * a * (1. - uK * .6), 0.); }` }))); mesh.renderOrder = 13; return { mesh, u }; };
  function ring(pos, R, color, life = .55, look, delay = 0) { const o = get('ring', mkRing); o.u.uC.value.set(color); o.mesh.position.copy(pos); if (look) o.mesh.lookAt(look); else o.mesh.rotation.set(-Math.PI / 2, 0, 0); o.mesh.visible = false; run(life, k => { o.mesh.visible = true; o.u.uK.value = k; o.mesh.scale.setScalar(R * outCubic(k) + .01); }, () => drop(o), delay); }

  // 魔法陣を貫く光条
  const tube = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true); tube.rotateX(Math.PI / 2); tube.translate(0, 0, .5);
  const mkBeam = () => { const u = { uTime: G.uTime, uK: { value: 0 }, uC: { value: [0, 1, 2].map(() => new THREE.Color()) }, uL: { value: 1 } }; const mesh = add(new THREE.Mesh(tube, new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: u, vertexShader: 'varying vec3 vP; varying float vF; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vec3 n = normalize(mat3(modelMatrix) * vec3(position.xy, 0.)); vF = abs(dot(n, normalize(cameraPosition - w.xyz))); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP; varying float vF; uniform float uTime, uK, uL; uniform vec3 uC[3]; void main(){ float a = atan(vP.y, vP.x), z = vP.z * uL; float s = sin(a * 3. + z * 1.4 - uTime * 34.) * .5 + sin(a * 5. - z * .9 - uTime * 22.) * .5; float band = fract(a / 6.2831 * 2. + z * .12 - uTime * 2.2); vec3 c = band < .34 ? uC[0] : band < .67 ? uC[1] : uC[2]; float core = smoothstep(.62, .97, vF); float al = mix(step(.05, s) * .8 + .15, 1., core) * step(vP.z, uK * 4.) * (1. - smoothstep(.45, 1., uK)); gl_FragColor = vec4(mix(c, vec3(1.), core * .85) * al, al * .9); }` }))); mesh.renderOrder = 22; return { mesh, u }; };
  function beam(a, b, colors, w = .2) { const o = get('beam', mkBeam); o.u.uC.value.forEach((c, i) => c.set(colors[i % colors.length])); o.mesh.position.copy(a); o.mesh.lookAt(b); const L = a.distanceTo(b); o.u.uL.value = L; run(.55, k => { o.u.uK.value = k; const r = w * (1.25 - k * 1.1) * (.9 + Math.sin(k * 60) * .1); o.mesh.scale.set(r, r, L); }, () => drop(o)); }

  // 稲妻
  const mkRib = () => { const r = new Ribbon(scene, 40, '#fff', { width: .09, core: .2, order: 21 }); return { mesh: r.mesh, r }; };
  function bolt(a, b, color, w = .09, life = .32, delay = 0) { const o = get('rib', mkRib); o.r.u.uC.value.set(color); o.r.u.uW.value = w; o.mesh.visible = false; let next = 0; const n = 14, amp = a.distanceTo(b) * .075; run(life, k => { if (k >= next) { next = k + .22; const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, e = Math.sin(t * Math.PI) * amp; pts.push(v3(lerp(a.x, b.x, t) + rand(-e, e), lerp(a.y, b.y, t) + rand(-e, e), lerp(a.z, b.z, t) + rand(-e, e))); } o.r.set(pts, t => .5 + Math.random() * .8); } o.mesh.visible = true; o.r.u.uA.value = 1 - k * k; }, () => drop(o), delay); }
  function trail(from, to, color, life, arc, done, w = .05) { const o = get('rib', mkRib); o.r.u.uC.value.set(color); o.r.u.uW.value = w; o.r.u.uA.value = 1; const mid = from.clone().lerp(to, .4).add(arc), at = t => { const q = 1 - t; return v3(q * q * from.x + 2 * q * t * mid.x + t * t * to.x, q * q * from.y + 2 * q * t * mid.y + t * t * to.y, q * q * from.z + 2 * q * t * mid.z + t * t * to.z); };
    run(life * 1.35, k => { const h = Math.min(1, k * 1.35), t0 = Math.max(0, k * 1.35 - .35), pts = []; for (let i = 0; i <= 20; i++) pts.push(at(lerp(Math.min(t0, 1), h, i / 20) ** 1.4)); o.r.set(pts, t => t); const p = pts[20]; if (h < 1 && Math.random() < .7) P.emit(p, v3(rand(-.3, .3), rand(-.3, .3), rand(-.3, .3)), { color, size: rand(.1, .3) * (1 + p.length() * .012), life: rand(.3, .8), frame: 1, spin: 2 }); if (h >= 1 && done) { const f = done; done = null; f(); } o.r.u.uA.value = 1 - smooth(.8, 1, k); }, () => { drop(o); done && done(); }); }

  // 氷柱
  const cry = new THREE.CylinderGeometry(0, .28, 1.5, 6, 1); cry.translate(0, .45, 0); const icM = cel({ flat: true, transparent: true, alpha: .82, rim: 1, step: .5, fog: 300, late: 'c = mix(c, vec3(1.), pow(1. - max(dot(N, V), 0.), 2.) * .6);' });
  cry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cry.attributes.position.count * 3).map((_, i) => [.55, .86, 1][i % 3]), 3)); cry.setAttribute('aExt', new THREE.BufferAttribute(new Float32Array(cry.attributes.position.count), 1));
  const mkIce = () => { const mesh = add(new THREE.InstancedMesh(cry, icM, 16)); mesh.renderOrder = 11; return { mesh }; };
  function ice(pos, R, delay = 0) { const o = get('ice', mkIce), D = Array.from({ length: 16 }, () => { const d = v3(rand(-1, 1), rand(-.6, 1), rand(-1, 1)).normalize(); return { q: new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d), p: d.clone().multiplyScalar(R * rand(.1, .5)), s: rand(.45, 1) * R * .75, w: rand(0, .12) }; }), M = new THREE.Matrix4(); o.mesh.visible = false; run(1.5, k => { o.mesh.visible = true; D.forEach((d, i) => { const g = outBack(clamp((k - d.w) * 9)) * (1 - smooth(.82, 1, k)); M.compose(d.p.clone().add(pos), d.q, v3(d.s, d.s, d.s).multiplyScalar(Math.max(.001, g))); o.mesh.setMatrixAt(i, M); }); o.mesh.instanceMatrix.needsUpdate = true; }, () => { drop(o); for (let i = 0; i < 26; i++) P.emit(pos.clone().add(v3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(R * .6)), v3(rand(-2, 2), rand(0, 3), rand(-2, 2)), { color: pick(['#c9f2ff', '#7fd8ff', '#fff']), size: rand(.15, .4), life: rand(.5, 1), frame: pick([7, 3, 1]), grav: 4, spin: rand(-4, 4), add: .5 }); }, delay); }

  // 旋風
  const cone = new THREE.CylinderGeometry(1, .22, 2, 28, 12, true);
  const mkWind = () => { const u = { uTime: G.uTime, uK: { value: 0 } }; const mesh = add(new THREE.Mesh(cone, new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: u, vertexShader: 'varying vec2 vUv; uniform float uTime; void main(){ vUv = uv; vec3 p = position; float a = uTime * 3. + p.y * 1.5; p.x += sin(a) * .16; p.z += cos(a) * .16; p.xz *= 1. + sin(p.y * 7. - uTime * 9.) * .1; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: `varying vec2 vUv; uniform float uTime, uK; void main(){ float s = fract(vUv.x * 2. + vUv.y * 1.6 - uTime * 1.7), s2 = fract(vUv.x * 3. + vUv.y * 2.7 - uTime * 2.6 + .3); float a = step(.62, s) * .8 + step(.8, s2) * .6; a *= smoothstep(0., .12, vUv.y) * smoothstep(1., .8, vUv.y) * smoothstep(0., .12, uK) * (1. - smoothstep(.75, 1., uK)); if (a < .01) discard; vec3 c = mix(vec3(.18,.78,.56), vec3(.9,1.,.92), step(.84, s)); gl_FragColor = vec4(c * min(a, 1.), min(a, 1.) * .55); }` }))); mesh.renderOrder = 12; return { mesh, u }; };
  function wind(pos, R, delay = 0) { const o = get('wind', mkWind); o.mesh.position.copy(pos); o.mesh.visible = false; run(1.5, (k, dt) => { o.mesh.visible = true; o.u.uK.value = k; o.mesh.scale.set(R * (.6 + k * .5), R * 1.2, R * (.6 + k * .5)); if (Math.random() < dt * 60) { const a = rand(TAU), r = R * rand(.3, 1.1); P.emit(pos.clone().add(v3(Math.cos(a) * r, rand(-R, R) * .9, Math.sin(a) * r)), v3(-Math.sin(a) * 7, rand(1, 4), Math.cos(a) * 7), { color: pick(['#ffc3d6', '#ff9dbb', '#d8ffe6']), frame: 2, size: rand(.18, .4), life: .9, spin: rand(-7, 7), add: 0, home: pos }); } }, () => drop(o), delay); }

  // 流星
  function meteor(to, color = '#a9a4ff', delay = 0, hit) { run(.01, () => { }, () => { const from = to.clone().add(v3(rand(-14, 14), rand(24, 34), rand(-22, -8))); trail(from, to, color, .42, v3(0, 0, 0), () => { burst(to, 2, '#fff2b0', color, .5); ring(to, 3.4, color, .5, scene.userData.eye); sparks(to, color, 12, 6); hit && hit(); }, .16); }, delay); }

  function sparks(pos, color, n = 16, sp = 5, frame = 1, o = {}) { for (let i = 0; i < n; i++) { const d = v3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(sp * rand(.3, 1)); P.emit(pos, d, { color: Array.isArray(color) ? pick(color) : color, size: rand(.12, .42) * (o.size || 1), life: rand(.4, 1) * (o.life || 1), frame, drag: 2.4, grav: o.grav ?? 1.5, spin: rand(-5, 5), add: o.add ?? 1 }); } }
  function fire(pos, R, delay = 0) { burst(pos, R, '#ffc23d', '#ff4f2e', .7, delay); burst(pos.clone().add(v3(rand(-1, 1) * R * .3, R * .3, 0)), R * .6, '#fff0a0', '#ff8a3a', .6, delay + .08); for (let i = 0; i < 26; i++) { const d = v3(rand(-1, 1), rand(-.2, 1.2), rand(-1, 1)).multiplyScalar(R * 1.7); P.emit(pos, d, { color: pick(['#ff5b35', '#ffa53a', '#ffe08a']), frame: pick([6, 6, 0, 1]), size: rand(.3, .9) * R * .3, life: rand(.4, .95), drag: 2.5, grav: -3, rot: rand(-.4, .4), add: .4, delay }); } }

  // 結界
  const dome = new THREE.SphereGeometry(1, 40, 24, 0, TAU, 0, Math.PI * .62), sh = { uTime: G.uTime, uOn: { value: 0 }, uHit: { value: 0 } };
  const shield = add(new THREE.Mesh(dome, new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: sh, vertexShader: 'varying vec3 vP; varying float vF; varying vec2 vUv; void main(){ vUv = uv; vP = position; vec4 w = modelMatrix * vec4(position, 1.); vF = abs(dot(normalize(cameraPosition - w.xyz), normalize(position))); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP; varying float vF; varying vec2 vUv; uniform float uTime, uOn, uHit; void main(){ vec2 q = vUv * vec2(26., 12.); float row = floor(q.y); q.x += mod(row, 2.) * .5; vec2 f = vec2(fract(q.x) - .5, fract(q.y)); float r = length(f * vec2(1., .9)); float l = smoothstep(.06, .0, abs(r - .48)) + smoothstep(.05, .0, abs(r - .28)); float e = pow(1. - vF, 2.6); float w = smoothstep(.12, 0., abs(vP.y - fract(uTime * .35) * 1.4 + .3)); float a = (l * (.10 + w * .5) + e * .75 + uHit * .6) * uOn; gl_FragColor = vec4(mix(vec3(.75,.82,1.), vec3(1.,.95,.8), e) * a, a * .12); }` }))); shield.position.set(0, .9, -4.45); shield.scale.setScalar(1.9); shield.renderOrder = 14; shield.visible = false;

  // ── 星座：描いた線が夜空に残る ──
  const R0 = 430, slots = []; for (const [el, n, w] of [[25, 9, 90], [42, 9, 98], [60, 6, 100], [78, 3, 110]]) for (let i = 0; i < n; i++) slots.push([(i / (n - 1) - .5) * 2 * w + (el === 42 ? 11 : 0), el]);
  slots.sort((a, b) => Math.abs(a[0]) + a[1] * .8 - Math.abs(b[0]) - b[1] * .8);
  const cons = [], conMat = { uTime: G.uTime, uVis: { value: 1 } };
  function skyDir(az, el) { az *= Math.PI / 180; el *= Math.PI / 180; return v3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); }
  function constellation(pts, colors, name) { // pts: [-1..1] の点列
    const slot = cons.length % slots.length, [az, el] = slots[slot]; if (cons.length >= slots.length) { const old = cons[slot]; scene.remove(old.mesh); old.mesh.geometry.dispose(); }
    const c = skyDir(az, el), right = v3().crossVectors(c, v3(0, 1, 0)).normalize(), up = v3().crossVectors(right, c), S = R0 * .088, pos = pts.map(([x, y]) => c.clone().multiplyScalar(R0).addScaledVector(right, x * S).addScaledVector(up, -y * S));
    const p = [], u = [], k = [], col = [], ix = []; let L = 0; const seg = []; for (let i = 1; i < pos.length; i++) { const d = pos[i].distanceTo(pos[i - 1]); seg.push([L, L += d]); } L ||= 1;
    const quad = (a, b, cc, d, k0, k1, type, cl) => { const n = p.length / 3; for (const [q, uu] of [[a, [0, 0]], [b, [1, 0]], [cc, [1, 1]], [d, [0, 1]]]) { p.push(q.x, q.y, q.z); u.push(uu[0], uu[1], type); } k.push(k0, k1, k1, k0); C.set(cl); for (let i = 0; i < 4; i++) col.push(C.r, C.g, C.b); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    for (let i = 1; i < pos.length; i++) { const a = pos[i - 1], b = pos[i], d = b.clone().sub(a).normalize(), s = v3().crossVectors(d, c).multiplyScalar(R0 * .0016), g = Math.min(R0 * .012, a.distanceTo(b) * .2), A = a.clone().addScaledVector(d, g), B = b.clone().addScaledVector(d, -g); quad(A.clone().sub(s), B.clone().sub(s), B.clone().add(s), A.clone().add(s), seg[i - 1][0] / L, seg[i - 1][1] / L, 0, colors[0]); }
    pos.forEach((q, i) => { if (i === pos.length - 1 && q.distanceTo(pos[0]) < S * .3) return; const s = R0 * (.016 + (i * 7 % 5) * .0024), K = i ? seg[i - 1][1] / L : 0; const r1 = right.clone().multiplyScalar(s), u1 = up.clone().multiplyScalar(s); quad(q.clone().sub(r1).sub(u1), q.clone().add(r1).sub(u1), q.clone().add(r1).add(u1), q.clone().sub(r1).add(u1), K, K, 1, colors[i % colors.length]); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix);
    const uB = { value: 0 }, mesh = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: { ...conMat, uB }, vertexShader: 'attribute vec3 aU, aC; attribute float aK; varying vec3 vU, vC; varying float vK; void main(){ vU = aU; vC = aC; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vU, vC; varying float vK; uniform float uB, uTime, uVis; void main(){ float on = smoothstep(vK, vK + .04, uB); float a; vec3 c = vC; if (vU.z < .5) { a = .55 * smoothstep(0., .3, min(vU.y, 1. - vU.y)); c = mix(vC, vec3(1.), .4); } else { vec2 q = vU.xy * 2. - 1.; float d = length(q); a = smoothstep(.17, .10, d) + max(0., 1. - d) * .22 + smoothstep(.05, 0., abs(q.x * q.y) * 3.) * max(0., .8 - d) * .9; a *= .85 + .3 * sin(uTime * 2.2 + vK * 31.); c = mix(vC, vec3(1.), smoothstep(.3, .05, d)); a *= 1. + 2. * (1. - smoothstep(0., .3, uB - vK)); } gl_FragColor = vec4(c * a * on * uVis, 0.); }` }))); mesh.renderOrder = -9;
    const rec = { mesh, pts, name, colors, dir: c, pos }; if (cons.length >= slots.length) cons[slot] = rec; else cons.push(rec);
    run(1.4, q => { uB.value = q * 1.3; }, () => { uB.value = 2; }, .9); return rec;
  }
  const nextDir = () => { const [a, e] = slots[Math.max(0, cons.length - 1) % slots.length]; return skyDir(a + rand(-9, 9), e + rand(-7, 7)); };
  // 還っていった願いの星
  const wp = new Float32Array(240 * 3), wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3)); wg.setDrawRange(0, 0); let wn = 0;
  const wstars = add(new THREE.Points(wg, new THREE.ShaderMaterial({ ...PRE, uniforms: { ...conMat, uPx: { value: 1 } }, vertexShader: 'uniform float uTime, uPx; varying float vT; void main(){ vT = .75 + .25 * sin(uTime * 2.7 + position.x); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_PointSize = 26. * uPx * vT; }', fragmentShader: 'varying float vT; uniform float uVis; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float d = length(q); float a = smoothstep(.22, .1, d) + smoothstep(.06, 0., abs(q.x * q.y) * 2.4) * max(0., 1. - d) + max(0., 1. - d) * .18; gl_FragColor = vec4(vec3(1.,.93,.7) * a * vT * uVis, 0.); }' }))); wstars.renderOrder = -9;
  function wishStar(p) { const i = wn % 240; wp.set([p.x, p.y, p.z], i * 3); wn++; wg.attributes.position.needsUpdate = true; wg.setDrawRange(0, Math.min(240, wn)); }

  let shieldT = 0;
  return {
    P, shieldMesh: shield, burst, ring, beam, bolt, trail, ice, wind, meteor, sparks, fire, run, constellation, cons, nextDir, wishStar, conMat, wstars, R0,
    setShield(t) { shieldT = t; shield.visible = true; }, get shield() { return shieldT > 0; }, hitShield() { sh.uHit.value = 1; shieldT = Math.min(shieldT, .25); },
    clearSky() { for (const c of cons) { scene.remove(c.mesh); c.mesh.geometry.dispose(); } cons.length = 0; wn = 0; wg.setDrawRange(0, 0); },
    update(dt) {
      P.update(dt); for (let i = act.length - 1; i >= 0; i--) { const a = act[i]; a.t += dt; if (a.t < 0) continue; const k = Math.min(1, a.t / a.life); a.fn(k, dt); if (k >= 1) { act.splice(i, 1); a.end && a.end(); } }
      shieldT -= dt; sh.uOn.value = lerp(sh.uOn.value, shieldT > 0 ? 1 : 0, 1 - Math.exp(-7 * dt)); sh.uHit.value *= Math.exp(-5 * dt); if (shieldT < -1) shield.visible = false;
    },
  };
}
