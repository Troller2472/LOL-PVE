const VOID_C = new THREE.Vector3(0, 0, 620);
const VOID_Z = 300;                                      // z > VOID_Z = đang ở Hư Không
const ABY_Z = 1100;                                      // z > ABY_Z = đang ở Lòng Hư Không (màn sau Hư Không)
const inVoid = (p) => p.z > VOID_Z && p.z < ABY_Z;
const VB = { hw: 40, hl: 56 };                            // vùng đi lại: chữ nhật quanh VOID_C
const V_CAMP = new THREE.Vector3(0, 0, VOID_C.z + 26);    // chỗ Vua Poro đứng
const V_PAD = new THREE.Vector3(0, 0, VOID_C.z + 45);     // bệ hồi sinh + cửa hàng
const VG_POS = new THREE.Vector3(0, 0, VOID_C.z - 47);    // cổng Hư Không (cuối đường hộ tống)
const VRIFTS = [[-33, -36, 'Tây Bắc'], [33, -36, 'Đông Bắc'], [-37, -4, 'Tây'], [37, -4, 'Đông'], [-35, 30, 'Tây Nam'], [35, 30, 'Đông Nam']]
  .map(([x, z, n]) => ({ x: VOID_C.x + x, z: VOID_C.z + z, n, fx: null }));
const VOID_PAL = { sky: { top: 0x030110, mid: 0x1c0a3a, horizon: 0x5a1a7a }, fog: [40, 170], fogColor: 0x140826, hemi: [0xcab8ff, 0x24103a, 1.05], sun: [0xe0d0ff, 2.1] };
const VN = 10;                                            // số đợt
const VBOSS_AT = { 5: 'v_cho', 7: 'v_vel', 10: 'v_malz' };
const VEL_RAY_DMG = 1000, VEL_RAY_TICKS = 10; // Tia Phân Rã Vel'Koz: tổng sát thương khi dính trọn tia (chia đều 10 nhịp 0.25s)
const VBOSS_HP = { v_cho: 270000, v_vel: 200000, v_malz: 300000 }; // Cho ×3, Vel ×2, Malzahar ×2 so với bản đầu (90k / 100k / 150k) // ~1–1.5 phút / boss với đội hình hết đồ (rồng 110k ~4 phút lúc 4 món)
const VNAME = { v_cho: "Cho'Gath", v_vel: "Vel'Koz", v_malz: 'Malzahar' };
const VOID = {
  on: false, loaded: false, ph: 'off', n: 0, lv: 12, t: 0, restT: 0, waveT: 0, queue: [], burst: [], burstRift: 0, burstT: 0,
  spawnT: 0, riftN: 0, swarmAt: -1, bossT: -1, boss: null, sendAcc: 0, built: false, end: false, ckT: 0, curse: null, escSwarm: false, seen: false,
};
const vLv = (n = VOID.n) => VOID.lv + Math.max(1, n); // mức độ khó (DIFF) của đợt n trong Hư Không
const vActive = () => VOID.on && (VOID.ph === 'rest' || VOID.ph === 'wave' || VOID.ph === 'escort');

// ---------- quái Hư Không (model tải nền khi vào màn) ----------
const VCREEPS = {
  voidmite: { file: 'assets/void/voidmite.glb', anim: { idle: 'Idle1', run: 'Run1', attacks: ['Attack1a', 'Attack2a'], death: 'Death1', spawn: 'SRU_Horde_Mini_Hatch.anm' } },
  voidgrub: { file: 'assets/void/voidgrub.glb', anim: { idle: 'SRU_Horde_Idle1.anm', run: 'Run', attacks: ['Attack1a', 'Attack2a', 'SRU_Horde_Attack3.anm'], death: 'Death1', spawn: 'Hatch' } },
  void_spawn: { file: 'assets/void/void_spawn.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['VoidSpawn_Attack1.anm'], ranged: 'VoidSpawn_TurretAttack1.anm', death: 'Death', spawn: 'VoidSpawn_Spawn.anm' } },
  scuttle: { file: 'assets/void/scuttle.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['Crab_Dash'], death: 'Crab_Hide', spawn: 'Crab_Spawn' } },
  khazix: { file: 'assets/void/khazix.glb', anim: { idle: 'Khazix_idle1.anm', run: 'Khazix_run.anm', attacks: ['Attack1', 'Attack2'], pounce: 'Spell3', death: 'Death', spawn: null } },
  reksai: { file: 'assets/void/reksai.glb', anim: { idle: 'Idle1_Base', run: 'RekSai_run_burrowed.anm', attacks: ['Attack1', 'Attack3'], pounce: 'Spell2_Knockup', death: 'Death', spawn: 'RekSai_Spell2_unburrow.anm' } },
  chogath: { file: 'assets/void/chogath.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['Attack1', 'Attack2'], death: 'Death', spawn: null } },
  velkoz: { file: 'assets/void/velkoz.glb', anim: { idle: 'Velkoz_Idle1v2.anm', run: 'Run', attacks: ['Velkoz_Attack1.anm'], death: 'Death_Base', spawn: null } },
  malzahar: { file: 'assets/void/malzahar.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['Attack1'], death: 'Death', spawn: null } },
};
// void: quái Hư Không · hunter: luôn đuổi tướng · poroOnly: chỉ lao vào Vua Poro (trừ khi bị đánh)
// boss: vb = tên ngắn, atk = [anim, thời gian, mốc trúng], ranged = đánh thường bắn cầu, phaseAt = % máu đổi phase
Object.assign(ETYPES, {
  v_mite: { model: 'voidmite', ai: 'melee', void: true, hp: 40, speed: 5.4, r: 0.5, h: 0.9, dmg: 7, range: 1.6, atkCd: 0.9, color: 0xb04aff, score: 8, runRef: 5, hover: 0 },
  v_grub: { model: 'voidgrub', ai: 'melee', void: true, hp: 150, speed: 3.6, r: 0.9, h: 1.5, dmg: 13, range: 2.1, atkCd: 1.3, color: 0x9a3aff, score: 20, runRef: 3.5, hover: 0 },
  v_spawn: { model: 'void_spawn', ai: 'caster', void: true, hp: 100, speed: 3.4, r: 0.7, h: 1.6, dmg: 11, range: 15, atkCd: 2.4, color: 0xc060ff, score: 20, runRef: 4, hover: 0 },
  v_crab: { model: 'scuttle', ai: 'melee', void: true, poroOnly: true, hp: 130, speed: 6.4, r: 0.9, h: 1.3, dmg: 18, range: 2.0, atkCd: 1.4, color: 0x7a5aff, score: 15, runRef: 6, hover: 0 },
  v_khazix: { model: 'khazix', ai: 'pounce', void: true, hunter: true, hp: 420, speed: 5.4, r: 0.8, h: 2.5, dmg: 20, range: 2.3, atkCd: 1.1, pounce: { min: 4, max: 13, cd: 5, dmg: 32 }, color: 0x8a5aff, score: 60, runRef: 5.5, hover: 0 },
  v_reksai: { model: 'reksai', ai: 'pounce', void: true, hunter: true, hp: 560, speed: 5.0, r: 1.0, h: 2.4, dmg: 24, range: 2.6, atkCd: 1.4, pounce: { min: 4, max: 12, cd: 6, dmg: 26, knock: true }, color: 0xff7a3a, score: 60, runRef: 5, hover: 0 },
  v_cho: { model: 'chogath', ai: 'vboss', vb: 'cho', void: true, mini: true, hp: 1, speed: 3.0, r: 2.6, h: 7.2, dmg: 40, range: 5.5, atkCd: 2.2, color: 0x8a4aff, score: 1500, runRef: 3, hover: 0,
    atk: ['Attack1', 1.1, 0.45], skills: { rupture: { cd: 7, first: 3, range: 30 }, scream: { cd: 10, first: 6, range: 13 }, feast: { cd: 15, first: 9, range: 8 } } },
  v_vel: { model: 'velkoz', ai: 'vboss', vb: 'vel', void: true, mini: true, ranged: true, hp: 1, speed: 2.6, r: 2.2, h: 6.2, dmg: 50, range: 17, atkCd: 2.0, color: 0xd05aff, score: 1500, runRef: 3, hover: 0,
    atk: ['Velkoz_Attack1.anm', 1.0, 0.5], skills: { fission: { cd: 6, first: 2, range: 32 }, rift: { cd: 9, first: 5, range: 26 }, disrupt: { cd: 11, first: 8, range: 30 }, ray: { cd: 22, first: 13, range: 32 } } },
  v_malz: { model: 'malzahar', ai: 'vboss', vb: 'malz', void: true, mini: true, ranged: true, hp: 1, speed: 2.6, r: 1.7, h: 5.6, dmg: 32, range: 16, atkCd: 1.8, color: 0x6a3aff, score: 2500, runRef: 2.6, hover: 0, phaseAt: 0.5,
    atk: ['Attack1', 0.9, 0.5], skills: { call: { cd: 7, first: 3, range: 26 }, swarm: { cd: 14, first: 5, range: 60 }, visions: { cd: 9, first: 7, range: 24 }, grasp: { cd: 20, first: 12, range: 15 } } },
});
const PORO_SRC = { g: null };
let voidReady = null;
function loadVoid() {
  loadVoidVo();
  return (voidReady ??= Promise.all([
    ...Object.entries(VCREEPS).map(async ([id, c]) => {
      const g = await loader.loadAsync(c.file);
      g.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
      const tmp = SkeletonUtils.clone(g.scene), mx = new THREE.AnimationMixer(tmp);
      if (clips[c.anim.idle]) mx.clipAction(clips[c.anim.idle]).play();
      mx.update(0.01);
      tmp.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(tmp, true);
      CREEPS[id] = c;
      CREEP_GLTF[id] = { scene: g.scene, clips, height: Math.max(0.05, box.max.y - Math.min(0, box.min.y)) };
    }),
    loader.loadAsync('assets/void/poro_king.glb').then((g) => { PORO_SRC.g = g; }),
  ]).then(() => { VOID.loaded = true; }).catch((err) => { console.warn('Không tải được model Hư Không', err); voidReady = null; }));
}

// ---------- dựng map Hư Không (1 lần, khi vào màn) ----------
const voidGroup = new THREE.Group();
scene.add(voidGroup);
const VFX = { gate: null, rifts: [], pad: null, snow: null, path: null };
function voidClamp(pos, rad) {
  pos.x = THREE.MathUtils.clamp(pos.x, VOID_C.x - VB.hw + rad, VOID_C.x + VB.hw - rad);
  pos.z = THREE.MathUtils.clamp(pos.z, VOID_C.z - VB.hl + rad, VOID_C.z + VB.hl - rad);
}
function voidInst(geo, mat, list) {
  if (!list.length) return;
  const m = new THREE.InstancedMesh(geo, mat, list.length), o3 = new THREE.Object3D();
  list.forEach((o, i) => {
    o3.position.set(o.x, o.y ?? 0, o.z); o3.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); o3.scale.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1);
    o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
  });
  m.receiveShadow = true;
  m.computeBoundingSphere();
  voidGroup.add(m);
}
function buildVoid() {
  if (VOID.built) return;
  VOID.built = true;
  const G = voidGroup, R = rng(4242);
  const addMat = (color, opacity, map = null) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
  const flat = (geo, mat, x, z, y = 0) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; G.add(m); return m; };
  // nền: đá tím sẫm loang + gân Hư Không phát sáng
  const n1 = vnoise(91, 8), n2 = vnoise(17, 32), cr = vnoise(5, 6), cr2 = vnoise(55, 12);
  const tex = pixelTex(256, 256, (u, v) => {
    const l = 0.55 + n1(u * 8, v * 8) * 0.35 + n2(u * 32, v * 32) * 0.15;
    const vein = Math.max(0, 1 - Math.abs(cr(u * 6, v * 6) - 0.5) * 38) + 0.6 * Math.max(0, 1 - Math.abs(cr2(u * 12, v * 12) - 0.5) * 30);
    return [Math.min(255, 46 * l + 150 * vein), Math.min(255, 30 * l + 40 * vein), Math.min(255, 64 * l + 230 * vein), 255];
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set((VB.hw * 2 + 40) / 14, (VB.hl * 2 + 40) / 14);
  flat(new THREE.PlaneGeometry(VB.hw * 2 + 40, VB.hl * 2 + 40), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: 0x1a0830, emissiveMap: tex, emissiveIntensity: 0.6 }), VOID_C.x, VOID_C.z);
  // vực Hư Không ngoài mép: vách đá tối + gai pha lê
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a1e3a, roughness: 1, flatShading: true });
  const rocks = [], spikes = [];
  for (let i = 0; i < 120; i++) {
    const side = i % 4, k = R() * 2 - 1, out = 2 + R() * 9;
    const x = side < 2 ? VOID_C.x + k * (VB.hw + 6) : VOID_C.x + (side === 2 ? -1 : 1) * (VB.hw + out);
    const z = side < 2 ? VOID_C.z + (side === 0 ? -1 : 1) * (VB.hl + out) : VOID_C.z + k * (VB.hl + 6);
    rocks.push({ x, z, y: R() * 2, s: 2.5 + R() * 4.5, sy: 1.5 + R() * 3, ry: R() * 6, rx: R() * 0.4 });
    if (R() < 0.6) spikes.push({ x: x + (R() - 0.5) * 6, z: z + (R() - 0.5) * 6, s: 0.6 + R() * 0.9, sy: 4 + R() * 9, rx: (R() - 0.5) * 0.5, rz: (R() - 0.5) * 0.5 });
  }
  voidInst(new THREE.DodecahedronGeometry(1, 0), rockMat, rocks);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x5a2a9a, emissive: 0x9a3aff, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.2, flatShading: true });
  voidInst(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), crystalMat, spikes);
  // cụm pha lê Hư Không trong sân = vật cản (tránh đường hộ tống x≈0 và khe nứt)
  const cluster = [[-20, -18], [20, -20], [-24, 12], [22, 10], [-12, -34], [13, 36], [-15, 38]];
  const cl = [];
  for (const [cx, cz] of cluster) {
    const x = VOID_C.x + cx, z = VOID_C.z + cz;
    for (let j = 0; j < 4; j++) cl.push({ x: x + (R() - 0.5) * 2.2, z: z + (R() - 0.5) * 2.2, s: 0.5 + R() * 0.5, sy: 2.5 + R() * 3.5, rx: (R() - 0.5) * 0.6, rz: (R() - 0.5) * 0.6 });
    const hit = new THREE.Mesh(structHitGeo, hitMatInv);
    hit.scale.set(1.7, 5, 1.7); hit.position.set(x, 2.5, z);
    G.add(hit);
    pillars.push({ x, z, r: 1.7, h: 5, mesh: hit });
    pillarMeshes.push(hit);
  }
  voidInst(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), crystalMat, cl);
  // vũng Hư Không (trang trí)
  for (let i = 0; i < 14; i++) {
    const x = VOID_C.x + (R() - 0.5) * VB.hw * 1.8, z = VOID_C.z + (R() - 0.5) * VB.hl * 1.8;
    if (Math.abs(x - VOID_C.x) < 5) continue;
    const m = flat(CIRCLE, addMat(0x7a2aff, 0.18 + R() * 0.12), x, z, 0.04);
    m.scale.setScalar(1.5 + R() * 3); m.renderOrder = 1;
  }
  // đường hộ tống: dải băng mờ từ trại Vua Poro tới cổng
  VFX.path = flat(new THREE.PlaneGeometry(7, V_CAMP.z - VG_POS.z), addMat(0x7ad8ff, 0.07), VOID_C.x, (V_CAMP.z + VG_POS.z) / 2, 0.03);
  // trại Vua Poro: nền tuyết + pha lê băng (mảnh Freljord)
  const snowTex = pixelTex(128, 128, (u, v) => { const l = 0.85 + n2(u * 32, v * 32) * 0.15; return [220 * l, 235 * l, 255 * l, 255]; });
  snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping; snowTex.repeat.set(3, 3);
  flat(new THREE.CircleGeometry(10, 48), new THREE.MeshStandardMaterial({ map: snowTex, roughness: 0.6 }), V_CAMP.x, V_CAMP.z, 0.02);
  VFX.snow = flat(new THREE.RingGeometry(9.6, 10.2, 64), addMat(0x9ae8ff, 0.5), V_CAMP.x, V_CAMP.z, 0.05);
  const ice = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + R() * 0.2, r = 9 + R() * 1.5; if (Math.abs(Math.sin(a)) > 0.85 && Math.cos(a) < 0) continue; ice.push({ x: V_CAMP.x + Math.sin(a) * r, z: V_CAMP.z + Math.cos(a) * r, s: 0.35 + R() * 0.35, sy: 1.2 + R() * 2.2, rx: Math.cos(a) * 0.3, rz: -Math.sin(a) * 0.3 }); }
  voidInst(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xbfefff, emissive: 0x4aa8ff, emissiveIntensity: 0.5, roughness: 0.15, transparent: true, opacity: 0.85, flatShading: true }), ice);
  // bệ hồi sinh / cửa hàng
  VFX.pad = flat(new THREE.RingGeometry(4.2, 4.6, 64), addMat(0x59b3ff, 0.7), V_PAD.x, V_PAD.z, 0.05);
  flat(new THREE.CircleGeometry(4.4, 48), addMat(0x2a7aff, 0.12), V_PAD.x, V_PAD.z, 0.04);
  const lb = textSprite('BỆ HỒI SINH', '#8fd0ff');
  lb.position.set(V_PAD.x, 5.5, V_PAD.z); lb.scale.multiplyScalar(0.35); G.add(lb);
  // khe nứt Hư Không: cổng xoáy không khung, quay vào giữa sân
  for (const rf of VRIFTS) {
    const p = makePortal(new THREE.Vector3(rf.x, 0, rf.z), 0x8a2aff, 0x2affd0, Math.atan2(VOID_C.x - rf.x, VOID_C.z - rf.z));
    for (const c of [...p.g.children]) if (c !== p.disc && c !== p.ring && !c.isSprite) p.g.remove(c);
    p.ring.material.color.setHex(0x1a0a2a); p.ring.material.emissive.setHex(0x8a2aff);
    p.g.scale.setScalar(1.25);
    const crack = flat(PLANE, addMat(0x9a3aff, 0.55, TEX.crack), rf.x, rf.z, 0.05);
    crack.scale.setScalar(4.5); crack.renderOrder = 2;
    rf.fx = p; rf.crack = crack;
    VFX.rifts.push(p);
  }
  // cổng Hư Không (ẩn tới khi hộ tống)
  VFX.gate = makePortal(VG_POS, 0x9a4aff, 0x3affc8, 0);
  VFX.gate.g.visible = false; VFX.gate.open = 0;
  VFX.gate.scale = 1.7;
}

