// ---------- Galio ----------
// dùng skill ngay cả khi đang trong nhịp đấm (huỷ phần thu tay), nhưng không huỷ skill khác
// cc = true (E, Space): dùng được cả khi đang bị choáng / hất tung -> giải khống chế
function galCanCast(cc = false) {
  if (P.galWOn) return false; // đang vận Khiên Durand
  if (P.state === 'loco') return true;
  if (cc && P.state === 'lock' && P.ccLock) {
    P.kup = null; P.pos.y = 0; P.stunT = 0;
    return true;
  }
  return P.state === 'lock' && P.lastSwing > (P.galCastT ?? -9) && gameTime - P.lastSwing < 0.6;
}
function galCast() {
  P.galCastT = gameTime; P.lunge = null;
  if (P.state === 'lock') endLock(true); // huỷ nhịp đấm / khống chế để Q, E vừa đi vừa cast
}
// sau khi thi triển: kháng khống chế thêm 2s (t = thời gian còn lại của skill)
function galCcAfter(t) { P.galCcT = Math.max(P.galCcT || 0, t + 2); }
// Q: 2 luồng gió từ 2 bên bay tới điểm ngắm, chạm đích thì thành lốc xoáy gây sát thương liên tục
function galQ() {
  const Q = CFG.q;
  if (P.cd.q > 0 || !galCanCast()) return;
  P.cd.q = Q.cd;
  galCast();
  const aim = aimHit().point.clone().setY(0);
  const dir = aim.clone().sub(P.pos).setY(0);
  let d = dir.length();
  if (d < 0.01) dir.copy(fwdOf(P.yaw));
  dir.normalize();
  d = THREE.MathUtils.clamp(d, 4, Q.range);
  const tgt = P.pos.clone().setY(0).addScaledVector(dir, d);
  P.yaw = Math.atan2(dir.x, dir.z);
  const sp = 1.2, T = dur(ANIM.q) / sp * 0.75;
  // chỉ thân trên ném gió, chân vẫn chạy được (đứng yên thì cả người cùng anim)
  upper.play(ANIM.q, { loop: false, speed: sp, restart: true, fade: 0.05 });
  if (!moving()) lower.play(ANIM.q, { loop: false, speed: sp, restart: true, fade: 0.05 });
  P.upperT = T;
  P.anim = ANIM.q;
  after(T, () => { if (P.state !== 'dead') galCcAfter(0); });
  sfx('qCast');
  vo('voQ', { chance: 0.7 });
  after(Q.windFrame / sp, () => {
    if (P.state === 'dead') return;
    sfx('qLaunch');
    const side = new THREE.Vector3(dir.z, 0, -dir.x);
    for (const s of [-1, 1]) {
      const from = P.pos.clone().setY(2.2).addScaledVector(side, s * 1.2);
      const to = tgt.clone().setY(1.0);
      const v = to.clone().sub(from);
      spawnProj({ owner: 'player', kind: 'gwind', pos: from, dir: v.clone().normalize(), speed: Q.windSpeed, radius: 0.6, dmg: Q.damage, color: 0x9fe8ff, range: v.length(), pierce: true, hitSet: new Set(), spinRing: true });
    }
    after(d / Q.windSpeed, () => galStorm(tgt));
  });
}
function galStorm(c) {
  const Q = CFG.q, n = Math.round(Q.storm / Q.tick);
  sfx('qStorm', { pos: c.clone() });
  shockwave(c.clone().setY(0.2), Q.stormR * 1.8, 0xbff4ff, 0.4);
  pillar(c.clone(), 0x9fe8ff, 5, Q.stormR * 0.7, Q.storm);
  decal(c, Q.stormR * 1.1, TEX.crack, 0x9fe8ff, Q.storm, { add: true, opacity: 0.6, fadeOut: 0.5 });
  for (let i = 0; i < n; i++) after(i * Q.tick, () => {
    emit(c.clone().setY(0.4), { type: 'smoke', n: 5, color: 0xcfefff, speed: 4, flat: true, up: 3, life: [0.4, 0.8], size: 0.7, sizeEnd: 1.8, alpha: 0.35, spin: 4, spread: Q.stormR * 0.5 });
    emit(c.clone().setY(1.5), { type: 'glow', n: 4, color: 0x9fe8ff, speed: 3, up: 2, life: [0.3, 0.5], size: 0.35, spread: Q.stormR * 0.6 });
    let hit = false;
    for (const e of enemies) {
      if (e.dying || horizDist(e.pos, c) > Q.stormR + e.def.r) continue;
      damageEnemy(e, Q.stormDps * Q.tick);
      hit = true;
    }
    if (hit && i % 3 === 0) sfx('qHit', { pos: c.clone(), vol: 0.6, minGap: 0.2 });
  });
}
// E (W trong LoL): vận sức giảm sát thương + miễn khống chế, thả ra làm choáng quái xung quanh
function galW() {
  const E = CFG.e;
  if (P.cd.e > 0 || !galCanCast(true)) return;
  P.cd.e = E.cd;
  galCast();
  P.galWT = E.channel;
  P.galWOn = true; // vận sức: vẫn đi được (anim spell2_idle / spell2_run qua hook locoAnim)
  galCcAfter(E.channel + 0.6);
  P.yaw = aimYaw();
  sfx('wCast');
  sfx('wOn', { vol: 0.7 });
  vo('voW', { chance: 0.6 });
  const shield = new THREE.Mesh(bubble.geometry, bubbleMat(0x9fe8ff));
  addFx(shield, E.channel, (k) => {
    shield.position.copy(P.pos).setY(1.7);
    shield.scale.set(1.8, 2.1, 1.8);
    shield.material.uniforms.uT.value = gameTime;
    shield.material.uniforms.uOp.value = 0.35 + 0.5 * k; // sáng dần tới lúc thả
  });
  const release = () => {
    P.galWT = 0;
    P.galWOn = false;
    if (P.state === 'dead') return;
    // thả khiên: đang chạy thì dùng bản vừa chạy vừa cast
    const mv = moving(), name = mv ? ANIM.eRunCast : ANIM.e;
    if (P.state === 'loco') {
      upper.play(name, { loop: false, restart: true, fade: 0.05 });
      if (!mv) lower.play(name, { loop: false, restart: true, fade: 0.05 });
      P.upperT = dur(name) * 0.85;
      P.anim = name;
    }
    galCcAfter(dur(name) * 0.85);
    const c = P.pos.clone().setY(0);
    groundSlam(c.clone().setY(0.3), E.radius, 0x7fd8ff);
    shockwave(c.clone().setY(0.4), E.radius * 2, 0xbff4ff, 0.5, { opacity: 0.8 });
    shake(0.2);
    sfx('wOff', { vol: 0.7 });
    let n = 0;
    for (const e of enemies) {
      if (e.dying || horizDist(e.pos, c) > E.radius + e.def.r) continue;
      damageEnemy(e, E.damage);
      e.rootT = Math.max(e.rootT, E.stun); // khiêu khích = đứng đơ, không đánh được
      e.blindT = Math.max(e.blindT, E.stun);
      sparks(e.pos.clone().setY(e.baseY), 0x9fe8ff, 4);
      n++;
    }
    if (n) { sfx('wHit'); dmgNumber(P.pos.clone().setY(3.8), 'Khiêu khích!', '#9fe8ff', 20); }
  };
  upper.play(ANIM.eIn, { loop: false, restart: true, fade: 0.05 });
  if (!moving()) lower.play(ANIM.eIn, { loop: false, restart: true, fade: 0.05 });
  P.upperT = 0.25;
  P.anim = ANIM.eIn;
  after(E.channel, release);
}
// Space (E trong LoL): lấy đà rồi lao tới, hất tung quái trên đường
function galE() {
  const J = CFG.jump;
  if (P.cd.jump > 0 || !galCanCast(true)) return;
  P.cd.jump = J.cd;
  galCast();
  galCcAfter(J.windup + J.T + 0.32); // miễn khống chế từ lúc lấy đà tới 2s sau khi đáp
  P.yaw = aimYaw();
  sfx('eCast');
  vo('voE', { chance: 0.6 });
  lock(ANIM.jumpIn, { dur: J.windup, speed: dur(ANIM.jumpIn) / (J.windup + 0.1), fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    const dir = fwdOf(P.yaw), from = P.pos.clone().setY(0);
    const to = from.clone().addScaledVector(dir, J.dist);
    pushOut(to, CFG.player.radius);
    const d = Math.max(0.5, to.distanceTo(from));
    P.state = 'air';
    P.onLockEnd = null; P.lockCancel = false; P.lunge = null;
    P.air = { from: P.pos.clone(), to, t: 0, T: J.T, h: 0.15, onLand: () => {
      dashTrail(from, P.pos, 0x7fd8ff, { y: 1.6, width: 1.3, T: 0.4 });
      lock(ANIM.jumpHit, { dur: 0.32, fade: 0.12 });
    } };
    P.anim = ANIM.jump;
    playFull(ANIM.jump, { loop: false, speed: dur(ANIM.jump) / (J.T + 0.1), restart: true, fade: 0.05 });
    sfx('eMove');
    emit(from.clone().setY(0.2), { type: 'smoke', n: 10, color: 0x8a8a90, speed: 4, flat: true, up: 0.8, life: [0.4, 0.8], size: 0.8, sizeEnd: 2, alpha: 0.5 });
    // quái trên đường lao: trúng lúc Galio đi ngang qua
    for (const e of lineHit(from, dir, d, J.width)) {
      const k = THREE.MathUtils.clamp(((e.pos.x - from.x) * dir.x + (e.pos.z - from.z) * dir.z) / d, 0, 1);
      after(k * J.T, () => {
        if (e.dying) return;
        damageEnemy(e, J.damage);
        knockupEnemy(e, J.knockup);
        sparks(e.pos.clone().setY(e.baseY), 0x9fe8ff, 6);
        sfx('eHit', { minGap: 0.1 });
        shake(0.08);
      });
    }
  } });
}
// R: bay lên rồi đáp xuống điểm ngắm, hất tung quái trong vùng. Không bị đánh trúng từ lúc bay
function galR() {
  const R = CFG.r;
  if (P.cd.r > 0 || !galCanCast()) return;
  const aim = aimHit().point.clone().setY(0);
  const dir = aim.clone().sub(P.pos).setY(0);
  let d = dir.length();
  if (d < 0.01) dir.copy(fwdOf(P.yaw));
  dir.normalize();
  d = THREE.MathUtils.clamp(d, 0, R.range);
  const tgt = P.pos.clone().setY(0).addScaledVector(dir, d);
  pushOut(tgt, CFG.player.radius);
  P.cd.r = R.cd;
  galCast();
  P.yaw = Math.atan2(dir.x, dir.z);
  P.galRT = R.rise + R.fly + 0.3;
  P.invT = Math.max(P.invT, P.galRT);
  sfx('rCast');
  sfx('rHover', { vol: 0.7 });
  vo('voR');
  // vòng báo hiệu chỗ đáp
  const ring = new THREE.Mesh(new THREE.RingGeometry(R.radius - 0.3, R.radius, 64), new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(tgt).setY(0.06);
  addFx(ring, R.rise + R.fly, (k) => { ring.material.opacity = 0.4 + 0.5 * k; ring.rotation.z += 0.02; });
  const land = () => {
    if (P.state === 'dead') return;
    lock(ANIM.r, { dur: dur(ANIM.r) * 0.7, fade: 0.05 });
    galCcAfter(dur(ANIM.r) * 0.7);
    const c = P.pos.clone().setY(0);
    groundSlam(c.clone().setY(0.4), R.radius, 0x7fd8ff, { T: 5 });
    shockwave(c.clone().setY(0.3), R.radius * 2.2, 0xbff4ff, 0.7, { opacity: 0.8 });
    lightFlash(c.clone().setY(2), 0x9fe8ff, 40, 14, 0.4);
    shake(0.5);
    sfx('rLand');
    sfx('rAoe');
    for (const e of enemies) {
      if (e.dying || horizDist(e.pos, c) > R.radius + e.def.r) continue;
      damageEnemy(e, R.damage, true, 'R ');
      knockupEnemy(e, R.knockup);
    }
  };
  lock(ANIM.rIn, { dur: R.rise, speed: dur(ANIM.rIn) / R.rise, fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    P.state = 'air';
    P.onLockEnd = null; P.lockCancel = false; P.lunge = null;
    P.air = { from: P.pos.clone(), to: tgt, t: 0, T: R.fly, h: 6, onLand: land };
    P.anim = ANIM.rFly;
    playFull(ANIM.rFly, { loop: false, speed: dur(ANIM.rFly) / R.fly, restart: true, fade: 0.1 });
    sfx('rDescent');
    emit(P.pos.clone().setY(0.2), { type: 'smoke', n: 14, color: 0x8a8a90, speed: 5, flat: true, up: 1, life: [0.5, 0.9], size: 0.9, sizeEnd: 2.4, alpha: 0.5 });
  } });
}
function updateGalio(dt) {
  P.galWT -= dt; P.galRT -= dt;
  P.galCcT = (P.galCcT || 0) - dt;
  if (P.galCcT > 0 && P.state !== 'dead' && Math.random() < dt * 10) emit(_ev.copy(P.pos).setY(P.pos.y + 0.3), { n: 1, color: 0x9fe8ff, color2: 0xffffff, speed: 0.4, up: 2.5, life: [0.4, 0.7], size: 0.22, spread: 0.9, flat: true }); // kháng khống chế
  const was = P.galPT > 0;
  P.galPT = (P.galPT ?? 0) - dt;
  if (was && P.galPT <= 0) sfx('pReady', { vol: 0.6 }); // nội tại sẵn sàng
  if (P.galPT <= 0 && P.state !== 'dead' && Math.random() < dt * 20) emit(muzzleWorld(), { n: 1, color: 0x7fd8ff, color2: 0xffffff, speed: 0.8, up: 1, life: [0.2, 0.4], size: 0.35 });
}

