const DIFF = {
  // máu: ×1.25/đợt tới đợt 11, sau đó ×1.12/đợt — đợt 5 ×2.4 · 10 ×7.5 · 15 ×14.6 · 20 ×26
  hp: (n) => (n <= 11 ? Math.pow(1.25, n - 1) : Math.pow(1.25, 10) * Math.pow(1.12, n - 11)),
  dmg: (n) => 1 + 0.12 * (n - 1) + 0.008 * (n - 1) ** 2,  // sát thương: đợt 5 ×1.6 · 10 ×2.7 · 15 ×4.3 · 20 ×6.2
  speed: (n) => Math.min(1.3, 1 + 0.02 * (n - 1)),        // tốc chạy: tối đa +30%
  atkCd: (n) => Math.max(0.7, 1 - 0.02 * (n - 1)),        // nhịp đánh: nhanh dần, tối đa -30%
  spawnGap: (n) => Math.max(0.2, 0.45 - 0.02 * (n - 1)),  // khoảng cách ra quái
  // quái tinh anh: to hơn, viền vàng, thưởng ×3
  eliteFrom: 4, eliteChance: (n) => Math.min(0.3, 0.05 + 0.025 * (n - 4)),
  elite: { hp: 2.5, dmg: 1.5, size: 1.25, speed: 1.1, reward: 3, color: 0xffc23a },
  // đợt thủ lĩnh: mỗi 5 đợt thêm 1 con rất to (số con tăng sau đợt 10)
  miniFrom: 3, miniTypes: ['red', 'blue'], // luân phiên: đợt 3 Bùa Đỏ, 7 Xanh, 9 Đỏ…
  bossEvery: 5, boss: { type: 'krug', hp: 4, dmg: 2, size: 1.7, speed: 0.95, reward: 12, color: 0xff3a3a },
};
// tạo bản chỉ số riêng cho từng con (không sửa ETYPES dùng chung)
function scaledDef(type, n, rank) {
  const b = ETYPES[type], m = rank ? DIFF[rank] : { hp: 1, dmg: 1, size: 1, speed: 1, reward: 1 };
  if (b.fixed) return { ...b, rank }; // chỉ số cố định (Siêu Lính)
  const dm = DIFF.dmg(n) * m.dmg;
  return {
    ...b, rank,
    hp: b.hp * DIFF.hp(n) * m.hp,
    dmg: b.dmg * dm,
    pounce: b.pounce && { ...b.pounce, dmg: b.pounce.dmg * dm },
    speed: b.speed * DIFF.speed(n) * m.speed,
    atkCd: b.atkCd * DIFF.atkCd(n),
    h: b.h * m.size, r: b.r * m.size, range: b.range * (b.ai === 'caster' ? 1 : m.size),
    score: Math.round(b.score * m.reward),
    color: m.color ?? b.color,
  };
}

// bóng tròn giả dưới chân quái (dùng chung 1 vật liệu)
const BLOB_MAT = new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, (g) => { g.fillStyle = radial(g, 32, 32, 32, [[0, 'rgba(0,0,0,.55)'], [0.6, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, 64, 64); }),
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
});
const _frus = new THREE.Frustum(), _fm = new THREE.Matrix4(), _sph = new THREE.Sphere();
// o.ghost: bản sao quái của chủ phòng (máy khác trong phòng) — không chạy AI, vị trí/máu lấy từ chủ phòng
function makeEnemy(type, pos, n = 1, rank = null, o = {}) {
  const def = scaledDef(type, n, rank);
  if (o.maxHp) def.hp = o.maxHp;
  else if (NET.on && !def.fixed) def.hp *= coopHp(def); // chơi chung: máu theo số người
  const src = def.proc ? null : CREEP_GLTF[def.model], cdef = CREEPS[def.model] || { anim: {} }; // proc: quái phụ dựng bằng code (Long Giới)
  const root = new THREE.Group();
  root.position.copy(pos);
  // hitbox vô hình: dùng cho tia ngắm (raycast trên skinned mesh vừa chậm vừa sai)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(def.r, def.r, def.h, 10), hitMat);
  const baseY = def.h / 2;
  body.position.y = baseY;
  root.add(body);
  const model = def.proc ? procModel(def) : SkeletonUtils.clone(src.scene);
  if (src) model.scale.setScalar(def.h / src.height);
  const mats = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false; // quái dùng bóng tròn giả (đổ bóng thật = vẽ thêm 1 lượt skinned mỗi con, rất tốn khi đông)
    o.material = o.material.clone();
    mats.push(o.material);
  });
  root.add(model);
  const blob = new THREE.Mesh(PLANE, BLOB_MAT);
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  blob.scale.setScalar(def.r * 1.25 + 0.2);
  blob.renderOrder = 1;
  root.add(blob);
  // tinh anh / thủ lĩnh: ánh kim tự phát sáng nhẹ để dễ nhận ra
  if (rank) for (const m of mats) { m.emissive?.set(def.color); m.userData.rankGlow = rank === 'boss' ? 0.45 : 0.4; }
  const mixer = new THREE.AnimationMixer(model);
  const bar = new THREE.Group();
  const w = Math.max(1, def.r * 1.8);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, 0.16), barBgMat);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.1).translate(w / 2, 0, 0), new THREE.MeshBasicMaterial({ color: rank === 'boss' ? 0xff2a6a : def.mini ? 0xc85cff : rank === 'elite' ? 0xffc23a : 0xff4d4d, depthTest: false }));
  fg.position.x = -w / 2;
  bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg);
  bar.position.y = def.h + 0.45;
  root.add(bar);
  scene.add(root);
  const e = {
    type, def, root, body, model, mats, mixer, anims: cdef.anim, clips: src ? src.clips : {}, act: null, actName: '',
    baseY, bar, fg, pos: root.position,
    hp: def.hp, maxHp: def.hp, atkT: 1 + Math.random(), flashT: 0, slowT: 0, busyT: 0, pounceT: 2 + Math.random() * 2,
    kb: new THREE.Vector3(), rootT: 0, blindT: 0, poison: null, kupT: 0, kupTotal: 1, seed: Math.random() * 10, dying: false, dieT: 0, bomb: null, slam: null, leap: null,
    strafe: Math.random() < 0.5 ? 1 : -1,
    cast: null, skT: def.skills ? Object.fromEntries(Object.entries(def.skills).map(([k, sk]) => [k, sk.first])) : null,
  };
  body.userData.enemy = e;
  enemies.push(e);
  e.nid = o.nid ?? ++ENID.seq;
  e.ghost = !!o.ghost;
  e.n = n;
  if (e.ghost) e.nbuf = [];
  ENID.map.set(e.nid, e);
  if (NET.on && !e.ghost) netEv({ k: 'en', e: [e.nid, type, rank, n, Math.round(def.hp), r2(pos.x), r2(pos.z)] });
  const sp = cdef.anim.spawn;
  if (sp && src?.clips[sp]) { e.busyT = Math.min(1.2, src.clips[sp].duration); playE(e, sp, { loop: false, fade: 0, speed: src.clips[sp].duration / e.busyT }); }
  else playE(e, cdef.anim.idle, { fade: 0 });
  boom(pos.clone().setY(1), def.r * 2, def.color);
  if (def.boss) dragonSetup(e); // rồng: thức tỉnh, đấu trường, cơ chế
  if (def.vb) voidBossSetup(e); // boss Hư Không
  return e;
}
function playE(e, name, { loop = true, speed = 1, fade = 0.15, restart = false } = {}) {
  const clip = e.clips[name];
  if (!clip) return null;
  if (e.actName === name && !restart) { e.act.timeScale = speed; return e.act; }
  const a = e.mixer.clipAction(clip);
  a.reset();
  a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  a.clampWhenFinished = !loop;
  a.timeScale = speed;
  a.play();
  if (e.act && e.act !== a) a.crossFadeFrom(e.act, fade, false);
  e.act = a;
  e.actName = name;
  return a;
}
// đánh: chơi anim trong T giây, gây hiệu ứng ở mốc hitFrac
function creepAttack(e, name, T, hitFrac, fn) {
  const clip = e.clips[name];
  e.busyT = T;
  if (clip) playE(e, name, { loop: false, speed: clip.duration / T, fade: 0.08, restart: true });
  after(T * hitFrac, () => { if (!e.dying && e.kupT <= 0) fn(); });
}
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function horizDist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