// ---------- Vua Poro ----------
// giả làm công trình phe ta (kind 'poro'): quái đánh qua creepHitStruct / hitStruct, đạn quái sdmg chạm vào (updateProjectiles)
const PORO = {
  kind: 'poro', team: 'ally', on: false, alive: true, x: V_CAMP.x, z: V_CAMP.z, r: 2.5, h: 4.8, hp: 1, maxHp: 1,
  pos: V_CAMP.clone(), yaw: Math.PI, tx: V_CAMP.x, tz: V_CAMP.z, tyaw: Math.PI, moving: false,
  root: null, model: null, mixer: null, clips: {}, act: null, actName: '', busyT: 0, hurtT: -99, immT: 0, numT: 0,
  skT: { heal: 10, snow: 5, nova: 8 }, crownN: -1, bar: null, fg: null, label: null, shield: null,
};
const poroMax = () => Math.round(26000 * (DIFF.dmg(vLv()) / DIFF.dmg(vLv(1))) * (1 + 0.5 * (coopN() - 1)));
function buildPoro() {
  if (PORO.root || !PORO_SRC.g) return;
  const g = PORO_SRC.g, root = new THREE.Group(), model = SkeletonUtils.clone(g.scene);
  const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
  // chiều cao tự nhiên ở tư thế idle -> scale cho cao PORO.h
  const mx = new THREE.AnimationMixer(model);
  mx.clipAction(clips.Idle1).play(); mx.update(0.01);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  model.scale.setScalar(PORO.h / Math.max(0.05, box.max.y - Math.min(0, box.min.y)));
  mx.stopAllAction();
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = o.material.clone(); } });
  root.add(model);
  const blob = new THREE.Mesh(PLANE, BLOB_MAT);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.scale.setScalar(2.4); blob.renderOrder = 1;
  root.add(blob);
  // khiên Vương Miện Băng
  const sh = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.25, blending: ADD, depthWrite: false }));
  sh.scale.set(2.6, 2.4, 2.6); sh.position.y = 1.7; sh.visible = false;
  root.add(sh);
  scene.add(root);
  // thanh máu + tên (billboard, ngoài root)
  const w = 4, bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1, 0.32), barBgMat);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.22).translate(w / 2, 0, 0), new THREE.MeshBasicMaterial({ color: 0x7ae0ff, depthTest: false }));
  fg.position.x = -w / 2; bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg);
  scene.add(bar);
  const label = textSprite('VUA PORO', '#bfe8ff');
  label.scale.multiplyScalar(0.42);
  scene.add(label);
  Object.assign(PORO, { root, model, mixer: new THREE.AnimationMixer(model), clips, bar, fg, label, shield: sh });
  poroPlay('Idle1');
}
function poroPlay(name, { loop = true, T = 0, fade = 0.15 } = {}) {
  const clip = PORO.clips[name];
  if (!clip || !PORO.mixer) return;
  if (PORO.actName === name && loop) return;
  const a = PORO.mixer.clipAction(clip);
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop;
  a.timeScale = T ? clip.duration / T : 1;
  a.play();
  if (PORO.act && PORO.act !== a) a.crossFadeFrom(PORO.act, fade, false);
  PORO.act = a; PORO.actName = name;
  if (!loop) PORO.busyT = T || clip.duration;
}
const poroHead = () => PORO.pos.clone().setY(PORO.h * 0.85);
function poroSay(text, color = '#bfe8ff') { dmgNumber(PORO.pos.clone().setY(PORO.h + 1.6), text, color, 20); }
// chủ phòng: Vua Poro mất máu (hitStruct chuyển sang đây)
function poroHurt(dmg) {
  if (!PORO.alive || !(dmg > 0) || !vActive()) return;
  if (PORO.immT > 0) return;
  PORO.hp -= dmg;
  PORO.hurtT = gameTime;
  if (PORO.hp <= 0) { PORO.hp = 0; return poroDie(); }
  // dưới 35% máu: Vương Miện Băng (1 lần mỗi đợt)
  if (PORO.hp < PORO.maxHp * 0.35 && PORO.crownN !== VOID.n) { PORO.crownN = VOID.n; poroCast('crown', {}); }
}
// đòn của Vua Poro lên quái (chỉ chủ phòng; quái chết thì mọi người cùng nhận thưởng)
function poroDamage(e, dmg) {
  if (e.dying) return;
  if (e.def.vb) dmg *= 0.25;
  e.hp -= dmg;
  e.flashT = 1;
  dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), Math.round(dmg) + '', '#bfe8ff', 15);
  if (e.hp <= 0) killEnemy(e, false);
}
const poroDmg = () => ETYPES.wolf.hp * DIFF.hp(vLv()) * 0.6;
// kỹ năng Vua Poro: chạy ở mọi máy (hình ảnh + hồi máu tướng của mình), sát thương quái chỉ ở chủ phòng
const PSK = {
  heal() {
    poroPlay('Spawn', { loop: false, T: 1.0 });
    poroSay('Bánh Quy Vĩnh Cửu!', '#9fffc0');
    after(0.4, () => {
      pillar(PORO.pos, 0x7dffb0, 10, 2.2, 1.2);
      shockwave(PORO.pos, 18, 0x7dffb0, 0.9);
      emit(PORO.pos.clone().setY(1), { type: 'star', n: 26, color: 0x9fffc0, color2: 0xffffff, speed: 7, up: 5, life: [0.6, 1.1], size: 0.4, drag: 2 });
      sfx('vHeal', { pos: PORO.pos.clone(), vol: 0.8 });
      if (CHAMP && P.state !== 'dead' && horizDist(P.pos, PORO) < 18) { healP(CFG.player.hp * 0.22); boom(P.pos.clone().setY(1), 1.5, 0x7dffb0); }
      if (baseAuth()) PORO.hp = Math.min(PORO.maxHp, PORO.hp + PORO.maxHp * 0.04);
    });
  },
  snow(o) {
    const to = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 4.8;
    PORO.tyaw = Math.atan2(to.x - PORO.x, to.z - PORO.z);
    poroPlay('Missiles', { loop: false, T: 0.8 });
    poroSay('Cầu Tuyết Khổng Lồ!');
    warnAt(teleCircle(to, R, 0x9ae8ff), 1.25);
    after(0.3, () => {
      sfx('vSnow', { pos: PORO.pos.clone(), vol: 0.8 });
      lob(poroHead(), to, 0.95, 0xe8f8ff, 1.5, () => {
        boom(to.clone().setY(0.8), R, 0xdff6ff);
        shockwave(to, R * 1.3, 0xbfefff, 0.5);
        emit(to.clone().setY(0.5), { type: 'star', n: 30, color: 0xffffff, color2: 0x9ae8ff, speed: 10, up: 6, grav: 14, life: [0.4, 0.8], size: 0.45, drag: 1.5 });
        emit(to.clone().setY(0.4), { type: 'smoke', n: 10, color: 0xe8f4ff, speed: 3, flat: true, up: 0.6, life: [0.6, 1.2], size: 1.4, sizeEnd: 3.5, alpha: 0.5 });
        decal(to, R, TEX.crack, 0xbfefff, 3, { add: true, opacity: 0.6 });
        sfx('boom', { pos: to.clone(), vol: 0.7 });
        if (horizDist(P.pos, to) < 25) shake(0.25);
        if (baseAuth()) for (const e of nearEnemies(to, R)) { poroDamage(e, poroDmg()); e.slowT = Math.max(e.slowT, 2.5); }
      }, { h: 9 });
    });
  },
  nova() {
    poroPlay('Fire', { loop: false, T: 0.8 });
    poroSay('Gió Băng Freljord!');
    after(0.3, () => {
      shockwave(PORO.pos, 10, 0xbfefff, 0.6);
      groundSlam(PORO.pos.clone().setY(0.3), 7, 0x9ae8ff);
      emit(PORO.pos.clone().setY(0.8), { n: 40, color: 0xffffff, color2: 0x7ad8ff, speed: 16, flat: true, life: [0.3, 0.6], size: 0.5, drag: 2.5 });
      sfx('vWhoosh', { pos: PORO.pos.clone(), vol: 0.9 });
      if (baseAuth()) for (const e of nearEnemies(PORO.pos, 8.5)) {
        if (!e.def.vb) e.kb.set(e.pos.x - PORO.x, 0, e.pos.z - PORO.z).normalize().multiplyScalar(16);
        e.slowT = Math.max(e.slowT, 3);
        poroDamage(e, poroDmg() * 0.35);
      }
    });
  },
  crown() {
    PORO.immT = 5;
    poroSay('Vương Miện Băng!', '#9ae8ff');
    pillar(PORO.pos, 0x9ae8ff, 12, 2.6, 1.4);
    shockwave(PORO.pos, 8, 0x9ae8ff, 0.6);
    sfx('dShield', { pos: PORO.pos.clone(), vol: 0.9 });
  },
};
function poroCast(s, o) {
  PSK[s](o);
  if (NET.on && isHost()) netEv({ ...o, k: 'vps', s });
}
// chủ phòng: AI Vua Poro (chọn lúc dùng kỹ năng)
function poroThink(dt) {
  for (const k in PORO.skT) PORO.skT[k] -= dt;
  if (PORO.busyT > 0) return;
  const live = enemies.filter((e) => !e.dying && inVoid(e.pos));
  if (!live.length) return;
  const near = live.filter((e) => horizDist(e.pos, PORO) < 8 + e.def.r);
  if (PORO.skT.nova <= 0 && near.length >= 3) { PORO.skT.nova = 11; return poroCast('nova', {}); }
  if (PORO.skT.heal <= 0) { PORO.skT.heal = 15; return poroCast('heal', {}); }
  if (PORO.skT.snow <= 0) {
    // chỗ đông quái nhất trong tầm 28m
    let best = null, bn = 0;
    for (const e of live) {
      if (horizDist(e.pos, PORO) > 28) continue;
      let n = 0;
      for (const o of live) if (horizDist(o.pos, e.pos) < 4.5) n += o.def.vb ? 3 : 1;
      if (n > bn) { bn = n; best = e; }
    }
    if (best) { PORO.skT.snow = 7; poroCast('snow', { to: rnd2(best.pos) }); }
  }
}
function poroDie() {
  if (!PORO.alive) return;
  PORO.alive = false;
  PORO.hp = 0;
  poroPlay('King_Death', { loop: false });
  PORO.busyT = 99;
  boom(PORO.pos.clone().setY(1.5), 4, 0x9ae8ff);
  banner('VUA PORO ĐÃ GỤC!', 4);
  if (baseAuth()) { setVPh('lost'); VOID.queue = []; VOID.burst = []; }
  after(3.5, showVoidLose);
}
// mỗi frame (mọi máy): vị trí, anim, thanh máu, va chạm với tướng
function updatePoro(dt) {
  if (!PORO.root) return;
  PORO.busyT -= dt; PORO.immT -= dt;
  const host = baseAuth();
  if (!host) { // khách: nội suy theo chủ phòng
    const k = 1 - Math.exp(-8 * dt);
    const ox = PORO.pos.x, oz = PORO.pos.z;
    PORO.pos.x += (PORO.tx - PORO.pos.x) * k; PORO.pos.z += (PORO.tz - PORO.pos.z) * k;
    PORO.moving = Math.hypot(PORO.pos.x - ox, PORO.pos.z - oz) / Math.max(dt, 1e-4) > 0.4;
  }
  PORO.x = PORO.pos.x; PORO.z = PORO.pos.z;
  // quay mặt: đang đi -> hướng đi, không thì về phía quái gần nhất
  if (host && !PORO.moving && PORO.busyT <= 0) {
    let best = null, bd = 30;
    for (const e of enemies) { if (e.dying) continue; const d = horizDist(e.pos, PORO); if (d < bd) { bd = d; best = e; } }
    if (best) PORO.tyaw = Math.atan2(best.pos.x - PORO.x, best.pos.z - PORO.z);
  }
  PORO.yaw = lerpAngle(PORO.yaw, PORO.tyaw, 1 - Math.exp(-6 * dt));
  PORO.root.position.copy(PORO.pos);
  PORO.root.rotation.y = PORO.yaw;
  if (PORO.alive && PORO.busyT <= 0) poroPlay(PORO.moving ? 'Run' : 'Idle1', { fade: 0.25 });
  if (PORO.act && PORO.actName === 'Run') PORO.act.timeScale = 0.75;
  PORO.mixer.update(dt);
  PORO.shield.visible = PORO.immT > 0;
  if (PORO.immT > 0) { PORO.shield.material.opacity = 0.2 + 0.08 * Math.sin(gameTime * 8); PORO.shield.rotation.y += dt; }
  PORO.bar.visible = PORO.label.visible = PORO.alive;
  PORO.bar.position.set(PORO.x, PORO.h + 0.9, PORO.z);
  PORO.bar.quaternion.copy(camera.quaternion);
  PORO.fg.scale.x = Math.max(0.001, PORO.hp / (PORO.maxHp || 1));
  PORO.fg.material.color.setHex(PORO.immT > 0 ? 0xe0f8ff : gameTime - PORO.hurtT < 0.15 ? 0xffffff : 0x7ae0ff);
  PORO.label.position.set(PORO.x, PORO.h + 1.75, PORO.z);
  // quái (chủ phòng) không đứng chồng lên Vua Poro
  if (host && PORO.alive) for (const e of enemies) {
    if (e.dying) continue;
    const dx = e.pos.x - PORO.x, dz = e.pos.z - PORO.z, d = Math.hypot(dx, dz), mn = PORO.r + e.def.r * 0.8;
    if (d < mn && d > 1e-3) { e.pos.x = PORO.x + (dx / d) * mn; e.pos.z = PORO.z + (dz / d) * mn; }
  }
  // tướng không đi xuyên Vua Poro
  if (CHAMP && PORO.alive) {
    const dx = P.pos.x - PORO.x, dz = P.pos.z - PORO.z, d = Math.hypot(dx, dz), mn = PORO.r + CFG.player.radius;
    if (d < mn && d > 1e-3) { P.pos.x = PORO.x + (dx / d) * mn; P.pos.z = PORO.z + (dz / d) * mn; }
  }
}