// =====================================================================
//  Heimerdinger: trụ H-28G, lựu đạn điện, tên lửa, turret tối thượng
// =====================================================================
const heimTurrets = [];
let heimN = 0;

function heimCast(name, speed = 1) {
  if (!moving()) { P.yaw = aimYaw(); lower.play(name, { loop: false, speed, restart: true, fade: 0.06 }); }
  upper.play(name, { loop: false, speed, restart: true, fade: 0.06 });
  P.upperT = dur(name) / speed;
  P.aimT = 0.6;
  P.anim = name;
}

function makeHeimTurret(pos, apex, local, id, owner = null) {
  if (!HEIM.base) return null;
  const obj = new THREE.Group();
  const mdl = SkeletonUtils.clone(HEIM.base);
  const k = apex ? 1.35 : 1;
  mdl.scale.setScalar(HEIM.scale * k);
  mdl.position.set(HEIM.offX * k, HEIM.lift * k, HEIM.offZ * k);
  mdl.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  obj.add(mdl);
  obj.position.set(pos.x, 0, pos.z);
  obj.rotation.y = apex ? P.yaw : aimYaw();
  scene.add(obj);
  let ring = null;
  if (apex) { // vòng sáng dưới trụ tối thượng
    ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.55, 40), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: ADD }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    obj.add(ring);
  }
  const mixer = new THREE.AnimationMixer(mdl);
  const acts = {};
  for (const n in HEIM.clips) acts[n] = mixer.clipAction(HEIM.clips[n]);
  acts.Idle1?.reset().play();
  if (acts.Spawn) { // trồi lên rồi mờ dần sang Idle1 (tuỳ chọn — model nào thiếu clip thì thôi)
    acts.Spawn.reset();
    acts.Spawn.setLoop(THREE.LoopOnce, 1);
    acts.Spawn.clampWhenFinished = true;
    acts.Spawn.play();
    if (acts.Idle1) acts.Spawn.crossFadeTo(acts.Idle1, Math.min(0.6, acts.Spawn.getClip().duration), false);
  } else acts.Idle1?.reset().play();
  const C0 = apex ? CFG.r : CFG.q;
  const C = (local || CHAMP?.id === 'heimerdinger') ? C0 : (apex
    ? { life: 28, hp: 700, rate: 0.4, atkRange: 12, damage: 55, color: 0xffb347, charge: 3.5, chargeMult: 2, chargeRange: 50 }
    : { life: Infinity, hp: 320, rate: 1.0, atkRange: 11, damage: 26, color: 0x7fe3ff, charge: 4.5, chargeMult: 2, chargeRange: 44 });
  const t = {
    id, owner, local, apex, obj, pos: obj.position, mixer, acts, ring,
    life: apex ? (C.life ?? 28) : Infinity, // Q: không hết hạn theo thời gian, chỉ mất khi bị phá
    hp: C.hp ?? 300, maxHp: C.hp ?? 300, r: apex ? 1.0 : 0.75, hitH: apex ? 2.4 : 1.8,
    atkT: 0.35, atkCd: C.rate, atkRange: C.atkRange, dmg: C.damage,
    color: C.color, tgt: null, atkBack: 0, dead: false, deadT: 0,
    chg: C.charge ?? 4, chgMax: C.charge ?? 4, chgMult: C.chargeMult ?? 2, chgRange: C.chargeRange ?? 44,
    muzzle: mdl.getObjectByName('Buffbone_Glb_Weapon_1'),
  };
  // thanh máu trụ
  const bw = apex ? 1.4 : 1.1;
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(bw + 0.08, 0.18), barBgMat);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(bw, 0.12).translate(bw / 2, 0, 0), new THREE.MeshBasicMaterial({ color: apex ? 0xffc35a : 0x7fe3ff, depthTest: false }));
  fg.position.x = -bw / 2; bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg); bar.position.y = apex ? 2.8 : 2.2; obj.add(bar);
  t.bar = bar; t.fg = fg; t.bw = bw;
  heimTurrets.push(t);
  return t;
}

