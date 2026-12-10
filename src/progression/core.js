const PR = { lv: 1, xp: 0, gold: GOLD.start, goldAcc: 0, items: [], augs: [], bonus: {}, queue: [], offer: null, rerolls: 0, rerollBuys: 0, augBuys: 0, itemLv: {}, t: {}, base: null, gaReady: 0 };
let ST = Object.fromEntries(Object.keys(STAT_NAMES).map((k) => [k, 0])); // chỉ số tổng (cấp + đồ + lõi)
let HIT_SRC = 'skill'; // nguồn sát thương đang xử lý: atk (đòn đánh) | skill | aug (lõi/trang bị, không kích hoạt lõi khác)
function withSrc(src, fn) { const p = HIT_SRC; HIT_SRC = src; try { return fn(); } finally { HIT_SRC = p; } }
const hasAug = (k) => PR.augs.includes(k);
const hasItem = (id) => PR.items.includes(id);
const pct = (k) => (ST[k] || 0) / 100;
// sát thương 1 đòn đánh hiện tại: thước đo cho sát thương của lõi / trang bị
const AD = () => (PR.base?.dmg || CFG.attack.damage) * (1 + pct('dmg') + pct('atk'));
// hồi chiêu riêng của lõi: trả true nếu sẵn sàng (và bắt đầu đếm lại)
function ready(key, cd) { if ((PR.t[key] ?? -1e9) > gameTime) return false; PR.t[key] = gameTime + cd; return true; }
const until = (key) => (PR.t[key] ?? 0) > gameTime;
function nearEnemies(pos, r, n = 99, skip = null) {
  return enemies.filter((e) => !e.dying && e !== skip && horizDist(e.pos, pos) < r + e.def.r)
    .sort((a, b) => horizDist(a.pos, pos) - horizDist(b.pos, pos)).slice(0, n);
}
const chest = (e) => e.pos.clone().setY(e.pos.y + e.baseY);
function augMissile(from, e, dmg, color = 0xff9a3a, o = {}) {
  spawnProj({ owner: 'player', kind: 'aug', pos: from.clone(), dir: chest(e).sub(from).normalize(), speed: 28, radius: 0.13, dmg, color, homing: e, range: 60, ...o });
}
// % máu quái cho lõi / trang bị: rồng (boss) tính như quái tối đa 2500 máu, tránh xoá máu boss quá nhanh
const pctHp = (e, f, cur = false) => f * Math.min(cur ? e.hp : e.maxHp, e.def.boss || e.def.vb ? 2500 : Infinity);
function augHit(e, dmg, crit = false, label = '') { withSrc('aug', () => damageEnemy(e, dmg, crit, label)); }
// zap (tia sét) nằm ở phần VFX phía trên
function burn(e, dps, T, stack = false) {
  const cur = e.burn?.t > 0 ? e.burn.dps : 0;
  e.burn = { dps: stack ? cur + dps : Math.max(cur, dps), t: T, acc: e.burn?.acc || 0 };
}
function healP(n) {
  if (P.state === 'dead' || !(n > 0)) return;
  n *= 1 + pct('healAmp');
  const max = CFG.player.hp, over = P.hp + n - max;
  P.healFx = (P.healFx || 0) + Math.min(n, max - P.hp); // VFX hồi máu (updateStatusFx)
  P.hp = Math.min(max, P.hp + n);
  if (over > 0 && hasItem(3072)) addShield(Math.min(over, max * 0.25 - (P.shield || 0)), 6); // Huyết Kiếm: hồi thừa -> khiên
}
function addShield(v, T) {
  if (!(v > 0)) return;
  P.shield = (P.shield || 0) + v * (1 + pct('healAmp'));
  P.shieldT = Math.max(P.shieldT || 0, T);
}
function statPacks(n, tier) {
  const PACK = { dmg: 6, as: 10, crit: 8, hp: 10, ms: 5, haste: 10, omni: 4 };
  const mult = { 1: 1, 4: 1.6, 8: 2.5 }[tier], got = [];
  for (let i = 0; i < n; i++) {
    const k = Object.keys(PACK)[(Math.random() * 7) | 0], v = Math.round(PACK[k] * mult);
    PR.bonus[k] = (PR.bonus[k] || 0) + v;
    got.push(`+${v}% ${STAT_NAMES[k]}`);
  }
  toast(got.join(' · '), TIER[tier].color);
}
function grantRandomAug(tier) {
  const pool = Object.keys(AUGS).filter((k) => (!tier || AUGS[k].r === tier) && !hasAug(k) && !AUGS[k].meta && augAllowed(k));
  if (pool.length) pickAug(pool[(Math.random() * pool.length) | 0], true);
}

// ---------- Lõi Công Nghệ ----------
// st: chỉ số cố định · dyn(): chỉ số theo tình huống · onHit(e, dmg, crit, src) · onCast(slot) · onKill(e)
// onHurt(dmg) -> dmg mới · afterHurt() · onDeath() · update(dt) · onPick() · dmgMult(e)