// ---------- Bánh Quy Poro (phím F) ----------
const cookieCost = () => 250 + 75 * Math.max(1, VOID.n);
function buyCookie() {
  if (ABY.on) return abyCookie(); // Lòng Hư Không: Bánh Quy Băng
  if (!vActive() || !PORO.alive || !CHAMP || P.state === 'dead') return;
  if (gameTime < VOID.ckT) return;
  if (PORO.hp >= PORO.maxHp - 1) return banner('Vua Poro đang đầy máu', 1);
  const c = cookieCost();
  if (PR.gold < c) return banner(`Cần ${c} vàng để mua Bánh Quy Poro`, 1.2);
  addGold(-c);
  VOID.ckT = gameTime + 1.2;
  const m = { x: r2(P.pos.x), z: r2(P.pos.z) };
  cookieFx(m);
  if (baseAuth()) cookieHeal();
  netEv({ k: 'vck', ...m });
  sfx('pBuy', { vol: 0.7 });
}
function cookieFx(m) {
  lob(new THREE.Vector3(m.x, 2.2, m.z), poroHead(), 0.7, 0xffc070, 0.4, () => {
    emit(poroHead(), { type: 'star', n: 16, color: 0xffd080, color2: 0xff9ad0, speed: 5, up: 3, life: [0.4, 0.8], size: 0.35, drag: 2 });
    poroSay('+Bánh quy!', '#ffd080');
    sfx('vHeal', { pos: PORO.pos.clone(), vol: 0.5, minGap: 0.1 });
  }, { h: 4 });
}
function cookieHeal() { if (PORO.alive) PORO.hp = Math.min(PORO.maxHp, PORO.hp + PORO.maxHp * 0.18); }

// ---------- mục tiêu quái trong Hư Không (thay creepTarget) ----------
function voidTarget(e, TG) {
  const def = e.def, near = nearestTarget(TG, e.pos), d = near.ok ? horizDist(near.pos, e.pos) : Infinity;
  const aggro = def.vb ? 34 : (def.ai === 'caster' ? 14 : 10) + def.r + (e.aggroT > gameTime ? 10 : 0);
  if (near.ok && (def.hunter || (d < aggro && !(def.poroOnly && !(e.aggroT > gameTime))))) return near;
  if (!PORO.alive) return near;
  return { pos: (e._stv ??= new THREE.Vector3()).set(PORO.x, 0, PORO.z), ok: true, st: PORO };
}