function heimTurretDie(t) {
  if (t.dead) return;
  t.dead = true;
  t.deadT = 1.5;
  t.life = 0;
  t.hp = 0;
  if (t.bar) t.bar.visible = false;
  if (t.local) netEv({ k: 'heimtx', id: t.id });
  for (const k in t.acts) if (k !== 'Death') t.acts[k].stop();
  const a = t.acts.Death;
  if (a) { a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); }
  boom(t.pos.clone().setY(0.6), t.apex ? 2.2 : 1.5, t.apex ? 0xffb347 : 0x7fe3ff, { scorch: false });
  sfx('hit', { pos: t.pos.clone(), vol: 0.55 });
}

function damageHeimTurret(t, dmg) {
  if (!t || t.dead || !(dmg > 0)) return false;
  if (t.local) {
    t.hp -= dmg;
    dmgNumber(t.pos.clone().setY((t.hitH || 1.8) + 0.5), Math.round(dmg) + '', '#ffd0a0', 14);
    if (t.hp <= 0) heimTurretDie(t);
    return true;
  }
  // host chạy quái: báo chủ sở hữu trừ HP thật; host chỉ trừ bản sao để tránh spam
  if (NET.on && isHost() && t.owner) {
    const [oid, tid] = String(t.owner).split(':');
    netSend({ t: 'ev', to: oid, k: 'heimth', id: +tid, d: Math.round(dmg) });
    t.hp -= dmg;
    if (t.hp <= 0) { t.hp = 0; /* đợi chủ sở hữu gửi heimtx */ }
    return true;
  }
  return false;
}

