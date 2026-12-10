const CHAMPS = {
  tristana: {
    name: 'Tristana',
    model: 'assets/tristana.glb',
    scale: 1.6,
    yawOffset: 0, // đổi thành Math.PI nếu nhân vật quay ngược hướng chạy
    muzzle: ['WeaponTip_Scale', 'Weapon_Base'],
    sfx: {
      base: 'assets/sfx/tristana/',
      // lồng tiếng gốc từ wiki
      sounds: {
        voAtk: [...seq('BasicAttack_', 8), ...seq('Attack_', 21)],
        voQ: seq('Q_', 7), voW: seq('W_', 12), voWHit: seq('W_hit_', 6), voE: seq('E_', 11),
        voR: [...seq('R_hit_', 8), ...seq('R_hit_CloseRange_', 3)],
        voKill: seq('Kill_', 10), voMulti: seq('KillMulti_', 6), respawn: seq('Respawn_', 3),
        recall: seq('Recall_', 3), death: seq('Death_', 4),
        dance: seq('Dance_', 4), laugh: seq('Laugh_', 4), joke: seq('Joke_', 4), taunt: seq('Taunt_', 3),
      },
      // hiệu ứng tạo bằng code
      synth: { shot: 'cannon', critShot: 'bigCannon', hit: 'impact', boom: 'explosion', whoosh: 'whoosh', toss: 'toss', stick: 'stick', power: 'powerUp' },
    },
    slots: { q: 'Bắn<br>nhanh', e: 'Bom<br>dính', jump: 'Nhảy<br>pháo', r: 'Đạn<br>đẩy lùi' },
    help: {
      // (c = cfg, f = định dạng số: f.s sát thương kỹ năng, f.a sát thương đòn đánh, f.cd hồi chiêu, f.p phần trăm) — xem skillFmt
      atk: (c, f) => `Bắn đạn pháo ${f.a(c.attack.damage)} sát thương, tầm ${c.attack.range}m.`,
      q: (c, f) => `Bắn nhanh: ${c.q.dur}s tốc bắn ×${c.q.rateMult}, tốc chạy +${f.p(c.q.moveMult - 1)}. ${f.cd('q')}`,
      e: (c, f) => `Bom dính: bom (${f.s(8)} sát thương) dính lên quái, sau ${c.e.fuse}s nổ gây ${f.s(c.e.damage)} sát thương trong ${c.e.radius}m. Mỗi phát bắn trúng quái đó: +${f.p(c.e.stackBonus)} sát thương nổ. ${f.cd('e')}`,
      jump: (c, f) => `Nhảy pháo tới điểm ngắm (tối đa ${c.jump.range}m). Khi đáp: ${f.s(c.jump.damage)} sát thương trong ${c.jump.radius}m, làm chậm 50% trong ${c.jump.slow}s. ${f.cd('jump')}`,
      r: (c, f) => `Đạn đẩy lùi: ${f.s(c.r.damage)} sát thương lên mục tiêu, ${f.s(c.r.damage * 0.6)} lên quái trong ${c.r.radius}m, đẩy lùi mạnh (quái to / Bùa bị đẩy một nửa). ${f.cd('r')}`,
    },
    cfg: {
      camera: { dist: 4.4, height: 1.9, side: 0.85 },
      player: { hp: 320, speed: 6.5, sprint: 9.5, slow: 3, regen: 5, radius: 0.5, height: 2.2 },
      attack: { rate: 1.4, damage: 22, critChance: 0.2, projSpeed: 50, range: 55, color: 0xff8a2a },
      q: { cd: 12, dur: 6, rateMult: 2, moveMult: 1.25 },
      e: { cd: 9, fuse: 3, damage: 70, radius: 4, stackBonus: 0.3 },
      jump: { cd: 8, range: 14, damage: 45, radius: 3.6, slow: 1.6 },
      r: { cd: 16, damage: 140, knockback: 18, radius: 2.8 },
    },
    anim: {
      idle: 'Idle1_Base', idleAlt: 'Idle2_Base', idleIn: 'Idle_In',
      run: 'Run', runFast: 'Run_Fast', runHaste: 'Run_Haste', runSlow: 'Run_Slow',
      attacks: ['Attack1', 'Attack2'], attacksFast: null, crit: 'Crit',
      q: 'Spell1', e: 'Spell3', r: 'Spell4',
      jumpIn: 'Spell2_In', jumpShort: 'Spell2_Shrt', jumpMid: 'Spell2_Mid', jumpLong: 'Spell2_LNG',
      death: 'Death', respawn: 'Respawn', recall: 'Recall', recallEnd: 'Recall_Winddown',
      stunned: 'Stunned', knockIn: 'KnockedUp_In', knock: 'Tristana_KnockedUp.anm',
      danceIn: 'Tristana_Dance_IN.anm', dance: 'Tristana_Dance_LOOP.anm',
      laugh: 'Laugh', taunt: 'Taunt', joke: 'Joke',
    },
  },
};