// ---------- boss Hư Không ----------
const vHitPoro = (e, p, R, dmg) => { if (!e.ghost && PORO.alive && horizDist(PORO, p) < R + PORO.r) poroHurt(dmg); };
const vChest = (e) => e.pos.clone().setY(e.def.h * 0.55);
function segHit(p, a, dir, len, half) {
  const dx = p.x - a.x, dz = p.z - a.z, al = dx * dir.x + dz * dir.z;
  if (al < -half || al > len + half) return false;
  return Math.abs(-dx * dir.z + dz * dir.x) < half;
}
function voidBolt(e, from, dir, { speed = 22, mult = 0.8, range = 34, color = 0xb060ff, radius = 0.4, stun = 0 } = {}) {
  spawnProj({ owner: 'enemy', kind: 'orb', pos: from, dir, speed, radius, dmg: Dm(e, mult), stun, color, range, sdmg: e.ghost ? 0 : e.def.dmg * mult });
}
// gai Hư Không trồi lên quanh p (Cho'Gath — Rạn Nứt)
function vSpikes(p, R, col) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x3a1a5a, emissive: col, emissiveIntensity: 0.7, roughness: 0.4, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * 6.28, r = Math.random() * R * 0.85, m = new THREE.Mesh(VSPIKE_GEO, mat);
    m.position.set(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
    m.scale.set(0.35 + Math.random() * 0.3, 2 + Math.random() * 2.5, 0.35 + Math.random() * 0.3);
    m.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * 6, (Math.random() - 0.5) * 0.6);
    m.userData.sy = m.scale.y;
    g.add(m);
  }
  scene.add(g);
  const D = dobj({ upd: () => { const t = D.t; const k = t < 0.12 ? t / 0.12 : t > 1.2 ? Math.max(0, 1 - (t - 1.2) / 0.4) : 1; for (const m of g.children) m.scale.y = Math.max(0.01, m.userData.sy * k); return t < 1.6; },
    end: () => { scene.remove(g); mat.dispose(); } });
}
const VSPIKE_GEO = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
// kỹ năng boss: chạy ở mọi máy (o do chủ phòng chọn trong VPLAN)
const VSK = {
  // Cho'Gath — Rạn Nứt: gai trồi lên dưới chân mục tiêu, hất tung
  rupture(e, o) {
    e.root.rotation.y = o.yw;
    const R = 3.6, col = 0x9a5aff;
    startCast(e, 'Spell1', 1.2, { rec: 0.3, hits: [[0.3, () => sfx('vRoar', { pos: e.pos.clone(), vol: 0.7 })]] });
    o.to.forEach(([x, z], i) => {
      const p = new THREE.Vector3(x, 0, z), T = 1.05 + i * 0.15;
      warnAt(teleCircle(p, R, col), T);
      after(T, () => {
        if (e.dying) return;
        vSpikes(p, R, col);
        groundSlam(p.clone().setY(0.3), R * 0.9, col);
        emit(p.clone().setY(0.3), { type: 'star', n: 14, color: col, color2: 0xe0c0ff, speed: 6, up: 12, grav: 18, life: [0.4, 0.8], size: 0.45 });
        sfx('dRumble', { pos: p.clone(), vol: 0.6, minGap: 0.05 });
        if (hitMe(p, R)) hurtPlayer(Dm(e, 1.1), { knock: true });
        vHitPoro(e, p, R, e.def.dmg * 1.1);
      });
    });
  },
  // Cho'Gath — Tiếng Thét Hoang Dã: hình quạt trước mặt, choáng
  scream(e, o) {
    const range = 14, half = 0.55, col = 0xc08aff;
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell2', 1.3, { rec: 0.3, tele: teleCone(e.pos, o.yw, range, half, col), teleT: 0.8, hits: [[0.8, () => {
      const dir = dirOf(o.yw);
      emit(vChest(e), { n: 40, dir, cone: half, color: col, color2: 0xffffff, speed: 22, life: [0.3, 0.6], size: 0.7, sizeEnd: 2.2, drag: 1 });
      shockwave(e.pos.clone().addScaledVector(dir, 5), 7, col, 0.5);
      sfx('vRoar', { pos: e.pos.clone(), vol: 1 });
      if (horizDist(P.pos, e.pos) < 30) shake(0.3);
      if (playerHittable() && P.state !== 'air' && inCone(P.pos, e.pos, o.yw, range, half)) hurtPlayer(Dm(e, 0.9), { stun: 1.3 });
      if (!e.ghost && PORO.alive && inCone(PORO.pos, e.pos, o.yw, range + PORO.r, half)) poroHurt(e.def.dmg * 0.9);
    }]] });
  },
  // Cho'Gath — Ăn Tươi Nuốt Sống: cắn 1 mục tiêu rất đau, mỗi lần trúng to thêm
  feast(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 2.4;
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell4', 1.0, { rec: 0.4, tele: teleCircle(p, R, 0xff3a6a), teleT: 0.75, hits: [[0.75, () => {
      boom(p.clone().setY(1.2), 2.6, 0xff3a6a);
      emit(p.clone().setY(1), { type: 'star', n: 20, color: 0xff5a8a, color2: 0xffffff, speed: 9, up: 4, life: [0.3, 0.6], size: 0.4 });
      sfx('thud', { pos: p.clone(), vol: 1 });
      if (hitMe(p, R)) {
        hurtPlayer(Dm(e, 2.6));
        if (horizDist(P.pos, p) < R + 1) shake(0.5);
      }
      if ((e.feastN = (e.feastN || 0) + 1) <= 4) { e.model.scale.multiplyScalar(1.07); e.def.r *= 1.05; }
    }]] });
  },
  // Vel'Koz — Phân Hạch Plasma: tia thẳng, giữa đường tách đôi sang 2 bên
  fission(e, o) {
    const dir = dirOf(o.yw), from = e.pos.clone().setY(0).addScaledVector(dir, e.def.r), col = 0xd05aff;
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell1', 1.1, { rec: 0.2, tele: teleLine(from, dir, 30, 0.9, col), teleT: 0.55, hits: [[0.55, () => {
      const c = vChest(e);
      voidBolt(e, c.clone(), dir.clone(), { speed: 26, mult: 0.9, range: 30, color: col, radius: 0.55 });
      sfx('vZap', { pos: e.pos.clone(), vol: 0.7 });
      after(15 / 26, () => {
        const mid = c.clone().addScaledVector(dir, 15);
        flash(mid, col, 1.2);
        for (const s of [-1, 1]) voidBolt(e, mid.clone(), new THREE.Vector3(dir.z * s, 0, -dir.x * s), { speed: 22, mult: 0.6, range: 14, color: col });
      });
    }]] });
  },
  // Vel'Koz — Khe Nứt Hư Không: dải nổ thẳng, hất tung
  rift(e, o) {
    const dir = dirOf(o.yw), from = e.pos.clone().setY(0).addScaledVector(dir, e.def.r * 0.6), len = 24, half = 1.7, col = 0xb04aff;
    e.root.rotation.y = o.yw;
    startCast(e, 'Velkoz_Spell2.anm', 1.4, { rec: 0.3, tele: teleLine(from, dir, len, half, col), teleT: 1.0, hits: [[1.0, () => {
      for (let i = 0; i <= 8; i++) {
        const p = from.clone().addScaledVector(dir, (i / 8) * len);
        after(i * 0.03, () => { boom(p.clone().setY(0.6), 2.2, col, { scorch: i % 2 === 0, smoke: false }); emit(p.clone().setY(0.4), { n: 6, color: col, color2: 0xffffff, speed: 4, up: 6, life: [0.3, 0.6], size: 0.4 }); });
      }
      sfx('boom', { pos: e.pos.clone(), vol: 0.8 });
      if (playerHittable() && P.state !== 'air' && segHit(P.pos, from, dir, len, half + CFG.player.radius)) hurtPlayer(Dm(e, 1.0), { knock: true });
      if (!e.ghost && PORO.alive && segHit(PORO.pos, from, dir, len, half + PORO.r)) poroHurt(e.def.dmg);
    }]] });
  },
  // Vel'Koz — Địa Chấn: 3 cột năng lượng từ trời, hất tung
  disrupt(e, o) {
    const R = 3.4, col = 0xe080ff;
    startCast(e, 'Velkoz_Spell3.anm', 1.0, { rec: 0.3 });
    o.to.forEach(([x, z], i) => {
      const p = new THREE.Vector3(x, 0, z), T = 1.4 + i * 0.2;
      warnAt(teleCircle(p, R, col), T);
      after(T, () => {
        pillar(p, col, 16, R * 0.5, 0.6);
        boom(p.clone().setY(0.8), R, col);
        shockwave(p, R * 1.3, 0xffffff, 0.4);
        sfx('vZap', { pos: p.clone(), vol: 0.8, minGap: 0.05 });
        if (hitMe(p, R)) hurtPlayer(Dm(e, 1.1), { knock: true });
        vHitPoro(e, p, R, e.def.dmg * 1.1);
      });
    });
  },
  // Vel'Koz — Tia Phân Rã: tia năng lượng quét chậm trong ~2.5s, 10 nhịp, dính trọn = VEL_RAY_DMG
  ray(e, o) {
    const len = 32, half = 1.25, col = 0xd060ff, tele = 0.7, T = 3.2;
    e.root.rotation.y = o.yw;
    const from0 = e.pos.clone().setY(0);
    startCast(e, 'Spell4_Base', T, { speed: 2.83 / T, rec: 0.4, tele: teleLine(from0, dirOf(o.yw), len, half, col), teleT: tele });
    const mk = (r, c, op) => { const m = new THREE.Mesh(VRAY_GEO, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: ADD, depthWrite: false })); m.scale.set(r, r, len); scene.add(m); return m; };
    let outer = null, core = null, acc = 0.25, ticks = 0; // acc = 0.25: nhịp đầu trúng ngay khi tia bật -> đủ 10 nhịp trong 2.5s
    after(tele, () => {
      if (e.dying) return;
      outer = mk(half, col, 0.45); core = mk(half * 0.35, 0xffffff, 0.9);
      sfx('vHum', { pos: e.pos.clone(), vol: 1 });
    });
    const D = dobj({ upd: (dt) => {
      const t = D.t;
      if (!outer) return t < tele + 0.2 && !e.dying;
      if (e.dying || t > T) return false;
      const k = THREE.MathUtils.clamp((t - tele) / (T - tele), 0, 1), yw = o.yw + o.sw * k, dir = dirOf(yw);
      e.root.rotation.y = yw;
      const c = vChest(e);
      for (const m of [outer, core]) { m.position.copy(c); m.rotation.set(0, yw, 0); }
      outer.material.opacity = 0.35 + 0.15 * Math.sin(t * 30);
      if (Math.random() < 0.8) emit(c.clone().addScaledVector(dir, Math.random() * len), { n: 1, color: col, color2: 0xffffff, speed: 2, life: [0.2, 0.4], size: 0.6 });
      if ((acc += dt) >= 0.25 && ticks < VEL_RAY_TICKS) {
        acc -= 0.25; ticks++;
        const a = e.pos.clone().setY(0);
        // dính trọn VEL_RAY_TICKS lần = VEL_RAY_DMG (× hệ số chơi chung dmgK)
        if (playerHittable() && P.state !== 'air' && segHit(P.pos, a, dir, len, half + CFG.player.radius)) hurtPlayer(VEL_RAY_DMG / VEL_RAY_TICKS * dmgK() * (e.enr || 1));
        if (!e.ghost && PORO.alive && segHit(PORO.pos, a, dir, len, half + PORO.r)) poroHurt(e.def.dmg * 0.32);
      }
      return true;
    }, end: () => { for (const m of [outer, core]) if (m) { scene.remove(m); m.material.dispose(); } } });
  },
  // Malzahar — Tiếng Gọi Hư Không: dải ngang qua mục tiêu, choáng (im lặng)
  call(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), side = new THREE.Vector3(Math.cos(o.yw), 0, -Math.sin(o.yw)), len = 14, half = 1.3, col = 0x8a4aff;
    const from = p.clone().addScaledVector(side, -len / 2);
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell1', 1.0, { rec: 0.3, tele: teleLine(from, side, len, half, col), teleT: 0.8, hits: [[0.8, () => {
      for (let i = 0; i <= 6; i++) emit(from.clone().addScaledVector(side, (i / 6) * len).setY(0.8), { n: 8, color: col, color2: 0x3affd0, speed: 5, up: 4, life: [0.3, 0.6], size: 0.45 });
      ribbon([from.clone().setY(0.6), p.clone().setY(1), from.clone().addScaledVector(side, len).setY(0.6)], 1.2, col, 0.4);
      sfx('vZap', { pos: p.clone(), vol: 0.8 });
      if (playerHittable() && P.state !== 'air' && segHit(P.pos, from, side, len, half + CFG.player.radius)) hurtPlayer(Dm(e, 0.8), { stun: 1.3 });
      if (!e.ghost && PORO.alive && segHit(PORO.pos, from, side, len, half + PORO.r)) poroHurt(e.def.dmg * 0.8);
    }]] });
  },
  // Malzahar — Bầy Hư Không: gọi bọ Hư Không quanh mình
  swarm(e) {
    startCast(e, 'Spell2', 1.0, { rec: 0.2, hits: [[0.5, () => {
      magicBurst(vChest(e), 0x8a4aff, 1.4);
      shockwave(e.pos, 6, 0x8a4aff, 0.5);
      sfx('growl', { pos: e.pos.clone(), vol: 0.8 });
      if (e.ghost) return;
      for (let i = 0; i < 4; i++) {
        const a = e.root.rotation.y + (i - 1.5) * 0.9, pos = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 2));
        pushOut(pos, 0.5);
        const m = makeEnemy('v_mite', pos, vLv());
        m.owner = e;
      }
    }]] });
  },
  // Malzahar — Ảo Ảnh Ác Độc: nguyền 1 tướng, mất máu 4 giây
  visions(e, o) {
    const p = new THREE.Vector3(o.to[0], 1.2, o.to[1]);
    startCast(e, 'Spell3', 0.8, { rec: 0.2, hits: [[0.4, () => {
      zap(vChest(e), p, 0x8a4aff, { width: 0.5 });
      sfx('vZap', { pos: e.pos.clone(), vol: 0.6 });
      if (isMe(o.p) && playerHittable() && horizDist(P.pos, p) < 12) VOID.curse = { t: 4, acc: 0, dmg: Dm(e, 0.16) };
    }]] });
  },
  // Malzahar — Bóp Nghẹt Hư Không: vòng cảnh báo, đứng trong lúc nổ = bị khoá 2.4s + mất máu liên tục
  grasp(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 2.5, col = 0x6a2aff;
    startCast(e, 'Spell4', 3.2, { speed: 3.83 / 3.2, rec: 0.3, tele: teleCircle(p, R, col), teleT: 0.85, hits: [[0.85, () => {
      shockwave(p, R * 1.4, col, 0.5);
      if (!(isMe(o.p) && hitMe(p, R))) return;
      hurtPlayer(Dm(e, 0.4), { stun: 2.4 });
      let acc = 0;
      const D = dobj({ upd: (dt) => {
        acc += dt;
        if (Math.random() < 0.5) zap(vChest(e), P.pos.clone().setY(1.2), col, { width: 0.35 });
        if (acc >= 0.5) { acc = 0; if (P.state !== 'dead') hurtPlayer(Dm(e, 0.22)); }
        return !e.dying && P.state !== 'dead' && D.t < 2.4;
      } });
    }]] });
  },
  // Malzahar dưới 50% máu: Hư Không Trỗi Dậy — miễn sát thương 3s, gọi thêm quái, hồi chiêu nhanh hơn
  rise(e) {
    e.vImmT = 3;
    e.cdK = 0.7;
    startCast(e, 'Laugh', 2.4, { speed: 2.2 / 2.4, rec: 0.2, hits: [[0.6, () => {
      pillar(e.pos, 0x8a2aff, 20, 3, 2.4);
      shockwave(e.pos, 22, 0x8a2aff, 1.0);
      sfx('dPortal', { pos: e.pos.clone(), vol: 1 });
      if (horizDist(P.pos, e.pos) < 50) shake(0.5);
      banner('HƯ KHÔNG TRỖI DẬY!', 3);
      if (e.ghost) return;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, pos = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 3));
        pushOut(pos, 0.9);
        makeEnemy(i % 3 ? 'v_mite' : 'v_grub', pos, vLv()).owner = e;
      }
    }]] });
  },
};
const VRAY_GEO = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
// chủ phòng chọn tham số (false = không dùng lúc này)
const VPLAN = {
  rupture: (e, T) => {
    const extra = targetList().filter((t) => t.ok && t.pos !== T.pos && horizDist(t.pos, e.pos) < 28).slice(0, 2).map((t) => rnd2(t.pos));
    return { yw: yawTo(e, T.pos), to: [rnd2(T.pos), ...extra] };
  },
  scream: (e, T) => ({ yw: yawTo(e, T.pos) }),
  feast: (e, T) => (T.st ? false : { yw: yawTo(e, T.pos), to: rnd2(T.pos) }),
  fission: (e, T) => ({ yw: yawTo(e, T.pos) }),
  rift: (e, T) => ({ yw: yawTo(e, T.pos) }),
  disrupt: (e, T) => {
    const j = () => T.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 9, 0, (Math.random() - 0.5) * 9));
    return { to: [rnd2(T.pos), rnd2(j()), rnd2(j())] };
  },
  ray: (e, T) => { const sw = Math.random() < 0.5 ? 0.9 : -0.9; return { yw: r2(yawTo(e, T.pos) - sw * 0.4), sw }; },
  call: (e, T) => ({ yw: yawTo(e, T.pos), to: rnd2(T.pos) }),
  swarm: (e) => (enemies.filter((o) => o.owner === e && !o.dying).length >= 12 ? false : {}),
  visions: (e, T) => (T.st ? false : { p: T.id, to: rnd2(T.pos) }),
  grasp: (e, T) => (T.st ? false : { p: T.id, to: rnd2(T.pos) }),
};
// đánh thường boss: cận chiến (Cho'Gath) hoặc bắn cầu Hư Không
function voidBossAtk(e, o) {
  const def = e.def, [an, T, hf] = def.atk, to = new THREE.Vector3(o.to[0], o.to[1] + 1.1, o.to[2]);
  e.root.rotation.y = Math.atan2(to.x - e.pos.x, to.z - e.pos.z);
  creepAttack(e, an, T, hf, () => {
    if (def.ranged) {
      const from = vChest(e);
      voidBolt(e, from, to.clone().sub(from).normalize(), { mult: 0.8, color: def.color, radius: 0.45 });
      sfx(def.vb === 'malz' && sfxBuf.malAtk ? 'malAtk' : 'spit', { pos: e.pos.clone(), vol: 0.6 });
      return;
    }
    const f = e.pos.clone().addScaledVector(dirOf(e.root.rotation.y), def.r * 0.8);
    shockwave(f, 3.4, def.color, 0.35);
    const hk = { bel: 'belAtkHit', rq: 'thud' }[def.vb] || 'choAtkHit';
    sfx({ bel: 'belAtk', rq: 'growl' }[def.vb] || 'choAtk', { pos: e.pos.clone(), vol: 0.8 });
    if (playerHittable() && inCone(P.pos, e.pos, e.root.rotation.y, def.range + 0.8, 0.9)) { hurtPlayer(Dm(e, 1)); sfx(sfxBuf[hk] ? hk : 'thud', { vol: 0.9 }); }
    creepHitStruct(e, 0.8, def.dmg);
  });
}
// gọi trong makeEnemy (mọi máy) khi tạo boss Hư Không
function voidBossSetup(e) {
  e.vImmT = 2; e.cdK = 1;
  e.busyT = 2;
  playE(e, e.anims.idle, { fade: 0 });
  pillar(e.pos, e.def.color, 22, e.def.r * 1.3, 2.4);
  shockwave(e.pos, 18, e.def.color, 1.0);
  decal(e.pos, 9, TEX.crack, e.def.color, 6, { add: true, opacity: 1 });
  after(0.6, () => { if (!e.dying) { sfx('vRoar', { pos: e.pos.clone(), vol: 1 }); if (horizDist(P.pos, e.pos) < 60) shake(0.5); } });
  after(1.8, () => { if (!e.dying) bossVo(e, { cho: 'choTaunt', vel: 'velTaunt', malz: 'malTaunt', bel: 'belTaunt' }[e.def.vb]); }); // câu thoại khi xuất hiện
  banner(`${VNAME[e.type]} xuất hiện!`, 3);
}
// chủ phòng: AI boss (thay nhánh AI chung trong updateEnemies). Trả 1 nếu đang di chuyển
function voidBossThink(e, dt, T, tg, dist, nx, nz, spd, alive, canAct) {
  const def = e.def;
  if (!alive) return 0;
  // cơ chế riêng theo mốc máu (VM)
  const mi = e.mechI || 0;
  if (canAct && !e.vm && !e.gk && def.vmAt && mi < def.vmAt.length && e.hp < e.maxHp * def.vmAt[mi] && gameTime > (e.vmCd || 0)) {
    e.mechI = mi + 1;
    enemyAct(e, 'vsk', { s: 'vm_' + def.vmech[mi] });
    return 0;
  }
  if (e.vm && e.vm.k !== 'portals') return 0;
  if (canAct) for (const k in def.skills) {
    const sk = def.skills[k];
    if (e.skT[k] > 0 || dist > sk.range) continue;
    const o = VPLAN[k](e, T, sk);
    if (o === false) { e.skT[k] = 1.5; continue; }
    e.skT[k] = sk.cd * (e.cdK || 1);
    for (const k2 in e.skT) if (k2 !== k) e.skT[k2] = Math.max(e.skT[k2], 2.2);
    enemyAct(e, 'vsk', { s: k, ...o });
    return 0;
  }
  if (dist > def.range) { e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; return spd > 0 ? 1 : 0; }
  if (canAct && e.atkT <= 0) { e.atkT = def.atkCd; enemyAct(e, 'vatk', { to: [r2(tg.x), r2(tg.y), r2(tg.z)] }); }
  return 0;
}
// killEnemy của boss Hư Không (mọi máy)
function onVoidBossDeath(e) {
  if (e.vm) { if (e.vm.tele) for (const w of TELE) if (w.fx === e.vm.tele.fx) w.T = 0; e.vm = null; }
  e.gk = null; e.vShield = false;
  if (!e.ghost) for (const o of enemies) if (o.def.ai === 'vadd' && !o.dying) removeQuiet(o, true);
  bossVo(e, { cho: 'choDeath', vel: 'velDeath', malz: 'malDeath' }[e.def.vb]);
  if (e.def.vb === 'rq' || e.def.vb === 'bel') onAbyBossDeath(e); // Lòng Hư Không
  pillar(e.pos, e.def.color, 24, e.def.r * 1.5, 2.6);
  boom(e.pos.clone().setY(3), 6, e.def.color);
  shockwave(e.pos, 22, e.def.color, 1.2);
  if (horizDist(P.pos, e.pos) < 50) shake(0.6);
  sfx('vRoar', { pos: e.pos.clone() });
  banner(`Đã hạ ${VNAME[e.type]}!`, 3);
  if (e.def.vb === 'malz' && baseAuth() && VOID.ph === 'wave') {
    VOID.queue = []; VOID.burst = []; VOID.swarmAt = -1;
    setVPh('outro');
  }
}