function clearHeimTurrets(ownerPrefix, remoteOnly = false) {
  for (let i = heimTurrets.length - 1; i >= 0; i--) {
    const t = heimTurrets[i];
    if (remoteOnly && t.local) continue;
    if (ownerPrefix && !(t.owner || '').startsWith(ownerPrefix + ':')) continue;
    scene.remove(t.obj);
    t.mixer.stopAllAction();
    heimTurrets.splice(i, 1);
  }
}

function heimPlacePoint(maxRange) {
  const tgt = aimHit().point.setY(0);
  const d = tgt.clone().sub(P.pos).setY(0);
  if (d.length() > maxRange) tgt.copy(P.pos).setY(0).addScaledVector(d.normalize(), maxRange);
  pushOut(tgt, 0.75);
  return tgt;
}

function placeHeimTurret(apex, at = null) {
  const C = apex ? CFG.r : CFG.q;
  const tgt = at ? at.clone().setY(0) : heimPlacePoint(C.placeRange);
  pushOut(tgt, 0.75);
  const mine = heimTurrets.filter((t) => t.local && t.apex === apex && !t.dead);
  if (mine.length >= C.max) heimTurretDie(mine[0]); // bỏ trụ cũ nhất
  const id = ++heimN;
  const t = makeHeimTurret(tgt, apex, true, id);
  if (!t) { dmgNumber(P.pos.clone().setY(2.4), 'Trụ đang tải…', '#9fe8ff', 16); return; }
  netEv({ k: 'heimt', id, p: [r2(tgt.x), r2(tgt.z)], a: apex ? 1 : 0 });
  const col = apex ? 0xffb347 : 0x7fe3ff;
  boom(tgt.clone().setY(0.2), apex ? 2.6 : 1.7, col, { scorch: false, smoke: false });
  shockwave(tgt.clone().setY(0.08), apex ? 4 : 2.6, col, 0.45, { upright: true, from: 0.08 });
  emit(tgt.clone().setY(0.4), { n: 20, color: col, color2: 0xffffff, speed: 4, up: 3, life: [0.25, 0.55], size: 0.25, drag: 3 });
  sfx('deploy', { pos: tgt.clone(), vol: 0.75 });
}

