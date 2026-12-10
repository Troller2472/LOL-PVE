const clock = new THREE.Clock();
// đo thời gian từng phần của 1 frame (debug: GAME.perf.on = true, xem GAME.perf.t = ms cộng dồn)
const PERF = { on: false, t: {}, last: 0 };
function mark(k) { if (!PERF.on) return; const n = performance.now(); PERF.t[k] = (PERF.t[k] || 0) + n - PERF.last; PERF.last = n; }
function step(dt, force = false) {
  // chơi chung: thế giới không dừng khi mở menu / cửa hàng (người khác vẫn đang chơi)
  const running = !!CHAMP && !LOSE.frozen && (force || (started && (playing() || panelOpen || P.state === 'dead' || NET.on || CINE.on || VC.on)));
  if (PERF.on) PERF.last = performance.now();
  if (running) {
    gameTime += dt;
    for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const { fn: f, rec } = timers[i]; timers.splice(i, 1); FX.rec = rec; try { f(); } finally { FX.rec = false; } } }
    mark('timers');
    FX.rec = true; try { updatePlayer(dt); updateDown(dt); } finally { FX.rec = false; } mark('player');
    updateEnemies(dt); mark('enemies');
    updateProjectiles(dt); mark('proj');
    updateHeimTurrets(dt);
    updateWalls(dt);
    updateQAura(dt);
    if (!NET.on || isHost()) updateWaves(dt); // chơi chung: chỉ chủ phòng ra quái
    updateBase(dt); mark('base');
    updateRealm(dt); mark('realm');
    updateVoid(dt); updateAbyss(dt); mark('void');
    FX.rec = true; try { updateProgress(dt); } finally { FX.rec = false; } mark('progress');
    if (bannerTimer > 0 && (bannerTimer -= dt) <= 0) $('banner').classList.remove('show');
  }
  if (mixer) { mixer.update(running || !started ? dt : 0); applyAimPose(running ? dt : 0); }
  netSendState(dt);
  updateRemotes(dt);
  if (running) netUpdateEnemies(dt);
  mark('mixer');
  updateFx(running ? dt : 0);
  updateVfxCore(running ? dt : 0);
  if (running) updateStatusFx(dt);
  updateSwirls(running ? dt : 0);
  updateMapFx(running ? dt : 0);
  mark('vfx');
  updateCamera(dt);
  updateDmgNums(running ? dt : 0);
  updateHUD(dt);
  updateRealmHud(dt);
  updateVoidHud(dt);
  updateAbyssHud(dt);
  mark('hud');
  renderFrame();
  mark('render');
}
let freeze = false; // debug: dừng cập nhật, chỉ vẽ
function frame() {
  requestAnimationFrame(frame);
  if (freeze) {
    clock.getDelta(); updateCamera(0);
    const S = window.GAME?.camShot; // debug: GAME.camShot = [[x, y, z], [nhìn x, y, z]] khi freeze -> đặt camera tự do để chụp
    if (S) { camera.position.set(...S[0]); camera.lookAt(...S[1]); }
    renderFrame(); return;
  }
  const dt = clock.getDelta(), t0 = performance.now();
  step(Math.min(dt, 0.05));
  watchQuality(dt, performance.now() - t0, !!CHAMP && started && playing());
}
frame();