let kills = 0, score = 0;
function damageEnemy(e, dmg, crit = false, label = '') {
  if (e.dying) return;
  const bm = bossTakeMult(e); // rồng: khiên miễn sát thương / Giáp Đá / choáng
  if (!bm) { if (gameTime - (e.immNum || 0) > 0.4) { e.immNum = gameTime; dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), 'Miễn', '#bbb', 16); } return; }
  dmg = modDmg(e, dmg, crit) * bm; // cấp / trang bị / lõi
  if (DBG.oneHit) dmg = Math.max(dmg, e.hp + 1); // bảng debug: 1 hit 1 kill (khiên miễn sát thương / cơ chế boss vẫn giữ)
  e.hp -= dmg;
  e.aggroT = gameTime + 4; // bị đánh: đuổi theo người chơi xa hơn (creepTarget)
  e.flashT = 1;
  const fromAug = HIT_SRC === 'aug'; // sát thương lõi/trang bị: số nhỏ màu tím cho đỡ rối
  dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), label + Math.round(dmg) + (crit ? '!' : ''), crit ? '#ffd23f' : fromAug ? '#d2b8ff' : '#fff', crit ? (fromAug ? 20 : 26) : fromAug ? 14 : 17);
  $('crosshair').classList.add('hit');
  setTimeout(() => $('crosshair').classList.remove('hit'), 90);
  if (e.ghost) netQueueHit(e, dmg);
  afterHit(e, dmg, crit);
  if (e.hp <= 0) killEnemy(e);
}
// mine = false: người khác hạ (chơi chung) -> vẫn chia exp + vàng, nhưng không kích hoạt hiệu ứng "khi hạ gục"
function killEnemy(e, mine = true) {
  if (e.dying) return;
  if (e.def.revive && !e.revived) { if (e.ghost) e.hp = 1; else dragonRevive(e); return; } // Hóa Kỹ Long: tái sinh 1 lần (chủ phòng quyết định)
  if (e.def.vb === 'bel' && !e.finalOk) { belNoDie(e); return; } // Bel'Veth: hết máu pha 2 -> pha 3, hết máu pha 3 -> Tim Hư Không
  e.dying = true;
  kills++;
  score += e.def.score * (VOID.on ? vLv() : W.n);
  if (mine) {
    P.killTimes = (P.killTimes || []).filter((t) => gameTime - t < 2.5);
    P.killTimes.push(gameTime);
    if (P.killTimes.length >= 3) { vo('voMulti'); P.killTimes = []; } else vo('voKill', { chance: 0.15 });
    HOOKS[CHAMP.id]?.onKill?.(e);
  }
  progressKill(e, mine); // exp + vàng + lõi "khi hạ gục"
  if (e.ghost) { ROSTER.delete(e.nid); GONE.add(e.nid); if (GONE.size > 2000) GONE.clear(); }
  if (e.slam) { scene.remove(e.slam.ring); e.slam = null; }
  e.leap = null;
  e.pos.y = 0;
  playE(e, e.anims.death, { loop: false, fade: 0.1, speed: e.def.boss || e.def.vb ? 1.1 : 1.4, restart: true });
  if (e.def.boss) onDragonDeath(e);
  if (e.def.vb) onVoidBossDeath(e);
  sparks(e.pos.clone().setY(e.baseY), e.def.color, 12);
  emit(e.pos.clone().setY(0.4), { type: 'smoke', n: 4 + e.def.r * 4, color: 0x5a5048, speed: 2, flat: true, up: 0.8, life: [0.5, 0.9], size: 0.6 + e.def.r * 0.4, sizeEnd: 1.4 + e.def.r, alpha: 0.45 });
  sfx('creepDie', { pos: e.pos.clone(), vol: 0.5, minGap: 0.05 });
  e.bar.visible = false;
  if (e.bomb) detonate(e);
}
function attachBomb(e) {
  if (e.bomb || e.dying) return;
  const m = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0xff2244 }));
  m.scale.setScalar(0.18);
  m.add(new THREE.Sprite(projMat('halo', 0xff3355)));
  m.children[0].scale.setScalar(6);
  m.position.set(0, e.def.h * 0.5 + e.def.hover, e.def.r * 0.95);
  e.root.add(m);
  e.bomb = { t: CFG.e.fuse, stacks: 0, mesh: m };
  sfx('stick', { vol: 0.6, pos: e.pos.clone() });
}
// bom Tristana E dính trên quái: đếm ngược, nhấp nháy, hết giờ thì nổ
function tickBomb(e, dt) {
  if (!e.bomb) return;
  e.bomb.t -= dt;
  e.bomb.mesh.visible = Math.sin(gameTime * (10 + (3 - e.bomb.t) * 8)) > -0.3;
  e.bomb.mesh.scale.setScalar(0.18 + e.bomb.stacks * 0.03);
  if (Math.random() < dt * 14) emit(e.bomb.mesh.getWorldPosition(_ev), { type: 'star', n: 1, color: 0xffb040, speed: 2.5, up: 2, grav: 8, life: [0.15, 0.3], size: 0.18 }); // ngòi nổ
  if (e.bomb.t <= 0) detonate(e);
}
function detonate(e) {
  const b = e.bomb;
  if (!b) return;
  e.bomb = null;
  e.root.remove(b.mesh);
  const p = e.pos.clone().setY(e.baseY);
  const dmg = CFG.e.damage * (1 + CFG.e.stackBonus * b.stacks);
  boom(p, CFG.e.radius * (1 + 0.06 * b.stacks), 0xff3355);
  fireBurst(p, 1.2 + b.stacks * 0.1, 0xff5a2a);
  sfx('boom', { pos: p });
  dmgNumber(p.clone().setY(p.y + 1.6), `BOOM x${b.stacks}`, '#ff6680', 22);
  for (const o of enemies) if (!o.dying && horizDist(o.pos, p) < CFG.e.radius + o.def.r) damageEnemy(o, dmg, true);
}

