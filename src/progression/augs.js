const AUGS = {
  // ===== BẠC =====
  deft: { n: 'Khéo Léo', r: 1, icon: 'Deft_small.png', d: '+50% Tốc độ đánh.', st: { as: 50 } },
  blunt: { n: 'Vũ Lực', r: 1, icon: 'BluntForce_small.png', d: '+20% Sát thương.', st: { dmg: 20 } },
  scoped: { n: 'Lắp Kính Nhắm', r: 1, icon: 'ScopedWeapons_small.png', d: '+25% Tầm đánh (cận chiến +12%).', st: { range: 25 } },
  typhoon: { n: 'Bão Tố', r: 1, icon: 'Typhoon_small.png', d: 'Đòn đánh bắn thêm 1 tên lửa vào quái gần mục tiêu, gây 30% sát thương.',
    onHit: (e, dmg, c, src) => { if (src !== 'atk') return; const o = nearEnemies(e.pos, 12, 1, e)[0]; if (o) augMissile(chest(e), o, dmg * 0.3, 0x9fe8ff); } },
  zealot: { n: 'Cuồng Tín', r: 1, icon: 'Zealot_small.png', d: '+20% Chí mạng và +15% Tốc độ đánh.', st: { crit: 20, as: 15 } },
  legday: { n: 'Ngày Tập Chân', r: 1, icon: 'LegDay_small.png', d: '+15% Tốc chạy.', st: { ms: 15 } },
  goredrink: { n: 'Chùy Hấp Huyết', r: 1, icon: 'GoreDrink_small.png', d: '12% Hút máu toàn phần (mọi sát thương).', st: { omni: 12 } },
  heavy: { n: 'Đánh Nhừ Tử', r: 1, icon: 'HeavyHitter_small.png', d: '+25% Sát thương đòn đánh.', st: { atk: 25 } },
  mind: { n: 'Ý Thức Thắng Vật Chất', r: 1, icon: 'MindToMatter_small.png', d: '+25% Máu tối đa.', st: { hp: 25 } },
  techsoul: { n: 'Linh Hồn Công Nghệ', r: 1, icon: 'InfernalSoul_small.png', d: 'Mỗi 4 giây, đòn trúng phóng sét lan tới 3 quái, gây 60% sát thương đòn đánh và làm chậm.',
    onHit: (e, d, c, src) => {
      if (!ready('tech', 4)) return;
      let prev = chest(e);
      for (const o of [e, ...nearEnemies(e.pos, 8, 2, e)]) { zap(prev, chest(o)); prev = chest(o); lightFlash(prev, 0x9fe8ff, 20, 5, 0.2); o.slowT = Math.max(o.slowT, 1.2); augHit(o, AD() * 0.6); }
      sfx('pZap', { vol: 0.6 });
    } },
  homeguard: { n: 'Vệ Quân', r: 1, icon: 'Homeguard_small.png', d: '+40% Tốc chạy khi không nhận sát thương trong 4 giây.', dyn: () => ({ ms: gameTime - P.lastHurt > 4 ? 40 : 0 }) },
  escape: { n: 'Kế Hoạch Đào Tẩu', r: 1, icon: 'EscapePlan_small.png', d: 'Khi máu dưới 35%: nhận khiên 30% máu tối đa và +80% tốc chạy trong 3 giây (hồi 60 giây).',
    afterHurt: () => { if (P.hp < CFG.player.hp * 0.35 && ready('escape', 60)) { addShield(CFG.player.hp * 0.3, 3); PR.t.escMs = gameTime + 3; toast('Kế Hoạch Đào Tẩu!', '#c8d4e0'); shockwave(P.pos, 3, 0x8fd0ff, 0.5); magicBurst(P.pos.clone().setY(1.2), 0x8fd0ff, 1.2); } },
    dyn: () => ({ ms: until('escMs') ? 80 : 0 }) },
  dive: { n: 'Cảm Tử Quân', r: 1, icon: 'DiveBomber_small.png', d: 'Khi gục, phát nổ gây sát thương bằng 25% máu tối đa của quái xung quanh (8m).',
    onDeath: () => { boom(P.pos.clone().setY(1), 8, 0xff5a2a); fireBurst(P.pos.clone().setY(1.5), 3); pillar(P.pos, 0xff7a2a, 8, 2.5, 0.7); sfx('boom'); for (const e of nearEnemies(P.pos, 8)) augHit(e, pctHp(e, 0.25), true); } },
  juiced: { n: 'Tăng Lực', r: 1, icon: 'Juiced_small.png', d: 'Đòn đánh gây thêm 15% sát thương phép (có thể chí mạng).',
    onHit: (e, d, crit, src) => { if (src !== 'atk') return; augHit(e, AD() * 0.15 * (crit ? 2 : 1), crit); glow(chest(e), 0xb07aff, crit ? 1.6 : 1, 0.15); } },
  infernal: { n: 'Linh Hồn Hỏa Ngục', r: 1, icon: 'InfernalSoul_small.png', d: 'Đòn đánh và kỹ năng gây thêm 1 vụ nổ lửa 35% sát thương lên mỗi quái (2 giây/quái).',
    onHit: (e) => { if (gameTime < (e.infT || 0)) return; e.infT = gameTime + 2; fireBurst(chest(e), 1.1); shockwave(e.pos, e.def.r + 1.2, 0xff6a1a, 0.35); augHit(e, AD() * 0.35); } },
  stats: { n: 'Tăng Chỉ Số!', r: 1, icon: 'Stats_small.png', d: 'Nhận ngay 2 gói chỉ số ngẫu nhiên.', onPick: () => statPacks(2, 1) },
  erosion: { n: 'Xói Mòn', r: 1, icon: 'Erosion_small.png', d: 'Mỗi lần gây sát thương, quái nhận thêm 1.5% sát thương trong 4 giây (tối đa 20 cộng dồn).',
    onHit: (e) => { e.shred = { n: Math.min(20, (e.shred?.t > 0 ? e.shred.n : 0) + 1), t: 4 }; } },
  tankit: { n: 'Chiến Hoặc Chuồn', r: 1, icon: 'TankItOrLeaveIt_small.png', d: '+25% Chí mạng. Có cơ hội bằng tỉ lệ chí mạng (tối đa 50%) giảm 20% sát thương nhận vào.', st: { crit: 25 },
    onHurt: (d) => (Math.random() < Math.min(0.5, CFG.attack.critChance + pct('crit')) ? d * 0.8 : d) },
  firefox: { n: 'Lửa Hồ Ly', r: 1, icon: 'Firfox_small.png', d: 'Mỗi 7 giây khi có quái gần: phóng 3 ngọn lửa (40% sát thương mỗi ngọn) và +25% tốc chạy 2 giây.',
    update: () => {
      const t = nearEnemies(P.pos, 16, 3);
      if (!t.length || !ready('fox', 7)) return;
      for (let i = 0; i < 3; i++) after(i * 0.12, () => { const o = t[i % t.length]; if (!o.dying) augMissile(P.pos.clone().setY(2), o, AD() * 0.4, 0x66ccff, { speed: 20 }); });
      PR.t.foxMs = gameTime + 2;
    },
    dyn: () => ({ ms: until('foxMs') ? 25 : 0 }) },

  // ===== VÀNG =====
  soulsiphon: { n: 'Hút Hồn', r: 4, icon: 'SoulSiphon_small.png', d: '+25% Chí mạng. Đòn chí mạng hồi máu bằng 12% sát thương gây ra.', st: { crit: 25 },
    onHit: (e, dmg, crit, src) => { if (crit && src === 'atk') healP(dmg * 0.12); } },
  rhythm: { n: 'Nhịp Điệu Chí Mạng', r: 4, icon: 'CriticalRhythm_small.png', d: '+25% Chí mạng. Mỗi đòn chí mạng +6% tốc đánh trong 4 giây (tối đa 10 cộng dồn).', st: { crit: 25 },
    onHit: (e, d, crit, src) => { if (!crit || src !== 'atk') return; PR.t.rhN = until('rhT') ? Math.min(10, (PR.t.rhN || 0) + 1) : 1; PR.t.rhT = gameTime + 4; },
    dyn: () => ({ as: until('rhT') ? 6 * PR.t.rhN : 0 }) },
  stillhere: { n: 'Vẫn Ở Đây', r: 4, icon: 'a4b135496639e9d0.png', d: 'Mỗi 1% máu đã mất: +1% tốc đánh và +0.35% hút máu.',
    dyn: () => { const m = (1 - P.hp / CFG.player.hp) * 100; return { as: m, ls: m * 0.35 }; } },
  itscrit: { n: 'Chí Mạng Đấy', r: 4, icon: 'ItsCritical_small.png', d: '+50% Chí mạng.', st: { crit: 50 } },
  excited: { n: 'Hưng Phấn!', r: 4, icon: 'GetExcited_small.png', d: 'Hạ quái: +60% tốc chạy và +15% tốc đánh trong 4 giây.',
    onKill: () => { PR.t.exc = gameTime + 4; }, dyn: () => (until('exc') ? { ms: 60, as: 15 } : {}) },
  recursion: { n: 'Đệ Quy', r: 4, icon: 'Recursion_small.png', d: '+60 Điểm hồi kỹ năng (Q, E, Space, R hồi nhanh hơn 60%).', st: { haste: 60 } },
  statsx: { n: 'Bội Thu Chỉ Số!', r: 4, icon: 'StatsOnStats_small.png', d: 'Nhận ngay 3 gói chỉ số loại Vàng.', onPick: () => statPacks(3, 4) },
  donation: { n: 'Quyên Góp', r: 4, icon: 'Donation_small.png', d: 'Nhận 1750 vàng. Cảm ơn mọi người! :)', onPick: () => addGold(1750, true) },
  critmissile: { n: 'Tên Lửa Chí Mạng', r: 4, icon: 'CriticalMissile_small.png', d: '+25% Chí mạng. Đòn chí mạng bắn thêm 2 hỏa tiễn (30% sát thương mỗi quả).', st: { crit: 25 },
    onHit: (e, d, crit, src) => { if (!crit || src !== 'atk') return; const t = [e, ...nearEnemies(e.pos, 10, 2, e)]; for (let i = 0; i < 2; i++) augMissile(P.pos.clone().setY(2.2), t[i % t.length], AD() * 0.3, 0xffd23f); } },
  marksmage: { n: 'Xạ Thủ Ma Pháp', r: 4, icon: 'Marksmage_small.png', d: '+35% Sát thương đòn đánh.', st: { atk: 35 } },
  celestial: { n: 'Cơ Thể Thượng Nhân', r: 4, icon: 'CelestialBody_small.png', d: '+80% Máu tối đa, nhưng -10% sát thương gây ra.', st: { hp: 80, dmg: -10 } },
  dawn: { n: 'Ý Chí Thần Sứ', r: 4, icon: 'DawnbringersResolve_small.png', d: 'Khi máu dưới 50%, hồi 35% máu tối đa trong 3 giây (hồi 45 giây).',
    afterHurt: () => { if (P.hp < CFG.player.hp * 0.5 && ready('dawn', 45)) { P.hot = { rate: (CFG.player.hp * 0.35) / 3, t: 3 }; toast('Ý Chí Thần Sứ!', '#ffcc4d'); pillar(P.pos, 0xffe080, 6, 1.1, 1); decal(P.pos, 2, TEX.rune, 0xffe080, 3, { add: true, spin: 1, follow: () => P.pos }); } } },
  chili: { n: 'Dầu Ớt Của Ngoại', r: 4, icon: 'GrandmasChiliOil_small.png', d: 'Đòn đánh và kỹ năng thiêu đốt quái: 25% sát thương mỗi giây trong 3 giây.',
    onHit: (e) => burn(e, AD() * 0.25, 3) },
  decimate: { n: 'Tàn Sát Bất Tận', r: 4, icon: 'EndlessDecimate_small.png', d: 'Mỗi 8 giây khi có quái trong 5m: vung rìu quanh người, 120% sát thương (rìa ngoài 180%).',
    update: () => {
      const t = nearEnemies(P.pos, 5);
      if (!t.length || !ready('deci', 8)) return;
      slashFx(P.pos, P.yaw, 5, 0xff3a3a, Math.PI, 1.1, { tilt: 0, width: 0.5, T: 0.32 });
      slashFx(P.pos, P.yaw + 1, 3.4, 0xff8a6a, Math.PI, 1.0, { tilt: 0, width: 0.3, T: 0.26, sparks: false });
      shockwave(P.pos, 5.4, 0xff3a3a, 0.4, { opacity: 0.7 });
      sfx('pSwing', { vol: 0.7 });
      for (const e of t) augHit(e, AD() * (horizDist(e.pos, P.pos) > 3.2 ? 1.8 : 1.2), true);
    } },
  boomerang: { n: 'Boomerang OK', r: 4, icon: 'OKBoomerang_small.png', d: 'Mỗi 7 giây tự ném boomerang xuyên thấu vào quái gần nhất, 120% sát thương.',
    update: () => {
      const t = nearEnemies(P.pos, 25, 1)[0];
      if (!t || !ready('boomer', 7)) return;
      const from = P.pos.clone().setY(1.6);
      spawnProj({ owner: 'player', kind: 'aug', pierce: true, hitSet: new Set(), pos: from, dir: chest(t).sub(from).normalize(), speed: 22, radius: 0.4, dmg: AD() * 1.2, color: 0xffd24a, range: 30, spinRing: true });
    } },
  blessing: { n: 'Thần Linh Ban Phước', r: 4, icon: 'SlowActingPainkillers_small.png', d: 'Mỗi 35 giây, khi đang giao tranh: ngôi sao hộ mệnh cho bất tử 2.5 giây.',
    update: () => { if (gameTime - P.lastHurt < 1.5 && ready('bless', 35)) { P.invT = Math.max(P.invT, 2.5); P.invFxT = gameTime + 2.5; P.invFxColor = 0xffd86a; magicBurst(P.pos.clone().setY(3.2), 0xffe680, 1.4); pillar(P.pos, 0xffe680, 7, 1.2, 0.8); toast('Bất tử!', '#ffcc4d'); } } },
  basso: { n: 'Nốt Trầm Bùng Nổ', r: 4, icon: '50374f865d59d010.png', d: 'Sau khi dùng kỹ năng: đòn đánh kế tiếp (trong 6 giây) +75% tốc đánh và gây thêm 60% sát thương.',
    onCast: () => { PR.t.basso = gameTime + 6; },
    onHit: (e, d, c, src) => { if (src === 'atk' && until('basso')) { PR.t.basso = 0; magicBurst(chest(e), 0x7a8cff, 1.2); shockwave(e.pos, e.def.r + 1.6, 0x7a8cff, 0.35); augHit(e, AD() * 0.6, true); } },
    dyn: () => ({ as: until('basso') ? 75 : 0 }) },
  magicmissile: { n: 'Tên Lửa Ma Pháp', r: 4, icon: 'MagicMissile_small.png', d: 'Kỹ năng trúng quái bắn 3 hỏa tiễn, mỗi quả 2% máu tối đa của quái + 10% sát thương (1 giây/quái).',
    onHit: (e, d, c, src) => {
      if (src !== 'skill' || gameTime < (e.mmT || 0)) return;
      e.mmT = gameTime + 1;
      for (let i = 0; i < 3; i++) after(i * 0.1, () => { if (!e.dying) augMissile(P.pos.clone().setY(2.4), e, pctHp(e, 0.02) + AD() * 0.1, 0xb07aff); });
    } },
  needle: { n: 'Xe Chỉ Luồn Kim', r: 4, icon: 'ThreadTheNeedle_small.png', d: '+15% Sát thương (xuyên giáp).', st: { dmg: 15 } },
  transprism: { n: 'Chuyển Đổi: Kim Cương', r: 4, icon: 'TransmutePrismatic_small.png', d: 'Nhận 1 Lõi Kim Cương ngẫu nhiên.', meta: true, onPick: () => grantRandomAug(8) },

  // ===== KIM CƯƠNG =====
  dualwield: { n: 'Vũ Khí Hạng Nhẹ', r: 8, icon: 'DualWield_small.png', d: '+10% Tốc đánh. Mỗi đòn đánh bắn thêm 1 tia đạn vào quái gần khác, 40% sát thương.', st: { as: 10 },
    onHit: (e, dmg, c, src) => { if (src !== 'atk') return; const o = nearEnemies(e.pos, 14, 1, e)[0]; if (o) augMissile(P.pos.clone().setY(2), o, dmg * 0.4, 0xffb14a); } },
  doubletap: { n: 'Bắn Một Được Hai', r: 8, icon: 'DoubleTap_small.png', d: '+25% Chí mạng. Đòn chí mạng trúng thêm lần nữa (60% sát thương).', st: { crit: 25 },
    onHit: (e, dmg, crit, src) => { if (crit && src === 'atk') after(0.12, () => { if (!e.dying) { magicBurst(chest(e), 0xffd23f, 0.8); augHit(e, dmg * 0.6, true); } }); } },
  tapdancer: { n: 'Vũ Công Thiết Hài', r: 8, icon: 'TapDancer_small.png', d: '+30% Tốc đánh. Mỗi đòn đánh +4% tốc chạy (cộng dồn tối đa 60%, mất sau 5 giây không đánh).', st: { as: 30 },
    onHit: (e, d, c, src) => { if (src !== 'atk' || !ready('tapGap', 0.1)) return; PR.t.tapN = until('tapT') ? Math.min(15, (PR.t.tapN || 0) + 1) : 1; PR.t.tapT = gameTime + 5; },
    dyn: () => ({ ms: until('tapT') ? 4 * PR.t.tapN : 0 }) },
  bigbrain: { n: 'Tai To Mặt Lớn', r: 8, icon: '8653f2331cde606f.png', d: '+35% Sát thương chí mạng và +25% Sát thương.', st: { critDmg: 35, dmg: 25 } },
  giantslayer: { n: 'Diệt Khổng Lồ', r: 8, icon: 'GiantSlayer_small.png', d: 'Thu nhỏ, +20% tốc chạy, gây thêm 10–30% sát thương lên quái to hơn bạn.', st: { ms: 20 }, size: 0.8, not: 'goliath',
    dmgMult: (e) => 1 + Math.min(0.3, Math.max(0.1, (e.def.r - 0.4) / 3)) },
  mysticpunch: { n: 'Cú Đấm Thần Bí', r: 8, icon: 'MysticPunch_small.png', d: 'Mỗi đòn đánh giảm 0.6 giây hồi chiêu của Q, E, Space, R.',
    onHit: (e, d, c, src) => { if (src === 'atk' && ready('punch', 0.15)) { for (const k of ['q', 'e', 'jump', 'r']) P.cd[k] = Math.max(0, P.cd[k] - 0.6); emit(P.pos.clone().setY(P.pos.y + 1.4), { type: 'star', n: 2, color: 0x6ac8ff, speed: 1.5, up: 1.5, life: [0.3, 0.5], size: 0.25, spread: 0.4 }); } } },
  thirdtime: { n: 'Quá Tam Ba Họa', r: 8, icon: '6682ab3589d39d47.png', d: 'Mỗi đòn đánh thứ 3 gây thêm sát thương chuẩn bằng 8% máu tối đa của quái + 20% sát thương.',
    onHit: (e, d, c, src) => {
      if (src !== 'atk' || !ready('thrGap', 0.15)) return;
      PR.t.thrN = (PR.t.thrN || 0) + 1;
      if (PR.t.thrN % 3 === 0) { magicBurst(chest(e), 0xff5af0, 1.3); pillar(e.pos, 0xff5af0, 3.5, Math.min(1.4, e.def.r + 0.3), 0.35); augHit(e, pctHp(e, 0.08) + AD() * 0.2, true); }
    } },
  basics: { n: 'Đơn Giản Hóa', r: 8, icon: 'BackToBasics_small.png', d: 'KHÔNG dùng được R. +35% sát thương kỹ năng và +70 Điểm hồi kỹ năng.', st: { skill: 35, haste: 70 } },
  glass: { n: 'Lấy Công Bù Thủ', r: 8, icon: 'GlassCannon_small.png', d: '-30% Máu tối đa, +100% Sát thương.', st: { hp: -30, dmg: 100 } },
  archmage: { n: 'Đại Pháp Sư', r: 8, icon: 'Eureka_small.png', d: 'Dùng kỹ năng: 1 kỹ năng khác đang hồi được giảm 30% hồi chiêu của kỹ năng vừa dùng.',
    onCast: (slot) => { const o = ['q', 'e', 'jump', 'r'].filter((k) => k !== slot && P.cd[k] > 0); if (o.length) { const k = o[(Math.random() * o.length) | 0]; P.cd[k] = Math.max(0, P.cd[k] - 0.3 * (CFG[slot]?.cd || 0)); } } },
  zerohour: { n: 'Thức Tỉnh Tối Thượng', r: 8, icon: 'ZeroHour_small.png', d: 'R hồi nhanh hơn 30%. Dùng R làm mới hồi chiêu Q, E, Space.', st: { haste_r: 30 },
    onCast: (slot) => { if (slot !== 'r') return; for (const k of ['q', 'e', 'jump']) P.cd[k] = 0; shockwave(P.pos, 3, 0x6ac8ff, 0.45); emit(P.pos.clone().setY(1), { type: 'star', n: 12, color: 0x6ac8ff, color2: 0xffffff, speed: 3, up: 3, life: [0.4, 0.7], size: 0.3, spread: 0.6 }); } },
  goliath: { n: 'Khổng Lồ Hóa', r: 8, icon: 'Goliath_small.png', d: 'Hóa lớn: +35% Máu tối đa và +15% Sát thương.', st: { hp: 35, dmg: 15 }, size: 1.25, not: 'giantslayer' },
  canttouch: { n: 'Sao Mà Chạm Được', r: 8, icon: 'CantTouchThis_small.png', d: 'Dùng R: bất tử 2 giây (hồi 8 giây).',
    onCast: (slot) => { if (slot === 'r' && ready('ctt', 8)) { P.invT = Math.max(P.invT, 2); P.invFxT = gameTime + 2; P.invFxColor = 0xc58cff; magicBurst(P.pos.clone().setY(1.4), 0xc58cff, 1.2); toast('Bất tử!', '#c58cff'); } } },
  eureka: { n: 'Eureka', r: 8, icon: 'Eureka_small.png', d: '+50 Điểm hồi kỹ năng.', st: { haste: 50 } },
  fanhammer: { n: 'Xả Đạn Hàng Loạt', r: 8, icon: 'FanTheHammer_small.png', d: 'Mỗi đòn đánh bắn ra 5 hỏa tiễn vào quái quanh mục tiêu, mỗi quả 15% sát thương.',
    onHit: (e, d, c, src) => {
      if (src !== 'atk' || !ready('fan', 0.2)) return;
      const t = [e, ...nearEnemies(e.pos, 10, 4, e)];
      for (let i = 0; i < 5; i++) after(i * 0.05, () => { const o = t[i % t.length]; if (!o.dying) augMissile(P.pos.clone().setY(2.2), o, AD() * 0.15, 0xff7a3a, { speed: 34, radius: 0.09 }); });
    } },
  dropkick: { n: 'Đá Bay', r: 8, icon: 'Dropkick_small.png', d: 'Đòn đánh/kỹ năng hành quyết quái dưới 12% máu, đá văng nó và hồi 4% máu tối đa.',
    onHit: (e) => {
      if (e.dying || e.def.boss || e.def.vb || e.hp <= 0 || e.hp > e.maxHp * 0.12) return; // rồng / boss Hư Không: không hành quyết
      e.kb.set(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z).normalize().multiplyScalar(14);
      magicBurst(chest(e), 0xffb040, 1.4);
      shockwave(e.pos, e.def.r + 2, 0xffb040, 0.4);
      augHit(e, e.hp + 1, true, 'Đá bay! ');
      healP(CFG.player.hp * 0.04);
    } },
  chaos: { n: 'Chuyển Đổi: Hỗn Loạn', r: 8, icon: 'TransmuteChaos_small.png', d: 'Nhận 2 Lõi ngẫu nhiên (mọi bậc).', meta: true, onPick: () => { grantRandomAug(); grantRandomAug(); } },
  statstorm: { n: 'Cơn Bão Chỉ Số!', r: 8, icon: 'StatsOnStatsOnStats_small.png', d: 'Nhận ngay 4 gói chỉ số loại Kim Cương.', onPick: () => statPacks(4, 8) },
  dashing: { n: 'Thân Thủ Lả Lướt', r: 8, icon: 'Dashing_small.png', d: 'Kỹ năng Space hồi nhanh hơn 175%.', st: { haste_jump: 175 } },
  conduit: { n: 'Hỏa Ngục Dẫn Truyền', r: 8, icon: 'InfernalConduit_small.png', d: 'Kỹ năng thiêu đốt cộng dồn vô hạn: mỗi lần trúng +15% sát thương mỗi giây trong 3 giây.',
    onHit: (e, d, c, src) => { if (src === 'skill') burn(e, AD() * 0.15, 3, true); } },
};
const augAllowed = (k) => !AUGS[k].not || !hasAug(AUGS[k].not);

// ---------- Trang bị (icon: Data Dragon của Riot, id = id trang bị LoL) ----------
// g: tổng giá · from: thành phần (đang có thì được trừ giá) · boots: chỉ 1 đôi · basic: mua nhiều được
// role: nhóm trong cửa hàng — tank (đỡ đòn) · ap (pháp sư: ST kỹ năng) · fighter (đấu sĩ) · adc (xạ thủ)
// "ST đòn đánh" trong mô tả = sát thương 1 đòn đánh hiện tại (AD()), "máu tối đa" = máu tối đa của bạn