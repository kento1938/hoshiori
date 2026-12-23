// ゲームの進行：刻（ウェーブ）、妖の動き、重ねた魔法陣の効き目、チヨのことば
import * as THREE from 'three';
import { G } from './toon.js';
import { GLYPHS, ORDER, iconAtlas, makeCircle, simplify, alignTo, Ribbon } from './glyph.js';
import { makePaper, makeSheets, WISHES, LAST_WISH } from './origami.js';
import { audio } from './audio.js';
import { makeNight, plain } from './night.js';
import { v3, TAU, clamp, lerp, damp, smooth, rand, pick, shuffle, outBack, outCubic } from './util.js';

// ── 重ねの名前 ──
const ix = id => id === 'heart' ? 9 : ORDER.indexOf(id), key = ids => [...ids].sort((a, b) => ix(a) - ix(b)).join('+');
export const SPELLS = {
  tri: '焔', sq: '氷', bolt: '雷', spiral: '風', circle: '月', star: '星',
  'tri+tri': '紅蓮', 'tri+sq': '湯けむり', 'tri+bolt': '爆雷', 'tri+spiral': '火焔旋風', 'tri+circle': '灯籠流し', 'tri+star': '打上花火',
  'sq+sq': '氷牢', 'sq+bolt': '霜雷', 'sq+spiral': '吹雪', 'sq+circle': '氷鏡', 'sq+star': '風花', 'bolt+bolt': '轟雷', 'bolt+spiral': '雷雲', 'bolt+circle': '月雷', 'bolt+star': '稲妻星',
  'spiral+spiral': '大颶風', 'spiral+circle': '花嵐', 'spiral+star': '星渦', 'circle+circle': '望月', 'circle+star': '天の川', 'star+star': '流星群',
  'tri+tri+tri': '大文字', 'sq+sq+sq': '千年氷河', 'bolt+bolt+bolt': '神鳴り', 'spiral+spiral+spiral': '天狗の団扇', 'circle+circle+circle': '竹取の夜', 'star+star+star': '銀河鉄道',
  'tri+spiral+star': '百花繚乱', 'sq+spiral+circle': '雪月花', 'bolt+bolt+spiral': '風神雷神', 'bolt+spiral+spiral': '風神雷神', 'spiral+circle+star': '織姫と彦星', 'tri+circle+star': '夏祭り', 'tri+sq+bolt': '三災', 'sq+bolt+star': '氷点下の雷鳥', heart: '恋',
};
const TAIL = { tri: '炎舞', sq: '氷華', bolt: '雷鳴', spiral: '風巻', circle: '月影', star: '星降' };
export function spellName(ids) {
  if (!ids.length) return ''; if (ids.includes('heart')) return ids.length > 1 ? '恋・' + spellName(ids.filter(i => i !== 'heart')).slice(0, 5) : '恋'; const k = key(ids); if (SPELLS[k]) return SPELLS[k];
  const s = k.split('+'); return SPELLS[s[0] + '+' + s[1]] + '・' + TAIL[s[2]];
}

const KIND = { crane: { size: 1.55, r: 1.6, time: 25 }, balloon: { size: 1.25, r: 1.4, time: 31 }, fox: { size: 1.45, r: 1.5, time: 23 }, kabuto: { size: 1.45, r: 1.7, time: 34 }, shuriken: { size: 1.05, r: 1.1, time: 14 }, boss: { size: 4.6, r: 3.1, time: 40 }, whale: { size: 3.1, r: 12, time: 1 } };
const WAVES = [
  { name: '一の刻', sub: '夕星', t: 0, pool: ['tri', 'sq'], list: 'crane crane crane crane crane crane', say: '忘れられた願いが、折り紙になって帰ってくる。……ほどいて、空へ還してあげよう。' },
  { name: '二の刻', sub: '宵闇', t: .2, pool: ['tri', 'sq', 'bolt'], fresh: 'bolt', list: 'crane balloon crane crane balloon crane crane balloon', say: 'いなずまは雷の紋。近くの子にもつながるよ。' },
  { name: '三の刻', sub: '狐火', t: .36, pool: ['tri', 'sq', 'bolt', 'spiral'], fresh: 'spiral', list: 'fox crane fox kabuto* balloon fox crane kabuto*', say: '鳥居の上から狐が来る！ うずまきは風。まわりの子を吸い寄せるの。' },
  { name: '四の刻', sub: '月待ち', t: .52, pool: ['sq', 'bolt', 'spiral', 'circle', 'tri'], fresh: 'circle', list: 'shuriken crane kabuto* shuriken fox balloon* shuriken kabuto* crane shuriken', say: '丸は月の紋。願い灯をまもる結界になるよ。' },
  { name: '五の刻', sub: '星合い', t: .68, pool: [...ORDER], fresh: 'star', list: 'crane* fox shuriken kabuto* balloon* crane fox* shuriken kabuto** crane shuriken balloon*', say: '星の紋は流星を呼ぶ。……この空に星を戻せるのは、あなただけ。' },
];
const LEVELS = { easy: { slow: 1.35, alive: 3, gap: 4, rush: 0 }, normal: { slow: .75, alive: 6, gap: 2.2, rush: 3 }, hard: { slow: .56, alive: 9, gap: 1.45, rush: 4 } }; // rush: 刻の終わりに押し寄せる「大群」