function heimQ() {
  if (P.cd.q > 0 || P.state !== 'loco') return;
  P.cd.q = CFG.q.cd;
  heimCast(ANIM.q, 1.15);
  sfx('qCast', { vol: 0.5 });
  after(0.32, () => { if (P.state !== 'dead') placeHeimTurret(false); }); // khung vung tay của Spell1 (~11–13)
}

function heimGrenadeBoom(tgt) {
  const E = CFG.e;
  boom(tgt.clone().setY(0.45), E.radius, 0x9fe8ff, { scorch: false });
  shockwave(tgt.clone().setY(0.15), E.radius * 1.8, 0x9fe8ff, 0.5);
  emit(tgt.clone().setY(0.7), { type: 'star', n: 24, color: 0x9fe8ff, color2: 0xffffff, speed: 12, life: [0.2, 0.45], size: 0.3, drag: 2.5 });
  emit(tgt.clone().setY(0.5), { type: 'smoke', n: 14, color: 0x5f9fd0, speed: 4, up: 1, life: [0.5, 1], size: 0.8, sizeEnd: 2, alpha: 0.4 });
  sfx('eBoom', { pos: tgt.clone() });
  for (const e of enemies) {
    if (e.dying || horizDist(e.pos, tgt) > E.radius + e.def.r) continue;
    withSrc('skill', () => damageEnemy(e, E.damage, false, 'ĐIỆN '));
    e.slowT = Math.max(e.slowT, E.slow);
    if (!e.def.boss && !e.def.vb) e.rootT = Math.max(e.rootT, E.stun); // boss không bị tê liệt
  }
}