function enemyShoot(e, at) {
  const from = e.pos.clone().setY(e.pos.y + e.def.h * 0.75);
  const to = at ? new THREE.Vector3(at[0], at[1] + 1.1, at[2]) : P.pos.clone().setY(P.pos.y + 1.1);
  spawnProj({ owner: 'enemy', kind: 'orb', pos: from, dir: to.sub(from).normalize(), speed: 15, radius: 0.28, dmg: e.def.dmg, stun: 0.9, color: 0xff7040, range: 40,
    sdmg: e.ghost ? 0 : e.def.dmg }); // sdmg: sát thương lên công trình, chỉ tính ở chủ phòng
  sfx('spit', { pos: e.pos.clone(), vol: 0.5 });
}

// =====================================================================
//  MINI BOSS (ai 'miniboss'): đánh thường + 2 skill. Skill = e.cast: chạy anim, vẽ cảnh báo trên đất,
//  các mốc hits [[giây, fn]] chạy theo e.cast.t. Bị hất tung / chết thì huỷ (cancelCast).
// =====================================================================
const CIRCLE = new THREE.CircleGeometry(1, 40);
// vùng cảnh báo trên đất: viền + phần lấp đầy lớn dần theo thời gian chờ
function teleCircle(pos, radius, color) {
  const mk = (geo, op) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.07, pos.z);
    m.scale.setScalar(radius);
    m.renderOrder = 2;
    scene.add(m);
    return m;
  };
  const edge = mk(RING, 0.75), fill = mk(CIRCLE, 0.22);
  return { fx: [edge, fill], upd: (k) => fill.scale.setScalar(radius * Math.max(0.02, k)) };
}
// dải chữ nhật từ from theo hướng dir dài len, rộng 2*half
function teleLine(from, dir, len, half, color) {
  const yaw = Math.atan2(dir.x, dir.z);
  const mk = (op) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
    m.userData.ownGeo = true;
    m.rotation.set(-Math.PI / 2, 0, yaw + Math.PI); // trục +y của plane (sau khi nằm) = hướng dir
    m.position.set(from.x, 0.07, from.z);
    m.scale.set(half * 2, len, 1);
    m.renderOrder = 2;
    scene.add(m);
    return m;
  };
  const base = mk(0.18), fill = mk(0.3);
  return { fx: [base, fill], upd: (k) => fill.scale.set(half * 2, len * Math.max(0.02, k), 1) };
}
function cancelCast(e) {
  if (!e.cast) return;
  for (const m of e.cast.fx) { scene.remove(m); m.material.dispose(); if (m.userData.ownGeo) m.geometry.dispose(); }
  e.cast = null;
}
// bắt đầu skill: anim name chạy trong T giây (speed tự tính), busy thêm rec giây sau đó
function startCast(e, name, T, { speed, rec = 0.3, tele = null, teleT = T, hits = [] } = {}) {
  cancelCast(e);
  const clip = e.clips[name];
  if (clip) playE(e, name, { loop: false, speed: speed ?? clip.duration / T, fade: 0.1, restart: true });
  e.busyT = T + rec;
  e.cast = { t: 0, T, teleT, fx: tele ? tele.fx : [], upd: tele?.upd, hits: hits.slice().sort((a, b) => a[0] - b[0]) };
}
function tickCast(e, dt) {
  const c = e.cast;
  c.t += dt;
  c.upd?.(Math.min(1, c.t / c.teleT));
  while (c.hits.length && c.t >= c.hits[0][0]) c.hits.shift()[1]();
  if (e.cast === c && c.t >= c.teleT && c.fx.length) { for (const m of c.fx) { scene.remove(m); m.material.dispose(); if (m.userData.ownGeo) m.geometry.dispose(); } c.fx = []; }
  if (e.cast === c && c.t >= c.T && !c.hits.length) e.cast = null;
}
const miniSize = (e) => e.def.h / ETYPES[e.type].h; // tinh anh / thủ lĩnh to hơn -> skill rộng hơn
const playerHittable = () => P.state !== 'dead' && !(P.stealthT > 0);
const MINI_SKILLS = {
  // Bùa Đỏ — Đập Gai: giơ tay, vòng đỏ quanh mình rồi đập đất: sát thương + hất tung
  redSlam(e, s) {
    const R = s.radius * miniSize(e), at = e.pos.clone();
    // Attack2: cú đập ở khung 11/50 (0.37s) -> chạy chậm cho trùng lúc vòng cảnh báo đầy
    const speed = 0.37 / s.tele;
    startCast(e, e.anims.slam, s.tele + 0.25, { speed, rec: 0.45, teleT: s.tele, tele: teleCircle(at, R, 0xff3020), hits: [[s.tele, () => {
      groundSlam(at.clone().setY(0.3), R * 0.8, 0xff5a2a);
      shockwave(at, R * 1.1, 0xff8040, 0.5);
      emit(at.clone().setY(0.5), { type: 'star', n: 18, color: 0xff6a2a, color2: 0xffd080, speed: 9, up: 5, grav: 14, life: [0.3, 0.6], size: 0.3, drag: 2 });
      sfx('boom', { pos: at.clone(), vol: 0.8 });
      if (playerHittable() && P.state !== 'air' && horizDist(P.pos, at) < R + CFG.player.radius) hurtPlayer(e.def.dmg * s.mult, { knock: true });
    }]] });
    sfx('growl', { pos: e.pos.clone(), vol: 0.8 });
  },
  // Bùa Đỏ — Gọi Bầy: gầm lên, gọi Bùa Đỏ nhỏ mọc quanh mình
  redSummon(e, s) {
    const alive = enemies.filter((o) => !o.dying && o.owner === e).length;
    const n = e.ghost ? s.count : Math.min(s.count, s.maxAlive - alive);
    if (n <= 0) return false;
    // n2a: gầm ở khung ~21 (0.7s) -> chạy 1.4x
    startCast(e, e.anims.roar, 2.87 / 1.4, { speed: 1.4, rec: 0, hits: [[0.5, () => {
      shockwave(e.pos, 6, 0xff5030, 0.6);
      magicBurst(e.pos.clone().setY(e.def.h * 0.8), 0xff5030, 1.4);
      sfx('growl', { pos: e.pos.clone(), vol: 1 });
      if (e.ghost) return; // quái con do chủ phòng tạo, gửi sang sau
      for (let i = 0; i < n; i++) {
        const a = e.root.rotation.y + (i - (n - 1) / 2) * 1.1;
        const pos = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 1.6));
        pushOut(pos, 0.7);
        const m = makeEnemy('redling', pos, W.n);
        m.owner = e;
        m.root.rotation.y = a;
      }
    }]] });
  },
  // Bùa Xanh — Sóng Hư Không: đập tay xuống, dải đất nứt chạy thẳng tới người chơi: hất tung
  blueWave(e, s) {
    const sz = miniSize(e), len = s.len * sz, half = s.width * sz;
    const T = e.tgt || P.pos;
    const dir = new THREE.Vector3(T.x - e.pos.x, 0, T.z - e.pos.z).normalize();
    const from = e.pos.clone().setY(0).addScaledVector(dir, e.def.r * 0.6);
    e.root.rotation.y = Math.atan2(dir.x, dir.z);
    // Attack3: cú đập ở khung 15 (0.5s)
    const speed = 0.5 / s.tele;
    let hit = false;
    const hits = [];
    const N = Math.ceil(len / 1.6), gap = 0.035;
    for (let i = 0; i < N; i++) {
      hits.push([s.tele + i * gap, () => {
        const p = from.clone().addScaledVector(dir, (i + 0.5) * (len / N));
        groundSlam(p.clone().setY(0.3), half * 1.1, 0x3a9cff, { T: 2 });
        if (i % 3 === 0) emit(p.clone().setY(0.3), { type: 'star', n: 6, color: 0x7ac8ff, color2: 0xffffff, speed: 3, up: 8, grav: 16, life: [0.3, 0.6], size: 0.3 });
        if (i % 4 === 0) sfx('boom', { pos: p.clone(), vol: 0.45, minGap: 0.05 });
        if (!hit && playerHittable() && P.state !== 'air' && horizDist(P.pos, p) < half + CFG.player.radius + 0.3) {
          hit = true;
          hurtPlayer(e.def.dmg * s.mult, { knock: true });
        }
      }]);
    }
    startCast(e, e.anims.wave, s.tele + N * gap + 0.1, { speed, rec: 0.5, teleT: s.tele, tele: teleLine(from, dir, len, half, 0x3a8cff), hits });
    sfx('growl', { pos: e.pos.clone(), vol: 0.6 });
  },
  // Bùa Xanh — Cầu Mana: niệm phép, bắn 2 loạt cầu xanh toả hình quạt (loạt 2 lệch nửa khe)
  blueOrbs(e, s) {
    const volley = (off) => {
      if (e.dying) return;
      const from = e.pos.clone().setY(e.def.h * 0.7), T = e.tgt || P.pos;
      const base = Math.atan2(T.x - e.pos.x, T.z - e.pos.z);
      const step = s.spread / (s.n - 1);
      for (let i = 0; i < s.n; i++) {
        const a = base + (i - (s.n - 1) / 2) * step + off * step;
        spawnProj({ owner: 'enemy', kind: 'orb', pos: from.clone(), dir: new THREE.Vector3(Math.sin(a), -0.04, Math.cos(a)).normalize(), speed: 13, radius: 0.35, dmg: e.def.dmg * s.mult, stun: s.stun, color: 0x4ab0ff, range: 34 });
      }
      magicBurst(from, 0x4ab0ff, 1.1);
      sfx('spit', { pos: e.pos.clone(), vol: 0.7 });
    };
    // n2a: tung phép ở khung ~31 (1.03s) -> chạy 1.4x = 0.74s
    startCast(e, e.anims.cast, 2.33 / 1.4, { speed: 1.4, rec: 0, hits: [[0.74, () => volley(0)], [1.1, () => volley(0.5)]] });
    glow(e.pos.clone().setY(e.def.h * 0.7), 0x4ab0ff, 3, 0.7);
  },
};

