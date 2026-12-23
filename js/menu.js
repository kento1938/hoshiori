// 帳面（魔導書・人びと・遊びかた・設定）と、小さな地図。どちらも画面のかざりは css と ui/ の画像が受けもつ
import { GLYPHS, iconSVG } from './glyph.js';
import { SPELLS } from './game.js';
import { BUDDY, CAST } from './story.js';

export const portrait = id => `url(${new URL(`../ui/p-${id === 'chiyo' && BUDDY.form === 'human' ? 'hiori' : id}.webp`, import.meta.url).href})`;
const WHO = { // 物語の核心にはふれない紹介文
  nagi: ['', '師匠に「島の願いを、折り直してこい」とだけ言われ、宵ノ浮島へ来た星折り師。口数は少ないが、だんごの感想は正直。', () => true],
  chiyo: ['灯わけ', '星見台で灯をまもる、千代紙の折り鶴。だれとでもすぐに仲よくなり、こまった顔を見すごせない。雨だけは苦手。', () => true],
  koharu: ['', '灯折りの里の茶屋の看板娘。色をなくしただんごを「おなやみだんご」と名づけて売っていた。', s => s.done?.village],
  shizuku: ['水鏡', '鏡ヶ池の巫女。「水は、うつすだけ」が口ぐせ。寝ぐせのことも、ちゃんと言わずに教えてくれる。', s => s.ally?.shizuku || s.done?.ice],
  tokiwa: ['', '千年杉のからくり工匠。機嫌と歯車のかみ合わせが悪いと「帰れ」と言うが、腕はたしか。', s => s.ally?.tokiwa || s.done?.bolt],
  subaru: ['', '風車の丘の天文係。昼はたいてい居眠りしていて、星の話になると目がさめる。', s => s.ally?.subaru || s.done?.wind],
  yosuga: ['', '墨染の塔のあるじ。むかし、ナギとおなじ仕事をしていた。', s => s.done?.night || s.done?.end],
};
const TITLE = { book: '魔導書', cast: '人びと', help: '遊びかた', set: '設定' };

export function makeMenu({ $, store, found, audio, ally = {}, form }) {
  const dlg = $('menu'), tabs = [...$('tabs').children]; let cur = '', bookSel = '', castSel = 'chiyo';
  const spells = () => Object.keys(SPELLS).filter(k => k !== 'heart' || found().has('heart')), adv = () => store.get('adv', null) || {};
  function spellPage() {
    const ks = spells(), F = found(), n = ks.filter(k => F.has(k)).length; $('csub').textContent = `重ねかたで、魔法の名が変わります。${n} / ${ks.length} 記しました。`; if (!bookSel) bookSel = ks.find(k => F.has(k) && k.includes('+')) || ks.find(k => F.has(k)) || ks[0];
    $('spells').innerHTML = ks.map(k => `<button data-k="${k}" class="${F.has(k) ? '' : 'no'}" aria-pressed="${k === bookSel}"><span>${k.split('+').map(i => iconSVG(i, 9)).join('')}</span>${F.has(k) ? SPELLS[k] : '？？？'}</button>`).join(''); for (const b of $('spells').children) b.onclick = () => { bookSel = b.dataset.k; audio.ui(); for (const q of $('spells').children) q.setAttribute('aria-pressed', q === b); detail(); }; detail();
  }
  function detail() {
    const ids = bookSel.split('+'), on = found().has(bookSel), uniq = [...new Set(ids)];
    $('spd').innerHTML = `<div class="orb">${ids.map((i, n) => `<i style="width:${[74, 50, 30][n]}%;height:${[74, 50, 30][n]}%">${iconSVG(i, 4 + n * 2)}</i>`).join('')}</div><div><h3>${on ? SPELLS[bookSel] : '？？？'}</h3><p class="rc">${ids.map(i => GLYPHS[i].kanji).join(' ＋ ')}</p><p>${on ? uniq.map(i => GLYPHS[i].hint).join('。') + '。' : 'まだ記していない魔法です。この順に紋を重ねると、名がわかります。'}</p></div>`;
  }
  function castPage() {
    const s = adv(), ids = Object.keys(WHO), met = ids.filter(i => WHO[i][2](s)).length; $('csub').textContent = `出会った人 ${met} / ${ids.length}`;
    $('castl').innerHTML = ids.map(i => { const ok = WHO[i][2](s); return `<button data-k="${i}" class="${ok ? '' : 'no'}" aria-pressed="${i === castSel}" style="--c:${ok ? CAST[i].c : '#2a3158'};--p:${portrait(i)}"><span>${ok ? CAST[i].name : '？？？'}</span></button>`; }).join(''); for (const b of $('castl').children) b.onclick = () => { castSel = b.dataset.k; audio.ui(); for (const q of $('castl').children) q.setAttribute('aria-pressed', q === b); person(); }; person();
  }
  function person() {
    const s = adv(), i = castSel, [, text, f] = WHO[i], ok = f(s), n = Math.min(5, s.bond?.[i] || 0), sk = ally[i]; $('castd').innerHTML = `<div class="fig ${ok ? '' : 'no'}" style="--p:${portrait(i)}"></div><div class="tx"><h3>${ok ? CAST[i].name : '？？？'}<small>${ok ? CAST[i].role : ''}</small></h3><p>${ok ? i === 'chiyo' && s.done?.end ? '灯を織る子、ヒオリ。千羽めの折り鶴に宿った、星見台の灯もり。雨はもう平気。だんごは三本いける。' : text : 'まだ出会っていません。島を歩いてさがしましょう。'}</p>${i === 'chiyo' ? '<div class="seg"></div>' : ''}${ok && sk ? `<p class="rc">仲間の技「${sk}」</p>` : ''}${ok && i !== 'nagi' ? `<div class="bd">絆${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(5 - n)}</div>` : ''}</div>`; segs();
  }
  // 相棒の姿えらび：折り鶴と、人の姿
  function segs() { const end = !!adv().done?.end, f = form?.get(), html = [['crane', '折り鶴'], ['human', '人の姿']].map(([k, n]) => `<button data-f="${k}" aria-pressed="${k === f}">${n}</button>`).join(''); for (const h of document.querySelectorAll('.seg')) { h.innerHTML = html; for (const b of h.children) b.onclick = async () => { if (b.dataset.f === form.get()) return; audio.ui(); h.classList.add('busy'); await form.set(b.dataset.f); h.classList.remove('busy'); if (cur === 'cast') castPage(); else segs(); }; } $('formnote').hidden = end; }
  function tab(t) { cur = t; for (const b of tabs) { const on = b.dataset.t === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('pg-' + b.dataset.t).hidden = !on; } if (!M.pause) $('ctitle').textContent = TITLE[t]; else $('ctitle').textContent = M.pause === true ? 'ひとやすみ' : TITLE[t]; $('csub').textContent = ''; if (t === 'book') spellPage(); if (t === 'cast') castPage(); if (t === 'set') segs(); $('pg-' + t).scrollTop = 0; }
  tabs.forEach((b, i) => { b.onclick = () => { audio.ui(); if (M.pause) M.pause = 1; tab(b.dataset.t); }; b.onkeydown = e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const q = tabs[(i + d + tabs.length) % tabs.length]; q.focus(); q.click(); }; });
  const M = { pause: false, open(t, pause) { M.pause = !!pause; $('resume').textContent = pause ? '続ける' : 'とじる'; $('quit').hidden = !pause; $('psnap').hidden = !pause; const A = document.body.classList.contains('adv'); for (const h of document.querySelectorAll('.hc')) h.hidden = pause ? h.dataset.h === 'raid' ? !document.body.classList.contains('raid') : (h.dataset.h === 'adv') !== A : false; tab(t); if (!dlg.open) dlg.showModal(); $('ctitle').focus(); }, close() { dlg.close(); } };
  $('resume').onclick = () => dlg.close(); return M;
}

