// ---------- model ----------
const STRUCT_SRC = {};
const structsReady = Promise.all([['nexus', 'nexus'], ['ally', 'turrets_team'], ['enemy', 'turrets_entity']].map(async ([k, f]) => {
  STRUCT_SRC[k] = await loader.loadAsync(`assets/objects/${f}.glb`);
})).then(() => { for (const s of STRUCTS) attachStructModel(s); }).catch((err) => console.warn('Không tải được model trụ / nhà chính', err));
function attachStructModel(s) {
  const src = STRUCT_SRC[s.kind === 'nexus' ? 'nexus' : s.team];
  const root = new THREE.Group();
  root.position.set(s.x, 0, s.z);
  root.rotation.y = s.team === 'ally' ? Math.PI : 0; // trụ quay mặt về phía phe kia
  const model = SkeletonUtils.clone(src.scene);
  model.scale.setScalar(s.kind === 'nexus' ? 1.6 : 1.4);
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.name === 'Urf_Mat') { o.visible = false; return; } // nhà chính: bỏ mấy khẩu pháo bản URF
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false; // skinned mesh: khung bao gốc sai sau khi scale
  });
  root.add(model);
  scene.add(root);
  const mixer = new THREE.AnimationMixer(model);
  const clips = Object.fromEntries(src.animations.map((a) => [a.name, a]));
  const idle = clips.Idle1_Base && mixer.clipAction(clips.Idle1_Base);
  idle?.play();
  s.root = root; s.model = model; s.mixer = mixer; s.acts = { idle, atk: clips.Attack1 && mixer.clipAction(clips.Attack1) };
  s.muzzle = model.getObjectByName('Buffbone_Glb_Weapon_1');
  // thanh máu (billboard), đặt ngoài root vì root lún xuống khi vỡ
  const w = s.kind === 'nexus' ? 5 : 3;
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1, 0.32), barBgMat);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.22).translate(w / 2, 0, 0), new THREE.MeshBasicMaterial({ color: s.team === 'ally' ? 0x4ad0ff : 0xff4d4d, depthTest: false }));
  fg.position.x = -w / 2;
  bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg);
  bar.position.set(s.x, s.h + 1.2, s.z);
  scene.add(bar);
  s.bar = bar; s.fg = fg;
  bar.visible = s.alive;
  if (!s.alive) s.sink = 1;
}
const _mz = new THREE.Vector3();
function muzzlePos(s) {
  if (s.muzzle && s.alive) return s.muzzle.getWorldPosition(_mz).clone();
  return new THREE.Vector3(s.x, s.h * 0.85, s.z);
}

// ---------- trụ bắn ----------
// o: { e: id quái } (trụ đồng minh) | { p: id người chơi, null = mình } (trụ địch). dmg > 0 chỉ ở chủ phòng (trụ đồng minh)
function turretShot(s, o, dmg = 0) {
  let homing = null;
  if (o.e != null) { const e = ENID.map.get(o.e); if (e && !e.dying) homing = e; }
  else if (o.p == null || o.p === NET.id) homing = { pos: P.pos, baseY: 1.1 };
  else { const av = NET.remotes.get(o.p); if (av) homing = { pos: av.obj.position, baseY: 1.1 }; }
  if (!homing || !s.alive) return;
  const T = TUR[s.team], from = muzzlePos(s);
  const to = homing.pos.clone().setY(homing.pos.y + homing.baseY);
  spawnProj({
    owner: s.team === 'ally' ? 'turret' : 'enemy', kind: 'tbolt', pos: from, dir: to.sub(from).normalize(), speed: T.speed, radius: 0.4,
    dmg: s.team === 'ally' ? dmg : turretDmg(s), color: T.color, range: 45, homing, spinRing: true,
  });
  if (s.acts?.atk) { const a = s.acts.atk; a.reset(); a.setLoop(THREE.LoopOnce, 1); a.play(); a.crossFadeFrom(s.acts.idle, 0.1, false); s.atkBack = 0.9; }
  flash(from, T.color, 0.6);
  sfx('tShot', { pos: from, vol: 0.55, minGap: 0.05 });
}
function turretPick(s) {
  const R = TUR[s.team].range;
  if (s.team === 'ally') {
    const ok = (e) => e && !e.dying && horizDist(e.pos, s) < R + e.def.r;
    if (ok(s.tgt)) return s.tgt; // giữ mục tiêu cũ tới khi ra khỏi tầm / chết
    let best = null, bd = Infinity;
    for (const e of enemies) { if (!ok(e)) continue; const d = horizDist(e.pos, s); if (d < bd) { bd = d; best = e; } }
    return (s.tgt = best);
  }
  let best = null, bd = R;
  for (const t of targetList()) { if (!t.ok) continue; const d = horizDist(t.pos, s); if (d < bd) { bd = d; best = t; } }
  return best;
}
// đạn trụ đồng minh trúng quái (chỉ chủ phòng gây sát thương; quái chết thì mọi người cùng nhận thưởng)
function turretHitEnemy(e, dmg) {
  if (e.dying) return;
  e.hp -= dmg;
  e.flashT = 1;
  dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), Math.round(dmg) + '', '#8fd8ff', 14);
  if (e.hp <= 0) killEnemy(e, false);
}

