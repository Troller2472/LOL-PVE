const ITEMS = {
  // ---------- cơ bản ----------
  1036: { n: 'Kiếm Dài', g: 350, basic: true, st: { dmg: 6 } },
  1042: { n: 'Dao Găm', g: 300, basic: true, st: { as: 12 } },
  1018: { n: 'Áo Choàng Nhanh Nhẹn', g: 600, basic: true, st: { crit: 15 } },
  1028: { n: 'Hồng Ngọc', g: 400, basic: true, st: { hp: 15 } },
  1029: { n: 'Áo Vải', g: 300, basic: true, st: { dr: 5 } },
  1053: { n: 'Huyết Trượng', g: 900, basic: true, st: { dmg: 8, ls: 8 } },
  1052: { n: 'Sách Khuếch Đại', g: 400, basic: true, st: { skill: 8 } },
  1026: { n: 'Gậy Bùng Nổ', g: 850, basic: true, st: { skill: 15 } },
  1058: { n: 'Gậy Quá Khổ', g: 1200, basic: true, st: { skill: 25 } },
  1031: { n: 'Giáp Lưới', g: 800, basic: true, st: { dr: 9 } },
  1011: { n: 'Đai Khổng Lồ', g: 900, basic: true, st: { hp: 25 } },
  3044: { n: 'Búa Gỗ', g: 1100, basic: true, st: { dmg: 6, hp: 12 } },
  3133: { n: 'Búa Chiến Caulfield', g: 1100, basic: true, st: { dmg: 8, haste: 10 } },
  // ---------- giày ----------
  1001: { n: 'Giày', g: 300, basic: true, boots: true, st: { ms: 8 } },
  3006: { n: 'Giày Cuồng Nộ', g: 1100, boots: true, from: [1001, 1042], st: { as: 25, ms: 12 } },
  3047: { n: 'Giày Thép Gai', g: 1200, boots: true, from: [1001, 1029], st: { dr: 12, ms: 12 } },
  3158: { n: 'Giày Khai Sáng Ionia', g: 950, boots: true, from: [1001], st: { haste: 20, ms: 12 } },
  3020: { n: 'Giày Pháp Sư', g: 1100, boots: true, from: [1001], st: { skill: 12, ms: 12 } },
  // ---------- xạ thủ ----------
  3031: { n: 'Vô Cực Kiếm', g: 3450, role: 'adc', from: [1036, 1018], st: { dmg: 30, crit: 25, critDmg: 40 } },
  3072: { n: 'Huyết Kiếm', g: 3400, role: 'adc', from: [1053, 1036], st: { dmg: 35, ls: 15 }, p: 'Hồi máu thừa chuyển thành khiên (tối đa 25% máu tối đa, giữ 6 giây).' },
  3153: { n: 'Gươm Của Vua Vô Danh', g: 3200, role: 'adc', from: [1053, 1042], st: { dmg: 15, as: 25, ls: 10 }, p: 'Đòn đánh gây thêm 6% máu hiện tại của quái.',
    onHit: (e, d, c, src) => { if (src === 'atk' && e.hp > 0) augHit(e, pctHp(e, 0.06, true)); } },
  3085: { n: 'Cuồng Cung Runaan', g: 2650, role: 'adc', from: [1042, 1018], st: { as: 40, crit: 25 }, p: 'Đòn đánh bắn thêm 2 tia vào quái trong 10m, mỗi tia 50% sát thương đòn đó.',
    onHit: (e, dmg, c, src) => { if (src !== 'atk' || !ready('runaan', 0.1)) return; for (const o of nearEnemies(e.pos, 10, 2, e)) augMissile(chest(e), o, dmg * 0.5, 0xb0ff8a); } },
  3094: { n: 'Đại Bác Liên Thanh', g: 2650, role: 'adc', from: [1042, 1018], st: { as: 35, crit: 25, ms: 4, range: 25 } },
  3036: { n: 'Nỏ Thần Dominik', g: 3000, role: 'adc', from: [1036, 1018], st: { dmg: 25, crit: 20 }, p: 'Đòn đánh gây thêm 25% sát thương lên quái tinh anh, Bùa Đỏ / Xanh và thủ lĩnh.',
    dmgMult: (e, src) => (src === 'atk' && (e.def.rank || e.def.mini) ? 1.25 : 1) },
  3046: { n: 'Ma Vũ Song Kiếm', g: 2600, role: 'adc', from: [1042, 1018], st: { as: 35, crit: 25, ms: 7 }, p: 'Hạ quái: +30% tốc độ đánh và +10% tốc chạy trong 3 giây.',
    onKill: () => { PR.t.pd = gameTime + 3; }, dyn: () => (until('pd') ? { as: 30, ms: 10 } : {}) },
  6672: { n: 'Đồ Sát Kraken', g: 3100, role: 'adc', from: [1036, 1042], st: { dmg: 20, as: 30 }, p: 'Mỗi đòn đánh thứ 3 gây thêm 20 + 60% ST đòn đánh.',
    onHit: (e, d, c, src) => { if (src !== 'atk') return; PR.t.krakenN = ((PR.t.krakenN || 0) + 1) % 3; if (!PR.t.krakenN) { zap(P.pos.clone().setY(1.6), chest(e), 0x6ae0ff); augHit(e, 20 + AD() * 0.6, true); } } },
  // ---------- đấu sĩ ----------
  3078: { n: 'Tam Hợp Kiếm', g: 3333, role: 'fighter', from: [1036, 1042, 1028], st: { dmg: 20, as: 30, hp: 20, haste: 20 }, p: 'Sau khi dùng kỹ năng, đòn đánh kế tiếp gây thêm 100% ST đòn đánh (hồi 1.5 giây).',
    onCast: () => { PR.t.sheen = gameTime + 10; },
    onHit: (e, d, c, src) => { if (src === 'atk' && until('sheen') && ready('sheenCd', 1.5)) { PR.t.sheen = 0; flash(chest(e), 0x9fd8ff, 0.7); augHit(e, AD(), true); } } },
  3071: { n: 'Rìu Đen', g: 3000, role: 'fighter', from: [1036, 1028], st: { dmg: 25, hp: 25, haste: 20 }, p: 'Mỗi đòn trúng làm quái nhận thêm 5% sát thương trong 5 giây (tối đa 5 lần = 25%).',
    onHit: (e) => { e.cleave = { n: Math.min(5, (e.cleave?.t > 0 ? e.cleave.n : 0) + 1), t: 5 }; } },
  3074: { n: 'Rìu Đại Mãng Xà', g: 3300, role: 'fighter', from: [1053, 1036], st: { dmg: 30, haste: 15, omni: 10 }, p: 'Đòn đánh chém lan 40% sát thương lên quái trong 3m quanh mục tiêu.',
    onHit: (e, dmg, c, src) => { if (src === 'atk') for (const o of nearEnemies(e.pos, 3, 6, e)) augHit(o, dmg * 0.4); } },
  3026: { n: 'Giáp Thiên Thần', g: 3200, role: 'fighter', from: [1036, 1029], st: { dmg: 20, dr: 15 }, p: 'Khi gục: hồi sinh tại chỗ với 40% máu tối đa (hồi 180 giây).' },
  3142: { n: 'Kiếm Ma Youmuu', g: 2800, role: 'fighter', from: [1036], st: { dmg: 25, haste: 15, ms: 5 }, p: '+20% tốc chạy khi không bị đánh trong 3 giây.',
    dyn: () => ({ ms: gameTime - P.lastHurt > 3 ? 20 : 0 }) },
  6333: { n: 'Vũ Điệu Tử Thần', g: 3300, role: 'fighter', from: [3133, 1031], st: { dmg: 25, dr: 10, haste: 15 }, p: 'Giảm thêm 12% sát thương nhận. Hạ quái: hồi 4% máu tối đa (hồi 0.5 giây).',
    onHurt: (d) => d * 0.88, onKill: () => { if (ready('dd', 0.5)) healP(CFG.player.hp * 0.04); } },
  3053: { n: 'Móng Vuốt Sterak', g: 3100, role: 'fighter', from: [1011, 3044], st: { hp: 35, dmg: 10 }, p: 'Khi máu dưới 35%: nhận khiên bằng 35% máu tối đa trong 4 giây (hồi 60 giây).',
    afterHurt: () => { if (P.hp < CFG.player.hp * 0.35 && P.state !== 'dead' && ready('sterak', 60)) { addShield(CFG.player.hp * 0.35, 4); shockwave(P.pos, 3, 0xffc070, 0.45); toast('Móng Vuốt Sterak!', '#ffc070'); } } },
  3748: { n: 'Rìu Mãng Xà Khổng Lồ', g: 3300, role: 'fighter', from: [3044, 1011], st: { dmg: 15, hp: 35 }, p: 'Đòn đánh gây thêm 10 + 2.5% máu tối đa lên mục tiêu, và 50% phần đó lên quái trong 3m.',
    onHit: (e, d, c, src) => { if (src !== 'atk') return; const b = 10 + CFG.player.hp * 0.025; augHit(e, b); for (const o of nearEnemies(e.pos, 3, 6, e)) augHit(o, b * 0.5); } },
  // ---------- đỡ đòn ----------
  3075: { n: 'Giáp Gai', g: 2700, role: 'tank', from: [1029, 1028], st: { hp: 20, dr: 20 }, p: 'Khi bị đánh: quái trong 3.5m nhận lại 30% sát thương đó.',
    afterHurt: (dmg) => { for (const e of nearEnemies(P.pos, 3.5)) augHit(e, dmg * 0.3); } },
  3083: { n: 'Giáp Máu Warmog', g: 3100, role: 'tank', from: [1011, 1028], st: { hp: 60, regen: 2 }, p: 'Hồi 2% máu tối đa mỗi giây.' },
  3065: { n: 'Giáp Tâm Linh', g: 2900, role: 'tank', from: [1028], st: { hp: 40, haste: 10, healAmp: 25 } },
  3068: { n: 'Khiên Thái Dương', g: 2700, role: 'tank', from: [1011, 1031], st: { hp: 30, dr: 12 }, p: 'Thiêu đốt quái trong 4m: mỗi giây gây 15 + 1.5% máu tối đa.',
    update: () => { if (!ready('sunfire', 0.5)) return; const ds = (15 + CFG.player.hp * 0.015) * 0.5; for (const e of nearEnemies(P.pos, 4, 12)) augHit(e, ds); } },
  3143: { n: 'Khiên Băng Randuin', g: 2700, role: 'tank', from: [1011, 1031], st: { hp: 25, dr: 18 }, p: 'Khi bị đánh: làm chậm 50% quái trong 4.5m trong 2 giây (hồi 3 giây).',
    afterHurt: () => { if (!ready('randuin', 3)) return; shockwave(P.pos, 4.5, 0x9fdcff, 0.45); for (const e of nearEnemies(P.pos, 4.5)) e.slowT = Math.max(e.slowT, 2); } },
  3110: { n: 'Tim Băng', g: 2500, role: 'tank', from: [1031], st: { dr: 16, haste: 20 }, p: 'Hào quang băng: quái trong 5m bị làm chậm 50%.',
    update: () => { if (ready('fheart', 0.25)) for (const e of nearEnemies(P.pos, 5, 20)) e.slowT = Math.max(e.slowT, 0.35); } },
  3742: { n: 'Giáp Liệt Sĩ', g: 2900, role: 'tank', from: [1011, 1031], st: { hp: 25, dr: 10, ms: 8 }, p: 'Mỗi 4 giây, đòn đánh kế tiếp gây thêm 30 + 5% máu tối đa và làm chậm 50% trong 1.5 giây.',
    onHit: (e, d, c, src) => {
      const x3 = itemX3(3742); // ★3: hồi 2s + hất lùi
      if (src !== 'atk' || !ready('dmp', x3 ? 2 : 4)) return;
      e.slowT = Math.max(e.slowT, 1.5); flash(chest(e), 0xffb060, 0.8);
      if (x3 && !e.def.boss && !e.def.vb) e.kb.set(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z).normalize().multiplyScalar(8);
      augHit(e, 30 + CFG.player.hp * 0.05, true);
    } },
  6665: { n: "Jak'Sho Vạn Biến", g: 3200, role: 'tank', from: [1011, 1031], st: { hp: 30, dr: 10 }, p: 'Đang giao tranh (bị đánh trong 5 giây qua): giảm thêm 15% sát thương nhận.',
    onHurt: (d) => (gameTime - (P.lastHurt ?? -99) < 5 ? d * 0.85 : d) },
  3084: { n: 'Trái Tim Khổng Thần', g: 3000, role: 'tank', tankOnly: true, from: [1011, 1028], st: { hp: 40, regen: 1 },
    get p() { return `Chỉ tướng đỡ đòn. Hạ 1 quái bất kỳ: +10 máu tối đa vĩnh viễn (mất khi bán). Đang có: +${(PR.hsStk || 0) * 10} máu.`; },
    onKill: () => { PR.hsStk = (PR.hsStk || 0) + 1; recalcStats(); } },
  // ---------- pháp sư (tăng sát thương kỹ năng) ----------
  3115: { n: 'Nanh Nashor', g: 3000, role: 'ap', from: [1042, 1052], st: { as: 50, skill: 20 }, p: 'Đòn đánh gây thêm 20% ST đòn đánh dưới dạng sát thương phép.',
    onHit: (e, d, c, src) => { if (src === 'atk') augHit(e, AD() * 0.2); } },
  3089: { n: 'Mũ Phù Thủy Rabadon', g: 3600, role: 'ap', from: [1058, 1026], st: { skill: 45 }, p: 'Sát thương kỹ năng ×1.3 (nhân sau mọi % cộng thêm).',
    dmgMult: (e, src) => (src === 'skill' ? 1.3 : 1) },
  3135: { n: 'Trượng Hư Vô', g: 3000, role: 'ap', from: [1026, 1052], st: { skill: 35 }, p: 'Kỹ năng gây thêm 30% sát thương lên quái tinh anh, Bùa Đỏ / Xanh và thủ lĩnh.',
    dmgMult: (e, src) => (src === 'skill' && (e.def.rank || e.def.mini) ? 1.3 : 1) },
  6655: { n: 'Vọng Âm Luden', g: 2900, role: 'ap', from: [1026, 1052], st: { skill: 30, haste: 15 }, p: 'Kỹ năng trúng quái: bắn 3 tia phép vào quái trong 10m, mỗi tia 25 + 50% ST đòn đánh (hồi 1.5 giây).',
    onHit: (e, d, c, src) => { if (src !== 'skill' || !ready('luden', 1.5)) return; const t = [e, ...nearEnemies(e.pos, 10, 2, e)]; for (let i = 0; i < 3; i++) after(i * 0.08, () => { const o = t[i % t.length]; if (!o.dying) augMissile(P.pos.clone().setY(2), o, 25 + AD() * 0.5, 0xc08aff, { speed: 30, radius: 0.12 }); }); } },
  3100: { n: 'Kiếm Tai Ương', g: 3100, role: 'ap', from: [1026, 1052], st: { skill: 25, haste: 15, ms: 4 }, p: 'Sau khi dùng kỹ năng, đòn đánh kế tiếp gây thêm 40 + 120% ST đòn đánh dưới dạng phép (hồi 1.5 giây).',
    onCast: () => { PR.t.lich = gameTime + 10; },
    onHit: (e, d, c, src) => { if (src === 'atk' && until('lich') && ready('lichCd', 1.5)) { PR.t.lich = 0; magicBurst(chest(e), 0xb070ff, 0.9); augHit(e, 40 + AD() * 1.2, true); } } },
  3157: { n: 'Đồng Hồ Cát Zhonya', g: 3250, role: 'ap', from: [1058, 1031], st: { skill: 30, dr: 12 }, p: 'Khi máu dưới 25%: bất tử 2.5 giây (hồi 90 giây).',
    afterHurt: () => { if (P.hp > 0 && P.hp < CFG.player.hp * 0.25 && P.state !== 'dead' && ready('zhonya', 90)) { P.invT = Math.max(P.invT, 2.5); P.invFxT = gameTime + 2.5; P.invFxColor = 0xffd166; magicBurst(P.pos.clone().setY(1.4), 0xffd166, 1.2); toast('Đồng Hồ Cát Zhonya!', '#ffd166'); } } },
  3116: { n: 'Quyền Trượng Pha Lê Rylai', g: 2600, role: 'ap', from: [1026, 1011], st: { skill: 20, hp: 20 }, p: 'Kỹ năng làm chậm 50% quái trúng chiêu trong 1.5 giây.',
    onHit: (e, d, c, src) => { if (src === 'skill') e.slowT = Math.max(e.slowT, 1.5); } },
  3165: { n: 'Quỷ Thư Morello', g: 2950, role: 'ap', from: [1026, 1028], st: { skill: 25, hp: 15, haste: 15 }, p: 'Kỹ năng thiêu đốt quái 3 giây, mỗi giây 10 + 15% ST đòn đánh.',
    onHit: (e, d, c, src) => { if (src === 'skill') burn(e, 10 + AD() * 0.15, 3); } },
};
const ITEM_GROUPS = [
  ['CƠ BẢN', (i) => i.basic && !i.boots], ['GIÀY', (i) => i.boots],
  ['ĐỠ ĐÒN', (i) => i.role === 'tank'], ['PHÁP SƯ', (i) => i.role === 'ap'],
  ['ĐẤU SĨ', (i) => i.role === 'fighter'], ['XẠ THỦ', (i) => i.role === 'adc'],
];