// debug trong console
// =====================================================================
//  BẢNG DEBUG (phím F9, hoặc mở sẵn bằng ?debug=1): full vàng, cấp 20, bất tử, nhảy thẳng tới đợt / màn
//  Chơi chung: chỉ chủ phòng dùng được phần nhảy đợt / màn (vàng, cấp, bất tử là của riêng máy mình).
// =====================================================================
const DBG = { el: null, god: false, noCC: false, oneHit: false };
function dbgMsg(t) { banner('[DEBUG] ' + t, 1.5); }
function dbgGold() { PR.gold = Math.max(PR.gold, 999999); dbgMsg('Vàng 999999'); }
function dbgMaxLv() { while (PR.lv < MAX_LV) gainXp(xpNeed(PR.lv)); P.hp = CFG.player.hp; dbgMsg('Cấp ' + PR.lv); }
function dbgGod() { DBG.god = !DBG.god; P.hp = CFG.player.hp; dbgMsg(DBG.god ? 'Bất tử: BẬT' : 'Bất tử: TẮT'); dbgRender(); }
function dbgFlag(k, name) { DBG[k] = !DBG[k]; dbgMsg(name + (DBG[k] ? ': BẬT' : ': TẮT')); dbgRender(); }
function dbgCanJump() { if (NET.on && !isHost()) { dbgMsg('Chỉ chủ phòng nhảy đợt được'); return false; } if (!CHAMP) { dbgMsg('Chọn tướng trước'); return false; } return true; }
// thung lũng: bỏ quái đang có, đợt kế = n (bắt đầu sau 1s)
function dbgWave(n) {
  if (!dbgCanJump() || DS.open || VOID.on) return dbgMsg('Chỉ dùng ở thung lũng (chưa mở Long Giới)');
  n = Math.max(1, Math.floor(n) || 1);
  clearEnemies();
  W.n = n - 1; W.restT = 1;
  for (const s of STRUCTS) if (s.alive) { const k = s.hp / s.maxHp; s.maxHp = structMax(s); s.hp = s.maxHp * k; } // máu trụ theo đợt mới
  dbgMsg('Nhảy tới đợt ' + n);
}
function dbgRealm() { if (!dbgCanJump()) return; if (VOID.on) return dbgMsg('Đã qua Long Giới'); if (!DS.open) openRealm(false); after(0.3, () => window.GAME.realmTp()); }
// Hư Không: vào thẳng (bỏ cảnh phim), đợt kế = n
async function dbgVoid(n) {
  if (!dbgCanJump()) return;
  if (ABY.on) return dbgMsg('Đang ở Lòng Hư Không');
  n = Math.min(VN, Math.max(1, Math.floor(n) || 1));
  if (!VOID.on) await startVoid(false);
  if (!VOID.on) return dbgMsg('Không tải được Hư Không');
  for (const e of enemies) if (!e.dying) killEnemy(e, false);
  VOID.n = n - 1; VOID.ph = 'rest'; VOID.restT = 1;
  netSendVoid();
  dbgMsg('Hư Không: đợt ' + n + (VBOSS_AT[n] ? ' (boss)' : ''));
}
async function dbgAbyss(ph) { if (!dbgCanJump()) return; if (!VOID.on) VOID.on = true; await abySkip(ph); dbgMsg('Lòng Hư Không: ' + ph); }
function dbgRender() {
  const d = DBG.el; if (!d) return;
  const b = (txt, fn) => `<button data-f="${fn}">${txt}</button>`;
  d.innerHTML = `<b>DEBUG</b> <span style="opacity:.6">(F9 ẩn)</span><br>
    ${b('Vàng 999999', 'gold')}${b('Cấp 20', 'lv')}${b(DBG.god ? 'Bất tử ✔' : 'Bất tử', 'god')}<br>
    ${b(DBG.noCC ? 'Kháng choáng ✔' : 'Kháng choáng', 'cc')}${b(DBG.oneHit ? '1 hit 1 kill ✔' : '1 hit 1 kill', 'ohk')}<br>
    Thung lũng đợt <input id="dbgW" type="number" min="1" value="${Math.max(1, W.n + 1)}">${b('Đi', 'wave')}<br>
    ${b('Long Giới', 'realm')}<br>
    Hư Không đợt <input id="dbgV" type="number" min="1" max="${VN}" value="${Math.max(1, (VOID.n || 0) + 1)}">${b('Đi', 'void')}
    <span style="opacity:.6">(boss: ${Object.keys(VBOSS_AT).join(', ')})</span><br>
    Lòng Hư Không: ${['lamp', 'queen', 'rifts', 'boss', 'escape'].map((p) => `<button data-a="${p}">${p}</button>`).join('')}`;
}
function dbgToggle(on = !DBG.el?.isConnected) {
  if (!on) { DBG.el?.remove(); return; }
  if (!DBG.el) {
    DBG.el = document.createElement('div');
    DBG.el.style.cssText = 'position:fixed;right:10px;top:120px;z-index:1000;background:rgba(10,12,20,.88);color:#fff;font:12px sans-serif;padding:8px 10px;border:1px solid #c9a14a;border-radius:6px;line-height:2;max-width:320px';
    const st = document.createElement('style');
    st.textContent = '#dbgP button{margin:0 3px 0 0;padding:2px 6px;background:#2a2f40;color:#fff;border:1px solid #556;border-radius:3px;cursor:pointer}#dbgP button:hover{background:#3d4560}#dbgP input{width:44px;margin:0 3px;background:#111;color:#fff;border:1px solid #556}';
    DBG.el.id = 'dbgP';
    DBG.el.appendChild(st);
    // không để click / phím trong bảng lọt xuống game (khoá chuột, bắn, Q/E…)
    for (const ev of ['mousedown', 'mouseup', 'click', 'keydown', 'keyup']) DBG.el.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.code === 'Enter') e.target.blur(); });
    DBG.el.addEventListener('click', (e) => {
      const f = e.target.dataset?.f, a = e.target.dataset?.a;
      if (a) return dbgAbyss(a);
      if (f === 'gold') dbgGold(); else if (f === 'lv') dbgMaxLv(); else if (f === 'god') dbgGod(); else if (f === 'cc') dbgFlag('noCC', 'Kháng choáng'); else if (f === 'ohk') dbgFlag('oneHit', '1 hit 1 kill');
      else if (f === 'wave') dbgWave(+$('dbgW').value); else if (f === 'realm') dbgRealm(); else if (f === 'void') dbgVoid(+$('dbgV').value);
    });
  }
  const st = DBG.el.querySelector('style');
  dbgRender(); DBG.el.prepend(st);
  document.body.appendChild(DBG.el);
  if (document.pointerLockElement) document.exitPointerLock(); // nhả chuột để bấm nút
}
addEventListener('keydown', (e) => { if (e.code === 'F9') { e.preventDefault(); dbgToggle(); } });
if (new URLSearchParams(location.search).has('debug')) dbgToggle(true);