// ---------- máu công trình ----------
function hitStruct(s, dmg) {
  if (s.kind === 'poro') return poroHurt(dmg); // Vua Poro (Hư Không)
  if (!s.alive || LOSE.on || !(dmg > 0)) return;
  s.hp -= dmg;
  s.hurtT = gameTime;
  if (s.hp <= 0) { destroyStruct(s); if (s === NEXUS) loseGame(true); }
}
// quái đang nhắm công trình (e.tgS) đánh trúng nếu trong tầm — chỉ quái thật (chủ phòng), bản sao bỏ qua
function creepHitStruct(e, reach, dmg) {
  const s = e.tgS;
  if (e.ghost || !s?.alive) return;
  if (horizDist(e.pos, s) < e.def.range + s.r + reach) hitStruct(s, dmg);
}
// người chơi đánh thường trúng trụ địch
function playerHitStruct(s, dmg, crit = false) {
  if (!s.alive || s.team !== 'enemy' || LOSE.on) return;
  dmg *= Math.max(0.1, 1 + pct('dmg') + pct('atk'));
  dmgNumber(new THREE.Vector3(s.x, s.h + 0.6, s.z), Math.round(dmg) + (crit ? '!' : ''), crit ? '#ffd23f' : '#fff', crit ? 24 : 16);
  $('crosshair').classList.add('hit');
  setTimeout(() => $('crosshair').classList.remove('hit'), 90);
  if (baseAuth()) hitStruct(s, dmg);
  else { s.hp = Math.max(1, s.hp - dmg); s.hurtT = gameTime; netSend({ t: 'ev', k: 'esd', to: NET.host, i: s.i, d: Math.round(dmg) }); }
}
// đạn chạm vật cản là công trình: đạn quái (thật) trúng công trình phe mình, đòn đánh thường của mình trúng trụ địch
function structProjHit(pr, s) {
  if (pr.owner === 'enemy' && pr.sdmg > 0 && s.team === 'ally') hitStruct(s, pr.sdmg);
  else if (pr.owner === 'player' && pr.kind === 'shot' && s.team === 'enemy') playerHitStruct(s, pr.dmg, pr.crit);
}
function destroyStruct(s) {
  if (!s.alive) return;
  const rec = FX.rec;
  FX.rec = false; // mỗi máy tự vẽ cảnh sụp (không gửi lại)
  try {
    s.alive = false; s.hp = 0; s.tgt = null;
    s.rebuild = s.kind === 'turret' ? TUR[s.team].rebuild : 0;
    structCollide(s, false);
    if (s.bar) s.bar.visible = false;
    const p = new THREE.Vector3(s.x, s.h * 0.45, s.z), col = s.team === 'ally' ? 0x59b3ff : 0xff5a3a;
    boom(p, s.r * 2.6, col);
    fireBurst(p, 2.2, 0xff8a3a);
    emit(p.clone().setY(0.6), { type: 'smoke', n: 30, color: 0x4a4440, speed: 5, flat: true, up: 2, life: [0.9, 1.8], size: 1.6, sizeEnd: 4.5, alpha: 0.5 });
    shockwave(p.clone().setY(0.2), s.r * 4, col, 0.6);
    sfx('tFall', { pos: p, vol: 1 });
    if (horizDist(P.pos, s) < 30) shake(0.35);
    if (LOSE.on) return;
    if (s.team === 'enemy') {
      const n = Math.max(1, W.n);
      addGold(120 + 30 * n, true);
      gainXp(40 + 10 * n);
      banner('Đã phá trụ địch!', 2);
      if (STRUCTS.every((x) => x.team !== 'enemy' || !x.alive)) after(1.5, () => openRealm(true)); // phá đủ 3 trụ: mở Long Giới
      else after(1.2, () => summonSuper(s)); // còn trụ: phe địch gọi Siêu Lính ở cổng trước trụ vừa vỡ
    } else if (s.kind === 'turret') banner('Trụ đồng minh bị phá!', 2);
  } finally { FX.rec = rec; }
}
// Siêu Lính ra ở cổng quái của đường trụ vừa vỡ (trụ địch 3/4/5 = đường 0/1/2), chủ phòng tạo (makeEnemy tự gửi 'en')
function summonSuper(s) {
  if (LOSE.on || DS.open || VOID.on) return;
  banner('Siêu Lính địch xuất hiện!', 2.5);
  if (!baseAuth()) return;
  const li = s.i - 3, L = LANES[li];
  if (!L) return;
  const pos = new THREE.Vector3(L.spawn[0], 0, L.spawn[1]);
  pushOut(pos, 1.5);
  const e = makeEnemy('superm', pos, Math.max(1, W.n));
  e.lane = li; e.wp = 0;
  shockwave(pos.clone().setY(0.2), 6, e.def.color, 0.6);
  sfx('growl', { pos: pos.clone(), vol: 1 });
}
function rebuildStruct(s) {
  if (s.alive) return;
  s.alive = true;
  s.hp = s.maxHp = structMax(s);
  s.atkT = 1.5;
  structCollide(s, true);
  pushOut(P.pos, CFG.player.radius);
  if (s.bar) s.bar.visible = true;
  boom(new THREE.Vector3(s.x, 1, s.z), s.r * 2, s.team === 'ally' ? 0x59b3ff : 0xff5a3a);
}
// đầu mỗi đợt (chủ phòng): đếm ngược dựng lại trụ đã vỡ
function structWaveStart() {
  for (const s of STRUCTS) if (!s.alive && s.kind === 'turret' && --s.rebuild <= 0) rebuildStruct(s);
}
// máy khác: máu công trình từ chủ phòng (0 = đã vỡ)
function structSync(a) {
  STRUCTS.forEach((s, i) => {
    const hp = a[i];
    if (hp == null) return;
    if (hp > 0 && !s.alive) rebuildStruct(s);
    if (hp <= 0) { if (s.alive) destroyStruct(s); if (s === NEXUS) loseGame(false); return; }
    if (hp < s.hp - 0.5) s.hurtT = gameTime;
    s.hp = hp;
  });
}

