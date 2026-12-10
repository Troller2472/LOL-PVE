// ---------- movement ----------
const _in = new THREE.Vector3();
function moveInput() {
  if (CINE.on) return _in.set(0, 0, 0);
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
  // forward = (-sin, -cos), right = (cos, -sin)
  _in.set(-sy * f + cy * r, 0, -cy * f - sy * r);
  if (_in.lengthSq() > 1) _in.normalize();
  return _in;
}
const moving = () => moveInput().lengthSq() > 0;
function wrapAngle(a) {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

// =====================================================================
//  Aim pose — chạy sau mixer.update: chân giữ anim đi, thân trên giữ anim bắn
// =====================================================================
const AIM = {
  maxLegOffset: 1.2,   // chân lệch tối đa so với hướng ngắm (rad ~70°)
  backAngle: 1.8,      // lệch hơn góc này -> coi là đi lùi
  backSpeed: 0.75,     // tốc độ khi đi lùi
  maxTwist: 1.4,       // thân trên xoay tối đa (rad)
  pitchScale: 0.9,     // cúi/ngửa theo camera
  pitchZero: 0.22,     // pitch camera ứng với ngắm ngang
};
const AP = { twist: 0, pitch: 0, w: 0, rootBone: null, spines: [], rootInterp: {}, gun: null, hand: null };
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _ID = new THREE.Quaternion();
const _ax = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function setupAimPose() {
  AP.rootBone = model.getObjectByName('Root');
  AP.spines = ['Spine1', 'SpineMid', 'Spine2', 'Spine3'].map((n) => model.getObjectByName(n)).filter(Boolean);
  AP.gun = CHAMP.weapon ? model.getObjectByName(CHAMP.weapon.root) : null;
  AP.hand = CHAMP.weapon ? model.getObjectByName(CHAMP.weapon.hand) : null;
  AP.rootInterp = {};
  AP_SAVE.clear();
  for (const c of animList) {
    const t = c.tracks.find((t) => t.name === 'Root.quaternion');
    if (t) AP.rootInterp[c.name] = t.createInterpolant();
  }
}
function rotBoneWorld(bone, axisWorld, angle) {
  bone.parent.getWorldQuaternion(_qp);
  _ax.copy(axisWorld).applyQuaternion(_qp.invert());
  _qa.setFromAxisAngle(_ax, angle);
  bone.quaternion.premultiply(_qa);
}
// Mixer chỉ ghi xương khi giá trị anim đổi so với khung trước (vd anim dừng ở khung cuối) -> phần xoay
// cộng thêm của khung trước sẽ còn nguyên và bị cộng dồn (thân trên lộn vòng). Nên: nếu xương vẫn giữ
// đúng giá trị mình đã sửa thì trả về giá trị gốc của anim trước khi sửa tiếp.
const AP_SAVE = new Map(); // bone -> { base, mod } (quaternion + position)
function aimRestore(bones) {
  for (const b of bones) {
    let s = AP_SAVE.get(b);
    if (!s) AP_SAVE.set(b, (s = { bq: new THREE.Quaternion(), mq: new THREE.Quaternion(), bp: new THREE.Vector3(), mp: new THREE.Vector3(), ok: false }));
    if (s.ok && b.quaternion.equals(s.mq) && b.position.equals(s.mp)) { b.quaternion.copy(s.bq); b.position.copy(s.bp); }
    s.bq.copy(b.quaternion); s.bp.copy(b.position);
  }
}
function aimSave() { for (const [b, s] of AP_SAVE) { s.mq.copy(b.quaternion); s.mp.copy(b.position); s.ok = true; } }
function applyAimPose(dt) {
  if (!model || !AP.spines.length || P.state === 'dead') return;
  aimRestore(AP.gun ? [...AP.spines, AP.gun] : AP.spines);
  aimPoseInner(dt);
  aimSave();
}
function aimPoseInner(dt) {
  const spine1 = AP.spines[0];

  // 1) Thân trên đang chơi anim khác chân -> giữ đúng tư thế thân của anim bắn
  //    (Root thuộc nửa dưới nên phải bù xoay Root của anim bắn vào Spine1)
  //    Tính theo trọng số mọi anim thân trên đang chạy (lúc crossfade giữa 2 anim bắn không bị giật)
  if (upper.cur && AP.rootBone) {
    _qc.identity();
    let cum = 0;
    for (const name in upper.actions) {
      const act = upper.actions[name];
      const w = act.isScheduled() ? act.getEffectiveWeight() : 0;
      if (w < 0.001) continue;
      cum += w;
      const it = AP.rootInterp[name];
      if (it && name !== lower.curName) {
        const r = it.evaluate(act.time);
        _qb.set(r[0], r[1], r[2], r[3]);                          // Root của anim thân trên
        _qa.copy(AP.rootBone.quaternion).invert().multiply(_qb);  // Run^-1 * Attack
      } else _qa.identity();
      _qc.slerp(_qa, w / cum);
    }
    if (cum > 0) {
      _qc.slerp(_ID, 1 - Math.min(1, cum));
      spine1.quaternion.premultiply(_qc);
    }
  }

  // 2) Xoay + cúi thân trên về hướng ngắm
  const aiming = P.state === 'loco' && P.aimT > 0;
  const k = 1 - Math.exp(-14 * dt);
  AP.w += ((aiming ? 1 : 0) - AP.w) * k;
  const twistT = aiming ? THREE.MathUtils.clamp(wrapAngle(aimYaw() - P.yaw), -AIM.maxTwist, AIM.maxTwist) : 0;
  AP.twist += (twistT - AP.twist) * k;
  const pitchT = aiming ? THREE.MathUtils.clamp((cam.pitch - AIM.pitchZero) * AIM.pitchScale, -0.7, 0.7) : 0;
  AP.pitch += (pitchT - AP.pitch) * k;
  if (AP.w < 0.01) return;
  // súng rời: ghi lại vị trí súng so với tay trước khi xoay thân
  const gunFollow = AP.gun && AP.hand;
  if (gunFollow) {
    model.updateMatrixWorld(true);
    _m1.copy(AP.hand.matrixWorld).invert().multiply(AP.gun.matrixWorld); // hand^-1 * gun
  }
  const n = AP.spines.length;
  const ay = aimYaw();
  const pitchAxis = new THREE.Vector3(Math.cos(ay), 0, -Math.sin(ay)); // up × hướng ngắm
  for (const b of AP.spines) {
    rotBoneWorld(b, UP, (AP.twist * AP.w) / n);
    rotBoneWorld(b, pitchAxis, (AP.pitch * AP.w) / n);
  }
  if (gunFollow) {
    model.updateMatrixWorld(true);
    _m2.copy(AP.gun.parent.matrixWorld).invert().multiply(AP.hand.matrixWorld).multiply(_m1);
    _m2.decompose(AP.gun.position, AP.gun.quaternion, AP.gun.scale);
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function updatePlayer(dt) {
  for (const k in P.cd) P.cd[k] = Math.max(0, P.cd[k] - dt * cdRate(k)); // cdRate: điểm hồi kỹ năng
  P.atkCd -= dt; P.upperT -= dt; P.aimT -= dt; P.hasteT -= dt; P.invT -= dt;
  if (P.state === 'dead') return;
  HOOKS[CHAMP.id]?.update?.(dt);
  if (gameTime - P.lastHurt > 5) P.hp = Math.min(CFG.player.hp, P.hp + CFG.player.regen * dt);

  // knock-up vật lý
  if (P.kup) {
    P.kup.t += dt;
    const k = Math.min(1, P.kup.t / P.kup.T);
    P.pos.y = 4 * 1.8 * k * (1 - k);
    if (k >= 1) { P.kup = null; P.pos.y = 0; }
  }

  const inp = moveInput();
  const isMoving = inp.lengthSq() > 0;

  if (P.lunge) {
    P.lunge.t += dt;
    if (P.lunge.t < P.lunge.T && P.state === 'lock') {
      const v = (P.lunge.d / P.lunge.T) * dt;
      P.pos.x += Math.sin(P.yaw) * v;
      P.pos.z += Math.cos(P.yaw) * v;
      pushOut(P.pos, CFG.player.radius);
    } else P.lunge = null;
  }

  if (P.state === 'lock') {
    if (P.lockCancel && isMoving) endLock(true);
    else { P.lockT -= dt; if (P.lockT <= 0) endLock(false); }
    if (P.state === 'lock') { P.obj.rotation.y = P.yaw; return; }
  }

  if (P.state === 'air') {
    const a = P.air;
    a.t += dt;
    const k = Math.min(1, a.t / a.T);
    P.pos.lerpVectors(a.from, a.to, k);
    P.pos.y = 4 * a.h * k * (1 - k);
    P.obj.rotation.y = P.yaw;
    if (k >= 1 && a.onLand) {
      P.pos.y = 0;
      P.air = null;
      pushOut(P.pos, CFG.player.radius);
      a.onLand();
    } else if (k >= 1) {
      P.pos.y = 0;
      P.air = null;
      boom(P.pos.clone().setY(0.4), CFG.jump.radius, 0xffa040);
      sfx('boom', { vol: 0.7 });
      let landHits = 0;
      for (const e of enemies) {
        if (!e.dying && horizDist(e.pos, P.pos) < CFG.jump.radius + e.def.r) {
          damageEnemy(e, CFG.jump.damage);
          e.slowT = CFG.jump.slow;
          landHits++;
        }
      }
      if (landHits) vo('voWHit', { chance: 0.7 });
      P.state = 'lock';
      P.lockT = 0.3;
      P.lockCancel = false;
      P.onLockEnd = null;
    }
    return;
  }

  // ---- loco ----
  let speed = CFG.player.speed, anim = ANIM.run;
  if (P.hasteT > 0) { speed *= CFG.q.moveMult; anim = ANIM.runHaste; }
  if (keys.ShiftLeft || keys.ShiftRight) { speed = CFG.player.sprint * (P.hasteT > 0 ? 1.1 : 1); anim = ANIM.runFast; }
  else if (keys.KeyC || keys.ControlLeft) { speed = CFG.player.slow; anim = ANIM.runSlow; }
  if (P.upperT > 0) speed *= 0.8;
  const PH = HOOKS[CHAMP.id] || {};
  speed *= PH.moveMult?.() ?? 1; // vd Galio vận Khiên Durand: đi chậm lại

  // Hướng chân: chạy theo hướng di chuyển; khi đang ngắm thì chân lệch tối đa ~70° so với hướng ngắm,
  // đi lùi thì chân quay về hướng ngắm và chạy ngược anim (backpedal). Thân trên xoay bù về hướng ngắm.
  if (mouseDown && playing() && !CFG.attack.melee) P.aimT = Math.max(P.aimT, 0.4); // giữ chuột = luôn ngắm
  const aiming = P.aimT > 0;
  const mvYaw = Math.atan2(inp.x, inp.z);
  let legYaw = P.yaw, runDir = 1;
  if (aiming && isMoving) {
    const ay = aimYaw();
    let rel = wrapAngle(mvYaw - ay);
    if (Math.abs(rel) > AIM.backAngle) { rel = wrapAngle(rel - Math.PI); runDir = -1; speed *= AIM.backSpeed; }
    legYaw = ay + THREE.MathUtils.clamp(rel, -AIM.maxLegOffset, AIM.maxLegOffset);
  } else if (aiming) legYaw = aimYaw();
  else if (isMoving) legYaw = mvYaw;

  if (isMoving) {
    P.pos.addScaledVector(inp, speed * dt);
    P.idleT = 0;
  } else {
    P.idleT += dt;
    const alt = dur(ANIM.idleAlt);
    anim = P.idleT > 12 && P.idleT < 12 + alt ? ANIM.idleAlt : ANIM.idle;
    if (P.idleT >= 12 + alt) P.idleT = 0;
  }
  pushOut(P.pos, CFG.player.radius);
  anim = PH.locoAnim?.(anim, isMoving) ?? anim; // anim đi/đứng riêng khi đang vận skill (Galio E)

  P.yaw = lerpAngle(P.yaw, legYaw, 1 - Math.exp(-12 * dt));
  P.obj.rotation.y = P.yaw;

  const upperBusy = P.upperT > 0;
  const sp = isMoving ? runDir : 1;
  if (!(upperBusy && !isMoving)) lower.play(anim, { fade: 0.15, speed: sp });
  if (!upperBusy && upper.curName !== anim) { upper.play(anim, { fade: 0.2, speed: sp }); syncUpper(); }
  else if (!upperBusy && upper.cur) upper.cur.timeScale = sp;
  if (!upperBusy) P.anim = anim;

  if (mouseDown && playing() && !PH.noAttack?.()) tryAttack(isMoving);
}

// =====================================================================
//  Enemies
// =====================================================================
// Quái PvE = model trong assets/creeps (bãi quái rừng). anim: tên clip trong file .glb
const CREEPS = {
  wolf_mini: { file: 'assets/creeps/wolf_mini.glb', anim: { idle: 'SRU_MurkwolfMini_idle_aggro1.anm', run: 'Run_Base', attacks: ['Attack1_BASE', 'Attack2_BASE'], death: 'Death_Base', spawn: 'SRU_MurkwolfMini_spawn_left.anm' } },
  wolf: { file: 'assets/creeps/wolf.glb', anim: { idle: 'SRU_Murkwolf_idle_aggro1.anm', run: 'Run_Base', attacks: ['Attack1_BASE', 'Attack2_BASE'], pounce: 'SRU_Murkwolf_pounce.anm', death: 'SRU_Murkwolf_Death.anm', spawn: 'SRU_Murkwolf_spawn.anm' } },
  raptor_mini: { file: 'assets/creeps/raptor_mini.glb', anim: { idle: 'Idle_Aggro1', run: 'Run', attacks: ['Attack1', 'Attack2_BASE'], death: 'Death_Base', spawn: 'Spawn2' } },
  raptor: { file: 'assets/creeps/raptor.glb', anim: { idle: 'Idle_Aggro1', run: 'Run', attacks: ['Attack1', 'Attack2_BASE'], ranged: 'SRU_RazorBeak_ranged_attack3.anm', death: 'Death_Base', spawn: 'Spawn' } },
  krug_small: { file: 'assets/creeps/krug_small.glb', anim: { idle: 'Krug_Idle_Aggro2.anm', run: 'Run', attacks: ['Attack1_BASE', 'Attack2_BASE'], death: 'Death', spawn: null } }, // Spawn của krug lộn nhào
  krug: { file: 'assets/creeps/krug.glb', anim: { idle: 'Krug_Idle_Aggro2.anm', run: 'Run', attacks: ['Attack1', 'Attack2', 'Attack3'], death: 'Death', spawn: null } },
  // mini boss: Bùa Đỏ (Brambleback) + con nhỏ nó gọi ra, Bùa Xanh (Sentinel). Spawn gốc dài 4–5.7s nên bỏ
  red_mini: { file: 'assets/creeps/red_mini.glb', anim: { idle: 'SRU_RedMini_idle1_Aggro2.anm', run: 'Run', attacks: ['Attack1', 'Attack2'], death: 'SRU_RedMini_Death2.anm', spawn: 'SRU_RedMini_Spawn.anm' } },
  red: { file: 'assets/creeps/red.glb', anim: { idle: 'SRU_Red_Idle1_aggro.anm', run: 'Run', attacks: ['Attack1'], slam: 'Attack2', roar: 'SRU_Red_Idle_n2a.anm', death: 'Death', spawn: null } },
  // Siêu Lính (phe địch): ra khi người chơi phá trụ địch (destroyStruct)
  super_chaos: { file: 'assets/creeps/super_chaos.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['Attack1', 'Attack2'], death: 'superminion_red_death2.anm', spawn: null } },
  blue: { file: 'assets/creeps/blue.glb', anim: { idle: 'SRU_Blue_Idle_aggro.anm', run: 'Run', attacks: ['Attack1', 'Attack2'], wave: 'Attack3', cast: 'SRU_Blue_idle_n2a.anm', death: 'Death', spawn: null } },
};
// ai: melee (cắn) · pounce (vồ từ xa rồi cắn) · caster (bắn từ xa) · brute (đập đất, hất tung)
// h: chiều cao model (m), r: bán kính va chạm, runRef: tốc độ (m/s) ứng với anim chạy 1x
const ETYPES = {
  wolfling: { model: 'wolf_mini', ai: 'melee', hp: 55, speed: 5.0, r: 0.6, h: 1.25, dmg: 8, range: 1.9, atkCd: 1.0, color: 0x7f9cff, score: 10, runRef: 5 },
  raptorling: { model: 'raptor_mini', ai: 'melee', hp: 45, speed: 5.6, r: 0.5, h: 1.25, dmg: 7, range: 1.7, atkCd: 0.9, color: 0xff8a4a, score: 10, runRef: 6 },
  krugling: { model: 'krug_small', ai: 'melee', hp: 130, speed: 3.2, r: 0.8, h: 1.5, dmg: 12, range: 2.1, atkCd: 1.5, color: 0xb8a070, score: 20, runRef: 3 },
  wolf: { model: 'wolf', ai: 'pounce', hp: 170, speed: 4.6, r: 0.9, h: 1.9, dmg: 16, range: 2.4, atkCd: 1.3, pounce: { min: 4, max: 10, cd: 4, dmg: 14 }, color: 0x5a6cff, score: 30, runRef: 5 },
  raptor: { model: 'raptor', ai: 'caster', hp: 90, speed: 3.6, r: 0.7, h: 1.9, dmg: 10, range: 15, atkCd: 2.6, color: 0xff5030, score: 20, runRef: 4 },
  krug: { model: 'krug', ai: 'brute', hp: 320, speed: 2.4, r: 1.3, h: 2.9, dmg: 26, range: 3.4, atkCd: 3.0, color: 0xc0a060, score: 40, runRef: 2.5 },
  // con nhỏ do Bùa Đỏ gọi ra: thưởng ít (tránh nuôi exp)
  redling: { model: 'red_mini', ai: 'melee', hp: 50, speed: 4.6, r: 0.6, h: 1.35, dmg: 8, range: 1.9, atkCd: 1.1, color: 0xff5a3a, score: 4, runRef: 4.5 },
  // Siêu Lính: đấm rất đau + rất trâu, đi theo đường trụ vừa vỡ. fixed = máu / sát thương cố định (không theo đợt, không theo số người)
  //   combo: [anim, thời gian, mốc trúng] đấm liên tiếp (Attack1 trúng khung ~12–14/48, Attack2 ~9–12/48), xong nghỉ tới hết atkCd
  superm: { model: 'super_chaos', ai: 'melee', punch: true, fixed: true, hp: 10000, speed: 3.3, r: 1.2, h: 3.0, dmg: 300, range: 2.8, atkCd: 3.8, color: 0xff3a7a, score: 80, runRef: 3.5,
    combo: [['Attack1', 1.0, 0.28], ['Attack2', 1.0, 0.25]] },
  // mini boss (ai 'miniboss'): đánh thường atk = [anim, thời gian, mốc trúng] + 2 skill trong skills (xem MINI_SKILLS)
  //   cd: hồi chiêu · first: chờ lần đầu · range: chỉ dùng khi người chơi trong tầm này
  red: {
    model: 'red', ai: 'miniboss', mini: true, hp: 900, speed: 2.9, r: 1.5, h: 3.4, dmg: 22, range: 3.6, atkCd: 1.9, color: 0xff4a2a, score: 120, runRef: 3,
    atk: ['Attack1', 1.0, 0.31],
    skills: {
      slam: { fn: 'redSlam', cd: 7, first: 2.5, range: 5, radius: 5.5, mult: 1.6, tele: 0.65 },       // Đập Gai: vòng đỏ rồi hất tung
      summon: { fn: 'redSummon', cd: 13, first: 4, range: 30, count: 3, maxAlive: 6 },              // Gọi Bầy: gầm, gọi 3 Bùa Đỏ nhỏ
    },
  },
  blue: {
    model: 'blue', ai: 'miniboss', mini: true, hp: 800, speed: 2.7, r: 1.5, h: 4.2, dmg: 20, range: 3.8, atkCd: 2.0, color: 0x3a9cff, score: 120, runRef: 3,
    atk: ['Attack1', 1.2, 0.29],
    skills: {
      wave: { fn: 'blueWave', cd: 7, first: 2, range: 15, len: 17, width: 1.4, mult: 1.4, tele: 0.7 },  // Sóng Hư Không: dải đất nứt thẳng tới, hất tung
      orbs: { fn: 'blueOrbs', cd: 9, first: 5, range: 24, n: 5, spread: 0.7, mult: 0.6, stun: 0.5 },   // Cầu Mana: 2 loạt 5 quả cầu toả quạt, choáng nhẹ
    },
  },
};
for (const k in ETYPES) ETYPES[k].hover = 0;
const CREEP_GLTF = {};
async function loadCreeps() {
  await Promise.all(Object.entries(CREEPS).map(async ([id, c]) => {
    const g = await loader.loadAsync(c.file);
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
    // chiều cao tự nhiên trong tư thế idle -> để scale theo ETYPES.h
    const tmp = SkeletonUtils.clone(g.scene);
    const mx = new THREE.AnimationMixer(tmp);
    if (clips[c.anim.idle]) mx.clipAction(clips[c.anim.idle]).play();
    mx.update(0.01);
    tmp.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(tmp, true);
    CREEP_GLTF[id] = { scene: g.scene, clips, height: Math.max(0.05, box.max.y - Math.min(0, box.min.y)) };
  }));
}

const enemies = [];
const barBgMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthTest: false });
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

// =====================================================================
//  ĐỘ KHÓ THEO ĐỢT — quái mạnh dần để theo kịp người chơi (cấp + trang bị + lõi)
//  Ước lượng sức người chơi (kinh tế thật + build đồ, tính ở ngoài):
//    đợt 5 ≈ cấp 7, 2 đồ cơ bản, 1 lõi (DPS ×2) · đợt 10 ≈ cấp 19, 3–4 đồ lớn, 2 lõi (DPS ×12)
//    sau đợt 11 người chơi gần như chạm trần (cấp 20, đủ 6 ô) -> quái vẫn tăng nhưng chậm hơn:
//    chơi giỏi qua được ~đợt 15, sau đó là tường độ khó (game sinh tồn).
// =====================================================================