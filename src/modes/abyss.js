const ABY_C = new THREE.Vector3(0, 0, 1500);
const inAbyss = (p) => p.z > ABY_Z;
const ABY_PAL = { sky: { top: 0x020008, mid: 0x14062c, horizon: 0x4a1270 }, fog: [60, 290], fogColor: 0x0e0520, hemi: [0xbca4ff, 0x1a0a2c, 1.0], sun: [0xd8c8ff, 1.9] };
// đảo trôi: id = thứ tự trên đường đi (cầu ABR[i] nối đảo i với i + 1). Hang Nữ Hoàng + Ngai rộng gấp đôi (đấu trường boss)
const AISL = [[0, 120, 12, 'Bờ Vực'], [0, 78, 18, 'Đảo Đèn Băng'], [-50, 22, 34, 'Hang Nữ Hoàng'], [36, -20, 18, 'Đảo Khe Nứt'], [0, -100, 50, 'Ngai Hư Không']]
  .map(([x, z, r, n], id) => ({ id, x: ABY_C.x + x, z: ABY_C.z + z, r, n, on: true, gone: false, warn: false, g: null, rim: null, sinkT: 0 }));
const ABR = [0, 1, 2, 3].map((a) => ({ a, b: a + 1, half: 2.8, unl: a === 0, offT: 0, gone: false, on: a === 0, g: null, k: a === 0 ? 1 : 0.12 }));
const A_PAD = new THREE.Vector3(AISL[0].x, 0, AISL[0].z - 2);    // bệ hồi sinh + cửa hàng
const AGATE = new THREE.Vector3(AISL[0].x, 0, AISL[0].z + 7.5);  // cổng Vua Poro mở lúc chạy thoát
const ATHRONE = new THREE.Vector3(AISL[4].x, 0, AISL[4].z - 16);  // chỗ Bel'Veth
// Đèn Băng (đảo, dx, dz, bán kính, main): main = Đèn Băng Lớn (mục tiêu đảo 1, chưa sáng) · throne = đèn trên Ngai (Bel'Veth nuốt khi dùng cơ chế)
const ALAMP = [[0, -5, -4, 5.5], [1, 0, 0, 9, 1], [2, -14, 14, 6], [2, 16, -16, 6], [2, 18, 18, 5], [3, 0, 0, 5.5], [4, -34, 12, 7], [4, 34, 12, 7], [4, 0, 42, 6]]
  .map(([id, dx, dz, r, main], i) => ({ i, x: AISL[id].x + dx, z: AISL[id].z + dz, r, main: !!main, throne: id === 4, on: !main, k: main ? 0 : 1, m: null }));
// 3 khe nứt trên đảo 3 (đóng đúng thứ tự)
const ARIFT = [0, 1, 2].map((i) => { const a = i * 2.094 + 0.5; return { i, x: AISL[3].x + Math.sin(a) * 10, z: AISL[3].z + Math.cos(a) * 10, fx: null, num: null, crack: null }; });
// 3 Bệ Ấn quanh Ngai (cơ chế Nuốt Ánh Sáng) + 4 đảo nổi (Thủy Triều Tím ở phase 2)
const APED = [0, 2.2, -2.2].map((a, i) => ({ i, x: AISL[4].x + Math.sin(a) * 30, z: AISL[4].z + Math.cos(a) * 30, m: null }));
const AFLOAT = [0.785, 2.356, 3.927, 5.498].map((a) => ({ x: AISL[4].x + Math.sin(a) * 22, z: AISL[4].z + Math.cos(a) * 22, r: 4.6, m: null }));
const ASPAWN = AISL.map((I) => (I.id === 0 ? A_PAD : new THREE.Vector3(I.x, 0, I.z + 2)));
const ABY_HP = { v_rq: 160000, v_bel: 300000 }; // ×2 so với bản đầu (80k / 150k) // Bel'Veth: pha 1 + 2 dùng chung thanh máu này, pha 3 = BEL_P3 × máu đó
const BEL_P3 = 0.6;
const BEL_K = 2; // Bel'Veth: hệ số kích thước + phạm vi kỹ năng (to gấp đôi)
const KAI_AT = new THREE.Vector3(AISL[4].x - 8, 0, AISL[4].z + 34); // chỗ Kai'Sa xuất hiện (cảnh phim Ngai)
const RQ_K = 1.7; // Rek'Sai Nữ Hoàng: hệ số phạm vi kỹ năng (hang rộng gấp đôi)
const LAMP_T = 45;  // giây đứng gần Đèn Băng Lớn để thắp
const RIFT_T = 2;   // giây đứng trong khe nứt để đóng
const PED_T = 2.5;  // giây đứng trên Bệ Ấn để kích
// thời điểm sụp lúc chạy thoát (giây): ['i', đảo] / ['b', cầu]; cảnh báo 4s trước
const ESC_PLAN = [[13, 'i', 4], [16, 'b', 3], [27, 'i', 3], [31, 'b', 2], [44, 'i', 2], [48, 'b', 1], [58, 'i', 1], [61, 'b', 0]];
const ABY = {
  on: false, loaded: false, built: false, ph: 'off', t: 0, prog: 0, shards: 0, stage: 1, cp: 0, cor: 0, ckT: 0, sendAcc: 0, spawnT: 0,
  qSp: false, bSp: false, rf: null, rv: 0, rvSeen: 0, ped: [0, 0, 0], devour: false, wipeT: 0, end: false, esc: 0, floodT: 0,
  sendR: 0, sendP: 0, fallChk: 0, burstT: 0, props: [], corHurtT: 0,
};
const aLv = () => VOID.lv + VN + Math.max(1, ABY.stage); // độ khó quái (DIFF) trong Lòng Hư Không
const abyActive = () => ABY.on && ['lamp', 'queen', 'rifts', 'ascend', 'boss', 'escape'].includes(ABY.ph);
Object.assign(VNAME, { v_rq: "Rek'Sai Nữ Hoàng", v_bel: "Bel'Veth", v_core: 'Lõi Hư Không' });

// ---------- quái / boss của màn ----------
Object.assign(ETYPES, {
  v_rq: { model: 'reksai', ai: 'vboss', vb: 'rq', void: true, mini: true, hp: 1, speed: 4.6, r: 1.9, h: 4.4, dmg: 28, range: 4.2, atkCd: 1.5, color: 0xff7a3a, score: 2500, runRef: 5, hover: 0,
    atk: ['Attack1', 1.0, 0.45], skills: { rqDig: { cd: 9, first: 4, range: 70 }, rqShriek: { cd: 8, first: 7, range: 12 * RQ_K }, rqBrood: { cd: 18, first: 10, range: 90 } },
    vmAt: [0.5], vmech: ['tunnel'], home: 2 },
  v_bel: { model: 'belveth', ai: 'vboss', vb: 'bel', void: true, mini: true, hp: 1, speed: 4.2, r: 1.8 * BEL_K, h: 4.6 * BEL_K, dmg: 30, range: 5.0 * BEL_K, atkCd: 1.3, color: 0xb050ff, score: 4000, runRef: 4.5 * BEL_K, hover: 0,
    atk: ['Attack_Slow1a', 0.75, 0.5], skills: { bq: { cd: 10, first: 3, range: 140 }, bw: { cd: 9, first: 6, range: 20 * BEL_K }, be: { cd: 12, first: 9, range: 9 * BEL_K }, br: { cd: 15, first: 12, range: 140 },
      bSpear: { cd: 14, first: 15, range: 140 }, bTide: { cd: 17, first: 19, range: 140 }, bSweep: { cd: 16, first: 23, range: 24 * BEL_K }, bPull: { cd: 22, first: 27, range: 50 },
      bRain: { cd: 19, first: 31, range: 140 }, bsw: { cd: 24, first: 21, range: 140 } },
    vmAt: [0.5, 0.2], vmech: ['rage', 'devour'], home: 4 }, // pha 1: 100–50% · pha 2: 50–0% (Nuốt Ánh Sáng ở 20%) · pha 3: thanh máu mới (anim Ult)
  v_core: { ai: 'vadd', proc: 'vcore', void: true, mini: true, hp: 300, speed: 0, r: 1.3, h: 3.2, dmg: 0, range: 0, atkCd: 99, color: 0xff70e0, score: 60, runRef: 1, hover: 0 },
  v_mound: { ai: 'vadd', proc: 'mound', void: true, mini: true, hp: 300, speed: 0, r: 1.2, h: 1.8, dmg: 0, range: 0, atkCd: 99, color: 0xff8a4a, score: 10, runRef: 1, hover: 0 },
});
VPROC.mound = () => {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x3a2418, emissive: 0xff5a1a, emissiveIntensity: 0.35, roughness: 1, flatShading: true });
  const hill = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  hill.scale.y = 0.8;
  g.add(hill);
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), mat), a = (i / 5) * Math.PI * 2;
    s.position.set(Math.cos(a) * 1.2, 0.15, Math.sin(a) * 1.2);
    g.add(s);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff7a3a, blending: ADD, transparent: true, depthWrite: false }));
  halo.scale.setScalar(3); halo.position.y = 0.8;
  g.add(halo);
  g.userData.hill = hill;
  return g;
};
// Lõi Hư Không (cơ chế Tim Hư Không pha 3): tinh thể hồng lơ lửng
VPROC.vcore = () => {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x5a1a6a, emissive: 0xff70e0, emissiveIntensity: 0.9, roughness: 0.3, flatShading: true });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), mat);
  gem.scale.y = 1.6; gem.position.y = 2.2;
  g.add(gem);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x2a1030, emissive: 0x8a2aff, emissiveIntensity: 0.4, flatShading: true }));
  base.position.y = 0.25;
  g.add(base);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff70e0, blending: ADD, transparent: true, depthWrite: false }));
  halo.scale.setScalar(4.5); halo.position.y = 2.2;
  g.add(halo);
  Object.assign(g.userData, { gem, halo });
  return g;
};
const ABY_CREEPS = {
  belveth: { file: 'assets/void/belveth.glb', anim: { idle: 'Idle1_Combat.anm', run: 'Run_Combat.anm', attacks: ['Attack_Slow1a'], death: 'Death', spawn: null } },
};
const KAI_SRC = { g: null };
let abyReady = null;
function loadAbyss() {
  loadVoidVo();
  return (abyReady ??= Promise.all([
    loadVoid(),
    ...Object.entries(ABY_CREEPS).map(async ([id, c]) => {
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
    loader.loadAsync('assets/void/kaisa.glb').then((g) => { KAI_SRC.g = g; }),
  ]).then(() => { ABY.loaded = VOID.loaded; }).catch((err) => { console.warn('Không tải được model Lòng Hư Không', err); abyReady = null; }));
}

// ---------- vùng đi lại: đảo tròn + dải cầu (chỉ phần đang bật) ----------
function abySeg(B) { const A = AISL[B.a], C = AISL[B.b]; return [A.x, A.z, C.x - A.x, C.z - A.z]; }
// khoảng vượt ra ngoài vùng đi được (≤ 0 = đang đứng trên đất) + điểm gần nhất bên trong
function abyOut(pos, rad, out) {
  let bd = Infinity;
  for (const I of AISL) {
    if (!I.on) continue;
    const dx = pos.x - I.x, dz = pos.z - I.z, d = Math.hypot(dx, dz), R = I.r - rad;
    if (d <= R) return 0;
    if (d - R < bd) { bd = d - R; if (out) out.set(I.x + (dx / d) * R, 0, I.z + (dz / d) * R); }
  }
  for (const B of ABR) {
    if (!B.on) continue;
    const [ax, az, vx, vz] = abySeg(B), t = THREE.MathUtils.clamp(((pos.x - ax) * vx + (pos.z - az) * vz) / (vx * vx + vz * vz), 0, 1);
    const px = ax + vx * t, pz = az + vz * t, dx = pos.x - px, dz = pos.z - pz, d = Math.hypot(dx, dz), H = B.half - rad;
    if (d <= H) return 0;
    if (d - H < bd) { bd = d - H; if (out) out.set(px + (dx / d) * H, 0, pz + (dz / d) * H); }
  }
  return bd;
}
const _abyO = new THREE.Vector3();
function abyClamp(pos, rad) {
  const isP = pos === P.pos;
  if (isP && P.state === 'air') return; // đang bay / nhảy: được lướt qua khoảng trống (đáp xuống không có đất = rơi)
  const o = abyOut(pos, rad, _abyO);
  if (o <= 0 || o === Infinity) return;
  if (isP && o > 0.8) { P.abyFall = true; return; } // đất biến mất dưới chân (không phải tự đi ra mép)
  pos.x = _abyO.x; pos.z = _abyO.z;
}
const abyGround = (p, m = 0.3) => abyOut(p, 0) <= m;
// đảo đang đứng (0..4), trên cầu i = i + 0.5, ngoài = -1
function abyIsle(p) {
  for (const I of AISL) if (I.on && horizDist(p, I) < I.r + 0.5) return I.id;
  for (const B of ABR) if (B.on && abyOut(p, 0) <= 0.5) {
    const [ax, az, vx, vz] = abySeg(B), t = ((p.x - ax) * vx + (p.z - az) * vz) / (vx * vx + vz * vz);
    if (t > -0.05 && t < 1.05) { const d = Math.hypot(p.x - ax - vx * t, p.z - az - vz * t); if (d < B.half + 0.5) return B.a + 0.5; }
  }
  return -1;
}
const anyOn = (id) => targetList().some((t) => t.live && horizDist(t.pos, AISL[id]) < AISL[id].r);

// ---------- mục tiêu quái (thay creepTarget): tướng gần nhất, đi vòng qua cầu nếu khác đảo ----------
function abyTarget(e, TG) {
  const near = nearestTarget(TG, e.pos);
  if (!near.ok || e.def.vb) return near;
  const ei = abyIsle(e.pos), ti = abyIsle(near.pos);
  if (ei < 0 || ti < 0 || Math.abs(ti - ei) < 0.6) return near;
  const dirn = Math.sign(ti - ei);
  const wp = (e._wp ??= new THREE.Vector3());
  if (Number.isInteger(ei)) {
    const nx = ei + dirn, B = ABR[Math.min(ei, nx)];
    if (!B?.on) return near; // cầu chưa thông: đứng chờ ở mép
    const I = AISL[ei], J = AISL[nx], d = Math.hypot(J.x - I.x, J.z - I.z);
    wp.set(I.x + ((J.x - I.x) / d) * (I.r - 1.5), 0, I.z + ((J.z - I.z) / d) * (I.r - 1.5)); // miệng cầu
    if (horizDist(e.pos, wp) < 2.5) wp.set(J.x, 0, J.z);
  } else { const J = AISL[dirn > 0 ? Math.ceil(ei) : Math.floor(ei)]; wp.set(J.x, 0, J.z); }
  return { pos: wp, ok: true, wp: true };
}

// ---------- dựng màn (1 lần) ----------
const abyGroup = new THREE.Group();
abyGroup.visible = false;
scene.add(abyGroup);
const AFX = { gate: null, pad: null, sea: null, flood: null, throne: null, fallTex: null, motes: null, orbit: null, eye: null, runes: [] };
const EYE_OFF = new THREE.Vector3(0, 0.5, -0.86).multiplyScalar(240); // Mắt Hư Không trên trời: luôn ở hướng -z (phía Ngai), đi theo camera như mặt trăng
function abyInst(geo, mat, list) {
  if (!list.length) return;
  const m = new THREE.InstancedMesh(geo, mat, list.length), o3 = new THREE.Object3D();
  list.forEach((o, i) => {
    o3.position.set(o.x, o.y ?? 0, o.z); o3.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); o3.scale.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1);
    o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
  });
  m.computeBoundingSphere();
  abyGroup.add(m);
  return m;
}
function buildAbyss() {
  if (ABY.built) return;
  ABY.built = true;
  const G = abyGroup, R = rng(777);
  const addMat = (color, opacity, map = null) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
  const flat = (geo, mat, x, z, y = 0, parent = G) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); parent.add(m); return m; };
  // biển tím phía dưới + quầng sáng
  const seaTex = pixelTex(128, 128, (u, v) => { const n = vnoise(13, 8)(u * 8, v * 8); return [120 + 80 * n, 40 + 30 * n, 200 + 55 * n, 255]; });
  seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping; seaTex.repeat.set(20, 20);
  AFX.sea = flat(new THREE.CircleGeometry(420, 48), new THREE.MeshBasicMaterial({ map: seaTex, color: 0x6a2aaa, transparent: true, opacity: 0.55, blending: ADD, depthWrite: false }), ABY_C.x, ABY_C.z, -55);
  // nền đảo: đá tím + gân Hư Không (giống sân Hư Không)
  const n1 = vnoise(31, 8), n2 = vnoise(71, 32), cr = vnoise(9, 6);
  const tex = pixelTex(256, 256, (u, v) => {
    const l = 0.55 + n1(u * 8, v * 8) * 0.35 + n2(u * 32, v * 32) * 0.15, vein = Math.max(0, 1 - Math.abs(cr(u * 6, v * 6) - 0.5) * 34);
    return [Math.min(255, 44 * l + 140 * vein), Math.min(255, 30 * l + 50 * vein), Math.min(255, 62 * l + 220 * vein), 255];
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a1e3a, roughness: 1, flatShading: true });
  for (const I of AISL) {
    const g = new THREE.Group();
    g.position.set(I.x, 0, I.z);
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(I.r / 6, I.r / 6);
    const top = flat(new THREE.CircleGeometry(I.r, 48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: 0x1a0830, emissiveMap: t, emissiveIntensity: 0.55 }), 0, 0, 0, g);
    top.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.CylinderGeometry(I.r, I.r * 0.35, I.r * 1.1, 28, 3, true), rockMat);
    side.position.y = -I.r * 0.55 - 0.02;
    const pa = side.geometry.attributes.position; // gồ ghề
    for (let k = 0; k < pa.count; k++) if (pa.getY(k) < I.r * 0.5) { const f = 1 + (R() - 0.5) * 0.25; pa.setX(k, pa.getX(k) * f); pa.setZ(k, pa.getZ(k) * f); }
    side.geometry.computeVertexNormals();
    const tip = new THREE.Mesh(new THREE.ConeGeometry(I.r * 0.35, I.r * 0.9, 8), rockMat);
    tip.rotation.x = Math.PI; tip.position.y = -I.r * 1.1 - I.r * 0.45;
    I.rim = flat(new THREE.RingGeometry(I.r - 0.35, I.r, 64), addMat(0x9a3aff, 0.55), 0, 0, 0.05, g);
    g.add(side, tip);
    // pha lê ven đảo (trang trí, ngoài vùng đi)
    for (let k = 0; k < Math.round(I.r * 0.8); k++) {
      const a = R() * Math.PI * 2, m = new THREE.Mesh(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x5a2a9a, emissive: 0x9a3aff, emissiveIntensity: 0.8, flatShading: true }));
      m.position.set(Math.sin(a) * (I.r + 0.4), -0.6, Math.cos(a) * (I.r + 0.4)); m.scale.set(0.4 + R() * 0.4, 1.5 + R() * 2.5, 0.4 + R() * 0.4);
      m.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
      g.add(m);
    }
    const lb = textSprite(I.n.toUpperCase(), '#d8b8ff');
    lb.position.set(0, 7, 0); lb.scale.multiplyScalar(0.3); lb.material.opacity = 0.75;
    if (I.id) g.add(lb);
    G.add(g);
    I.g = g; I.lb = lb;
  }
  // cầu năng lượng: dải sáng + 2 viền
  for (const B of ABR) {
    const [ax, az, vx, vz] = abySeg(B), L0 = Math.hypot(vx, vz), g = new THREE.Group();
    const ra = AISL[B.a].r - 1, rb = AISL[B.b].r - 1, len = Math.max(2, L0 - ra - rb), mid = (ra + len / 2) / L0; // chỉ vẽ đoạn giữa 2 mép đảo
    g.position.set(ax + vx * mid, 0.04, az + vz * mid); g.rotation.y = Math.atan2(vx, vz);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(B.half * 2, len), addMat(0x7ad8ff, 0.3));
    deck.rotation.x = -Math.PI / 2;
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, len), new THREE.MeshBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.9 }));
    const e2 = e1.clone(); e2.material = e1.material;
    e1.position.set(-B.half, 0.1, 0); e2.position.set(B.half, 0.1, 0);
    g.add(deck, e1, e2);
    g.userData = { deck, edge: e1.material };
    G.add(g);
    B.g = g;
  }
  // Đèn Băng: bệ đá + pha lê + vòng sáng (vùng giảm Ăn Mòn)
  for (const L of ALAMP) {
    const g = new THREE.Group();
    g.position.set(L.x, 0, L.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x4a4258, roughness: 0.9, flatShading: true }));
    base.position.y = 0.3;
    const cry = new THREE.Mesh(new THREE.OctahedronGeometry(L.main ? 1.2 : 0.7, 0), new THREE.MeshStandardMaterial({ color: 0xbfefff, emissive: 0x4ab8ff, emissiveIntensity: 1.2, roughness: 0.15, flatShading: true }));
    cry.position.y = L.main ? 2.8 : 2.0; cry.scale.y = 1.6;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0x7ad8ff, blending: ADD, transparent: true, depthWrite: false }));
    halo.scale.setScalar(L.main ? 7 : 4.5); halo.position.y = cry.position.y;
    const ring = flat(new THREE.RingGeometry(L.r - 0.25, L.r, 64), addMat(0x9ae8ff, 0.6), 0, 0, 0.06, g);
    const disc = flat(new THREE.CircleGeometry(L.r, 48), addMat(0x4aa8ff, 0.1), 0, 0, 0.05, g);
    g.add(base, cry, halo);
    G.add(g);
    L.m = { cry, halo, ring, disc };
  }
  // khe nứt (đảo 3) + số thứ tự (chỉ hiện lúc ánh sáng chỉ đường)
  for (const rf of ARIFT) {
    const p = makePortal(new THREE.Vector3(rf.x, 0, rf.z), 0x8a2aff, 0x2affd0, Math.atan2(AISL[3].x - rf.x, AISL[3].z - rf.z));
    for (const c of [...p.g.children]) if (c !== p.disc && c !== p.ring && !c.isSprite) p.g.remove(c);
    p.ring.material.color.setHex(0x1a0a2a); p.ring.material.emissive.setHex(0x8a2aff);
    p.g.scale.setScalar(0.9);
    scene.remove(p.g); G.add(p.g);
    rf.crack = flat(PLANE, addMat(0x9a3aff, 0.6, TEX.crack), rf.x, rf.z, 0.06);
    rf.crack.scale.setScalar(2.6);
    rf.ring = flat(new THREE.RingGeometry(2.3, 2.6, 48), addMat(0xff9af0, 0.5), rf.x, rf.z, 0.07);
    rf.fx = p;
  }
  // Bệ Ấn quanh Ngai + 4 đảo nổi (đá phẳng hơi cao)
  for (const pd of APED) {
    const g = new THREE.Group();
    g.position.set(pd.x, 0, pd.z);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x5a5070, roughness: 0.9, flatShading: true }));
    st.position.y = 0.25;
    const rune = flat(new THREE.CircleGeometry(1.5, 32), addMat(0x9ae8ff, 0.25, TEX.rune), 0, 0, 0.52, g);
    const ring = flat(new THREE.RingGeometry(2.3, 2.6, 48), addMat(0x9ae8ff, 0.3), 0, 0, 0.06, g);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 14, 12, 1, true), addMat(0x9ae8ff, 0));
    beam.position.y = 7;
    g.add(st, beam);
    G.add(g);
    pd.m = { rune, ring, beam };
  }
  for (const f of AFLOAT) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(f.r, f.r * 0.8, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0x4a3a62, emissive: 0x2a1a4a, emissiveIntensity: 0.5, roughness: 0.9, flatShading: true }));
    m.position.set(f.x, 0.3, f.z); m.receiveShadow = true; // cao hơn mặt Thủy Triều Tím
    const rim = flat(new THREE.RingGeometry(f.r - 0.2, f.r, 40), addMat(0x7ad8ff, 0.25), f.x, f.z, 0.62);
    G.add(m);
    f.m = rim;
  }
  // Thủy Triều Tím: mặt nước phủ Ngai (ẩn tới khi dâng)
  AFX.flood = flat(new THREE.CircleGeometry(AISL[4].r, 64), new THREE.MeshBasicMaterial({ map: seaTex.clone(), color: 0xb070ff, transparent: true, opacity: 0, blending: ADD, depthWrite: false }), AISL[4].x, AISL[4].z, 0.12);
  AFX.flood.material.map.repeat.set(3, 3); AFX.flood.material.map.needsUpdate = true; AFX.flood.visible = false;
  buildAbyssDecor(R, rockMat, addMat);
  // bệ hồi sinh + cổng Vua Poro (ẩn tới lúc chạy thoát)
  AFX.pad = flat(new THREE.RingGeometry(4.2, 4.6, 64), addMat(0x59b3ff, 0.7), A_PAD.x, A_PAD.z, 0.06);
  flat(new THREE.CircleGeometry(4.4, 48), addMat(0x2a7aff, 0.12), A_PAD.x, A_PAD.z, 0.05);
  const lb = textSprite('BỆ HỒI SINH', '#8fd0ff');
  lb.position.set(A_PAD.x, 5.5, A_PAD.z); lb.scale.multiplyScalar(0.35); G.add(lb);
  AFX.gate = makePortal(AGATE, 0x4aa8ff, 0xbfefff, Math.PI);
  scene.remove(AFX.gate.g); G.add(AFX.gate.g);
  AFX.gate.g.visible = false; AFX.gate.open = 0;
}

