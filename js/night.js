// 百鬼夜行：一陣ごとに、変なお札を一枚。百の妖を還すまで（そのあとも）つづく夜
//  同じ種（日付）なら、だれが遊んでも、来る妖と出るお札が同じになる
import * as THREE from 'three';
import { ORDER } from './glyph.js';
import { toonMesh } from './toon.js';
import { audio } from './audio.js';
import { v3, TAU, seeded, shuffle, merge, mat, lathe, rand, pick, clamp, smooth, outCubic, outBack } from './util.js';

const base = () => ({ time: 1, size: 1, alive: 0, count: 1, score: 1, any: 0, push: 1, chain: 0, echo: 0, solo: 0, twin: 0, love: 0, daruma: 0, tub: 0, cat: 0, sneeze: 0, thunder: 0, flip: 0, shiki: 1, max: 5, ink: 100, regen: 1, seal: 0, crit: 0 });
export const plain = Object.freeze(base());
// r: 0 並 / 1 珍 / 2 呪（つらいかわりに得点が増える）　m: 重ねられる枚数
export const FUDA = {
  big: { k: '巨', n: 'でっかいお化け', t: '妖がみんな倍の大きさになる。そのぶん、のろい。', r: 1, m: 1, f: M => { M.size *= 1.9; M.time *= 1.4; } },
  bean: { k: '豆', n: '豆つぶの行列', t: '妖が豆つぶになって、数は五割増し。', r: 2, m: 1, s: 1, f: M => { M.size *= .52; M.count *= 1.5; M.alive += 3; M.score += 1; } },
  flip: { k: '逆', n: 'さかさまの夜', t: '空と地面が、ひっくり返る。', r: 2, m: 1, s: 1.5, web: 1, f: M => { M.flip = 1; M.score += 1.5; } },
  daruma: { k: '達', n: 'だるまさんがころんだ', t: '描いているあいだ、妖は止まる。描いていないと、すこし早足。', r: 1, m: 1, f: M => { M.daruma = 1; } },
  twin: { k: '双', n: '分身の筆', t: '三回に一回、紋がふたつ同時に結ばれる。', r: 1, m: 2, f: M => { M.twin += .34; } },
  chain: { k: '爆', n: 'はじける妖', t: '還した妖がはじけて、近くの妖の紋もひとつ解く。', r: 0, m: 2, f: M => { M.chain += 1; } },
  dango: { k: '団', n: 'だんご補給', t: '灯をふたつ取りもどす。おいしい。', r: 0, m: 1e3, now: S => { S.heal(2); } },
  lamp: { k: '灯', n: '予備の提灯', t: '灯の上限がひとつ増えて、ひとつ灯る。', r: 1, m: 2, f: M => { M.max += 1; }, now: S => { S.heal(1); } },
  pot: { k: '墨', n: '大きな墨つぼ', t: '墨がたっぷり、五割増し。', r: 0, m: 2, f: M => { M.ink += 50; } },
  rub: { k: '磨', n: '高速墨すり', t: '墨のもどりが、六割はやくなる。', r: 0, m: 2, f: M => { M.regen += .6; } },
  slip: { k: '滑', n: 'つるつるの夜空', t: '当たった妖が、むこうまで滑っていく。', r: 0, m: 2, f: M => { M.push += 1.7; } },
  fest: { k: '祭', n: '式神まつり', t: '式神と、描きそこないの子の出番が倍になる。', r: 0, m: 2, f: M => { M.shiki += 1; } },
  love: { k: '恋', n: 'ひとめぼれ', t: '三割の妖が、あなたに見とれて立ち止まる。', r: 1, m: 2, f: M => { M.love += .3; } },
  thunder: { k: '雷', n: 'そら耳の雷', t: '九秒ごとに、だれも呼んでいない雷が落ちる。', r: 0, m: 2, f: M => { M.thunder += 1; } },
  sneeze: { k: '嚏', n: 'チヨのくしゃみ', t: 'ときどき、チヨが大くしゃみ。妖がみんな吹きとぶ。', r: 1, m: 1, f: M => { M.sneeze = 1; } },
  tub: { k: '盥', n: '金だらい', t: 'ふたつ以上まとめて還すと、次の妖の頭に金だらいが落ちる。', r: 1, m: 1, f: M => { M.tub = 1; } },
  cat: { k: '猫', n: 'ねこの手', t: 'いそがしくなると、空から大きなねこの手が貸し出される。', r: 1, m: 1, f: M => { M.cat = 1; } },
  solo: { k: '一', n: 'ひと筆入魂', t: '紋ひとつだけで撃つと、溜めたときの強さになる。', r: 0, m: 1, f: M => { M.solo = 2; } },
  echo: { k: '響', n: 'やまびこ', t: '撃った魔法が、すこしおくれて、もう一度ひびく。', r: 1, m: 1, f: M => { M.echo = 1; } },
  any: { k: '丼', n: 'どんぶり勘定', t: '紋がちがっても、三回に一回は当たりにしてくれる。', r: 0, m: 2, f: M => { M.any += .34; } },
  crit: { k: '会', n: '会心のこころえ', t: '輪が閉じる合図を、ゆっくり待ってくれる。', r: 0, m: 2, f: M => { M.crit += .14; } },
  greed: { k: '欲', n: '欲ばりの壺', t: '妖が四割増し。', r: 2, m: 2, s: 1.5, f: M => { M.count *= 1.4; M.alive += 2; M.score += 1.5; } },
  rush: { k: '急', n: 'せっかちな夜', t: '妖が三割はやくなる。', r: 2, m: 2, s: 1, f: M => { M.time *= .76; M.score += 1; } },
  koban: { k: '金', n: '小判ざくざく', t: 'その場で三千点。夜のようすは、なにも変わらない。', r: 0, m: 1e3, w: .5, now: S => { S.pts(3000); } },
  blank: { k: '　', n: 'まっさらなお札', t: 'なにも書いていない。ほんとうに、なにも起こらない。', r: 1, m: 1e3, w: .16 },
  lock: { k: '封', n: '厳重な封', t: '妖の紋が、ひとつずつ増える。', r: 2, m: 1, s: 1.5, f: M => { M.seal = 1; M.score += 1.5; } },
};
export const RAR = ['並', '珍', '呪'];
const D = '〇一二三四五六七八九'; export const kan = n => n < 10 ? D[n] : n < 20 ? '十' + (n % 10 ? D[n % 10] : '') : n < 100 ? D[Math.floor(n / 10)] + '十' + (n % 10 ? D[n % 10] : '') : n < 200 ? '百' + (n % 100 ? kan(n % 100) : '') : String(n);
export const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export const dayName = s => s > 20000000 ? `${Math.floor(s / 100) % 100}月${s % 100}日の夜` : '気ままな夜';
const SUB = ['提灯の列', '足音ふたつ', '笛がきこえる', '風のうわさ', '屋根の上', '化かしあい', '月がわらう', 'まだまだ来る', '夜の底', '百のとなり', '終わらない列', '寝かせてくれない'];
const LINES = ['ねえ、うしろにもう一列いるんだけど……', '行列って、ならんでるほうも大変だよね。', '百まで数えたら、夜が明けるんだって！', 'いまの、だれが呼んだの？', 'お札、変なのしかないね。……変なのにしよ！'];