// ---------- Hiệu ứng đặc biệt khi trang bị lên ★3 (cùng kiểu hook như trang bị, chạy SAU hook gốc của món) ----------
// d: dòng mô tả hiện trong cửa hàng. Món ★3 mà hook nằm sẵn trong code gốc: 3026 (tryRevive), 3742 (onHit gốc)
// fired(key, cd): hook gốc vừa kích hoạt trong lần gọi này (ready() vừa đặt PR.t[key] = gameTime + cd)
const fired = (key, cd) => PR.t[key] === gameTime + cd;
const bossK = (e) => (e.def.boss || e.def.vb ? 2500 : Infinity);
const ITEM_X3 = {
  // ----- giày -----
  3006: { d: 'Đòn đánh: +15% tốc đánh và +10% tốc chạy trong 2 giây.',
    onHit: (e, d, c, src) => { if (src === 'atk') PR.t.x3006 = gameTime + 2; }, dyn: () => (until('x3006') ? { as: 15, ms: 10 } : {}) },
  3047: { d: 'Đòn nặng (trên 10% máu tối đa) giảm thêm 25% sát thương.',
    onHurt: (d) => (d > CFG.player.hp * 0.1 ? d * 0.75 : d) },
  3158: { d: 'Dùng kỹ năng: giảm 1 giây hồi chiêu các kỹ năng còn lại.',
    onCast: (slot) => { for (const k of ['q', 'e', 'jump', 'r']) if (k !== slot) P.cd[k] = Math.max(0, P.cd[k] - 1); } },
  3020: { d: 'Kỹ năng gây thêm 10% sát thương. Dùng kỹ năng: +15% tốc chạy 2 giây.',
    dmgMult: (e, src) => (src === 'skill' ? 1.1 : 1), onCast: () => { PR.t.x3020 = gameTime + 2; }, dyn: () => (until('x3020') ? { ms: 15 } : {}) },
  // ----- xạ thủ -----
  3031: { d: 'Đòn chí mạng nổ lan 35% sát thương lên quái trong 3m quanh mục tiêu.',
    onHit: (e, dmg, crit, src) => { if (src !== 'atk' || !crit) return; const t = nearEnemies(e.pos, 3, 5, e); if (t.length) shockwave(e.pos, 3, 0xffd166, 0.3); for (const o of t) augHit(o, dmg * 0.35); } },
  3072: { d: 'Máu dưới 50%: +20% hút máu và +15% sát thương.',
    dmgMult: () => (P.hp < CFG.player.hp * 0.5 ? 1.15 : 1), dyn: () => (P.hp < CFG.player.hp * 0.5 ? { ls: 20 } : {}) },
  3153: { d: 'Mỗi 3 giây, đòn đánh rút thêm 4% máu hiện tại của quái + 50% ST đòn đánh, hồi máu bằng một nửa.',
    onHit: (e, d, c, src) => { if (src !== 'atk' || e.hp <= 0 || !ready('x3153', 3)) return; const v = pctHp(e, 0.04, true) + AD() * 0.5; zap(chest(e), P.pos.clone().setY(P.pos.y + 1.4), 0x7affc0); augHit(e, v, true); healP(v * 0.5); } },
  3085: { d: 'Bắn thêm tia thứ 3 vào quái khác trong 10m.',
    onHit: (e, dmg, c, src) => { if (src !== 'atk' || !ready('x3085', 0.1)) return; const o = nearEnemies(e.pos, 10, 3, e)[2]; if (o) augMissile(chest(e), o, dmg * 0.5, 0xb0ff8a); } },
  3094: { d: 'Mỗi đòn đánh thứ 6 phóng tia sét nảy qua 5 quái trong 8m, mỗi quái 60% ST đòn đánh.',
    onHit: (e, d, c, src) => {
      if (src !== 'atk' || !ready('x3094g', 0.1)) return;
      PR.t.x3094n = ((PR.t.x3094n || 0) + 1) % 6;
      if (PR.t.x3094n) return;
      let a = P.pos.clone().setY(P.pos.y + 1.6);
      for (const o of [e, ...nearEnemies(e.pos, 8, 4, e)]) { const b = chest(o); zap(a, b, 0x9fe8ff); augHit(o, AD() * 0.6, true); a = b; }
    } },
  3036: { d: 'Gây thêm 15% sát thương lên rồng và boss Hư Không.',
    dmgMult: (e) => (e.def.boss || e.def.vb ? 1.15 : 1) },
  3046: { d: 'Hạ quái: bắn 1 tia vào quái gần nhất trong 12m, 80% ST đòn đánh.',
    onKill: (e) => { const o = nearEnemies(e.pos, 12, 1, e)[0]; if (o) augMissile(chest(e), o, AD() * 0.8, 0xffe08a); } },
  6672: { d: 'Đòn thứ 3 gây thêm 8% máu đã mất của quái.',
    onHit: (e, d, c, src) => { if (src === 'atk' && PR.t.krakenN === 0 && e.hp > 0) augHit(e, 0.08 * Math.min(e.maxHp - e.hp, bossK(e))); } }, // krakenN = 0: hook gốc vừa nổ đòn thứ 3
  // ----- đấu sĩ -----
  3078: { d: 'Dùng kỹ năng: +25% tốc đánh và +15% tốc chạy trong 3 giây.',
    onCast: () => { PR.t.x3078 = gameTime + 3; }, dyn: () => (until('x3078') ? { as: 25, ms: 15 } : {}) },
  3071: { d: 'Quái đủ 5 tầng Rìu Đen: đòn đánh gây thêm 3% máu tối đa của quái.',
    onHit: (e, d, c, src) => { if (src === 'atk' && e.cleave?.n >= 5 && ready('x3071', 0.2)) augHit(e, pctHp(e, 0.03)); } },
  3074: { d: 'Mỗi 4 giây, đòn đánh tung vòng chém 5m quanh bạn, 100% ST đòn đánh.',
    onHit: (e, d, c, src) => { if (src !== 'atk' || !ready('x3074', 4)) return; shockwave(P.pos, 5, 0xff9a5a, 0.35); for (const o of nearEnemies(P.pos, 5, 12)) augHit(o, AD(), true); } },
  3026: { d: 'Hồi sinh với 60% máu, bất tử 3 giây, hồi chiêu còn 120 giây.' }, // xử lý trong tryRevive
  3142: { d: 'Hạ quái: +30% tốc đánh trong 3 giây.',
    onKill: () => { PR.t.x3142 = gameTime + 3; }, dyn: () => (until('x3142') ? { as: 30 } : {}) },
  6333: { d: 'Máu xuống dưới 30%: giảm thêm 30% sát thương nhận trong 3 giây (hồi 30 giây).',
    onHurt: (d) => (until('x6333b') ? d * 0.7 : d),
    afterHurt: () => { if (P.state !== 'dead' && P.hp > 0 && P.hp < CFG.player.hp * 0.3 && ready('x6333', 30)) { PR.t.x6333b = gameTime + 3; shockwave(P.pos, 3, 0xc0a0ff, 0.4); toast('Vũ Điệu Tử Thần!', '#c0a0ff'); } } },
  3053: { d: 'Đang có khiên: +20% sát thương và +20% tốc đánh.',
    dmgMult: () => (P.shield > 0 ? 1.2 : 1), dyn: () => (P.shield > 0 ? { as: 20 } : {}) },
  3748: { d: 'Mỗi 6 giây, đòn đánh đập đất 4m gây 8% máu tối đa của bạn.',
    onHit: (e, d, c, src) => { if (src !== 'atk' || !ready('x3748', 6)) return; shockwave(e.pos, 4, 0xffb060, 0.4); for (const o of nearEnemies(e.pos, 4, 12)) augHit(o, CFG.player.hp * 0.08, true); } },
  // ----- đỡ đòn -----
  3075: { d: 'Phản thêm 20% (tổng 50%) và làm chậm quái quanh bạn 1 giây.',
    afterHurt: (dmg) => { for (const e of nearEnemies(P.pos, 3.5)) { augHit(e, dmg * 0.2); e.slowT = Math.max(e.slowT, 1); } } },
  3083: { d: 'Không bị đánh 4 giây: hồi thêm 4% máu tối đa mỗi giây.',
    update: () => { if (gameTime - P.lastHurt > 4 && P.hp < CFG.player.hp && ready('x3083', 0.5)) healP(CFG.player.hp * 0.02); } },
  3065: { d: 'Hồi 1% máu tối đa mỗi giây (được nhân tăng hồi máu).',
    update: () => { if (P.hp < CFG.player.hp && ready('x3065', 0.5)) healP(CFG.player.hp * 0.005); } },
  3068: { d: 'Vùng thiêu đốt lan tới 6m; quái trong 4m nhận thêm 50%.',
    update: () => { if (!ready('x3068', 0.5)) return; const ds = (15 + CFG.player.hp * 0.015) * 0.5; for (const e of nearEnemies(P.pos, 6, 16)) augHit(e, horizDist(e.pos, P.pos) < 4 + e.def.r ? ds * 0.5 : ds); } },
  3143: { d: 'Bị đánh: nhận khiên 6% máu tối đa trong 3 giây (hồi 6 giây).',
    afterHurt: () => { if (P.state !== 'dead' && ready('x3143', 6)) addShield(CFG.player.hp * 0.06, 3); } },
  3110: { d: 'Quái bị chậm trong hào quang 5m nhận thêm 10% sát thương.',
    dmgMult: (e) => (e.slowT > 0 && horizDist(e.pos, P.pos) < 5 + e.def.r ? 1.1 : 1) },
  3742: { d: 'Đòn cường hóa hồi mỗi 2 giây và hất lùi quái.' }, // xử lý trong onHit gốc của 3742
  6665: { d: 'Giao tranh liên tục 5 giây: +20% sát thương gây ra.',
    update: () => { if (gameTime - P.lastHurt < 5) { if (!PR.t.x6665s) PR.t.x6665s = gameTime; } else PR.t.x6665s = 0; },
    dmgMult: () => (PR.t.x6665s && gameTime - PR.t.x6665s > 5 ? 1.2 : 1) },
  3084: { d: 'Mỗi quái hạ cho +15 máu tối đa (thay vì +10).',
    onKill: () => { PR.hsStk = (PR.hsStk || 0) + 0.5; recalcStats(); } },
  // ----- pháp sư -----
  3115: { d: 'Đòn đánh giảm 0.3 giây hồi chiêu mọi kỹ năng.',
    onHit: (e, d, c, src) => { if (src === 'atk' && ready('x3115', 0.15)) for (const k of ['q', 'e', 'jump', 'r']) P.cd[k] = Math.max(0, P.cd[k] - 0.3); } },
  3089: { d: 'Kỹ năng gây thêm 20% sát thương lên quái dưới 40% máu.',
    dmgMult: (e, src) => (src === 'skill' && e.hp < e.maxHp * 0.4 ? 1.2 : 1) },
  3135: { d: 'Kỹ năng trúng: quái nhận thêm 10% sát thương từ mọi nguồn trong 3 giây.',
    onHit: (e, d, c, src) => { if (src === 'skill') e.x3135 = gameTime + 3; }, dmgMult: (e) => (e.x3135 > gameTime ? 1.1 : 1) },
  6655: { d: 'Mỗi lần kích hoạt bắn thêm 2 tia phép (tổng 5).',
    onHit: (e, d, c, src) => {
      if (src !== 'skill' || !fired('luden', 1.5)) return;
      const t = [e, ...nearEnemies(e.pos, 10, 2, e)];
      for (let i = 0; i < 2; i++) after(0.24 + i * 0.08, () => { const o = t[(i + 1) % t.length]; if (!o.dying) augMissile(P.pos.clone().setY(2), o, 25 + AD() * 0.5, 0xc08aff, { speed: 30, radius: 0.12 }); });
    } },
  3100: { d: 'Đòn Tai Ương giảm 1.5 giây hồi chiêu mọi kỹ năng.',
    onHit: (e, d, c, src) => { if (src === 'atk' && fired('lichCd', 1.5)) for (const k of ['q', 'e', 'jump', 'r']) P.cd[k] = Math.max(0, P.cd[k] - 1.5); } },
  3157: { d: 'Hết bất tử Zhonya: nổ 6m, gây 300% ST đòn đánh.',
    afterHurt: () => {
      if (!fired('zhonya', 90)) return;
      after(2.5, () => { if (P.state === 'dead') return; boom(P.pos.clone().setY(1), 6, 0xffd166); for (const o of nearEnemies(P.pos, 6, 20)) augHit(o, AD() * 3, true); });
    } },
  3116: { d: 'Kỹ năng gây thêm 15% sát thương lên quái đang bị chậm.',
    dmgMult: (e, src) => (src === 'skill' && e.slowT > 0 ? 1.15 : 1) },
  3165: { d: 'Quái đang cháy chết thì nổ, lan lửa sang quái trong 4m.',
    onKill: (e) => { if (!(e.burn?.t > 0)) return; const dps = e.burn.dps; magicBurst(chest(e), 0xff7a3a, 1); for (const o of nearEnemies(e.pos, 4, 5, e)) burn(o, dps, 3); } },
};
const itemX3 = (id) => (PR.itemLv[id] || 0) >= 3 && ITEM_X3[id];