function updateEnemies(dt) {
  const camQ = camera.quaternion;
  const TG = targetList(); // người chơi quái có thể nhắm (cả người khác trong phòng)
  _frus.setFromProjectionMatrix(_fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const e of enemies) {
    // LOD anim: quái xa / ngoài màn hình cập nhật mixer thưa hơn (~0.07ms/con mỗi lần, rất tốn khi đông quái)
    const far = horizDist(e.pos, P.pos);
    _sph.center.copy(e.pos).setY(e.pos.y + e.baseY); _sph.radius = e.def.h;
    const onScreen = _frus.intersectsSphere(_sph);
    const every = (e.dying && e.dieT < 1.6) || ((e.def.boss || e.def.vb) && onScreen) ? 1 : !onScreen ? 4 : far < 16 ? 1 : far < 28 ? 2 : 3;
    e.animAcc = (e.animAcc || 0) + dt;
    const upd = ++e.animN >= every || !(e.animN > 0);
    if (upd) { e.mixer.update(e.animAcc); e.animAcc = 0; e.animN = 0; }
    if (e.cast && (e.dying || e.kupT > 0)) cancelCast(e); // chết / bị hất tung: huỷ skill đang niệm
    if (e.dying) {
      e.dieT += dt;
      const sink = e.def.boss || e.def.vb ? 6.5 : 1.4; // rồng / boss Hư Không: anim chết dài
      if (e.dieT > sink && e.dieT < 50) e.pos.y = -(e.dieT - sink) * 1.5; // chìm xuống đất
      continue;
    }
    const def = e.def;
    if (e.ghost) netCCDetect(e);
    e.atkT -= dt; e.slowT -= dt; e.rootT -= dt; e.busyT -= dt; e.pounceT -= dt; e.blindT -= dt;
    if (e.skT) for (const k in e.skT) e.skT[k] -= dt;
    e.flashT = Math.max(0, e.flashT - dt * 6);
    for (const m of e.mats) {
      if (!m.emissive) continue;
      const g = m.userData.rankGlow; // tinh anh / thủ lĩnh: giữ ánh màu, cộng thêm chớp khi trúng đòn
      if (g) m.emissive.set(def.color).multiplyScalar(g).addScalar(e.flashT * 0.6);
      else m.emissive.setScalar(e.flashT * 0.6);
    }
    if (def.ai === 'vadd') { // quái phụ cơ chế boss Hư Không (trứng / mắt / cổng)
      updateVoidAdd(e, dt);
      tickBomb(e, dt);
      e.bar.quaternion.copy(camQ).premultiply(e.root.quaternion.clone().invert());
      e.fg.scale.x = Math.max(0.001, e.hp / e.maxHp);
      continue;
    }
    if (def.ai === 'dragon' || def.ai === 'dadd') { // rồng + quái phụ Long Giới: AI riêng (phần LONG GIỚI)
      updateDragonUnit(e, dt, TG);
      tickBomb(e, dt); // bom Tristana E: nhánh rồng `continue` nên phải tick ở đây
      e.bar.quaternion.copy(camQ).premultiply(e.root.quaternion.clone().invert());
      e.fg.scale.x = Math.max(0.001, e.hp / e.maxHp);
      continue;
    }

    if (def.vb) { e.kupT = 0; e.rootT = 0; e.blindT = 0; e.kb.set(0, 0, 0); } // boss Hư Không: miễn hất tung / trói / mù / đẩy lùi
    if (e.ghost) { e.kb.set(0, 0, 0); netCCStore(e); } // vị trí bản sao do chủ phòng tính (đẩy lùi đã gửi đi)
    else if (e.kb.lengthSq() > 0.05) { e.pos.addScaledVector(e.kb, dt); e.kb.multiplyScalar(Math.exp(-5 * dt)); }

    // mục tiêu (creepTarget): người chơi gần còn sống, không tàng hình / điểm trên đường / công trình (bản sao: chủ phòng quyết định)
    const T = e.ghost ? null : creepTarget(e, TG);
    const tg = T ? T.pos : P.pos;
    if (T && !T.st && !T.wp) e.tgt = tg;
    if (!e.ghost) e.tgS = T?.st || null;
    const dx = tg.x - e.pos.x, dz = tg.z - e.pos.z;
    const d0 = Math.hypot(dx, dz) || 0.001;
    const nx = dx / d0, nz = dz / d0;
    const dist = T?.st ? Math.max(0.001, d0 - T.st.r) : d0; // tới công trình: tính từ mép
    let spd = e.rootT > 0 ? 0 : def.speed * (e.slowT > 0 ? 0.5 : 1);
    const alive = !!T?.ok;
    const canAct = e.busyT <= 0 && e.rootT <= 0 && !(e.blindT > 0); // bị mù: không đánh được
    let mv = 0, face = true;
    if (e.ghost) { ghostMove(e, dt); mv = e.gSpd > 0.4 ? 1 : 0; spd = e.gSpd; face = false; }

    if (e.kupT > 0) {
      // bị hất tung: lơ lửng, không làm gì
      e.kupT -= dt;
      const k = 1 - Math.max(0, e.kupT) / e.kupTotal;
      e.pos.y = 4 * 1.6 * k * (1 - k);
      if (e.kupT <= 0) e.pos.y = 0;
    } else if (e.leap) {
      // sói vồ: bay theo cung parabol
      const L = e.leap;
      L.t += dt;
      const k = Math.min(1, L.t / L.T);
      e.pos.lerpVectors(L.from, L.to, k);
      e.pos.y = 4 * 1.3 * k * (1 - k);
      if (k >= 1) {
        e.pos.y = 0;
        e.leap = null;
        boom(e.pos.clone().setY(0.2), 1.6, def.color);
        if (P.state !== 'dead' && P.state !== 'air' && horizDist(P.pos, e.pos) < def.range + 0.4) hurtPlayer(def.pounce.dmg, { knock: !!def.pounce.knock }); // Rek'Sai: hất tung
        e.busyT = 0.4;
      }
      face = false;
    } else if (e.busyT > 0 || e.slam || e.cast) {
      // đang đánh / đang mọc lên / đang niệm skill: đứng yên
      if (e.cast) tickCast(e, dt);
      if (e.slam) {
        e.slam.t -= dt;
        const k = 1 - e.slam.t / 0.9;
        e.slam.ring.scale.setScalar(0.3 + 3.4 * k);
        e.slam.ring.material.opacity = 0.3 + 0.5 * k;
        if (e.slam.t <= 0) {
          boom(e.slam.pos.clone().setY(0.3), 3.6, 0xff5050);
          sfx('boom', { pos: e.slam.pos.clone(), vol: 0.6 });
          if (playerHittable() && P.state !== 'air' && horizDist(P.pos, e.slam.pos) < 3.7) hurtPlayer(def.dmg, { knock: true });
          if (!e.ghost && e.tgS?.alive && horizDist(e.slam.pos, e.tgS) < 3.7 + e.tgS.r) hitStruct(e.tgS, def.dmg);
          if (!e.ghost) creepHitHeimTurret(e.slam.pos, 3.7, def.dmg);
          scene.remove(e.slam.ring);
          e.slam = null;
          e.atkT = def.atkCd;
        }
      }
      face = false;
    } else if (e.ghost) {
      // bản sao: chỉ di chuyển theo chủ phòng (ghostMove); đòn đánh tới qua sự kiện 'ea'
    } else if (T?.wp) {
      // đi theo đường quái tới điểm kế tiếp
      e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; mv = spd > 0 ? 1 : 0;
    } else if (def.ai === 'vboss') {
      mv = voidBossThink(e, dt, T, tg, dist, nx, nz, spd, alive, canAct); // boss Hư Không (phần HƯ KHÔNG)
    } else if (def.ai === 'caster') {
      if (alive) {
        let fx = 0, fz = 0;
        if (dist > 14) { fx = nx; fz = nz; } else if (dist < 9) { fx = -nx; fz = -nz; }
        fx += -nz * 0.5 * e.strafe; fz += nx * 0.5 * e.strafe;
        e.pos.x += fx * spd * dt; e.pos.z += fz * spd * dt; mv = spd > 0 ? 1 : 0;
        if (Math.random() < dt * 0.3) e.strafe *= -1;
        if (canAct && e.atkT <= 0 && dist < 22) {
          e.atkT = def.atkCd;
          enemyAct(e, 'shoot', { n: e.anims.ranged || e.anims.attacks[0], to: [r2(tg.x), r2(tg.y), r2(tg.z)] });
        }
      }
    } else if (def.ai === 'brute') {
      if (alive && dist > def.range - 0.5) { e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; mv = spd > 0 ? 1 : 0; }
      else if (alive && canAct && e.atkT <= 0) enemyAct(e, 'slam', { n: pick(e.anims.attacks) });
    } else if (def.ai === 'miniboss') {
      // mini boss: ưu tiên skill sẵn sàng (đúng tầm), không thì áp sát đánh thường
      let cast = false;
      if (alive && canAct && !T.st) { // skill chỉ dùng lên người chơi
        for (const k in def.skills) {
          const sk = def.skills[k];
          if (e.skT[k] > 0 || dist > sk.range) continue;
          if (enemyAct(e, 'sk', { s: k, to: [r2(tg.x), 0, r2(tg.z)] }) === false) { e.skT[k] = 2; continue; }
          e.skT[k] = sk.cd;
          // 2 skill không dùng sát nhau
          for (const k2 in e.skT) if (k2 !== k) e.skT[k2] = Math.max(e.skT[k2], 2.5);
          cast = true;
          break;
        }
      }
      if (!cast && alive) {
        if (dist > def.range) { e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; mv = spd > 0 ? 1 : 0; }
        else if (canAct && e.atkT <= 0) {
          e.atkT = def.atkCd;
          enemyAct(e, 'matk', {});
        }
      }
    } else {
      // melee / pounce
      const P0 = def.pounce;
      if (alive && P0 && !T.st && canAct && e.pounceT <= 0 && dist > P0.min && dist < P0.max) {
        e.pounceT = P0.cd;
        const to = tg.clone().setY(0).addScaledVector(new THREE.Vector3(nx, 0, nz), -def.r - 0.4);
        enemyAct(e, 'pounce', { to: [r2(to.x), r2(to.z)] });
      } else if (alive && dist > def.range) { e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; mv = spd > 0 ? 1 : 0; }
      else if (alive && canAct && e.atkT <= 0) {
        e.atkT = def.atkCd;
        if (def.combo) enemyAct(e, 'combo', {}); // Siêu Lính: đấm liên tiếp rồi nghỉ
        else enemyAct(e, 'bite', { n: pick(e.anims.attacks), T: r2(Math.min(0.8, def.atkCd * 0.8)) });
      }
    }

    // tách nhau (bản sao: chủ phòng đã tính)
    if (!e.ghost) for (const o of enemies) {
      if (o === e || o.dying) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z;
      const d = Math.hypot(ox, oz), min = def.r + o.def.r;
      if (d < min && d > 1e-4) { const push = (min - d) * 0.5; e.pos.x += (ox / d) * push; e.pos.z += (oz / d) * push; }
    }
    if (!e.ghost) {
      for (const t of TG) { // không đè lên người chơi
        if (!t.live) continue;
        const ox = e.pos.x - t.pos.x, oz = e.pos.z - t.pos.z, pd = Math.hypot(ox, oz), min = def.r + CFG.player.radius;
        if (pd < min && pd > 1e-4 && t.pos.y < 0.5) { e.pos.x += (ox / pd) * (min - pd); e.pos.z += (oz / pd) * (min - pd); }
      }
      pushOut(e.pos, def.r);
    }

    // anim di chuyển
    if (e.busyT <= 0 && !e.leap && !e.slam && !e.cast) {
      if (e.kupT > 0) playE(e, e.anims.idle, { speed: 0.3 });
      else if (mv) playE(e, e.anims.run, { speed: THREE.MathUtils.clamp(spd / def.runRef, 0.6, 2), fade: 0.2 });
      else playE(e, e.anims.idle, { fade: 0.25 });
    }
    if (face && (alive || mv)) {
      const want = def.ai === 'caster' && mv && dist > 14 ? Math.atan2(nx, nz) : Math.atan2(nx, nz);
      e.root.rotation.y = lerpAngle(e.root.rotation.y, want, 1 - Math.exp(-10 * dt));
    } else if (e.leap) e.root.rotation.y = Math.atan2(e.leap.to.x - e.leap.from.x, e.leap.to.z - e.leap.from.z);

    tickBomb(e, dt);

    e.bar.quaternion.copy(camQ).premultiply(e.root.quaternion.clone().invert());
    e.fg.scale.x = Math.max(0.001, e.hp / e.maxHp);
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dying && e.dieT > (e.def.boss || e.def.vb ? 8.5 : 2.6)) {
      ENID.map.delete(e.nid);
      scene.remove(e.root);
      e.mixer.stopAllAction();
      for (const m of e.mats) m.dispose();
      e.body.geometry.dispose();
      enemies.splice(i, 1);
    }
  }
  enemyMeshes = enemies.filter((e) => !e.dying).map((e) => e.body);
}