// ---------- lồng tiếng + tiếng skill boss (wiki, skin gốc) — nạp khi vào màn, không bị loadSfx xoá vì tướng tải trước ----------
const VVO = {
  belveth: { belVo: seq('Attack_R_Inactive_', 16), belVo2: seq('Attack_R_Active_Voiced_', 8), belQ: seq('Q_', 8), belW: seq('W_', 10), belE: seq('E_', 8), belR: seq('R_', 5),
    belDeath: seq('Death_', 3), belLaugh: ['Laugh_0'], belTaunt: ['Taunt_0'], belSQ: ['SFX_Q_cast_0'], belSQHit: ['SFX_Q_hit_0'], belSW: ['SFX_W_OnCast_0'], belSWk: seq('SFX_W_knockup_', 3),
    belSE: ['SFX_E_cast_0'], belSEHit: seq('SFX_E_hit_', 6), belSR: ['SFX_R_transform_0'], belSR2: ['SFX_R_OnCast_0'], belSpawn: seq('SFX_RMinionConverter_buffactivate_birth_spawn_', 4),
    belAtk: seq('SFX_BasicAttack_cast_slow_', 4), belAtkHit: seq('SFX_BasicAttack_OnHit_', 4) },
  kaisa: { kaiVo: seq('FilterOff_Attack_', 31), kaiVoid: seq('FilterOff_AttackVoid_', 10), kaiMoveVoid: seq('FilterOff_MoveFirstEnemyVoid_', 4), kaiQ: seq('FilterOff_Q_', 4), kaiW: seq('FilterOff_W_', 4),
    kaiR: seq('FilterOff_R_', 4), kaiWHit: seq('FilterOff_W_hit_', 26), kaiLaugh: ['FilterOff_Laugh_0'] },
  chogath: { choVo: seq('Attack_', 7), choDeath: seq('Death_', 4), choLaugh: seq('Laugh_', 3), choTaunt: ['Taunt_0'], choMove: seq('Move_', 7),
    choQ: ['SFX_Q_cast_0', 'SFX_Q_cast_1_0', 'SFX_Q_cast_1_1'], choW: seq('SFX_W_OnCast_', 3), choWHit: seq('SFX_W_hit_', 3),
    choR: seq('SFX_R_OnCast_', 2), choRHit: seq('SFX_R_OnHit_', 2), choAtk: seq('SFX_BasicAttack_OnCast_', 4), choAtkHit: seq('SFX_BasicAttack_OnHit_flesh_', 4) },
  velkoz: { velVo: seq('Attack_', 22), velDeath: seq('Death_', 4), velLaugh: seq('Laugh_', 4), velTaunt: seq('Taunt_', 2), velMove: seq('Move_', 19) },
  malzahar: { malVo: seq('Attack_', 6), malAtk: seq('BasicAttack_', 4), malDeath: seq('Death_', 4), malE: seq('E_', 4), malQ: seq('Q_', 4), malR: seq('R_hit_', 4),
    malLaugh: seq('Laugh_', 4), malTaunt: seq('Taunt_', 2), malMove: seq('Move_', 9) },
};
let vvoReady = null;
function loadVoidVo() {
  return (vvoReady ??= Promise.all(Object.entries(VVO).flatMap(([dir, keys]) => Object.entries(keys).map(async ([key, files]) => {
    const bufs = await Promise.all(files.map((f) => fetch(`assets/sfx/${dir}/${f}.ogg`).then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((b) => b && AC.decodeAudioData(b)).catch(() => null)));
    if (bufs.some(Boolean)) sfxBuf[key] = bufs.filter(Boolean);
  }))));
}
// boss nói: không chồng câu của chính nó (e.voEnd), nghe to trong cả sân
function bossVo(e, key, chance = 1) {
  if (Math.random() > chance || AC.currentTime < (e.voEnd || 0)) return;
  const s = sfx(key, { vol: Math.max(0.5, 1.3 - horizDist(P.pos, e.pos) / 70), minGap: 0 });
  if (s) e.voEnd = AC.currentTime + s.buffer.duration + 1.2;
}

// ---------- cơ chế riêng của boss Hư Không ----------
// def.vmAt: mốc % máu · def.vmech: tên cơ chế ở mốc đó. Bắt đầu = enemyAct 'vsk' { s: 'vm_<tên>' } (mọi máy),
// e.vm = trạng thái; VM[k].tick chạy mỗi frame ở mọi máy (hình ảnh), chủ phòng quyết định kết thúc -> 'vsk' { s: 'vmEnd', ok }.
// Quái phụ của cơ chế (ai 'vadd', dựng bằng code VPROC): trứng (Cho'Gath), Mắt Hư Không (Vel'Koz), Cổng Hư Không (Malzahar).
Object.assign(ETYPES, {
  v_egg: { ai: 'vadd', proc: 'egg', void: true, mini: true, hp: 220, speed: 0, r: 0.9, h: 1.6, dmg: 0, range: 0, atkCd: 99, color: 0xb04aff, score: 10, runRef: 1, hover: 0 },
  v_eye: { ai: 'vadd', proc: 'eye', void: true, mini: true, hp: 260, speed: 0, r: 1.0, h: 3.4, dmg: 16, range: 0, atkCd: 99, color: 0xe070ff, score: 10, runRef: 1, hover: 0 },
  v_portal: { ai: 'vadd', proc: 'vportal', void: true, mini: true, hp: 340, speed: 0, r: 1.4, h: 4.2, dmg: 0, range: 0, atkCd: 99, color: 0x8a3aff, score: 12, runRef: 1, hover: 0 },
});
Object.assign(ETYPES.v_cho, { vmAt: [0.7, 0.35], vmech: ['hunger', 'hunger'] });
ETYPES.v_cho.skills.eggs = { cd: 20, first: 12, range: 60 };
Object.assign(ETYPES.v_vel, { vmAt: [0.75, 0.5, 0.25], vmech: ['eyes', 'eyes', 'eyes'] }); // 3 lần Phân Tích / Tia Hủy Diệt
Object.assign(ETYPES.v_malz, { vmAt: [0.85, 0.45], vmech: ['portals', 'portals'] });
ETYPES.v_malz.skills.graspKing = { cd: 24, first: 16, range: 60 };
delete ETYPES.v_malz.phaseAt;
// model quái phụ (gọi từ procModel)
const VPROC = {
  egg(def) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 14), new THREE.MeshStandardMaterial({ color: 0x3a1a5a, emissive: 0x9a3aff, emissiveIntensity: 0.5, roughness: 0.35, flatShading: true }));
    shell.scale.set(1, 1.35, 1); shell.position.y = 1.0;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshBasicMaterial({ color: 0xe0a0ff }));
    core.position.y = 1.0;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xb04aff, blending: ADD, transparent: true, depthWrite: false }));
    halo.scale.setScalar(3.2); halo.position.y = 1.0;
    g.add(shell, core, halo);
    g.userData.pulse = shell; g.userData.halo = halo;
    return g;
  },
  eye(def) {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 16), new THREE.MeshStandardMaterial({ color: 0x2a1040, emissive: 0x6a1aaa, emissiveIntensity: 0.6, roughness: 0.3 }));
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff9af0 }));
    iris.position.z = 0.62; iris.scale.z = 0.5;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0x100010 }));
    pupil.position.z = 0.82;
    const eye = new THREE.Group();
    eye.add(ball, iris, pupil);
    eye.position.y = 2.4;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xe070ff, blending: ADD, transparent: true, depthWrite: false }));
    halo.scale.setScalar(4); halo.position.y = 2.4;
    for (let i = 0; i < 4; i++) { // xúc tu
      const t = new THREE.Mesh(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x4a1a6a, emissive: 0x8a2aff, emissiveIntensity: 0.4 }));
      const a = (i / 4) * Math.PI * 2;
      t.scale.set(0.16, 1.4, 0.16); t.rotation.set(Math.PI + Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); t.position.set(Math.sin(a) * 0.4, 2.0, Math.cos(a) * 0.4);
      g.add(t);
    }
    g.add(eye, halo);
    g.userData.eye = eye;
    return g;
  },
  vportal(def) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.22, 10, 40), new THREE.MeshStandardMaterial({ color: 0x1a0a2a, emissive: 0x8a2aff, emissiveIntensity: 1.4, flatShading: true }));
    ring.position.y = 2.3;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ map: TEX.rune, color: 0xa04aff, transparent: true, opacity: 0.8, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
    disc.position.y = 2.3;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.4, 8), new THREE.MeshStandardMaterial({ color: 0x2a1e3a, roughness: 1, flatShading: true }));
    base.position.y = 0.2;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0x8a2aff, blending: ADD, transparent: true, depthWrite: false }));
    halo.scale.setScalar(6); halo.position.y = 2.3;
    g.add(ring, disc, base, halo);
    g.userData.ring = ring; g.userData.disc = disc;
    return g;
  },
};
// mỗi frame cho quái phụ cơ chế (thay AI chung)
function updateVoidAdd(e, dt) {
  e.kupT = 0; e.rootT = 0; e.kb.set(0, 0, 0); e.pos.y = 0;
  const U = e.model.userData, host = !e.ghost, t = gameTime;
  if (e.type === 'v_egg') {
    e.hatchT ??= 10;
    e.hatchT -= dt;
    const k = 1 - Math.max(0, e.hatchT) / 10, f = 2 + k * 10;
    U.pulse.scale.set(1 + 0.08 * k * Math.sin(t * f), 1.35 + 0.1 * k * Math.sin(t * f), 1 + 0.08 * k * Math.sin(t * f));
    U.halo.material.opacity = 0.5 + 0.5 * k;
    if (host && e.hatchT <= 0) { // nở: bọ Hư Không chui ra
      boom(e.pos.clone().setY(1), 2.4, 0xb04aff);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(1.4));
        pushOut(p, 0.8);
        makeEnemy(i < 2 ? 'v_grub' : 'v_mite', p, vLv());
      }
      removeQuiet(e, true);
    }
  } else if (e.type === 'v_eye') {
    U.eye.position.y = 2.4 + Math.sin(t * 2 + (e.nid || 0)) * 0.25;
    const tg = nearestTarget(targetList(), e.pos);
    if (tg.ok) U.eye.rotation.y = lerpAngle(U.eye.rotation.y, Math.atan2(tg.pos.x - e.pos.x, tg.pos.z - e.pos.z), 1 - Math.exp(-6 * dt));
    e.shotT = (e.shotT ?? 1 + Math.random() * 2) - dt;
    if (host && e.shotT <= 0 && tg.ok) { e.shotT = 2.6; enemyAct(e, 'vsk', { s: 'eyeShot', to: [r2(tg.pos.x), r2(tg.pos.z)] }); }
  } else if (e.type === 'v_core') {
    U.gem.rotation.y += dt * 1.5;
    U.gem.position.y = 2.2 + Math.sin(t * 2.5 + (e.nid || 0)) * 0.25;
    U.halo.material.opacity = 0.6 + 0.4 * Math.sin(t * 7);
  } else if (e.type === 'v_portal') {
    U.ring.rotation.z += dt * 0.8; U.disc.rotation.z -= dt * 1.6;
    if (Math.random() < 0.3) emit(e.pos.clone().setY(2.3), { n: 1, color: 0x8a2aff, color2: 0x2affd0, speed: 1.5, life: [0.4, 0.8], size: 0.35 });
    e.spT = (e.spT ?? 2) - dt;
    if (host && e.spT <= 0) {
      e.spT = 3.5;
      if (enemies.filter((o) => !o.dying).length < VCAP) {
        const p = e.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
        pushOut(p, 0.5);
        makeEnemy('v_mite', p, vLv());
      }
    }
  }
}
const vmAdds = (type) => enemies.filter((o) => !o.dying && o.type === type);
// boss bị choáng sau khi người chơi giải cơ chế: đứng yên, nhận thêm 35% sát thương
function vStun(e, T) {
  e.busyT = T; e.vulnT = T + 1.5; e.vStunT = T;
  cancelCast(e);
  playE(e, e.anims.idle, { speed: 0.25, fade: 0.2 });
  banner(`${VNAME[e.type]} CHOÁNG ${Math.round(T)}s — dồn sát thương!`, 2.5);
}
function vmStart(e, k, o) {
  e.vm = { k, t: 0, ...o };
  VM[k].start(e, e.vm);
}
function vmEndHost(e, ok) { if (!e.ghost && e.vm && !e.vm.ending) { e.vm.ending = true; enemyAct(e, 'vsk', { s: 'vmEnd', ok: ok ? 1 : 0 }); } }
const VEL_BEAM_DMG = 5000; // Tia Hủy Diệt của Vel'Koz (trượt cơ chế Mắt Hư Không): sát thương chuẩn lên mỗi tướng
const VM = {
  // Cho'Gath — CƠN ĐÓI: đứng gầm 7s rồi nhảy lên Vua Poro ăn 70% máu vua + hồi 8% máu. Dồn đủ 8% máu Cho'Gath trong 7s để ngắt -> choáng 4.5s
  hunger: {
    T: 7,
    start(e, m) {
      m.hp0 = e.hp; m.need = e.maxHp * 0.08;
      e.busyT = 99; cancelCast(e);
      e.root.rotation.y = Math.atan2(PORO.x - e.pos.x, PORO.z - e.pos.z);
      playE(e, 'Channel', { loop: true, fade: 0.2 });
      const dir = new THREE.Vector3(PORO.x - e.pos.x, 0, PORO.z - e.pos.z), len = dir.length();
      m.tele = warnAt(teleLine(e.pos.clone().setY(0), dir.normalize(), len, 2, 0xff3a6a), this.T);
      banner("CHO'GATH ĐÓI KHÁT — dồn sát thương để ngắt, không thì nó ăn Vua Poro!", 4);
      sfx('vRoar', { pos: e.pos.clone(), vol: 1 });
      bossVo(e, 'choLaugh');
    },
    tick(e, m, dt) {
      if (Math.random() < 0.5) emit(vChest(e).setY(e.def.h * 0.7), { n: 1, color: 0xff3a6a, color2: 0x8a2aff, speed: 3, up: -2, grav: 8, life: [0.3, 0.6], size: 0.4 });
      if (!e.ghost) { if (m.hp0 - e.hp >= m.need) vmEndHost(e, true); else if (m.t >= this.T) vmEndHost(e, false); }
    },
    end(e, m, ok) {
      if (ok) { vStun(e, 4.5); sfx('choWHit', { pos: e.pos.clone(), vol: 1 }); return; }
      // nhảy lên Vua Poro
      const from = e.pos.clone(), to = PORO.pos.clone().add(new THREE.Vector3(from.x - PORO.x, 0, from.z - PORO.z).normalize().multiplyScalar(PORO.r + e.def.r * 0.7));
      e.busyT = 1.6;
      playE(e, 'Spell4', { loop: false, speed: 0.9, fade: 0.1, restart: true });
      sfx('choR', { pos: e.pos.clone(), vol: 1 });
      const D = dobj({ upd: () => {
        const k = Math.min(1, D.t / 0.7);
        if (!e.ghost) { e.pos.lerpVectors(from, to, k); e.pos.y = 5 * k * (1 - k) * 4; }
        if (k < 1) return true;
        e.pos.y = 0;
        groundSlam(to.clone().setY(0.3), 6, 0xff3a6a);
        boom(PORO.pos.clone().setY(2), 3.5, 0xff3a6a);
        sfx('choRHit', { pos: to.clone(), vol: 1 });
        if (horizDist(P.pos, to) < 30) shake(0.6);
        banner("Cho'Gath đã cắn Vua Poro!", 2.5);
        if (!e.ghost) { if (PORO.immT <= 0) poroHurt(PORO.maxHp * 0.7); e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.08); }
        return false;
      } });
    },
    status: (e, m) => `ĐÓI KHÁT ${Math.max(0, Math.ceil(VM.hunger.T - m.t))}s — ngắt: ${Math.min(100, Math.round(((m.hp0 - e.hp) / m.need) * 100))}%`,
  },
  // Vel'Koz — PHÂN TÍCH: bất tử, gọi 3 Mắt Hư Không bắn tướng. Phá hết trong 10s -> choáng 5s; không kịp -> Tia Hủy Diệt (VEL_BEAM_DMG sát thương chuẩn lên mọi tướng, 50% máu vua)
  eyes: {
    T: 10, // giây để phá hết Mắt Hư Không trước khi Tia Hủy Diệt bắn
    start(e, m) {
      e.vShield = true; e.busyT = 99; cancelCast(e);
      shieldFx(e, true, 0xe070ff);
      playE(e, 'Channel', { loop: true, fade: 0.2 });
      banner(`VEL'KOZ PHÂN TÍCH — phá 3 Mắt Hư Không trong ${VM.eyes.T} giây!`, 4);
      bossVo(e, 'velLaugh');
      if (e.ghost) return;
      for (let i = 0; i < 3; i++) {
        const a = e.root.rotation.y + Math.PI + (i - 1) * 1.6, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(13));
        voidClamp(p, 2); pushOut(p, 1.2);
        makeEnemy('v_eye', p, vLv()).owner = e;
      }
    },
    tick(e, m) {
      if (e.ghost) return;
      if (m.t > 1 && !vmAdds('v_eye').length) vmEndHost(e, true);
      else if (m.t >= this.T) vmEndHost(e, false);
    },
    end(e, m, ok) {
      e.vShield = false; shieldFx(e, false);
      if (ok) { vStun(e, 5); return; }
      // Tia Hủy Diệt: cột sáng giáng xuống từng người + vua
      for (const o of vmAdds('v_eye')) if (!e.ghost) removeQuiet(o, true);
      e.busyT = 1.5;
      playE(e, 'Spell4_Base', { loop: false, fade: 0.1, restart: true });
      bossVo(e, 'velVo');
      banner('TIA HỦY DIỆT!', 2.5);
      const hit = (p) => { pillar(p, 0xe070ff, 26, 2.2, 1.0); boom(p.clone().setY(1), 3, 0xe070ff); };
      for (const t of targetList()) if (t.live && inVoid(t.pos)) hit(t.pos.clone());
      hit(PORO.pos.clone());
      sfx('vZap', { vol: 1 }); shake(0.6);
      if (CHAMP && P.state !== 'dead' && inVoid(P.pos)) hurtPlayer(VEL_BEAM_DMG, { trueDmg: true });
      if (!e.ghost && PORO.immT <= 0) poroHurt(PORO.maxHp * 0.5);
    },
    status: (e, m) => `PHÂN TÍCH — phá Mắt Hư Không (còn ${enemies.filter((o) => !o.dying && o.type === 'v_eye').length}) · ${Math.max(0, Math.ceil(VM.eyes.T - m.t))}s`,
  },
  // Malzahar — CỔNG HƯ KHÔNG: bất tử khi còn cổng (cổng liên tục gọi bọ). Phá hết 3 cổng -> choáng 4s. Malzahar vẫn dùng skill trong lúc đó
  portals: {
    start(e, m) {
      e.vShield = true;
      shieldFx(e, true, 0x8a3aff);
      VSK.rise(e);
      banner('MALZAHAR MỞ CỔNG HƯ KHÔNG — phá cả 3 cổng để phá khiên!', 4);
      bossVo(e, 'malLaugh');
      if (e.ghost) return;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random(), p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(14));
        voidClamp(p, 2.5); pushOut(p, 1.6);
        makeEnemy('v_portal', p, vLv()).owner = e;
      }
    },
    tick(e, m) { if (!e.ghost && m.t > 1 && !vmAdds('v_portal').length) vmEndHost(e, true); },
    end(e, m, ok) { e.vShield = false; shieldFx(e, false); if (ok) vStun(e, 4); },
    status: () => `KHIÊN HƯ KHÔNG — phá Cổng Hư Không (còn ${enemies.filter((o) => !o.dying && o.type === 'v_portal').length})`,
  },
};
Object.assign(VSK, {
  vm_hunger: (e, o) => vmStart(e, 'hunger', o),
  vm_eyes: (e, o) => vmStart(e, 'eyes', o),
  vm_portals: (e, o) => vmStart(e, 'portals', o),
  vmEnd(e, o) { const m = e.vm; if (!m) return; e.vm = null; e.vmCd = gameTime + 5; if (m.tele) for (const w of TELE) if (w.fx === m.tele.fx) w.T = 0; VM[m.k].end(e, m, !!o.ok); },
  // Mắt Hư Không bắn tướng
  eyeShot(e, o) {
    const from = e.pos.clone().setY(2.4), to = new THREE.Vector3(o.to[0], 1.1, o.to[1]);
    voidBolt(e, from, to.sub(from).normalize(), { speed: 18, mult: 1, color: 0xff9af0, radius: 0.35 });
    flash(from, 0xff9af0, 0.6);
  },
  // Cho'Gath — Đẻ Trứng: nhổ 3 trứng Hư Không, 10s sau nở thành bọ
  eggs(e, o) {
    startCast(e, 'Spell1', 1.0, { rec: 0.3, hits: [[0.45, () => {
      bossVo(e, 'choVo', 0.5);
      sfx('spit', { pos: e.pos.clone(), vol: 1 });
      o.to.forEach(([x, z]) => {
        const p = new THREE.Vector3(x, 0, z);
        lob(vChest(e).setY(e.def.h * 0.75), p, 1.0, 0xb04aff, 0.8, () => {
          boom(p.clone().setY(0.6), 1.6, 0xb04aff);
          if (!e.ghost) makeEnemy('v_egg', p, vLv()).owner = e;
        }, { h: 7 });
      });
    }]] });
    banner('Trứng Hư Không — phá trước khi nở!', 2.5);
  },
  // Malzahar — Bóp Nghẹt Vua Poro: xích 6s rút máu vua. Đứng chắn trên sợi xích đủ 1.5s (cộng dồn cả đội) để cắt xích
  graspKing(e) {
    e.busyT = 6.4; cancelCast(e);
    playE(e, 'Channel', { loop: true, fade: 0.15 });
    e.root.rotation.y = Math.atan2(PORO.x - e.pos.x, PORO.z - e.pos.z);
    e.gk = { block: 0, acc: 0, send: 0 };
    banner('MALZAHAR BÓP NGHẸT VUA PORO — đứng chắn sợi xích!', 3.5);
    sfx('malR', { pos: e.pos.clone(), vol: 1 });
    const D = dobj({ upd: (dt) => {
      const G = e.gk;
      if (!G || e.dying || D.t > 6.2) { if (G && !e.ghost && !e.dying) enemyAct(e, 'vsk', { s: 'gkEnd', ok: 0 }); return false; }
      const a = e.pos.clone().setY(0), dir = new THREE.Vector3(PORO.x - a.x, 0, PORO.z - a.z), len = dir.length();
      dir.normalize();
      zap(vChest(e), PORO.pos.clone().setY(1.6), 0x8a2aff, { width: 0.5, T: 0.08, branch: false });
      const mine = CHAMP && playerHittable() && P.state !== 'air' && segHit(P.pos, a, dir, len - PORO.r, 1.3);
      if (mine) {
        if (Math.random() < 0.4) emit(P.pos.clone().setY(1.2), { n: 2, color: 0x8a2aff, color2: 0xffffff, speed: 3, life: [0.2, 0.4], size: 0.4 });
        if ((G.acc += dt) >= 0.5) { G.acc = 0; hurtPlayer(Dm(e, 0.12)); }
        if (e.ghost) { if ((G.send += dt) >= 0.25) { netEv({ k: 'vbk', i: e.nid, d: r2(G.send) }); G.send = 0; } } else G.block += dt;
      }
      if (!e.ghost) {
        if (!mine && gameTime - (G.rb || -9) > 0.4 && PORO.immT <= 0) poroHurt(PORO.maxHp * 0.03 * dt);
        if (G.block >= 1.5) enemyAct(e, 'vsk', { s: 'gkEnd', ok: 1 });
      }
      return true;
    } });
  },
  gkEnd(e, o) {
    if (!e.gk) return;
    e.gk = null;
    if (o.ok) { boom(PORO.pos.clone().setY(1.6), 2.5, 0xbfe8ff); banner('Đã cắt xích Bóp Nghẹt!', 2); vStun(e, 2.5); }
    else e.busyT = 0.3;
  },
});
Object.assign(VPLAN, {
  eggs: (e) => ({ to: [0, 1, 2].map((i) => { const a = Math.random() * 6.28, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(7 + Math.random() * 7)); voidClamp(p, 2); return rnd2(p); }) }),
  graspKing: (e) => (PORO.alive && !e.vm && PORO.immT <= 0 ? {} : false),
});
// HUD: dòng trạng thái cơ chế của boss
function vmStatus(e) {
  if (e.vm) return VM[e.vm.k].status(e, e.vm);
  if (e.gk) return `BÓP NGHẸT VUA PORO — đứng chắn sợi xích: ${Math.min(100, Math.round((e.gk.block / 1.5) * 100))}%`;
  if (e.vStunT > 0) return `CHOÁNG ${Math.ceil(e.vStunT)}s — nhận thêm 35% sát thương`;
  return '';
}

