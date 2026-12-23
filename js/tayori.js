// 便り：式神の絵とひとことを、リンクの # のうしろに入れて送る。サーバーは使わない
//  受けとった文字列はすべて疑ってかかり、長さ・範囲を確かめてから使う（画面には textContent だけで出す）
import { ALPHA, WIDTH, INKS, tidy, cleanText } from './shiki.js';

const c1 = n => ALPHA[n & 63], cN = (n, k) => { let s = ''; for (let i = k - 1; i >= 0; i--) s += c1(n >> (6 * i)); return s; };
const text = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const untext = s => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
export const MAXMSG = 40, MAXBY = 10;

export function pack({ d, by = '', msg = '', ch = null }) {
  d = tidy(d); const P = p => cN(Math.round(p[0] * 511) << 9 | Math.round(p[1] * 511), 3); let s = '1' + c1(d.s.length); for (const k of d.s) s += c1(k.c * 3 + k.w) + cN(k.p.length, 2) + k.p.map(P).join('');
  s += c1(d.e.length); for (const e of d.e) s += P(e) + cN(Math.round(e[2] * 511), 2); const T = [d.n, cleanText(by, MAXBY), cleanText(msg, MAXMSG)]; return s + '.' + text(T) + (ch ? '.' + [ch.s, ch.k, ch.p, ch.w].map(v => Math.max(0, Math.round(v)).toString(36)).join('_') : '');
}
export function unpack(code) {
  try {
    code = String(code).trim().replace(/^.*[#&]tayori=/s, ''); if (code.length > 2400 || !/^1[\w-]{8,1700}\.[\w-]{4,640}(\.[0-9a-z]{1,7}(_[0-9a-z]{1,7}){3})?$/.test(code)) return null;
    const [A, B, C] = code.split('.'); let i = 1; const n = k => { let v = 0; while (k--) { const q = ALPHA.indexOf(A[i++]); if (q < 0) throw 0; v = v << 6 | q; } return v; }, P = () => { const v = n(3); return [(v >> 9) / 511, (v & 511) / 511]; };
    const d = { s: [], e: [] }, S = n(1); if (!S || S > 40) return null; for (let k = 0; k < S; k++) { const cw = n(1), L = n(2), c = Math.floor(cw / 3), w = cw % 3; if (!INKS[c] || !WIDTH[w] || !L || L > 400) return null; d.s.push({ c, w, p: Array.from({ length: L }, P) }); }
    const E = n(1); if (E > 12) return null; for (let k = 0; k < E; k++) { const [x, y] = P(); d.e.push([x, y, n(2) / 511]); } if (i !== A.length) return null; if (!E) d.x = 1;
    const T = untext(B); if (!Array.isArray(T) || T.length !== 3 || T.some(t => typeof t !== 'string')) return null; d.n = T[0]; let ch = null; if (C) { const [s, k, p, w] = C.split('_').map(v => parseInt(v, 36)); if (s > 0 && s <= 99991231 && k <= 9999 && w <= 999 && p <= 99999999) ch = { s, k, p, w }; }
    return { d: tidy(d), by: cleanText(T[1], MAXBY), msg: cleanText(T[2], MAXMSG), ch };
  } catch { return null; }
}
// 送り先のアドレス：自分のサイトで開いていればその場所、額縁の中（claude.ai など）なら公開ページ
export function linkFor(code) { const home = document.querySelector('meta[name="game:home"]')?.content, here = location.origin + location.pathname; return (window.top === window && /^https:/.test(here) || !home ? here : home) + '#tayori=' + code; }