// =====================================================================
//  Projectiles
// =====================================================================
function updateProjectiles(dt) {
  outer: for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    FX.rec = pr.owner === 'player'; // đạn của mình trúng: hiệu ứng gửi cho người khác
    const steps = 3, step = (pr.speed * dt) / steps;
    if (pr.homing && !pr.homing.dying) pr.dir.copy(pr.homing.pos).setY(pr.homing.baseY).sub(pr.pos).normalize();
    projTrail(pr, pr.speed * dt);
    for (let s = 0; s < steps; s++) {
      pr.pos.addScaledVector(pr.dir, step);
      pr.dist += step;
      if (pr.owner === 'enemy' && PORO.on && PORO.alive && horizDist(pr.pos, PORO) < PORO.r + pr.radius && pr.pos.y < PORO.h + 0.5) {
        if (pr.sdmg > 0) poroHurt(pr.sdmg); // Vua Poro chắn đạn quái (sát thương chỉ ở chủ phòng)
        sparks(pr.pos, pr.color, 4);
        killProj(i);
        continue outer;
      }
      if (pr.owner === 'player') {
        for (const e of enemies) {
          if (e.dying) continue;
          const hy = pr.pos.y - (e.def.hover);
          if (horizDist(pr.pos, e.pos) < e.def.r + pr.radius && hy > -0.2 && hy < e.def.h + 0.3) {
            if (pr.pierce) {
              if (pr.hitSet.has(e)) continue;
              pr.hitSet.add(e);
              onPlayerHit(pr, e);
              pr.dmg *= pr.falloff ?? 1;
              continue;
            }
            onPlayerHit(pr, e);
            killProj(i);
            continue outer;
          }
        }
      } else if (pr.owner === 'remote') {
        // đạn của người chơi khác: chỉ hình ảnh (sát thương tính ở máy người bắn — giai đoạn 2)
        if (enemies.some((e) => !e.dying && horizDist(pr.pos, e.pos) < e.def.r + pr.radius)) { sparks(pr.pos, pr.color, 3); killProj(i); continue outer; }
      } else if (pr.owner === 'turret') {
        // đạn trụ đồng minh: đuổi theo 1 con quái; sát thương chỉ ở chủ phòng (dmg > 0)
        const e = pr.homing;
        if (!e || e.dying) { sparks(pr.pos, pr.color, 3); killProj(i); continue outer; }
        if (horizDist(pr.pos, e.pos) < e.def.r + pr.radius + 0.2 && pr.pos.y < e.pos.y + e.def.h + 0.5) {
          if (pr.dmg > 0) turretHitEnemy(e, pr.dmg);
          sparks(pr.pos, pr.color, 6);
          killProj(i);
          continue outer;
        }
      } else {
        if (pr.owner === 'enemy' && typeof nearestHeimTurret === 'function') {
          const ht = nearestHeimTurret(pr.pos, pr.radius + 0.4);
          if (ht && pr.pos.y < (ht.hitH || 1.8) + 0.4) {
            const did = damageHeimTurret(ht, pr.sdmg || pr.dmg || 0);
            if (did) { sparks(pr.pos, pr.color, 4); killProj(i); continue outer; }
          }
        }
        if (walls.length && wallBlocks(pr.pos)) {
          sfx('wBlock', { pos: pr.pos.clone(), minGap: 0.08 });
          sparks(pr.pos, 0xaef3ff, 5);
          killProj(i);
          continue outer;
        } else if (P.state !== 'dead') {
          const hy = pr.pos.y - P.pos.y;
          if (horizDist(pr.pos, P.pos) < CFG.player.radius + pr.radius && hy > 0 && hy < CFG.player.height) {
            hurtPlayer(pr.dmg, { stun: pr.stun });
            flash(pr.pos, pr.color, 0.6);
            killProj(i);
            continue outer;
          }
        }
      }
      let hitWorld = pr.pos.y < 0, hitP = null;
      for (const p of pillars) if (!hitWorld && pr.pos.y < p.h && Math.hypot(pr.pos.x - p.x, pr.pos.z - p.z) < p.r) { hitWorld = true; hitP = p; }
      if (hitWorld && (pr.kind === 'tornado' || pr.kind === 'tbolt')) hitWorld = false; // bay xuyên vật cản (đạn trụ bắn từ trên cao)
      if (hitWorld) {
        if (hitP?.st) structProjHit(pr, hitP.st);
        if (pr.kind === 'buster' && pr.owner !== 'remote') explodeBuster(pr, null);
        else sparks(pr.pos, pr.color, 4);
        killProj(i);
        continue outer;
      }
      if (pr.dist > pr.range) { killProj(i); continue outer; }
    }
  }
  FX.rec = false;
}
function onPlayerHit(pr, e) {
  if (pr.kind === 'buster') return explodeBuster(pr, e);
  if (e.bomb && pr.kind === 'shot') e.bomb.stacks++;
  if (pr.kind === 'shot' || pr.kind === 'blind') sfx('hit', { vol: 0.4, pos: pr.pos.clone(), minGap: 0.03 });
  // nguồn sát thương: shot / tornado (Q3 Yasuo) = đòn đánh thường, aug = đạn của lõi/trang bị, còn lại = kỹ năng
  withSrc(pr.kind === 'shot' || pr.kind === 'tornado' ? 'atk' : pr.kind === 'aug' ? 'aug' : 'skill', () => damageEnemy(e, pr.dmg, pr.crit, pr.label));
  if (pr.kind === 'aug') return sparks(pr.pos, pr.color, 3);
  if (pr.kind === 'bomb') attachBomb(e);
  if (pr.kind === 'tornado') { knockupEnemy(e, CFG.q.knockup); sfx('q3Hit', { minGap: 0.12 }); }
  HOOKS[CHAMP.id]?.onHit?.(pr, e);
  sparks(pr.pos, pr.color, 4);
}
function explodeBuster(pr, target) {
  boom(pr.pos.clone(), CFG.r.radius, 0x66e0ff);
  shockwave(pr.pos, CFG.r.radius * 1.6, 0xbff4ff, 0.5, { upright: true, from: 0.1 });
  emit(pr.pos, { type: 'star', n: 30, color: 0x66e0ff, color2: 0xffffff, speed: 16, life: [0.25, 0.55], size: 0.4, drag: 3 });
  sfx('boom', { pos: pr.pos.clone() });
  if (target) vo('voR', { chance: 0.85 });
  for (const o of enemies) {
    if (o.dying) continue;
    if (o === target || horizDist(o.pos, pr.pos) < CFG.r.radius + o.def.r) {
      const away = new THREE.Vector3(o.pos.x - P.pos.x, 0, o.pos.z - P.pos.z).normalize();
      o.kb.copy(away).multiplyScalar(CFG.r.knockback * (o.def.ai === 'brute' || o.def.mini ? 0.5 : 1));
      if (o.slam) { scene.remove(o.slam.ring); o.slam = null; o.atkT = 1.5; }
      damageEnemy(o, o === target ? pr.dmg : pr.dmg * 0.6, true);
    }
  }
}