export function makeNight(ctx, g) { // g: 防衛の中身（game.js）への口
  const { scene, fx, chiyo, ui, stage, mana, sky } = ctx, S = g.S; let N = null, q = [], gap = 0, M = plain;
  const rng = (n, k) => seeded((N.seed * 2654435761 ^ n * 40503 ^ k * 7919) >>> 0), taken = id => N.got.filter(x => x === id).length;
  const heal = n => { S.lives = Math.min(S.max, S.lives + n); stage.state.lives = S.lives; ui.dirty = true; };
  function remod() { M = base(); for (const id of N.got) FUDA[id].f?.(M); S.max = M.max; const f = mana.ink / mana.max; mana.max = M.ink; mana.ink = Math.min(M.ink, Math.max(mana.ink, f * M.ink)); g.mod(M); }
  // 一陣の顔ぶれ
  function plan(n) {
    const r = rng(n, 1), pool = shuffleBy(ORDER, r).slice(0, Math.min(6, n + 2)), L = [], c = Math.min(30, Math.round((4 + n * 1.3) * M.count)), W = [['crane', 5], ['balloon', n > 1 ? 3 : 1], ['fox', n > 1 ? 3 : 0], ['kabuto', n > 2 ? 2.4 : 0], ['shuriken', n > 2 ? 3 : 0]], T = W.reduce((a, b) => a + b[1], 0);
    for (let i = 0; i < c; i++) { let x = r(T), kind = 'crane'; for (const [k, w] of W) if ((x -= w) < 0) { kind = k; break; } const y = r(); L.push({ kind, n: Math.min(n > 15 ? 4 : 3, 1 + (n > 13 && r() < (n - 13) * .12 ? 1 : 0) + (y < Math.min(.62, (n - 1) * .085) ? 1 : 0) + (y < Math.max(0, Math.min(.36, (n - 5) * .06)) ? 1 : 0) + (kind === 'kabuto' ? 1 : 0) + M.seal) }); }
    const boss = n % 5 === 0 ? 'whale' : n % 3 === 0 ? 'boss' : ''; if (boss === 'boss') L.splice(Math.floor(L.length * .6), 0, { kind: 'boss', n: Math.min(5, 3 + Math.floor(n / 6)) }); return { pool, list: L, boss };
  }
  const shuffleBy = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r(i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function begin(o) { N = { seed: o.seed || Math.floor(rand(1, 9e6)), n: 0, got: [], day: !!o.day, foe: o.foe || null, tT: 9, sT: 13, cT: 12, done: false, oni: 0, best: g.rec() }; S.night = N; remod(); next(); }
  function next() {
    N.n++; const n = N.n; N.W = plan(n); q = N.W.list; gap = n === 1 ? 2.6 : 2; N.gap = Math.max(.5, 2.1 - n * .19) / Math.sqrt(M.count); N.cap = Math.min(16, 5 + Math.floor(n * .85) + M.alive); N.dur = Math.max(.36, .8 - n * .048) * .965 ** Math.max(0, n - 10) * M.time * (S.level === 'easy' ? 1.6 : S.level === 'hard' ? .84 : 1);
    S.wave = Math.min(4, n - 1); S.phase = 'play'; S.rush = false; S.heartUsed = false; S.skyTo = .56 + .22 * Math.min(1, S.wishes / 100); audio.level(n < 3 ? 2 : n < 6 ? 3 : 4); ui.wave(`第${kan(n)}陣`, SUB[(n - 1) % SUB.length]); ui.sheet(N.W.pool); ui.dirty = true; ctx.view('play'); ctx.troop?.wave(); chiyo.base = 'smile';
    if (n === 1) g.wait(1.6, () => g.say('百鬼夜行だ！ 百の妖を空へ還すまで、行列はとまらないよ。', 5, 'brave', 'point')); else if (N.W.boss === 'boss') g.wait(1.6, () => g.say(pick(['なんか、大きい影がまざってる……！', '行列のうしろに、らくがきの親分がいる！']), 4, 'wow', 'point')); else if (n % 2) g.wait(1.8, () => g.say(pick(LINES), 4, 'talk'));
    if (N.W.boss === 'whale') g.whale(1 + Math.floor(n / 5));
  }
  function feed(dt) {
    const alive = S.enemies.length; if (N.W.boss === 'whale' && !S.boss?.dead && S.boss) { /* 大鯨のあいだも列はつづく */ }
    if (!q.length) { if (!alive && !S.clearing && !(N.W.boss === 'whale' && !N.whaleDone)) { S.clearing = true; g.wait(1.3, () => { S.clearing = false; clear(); }); } return; }
    if ((gap -= dt) > 0 || alive >= N.cap) { if (!alive && gap > .7) gap = .7; return; }
    if (!S.rush && N.n > 1 && q.length === 7) { S.rush = true; audio.gong(); ui.toast('どっと来る！', 1); }
    const k = q.shift(); if (k.kind === 'boss') { g.oyabun(k.n, N.W.pool); gap = 2.4; return; } const e = g.spawn(k.kind, k.n, N.W.pool); if (Math.random() < M.love) { e.loveAt = rand(.25, .5); } gap = (S.rush ? .42 : 1) * N.gap * rand(.75, 1.25);
  }
  function clear() { // 陣をしのいだ：お札をえらぶ
    N.whaleDone = false; S.phase = 'rest'; heal(N.n % 3 ? 0 : 1); audio.win(); chiyo.mood('happy', 3); chiyo.hop(1.4); ctx.troop?.cheer(); S.score += Math.round(200 * N.n * M.score); ui.dirty = true;
    const r = rng(N.n, 2), ids = Object.keys(FUDA).filter(id => taken(id) < FUDA[id].m && !(FUDA[id].web && ctx.vr())), out = []; while (out.length < 3 && ids.length) { const w = ids.map(id => [5, 3, 2.4][FUDA[id].r] * (FUDA[id].w || 1) * (id === 'dango' && N.n < 3 ? .3 : 1)), T = w.reduce((a, b) => a + b, 0); let x = r(T), i = 0; while (i < w.length - 1 && (x -= w[i]) >= 0) i++; out.push(ids.splice(i, 1)[0]); }
    if (S.wishes >= 100 && !N.done) { N.done = true; S.score += Math.round(5000 * M.score); g.wait(.5, () => dawn(out)); return; } g.wait(1.0, () => offer(out));
  }
  function dawn(out) { audio.level(1); ui.wave('百鬼、還す', '夜明けまで、あと一枚'); ctx.flash(.4); ctx.fete?.(); chiyo.pose('raise', 3); g.say('ひゃく！！ ……ほんとに、ひゃく還しちゃった！', 5, 'wow'); g.wait(6.4, () => offer(out, true)); }
  function offer(out, more) { if (!N) return; audio.fuda(); ctx.pick(out.map(id => ({ id, ...FUDA[id], have: taken(id) })), id => { if (!N) return; N.got.push(id); remod(); FUDA[id].now?.({ heal, pts: n => { S.score += Math.round(n * M.score); } }); if (id === 'blank') g.say(pick(['……ほんとに、なにも起きないね。', 'これ、選ぶひと、いたんだ……']), 4, 'worry'); audio.fuda(); audio.star(); ui.dirty = true; g.wait(.7, next); }, more); }

  // ── お札のいたずら ──
  function tricks(dt) {
    if (S.phase !== 'play') return; const L = S.enemies.filter(e => !e.dead && e.kind !== 'whale');
    if (M.thunder && (N.tT -= dt * M.thunder) < 0) { N.tT = 9; const e = pick(S.enemies.filter(e => !e.dead && e.seals.length)); if (e) { fx.bolt(e.pos.clone().add(v3(rand(-3, 3), 24, 0)), e.pos.clone(), '#ffe35a', .22, .4); audio.hit('bolt'); ctx.shake(.02); g.strike(e, [e.seals[0]], 0); } }
    if (M.sneeze && L.length > 1 && (N.sT -= dt) < 0) { N.sT = 17; g.say('へ……へっ……', 1.1, 'worry'); g.wait(1.15, () => { g.say('へっくち！！', 1.8, 'wow', 'hurt'); audio.achoo(); ctx.shake(.07); chiyo.hop(1.8); ctx.troop?.flop(); fx.wind(v3(0, 6, -16), 9); for (const e of S.enemies) if (!e.dead) { if (e.kind !== 'whale') e.s = Math.max(0, e.s - .24); e.push.add(v3(rand(-5, 5), rand(2, 6), -15)); } }); }
    if (M.cat && (N.cT -= dt) < 0 && (L.length > 3 || L.some(e => e.s > .6))) { N.cT = 15; cat(L.sort((a, b) => b.s - a.s).slice(0, 3)); }
  }
  let paw, tubs; function cat(L) {
    if (!paw) { const w = '#fffaf0', p = '#ff9fb8', B = (x, y, z, sx, sy, sz, c) => ({ geo: new THREE.SphereGeometry(1, 22, 16), color: c, m: mat(x, y, z, 0, 0, 0, sx, sy, sz) }); paw = toonMesh(merge([B(0, 0, 0, 1.25, 1.1, .72, w), { geo: new THREE.CylinderGeometry(.92, 1.0, 9, 24), color: w, m: mat(0, 4.9, -.1) }, B(-.86, -.72, .12, .42, .46, .46, w), B(-.31, -.98, .14, .44, .48, .48, w), B(.31, -.98, .14, .44, .48, .48, w), B(.86, -.72, .12, .42, .46, .46, w), B(0, -.02, .56, .54, .42, .26, p), B(-.84, -.78, .5, .2, .22, .14, p), B(-.3, -1.04, .54, .21, .23, .14, p), B(.3, -1.04, .54, .21, .23, .14, p), B(.84, -.78, .5, .2, .22, .14, p), { geo: new THREE.CylinderGeometry(1.03, 1.03, .5, 24), color: '#e8a54a', m: mat(0, 3.2, -.1) }, { geo: new THREE.CylinderGeometry(1.02, 1.02, .5, 24), color: '#e8a54a', m: mat(0, 4.5, -.1) }]), { real: false, line: .003 }); paw.frustumCulled = false; paw.visible = false; scene.add(paw); }
    audio.meow(); ui.toast('ねこの手、貸します', 1); L.forEach((e, i) => { const at = v3(); let hit = false; fx.run(.62, k => { if (!e.dead) at.copy(e.pos); paw.visible = true; const d = at.distanceTo(ctx.eye), s = clamp(d * .085, .5, 5); paw.scale.setScalar(s); const y = k < .45 ? (1 - outCubic(k / .45)) * 26 : smooth(.6, 1, k) * 28; paw.position.set(at.x, at.y + y + s * .8, at.z + s * .6); paw.rotation.set(-.25, 0, Math.sin(k * 9 + i) * .16); if (k > .43 && !hit) { hit = true; audio.bonk(2); ctx.pop?.('ぺしっ', at, true); ctx.shake(.04); fx.ring(at, s * 3, '#ffc3d6', .5, ctx.eye); if (!e.dead) g.strike(e, [...e.seals], i); } }, () => { paw.visible = false; }, .1 + i * .66); });
  }
  function tub(e) { // 金だらい
    tubs ||= toonMesh(merge([{ geo: lathe([[0, 0], [.92, 0], [1.02, .1], [1.2, .62], [1.3, .66], [1.3, .72], [1.16, .7], [.96, .14], [0, .06]], 34), color: '#f0c24a' }]), { line: .003 }); if (tubs.parent !== scene) scene.add(tubs); tubs.frustumCulled = false; const at = e.pos.clone(), sp = rand(-6, 6); let hit = false;
    fx.run(1.25, k => { if (!e.dead) at.copy(e.pos); const s = clamp(at.distanceTo(ctx.eye) * .06, .5, 3.4) * (e.K.size > 3 ? 1.6 : 1), top = e.K.r * .55; tubs.visible = true; tubs.scale.setScalar(s); if (k < .34) { tubs.position.copy(at); tubs.position.y += top + (1 - (k / .34) ** 2) * 22; tubs.rotation.set(Math.PI, 0, 0); } else { if (!hit) { hit = true; audio.tub(); ctx.pop?.('ガーン', at, true); ctx.shake(.05); fx.sparks(at, ['#ffe48a', '#fff'], 14, 7, 1, { size: s * .8 }); tubs.userData.p = at.clone(); if (!e.dead) g.strike(e, [...e.seals], 1); } const q = (k - .34) / .66; tubs.position.copy(tubs.userData.p); tubs.position.x += sp * q; tubs.position.y += top + Math.sin(q * Math.PI * .8) * 3.4 - q * q * 16; tubs.rotation.set(Math.PI + q * 6, q * 3, q * sp * .6); } }, () => { tubs.visible = false; });
  }
  // 何体かまとめて還したとき
  function combo(kills) { if (M.tub && kills > 1) { const e = S.enemies.filter(e => !e.dead && e.seals.length).sort((a, b) => b.s - a.s)[0]; if (e) g.wait(.35, () => { if (!e.dead) tub(e); }); } }
  function end() { if (!N) return null; const r = { oni: S.wishes, n: N.n, score: S.score, seed: N.seed, day: N.day, got: [...N.got], foe: N.foe, best: N.best }; return r; }
  function stop() { N = null; S.night = null; M = plain; S.max = 5; g.mod(plain); mana.max = 100; if (paw) paw.visible = false; if (tubs) tubs.visible = false; }
  return { begin, feed, tricks, combo, end, stop, clearNow: clear, whaleOver() { N.whaleDone = true; }, get on() { return !!N; }, get N() { return N; }, get M() { return M; }, offer };
}