// ---------- mục tiêu của quái (chủ phòng) ----------
// người chơi trong tầm gây hấn (rộng hơn nếu vừa bị đánh) > trụ Heimer gần > điểm kế tiếp trên đường > công trình cuối đường
function creepTarget(e, TG) {
  if (ABY.on && inAbyss(e.pos)) return abyTarget(e, TG); // Lòng Hư Không: tướng gần nhất, vòng qua cầu
  if (VOID.on && inVoid(e.pos)) return voidTarget(e, TG); // Hư Không: tướng gần / Vua Poro
  const near = nearestTarget(TG, e.pos);
  const aggro = (e.def.ai === 'caster' ? 14 : 10) + e.def.r + (e.aggroT > gameTime ? 10 : 0);
  if (near.ok && horizDist(near.pos, e.pos) < aggro) return near;
  const ht = typeof nearestHeimTurret === 'function' ? nearestHeimTurret(e.pos, aggro) : null;
  if (ht) return { pos: ht.pos, ok: true, ht };
  if (e.lane == null) { // quái gọi thêm (Bùa Đỏ) / quái tiếp quản: chọn đường gần nhất
    let bd = Infinity;
    LANES.forEach((L, i) => { for (let k = 0; k + 1 < L.path.length; k++) { const d = segDist(e.pos.x, e.pos.z, L.path[k], L.path[k + 1]); if (d < bd) { bd = d; e.lane = i; } } });
    e.wp = 0;
  }
  const L = LANES[e.lane], pts = L.pts;
  const goal = STRUCTS[L.goal].alive ? STRUCTS[L.goal] : NEXUS;
  // tới gần điểm, hoặc đã vượt qua điểm (gần điểm kế hơn chính điểm đó) -> sang điểm kế
  while (e.wp < pts.length) {
    const p = pts[e.wp], nx = e.wp + 1 < pts.length ? pts[e.wp + 1] : [goal.x, goal.z];
    if (Math.hypot(p[0] - e.pos.x, p[1] - e.pos.z) < 2.5 || Math.hypot(nx[0] - e.pos.x, nx[1] - e.pos.z) < Math.hypot(nx[0] - p[0], nx[1] - p[1])) e.wp++;
    else break;
  }
  if (e.wp < pts.length) return { pos: (e._wpv ??= new THREE.Vector3()).set(pts[e.wp][0], 0, pts[e.wp][1]), ok: false, wp: true };
  if (!goal.alive) return near; // nhà chính đã bể
  return { pos: (e._stv ??= new THREE.Vector3()).set(goal.x, 0, goal.z), ok: true, st: goal };
}