// trang trí Lòng Hư Không (chỉ hình, không va chạm): san hô, nấm phát sáng, cột đổ, vết nứt, thác Hư Không đổ khỏi mép đảo,
// cột cầu, vương miện gai sau Ngai, đá + pha lê quay quanh Ngai, bụi sáng, tháp gai + xương sườn khổng lồ ở xa, Mắt Hư Không trên trời
function buildAbyssDecor(R, rockMat, addMat) {
  const G = abyGroup, MID = new THREE.Vector3(0, 0, (AISL[0].z + AISL[4].z) / 2);
  // chỗ trống: tránh đèn, khe nứt, bệ, đảo nổi, Ngai, bệ hồi sinh, cổng, miệng cầu
  const keep = [...ALAMP.map((L) => [L.x, L.z, L.r + 1.5]), ...ARIFT.map((r) => [r.x, r.z, 4]), ...APED.map((p) => [p.x, p.z, 4.5]), ...AFLOAT.map((f) => [f.x, f.z, f.r + 1.5]),
    [ATHRONE.x, ATHRONE.z, 14], [A_PAD.x, A_PAD.z, 6], [AGATE.x, AGATE.z, 5]];
  const mouths = AISL.map((I) => [I.id - 1, I.id + 1].filter((j) => j >= 0 && j < AISL.length).map((j) => Math.atan2(AISL[j].x - I.x, AISL[j].z - I.z)));
  const nearMouth = (I, a, r) => mouths[I.id].some((b) => Math.abs(angDiff(a, b)) < Math.asin(Math.min(1, 6 / Math.max(6, r))));
  const spot = (I, r0, r1, pad = 1.5) => {
    for (let k = 0; k < 14; k++) {
      const a = R() * Math.PI * 2, r = I.r * (r0 + R() * (r1 - r0)), x = I.x + Math.sin(a) * r, z = I.z + Math.cos(a) * r;
      if (nearMouth(I, a, r) || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + pad)) continue;
      return { x, z, a };
    }
    return null;
  };
  // san hô Hư Không: chùm gai cong + đầu phát sáng hồng
  const stems = [], tips = [], up = new THREE.Vector3(), eu = new THREE.Euler();
  const notThrone = AISL.filter((I) => I.id !== 4); // Ngai = đấu trường Bel'Veth: không đặt vật trang trí đứng trên mặt đảo
  for (const I of notThrone) for (let n = 0; n < Math.round(I.r * 0.55); n++) {
    const s = spot(I, 0.7, 0.94);
    if (!s) continue;
    const big = 0.8 + R() * 1.3;
    for (let b = 0, nb = 3 + Math.floor(R() * 3); b < nb; b++) {
      const rx = (R() - 0.5) * 1.1, ry = R() * 6, rz = (R() - 0.5) * 1.1, sy = (2 + R() * 3.5) * big, w = (0.16 + R() * 0.14) * big;
      stems.push({ x: s.x, z: s.z, y: -0.2, rx, ry, rz, sx: w, sy, sz: w });
      up.set(0, sy, 0).applyEuler(eu.set(rx, ry, rz));
      tips.push({ x: s.x + up.x, y: -0.2 + up.y, z: s.z + up.z, s: (0.2 + R() * 0.2) * big });
    }
  }
  abyInst(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x2a1240, emissive: 0x7a2acc, emissiveIntensity: 0.45, roughness: 0.6, flatShading: true }), stems);
  abyInst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xff8af0 }), tips);
  // nấm / túi trứng phát sáng xanh ngọc
  const pods = [];
  for (const I of notThrone) for (let n = 0; n < Math.round(I.r * 0.4); n++) {
    const s = spot(I, 0.5, 0.95, 1);
    if (!s) continue;
    for (let b = 0, nb = 3 + Math.floor(R() * 4); b < nb; b++) { const k = 0.25 + R() * 0.45; pods.push({ x: s.x + (R() - 0.5) * 1.8, z: s.z + (R() - 0.5) * 1.8, y: k * 0.35, sx: k, sy: k * 0.75, sz: k }); }
  }
  abyInst(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0x0a3a3a, emissive: 0x2affd0, emissiveIntensity: 0.9, roughness: 0.4 }), pods);
  // cột đá cổ đổ nát (Hang Nữ Hoàng, Đảo Khe Nứt, Ngai) + đầu cột
  const pilMat = new THREE.MeshStandardMaterial({ color: 0x3a3050, emissive: 0x1a0a30, emissiveIntensity: 0.4, roughness: 0.9, flatShading: true });
  const cols = [], caps = [], bands = [];
  for (const id of [2, 3]) {
    const I = AISL[id];
    for (let n = 0; n < Math.round(I.r * 0.3); n++) {
      const s = spot(I, 0.8, 0.95, 2);
      if (!s) continue;
      const h = 3 + R() * 10, tilt = R() < 0.35 ? (R() - 0.5) * 0.5 : 0;
      cols.push({ x: s.x, z: s.z, y: h / 2 - 0.3, sx: 1, sy: h, sz: 1, rz: tilt, ry: R() * 6 });
      if (h > 7 && !tilt) { caps.push({ x: s.x, z: s.z, y: h - 0.1, s: 1, ry: R() * 6 }); bands.push({ x: s.x, z: s.z, y: h * 0.6, rx: Math.PI / 2, s: 1.15 }); }
    }
  }
  abyInst(new THREE.CylinderGeometry(0.8, 1, 1, 6), pilMat, cols);
  abyInst(new THREE.CylinderGeometry(1.4, 1.0, 0.7, 6), pilMat, caps);
  abyInst(new THREE.TorusGeometry(1, 0.08, 4, 16), new THREE.MeshBasicMaterial({ color: 0xb070ff }), bands); // vòng rune sáng quanh cột
  // vết nứt Hư Không phát sáng trên mặt đảo
  const cracks = [];
  for (const I of AISL) for (let n = 0; n < Math.round(I.r * 0.32); n++) { const s = spot(I, 0.05, 0.85, 0); if (s) cracks.push({ x: s.x, z: s.z, y: 0.03 + n * 0.0004, rx: -Math.PI / 2, rz: R() * 6, s: 1.5 + R() * 2.5 }); }
  abyInst(PLANE, new THREE.MeshBasicMaterial({ map: TEX.crack, color: 0x9a3aff, transparent: true, opacity: 0.5, blending: ADD, depthWrite: false }), cracks);
  // vòng rune lớn: dưới Ngai + giữa Hang Nữ Hoàng (xoay chậm)
  for (const [x, z, r, c] of [[ATHRONE.x, ATHRONE.z, 13, 0xb050ff], [AISL[2].x, AISL[2].z, 11, 0xff7a3a], [AISL[4].x, AISL[4].z, 26, 0x6a3aff]]) {
    const m = new THREE.Mesh(PLANE, addMat(c, 0.22, TEX.rune));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z); m.scale.setScalar(r);
    G.add(m); AFX.runes.push(m);
  }
  // vương miện gai pha lê sau Ngai: mọc ngoài mép đảo phía sau (không chắn đấu trường)
  const th = [];
  for (let i = 0; i < 40; i++) {
    const a = Math.PI + (i / 39 - 0.5) * 2.2, r = AISL[4].r + 1.5 + (i % 2) * 4 + R() * 3;
    th.push({ x: AISL[4].x + Math.sin(a) * r, z: AISL[4].z + Math.cos(a) * r, y: -3, s: 1.2 + R() * 1.2, sy: (i % 2 ? 14 : 8) + R() * 14, rx: (R() - 0.5) * 0.3, rz: (R() - 0.5) * 0.3 });
  }
  abyInst(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x3a1a5a, emissive: 0xb050ff, emissiveIntensity: 0.9, roughness: 0.3, flatShading: true }), th);
  // thác Hư Không đổ khỏi mép đảo (vệt sáng cuộn xuống, mờ dần)
  const fallTex = (AFX.fallTex = canvasTex(32, 128, (g) => {
    for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.55})`; g.fillRect(Math.random() * 32, Math.random() * 128, 1 + Math.random() * 3, 8 + Math.random() * 30); }
  }));
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; fallTex.repeat.set(1, 3);
  const fgeo = new THREE.PlaneGeometry(1, 1, 1, 6), fc = [];
  for (let k = 0; k < fgeo.attributes.position.count; k++) { const v = fgeo.attributes.position.getY(k) + 0.5; fc.push(v, v, v); }
  fgeo.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  fgeo.translate(0, -0.5, 0); // đỉnh thác ở mép đảo
  const falls = [];
  for (const I of AISL) for (let n = 0, nf = 2 + Math.floor(I.r / 12); n < nf; n++) {
    let a = 0;
    for (let k = 0; k < 10; k++) { a = R() * Math.PI * 2; if (!nearMouth(I, a, I.r)) break; }
    falls.push({ x: I.x + Math.sin(a) * (I.r + 0.3), z: I.z + Math.cos(a) * (I.r + 0.3), y: 0.05, ry: a, sx: 2 + R() * 3, sy: 30 + R() * 30, sz: 1 });
  }
  abyInst(fgeo, new THREE.MeshBasicMaterial({ map: fallTex, color: 0xb88aff, vertexColors: true, transparent: true, blending: ADD, depthWrite: false, side: THREE.DoubleSide }), falls);
  // cột cầu: 2 trụ pha lê ở mỗi đầu cầu
  const posts = [], gems = [];
  for (const B of ABR) for (const [i, j] of [[B.a, B.b], [B.b, B.a]]) {
    const I = AISL[i], J = AISL[j], d = Math.hypot(J.x - I.x, J.z - I.z), ux = (J.x - I.x) / d, uz = (J.z - I.z) / d;
    for (const sd of [-1, 1]) {
      const x = I.x + ux * (I.r - 0.6) + uz * sd * (B.half + 0.7), z = I.z + uz * (I.r - 0.6) - ux * sd * (B.half + 0.7);
      posts.push({ x, z, y: 1.4, sx: 0.35, sy: 2.8, sz: 0.35 });
      gems.push({ x, z, y: 3.4, sx: 0.4, sy: 0.75, sz: 0.4 });
    }
  }
  abyInst(new THREE.CylinderGeometry(0.8, 1, 1, 6), pilMat, posts);
  abyInst(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0x9ae8ff }), gems);
  // đá trôi lơ lửng quanh đảo (nhiều, xa hơn)
  const deb = [];
  for (let i = 0; i < 400 && deb.length < 160; i++) {
    const a = R() * Math.PI * 2, r = 70 + R() * 170, x = MID.x + Math.sin(a) * r, z = MID.z + Math.cos(a) * r * 1.1, y = -40 + R() * 60;
    if (y > -15 && AISL.some((I) => Math.hypot(x - I.x, z - I.z) < I.r + 35)) continue; // không lơ lửng ngang tầm camera cạnh đảo
    deb.push({ x, z, y, s: 1 + R() * 5, ry: R() * 6, rx: R() * 3 });
  }
  abyInst(new THREE.DodecahedronGeometry(1, 0), rockMat, deb);
  // đảo nhỏ trôi xa (không đi được): mặt phẳng + chóp đá + pha lê
  const mini = [], miniTip = [], miniCry = [];
  for (let i = 0; i < 18; i++) {
    const a = R() * Math.PI * 2, r = 110 + R() * 110, x = MID.x + Math.sin(a) * r, z = MID.z + Math.cos(a) * r * 1.1, y = -20 + R() * 40, s = 4 + R() * 8;
    mini.push({ x, z, y, sx: s, sy: s * 0.5, sz: s });
    miniTip.push({ x, z, y: y - s * 0.6, rx: Math.PI, sx: s * 0.8, sy: s * 1.6, sz: s * 0.8 });
    for (let k = 0; k < 3; k++) miniCry.push({ x: x + (R() - 0.5) * s, z: z + (R() - 0.5) * s, y: y + s * 0.2, sx: 0.5 + R() * 0.6, sy: 2 + R() * 4, sz: 0.5 + R() * 0.6, rz: (R() - 0.5) * 0.4 });
  }
  abyInst(new THREE.CylinderGeometry(1, 0.8, 1, 9), rockMat, mini);
  abyInst(new THREE.ConeGeometry(1, 1, 7), rockMat, miniTip);
  abyInst(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x5a2a9a, emissive: 0x9a3aff, emissiveIntensity: 0.8, flatShading: true }), miniCry);
  // vành đá + pha lê quay chậm quanh Ngai
  const orbit = (AFX.orbit = new THREE.Group());
  orbit.position.set(AISL[4].x, 0, AISL[4].z);
  const orb = [], orbCry = [], o3 = new THREE.Object3D();
  for (let i = 0; i < 46; i++) { const a = (i / 46) * Math.PI * 2 + R() * 0.1, r = 90 + R() * 14; orb.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, y: 22 + R() * 22, s: 1 + R() * 3.5, ry: R() * 6, rx: R() * 3 }); }
  for (let i = 0; i < 16; i++) { const a = R() * Math.PI * 2, r = 88 + R() * 18; orbCry.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, y: 24 + R() * 20, sx: 0.8, sy: 2.6 + R() * 2, sz: 0.8, rz: R() * 6 }); }
  for (const [geo, mat, L] of [[new THREE.DodecahedronGeometry(1, 0), rockMat, orb], [new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xd070ff }), orbCry]]) {
    const m = new THREE.InstancedMesh(geo, mat, L.length);
    L.forEach((o, i) => { o3.position.set(o.x, o.y, o.z); o3.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); o3.scale.set(o.sx ?? o.s, o.sy ?? o.s, o.sz ?? o.s); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); });
    m.computeBoundingSphere();
    orbit.add(m);
  }
  G.add(orbit);
  // tháp gai khổng lồ ở xa (hình bóng trong sương) + xương sườn của 1 sinh vật Hư Không khổng lồ sau Ngai
  const spires = [];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + R() * 0.12, r = 175 + R() * 70;
    spires.push({ x: MID.x + Math.sin(a) * r, z: MID.z + Math.cos(a) * r * 1.15, y: -90, sx: 6 + R() * 10, sy: 70 + R() * 120, sz: 6 + R() * 10, rx: (R() - 0.5) * 0.25, rz: (R() - 0.5) * 0.25 });
  }
  abyInst(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x1a0c2a, emissive: 0x5a1a9a, emissiveIntensity: 0.35, roughness: 0.8, flatShading: true }), spires);
  const ribs = [];
  for (let i = 0; i < 9; i++) ribs.push({ x: MID.x + (i - 4) * 26, z: AISL[4].z - 95 - Math.abs(i - 4) * 6, y: -35, s: 62 - Math.abs(i - 4) * 5, ry: (i - 4) * 0.06, rz: 0 });
  for (let i = 0; i < 8; i++) for (const sd of [-1, 1]) ribs.push({ x: MID.x + sd * (150 + R() * 20), z: MID.z - 80 + i * 26, y: -40, s: 50 + R() * 15, ry: Math.PI / 2 + sd * 0.15 });
  abyInst(new THREE.TorusGeometry(1, 0.05, 5, 28, Math.PI), new THREE.MeshStandardMaterial({ color: 0x2a1e34, emissive: 0x8a3aff, emissiveIntensity: 0.25, roughness: 0.7, flatShading: true }), ribs);
  // bụi sáng trôi (Points, 1 lần vẽ)
  const N = 900, mp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 190; mp[i * 3] = Math.sin(a) * r; mp[i * 3 + 1] = -25 + R() * 60; mp[i * 3 + 2] = Math.cos(a) * r * 1.2; }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  AFX.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: TEX.glow, color: 0xc89aff, size: 0.9, transparent: true, opacity: 0.85, blending: ADD, depthWrite: false }));
  AFX.motes.position.copy(MID);
  G.add(AFX.motes);
  // Mắt Hư Không + tinh vân trên trời (bám theo camera, không sương)
  const eye = (AFX.eye = new THREE.Group()), spr = (c, s, x = 0, y = 0, o = {}) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: o.map ?? TEX.glow, color: c, blending: o.normal ? THREE.NormalBlending : ADD, transparent: true, depthWrite: false, fog: false, opacity: o.op ?? 1 }));
    m.scale.set(s, o.sy ?? s, 1); m.position.set(x, y, 0); m.renderOrder = -5;
    eye.add(m);
    return m;
  };
  for (const [c, s, x, y] of [[0x5a1a9a, 260, -120, 30], [0x2a3aaa, 200, 140, 60], [0x8a2a8a, 220, 40, -40], [0x3a0a6a, 300, -20, 80]]) spr(c, s, x, y, { op: 0.35 });
  spr(0xb050ff, 150);
  eye.userData.ring = spr(0xd8a0ff, 95, 0, 0, { map: TEX.ring, op: 0.9 });
  eye.userData.iris = spr(0xff70e0, 58);
  eye.userData.pupil = spr(0x05000a, 10, 0, 0, { normal: true, sy: 40 });
  G.add(eye);
}

// ---------- Kai'Sa: đồng minh trận cuối (chủ phòng điều khiển, máy khác nội suy) ----------
const KAI = {
  on: false, root: null, model: null, mixer: null, clips: {}, act: null, actName: '', busyT: 0, h: 2.9,
  pos: new THREE.Vector3(), yaw: 0, tx: 0, tz: 0, tyaw: 0, moving: false, atkT: 1.5, skT: { q: 4, w: 7, r: 6 }, label: null, ped: -1, voT: 0, bound: false, binds: null,
};
function buildKai() {
  if (KAI.root || !KAI_SRC.g) return;
  const g = KAI_SRC.g, root = new THREE.Group(), model = SkeletonUtils.clone(g.scene);
  const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
  const mx = new THREE.AnimationMixer(model);
  mx.clipAction(clips.Idle1_Base).play(); mx.update(0.01);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  model.scale.setScalar(KAI.h / Math.max(0.05, box.max.y - Math.min(0, box.min.y)));
  mx.stopAllAction();
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  root.add(model);
  const blob = new THREE.Mesh(PLANE, BLOB_MAT);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.scale.setScalar(0.9); blob.renderOrder = 1;
  root.add(blob);
  root.visible = false;
  scene.add(root);
  const label = textSprite("KAI'SA", '#e8a0ff');
  label.scale.multiplyScalar(0.32); label.visible = false;
  scene.add(label);
  Object.assign(KAI, { root, model, mixer: new THREE.AnimationMixer(model), clips, label });
  kaiPlay('Idle1_Base');
}
function kaiPlay(name, { loop = true, T = 0, fade = 0.15, speed = 0 } = {}) {
  const clip = KAI.clips[name];
  if (!clip || !KAI.mixer) return;
  if (KAI.actName === name && loop) return;
  const a = KAI.mixer.clipAction(clip);
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop;
  a.timeScale = speed || (T ? clip.duration / T : 1);
  a.play();
  if (KAI.act && KAI.act !== a) a.crossFadeFrom(KAI.act, fade, false);
  KAI.act = a; KAI.actName = name;
  if (!loop) KAI.busyT = T || clip.duration / a.timeScale;
}
const kaiChest = () => KAI.pos.clone().setY(1.6);
// Tim Hư Không: xúc tu Hư Không trồi lên trói Kai'Sa (mọi máy, gọi từ VM.heart) — không đi, không bắn tới khi thả
function kaiBind(on) {
  if (!KAI.root) return;
  if (!on) {
    if (!KAI.bound) return;
    KAI.bound = false;
    if (KAI.binds) {
      scene.remove(KAI.binds);
      KAI.binds.traverse((o) => { o.geometry?.dispose(); });
      KAI.binds = null;
    }
    boom(kaiChest(), 2.2, 0xd070ff);
    emit(kaiChest(), { n: 20, color: 0x9a3aff, color2: 0xffffff, speed: 7, up: 3, life: [0.3, 0.6], size: 0.45 });
    KAI.busyT = 0;
    return;
  }
  if (KAI.bound) return;
  KAI.bound = true;
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x2a0a3a, emissive: 0x9a3aff, emissiveIntensity: 0.7, roughness: 0.5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, r0 = 1.8 + (i % 2) * 0.4, tw = i % 2 ? 1 : -1;
    const pts = [[r0, -0.3, 0], [1.3, 0.7, 0.5], [0.55, 1.4, 1.3], [0.5, 2.0, 2.2], [0.75, 2.6, 3.0]].map(([r, y, da]) => new THREE.Vector3(Math.cos(a + tw * da) * r, y, Math.sin(a + tw * da) * r));
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.14 - (i % 3) * 0.02, 6), mat);
    t.userData.ph = Math.random() * 6;
    g.add(t);
  }
  g.position.copy(KAI.pos);
  g.scale.set(1, 0.01, 1);
  scene.add(g);
  KAI.binds = g;
  KAI.bindT = 0;
  decal(KAI.pos, 3.2, TEX.crack, 0x9a3aff, 30, { add: true, opacity: 0.9 });
  emit(KAI.pos.clone().setY(0.3), { type: 'smoke', n: 10, color: 0x4a1a6a, speed: 3, flat: true, up: 1, life: [0.5, 1], size: 1, sizeEnd: 2.4, alpha: 0.5 });
  sfx('dRumble', { pos: KAI.pos.clone(), vol: 0.7 });
  kaiPlay('Channel', { speed: 0.5 });
  kaiSay('Xúc tu Hư Không…! Tự phá Lõi đi!');
  kaiVo('kaiVoid');
}
function kaiSay(text) { dmgNumber(KAI.pos.clone().setY(KAI.h + 1.2), text, '#e8a0ff', 18); }
function kaiVo(key, chance = 1) {
  if (Math.random() > chance || AC.currentTime < KAI.voT) return;
  const s = sfx(key, { vol: Math.max(0.45, 1.1 - horizDist(P.pos, KAI.pos) / 60), minGap: 0 });
  if (s) KAI.voT = AC.currentTime + s.buffer.duration + 2;
}
function kaiShow(at, yaw = Math.PI) {
  buildKai();
  if (!KAI.root) return;
  KAI.on = true;
  KAI.pos.copy(at).setY(0); KAI.tx = at.x; KAI.tz = at.z; KAI.yaw = KAI.tyaw = yaw;
  KAI.root.visible = KAI.label.visible = true;
  pillar(KAI.pos, 0xd070ff, 14, 1.6, 1.2);
  boom(KAI.pos.clone().setY(1.2), 2.6, 0xd070ff);
  sfx('dPortal', { pos: KAI.pos.clone(), vol: 0.8 });
  kaiPlay('Spawn', { loop: false, T: 2.4 });
  after(0.8, () => kaiVo('kaiMoveVoid'));
}
// đạn tím bay vòng cung tới quái (hình ảnh); onHit chạy khi tới
function kaiMissile(e, T, col, onHit) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: col, blending: ADD, transparent: true, depthWrite: false }));
  sp.scale.setScalar(1.1);
  const from = kaiChest().add(new THREE.Vector3(0, 0.6, 0)), side = new THREE.Vector3((Math.random() - 0.5) * 6, 2 + Math.random() * 3, (Math.random() - 0.5) * 6);
  const last = chest(e);
  sp.position.copy(from);
  scene.add(sp);
  const D = dobj({ upd: () => {
    const k = Math.min(1, D.t / T);
    if (!e.dying) last.copy(chest(e));
    sp.position.lerpVectors(from, last, k).addScaledVector(side, 4 * k * (1 - k));
    if (Math.random() < 0.6) emit(sp.position, { n: 1, color: col, color2: 0xffffff, speed: 0.5, life: [0.15, 0.3], size: 0.35, sizeEnd: 0.05 });
    if (k < 1) return true;
    flash(last, col, 0.6);
    onHit?.();
    return false;
  }, end: () => { scene.remove(sp); sp.material.dispose(); } });
}
// sát thương của Kai'Sa (chỉ chủ phòng; quái chết = mọi người cùng nhận thưởng)
const kaiDmg = (e) => (e.def.vb ? 260 : ETYPES.wolf.hp * DIFF.hp(aLv()) * 0.35);
function kaiHit(e, dmg) {
  if (!baseAuth() || e.dying) return;
  const bm = bossTakeMult(e);
  if (!bm) return;
  dmg *= bm;
  e.hp -= dmg;
  e.flashT = 1;
  dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), Math.round(dmg) + '', '#e8a0ff', 15);
  if (e.hp <= 0) killEnemy(e, false);
}
const enemyBy = (nid) => { const e = ENID.map.get(nid); return e && !e.dying ? e : null; };
// kỹ năng Kai'Sa: chạy ở mọi máy (o do chủ phòng chọn)
const KSK = {
  atk(o) {
    const e = enemyBy(o.tg);
    if (!e) return;
    KAI.tyaw = Math.atan2(e.pos.x - KAI.pos.x, e.pos.z - KAI.pos.z);
    kaiPlay(pick(['Attack1_0', 'Attack2_0', 'Attack3_0']), { loop: false, speed: 1.3 });
    KAI.busyT = 0.45;
    after(0.2, () => {
      sfx('vZap', { pos: KAI.pos.clone(), vol: 0.3, minGap: 0.08 });
      kaiMissile(e, 0.28, 0xd070ff, () => kaiHit(e, kaiDmg(e)));
    });
    kaiVo(Math.random() < 0.5 ? 'kaiVo' : 'kaiVoid', 0.06);
  },
  // Q: Mưa Icathia — loạt đạn tự tìm quái quanh mình
  q(o) {
    kaiPlay('Kaisa_Spell1.anm', { loop: false, T: 0.7 });
    sfx('vWhoosh', { pos: KAI.pos.clone(), vol: 0.7 });
    kaiVo('kaiQ', 0.6);
    kaiSay('Mưa Icathia!');
    const L = o.tg.map(enemyBy).filter(Boolean);
    if (!L.length) return;
    for (let k = 0; k < 10; k++) after(0.1 + k * 0.04, () => { const e = L[k % L.length]; if (!e.dying) kaiMissile(e, 0.45 + Math.random() * 0.2, 0xff70e0, () => kaiHit(e, kaiDmg(e) * 0.5)); });
  },
  // W: Tia Hư Không — bắn thẳng rất xa, đánh dấu mục tiêu: nhận thêm 35% sát thương 4s
  w(o) {
    const e = enemyBy(o.tg);
    KAI.tyaw = o.yw;
    kaiPlay('Spell2_0', { loop: false, T: 0.6 });
    kaiSay('Tia Hư Không!');
    kaiVo('kaiW', 0.7);
    after(0.25, () => {
      const from = kaiChest(), dir = dirOf(o.yw), to = e && !e.dying ? chest(e) : from.clone().addScaledVector(dir, 40);
      ribbon([from, to], 0.7, 0xff70e0, 0.45);
      zap(from, to, 0xd070ff, { width: 0.4 });
      flash(to, 0xff70e0, 1.2);
      sfx('vZap', { pos: to.clone(), vol: 0.8 });
      kaiVo('kaiWHit', 0.5);
      if (!e || e.dying) return;
      e.vulnT = Math.max(e.vulnT || 0, 4);
      dmgNumber(e.pos.clone().setY(e.def.h + 1.6), 'BỊ ĐÁNH DẤU +35%', '#ff9af0', 18);
      kaiHit(e, kaiDmg(e) * 2.5);
    });
  },
  // R: Bản Năng Sát Thủ — lao tới cạnh đồng đội sắp gục, tạo khiên cho người đó
  r(o) {
    const to = new THREE.Vector3(o.to[0], 0, o.to[1]);
    boom(kaiChest(), 1.8, 0xd070ff);
    KAI.pos.copy(to); KAI.tx = to.x; KAI.tz = to.z;
    pillar(to, 0xd070ff, 10, 1.2, 0.8);
    kaiPlay('Spell4_Out', { loop: false, T: 1.2 });
    kaiSay('Bản Năng Sát Thủ!');
    kaiVo('kaiR');
    sfx('dShield', { pos: to.clone(), vol: 0.8 });
    if (CHAMP && isMe(o.p) && P.state !== 'dead') { addShield(CFG.player.hp * 0.35, 5); toast("Kai'Sa che chắn cho bạn!", '#e8a0ff'); }
  },
  // giải xong cơ chế Nuốt Ánh Sáng: loạt Mưa Icathia khổng lồ lên Bel'Veth
  bar(o) {
    const e = enemyBy(o.tg);
    kaiPlay('Kaisa_Spell1.anm', { loop: false, T: 0.8 });
    kaiSay('Giờ thì chết đi!');
    kaiVo('kaiR');
    if (!e) return;
    for (let k = 0; k < 24; k++) after(0.05 * k, () => { if (!e.dying) kaiMissile(e, 0.5 + Math.random() * 0.3, k % 2 ? 0xff70e0 : 0xd070ff, () => kaiHit(e, e.maxHp * 0.0025)); });
  },
  // phá xong 4 Lõi Hư Không: Bản Năng Sát Thủ lao tới Bel'Veth + loạt đạn kết liễu (chủ phòng gọi killEnemy sau 2.2s)
  fin(o) {
    const e = enemyBy(o.tg);
    if (!e) return;
    const away = new THREE.Vector3(KAI.pos.x - e.pos.x, 0, KAI.pos.z - e.pos.z);
    if (away.lengthSq() < 0.01) away.set(0, 0, 1);
    const to = e.pos.clone().setY(0).addScaledVector(away.normalize(), e.def.r + 4);
    boom(kaiChest(), 1.8, 0xd070ff);
    KAI.pos.copy(to); KAI.tx = to.x; KAI.tz = to.z;
    KAI.tyaw = Math.atan2(e.pos.x - to.x, e.pos.z - to.z);
    KAI.busyT = 2.6;
    pillar(to, 0xd070ff, 12, 1.4, 1);
    kaiPlay('Spell4_Out', { loop: false, T: 1.2 });
    kaiSay("Kết thúc rồi, Bel'Veth!");
    kaiVo('kaiR');
    after(0.7, () => { for (let k = 0; k < 30; k++) after(0.04 * k, () => { if (!e.dying) kaiMissile(e, 0.35 + Math.random() * 0.25, k % 2 ? 0xff70e0 : 0xd070ff); }); });
    after(2.0, () => { if (e.dying) return; pillar(e.pos, 0xff70e0, 34, e.def.r * 1.4, 1.6); boom(vChest(e), 8, 0xff70e0); shake(0.8); });
  },
};
function kaiCast(s, o) {
  KSK[s](o);
  if (NET.on && isHost()) netEv({ ...o, k: 'vak', s });
}
// chủ phòng: AI Kai'Sa — đi theo tướng gần nhất, bắn quái / ưu tiên boss, cứu người sắp gục, đứng Bệ Ấn khi Bel'Veth nuốt ánh sáng
function kaiThink(dt) {
  if (!KAI.on || !KAI.root) return;
  for (const k in KAI.skT) KAI.skT[k] -= dt;
  KAI.atkT -= dt;
  if (KAI.bound) { KAI.moving = false; return; } // xúc tu Hư Không trói (Tim Hư Không)
  const TG = targetList().filter((t) => t.live && inAbyss(t.pos));
  const live = enemies.filter((e) => !e.dying && inAbyss(e.pos));
  const boss = live.find((e) => e.def.vb);
  // chỗ muốn đứng
  let want = null;
  if (ABY.devour) {
    // giữ bệ đang đứng tới khi xong; chọn bệ chưa xong, ít người đứng nhất
    let bj = KAI.ped >= 0 && ABY.ped[KAI.ped] < PED_T ? KAI.ped : -1;
    if (bj < 0) {
      const busy = (j) => targetList().some((t) => t.live && horizDist(t.pos, APED[j]) < 3);
      for (let j = 0; j < 3; j++) if (ABY.ped[j] < PED_T && (bj < 0 || (busy(bj) && !busy(j)) || (busy(bj) === busy(j) && ABY.ped[j] < ABY.ped[bj]))) bj = j;
    }
    if (bj < 0) bj = 0;
    KAI.ped = bj;
    want = new THREE.Vector3(APED[bj].x, 0, APED[bj].z);
  } else {
    KAI.ped = -1;
    const anc = nearestTarget(TG, KAI.pos);
    if (anc.ok) {
      const away = boss ? new THREE.Vector3(anc.pos.x - boss.pos.x, 0, anc.pos.z - boss.pos.z) : new THREE.Vector3(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
      if (away.lengthSq() < 0.01) away.set(0, 0, 1);
      away.normalize();
      want = anc.pos.clone().setY(0).addScaledVector(away, boss ? 4 : 3).addScaledVector(new THREE.Vector3(away.z, 0, -away.x), 4.5);
      const kd = 6 + boss?.def.r * 2; // giữ ngoài tầm cận chiến của boss (Bel'Veth to gấp đôi)
      if (boss && horizDist(want, boss.pos) < kd) want = boss.pos.clone().setY(0).addScaledVector(new THREE.Vector3(want.x - boss.pos.x, 0, want.z - boss.pos.z).normalize(), kd);
    }
  }
  KAI.moving = false;
  if (want && KAI.busyT <= 0) {
    const dx = want.x - KAI.pos.x, dz = want.z - KAI.pos.z, d = Math.hypot(dx, dz);
    if (d > 45) { KAI.pos.copy(want); boom(KAI.pos.clone().setY(1.2), 1.6, 0xd070ff); } // tụt lại quá xa: dịch chuyển
    else if (d > 1.2) {
      const spd = Math.min(d, (ABY.ph === 'escape' ? 8.5 : 7) * dt);
      KAI.pos.x += (dx / d) * spd; KAI.pos.z += (dz / d) * spd;
      KAI.tyaw = Math.atan2(dx, dz);
      KAI.moving = true;
    }
    pushOut(KAI.pos, 0.5);
  }
  if (KAI.busyT > 0 || ABY.ph === 'throne' || ABY.ph === 'flee') return;
  if (ABY.devour && KAI.ped >= 0 && horizDist(KAI.pos, APED[KAI.ped]) < 2.4) ABY.ped[KAI.ped] += dt * 0.6; // cùng kích Bệ Ấn (chậm hơn tướng)
  // R: cứu đồng đội dưới 35% máu
  if (KAI.skT.r <= 0) {
    const low = [{ id: NET.on ? NET.id : null, pos: P.pos, hp: P.state === 'dead' ? 0 : P.hp / CFG.player.hp }];
    if (NET.on) for (const av of NET.remotes.values()) if (av.st && !av.st.d && av.obj.visible) low.push({ id: av.id, pos: av.obj.position, hp: av.st.hp / (av.st.mh || 1) });
    const t = low.find((x) => x.hp > 0 && x.hp < 0.35 && inAbyss(x.pos));
    if (t) {
      KAI.skT.r = 28;
      const to = t.pos.clone().setY(0).add(new THREE.Vector3(1.5, 0, 1.5));
      pushOut(to, 0.5);
      return kaiCast('r', { p: t.id, to: rnd2(to) });
    }
  }
  if (!live.length) return;
  const near = live.filter((e) => horizDist(e.pos, KAI.pos) < 22).sort((a, b) => horizDist(a.pos, KAI.pos) - horizDist(b.pos, KAI.pos));
  if (KAI.skT.w <= 0 && boss && horizDist(boss.pos, KAI.pos) < 36 && bossTakeMult(boss)) {
    KAI.skT.w = 13;
    return kaiCast('w', { tg: boss.nid, yw: r2(Math.atan2(boss.pos.x - KAI.pos.x, boss.pos.z - KAI.pos.z)) });
  }
  if (KAI.skT.q <= 0 && near.length) { KAI.skT.q = 9; return kaiCast('q', { tg: near.slice(0, 5).map((e) => e.nid) }); }
  if (KAI.atkT <= 0) {
    const tg = boss && horizDist(boss.pos, KAI.pos) < 26 && bossTakeMult(boss) ? boss : near[0];
    if (tg) { KAI.atkT = 0.95; kaiCast('atk', { tg: tg.nid }); }
  }
}
// mỗi frame (mọi máy): vị trí, anim, nhãn
function updateKai(dt) {
  if (!KAI.root || !KAI.on) return;
  KAI.busyT -= dt;
  if (!baseAuth()) {
    const k = 1 - Math.exp(-8 * dt), ox = KAI.pos.x, oz = KAI.pos.z;
    if (Math.hypot(KAI.tx - ox, KAI.tz - oz) > 12) KAI.pos.set(KAI.tx, 0, KAI.tz);
    else { KAI.pos.x += (KAI.tx - ox) * k; KAI.pos.z += (KAI.tz - oz) * k; }
    KAI.moving = Math.hypot(KAI.pos.x - ox, KAI.pos.z - oz) / Math.max(dt, 1e-4) > 0.6;
  }
  KAI.yaw = lerpAngle(KAI.yaw, KAI.tyaw, 1 - Math.exp(-10 * dt));
  KAI.root.position.copy(KAI.pos);
  KAI.root.rotation.y = KAI.yaw;
  if (KAI.bound) { // bị trói: đứng giãy, xúc tu quấn quanh
    KAI.moving = false;
    kaiPlay('Channel', { speed: 0.5 });
    const g = KAI.binds;
    if (g) {
      KAI.bindT += dt;
      g.position.set(KAI.pos.x, 0, KAI.pos.z);
      g.scale.y = Math.min(1, KAI.bindT / 0.5);
      for (const t of g.children) t.rotation.y = 0.12 * Math.sin(gameTime * 3 + t.userData.ph);
      if (Math.random() < dt * 8) emit(KAI.pos.clone().setY(0.4 + Math.random() * 2.2), { n: 1, color: 0x9a3aff, color2: 0xff70e0, speed: 0.8, up: 1, life: [0.3, 0.6], size: 0.3 });
    }
  } else if (KAI.busyT <= 0) kaiPlay(KAI.moving ? 'Run_Base' : 'Idle1_Base', { fade: 0.2 });
  KAI.mixer.update(dt);
  KAI.label.position.set(KAI.pos.x, KAI.h + 0.7, KAI.pos.z);
  KAI.label.visible = !VC.on;
  if (Math.random() < dt * 3) emit(KAI.pos.clone().setY(0.3 + Math.random() * 2), { n: 1, color: 0xd070ff, speed: 0.6, up: 1, life: [0.4, 0.8], size: 0.25 });
}

// ---------- Bel'Veth + Rek'Sai Nữ Hoàng: kỹ năng (chạy ở mọi máy, tham số do chủ phòng chọn trong VPLAN) ----------
const inIsle = (p, id, m = 0) => horizDist(p, AISL[id]) < AISL[id].r - m;
function clampIsle(p, id, m = 2) {
  const I = AISL[id], dx = p.x - I.x, dz = p.z - I.z, d = Math.hypot(dx, dz), R = I.r - m;
  if (d > R) { p.x = I.x + (dx / d) * R; p.z = I.z + (dz / d) * R; }
  return p;
}
function abyCorAdd(v) { if (ABY.on && CHAMP && P.state !== 'dead' && inAbyss(P.pos)) ABY.cor = THREE.MathUtils.clamp(ABY.cor + v, 0, 100); }
// độ dài tia từ p theo dir (đã chuẩn hoá) tới mép đảo id, cách mép m
function rayIsle(p, dir, id, m = 2) {
  const I = AISL[id], R = I.r - m, ox = p.x - I.x, oz = p.z - I.z, b = ox * dir.x + oz * dir.z, D = b * b - (ox * ox + oz * oz - R * R);
  return D > 0 ? Math.max(0, -b + Math.sqrt(D)) : 0;
}
// điểm ngẫu nhiên trên đảo id (cách mép m)
function randIsle(id, m = 3) { const I = AISL[id], a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (I.r - m); return new THREE.Vector3(I.x + Math.sin(a) * r, 0, I.z + Math.cos(a) * r); }
// gai Hư Không trồi lên: cả dải gai = 1 InstancedMesh (1 lần vẽ). pts = [[x, z, cỡ]], hiện sau delay, giữ T giây rồi thụt xuống
function spikeBand(pts, col, { delay = 0, T = 1.2, h = 3 } = {}) {
  if (!pts.length) return;
  const mat = new THREE.MeshStandardMaterial({ color: 0x3a1a5a, emissive: col, emissiveIntensity: 0.8, roughness: 0.4, flatShading: true });
  const m = new THREE.InstancedMesh(VSPIKE_GEO, mat, pts.length), o3 = new THREE.Object3D();
  pts.forEach(([x, z, s = 1], i) => {
    o3.position.set(x, 0, z);
    o3.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5);
    o3.scale.set(0.45 * s, h * s * (0.7 + Math.random() * 0.6), 0.45 * s);
    o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
  });
  m.computeBoundingSphere();
  m.scale.y = 0.01; m.visible = false;
  scene.add(m);
  const D = dobj({ upd: () => {
    const t = D.t - delay;
    if (t < 0) return true;
    m.visible = true;
    m.scale.y = Math.max(0.01, t < 0.1 ? t / 0.1 : t > T ? 1 - (t - T) / 0.35 : 1);
    return t < T + 0.35;
  }, end: () => { scene.remove(m); mat.dispose(); m.dispose(); } });
}
// cung tròn đơn vị trong mặt phẳng xz (góc theo yaw: x = sin, z = cos): wall = bức tường cao 1, không thì dải mỏng sát đất
function yawArcGeo(y0, L, seg = 72, wall = false) {
  const pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = y0 + (L * i) / seg, s = Math.sin(a), c = Math.cos(a);
    if (wall) pos.push(s, 0, c, s, 1, c); else pos.push(s * 0.965, 0, c * 0.965, s, 0, c);
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
Object.assign(VSK, {
  // Rek'Sai — Đào Ngầm: chui xuống đất, trồi lên dưới chân mục tiêu, hất tung
  rqDig(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 4.2 * RQ_K, col = 0xff7a3a, T = 1.6, from = e.pos.clone();
    e.busyT = T + 0.7; cancelCast(e); e.vImmT = T;
    playE(e, 'RekSai_spell2.anm', { loop: false, fade: 0.08, restart: true });
    emit(e.pos.clone().setY(0.4), { type: 'smoke', n: 10, color: 0x6a4a3a, speed: 3, flat: true, up: 1, life: [0.5, 1], size: 1, sizeEnd: 2.5, alpha: 0.5 });
    sfx('dRumble', { pos: e.pos.clone(), vol: 0.8 });
    warnAt(teleCircle(p, R, col), T);
    const D = dobj({ upd: () => {
      const k = Math.min(1, D.t / T);
      e.model.position.y = -e.def.h * Math.min(1, D.t / 0.3);
      if (!e.ghost) e.pos.lerpVectors(from, p, THREE.MathUtils.smootherstep(k, 0, 1));
      if (Math.random() < 0.7) emit(e.pos.clone().setY(0.2), { type: 'smoke', n: 1, color: 0x7a5a40, speed: 1.5, flat: true, up: 1, life: [0.4, 0.7], size: 0.8, sizeEnd: 1.8, alpha: 0.5 });
      if (k < 1 && !e.dying) return true;
      if (e.dying) return false;
      e.model.position.y = 0;
      playE(e, 'Spell2_Knockup', { loop: false, fade: 0.05, restart: true });
      groundSlam(p.clone().setY(0.3), R * 0.9, col);
      shockwave(p, R * 1.3, col, 0.5);
      emit(p.clone().setY(0.5), { type: 'star', n: 20, color: col, color2: 0xffd080, speed: 8, up: 10, grav: 16, life: [0.4, 0.8], size: 0.45 });
      sfx('boom', { pos: p.clone(), vol: 0.8 });
      if (horizDist(P.pos, p) < 25) shake(0.35);
      if (hitMe(p, R)) hurtPlayer(Dm(e, 1.3), { knock: true });
      return false;
    }, end: () => { e.model.position.y = 0; } });
  },
  // Rek'Sai — Tiếng Thét Hư Không: hình quạt, tăng mạnh Ăn Mòn
  rqShriek(e, o) {
    const range = 12 * RQ_K, half = 0.7, col = 0xff9a5a;
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell1', 1.2, { speed: 2.0 / 1.6, rec: 0.3, tele: teleCone(e.pos, o.yw, range, half, col), teleT: 0.8, hits: [[0.8, () => {
      emit(vChest(e), { n: 44, dir: dirOf(o.yw), cone: half, color: col, color2: 0xb050ff, speed: 20 * RQ_K, life: [0.3, 0.6], size: 0.7, sizeEnd: 2.4, drag: 1 });
      sfx('vRoar', { pos: e.pos.clone(), vol: 1 });
      if (playerHittable() && P.state !== 'air' && inCone(P.pos, e.pos, o.yw, range, half)) { hurtPlayer(Dm(e, 0.8)); abyCorAdd(15); toast('+15 Ăn Mòn', '#d080ff'); }
    }]] });
  },
  // Rek'Sai — Gọi Bầy: bọ Hư Không trồi lên quanh mình
  rqBrood(e) {
    startCast(e, 'Spell3', 1.2, { rec: 0.2, hits: [[0.6, () => {
      shockwave(e.pos, 7 * RQ_K, 0xff7a3a, 0.5);
      sfx('growl', { pos: e.pos.clone(), vol: 0.9 });
      if (e.ghost) return;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 4));
        clampIsle(p, 2);
        makeEnemy(i < 3 ? 'v_grub' : 'v_mite', p, aLv()).owner = e;
      }
    }]] });
  },
  // Bel'Veth — Hư Không Trỗi Dậy: lướt xuyên cả Ngai 2 lần (pha 2: 3, pha 3: 4), mỗi đường lướt có cảnh báo, trúng khi nó lướt qua
  bq(e, o) {
    const col = 0xc060ff, W = 1.8 * BEL_K, GAP = 1.15;
    e.busyT = 0.9 + o.to.length * GAP; cancelCast(e);
    let from = e.pos.clone().setY(0);
    o.to.forEach(([x, z], i) => {
      const to = new THREE.Vector3(x, 0, z), f = from.clone(), dir = to.clone().sub(f), len = Math.max(0.5, dir.length());
      dir.normalize();
      const T0 = 0.1 + i * GAP, DT = Math.min(0.45, 0.12 + len / 260), yaw = Math.atan2(dir.x, dir.z);
      after(T0, () => {
        if (e.dying) return;
        warnAt(teleLine(f, dir, len, W, col), 0.65);
        e.root.rotation.y = yaw;
        playE(e, e.def.p3 ? 'Spell1_ult_in.anm' : 'Spell1_In', { loop: false, fade: 0.05, restart: true, speed: 0.45 });
      });
      after(T0 + 0.65, () => {
        if (e.dying) return;
        e.root.rotation.y = yaw;
        playE(e, e.def.p3 ? 'Run_Ult.anm' : 'Run_Combat.anm', { fade: 0.05, speed: 2.5 });
        sfx('belSQ', { pos: f.clone(), vol: 0.9, minGap: 0.1 });
        ribbon([f.clone().setY(1.3 * BEL_K), to.clone().setY(1.3 * BEL_K)], 1.6 * BEL_K, col, 0.55);
        shockwave(f, 2.5 * BEL_K, col, 0.3);
        let hit = false;
        const cur = new THREE.Vector3();
        const D = dobj({ upd: () => {
          const k = Math.min(1, D.t / DT), s = THREE.MathUtils.smoothstep(k, 0, 1);
          cur.lerpVectors(f, to, s);
          if (!e.ghost && !e.dying) e.pos.copy(cur);
          emit(cur.clone().setY(0.8 + Math.random() * 2.5 * BEL_K), { n: 3, color: col, color2: 0xffffff, speed: 2, up: 1, life: [0.25, 0.5], size: 0.8, sizeEnd: 0.1 });
          if (!hit && playerHittable() && P.state !== 'air' && segHit(P.pos, f, dir, len * s, W + CFG.player.radius)) { hit = true; hurtPlayer(Dm(e, 0.9)); sfx('belSQHit', { vol: 0.8 }); }
          if (k < 1 && !e.dying) return true;
          shockwave(to, 3 * BEL_K, col, 0.35);
          emit(to.clone().setY(1), { type: 'star', n: 16, color: col, color2: 0xffffff, speed: 8, up: 3, life: [0.3, 0.6], size: 0.5 });
          if (!e.dying) playE(e, e.anims.idle, { fade: 0.15 });
          return false;
        } });
      });
      from = to;
    });
  },
  // Bel'Veth — Trên Và Dưới: quất đuôi thẳng phía trước, hất tung
  bw(e, o) {
    const dir = dirOf(o.yw), from = e.pos.clone().setY(0), len = (e.def.p2 ? 27 : 21) * BEL_K, half = 2.6 * BEL_K, col = 0xb050ff;
    e.root.rotation.y = o.yw;
    startCast(e, e.def.p3 ? 'Spell2_Ult_0.anm' : 'Spell2_0', 1.4, { speed: 0.5, rec: 0.35, tele: teleLine(from, dir, len, half, col), teleT: 0.85, hits: [[0.85, () => {
      for (let i = 0; i <= 18; i++) { const p = from.clone().addScaledVector(dir, (i / 18) * len); after(i * 0.02, () => { boom(p.clone().setY(0.5), 2.4 * BEL_K, col, { scorch: i % 2 === 0, smoke: false }); emit(p.clone().setY(0.3), { n: 5, color: col, color2: 0xffffff, speed: 3, up: 7, life: [0.3, 0.6], size: 0.4 }); }); }
      sfx('belSW', { pos: e.pos.clone(), vol: 0.9 });
      if (horizDist(P.pos, e.pos) < 25) shake(0.3);
      if (playerHittable() && P.state !== 'air' && segHit(P.pos, from, dir, len, half + CFG.player.radius)) { hurtPlayer(Dm(e, 1.15), { knock: true }); sfx('belSWk', { vol: 0.9 }); }
    }]] });
  },
  // Bel'Veth — Vòng Xoáy Hoàng Gia: xoay tại chỗ, chém liên tục quanh mình
  be(e) {
    const R = (e.def.p2 ? 11 : 8.5) * BEL_K, col = 0xd070ff, at = e.pos.clone();
    startCast(e, e.def.p3 ? 'Spell3_attack_fast_ult.anm' : 'Spell3_attack_slow.anm', 2.2, { speed: 1, rec: 0.3, tele: teleCircle(at, R, col), teleT: 0.6,
      hits: [0.6, 0.95, 1.3, 1.65, 2.0].map((t) => [t, () => {
        shockwave(at, R, col, 0.3);
        emit(at.clone().setY(1.2), { n: 24, color: col, color2: 0xffffff, speed: 14 * BEL_K, flat: true, life: [0.2, 0.4], size: 0.5, drag: 2 });
        sfx('belSE', { pos: at.clone(), vol: 0.6, minGap: 0.1 });
        if (hitMe(at, R)) { hurtPlayer(Dm(e, 0.32)); sfx('belSEHit', { vol: 0.6, minGap: 0.1 }); }
      }]) });
  },
  // Bel'Veth — San Hô Tím: ném 3 khối san hô, rơi xuống thành vũng Hư Không
  br(e, o) {
    const col = 0xb070ff, R = 3.8 * BEL_K;
    startCast(e, 'Channel_Wndup', 1.0, { rec: 0.2, hits: [[0.5, () => {
      o.to.forEach(([x, z]) => {
        const p = new THREE.Vector3(x, 0, z);
        warnAt(teleCircle(p, R, col), 1.0);
        lob(vChest(e).setY(e.def.h * 0.8), p, 1.0, col, 0.7, () => {
          boom(p.clone().setY(0.6), R, col);
          vSpikes(p, R * 0.7, col);
          hazard(p, R, 9, Dm(e, 0.35), col, 'acid');
          if (hitMe(p, R)) hurtPlayer(Dm(e, 0.7));
        }, { h: 8 * BEL_K });
      });
    }]] });
  },
  // Bel'Veth — Sinh Sản: san hô nở ra bọ Hư Không
  bsw(e) {
    startCast(e, 'Channel_Wndup', 1.0, { rec: 0.2, hits: [[0.5, () => {
      magicBurst(vChest(e), 0xb050ff, 1.6);
      sfx('belSpawn', { pos: e.pos.clone(), vol: 0.9 });
      if (e.ghost) return;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 3));
        clampIsle(p, 4);
        makeEnemy(i === 0 ? 'v_spawn' : 'v_mite', p, aLv()).owner = e;
      }
    }]] });
  },
  // Bel'Veth — Gai Hư Không: 8 (pha 2: 12) tia gai trồi từ chân nó toả ra tới mép Ngai, hất tung. Pha 3: thêm loạt thứ 2 xen kẽ
  bSpear(e, o) {
    const col = 0xe070ff, at = e.pos.clone().setY(0), half = 1.9, TT = 1.1, STEP = 4, n = o.n;
    startCast(e, 'Channel_Wndup', TT + (o.two ? 1.1 : 0.4), { speed: 1.03 / TT, rec: 0.3 });
    const burst = (y0, delay) => {
      const dirs = [], lens = [];
      for (let i = 0; i < n; i++) { const d = dirOf(y0 + (i / n) * Math.PI * 2); dirs.push(d); lens.push(Math.max(8, rayIsle(at, d, 4, 1))); }
      after(delay, () => { if (!e.dying) dirs.forEach((d, i) => warnAt(teleLine(at, d, lens[i], half, col), TT)); });
      const maxL = Math.max(...lens), NB = Math.ceil(maxL / STEP);
      let hit = false;
      after(delay + TT, () => {
        if (e.dying) return;
        sfx('belSWk', { pos: at.clone(), vol: 0.9 });
        if (horizDist(P.pos, at) < 60) shake(0.35);
        for (let b = 0; b < NB; b++) {
          const d0 = 2 + b * STEP, d1 = d0 + STEP;
          after(b * 0.05, () => {
            const pts = [];
            dirs.forEach((d, i) => { if (d0 > lens[i]) return; for (let k = 0; k < 2; k++) { const r = d0 + Math.random() * STEP, j = (Math.random() - 0.5) * half * 1.4; pts.push([at.x + d.x * r + d.z * j, at.z + d.z * r - d.x * j, 0.8 + Math.random() * 0.6]); } });
            spikeBand(pts, col, { T: 0.9, h: 3.2 });
            if (b % 2 === 0) dirs.forEach((d, i) => { if (d0 <= lens[i]) emit(at.clone().addScaledVector(d, d0).setY(0.4), { n: 3, color: col, color2: 0xffffff, speed: 3, up: 6, life: [0.3, 0.6], size: 0.4 }); });
            if (hit || !playerHittable() || P.state === 'air') return;
            const dx = P.pos.x - at.x, dz = P.pos.z - at.z, dist = Math.hypot(dx, dz);
            if (dist < d0 - 0.5 || dist > d1 + 0.5) return;
            if (dirs.some((d, i) => dist <= lens[i] + 1 && Math.abs(-dx * d.z + dz * d.x) < half + CFG.player.radius && dx * d.x + dz * d.z > 0)) { hit = true; hurtPlayer(Dm(e, 0.95), { knock: true }); }
          });
        }
      });
    };
    burst(o.yw, 0);
    if (o.two) burst(o.yw + Math.PI / n, 1.0);
  },
  // Bel'Veth — Sóng Thủy Triều: 3 (pha 2: 4) vòng sóng tím lan ra hết Ngai, mỗi vòng có 1 khe hở — chạy vào khe hoặc nhảy qua
  bTide(e, o) {
    const col = 0x8a6aff, at = e.pos.clone().setY(0), SPD = 15, W = 1.6, GW = 0.75, MAXR = AISL[4].r * 2.2;
    startCast(e, e.def.p3 ? 'Spell3_noattack_ult.anm' : 'Spell3_noattack.anm', 1.0 + o.g.length * 0.9, { rec: 0.3, tele: teleCircle(at, e.def.r + 4, col), teleT: 0.9 });
    o.g.forEach((g, w) => after(0.9 + w * 1.0, () => {
      if (e.dying) return;
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
      const wallMat = new THREE.MeshBasicMaterial({ color: 0xc8a0ff, transparent: true, opacity: 0.35, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(yawArcGeo(g + GW / 2, Math.PI * 2 - GW), mat), wall = new THREE.Mesh(yawArcGeo(g + GW / 2, Math.PI * 2 - GW, 72, true), wallMat);
      ring.position.set(at.x, 0.1, at.z); wall.position.set(at.x, 0, at.z);
      scene.add(ring, wall);
      groundSlam(at.clone().setY(0.3), 3 * BEL_K, col);
      sfx('belSE', { pos: at.clone(), vol: 0.7, minGap: 0.1 });
      let hit = false;
      const D = dobj({ upd: () => {
        const r = 2 + D.t * SPD;
        ring.scale.set(r, 1, r); wall.scale.set(r, 1.8, r);
        const f = Math.min(1, (MAXR - r) / 8);
        mat.opacity = 0.85 * f; wallMat.opacity = 0.35 * f;
        if (Math.random() < 0.6) { const a = g + GW / 2 + Math.random() * (Math.PI * 2 - GW); emit(new THREE.Vector3(at.x + Math.sin(a) * r, 0.5, at.z + Math.cos(a) * r), { n: 1, color: col, color2: 0xffffff, speed: 1, up: 3, life: [0.3, 0.6], size: 0.5 }); }
        if (!hit && playerHittable() && P.state !== 'air') {
          const dx = P.pos.x - at.x, dz = P.pos.z - at.z;
          if (Math.abs(Math.hypot(dx, dz) - r) < W + CFG.player.radius && Math.abs(angDiff(Math.atan2(dx, dz), g)) > GW / 2) { hit = true; hurtPlayer(Dm(e, 0.7), { knock: true }); abyCorAdd(6); }
        }
        return r < MAXR;
      }, end: () => { scene.remove(ring, wall); ring.geometry.dispose(); wall.geometry.dispose(); mat.dispose(); wallMat.dispose(); } });
    }));
  },
  // Bel'Veth — Đuôi Quét: tia đuôi dài quét 1 cung 150° (pha 2: 2 tia ngược nhau)
  bSweep(e, o) {
    const col = 0xff60c0, L = 24 * BEL_K, half = 1.8 * BEL_K, SW = 2.6, TT = 1.1, DUR = 1.5, at = e.pos.clone().setY(0);
    const a0 = o.yw - (o.sd * SW) / 2;
    e.root.rotation.y = o.yw;
    startCast(e, e.def.p3 ? 'Attack_Ult_superfast_loopmultiples1.anm' : 'AttackSwipe2.anm', TT + DUR, { rec: 0.3, tele: teleCone(at, o.yw, L, SW / 2, col), teleT: TT });
    if (o.two) warnAt(teleCone(at, o.yw + Math.PI, L, SW / 2, col), TT);
    const beams = [], mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(half * 2, L).rotateX(-Math.PI / 2).translate(0, 0.25, L / 2);
    for (let i = 0; i < (o.two ? 2 : 1); i++) { const g = new THREE.Mesh(geo, mat); g.position.copy(at); g.visible = false; scene.add(g); beams.push(g); }
    let hit = false;
    const D = dobj({ upd: () => {
      const t = D.t - TT;
      if (e.dying) return false;
      if (t < 0) return true;
      const k = Math.min(1, t / DUR), yaw = a0 + o.sd * SW * THREE.MathUtils.smoothstep(k, 0, 1);
      mat.opacity = 0.75 * Math.min(1, t * 8, (DUR + 0.2 - t) * 5);
      beams.forEach((b, i) => {
        b.visible = true; b.rotation.y = yaw + i * Math.PI;
        const d = dirOf(b.rotation.y);
        if (Math.random() < 0.8) emit(at.clone().addScaledVector(d, Math.random() * L).setY(0.6), { n: 1, color: col, color2: 0xffffff, speed: 2, up: 4, life: [0.25, 0.5], size: 0.5 });
        if (!hit && playerHittable() && P.state !== 'air' && segHit(P.pos, at, d, L, half + CFG.player.radius)) { hit = true; hurtPlayer(Dm(e, 1.0), { knock: true }); sfx('belSWk', { vol: 0.8 }); }
      });
      if (!e.ghost) e.root.rotation.y = yaw;
      return t < DUR + 0.2;
    }, end: () => { for (const b of beams) scene.remove(b); geo.dispose(); mat.dispose(); } });
  },
  // Bel'Veth — Vực Hút: xoáy Hư Không kéo mọi tướng về phía nó 2.8s rồi nổ quanh mình
  bPull(e) {
    const col = 0x9a3aff, at = e.pos.clone().setY(0), TT = 2.8, R = 7.5 * BEL_K, PR = 60;
    startCast(e, 'Channel_In', TT + 0.6, { rec: 0.4, tele: teleCircle(at, R, col), teleT: TT, hits: [[TT, () => {
      boom(at.clone().setY(1.5), R * 0.8, col);
      groundSlam(at.clone().setY(0.3), R * 0.9, col);
      shockwave(at, R * 1.4, 0xff70e0, 0.6);
      const pts = [];
      for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, r = R * (0.4 + Math.random() * 0.6); pts.push([at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, 1 + Math.random()]); }
      spikeBand(pts, col, { T: 1.0, h: 3.5 });
      sfx('belSR2', { pos: at.clone(), vol: 0.9 });
      if (horizDist(P.pos, at) < 60) shake(0.5);
      if (hitMe(at, R)) { hurtPlayer(Dm(e, 1.5), { knock: true }); abyCorAdd(10); }
    }]] });
    const vort = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: TEX.rune, color: col, transparent: true, opacity: 0, blending: ADD, depthWrite: false }));
    vort.rotation.x = -Math.PI / 2; vort.position.set(at.x, 0.09, at.z); vort.scale.setScalar(R * 1.1);
    scene.add(vort);
    const D = dobj({ upd: (dt) => {
      const t = D.t;
      vort.material.opacity = Math.min(0.7, t * 0.6) * (t > TT ? Math.max(0, 1 - (t - TT) * 3) : 1);
      vort.rotation.z += dt * (1 + t * 2);
      if (t < TT && !e.dying) {
        for (let i = 0; i < 2; i++) { const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 40, p = new THREE.Vector3(at.x + Math.sin(a) * r, 0.4 + Math.random() * 2, at.z + Math.cos(a) * r); emit(p, { n: 1, dir: at.clone().setY(1).sub(p).normalize(), cone: 0.05, speed: 14, color: col, color2: 0xff70e0, life: [0.6, 1], size: 0.5, sizeEnd: 0.1 }); }
        if (CHAMP && playerHittable() && P.state !== 'air' && inAbyss(P.pos)) {
          const dx = at.x - P.pos.x, dz = at.z - P.pos.z, d = Math.hypot(dx, dz);
          if (d < PR && d > 2) { const s = Math.min(d - 2, (3 + 3 * (1 - d / PR)) * dt); P.pos.x += (dx / d) * s; P.pos.z += (dz / d) * s; }
        }
      }
      return t < TT + 0.4;
    }, end: () => { scene.remove(vort); vort.material.dispose(); } });
  },
  // Bel'Veth — Mưa San Hô: san hô Hư Không rơi khắp Ngai (và dưới chân từng tướng)
  bRain(e, o) {
    const col = 0xc070ff, R = 2.6 * BEL_K;
    startCast(e, 'Channel_Wndup', 1.2, { rec: 0.2, hits: [[0.5, () => { magicBurst(vChest(e), col, 2); pillar(e.pos, col, 34, 1.6, 0.9); sfx('belSpawn', { pos: e.pos.clone(), vol: 0.8 }); }]] });
    o.to.forEach(([x, z], i) => after(0.5 + i * 0.11, () => {
      const p = new THREE.Vector3(x, 0, z);
      warnAt(teleCircle(p, R, col), 1.1);
      lob(p.clone().add(new THREE.Vector3(0, 45, 5)), p.clone().setY(0.5), 1.1, col, 0.9, () => {
        boom(p.clone().setY(0.6), R, col, { smoke: false });
        emit(p.clone().setY(0.4), { type: 'star', n: 8, color: col, color2: 0xffffff, speed: 6, up: 5, life: [0.3, 0.6], size: 0.4 });
        if (hitMe(p, R)) { hurtPlayer(Dm(e, 0.55)); abyCorAdd(4); }
      }, { h: 2 });
    }));
  },
  // Bel'Veth phase 2 — Thủy Triều Tím: biển tím dâng phủ Ngai, chỉ 4 đảo nổi an toàn
  bFlood(e) {
    banner('THỦY TRIỀU TÍM — đứng lên 4 ĐẢO NỔI!', 3);
    bossVo(e, 'belVo2', 0.8);
    sfx('belSR2', { vol: 0.8 });
    for (const f of AFLOAT) warnAt(teleCircle(new THREE.Vector3(f.x, 0.4, f.z), f.r, 0x7dffb0), 3);
    const W = AFX.flood, I = AISL[4];
    W.visible = true;
    let acc = 0;
    const D = dobj({ upd: (dt) => {
      const t = D.t, on = t > 3 && t < 9;
      W.material.opacity = t < 3 ? 0.08 + 0.06 * Math.sin(t * 10) : t < 9 ? Math.min(0.5, (t - 3) * 1.2) : Math.max(0, 0.5 - (t - 9) * 0.8);
      W.position.y = t < 3 ? 0.12 : 0.12 + 0.2 * Math.sin(t * 2);
      W.material.map.offset.x += dt * 0.05;
      for (const f of AFLOAT) f.m.material.opacity = on ? 0.6 + 0.3 * Math.sin(t * 6) : 0.25;
      if (on && Math.random() < 0.8) emit(new THREE.Vector3(I.x + (Math.random() - 0.5) * I.r * 1.6, 0.3, I.z + (Math.random() - 0.5) * I.r * 1.6), { n: 1, color: 0xb070ff, color2: 0xffffff, speed: 0.6, up: 2, life: [0.5, 1], size: 0.4 });
      if (on && CHAMP && playerHittable() && P.state !== 'air' && inIsle(P.pos, 4, -1) && !AFLOAT.some((f) => horizDist(P.pos, f) < f.r + 0.2)) {
        if ((acc += dt) >= 0.5) { acc = 0; hurtPlayer(CFG.player.hp * 0.07); abyCorAdd(4); }
      }
      if (t < 9.7) return true;
      W.visible = false;
      return false;
    } });
  },
});
Object.assign(VPLAN, {
  rqDig: (e, T) => (inIsle(T.pos, 2, 1) ? { to: rnd2(T.pos) } : false),
  rqShriek: (e, T) => ({ yw: yawTo(e, T.pos) }),
  rqBrood: (e) => (enemies.filter((o) => o.owner === e && !o.dying).length >= 8 ? false : {}),
  // lướt: nhắm 1 tướng, lướt xuyên qua tới tận mép Ngai bên kia
  bq: (e, T) => {
    const n = e.def.p3 ? 4 : e.def.p2 ? 3 : 2, L = [], m = e.def.r + 1.5;
    const TG = targetList().filter((t) => t.ok && inIsle(t.pos, 4));
    let p = e.pos.clone().setY(0);
    for (let i = 0; i < n; i++) {
      const tg = i === 0 || !TG.length ? T.pos : pick(TG).pos;
      const dir = tg.clone().setY(0).add(new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4)).sub(p);
      if (dir.lengthSq() < 1) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      dir.normalize();
      p = clampIsle(p.clone().addScaledVector(dir, Math.max(10, rayIsle(p, dir, 4, m))), 4, m);
      L.push(rnd2(p));
    }
    return { to: L };
  },
  bw: (e, T) => ({ yw: yawTo(e, T.pos) }),
  be: () => ({}),
  br: (e, T) => {
    const n = e.def.p2 ? 5 : 4, L = targetList().filter((t) => t.ok && inIsle(t.pos, 4)).slice(0, n).map((t) => rnd2(t.pos));
    while (L.length < n) { const p = clampIsle(T.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 20 * BEL_K, 0, (Math.random() - 0.5) * 20 * BEL_K)), 4, 3); L.push(rnd2(p)); }
    return { to: L };
  },
  bSpear: (e, T) => ({ yw: yawTo(e, T.pos), n: e.def.p2 ? 12 : 8, two: e.def.p3 ? 1 : 0 }),
  bTide: (e) => ({ g: Array.from({ length: e.def.p2 ? 4 : 3 }, () => r2(Math.random() * Math.PI * 2)) }),
  bSweep: (e, T) => ({ yw: yawTo(e, T.pos), sd: Math.random() < 0.5 ? 1 : -1, two: e.def.p2 ? 1 : 0 }),
  bPull: (e) => (targetList().some((t) => t.ok && horizDist(t.pos, e.pos) < 50 && horizDist(t.pos, e.pos) > 12) ? {} : false),
  bRain: (e) => {
    const L = [];
    for (const t of targetList()) if (t.ok && inIsle(t.pos, 4)) L.push(rnd2(t.pos));
    while (L.length < (e.def.p2 ? 22 : 16)) L.push(rnd2(randIsle(4, 3)));
    return { to: L.sort(() => Math.random() - 0.5) };
  },
  bsw: (e) => (enemies.filter((o) => o.owner === e && !o.dying).length >= 10 ? false : {}),
});
// Bel'Veth pha 2 (50%): nổi giận — skill mạnh hơn, Thủy Triều Tím định kỳ, vẫn anim thường
function belP2(e) {
  if (e.def.p2) return;
  e.def.p2 = true;
  e.def.speed *= 1.1; e.def.dmg *= 1.1;
  e.cdK = 0.85;
  if (!e.ghost) ABY.floodT = 8;
}
// Bel'Veth pha 3: dạng thật — to hơn, nhanh hơn, bộ anim Ult
function belP3(e) {
  belP2(e);
  if (e.def.p3) return;
  e.def.p3 = true;
  e.def.r *= 1.3; e.def.h *= 1.5; e.baseY *= 1.5;
  e.body.scale.set(1.3, 1.5, 1.3); e.body.position.y = e.baseY;
  e.bar.position.y = e.def.h + 0.45;
  e.anims = { ...e.anims, idle: 'Idle_Ult.anm', run: 'Run_Ult.anm' };
  e.def.atk = ['Attack_Ult_SlowToFast1.anm', 0.6, 0.55];
  e.def.speed *= 1.1; e.def.range += 1.2 * BEL_K; e.def.dmg *= 1.05;
  e.cdK = 0.7;
}
// Bel'Veth hết máu khi chưa được kết liễu (killEnemy, mọi máy): giữ 1 máu, chủ phòng mở pha 3 / Tim Hư Không
function belNoDie(e) {
  e.hp = 1;
  if (e.ghost || e.vm) return;
  e.mechI = e.def.vmAt.length; // bỏ các mốc pha 1–2 chưa kịp chạy
  enemyAct(e, 'vsk', { s: e.def.p3 ? 'vm_heart' : 'vm_ascend' });
}
Object.assign(VM, {
  // Rek'Sai — ĐÀO HẦM: chui xuống (bất tử), 4 Ụ Hầm trồi lên. Phá hết trong 16s -> trồi lên choáng 5s; không kịp -> hất tung cả đảo, hồi 10%, 2 cầu nối đảo sập 10s
  tunnel: {
    T: 16,
    start(e, m) {
      e.vShield = true; e.busyT = 99; cancelCast(e);
      playE(e, 'RekSai_spell2.anm', { loop: false, fade: 0.08, restart: true });
      after(0.35, () => { if (e.vm === m) { e.model.visible = false; e.bar.visible = false; } });
      groundSlam(e.pos.clone().setY(0.3), 4, 0xff7a3a);
      banner("REK'SAI ĐÀO HẦM — phá 4 Ụ Hầm trong 16 giây, không thì cầu sập!", 4);
      sfx('dRumble', { pos: e.pos.clone(), vol: 1 });
      if (e.ghost) return;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.random() * 0.6, p = new THREE.Vector3(AISL[2].x + Math.sin(a) * 20, 0, AISL[2].z + Math.cos(a) * 20);
        makeEnemy('v_mound', p, aLv()).owner = e;
      }
    },
    tick(e, m) {
      if (Math.random() < 0.15) { const o = pick(vmAdds('v_mound')); if (o) emit(o.pos.clone().setY(0.4), { type: 'smoke', n: 1, color: 0x7a5a40, speed: 2, flat: true, up: 1, life: [0.4, 0.8], size: 0.9, sizeEnd: 2, alpha: 0.5 }); }
      if (e.ghost) return;
      if (m.t > 1 && !vmAdds('v_mound').length) vmEndHost(e, true);
      else if (m.t >= this.T) vmEndHost(e, false);
    },
    end(e, m, ok) {
      e.vShield = false; e.model.visible = true; e.bar.visible = true;
      playE(e, 'Spell2_Knockup', { loop: false, fade: 0.05, restart: true });
      boom(e.pos.clone().setY(1), 4 * RQ_K, 0xff7a3a);
      shockwave(e.pos, 14 * RQ_K, 0xff7a3a, 0.8);
      if (ok) return vStun(e, 5);
      for (const o of vmAdds('v_mound')) if (!e.ghost) removeQuiet(o, true);
      banner('Ụ HẦM SỤP — CẦU ĐỔ!', 3);
      shake(0.6);
      if (CHAMP && inIsle(P.pos, 2, -1)) hurtPlayer(Dm(e, 1.2), { knock: true });
      e.busyT = 1;
      if (!e.ghost) { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.1); ABR[1].offT = ABR[2].offT = gameTime + 10; }
    },
    status: (e, m) => `ĐÀO HẦM — phá Ụ Hầm (còn ${vmAdds('v_mound').length}) · ${Math.max(0, Math.ceil(VM.tunnel.T - m.t))}s`,
  },
  // Bel'Veth — NỔI GIẬN (50%, vào pha 2): cảnh phim ngắn 'bp2' (không chữ) — gồng mình, gầm, gai trồi khắp Ngai, biển tím dâng sáng. Bất tử, sau đó belP2
  rage: {
    T: 6.5,
    start(e, m) {
      e.vImmT = 7; e.busyT = 99; cancelCast(e);
      playE(e, 'Channel_In', { loop: false, fade: 0.15, restart: true, speed: 0.6 });
      if (CHAMP && inAbyss(P.pos)) startVoidCine('bp2');
      sfx('belSR2', { pos: e.pos.clone(), vol: 0.7 });
      shockwave(e.pos, 12, 0xb050ff, 0.8);
      m.step = 0;
    },
    tick(e, m) {
      const col = 0xb050ff, at = e.pos.clone().setY(0);
      if (Math.random() < 0.6) emit(e.pos.clone().setY(Math.random() * e.def.h), { n: 1, color: col, color2: 0xff70e0, speed: 3, up: 2, life: [0.4, 0.8], size: 0.7 });
      // gồng: hạt Hư Không bị hút về người nó
      if (m.t < 2 && Math.random() < 0.8) { const a = Math.random() * 6.28, p = at.clone().add(new THREE.Vector3(Math.sin(a) * 14, 0.5 + Math.random() * 6, Math.cos(a) * 14)); emit(p, { n: 1, dir: vChest(e).sub(p).normalize(), cone: 0.05, speed: 10, color: col, color2: 0xffffff, life: [0.8, 1.2], size: 0.6, sizeEnd: 0.1 }); }
      if (m.step === 0 && m.t > 1.9) { // gầm
        m.step = 1;
        playE(e, 'Channel_Wndup', { loop: false, fade: 0.12, restart: true, speed: 0.55 });
        after(1.8, () => { if (e.vm === m && !e.dying) playE(e, 'Channel_Loop', { fade: 0.2, speed: 0.7 }); });
        bossVo(e, 'belVo2');
        sfx('belSR2', { pos: e.pos.clone(), vol: 1 });
        pillar(at.clone().addScaledVector(dirOf(e.root.rotation.y), -6), col, 46, 2.2, 2.2); // cột sáng sau lưng (không che mặt)
        boom(vChest(e), 6, 0xff70e0);
        for (let k = 0; k < 3; k++) after(k * 0.35, () => shockwave(at, 30 + k * 22, k % 2 ? 0xff70e0 : col, 1.2));
        if (CHAMP && inAbyss(P.pos)) shake(0.7);
        for (let b = 0; b < 6; b++) { // vòng gai toả ra khắp Ngai
          const pts = [], r0 = 8 + b * 6.5;
          for (let i = 0; i < 18 + b * 4; i++) { // chừa khe phía trước mặt (chỗ camera cảnh phim)
            const a = Math.random() * 6.28, r = r0 + Math.random() * 6.5, p = new THREE.Vector3(at.x + Math.sin(a) * r, 0, at.z + Math.cos(a) * r);
            if (inIsle(p, 4, 1) && Math.abs(angDiff(a, e.root.rotation.y)) > 0.75) pts.push([p.x, p.z, 0.9 + Math.random() * 0.8]);
          }
          spikeBand(pts, col, { delay: b * 0.12, T: 2.4, h: 3.6 });
        }
        const W = AFX.flood;
        W.visible = true;
        const D = dobj({ upd: () => { W.material.opacity = 0.45 * Math.sin(Math.min(1, D.t / 2.6) * Math.PI); W.material.map.offset.x += 0.002; if (D.t < 2.6) return true; W.visible = false; return false; } });
        for (const L of ALAMP) if (L.throne) L.k = 0; // đèn trên Ngai chớp tắt rồi sáng lại
      }
      if (m.step === 1 && m.t > 5.0) { m.step = 2; playE(e, e.anims.idle, { fade: 0.3 }); }
      if (!e.ghost && m.t >= this.T) vmEndHost(e, true);
    },
    end(e) { belP2(e); e.busyT = 0.3; },
    status: () => '',
  },
  // Bel'Veth — HIỆN NGUYÊN HÌNH (hết máu pha 2): cảnh phim 'bp3' (không chữ) — biến hình (Spell4), to dần, đèn Ngai nổ sét vào người, nổ lớn.
  //   Bất tử, hồi thanh máu mới, sau đó pha 3 (belP3, anim Ult)
  ascend: {
    T: 8.5,
    start(e, m) {
      e.vImmT = 9; e.busyT = 99; cancelCast(e);
      e.maxHp = Math.round(e.maxHp * BEL_P3); e.hp = e.maxHp;
      playE(e, 'Spell4', { loop: false, fade: 0.15, restart: true, speed: 0.72 });
      m.s0 = e.model.scale.x; m.step = 0;
      if (CHAMP && inAbyss(P.pos)) startVoidCine('bp3');
      sfx('belSR', { pos: e.pos.clone(), vol: 1 });
      bossVo(e, 'belR');
      pillar(e.pos.clone().addScaledVector(dirOf(e.root.rotation.y), -7), 0xb050ff, 30, 2.5, 3);
      shockwave(e.pos, 22, 0xb050ff, 1.2);
    },
    tick(e, m) {
      const col = 0xb050ff, at = e.pos.clone().setY(0), t = m.t;
      e.model.scale.setScalar(m.s0 * (1 + 0.5 * THREE.MathUtils.smootherstep(t, 0.8, 4.6)));
      if (Math.random() < 0.8) emit(e.pos.clone().setY(Math.random() * e.def.h * 1.5), { n: 1, color: col, color2: 0xff70e0, speed: 3, up: 3, life: [0.4, 0.9], size: 0.8 });
      if (t > 1.2 && t < 4.4 && Math.random() < 0.35) for (const L of ALAMP) if (L.throne) zap(new THREE.Vector3(L.x, 2.4, L.z), vChest(e).setY(e.def.h * (0.6 + 0.5 * Math.min(1, t / 4.6))), 0xd070ff, { width: 0.4, T: 0.09, branch: false });
      if (t < 4.4 && Math.random() < 0.5) { const a = Math.random() * 6.28, r = 5 + Math.random() * 10; emit(new THREE.Vector3(at.x + Math.sin(a) * r, 0.2, at.z + Math.cos(a) * r), { type: 'smoke', n: 1, color: 0x3a1a5a, speed: 1, up: 3, life: [0.8, 1.4], size: 1.5, sizeEnd: 3.5, alpha: 0.5 }); }
      if (m.step === 0 && t > 2.2) { m.step = 1; pillar(at.clone().addScaledVector(dirOf(e.root.rotation.y), -7), 0xff70e0, 40, 2, 1.6); shockwave(at, 18, 0xff70e0, 0.8); sfx('dRumble', { pos: at.clone(), vol: 1 }); if (CHAMP && inAbyss(P.pos)) shake(0.4); }
      if (m.step === 1 && t > 4.6) { // nổ khi thành hình
        m.step = 2;
        playE(e, 'Idle_Ult.anm', { fade: 0.25 });
        bossVo(e, 'belLaugh');
        sfx('belSR2', { pos: at.clone(), vol: 1 });
        boom(vChest(e), 9, 0xff70e0);
        for (let k = 0; k < 4; k++) after(k * 0.25, () => shockwave(at, 25 + k * 20, k % 2 ? 0xff70e0 : col, 1.3));
        pillar(at.clone().addScaledVector(dirOf(e.root.rotation.y), -9), col, 60, 3, 2.5); // sau lưng, không che mặt
        const pts = [];
        for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = 10 + Math.random() * 36, p = new THREE.Vector3(at.x + Math.sin(a) * r, 0, at.z + Math.cos(a) * r); if (inIsle(p, 4, 1) && Math.abs(angDiff(a, e.root.rotation.y)) > 0.6) pts.push([p.x, p.z, 1 + Math.random()]); }
        spikeBand(pts, 0xff70e0, { T: 2.5, h: 4.5 });
        emit(vChest(e), { type: 'star', n: 40, color: 0xff70e0, color2: 0xffffff, speed: 16, up: 6, life: [0.5, 1], size: 0.7, drag: 1.5 });
        if (CHAMP && inAbyss(P.pos)) shake(0.9);
      }
      if (m.step === 2 && t > 6.3) { m.step = 3; playE(e, 'Attack_Ult_SlowToFast1_pt2.anm', { loop: false, fade: 0.15, restart: true, speed: 0.8 }); sfx('belSW', { pos: at.clone(), vol: 0.8 }); }
      if (m.step === 3 && t > 7.7) { m.step = 4; playE(e, 'Idle_Ult.anm', { fade: 0.3 }); }
      if (!e.ghost && m.t >= this.T) vmEndHost(e, true);
    },
    end(e, m) { e.model.scale.setScalar(m.s0 * 1.5); belP3(e); e.busyT = 0.3; },
    status: () => '',
  },
  // Bel'Veth — TIM HƯ KHÔNG (hết máu pha 3): bất tử, 4 Lõi Hư Không trên 4 đảo nổi nuôi nó. Phá hết trong 30s -> Kai'Sa kết liễu.
  //   Nhịp tim mỗi 4s nổ dưới chân tướng. Không kịp -> tim đập lại: 50% máu mọi tướng, Bel'Veth hồi 25%, đánh hết máu lần nữa thì lặp lại.
  heart: {
    T: 30,
    start(e, m) {
      e.vShield = true; e.busyT = 99; cancelCast(e); e.hp = 1;
      shieldFx(e, true, 0xff70e0);
      playE(e, 'Channel_Loop', { loop: true, fade: 0.2 });
      banner("BEL'VETH KHÔNG CHỊU GỤC — Kai'Sa bị trói! Tự phá 4 LÕI HƯ KHÔNG trên đảo nổi!", 4.5);
      kaiBind(true);
      bossVo(e, 'belLaugh');
      sfx('belSR2', { vol: 1 });
      shockwave(e.pos, 30, 0xff70e0, 1.2);
      shake(0.5);
      m.next = 3;
      if (e.ghost) return;
      for (const f of AFLOAT) makeEnemy('v_core', new THREE.Vector3(f.x, 0, f.z), aLv(), null, { maxHp: Math.round(e.maxHp * 0.035) }).owner = e;
    },
    tick(e, m) {
      if (Math.random() < 0.35) { const o = pick(vmAdds('v_core')); if (o) zap(o.pos.clone().setY(2.2), vChest(e), 0xff70e0, { width: 0.35, T: 0.08, branch: false }); }
      if (m.t >= m.next) {
        m.next += 4;
        shockwave(e.pos, 14 * BEL_K, 0xff70e0, 0.6);
        sfx('dRumble', { pos: e.pos.clone(), vol: 0.6 });
        if (CHAMP && P.state !== 'dead' && inAbyss(P.pos)) { // nhịp tim: nổ dưới chân tướng của mình
          const p = P.pos.clone().setY(0), R = 6;
          warnAt(teleCircle(p, R, 0xff70e0), 1.2);
          after(1.2, () => { boom(p.clone().setY(0.5), R, 0xff70e0); if (hitMe(p, R)) { hurtPlayer(CFG.player.hp * 0.25); abyCorAdd(8); } });
        }
      }
      if (e.ghost) return;
      if (m.t > 1 && !vmAdds('v_core').length) vmEndHost(e, true);
      else if (m.t >= this.T) vmEndHost(e, false);
    },
    end(e, m, ok) {
      shieldFx(e, false);
      kaiBind(false);
      if (ok) {
        e.finalOk = true; e.busyT = 99; // bất tử tới khi Kai'Sa kết liễu
        banner("4 LÕI VỠ — XÚC TU ĐỨT, KAI'SA KẾT LIỄU!", 3);
        playE(e, e.anims.idle, { speed: 0.25, fade: 0.2 });
        if (baseAuth()) { kaiCast('fin', { tg: e.nid }); after(2.2, () => { if (!e.dying) { e.vShield = false; killEnemy(e, false); } }); }
        return;
      }
      e.vShield = false;
      if (!e.ghost) for (const o of vmAdds('v_core')) removeQuiet(o, true);
      banner("TIM HƯ KHÔNG ĐẬP LẠI — Bel'Veth hồi phục!", 3);
      bossVo(e, 'belVo2');
      boom(e.pos.clone().setY(3), 10, 0xff70e0);
      shake(0.7);
      if (CHAMP && P.state !== 'dead' && inAbyss(P.pos)) { hurtPlayer(CFG.player.hp * 0.5); abyCorAdd(25); }
      if (!e.ghost) e.hp = e.maxHp * 0.25;
      e.busyT = 1;
    },
    status: (e, m) => `TIM HƯ KHÔNG — phá Lõi Hư Không (còn ${vmAdds('v_core').length}) · ${Math.max(0, Math.ceil(VM.heart.T - m.t))}s`,
  },
  // Bel'Veth — NUỐT ÁNH SÁNG (20%, pha 2): khiên + đèn trên Ngai tắt + Ăn Mòn tăng nhanh. Kích đủ 3 Bệ Ấn trong 25s
  //   -> Kai'Sa bắn loạt đạn lớn, Bel'Veth choáng 7s; không kịp -> Hư Không nuốt chửng (60% máu mọi tướng, Bel'Veth hồi 10%)
  devour: {
    T: 25,
    start(e, m) {
      e.vShield = true; e.busyT = 99; cancelCast(e);
      shieldFx(e, true, 0xb050ff);
      playE(e, 'Channel_Loop', { loop: true, fade: 0.2 });
      ABY.devour = true; ABY.ped = [0, 0, 0];
      for (const L of ALAMP) if (L.throne) L.on = false;
      banner('BEL\'VETH NUỐT ÁNH SÁNG — kích 3 BỆ ẤN (đứng trên bệ) trong 25 giây!', 4.5);
      bossVo(e, 'belLaugh');
      sfx('belSR2', { vol: 1 });
    },
    tick(e, m) {
      if (Math.random() < 0.4) for (const L of ALAMP) if (L.throne) zap(new THREE.Vector3(L.x, 2, L.z), vChest(e).setY(e.def.h * 0.8), 0x7ad8ff, { width: 0.3, T: 0.08, branch: false });
      if (e.ghost) return;
      if (ABY.ped.every((v) => v >= PED_T)) vmEndHost(e, true);
      else if (m.t >= this.T) vmEndHost(e, false);
    },
    end(e, m, ok) {
      e.vShield = false; shieldFx(e, false);
      ABY.devour = false;
      for (const L of ALAMP) if (L.throne) L.on = true;
      for (const pd of APED) pillar(new THREE.Vector3(pd.x, 0, pd.z), ok ? 0x9ae8ff : 0x6a2aaa, 20, 1.4, 1.2);
      if (ok) {
        banner('3 BỆ ẤN SÁNG — KAI\'SA RA TAY!', 3);
        vStun(e, 7);
        if (baseAuth()) kaiCast('bar', { tg: e.nid });
        return;
      }
      banner('HƯ KHÔNG NUỐT CHỬNG!', 3);
      bossVo(e, 'belVo2');
      boom(e.pos.clone().setY(3), 8, 0xb050ff);
      shake(0.7);
      if (CHAMP && P.state !== 'dead' && inAbyss(P.pos)) { hurtPlayer(CFG.player.hp * 0.6); abyCorAdd(30); }
      if (!e.ghost) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.1);
      e.busyT = 1;
    },
    status: () => `NUỐT ÁNH SÁNG — Bệ Ấn: ${ABY.ped.filter((v) => v >= PED_T).length}/3 (${ABY.ped.map((v) => Math.min(100, Math.round((v / PED_T) * 100)) + '%').join(' · ')})`,
  },
});
Object.assign(VSK, {
  vm_tunnel: (e, o) => vmStart(e, 'tunnel', o),
  vm_rage: (e, o) => vmStart(e, 'rage', o),
  vm_ascend: (e, o) => vmStart(e, 'ascend', o),
  vm_heart: (e, o) => vmStart(e, 'heart', o),
  vm_devour: (e, o) => vmStart(e, 'devour', o),
});
// boss Lòng Hư Không gục (gọi từ onVoidBossDeath, mọi máy)
function onAbyBossDeath(e) {
  if (e.def.vb === 'bel') {
    ABY.devour = false;
    kaiBind(false);
    for (const L of ALAMP) if (L.throne) L.on = true;
    bossVo(e, 'belDeath');
  }
  if (!baseAuth()) return;
  for (const o of enemies) if (!o.dying && o !== e && o.owner === e) removeQuiet(o, true);
  if (e.def.vb === 'rq' && ABY.ph === 'queen') { ABY.shards = 2; ABR[2].unl = true; abyBanner('MẢNH ẤN 2/3 — cầu tới Đảo Khe Nứt đã thông!', 4); abySetPh('rifts'); }
  if (e.def.vb === 'bel' && ABY.ph === 'boss') {
    for (const o of enemies) if (!o.dying && inAbyss(o.pos) && o !== e) killEnemy(o, false);
    abySetPh('flee');
  }
}

// ---------- cảnh phim (dùng chung VC / startVoidCine của Hư Không) ----------
Object.assign(VC_SLIDES, {
  fall: { T: 16, s: [
    [0.6, 'LÒNG HƯ KHÔNG', 'Cả đội rơi xuống những hòn đảo trôi giữa biển tím — nơi ánh sáng bị nuốt dần'],
    [5.4, 'VUA PORO (vọng từ bên kia ấn)', '"Ta phải giữ ấn ở ngoài này! Thắp Đèn Băng để chống Ăn Mòn — cần thì ta ném bánh quy vào (F)!"'],
    [10.4, 'MỤC TIÊU', 'Thu 3 Mảnh Ấn trên 3 hòn đảo · đứng trong vòng sáng Đèn Băng để giảm Ăn Mòn'],
  ] },
  throne: { T: 19, s: [
    [0.6, 'NGAI HƯ KHÔNG', 'Malzahar lết tới ngai, cầu xin chủ nhân ban thêm sức mạnh…'],
    [5.0, "BEL'VETH", '"Kẻ hầu vô dụng." — Nữ Hoàng Hư Không nuốt chửng Malzahar'],
    [10.0, "KAI'SA", '"Ta đã săn chúng mười năm trong bóng tối này. Lần này… ta đi cùng các ngươi."'],
    [15.0, 'TRẬN CUỐI', "Hạ Bel'Veth · Kai'Sa chiến đấu cùng cả đội"],
  ] },
  flee: { T: 11, s: [
    [0.6, "BEL'VETH GỤC NGÃ", 'Hư Không gào thét — các hòn đảo bắt đầu sụp đổ'],
    [5.2, "KAI'SA", '"Cổng của Vua Poro đang mở ở Bờ Vực — chạy đi! Đừng nhìn lại!"'],
  ] },
  end: { T: 8, s: [[0.6, 'ĐÃ THOÁT KHỎI HƯ KHÔNG', "Vua Poro khoá ấn lần cuối · Kai'Sa ở lại canh khe nứt — thung lũng bình yên"]] },
  bp2: { T: 6.5, s: [] }, // Bel'Veth vào pha 2 (chỉ hình, không chữ)
  bp3: { T: 8.5, s: [] }, // Bel'Veth hiện nguyên hình (pha 3)
});
VC_SLIDES.win = { T: 10, s: [
  [0.6, 'PHONG ẤN', 'Vua Poro tiến vào cổng — Vương Miện Băng khoá chặt khe nứt…'],
  [4.8, 'MALZAHAR', '"Ta không thoát được… thì các ngươi cũng phải ở lại!" — sợi xích cuối cùng kéo cả đội vào Hư Không'],
] };
// camera cảnh phim Lòng Hư Không: trả [fp, a, r, h] hoặc null
function abyCineShot(k, t) {
  const fp = new THREE.Vector3();
  if (k === 'bp2' || k === 'bp3') { // cận cảnh Bel'Veth, a = góc quanh nó tính từ hướng mặt
    const bel = enemies.find((o) => o.type === 'v_bel' && !o.dying);
    if (!bel) { fp.set(AISL[4].x, 3, AISL[4].z); return [fp, t * 0.05, 50, 22]; }
    const fy = bel.root.rotation.y, H = bel.def.h * (bel.model.scale.x / (bel.vm?.s0 || bel.model.scale.x));
    // bám xương đầu (anim Spell4 có chuyển động gốc: model rời khỏi e.pos)
    const hb = (bel._head ??= (() => { let h = null; bel.model.traverse((o) => { if (!h && o.isBone && /head/i.test(o.name)) h = o; }); return h || bel.model; })());
    const hp = hb.getWorldPosition(new THREE.Vector3()), at = (y) => fp.set(hp.x, Math.max(y, hp.y * 0.85), hp.z);
    if (k === 'bp2') {
      if (t < 2) { at(H * 0.62); return [fp, fy + 0.55 - t * 0.12, 11, 2.6]; }          // dưới thấp nhìn lên lúc gồng
      if (t < 4.6) { at(H * 0.5); return [fp, fy - 0.35 + (t - 2) * 0.06, 24, 4]; }   // lùi ra lúc gầm, thấy gai toả
      at(H * 0.4); return [fp, fy + 0.4 + (t - 4.6) * 0.1, 40, 17];                    // toàn cảnh Ngai
    }
    if (t < 2.4) { at(H * 0.55); return [fp, fy + 0.25 + t * 0.12, 16, 2.4]; }
    if (t < 4.8) { const u = (t - 2.4) / 2.4; at(H * (0.55 + 0.2 * u)); return [fp, fy + 0.55 + u * 0.4, 16 + u * 18, 2.5 + u * 8]; } // lùi dần khi nó to ra
    if (t < 6.3) { at(H * 0.6); return [fp, fy + 0.05, 24, 3]; }                     // chính diện, thấp: lúc nổ
    at(H * 0.5); return [fp, fy - 0.4 - (t - 6.3) * 0.08, 34, 6];
  }
  if (k === 'fall') { fp.set(AISL[1].x, 2, AISL[1].z + 10); return [fp, Math.PI * 0.9 + t * 0.05, 50 - t, 32 - t * 1.4]; }
  if (k === 'throne') {
    if (t < 5) { fp.set(ATHRONE.x, 2.2, ATHRONE.z + 5); return [fp, 0.3 + t * 0.04, 10, 4]; }
    if (t < 10) { fp.copy(ATHRONE).setY(2.6).add(new THREE.Vector3(0, 0, 4)); return [fp, 1.15 + (t - 5) * 0.04, 15, 4.5]; } // nhìn ngang: thấy cả Bel'Veth lẫn Malzahar
    if (t < 15 && KAI.root) { fp.copy(KAI.pos).setY(1.8); return [fp, 2.2 + (t - 10) * 0.08, 7, 2.8]; }
    fp.set(AISL[4].x, 3, AISL[4].z); return [fp, 0.1 + t * 0.03, 58, 28];
  }
  if (k === 'flee') {
    if (t < 5) { fp.set(AISL[4].x, 3, AISL[4].z); return [fp, t * 0.08, 52, 26]; }
    fp.copy(KAI.pos).setY(1.8); return [fp, 2.6 + t * 0.05, 7, 2.8];
  }
  if (k === 'end') { fp.copy(AGATE).setY(3); return [fp, Math.PI + 0.4 + t * 0.07, 15, 6]; }
  return null;
}
// đạo cụ cảnh phim Ngai: Malzahar quỳ, Bel'Veth hiện ra nuốt hắn, Kai'Sa xuất hiện
function propModel(id, h, at, yaw, anim) {
  const src = CREEP_GLTF[id];
  if (!src) return null;
  const m = SkeletonUtils.clone(src.scene);
  m.scale.setScalar(h / src.height);
  m.position.copy(at); m.rotation.y = yaw;
  scene.add(m);
  const P0 = { m, mixer: new THREE.AnimationMixer(m), clips: src.clips };
  propPlay(P0, anim);
  ABY.props.push(P0);
  return P0;
}
function propPlay(p, name, loop = true) {
  const c = p?.clips[name];
  if (!c) return;
  const a = p.mixer.clipAction(c);
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.play();
  if (p.act && p.act !== a) a.crossFadeFrom(p.act, 0.2, false);
  p.act = a;
}
function clearProps() { for (const p of ABY.props) { scene.remove(p.m); p.mixer.stopAllAction(); } ABY.props = []; }
function throneCine() {
  clearProps();
  const mz = propModel('malzahar', 5.6, ATHRONE.clone().add(new THREE.Vector3(0, 0, 8)), Math.PI, 'Channel');
  after(5, () => {
    const bv = propModel('belveth', 4.6 * BEL_K, ATHRONE.clone(), 0, 'Spell4');
    pillar(ATHRONE, 0xb050ff, 26, 3.5, 2.5);
    shockwave(ATHRONE, 18, 0xb050ff, 1);
    sfx('belSR', { vol: 1 });
    after(3.3, () => propPlay(bv, 'Idle1_Combat.anm'));
  });
  after(6.5, () => {
    if (!mz) return;
    propPlay(mz, 'Death', false);
    for (let i = 0; i < 6; i++) after(i * 0.2, () => zap(ATHRONE.clone().setY(3), mz.m.position.clone().setY(2.5), 0xb050ff, { width: 0.5 }));
    sfx('malDeath', { vol: 1 });
  });
  after(8.6, () => { if (mz) { boom(mz.m.position.clone().setY(2), 4, 0x8a2aff); scene.remove(mz.m); } });
  after(10, () => kaiShow(KAI_AT, 2.2));
}

// ---------- vào màn ----------
async function startAbyss() {
  if (ABY.on) return;
  ABY.on = true; ABY.ph = 'load';
  await loadAbyss();
  if (!ABY.loaded) { ABY.on = false; ABY.ph = 'off'; return; }
  enterAbyss();
  ABY.t = VC_SLIDES.fall.T;
  abySetPh('fall');
}
// mọi máy: dựng map, đưa tướng tới Bờ Vực
function enterAbyss() {
  buildAbyss();
  buildKai();
  ABY.on = true;
  abyGroup.visible = true;
  voidGroup.visible = false;
  for (const rf of VRIFTS) if (rf.fx) rf.fx.g.visible = false;
  if (VFX.gate) VFX.gate.g.visible = false;
  if (PORO.root) PORO.root.visible = false;
  if (PORO.bar) PORO.bar.visible = PORO.label.visible = false;
  for (const e of enemies) if (!e.dying && !inAbyss(e.pos)) removeQuiet(e);
  VOID.curse = null;
  VOID.queue = []; VOID.burst = []; VOID.swarmAt = -1; VOID.swarmPend = false;
  if (CHAMP) {
    if (P.state === 'dead') respawn(true);
    if (NET.on) placeAtSpawn(); else P.pos.copy(A_PAD);
    P.pos.y = 0;
    P.hp = CFG.player.hp;
    cam.yaw = 0;
    P.invT = Math.max(P.invT, 3);
    pillar(P.pos, 0xb050ff, 10, 1.4, 1);
    boom(P.pos.clone().setY(1.2), 3, 0xb050ff);
    sfx('dPortal', { vol: 0.8 });
  }
}
const abySpawnPos = () => ASPAWN[AISL[ABY.cp]?.on ? ABY.cp : 0];
function abyBanner(txt, T = 3) { banner(txt, T); if (NET.on && isHost()) netEv({ k: 'vab', txt, T }); }
// đổi giai đoạn: chủ phòng gọi abySetPh, máy khác chạy abyPhStart khi nhận trạng thái
function abySetPh(ph) {
  if (ABY.ph === ph) return;
  const prev = ABY.ph;
  ABY.ph = ph;
  abyPhStart(ph, prev);
  abySend();
}
function abyPhStart(ph, prev) {
  const cine = { fall: 'fall', throne: 'throne', flee: 'flee', won: 'end' }[ph];
  if (cine && CHAMP) startVoidCine(cine);
  if (ph === 'fall') ABY.cor = 0;
  if (ph === 'lamp') { ABY.stage = 1; ABY.cp = 0; banner('Thắp ĐÈN BĂNG LỚN — đứng gần đèn giữa đảo', 3.5); }
  if (ph === 'queen') { ABY.stage = 2; ABY.cp = 1; const L = ALAMP.find((l) => l.main); pillar(new THREE.Vector3(L.x, 0, L.z), 0x9ae8ff, 22, 2, 1.6); }
  if (ph === 'rifts') { ABY.stage = 3; ABY.cp = 2; }
  if (ph === 'ascend') { ABY.cp = 3; }
  if (ph === 'throne') { ABY.stage = 4; throneCine(); }
  if (ph === 'boss') { clearProps(); ABY.cp = 3; if (!KAI.on) kaiShow(KAI_AT, 2.2); }
  if (ph === 'flee') { ABY.cp = 0; after(5, () => kaiVo('kaiMoveVoid')); }
  if (ph === 'escape') {
    ABY.esc = 0;
    AFX.gate.g.visible = true; AFX.gate.open = 0;
    pillar(AGATE, 0x9ae8ff, 24, 3, 2.4);
    banner('CHẠY VỀ CỔNG Ở BỜ VỰC — các đảo đang sụp!', 4);
  }
  if (ph === 'won' && !ABY.end) {
    ABY.end = true;
    boom(AGATE.clone().setY(3), 5, 0x9ae8ff);
    if (!CHAMP) after(6, showAbyWin);
  }
}
const showAbyWin = () => voidOverlay(true, "Đã thoát khỏi Lòng Hư Không — Bel'Veth gục ngã, Kai'Sa ở lại canh giữ khe nứt");

// ---------- quái thường của màn ----------
function abySpawnAt(id, types, rank = null) {
  const I = AISL[id], a = Math.random() * Math.PI * 2;
  const p = new THREE.Vector3(I.x + Math.sin(a) * (I.r - 1.5), 0, I.z + Math.cos(a) * (I.r - 1.5));
  emit(p.clone().setY(0.3), { n: 6, color: 0x9a3aff, color2: 0x2affd0, speed: 2, up: 4, life: [0.4, 0.7], size: 0.4 });
  const e = makeEnemy(pick(types), p, aLv(), rank ?? (Math.random() < 0.15 ? 'elite' : null));
  e.root.rotation.y = Math.atan2(I.x - p.x, I.z - p.z);
  return e;
}
function abyTrickle(dt, ids, gap, cap, types) {
  let alive = 0;
  for (const e of enemies) if (!e.dying) alive++;
  if (alive >= cap * Math.min(2, coopCount()) || (ABY.spawnT -= dt) > 0) return;
  ABY.spawnT = gap / coopCount();
  const L = ids.filter((i) => AISL[i].on);
  if (L.length) abySpawnAt(pick(L), types);
}
const A_POOL = ['v_mite', 'v_mite', 'v_mite', 'v_grub', 'v_grub', 'v_spawn', 'v_khazix'];

// ---------- khe nứt (đảo 3): đóng đúng thứ tự ánh sáng đã chỉ ----------
function riftReveal() {
  const R = ABY.rf;
  if (!R) return;
  banner('Ghi nhớ thứ tự ánh sáng!', 2.5);
  R.ord.forEach((ri, k) => after(0.8 + k * 1.1, () => {
    const rf = ARIFT[ri];
    pillar(new THREE.Vector3(rf.x, 0, rf.z), 0xfff2a0, 18, 1.4, 1.0);
    sfx('vZap', { pos: new THREE.Vector3(rf.x, 1, rf.z), vol: 0.6 });
    if (rf.num) { abyGroup.remove(rf.num); rf.num.material.map?.dispose(); rf.num.material.dispose(); }
    const s = (rf.num = textSprite(String(k + 1), '#fff2a0'));
    s.position.set(rf.x, 7.5, rf.z); s.scale.multiplyScalar(0.8);
    abyGroup.add(s);
    after(6 - k * 1.1, () => { if (rf.num === s) s.visible = false; });
  }));
}
function riftHost(dt) {
  const R = ABY.rf;
  for (let j = 0; j < 3; j++) {
    if (R.cl[j] || R.ch[j] < RIFT_T) continue;
    R.ch = [0, 0, 0];
    const rf = ARIFT[j];
    if (j === R.ord[R.step]) {
      R.cl[j] = 1; R.step++;
      abyBanner(`Đã đóng khe nứt ${R.step}/3`, 2);
      if (R.step >= 3) {
        ABY.shards = 3; ABR[3].unl = true;
        abyBanner('MẢNH ẤN 3/3 — đường tới NGAI HƯ KHÔNG đã mở!', 4);
        for (const e of enemies) if (!e.dying && inIsle(e.pos, 3, -2)) killEnemy(e, false);
        return abySetPh('ascend');
      }
    } else {
      R.cl = [0, 0, 0]; R.step = 0; R.rv++; ABY.rv = R.rv;
      abyBanner('SAI THỨ TỰ! Khe nứt mở lại — Triều Hư Không!', 3);
      for (let k = 0; k < 10 + 2 * coopN(); k++) after(k * 0.12, () => { if (ABY.ph === 'rifts') { const p = new THREE.Vector3(rf.x + (Math.random() - 0.5) * 3, 0, rf.z + (Math.random() - 0.5) * 3); makeEnemy(k % 4 ? 'v_mite' : 'v_khazix', p, aLv()); } });
      after(3, () => { if (ABY.ph === 'rifts') riftReveal(); });
    }
  }
  // quái tràn ra từ khe còn mở
  if ((ABY.burstT -= dt) <= 0 && enemies.filter((e) => !e.dying).length < 28 * coopCount()) {
    ABY.burstT = 1.3 / coopCount();
    const open = ARIFT.filter((rf) => !R.cl[rf.i]);
    const rf = pick(open);
    if (rf) makeEnemy(pick(A_POOL), new THREE.Vector3(rf.x + (Math.random() - 0.5) * 2, 0, rf.z + (Math.random() - 0.5) * 2), aLv(), Math.random() < 0.15 ? 'elite' : null);
  }
}

// ---------- chủ phòng: điều khiển nhịp màn ----------
function abyHost(dt) {
  // cầu: mở khoá / tạm sập / sụp hẳn
  for (const B of ABR) B.on = B.unl && !B.gone && !(B.offT > gameTime);
  for (const I of AISL) I.on = !I.gone;
  // boss giữ trong đảo của mình
  for (const e of enemies) if (!e.dying && e.def.home != null && inAbyss(e.pos)) clampIsle(e.pos, e.def.home, e.def.r + 0.5);
  // quái rơi khỏi đảo (đất biến mất dưới chân)
  if ((ABY.fallChk -= dt) <= 0) {
    ABY.fallChk = 0.25;
    for (const e of enemies) if (!e.dying && !e.def.vb && e.def.ai !== 'vadd' && inAbyss(e.pos) && !(e.leap) && !abyGround(e.pos, 1)) {
      emit(e.pos.clone().setY(0.5), { n: 8, color: 0x9a3aff, speed: 3, up: -4, life: [0.4, 0.8], size: 0.5 });
      killEnemy(e, false);
    }
  }
  switch (ABY.ph) {
    case 'fall': if ((ABY.t -= dt) <= 0) abySetPh('lamp'); break;
    case 'lamp': {
      const L = ALAMP.find((l) => l.main);
      if (targetList().some((t) => t.live && horizDist(t.pos, L) < L.r)) ABY.prog += dt;
      abyTrickle(dt, [1], 0.9, 30, ABY.prog > LAMP_T * 0.5 ? [...A_POOL, 'v_reksai'] : A_POOL);
      if (ABY.prog >= LAMP_T) {
        L.on = true; ABY.shards = 1; ABR[1].unl = true;
        abyBanner('ĐÈN BĂNG LỚN ĐÃ SÁNG — Mảnh Ấn 1/3 · cầu tới Hang Nữ Hoàng đã thông!', 4);
        abySetPh('queen');
      }
      break;
    }
    case 'queen':
      if (!ABY.qSp && anyOn(2)) {
        ABY.qSp = true;
        const p = new THREE.Vector3(AISL[2].x - 6, 0, AISL[2].z - 4);
        makeEnemy('v_rq', p, aLv(), null, { maxHp: ABY_HP.v_rq * (1 + 0.8 * (coopN() - 1)) });
      }
      abyTrickle(dt, ABY.qSp ? [2] : [1, 2], ABY.qSp ? 3 : 1.6, ABY.qSp ? 10 : 18, A_POOL);
      break;
    case 'rifts':
      if (!ABY.rf && anyOn(3)) {
        const ord = [0, 1, 2].sort(() => Math.random() - 0.5);
        ABY.rf = { ord, step: 0, cl: [0, 0, 0], ch: [0, 0, 0], rv: 1 };
        ABY.rv = 1;
        riftReveal();
      }
      if (ABY.rf) {
        // chủ phòng tự đứng trong khe nứt
        if (CHAMP && P.state !== 'dead') for (const rf of ARIFT) if (!ABY.rf.cl[rf.i] && horizDist(P.pos, rf) < 2.6) ABY.rf.ch[rf.i] += dt;
        riftHost(dt);
      } else abyTrickle(dt, [2], 2, 12, A_POOL);
      break;
    case 'ascend':
      if (anyOn(4)) { ABY.t = VC_SLIDES.throne.T; abySetPh('throne'); }
      break;
    case 'throne':
      if ((ABY.t -= dt) <= 0) {
        abySetPh('boss');
        if (!ABY.bSp) { ABY.bSp = true; makeEnemy('v_bel', ATHRONE.clone(), aLv(), null, { maxHp: ABY_HP.v_bel * (1 + 0.8 * (coopN() - 1)) }); }
      }
      break;
    case 'boss': {
      const boss = enemies.find((e) => e.type === 'v_bel' && !e.dying);
      if (CHAMP && ABY.devour && P.state !== 'dead') for (const pd of APED) if (horizDist(P.pos, pd) < 2.4) ABY.ped[pd.i] += dt;
      if (boss) {
        abyTrickle(dt, [4], boss.def.p2 ? 2.2 : 3.2, 14, ['v_mite', 'v_mite', 'v_grub', 'v_spawn']);
        if (boss.def.p2 && !boss.vm && !(boss.vStunT > 0) && (ABY.floodT -= dt) <= 0) { ABY.floodT = 24; enemyAct(boss, 'vsk', { s: 'bFlood' }); }
        // cả đội gục: Bel'Veth hồi 20%
        if (!targetList().some((t) => t.ok && inAbyss(t.pos))) {
          if ((ABY.wipeT += dt) > 3) { ABY.wipeT = -20; boss.hp = Math.min(boss.maxHp, boss.hp + boss.maxHp * 0.2); abyBanner("Bel'Veth hồi phục khi cả đội gục…", 3); }
        } else if (ABY.wipeT > 0) ABY.wipeT = 0;
      }
      break;
    }
    case 'flee': if ((ABY.t -= dt) <= 0) abySetPh('escape'); break;
    case 'escape': {
      ABY.esc += dt;
      for (const [T, kind, id] of ESC_PLAN) {
        const o = kind === 'i' ? AISL[id] : ABR[id];
        if (!o.gone && ABY.esc >= T) { o.gone = true; o.warn = false; }
        else if (!o.gone && ABY.esc >= T - 4) o.warn = true;
      }
      const ahead = AISL.filter((I) => I.on && I.id > 0).map((I) => I.id);
      abyTrickle(dt, ahead, 0.75, 34, ['v_mite', 'v_mite', 'v_grub', 'v_khazix', 'v_reksai']);
      const TG = targetList().filter((t) => t.live);
      if (TG.length && TG.every((t) => horizDist(t.pos, AGATE) < 4.5)) { ABY.t = VC_SLIDES.end.T; abySetPh('won'); }
      break;
    }
  }
  if (NET.on && (ABY.sendAcc += dt) > 0.2) abySend();
}

// ---------- mạng ----------
function abySend() {
  ABY.sendAcc = 0;
  if (!NET.on || !isHost() || !ABY.on || ABY.ph === 'load') return;
  const mask = (L, f) => L.reduce((m, o, j) => m | (f(o) ? 1 << j : 0), 0);
  const R = ABY.rf;
  netEv({ k: 'vad', ph: ABY.ph, pr: r2(ABY.prog), sh: ABY.shards, im: mask(AISL, (I) => !I.gone), iw: mask(AISL, (I) => I.warn), bm: mask(ABR, (B) => B.on), bw: mask(ABR, (B) => B.warn),
    lm: mask(ALAMP, (L) => L.on), vt: r2(ABY.t), es: r2(ABY.esc), pd: ABY.ped.map(r2), dv: ABY.devour ? 1 : 0,
    ro: R ? R.ord : null, rs: R ? R.step : 0, rc: R ? R.cl : null, rh: R ? R.ch.map(r2) : null, rv: ABY.rv,
    ka: KAI.on ? 1 : 0, kx: r2(KAI.pos.x), kz: r2(KAI.pos.z), ky: r2(KAI.tyaw) });
}
async function abySync(m) {
  ABY.lastSync = m;
  if (!ABY.on) {
    ABY.on = true; ABY.ph = 'load';
    await loadAbyss();
    if (!ABY.loaded) { ABY.on = false; ABY.ph = 'off'; return; }
    m = ABY.lastSync;
    enterAbyss();
  } else if (ABY.ph === 'load') return;
  const prev = ABY.ph;
  ABY.prog = m.pr; ABY.shards = m.sh; ABY.t = m.vt; ABY.esc = m.es; ABY.ped = m.pd;
  AISL.forEach((I, j) => { I.gone = !(m.im & (1 << j)); I.on = !I.gone; I.warn = !!(m.iw & (1 << j)); });
  ABR.forEach((B, j) => { B.on = !!(m.bm & (1 << j)); B.warn = !!(m.bw & (1 << j)); if (B.on) B.unl = true; });
  ALAMP.forEach((L, j) => { L.on = !!(m.lm & (1 << j)); });
  ABY.devour = !!m.dv;
  if (m.ro) { ABY.rf ??= { ord: m.ro, step: 0, cl: [0, 0, 0], ch: [0, 0, 0] }; Object.assign(ABY.rf, { ord: m.ro, step: m.rs, cl: m.rc, ch: m.rh }); }
  if (m.rv > ABY.rvSeen && ABY.rf) { ABY.rvSeen = m.rv; riftReveal(); }
  KAI.tx = m.kx; KAI.tz = m.kz; KAI.tyaw = m.ky;
  if (m.ka && !KAI.on && m.ph !== 'throne') kaiShow(new THREE.Vector3(m.kx, 0, m.kz), m.ky);
  if (m.ph !== prev) { ABY.ph = m.ph; abyPhStart(m.ph, prev); }
}
function abyNetEvent(m) {
  switch (m.k) {
    case 'vad': if (!isHost()) abySync(m); break;
    case 'vak': if (!isHost() && ABY.on && KSK[m.s]) KSK[m.s](m); break;
    case 'vab': if (!isHost()) banner(m.txt, m.T || 3); break;
    case 'vac': if (ABY.on) cookieAby(m); break;
    case 'var': if (isHost() && ABY.rf && !ABY.rf.cl[m.j]) ABY.rf.ch[m.j] += m.d; break;   // khách đứng trong khe nứt
    case 'vap': if (isHost() && ABY.devour) ABY.ped[m.j] += m.d; break;                   // khách đứng trên Bệ Ấn
  }
}

// ---------- Bánh Quy Băng (phím F): Vua Poro ném vào từ ngoài ấn, cả đội −35 Ăn Mòn ----------
const abyCookieCost = () => 400 + 150 * ABY.stage;
function abyCookie() {
  if (!abyActive() || !CHAMP || P.state === 'dead' || gameTime < ABY.ckT) return;
  const c = abyCookieCost();
  if (PR.gold < c) return banner(`Cần ${c} vàng cho Bánh Quy Băng`, 1.2);
  addGold(-c);
  ABY.ckT = gameTime + 6;
  const m = { x: r2(P.pos.x), z: r2(P.pos.z) };
  cookieAby(m);
  netEv({ k: 'vac', ...m });
  sfx('pBuy', { vol: 0.7 });
}
function cookieAby(m) {
  const to = new THREE.Vector3(m.x, 1.5, m.z);
  lob(to.clone().add(new THREE.Vector3(0, 30, 6)), to, 1.0, 0xbfefff, 0.6, () => {
    boom(to, 3, 0xbfefff);
    emit(to, { type: 'star', n: 24, color: 0xffd080, color2: 0x9ae8ff, speed: 8, up: 4, life: [0.5, 1], size: 0.4, drag: 2 });
    sfx('vHeal', { pos: to.clone(), vol: 0.7 });
    if (CHAMP && inAbyss(P.pos)) { ABY.cor = Math.max(0, ABY.cor - 35); toast('Bánh Quy Băng: −35 Ăn Mòn', '#bfefff'); }
  }, { h: 2 });
}

// ---------- Ăn Mòn (riêng tướng của mình) ----------
function abyHurtCor(dmg) { if (abyActive() && inAbyss(P.pos)) abyCorAdd(Math.max(0.5, (25 * dmg) / CFG.player.hp)); }
const inLight = (p) => ALAMP.some((L) => L.on && horizDist(p, L) < L.r);
function abyCorTick(dt) {
  if (!CHAMP || P.state === 'dead' || !inAbyss(P.pos) || VC.on || !abyActive()) return;
  if (inLight(P.pos)) ABY.cor = Math.max(0, ABY.cor - 10 * dt);
  else ABY.cor = Math.min(100, ABY.cor + (1 + (ABY.devour ? 3 : 0)) * dt);
  if (ABY.cor >= 50 && P.hp > CFG.player.hp * 0.15) P.hp -= CFG.player.hp * 0.006 * dt; // Ăn Mòn cao: mất máu dần (không tự giết)
  if (ABY.cor >= 100) { // Bùng Hư Không
    ABY.cor = 45;
    boom(P.pos.clone().setY(1.2), 3.5, 0xb050ff);
    shockwave(P.pos, 6, 0xb050ff, 0.6);
    sfx('belSR2', { vol: 0.8 });
    banner('BÙNG HƯ KHÔNG!', 2);
    const inv = P.invT; P.invT = 0;
    hurtPlayer(CFG.player.hp * 0.25, { stun: 1.8 });
    P.invT = Math.max(P.invT, inv);
  }
}
// rơi khỏi đảo: mất máu + Ăn Mòn, kéo về đảo gần nhất còn trụ
function abyFall() {
  P.abyFall = false;
  if (P.state === 'dead') return;
  let best = AISL[0], bd = Infinity;
  for (const I of AISL) { if (!I.on) continue; const d = horizDist(P.pos, I) - I.r; if (d < bd) { bd = d; best = I; } }
  emit(P.pos.clone().setY(0.5), { n: 20, color: 0x9a3aff, color2: 0xffffff, speed: 4, up: -6, life: [0.4, 0.9], size: 0.5 });
  const to = new THREE.Vector3(best.x, 0, best.z).add(new THREE.Vector3(P.pos.x - best.x, 0, P.pos.z - best.z).setLength(Math.max(0, best.r - 3)));
  P.pos.copy(to); P.pos.y = 0;
  boom(P.pos.clone().setY(1.2), 2.4, 0xb050ff);
  pillar(P.pos, 0xb050ff, 8, 1, 0.7);
  sfx('dPortal', { vol: 0.6 });
  banner('Rơi xuống Hư Không!', 1.5);
  P.hp -= CFG.player.hp * (ABY.ph === 'escape' ? 0.45 : 0.3);
  abyCorAdd(20);
  P.invT = Math.max(P.invT, 1.2);
  if (P.hp <= 0 && !tryRevive()) die();
}

// ---------- mỗi frame (mọi máy) ----------
function updateAbyss(dt) {
  if (!ABY.on || ABY.ph === 'load') return;
  const t = gameTime;
  abyGroup.visible = CHAMP ? inAbyss(P.pos) || VC.on : true;
  // đảo: cảnh báo đỏ / sụp xuống
  for (const I of AISL) {
    I.lb.visible = !VC.on; // nhãn tên đảo: ẩn lúc chiếu phim
    I.rim.material.color.setHex(I.warn ? 0xff3a3a : 0x9a3aff);
    I.rim.material.opacity = I.warn ? 0.5 + 0.4 * Math.sin(t * 14) : 0.4 + 0.1 * Math.sin(t * 2 + I.id);
    if (I.warn && Math.random() < 0.4) emit(new THREE.Vector3(I.x + (Math.random() - 0.5) * I.r * 1.6, 0.2, I.z + (Math.random() - 0.5) * I.r * 1.6), { type: 'smoke', n: 1, color: 0x5a3a6a, speed: 1, up: 2, life: [0.5, 1], size: 1, sizeEnd: 2, alpha: 0.5 });
    if (I.gone) {
      if (I.g.visible) { I.sinkT += dt; I.g.position.y = -I.sinkT * I.sinkT * 8; I.g.rotation.z = I.sinkT * 0.1; if (I.sinkT > 5) I.g.visible = false; if (I.sinkT < dt * 1.5) { shake(0.4); sfx('dRumble', { pos: new THREE.Vector3(I.x, 0, I.z), vol: 1 }); } }
    } else if (I.warn) I.g.position.y = Math.sin(t * 30) * 0.05;
  }
  // cầu: sáng dần khi bật, mờ (gạch đứt) khi chưa thông
  for (const B of ABR) {
    B.k += ((B.on ? 1 : B.gone ? 0 : 0.12) - B.k) * Math.min(1, dt * 4);
    const U = B.g.userData;
    U.deck.material.opacity = (B.warn ? 0.2 + 0.2 * Math.sin(t * 14) : 0.3) * B.k;
    U.edge.opacity = 0.9 * B.k;
    U.edge.color.setHex(B.warn ? 0xff6a6a : 0x9ae8ff);
    B.g.visible = B.k > 0.02;
  }
  // Đèn Băng
  for (const L of ALAMP) {
    const lit = L.on ? 1 : L.main && ABY.ph === 'lamp' ? Math.min(1, ABY.prog / LAMP_T) * 0.6 : 0;
    L.k += (lit - L.k) * Math.min(1, dt * 3);
    const M = L.m;
    M.cry.material.emissiveIntensity = 0.15 + 1.2 * L.k;
    M.halo.material.opacity = 0.1 + 0.9 * L.k;
    M.ring.material.opacity = (0.15 + 0.45 * L.k) * (0.85 + 0.15 * Math.sin(t * 2 + L.i));
    M.disc.material.opacity = 0.1 * L.k;
    M.cry.rotation.y += dt * (0.4 + L.k);
    if (L.main && ABY.ph === 'lamp' && Math.random() < 0.3) emit(new THREE.Vector3(L.x, 2.8, L.z), { n: 1, color: 0x9ae8ff, speed: 1.5, up: 1, life: [0.4, 0.8], size: 0.35 });
  }
  // khe nứt
  for (const rf of ARIFT) {
    const closed = ABY.rf?.cl?.[rf.i];
    rf.fx.u.t.value += dt; rf.fx.ring.rotation.z += dt * 0.6;
    rf.fx.g.visible = !closed;
    rf.crack.material.opacity = closed ? 0.15 : 0.5 + 0.1 * Math.sin(t * 3 + rf.i);
    const ch = ABY.rf?.ch?.[rf.i] || 0;
    rf.ring.material.color.setHex(closed ? 0x7dffb0 : 0xff9af0);
    rf.ring.material.opacity = closed ? 0.5 : 0.3 + 0.5 * Math.min(1, ch / RIFT_T);
    if (!closed && ABY.ph === 'rifts' && Math.random() < 0.2) emit(new THREE.Vector3(rf.x, 0.3, rf.z), { n: 1, color: 0x9a3aff, color2: 0x2affd0, speed: 1, up: 3, life: [0.5, 1], size: 0.4 });
  }
  // Bệ Ấn
  for (const pd of APED) {
    const k = Math.min(1, (ABY.ped[pd.i] || 0) / PED_T), M = pd.m;
    M.ring.material.opacity = ABY.devour ? 0.4 + 0.3 * Math.sin(t * 6) : 0.2;
    M.rune.material.opacity = 0.2 + 0.6 * k;
    M.beam.material.opacity = ABY.devour ? 0.08 + 0.35 * k : 0;
    M.rune.rotation.z += dt * (0.5 + 2 * k);
  }
  if (AFX.pad) AFX.pad.material.opacity = 0.55 + Math.sin(t * 2) * 0.15;
  // trang trí động
  if (abyGroup.visible) {
    if (AFX.fallTex) AFX.fallTex.offset.y += dt * 0.45;
    if (AFX.motes) { AFX.motes.rotation.y += dt * 0.012; AFX.motes.position.y = Math.sin(t * 0.3) * 1.5; }
    if (AFX.orbit) AFX.orbit.rotation.y += dt * 0.025;
    for (const r of AFX.runes) r.rotation.z += dt * 0.04;
    const E = AFX.eye;
    if (E) {
      E.position.copy(camera.position).add(EYE_OFF);
      const U = E.userData, bel = ABY.ph === 'boss' && enemies.find((o) => o.type === 'v_bel' && !o.dying);
      const hot = bel ? (bel.def.p3 ? 1 : bel.def.p2 ? 0.6 : 0.3) : 0; // mắt mở to dần theo pha Bel'Veth
      U.iris.scale.setScalar(58 * (1 + 0.06 * Math.sin(t * 1.3)) * (1 + hot * 0.25));
      U.iris.material.color.setHex(hot >= 1 ? 0xff5ad0 : 0xff70e0);
      U.ring.material.rotation += dt * 0.08;
      const blink = (t % 9) < 0.25 ? Math.abs(Math.sin(((t % 9) / 0.25) * Math.PI)) : 0;
      U.pupil.scale.set(10 + hot * 8, 40 * (1 - blink * 0.9), 1);
    }
  }
  const G = AFX.gate;
  if (G?.g.visible) { G.open = Math.min(1, G.open + dt * 0.8); G.u.t.value += dt; G.ring.rotation.z += dt * 0.5; G.g.scale.setScalar(Math.max(0.001, G.open * 1.5)); }
  for (const p of ABY.props) p.mixer.update(dt);
  updateKai(dt);
  if (baseAuth()) { abyHost(dt); kaiThink(dt); }
  if (!CHAMP) return;
  if (P.abyFall) { if (P.state !== 'air') abyFall(); else P.abyFall = false; }
  else if (inAbyss(P.pos) && P.state !== 'air' && P.state !== 'dead' && !abyGround(P.pos, 0.8)) abyFall();
  abyCorTick(dt);
  // khách: báo chủ phòng mình đang đứng trong khe nứt / trên Bệ Ấn
  if (NET.on && !isHost() && P.state !== 'dead') {
    if (ABY.ph === 'rifts' && ABY.rf) for (const rf of ARIFT) if (!ABY.rf.cl?.[rf.i] && horizDist(P.pos, rf) < 2.6 && (ABY.sendR += dt) >= 0.25) { netEv({ k: 'var', j: rf.i, d: r2(ABY.sendR) }); ABY.sendR = 0; }
    if (ABY.devour) for (const pd of APED) if (horizDist(P.pos, pd) < 2.4 && (ABY.sendP += dt) >= 0.25) { netEv({ k: 'vap', j: pd.i, d: r2(ABY.sendP) }); ABY.sendP = 0; }
  }
  if (P.state !== 'dead' && horizDist(P.pos, A_PAD) < 4.4 && P.hp < CFG.player.hp) healP(CFG.player.hp * BASE.fountainHeal * dt);
}

// debug (chủ phòng): nhảy tới giai đoạn — GAME.abySkip('lamp' | 'queen' | 'rifts' | 'ascend' | 'boss' | 'escape')
async function abySkip(ph) {
  if (!ABY.on) await startAbyss();
  if (VC.on) endVoidCine();
  const unl = { queen: 1, rifts: 2, ascend: 3, boss: 3, escape: 3 }[ph] || 0;
  for (let j = 1; j <= unl; j++) ABR[j].unl = true;
  ABY.shards = Math.min(3, unl);
  if (unl >= 1) ALAMP.find((l) => l.main).on = true;
  const to = { lamp: 1, queen: 2, rifts: 3, ascend: 3, boss: 4, escape: 4 }[ph];
  if (to != null && CHAMP) P.pos.set(AISL[to].x, 0, AISL[to].z + AISL[to].r * 0.6);
  if (ph === 'boss') { ABY.ph = 'throne'; ABY.t = 0.01; ABY.stage = 4; }
  else if (ph === 'escape') { ABY.ph = 'flee'; ABY.t = 0.01; ABY.stage = 4; if (!KAI.on) kaiShow(KAI_AT, 2.2); }
  else abySetPh(ph);
}

// ---------- HUD ----------
let abyHud = null, abyVig = null, abyAcc = 0;
function updateAbyssHud(dt) {
  if ((abyAcc += dt) < 0.1) return;
  abyAcc = 0;
  const show = ABY.on && CHAMP && inAbyss(P.pos) && !VC.on && ABY.ph !== 'load';
  if (!abyHud) {
    if (!show) return;
    abyHud = document.createElement('div');
    abyHud.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);width:480px;text-align:center;font-size:13px;text-shadow:0 1px 3px #000;pointer-events:none';
    $('hud').appendChild(abyHud);
    abyVig = document.createElement('div');
    abyVig.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1;transition:opacity .3s';
    document.body.appendChild(abyVig);
  }
  abyVig.style.opacity = show ? Math.min(1, ABY.cor / 100) : 0;
  abyVig.style.background = `radial-gradient(ellipse at center, transparent ${ABY.cor >= 50 ? 45 : 60}%, rgba(110,20,190,.75) 100%)`;
  if (!show) { abyHud.innerHTML = ''; return; }
  const ph = ABY.ph;
  let st = '';
  if (ph === 'lamp') st = `Thắp Đèn Băng Lớn: ${Math.min(100, Math.round((ABY.prog / LAMP_T) * 100))}% — đứng gần đèn giữa đảo`;
  else if (ph === 'queen') st = ABY.qSp ? "Hạ Rek'Sai Nữ Hoàng" : 'Qua cầu tới HANG NỮ HOÀNG';
  else if (ph === 'rifts') {
    const R = ABY.rf;
    st = R ? `Đóng khe nứt theo thứ tự đã chỉ: ${R.step}/3 — đứng trong khe ${RIFT_T}s` : 'Qua cầu dài tới ĐẢO KHE NỨT';
    const here = R && ARIFT.find((rf) => !R.cl?.[rf.i] && horizDist(P.pos, rf) < 2.6);
    if (here) st += ` · đang đóng: ${Math.min(100, Math.round(((R.ch?.[here.i] || 0) / RIFT_T) * 100))}%`;
  } else if (ph === 'ascend') st = 'Tới NGAI HƯ KHÔNG';
  else if (ph === 'boss') st = "Hạ Bel'Veth — Kai'Sa chiến đấu cùng bạn";
  else if (ph === 'escape') { const nx = ESC_PLAN.find(([T, kd, id]) => !(kd === 'i' ? AISL[id] : ABR[id]).gone); st = `CHẠY VỀ CỔNG! ${nx ? `Sụp tiếp sau ${Math.max(0, Math.ceil(nx[0] - ABY.esc))}s` : ''} · còn ${Math.max(0, Math.round(horizDist(P.pos, AGATE)))}m`; }
  const sh = '◆'.repeat(ABY.shards) + '◇'.repeat(3 - ABY.shards);
  const c = ABY.cor, cc = c >= 75 ? '#ff6af0' : c >= 50 ? '#d080ff' : '#a890ff';
  let html = `<div style="color:#e0c8ff;font-weight:700">${st}</div>`
    + `<div style="display:flex;justify-content:space-between;font-weight:700;margin-top:4px"><span style="color:${cc}">ĂN MÒN ${Math.round(c)}${c >= 50 ? ' — +20% sát thương, mất máu dần' : ''}${inLight(P.pos) ? ' <span style="color:#9ae8ff">· trong ánh sáng</span>' : ''}</span><span style="color:#bfe8ff">Mảnh Ấn ${sh}</span></div>`
    + `<div style="position:relative;height:11px;background:#000a;border:1px solid #fff4;border-radius:3px;overflow:hidden"><div style="height:100%;width:${c.toFixed(1)}%;background:linear-gradient(#e0a0ff,#6a1aaa)"></div><div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:#fff8"></div></div>`;
  const boss = enemies.find((e) => e.def.vb && !e.dying && inAbyss(e.pos));
  if (boss) {
    const b = Math.max(0, boss.hp / boss.maxHp) * 100;
    html += `<div style="display:flex;justify-content:space-between;font-weight:700;margin-top:6px"><span style="color:#c9a0ff">${VNAME[boss.type]}</span><span>${Math.ceil(Math.max(0, boss.hp)).toLocaleString()}</span></div>`
      + `<div style="height:11px;background:#000a;border:1px solid #fff4;border-radius:3px;overflow:hidden"><div style="height:100%;width:${b.toFixed(1)}%;background:linear-gradient(#c080ff,#5a1a9a);${boss.vImmT > 0 || boss.vShield ? 'filter:grayscale(.7) brightness(1.4)' : ''}"></div></div>`;
    const ms = vmStatus(boss);
    if (ms) html += `<div style="color:#ffb0f0;font-weight:700;margin-top:2px">${ms}</div>`;
  }
  if (abyActive()) html += `<div style="margin-top:4px;color:${PR.gold >= abyCookieCost() ? '#ffd166' : '#aaa'}">F: Bánh Quy Băng (cả đội −35 Ăn Mòn) — ${abyCookieCost()} vàng</div>`;
  if (abyHud.innerHTML !== html) abyHud.innerHTML = html;
}