function heimE() {
  if (P.cd.e > 0 || P.state !== 'loco') return;
  P.cd.e = CFG.e.cd;
  heimCast(ANIM.e, 1.15);
  sfx('eCast', { vol: 0.6 });
  const tgt = heimPlacePoint(CFG.e.placeRange);
  after(0.34, () => { // khung ném của Spell3 (~10–13)
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    const T = CFG.e.delay + Math.min(0.35, from.distanceTo(tgt) * 0.012);
    const n = 9;
    for (let i = 0; i <= n; i++) {
      after((T * i) / n, () => {
        const k = i / n;
        const p = from.clone().lerp(tgt, k);
        p.y += Math.sin(Math.PI * k) * 4.2;
        glow(p, 0x9fe8ff, 1.05, 0.18);
        if (i === n) heimGrenadeBoom(tgt);
      });
    }
  });
}

function heimJump() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  const J = CFG.jump;
  P.cd.jump = J.cd;
  heimCast(ANIM.jump, 1.2);
  after(0.22, () => { // khung giơ tay của Spell2 (~7–8)
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    // quạt tên lửa: mỗi quả nhắm 1 điểm lệch ngang quanh điểm ngắm (giữ độ tản ổn định ở mọi cự ly)
    const ctr = aimHit().point.clone();
    const fwd = ctr.clone().sub(from).setY(0);
    if (fwd.lengthSq() < 0.01) fwd.set(0, 0, 1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    for (let i = 0; i < J.count; i++) {
      after(i * 0.045, () => {
        const k = (i - (J.count - 1) / 2) / Math.max(1, (J.count - 1) / 2);
        const tgt = ctr.clone().addScaledVector(right, k * J.side);
        const dir = tgt.sub(from).normalize();
        spawnProj({ owner: 'player', kind: 'hrocket', pos: from.clone(), dir, speed: J.speed, radius: 0.3, dmg: J.damage, color: J.color, range: J.range, label: 'TÊN LỬA ' });
        flash(from, J.color, 0.5);
        sfx('rocket', { vol: 0.45, minGap: 0.02 });
      });
    }
  });
}