// ---------- thua / chơi lại ----------
function loseGame(send) {
  if (LOSE.on) return;
  LOSE.on = true; LOSE.t = 0;
  if (send) netEv({ k: 'elose', n: W.n });
  W.queue = [];
  banner('Nhà chính đã bị phá!', 3);
  const p = new THREE.Vector3(NEXUS.x, 3, NEXUS.z);
  for (let i = 0; i < 3; i++) after(i * 0.45, () => { boom(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 2, (Math.random() - 0.5) * 4)), 6, 0x59b3ff); sfx('tFall', { pos: p }); shake(0.4); });
}
let loseEl = null;
function showLose() {
  document.exitPointerLock();
  mouseDown = false;
  const canRestart = !NET.on || isHost();
  loseEl = document.createElement('div');
  loseEl.className = 'overlay';
  loseEl.style.cssText = 'background:#1a0610d9;z-index:50';
  loseEl.innerHTML = `<h1 style="color:#ff6a6a">THẤT BẠI</h1>
    <div style="font-size:18px">Nhà chính đã bị phá ở đợt <b style="color:#ffd166">${W.n}</b> · Hạ gục <b style="color:#ffd166">${kills}</b> · Điểm <b style="color:#ffd166">${score}</b></div>
    ${canRestart ? '<div class="big" id="loseRestart">Chơi lại</div>' : '<div style="opacity:.8">Chờ chủ phòng bấm Chơi lại…</div>'}`;
  document.body.appendChild(loseEl);
  if (canRestart) $('loseRestart').onclick = restartGame;
}
function restartGame() {
  netEv({ k: 'erst' }); // chơi chung: mọi người cùng tải lại (giữ phòng + tên qua sessionStorage)
  setTimeout(() => { location.href = location.pathname + (CHAMP ? '?champ=' + CHAMP.id : ''); }, NET.on ? 300 : 0);
}

