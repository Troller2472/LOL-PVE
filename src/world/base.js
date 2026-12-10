const BASE = { spawn: new THREE.Vector3(0, 0, 57), fountainR: 5, fountainHeal: 0.12 }; // hồi 12% máu/giây trên bệ
const STRUCTS = [
  { kind: 'nexus', team: 'ally', x: 0, z: 42 },
  { kind: 'turret', team: 'ally', x: -15, z: 31 },
  { kind: 'turret', team: 'ally', x: 15, z: 31 },
  { kind: 'turret', team: 'enemy', x: -30, z: -63 },
  { kind: 'turret', team: 'enemy', x: 0, z: -67 },
  { kind: 'turret', team: 'enemy', x: 30, z: -63 },
].map((d, i) => ({
  ...d, i, r: d.kind === 'nexus' ? 4 : 1.6, h: d.kind === 'nexus' ? 6 : 7.5,
  hp: 0, maxHp: 0, alive: true, atkT: 1.5, tgt: null, rebuild: 0, hurtT: -99, sink: 0,
  root: null, model: null, mixer: null, acts: null, hit: null, bar: null, fg: null,
}));
const NEXUS = STRUCTS[0];
// ctrl = điểm điều khiển (điểm đầu = cổng quái ngay trước trụ địch); đường cong Catmull-Rom qua các điểm này
// được lấy mẫu mỗi ~5m thành pts (quái đi lần lượt). goal = công trình đánh cuối đường (vỡ thì tới nhà chính).
// Đường trái / phải men theo mép map, đường giữa lượn chữ S qua sông -> dài ~2 lần bản cũ.
const LANES = [
  { ctrl: [[-29, -56], [-38, -42], [-40, -22], [-31, -7], [-36, 10], [-30, 23], [-22, 28]], goal: 1 },
  { ctrl: [[0, -59], [-8, -45], [7, -30], [-7, -14], [6, 4], [-4, 20], [0, 31]], goal: 0 },
  { ctrl: [[29, -56], [39, -40], [33, -21], [40, -5], [32, 12], [29, 23], [22, 28]], goal: 2 },
];
for (const L of LANES) {
  const g = STRUCTS[L.goal];
  L.curve = new THREE.CatmullRomCurve3([...L.ctrl, [g.x, g.z]].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const sp = L.curve.getSpacedPoints(Math.max(4, Math.round(L.curve.getLength() / 5))).map((v) => [+v.x.toFixed(2), +v.z.toFixed(2)]);
  L.spawn = sp[0];
  L.pts = sp.slice(1, -1).filter((p) => Math.hypot(p[0] - g.x, p[1] - g.z) > g.r + 3);
  L.path = [L.spawn, ...L.pts, [g.x, g.z]];
}
const LOSE = { on: false, t: 0, frozen: false }; // nhà chính bể
function segDist(x, z, a, b) {
  const vx = b[0] - a[0], vz = b[1] - a[1], k = THREE.MathUtils.clamp(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1), 0, 1);
  return Math.hypot(x - a[0] - vx * k, z - a[1] - vz * k);
}
// vị trí (x, z, bán kính rad) chắn đường quái / đè lên công trình / bệ hồi sinh -> không đặt cột ở đó
function laneBlocked(x, z, rad) {
  for (const L of LANES) for (let i = 0; i + 1 < L.path.length; i++) if (segDist(x, z, L.path[i], L.path[i + 1]) < rad + 3.5) return true;
  for (const s of STRUCTS) if (Math.hypot(x - s.x, z - s.z) < s.r + rad + 4) return true;
  return Math.hypot(x - BASE.spawn.x, z - BASE.spawn.z) < BASE.fountainR + rad + 3 || Math.hypot(x - NEXUS.x, z - (NEXUS.z + BASE.spawn.z) / 2) < 8;
}
const structHitGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
function addStructPillars() {
  for (const s of STRUCTS) {
    if (!s.hit) { // hitbox vô hình: tia ngắm + đạn trúng trụ
      s.hit = new THREE.Mesh(structHitGeo, new THREE.MeshBasicMaterial({ visible: false }));
      s.hit.scale.set(s.r, s.h, s.r);
      s.hit.position.set(s.x, s.h / 2, s.z);
      s.hit.userData.struct = s;
      scene.add(s.hit);
    }
    if (s.alive) { pillars.push({ x: s.x, z: s.z, r: s.r, h: s.h, mesh: s.hit, st: s }); pillarMeshes.push(s.hit); }
  }
}
function structCollide(s, on) {
  const i = pillars.findIndex((p) => p.st === s);
  if (!on && i >= 0) { pillars.splice(i, 1); pillarMeshes.splice(pillarMeshes.indexOf(s.hit), 1); }
  if (on && i < 0) { pillars.push({ x: s.x, z: s.z, r: s.r, h: s.h, mesh: s.hit, st: s }); pillarMeshes.push(s.hit); }
}
// vẽ đường quái (dải tối mờ), cổng quái (vòng tím), bệ hồi sinh (vòng xanh) — vào mapGroup để tự dọn khi đổi map
const BASEFX = { portals: [], fountain: null };
function buildBaseDecor() {
  BASEFX.portals = [];
  const add = (color, op) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (const L of LANES) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.5, 48), add(0xb04aff, 0.8));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), add(0x7a2aff, 0.22));
    for (const m of [ring, disc]) { m.rotation.x = -Math.PI / 2; m.position.set(L.spawn[0], 0.05, L.spawn[1]); m.renderOrder = 1; mapGroup.add(m); }
    BASEFX.portals.push({ ring, disc, x: L.spawn[0], z: L.spawn[1] });
  }
  const fr = new THREE.Mesh(new THREE.RingGeometry(BASE.fountainR - 0.25, BASE.fountainR, 64), add(0x59b3ff, 0.7));
  const fd = new THREE.Mesh(new THREE.CircleGeometry(BASE.fountainR, 48), add(0x2a7aff, 0.12));
  for (const m of [fr, fd]) { m.rotation.x = -Math.PI / 2; m.position.set(BASE.spawn.x, 0.05, BASE.spawn.z); m.renderOrder = 1; mapGroup.add(m); }
  BASEFX.fountain = { ring: fr, disc: fd };
}
buildMap(Object.keys(MAPS)[0]); // chỉ còn 1 map

