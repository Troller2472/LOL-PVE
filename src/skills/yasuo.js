// ---------- Yasuo ----------
const walls = [];
const fwdOf = (yaw) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
function qHitStack(hits) {
  if (!hits.length) return;
  P.qStacks = Math.min(2, P.qStacks + 1);
  P.qStackT = gameTime + CFG.q.stackTime;
  if (P.qStacks === 2) sfx('q3Ready');
  if (P.qStacks === 2) dmgNumber(P.pos.clone().setY(3), 'Lốc xoáy sẵn sàng!', '#bfefff', 18);
}
function yasQ() {
  if (P.cd.q > 0) return;
  const Q = CFG.q;
  if (P.state === 'air' && P.air?.dash) { P.cd.q = slotCd('q'); P.air.qQueued = true; return; }
  if (P.state !== 'loco') return;
  P.cd.q = slotCd('q');
  if (gameTime > P.qStackT) P.qStacks = 0;
  P.yaw = aimYaw();
  const fwd = fwdOf(P.yaw);
  if (P.qStacks >= 2) {
    P.qStacks = 0;
    lock(ANIM.q3, { dur: 0.45, speed: dur(ANIM.q3) / 0.65, fade: 0.05 });
    sfx('q3Cast');
    after(0.18, () => {
      if (P.state === 'dead') return;
      const tw = makeTornado({ rTop: Q.tornadoWidth * 1.4, rBottom: Q.tornadoWidth * 0.35, h: Q.tornadoWidth * 2.8, opacity: 0.95 }); // cao theo bề rộng
      tw.position.y = -1.2; // chân phễu chạm đất
      sfx('q3Launch');
      const crit = Math.random() < critChance(); // Q3 cũng tính là đòn đánh: có chí mạng (onPlayerHit coi 'tornado' là 'atk')
      spawnProj({ visual: tw, owner: 'player', kind: 'tornado', pos: P.pos.clone().setY(1.2), dir: fwd, speed: Q.tornadoSpeed, radius: Q.tornadoWidth, dmg: Q.damage * (crit ? CFG.attack.critMult : 1), crit, pierce: true, hitSet: new Set(), range: Q.tornadoRange, color: 0xbfefff });
      shake(0.1);
    });
  } else {
    P.qAlt = (P.qAlt + 1) % ANIM.q.length;
    const name = ANIM.q[P.qAlt];
    lock(name, { dur: 0.32, speed: dur(name) / 0.55, fade: 0.05 });
    sfx('qCast');
    after(0.12, () => {
      if (P.state === 'dead') return;
      const o = P.pos.clone();
      windThrust(o, fwd, Q.range, 0xbfefff);
      const hits = lineHit(o, fwd, Q.range, Q.width);
      const crit = Math.random() < critChance();
      for (const e of hits) { yasQHit(e, crit); sparks(e.pos.clone().setY(e.baseY), crit ? 0xffe14a : 0xbfefff, 4); }
      if (hits.length) sfx('qHit');
      qHitStack(hits);
    });
  }
}
// Q Yasuo tính là đòn đánh (như LoL): nguồn 'atk' (cộng chỉ số đánh, kích hoạt "khi đánh trúng"), chí mạng ×critMult
function yasQHit(e, crit) {
  const dmg = CFG.q.damage * (crit ? CFG.attack.critMult : 1);
  withSrc('atk', () => damageEnemy(e, dmg, crit));
}
// Q Yasuo: mũi kiếm gió đâm thẳng (dải sáng thon + gió cuốn dọc đường)
function windThrust(o, fwd, len, color) {
  const pts = [];
  for (let i = 0; i <= 10; i++) pts.push(o.clone().addScaledVector(fwd, 0.6 + (len - 0.6) * (i / 10)).setY(1.25));
  ribbon(pts, (t) => 1.1 * (1 - t) ** 0.7 + 0.04, color, 0.22, { pow: 2 });
  ribbon(pts, (t) => 0.35 * (1 - t) + 0.02, 0xffffff, 0.16);
  for (let i = 0; i < 10; i++) emit(pts[(Math.random() * 11) | 0], { n: 1, type: i % 3 ? 'glow' : 'star', color, color2: 0xffffff, dir: fwd, cone: 0.25, speed: 9, life: [0.15, 0.3], size: 0.25, drag: 5 });
  shockwave(pts[10], 0.9, color, 0.2, { upright: true, from: 0.2 });
}
function yasQCircle() {
  const Q = CFG.q;
  lock(ANIM.qDash, { dur: 0.4, speed: dur(ANIM.qDash) / 0.7, fade: 0.04 });
  sfx('eqCast');
  const tornado = gameTime <= P.qStackT && P.qStacks >= 2;
  boom(P.pos.clone().setY(0.6), Q.circleRadius, tornado ? 0xffffff : 0xbfefff, { scorch: false });
  slashFx(P.pos, P.yaw, Q.circleRadius, 0xbfefff, Math.PI, 0.9, { tilt: 0, T: 0.3, width: 0.6 });
  const hits = enemies.filter((e) => !e.dying && horizDist(e.pos, P.pos) < Q.circleRadius + e.def.r);
  const crit = Math.random() < critChance();
  for (const e of hits) { yasQHit(e, crit); if (tornado) knockupEnemy(e, Q.knockup); }
  if (hits.length) sfx(tornado ? 'q3Hit' : 'eqHit');
  if (tornado) P.qStacks = 0; else qHitStack(hits);
}
function yasWall() {
  if (P.cd.e > 0 || P.state !== 'loco') return;
  P.cd.e = CFG.e.cd;
  P.yaw = aimYaw();
  lock(ANIM.e, { dur: 0.35, speed: dur(ANIM.e) / 0.5, fade: 0.05 });
  sfx('wCast');
  after(0.15, () => {
    const yaw = P.yaw;
    const c = P.pos.clone().setY(0).addScaledVector(fwdOf(yaw), 3);
    makeWall(c, yaw, CFG.e.dur, CFG.e.width);
    netEv({ k: 'wall', c: [r2(c.x), r2(c.z)], yaw: r2(yaw), T: CFG.e.dur, w: CFG.e.width }); // tường chặn đạn quái ở máy người khác
    sparks(c.clone().setY(1), 0xaef3ff, 8);
    emit(c.clone().setY(0.2), { type: 'smoke', n: 10, color: 0xd8f4ff, speed: 3, flat: true, up: 2, life: [0.5, 0.9], size: 0.8, sizeEnd: 2, alpha: 0.35, spread: CFG.e.width * 0.3 });
  });
}
// tường gió (cả tường của Yasuo người khác: chặn đạn quái bắn vào mình)
function makeWall(c, yaw, T, width) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 3.4, 12, 1),
    new THREE.MeshBasicMaterial({ color: 0xaef3ff, map: wallTex(), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  m.userData.ownGeo = true;
  m.position.copy(c).setY(1.7);
  m.rotation.y = yaw;
  scene.add(m);
  walls.push({ m, c, yaw, t: T, w: width });
}
// tường gió: vệt gió dọc + viền sáng 2 mép
function wallTex() {
  const t = canvasTex(128, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,.5)'); gr.addColorStop(1, '#fff');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'destination-out';
    const r = rng(23);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.5})`; g.fillRect(r() * 128, 0, 2 + r() * 7, 128); }
    g.globalCompositeOperation = 'source-over';
    for (const x of [0, 124]) { g.fillStyle = '#fff'; g.fillRect(x, 0, 4, 128); }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
function updateWalls(dt) {
  for (let i = walls.length - 1; i >= 0; i--) {
    const w = walls[i];
    w.t -= dt;
    w.m.material.opacity = Math.min(1, w.t) * (0.55 + 0.15 * Math.sin(gameTime * 12));
    w.m.material.map.offset.x += dt * 0.8;
    if (Math.random() < dt * 12) emit(_ev.copy(w.c).add(new THREE.Vector3(Math.cos(w.yaw), 0, -Math.sin(w.yaw)).multiplyScalar((Math.random() - 0.5) * w.w)).setY(0.2 + Math.random() * 2.5), { n: 1, color: 0xaef3ff, speed: 0.4, up: 1.5, life: [0.4, 0.7], size: 0.22 });
    if (w.t <= 0) { scene.remove(w.m); w.m.geometry.dispose(); w.m.material.map.dispose(); w.m.material.dispose(); walls.splice(i, 1); }
  }
}
function wallBlocks(pos) {
  for (const w of walls) {
    const dx = pos.x - w.c.x, dz = pos.z - w.c.z;
    const along = dx * Math.cos(w.yaw) - dz * Math.sin(w.yaw);
    const depth = dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw);
    if (Math.abs(along) < w.w / 2 && Math.abs(depth) < 0.7 && pos.y < 3.4) return true;
  }
  return false;
}
function yasDash() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  const J = CFG.jump;
  P.cd.jump = J.cd;
  P.yaw = aimYaw();
  const fwd = fwdOf(P.yaw);
  const from = P.pos.clone().setY(0);
  const to = from.clone().addScaledVector(fwd, J.dist);
  pushOut(to, CFG.player.radius);
  const a = { from: P.pos.clone(), to, t: 0, T: J.time, h: 0.25, dash: true, qQueued: false };
  a.onLand = () => {
    dashTrail(from, P.pos, 0x9fd8ff, { y: 1, width: 0.8 });
    const hits = lineHit(from, fwd, from.distanceTo(to), J.width);
    for (const e of hits) { damageEnemy(e, J.damage); sparks(e.pos.clone().setY(e.baseY), 0x9fd8ff, 4); }
    if (hits.length) sfx('eHit');
    if (a.qQueued) yasQCircle();
    else { P.state = 'lock'; P.lockT = 0.06; P.lockCancel = true; P.onLockEnd = null; }
  };
  P.state = 'air';
  P.air = a;
  P.anim = ANIM.jump;
  playFull(ANIM.jump, { loop: false, speed: dur(ANIM.jump) / (J.time + 0.3), restart: true, fade: 0.04 });
  sfx('eCast');
  emit(from.clone().setY(0.2), { type: 'smoke', n: 8, color: 0xd8eef8, speed: 3, flat: true, up: 0.8, life: [0.4, 0.7], size: 0.6, sizeEnd: 1.6, alpha: 0.4 });
}
function yasR() {
  if (P.cd.r > 0 || P.state !== 'loco') return;
  const R = CFG.r;
  const isAir = (e) => e.kupT > 0 || e.airMark > gameTime; // airMark: boss (rồng / Hư Không) trúng Q3
  const air = enemies.filter((e) => !e.dying && isAir(e) && horizDist(e.pos, P.pos) < R.range + e.def.r);
  if (!air.length) { banner('Cần quái đang bị hất tung (Q lần 3)', 1.2); return; }
  air.sort((a, b) => horizDist(a.pos, P.pos) - horizDist(b.pos, P.pos));
  const tgt = air[0];
  P.cd.r = R.cd;
  flash(P.pos.clone().setY(1.3), 0xbfefff, 1.2);
  const dir = new THREE.Vector3(tgt.pos.x - P.pos.x, 0, tgt.pos.z - P.pos.z).normalize();
  const rFrom = P.pos.clone();
  const off = 1.3 + (tgt.def.boss || tgt.def.vb ? tgt.def.r : 0); // boss to: đứng ngoài thân
  P.pos.set(tgt.pos.x - dir.x * off, 0, tgt.pos.z - dir.z * off);
  pushOut(P.pos, CFG.player.radius);
  dashTrail(rFrom, P.pos, 0xbfefff, { y: 1.3, width: 1.2, T: 0.45 });
  P.yaw = Math.atan2(dir.x, dir.z);
  P.invT = Math.max(P.invT, 1.6);
  const group = enemies.filter((e) => !e.dying && isAir(e) && (e === tgt || horizDist(e.pos, tgt.pos) < R.radius + e.def.r));
  for (const e of group) knockupEnemy(e, 1.5);
  lock(ANIM.r, { fade: 0.05 });
  sfx('rCast');
  after(0.2, () => sfx('rCombo'));
  const n = 4;
  for (let i = 0; i < n; i++) {
    after(0.25 + i * 0.22, () => {
      for (const e of group) {
        if (e.dying) continue;
        damageEnemy(e, R.damage / n, i === n - 1);
        slashFx(e.pos, Math.random() * 6.28, 2.2, i % 2 ? 0xffffff : 0xbfefff, 0.9, e.baseY + 1, { tilt: (Math.random() - 0.5) * 2.6, width: 0.3 });
        emit(_ev.copy(e.pos).setY(e.pos.y + e.baseY + 1), { type: 'star', n: 4, color: 0xbfefff, color2: 0xffffff, speed: 7, life: [0.15, 0.3], size: 0.3 });
      }
      shake(i === n - 1 ? 0.35 : 0.08);
      if (i < n - 1) sfx('atkHit', { vol: 0.6 });
      if (i === n - 1) { groundSlam(tgt.pos.clone().setY(1), R.radius, 0xbfefff); sfx('rLand'); }
    });
  }
}

// =====================================================================
//  Teemo
// =====================================================================
function teeCast(name, speed) {
  if (!moving()) { P.yaw = aimYaw(); lower.play(name, { loop: false, speed, restart: true, fade: 0.06 }); }
  upper.play(name, { loop: false, speed, restart: true, fade: 0.06 });
  P.upperT = dur(name) / speed;
  P.aimT = 0.6;
  P.anim = name;
}
function poison(e, dps, T) {
  if (e.dying) return;
  e.poison = { dps: Math.max(dps, e.poison?.t > 0 ? e.poison.dps : 0), t: T, acc: e.poison?.acc || 0 };
}
// tàng hình: làm mờ model
const teeMats = [];
function setStealth(on) {
  if (!teeMats.length) model.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { m.transparent = true; teeMats.push(m); } });
  for (const m of teeMats) { m.opacity = on ? 0.28 : 1; m.depthWrite = !on; m.needsUpdate = true; }
  model.traverse((o) => { if (o.isMesh) o.castShadow = !on; });
}
function breakStealth() {
  if (!(P.stealthT > 0)) return;
  P.stealthT = 0;
  P.atkBuffT = CFG.jump.bonusT;
  setStealth(false);
  sfx('stealth', { vol: 0.4 });
  vo('voPEnd', { chance: 0.5 });
  dmgNumber(P.pos.clone().setY(2.4), 'Phục kích!', '#b6ff6a', 20);
}
function teeQ() {
  if (P.cd.q > 0 || P.state !== 'loco') return;
  P.cd.q = CFG.q.cd;
  teeCast(ANIM.q, 1);
  after(0.12, () => {
    if (P.state === 'dead') return;
    breakStealth();
    const from = muzzleWorld();
    const dir = aimHit().point.sub(from).normalize();
    spawnProj({ owner: 'player', kind: 'blind', pos: from, dir, speed: CFG.q.speed, radius: 0.3, dmg: CFG.q.damage, crit: true, color: 0xd7ff4a, range: 40 });
    flash(from, 0xd7ff4a, 0.6);
    sfx('dart', { vol: 0.9 });
    vo('voQ', { chance: 0.8 });
  });
}
function teeE() {
  if (P.cd.e > 0 || P.state !== 'loco') return;
  P.cd.e = CFG.e.cd;
  P.hasteT = CFG.e.dur;
  upper.play(ANIM.e, { loop: false, speed: 1.4, restart: true, fade: 0.08 });
  if (!moving()) lower.play(ANIM.e, { loop: false, speed: 1.4, restart: true, fade: 0.08 });
  P.upperT = dur(ANIM.e) / 1.4;
  P.anim = ANIM.e;
  emit(P.pos.clone().setY(0.3), { n: 16, color: 0xb6ff6a, color2: 0xffffff, speed: 3, flat: true, up: 3, life: [0.4, 0.8], size: 0.3, drag: 2 });
  shockwave(P.pos, 2, 0xb6ff6a, 0.4);
  sfx('power', { vol: 0.5 });
  vo('voW');
}
function teeStealth() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  P.cd.jump = CFG.jump.cd;
  P.stealthT = CFG.jump.dur;
  setStealth(true);
  lock(ANIM.jump, { cancel: true, speed: 2, fade: 0.1 });
  // phụt khói xanh rồi biến mất
  emit(P.pos.clone().setY(0.6), { type: 'smoke', n: 18, color: 0x6dbf4a, speed: 3, up: 1.2, life: [0.6, 1.1], size: 0.7, sizeEnd: 2, drag: 3, alpha: 0.6, spread: 0.4, spin: 1.5 });
  emit(P.pos.clone().setY(0.8), { type: 'star', n: 10, color: 0xb6ff6a, color2: 0xffffff, speed: 4, life: [0.3, 0.6], size: 0.25 });
  shockwave(P.pos, 1.8, 0x6dcf3a, 0.4);
  sfx('stealth', { vol: 0.7 });
  vo('voP');
}
const shrooms = [];
function makeShroom() {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.35, 10), new THREE.MeshStandardMaterial({ color: 0xf2e6c8 }));
  stem.position.y = 0.17;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a3fb8, emissive: 0x2a0a40 }));
  cap.position.y = 0.32;
  cap.scale.y = 0.75;
  for (let i = 0; i < 7; i++) {
    const dot = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0xb6ff6a }));
    const a = i * 2.4, r = i ? 0.22 : 0;
    dot.scale.setScalar(0.05);
    dot.position.set(Math.cos(a) * r, 0.32 + Math.sqrt(Math.max(0, 0.34 ** 2 - r * r)) * 0.75, Math.sin(a) * r);
    g.add(dot);
  }
  g.add(stem, cap);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function teeR() {
  if (P.cd.r > 0 || P.state !== 'loco' || P.shrooms < 1) return;
  const R = CFG.r;
  P.shrooms--;
  P.cd.r = R.cd;
  teeCast(ANIM.r, 1.3);
  breakStealth();
  const tgt = aimHit().point.setY(0);
  const d = tgt.clone().sub(P.pos).setY(0);
  if (d.length() > R.range) tgt.copy(P.pos).setY(0).addScaledVector(d.normalize(), R.range);
  pushOut(tgt, 0.4);
  after(0.18, () => {
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    const g = makeShroom();
    g.position.copy(from);
    scene.add(g);
    // bay vòng cung tới chỗ ngắm
    const T = 0.35 + from.distanceTo(tgt) * 0.02;
    const id = (teeR.n = (teeR.n || 0) + 1);
    shrooms.push({ id, obj: g, pos: g.position, from, to: tgt.clone(), t: 0, T, armT: R.arm, flying: true });
    netEv({ k: 'shroom', id, from: [r2(from.x), r2(from.y), r2(from.z)], to: [r2(tgt.x), 0, r2(tgt.z)], T: r2(T) });
    if (shrooms.length > R.max) { const old = shrooms.shift(); scene.remove(old.obj); netEv({ k: 'shroomx', id: old.id }); }
    sfx('plant', { vol: 0.6 });
    vo('voR', { chance: 0.35 });
  });
}
function explodeShroom(s) {
  const R = CFG.r;
  scene.remove(s.obj);
  netEv({ k: 'shroomx', id: s.id });
  boom(s.pos.clone().setY(0.4), R.radius, 0x7bd43a, { scorch: false, smoke: false });
  glow(s.pos.clone().setY(1.2), 0x9a4fd0, R.radius * 1.6, 0.4);
  // đám mây độc lơ lửng
  emit(s.pos.clone().setY(0.6), { type: 'smoke', n: 26, color: 0x6aa83a, color2: 0x7a4aa0, speed: R.radius * 1.6, up: 0.6, grav: -0.3, life: [1.4, 2.4], size: 1.2, sizeEnd: 2.6, drag: 2.5, alpha: 0.5, spin: 0.6 });
  emit(s.pos.clone().setY(0.6), { n: 20, color: 0xb6ff6a, color2: 0xc07aff, speed: R.radius * 1.4, up: 1, life: [0.8, 1.6], size: 0.3, drag: 2 });
  decal(s.pos, R.radius, TEX.glow, 0x7bd43a, 2.2, { add: true, opacity: 0.5 });
  sfx('puff', { pos: s.pos.clone() });
  let n = 0;
  for (const e of enemies) {
    if (e.dying || horizDist(e.pos, s.pos) > R.radius + e.def.r) continue;
    damageEnemy(e, R.damage, false, 'NẤM ');
    poison(e, R.dps, R.poisonT);
    e.slowT = Math.max(e.slowT, R.slow);
    n++;
  }
  if (n) vo('voRHit', { chance: 0.5 });
}
function updateTeemo(dt) {
  const R = CFG.r;
  P.atkBuffT = (P.atkBuffT || 0) - dt;
  if (P.stealthT > 0 && (P.stealthT -= dt) <= 0) { P.stealthT = 1e-6; breakStealth(); }
  // hồi lượt nấm
  if (P.shrooms < R.charges) { P.shroomT += dt; if (P.shroomT >= R.chargeT) { P.shroomT = 0; P.shrooms++; } } else P.shroomT = 0;
  // độc trên quái
  for (const e of enemies) {
    const ps = e.poison;
    if (!ps || e.dying) continue;
    ps.t -= dt; ps.acc += dt;
    if (ps.acc >= 0.5) { ps.acc -= 0.5; damageEnemy(e, ps.dps * 0.5, false, '☠'); }
    // bong bóng độc + hơi độc bốc lên
    if (Math.random() < dt * 10) emit(_ev.copy(e.pos).setY(e.pos.y + e.baseY * (0.5 + Math.random())), { n: 1, color: 0x8fe04a, color2: 0xb6ff6a, speed: 0.4, up: 1.4, life: [0.4, 0.8], size: 0.28, sizeEnd: 0.4, spread: e.def.r * 0.6 });
    if (Math.random() < dt * 3) emit(_ev, { type: 'smoke', n: 1, color: 0x5f9a30, speed: 0.3, up: 0.8, life: [0.8, 1.2], size: 0.6, sizeEnd: 1.4, alpha: 0.35 });
    if (ps.t <= 0) e.poison = null;
  }
  // nấm
  for (let i = shrooms.length - 1; i >= 0; i--) {
    const s = shrooms[i];
    if (s.flying) {
      s.t += dt;
      const k = Math.min(1, s.t / s.T);
      s.pos.lerpVectors(s.from, s.to, k);
      s.pos.y += 2.2 * 4 * k * (1 - k) * (1 - k * 0.3);
      s.obj.rotation.y += dt * 12;
      if (k >= 1) { s.flying = false; s.pos.copy(s.to); s.obj.scale.setScalar(1.3); }
      continue;
    }
    s.obj.scale.setScalar(THREE.MathUtils.lerp(s.obj.scale.x, 1, 1 - Math.exp(-8 * dt)));
    if ((s.armT -= dt) > 0) continue;
    if (Math.random() < dt * 1.5) emit(_ev.copy(s.pos).setY(0.45), { n: 1, color: 0xb6ff6a, speed: 0.2, up: 0.6, life: [0.6, 1], size: 0.25 }); // nấm đã gài: phát sáng nhẹ
    if (enemies.some((e) => !e.dying && horizDist(e.pos, s.pos) < R.trigger + e.def.r)) { shrooms.splice(i, 1); explodeShroom(s); }
  }
}

// =====================================================================
//  Master Yi
// =====================================================================
function yiAfterimage(a, b) {
  dashTrail(a, b, 0xd9ff6a, { y: 1.2, width: 1, T: 0.4 });
  glow(a.clone().setY(1.2), 0xd9ff6a, 2.2, 0.3);
}
function yiQ() {
  const Q = CFG.q;
  const swinging = P.state === 'lock' && gameTime - P.lastSwing < 0.6; // cho huỷ nhịp chém để dùng Q
  if (P.cd.q > 0 || (P.state !== 'loco' && !swinging)) return;
  const aim = aimHit().point;
  const near = enemies.filter((e) => !e.dying && horizDist(e.pos, P.pos) < Q.range);
  if (!near.length) { dmgNumber(P.pos.clone().setY(2.8), 'Không có mục tiêu', '#ccc', 16); return; }
  near.sort((a, b) => horizDist(a.pos, aim) - horizDist(b.pos, aim));
  const targets = near.slice(0, Q.hits);
  P.cd.q = Q.cd;
  const T = Q.hits * Q.step;
  P.invT = Math.max(P.invT, T + 0.35); // không bị đánh trúng khi đang lướt
  model.visible = false;
  sfx('qCast');
  vo('voQ');
  boom(P.pos.clone().setY(0.5), 1.4, 0xd9ff6a);
  lock(ANIM.idle, { dur: T + 0.02, fade: 0.05, onEnd: () => {
    model.visible = true;
    lock(ANIM.q, { speed: 1.4, fade: 0.05 });
  } });
  let last = null;
  for (let i = 0; i < Q.hits; i++) {
    after(i * Q.step + 0.02, () => {
      if (P.state === 'dead') return;
      let e = targets[i % targets.length];
      if (e.dying) e = targets.find((o) => !o.dying) || enemies.find((o) => !o.dying && horizDist(o.pos, P.pos) < Q.range);
      if (!e) return;
      const from = P.pos.clone();
      const a = Math.random() * Math.PI * 2, d = e.def.r + 0.8;
      P.pos.set(e.pos.x + Math.cos(a) * d, 0, e.pos.z + Math.sin(a) * d);
      pushOut(P.pos, CFG.player.radius);
      P.yaw = Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
      yiAfterimage(from, P.pos);
      slashFx(e.pos, Math.random() * Math.PI * 2, 2.4, 0xd9ff6a, 0.7, e.baseY + 0.4, { tilt: (Math.random() - 0.5) * 2.4, width: 0.3 });
      magicBurst(e.pos.clone().setY(e.pos.y + e.baseY), 0xd9ff6a, 0.8);
      damageEnemy(e, Q.damage + (HOOKS.masteryi.bonusDmg() || 0), true, 'α ');
      sparks(e.pos.clone().setY(e.baseY), 0xd9ff6a, 6);
      sfx('qHit', { minGap: 0.02 });
      sfx('blink', { vol: 0.4, minGap: 0.02 });
      shake(0.08);
      last = e;
    });
  }
}
let yiLight = null;
function yiE() {
  if (P.cd.e > 0 || P.state === 'dead' || P.state === 'air') return;
  P.cd.e = CFG.e.cd;
  P.wujuT = CFG.e.dur;
  sfx('power', { vol: 0.6 });
  vo('voE');
  magicBurst(muzzleWorld(), CFG.e.color, 1.2);
  emit(P.pos.clone().setY(1), { n: 14, color: CFG.e.color, color2: 0xffffff, speed: 3, up: 2, life: [0.4, 0.7], size: 0.3, spread: 0.5 });
}
function yiMeditate() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  P.cd.jump = CFG.jump.cd;
  P.medT = CFG.jump.dur;
  stopSnd(P.lockSnd);
  P.lockSnd = sfx('hum', { vol: 0.6 });
  vo('voW', { chance: 0.8 });
  lock(ANIM.jump, { cancel: true, fade: 0.1, onEnd: () => lock(ANIM.jumpLoop, { cancel: true, loop: true, dur: Math.max(0.1, P.medT) }) });
}
function yiR() {
  if (P.cd.r > 0 || P.state === 'dead') return;
  P.cd.r = CFG.r.cd;
  P.hasteT = CFG.r.dur; // P.hasteT: chạy nhanh + đánh nhanh (CFG.q.moveMult / rateMult)
  boom(P.pos.clone().setY(0.4), 2.6, 0xffd34a, { scorch: false });
  pillar(P.pos, 0xffd34a, 6, 1.1, 0.8);
  sfx('power', { vol: 0.9 });
  vo('voR');
  banner('CHIẾN BINH WUJU', 1.2);
}
function updateYi(dt) {
  P.wujuT = (P.wujuT || 0) - dt;
  if (P.state === 'dead') { model.visible = true; P.medT = 0; }
  // kiếm Wuju: kiếm phát sáng vàng, vệt chém đổi màu
  if (!yiLight) { yiLight = new THREE.PointLight(CFG.e.color, 0, 5); (model.getObjectByName('Sword') || model).add(yiLight); }
  yiLight.intensity = P.wujuT > 0 ? 6 + Math.sin(gameTime * 20) * 2 : 0;
  CFG.attack.color = P.wujuT > 0 ? CFG.e.color : 0xc6ff7a;
  if (P.wujuT > 0 && Math.random() < dt * 40) emit(muzzleWorld(), { n: 1, color: CFG.e.color, color2: 0xffffff, speed: 0.4, life: [0.15, 0.3], size: 0.3, sizeEnd: 0.05 }); // kiếm Wuju để lại vệt sáng
  // thiền: hồi máu khi còn đang khoá trong anim thiền
  if (P.medT > 0) {
    const meditating = P.state === 'lock' && (P.anim === ANIM.jump || P.anim === ANIM.jumpLoop);
    if (!meditating) P.medT = 0;
    else {
      P.medT -= dt;
      P.hp = Math.min(CFG.player.hp, P.hp + (CFG.player.hp * CFG.jump.heal * dt) / CFG.jump.dur);
      if (Math.random() < dt * 14) emit(_ev.copy(P.pos).setY(0.2), { n: 1, color: 0xffe9a0, color2: 0xfff6d0, speed: 0.2, up: 1.6, life: [0.7, 1.2], size: 0.25, spread: 0.9, flat: true });
      if (!P.medRune?.parent) P.medRune = decal(P.pos, 1.8, TEX.rune, 0xffd870, Math.max(0.3, P.medT + 0.3), { add: true, spin: 0.8, opacity: 0.85, follow: () => P.pos });
      if (P.medT <= 0) stopSnd(P.lockSnd);
    }
  }
  if (!(P.medT > 0) && P.medRune?.parent) { scene.remove(P.medRune); P.medRune = null; } // hết thiền: bỏ vòng rune
  // R: hào quang vàng
  if (P.hasteT > 0 && Math.random() < dt * 24) emit(_ev.copy(P.pos).setY(0.2 + Math.random() * 0.6), { n: 1, color: 0xffd34a, color2: 0xff9a2a, speed: 0.3, up: 2.4, grav: -1, life: [0.35, 0.6], size: 0.35, sizeEnd: 0.05, spread: 0.5 }); // hào quang vàng bốc lên
}

// =====================================================================
//  Ambessa
// =====================================================================
// cho huỷ nhịp chém thường để dùng skill (không huỷ skill đang cast)
function ambCanCast() {
  if (P.state === 'loco') return true;
  return P.state === 'lock' && P.lastSwing > (P.ambCastT ?? -9) && gameTime - P.lastSwing < 0.6;
}
// nội tại Bước Chó Săn (Q, R): sau khi skill trúng (delay giây), ấn phím di chuyển thì lướt theo hướng đó
function ambReady(slot, delay = 0) {
  P.ambDashT = CFG.attack.dashT + delay;
  P.ambDashFrom = gameTime + delay;
  P.ambDashAnim = ANIM.dash[slot];
}
// lướt mặt đất tới dir*dist trong T giây (dùng state 'air' độ cao thấp), onLand chạy khi chạm đích
function ambDash(dir, dist, T, anim, speed, onLand) {
  const from = P.pos.clone().setY(0);
  const to = from.clone().addScaledVector(dir, dist);
  pushOut(to, CFG.player.radius);
  P.yaw = Math.atan2(dir.x, dir.z);
  P.state = 'air';
  P.onLockEnd = null;
  P.lockCancel = false;
  P.lunge = null;
  P.air = { from: P.pos.clone(), to, t: 0, T, h: 0.12, onLand: () => { ambTrail(from, P.pos); onLand?.(); } };
  P.anim = anim;
  playFull(anim, { loop: false, speed, restart: true, fade: 0.05 });
  sfx('dashCast', { vol: 0.8 });
}
// khoá ngắn sau khi đáp (di chuyển thì huỷ)
function ambLandLock(T) {
  P.state = 'lock';
  P.lockT = P.lockTotal = T;
  P.lockCancel = true;
  P.onLockEnd = null;
}
function ambPassiveDash() {
  const A = CFG.attack;
  P.ambDashT = 0;
  const dir = moveInput().clone().normalize();
  const anim = P.ambDashAnim;
  ambDash(dir, A.dashDist, A.dashTime, anim, dur(anim) / (A.dashTime + 0.45), () => {
    P.ambEmpT = A.empT; // nhát đánh kế được cường hoá
    ambLandLock(0.12);
  });
}
function ambTrail(a, b, color = 0xff6a3a) {
  dashTrail(a, b, color, { y: 1.1, width: 0.9, T: 0.35 });
  emit(a.clone().setY(0.2), { type: 'smoke', n: 6, color: 0x8a7a68, speed: 2.5, flat: true, up: 0.6, life: [0.4, 0.7], size: 0.6, sizeEnd: 1.5, alpha: 0.45 });
}
// quái trong hình quạt trước mặt
function ambCone(range, arc) {
  return enemies.filter((e) => {
    if (e.dying) return false;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > range + e.def.r) return false;
    return d < e.def.r + 0.6 || Math.abs(wrapAngle(Math.atan2(dx, dz) - P.yaw)) <= arc;
  });
}
function ambQ() {
  const Q = CFG.q;
  if (P.cd.q > 0 || !ambCanCast()) return;
  P.ambCastT = gameTime;
  P.yaw = aimYaw();
  const fwd = fwdOf(P.yaw);
  if (P.ambQ2T > 0) {
    // Q2: đập đất theo đường thẳng
    P.ambQ2T = 0;
    P.cd.q = Q.cd;
    const sp = 1.5;
    lock(ANIM.q2, { speed: sp, dur: dur(ANIM.q2) / sp, fade: 0.05 });
    sfx('q2Cast');
    vo('voQ2', { chance: 0.7 });
    after(Q.q2Hit / sp, () => {
      if (P.state === 'dead') return;
      const o = P.pos.clone().setY(0);
      for (let i = 1; i <= 4; i++) after(i * 0.04, () => groundSlam(o.clone().addScaledVector(fwd, (Q.q2Range * i) / 4).setY(0.3), 1.3, 0xff7a3a, { T: 2 }));
      const hits = lineHit(o, fwd, Q.q2Range, Q.q2Width);
      for (const e of hits) { damageEnemy(e, Q.q2Damage); e.slowT = Math.max(e.slowT, Q.slow); sparks(e.pos.clone().setY(e.baseY), 0xff7a3a, 5); }
      shake(0.2);
      if (hits.length) sfx('q2Hit');
    });
    ambReady('q2', Q.q2Hit / sp);
    return;
  }
  // Q1: quét hình quạt, mép ngoài sát thương cao hơn; trúng thì mở Q2
  P.cd.q = Q.cd;
  const sp = 1.5;
  lock(ANIM.q, { speed: sp, dur: dur(ANIM.q) / sp, fade: 0.05 });
  sfx('q1Cast');
  vo('voQ1', { chance: 0.7 });
  after(Q.q1Hit / sp, () => {
    if (P.state === 'dead') return;
    slashFx(P.pos, P.yaw, Q.range, 0xff8a4a, Q.arc, 1.3, { width: 0.35, tilt: 0.15 });
    slashFx(P.pos, P.yaw, Q.range * 0.8, 0xffd080, Q.arc * 0.9, 1.2, { width: 0.2, tilt: 0.15, sparks: false });
    const hits = ambCone(Q.range, Q.arc);
    let sweet = false;
    for (const e of hits) {
      const s = horizDist(e.pos, P.pos) > Q.range * Q.sweet;
      sweet ||= s;
      damageEnemy(e, Q.damage * (s ? Q.sweetMult : 1), s);
      sparks(e.pos.clone().setY(e.baseY), s ? 0xffe14a : 0xff8a4a, 4);
    }
    if (!hits.length) return;
    shake(0.1);
    sfx(sweet ? 'q1Sweet' : 'q1Hit');
    sfx('qReady', { vol: 0.6 });
    P.ambQ2T = Q.recast;
    P.cd.q = Math.min(P.cd.q, 0.4);
  });
  ambReady('q', Q.q1Hit / sp);
}
function ambE() {
  const E = CFG.e;
  if (P.cd.e > 0 || !ambCanCast()) return;
  P.cd.e = E.cd;
  P.ambCastT = gameTime;
  P.yaw = aimYaw();
  const sp = 1.3;
  const spin = (i) => {
    if (P.state === 'dead') return;
    slashFx(P.pos, P.yaw + i * Math.PI, E.radius, 0xff6a3a, Math.PI, 1.1, { tilt: 0, width: 0.4, T: 0.3 });
    emit(P.pos.clone().setY(0.2), { type: 'smoke', n: 8, color: 0x8a7a68, speed: 4, flat: true, life: [0.4, 0.7], size: 0.6, sizeEnd: 1.4, alpha: 0.4 });
    const hits = enemies.filter((e) => !e.dying && horizDist(e.pos, P.pos) < E.radius + e.def.r);
    for (const e of hits) { damageEnemy(e, E.damage); e.slowT = Math.max(e.slowT, E.slow); sparks(e.pos.clone().setY(e.baseY), 0xff6a3a, 3); }
    if (hits.length) { sfx('eHit'); shake(0.07); }
  };
  sfx('eCast');
  vo('voE', { chance: 0.6 });
  // xoay lần 1 tại chỗ -> lướt theo phím di chuyển (không ấn thì theo hướng đang quay) -> xoay lần 2 khi đáp
  lock(ANIM.e, { speed: sp, dur: E.spin1, fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    const inp = moveInput();
    const dir = inp.lengthSq() > 0 ? inp.clone().normalize() : fwdOf(P.yaw);
    const anim = ANIM.dash.e;
    // anim lướt sau E: vòng xoay ở khung ~14 -> canh cho trùng lúc đáp
    ambDash(dir, E.dashDist, E.dashT, anim, E.spin2Frame / 30 / (E.dashT + 0.03), () => {
      spin(1);
      ambLandLock(0.25);
    });
  } });
  after(E.hit1 / sp, () => spin(0));
}
function ambW() {
  const J = CFG.jump;
  if (P.cd.jump > 0 || !ambCanCast()) return;
  P.cd.jump = J.cd;
  P.ambCastT = gameTime;
  P.yaw = aimYaw();
  P.ambParryT = J.parry;
  P.ambParried = false;
  // vận sức (thủ thế) = phần đầu Spell2, hết thì lướt tới trước rồi đập
  lock(ANIM.jump, { dur: J.parry, speed: J.windFrame / 30 / J.parry, fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    const dir = fwdOf(aimYaw());
    const anim = ANIM.dash.jump;
    // anim lướt sau W: nhát đập ở khung ~12 -> canh cho trùng lúc đáp
    ambDash(dir, J.dashDist, J.dashT, anim, J.slamFrame / 30 / (J.dashT + 0.03), () => {
      wSlam();
      ambLandLock(0.3);
    });
  } });
  sfx('wCast');
  // vòng khiên quanh người trong lúc thủ thế
  const shield = new THREE.Mesh(bubble.geometry, bubbleMat(0xffb070));
  addFx(shield, J.parry + J.dashT, (k) => {
    shield.position.copy(P.pos).setY(1.3);
    shield.scale.set(1.3, 1.6, 1.3);
    shield.material.uniforms.uT.value = gameTime;
    shield.material.uniforms.uColor.value.set(P.ambParried ? 0xffd040 : 0xffb070);
    shield.material.uniforms.uOp.value = (P.ambParried ? 1 : 0.6) * (1 - k * k);
  });
  const wSlam = () => {
    if (P.state === 'dead') return;
    const big = P.ambParried;
    const c = P.pos.clone().setY(0).addScaledVector(fwdOf(P.yaw), 1.5);
    groundSlam(c.clone().setY(0.3), J.radius, big ? 0xffd040 : 0xff7a3a);
    shake(big ? 0.3 : 0.15);
    sfx(big ? 'wReleaseBig' : 'wRelease');
    if (big) vo('voW');
    const hits = enemies.filter((e) => !e.dying && horizDist(e.pos, c) < J.radius + e.def.r);
    for (const e of hits) damageEnemy(e, J.damage * (big ? J.parryMult : 1), big);
    if (hits.length) sfx('wHit');
  };
}
function ambR() {
  const R = CFG.r;
  if (P.cd.r > 0 || !ambCanCast()) return;
  const aim = aimHit().point;
  const near = enemies.filter((e) => !e.dying && horizDist(e.pos, P.pos) < R.range);
  if (!near.length) { dmgNumber(P.pos.clone().setY(2.8), 'Không có mục tiêu', '#ccc', 16); return; }
  near.sort((a, b) => horizDist(a.pos, aim) - horizDist(b.pos, aim));
  const tgt = near[0];
  P.cd.r = R.cd;
  P.ambCastT = gameTime;
  const dir = new THREE.Vector3(tgt.pos.x - P.pos.x, 0, tgt.pos.z - P.pos.z);
  const dist = Math.max(0, dir.length() - tgt.def.r - 0.9);
  dir.normalize();
  P.yaw = Math.atan2(dir.x, dir.z);
  P.invT = Math.max(P.invT, R.windup + R.slamT + 0.2);
  P.ambRT = R.windup + R.slamT + 0.2;
  tgt.rootT = Math.max(tgt.rootT, R.windup + R.slamT + R.stun);
  sfx('rCast');
  vo('voR');
  const from = P.pos.clone();
  // anim Spell4_Hit bắt đầu với Root lùi sau ~5m rồi lao tới -> đặt P.pos ở đích ngay đầu anim Hit
  lock(ANIM.rIn, { dur: R.windup, speed: dur(ANIM.rIn) / (R.windup * 1.2), fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    P.pos.copy(from).addScaledVector(dir, dist).setY(0);
    pushOut(P.pos, CFG.player.radius);
    ambTrail(from, P.pos);
    sfx('rSupp');
    if (!tgt.dying) P.yaw = Math.atan2(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z);
    const sp = 1.3;
    lock(ANIM.r, { speed: sp, dur: dur(ANIM.r) / sp, fade: 0.05 });
    after(R.slamT, () => {
      if (P.state === 'dead') return;
      const c = tgt.dying ? P.pos.clone().addScaledVector(fwdOf(P.yaw), 1.5) : tgt.pos.clone();
      c.y = 0;
      groundSlam(c.clone().setY(0.4), R.radius, 0xffa040, { T: 5 });
      shockwave(c, R.radius * 2.2, 0xffd080, 0.7, { opacity: 0.7 });
      shake(0.45);
      sfx('rEnd');
      sfx('wHit');
      damageEnemy(tgt, R.damage, true, 'R ');
      for (const e of enemies) {
        if (e.dying || e === tgt || horizDist(e.pos, c) > R.radius + e.def.r) continue;
        damageEnemy(e, R.splash);
        e.rootT = Math.max(e.rootT, R.stun);
      }
      ambReady('r');
    });
  } });
}
function updateAmbessa(dt) {
  P.ambDashT -= dt; P.ambParryT -= dt; P.ambRT -= dt; P.ambEmpT -= dt;
  // nội tại: ấn phím di chuyển sau Q/R -> lướt (huỷ được phần thu thế của Q/R)
  if (P.ambDashT > 0 && gameTime >= P.ambDashFrom && moving()) {
    const skillTail = P.state === 'lock' && [ANIM.q, ANIM.q2, ANIM.r].includes(P.anim);
    if (P.state === 'loco' || skillTail) ambPassiveDash();
  }
  // Q2 hết hạn mà chưa dùng: Q hồi lại phần lớn thời gian
  if (P.ambQ2T > 0) {
    P.ambQ2T -= dt;
    if (P.ambQ2T <= 0) P.cd.q = Math.max(P.cd.q, CFG.q.cd * 0.6);
  }
  if (P.ambDashT > 0 && Math.random() < dt * 25) emit(muzzleWorld(), { n: 1, color: 0xff8a4a, color2: 0xffd080, speed: 0.6, up: 1, life: [0.2, 0.4], size: 0.3 }); // sẵn sàng lướt
}
