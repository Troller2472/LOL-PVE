// ---------- damage / death ----------
// trueDmg: sát thương chuẩn — bỏ qua mọi giảm sát thương (kỹ năng tướng, % giảm, lõi/trang bị onHurt), khiên vẫn đỡ
function hurtPlayer(dmg, { knock = false, stun = 0, trueDmg = false } = {}) {
  if (P.state === 'dead' || P.invT > 0 || DBG.god) return; // DBG.god: bảng debug F9
  if (!trueDmg) dmg *= HOOKS[CHAMP.id]?.dmgTaken?.() ?? 1;
  if (HOOKS[CHAMP.id]?.ccImmune?.() || DBG.noCC) { knock = false; stun = 0; } // miễn khống chế (Ambessa W/R, bảng debug)
  const raw = dmg;
  if (trueDmg) { if (P.shield > 0) { const a = Math.min(P.shield, dmg); P.shield -= a; dmg -= a; } }
  else dmg = progressHurt(dmg); // giảm sát thương / lõi / khiên
  P.hp -= dmg;
  P.lastHurt = gameTime;
  if (ABY.on && dmg > 0) abyHurtCor(dmg); // Lòng Hư Không: trúng đòn tăng Ăn Mòn
  dmgNumber(P.pos.clone().setY(P.pos.y + 2.5), dmg > 0.5 ? '-' + Math.round(dmg) : 'Khiên', dmg > 0.5 ? '#ff5a5a' : '#e8eef8', 20);
  $('hurt').style.opacity = 0.7;
  setTimeout(() => ($('hurt').style.opacity = 0), 120);
  if (P.recalling) endLock(true);
  if (P.hp <= 0 && !tryRevive()) return die();
  progressAfterHurt(raw);
  if (P.state === 'air') return;
  if (knock) {
    P.kup = { t: 0, T: 1.0 };
    lock(ANIM.knockIn, { dur: dur(ANIM.knockIn), fade: 0.05, onEnd: () => { lock(ANIM.knock, { dur: 1.0 - dur(ANIM.knockIn) + 0.25 }); P.ccLock = true; } });
    P.ccLock = true;
  } else if (stun > 0) {
    lock(ANIM.stunned, { dur: stun, loop: true, fade: 0.08 });
    P.ccLock = true;
    P.stunT = gameTime + stun; // sao bay quanh đầu (updateStatusFx)
  }
}
function die() {
  if (DBG.god) { P.hp = CFG.player.hp; return; } // bảng debug: bất tử (rơi vực, ăn mòn…)
  progressDeath();
  stopSnd(P.lockSnd);
  sfx('death');
  vo('voDeath');
  P.hp = 0;
  P.state = 'dead';
  P.kup = null;
  P.air = null;
  P.pos.y = 0;
  P.anim = ANIM.death;
  playFull(ANIM.death, { loop: false, restart: true, fade: 0.1 });
  $('dead').classList.remove('hidden');
  document.exitPointerLock();
  if (coopDown()) startDown(); // chơi chung: gục tại chỗ, chờ đồng đội cứu
}
// force: hết giờ gục (chơi chung) · here: được đồng đội cứu dậy tại chỗ
function respawn(force = false, here = false) {
  if (P.state !== 'dead') return;
  if (DOWN.on && DOWN.t > 0 && !force) return; // chơi chung: phải đợi cứu hoặc hết giờ
  const by = DOWN.by;
  endDown();
  $('dead').classList.add('hidden');
  P.hp = CFG.player.hp * (here ? REVIVE_HP : 1);
  if (!here) {
    if (NET.on) placeAtSpawn(); else P.pos.copy(curSpawn());
    for (const k in P.cd) P.cd[k] = 0;
  }
  P.invT = here ? 2 : 3;
  lock(ANIM.respawn, { fade: 0.1 });
  stopSnd(P.lockSnd);
  P.lockSnd = sfx('respawn');
  boom(P.pos.clone().setY(1), 3, here ? 0x7dff9a : 0x59b3ff);
  if (here && by) toast(`${by} đã cứu bạn!`, '#9f9');
  lockPointer();
}