// ---------- đợt quái (chủ phòng) ----------
function setVPh(ph) {
  if (VOID.ph === ph) return;
  VOID.ph = ph;
  if (ph === 'outro') { VOID.t = VC_SLIDES.outro.T; outroStart(); }
  if (ph === 'escort') escortStart();
  if (ph === 'won') voidWin();
  netSendVoid();
}
function riftPos(i, spread = 3) {
  const rf = VRIFTS[i], pos = new THREE.Vector3(rf.x + (Math.random() - 0.5) * spread, 0, rf.z + (Math.random() - 0.5) * spread);
  pos.x += (VOID_C.x - rf.x) * 0.06; pos.z += (VOID_C.z - rf.z) * 0.06; // nhích vào trong sân
  voidClamp(pos, 1.2);
  return pos;
}
function startVoidWave() {
  const n = ++VOID.n;
  VOID.ph = 'wave'; VOID.waveT = 0; VOID.spawnT = 0;
  const q = [], eliteP = Math.min(0.3, 0.06 + 0.025 * n);
  const add = (t, c) => { for (let i = 0; i < c; i++) q.push([t, !ETYPES[t].hunter && Math.random() < eliteP ? 'elite' : null]); };
  // sinh vật Hư Không
  add('v_mite', 5 + 2 * n); add('v_grub', 1 + n); add('v_spawn', 1 + (n >> 1)); add('v_crab', n >= 2 ? 1 + (n >> 2) : 0);
  // quái rừng bị Malzahar thao túng
  add('wolfling', 2 + n); add('raptorling', 1 + (n >> 1)); add('raptor', 1 + (n >> 1)); add('krugling', n >> 1);
  add('wolf', n >= 2 ? (n + 1) >> 1 : 0); add('krug', n >= 3 ? (n - 1) >> 1 : 0);
  // sát thủ Hư Không: quấy tướng
  add('v_khazix', n >= 2 ? 1 + Math.floor(n / 4) : 0); add('v_reksai', n >= 3 ? Math.floor((n - 1) / 3) : 0);
  q.sort(() => Math.random() - 0.5);
  if (NET.on && coopCount() > 1) {
    const base = q.slice();
    for (let i = 0; i < Math.round(base.length * (coopCount() - 1)); i++) q.splice(Math.floor(Math.random() * q.length), 0, [...base[i % base.length]]);
  }
  // đợt chẵn không có boss: thêm Bùa Đỏ / Bùa Xanh bị thao túng
  if (!VBOSS_AT[n] && n % 2 === 0) q.splice(q.length >> 1, 0, [n % 4 ? 'red' : 'blue', null]);
  VOID.queue = q;
  VOID.boss = VBOSS_AT[n] || null;
  VOID.bossT = VOID.boss ? 7 : -1;
  // Triều Hư Không: từ đợt 2, ngẫu nhiên (đợt boss ít hơn)
  VOID.swarmAt = n >= 2 && Math.random() < (VOID.boss ? 0.35 : 0.55) ? 10 + Math.random() * 16 : -1;
  const txt = VOID.boss ? `Đợt ${n}/${VN} — ${VNAME[VOID.boss]} đang tới!` : `Hư Không · Đợt ${n}/${VN}`;
  banner(txt, VOID.boss ? 3.5 : 2.2);
  netEv({ k: 'vw', n, txt, T: VOID.boss ? 3.5 : 2.2 });
  netSendVoid();
}
function voidSpawn(type, rank, pos) {
  const e = makeEnemy(type, pos, vLv(), rank);
  e.root.rotation.y = Math.atan2(PORO.x - pos.x, PORO.z - pos.z);
  return e;
}
function spawnVoidBoss(type) {
  const pos = new THREE.Vector3(VOID_C.x, 0, VOID_C.z - 30);
  makeEnemy(type, pos, vLv(), null, { maxHp: VBOSS_HP[type] * (1 + 0.8 * (coopN() - 1)) });
}
function voidSwarm(ri = Math.floor(Math.random() * VRIFTS.length)) {
  const rf = VRIFTS[ri], n = Math.max(2, VOID.n);
  const txt = `TRIỀU HƯ KHÔNG từ phía ${rf.n}!`;
  banner(txt, 3);
  netEv({ k: 'vw', txt, T: 3, sw: ri });
  swarmFx(ri);
  VOID.swarmPend = true; // chưa ra quái: chưa tính xong đợt
  after(2.5, () => {
    VOID.swarmPend = false;
    if (!vActive()) return;
    const B = [];
    for (let i = 0; i < 22 + 3 * n; i++) B.push('v_mite');
    for (let i = 0; i < 2 + (n >> 2); i++) B.push('v_khazix');
    for (let i = 0; i < 1 + (n >> 2); i++) B.push('v_reksai');
    for (let i = 0; i < 2 + (n >> 1); i++) B.push('v_crab', 'v_grub');
    B.sort(() => Math.random() - 0.5);
    VOID.burst = B; VOID.burstRift = ri; VOID.burstT = 0;
  });
}
// cảnh báo khe nứt sắp tràn (mọi máy)
function swarmFx(ri) {
  const rf = VRIFTS[ri];
  if (!rf) return;
  const p = new THREE.Vector3(rf.x, 0, rf.z);
  pillar(p, 0xb04aff, 18, 3, 2.6);
  shockwave(p, 14, 0xb04aff, 1.0);
  sfx('dPortal', { pos: p.clone(), vol: 1 });
  rf.surgeT = 6;
}
const VCAP = 70; // giới hạn quái sống cùng lúc (hiệu năng)
function voidHost(dt) {
  if (VOID.ph === 'intro') { if ((VOID.t -= dt) <= 0) { VOID.ph = 'rest'; VOID.restT = 8; netSendVoid(); } return; }
  if (VOID.ph === 'outro') { if ((VOID.t -= dt) <= 0) setVPh('escort'); return; }
  if (!vActive() || !PORO.alive) return;
  poroThink(dt);
  if (PORO.hp < PORO.maxHp && gameTime - PORO.hurtT > 5) PORO.hp = Math.min(PORO.maxHp, PORO.hp + PORO.maxHp * 0.004 * dt);
  const mx = poroMax();
  if (mx !== PORO.maxHp) { PORO.hp = PORO.maxHp ? (PORO.hp / PORO.maxHp) * mx : mx; PORO.maxHp = mx; } // giữ % máu khi sang đợt
  let alive = 0;
  for (const e of enemies) if (!e.dying) alive++;
  // khe nứt đang tràn
  if (VOID.burst.length && (VOID.burstT -= dt) <= 0 && alive < VCAP + 40) { VOID.burstT = 0.07; voidSpawn(VOID.burst.pop(), null, riftPos(VOID.burstRift, 5)); }
  if (VOID.ph === 'rest') {
    if ((VOID.restT -= dt) <= 0) startVoidWave();
    return;
  }
  if (VOID.ph === 'escort') return escortTick(dt, alive);
  VOID.waveT += dt;
  if (VOID.queue.length && alive < VCAP && (VOID.spawnT -= dt) <= 0) {
    VOID.spawnT = Math.max(0.18, 0.42 - 0.02 * VOID.n);
    VOID.riftN = (VOID.riftN + 1 + Math.floor(Math.random() * 2)) % VRIFTS.length;
    const [t, rank] = VOID.queue.pop();
    voidSpawn(t, rank, riftPos(VOID.riftN));
  }
  if (VOID.bossT > 0 && (VOID.bossT -= dt) <= 0) spawnVoidBoss(VOID.boss);
  if (VOID.swarmAt > 0 && VOID.waveT >= VOID.swarmAt) { VOID.swarmAt = -1; voidSwarm(); }
  if (!VOID.queue.length && !VOID.burst.length && !VOID.swarmPend && VOID.swarmAt < 0 && VOID.bossT <= 0 && !enemies.some((e) => !e.dying)) {
    if (VOID.n >= VN) return; // đợt cuối: chờ hạ Malzahar (onVoidBossDeath)
    VOID.ph = 'rest'; VOID.restT = 15;
    const g = GOLD.wave(vLv());
    addGold(g, true);
    banner(`Xong đợt ${VOID.n}/${VN}! Đợt kế sau 15s`, 3);
    netEv({ k: 'vw', n: VOID.n, end: 1, txt: `Xong đợt ${VOID.n}/${VN}! Đợt kế sau 15s` });
    netSendVoid();
  }
}
// ---------- hộ tống ----------
function escortStart() {
  const G = VFX.gate;
  G.g.visible = true;
  banner('Hộ tống Vua Poro tới Cổng Hư Không!', 4);
  pillar(VG_POS, 0x9a4aff, 22, 3, 2.4);
  shockwave(VG_POS, 20, 0x3affc8, 1.0);
  sfx('dPortal', { pos: VG_POS.clone(), vol: 1 });
  VOID.escSwarm = false;
}
function escortTick(dt, alive) {
  // poro đi thẳng tới cổng; bị quái áp sát thì chậm lại
  const blocked = enemies.some((e) => !e.dying && horizDist(e.pos, PORO) < PORO.r + e.def.r + 1.2);
  const dx = VG_POS.x - PORO.pos.x, dz = VG_POS.z - PORO.pos.z, d = Math.hypot(dx, dz);
  const spd = blocked ? 0.5 : 1.9;
  if (PORO.busyT <= 0 && d > 0.1) {
    PORO.pos.x += (dx / d) * Math.min(d, spd * dt); PORO.pos.z += (dz / d) * Math.min(d, spd * dt);
    PORO.tyaw = Math.atan2(dx, dz);
    PORO.moving = true;
  } else PORO.moving = false;
  if (d < 3) { PORO.moving = false; return setVPh('won'); }
  const prog = 1 - d / (V_CAMP.z - VG_POS.z);
  if (!VOID.escSwarm && prog > 0.45) { VOID.escSwarm = true; voidSwarm(Math.random() < 0.5 ? 0 : 1); }
  if (alive < 45 && (VOID.spawnT -= dt) <= 0) {
    VOID.spawnT = 0.6;
    const t = pick(['v_mite', 'v_mite', 'v_mite', 'v_grub', 'v_grub', 'v_spawn', 'v_crab', 'v_khazix', 'v_reksai', 'wolf', 'raptor', 'krug']);
    voidSpawn(t, Math.random() < 0.2 ? 'elite' : null, riftPos(Math.floor(Math.random() * VRIFTS.length)));
  }
}

