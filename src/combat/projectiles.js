// ---------- projectiles ----------
const projectiles = [];
function spawnProj(o) {
  const color = o.color ?? 0xff8a2a;
  let m;
  if (o.visual) {
    m = new THREE.Group();
    m.add(o.visual);
  } else {
    // lõi trắng + quầng màu (sprite) — vật liệu dùng chung theo màu
    m = new THREE.Mesh(SPHERE, projMat('core', color));
    m.scale.setScalar(o.radius * 0.75);
    const halo = new THREE.Sprite(projMat('halo', color));
    halo.scale.setScalar(5.5);
    m.add(halo);
    if (o.kind === 'buster' || o.spinRing) { // R Tristana / Boomerang: thêm vòng năng lượng xoay
      const ring = new THREE.Mesh(PLANE, projMat('ring', color));
      ring.scale.setScalar(2.4);
      ring.userData.spin = 9;
      m.add(ring);
    }
  }
  m.position.copy(o.pos);
  scene.add(m);
  projectiles.push({ dist: 0, range: CFG.attack.range, trailAcc: 0, ...o, mesh: m, pos: m.position });
}
const PROJ_MATS = {};
function projMat(kind, color) {
  const key = kind + color;
  if (PROJ_MATS[key]) return PROJ_MATS[key];
  const c = new THREE.Color(color);
  return (PROJ_MATS[key] = kind === 'core'
    ? new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.55) })
    : kind === 'halo'
      ? new THREE.SpriteMaterial({ map: TEX.glow, color: c, blending: ADD, transparent: true, depthWrite: false, opacity: 0.9 })
      : new THREE.MeshBasicMaterial({ map: TEX.ring, color: c, blending: ADD, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
}
// vệt đuôi đạn: hạt sáng rơi lại theo quãng đường bay
const TRAIL = {
  shot: { every: 0.35, size: 1.6, life: [0.12, 0.22] },
  aug: { every: 0.3, size: 1.8, life: [0.15, 0.3] },
  bomb: { every: 0.3, size: 1.2, life: [0.2, 0.35], smoke: true },
  buster: { every: 0.18, size: 1.6, life: [0.25, 0.5], star: true, smoke: true },
  blind: { every: 0.25, size: 1.2, life: [0.25, 0.45], star: true },
  orb: { every: 0.3, size: 1.4, life: [0.2, 0.4], smoke: true },
  hbolt: { every: 0.24, size: 1.25, life: [0.1, 0.22] },                          // đạn trụ H-28G
  hbeam: { every: 0.06, size: 2.6, life: [0.2, 0.4], star: true, smoke: true },     // tia tụ lực của trụ H-28G
  hrocket: { every: 0.15, size: 1.5, life: [0.2, 0.4], star: true, smoke: true },  // tên lửa của Heimerdinger
  tornado: { every: 0.5, dust: true },
};
function projTrail(pr, d) {
  const tr = TRAIL[pr.kind];
  if (!tr) return;
  pr.trailAcc += d;
  let n = 0;
  while (pr.trailAcc >= tr.every && n++ < 6) {
    pr.trailAcc -= tr.every;
    _ev.copy(pr.dir).multiplyScalar(-pr.trailAcc).add(pr.pos);
    if (tr.dust) { emit(_ev.setY(0.15), { type: 'smoke', n: 1, color: 0xc8dde0, speed: 3, flat: true, up: 1.5, life: [0.5, 0.9], size: 1.2, sizeEnd: 2.8, alpha: 0.35, spin: 2 }); continue; }
    emit(_ev, { n: 1, color: pr.color, color2: 0xffffff, speed: 0.4, life: tr.life, size: pr.radius * tr.size, sizeEnd: 0.02, drag: 3 });
    if (tr.star && Math.random() < 0.5) emit(_ev, { type: 'star', n: 1, color: pr.color, speed: 2, life: [0.2, 0.4], size: 0.25, grav: 3 });
    if (tr.smoke && Math.random() < 0.4) emit(_ev, { type: 'smoke', n: 1, color: 0x50505a, speed: 0.3, up: 0.5, life: [0.4, 0.7], size: pr.radius * 1.6, sizeEnd: pr.radius * 4, alpha: 0.35 });
  }
  for (const ch of pr.mesh.children) if (ch.userData.spin) { ch.lookAt(camera.position); ch.rotateZ(gameTime * ch.userData.spin); }
}
function killProj(i) { scene.remove(projectiles[i].mesh); projectiles.splice(i, 1); }

function fireShot(crit, mult = 2) {
  if (P.state === 'dead') return;
  const from = muzzleWorld();
  const to = aimHit().point;
  const dir = to.sub(from).normalize();
  const col = crit ? 0xffe14a : CFG.attack.color;
  spawnProj({
    owner: 'player', kind: 'shot', pos: from, dir, speed: CFG.attack.projSpeed, radius: crit ? 0.22 : 0.15,
    dmg: CFG.attack.damage * (crit ? mult : 1), crit, color: col,
  });
  flash(from, col, crit ? 0.6 : 0.4);
  emit(from, { type: 'star', n: crit ? 5 : 2, color: col, color2: 0xffffff, dir, cone: 0.35, speed: 9, life: [0.08, 0.16], size: 0.22, drag: 6 });
  shake(crit ? 0.06 : 0.025);
  sfx(crit ? 'critShot' : 'shot', { vol: crit ? 0.85 : 0.5, minGap: 0.02 });
}