// =====================================================================
//  Waves
// =====================================================================
// WAVE_REST: nghỉ giữa 2 đợt (giây) — đủ thời gian về nhà mua đồ / chọn lõi. WAVE_FIRST: chờ trước đợt 1
const WAVE_REST = 20, WAVE_FIRST = 10;
const W = { n: 0, queue: [], spawnT: 0, restT: WAVE_FIRST, active: false, miniN: 0 };
function startWave() {
  W.n++;
  W.active = true;
  structWaveStart(); // dựng lại trụ đã vỡ đủ số đợt
  const n = W.n;
  const q = [];
  // mỗi con: [loại, hạng]; từ đợt eliteFrom có tỉ lệ thành tinh anh
  const eliteP = n >= DIFF.eliteFrom ? DIFF.eliteChance(n) : 0;
  const add = (type, count) => { for (let i = 0; i < count; i++) q.push([type, Math.random() < eliteP ? 'elite' : null]); };
  add('wolfling', 2 + n);
  add('raptorling', 1 + n);
  add('raptor', Math.floor(n / 2) + (n >= 2 ? 1 : 0));
  add('krugling', n >= 2 ? Math.floor(n / 2) : 0);
  add('wolf', n >= 3 ? Math.floor((n - 1) / 2) : 0);
  add('krug', n >= 4 ? Math.floor((n - 2) / 2) : 0);
  q.sort(() => Math.random() - 0.5);
  // đợt thủ lĩnh: thủ lĩnh ra cuối cùng (queue lấy từ cuối nên đặt ở đầu mảng)
  const bosses = n % DIFF.bossEvery === 0 ? 1 + Math.floor(n / 15) : 0;
  for (let i = 0; i < bosses; i++) q.unshift([DIFF.boss.type, 'boss']);
  // mini boss (Bùa Đỏ / Bùa Xanh luân phiên): đợt lẻ từ đợt 3, trừ đợt thủ lĩnh; ra giữa đợt
  const minis = !bosses && n >= DIFF.miniFrom && n % 2 === 1 ? 1 + Math.floor(n / 14) : 0;
  const miniNames = [];
  for (let i = 0; i < minis; i++) {
    const t = DIFF.miniTypes[W.miniN++ % DIFF.miniTypes.length];
    if (!miniNames.includes(t)) miniNames.push(t);
    q.splice(Math.floor(q.length * 0.5), 0, [t, null]);
  }
  // chơi chung: thêm quái thường theo số người (quái lớn / thủ lĩnh giữ nguyên, máu tăng ở makeEnemy)
  if (NET.on && coopCount() > 1) {
    const extra = q.filter((x) => x[1] !== 'boss' && !ETYPES[x[0]].mini).length * (coopCount() - 1);
    const normals = q.filter((x) => x[1] !== 'boss' && !ETYPES[x[0]].mini);
    for (let i = 0; i < Math.round(extra); i++) q.splice(Math.floor(Math.random() * (q.length - bosses)) + bosses, 0, [...normals[i % normals.length]]);
  }
  W.queue = q;
  const miniTxt = miniNames.map((t) => (t === 'red' ? 'Bùa Đỏ' : 'Bùa Xanh')).join(' & ');
  const txt = bosses ? `Đợt ${n} — Thủ lĩnh xuất hiện!` : minis ? `Đợt ${n} — ${miniTxt} xuất hiện!` : `Đợt ${n}`;
  banner(txt, bosses || minis ? 3 : 2);
  netEv({ k: 'wave', n, txt, T: bosses || minis ? 3 : 2 });
}
function updateWaves(dt) {
  if (LOSE.on || DS.open || VOID.on) return; // đã phá hết trụ địch (hoặc đang ở Hư Không): hết đợt quái
  if (!W.active) {
    W.restT -= dt;
    if (W.restT <= 0) startWave();
    return;
  }
  if (W.queue.length) {
    W.spawnT -= dt;
    if (W.spawnT <= 0) {
      W.spawnT = DIFF.spawnGap(W.n);
      // quái ra lần lượt ở 3 cổng (trước trụ địch), đi theo đường của cổng đó
      const li = (W.laneN = ((W.laneN ?? Math.floor(Math.random() * 3)) + 1) % LANES.length), L = LANES[li];
      const pos = new THREE.Vector3(L.spawn[0] + (Math.random() - 0.5) * 3, 0, L.spawn[1] + (Math.random() - 0.5) * 3);
      pushOut(pos, 1.3);
      const [type, rank] = W.queue.pop();
      const e = makeEnemy(type, pos, W.n, rank);
      e.lane = li; e.wp = 0;
    }
  } else if (!enemies.some((e) => !e.dying)) {
    W.active = false;
    W.restT = WAVE_REST;
    banner(`Xong đợt ${W.n}! Đợt kế sau ${WAVE_REST}s`, 3);
    addGold(GOLD.wave(W.n), true);
    netEv({ k: 'wave', n: W.n, end: 1, rt: WAVE_REST });
    // xong đợt: công trình phe mình hồi 25% máu
    for (const s of STRUCTS) if (s.team === 'ally' && s.alive) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.25);
  }
}

