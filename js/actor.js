// 相棒を動かす係。折り鶴（チヨ）と人の姿（ヒオリ）を、いつでも入れ替えられる
import { Chiyo } from './chiyo.js';
import { Avatar } from './avatar.js';
import { v3, damp } from './util.js';
const POSE = { cast: ['cast', { speed: 1.25, cut: .25 }], point: ['use', { speed: 1.1, upper: true }], cheer: ['cheer', {}], hurt: ['hit', { speed: 1.2 }], pray: ['chant', {}], raise: ['raise', {}] };
export async function makeActor(scene, base = './') {
  const all = { crane: await new Chiyo('chiyo', scene).load(base) }, wait = {}, look = v3(); let av = all.crane, form = 'crane', want = 'crane', yaw = 0, to = 0, hopT = 9, hopA = 0, t0 = 0;
  const get = f => wait[f] ||= all[f] ? Promise.resolve(all[f]) : new Avatar('hiori', scene).load(base).then(a => { a.visible(false); a.root.traverse(o => o.layers.enable(1)); return all[f] = a; }).catch(e => { delete wait[f]; throw e; });
  const me = {
    get av() { return av; }, get root() { return av.root; }, get head() { return av.bones.head; }, get form() { return form; }, onform: null, preload: () => get('human').catch(() => { }),
    async turn(f) { // 姿をかえる。読み込みに失敗したら、いまの姿のまま
      want = f; let n; try { n = await get(f); } catch { return false; } if (want !== f || form === f) return form === f; const o = av, vis = o.vis; n.root.position.copy(o.root.position); n.root.rotation.copy(o.root.rotation); n.base = o.base; n.speed = o.speed; n.mood(o.moodT > 0 ? o.moodName : o.base, o.moodT); o.visible(false); av = n; form = f; n.visible(vis); n.reset = true; me.onform?.(f); return true;
    },
    set base(m) { av.base = m; }, get base() { return av.base; }, mood(m, s) { av.mood(m, s); }, face(a) { to = form === 'human' ? { '-1.05': -.2, '-1.3': -.38 }[a] ?? a : a; }, hop(k) { hopT = 0; hopA = k; },
    pose(n, sec) { const p = POSE[n]; if (!p || (n === 'cast' && t0 > 0)) return; t0 = n === 'cast' ? .55 : 0; av.play(p[0], { ...p[1] }); }, say(s) { av.say(s); },
    update(dt, t, at, floor = 0) { t0 -= dt; yaw = damp(yaw, to, 5, dt); av.root.rotation.y = yaw; hopT += dt * 2.4; av.root.position.y = floor + (hopT < 1 ? Math.sin(hopT * Math.PI) * .22 * hopA : 0); av.look = at ? look.copy(at) : null; av.update(dt, t); },
  }; return me;
}