function heimR() {
  if (P.cd.r > 0 || P.state !== 'loco') return;
  P.cd.r = CFG.r.cd;
  heimCast(ANIM.rIn, 1);
  sfx('rCast', { vol: 0.7 });
  const tgt = heimPlacePoint(CFG.r.placeRange);
  emit(P.pos.clone().setY(1.1), { n: 24, color: 0xffd27a, color2: 0xffffff, speed: 4, up: 4, life: [0.4, 0.8], size: 0.3, drag: 2 });
  after(0.45, () => { if (P.state !== 'dead') placeHeimTurret(true, tgt); });
}

function heimMuzzleWorld(t) {
  t.obj.updateMatrixWorld(true);
  return t.muzzle ? t.muzzle.getWorldPosition(new THREE.Vector3()) : t.pos.clone().setY(1.2);
}

function nearestHeimTurret(pos, maxR = Infinity) {
  let best = null, bd = maxR;
  for (const t of heimTurrets) {
    if (t.dead) continue;
    const d = horizDist(pos, t.pos) - (t.r || 0.75);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function creepHitHeimTurret(pos, reach, dmg) {
  const t = nearestHeimTurret(pos, reach);
  if (!t) return false;
  damageHeimTurret(t, dmg);
  return true;
}

// Tia tụ lực: xuyên mọi mục tiêu trên đường bay, sát thương ×chgMult
function heimChargeShot(t) {
  const from = heimMuzzleWorld(t);
  const tgt = t.tgt;
  // bắn ngang ở độ cao ngực mục tiêu để tia xuyên qua cả hàng quái phía sau
  const y = tgt.pos.y + (tgt.def.h ?? 1) * 0.5;
  const dir = tgt.pos.clone().setY(0).sub(from.clone().setY(0));
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); else dir.normalize();
  spawnProj({
    owner: t.local ? 'player' : 'remote', kind: 'hbeam', pos: from.clone().setY(y), dir,
    speed: 62, radius: 0.55, dmg: t.local ? t.dmg * t.chgMult : 0,
    color: t.color, range: t.chgRange, pierce: true, hitSet: new Set(), label: 'TRỤ XUYÊN ',
  });
  flash(from, t.color, 0.85);
  emit(from, { type: 'star', n: 10, color: t.color, color2: 0xffffff, speed: 8, life: [0.15, 0.3], size: 0.3, drag: 3 });
  shockwave(t.pos.clone().setY(0.1), t.apex ? 3 : 2, t.color, 0.35);
  sfx('chargeShot', { pos: t.pos.clone(), vol: t.apex ? 0.75 : 0.6 });
}

function updateHeimTurrets(dt) {
  for (let i = heimTurrets.length - 1; i >= 0; i--) {
    const t = heimTurrets[i];
    t.mixer.update(dt);
    if (t.ring) t.ring.scale.setScalar(1 + Math.sin(gameTime * 3.2) * 0.08);
    if (t.dead) {
      t.deadT -= dt;
      if (t.deadT <= 0) { scene.remove(t.obj); t.mixer.stopAllAction(); heimTurrets.splice(i, 1); }
      continue;
    }
    if ((t.life -= dt) <= 0) { heimTurretDie(t); continue; }
    if (t.bar) { t.bar.quaternion.copy(camera.quaternion); t.fg.scale.x = Math.max(0.001, t.hp / t.maxHp); }
    // chọn mục tiêu gần nhất trong tầm
    let tgt = t.tgt;
    if (!tgt || tgt.dying || horizDist(tgt.pos, t.pos) > t.atkRange + tgt.def.r) {
      tgt = null;
      let bd = Infinity;
      for (const e of enemies) {
        if (e.dying) continue;
        const d = horizDist(e.pos, t.pos);
        if (d < t.atkRange + e.def.r && d < bd) { bd = d; tgt = e; }
      }
      t.tgt = tgt;
    }
    if (tgt) {
      const yaw = Math.atan2(tgt.pos.x - t.pos.x, tgt.pos.z - t.pos.z);
      t.obj.rotation.y = lerpAngle(t.obj.rotation.y, yaw, 1 - Math.exp(-9 * dt));
      // tụ lực: đếm ngược khi có mục tiêu, đầy thì phát kế tiếp là tia xuyên ×2
      t.chg -= dt;
      if (t.chg < 1.1 && t.chg > 0) {
        const from = heimMuzzleWorld(t);
        const k = 1 - t.chg / 1.1;
        if (Math.random() < dt * (12 + k * 18)) glow(from, t.color, 0.28 + k * 0.5, 0.18);
      }
      if (t.chg < 0.7 && t.chg + dt >= 0.7) sfx('charge', { pos: t.pos.clone(), vol: 0.35, minGap: 0.25 });
      const charged = t.chg <= 0;
      if ((t.atkT -= dt) <= 0 || charged) {
        t.atkT = t.atkCd;
        if (charged) {
          t.chg = t.chgMax;
          heimChargeShot(t);
        } else {
          const from = heimMuzzleWorld(t);
          spawnProj({
            owner: t.local ? 'player' : 'remote', kind: 'hbolt', pos: from, dir: new THREE.Vector3(0, 0, 1),
            speed: 40, radius: 0.28, dmg: t.local ? t.dmg : 0, color: t.color, range: 42, homing: tgt, label: 'TRỤ ',
          });
          flash(from, t.color, 0.5);
          sfx('turretShot', { pos: t.pos.clone(), vol: 0.4, minGap: 0.05 });
        }
        const a = t.acts.Attack1;
        if (a) {
          a.reset().setLoop(THREE.LoopOnce, 1);
          a.clampWhenFinished = true;
          a.play();
          if (t.acts.Idle1) a.crossFadeFrom(t.acts.Idle1, 0.1, false);
          t.atkBack = Math.min(0.7, t.atkCd * 0.8);
        }
      }
    } else {
      // không có mục tiêu: nạp lại dần
      t.chg = Math.min(t.chgMax, t.chg + dt);
    }
    if (t.atkBack > 0 && (t.atkBack -= dt) <= 0) {
      t.acts.Attack1?.stop();
      t.acts.Idle1?.reset().play();
    }
  }
}

// hook riêng từng tướng (đánh thường cận chiến, hạ quái, HUD)