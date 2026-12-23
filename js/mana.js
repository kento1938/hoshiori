// 墨（マナ）・溜め・星あかり。守りの夜と島の冒険の両方で使う
//  墨　　：紋を描くと減る。尽きると「墨をする」あいだ無防備になる
//  溜め　：重ねた陣を押さえて三段まで太らせる。輪が閉じる瞬間に放つと会心。欲ばると暴発
//  星あかり：戦うほど満ち、満ちると奥義
import { clamp } from './util.js';

export const DEPTH = { easy: { cost: 9, regen: 12, burn: 5, over: 4.4, win: .26 }, normal: { cost: 13, regen: 9.5, burn: 7, over: 3.7, win: .19 }, hard: { cost: 15, regen: 8, burn: 8.5, over: 3.25, win: .15 } };
export const STEPS = [.7, 1.5, 2.45], LVNAME = ['', '一重', '二重', '三重'];
export function makeMana(cb = {}) {
  const M = {
    ink: 100, max: 100, dry: false, light: 0, on: false, t: 0, lv: 0, d: DEPTH.normal, idle: 0, starve: false, full: false,
    depth(l) { M.d = DEPTH[l] || DEPTH.normal; }, reset(keep) { M.ink = M.max; M.dry = false; M.on = false; M.t = M.lv = 0; if (!keep) { M.light = 0; M.full = false; } },
    spend(k = 1) { // 紋をひとつ描く
      if (M.dry) { cb.dry?.(); return false; } M.ink -= M.d.cost * k; M.idle = 0; if (M.ink < M.d.cost * .6) { M.ink = Math.max(0, M.ink); M.dry = true; cb.empty?.(); } return true;
    },
    gain(n) { M.ink = clamp(M.ink + n, 0, M.max); if (M.dry && M.ink >= 46) { M.dry = false; cb.ready?.(); } },
    shine(n) { const was = M.light; M.light = clamp(M.light + n, 0, 100); if (was < 100 && M.light >= 100) cb.full?.(); },
    begin() { if (M.on) return; M.on = true; M.t = 0; M.lv = 0; M.starve = false; cb.begin?.(); },
    cancel() { if (!M.on) return; M.on = false; M.t = M.lv = 0; cb.end?.(); },
    // 放つ。輪が閉じた直後なら会心
    release() { const lv = M.lv, crit = lv > 0 && M.t - STEPS[lv - 1] < M.d.win + (M.extra || 0); M.on = false; M.t = M.lv = 0; cb.end?.(); return { lv, crit }; },
    get k() { return M.on ? clamp(M.t / STEPS[2]) : 0; }, get ring() { if (!M.on) return 0; const a = M.lv ? STEPS[M.lv - 1] : 0, b = STEPS[Math.min(2, M.lv)]; return M.lv > 2 ? 1 : clamp((M.t - a) / (b - a)); }, get heat() { return M.on && M.lv > 2 ? clamp((M.t - STEPS[2]) / (M.d.over - STEPS[2])) : 0; },
    update(dt, mul = 1) {
      if (M.on) {
        if (M.ink > 0) { M.ink = Math.max(0, M.ink - M.d.burn * dt); M.t += dt; } else if (!M.starve) { M.starve = true; cb.starve?.(); }
        while (M.lv < 3 && M.t >= STEPS[M.lv]) { M.lv++; cb.level?.(M.lv); }
        if (M.t > M.d.over) { M.on = false; M.t = M.lv = 0; M.ink = Math.max(0, M.ink - 24); if (M.ink < M.d.cost) M.dry = true; cb.end?.(); cb.over?.(); }
      } else { M.idle += dt; M.gain(M.d.regen * (M.dry ? 1.9 : M.idle > 1.2 ? 1.35 : 1) * mul * dt); }
    },
  };
  return M;
}