// 小さな地図：北を上に、まわり四十歩ほどを写す
export function makeMini(cv) {
  const g = cv.getContext('2d'), n = cv.width, R = 46, k = n / 2 / R; let t = 0;
  return { draw(dt, { img, S, x, z, yaw, cam, lamps, goals, folk, foes }) { // img: 島全体の絵、S(x,z): 絵の上の場所
    if ((t -= dt) > 0) return; t = .08; const X = q => n / 2 - (q - x) * k, Z = q => n / 2 - (q - z) * k, [sx, sy] = S(x, z), w = img.width / 300 * R; g.fillStyle = '#c9bfd6'; g.fillRect(0, 0, n, n); g.drawImage(img, sx - w, sy - w, w * 2, w * 2, 0, 0, n, n);
    const q = g.createRadialGradient(n / 2, n / 2, n * .3, n / 2, n / 2, n * .5); q.addColorStop(0, '#0e153800'); q.addColorStop(1, '#0e1538a0'); g.fillStyle = q; g.fillRect(0, 0, n, n);
    g.save(); g.translate(n / 2, n / 2); g.rotate(-cam); const c = g.createRadialGradient(0, 0, 4, 0, 0, n * .30); c.addColorStop(0, '#ffffff90'); c.addColorStop(1, '#ffffff00'); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, n * .30, -Math.PI / 2 - .55, -Math.PI / 2 + .55); g.fill(); g.restore();
    const dot = (a, b, r, f, s) => { const px = X(a), pz = Z(b); if (Math.hypot(px - n / 2, pz - n / 2) > n * .47) return; g.beginPath(); g.arc(px, pz, r, 0, 7); g.fillStyle = f; g.fill(); if (s) { g.lineWidth = 2.5; g.strokeStyle = s; g.stroke(); } };
    for (const l of lamps) { if (l.on) dot(l.x, l.z, 11, '#ffb84a55'); dot(l.x, l.z, 5, l.on ? '#ffd98a' : '#6c6890', '#0e1538'); } for (const f of folk) dot(f.x, f.z, 6, '#fff', f.c); for (const e of foes) dot(e.x, e.z, 6, '#ff5a5a', '#3a0a1a');
    for (const o of goals) { let dx = X(o.x) - n / 2, dz = Z(o.z) - n / 2; const l = Math.hypot(dx, dz), m = n * .40; if (l > m) { dx *= m / l; dz *= m / l; } g.save(); g.translate(n / 2 + dx, n / 2 + dz); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 5 : 15; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fillStyle = o.main ? '#ffd27a' : '#e8e2f5'; g.strokeStyle = '#0e1538'; g.lineWidth = 3; g.stroke(); g.fill(); g.restore(); }
    g.save(); g.translate(n / 2, n / 2); g.rotate(-yaw); g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 6); g.lineTo(-12, 13); g.closePath(); g.fillStyle = '#6fb0ff'; g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore();
  } };
}