CHAMPS.yasuo = {
  name: 'Yasuo',
  model: 'assets/yasuo.glb',
  headHeight: 2.6,
  yawOffset: 0,
  muzzle: ['Cstm_Buffbone_Weapon_Tip', 'Sword', 'R_Hand'],
  lowerRoots: ['Root_Lower'], // skeleton đã tách sẵn thân trên / thân dưới
  sfx: {
    base: 'assets/sfx/yasuo/',
    sounds: {
      atkCast: [...seq('BasicAttack_OnCast_', 6), ...seq('BasicAttack2_OnCast_', 8), ...seq('BasicAttack3_OnCast_', 8)],
      atkHit: [...seq('BasicAttack_OnHit_flesh_', 4), ...seq('BasicAttack2_OnHit_flesh_', 4), ...seq('BasicAttack3_OnHit_flesh_', 4)],
      critCast: [...seq('CritAttack_OnCast_', 4), ...seq('CritAttack2_OnCast_', 4)],
      critHit: [...seq('CritAttack_OnHit_', 4), ...seq('CritAttack2_OnHit_', 4)],
      qCast: seq('Q2_OnCast_', 5), qHit: seq('Q_hit_', 4),
      q3Ready: seq('Q3_W_OnBuffActivate_', 2), q3Lost: seq('Q3_W_OnBuffDeactivate_', 4),
      q3Cast: seq('Q3_W_OnCast_', 5), q3Launch: seq('Q3_W_missilelaunch_', 3), q3Hit: seq('Q3_W_hit_', 3),
      eqCast: seq('Q_EQComboSoundHit_OnBuffActivate_', 3), eqHit: seq('Q_EQComboSoundHit_OnHit_', 4),
      wCast: seq('W_MovingWall_OnCast_', 4), wBlock: seq('W_MovingWall_hit_', 4),
      eCast: seq('E_cast_', 4), eHit: seq('E_hit_', 4),
      rCast: seq('R_DummySpell_OnCast_', 3), rCombo: ['R_KnockUpCombo_OnBuffActivate_0', ...seq('R_KnockUpCombo_OnBuffActivate_1_', 3)], rLand: seq('R_KnockUpCombo_hit_land_', 4),
      recall: ['Recall'], death: ['Death'], dance: ['Dance'], laugh: ['Laugh'], joke: ['Joke'], taunt: ['Taunt_buffactivate'],
    },
  },
  slots: { q: 'Bão<br>kiếm', e: 'Tường<br>gió', jump: 'Lướt<br>kiếm', r: 'Trăn<br>trối' },
  help: {
    atk: (c, f) => `Chém ${f.a(c.attack.damage)} sát thương (hình quạt ${c.attack.range}m), chí mạng ×${c.attack.critMult}.`,
    q: (c, f) => `Bão kiếm: đâm ${c.q.range}m gây ${f.a(c.q.damage)} sát thương (tính là đòn đánh: chí mạng + hiệu ứng khi đánh trúng). Trúng 2 lần (trong ${c.q.stackTime}s) thì lần 3 thành lốc xoáy bay ${c.q.tornadoRange}m: ${f.a(c.q.damage)} sát thương + hất tung ${c.q.knockup}s. Q khi đang lướt = chém vòng ${c.q.circleRadius}m. ${f.cd('q')}`,
    e: (c, f) => `Tường gió rộng ${c.e.width}m chặn mọi đạn của quái trong ${c.e.dur}s. ${f.cd('e')}`,
    jump: (c, f) => `Lướt kiếm ${c.jump.dist}m theo hướng ngắm, ${f.s(c.jump.damage)} sát thương lên quái trên đường. ${f.cd('jump')}`,
    r: (c, f) => `Trăn trối: dịch chuyển tới quái đang bị hất tung (trong ${c.r.range}m), giữ trên không thêm 1.5s, chém 4 nhát tổng ${f.s(c.r.damage)} sát thương lên mọi quái bị hất tung trong ${c.r.radius}m. Không bị đánh trúng 1.6s. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 4.8, height: 2.3, side: 0.9 },
    player: { hp: 380, speed: 7, sprint: 10, slow: 3, regen: 6, radius: 0.5, height: 2.7 },
    // melee: đánh thường đứng yên (lockFrac của mỗi nhịp), tốc đánh cao để giữa các nhát vẫn đi được
    attack: { melee: true, rate: 2.4, damage: 26, critChance: 0.3, critMult: 1.8, range: 3.0, arc: 1.1, lockFrac: 0.65, hitFrac: 0.45, lunge: 0.5, color: 0x9fd8ff },
    // asCd: hồi chiêu Q giảm theo tốc đánh (không theo điểm hồi kỹ năng), tối thiểu 0.5s
    q: { cd: 2.5, asCd: 0.5, damage: 55, range: 5.5, width: 1.2, stackTime: 6, tornadoSpeed: 22, tornadoRange: 16, tornadoWidth: 2.0, knockup: 1.0, circleRadius: 3.6 },
    e: { cd: 16, dur: 4, width: 6.5 },
    jump: { cd: 1.4, dist: 6.5, time: 0.28, damage: 45, width: 1.5 },
    r: { cd: 20, damage: 260, radius: 5.5, range: 18 },
  },
  anim: {
    idle: 'Yasuo_Idle1.anm', idleAlt: 'Yasuo_Idle2.anm', idleIn: 'Yasuo_Idle_IN.anm',
    run: 'Yasuo_Run1.anm', runFast: 'Run_Fast_Loop', runHaste: 'Run_Haste', runSlow: 'Yasuo_Sheath_Run.anm',
    attacks: ['Attack1', 'Attack2', 'Attack3', 'Attack4'], attackFirst: 'Attack_First', crit: null,
    q: ['Spell1A', 'Spell1B'], q3: 'Spell1C', qDash: 'Spell1_Dash', // Spell1_Wind trong file bị hỏng (thân không có keyframe)
    e: 'Yasuo_Spell2.anm', jump: 'Spell3', r: 'Spell4',
    death: 'Death', respawn: 'Yasuo_Idle_in_Sheathed.anm', recall: 'Recall', recallEnd: 'Recall_Winddown',
    stunned: null, knockIn: null, knock: null,
    danceIn: 'Yasuo_Dance_In.anm', dance: 'Yasuo_Dance_loop.anm',
    laugh: 'Laugh', taunt: 'Taunt', joke: 'Joke',
  },
};

CHAMPS.teemo = {
  name: 'Teemo',
  model: 'assets/teemo.glb',
  headHeight: 1.0, // đầu Teemo rất to nên mốc đầu thấp hơn tướng khác
  yawOffset: 0,
  muzzle: ['Blowgun5', 'Buffbone_Glb_Weapon_1', 'L_Hand'], // ống thổi cầm tay trái
  // anim trong file có khung giật: cuối đòn bắn người gập hẳn xuống, đầu R xoay 100°
  clipTrim: { 'Attack1.ASU_Teemo.anm': [0, 7], 'Crit.ASU_Teemo.anm': [0, 7], Spell1: [0, 7], Spell4_0: [1, 14] },
  sfx: {
    base: 'assets/sfx/teemo/',
    sounds: {
      voAtk: [...seq('BasicAttack_', 4), ...seq('Attack_', 13)],
      voQ: seq('Q_', 6), voW: seq('W_', 3), voR: seq('R_', 9), voRHit: seq('RHit_', 5),
      voP: seq('P_', 6), voPEnd: seq('PEnd_', 3),
      voKill: [...seq('Kill_', 8), ...seq('KillR_', 3)],
      respawn: seq('Respawn_', 5), recall: seq('Recall_', 6), death: seq('Death_', 3),
      laugh: seq('Laugh_', 3), joke: seq('Joke_', 2), taunt: seq('Taunt_', 4), dance: seq('Laugh_', 3),
    },
    synth: { shot: 'blow', critShot: 'blow', hit: 'impact', dart: 'blow', puff: 'gasPuff', plant: 'toss', stealth: 'shimmer', power: 'powerUp' },
  },
  slots: { q: 'Phi tiêu<br>mù', e: 'Chạy<br>nhanh', jump: 'Ngụy<br>trang', r: 'Nấm<br>độc' },
  help: {
    atk: (c, f) => `Phi tiêu ${f.a(c.attack.damage)} sát thương + độc ${f.s(c.attack.poisonDps)} sát thương/giây trong ${c.attack.poisonT}s (không cộng dồn).`,
    q: (c, f) => `Phi tiêu mù: ${f.s(c.q.damage)} sát thương + độc, làm mù ${c.q.blind}s (quái không đánh được). ${f.cd('q')}`,
    e: (c, f) => `Chạy nhanh: +${f.p(c.q.moveMult - 1)} tốc chạy trong ${c.e.dur}s. ${f.cd('e')}`,
    jump: (c, f) => `Ngụy trang: tàng hình tối đa ${c.jump.dur}s, quái mất dấu. Ra khỏi tàng hình: +${f.p(c.jump.bonusRate - 1)} tốc đánh trong ${c.jump.bonusT}s. ${f.cd('jump')}`,
    r: (c, f) => `Nấm độc (${c.r.charges} lượt tích, ${c.r.chargeT}s hồi 1 lượt, tối đa ${c.r.max} nấm): ném xa ${c.r.range}m. Quái dẫm lên: nổ ${c.r.radius}m, ${f.s(c.r.damage)} sát thương + độc ${f.s(c.r.dps)}/giây trong ${c.r.poisonT}s, làm chậm 50% ${c.r.slow}s.`,
  },
  cfg: {
    camera: { dist: 4.0, height: 1.6, side: 0.8 },
    player: { hp: 300, speed: 6.8, sprint: 9.8, slow: 3, regen: 5, radius: 0.45, height: 1.7 },
    // mỗi phát bắn trúng gây độc (độc không cộng dồn, chỉ làm mới thời gian)
    attack: { rate: 1.5, damage: 18, critChance: 0.15, projSpeed: 60, range: 50, color: 0x9be35a, poisonDps: 10, poisonT: 4, holdPose: true },
    q: { cd: 7, damage: 90, blind: 2.5, speed: 55, moveMult: 1.5 }, // moveMult: dùng cho E (chạy nhanh, P.hasteT)
    e: { cd: 14, dur: 4 },
    jump: { cd: 16, dur: 6, bonusRate: 1.6, bonusT: 3 },
    r: { cd: 0.6, charges: 3, chargeT: 9, range: 18, trigger: 1.2, radius: 3.4, damage: 40, dps: 30, poisonT: 4, slow: 3, arm: 0.7, max: 12 },
  },
  anim: {
    idle: 'Idle1_Base', idleAlt: 'Idle1_Base', idleIn: 'Idle_In',
    run: 'Run_Base', runFast: 'Run_Homeguard', runHaste: 'Run_Homeguard', runSlow: 'Run_Base',
    // 2 clip gần giống nhau, luân phiên để có crossfade giữa các phát (cùng 1 clip restart thì bị giật)
    attacks: ['Attack1.ASU_Teemo.anm', 'Crit.ASU_Teemo.anm'], crit: 'Crit.ASU_Teemo.anm',
    q: 'Spell1', e: 'Spell2', jump: 'Idle_stealth_in.ASU_Teemo.anm', r: 'Spell4_0',
    death: 'Death', respawn: 'Respawn', recall: 'Recall', recallEnd: 'Recall_Winddown',
    stunned: 'Stunned', knockIn: 'KnockUp', knock: 'KnockUp',
    danceIn: 'Dance1', dance: 'Dance_1_Spam.ASU_Teemo.anm',
    laugh: 'Laugh', taunt: 'Taunt', joke: 'Joke_Out',
  },
};

CHAMPS.masteryi = {
  name: 'Master Yi',
  model: 'assets/masteryi.glb',
  headHeight: 2.55,
  yawOffset: 0,
  muzzle: ['Buffbone_Cstm_Sword4_Loc', 'Sword', 'L_Hand'], // kiếm cầm tay trái
  // anim đánh trong file dài 1.83s: nhát chém ở khung 5–12, phần sau là thu kiếm về idle -> cắt bỏ
  clipTrim: {
    'masteryi_2013_attack1.anm': [3, 16], 'masteryi_2013_attack2.anm': [3, 16],
    'masteryi_2013_crit.anm': [3, 14], 'masteryi_2013_passive.anm': [3, 16],
  },
  sfx: {
    base: 'assets/sfx/masteryi/',
    sounds: {
      voAtk: [...seq('BasicAttack_', 4), ...seq('Attack_', 6)],
      voQ: seq('Q_', 7), voW: seq('W_', 7), voE: seq('E_', 4), voR: seq('R_', 8),
      death: seq('Death_', 4), laugh: seq('Laugh_', 4), joke: seq('Joke_', 3), taunt: seq('Taunt_', 3),
      atkCast: ['Splash.mp3'], critCast: ['Splash.mp3'], // tiếng vung kiếm
    },
    synth: { atkHit: 'bladeHit', critHit: 'bladeHit', empHit: 'bladeHit', qCast: 'shimmer', qHit: 'bladeHit', blink: 'whoosh', hum: 'hum', power: 'powerUp' },
  },
  slots: { q: 'Tuyệt kỹ<br>Alpha', e: 'Kiếm<br>Wuju', jump: 'Thiền<br>định', r: 'Chiến<br>binh' },
  help: {
    atk: (c, f) => `Chém ${f.a(c.attack.damage)} sát thương, chí mạng ×${c.attack.critMult}. Nhát thứ ${c.attack.passiveEvery} chém đôi.`,
    q: (c, f) => `Alpha Strike: biến mất, chém ${c.q.hits} nhát vào quái gần tâm ngắm (trong ${c.q.range}m), mỗi nhát ${f.s(c.q.damage)} sát thương (+${c.e.bonus} khi có Kiếm Wuju). Không bị đánh trúng khi chém. ${f.cd('q')}`,
    e: (c, f) => `Kiếm Wuju: ${c.e.dur}s mỗi nhát chém +${f.a(c.e.bonus)} sát thương. ${f.cd('e')}`,
    jump: (c, f) => `Thiền định: đứng yên ${c.jump.dur}s, hồi ${f.p(c.jump.heal)} máu tối đa${f.hp(c.jump.heal)}, giảm ${f.p(c.jump.reduce)} sát thương nhận. Di chuyển để huỷ. ${f.cd('jump')}`,
    r: (c, f) => `Chiến binh Wuju: ${c.r.dur}s tốc đánh ×${c.q.rateMult}, tốc chạy +${f.p(c.q.moveMult - 1)}. Hạ quái: kéo dài thêm ${c.r.killExtend}s, hồi chiêu Q còn lại giảm ${f.p(1 - c.r.killQCut)}. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 4.8, height: 2.3, side: 0.9 },
    player: { hp: 400, speed: 7, sprint: 10, slow: 3, regen: 6, radius: 0.5, height: 2.6 },
    // passiveEvery: mỗi nhát thứ N chém đôi; animSpan: anim đánh trải dài bao nhiêu nhịp đánh
    attack: { melee: true, rate: 1.9, damage: 28, critChance: 0.25, critMult: 1.8, range: 3.0, arc: 1.0, lockFrac: 0.7, hitFrac: 0.62, lunge: 0.45, color: 0xc6ff7a, animSpan: 1.0, passiveEvery: 4 },
    q: { cd: 9, damage: 70, range: 11, hits: 4, step: 0.13, rateMult: 1.7, moveMult: 1.35 }, // rateMult/moveMult: dùng cho R (P.hasteT)
    e: { cd: 12, dur: 5, bonus: 20, color: 0xffd34a },
    jump: { cd: 16, dur: 3, heal: 0.35, reduce: 0.7 },
    r: { cd: 32, dur: 8, killExtend: 1.5, killQCut: 0.5 },
  },
  anim: {
    idle: 'masteryi_2013_idle1.anm', idleAlt: 'masteryi_2013_idle2.anm', idleIn: 'masteryi_2013_idle_enter.anm',
    run: 'Run', runFast: 'Run_Fast', runHaste: 'Run_Haste', runSlow: 'Run',
    attacks: ['masteryi_2013_attack1.anm', 'masteryi_2013_attack2.anm'], crit: 'masteryi_2013_crit.anm', passive: 'masteryi_2013_passive.anm',
    q: 'masteryi_2013_crit.anm', jump: 'Spell2_In', jumpLoop: 'Spell2_Loop',
    death: 'Death', respawn: 'Respawn', recall: 'Recall_In', recallEnd: 'Recall_Winddown',
    stunned: 'Stunned', knockIn: null, knock: null,
    danceIn: 'Dance', dance: 'Dance',
    laugh: 'masteryi_2013_laugh.anm', taunt: 'masteryi_2013_taunt.anm', joke: 'masteryi_2013_joke.anm',
  },
};

