// 共通の小道具：乱数・補間・ジオメトリの結合
import * as THREE from 'three';

export const V3 = THREE.Vector3;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const outBack = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
export const outCubic = t => 1 - (1 - t) ** 3;
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };

// 毎回同じ景色になるよう、背景づくりには種つきの乱数を使う
export function seeded(seed) {
  let s = seed >>> 0;
  return (a = 1, b) => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return b === undefined ? r * a : a + r * (b - a);
  };
}

export const mat = (px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(v3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), v3(sx, sy, sz));

// [{geo, color, m, uv}] をひとつの非インデックス・ジオメトリにまとめる
export function merge(parts) {
  const pos = [], nor = [], col = [], uvs = [], ext = [];
  const c = new THREE.Color(), nm = new THREE.Matrix3(), p = v3(), n = v3();
  for (const part of parts) {
    let g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const m = part.m || new THREE.Matrix4(); nm.getNormalMatrix(m);
    const flip = m.determinant() < 0;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, E = g.attributes.aExt;
    c.set(part.color ?? 0xffffff);
    for (let i = 0; i < P.count; i++) {
      const k = flip ? i - (i % 3) + (2 - i % 3) : i;
      p.fromBufferAttribute(P, k).applyMatrix4(m); pos.push(p.x, p.y, p.z);
      n.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z);
      if (C && part.color === undefined) col.push(C.getX(k), C.getY(k), C.getZ(k)); else col.push(c.r, c.g, c.b);
      uvs.push(U ? U.getX(k) : 0, U ? U.getY(k) : 0);
      ext.push(part.ext !== undefined ? part.ext : E ? E.getX(k) : 0);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setAttribute('aExt', new THREE.Float32BufferAttribute(ext, 1));
  return out;
}

export const lathe = (pts, seg = 24, a0 = 0, a1 = TAU) =>
  new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg, a0, a1);

export function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
export function canvasTex(w, h, draw, repeat) {
  const t = new THREE.CanvasTexture(canvas(w, h, draw));
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}