// ---------- vào màn / cảnh phim ----------
// hạ Rồng Ngàn Tuổi (mọi máy): chưa thắng — chủ phòng mở màn Hư Không sau vài giây
function elderSlain() {
  if (DS.elderDone) return;
  DS.elderDone = true;
  banner('Đã hạ Rồng Ngàn Tuổi!', 4);
  loadVoid();
  after(3.5, () => toast('Long Giới rung chuyển… có thứ gì đó đang gọi', '#c9a0ff'));
  if (baseAuth()) after(6.5, startVoid);
}
async function startVoid(cine = true) {
  if (VOID.on) return;
  VOID.on = true; VOID.ph = 'load';
  await loadVoid();
  if (!VOID.loaded) { VOID.on = false; VOID.ph = 'off'; return; }
  enterVoid(cine);
  VOID.ph = cine ? 'intro' : 'rest';
  VOID.t = VC_SLIDES.intro.T; VOID.restT = 8;
  PORO.maxHp = PORO.hp = poroMax();
  netSendVoid();
}
// mọi máy: dựng map, Vua Poro, đưa tướng tới bệ hồi sinh Hư Không
function enterVoid(cine) {
  buildVoid();
  buildPoro();
  VOID.on = true;
  PORO.on = true;
  if (DS.st) for (const e of enemies) if (!e.dying && !inVoid(e.pos)) removeQuiet(e); // dọn quái sót ở Long Giới
  if (CHAMP) {
    if (P.state === 'dead') respawn(true);
    boom(P.pos.clone().setY(1.2), 2.2, 0xb070ff);
    if (NET.on) placeAtSpawn(); else P.pos.copy(V_PAD);
    P.pos.y = 0;
    P.hp = CFG.player.hp;
    cam.yaw = 0;
    P.invT = Math.max(P.invT, cine ? VC_SLIDES.intro.T + 1 : 2);
    boom(P.pos.clone().setY(1.2), 2.6, 0xc89aff);
    pillar(P.pos, 0xc89aff, 8, 1.2, 0.8);
    sfx('dPortal', { vol: 0.6 });
  }
  if (cine && CHAMP) startVoidCine('intro');
  else if (!VOID.seen) { VOID.seen = true; banner('HƯ KHÔNG', 3); }
}
const VC = { on: false, t: 0, T: 0, kind: '', el: null, si: -1, cp: new THREE.Vector3(), cl: new THREE.Vector3(), init: false };
const VC_SLIDES = {
  intro: { T: 21, s: [
    [0.6, 'HƯ KHÔNG', 'Rồng Ngàn Tuổi đã ngã xuống… nhưng Long Giới rung chuyển, kéo cả đội tới một vùng đất lạ'],
    [5.6, 'VUA PORO', '"Lũ quái rừng không tự nổi điên đâu — Hư Không đã xâm lấn thung lũng của chúng ta!"'],
    [10.6, 'MALZAHAR', 'Nhà Tiên Tri Hư Không gieo lời thì thầm vào tâm trí quái rừng, điều khiển chúng cùng lũ sinh vật Hư Không'],
    [15.6, 'BẢO VỆ VUA PORO', 'Chống lại cả quái rừng bị thao túng lẫn Hư Không · F: Bánh Quy Poro hồi máu cho vua'],
  ] },
  outro: { T: 15, s: [
    [0.6, 'MALZAHAR ĐÃ GỤC', 'Quái rừng thoát khỏi lời thì thầm… nhưng khe nứt Hư Không vẫn còn mở'],
    [5.4, 'VUA PORO', '"Ta sẽ mở cổng, tiến vào Hư Không và phong ấn nó tận gốc!"'],
    [10.2, 'HỘ TỐNG VUA PORO', 'Bảo vệ Vua Poro tới Cổng Hư Không'],
  ] },
  win: { T: 6.5, s: [[0.6, 'ĐÃ PHONG ẤN HƯ KHÔNG', 'Vua Poro tiến vào cổng — thung lũng đã bình yên']] },
};
function startVoidCine(kind) {
  if (VC.on) endVoidCine();
  Object.assign(VC, { on: true, t: 0, T: VC_SLIDES[kind].T, kind, si: -1, init: false });
  mouseDown = false;
  P.invT = Math.max(P.invT, VC.T + 1);
  if (P.recalling) endLock(true);
  const el = (VC.el = document.createElement('div'));
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40';
  el.innerHTML = '<div style="position:absolute;left:0;right:0;top:0;height:0;background:#000;transition:height .8s" class="cb"></div>'
    + '<div style="position:absolute;left:0;right:0;bottom:0;height:0;background:#000;transition:height .8s" class="cb"></div>'
    + '<div class="vcap" style="position:absolute;left:8%;right:8%;bottom:3.5%;text-align:center;opacity:0;transition:opacity .6s;text-shadow:0 2px 8px #000">'
    + '<div class="vt" style="font-size:40px;font-weight:800;letter-spacing:4px;color:#d8b8ff"></div>'
    + '<div class="vs" style="font-size:19px;color:#ffe0b0;margin-top:6px"></div></div>'
    + '<div style="position:absolute;right:16px;top:13%;font-size:13px;opacity:.6">Space: bỏ qua</div>';
  document.body.appendChild(el);
  $('hud').style.visibility = 'hidden'; // ẩn HUD trong lúc chiếu
  requestAnimationFrame(() => el.querySelectorAll('.cb').forEach((b) => (b.style.height = '11%')));
}
function endVoidCine() {
  VC.on = false;
  $('hud').style.visibility = '';
  VC.el?.remove(); VC.el = null;
  if (VC.kind === 'win' && baseAuth()) startAbyss(); // phong ấn xong -> bị hút vào Lòng Hư Không
  if (VC.kind === 'end') showAbyWin();
}
function skipVoidCine() { if (VC.on && VC.t < VC.T - 1.2) VC.t = VC.T - 1.2; }
function updateVoidCine(dt) {
  const t = (VC.t += dt), S = VC_SLIDES[VC.kind].s;
  mouseDown = false;
  let si = -1;
  S.forEach((s, i) => { if (t >= s[0]) si = i; });
  const cap = VC.el?.querySelector('.vcap');
  if (cap) {
    const nxt = S[si + 1]?.[0] ?? VC.T - 1.2;
    if (si !== VC.si && si >= 0) { VC.si = si; cap.querySelector('.vt').textContent = S[si][1]; cap.querySelector('.vs').textContent = S[si][2]; }
    cap.style.opacity = si >= 0 && t < nxt - 0.5 ? 1 : 0;
  }
  if (t > VC.T - 1.2) VC.el?.querySelectorAll('.cb').forEach((b) => (b.style.height = '0'));
  if (t >= VC.T) endVoidCine();
}
// gọi cuối updateCamera: cảnh quay theo từng đoạn, trộn với camera thường ở đầu / cuối
function voidCineCamera(look) {
  const t = VC.t, T = VC.T, sm = THREE.MathUtils.smootherstep, k = VC.kind;
  const w = sm(t, 0, 1.2) * (1 - sm(t, T - 1.2, T));
  const fp = new THREE.Vector3(), cp = new THREE.Vector3();
  let a, r, h;
  const ab = abyCineShot(k, t); // cảnh phim Lòng Hư Không
  if (ab) { fp.copy(ab[0]); [, a, r, h] = ab; } else if (k === 'intro' && t > 10.2 && t < 15.4) { // nhìn về phía khe nứt phía bắc
    fp.set(VOID_C.x, 3, VOID_C.z - 26); a = (t - 10.2) * 0.06 - 0.15; r = 24; h = 11;
  } else if ((k === 'outro' && t > 9.8) || k === 'win') { // cổng Hư Không
    fp.copy(VG_POS).setY(3); a = 0.4 + t * 0.07; r = 16; h = 6;
  } else { // quanh Vua Poro
    fp.copy(PORO.pos).setY(2.2); a = Math.PI * 0.85 + t * 0.12; r = 11; h = 4.2;
  }
  cp.set(fp.x + Math.sin(a) * r, h, fp.z + Math.cos(a) * r);
  if (!VC.init) { VC.init = true; VC.cp.copy(cp); VC.cl.copy(fp); }
  const f = 1 - Math.exp(-2.2 * Math.min(0.05, 1 / 60));
  VC.cp.lerp(cp, f); VC.cl.lerp(fp, f);
  camera.position.lerp(VC.cp, w);
  camera.lookAt(look.clone().lerp(VC.cl, w));
}
function outroStart() {
  // lời thì thầm của Malzahar tan: quái còn lại tan biến (vẫn có thưởng)
  if (baseAuth()) for (const e of enemies) if (!e.dying) killEnemy(e, false);
  if (CHAMP) startVoidCine('outro');
  after(9.5, () => { const G = VFX.gate; if (G) { G.g.visible = true; pillar(VG_POS, 0x9a4aff, 22, 3, 2.4); boom(VG_POS.clone().setY(3), 4, 0x9a4aff); } });
}
function voidWin() {
  if (VOID.end) return;
  VOID.end = true;
  VOID.ph = 'won';
  VOID.queue = []; VOID.burst = []; VOID.swarmAt = -1; // Triều Hư Không dở dang lúc vào cổng: bỏ (không thì đếm "quái còn" ảo)
  PORO.moving = false;
  poroPlay('Jump', { loop: false, T: 1.2 });
  after(0.6, () => { boom(VG_POS.clone().setY(3), 5, 0x3affc8); pillar(VG_POS, 0x3affc8, 24, 3.5, 2.6); if (PORO.root) PORO.root.visible = false; PORO.bar.visible = PORO.label.visible = false; sfx('dPortal', { vol: 1 }); });
  banner('VUA PORO ĐÃ VÀO CỔNG!', 4);
  if (CHAMP) after(1.2, () => startVoidCine('win'));
  else if (baseAuth()) after(9, startAbyss); // không có tướng: vẫn sang Lòng Hư Không
}
let voidEndEl = null;
function voidOverlay(win, sub = '') {
  if (voidEndEl) return;
  LOSE.frozen = true;
  if (MODAL === 'shop') toggleShop(false);
  $('augPick').classList.add('hidden'); MODAL = null;
  document.exitPointerLock();
  mouseDown = false;
  const canRestart = !NET.on || isHost();
  voidEndEl = document.createElement('div');
  voidEndEl.className = 'overlay';
  voidEndEl.style.cssText = `background:${win ? '#0c0a24d9' : '#1a0610d9'};z-index:50`;
  voidEndEl.innerHTML = `<h1 style="color:${win ? '#9ae8ff' : '#ff6a6a'}">${win ? 'CHIẾN THẮNG' : 'THẤT BẠI'}</h1>
    <div style="font-size:18px">${win ? sub || 'Đã phong ấn Hư Không cùng Vua Poro' : `Vua Poro đã gục ở đợt <b style="color:#ffd166">${VOID.n}/${VN}</b>`} · Hạ gục <b style="color:#ffd166">${kills}</b> · Điểm <b style="color:#ffd166">${score}</b>${DS.soul ? ` · ${SOULS[DS.soul].n}` : ''}</div>
    ${canRestart ? '<div class="big" id="voidRestart">Chơi lại</div>' : '<div style="opacity:.8">Chờ chủ phòng bấm Chơi lại…</div>'}`;
  document.body.appendChild(voidEndEl);
  if (canRestart) $('voidRestart').onclick = restartGame;
}
const showVoidWin = () => voidOverlay(true);
const showVoidLose = () => voidOverlay(false);