P.pos.copy(BASE.spawn); // vào game ở bệ hồi sinh, nhìn về phía quái (-z)

// =====================================================================
//  TIẾN TRIỂN: lên cấp 1–20 · Lõi Công Nghệ ở cấp 5/10/15/20 · vàng + Cửa hàng (phím P)
//  Tên + icon lõi lấy từ op.gg (ARAM: Hỗn Loạn); hiệu ứng chuyển thể cho game PvE này.
//  Chỉ số đều là % của game (sát thương gốc mỗi tướng khác nhau nên không dùng SMCK):
//    dmg mọi sát thương · atk đòn đánh · skill kỹ năng · as tốc đánh · crit tỉ lệ chí mạng · critDmg
//    hp máu tối đa · ms tốc chạy · ls hút máu đòn đánh · omni hút máu toàn phần · dr giảm sát thương nhận
//    haste điểm hồi kỹ năng (haste_r / haste_jump: riêng 1 ô) · regen %máu/giây · range tầm đánh · healAmp
// =====================================================================
const MAX_LV = 20;
const AUG_AT = { 5: 1, 10: 4, 15: 8, 20: 8 }; // cấp -> bậc lõi: 1 Bạc · 4 Vàng · 8 Kim Cương
const xpNeed = (lv) => 30 + 20 * lv;          // exp từ cấp lv lên lv+1 (cấp 20 ≈ đợt 11)
const PER_LV = { dmg: 5, hp: 6 };             // mỗi cấp: +5% sát thương, +6% máu
const GOLD = { start: 500, perKill: 2, wave: (n) => 60 + 25 * n, perSec: 2 }; // vàng/quái = score × perKill
const TIER = { 1: { name: 'Bạc', color: '#c8d4e0' }, 4: { name: 'Vàng', color: '#ffcc4d' }, 8: { name: 'Kim Cương', color: '#c58cff' } };
const AUG_ICON = 'https://opgg-static.akamaized.net/meta/images/lol/latest/aram-augment/';
let DDV = '14.24.1'; // phiên bản Data Dragon (icon trang bị), lấy bản mới nhất lúc chạy
fetch('https://ddragon.leagueoflegends.com/api/versions.json').then((r) => r.json()).then((v) => { if (v?.[0]) DDV = v[0]; }).catch(() => {});
const itemIcon = (id) => `https://ddragon.leagueoflegends.com/cdn/${DDV}/img/item/${id}.png`;
const STAT_NAMES = { dmg: 'Sát thương', atk: 'ST đòn đánh', skill: 'ST kỹ năng', as: 'Tốc độ đánh', crit: 'Tỉ lệ chí mạng', critDmg: 'ST chí mạng', hp: 'Máu tối đa', ms: 'Tốc chạy', ls: 'Hút máu', omni: 'Hút máu toàn phần', dr: 'Giảm ST nhận', haste: 'Điểm hồi kỹ năng', regen: '%Máu hồi/giây', range: 'Tầm đánh', healAmp: 'Hồi máu & khiên' };
