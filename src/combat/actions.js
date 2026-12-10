// ---------- actions ----------
function tryAttack(isMov) {
  if (P.atkCd > 0) return;
  if (CFG.attack.melee) return meleeAttack();
  const rate = CFG.attack.rate * atkRate();
  const period = 1 / rate;
  P.atkCd = period;
  let crit = Math.random() < critChance();
  P.alt = (P.alt + 1) % ANIM.attacks.length;
  let name = crit ? ANIM.crit : ANIM.attacks[P.alt];
  // tránh chạy lại đúng clip đang giữ (restart cùng clip = nhảy cóc về khung đầu, không crossfade được)
  if (name === upper.curName) name = ANIM.attacks.find((n) => n !== name) || name;
  const sp = Math.max(1, dur(name) / (period * 1.1));
  const fade = CFG.attack.holdPose ? 0.1 : 0.06;
  upper.play(name, { loop: false, speed: sp, fade, restart: true });
  if (!isMov) lower.play(name, { loop: false, speed: sp, fade, restart: true });
  // holdPose: anim bắn ngắn hơn nhịp bắn -> giữ tư thế ngắm tới phát sau (khỏi giơ/hạ tay liên tục)
  P.upperT = CFG.attack.holdPose ? period * 1.05 : Math.min(period * 1.05, dur(name) / sp);
  P.aimT = 0.7;
  if (!isMov) P.yaw = aimYaw();
  P.anim = name;
  HOOKS[CHAMP.id]?.onAttack?.();
  after(0.08, () => fireShot(crit));
  vo('voAtk', { chance: 0.1 });
}

function triQ() {
  if (P.cd.q > 0 || P.state !== 'loco') return;
  P.cd.q = CFG.q.cd;
  P.hasteT = CFG.q.dur;
  upper.play(ANIM.q, { loop: false, speed: 2, restart: true, fade: 0.08 });
  if (!moving()) lower.play(ANIM.q, { loop: false, speed: 2, restart: true, fade: 0.08 });
  P.upperT = dur(ANIM.q) / 2;
  P.anim = ANIM.q;
  boom(P.pos.clone().setY(0.3), 2.2, 0xffd040, { scorch: false, smoke: false });
  pillar(P.pos, 0xffc23a, 3.5, 0.9, 0.5);
  sfx('power', { vol: 0.6 });
  vo('voQ');
}
function triE() {
  if (P.cd.e > 0 || P.state !== 'loco') return;
  P.cd.e = CFG.e.cd;
  if (!moving()) P.yaw = aimYaw();
  P.aimT = 0.6;
  upper.play(ANIM.e, { loop: false, speed: 1.4, restart: true, fade: 0.06 });
  if (!moving()) lower.play(ANIM.e, { loop: false, speed: 1.4, restart: true, fade: 0.06 });
  P.upperT = dur(ANIM.e) / 1.4;
  P.anim = ANIM.e;
  after(0.18, () => {
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    const dir = aimHit().point.sub(from).normalize();
    spawnProj({ owner: 'player', kind: 'bomb', pos: from, dir, speed: 38, radius: 0.24, dmg: 8, color: 0xff3355 });
    flash(from, 0xff3355, 0.5);
    sfx('toss', { vol: 0.7 });
    vo('voE', { chance: 0.7 });
  });
}
function triJump() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  const hit = aimHit();
  const tgt = hit.point.clone().setY(0);
  const dir = tgt.clone().sub(P.pos).setY(0);
  let d = dir.length();
  if (d < 0.01) dir.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  dir.normalize();
  d = THREE.MathUtils.clamp(d, 3, CFG.jump.range);
  tgt.copy(P.pos).setY(0).addScaledVector(dir, d);
  pushOut(tgt, CFG.player.radius);
  d = tgt.distanceTo(P.pos.clone().setY(0));
  const name = d < 5.5 ? ANIM.jumpShort : d < 10 ? ANIM.jumpMid : ANIM.jumpLong;
  P.cd.jump = CFG.jump.cd;
  P.yaw = Math.atan2(dir.x, dir.z);
  lock(ANIM.jumpIn, { dur: dur(ANIM.jumpIn), fade: 0.05, onEnd: () => {
    const T = 0.45 + d * 0.04;
    P.state = 'air';
    P.air = { from: P.pos.clone(), to: tgt, t: 0, T, h: 1.6 + d * 0.2 };
    P.anim = name;
    playFull(name, { loop: false, speed: dur(name) / (T + 0.35), restart: true, fade: 0.05 });
    // phóng bằng pháo: khói + lửa dưới chân
    emit(P.pos.clone().setY(0.2), { type: 'smoke', n: 14, color: 0x9a9088, speed: 5, flat: true, up: 1, life: [0.5, 0.9], size: 0.8, sizeEnd: 2.2, drag: 3, alpha: 0.55, spin: 1 });
    fireBurst(P.pos.clone().setY(0.3), 1.2, 0xffa040);
    shockwave(P.pos, 2.4, 0xffd0a0, 0.35);
    sfx('critShot', { vol: 0.6 });
    sfx('whoosh', { vol: 0.7 });
    vo('voW', { chance: 0.8 });
  } });
}
function triR() {
  if (P.cd.r > 0 || P.state !== 'loco') return;
  P.cd.r = CFG.r.cd;
  P.yaw = aimYaw();
  const sp = 1.15;
  lock(ANIM.r, { speed: sp, fade: 0.08 });
  after(0.32 / sp, () => {
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    const dir = aimHit().point.sub(from).normalize();
    spawnProj({ owner: 'player', kind: 'buster', pos: from, dir, speed: 42, radius: 0.45, dmg: CFG.r.damage, color: 0x66e0ff, crit: true });
    flash(from, 0x66e0ff, 1.2);
    shockwave(from, 2.2, 0x66e0ff, 0.35, { upright: true, from: 0.1 });
    emit(from, { type: 'smoke', n: 8, color: 0x6a7a88, dir, cone: 0.5, speed: 6, life: [0.4, 0.8], size: 0.6, sizeEnd: 1.8, drag: 4, alpha: 0.5 });
    emit(from, { type: 'star', n: 12, color: 0x66e0ff, color2: 0xffffff, dir, cone: 0.4, speed: 14, life: [0.15, 0.35], size: 0.3, drag: 5 });
    shake(0.3);
    sfx('critShot', { vol: 1 });
    P.pos.addScaledVector(dir.clone().setY(0).normalize(), -0.8);
  });
}


