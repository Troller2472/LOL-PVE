const HOOKS = {
  galio: {
    update: updateGalio,
    // nội tại Cú Đấm Khổng Lồ: nhát đánh kế đập đất cả vùng
    beforeSwing: () => {
      if (P.galPT > 0) return {};
      const A = CFG.attack;
      P.galPT = A.passiveCd;
      sfx('pCast', { vol: 0.8 });
      vo('voP', { chance: 0.4 });
      return { name: ANIM.passive, mult: A.passiveMult, emp: true, aoe: A.passiveR };
    },
    dmgTaken: () => {
      if (!(P.galWT > 0)) return 1;
      sfx('wShield', { minGap: 0.25, vol: 0.6 });
      return 1 - CFG.e.reduce;
    },
    ccImmune: () => P.galWT > 0 || P.galRT > 0 || P.galCcT > 0,
    active: () => ({ e: P.galWT > 0 }),
    // Khiên Durand: vừa đi vừa vận, chậm lại, không đấm
    locoAnim: (a, mv) => (P.galWOn ? (mv ? ANIM.eRun : ANIM.eLoop) : a),
    moveMult: () => (P.galWOn ? 0.7 : 1),
    noAttack: () => P.galWOn || (P.upperT > 0 && (P.anim === ANIM.q || P.anim === ANIM.eIn)),
    passive: () => (P.galPT > 0 ? `Cú Đấm Khổng Lồ ${Math.ceil(P.galPT)}s` : 'Cú Đấm Khổng Lồ sẵn sàng!') + (P.galWT > 0 ? '  ·  Khiên Durand' : '') + (P.galCcT > 0 && !(P.galWT > 0) ? `  ·  Kháng khống chế ${P.galCcT.toFixed(1)}s` : ''),
  },
  ambessa: {
    update: updateAmbessa,
    // nội tại: nhát đánh đầu tiên sau khi lướt được cường hoá
    beforeSwing: () => {
      if (!(P.ambEmpT > 0)) return {};
      P.ambEmpT = 0;
      return { mult: CFG.attack.dashMult, emp: true };
    },
    dmgTaken: () => {
      if (P.ambParryT > 0) {
        sfx(P.ambParried ? 'wBlock' : 'wBlockBig', { minGap: 0.1 });
        if (!P.ambParried) dmgNumber(P.pos.clone().setY(3), 'Đỡ!', '#ffd040', 22);
        P.ambParried = true;
        return 1 - CFG.jump.reduce;
      }
      return 1;
    },
    ccImmune: () => P.ambParryT > 0 || P.ambRT > 0,
    active: () => ({ q: P.ambQ2T > 0, jump: P.ambParryT > 0 }),
    passive: () => [P.ambDashT > 0 ? 'Bước Chó Săn: ấn di chuyển để lướt!' : P.ambEmpT > 0 ? 'Nhát đánh cường hoá!' : 'Bước Chó Săn', P.ambQ2T > 0 ? `Q: Đập đất ${P.ambQ2T.toFixed(1)}s` : ''].filter(Boolean).join('  ·  '),
  },
  yasuo: {
    passive: () => { const st = gameTime <= P.qStackT ? P.qStacks : 0; return st >= 2 ? 'Q: Lốc xoáy sẵn sàng!' : `Bão kiếm ${st}/2`; },
  },
  tristana: { active: () => ({ q: P.hasteT > 0 }) },
  masteryi: {
    update: updateYi,
    // nội tại Song kiếm: mỗi nhát thứ N chém 2 lần
    beforeSwing: () => {
      P.yiHits = (P.yiHits || 0) + 1;
      if (P.yiHits % CFG.attack.passiveEvery === 0) return { name: ANIM.passive, double: true };
      return {};
    },
    bonusDmg: () => (P.wujuT > 0 ? CFG.e.bonus : 0),
    dmgTaken: () => (P.medT > 0 ? 1 - CFG.jump.reduce : 1),
    onKill: () => {
      if (P.hasteT > 0) { P.hasteT += CFG.r.killExtend; P.cd.q *= CFG.r.killQCut; }
    },
    active: () => ({ e: P.wujuT > 0, jump: P.medT > 0, r: P.hasteT > 0 }),
    passive: () => {
      const n = (P.yiHits || 0) % CFG.attack.passiveEvery;
      const parts = [n === CFG.attack.passiveEvery - 1 ? 'Song kiếm sẵn sàng!' : `Song kiếm ${n}/${CFG.attack.passiveEvery - 1}`];
      if (P.hasteT > 0) parts.push(`Wuju ${P.hasteT.toFixed(1)}s`);
      if (P.medT > 0) parts.push('Thiền định');
      return parts.join('  ·  ');
    },
  },
  teemo: {
    update: updateTeemo,
    active: () => ({ e: P.hasteT > 0, jump: P.stealthT > 0 }),
    passive: () => [P.stealthT > 0 ? `Tàng hình ${P.stealthT.toFixed(1)}s` : P.atkBuffT > 0 ? 'Phục kích: bắn nhanh!' : '', `Nấm ${P.shrooms}/${CFG.r.charges}`].filter(Boolean).join('  ·  '),
    onAttack: breakStealth,
    onHit: (pr, e) => {
      if (pr.kind === 'shot' || pr.kind === 'blind') poison(e, CFG.attack.poisonDps, CFG.attack.poisonT);
      if (pr.kind === 'blind') { e.blindT = CFG.q.blind; dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 1.4), 'MÙ', '#d7ff4a', 20); }
    },
  },
  heimerdinger: {
    active: () => ({ r: heimTurrets.some((t) => t.local && t.apex && !t.dead) }),
    passive: () => {
      const q = heimTurrets.filter((t) => t.local && !t.apex && !t.dead).length;
      const r = heimTurrets.filter((t) => t.local && t.apex && !t.dead).length;
      return `Trụ ${q}/${CFG.q.max}${r ? '  ·  Turret tối thượng' : ''}`;
    },
  },
};
const atkRate = () => (P.hasteT > 0 ? CFG.q.rateMult || 1 : 1) * (P.atkBuffT > 0 ? CFG.jump.bonusRate || 1 : 1)
  * (1 + pct('as') + dynStat('as') / 100); // tốc đánh từ cấp / trang bị / lõi