// ---------- mỗi frame ----------
let baseHud = null;
function updateBase(dt) {
  const t = gameTime;
  for (const p of BASEFX.portals) { p.ring.rotation.z += dt * 0.8; p.ring.material.opacity = 0.6 + Math.sin(t * 3 + p.x) * 0.2; }
  if (BASEFX.fountain) BASEFX.fountain.ring.material.opacity = 0.55 + Math.sin(t * 2) * 0.15;
  // bệ hồi sinh: hồi máu nhanh + chỗ mua đồ (gợi ý "P: Cửa hàng" sáng lên; ra / vào bệ khi đang mở cửa hàng thì vẽ lại)
  const shopOk = atShop();
  if (shopOk !== BASEFX.shopOk) {
    BASEFX.shopOk = shopOk;
    const hk = document.querySelector('#goldHud .hk');
    if (hk) { hk.textContent = shopOk ? 'P: Cửa hàng' : 'P: Cửa hàng (về bệ để mua)'; hk.style.color = shopOk ? '#ffd166' : ''; }
    if (MODAL === 'shop') renderShop();
  }
  if (CHAMP && P.state !== 'dead' && horizDist(P.pos, BASE.spawn) < BASE.fountainR && P.hp < CFG.player.hp) healP(CFG.player.hp * BASE.fountainHeal * dt);
  const auth = baseAuth();
  for (const s of STRUCTS) {
    const mx = structMax(s);
    if (mx !== s.maxHp) { s.hp = s.maxHp ? (s.hp / s.maxHp) * mx : mx; s.maxHp = mx; } // giữ % máu khi sang đợt mới
    if (s.mixer) {
      if (s.atkBack > 0 && (s.atkBack -= dt) <= 0) { s.acts.idle.reset().play(); s.acts.idle.crossFadeFrom(s.acts.atk, 0.3, false); }
      s.mixer.update(dt);
    }
    if (s.root) { // vỡ: lún xuống + nghiêng; dựng lại: trồi lên
      s.sink += ((s.alive ? 0 : 1) - s.sink) * Math.min(1, dt * (s.alive ? 1.5 : 2));
      s.root.position.y = -s.sink * s.h * 0.6;
      s.root.rotation.z = s.sink * 0.14 * (s.i % 2 ? 1 : -1);
    }
    if (s.bar?.visible) { s.bar.quaternion.copy(camera.quaternion); s.fg.scale.x = Math.max(0.001, s.hp / s.maxHp); }
    if (!auth || !s.alive || s.kind !== 'turret' || LOSE.on || (s.atkT -= dt) > 0) continue;
    const tg = turretPick(s);
    if (!tg) continue;
    s.atkT = TUR[s.team].cd;
    if (s.team === 'ally') { turretShot(s, { e: tg.nid }, turretDmg(s, tg)); netEv({ k: 'etf', i: s.i, e: tg.nid }); }
    else { turretShot(s, { p: tg.id ?? null }); netEv({ k: 'etf', i: s.i, p: tg.id ?? NET.id }); }
  }
  if (LOSE.on && !LOSE.frozen && (LOSE.t += dt) > 2.6) { LOSE.frozen = true; showLose(); }
  // HUD: máu nhà chính + trụ còn lại + cảnh báo bị tấn công
  if (!baseHud) {
    baseHud = document.createElement('div');
    baseHud.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);width:300px;text-align:center;font-size:13px;text-shadow:0 1px 3px #000;pointer-events:none';
    baseHud.innerHTML = '<div style="display:flex;justify-content:space-between"><span>Nhà chính</span><span id="bhTur"></span></div>'
      + '<div style="height:12px;background:#0009;border:1px solid #fff4;border-radius:3px;overflow:hidden"><div id="bhBar" style="height:100%;background:linear-gradient(#7fe0ff,#2a8ad8);width:100%"></div></div>'
      + '<div id="bhWarn" style="color:#ff6a6a;font-weight:700;height:18px;margin-top:2px"></div>';
    $('hud').appendChild(baseHud);
  }
  baseHud.style.display = inRealm(P.pos) || inVoid(P.pos) || inAbyss(P.pos) ? 'none' : ''; // Long Giới / Hư Không: HUD riêng thay thế
  const w = (Math.max(0, NEXUS.hp) / (NEXUS.maxHp || 1)) * 100;
  $('bhBar').style.width = w.toFixed(1) + '%';
  const ta = STRUCTS.filter((s) => s.team === 'ally' && s.kind === 'turret');
  const te = STRUCTS.filter((s) => s.team === 'enemy');
  $('bhTur').textContent = `Trụ ta ${ta.filter((s) => s.alive).length}/${ta.length} · Trụ địch ${te.filter((s) => s.alive).length}/${te.length}`;
  const warn = t - NEXUS.hurtT < 1.5 ? 'Nhà chính đang bị tấn công!' : ta.some((s) => s.alive && t - s.hurtT < 1.5) ? 'Trụ đồng minh đang bị tấn công!' : '';
  $('bhWarn').textContent = warn && Math.sin(t * 8) > -0.4 ? warn : '';
}
// =====================================================================
//  LONG GIỚI — phá đủ 3 trụ địch: ngừng ra quái, mở cổng (cảnh phim) giữa 3 trụ địch dẫn tới Long Giới:
//    sảnh tròn ở giữa (bệ hồi sinh + cửa hàng + cổng về) + 4 nhánh hình chữ thập, cuối mỗi nhánh là đấu trường
//    1 rồng nguyên tố: Bắc Hỏa · Đông Thủy · Nam Thổ · Tây Hóa Kỹ. Hạ con nào trước được Linh Hồn con đó (SOULS).
//    Hạ đủ 4 con: Rồng Ngàn Tuổi (2 phase) xuất hiện giữa sảnh, hạ nó = thắng, hết map.
//  · Long Giới nằm xa ở -z (DR_C) trong cùng scene (sương che), có vùng đi lại riêng (realmClamp) + bảng màu riêng.
//  · Rồng = quái trong enemies (ai 'dragon', quái phụ 'dadd'), cập nhật bằng updateDragonUnit (miễn khống chế).
//    Kỹ năng DSK (tham số do chủ phòng chọn trong DPLAN), cơ chế đặc biệt DMECH — đều chạy qua enemyAct
//    ('dsk' / 'dmech') nên máy khác phát lại y hệt; mỗi máy chỉ tính trúng tướng của mình (hitMe / hurtPlayer).
//  · Mỗi trận ước lượng ~4 phút cho 1 người 4 món đồ (DR_HP). Đông người: máu ×(1 + 0.8×(n−1)) (coopHp),
//    sát thương ×(1 + 0.15×(n−1)) (dmgK), hồi chiêu −6%/người.
//  · Mạng: chủ phòng gửi trạng thái 'ed' mỗi giây (+ khi đổi), huỷ trận 'edr' (không còn ai trong đấu trường 6s).
// =====================================================================