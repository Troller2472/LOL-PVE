// ---------- HUD ----------
function renderProgressHud() {
  $('augIcons').innerHTML = PR.augs.map((k) => `<img src="${AUG_ICON + AUGS[k].icon}" title="${AUGS[k].n}: ${AUGS[k].d}" style="--tc:${TIER[AUGS[k].r].color}">`).join('');
  let h = '';
  for (let i = 0; i < 6; i++) {
    const x = PR.items[i];
    h += `<div>${x != null ? `<img src="${itemIcon(x)}" title="${ITEMS[x].n}">${itemLv(x) ? `<i class="ilv">${stars(itemLv(x))}</i>` : ''}` : ''}</div>`;
  }
  $('invHud').innerHTML = h;
}
function updateProgressHud() {
  $('lvlNum').textContent = PR.lv;
  $('xpbar').style.width = (PR.lv >= MAX_LV ? 100 : (PR.xp / xpNeed(PR.lv)) * 100) + '%';
  $('goldNum').textContent = PR.gold;
  $('shieldbar').style.width = Math.min(100, ((P.shield || 0) / CFG.player.hp) * 100) + '%';
  $('shieldbar').style.left = Math.min(100, (Math.max(0, P.hp) / CFG.player.hp) * 100) + '%';
}

// =====================================================================
//  Camera
// =====================================================================
const _f = new THREE.Vector3(), _t = new THREE.Vector3();
let camOrbit = 0; // debug: xoay camera quanh nhân vật mà không đổi hướng ngắm
function updateCamera(dt) {
  const { pitch } = cam;
  const yaw = cam.yaw + camOrbit;
  _f.set(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  _t.set(P.pos.x + Math.cos(yaw) * CFG.camera.side, P.pos.y * 0.6 + CFG.camera.height, P.pos.z - Math.sin(yaw) * CFG.camera.side);
  zoom += (zoomTarget - zoom) * (1 - Math.exp(-12 * dt));
  camera.position.copy(_t).addScaledVector(_f, -CFG.camera.dist * zoom);
  if (camera.position.y < 0.3) camera.position.y = 0.3;
  // camera không lùi sâu vào vách đá ngoài vùng chơi
  if (inVoid(P.pos)) {
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, VOID_C.x - VB.hw - 2.5, VOID_C.x + VB.hw + 2.5);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, VOID_C.z - VB.hl - 2.5, VOID_C.z + VB.hl + 2.5);
  } else if (!inRealm(P.pos) && !inAbyss(P.pos)) {
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -MAP.bounds.hw - 2.5, MAP.bounds.hw + 2.5);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -MAP.bounds.hl - 2.5, MAP.bounds.hl + 2.5);
  }
  for (const p of pillars) {
    if (camera.position.y > p.h) continue;
    const dx = camera.position.x - p.x, dz = camera.position.z - p.z, d = Math.hypot(dx, dz), min = p.r + 0.3;
    if (d < min && d > 1e-4) { camera.position.x = p.x + (dx / d) * min; camera.position.z = p.z + (dz / d) * min; }
  }
  camera.lookAt(_t);
  if (CINE.on) cineCamera(_t); // cảnh phim mở cổng Long Giới
  if (VC.on) voidCineCamera(_t); // cảnh phim Hư Không
  if (shakeAmt > 0) {
    camera.position.x += (Math.random() - 0.5) * shakeAmt;
    camera.position.y += (Math.random() - 0.5) * shakeAmt;
    shakeAmt = Math.max(0, shakeAmt - dt * 1.5);
  }
  sun.position.set(P.pos.x + 18, 34, P.pos.z + 12);
  sun.target.position.set(P.pos.x, 0, P.pos.z);
}

// =====================================================================
//  HUD + Anim panel
// =====================================================================
const slots = Object.fromEntries([...document.querySelectorAll('.slot')].map((s) => [s.dataset.k, s]));
function updateHUD(hudDt = 0) {
  if (!CHAMP) return;
  const CDMAX = { q: CFG.q.asCd ? slotCd('q') : CFG.q.cd, e: CFG.e.cd, jump: CFG.jump.cd, r: CFG.r.cd, b: 3 };
  const hp = Math.max(0, P.hp);
  $('hpbar').style.width = (hp / CFG.player.hp) * 100 + '%';
  $('hptext').textContent = `${Math.ceil(hp)} / ${CFG.player.hp}`;
  for (const k in slots) {
    const c = P.cd[k];
    slots[k].querySelector('.cd').style.height = (c / CDMAX[k]) * 100 + '%';
    slots[k].querySelector('.cdt').textContent = c > 0 ? Math.ceil(c) : '';
  }
  const act = HOOKS[CHAMP.id]?.active?.() || {};
  for (const k of ['q', 'e', 'jump', 'r']) slots[k].classList.toggle('active', !!act[k]);
  slots.b.classList.toggle('active', P.recalling);
  $('recall').classList.toggle('hidden', !P.recalling);
  if (P.recalling) $('recall').firstElementChild.style.width = (1 - P.lockT / P.lockTotal) * 100 + '%';
  $('wave').textContent = VOID.on ? `${VOID.n}/${VN}` : W.n; // Hư Không: đợt riêng
  // đếm ngược tới đợt kế (máy khách tự trừ, chủ phòng trừ trong updateWaves)
  if (!W.active && NET.on && !isHost() && W.restT > 0) W.restT -= hudDt;
  const nx = $('nextWave');
  nx.classList.toggle('hidden', W.active || LOSE.on || DS.open || VOID.on || !(W.restT > 0));
  if (!W.active) nx.textContent = `Đợt ${W.n + 1} sau ${Math.ceil(W.restT)}s`;
  $('alive').textContent = enemies.filter((e) => !e.dying).length + (ABY.on ? 0 : NET.on && !isHost() ? W.queueN || 0 : VOID.on ? VOID.queue.length + VOID.burst.length : W.queue.length);
  $('kills').textContent = kills;
  $('score').textContent = score;
  updateProgressHud();
  $('animName').textContent = 'Anim: ' + P.anim;
  const pas = $('passive');
  const txt = HOOKS[CHAMP.id]?.passive?.() || '';
  pas.classList.toggle('hidden', !txt);
  pas.textContent = txt;
}

function togglePanel() {
  panelOpen = !panelOpen;
  $('animPanel').classList.toggle('hidden', !panelOpen);
  if (panelOpen) { document.exitPointerLock(); $('start').classList.add('hidden'); }
  else if (started) lockPointer();
}
// =====================================================================
//  Main loop
// =====================================================================
$('loading').classList.add('hidden');
$('start').classList.remove('hidden');

// =====================================================================
//  CHƠI CHUNG — giai đoạn 1: sảnh + thấy nhau đi lại, ngắm, đánh thường. Chưa đồng bộ quái / kỹ năng.
//  Mỗi máy tự mô phỏng tướng của mình, gửi trạng thái NET_HZ lần/giây qua WebSocket /ws (server.js chuyển tiếp).
//  Người khác = avatar (NET.remotes): model clone riêng, anim 2 lớp theo tên clip + thời điểm nhận được,
//  vị trí nội suy trễ NET_DELAY giây. Đổi tướng = tải lại trang: sessionStorage 'lolpve.net' giữ tên để tự vào lại.
// =====================================================================