export function makeGame(ctx) {
  const { scene, stage, chiyo, fx, sky, ui, mana } = ctx, lamp = stage.lamp;
  let MOD = plain; const pts = n => { S.score += Math.round(n * MOD.score); };
  const S = { phase: 'title', wave: 0, max: 5, night: null, level: 'normal', enemies: [], stack: [], lives: 5, wishes: 0, score: 0, casts: 0, multi: 0, best: 0, tut: 0, log: [], t: 0, sky: 0, skyTo: 0, star: 0, slow: 1, heartUsed: false, snipe: null, snipeT: 9, only: null, boss: null, found: new Set() };
  try { S.found = new Set(JSON.parse(localStorage.getItem('hoshiori.book') || '[]')); } catch { }
  const later = []; const wait = (sec, fn) => later.push({ t: sec, fn }); let wishes = shuffle(WISHES);
  const sheets = makeSheets(scene, 7);

  // ── 頭上の紋と照準（1回の描画でまとめて出す） ──
  const mq = new THREE.PlaneGeometry(1, 1), mg = new THREE.InstancedBufferGeometry(); mg.index = mq.index; mg.setAttribute('position', mq.attributes.position); mg.setAttribute('uv', mq.attributes.uv);
  const MN = 80, mp = new THREE.InstancedBufferAttribute(new Float32Array(MN * 4), 4), mm = new THREE.InstancedBufferAttribute(new Float32Array(MN * 4), 4), mc = new THREE.InstancedBufferAttribute(new Float32Array(MN * 4), 4); mg.setAttribute('aP', mp); mg.setAttribute('aM', mm); mg.setAttribute('aC', mc);
  const marks = new THREE.Mesh(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { map: { value: iconAtlas() } }, vertexShader: 'attribute vec4 aP, aM, aC; varying vec2 vUv; varying vec4 vC; void main(){ vC = aC; vUv = (uv * .98 + .01 + vec2(mod(aM.x, 4.), 1. - floor(aM.x / 4.))) * vec2(.25, .5); vec4 mv = viewMatrix * vec4(aP.xyz, 1.); float c = cos(aM.w), s = sin(aM.w); mv.xy += mat2(c, s, -s, c) * position.xy * aP.w + aM.yz; gl_Position = projectionMatrix * mv; }', fragmentShader: 'varying vec2 vUv; varying vec4 vC; uniform sampler2D map; void main(){ vec4 t = texture2D(map, vUv); if (t.a < .01) discard; gl_FragColor = vec4(t.rgb * vC.rgb, t.a * vC.a); }' }));
  marks.frustumCulled = false; marks.renderOrder = 16; scene.add(marks);
  const gid = Object.keys(GLYPHS), col = new THREE.Color();

  const say = (text, sec = 4.5, mood = 'talk', pose) => { ui.say(text, sec); chiyo.mood(mood, Math.min(sec, 2.6)); if (pose) chiyo.pose(pose, 1.6); };

  // ── 妖 ──
  function paint(e) { const g = GLYPHS[e.seals[0] || e.last || 'circle']; e.u.uA.value.set(g.paper[0]); e.u.uB.value.set(g.paper[1]); e.u.uId.value = g.pat; }
  const foxPath = new THREE.CatmullRomCurve3([...stage.toriiTops.slice(0, 5)].reverse().concat([v3(-1, 1.6, -7.5), lamp.clone()]));
  function spawn(kind, n = 1, pool, from) {
    const K0 = KIND[kind], K = MOD.size !== 1 && kind !== 'whale' ? { ...K0, size: K0.size * MOD.size, r: K0.r * MOD.size } : K0, { mesh, u } = kind === 'boss' ? bossBody() : makePaper(kind), wide = ctx.vr() ? 40 : clamp(ctx.halfFov() * .74, 9, 32), az = rand(-wide, wide) * Math.PI / 180, d = rand(56, 70);
    const e = { kind, K, mesh, u, seals: shuffle(pool).slice(0, n), s: 0, p0: from || v3(Math.sin(az) * d, kind === 'kabuto' ? rand(3, 7) : kind === 'boss' ? 3 : rand(5, 15), -Math.cos(az) * d), ph: rand(TAU), pos: v3(), ice: 0, charm: 0, hit: 0, push: v3(), dead: false, dur: K.time * (S.night ? S.night.dur : LEVELS[S.level].slow * (1 - S.wave * .035)) * (from ? .8 : 1), born: 0, fall: 0 };
    e.full = [...e.seals]; paint(e); mesh.scale.setScalar(K.size); scene.add(mesh); S.enemies.push(e); if (kind === 'boss') { e.k = u.k; e.name = u.name; e.big = true; e.p0.set(rand(-9, 9), 1, -62); } place(e, 0); return e;
  }
  // らくがきの親分：図鑑か、お手本の絵が、五倍の大きさで来る
  function bossBody() { const { k, name } = ctx.troop.boss(Math.random, S.night?.foe?.d && !S.night.foeSeen ? (S.night.foeSeen = true, S.night.foe.d) : null), V = v => ({ value: v }); return { mesh: k.root, u: { k, name, uA: V(new THREE.Color()), uB: V(new THREE.Color()), uId: V(0), uHit: V(0), uIce: V(0), uCharm: V(0), uMove: V(1) } }; }
  const Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), UP = v3(0, 1, 0), tmp = v3(), look = v3();
  function place(e, dt) {
    const s = clamp(e.s, 0, 1), was = tmp.copy(e.pos), t = S.t + e.ph, far = 1 - s;
    if (e.k) { const hop = Math.abs(Math.sin(S.t * 2.1)), k = e.k; e.pos.lerpVectors(e.p0, lamp, s); e.pos.x += Math.sin(t * .5) * 4 * Math.min(1, far * 2); e.pos.y = lerp(-1.2, 1.6, s) + hop * 2.6 * Math.min(1, far * 3 + .25) + e.K.r * .6; e.pos.add(e.push); e.push.multiplyScalar(Math.exp(-2.2 * dt)); k.p.copy(e.pos); k.gy = e.pos.y - e.K.r * .85; k.sc = e.K.size * lerp(1, .62, smooth(.55, 1, s)); k.face = Math.atan2(ctx.eye.x - e.pos.x, ctx.eye.z - e.pos.z) + Math.sin(t) * .2; k.u.uHit.value = Math.max(k.u.uHit.value, e.hit * .8); if (hop < .1 && !e.land) { e.land = true; k.squish(3.4); if (dt) { audio.bonk(2.4); ctx.shake(.006 + s * .01); } } else if (hop > .3) e.land = false; k.update(dt, S.t); return; }
    if (e.kind === 'fox') { foxPath.getPoint(s, e.pos); const hop = Math.abs(Math.sin(s * Math.PI * 7)); e.pos.y += hop * 3.2 * Math.min(1, far * 4); }
    else { const k = e.kind === 'shuriken' ? s ** 1.25 : s; e.pos.lerpVectors(e.p0, lamp, k); const w = Math.min(1, far * 2.2); if (e.kind === 'crane') { e.pos.x += Math.sin(t * .8) * 3 * w; e.pos.y += Math.sin(t * 1.3) * 1.3 * w; } else if (e.kind === 'balloon') { e.pos.x += Math.sin(t * .5) * 2.2 * w; e.pos.y += Math.sin(t * 1.05) * 2 * w; } else if (e.kind === 'kabuto') e.pos.y += Math.sin(t * .9) * .8 * w; else e.pos.x += Math.sin(t * 2) * 1.2 * w; }
    e.pos.add(e.push); e.push.multiplyScalar(Math.exp(-2.2 * dt)); e.mesh.position.copy(e.pos); e.mesh.scale.setScalar(e.K.size * (1 + Math.max(0, e.pos.distanceTo(ctx.eye) - 8) * .02) * Math.min(1, .2 + e.born * 2));
    if (e.kind === 'shuriken') { e.mesh.lookAt(ctx.eye); } else { if (e.kind === 'fox') look.copy(e.pos).sub(was).normalize().multiplyScalar(5).add(e.pos); else look.copy(lamp).lerp(ctx.eye, .4); M4.lookAt(look, e.pos, UP); Q.setFromRotationMatrix(M4); if (e.kind !== 'fox') { Q.setFromAxisAngle(UP, Math.atan2(look.x - e.pos.x, look.z - e.pos.z) + Math.sin(t * .7) * (e.kind === 'balloon' ? .8 : .22)); } e.mesh.quaternion.slerp(Q, dt ? 1 - Math.exp(-6 * dt) : 1); }
    if (e.kind === 'crane') e.mesh.rotateZ(Math.cos(t * .8) * .16);
  }
  const dying = new Set(); // ほどけるのを待っている妖。予定を取り消すときも、必ず舞台から下ろす
  function remove(e) { dying.delete(e); if (e.k) e.k.dispose(); else { scene.remove(e.mesh); e.mesh.material.dispose(); } e.dead = true; }

  // ほどける → 願いを読む → 星になって空へ
  function unfold(e, order = 0) {
    mana.gain(9); mana.shine(5 + order * 2); if (MOD.chain && order < 7) { const c = e.pos.clone(), R = 7 + MOD.chain * 4; wait(.16, () => { fx.burst(c, R * .34, '#ffe9a0', '#ff8aa5', .5); for (const o of S.enemies.filter(o => !o.dead && o.kind !== 'whale' && o.pos.distanceTo(c) < R).slice(0, 1 + MOD.chain)) strike(o, [o.seals[0]], order + 1); }); }
    if (e.k) { ctx.flash(.25); audio.win(); fx.burst(e.pos.clone(), 5, '#fff6e3', '#ff8aa5', .7); ctx.pop?.('まいったー', e.pos, true); pts(900); }
    e.dead = true; dying.add(e); const g = GLYPHS[e.last || e.seals[0] || 'circle'], at = e.pos.clone(), d = at.distanceTo(ctx.eye); S.wishes++; pts(100 * (order + 1)); ui.dirty = true;
    const [text, who] = wishes.pop() || (wishes = shuffle(WISHES), wishes.pop()); S.log.push([text.replaceAll('／', ''), who]);
    wait(order * .09, () => { audio.unfold(order); fx.sparks(at, [g.color, g.paper[0], g.paper[1]], 12, 5, 3, { add: 0, size: d * .035 }); fx.sparks(at, g.color, 10, 6, 1, { size: d * .04 }); fx.ring(at, e.K.r * 2.4, g.color, .5, ctx.eye); remove(e); });
    const sh = sheets.find(q => q.free); const rise = () => { const dir = fx.nextDir(), from = sh ? sh.mesh.position.clone() : at; fx.trail(from, dir.clone().multiplyScalar(150), '#ffe9a0', .9, v3(0, 14, 0), () => { fx.wishStar(dir.multiplyScalar(fx.R0)); audio.star(); }, .14); };
    if (!sh) { wait(.4, rise); return; }
    sh.free = false; sh.write(text, who); sh.u.uA.value.set(g.paper[0]); sh.u.uB.value.set(g.paper[1]); sh.u.uId.value = g.pat; const size = clamp(d * .2, 1.1, 7.5), spin = pick([-1, 1]), drift = v3(rand(-1, 1), 0, 0).multiplyScalar(size * .5);
    fx.run(3.1, k => { const o = smooth(0, .17, k); sh.mesh.visible = true; sh.u.uFold.value = 1 - outCubic(o); sh.u.uBurn.value = smooth(.84, 1, k); sh.mesh.position.copy(at).addScaledVector(drift, o); sh.mesh.position.y += size * .5 * o + k * size * .35; sh.mesh.scale.setScalar(size * (.25 + .75 * outBack(o))); sh.mesh.lookAt(ctx.eye); sh.mesh.rotateY((1 - o) * 5 * spin); sh.mesh.rotateZ(Math.sin(k * 7) * .05); }, () => { rise(); sh.mesh.visible = false; sh.u.uBurn.value = 0; sh.free = true; }, order * .09);
  }

  function strike(e, ids, order, wild = 0) {
    const cut = e.seals.filter(x => ids.includes(x)); if (!cut.length && e.seals.length && MOD.any && Math.random() < MOD.any) cut.push(e.seals[0]); if (cut.length || wild > 1) for (const x of e.seals) if (wild > 0 && !cut.includes(x)) { cut.push(x); wild--; } if (S.snipe?.e === e) counter(); const pan = clamp(e.pos.x / 20, -1, 1); e.hit = 1;
    if (!cut.length) { if (e.kind !== 'whale') { e.s = Math.max(0, e.s - .07 * MOD.push); e.push.add(e.pos.clone().sub(ctx.eye).setY(.5).normalize().multiplyScalar(3 * MOD.push)); } return 0; }
    e.last = cut[0]; e.seals = e.seals.filter(x => !cut.includes(x)); pts(50 * cut.length); e.pulse = 1;
    for (const c of cut) fx.sparks(e.pos, GLYPHS[c].color, 14, 7, 1, { size: e.pos.distanceTo(ctx.eye) * .035 });
    if (e.seals.length) { if (e.kind !== 'whale') { paint(e); e.s = Math.max(0, e.s - .05 * MOD.push); } return 0; }
    if (e.kind === 'whale') { bossLayer(e); return 0; } unfold(e, order); return 1;
  }

  // ── 紋を結ぶ ──
  function addGlyph(r, raw2, raw3) { // 認識できた線を受け取る
    const id = r.id, gl = GLYPHS[id]; if (!mana.spend()) { fx.sparks(raw3[24] || raw3[0], '#4a3a78', 10, .8, 2, { size: .03, add: 0 }); return; } if (S.stack.length >= 3) { const o = S.stack.shift(); scene.remove(o.c.mesh); }
    const c = makeCircle(id); c.mesh.scale.setScalar(.001); scene.add(c.mesh); const { raw, ideal } = alignTo(raw2, id);
    const item = { id, c, q: r.quality, raw: raw2, t: 0, ink: null }; S.stack.push(item);
    // 描いた線が、お手本の形へ吸い付いて魔法陣の芯になる
    const ink = new Ribbon(scene, 48, gl.color, { width: ctx.vr() ? .006 : .011 }), P0 = raw3, pts = P0.map(p => p.clone()), aim = v3(); item.ink = ink;
    fx.run(.5, k => { const o = outCubic(clamp(k * 1.5)); c.mesh.updateMatrixWorld(); for (let i = 0; i < 48; i++) { const [x, y] = ideal[i]; aim.set(-x * .44, -y * .44, 0).applyMatrix4(c.mesh.matrixWorld); pts[i].lerpVectors(P0[Math.min(P0.length - 1, Math.round(i / 47 * (P0.length - 1)))], aim, o); } ink.set(pts, t => .8 + .4 * Math.sin(t * Math.PI)); ink.u.uA.value = 1 - smooth(.6, 1, k); }, () => { scene.remove(ink.mesh); ink.g.dispose(); });
    c.u.uGold.value = r.quality > .72 ? 1 : 0; audio.knot(S.stack.length - 1, r.quality); chiyo.pose('cast', .7);
    const mid = raw3[24] || raw3[0]; for (let i = 0; i < 14; i++) fx.P.emit(pick(raw3), v3(rand(-.4, .4), rand(-.2, .6), rand(-.4, .4)), { color: gl.color, size: rand(.02, .06), life: rand(.4, .9), frame: 1, spin: 2 });
    ui.knot(id, r.quality); ui.dirty = true;
    if (MOD.twin && !r.twin && S.stack.length < 3 && Math.random() < MOD.twin) { const p3 = raw3.map(p => p.clone()); wait(.22, () => { if (S.stack.length && S.stack.length < 3) { mana.gain(mana.d.cost); addGlyph({ ...r, twin: true }, raw2, p3); ui.toast('分身！'); } }); }
    if (id === 'heart') { say('えっ……！？ い、いま、なにを描いたの！？', 3.5, 'wow', 'hurt'); chiyo.hop(1); }
    else if (S.tut === 1) { if (id === 'tri') { S.tut = 2; ctx.guide(null); say(ctx.vr() ? 'きれい！ こんどは鶴に手を向けて、短くトリガー！' : 'きれい！ こんどは鶴をねらって、' + ctx.verb() + '！', 9, 'happy', 'point'); } else say('おしい！ 三角 △ を、一筆でつないでみて。', 5, 'smile'); }
    else if (S.tut === 3 && S.stack.length === 2) { S.tut = 4; say('そう、その重なり！ 兜をねらって撃って！', 5, 'happy', 'point'); }
  }
  function fizzle(raw2) { if (raw2 && S.tut !== 1 && ['play', 'boss'].includes(S.phase) && !mana.dry && ctx.troop?.scrap(raw2)) { mana.spend(.45); audio.boing(1.5); if ((S.scrap = (S.scrap || 0) + 1) < 4) ui.toast('描きそこないが、生きものになった！'); return; } audio.fizzle(); if (S.tut === 1) say('だいじょうぶ、ゆっくり。△ を一筆でつないでね。', 5, 'smile'); else ui.toast('紋が結べませんでした'); }

  // ── 狙う・撃つ ──
  function target(o, dir) {
    let best = null, bs = 9; for (const e of S.enemies) { if (e.dead || e.s < 0) continue; const to = tmp.copy(e.pos).sub(o), d = to.length(), a = Math.acos(clamp(to.dot(dir) / d, -1, 1)) - Math.atan(e.K.r / d) * .8, m = e.seals.some(x => S.stack.some(q => q.id === x)); const sc = a - (m ? .05 : 0); if (a < (ctx.vr() ? .3 : .24) && sc < bs) { bs = sc; best = e; } } return best;
  }
  function autoTarget() { const l = S.enemies.filter(e => !e.dead); l.sort((a, b) => (b.seals.some(x => S.stack.some(q => q.id === x)) - a.seals.some(x => S.stack.some(q => q.id === x))) || b.s - a.s); return l[0]; }
  function cast(o, dir, forced, ch = { lv: 0, crit: false }) {
    if (!S.stack.length) { if (S.phase === 'play') ui.toast('先に、空に紋を描こう'); return; }
    if (S.phase !== 'play' && S.phase !== 'boss') return;
    const st = S.stack, ids = st.map(q => q.id), n = ids.length, q = st.reduce((a, b) => a + b.q, 0) / n, e = forced || target(o, dir), P = e ? e.pos.clone() : o.clone().addScaledVector(dir, 34), cols = ids.map(i => GLYPHS[i].color), name = spellName(ids);
    S.stack = []; S.casts++; ui.dirty = true; const from = st[0].c.mesh.position.clone();
    st.forEach((it, i) => { it.gone = true; it.c.mesh.lookAt(P); const s0 = it.c.mesh.scale.x; fx.run(.55, k => { it.c.u.uBurst.value = outCubic(k); it.c.mesh.scale.setScalar(s0 * (1 + .3 * k)); }, () => { scene.remove(it.c.mesh); it.c.mesh.material.dispose(); }, i * .035); });
    const pw = Math.max(ch.lv + (ch.crit ? 1 : 0), n === 1 ? MOD.solo : 0); fx.beam(from, P, cols, ((ctx.vr() ? .035 : .06) + n * .03) * (1 + pw * .55)); audio.fire(Math.min(3, n + ch.lv)); if (ch.lv) { mana.shine(ch.lv * 2 + (ch.crit ? 8 : 0)); if (ch.crit) { mana.gain(12); wait(.12, () => ui.toast('会心！', 1)); } } chiyo.pose('cast', 1); chiyo.mood('brave', n > 2 ? 1.6 : 1.2);
    const fresh = found(ids);
    ui.spell(name, ids, fresh && n > 1); ctx.impact(n === 3 || pw > 2 ? 3 : Math.max(n, Math.min(2, pw)), [cols[0], cols[1] || cols[0], cols[2] || cols[0]]); if (n === 3 || pw > 2) S.slow = .22; if (pw > 1) ctx.shake(.015 * pw);
    const main = st[n - 1], pts = main.raw, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), w = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2, cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    let line = simplify(pts, w * (main.id === 'circle' || main.id === 'spiral' || main.id === 'heart' ? .13 : .22)); if (line.length > 18) line = simplify(pts, w * .22); fx.run(.01, () => { }, () => { fx.constellation(line.map(([x, y]) => [(x - cx) / w, (y - cy) / w]), cols, name); S.star = Math.min(1, S.star + .035); }, .5);
    wait(.15, () => blast(ids, P, q, e, pw)); if (MOD.echo) wait(1.0, () => { if (S.phase !== 'play' && S.phase !== 'boss') return; const x = e && !e.dead ? e : target(ctx.aim.o, ctx.aim.d) || autoTarget(), Q0 = x ? x.pos.clone() : P.clone(); fx.beam(from, Q0, cols.map(() => '#cfd6ff'), .07); audio.fire(1); blast(ids, Q0, q, x || null, Math.max(0, pw - 1)); }); if (S.tut === 2) S.tut = 2.5; if (S.tut === 4) S.tut = 5;
  }
  function blast(ids, P, q, main, pw = 0) {
    const n = ids.length, has = id => ids.filter(x => x === id).length; if (main && !main.dead) P.copy(main.pos);
    const R = (3 + n * 1.2) * (1 + q * .3) * (has('tri') ? 1.35 : 1) * (1 + pw * .24), wild = Math.max(0, pw - 1), alive = S.enemies.filter(e => !e.dead), hit = new Set(), D = e => e.pos.distanceTo(P) - e.K.r * .7, pan = clamp(P.x / 20, -1, 1);
    for (const e of alive) if (e === main || D(e) < R) hit.add(e);
    if (has('spiral')) { fx.wind(P.clone(), R * .8); for (const e of alive) if (e.kind !== 'whale' && D(e) < R * 2.4) { hit.add(e); e.push.add(P.clone().sub(e.pos).multiplyScalar(.7)); } }
    if (has('bolt')) { let a = main || null, from = P.clone(), left = has('bolt') * 2 + 1; fx.bolt(P.clone().add(v3(rand(-3, 3), 22, -2)), P, '#ffe35a', .2, .36); const seen = new Set([a]); while (left-- > 0) { const nx = alive.filter(e => !seen.has(e) && e.pos.distanceTo(from) < 30).sort((x, y) => x.pos.distanceTo(from) - y.pos.distanceTo(from))[0]; if (!nx) break; seen.add(nx); hit.add(nx); fx.bolt(from, nx.pos.clone(), '#ffd21f', .13, .36, .04); fx.sparks(nx.pos, '#ffe35a', 8, 6); from = nx.pos.clone(); } }
    if (has('star')) { const others = alive.filter(e => !hit.has(e)).sort((a, b) => b.s - a.s).slice(0, has('star') * 2); fx.meteor(P.clone()); for (let i = 0; i < has('star') * 2; i++) { const e = others[i]; if (e) fx.meteor(e.pos.clone(), '#a9a4ff', .1 + i * .1, () => { if (!e.dead) strike(e, ids, i, wild); }); else fx.meteor(P.clone().add(v3(rand(-R, R), rand(-R, R) * .5, rand(-3, 3))), '#a9a4ff', .08 + i * .09); } }
    if (has('tri')) { fx.fire(P, R * .85); if (has('tri') > 1) fx.fire(P.clone().add(v3(rand(-3, 3), 2, 0)), R * .7, .12); }
    if (has('sq')) { fx.ice(P, R * .62); for (const e of hit) e.ice = 3.5; }
    if (has('circle')) { fx.setShield(8 + has('circle') * 5); fx.ring(lamp, 3.2, '#fff2d0', .7); fx.burst(P, R * .6, '#fff', '#c9d2ff', .5); }
    if (has('heart')) { for (const e of alive) { e.charm = 5; for (let i = 0; i < 5; i++) fx.P.emit(e.pos.clone().add(v3(rand(-1, 1), rand(-1, 1), 0)), v3(0, rand(.6, 1.6), 0), { color: '#ff7fb5', frame: 8, size: rand(.4, .9), life: 1.6, rot: Math.PI + rand(-.3, .3), add: .2 }); } if (!S.heartUsed && S.lives < S.max) { S.heartUsed = true; S.lives++; stage.state.lives = S.lives; say('……ありがと。灯が、あったかくなった。', 3.5, 'happy'); } }
    if (ids.every(i => i === 'bolt' || i === 'heart')) fx.burst(P, R * .45, '#fff6b0', GLYPHS[ids[0]].color, .4);
    fx.ring(P, R * 1.25, GLYPHS[ids[n - 1]].color, .6, ctx.eye); [...new Set(ids)].forEach((id, i) => wait(i * .05, () => audio.hit(id, pan))); ctx.shake(.012 + n * .012);
    let kills = 0; [...hit].sort((a, b) => D(a) - D(b)).forEach(e => { if (!e.dead) kills += strike(e, ids, kills, wild); }); if (pw > 1) { fx.ring(P, R * 1.7, '#fff6d0', .7, ctx.eye); fx.burst(P, R * .8, '#fff', GLYPHS[ids[0]].color, .5); }
    S.best = Math.max(S.best, kills); if (S.night) night.combo(kills); if (kills > 1) { S.multi++; ui.toast(['', '', '二つ還し', '三つ還し', '四つ還し'][kills] || kills + '還し', 1); pts(kills * 80); }
    if (kills) { wait(n > 2 ? .85 : 0, () => chiyo.mood('happy', 1.4)); if (kills > 1) { chiyo.pose('cheer', 1.4); chiyo.hop(1); } }
    else if (hit.size && !wild && S.phase === 'play' && ![...hit].some(e => e.pulse)) ui.toast('頭上の紋と、同じ紋を');
    ui.dirty = true;
  }

  function damage(e) {
    if (e.kind !== 'boss' && !fx.shield && ctx.troop?.guard(e)) { e.s = .45; e.push.set(0, 5, -12); return; }
    fx.sparks(lamp, ['#8fdcff', '#fff'], 22, 5, 0); fx.ring(lamp, 3, '#ff6a5a', .6);
    if (fx.shield) { fx.hitShield(); audio.block(); e.s = .35; e.push.set(0, 3, -6); ui.toast('月の結界がまもった'); return; }
    if (mana.on) { mana.cancel(); shatter('陣が砕けた'); }
    S.lives--; stage.state.lives = S.lives; ui.dirty = true; audio.hurt(); ctx.hurt(); chiyo.mood('sad', 2); chiyo.pose('hurt', 1.4); if (e.k) { e.s = .3; e.push.set(0, 4, -14); ctx.pop?.('ずしーん', lamp, true); } else remove(e); ctx.troop?.flop(); fx.burst(e.pos.clone(), 1.6, '#fff', '#8f8bff', .5);
    for (const o of S.enemies) if (!o.dead && o.kind !== 'whale') o.s = Math.max(0, o.s - .16);
    if (S.lives <= 0) return lose(); if (S.lives === 2) say('灯が弱ってる……！ 丸い月の紋で、まもれるよ。', 4, 'worry');
  }

  // ── 狙い撃ち：妖が墨の矢で陣を狙う。放たれる前に、その妖へ当てれば返せる ──
  function shatter(msg) { for (const it of S.stack) { fx.sparks(it.c.mesh.position, GLYPHS[it.id].color, 16, 2.4, 3, { size: .05 }); } clearStack(); audio.fizzle(); if (msg) ui.toast(msg); }
  function counter() { const q = S.snipe; if (!q) return; S.snipe = null; q.r.clear(); scene.remove(q.r.mesh); mana.gain(24); mana.shine(8); audio.block(); ui.toast('見切った！', 1); }
  const dropSnipe = () => { if (S.snipe) { S.snipe.r.clear(); scene.remove(S.snipe.r.mesh); S.snipe = null; } };
  function snipe(dt) {
    const L = S.level, q = S.snipe; if (q) { if (q.e.dead) { q.r.clear(); scene.remove(q.r.mesh); S.snipe = null; return; } q.t += dt; const k = q.t / q.dur, A = ctx.aim.c, to = tmp.copy(A).addScaledVector(ctx.aim.a, 1.3); q.r.set([q.e.pos, to.clone().lerp(q.e.pos, .5), to.clone()], () => .5 + k * 1.4 + (k > .75 ? Math.sin(S.t * 60) * .5 : 0)); q.r.u.uA.value = .35 + k * .6; q.e.hit = Math.max(q.e.hit || 0, k > .7 ? .5 : .15);
      if (k >= 1) { S.snipe = null; q.r.clear(); scene.remove(q.r.mesh); fx.beam(q.e.pos.clone(), to.clone(), ['#5a3a9a', '#241447'], .09); if (fx.shield) { fx.hitShield(); audio.block(); ui.toast('月の結界がまもった'); return; } mana.cancel(); mana.ink = Math.max(0, mana.ink - 26); if (mana.ink < mana.d.cost) mana.dry = true; ctx.hurt(); ctx.shake(.05); audio.hit('bolt'); shatter(S.stack.length ? '墨の矢が、陣を砕いた' : '墨をこぼされた'); chiyo.mood('worry', 1.6); } return; }
    if (L === 'easy' || S.wave < 2 || S.phase === 'rest') return; if ((S.snipeT -= dt) > 0) return; const e = pick(S.enemies.filter(e => !e.dead && e.kind !== 'whale' && e.kind !== 'shuriken' && e.s > .12 && e.s < .7)); if (!e) { S.snipeT = 1.5; return; }
    S.snipeT = (L === 'hard' ? 9 : 14) * rand(.8, 1.3); S.snipe = { e, t: 0, dur: L === 'hard' ? 3 : 4, r: new Ribbon(scene, 24, '#ff4a6a', { width: .035, core: 1 }) }; audio.gong(); if (!S.sniped) { S.sniped = true; say('赤い糸は、墨の矢のしるし！ 撃たれるまえに、その子へ当てて！', 5, 'worry', 'point'); }
  }
  // ── 奥義 ──
  function ougi() {
    if (mana.light < 100 || !['play', 'boss'].includes(S.phase)) return false; mana.light = 0; mana.gain(100); S.slow = .14; const cols = ['#ffe9a0', '#fff', '#8f8bff']; ui.spell('千羽還し', ['star'], false); ctx.impact(3, cols); ctx.flash(.6); audio.fire(3); audio.win(); audio.star(); chiyo.pose('raise', 2); chiyo.mood('brave', 2);
    const L = S.enemies.filter(e => !e.dead); for (let i = 0; i < 46; i++) { const a = rand(TAU), d = v3(Math.cos(a) * rand(14, 46), rand(4, 30), -rand(20, 62)); fx.run(.01, () => { }, () => fx.trail(lamp, d, pick(['#ffe9a0', '#fff', '#c9c4ff', '#ffc3d6']), .8, v3(rand(-3, 3), rand(5, 12), 0), () => fx.sparks(d, '#ffe9a0', 4, 4, 1, { size: 1.1 }), .13), i * .014); }
    L.forEach((e, i) => wait(.45 + i * .07, () => { if (e.dead) return; fx.meteor(e.pos.clone(), '#ffe9a0', 0, () => { if (e.dead) return; ctx.shake(.03); if (e.kind === 'whale') { if (S.phase === 'boss' && e.seals.length) strike(e, [e.seals[0], e.seals[1]].filter(Boolean), 0); } else if (e.kind === 'boss') strike(e, e.seals.slice(0, 2), i); else strike(e, ORDER, i); }); })); ui.dirty = true; return true;
  }

  // ── 進行 ──
  let queue = [], gap = 0;
  function begin(level, wave = 0, nt) {
    if (night.on) night.stop(); S.level = level; mana.depth(level); mana.reset(wave > 0); dropSnipe(); S.snipeT = 9; for (const e of S.enemies) if (!e.dead) remove(e); S.enemies.length = 0; clearLater(); S.clearing = false; clearStack(); S.lives = 5; stage.state.lives = 5; S.boss = null; ctx.troop?.muster(troopHost);
    if (!wave) { fx.clearSky(); Object.assign(S, { wishes: 0, score: 0, casts: 0, multi: 0, best: 0, log: [], star: 0 }); wishes = shuffle(WISHES); }
    ui.show('hud'); fx.conMat.uVis.value = 1; if (nt) { S.tut = 9; S.sky = S.skyTo = .56; sky.setTime(.56); night.begin(nt); return; } wave >= WAVES.length ? startBoss() : startWave(wave);
  }
  function clearStack() { for (const it of S.stack) scene.remove(it.c.mesh); S.stack = []; ui.dirty = true; }
  function startWave(i) {
    const W = WAVES[i]; S.wave = i; S.phase = 'play'; S.rush = false; S.skyTo = W.t; S.heartUsed = false; audio.level(i < 1 ? 1 : i < 3 ? 2 : 3); ui.wave(W.name, W.sub); ui.dirty = true; ctx.view('play'); chiyo.face(0); chiyo.base = 'smile';
    queue = W.list.split(' ').map(k => ({ kind: k.replace(/\*/g, ''), n: 1 + (k.match(/\*/g) || []).length })); gap = i ? 3.4 : 5.2; ui.sheet(W.pool);
    if (i === 0) { S.tut = 0; wait(1.6, () => say(W.say, 5.5, 'talk')); wait(7.4, () => { S.tut = 1; say('まずは、' + (ctx.vr() ? 'トリガーを引いたまま、' : '画面をなぞって、') + '空に大きく △ を描いて！', 12, 'happy', 'cast'); ctx.guide('tri'); }); }
    else wait(1.8, () => { say(W.say, 6, 'talk', 'point'); if (W.fresh) ctx.guide(W.fresh, 5); });
  }
  // 式神たちの立ち位置と、当てたときの手ごたえ
  const troopHost = { size: .64, reach: 7, on: () => S.phase === 'play' || S.phase === 'boss', boost: () => MOD.shiki, foes: () => S.enemies.filter(e => e.born > .5), ground: () => 0, home: (i, n) => ctx.vr() ? v3(-.95 - i * .62, 0, -3.1 - (i % 2) * .3) : ctx.halfFov() < 26 ? v3(-1.0 + i * .52, 0, -3.35 - (i % 2) * .42) : v3(-2.55 + i * .74, 0, -3.5 - (i % 2) * .3), faceOf: k => { const e = S.enemies[0], a = Math.atan2(ctx.eye.x - k.p.x, ctx.eye.z - k.p.z); return S.phase === 'rest' || !e ? a : a + clamp((e.pos.x - k.p.x) * .12, -.55, .55); },
    hit(e, ids, push, stop) { if (stop) e.charm = Math.max(e.charm, e.kind === 'whale' ? 0 : stop); if (e.kind !== 'whale') { e.s = Math.max(0, e.s - .035 * push); e.push.add(v3(0, 1.4, -3.2 * push)); } if (!ids.length) { e.hit = 1; return 0; } const w = S.wishes; strike(e, ids, 0); return S.wishes - w; } };
  function feed(dt) {
    if (S.night) { night.feed(dt); return; }
    const W = WAVES[S.wave], L = LEVELS[S.level], alive = S.enemies.length; gap -= dt; if (!queue.length) { if (!alive && !S.clearing) { S.clearing = true; wait(1.6, () => { S.clearing = false; waveClear(); }); } return; }
    if (S.wave > 0 && L.rush && !S.rush && queue.length && queue.length <= 4) { S.rush = true; gap = 2.6; for (let i = 0; i < L.rush + (S.wave >> 1); i++) queue.push({ kind: pick(['crane', 'crane', 'fox', 'shuriken']), n: 1 }); audio.gong(); audio.level(4); ui.wave('大群', '折り紙の、嵐'); say(pick(['来る……ぜんぶ、いっぺんに！ まとめて撃って！', '空がまっ黒！ 溜めて、大きいのを当てて！']), 3.6, 'worry', 'point'); }
    if (gap > 0 || alive >= L.alive + (S.rush ? 3 : 0)) { if (!alive && gap > 1.2 && !(S.wave === 0 && S.tut < 2)) gap = 1.2; return; }
    if (S.wave === 0 && queue.length === 6) { const e = spawn('crane', 1, ['tri'], v3(-3, 7, -40)); e.first = true; queue.shift(); gap = 3; return; }
    if (S.wave === 0 && S.tut < 2.4) return; if (S.wave === 0 && S.tut === 2.5) { S.tut = 2.8; wait(1.6, () => say('頭の上の紋と同じ形を描けば、ほどける。氷は四角 □ だよ。', 6, 'talk')); }
    const q = queue.shift(), pool = S.wave === 0 && queue.length > 3 ? ['tri'] : S.wave === 0 && queue.length > 1 ? ['sq'] : W.pool; const isFresh = W.fresh && queue.length % 3 === 0, e = spawn(q.kind, q.n, pool); if (isFresh && !e.seals.includes(W.fresh)) { e.seals[0] = W.fresh; e.full = [...e.seals]; paint(e); } gap = S.rush ? rand(.35, .7) * L.gap * .5 : L.gap * rand(.8, 1.25);
    if (q.kind === 'kabuto' && S.tut < 3) { S.tut = 3; say('兜には紋がふたつ！ 続けて描いて、魔法陣を重ねてから撃って！', 8, 'brave', 'cast'); }
  }
  function waveClear() {
    if (S.lives < S.max) { S.lives++; stage.state.lives = S.lives; } ctx.troop?.cheer(); audio.win(); chiyo.mood('happy', 3); chiyo.pose('cheer', 2); chiyo.hop(1.6); ui.dirty = true; clearLater(); say(pick(['みんな、空へ還っていった……！', '見て、星がふえてる！', 'いまの、あなたの線が星座になったんだよ。']), 3.2, 'happy'); const next = S.wave + 1; S.phase = 'rest'; wait(3.6, () => S.only ? S.only(true) : next < WAVES.length ? startWave(next) : startBoss());
  }
  const clearLater = () => { later.length = 0; for (const e of [...dying]) remove(e); };

  // ── 大鯨 ──
  const COATS = [['#24408f', '#9fd0ff', 1], ['#b7273f', '#ffd07a', 4], ['#e8b23a', '#fff6da', 0]];
  function startBoss() {
    S.phase = 'boss'; S.wave = WAVES.length; S.skyTo = .82; S.clearing = false; audio.level(4); audio.gong(); ui.wave('丑三つ刻', '千年の願い'); ui.dirty = true; ui.sheet(ORDER); ctx.view('play');
    wait(1.2, () => { audio.whale(); say('雲の底から……大きいのが来る！', 4, 'wow', 'hurt'); }); wait(3, () => { const e = spawn('whale', 3, ORDER, v3(0, -20, -70)); e.coat = 0; e.s = 0; e.rise = 0; e.att = 7; e.dur = 1; coat(e); S.boss = e; for (let i = 0; i < 70; i++) fx.P.emit(v3(rand(-14, 14), -9, -62 + rand(-6, 6)), v3(rand(-5, 5), rand(6, 17), rand(-3, 5)), { color: '#dfeaff', frame: 4, size: rand(2, 5), life: rand(1.4, 2.8), grav: 9, add: 0, alpha: .85 }); });
    wait(7, () => say('紋がみっつ。ぜんぶ解けば、着物が一枚ほどける。……三枚だよ！', 6.5, 'brave', 'point'));
  }
  function nightWhale(n) { audio.gong(); wait(1.2, () => { audio.whale(); say('お、大鯨まで行列にならんでる！？', 4, 'wow', 'hurt'); }); S.boss = { dead: false }; wait(2.6, () => { const e = spawn('whale', 3, ORDER, v3(0, -20, -70)); e.coat = 0; e.coats = Math.min(3, n); e.s = 0; e.rise = 0; e.att = 99; e.dur = 1; coat(e); S.boss = e; }); }
  function coat(e) { const [a, b, i] = COATS[e.coat]; e.u.uA.value.set(a); e.u.uB.value.set(b); e.u.uId.value = i; }
  function moveBoss(e, dt) {
    e.rise = Math.min(1, e.rise + dt * .3); e.mesh.scale.setScalar(e.K.size); const t = S.t * .24, r = outCubic(e.rise), sp = ctx.vr() ? 25 : Math.min(25, Math.tan(ctx.halfFov() * Math.PI / 180) * 34), was = tmp.copy(e.pos);
    e.pos.set(Math.sin(t) * sp, lerp(-22, 11 + Math.sin(t * 2.3) * 3, r), -58 + Math.cos(t) * 9).add(e.push); e.push.multiplyScalar(Math.exp(-1.4 * dt)); e.mesh.position.copy(e.pos); const yaw = Math.atan2(Math.cos(t), .55 - Math.sin(t) * .3); Q.setFromEuler(new THREE.Euler(Math.sin(S.t * .6) * .1 - (1 - r) * .7, yaw, Math.sin(t) * -.16)); e.mesh.quaternion.slerp(Q, 1 - Math.exp(-3 * dt));
    if ((e.att -= dt) < 0 && e.rise >= 1 && !S.night && S.enemies.length < LEVELS[S.level].alive) { e.att = LEVELS[S.level].gap * rand(1.7, 2.5); const p = e.pos.clone().add(v3(0, 1, 6)); spawn(e.coat > 1 ? pick(['shuriken', 'fox', 'crane']) : pick(['crane', 'shuriken']), 1, ORDER, p); fx.burst(p, 2, '#fff', '#9fb8ff', .4); }
  }
  function bossLayer(e) {
    ctx.impact(3, ['#fff', '#ffd76a', '#ff8d8a']); S.slow = .2; ctx.shake(.06); audio.whale(); audio.unfold(6); audio.win(); const at = e.pos.clone(), [a, b] = COATS[e.coat]; for (let i = 0; i < 4; i++) fx.burst(at.clone().add(v3(rand(-9, 9), rand(-3, 4), rand(0, 5))), rand(4, 7), b, a, .8, i * .1); for (let i = 0; i < 80; i++) fx.P.emit(at.clone().add(v3(rand(-10, 10), rand(-3, 4), rand(-3, 5))), v3(rand(-10, 10), rand(2, 14), rand(-2, 12)), { color: pick([a, b, '#fff']), frame: pick([3, 3, 2, 1]), size: rand(.6, 1.7), life: rand(1.2, 2.6), grav: 5, drag: .6, spin: rand(-6, 6), add: 0 });
    e.push.set(0, 3, -14); e.coat++; if (S.night && e.coat >= e.coats) { S.wishes += 5; pts(2500); night.whaleOver(); e.dead = true; dying.add(e); fx.ring(at, 26, '#ffe9a0', 1.1, ctx.eye); for (let i = 0; i < 18; i++) { const d = fx.nextDir(); fx.run(.01, () => { }, () => fx.trail(at, d.clone().multiplyScalar(150), pick(['#ffe9a0', '#bfe6ff']), .9, v3(0, 12, 0), () => fx.wishStar(d.multiplyScalar(fx.R0)), .16), i * .04); } wait(.3, () => remove(e)); ui.toast('大鯨、五鬼ぶん！', 1); return; } pts(800); S.star = Math.min(1, S.star + .1);
    if (e.coat < 3) { coat(e); wait(1.2, () => { e.seals = shuffle(ORDER).slice(0, 3); e.full = [...e.seals]; }); say(e.coat === 1 ? 'ほどけた！ あと二枚！' : 'あと一枚……！ なかに、なにか書いてある！', 4, 'happy', 'cheer'); chiyo.hop(1); return; }
    // さいごの願い
    S.phase = 'end'; ui.show('scene'); fx.setShield(0); S.wishes++; clearStack(); for (const o of S.enemies) if (o !== e && !o.dead) unfold(o, 0); clearLater(); e.dead = true; audio.level(0); say('……ほどけていく。', 3, 'worry'); const sh = sheets[0]; sh.free = false;
    wait(.8, () => { remove(e); sh.write(...LAST_WISH); sh.u.uA.value.set(COATS[2][0]); sh.u.uB.value.set(COATS[2][1]); sh.u.uId.value = 0; const S0 = 13, to = v3(0, 9, -30); fx.run(9.5, k => { const o = smooth(0, .16, k); sh.mesh.visible = true; sh.u.uFold.value = 1 - outCubic(o); sh.mesh.position.lerpVectors(at, to, outCubic(o)); sh.mesh.position.y += Math.sin(k * 9) * .25; sh.mesh.scale.setScalar(S0 * (.4 + .6 * o)); sh.mesh.lookAt(ctx.eye); sh.mesh.rotateY((1 - o) * 7); sh.u.uBurn.value = smooth(.88, 1, k); }, () => { sh.mesh.visible = false; sh.free = true; sh.u.uBurn.value = 0; for (let i = 0; i < 34; i++) { const d = fx.nextDir(); d.x += rand(-.9, .9); d.y += rand(-.2, .3); d.normalize(); fx.run(.01, () => { }, () => fx.trail(to.clone().add(v3(rand(-5, 5), rand(-5, 5), 0)), d.clone().multiplyScalar(150), pick(['#ffe9a0', '#ffc3d6', '#bfe6ff']), .9, v3(0, 12, 0), () => fx.wishStar(d.multiplyScalar(fx.R0)), .16), i * .035); } audio.win(); audio.star(); ctx.flash(.5); S.star = 1; }); });
    S.log.push([LAST_WISH[0].replaceAll('／', ''), LAST_WISH[1]]); wait(4.6, () => say('千年まえの子の、願いだったんだね。', 4, 'sad', 'pray')); wait(11.5, () => { ctx.view('sky'); say('……見て。空いっぱい、ぜんぶあなたが描いた星座だよ。', 7, 'happy'); chiyo.face(2.7); }); wait(17.5, () => { S.phase = 'won'; ui.result(true); }); wait(30, () => { S.skyTo = 1; });
  }
  function lose() { mana.cancel(); dropSnipe(); ctx.troop?.flop(); if (S.only) { S.phase = 'lost'; S.only(false); return; } S.phase = 'lost'; audio.level(0); clearLater(); for (const e of S.enemies) if (!e.dead) remove(e); clearStack(); say('灯が……。でも、描いた星は消えてないよ。', 5, 'sad', 'pray'); wait(2.6, () => { ctx.view('sky'); ui.result(false, night.end()); }); }

  // ── 毎フレーム ──
  function update(raw) {
    S.slow = damp(S.slow, 1, 3.2, raw); const dt = raw * (S.slow < .97 ? S.slow : 1); S.t += dt; if (['play', 'boss', 'rest'].includes(S.phase)) { mana.update(raw, S.phase === 'rest' ? 3 : MOD.regen); if (S.phase !== 'rest') snipe(dt); }
    for (let i = 0; i < later.length; i++) { const w = later[i]; if ((w.t -= raw) <= 0) { later.splice(i--, 1); w.fn(); } }
    if (Math.abs(S.sky - S.skyTo) > .0005) { S.sky += clamp(S.skyTo - S.sky, -raw * .06, raw * (S.phase === 'won' ? .012 : .035)); sky.setTime(S.sky); } sky.U.uStar.value = damp(sky.U.uStar.value, S.star * (S.sky > .9 ? Math.max(.12, 1 - (S.sky - .9) * 9) : smooth(.05, .5, S.sky)), 1.2, raw); fx.conMat.uVis.value = S.sky > .9 ? Math.max(.4, 1 - (S.sky - .9) * 6) : 1;
    if (S.phase === 'play') feed(dt); if (S.night && S.phase === 'play') night.tricks(dt); ctx.troop?.update(dt, S.t); const run = MOD.daruma ? ctx.drawing() || mana.on ? 0 : 1.3 : 1;
    let mi = 0; const put = (p, size, frame, ox, oy, c, a, r = 0) => { if (mi >= MN) return; mp.setXYZW(mi, p.x, p.y, p.z, size); mm.setXYZW(mi, frame, ox, oy, r); col.set(c); mc.setXYZW(mi, col.r, col.g, col.b, a); mi++; };
    const tgt = S.stack.length && ctx.aim ? target(ctx.aim.o, ctx.aim.d) : null;
    for (const e of S.enemies) {
      if (e.dead) continue; e.born += dt; e.ice = Math.max(0, e.ice - dt); e.charm = Math.max(0, e.charm - dt); e.hit = Math.max(0, e.hit - raw * 5); e.pulse = Math.max(0, (e.pulse || 0) - raw * 2);
      e.u.uHit.value = e.hit * .8; e.u.uIce.value = damp(e.u.uIce.value, e.ice > 0 ? 1 : 0, 8, raw); e.u.uCharm.value = damp(e.u.uCharm.value, e.charm > 0 ? 1 : 0, 8, raw); e.u.uMove.value = e.ice > 0 ? .12 : 1;
      if (e.kind === 'whale') moveBoss(e, dt * (e.ice > 0 ? .3 : 1)); else { let v = e.charm > 0 ? 0 : e.ice > 0 ? .12 : 1; if (e.first && S.tut < 2.4) v *= e.s > .3 ? 0 : 1.6; v *= run; if (e.loveAt && e.s > e.loveAt) { e.loveAt = 0; e.charm = 6; ctx.pop?.('ぽっ', e.pos); } e.s += dt / e.dur * v; place(e, dt); if (e.s >= 1) { damage(e); if (S.phase === 'lost') break; } }
      const d = e.pos.distanceTo(ctx.eye), size = clamp(d * .062, .42, 4.6) * (1 + e.pulse * .25) * Math.min(1, e.born * 3), n = e.seals.length, y = e.K.r * (e.kind === 'whale' ? .55 : e.k ? 1.25 : .9) + size * .62; e.seals.forEach((id, i) => { const on = S.stack.some(q => q.id === id); put(e.pos, size * (on ? 1.16 + Math.sin(S.t * 8) * .05 : 1), gid.indexOf(id), (i - (n - 1) / 2) * size * 1.08, y, '#ffffff', 1); });
      if (e === tgt) put(e.pos, (e.K.r * 2.5 + d * .02) * (1 + Math.sin(S.t * 9) * .03), 7, 0, 0, e.seals.every(x => S.stack.some(q => q.id === x)) ? '#ffd84a' : '#ffffff', .95, S.t * .9);
    }
    S.enemies = S.enemies.filter(e => !e.dead); mg.instanceCount = mi; mp.needsUpdate = mm.needsUpdate = mc.needsUpdate = true;
    // 重なった魔法陣は、狙う先へ向けて一列にならぶ
    const A = ctx.aim; S.stack.forEach((it, i) => { it.t += raw; const k = it.t === raw ? 1 : 1 - Math.exp(-13 * raw), [dist, r] = ctx.slot(i), draw = ctx.drawing(), p = tmp.copy(A.c).addScaledVector(A.a, dist); it.c.mesh.position.lerp(p, k); it.c.mesh.lookAt(look.copy(it.c.mesh.position).addScaledVector(A.a, 5)); it.c.mesh.scale.setScalar(damp(it.c.mesh.scale.x, r * outBack(clamp(it.t * 3.2)) * (draw ? 1.12 : 1), 16, raw)); it.c.u.uOpen.value = clamp(it.t * 2.6); it.c.u.uDim.value = damp(it.c.u.uDim.value, draw ? .3 : .85, 9, raw); });
    // チヨは近い妖へ顔を向ける
    const near = S.enemies.reduce((a, e) => !a || e.s > a.s ? e : a, null); if (S.phase === 'play' || S.phase === 'boss') { chiyo.base = near && near.s > .6 ? 'worry' : 'smile'; chiyo.face(ui.talking ? -1.05 : near ? -2.35 : -1.9); }
    return dt;
  }
  // 舞台を空にする（はじめに戻るとき）
  function reset() { S.only = null; night.stop(); ctx.troop?.dismiss(); dropSnipe(); mana.cancel(); mana.reset(); for (const e of S.enemies) if (!e.dead) remove(e); S.enemies.length = 0; clearLater(); S.clearing = false; S.boss = null; clearStack(); S.phase = 'title'; S.star = 0; S.sky = S.skyTo = 0; fx.setShield(0); fx.clearSky(); }
  function found(ids) { const fresh = !S.found.has(key(ids)); if (!ids.includes('heart') || ids.length === 1) { S.found.add(key(ids)); try { localStorage.setItem('hoshiori.book', JSON.stringify([...S.found])); } catch { } } return fresh; }
  const night = makeNight(ctx, { S, spawn, wait, say, strike, rec: () => ctx.store.get('night', {}).best || null, mod: m => { MOD = m; mana.extra = m.crit; }, whale: nightWhale, oyabun(n, pool) { const e = spawn('boss', Math.min(n, pool.length), pool); audio.gong(); audio.boing(.5); ui.wave('親分「' + e.name + '」', 'らくがきの親分'); } });
  return { S, night, get mod() { return MOD; }, found, ougi, shatter, begin, reset, addGlyph, fizzle, cast, strike, autoTarget, update, spawn, unfold, waves: WAVES.length, clearStack, say, startWave, startBoss };
}