CHAMPS.ambessa = {
  name: 'Ambessa',
  model: 'assets/ambessa.glb',
  headHeight: 2.7,
  yawOffset: 0,
  muzzle: ['R_Weapon', 'R_Hand'], // 2 lưỡi chó săn ở 2 tay, lấy tay phải
  // anim trong file dài 2.3–2.8s: phần sau là thu thế về idle -> cắt bỏ (xem inspect-glb.js)
  clipTrim: {
    Attack1: [0, 16], Attack2: [0, 16], Crit1: [0, 16],
    'Spell1A.Domina.anm': [0, 31], 'Spell1B.Domina.anm': [0, 31], 'Spell2.Domina.anm': [0, 25],
    'Spell3.Domina.anm': [0, 20], 'Spell4_Hit.Domina.anm': [0, 31],
    'PassiveDash_Spell1A.Domina.anm': [2, 27], 'PassiveDash_Spell1B.Domina.anm': [0, 26], 'PassiveDash_Spell2.Domina.anm': [0, 20],
    'PassiveDash_Spell3.Domina.anm': [0, 26], 'PassiveDash_Spell4.Domina.anm': [3, 26], // khung đầu của 2 anim lướt bị giật
    KnockUp: [0, 28], // khung cuối vai giật ~38°
  },
  sfx: {
    base: 'assets/sfx/ambessa/',
    sounds: {
      voAtk: [...seq('BasicAttack_', 5), ...seq('Attack_', 20)],
      atkCast: [...seq('SFX_BasicAttack_OnCast_', 3), ...seq('SFX_BasicAttackChained1_OnCast_', 3)],
      atkHit: [...seq('SFX_BasicAttack_OnHit_', 3), ...seq('SFX_BasicAttackChained1_OnHit_', 3)],
      critCast: [...seq('SFX_CritAttack_OnCast_', 3), ...seq('SFX_CritAttackChained1_OnCast_', 3)],
      critHit: seq('SFX_CritAttack_OnHit_', 3), empHit: seq('SFX_CritAttackChained1_OnHit_', 3),
      dashCast: seq('SFX_PDash_OnCast_', 2), pReady: ['SFX_PAttackReady_buffactivate_0'],
      q1Cast: seq('SFX_Q1_OnCast_', 3), q1Hit: seq('SFX_Q1_hit_', 3), q1Sweet: seq('SFX_Q1SweetSpot_hit_', 3),
      q2Cast: seq('SFX_Q2_OnCast_', 3), q2Hit: [...seq('SFX_Q2_hit_0_', 3), ...seq('SFX_Q2_hit_1_', 3)], qReady: seq('SFX_QEmpowerReady_OnBuffActivate_0_', 3),
      wCast: seq('SFX_W_OnCast_', 3), wBlock: seq('SFX_W_block_small_', 3), wBlockBig: seq('SFX_W_block_large_', 3),
      wRelease: seq('SFX_WRelease_lesser_buffactivate_', 3), wReleaseBig: seq('SFX_WRelease_greater_buffactivate_', 3), wHit: seq('SFX_WTarget_hit_', 3),
      eCast: seq('SFX_E_OnCast_', 3), eHit: seq('SFX_E_hit_', 2),
      rCast: ['SFX_R_OnCast_0'], rSupp: ['SFX_RBuffSuppressing_OnBuffCast_0'], rEnd: ['SFX_RBuffSuppressing_OnBuffDeactivate_0'],
      voQ1: seq('Q1_', 5), voQ2: seq('Q2_', 5), voW: seq('WParry_', 5), voE: seq('E_', 5), voR: seq('R_', 5),
      voKill: seq('Kill_', 8), voDeath: seq('Death_', 4), death: ['SFX_Death_0'],
      recall: ['SFX_Recall_0'], voRecall: seq('Recall_', 5), respawn: seq('Respawn_', 5),
      dance: ['SFX_Dance_intro_0'], laugh: ['Laugh_0'], joke: ['Joke_0'], taunt: ['Taunt_0'],
    },
    synth: { whoosh: 'whoosh', power: 'powerUp' },
  },
  slots: { q: 'Quét /<br>Đập', e: 'Xé<br>toạc', jump: 'Cự<br>tuyệt', r: 'Hành<br>quyết' },
  help: {
    atk: (c, f) => `Chém ${f.a(c.attack.damage)} sát thương, chí mạng ×${c.attack.critMult}. Nội tại: trong ${c.attack.dashT}s sau Q/R, bấm phím di chuyển để lướt ${c.attack.dashDist}m; nhát đánh kế ×${c.attack.dashMult} sát thương.`,
    q: (c, f) => `Quét kiếm hình quạt ${c.q.range}m: ${f.s(c.q.damage)} sát thương (mép ngoài ${f.s(c.q.damage * c.q.sweetMult)}). Trúng thì trong ${c.q.recast}s bấm Q lần 2: đập đất đường thẳng ${c.q.q2Range}m, ${f.s(c.q.q2Damage)} sát thương + chậm 50% ${c.q.slow}s. ${f.cd('q')}`,
    e: (c, f) => `Xé toạc: xoay chém 2 lần (lướt ${c.e.dashDist}m giữa 2 lần), mỗi lần ${f.s(c.e.damage)} sát thương trong ${c.e.radius}m + chậm 50% ${c.e.slow}s. ${f.cd('e')}`,
    jump: (c, f) => `Cự tuyệt: vận ${c.jump.parry}s (giảm ${f.p(c.jump.reduce)} sát thương nhận, miễn khống chế) rồi lướt ${c.jump.dashDist}m đập đất ${c.jump.radius}m: ${f.s(c.jump.damage)} sát thương, đỡ được đòn thì ${f.s(c.jump.damage * c.jump.parryMult)}. ${f.cd('jump')}`,
    r: (c, f) => `Hành quyết: lao tới quái gần tâm ngắm (trong ${c.r.range}m), khoá chặt rồi đập xuống: ${f.s(c.r.damage)} sát thương lên mục tiêu, ${f.s(c.r.splash)} lên quái trong ${c.r.radius}m, choáng ${c.r.stun}s. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 4.9, height: 2.4, side: 0.9 },
    player: { hp: 420, speed: 7, sprint: 10, slow: 3, regen: 6, radius: 0.55, height: 2.8 },
    // nội tại Bước Chó Săn: sau Q/R (trong dashT giây) ấn phím di chuyển -> lướt dashDist trong dashTime giây;
    // nhát đánh kế trong empT giây được nhân dashMult
    attack: { melee: true, rate: 1.8, damage: 30, critChance: 0.2, critMult: 1.8, range: 3.2, arc: 1.0, lockFrac: 0.7, hitFrac: 0.7, lunge: 0.45, color: 0xff6a3a, animSpan: 1.0, dashDist: 4.5, dashTime: 0.22, dashMult: 1.6, dashT: 4, empT: 3 },
    // q1Hit / q2Hit / e.hits: thời điểm trúng trong anim (giây, tốc độ 1x)
    q: { cd: 7, damage: 60, range: 6, arc: 0.9, sweet: 0.6, sweetMult: 1.5, recast: 4, q1Hit: 0.33, q2Damage: 90, q2Range: 7.5, q2Width: 1.4, q2Hit: 0.3, slow: 1.5 },
    // hit1: lúc xoay lần 1 (giây @1x của Spell3); spin1: thời gian đứng xoay trước khi lướt; spin2Frame: khung xoay của anim lướt
    e: { cd: 8, damage: 40, radius: 4, slow: 1.5, hit1: 0.13, spin1: 0.25, dashDist: 4, dashT: 0.22, spin2Frame: 14 },
    // parry: thời gian vận sức (thủ thế = khung 0..windFrame của Spell2); slamFrame: khung đập của anim lướt sau W
    jump: { cd: 12, parry: 0.45, windFrame: 12, dashDist: 5, dashT: 0.22, slamFrame: 12, reduce: 0.8, damage: 70, parryMult: 1.8, radius: 4.5 },
    r: { cd: 30, range: 15, windup: 0.3, slamT: 0.64, damage: 220, splash: 110, radius: 3.5, stun: 1.2 },
  },
  anim: {
    idle: 'IdleBase', idleAlt: 'IdleIn_01.Domina.anm', idleIn: 'IdleChained_toIdleCombat.Domina.anm', // IdleIn_01 dài 5.2s, không dùng để khoá lúc vào game
    run: 'RunSlow', runFast: 'RunFast', runHaste: 'RunFast', runSlow: 'RunSlow',
    attacks: ['Attack1', 'Attack2'], crit: 'Crit1',
    q: 'Spell1A.Domina.anm', q2: 'Spell1B.Domina.anm', e: 'Spell3.Domina.anm', jump: 'Spell2.Domina.anm',
    rIn: 'Spell4_Windup', r: 'Spell4_Hit.Domina.anm',
    // anim lướt của nội tại, theo skill vừa dùng
    dash: { q: 'PassiveDash_Spell1A.Domina.anm', q2: 'PassiveDash_Spell1B.Domina.anm', e: 'PassiveDash_Spell3.Domina.anm', jump: 'PassiveDash_Spell2.Domina.anm', r: 'PassiveDash_Spell4.Domina.anm' },
    death: 'Death', respawn: 'Respawn', recall: 'Recall', recallEnd: 'Recall_Winddown',
    stunned: 'Stunned', knockIn: 'KnockUp', knock: 'KnockUp',
    danceIn: 'Dance_Intro', dance: 'Dance_Loop',
    laugh: 'Laugh', taunt: 'Taunt_Intro', joke: 'Joke',
  },
};

CHAMPS.galio = {
  name: 'Galio',
  model: 'assets/galio.glb',
  headHeight: 3.3, // tượng khổng lồ: to hơn tướng khác
  tank: true, // tướng đỡ đòn: mua được trang bị chỉ dành cho đỡ đòn (tankOnly)
  yawOffset: 0,
  muzzle: ['Buffbone_Glb_Weapon_1', 'R_Hand'],
  // anim đánh dài 2s: cú đấm ở khung ~10, phần sau là thu tay về idle -> cắt bỏ. Spell4: khung cuối giật đầu/vai
  clipTrim: {
    Attack1: [0, 20], Attack2: [0, 20], Attack3: [0, 20], Attack4: [0, 20], Crit: [0, 20], Attack_Passive: [0, 24],
    Spell4_In: [0, 28], Spell4_Channel: [0, 26],
  },
  sfx: {
    base: 'assets/sfx/galio/',
    sounds: {
      voAtk: [...seq('BasicAttack_', 3), ...seq('Attack_', 24)], voP: seq('PAttack_', 10),
      atkCast: seq('SFX_BasicAttack_OnCast_', 3), critCast: seq('SFX_BasicAttack_OnCast_', 3), atkHit: ['SFX_BasicAttack_OnHit_0'], critHit: ['SFX_BasicAttack_OnHit_0'],
      pReady: ['SFX_P_Buff_OnBuffActivate_0'], pCast: ['SFX_P_Attack_OnCast_0'], empHit: ['SFX_P_Attack_OnHit_0'],
      qCast: ['SFX_Q_OnCast_0'], qLaunch: ['SFX_Q_OnMissileLaunch_0'], qStorm: ['SFX_Q_buffactivate_0'], qHit: seq('SFX_Q_hit_', 3),
      wCast: ['SFX_W_OnCast_0'], wOn: ['SFX_W_OnBuffActivate_0'], wOff: ['SFX_W_OnBuffDeactivate_0'], wShield: seq('SFX_W_ShieldActivation_', 3), wHit: ['SFX_W_hit_0'],
      eCast: ['SFX_E_OnCast_0'], eMove: ['SFX_E_Move_buffactivate_0'], eHit: ['SFX_E_hit_0'],
      rCast: ['SFX_R_OnCast_0'], rHover: ['SFX_R_Hover_buffactivate_0'], rDescent: ['SFX_R_Descent_buffactivate_0'], rLand: ['SFX_R_land_0'], rAoe: ['SFX_R_aoe_0'], rShield: seq('SFX_R_Shield_OnBuffCast_', 3),
      voQ: seq('Q_', 13), voW: seq('W_', 15), voE: seq('E_', 18), voR: ['R_0'],
      voKill: seq('Kill_', 7), voDeath: seq('Death_', 6), death: ['SFX_Death_0'],
      recall: ['SFX_Recall_leadin_0'], voRecall: seq('Recall_', 6), respawn: seq('Respawn_', 7),
      dance: ['SFX_Dance_buffactivate_0'], laugh: ['SFX_Laugh_0'], joke: ['SFX_Joke_0'], taunt: ['SFX_Taunt_0'],
    },
    synth: { whoosh: 'whoosh', power: 'powerUp' },
  },
  slots: { q: 'Gió<br>chiến', e: 'Khiên<br>Durand', jump: 'Đấm<br>công lý', r: 'Người<br>hùng' },
  help: {
    atk: (c, f) => `Đấm ${f.a(c.attack.damage)} sát thương. Nội tại: mỗi ${c.attack.passiveCd}s, cú đấm kế đập đất ${c.attack.passiveR}m, ×${c.attack.passiveMult} sát thương.`,
    q: (c, f) => `Gió chiến: 2 luồng gió bay tới điểm ngắm (tối đa ${c.q.range}m), mỗi luồng ${f.s(c.q.damage)} sát thương, rồi thành lốc xoáy ${c.q.storm}s gây ${f.s(c.q.stormDps)} sát thương/giây trong ${c.q.stormR}m. ${f.cd('q')}`,
    e: (c, f) => `Khiên Durand: vận ${c.e.channel}s giảm ${f.p(c.e.reduce)} sát thương nhận, miễn khống chế, rồi thả ra: ${f.s(c.e.damage)} sát thương trong ${c.e.radius}m, choáng ${c.e.stun}s. ${f.cd('e')}`,
    jump: (c, f) => `Đấm công lý: lấy đà rồi lao ${c.jump.dist}m, ${f.s(c.jump.damage)} sát thương + hất tung ${c.jump.knockup}s quái trên đường. ${f.cd('jump')}`,
    r: (c, f) => `Người hùng xuất trận: bay tới điểm ngắm (tối đa ${c.r.range}m), đáp xuống: ${f.s(c.r.damage)} sát thương trong ${c.r.radius}m + hất tung ${c.r.knockup}s. Không bị đánh trúng khi bay. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 5.6, height: 2.9, side: 1.1 },
    player: { hp: 520, speed: 6.6, sprint: 9.5, slow: 3, regen: 7, radius: 0.75, height: 3.4 },
    // nội tại Cú Đấm Khổng Lồ: mỗi passiveCd giây, nhát đánh kế đập đất vùng passiveR, nhân passiveMult
    attack: { melee: true, rate: 1.4, damage: 34, critChance: 0.15, critMult: 1.8, range: 3.4, arc: 1.05, lockFrac: 0.72, hitFrac: 0.6, lunge: 0.35, color: 0x7fd8ff, animSpan: 1.0,
      passiveCd: 7, passiveMult: 1.8, passiveR: 3.6 },
    // windFrame: lúc vung tay ném gió (giây @1x Spell1); storm: lốc xoáy tồn tại / tick
    q: { cd: 7, range: 16, damage: 45, windSpeed: 26, windFrame: 0.25, storm: 2, tick: 0.25, stormDps: 60, stormR: 2.6 },
    e: { cd: 13, channel: 1.1, reduce: 0.6, radius: 5, damage: 60, stun: 1.2 },
    jump: { cd: 10, windup: 0.32, dist: 9, T: 0.34, damage: 70, width: 1.5, knockup: 0.8 },
    r: { cd: 40, range: 24, rise: 0.9, fly: 0.75, radius: 6, damage: 160, knockup: 1.0 },
  },
  anim: {
    idle: 'Idle1_Base', idleAlt: 'Idle2_Base', idleIn: 'Spell1_To_Run', // IdleIn dài 3.7s, không dùng để khoá lúc vào game
    run: 'Run_Base', runFast: 'Run_Base', runHaste: 'Run_Haste', runSlow: 'Run_Base',
    attacks: ['Attack1', 'Attack2', 'Attack3', 'Attack4'], crit: 'Crit', passive: 'Attack_Passive',
    q: 'Spell1',
    eIn: 'Spell2_TRA', eLoop: 'Galio_spell2_idle.anm', e: 'Spell2_Idle_Cast',
    eRun: 'Galio_spell2_run.anm', eRunCast: 'Spell2_Run_Cast', // E vừa chạy vừa vận / thả
    jumpIn: 'Spell3_Windup', jump: 'Spell3', jumpHit: 'Spell3_Hit',
    rIn: 'Spell4_In', rFly: 'Spell4_Channel', r: 'Spell4_Out',
    death: 'Death', respawn: 'Respawn', recall: 'Recall', recallEnd: 'Recall_Winddown',
    stunned: 'Idle1_Base', knockIn: null, knock: null,
    danceIn: 'Dance_In', dance: 'Dance_Loop',
    laugh: 'Laugh', taunt: 'Taunt', joke: 'Joke',
  },
};

