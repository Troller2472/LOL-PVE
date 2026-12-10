  await Promise.all([loadSfx(ch.sfx), creepsReady, id === 'heimerdinger' ? loadHeimAssets() : null]);
  $('loading').classList.add('hidden');
  $('hud').classList.remove('hidden');
  lock(ANIM.idleIn);
}

const P = {
  obj: playerObj, pos: playerObj.position, yaw: 0,
  hp: 1, qStacks: 0, qStackT: 0, qAlt: 0, lastSwing: -9, lunge: null, state: 'loco', lockT: 0, lockTotal: 0, lockCancel: false, onLockEnd: null,
  upperT: 0, atkCd: 0, aimT: 0, idleT: 0, alt: 0, hasteT: 0, lastHurt: -99, invT: 0,
  air: null, kup: null, recalling: false, anim: '', stealthT: 0, atkBuffT: 0, shrooms: 3, shroomT: 0,
  cd: { q: 0, e: 0, jump: 0, r: 0, b: 0 },
};

function lock(name, { dur: d, cancel = false, loop = false, speed = 1, fade = 0.15, onEnd = null, recall = false } = {}) {
  P.state = 'lock';
  P.ccLock = false; // lock do bị choáng / hất tung: hurtPlayer bật lại sau khi gọi lock
  P.lockT = P.lockTotal = d ?? dur(name) / speed;
  P.lockCancel = cancel;
  P.onLockEnd = onEnd;
  P.recalling = recall;
  P.upperT = 0;
  P.anim = name;
  playFull(name, { loop, speed, fade, restart: true });
}
function endLock(cancelled) {
  if (cancelled) { stopSnd(P.lockSnd); P.lockSnd = null; }
  const f = P.onLockEnd;
  P.onLockEnd = null;
  P.state = 'loco';
  P.ccLock = false;
  P.lockCancel = false;
  P.recalling = false;
  if (f && !cancelled) f();
}

// ---------- aim ----------
const raycaster = new THREE.Raycaster();
const CENTER = new THREE.Vector2(0, 0);
let enemyMeshes = [];
function aimHit() {
  raycaster.setFromCamera(CENTER, camera);
  raycaster.near = camera.position.distanceTo(P.pos) * 0.9;
  raycaster.far = 120;
  const hits = raycaster.intersectObjects([ground, ...pillarMeshes, ...enemyMeshes], false);
  if (hits.length) return hits[0];
  return { point: raycaster.ray.at(80, new THREE.Vector3()), object: null };
}
const aimYaw = () => Math.atan2(-Math.sin(cam.yaw), -Math.cos(cam.yaw));
const muzzleWorld = () => muzzleBone.getWorldPosition(new THREE.Vector3());

// ---------- hiệu ứng lốc xoáy ----------
const WIND_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * 128, y = Math.random() * 256, len = 40 + Math.random() * 90;
    const grad = g.createLinearGradient(x, y, x + len * 0.6, y + len);
    const a = 0.25 + Math.random() * 0.6;
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${a})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = grad;
    g.lineWidth = 2 + Math.random() * 5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len * 0.6, y + len); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})();
const swirls = new Set();
// phễu gió: vài lớp hình nón hở quay ngược chiều nhau
function makeTornado({ rTop = 1.4, rBottom = 0.35, h = 3, color = 0xcff6ff, opacity = 0.8 } = {}) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const k = 1 - i * 0.22;
    const tex = WIND_TEX.clone();
    tex.repeat.set(2 + i, 1);
    tex.needsUpdate = true;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop * k, rBottom * k, h * (1 - i * 0.1), 24, 1, true),
      new THREE.MeshBasicMaterial({ color, map: tex, alphaMap: tex, transparent: true, opacity: opacity * (1 - i * 0.2), side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    mesh.position.y = (h * (1 - i * 0.1)) / 2;
    mesh.userData = { ownGeo: true, spin: (i % 2 ? -1 : 1) * (7 + i * 3), scroll: 1.5 + i };
    g.add(mesh);
  }
  swirls.add(g);
  return g;
}
function updateSwirls(dt) {
  for (const g of swirls) {
    if (!g.parent && !g.userData.keep) { swirls.delete(g); g.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); continue; }
    for (const m of g.children) {
      m.rotation.y += m.userData.spin * dt;
      m.material.map.offset.y -= m.userData.scroll * dt;
    }
  }
}
// aura quanh Yasuo khi Q3 sẵn sàng
const qAura = makeTornado({ rTop: 1.25, rBottom: 0.55, h: 2.8, opacity: 0.55 });
qAura.userData.keep = true;
qAura.visible = false;
scene.add(qAura);
function updateQAura(dt) {
  if (CHAMP?.id === 'yasuo' && P.qStacks >= 2 && gameTime > P.qStackT) { P.qStacks = 0; sfx('q3Lost', { vol: 0.7 }); }
  const ready = CHAMP?.id === 'yasuo' && P.state !== 'dead' && gameTime <= P.qStackT && P.qStacks >= 2;
  qAura.visible = ready;
  if (!ready) return;
  qAura.position.copy(P.pos);
  const pulse = 1 + Math.sin(gameTime * 6) * 0.06;
  qAura.scale.set(pulse, 1, pulse);
}