// =====================================================================
//  CĂN CỨ — hành vi (bố cục ở BASE / STRUCTS / LANES cạnh phần Map)
//  · Trụ đồng minh bắn quái gần nhất, trụ địch bắn người chơi lại gần. Trụ địch chỉ mất máu bởi đòn đánh thường.
//  · Quái đi theo đường; gặp người chơi trong tầm gây hấn (hoặc vừa bị đánh) thì đuổi đánh, không thì
//    đánh trụ đồng minh cuối đường, trụ vỡ thì tới nhà chính. Nhà chính bể = thua.
//  · Trụ vỡ được dựng lại sau vài đợt (TUR.rebuild). Xong đợt: công trình phe mình hồi 25% máu.
//  · Chủ phòng (hoặc chơi một mình) tính máu + chọn mục tiêu trụ. Máy khác: máu nhận trong 'es' (s),
//    trụ bắn qua 'etf', đánh trụ địch gửi 'esd' cho chủ phòng, thua 'elose', chơi lại 'erst'.
// =====================================================================
const baseAuth = () => !NET.on || isHost();
const TUR = {
  ally: { range: 13, cd: 1.0, speed: 30, color: 0x59c8ff, rebuild: 2 },
  enemy: { range: 12, cd: 1.3, speed: 26, color: 0xff4a4a, rebuild: 3 },
};
function structMax(s) {
  const n = Math.max(1, W.n), N = coopN();
  if (s.team === 'enemy') return Math.round(900 * DIFF.hp(n) ** 0.85 * (1 + 0.8 * (N - 1)));
  return Math.round((s.kind === 'nexus' ? 5000 : 2600) * DIFF.dmg(n) * coopCount()); // quái đánh mạnh / đông hơn thì công trình trâu hơn
}
const turretDmg = (s, e) => (s.team === 'ally' ? 45 * DIFF.hp(Math.max(1, W.n)) ** 0.85 + 0.03 * e.maxHp : 28 * DIFF.dmg(Math.max(1, W.n)));
