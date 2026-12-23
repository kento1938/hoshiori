// 式神の一座：図鑑（保存）と、いっしょに戦う三体、描きそこないの子、らくがきの親分
import { Shiki, soul, tidy, autoEyes, fromStroke, DOODLES, cleanText } from './shiki.js';
import { GLYPHS } from './glyph.js';
import { audio } from './audio.js';
import { v3, TAU, rand, pick, lerp, clamp } from './util.js';

export const MAXLIST = 30, TEAM = 3;
const BONK = { round: ['どすこい', 'ぼよん', 'ごろごろ'], spiky: ['ザクッ', 'ギュルル', 'ズバッ'], tall: ['ズドーン', 'バターン', 'ドシン'], flat: ['ぺちーん', 'スパーン', 'ずざー'], tiny: ['ぽこっ', 'ぴょこ', 'てしっ'], bits: ['わらわら', 'わっしょい', 'ばらっ'], thin: ['こちょこちょ', 'くすくす', 'ふにゃ'], plain: ['ゴツン', 'ぽかっ', 'えいっ'] };

export function makeTroop(ctx) {
  const { scene, fx, store } = ctx, live = [], scraps = [], raw = store.get('shiki', {}) || {}, D = { list: [], team: [], n: 1 };
  // 図鑑の読みこみ：こわれた記録があっても、読めるものだけ残す
  for (const q of Array.isArray(raw.list) ? raw.list : []) try { const d = tidy(q.d); if (d.s.length) D.list.push({ id: +q.id || D.n++, d, w: Math.max(0, q.w | 0), by: cleanText(q.by, 10), msg: cleanText(q.msg, 40) }); } catch { }
  D.n = Math.max(1, +raw.n || 1, ...D.list.map(q => q.id + 1)); D.team = (Array.isArray(raw.team) ? raw.team : []).filter(i => D.list.some(q => q.id === i)).slice(0, TEAM); const save = () => store.set('shiki', D), souls = new Map(), soulOf = q => { let s = souls.get(q.id); if (!s) souls.set(q.id, s = soul(q.d)); return s; };
  const nameOf = q => q.d.n || soulOf(q).name; let host = null, dirty = 0;

  function add(d, o = {}) { if (D.list.length >= MAXLIST) { const i = D.list.findIndex(q => !D.team.includes(q.id)); D.list.splice(i, 1); } const q = { id: D.n++, d: tidy(d), w: 0, by: cleanText(o.by, 10), msg: cleanText(o.msg, 40) }; D.list.push(q); if (o.join !== false && D.team.length < TEAM) D.team.push(q.id); save(); return q; }
  function drop(id) { D.list = D.list.filter(q => q.id !== id); D.team = D.team.filter(i => i !== id); souls.delete(id); save(); }
  function toggle(id) { if (D.team.includes(id)) D.team = D.team.filter(i => i !== id); else { if (D.team.length >= TEAM) D.team.shift(); D.team.push(id); } save(); return D.team.includes(id); }

  // ── 出陣と解散 ──
  function muster(h) { dismiss(); host = h; D.team.forEach((id, i) => { const q = D.list.find(x => x.id === id), k = new Shiki(scene, q.d, { soul: soulOf(q), size: h.size || .62 }), p = h.home(i, D.team.length); k.ground = h.ground; k.at(p.x, p.y, p.z); k.face = h.face; k.yaw = h.face || 0; k.y = 0; k.play('born', 1.1); live.push({ k, q, i, cd: 5 + i * 3.4, guard: 1 }); }); }
  function dismiss() { for (const a of live) a.k.dispose(); for (const a of scraps) a.k.dispose(); live.length = scraps.length = 0; host = null; if (dirty) { dirty = 0; save(); } }
  function wave() { for (const a of live) a.guard = 1; } // 陣が変わると、守りの力がもどる

  // ── 技 ──
  const P = v3(); function elem(el, B, k = 1) { if (el === 'tri') fx.fire(B, 1.9 * k); else if (el === 'sq') fx.ice(B, 1.7 * k); else if (el === 'bolt') fx.bolt(B.clone().add(v3(rand(-2, 2), 12, 0)), B, '#ffe35a', .14, .3); else if (el === 'spiral') fx.wind(B.clone(), 1.9 * k); else if (el === 'star') fx.meteor(B.clone()); else if (el === 'circle') fx.burst(B, 1.7 * k, '#fff', '#ffc3d6', .5); else fx.burst(B, 1.3 * k, '#fff6e0', '#4a3a70', .4); fx.sparks(B, el ? GLYPHS[el].color : '#5a4a80', 10, 5, 3, { add: 0, size: k }); }
  function strike(a, e, B, el, so) {
    if (e.dead) return; const nat = so.nat, on = el && e.seals.includes(el), near = r => host.foes().filter(x => x !== e && !x.dead && x.pos.distanceTo(B) < r); elem(el, B, ctx.small?.() || 1); audio.bonk(nat === 'tall' ? 2 : 1); ctx.pop?.(pick(BONK[nat]), B, nat === 'tall');
    const n = on || Math.random() < .26 + so.st[0] * .1 ? nat === 'spiky' && Math.random() < .55 ? 2 : 1 : 0, L = [[e, n]]; if (nat === 'tall') for (const x of near(host.reach || 6).slice(0, 4)) L.push([x, x.seals.includes(el) ? 1 : 0]); if (nat === 'bits') for (const x of near((host.reach || 6) * 3).slice(0, 3)) L.push([x, Math.random() < .5 ? 1 : 0]);
    for (const [x, m] of L) { const cut = []; for (let i = 0; i < m && cut.length < x.seals.length; i++) cut.push(i === 0 && x.seals.includes(el) ? el : x.seals.find(s => !cut.includes(s))); const won = host.hit(x, cut.filter(Boolean), nat === 'flat' ? 3 : 1, nat === 'thin' ? 3.2 : 0); if (won) { a.q && (a.q.w++, dirty++); } }
  }
  function go(a, e) { const so = a.k.so; a.k.leap(() => e.dead ? P.copy(e.pos) : P.copy(e.pos).lerp(ctx.eye, e.big ? .12 : .03), clamp(.75 + a.k.root.position.distanceTo(e.pos) * .016, .8, 1.7), B => strike(a, e, B.clone(), so.el, so), a.done); }
  // 描きそこないの線から、小さな子がとび出す
  function scrap(raw2, at) { if (!host || scraps.length >= 3 || raw2.length < 7) return false; const e = nearest(); if (!e) return false; const d = fromStroke(raw2), k = new Shiki(scene, d, { size: (host.size || .62) * .62, tex: 256 }), p = at || host.home(3 + scraps.length, 4); k.ground = host.ground; k.at(p.x, p.y, p.z); k.face = host.face; k.play('born', .55); const a = { k, cd: .7, scrap: true, life: 9 }; a.done = () => { a.life = 0; }; scraps.push(a); return true; }
  const nearest = () => host.foes().filter(e => !e.dead && (e.s === undefined || e.s > .12) && e.seals.length).sort((x, y) => (y.s ?? -y.pos.distanceTo(ctx.eye)) - (x.s ?? -x.pos.distanceTo(ctx.eye)))[0];
  // 灯に届きそうな妖を、まるい子がはねかえす
  function guard(e) { const a = live.find(x => x.k.so.nat === 'round' && x.guard > 0 && !x.k.gone); if (!a) return false; a.guard--; a.k.squish(9); a.k.play('spin', .9); audio.bonk(2); ctx.pop?.('ぼよーん', e.pos, true); ctx.ui.toast(`「${nameOf(a.q)}」が、はねかえした！`); return true; }

  function update(dt, t) {
    if (!host) return; const hide = host.hide?.(), on = host.on() && !hide, boost = host.boost?.() || 1;
    for (const a of live) { const k = a.k, h = host.home(a.i, live.length); k.vis = !hide; if (hide) k.act = null; if (!k.act || k.act.n !== 'leap') { if (Math.hypot(k.p.x - h.x, k.p.z - h.z) > 13) k.at(h.x, h.y, h.z); k.want = host.follow ? h : null; k.near = host.follow ? .7 : .05; if (host.faceOf) k.face = host.faceOf(k); } if (on) { a.cd -= dt * boost; if (a.cd <= 0 && !k.act) { const e = nearest(); if (e) { a.cd = lerp(23, 11, k.so.st[1] / 5) * rand(.8, 1.2) * (k.so.nat === 'tiny' ? .7 : 1); go(a, e); } else a.cd = .5; } } k.update(dt, t); }
    for (let i = scraps.length - 1; i >= 0; i--) { const a = scraps[i]; a.life -= dt; a.cd -= dt; if (a.cd <= 0 && !a.sent) { const e = nearest(); if (e) { a.sent = true; go(a, e); } else a.life = 0; } if (a.life <= 0) { const p = a.k.root.position; fx.sparks(v3(p.x, p.y + .2, p.z), ['#fff6e3', '#ffd98a', '#8f8bff'], 9, 1.6, 3, { add: 0, size: .22, grav: 3 }); a.k.dispose(); scraps.splice(i, 1); } else a.k.update(dt, t); }
  }
  const cheer = () => { for (const a of live) if (!a.k.act) a.k.play('dance', rand(1.6, 2.4)); }, flop = () => { for (const a of live) if (!a.k.act) a.k.play('flop', rand(1.8, 2.6)); };

  // ── らくがきの親分：図鑑の子か、お手本の子が、巨大になってやってくる ──
  function boss(rng = Math.random, guest) { const own = D.list.filter(q => !D.team.includes(q.id)), src = guest || (own.length && rng() < .6 ? own[Math.floor(rng() * own.length)].d : DOODLES[Math.floor(rng() * DOODLES.length)]), k = new Shiki(scene, src, { size: 4.6 }); k.noblob = true; k.u.uDark.value = .55; return { k, name: src.n || k.so.name }; }
  return { D, live, scraps, add, drop, toggle, save, soulOf, nameOf, muster, dismiss, wave, scrap, guard, cheer, flop, boss, update, get on() { return !!host; }, find: id => D.list.find(q => q.id === id), autoEyes };
}