// =====================================================================
//  Cận chiến (melee): mỗi nhát đứng yên một chút, tốc đánh nhanh
// =====================================================================
function meleeAttack() {
  const A = CFG.attack;
  const H = HOOKS[CHAMP.id] || {};
  const period = 1 / (A.rate * atkRate());
  P.atkCd = period;
  const fresh = gameTime - P.lastSwing > 1.2;
  P.lastSwing = gameTime;
  const pool = H.attackPool?.() || ANIM.attacks;
  let name;
  if (fresh && ANIM.attackFirst) { name = ANIM.attackFirst; P.alt = -1; }
  else { P.alt = (P.alt + 1) % pool.length; name = pool[P.alt]; }
  const crit = Math.random() < critChance();
  const ex = H.beforeSwing?.() || {};
  if (ex.name) name = ex.name;
  else if (crit && ANIM.crit) name = ANIM.crit;
  P.yaw = aimYaw();
  const lockT = period * A.lockFrac;
  lock(name, { dur: lockT, speed: dur(name) / (period * (A.animSpan ?? 1.5)), fade: 0.05 });
  sfx(crit ? 'critCast' : 'atkCast', { vol: 0.7 });
  vo(H.voAtk?.() || 'voAtk', { chance: 0.08 });
  P.lunge = { t: 0, T: lockT * 0.5, d: ex.lunge ?? A.lunge };
  after(lockT * A.hitFrac, () => meleeHit(crit, ex));
  if (ex.double) after(lockT * A.hitFrac + 0.14, () => meleeHit(false, { mult: 0.5 }));
}
// vệt chém hình cung: quét từ 1 mép sang mép kia, mép ngoài sáng trắng, đuôi mờ dần
const SLASH_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SLASH_FS = `
uniform vec3 uColor; uniform float uHead; uniform float uFade;
varying vec2 vUv;
void main() {
  float u = vUv.x, v = vUv.y;                      // u: dọc cung (0 -> 1 theo chiều quét), v: trong (0) -> ngoài (1)
  float tail = clamp((u - (uHead - 0.8)) / 0.8, 0.0, 1.0);
  tail = tail * tail * (1.0 - smoothstep(uHead - 0.02, uHead + 0.04, u));
  float body = pow(max(v, 0.0), 1.8) * (1.0 - smoothstep(0.9, 1.0, v));  // dày ở mép ngoài
  float core = smoothstep(0.72, 0.93, v) * (1.0 - smoothstep(0.94, 1.0, v));
  float a = tail * (body + core) * uFade;
  vec3 c = mix(uColor, vec3(1.0), core * 0.85);
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
}`;
// cung trong mặt XZ, giữa cung hướng +Z. lift: mép trong thấp hơn mép ngoài (hình lòng chảo)
// để nhìn từ camera sau lưng vẫn thấy rõ vệt chém, không bị dẹt thành 1 đường
function arcGeo(r0, r1, arc, segs = 36, lift = 0) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, a = -arc + 2 * arc * u;
    for (let j = 0; j <= 2; j++) {
      const v = j / 2, r = r0 + (r1 - r0) * v;
      pos.push(Math.sin(a) * r, -(1 - v) * lift, Math.cos(a) * r);
      uv.push(u, v);
    }
    if (i < segs) for (let j = 0; j < 2; j++) { const q = i * 3 + j; idx.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// o: tilt (nghiêng quanh trục trước mặt), T, flip (đổi chiều quét), width (tỉ lệ độ dày), sparks
function slashFx(pos, yaw, range, color, arc, y = 1.3, o = {}) {
  arc = Math.min(arc, Math.PI);
  const T = o.T ?? 0.24;
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uHead: { value: 0 }, uFade: { value: 1 } },
    vertexShader: SLASH_VS, fragmentShader: SLASH_FS, transparent: true, depthWrite: false, blending: ADD, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(arcGeo(range * (1 - (o.width ?? 0.45)), range, arc, 36, o.lift ?? range * (o.width ?? 0.45) * 0.9), mat);
  m.userData.ownGeo = true;
  m.renderOrder = 4;
  const flip = o.flip ?? Math.random() < 0.5;
  if (flip) m.scale.x = -1;
  g.add(m);
  g.position.set(pos.x, y, pos.z);
  g.rotation.set(0, yaw, 0, 'YXZ');
  g.rotation.z = o.tilt ?? (Math.random() - 0.5) * 0.5;
  addFx(g, T, (k) => {
    mat.uniforms.uHead.value = Math.min(1.8, k * 2.8);
    mat.uniforms.uFade.value = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
    g.scale.setScalar(0.92 + 0.12 * k);
  });
  // tia lửa văng theo mép cung
  if (o.sparks !== false) {
    const n = Math.min(10, 3 + Math.round(arc * 3));
    for (let i = 0; i < n; i++) {
      const a = yaw + (Math.random() * 2 - 1) * arc, r = range * (0.85 + Math.random() * 0.15);
      _ev.set(pos.x + Math.sin(a) * r, y, pos.z + Math.cos(a) * r);
      emit(_ev, { type: i % 2 ? 'star' : 'glow', n: 1, color, color2: 0xffffff, dir: new THREE.Vector3(Math.cos(a) * (flip ? 1 : -1), 0.2, -Math.sin(a) * (flip ? 1 : -1)), cone: 0.5, speed: 6, life: [0.15, 0.35], size: 0.2, drag: 4 });
    }
  }
  return g;
}
function meleeHit(crit, ex = {}) {
  if (P.state === 'dead') return;
  const A = CFG.attack;
  const dmg = (A.damage * (crit ? A.critMult : 1) + (HOOKS[CHAMP.id]?.bonusDmg?.() || 0)) * (ex.mult || 1);
  slashFx(P.pos, P.yaw, A.range, crit ? 0xffe14a : A.color, A.arc);
  let hit = false;
  const done = new Set();
  for (const e of enemies) {
    if (e.dying) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > A.range + e.def.r) continue;
    if (d > e.def.r + 0.6 && Math.abs(wrapAngle(Math.atan2(dx, dz) - P.yaw)) > A.arc) continue;
    withSrc('atk', () => damageEnemy(e, dmg, crit || !!ex.emp)); // 'atk': lõi/trang bị "khi đánh trúng" kích hoạt
    sparks(e.pos.clone().setY(e.baseY), crit ? 0xffe14a : A.color, 4);
    done.add(e);
    hit = true;
  }
  if (ex.aoe) { // nhát đập đất (nội tại Galio): trúng cả vùng tròn trước mặt
    const c = P.pos.clone().setY(0).addScaledVector(new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), A.range * 0.5);
    groundSlam(c.clone().setY(0.3), ex.aoe, A.color);
    shockwave(c.clone().setY(0.3), ex.aoe * 1.8, 0xbff4ff, 0.4);
    for (const e of enemies) {
      if (e.dying || done.has(e) || horizDist(e.pos, c) > ex.aoe + e.def.r) continue;
      withSrc('atk', () => damageEnemy(e, dmg, true));
      hit = true;
    }
  }
  for (const s of STRUCTS) { // trụ địch trong tầm chém
    if (!s.alive || s.team !== 'enemy') continue;
    const dx = s.x - P.pos.x, dz = s.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > A.range + s.r || (d > s.r + 0.6 && Math.abs(wrapAngle(Math.atan2(dx, dz) - P.yaw)) > A.arc)) continue;
    playerHitStruct(s, dmg, crit);
    sparks(new THREE.Vector3(P.pos.x + dx * (1 - s.r / d), 1.5, P.pos.z + dz * (1 - s.r / d)), crit ? 0xffe14a : A.color, 6);
    hit = true;
  }
  if (hit) { shake(crit || ex.emp ? 0.12 : 0.06); sfx(ex.emp && sfxBuf.empHit ? 'empHit' : crit ? 'critHit' : 'atkHit', { vol: 0.8 }); }
}
// quái nằm trong hình chữ nhật từ origin theo dir
function lineHit(origin, dir, len, width) {
  return enemies.filter((e) => {
    if (e.dying) return false;
    const dx = e.pos.x - origin.x, dz = e.pos.z - origin.z;
    const t = dx * dir.x + dz * dir.z;
    const perp = Math.abs(dx * dir.z - dz * dir.x);
    return t > -e.def.r && t < len + e.def.r && perp < width + e.def.r;
  });
}
function knockupEnemy(e, T) {
  if (e.dying) return;
  e.kupT = T;
  e.kupTotal = T;
  e.airMark = gameTime + T; // boss miễn hất tung (kupT bị xoá mỗi frame) nhưng vẫn tính là "bị hất" cho Yasuo R
  if (e.slam) { scene.remove(e.slam.ring); e.slam = null; e.atkT = 1.5; }
}