window.GAME = {
  get CHAMP() { return CHAMP; }, chooseChamp, P, sfxBuf, AC, master, ETYPES, makeEnemy, get zoom() { return zoom; }, get upper() { return upper; }, get lower() { return lower; }, AP, enemies, clips, CFG, ANIM, cam, keys, heimTurrets, HEIM, heimAim: heimPlacePoint,
  W, DIFF, PR, AUGS, ITEMS, pickAug, gainXp, buyItem, toggleShop, upgradeItem, buyAug, rerollAug, sellItem, get ST() { return ST; }, get MODAL() { return MODAL; },
  step: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) step(dt, true); },
  key: (code) => { FX.rec = true; try { onKey(code); } finally { FX.rec = false; } }, orbit: (a) => { camOrbit = a; }, freeze: (on) => { freeze = on; },
  bloom: (on) => { useBloom = on; localStorage.setItem('lolpve.bloom', on ? '1' : '0'); }, PFX, emit, boom, slashFx, zap, pillar, projectiles, perf: PERF, renderer, composer, bloomPass, QA,
  panel: () => togglePanel(),
  NET, MAPS, buildMap, mapGroup, scene, get MAP_ID() { return MAP_ID; }, netConnect, netLeave, damageEnemy, killEnemy, ENID, walls, RSHROOMS, FXN, hurtPlayer, DOWN, RINGS, PR, W, STRUCTS, LANES, BASE, LOSE, hitStruct, loseGame, structsReady,
  DS, openRealm, startFight, loadDragons, DRAGON, EP, get CINE() { return CINE; },
  ABY, KAI, AISL, ABR, startAbyss, abySetPh, // Lòng Hư Không: GAME.startAbyss() (từ Hư Không), GAME.abySkip('boss')
  abySkip: (ph) => abySkip(ph), camera,
  // debug: ép boss Lòng Hư Không dùng skill / cơ chế — GAME.bossCast('bTide') · GAME.bossCast('vm_rage') · type = 'v_rq' cho Rek'Sai
  bossCast: (s, type = 'v_bel') => { const e = enemies.find((o) => o.type === type && !o.dying); if (!e) return 'không có boss'; const o = VPLAN[s] ? VPLAN[s](e, { pos: P.pos.clone(), ok: true }) : {}; return o !== false && enemyAct(e, 'vsk', { s, ...o }); },
  VOID, PORO, VC, startVoid, startVoidWave, voidSwarm, spawnVoidBoss, setVPh, buyCookie, // Hư Không: GAME.startVoid(false) = vào thẳng, bỏ cảnh phim
  realmTp: (el) => { const a = el && armOf(el); P.pos.copy(a ? a.c.clone().add(new THREE.Vector3(-a.dir[0] * 20, 0, -a.dir[1] * 20)) : R_PAD); }, // debug: tới đấu trường
  quality: (l) => { QA.auto = l < 0; if (l >= 0) setQuality(l); return QA.level; },
  // debug: ghép nhiều tư thế thành 1 ảnh để soi model. items: [{ name, k, up, orbit, pitch, label }]
  sheet: (items, cols = 4) => {
    freeze = true;
    const cv = renderer.domElement, Wd = 320, Ht = 240;
    const out = document.createElement('canvas');
    out.width = Wd * cols; out.height = Ht * Math.ceil(items.length / cols);
    const g = out.getContext('2d');
    g.font = '14px sans-serif';
    items.forEach((it, i) => {
      camOrbit = it.orbit ?? Math.PI / 2;
      cam.pitch = it.pitch ?? 0.15;
      updateCamera(0);
      window.GAME.pose(it.name, it.k ?? 0.5, it.up);
      const x = (i % cols) * Wd, y = Math.floor(i / cols) * Ht;
      g.drawImage(cv, 0, 0, cv.width, cv.height, x, y, Wd, Ht);
      g.fillStyle = '#ff0';
      g.fillText(it.label || `${it.name} ${it.k ?? 0.5}${it.up ? ' / ' + it.up : ''}`, x + 6, y + 16);
    });
    let img = document.getElementById('sheetImg');
    if (!img) {
      img = document.createElement('img');
      img.id = 'sheetImg';
      img.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:999';
      img.onclick = () => { img.remove(); freeze = false; camOrbit = 0; };
      document.body.appendChild(img);
    }
    img.src = out.toDataURL();
  },
  // debug: dựng tư thế anim name tại tỉ lệ k (0..1) cho cả người, thân trên = up (nếu có)
  pose: (name, k = 0.5, up = null) => {
    mixer.stopAllAction();
    for (const [L, n] of [[lower, name], [upper, up || name]]) {
      const a = L.actions[n];
      a.reset();
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.setEffectiveWeight(1);
      a.play();
      a.time = dur(n) * Math.min(k, 0.999);
      L.cur = a; L.curName = n;
    }
    P.state = 'lock'; P.lockT = 1e9; P.anim = name;
    mixer.update(0);
    applyAimPose(0);
    renderer.render(scene, camera);
  }, shoot: (on) => { mouseDown = on; fallback = fallback || on; },
};