function pushOut(pos, rad) {
  for (const p of pillars) {
    const dx = pos.x - p.x, dz = pos.z - p.z;
    const d = Math.hypot(dx, dz), min = p.r + rad;
    if (d < min && d > 1e-4) { pos.x = p.x + (dx / d) * min; pos.z = p.z + (dz / d) * min; }
  }
  if (pos.z < REALM_Z) return realmClamp(pos, rad); // Long Giới: sảnh + hành lang + đấu trường
  if (pos.z > ABY_Z) return abyClamp(pos, rad);     // Lòng Hư Không: đảo trôi + cầu
  if (pos.z > VOID_Z) return voidClamp(pos, rad);   // Hư Không: sân chữ nhật
  const B = MAP.bounds; // vùng chơi hình chữ nhật
  pos.x = THREE.MathUtils.clamp(pos.x, -B.hw + rad, B.hw - rad);
  pos.z = THREE.MathUtils.clamp(pos.z, -B.hl + rad, B.hl - rad);
}

// =====================================================================
//  Tiện ích: timers, FX, số sát thương
// =====================================================================
let gameTime = 0;
// FX.rec: đang chạy code tướng của mình (hiệu ứng được ghi gửi cho người khác — xem phần CHƠI CHUNG giai đoạn 3)
// FX.depth: đang ở trong 1 hàm hiệu ứng (chỉ ghi lời gọi ngoài cùng) · FX.replay: đang phát lại hiệu ứng người khác