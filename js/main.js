// 入口：描画・後処理・入力（マウス／タッチ／キーボード／VRコントローラー／素手）・画面表示
import * as THREE from 'three';
import { G, cel, toonMesh, makeSun } from './toon.js';
import { makePost } from './post.js';
import { makeSky } from './sky.js';
import { makeStage, glow } from './stage.js';
import { makeActor } from './actor.js';
import { makeMana, LVNAME } from './mana.js';
import { makeFX } from './fx.js';
import { makeGame, spellName, SPELLS } from './game.js';
import { GLYPHS, ORDER, recognize, resample, Ribbon, iconSVG, getCircleTex, trace } from './glyph.js';
import { audio } from './audio.js';
import { makeAdv } from './adv.js';
import { RANKN, PRIZE } from './raid.js';
import { makeMenu } from './menu.js';
import { ALLYNAME } from './adv.js';
import { BUDDY } from './story.js';
import { v3, clamp, lerp, damp, smooth, TAU, mat, merge, lathe, rand } from './util.js';

const $ = id => document.getElementById(id), body = document.body, store = { get(k, d) { try { return JSON.parse(localStorage.getItem('hoshiori.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('hoshiori.' + k, JSON.stringify(v)); } catch { } } };
const TIPS = ['溜めの輪が閉じた瞬間に放つと「会心」。三重なら、いちばん大きく爆ぜる。', '赤い予告が満ちる寸前によけると「見切り」。時間がゆっくりになり、墨ももどる。', '灯籠の輪の中には、墨のものは入れない。', '紋は一筆で。書き順は、どちら向きでもかまわない。', '魔法の名は、重ねた紋の組み合わせで決まる。魔導書で確かめられる。', '色がもどった場所では、花も水も、もとの姿になる。'];
const tickLoad = (p, msg) => { if (p < 12 || !$('loadtip').textContent) $('loadtip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; $('loadbar').style.width = p + '%'; if (msg) $('loadmsg').textContent = msg; return new Promise(r => setTimeout(r, 16)); };

async function boot() {
  const canvas = $('view'); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' }); } catch { $('loadmsg').textContent = 'この端末では3D表示（WebGL2）が使えませんでした。別のブラウザでお試しください。'; return; }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = true;
  await tickLoad(8, '筆を洗っています');
  const words = '星折りの夜願焔氷雷風月恋甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥' + Object.values(GLYPHS).map(g => g.rune).join('');
  await Promise.race([Promise.all([document.fonts.load('40px "Yuji Boku"', words), document.fonts.load('600 40px "Klee One"', '願いますように歳一二三四五六七八九十'), document.fonts.load('700 20px "Zen Kaku Gothic New"', words + '魔法陣ディフェンス'), document.fonts.load('900 20px "Zen Kaku Gothic New"', '達筆0123456789'), document.fonts.load('600 20px "Shippori Mincho B1"', '島をあるく灯まもる魔導書遊びかた'), document.fonts.load('800 20px "Shippori Mincho B1"', '達筆見切り墨0123456789')]), new Promise(r => setTimeout(r, 6000))]).catch(() => { });
  const scene = new THREE.Scene(), rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 1, .04, 2000); scene.add(rig); rig.add(camera);
  await tickLoad(24, '夕焼けを塗っています'); const sky = makeSky(scene);
  await tickLoad(46, '提灯をつるしています'); const stage = await makeStage(scene);
  await tickLoad(62, '千羽めの鶴を折っています'); const chiyo = await makeActor(scene); chiyo.root.position.set(1.35, 0, -3.85); chiyo.root.traverse(o => o.layers.enable(1));
  await tickLoad(76, '魔法陣を写しています'); const fx = makeFX(scene); for (const id of [...ORDER, 'heart']) { renderer.initTexture(getCircleTex(id)); await tickLoad(78 + ORDER.indexOf(id) * 2); }

  // ── 後処理と太陽の影 ──
  const PX = makePost(renderer, scene, camera, sky), post = PX.u, cut = PX.cut, sun = makeSun(renderer, 2048); sun.cast(stage.root);
  const cutCam = new THREE.PerspectiveCamera(20, 6, .05, 5); cutCam.layers.set(1); scene.add(cutCam);

  let W = 0, H = 0, q = Math.min(devicePixelRatio || 1, 2), qMax = q;
  function resize() { if (renderer.xr.isPresenting) return; W = innerWidth; H = innerHeight; renderer.setPixelRatio(q); renderer.setSize(W, H, false); const w = Math.max(2, Math.round(W * q)), h = Math.max(2, Math.round(H * q)); PX.resize(w, h); camera.aspect = W / H; camera.fov = W / H < 1 ? clamp(60 / (W / H) * .74, 60, 82) : 60; camera.updateProjectionMatrix(); fx.wstars.material.uniforms.uPx.value = h / 1080; }
  addEventListener('resize', resize); resize();

  // ── 状態 ──
  const cfg = { vol: store.get('vol', 80), calm: store.get('calm', matchMedia('(prefers-reduced-motion: reduce)').matches), level: store.get('level', 'normal') }; let paused = false, view = 'title', shakeA = 0, impT = 0, cutT = 0, flashA = 0, lineA = 0, touch = matchMedia('(pointer: coarse)').matches;
  const eye = v3(), ptr = new THREE.Vector2(0, .1), par = new THREE.Vector2(), ray = new THREE.Raycaster(); scene.userData.eye = eye;
  let adv = null, loading = false, prev = performance.now();
  const ctx = {
    camera, post: PX, sun, store, $, level: () => cfg.level, touch: () => touch || body.classList.contains('touch'), paused: () => paused || loading, found: ids => game.found(ids), actor: null, lamp0: v3(), shieldS: 1,
    scene, stage, chiyo, fx, sky, eye, aim: { o: v3(), d: v3(0, 0, -1), c: v3(), a: v3(0, 0, -1) }, vr: () => renderer.xr.isPresenting, verb: () => touch ? 'タップ' : 'クリック',
    halfFov: () => Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) * 180 / Math.PI, drawing: () => strokes.some(s => s.on), slot: i => adv?.on ? [.95 + i * .36, (.50 + i * .07) * (1 + mana.k * .4)] : ctx.vr() ? [.34 + i * .2, .13 + i * .028] : [1.25 + i * .58, (.40 + i * .065) * Math.min(1, camera.aspect * .85)].map((v, j) => j ? v * (1 + mana.k * .38) : v),
    view(v) { view = v; }, shake(a) { if (!cfg.calm) shakeA = Math.max(shakeA, a); }, hurt() { if (!ctx.vr()) { replay($('hurt')); } G.uFlash.value.set('#ff3040'); }, flash(a) { flashA = cfg.calm ? a * .3 : a; },
    impact(n, cols) { G.uFlash.value.set(cols[0]); if (ctx.vr()) { buzz(n * .3, 60 + n * 60); return; } if (cfg.calm) return; lineA = n > 1 ? .4 + n * .2 : 0; if (n === 3) { impT = .15; post.impC.value.set(cols[1]); cutT = 1; post.cutC.value.set(cols[2] || cols[0]); } },
    guide(id, sec = 1e9) { guideId = id; guideT = 0; guideEnd = sec; },
  };

  // ── 墨と溜め ──
  const mana = ctx.mana = makeMana({
    dry() { ui.toast('墨をすっている……'); audio.fizzle(); replay($('ink')); }, empty() { ui.toast('墨切れ！ すりおわるまで描けない'); audio.fizzle(); $('ink').classList.add('dry'); }, ready() { $('ink').classList.remove('dry'); audio.ui(); },
    begin() { audio.charge(true); }, end() { audio.charge(false); }, level(n) { audio.knot(n, .8); buzz(.25 + n * .2, 50); G.uFlash.value.set('#fff').multiplyScalar(.10 * n); fx.ring(ctx.aim.c.clone().addScaledVector(ctx.aim.a, ctx.slot(0)[0]), .5 + n * .22, ['#fff', '#ffe9a0', '#ffc94f', '#ff7a4a'][n], .4, eye); $('slots').classList.remove('hit'); void $('slots').offsetWidth; $('slots').classList.add('hit'); },
    starve() { ui.toast('墨が尽きた！ いま放って'); }, over() { mode().shatter?.('溜めすぎ！ 暴発した'); audio.hurt(); replay($('hurt')); ctx.shake(.05); buzz(1, 200); }, full() { audio.star(); audio.win(); ui.toast('星あかりが満ちた！ 奥義が使える'); ui.dirty = true; },
  });
  const mode = () => adv?.on ? adv : game; let holdT = 0, charging = null; // charging: 押さえている指やキー
  const canCharge = () => mode().S.stack.length && !mana.on && ['play', 'boss'].includes(mode().S.phase);
  function gauge() { // 墨・溜め・星あかりの表示
    const I = $('ink'), v = Math.round(mana.ink / mana.max * 100), c = Math.round(mana.light), k = mana.on ? Math.round(mana.ring * 100) : -1, key = v + '|' + c + '|' + k + mana.lv + (mana.heat > .5); if (gauge.k === key) return; gauge.k = key; I.style.setProperty('--p', v / 100); I.classList.toggle('dry', mana.dry); $('light').style.setProperty('--p', c); $('light').disabled = c < 100; $('light').classList.toggle('full', c >= 100);
    const s = $('slots'); s.dataset.lv = mana.on ? mana.lv : ''; s.style.setProperty('--k', k < 0 ? 0 : k / 100); s.classList.toggle('chg', k >= 0); s.classList.toggle('heat', mana.heat > .15); $('lvn').textContent = mana.on ? (mana.heat > .15 ? '暴発するぞ！' : LVNAME[mana.lv] || '溜め') : '';
  }

  // ── 画面の文字 ──
  const replay = el => { el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); }; let bubbleT = 0, bubbleMsg = '';
  const flameSVG = '<svg class="ic" viewBox="0 0 32 32" aria-hidden="true"><use href="#i-hp"/></svg>'; let flameN = 0;
  $('sheet').innerHTML = ORDER.map((id, i) => `<li data-id="${id}" style="--c:${GLYPHS[id].color}"><i class="sl">${iconSVG(id, 10)}</i><b>${GLYPHS[id].kanji}</b><span>${GLYPHS[id].hint}</span><kbd>${i + 1}</kbd></li>`).join(''); $('slots').innerHTML = '<i></i>'.repeat(3);
  const ui = {
    dirty: true, get talking() { return bubbleT > 0; },
    say(t, sec) { bubbleMsg = t; bubbleT = sec; $('bubble').firstChild.textContent = t; hudDirty = true; }, show(v) { body.dataset.view = v; },
    wave(a, b) { $('wname').textContent = a; const w = $('wave'); w.children[0].textContent = a; w.children[1].textContent = b; replay(w); banner = [a, b, 3]; hudDirty = true; ui.dirty = true; },
    sheet(pool) { sheetOn = pool; for (const li of $('sheet').children) li.classList.toggle('on', pool.includes(li.dataset.id)); hudDirty = true; },
    toast(t, big) { const e = $('toast'); e.textContent = t; e.className = big ? 'big' : ''; replay(e); banner = [t, '', 1.4]; hudDirty = true; },
    knot(id, qv) { if (qv > .72) ui.toast('達筆！'); }, spell(name, ids, fresh) { const s = $('spell'); if (name.length) s.style.setProperty('--c', shade(GLYPHS[ids[0]].color)); else s.style.removeProperty('--c'); s.className = name.length > 5 ? 'long' : ''; s.children[0].textContent = name; s.children[1].textContent = fresh ? '魔導書に記す' : ''; replay(s); banner = [name, fresh ? '魔導書に記す' : '', 1.8]; hudDirty = true; },
    result(won) {
      const S = game.S; if (won) store.set('cleared', true); $('rtitle').textContent = won ? '夜が、星で満ちた' : '灯が、ひとやすみ'; $('rlead').textContent = won ? '千年の願いは空へ還りました。もうすぐ夜が明けます。' : '描いた星座は消えません。同じ刻から、もう一度はじめられます。';
      $('rnums').innerHTML = [['還した願い', S.wishes], ['描いた星座', fx.cons.length], ['星あかり', S.score]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
      $('cons').innerHTML = fx.cons.map(c => `<figure><svg viewBox="-1.25 -1.25 2.5 2.5"><path d="M${c.pts.map(p => p.map(v => v.toFixed(2)).join(' ')).join('L')}" fill="none" stroke="${c.colors[0]}" stroke-width=".05"/>${c.pts.map((p, i) => `<circle cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="${.07 + i % 3 * .02}" fill="#fff"/>`).join('')}</svg><figcaption>${c.name}座</figcaption></figure>`).join('');
      $('wlist').innerHTML = S.log.map(([t, w]) => `<li>${t}<span>${w}</span></li>`).join(''); $('again').textContent = won ? 'もう一夜' : 'この刻からもう一度'; $('result').scrollTop = 0; ui.show('result'); vrEnd = won ? 'won' : 'lost'; hudDirty = true;
    },
  };
  const shade = c => { const k = new THREE.Color(c).lerp(new THREE.Color('#1c2757'), .45); return '#' + k.getHexString(); };
  let sheetOn = [], banner = null, hudDirty = true, vrEnd = null; ctx.ui = ui;
  const game = makeGame(ctx), S = game.S; ctx.actor = chiyo; ctx.lamp0.copy(fx.shieldMesh.position); ctx.shieldS = fx.shieldMesh.scale.x;
  let nightK = ''; function nights() { const n = game.waves, k = S.wave + '|' + S.phase; if (k === nightK) return; nightK = k; const now = S.phase === 'boss' ? n : S.wave - (S.phase === 'rest' ? 0 : 0); $('nights').innerHTML = Array.from({ length: n + 1 }, (_, i) => `<li class="${i === n ? 'last ' : ''}${i < now ? 'on' : i === now ? 'now' : ''}"></li>`).join(''); }
  function refresh() { gauge.k = ''; nights(); ui.dirty = false; hudDirty = true; const lives = adv?.on ? adv.pl.lives : S.lives, max = adv?.on ? adv.pl.max : 5, st = mode().S.stack; if (flameN !== max) { flameN = max; $('flames').innerHTML = flameSVG.repeat(max); } $('wishn').textContent = S.wishes; $('flames').setAttribute('aria-label', `残りの灯 ${lives}`);[...$('flames').children].forEach((s, i) => s.classList.toggle('off', i >= lives)); [...$('slots').children].forEach((el, i) => { const it = st[i]; if (el.dataset.k !== (it?.id || '')) { el.dataset.k = it?.id || ''; el.className = it ? 'on' : ''; el.innerHTML = it ? iconSVG(it.id, 10) : ''; if (it) el.style.setProperty('--c', GLYPHS[it.id].color); } }); $('combo').textContent = spellName(st.map(x => x.id)); }

  // ── 描く ──
  class Stroke { constructor() { this.on = false; this.p3 = []; this.p2 = []; this.r = new Ribbon(scene, 220, '#ffb52e', { width: .012, depth: false, core: 1 }); this.len = 0; this.note = 0; this.fade = 0; }
    begin() { this.on = true; this.p3 = []; this.p2 = []; this.len = 0; this.note = 0; this.fade = 0; this.t = performance.now(); this.r.u.uA.value = 1; this.w = []; }
    add(p, x, y, min) { const l = this.p3[this.p3.length - 1]; if (l) { const d = l.distanceTo(p); if (d < min) return; this.len += d; this.w.push(clamp(1.35 - d / min * .07, .55, 1.3)); } else this.w.push(.5); this.p3.push(p.clone()); this.p2.push([x, y]); if (this.p3.length > 219) { this.p3 = this.p3.filter((_, i) => i % 2 === 0); this.p2 = this.p2.filter((_, i) => i % 2 === 0); this.w = this.w.filter((_, i) => i % 2 === 0); }
      const n = this.p3.length; this.r.set(this.p3, (t, i) => (this.w[i] || 1) * Math.min(1, (i + 1) / 5) * Math.min(1, (n - i + 2) / 6)); if (this.len > this.note * (ctx.vr() ? .09 : .14)) { audio.draw(this.note++, clamp(p.x, -1, 1)); fx.P.emit(p, v3(rand(-.1, .1), rand(-.1, .15), rand(-.1, .1)), { color: '#ffe7a8', size: rand(.02, .05), life: .7, frame: 1, spin: 3 }); } }
    end() { this.on = false; const r = recognize(this.p2); if (r?.ok) { mode().addGlyph(r, this.p2.map(p => [...p]), resample3(this.p3)); this.r.clear(); } else { mode().fizzle(); this.fade = 1; } }
  }
  const resample3 = p => Array.from({ length: 48 }, (_, i) => { const t = i / 47 * (p.length - 1), k = Math.floor(t); return p[k].clone().lerp(p[Math.min(p.length - 1, k + 1)], t - k); });
  const strokes = [new Stroke(), new Stroke(), new Stroke()], pen = strokes[2];
  const toWorld = (x, y, d) => { ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / H * 2), camera); return ray.ray.at(d, v3()); }; const D0 = 1.15;
  // 筆
  const mkBrush = () => { const g = new THREE.Group(); g.add(toonMesh(merge([{ geo: new THREE.CylinderGeometry(.007, .009, .2, 10), color: '#d8402f', m: mat(0, .165, 0) }, { geo: new THREE.CylinderGeometry(.0105, .0105, .022, 10), color: '#ffc94f', m: mat(0, .066, 0) }, { geo: new THREE.CylinderGeometry(.0085, .0085, .012, 10), color: '#ffc94f', m: mat(0, .268, 0) }, { geo: lathe([[0, 0], [.004, .008], [.0115, .03], [.0095, .056]], 12), color: '#fff6e3' }]), { line: .0018 })); const h = glow('#ffd27a', .1, .8); g.add(h); g.userData.h = h; return g; };
  const brush = mkBrush(); brush.visible = false; scene.add(brush);
  let down = null, look = null; // look: 見まわしている指（右ドラッグ・スマホの右がわ）
  const live = () => ['play', 'boss', 'rest'].includes(mode().S.phase) && !paused && !loading, setTouch = v => { touch = v; if (v) body.classList.add('touch'); };
  canvas.addEventListener('pointermove', e => { if (look?.id === e.pointerId) { const dx = e.clientX - look.x, dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY; look.m += Math.abs(dx) + Math.abs(dy); adv.turnCam(dx * (touch ? 1.5 : 1), dy * (touch ? 1.3 : 1)); if (touch) return; } setTouch(e.pointerType === 'touch'); ptr.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); if (down === e.pointerId) for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) if (pen.on) pen.add(toWorld(c.clientX, c.clientY, D0), c.clientX, c.clientY, .006); });
  canvas.addEventListener('pointerdown', e => { if (!live()) return; e.preventDefault(); audio.start(); setTouch(e.pointerType === 'touch'); if (adv?.on) { if (adv.talking || adv.skippable) { adv.press(); return; } if (adv.busy) return; if (e.button === 2 || touch && !adv.wantDraw()) { if (look) return; look = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0, t: performance.now() }; try { canvas.setPointerCapture(e.pointerId); } catch { } return; } } if (down !== null || e.button > 0) return; down = e.pointerId; try { canvas.setPointerCapture(down); } catch { } ptr.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); holdT = 0; pen.begin(); pen.x = e.clientX; pen.y = e.clientY; pen.add(toWorld(e.clientX, e.clientY, D0), e.clientX, e.clientY, 0); });
  const up = e => { if (look?.id === e.pointerId) { const q = look; look = null; if (touch && q.m < 12 && performance.now() - q.t < 350 && adv?.on && !adv.busy) { ptr.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); aimWeb(); adv.cast(); } if (e.pointerId !== down) return; } if (e.pointerId !== down) return; down = null; if (charging === 'ptr') { charging = null; if (mana.on) { const ch = mana.release(); aimWeb(); mode().cast(ctx.aim.o.clone(), ctx.aim.d.clone(), null, ch); } return; } if (!pen.on) return; const xs = pen.p2.map(p => p[0]), ys = pen.p2.map(p => p[1]), span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); if (e.type === 'pointercancel') { pen.on = false; pen.r.clear(); } else if (span < Math.max(16, Math.min(W, H) * .03)) { pen.on = false; pen.r.clear(); aimWeb(); mode().cast(ctx.aim.o.clone(), ctx.aim.d.clone()); } else pen.end(); };
  const penSpan = () => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of pen.p2) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return Math.max(b - a, d - c); };
  function holdPen(dt) { if (down === null || !pen.on || pen !== strokes[2]) return; holdT += dt; if (holdT > .2 && canCharge() && penSpan() < Math.max(16, Math.min(W, H) * .03)) { pen.on = false; pen.r.clear(); charging = 'ptr'; mana.begin(); } }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault());
  function byKey(id) { const L = GLYPHS[id].line, k = Math.min(W, H) * .2, p2 = L.map(([x, y]) => [W / 2 + x * k, H * .48 + y * k]), p = resample(p2); mode().addGlyph({ id, quality: .45 }, p, p.map(([x, y]) => toWorld(x, y, D0))); }
  addEventListener('keydown', e => { if (document.querySelector('dialog[open]') || e.repeat || ctx.vr()) return; if (e.key === 'Escape' && body.dataset.view === 'hud') { e.preventDefault(); openPause(); return; } if (e.key.toLowerCase() === 'b' && body.dataset.view === 'hud' && !adv?.busy) { openPause('book'); return; } if (!live() || e.target.closest?.('button')) return; const n = '123456'.indexOf(e.key), K = e.key.toLowerCase(); if (adv?.on) { if (adv.busy) return; if (n >= 0) byKey(ORDER[n]); else if (K === 'f' && adv.S.stack.length && canCharge()) { charging = 'key'; mana.begin(); } return; } if (n >= 0 && e.key) byKey(ORDER[n]); else if (e.key === ' ') { e.preventDefault(); if (canCharge()) { charging = 'key'; mana.begin(); } else if (!mana.on) keyFire({ lv: 0, crit: false }); } else if (e.key.toLowerCase() === 'r') game.ougi(); });
  const keyFire = ch => { if (adv?.on) { adv.cast(null, null, null, ch); return; } const t = game.autoTarget(); aimWeb(); game.cast(ctx.aim.o.clone(), t ? t.pos.clone().sub(ctx.aim.o).normalize() : ctx.aim.d.clone(), t, ch); };
  addEventListener('keyup', e => { if ((e.key === ' ' || e.key.toLowerCase() === 'f') && charging === 'key') { charging = null; if (mana.on) keyFire(mana.release()); } });
  $('light').onclick = () => mode().ougi();
  function aimWeb() { ray.setFromCamera(ptr, camera); const A = ctx.aim; A.o.copy(ray.ray.origin); A.d.copy(ray.ray.direction); if (adv?.on) return; A.c.copy(camera.position).add(v3(0, -.46, 0)); A.a.copy(A.o).addScaledVector(A.d, 30).sub(A.c).normalize(); }

  // ── お手本 ──
  let guideId = null, guideT = 0, guideEnd = 0; const guide = new Ribbon(scene, 48, '#fff', { width: .008, depth: false, core: 1, order: 23 }), gPos = v3(), gR = v3(), gU = v3();
  function drawGuide(dt) { if (!guideId || strokes.some(s => s.on) || S.stack.length && S.phase !== 'play' && !adv?.on) { guide.mesh.visible = false; if (!guideId) return; } guideT += dt; if (guideT > guideEnd || mode().S.stack.some(s => s.id === guideId)) { guideId = null; guide.clear(); return; } if (strokes.some(s => s.on)) return; const L = resample(GLYPHS[guideId].line), k = clamp(guideT % 2.6 / 1.6, .03, 1), r = ctx.vr() ? .24 : .27 * Math.min(1, camera.aspect); camera.getWorldDirection(gPos); if (ctx.vr()) gPos.setY(gPos.y * .3).normalize(); gR.crossVectors(gPos, v3(0, 1, 0)).normalize(); gU.crossVectors(gR, gPos); const c = eye.clone().addScaledVector(gPos, ctx.vr() ? .75 : D0).addScaledVector(gU, ctx.vr() ? -.08 : .1); const n = Math.max(2, Math.round(48 * k)); guide.set(L.slice(0, n).map(([x, y]) => c.clone().addScaledVector(gR, x * r).addScaledVector(gU, -y * r)), t => .7 + (t > .93 ? .9 : 0)); guide.u.uC.value.set(GLYPHS[guideId].color); guide.u.uA.value = .75 * (1 - smooth(2.2, 2.6, guideT % 2.6)); }

  // ── VR ──
  const hands = [0, 1].map(i => { const c = renderer.xr.getController(i), b = mkBrush(), h = renderer.xr.getHand(i); rig.add(c, h); b.rotation.x = Math.PI / 2; b.position.z = -.16; c.add(b); const s = strokes[i], st = { c, b, h, s, v: v3(), last: v3(), cool: 0, tip: v3(), R: v3(), U: v3(), src: null }; c.addEventListener('connected', e => { st.src = e.data; b.visible = !e.data.hand; }); c.addEventListener('disconnected', () => { st.src = null; b.visible = false; s.on = false; s.r.clear(); }); c.addEventListener('selectstart', () => { audio.start(); if (['won', 'lost'].includes(S.phase) && vrEnd) { const w = vrEnd; vrEnd = null; begin(w === 'lost' ? Math.min(S.wave, game.waves) : 0); return; } if (!['play', 'boss', 'rest'].includes(S.phase)) return; mainHand = i; s.begin(); camera.getWorldDirection(gPos); st.R.crossVectors(gPos, v3(0, 1, 0)).normalize(); st.U.crossVectors(st.R, gPos).normalize(); }); c.addEventListener('squeezestart', () => { if (canCharge()) { mainHand = i; charging = 'vr' + i; mana.begin(); } else if (mana.light >= 100) game.ougi(); }); c.addEventListener('squeezeend', () => { if (charging === 'vr' + i) { charging = null; if (mana.on) { const ch = mana.release(); handPose(st); game.cast(hp.clone(), hd.clone(), null, ch); } } }); c.addEventListener('selectend', () => { if (!s.on) return; if (s.len < .1) { s.on = false; s.r.clear(); shoot(st); } else s.end(); }); return st; }); let mainHand = 1;
  const xf = new THREE.Matrix4(), hd = v3(), hp = v3(); function handPose(h) { h.c.updateWorldMatrix(true, false); const j = h.src?.hand && h.h.joints?.['index-finger-tip']; if (j?.visible) { j.updateWorldMatrix(true, false); h.tip.setFromMatrixPosition(j.matrixWorld); } else h.tip.set(0, 0, -.16).applyMatrix4(h.c.matrixWorld); hd.set(0, 0, -1).transformDirection(h.c.matrixWorld); hp.setFromMatrixPosition(h.c.matrixWorld); }
  function shoot(h) { handPose(h); h.cool = .5; game.cast(hp.clone(), hd.clone()); }
  function buzz(a, ms) { for (const h of hands) try { h.src?.gamepad?.hapticActuators?.[0]?.pulse(clamp(a), ms); } catch { } }
  function updateHands(dt) { hands.forEach((h, i) => { if (!h.src) return; handPose(h); h.v.copy(hp).sub(h.last).divideScalar(Math.max(dt, .001)); h.last.copy(hp); h.cool -= dt; if (h.s.on) h.s.add(h.tip, h.tip.dot(h.R) * 1000, -h.tip.dot(h.U) * 1000, .004); else if (h.cool < 0 && S.stack.length && h.v.dot(hd) > 2.1 && !mana.on) shoot(h); if (i === mainHand || !hands[mainHand].src) { const A = ctx.aim; A.o.copy(hp); A.d.lerp(hd, 1 - Math.exp(-16 * dt)).normalize(); A.a.copy(A.d); A.c.copy(hp); } }); }
  // VR用の掲示：札（左）と吹き出し
  const board = (w, h, cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const t = new THREE.CanvasTexture(c); t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.visible = false; m.renderOrder = 17; scene.add(m); return { m, g: c.getContext('2d'), t, w: cw, h: ch }; };
  const panel = board(2.1, 1.316, 1200, 752), talk = board(1.6, .556, 1024, 356), sign = board(3.2, 1.108, 1300, 450); panel.m.position.set(-2.15, 1.5, -3.1); panel.m.rotation.set(-.06, .55, 0); talk.m.position.set(1.62, 1.86, -3.6); talk.m.rotation.y = -.3; sign.m.position.set(0, 3.7, -5.4);
  const wrap = (g, t, x, y, w, lh) => { let l = '', n = 0; for (const c of t) { if (g.measureText(l + c).width > w && !'、。！？…」'.includes(c)) { g.fillText(l, x, y + n++ * lh); l = c; } else l += c; } g.fillText(l, x, y + n * lh); };
  function drawHud() {
    hudDirty = false; { const { g, w, h } = panel; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(28,39,87,.9)'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 44); g.fill(); g.strokeStyle = '#ffc94f'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '84px "Yuji Boku"'; g.fillText($('wname').textContent, 56, 86); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(56, 150, 420, 22); g.fillStyle = mana.dry ? '#ff7a6a' : '#8fb4ff'; g.fillRect(56, 150, 4.2 * mana.ink, 22); g.fillStyle = '#ffe48a'; g.fillRect(56, 176, 4.2 * mana.light, 8); g.fillStyle = '#fff'; g.font = '700 44px "Zen Kaku Gothic New"'; g.textAlign = 'right'; g.fillText(`灯 ${S.lives} / 5`, w - 56, 62); g.fillText(`還した願い ${S.wishes}`, w - 56, 122); g.textAlign = 'left'; ORDER.forEach((id, i) => { const x = 60 + (i % 3) * 372, y = 236 + (i > 2 ? 150 : 0), on = sheetOn.includes(id); g.globalAlpha = on ? 1 : .25; g.save(); g.translate(x + 46, y); trace(g, GLYPHS[id].line, 40); g.strokeStyle = GLYPHS[id].color; g.lineWidth = 11; g.lineJoin = g.lineCap = 'round'; g.stroke(); g.restore(); g.fillStyle = '#fff'; g.font = '62px "Yuji Boku"'; g.fillText(GLYPHS[id].kanji, x + 108, y - 4); g.font = '700 31px "Zen Kaku Gothic New"'; g.fillText(GLYPHS[id].hint, x + 178, y); g.globalAlpha = 1; }); g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.roundRect(50, 480, w - 100, 210, 30); g.fill(); S.stack.forEach((it, i) => { g.save(); g.translate(150 + i * 160, 585); trace(g, GLYPHS[it.id].line, 52); g.strokeStyle = GLYPHS[it.id].color; g.lineWidth = 14; g.lineJoin = g.lineCap = 'round'; g.stroke(); g.restore(); }); g.fillStyle = '#fff'; g.font = '74px "Yuji Boku"'; g.textAlign = 'right'; g.fillText(spellName(S.stack.map(x => x.id)) || (vrEnd ? 'トリガーで続ける' : ''), w - 90, 588); panel.t.needsUpdate = true; }
    { const { g, w, h } = talk; g.clearRect(0, 0, w, h); if (bubbleT > 0) { g.fillStyle = '#fff6e3'; g.strokeStyle = '#2a1c48'; g.lineWidth = 9; g.beginPath(); g.roundRect(8, 8, w - 16, h - 60, 56); g.fill(); g.stroke(); g.beginPath(); g.moveTo(330, h - 56); g.lineTo(300, h - 8); g.lineTo(400, h - 56); g.fill(); g.fillStyle = '#2a1c48'; g.font = '700 50px "Zen Kaku Gothic New"'; g.textAlign = 'left'; g.textBaseline = 'top'; wrap(g, bubbleMsg, 52, 48, w - 104, 70); } talk.t.needsUpdate = true; }
    { const { g, w, h } = sign; g.clearRect(0, 0, w, h); const t = vrEnd ? [vrEnd === 'won' ? '夜が、星で満ちた' : '灯が、ひとやすみ', 'トリガーを引いて、' + (vrEnd === 'won' ? 'もう一夜' : 'この刻からもう一度'), 9] : banner; if (t) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = `${Math.min(170, 1150 / t[0].length)}px "Yuji Boku"`; g.strokeStyle = '#1c2757'; g.lineWidth = 26; g.strokeText(t[0], w / 2, 170); g.fillStyle = '#fff'; g.fillText(t[0], w / 2, 170); if (t[1]) { g.font = '700 58px "Zen Kaku Gothic New"'; g.lineWidth = 16; g.strokeText(t[1], w / 2, 330); g.fillStyle = '#ffe48a'; g.fillText(t[1], w / 2, 330); } } sign.t.needsUpdate = true; }
  }
  let vrOK = false; const xrWhy = () => !navigator.xr ? (isSecureContext ? 'このブラウザはVR（WebXR）に対応していないようです。Meta Quest などのヘッドセットの中のブラウザで、このゲームのページを開いてください。' : 'VRには https:// のページが必要です。') : window.top === window ? 'VRヘッドセットが見つかりません。Meta Quest などのヘッドセットの中のブラウザで、このページを開いてください。PCにつないでいる場合は、つなぎ直してからもう一度お試しください。' : 'VRヘッドセットが見つからないか、このページの表示枠がVRの起動を許可していません。ヘッドセットの中のブラウザで開いてもこの表示が出る場合は、ゲームのファイル一式を自分のhttpsサイト（GitHub Pages など）に置くと、VRで始められます。';
  try { vrOK = !!await navigator.xr?.isSessionSupported('immersive-vr'); } catch { }
  $('vr').onclick = async () => { audio.start(); if (!navigator.xr) { $('vrmsg').textContent = xrWhy(); openDialog('dvr'); return; } try { const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'] }); renderer.xr.setFoveation?.(1); await renderer.xr.setSession(s); enterVR(); s.addEventListener('end', leaveVR); } catch (e) { $('vrmsg').textContent = xrWhy(); openDialog('dvr'); } };
  renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
  function enterVR() { rig.position.set(0, 0, .5); camera.position.set(0, 1.6, 0); camera.quaternion.identity(); for (const b of [panel, talk, sign]) b.m.visible = true; brush.visible = false; hudDirty = true; begin(0); }
  function leaveVR() { rig.position.set(0, 0, 0); for (const b of [panel, talk, sign]) b.m.visible = false; vrEnd = null; for (const h of hands) { h.s.on = false; h.s.r.clear(); } resize(); toTitle(); }

  // ── 画面の切りかえ ──
  function openDialog(id) { const d = $(id); d.showModal(); d.querySelector('h2').focus(); d.scrollTop = 0; }
  const menu = makeMenu({ $, store, found: () => S.found, audio, ally: { chiyo: '灯わけ', shizuku: '水鏡', tokiwa: ALLYNAME.tokiwa, subaru: ALLYNAME.subaru }, form: { get: () => adv?.on ? chiyo.form : store.get('form', store.get('adv', null)?.done?.end ? 'human' : 'crane'), set: async f => { store.set('form', f); if (adv?.on) await adv.A.form(f); else BUDDY.set(f, BUDDY.named); } } });
  function begin(wave) { vrEnd = null; chiyo.turn(store.get('form', 'crane')); game.begin(cfg.level, wave); refresh(); canvas.focus?.(); }
  function toTitle() { if (adv?.active) { adv.stop(); chiyo.root.position.set(1.35, 0, -3.85); chiyo.av.visible(true); chiyo.av.stop(); chiyo.av.speed = 0; chiyo.av.reset = true; $('sheet').querySelectorAll('li').forEach(l => l.classList.remove('on')); resize(); cam.p.copy(P.set(.80, 1.20, -2.88)); } chiyo.turn('crane').then(() => { if (view === 'title') chiyo.face(-1.3); }); look = null; down = null; game.reset(); sky.setTime(0); stage.state.lives = 5; audio.level(0); bubbleT = 0; guideId = null; guide.clear(); view = 'title'; paused = false; nameTag(); chiyo.face(-1.3); chiyo.base = 'smile'; ui.show('title'); }
  function openPause(t) { paused = true; audio.pause(true); menu.open(typeof t === 'string' ? t : 'help', true); }
  // 島の冒険：はじめて歩くときに、島と人びとを読み込む
  async function walk(fresh, rk) {
    audio.start(); loading = true; let p = 0, m = ''; ui.show('load'); const tick = (v, msg) => { p = v ?? Math.min(p + 4, 50); if (msg) m = msg; return tickLoad(p, m); }; await tick(2, '島をひろげています');
    try { adv ||= makeAdv(ctx); chiyo.hop(9); view = 'adv'; bubbleT = 0; guideId = null; guide.clear(); brush.visible = false; stage.state.lives = 0; await adv.start(fresh, tick, rk); refresh(); if (hot) window.__g.adv = adv; if (tier) adv.world.grass([1, .55, .3, .2][tier]); } catch (e) { console.error(e); try { adv?.stop(); } catch { } $('loadmsg').textContent = '島の読み込みに失敗しました。ページを読み込み直してください。'; return; } loading = false; prev = performance.now(); canvas.focus?.();
  }
  $('walk').onclick = () => { audio.start(); const old = store.get('adv', null); if (!old?.done?.wake) { walk(true); return; } $('walkmsg').textContent = `前回の旅：見つけた紋 ${old.known.length} / 6　還した願い ${old.wishes}${old.done.end ? '　（結末を見た）' : ''}`; $('dwalk').returnValue = ''; openDialog('dwalk'); };
  $('dwalk').addEventListener('close', () => { const v = $('dwalk').returnValue; if (v) walk(v === 'new'); });
  // 終わりのあとの戦い：段をえらぶ
  let rk = 1, rkHome = false; const mmss = t => `${Math.floor(t / 60)}分${String(Math.floor(t % 60)).padStart(2, '0')}秒`;
  function rankView() { const r = { top: 0, n: 0, best: {}, ...store.get('raid', {}) }, open = Math.min(10, r.top + 1); rk = Math.max(1, Math.min(rk, open)); $('rkn').textContent = RANKN[rk] + 'の段'; $('rkm').disabled = rk <= 1; $('rkp').disabled = rk >= open; const b = r.best[rk]; $('rkb').textContent = b ? `最短 ${mmss(b.t)}　評「${b.g}」` : 'まだ、越えていない'; $('rkpz').innerHTML = PRIZE.map(([k, n, x]) => `<li class="${r.top >= k ? 'on' : ''}"><b>${RANKN[k]}の段</b><span>${n}<small>${x}</small></span></li>`).join(''); }
  ctx.raidMenu = home => { rkHome = !!home; rk = Math.min(10, (store.get('raid', {}).top || 0) + 1); rankView(); $('rkmsg').textContent = home || store.get('adv', null)?.done?.end ? '灯は三度まで継げます。八分のうちに、千の夜をほどいてください。' : '物語の結末のあとに待つ戦いです。六つの紋と仲間をそろえた状態で、先に試せます。物語の旅には影響しません。'; $('draid').returnValue = ''; openDialog('draid'); };
  ctx.title = () => toTitle(); $('rkm').onclick = () => { rk--; rankView(); audio.ui(); }; $('rkp').onclick = () => { rk++; rankView(); audio.ui(); }; $('raid').onclick = () => { audio.start(); ctx.raidMenu(false); };
  $('draid').addEventListener('close', () => { if ($('draid').returnValue !== 'go') return; if (rkHome) adv.raidGo(rk, true); else walk(false, rk); });
  const nameTag = () => { const t = store.get('raid', {}).top || 0, e = $('titlename'); e.textContent = t >= 10 ? '満天の結び手' : t >= 5 ? '千夜の結び手' : ''; e.hidden = t < 5; }; nameTag();
  // 物語の中の「守りの夜」：一夜だけ星見台で戦う
  ctx.defence = (w, ready) => new Promise(res => {
    const light = mana.light, max = mana.max; body.classList.remove('adv'); chiyo.root.position.set(1.35, 0, -3.85); chiyo.av.visible(true); chiyo.av.stop(); chiyo.av.speed = 0; chiyo.av.reset = true; chiyo.face(0); view = 'play'; resize(); game.begin(cfg.level, w); mana.max = 100; mana.light = light; cam.p.set(0, 1.62, .9); cam.l.set(0, 3.25, -10);
    S.only = won => { S.only = null; const l = mana.light; game.reset(); stage.state.lives = 0; mana.max = max; mana.reset(true); mana.light = l; guideId = null; guide.clear(); bubbleT = 0; view = 'adv'; ui.dirty = true; res(won); }; refresh(); ready(); });
  $('start').onclick = () => { audio.start(); begin(0); }; $('pause').onclick = () => openPause(); $('bookb').onclick = () => { if (!adv?.busy) openPause('book'); }; $('menu').addEventListener('close', () => { if (paused) { paused = false; audio.pause(false); } }); $('quit').onclick = () => { menu.close(); toTitle(); };
  $('conf').onclick = () => { audio.start(); audio.ui(); menu.open('help'); };
  $('book').onclick = () => { audio.start(); audio.ui(); menu.open('book'); };
  $('again').onclick = () => begin(S.phase === 'lost' ? S.wave : 0); $('home').onclick = toTitle; $('gaze').onclick = () => ui.show('gaze'); $('back').onclick = () => ui.show('result');
  $('vol').value = cfg.vol; $('vol').oninput = e => { cfg.vol = +e.target.value; store.set('vol', cfg.vol); audio.volume(cfg.vol / 100); }; audio.volume(cfg.vol / 100); $('calm').checked = cfg.calm; $('calm').onchange = e => { cfg.calm = e.target.checked; store.set('calm', cfg.calm); };
  for (const r of document.querySelectorAll('#level input')) { r.checked = r.value === cfg.level; r.onchange = () => { cfg.level = r.value; store.set('level', r.value); }; }
  addEventListener('blur', () => { if (pen.on) { pen.on = false; pen.r.clear(); down = null; } });

  // ── カメラ ──
  const cam = { p: v3(.3, 1.3, -1.2), l: v3(.86, 1.3, -3.85) }, P = v3(), L = v3(), tall = () => camera.aspect < 1;
  function moveCam(dt, t) {
    if (view === 'title') { if (tall()) { P.set(1.18 + Math.sin(t * .22) * .08, 1.32, -2.05); L.set(1.24, .98, -3.85); } else { P.set(.84 + Math.sin(t * .22) * .07, 1.21 + Math.sin(t * .3) * .02, -2.80); L.set(.99 - clamp((camera.aspect - 1.78) * 1.2, 0, .4), 1.10, -3.85); } }
    else if (view === 'sky') { P.set(0, 6.2, -2.5); L.set(tall() ? 0 : 1.6, 13.2 + Math.sin(t * .1) * .5, -13); }
    else { P.set(0, 1.62, tall() ? 1.5 : .9); L.set(0, tall() ? 3.0 : 3.25, -10); }
    const k = 1 - Math.exp(-(view === 'sky' ? .8 : 2.4) * dt); cam.p.lerp(P, k); cam.l.lerp(L, k); if (!strokes[2].on && !touch) par.lerp(ptr, 1 - Math.exp(-3 * dt)); camera.position.copy(cam.p); camera.lookAt(cam.l); if (view !== 'title') { camera.rotateY(-par.x * .055); camera.rotateX(par.y * .03); }
    shakeCam(dt, t);
  }
  function shakeCam(dt, t) {
    shakeA *= Math.exp(-7 * dt); if (shakeA > .0005) { camera.rotateZ(Math.sin(t * 71) * shakeA * .5); camera.rotateX(Math.sin(t * 93) * shakeA * .5); camera.rotateY(Math.cos(t * 83) * shakeA * .4); } camera.updateMatrixWorld();
  }

  // 溜めている陣へ、光が集まってくる
  const chP = v3(), chA = v3(), chB = v3();
  function charm(dt, t) { const A = ctx.aim, k = mana.k, n = Math.random() < (.35 + k) * dt * 90 ? 2 + mana.lv : 0, st = mode().S.stack; if (!st.length) return; chP.copy(A.c).addScaledVector(A.a, ctx.slot(0)[0]); for (let i = 0; i < n; i++) { const R = ctx.vr() ? .4 : 1.0; chA.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(R * rand(.7, 1.3)); chB.copy(chA).multiplyScalar(-2.1); fx.P.emit(chA.add(chP), chB, { color: Math.random() < .5 ? '#fff' : GLYPHS[st[i % st.length].id].color, size: (ctx.vr() ? .5 : 1) * rand(.02, .05 + mana.lv * .015), life: .42, frame: 1, spin: 4 }); } if (mana.heat > .1) ctx.shake(mana.heat * .012); if (ctx.vr() && Math.random() < .3) { buzz(.1 + k * .3, 20); hudDirty = true; } audio.chargeK?.(k + mana.heat * .5); }

  // 歩きながら描いても、線が画面の同じ場所に残るように
  function reink() { if (!pen.on || pen.p3.length < 2) return; pen.p2.forEach(([x, y], i) => { ray.setFromCamera(gP2.set(x / W * 2 - 1, 1 - y / H * 2), camera); ray.ray.at(D0, pen.p3[i]); }); const n = pen.p3.length; pen.r.set(pen.p3, (u, i) => (pen.w[i] || 1) * Math.min(1, (i + 1) / 5) * Math.min(1, (n - i + 2) / 6)); } const gP2 = new THREE.Vector2();

  // ── ひとコマ ──
  const sunAt = v3(), head = v3(), hLook = v3(), bub = $('bubble'); let slowN = 0, fastN = 0, hot = false;
  // 重いときは、画質を段階的に下げる（草の数 → 光の処理 → 解像度）
  let tier = 0; function setTier(n) { tier = n; adv?.world?.grass([1, .55, .3, .2][n]); PX.hq = n < 2; } function easier() { if (q > 1.05) { q = Math.max(1, q * .8); resize(); } else if (tier < 2) setTier(tier + 1); else if (q > .6) { q = Math.max(.6, q * .82); resize(); } else if (tier < 3) setTier(3); }
  if (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 700) { setTier(1); q = Math.min(q, 1.5); resize(); }
  function frame() {
    if (loading) { prev = performance.now(); return; }
    const now = performance.now(), ms = now - prev; prev = now; let dt = clamp(ms / 1000, .001, .05); if (window.__step) dt = window.__step; const vr = ctx.vr();
    if (!vr && !hot) { if (ms > 26) slowN++; else if (ms < 13) fastN++; if (slowN + fastN > 90) { if (slowN > 60) easier(); slowN = fastN = 0; } }
    if (!paused || vr) {
      G.uTime.value += dt; const t = G.uTime.value; G.uDith.value = adv?.on ? 1 : 0; if (vr) { camera.getWorldPosition(eye); updateHands(dt); } else { if (!adv?.on) moveCam(dt, t); else reink(); eye.copy(camera.position); aimWeb(); }
      holdPen(dt); gauge(); const isA = adv?.on, sdt = isA ? adv.update(dt) : game.update(dt); if (mana.on && !paused) charm(dt, t); fx.update(sdt); stage.update(dt, t); if (isA) { shakeCam(dt, t); eye.copy(camera.position); } else { chiyo.av.show = view === 'title'; const q = chiyo.root.position, n = camera.aspect < 1, X = view === 'title' || vr ? 1.35 : n ? 1.02 : 1.9, k = 1 - Math.exp(-1.8 * dt); q.x += (X - q.x) * k; q.z += ((view === 'title' || vr ? -3.85 : n ? -4.1 : -3.75) - q.z) * k; } if (!isA) chiyo.update(dt, t, view === 'title' || ui.talking || view === 'sky' ? eye : hLook.set(ctx.aim.c.x + ctx.aim.a.x * 30, 3 + ctx.aim.a.y * 30, -30)); drawGuide(dt);
      for (const s of strokes) { if (s.fade > 0) { s.fade -= dt * 3; s.r.u.uA.value = Math.max(0, s.fade); if (s.fade <= 0) s.r.clear(); } } G.uFlash.value.multiplyScalar(Math.exp(-5 * dt)); if (ui.dirty) refresh();
      if (bubbleT > 0) { bubbleT -= dt; if (bubbleT <= 0) hudDirty = true; } if (banner && (banner[2] -= dt) < 0) { banner = null; hudDirty = true; }
      if (!vr) { brush.visible = adv?.on ? !adv.busy && (pen.on || !touch && !look && adv.wantDraw()) : ['play', 'boss', 'rest'].includes(S.phase) && (!touch || pen.on); if (brush.visible) { brush.position.copy(ray.ray.at(D0, v3())); brush.quaternion.copy(camera.quaternion); brush.rotateZ(-.7); brush.rotateX(.55); brush.scale.setScalar(.72); brush.userData.h.scale.setScalar(pen.on ? .17 : .09); }
        const show = bubbleT > 0 && view !== 'title' && body.dataset.view !== 'result'; bub.classList.toggle('on', show); if (show) { let x, y; if (adv?.on && adv.raid?.on) { const v = camera.aspect < 1; x = v ? W * .41 : W * .2; y = v ? H * .735 : H * .70; bub.style.setProperty('--tail', '50%'); } else if (view === 'sky') { x = W / 2; y = H * .86; bub.style.setProperty('--tail', '50%'); } else { chiyo.av.headPos(head); head.y += .34; const bk = camera.worldToLocal(chP.copy(head)).z > 0; head.project(camera); if (bk) { head.x = -.9; head.y = -.1; } x = (head.x * .5 + .5) * W; y = (.5 - head.y * .5) * H; } const bw = bub.offsetWidth, bh = bub.offsetHeight, bx = clamp(x - bw * .4, 10, W - bw - 10); bub.style.transform = `translate(${bx}px, ${clamp(y - bh - 14, 70, H - bh - 20)}px)`; bub.style.setProperty('--tail', clamp(x - bx, 26, bw - 26) + 'px'); }
        impT = Math.max(0, impT - dt); post.imp.value = impT > 0 ? impT / .15 : 0; cutT = Math.max(0, cutT - dt / .95); post.cutK.value = cutT > 0 ? 1 - cutT : 0; lineA = Math.max(0, lineA - dt * 2.4); post.lines.value = lineA; flashA = Math.max(0, flashA - dt * .9); post.flash.value = flashA; { const k = adv?.on ? adv.sky : S.sky; post.dusk.value = Math.max(0, 1 - Math.abs(k < .5 ? k : 1 - k) * 3); } if (!adv?.on) { post.dof.value = damp(post.dof.value, view === 'title' ? .75 : 0, 3, dt); post.foc.value = view === 'title' ? 1.6 : 8; } }
      else if (hudDirty) { drawHud(); }
    }
    if (window.__skip) return;
    if (vr) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    renderer.xr.enabled = false; const isA = adv?.on, who = isA ? adv.pl.av : chiyo.av; if (isA) { camera.getWorldDirection(sunAt); sunAt.y = 0; sunAt.normalize().multiplyScalar(13).add(adv.cam.shot ? adv.cam.shot.l : adv.pl.p); sun.render(scene, sunAt, adv.cam.shot?.dof ? 9 : 27, .85); } else sun.render(scene, sunAt.set(.2, .8, -3), 7.5, .82); if (cutT > 0) { who.blinkT = Math.max(who.blinkT, .5); who.bones.head.updateWorldMatrix(true, false); head.setFromMatrixPosition(who.bones.head.matrixWorld); const f = who.own.uHF.value.clone(), r = who.own.uHR.value, up = v3().crossVectors(f, r); if (up.y < 0) up.negate(); if (who.beak) f.multiplyScalar(.45).add(r).normalize(); else f.addScaledVector(r, .16).normalize(); cutCam.up.copy(up); head.addScaledVector(up, who.beak ? .05 : .076); cutCam.position.copy(head).addScaledVector(f, .56); cutCam.lookAt(head); renderer.setClearColor(0, 0); renderer.setRenderTarget(cut); renderer.clear(); const fogD = G.uFog.value; renderer.render(scene, cutCam); }
    PX.render(); renderer.xr.enabled = true;
  }
  await tickLoad(92, '雲をうかべています'); chiyo.face(-1.3); moveCam(10, 0); eye.copy(camera.position); renderer.compile(scene, camera); await tickLoad(100); hot = location.hash === '#test'; if (hot) window.__g = { game, S, fx, ctx, renderer, scene, camera, frame, hands, byKey, G, sky, chiyo, drawHud, panel, talk, sign, set(o) { ({ impT, cutT } = { impT, cutT, ...o }); }, GLYPHS, THREE, q: () => q };
  ui.show('title'); renderer.setAnimationLoop(frame);
}
boot().catch(e => { console.error(e); $('loadmsg').textContent = '準備の途中で止まりました。ページを読み込み直してください。'; });