const SKILLS = {
  tristana: { q: triQ, e: triE, jump: triJump, r: triR },
  yasuo: { q: yasQ, e: yasWall, jump: yasDash, r: yasR },
  teemo: { q: teeQ, e: teeE, jump: teeStealth, r: teeR },
  heimerdinger: { q: heimQ, e: heimE, jump: heimJump, r: heimR },
  masteryi: { q: yiQ, e: yiE, jump: yiMeditate, r: yiR },
  ambessa: { q: ambQ, e: ambE, jump: ambW, r: ambR },
  galio: { q: galQ, e: galW, jump: galE, r: galR },
};
const castQ = () => SKILLS[CHAMP.id].q();
const castE = () => SKILLS[CHAMP.id].e();
const castJump = () => SKILLS[CHAMP.id].jump();
const castR = () => SKILLS[CHAMP.id].r();

function castRecall() {
  if (P.cd.b > 0 || P.state !== 'loco') return;
  stopSnd(P.lockSnd);
  P.lockSnd = sfx('recall', { vol: 0.8 });
  vo('voRecall', { chance: 0.6 });
  lock(ANIM.recall, { dur: CFG.recall.time, cancel: true, recall: true, onEnd: () => {
    P.hp = CFG.player.hp;
    P.cd.b = 3;
    if (NET.on) placeAtSpawn(); else P.pos.copy(curSpawn()); // về bệ hồi sinh (Long Giới mở: bệ trong sảnh)
    boom(P.pos.clone().setY(1), 2.5, 0x59b3ff);
    dmgNumber(P.pos.clone().setY(2.6), 'Đầy máu!', '#7cf', 20);
    lock(ANIM.recallEnd, { cancel: true });
  } });
}
function emote(which) {
  if (P.state !== 'loco') return;
  stopSnd(P.lockSnd);
  P.lockSnd = sfx(which, { vol: 0.8 });
  if (which === 'dance') lock(ANIM.danceIn, { cancel: true, onEnd: () => lock(ANIM.dance, { cancel: true, loop: true, dur: Infinity }) });
  else lock(ANIM[which], { cancel: true });
}

// gọi kỹ năng; hồi chiêu tăng lên nghĩa là đã dùng thật -> báo cho lõi/trang bị (onCast)
const castSlot = (slot, fn) => () => {
  if (slot === 'r' && hasAug('basics')) return banner('Đơn Giản Hóa: không dùng được R', 1);
  const before = P.cd[slot];
  fn();
  if (P.cd[slot] > before + 0.01) progressCast(slot);
};
function onKey(code) {
  // đang mở bảng chọn lõi / cửa hàng: chỉ nhận phím của bảng đó
  // ESC: chỉ đóng cửa hàng, không khoá chuột lại (trình duyệt không cho khoá chuột từ phím ESC -> rơi về menu); bấm vào màn hình để chơi tiếp
  if (MODAL === 'shop') { if (code === 'KeyP') toggleShop(false); else if (code === 'Escape') toggleShop(false, false); return; }
  if (MODAL === 'aug') { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(code); if (i >= 0 && PR.offer?.[i]) chooseAug(PR.offer[i]); else if (code === 'KeyR') rerollAug(); return; }
  if (code === 'KeyP' && started && CHAMP) return toggleShop(true);
  if (code === 'KeyN' && started && CHAMP && PR.queue.length && P.state !== 'dead') return openAugPick();
  // phím Tab (bảng xem anim) đã tắt theo yêu cầu; bảng vẫn mở được bằng GAME.panel() khi debug
  if (code === 'KeyM') { VOL.mute = !VOL.mute; applyVol(); syncSettings(); banner(VOL.mute ? 'Tắt âm thanh' : 'Bật âm thanh', 0.8); return; }
  if (CINE.on) return; // đang chiếu cảnh mở cổng
  if (VC.on) { if (code === 'Space' || code === 'Enter' || code === 'Escape') skipVoidCine(); return; } // cảnh phim Hư Không
  if (code === 'KeyF' && started && CHAMP) return buyCookie(); // Bánh Quy Poro
  if (code === 'Enter' && P.state === 'dead') return respawn();
  if (code === 'Escape' && fallback) { fallback = false; $('start').classList.remove('hidden'); return; }
  if (!started || !CHAMP) return;
  ({
    KeyQ: castSlot('q', castQ), KeyE: castSlot('e', castE), Space: castSlot('jump', castJump), KeyR: castSlot('r', castR), KeyB: castRecall,
    Digit1: () => emote('dance'), Digit2: () => emote('laugh'), Digit3: () => emote('taunt'), Digit4: () => emote('joke'),
  })[code]?.();
}