// ---------- mạng ----------
function netSendVoid() {
  VOID.sendAcc = 0;
  if (!NET.on || !isHost() || !VOID.on || VOID.ph === 'load') return;
  netEv({ k: 'vd', ph: VOID.ph, n: VOID.n, hp: Math.ceil(PORO.hp), mx: PORO.maxHp, x: r2(PORO.pos.x), z: r2(PORO.pos.z), y: r2(PORO.tyaw), rt: r2(VOID.restT), im: PORO.immT > 0 ? 1 : 0, al: PORO.alive ? 1 : 0, vt: r2(VOID.t) }); // không dùng khoá t (netEv đặt t: 'ev')
}
// khách: trạng thái Hư Không từ chủ phòng
async function voidSync(m) {
  VOID.lastSync = m;
  if (!VOID.on) {
    VOID.on = true; VOID.ph = 'load';
    await loadVoid();
    if (!VOID.loaded) { VOID.on = false; VOID.ph = 'off'; return; }
    m = VOID.lastSync; // trạng thái mới nhất nhận trong lúc tải
    enterVoid(m.ph === 'intro' && m.vt > 3);
    VOID.ph = m.ph === 'intro' ? 'intro' : 'rest';
  } else if (VOID.ph === 'load') return; // đang tải model
  const prev = VOID.ph;
  VOID.n = m.n; VOID.restT = m.rt; VOID.t = m.vt;
  PORO.hp = m.hp; PORO.maxHp = m.mx;
  PORO.tx = m.x; PORO.tz = m.z; PORO.tyaw = m.y;
  if (m.im && !(PORO.immT > 0)) PORO.immT = 1; else if (!m.im) PORO.immT = 0;
  if (m.ph !== prev) {
    VOID.ph = m.ph;
    if (m.ph === 'outro') outroStart();
    if (m.ph === 'escort') { if (prev !== 'outro') outroStart(); escortStart(); }
    if (m.ph === 'won') voidWin();
  }
  if (!m.al && PORO.alive) poroDie();
}
function voidNetEvent(m) {
  switch (m.k) {
    case 'vd': if (!isHost()) voidSync(m); break;
    case 'vps': if (!isHost() && VOID.on && PORO.root && PSK[m.s]) PSK[m.s](m); break;
    case 'vck': if (VOID.on && PORO.root) { cookieFx(m); if (isHost()) cookieHeal(); } break;
    default: abyNetEvent(m); break; // Lòng Hư Không ('vad', 'vak', 'vab', 'vac', 'var', 'vap')
    case 'vbk': { const e = isHost() && ENID.map.get(m.i); if (e?.gk) { e.gk.block += m.d; e.gk.rb = gameTime; } break; } // khách chắn xích Bóp Nghẹt
    case 'vw':
      if (isHost()) break;
      if (m.sw != null) swarmFx(m.sw);
      if (m.end) addGold(GOLD.wave(vLv(m.n)), true);
      if (m.txt) banner(m.txt, m.T || 3);
      break;
  }
}

// ---------- mỗi frame (mọi máy) ----------
function updateVoid(dt) {
  if (!VOID.on) return;
  if (VC.on) updateVoidCine(dt);
  const t = gameTime;
  if (!ABY.on) for (const rf of VRIFTS) {
    const p = rf.fx;
    if (!p) continue;
    p.u.t.value += dt * (rf.surgeT > 0 ? 2.5 : 1);
    p.ring.rotation.z += dt * 0.6;
    rf.surgeT = (rf.surgeT || 0) - dt;
    const sg = rf.surgeT > 0;
    p.g.scale.setScalar(1.25 * (sg ? 1.35 + 0.1 * Math.sin(t * 12) : 1));
    rf.crack.material.opacity = sg ? 0.9 : 0.45 + 0.1 * Math.sin(t * 2 + rf.x);
    if (Math.random() < (sg ? 1 : 0.25)) emit(new THREE.Vector3(rf.x + (Math.random() - 0.5) * 4, 0.3, rf.z + (Math.random() - 0.5) * 4), { n: sg ? 3 : 1, color: 0x9a3aff, color2: 0x2affd0, speed: 1, up: sg ? 6 : 3, life: [0.5, 1], size: 0.4 });
  }
  const G = VFX.gate;
  if (G?.g.visible && !ABY.on) {
    G.open = Math.min(1, G.open + dt * 0.8);
    G.u.t.value += dt; G.ring.rotation.z += dt * 0.5;
    G.g.scale.setScalar(Math.max(0.001, G.open * G.scale));
    if (Math.random() < 0.7) { const a = Math.random() * 6.28; emit(VG_POS.clone().add(new THREE.Vector3(Math.cos(a) * 4, 4.9 + Math.sin(a) * 4, 0)), { n: 1, color: 0x9a4aff, color2: 0x3affc8, speed: 1, life: [0.4, 0.8], size: 0.4 }); }
  }
  if (VFX.pad) VFX.pad.material.opacity = 0.55 + Math.sin(t * 2) * 0.15;
  if (VFX.snow) VFX.snow.material.opacity = 0.35 + Math.sin(t * 1.5) * 0.12;
  if (!ABY.on) updatePoro(dt); // Lòng Hư Không: Vua Poro ở ngoài ấn
  for (const e of enemies) {
    if (!e.def.vb || e.dying) continue;
    e.vImmT = (e.vImmT || 0) - dt; e.vulnT = (e.vulnT || 0) - dt; e.vStunT = (e.vStunT || 0) - dt;
    if (e.vm) { e.vm.t += dt; VM[e.vm.k].tick(e, e.vm, dt); }
    if (e.vStunT > 0 && Math.random() < dt * 10) emit(e.pos.clone().setY(e.def.h + 0.6), { type: 'star', n: 1, color: 0xffe080, speed: 1.5, life: [0.3, 0.6], size: 0.5, spread: 1.4 });
  }
  if (baseAuth() && VOID.loaded) voidHost(dt);
  if (!CHAMP || P.state === 'dead') return;
  // bệ hồi sinh: hồi máu nhanh
  if (!ABY.on && horizDist(P.pos, V_PAD) < 4.4 && P.hp < CFG.player.hp) healP(CFG.player.hp * BASE.fountainHeal * dt);
  // không đi xuyên boss
  for (const e of enemies) {
    if (e.dying || !e.def.vb) continue;
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz), mn = e.def.r * 0.85 + CFG.player.radius;
    if (d < mn && d > 1e-3) { P.pos.x = e.pos.x + (dx / d) * mn; P.pos.z = e.pos.z + (dz / d) * mn; }
  }
  // Ảo Ảnh Ác Độc của Malzahar
  const C = VOID.curse;
  if (C && (C.t -= dt) > 0) {
    if (Math.random() < 0.5) emit(P.pos.clone().setY(1 + Math.random()), { n: 1, color: 0x8a4aff, color2: 0x2a0a4a, speed: 1, up: 1.5, life: [0.3, 0.6], size: 0.35 });
    if ((C.acc += dt) >= 0.5) { C.acc = 0; hurtPlayer(C.dmg); }
  } else VOID.curse = null;
  if (NET.on && isHost() && (VOID.sendAcc += dt) > 0.2) netSendVoid();
}

// ---------- HUD Hư Không ----------
let voidHud = null, voidAcc = 0;
function updateVoidHud(dt) {
  if ((voidAcc += dt) < 0.1) return;
  voidAcc = 0;
  const show = VOID.on && CHAMP && inVoid(P.pos) && !VC.on && VOID.ph !== 'load';
  if (!voidHud) {
    if (!show) return;
    voidHud = document.createElement('div');
    voidHud.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);width:460px;text-align:center;font-size:13px;text-shadow:0 1px 3px #000;pointer-events:none';
    $('hud').appendChild(voidHud);
  }
  if (!show) { voidHud.innerHTML = ''; return; }
  const k = Math.max(0, PORO.hp / (PORO.maxHp || 1)) * 100;
  const ph = VOID.ph;
  let st = '';
  if (!PORO.alive) st = 'Vua Poro đã gục';
  else if (ph === 'rest') st = `Đợt ${VOID.n + 1}/${VN} sau ${Math.max(0, Math.ceil(VOID.restT))}s`;
  else if (ph === 'wave') st = `Đợt ${VOID.n}/${VN}${VBOSS_AT[VOID.n] ? ' — boss: ' + VNAME[VBOSS_AT[VOID.n]] : ''}`;
  else if (ph === 'escort') st = `Hộ tống Vua Poro: còn ${Math.max(0, Math.round(horizDist(PORO, VG_POS) - 3))}m tới cổng`;
  else if (ph === 'won') st = 'Vua Poro đã vào cổng!';
  const warn = PORO.alive && gameTime - PORO.hurtT < 1.2 && Math.sin(gameTime * 8) > -0.4 ? '<span style="color:#ff6a6a"> · đang bị tấn công!</span>' : '';
  let html = `<div style="display:flex;justify-content:space-between;font-weight:700"><span style="color:#bfe8ff">VUA PORO${PORO.immT > 0 ? ' ❄' : ''}</span><span>${Math.ceil(Math.max(0, PORO.hp)).toLocaleString()} / ${Math.round(PORO.maxHp).toLocaleString()}</span></div>`
    + `<div style="height:13px;background:#000a;border:1px solid #fff5;border-radius:3px;overflow:hidden"><div style="height:100%;width:${k.toFixed(1)}%;background:linear-gradient(#bff4ff,#3a9ad8)"></div></div>`
    + `<div style="color:#e0c8ff;font-weight:700;margin-top:2px">${st}${warn}</div>`;
  const boss = enemies.find((e) => e.def.vb && !e.dying);
  if (boss) {
    const b = Math.max(0, boss.hp / boss.maxHp) * 100;
    html += `<div style="display:flex;justify-content:space-between;font-weight:700;margin-top:6px"><span style="color:#c9a0ff">${VNAME[boss.type]}</span><span>${Math.ceil(Math.max(0, boss.hp)).toLocaleString()}</span></div>`
      + `<div style="height:11px;background:#000a;border:1px solid #fff4;border-radius:3px;overflow:hidden"><div style="height:100%;width:${b.toFixed(1)}%;background:linear-gradient(#c080ff,#5a1a9a);${boss.vImmT > 0 || boss.vShield ? 'filter:grayscale(.7) brightness(1.4)' : ''}"></div></div>`;
    const ms = vmStatus(boss);
    if (ms) html += `<div style="color:#ffb0f0;font-weight:700;margin-top:2px">${ms}</div>`;
  }
  if (vActive() && PORO.alive) html += `<div style="margin-top:4px;color:${PR.gold >= cookieCost() ? '#ffd166' : '#aaa'}">F: Bánh Quy Poro (+18% máu vua) — ${cookieCost()} vàng</div>`;
  if (voidHud.innerHTML !== html) voidHud.innerHTML = html;
}

// =====================================================================
//  LÒNG HƯ KHÔNG — màn sau khi Vua Poro phong ấn cổng: Malzahar (sắp tan) xích cả đội kéo vào Hư Không
//  · Vào: voidWin -> cảnh phim 'win' (phong ấn + bị hút) -> chủ phòng startAbyss -> cảnh phim 'fall'.
//  · Bản đồ: 5 đảo trôi AISL (+z rất xa, quanh ABY_C) nối bằng cầu năng lượng ABR. Đi lại = abyClamp (đảo tròn + dải cầu đang bật).
//    Đất biến mất dưới chân (cầu tắt / đảo sụp) = rơi (abyFall): mất máu, tăng Ăn Mòn, kéo về đảo gần nhất.
//  · Ăn Mòn (ABY.cor 0–100, riêng từng máy): tăng dần + khi trúng đòn, giảm trong vòng sáng Đèn Băng (ALAMP).
//    ≥ 50: +20% sát thương (modDmg) nhưng mất máu dần · 100: Bùng Hư Không (choáng + mất máu). F: Bánh Quy Băng (cả đội −35).
//  · Nhịp ABY.ph: fall -> lamp (thắp Đèn Băng Lớn) -> queen (Rek'Sai Nữ Hoàng v_rq) -> rifts (đóng 3 khe nứt đúng thứ tự)
//    -> ascend (tới Ngai) -> throne (cảnh phim: Bel'Veth nuốt Malzahar, Kai'Sa tới) -> boss (Bel'Veth v_bel + Kai'Sa KAI)
//    -> flee (cảnh phim) -> escape (đảo sụp dần phía sau, chạy về cổng Vua Poro mở ở Bờ Vực) -> won.
//  · Mạng: chủ phòng chạy đợt / Kai'Sa / cơ chế, gửi 'vad' (trạng thái 5 lần/giây) + 'vak' (skill Kai'Sa).
//    Khách gửi 'var' (đứng đóng khe nứt), 'vap' (đứng trên Bệ Ấn); ai cũng gửi 'vac' (bánh quy).
// =====================================================================