// tất cả nguồn có hook (lõi + trang bị + hiệu ứng ★3)
const hookSrcs = () => [...PR.augs.map((k) => AUGS[k]), ...PR.items.map((id) => ITEMS[id]), ...PR.items.map(itemX3).filter(Boolean), ...(PR.soul ? [SOULS[PR.soul]] : [])]; // + linh hồn rồng
function dynStat(k) { let v = 0; for (const s of hookSrcs()) { const d = s.dyn?.(); if (d?.[k]) v += d[k]; } return v; }
const critChance = () => Math.min(1, CFG.attack.critChance + pct('crit') + dynStat('crit') / 100);
const cdRate = (k) => (k === 'b' ? 1 : 1 + ((ST.haste || 0) + (ST['haste_' + k] || 0)) / 100);
// giá trị gán vào P.cd[k]. Slot có `asCd` (Q Yasuo): thời gian hồi thật = cd / tốc đánh, tối thiểu asCd;
// nhân cdRate vì P.cd tự trừ nhanh hơn theo điểm hồi kỹ năng -> triệt tiêu, kỹ năng này chỉ ăn tốc đánh
function slotCd(k) {
  const c = CFG[k];
  return c.asCd ? Math.max(c.asCd, c.cd / atkRate()) * cdRate(k) : c.cd;
}
// thời gian hồi thật (giây) để hiện trong mô tả
const realCd = (k) => (CFG[k].asCd ? Math.max(CFG[k].asCd, CFG[k].cd / atkRate()) : CFG[k].cd / cdRate(k));