CHAMPS.heimerdinger = {
  name: 'Heimerdinger',
  model: 'assets/heimerdinger.glb',
  headHeight: 1.25, // yordle đầu to, thấp hơn tướng người
  yawOffset: 0,
  muzzle: ['Buffbone_Glb_Weapon_1', 'R_Weapon', 'R_Hand'],
  // anim đánh có khung đầu giật mạnh (R_Shoulder ~65°); cắt phần thu tay về idle
  clipTrim: {
    Attack1: [1, 34], Attack2: [1, 34], Crit: [1, 38],
    'Heimerdinger_Base_Spell1.anm': [0, 20], 'Heimerdinger_Base_Spell2.anm': [0, 18], 'Spell3_Base': [0, 28],
    Run: [0, 23], Run_Fast: [0, 23],
  },
  sfx: {
    base: 'assets/sfx/heimerdinger/',
    sounds: {},
    synth: {
      shot: 'cannon', critShot: 'bigCannon', hit: 'impact',
      qCast: 'powerUp', deploy: 'stick', turretShot: 'cannon',
      charge: 'powerUp', chargeShot: 'bigCannon',
      eCast: 'toss', eBoom: 'explosion', rocket: 'whoosh', rocketHit: 'impact',
      rCast: 'powerUp', rBoom: 'bigCannon', death: 'explosion',
    },
  },
  slots: { q: 'Trụ<br>súng', e: 'Lựu<br>đạn', jump: 'Tên<br>lửa', r: 'Turret<br>tối thượng' },
  help: {
    atk: (c, f) => `Bắn đạn năng lượng ${f.a(c.attack.damage)} sát thương.`,
    q: (c, f) => `Đặt trụ H-28G (tối đa ${c.q.max}, ${c.q.hp} HP): bắn ${f.s(c.q.damage)} sát thương mỗi ${c.q.rate}s trong ${c.q.atkRange}m. Quái có thể phá trụ. Cứ ${c.q.charge}s tụ lực bắn tia xuyên mọi mục tiêu, sát thương ×${c.q.chargeMult}. ${f.cd('q')}`,
    e: (c, f) => `Lựu đạn điện: nổ ${c.e.radius}m, ${f.s(c.e.damage)} sát thương, làm chậm ${c.e.slow}s và tê liệt ${c.e.stun}s. ${f.cd('e')}`,
    jump: (c, f) => `Loạt ${c.jump.count} tên lửa hình quạt, mỗi quả ${f.s(c.jump.damage)} sát thương. ${f.cd('jump')}`,
    r: (c, f) => `Turret tối thượng (tối đa ${c.r.max}, ${c.r.hp} HP): bắn ${f.s(c.r.damage)} sát thương mỗi ${c.r.rate}s trong ${c.r.atkRange}m, tồn tại ${c.r.life}s, tốc độ bắn gấp đôi. Quái có thể phá trụ. Cứ ${c.r.charge}s tụ lực bắn tia xuyên mọi mục tiêu, sát thương ×${c.r.chargeMult}. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 4.3, height: 1.9, side: 0.85 },
    player: { hp: 340, speed: 6.6, sprint: 9.6, slow: 3, regen: 5, radius: 0.45, height: 1.9 },
    attack: { rate: 1.4, damage: 17, critChance: 0.15, projSpeed: 58, range: 50, color: 0x7fe3ff, holdPose: true },
    q: { cd: 9, placeRange: 16, damage: 26, rate: 1.0, atkRange: 11, hp: 320, max: 3, color: 0x7fe3ff, charge: 4.5, chargeMult: 2, chargeRange: 44 },
    e: { cd: 12, placeRange: 14, radius: 3.2, damage: 65, slow: 2, stun: 0.9, delay: 0.45 },
    jump: { cd: 11, count: 5, damage: 24, speed: 64, range: 34, side: 2.6, color: 0xffb347 },
    r: { cd: 42, placeRange: 18, damage: 55, rate: 0.4, atkRange: 12, life: 28, hp: 700, max: 1, color: 0xffb347, charge: 3.5, chargeMult: 2, chargeRange: 50 },
  },
  anim: {
    idle: 'Idle1_Base', idleAlt: 'Heimerdinger_Base_Idle4.anm', idleIn: 'Idle_In1',
    run: 'Run', runFast: 'Run_Fast', runHaste: 'Heimerdinger_Base_Run_Haste1.anm', runSlow: 'Run_Swag',
    attacks: ['Attack1', 'Attack2'], crit: 'Crit',
    q: 'Heimerdinger_Base_Spell1.anm', e: 'Spell3_Base', jump: 'Heimerdinger_Base_Spell2.anm',
    rIn: 'Spell4_In', r: 'Spell4_Loop', rEnd: 'Spell4_Winddown',
    death: 'Death_Base', respawn: 'Heimerdinger_Base_Respawn.anm', recall: 'Heimerdinger_Base_Recall.anm', recallEnd: 'Spell4_Winddown',
    stunned: 'Idle1_Base', knockIn: null, knock: null,
    danceIn: 'Dance_Windup', dance: 'Dance_Loop',
    laugh: 'Heimerdinger_Base_Laugh.anm', taunt: 'Taunt_Base', joke: 'Heimerdinger_Base_Joke.anm',
  },
};

let CHAMP = null; // tướng đang chơi
const ANIM = {};

// Xương thuộc "nửa dưới" — để vừa chạy vừa bắn (chân chạy, thân trên bắn)
const LOWER_RE = /^(Root|Pelvis|[LR]_Hip|[LR]_Knee|[LR]_Foot|[LR]_Toe|[LR]_Coat)/i;

// =====================================================================
//  Scene
// =====================================================================
const $ = (id) => document.getElementById(id);