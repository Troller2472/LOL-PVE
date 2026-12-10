function recalcStats() {
  const s = Object.fromEntries(Object.keys(STAT_NAMES).map((k) => [k, 0]));
  const add = (o) => { for (const k in o || {}) s[k] = (s[k] || 0) + o[k]; };
  add({ dmg: PER_LV.dmg * (PR.lv - 1), hp: PER_LV.hp * (PR.lv - 1) });
  for (const id of PR.items) add(itemSt(id));
  for (const k of PR.augs) add(AUGS[k].st);
  if (PR.soul) add(SOULS[PR.soul].st);
  add(PR.bonus);
  ST = s;
  const B = PR.base;
  if (!B) return;
  const oldMax = CFG.player.hp;
  CFG.player.hp = Math.max(60, Math.round(B.hp * (1 + s.hp / 100) + (hasItem(3084) ? (PR.hsStk || 0) * 10 : 0))); // + cộng dồn Trái Tim Khổng Thần
  if (P.state !== 'dead') P.hp = Math.max(1, Math.min(CFG.player.hp, P.hp + Math.max(0, CFG.player.hp - oldMax)));
  CFG.player.regen = B.regen * (1 + s.hp / 100) + (CFG.player.hp * s.regen) / 100;
  if (B.range) CFG.attack.range = B.range * (1 + (s.range / 100) * (CFG.attack.melee ? 0.5 : 1));
  let size = 1;
  for (const k of PR.augs) size *= AUGS[k].size || 1;
  P.obj.scale.setScalar(size);
}
function initProgress() {
  if (PR.base || !CHAMP) return;
  PR.base = { hp: CFG.player.hp, regen: CFG.player.regen, speed: CFG.player.speed, sprint: CFG.player.sprint, slow: CFG.player.slow, range: CFG.attack.range, dmg: CFG.attack.damage };
  recalcStats();
  renderProgressHud();
}

// ---------- exp / cấp / vàng ----------
function gainXp(n) {
  if (PR.lv >= MAX_LV) return;
  PR.xp += n;
  while (PR.lv < MAX_LV && PR.xp >= xpNeed(PR.lv)) {
    PR.xp -= xpNeed(PR.lv);
    PR.lv++;
    onLevelUp();
  }
  if (PR.lv >= MAX_LV) PR.xp = 0;
}
function onLevelUp() {
  recalcStats();
  P.hp = Math.min(CFG.player.hp, P.hp + CFG.player.hp * 0.1);
  pillar(P.pos, 0xffd166, 7, 1, 1);
  shockwave(P.pos, 3, 0xffd166, 0.6);
  decal(P.pos, 1.8, TEX.rune, 0xffd166, 1.4, { add: true, spin: 2, follow: () => P.pos });
  emit(P.pos.clone().setY(0.3), { type: 'star', n: 20, color: 0xffd166, color2: 0xffffff, speed: 1, up: 5, grav: 2, life: [0.6, 1.1], size: 0.3, spread: 0.9, flat: true });
  sfx('pLevel', { vol: 0.7 });
  dmgNumber(P.pos.clone().setY(P.pos.y + 3.2), `Lên cấp ${PR.lv}!`, '#ffd166', 26);
  const el = $('lvl'); el.classList.remove('up'); void el.offsetWidth; el.classList.add('up');
  if (AUG_AT[PR.lv]) {
    PR.queue.push(AUG_AT[PR.lv]);
    if (!augSafe()) toast('Lõi mới — bấm N để chọn', '#c9a0ff');
  }
}
function addGold(n, show = false) {
  n = Math.round(n);
  PR.gold += n;
  if (show) dmgNumber(P.pos.clone().setY(P.pos.y + 2.8), `+${n} vàng`, '#ffd166', 18);
}
// gọi từ killEnemy
function progressKill(e, mine = true) {
  const k = NET.on ? 1 / coopCount() : 1; // chơi chung: quái đông hơn nên mỗi con thưởng ít hơn
  gainXp(e.def.score * k);
  addGold(e.def.score * GOLD.perKill * k);
  if (mine) for (const s of hookSrcs()) s.onKill?.(e);
}

// ---------- Sự kiện chung (gọi từ damageEnemy / hurtPlayer / onKey / die) ----------
function modDmg(e, dmg, crit) {
  let m = 1;
  if (HIT_SRC !== 'aug') {
    m += pct('dmg') + (HIT_SRC === 'atk' ? pct('atk') : pct('skill'));
    if (crit && HIT_SRC === 'atk') m *= 1 + pct('critDmg') / 2;
  }
  if (e.shred?.t > 0) m *= 1 + 0.015 * e.shred.n;
  if (e.cleave?.t > 0) m *= 1 + 0.05 * e.cleave.n;
  for (const s of hookSrcs()) m *= s.dmgMult?.(e, HIT_SRC) ?? 1; // lõi + trang bị
  if (ABY.on && ABY.cor >= 50) m *= 1.2; // Lòng Hư Không: Ăn Mòn cao = mạnh hơn
  return dmg * Math.max(0.1, m);
}
function afterHit(e, dmg, crit) {
  const src = HIT_SRC;
  const ls = pct('omni') + (src === 'atk' ? pct('ls') + dynStat('ls') / 100 : 0);
  if (ls > 0) healP(dmg * ls);
  if (src === 'aug') return; // sát thương của lõi không kích hoạt lõi khác (tránh vòng lặp)
  for (const s of hookSrcs()) s.onHit?.(e, dmg, crit, src);
}
function progressHurt(dmg) {
  dmg *= 1 - Math.min(0.75, pct('dr'));
  for (const s of hookSrcs()) if (s.onHurt) dmg = s.onHurt(dmg);
  if (P.shield > 0) { const a = Math.min(P.shield, dmg); P.shield -= a; dmg -= a; }
  return dmg;
}
function progressAfterHurt(dmg) { for (const s of hookSrcs()) s.afterHurt?.(dmg); }
// Giáp Thiên Thần: hồi sinh tại chỗ thay vì gục
function tryRevive() {
  if (!hasItem(3026) || gameTime < PR.gaReady) return false;
  const x3 = !!itemX3(3026); // ★3: 60% máu, bất tử 3s, hồi 120s
  PR.gaReady = gameTime + (x3 ? 120 : 180);
  P.hp = CFG.player.hp * (x3 ? 0.6 : 0.4);
  P.invT = x3 ? 3 : 2;
  boom(P.pos.clone().setY(1), 3.5, 0xfff0b0);
  toast('Giáp Thiên Thần: hồi sinh!', '#fff0b0');
  return true;
}
function progressDeath() { for (const s of hookSrcs()) s.onDeath?.(); }
function progressCast(slot) { for (const s of hookSrcs()) s.onCast?.(slot); }

// ---------- VFX trạng thái (khiên, bất tử, hồi máu, tăng tốc, thiêu đốt, xói mòn) ----------
const BUBBLE_VS = `varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`;
const BUBBLE_FS = `uniform vec3 uColor; uniform float uOp; uniform float uT;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  // clamp: dot() có thể nhích quá 1 -> pow(số âm) = NaN -> bloom lan NaN thành mảng đen
  float f = pow(clamp(1.0 - abs(dot(vN, vV)), 0.0, 1.0), 2.4);
  float hex = smoothstep(0.82, 1.0, abs(sin(vP.y * 9.0 - uT * 2.0) * sin(atan(vP.z, vP.x + 1e-4) * 8.0 + uT)));
  float a = clamp((f * 0.95 + 0.05 + hex * 0.25 * (0.3 + f)) * uOp, 0.0, 1.0);
  gl_FragColor = vec4(uColor * (0.7 + f * 0.8), a);
}`;
function bubbleMat(color) {
  return new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(color) }, uOp: { value: 1 }, uT: { value: 0 } }, vertexShader: BUBBLE_VS, fragmentShader: BUBBLE_FS, transparent: true, depthWrite: false, blending: ADD });
}
const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), bubbleMat(0x9fd8ff));
bubble.visible = false;
bubble.renderOrder = 6;
scene.add(bubble);
let hasteRune = null;
// choáng: vòng sao vàng xoay quanh trên đầu tướng
const stunStars = new THREE.Group();
for (let i = 0; i < 4; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.star, color: 0xffe060, transparent: true, depthWrite: false, blending: ADD }));
  s.renderOrder = 7;
  stunStars.add(s);
}
stunStars.visible = false;
scene.add(stunStars);
function updateStunStars(alive, h) {
  const on = alive && P.ccLock && P.state === 'lock' && P.stunT > gameTime;
  stunStars.visible = on;
  if (!on) return;
  const r = 0.35 + h * 0.1;
  stunStars.position.copy(P.pos).setY(P.pos.y + h * 1.1);
  stunStars.children.forEach((s, i) => {
    const a = gameTime * 5 + (i / stunStars.children.length) * Math.PI * 2;
    s.position.set(Math.cos(a) * r, Math.sin(a * 2) * 0.06, Math.sin(a) * r);
    s.scale.setScalar((0.32 + 0.06 * Math.sin(gameTime * 12 + i)) * (0.6 + h * 0.15));
    s.material.rotation = gameTime * 3 + i;
  });
}
function updateStatusFx(dt) {
  if (!CHAMP) return;
  const alive = P.state !== 'dead', h = CFG.player.height || 2;
  updateStunStars(alive, h);
  // khiên (xanh) / bất tử do lõi (vàng hoặc tím): bong bóng phát sáng quanh người
  const inv = alive && P.invFxT > gameTime, sh = alive && P.shield > 0;
  bubble.visible = inv || sh;
  if (bubble.visible) {
    const u = bubble.material.uniforms;
    u.uColor.value.set(inv ? P.invFxColor : 0x8fd0ff);
    u.uT.value = gameTime;
    u.uOp.value = inv ? 0.9 + Math.sin(gameTime * 14) * 0.1 : Math.min(0.75, 0.3 + (P.shield / CFG.player.hp) * 3);
    bubble.position.copy(P.pos).setY(P.pos.y + h * 0.5);
    bubble.scale.set(h * 0.55, h * 0.65, h * 0.55).multiplyScalar(P.obj.scale.x);
    if (Math.random() < dt * (inv ? 18 : 5)) emit(_ev.copy(P.pos).setY(P.pos.y + Math.random() * h), { n: 1, color: inv ? P.invFxColor : 0x8fd0ff, speed: 0.6, up: 1.2, life: [0.4, 0.8], size: 0.2, spread: 0.6 });
  }
  // hồi máu: dấu + xanh lá bay lên (theo lượng máu hồi)
  if (P.healFx > CFG.player.hp * 0.006) {
    const n = Math.min(8, Math.ceil(P.healFx / (CFG.player.hp * 0.02)));
    P.healFx = 0;
    emit(P.pos.clone().setY(P.pos.y + 0.4), { type: 'star', n, color: 0x7dff8a, color2: 0xd8ffc0, speed: 0.6, up: 2.6, grav: -0.5, life: [0.6, 1], size: 0.32, spread: 0.6, flat: true });
  }
  // tăng tốc chạy (lõi / Tristana Q / Teemo E / Yi R): vệt gió dưới chân khi đang chạy
  if (alive && P.state === 'loco' && moving() && (P.hasteT > 0 || dynStat('ms') > 0) && Math.random() < dt * 20) {
    const back = fwdOf(P.obj.rotation.y).multiplyScalar(-0.6);
    emit(P.pos.clone().add(back).setY(0.15 + Math.random() * 0.4), { type: 'smoke', n: 1, color: 0xe8f4ff, speed: 0.8, flat: true, life: [0.3, 0.5], size: 0.5, sizeEnd: 1.2, alpha: 0.35 });
    emit(P.pos.clone().add(back).setY(0.3 + Math.random() * 1.2), { n: 1, color: CHAMP.cfg.attack.color ?? 0xffffff, color2: 0xffffff, dir: back.normalize(), cone: 0.1, speed: 5, life: [0.12, 0.2], size: 0.18 });
  }
  // Tristana Q: vòng rune vàng dưới chân + tia lửa bay lên
  if (CHAMP.id === 'tristana' && P.hasteT > 0 && alive) {
    if (!hasteRune || !hasteRune.parent) hasteRune = decal(P.pos, 1.6, TEX.rune, 0xffc23a, CFG.q.dur, { add: true, spin: 1.5, follow: () => P.pos, opacity: 0.8 });
    if (Math.random() < dt * 16) emit(_ev.copy(P.pos).setY(0.2), { n: 1, color: 0xffd040, color2: 0xff7a20, speed: 0.5, up: 3, life: [0.4, 0.7], size: 0.25, spread: 0.7, flat: true });
  } else if (hasteRune?.parent && !(P.hasteT > 0)) { scene.remove(hasteRune); }
  // quái: thiêu đốt (lửa bốc lên) · xói mòn (mảnh tím) · làm chậm (băng giá nhẹ)
  for (const e of enemies) {
    if (e.dying) continue;
    if (e.burn?.t > 0 && Math.random() < dt * 22) {
      emit(_ev.copy(e.pos).setY(e.pos.y + e.baseY * (0.4 + Math.random() * 0.9)), { n: 1, color: 0xff8a20, color2: 0xffd060, speed: 0.4, up: 2.4, grav: -1, life: [0.3, 0.55], size: 0.35 + e.def.r * 0.2, sizeEnd: 0.05, spread: e.def.r * 0.6 });
      if (Math.random() < 0.25) emit(_ev, { type: 'smoke', n: 1, color: 0x403530, speed: 0.3, up: 1.5, life: [0.6, 1], size: 0.4, sizeEnd: 1.2, alpha: 0.35 });
    }
    if (e.shred?.t > 0 && Math.random() < dt * e.shred.n * 0.8) emit(_ev.copy(e.pos).setY(e.pos.y + e.baseY), { type: 'star', n: 1, color: 0xc070ff, speed: 1.5, grav: 3, life: [0.3, 0.5], size: 0.2, spread: e.def.r * 0.7 });
    if (e.slowT > 0 && Math.random() < dt * 4) emit(_ev.copy(e.pos).setY(0.2), { n: 1, color: 0x9fdcff, speed: 0.3, up: 0.8, life: [0.4, 0.7], size: 0.2, spread: e.def.r, flat: true });
  }
}

function updateProgress(dt) {
  if (!PR.base) return;
  PR.goldAcc += dt * GOLD.perSec;
  if (PR.goldAcc >= 1) { const g = Math.floor(PR.goldAcc); PR.goldAcc -= g; PR.gold += g; }
  const ms = 1 + pct('ms') + dynStat('ms') / 100;
  CFG.player.speed = PR.base.speed * ms;
  CFG.player.sprint = PR.base.sprint * ms;
  CFG.player.slow = PR.base.slow * Math.min(ms, 1.3);
  if (P.shieldT > 0 && (P.shieldT -= dt) <= 0) P.shield = 0;
  if (P.hot) { if (P.state !== 'dead') healP(P.hot.rate * dt); if ((P.hot.t -= dt) <= 0) P.hot = null; }
  for (const e of enemies) {
    if (e.dying) continue;
    if (e.shred && (e.shred.t -= dt) <= 0) e.shred = null;
    if (e.cleave && (e.cleave.t -= dt) <= 0) e.cleave = null;
    const b = e.burn;
    if (b) {
      b.t -= dt; b.acc += dt;
      if (b.acc >= 0.5) { b.acc -= 0.5; augHit(e, b.dps * 0.5, false, '🔥'); }
      if (b.t <= 0) e.burn = null;
    }
  }
  if (P.state !== 'dead') for (const s of hookSrcs()) s.update?.(dt);
  // chơi chung không dừng game: chỉ tự mở bảng lõi khi an toàn (giữa 2 đợt / không quái gần), còn lại bấm N
  if (PR.queue.length && !MODAL && P.state !== 'dead' && started && augSafe()) openAugPick();
}

// ---------- Thông báo nhỏ ----------
function toast(text, color = '#fff') { dmgNumber(P.pos.clone().setY(P.pos.y + 3.6), text, color, 20); }

// ---------- Màn chọn lõi ----------
function setModal(m, relock = true) {
  MODAL = m;
  if (m) { document.exitPointerLock(); mouseDown = false; }
  else if (relock && started && P.state !== 'dead') lockPointer();
}
function rollOffer(tier) {
  const pool = Object.keys(AUGS).filter((k) => AUGS[k].r === tier && !hasAug(k) && augAllowed(k));
  for (let i = pool.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, 3);
}
function openAugPick() {
  const tier = PR.queue[0];
  PR.offer = rollOffer(tier);
  PR.rerolls = 1;
  if (!PR.offer.length) { PR.queue.shift(); return; }
  setModal('aug');
  renderAugPick();
  $('augPick').classList.remove('hidden');
  sfx('pAug', { vol: 0.6 });
}
function renderAugPick() {
  const tier = PR.queue[0], T = TIER[tier];
  $('apTitle').innerHTML = `Cấp ${PR.lv} — Chọn Lõi <span style="color:${T.color}">${T.name}</span>`;
  $('apSub').textContent = `Đã có ${PR.augs.length} lõi · Game tạm dừng`;
  const wrap = $('apCards');
  wrap.innerHTML = '';
  for (const k of PR.offer) {
    const a = AUGS[k], c = document.createElement('div');
    c.className = 'ac';
    c.style.setProperty('--tc', TIER[a.r].color);
    c.innerHTML = `<img src="${AUG_ICON + a.icon}" alt=""><div class="t">${TIER[a.r].name}</div><div class="n">${a.n}</div><div class="d">${a.d}</div>`;
    c.onclick = () => chooseAug(k);
    wrap.appendChild(c);
  }
  // hết lượt miễn phí: mua thêm bằng vàng (giá tăng dần mỗi lần mua, tính cả game)
  const free = PR.rerolls > 0, rc = rerollCost();
  $('apReroll').innerHTML = free ? `↻ Đổi lõi (${PR.rerolls}) <span style="opacity:.6">[R]</span>`
    : `↻ Đổi lõi — <span class="coin"></span>${rc} <span style="opacity:.6">(có ${PR.gold}) [R]</span>`;
  $('apReroll').classList.toggle('off', !free && PR.gold < rc);
}
const rerollCost = () => Math.round((400 * 1.5 ** PR.rerollBuys) / 50) * 50; // 400, 600, 900, 1350, 2050…
function rerollAug() {
  if (MODAL !== 'aug') return;
  if (PR.rerolls > 0) PR.rerolls--;
  else {
    const rc = rerollCost();
    if (PR.gold < rc) return;
    PR.gold -= rc;
    PR.rerollBuys++;
  }
  sfx('pBuy', { vol: 0.4 });
  const tier = PR.queue[0], old = PR.offer;
  PR.offer = rollOffer(tier).filter((k) => !old.includes(k)).concat(rollOffer(tier)).filter((k, i, a) => a.indexOf(k) === i).slice(0, 3);
  renderAugPick();
}
$('apReroll').onclick = rerollAug;
function pickAug(k, bonus = false) {
  PR.augs.push(k);
  augPickFx(AUGS[k].r);
  AUGS[k].onPick?.();
  recalcStats();
  renderProgressHud();
  if (bonus) toast(`+ ${AUGS[k].n}`, TIER[AUGS[k].r].color);
}
function augPickFx(tier) {
  const c = parseInt(TIER[tier].color.slice(1), 16);
  pillar(P.pos, c, tier >= 8 ? 10 : 8, 1.2, 1.2);
  shockwave(P.pos, tier >= 8 ? 5 : 3.5, c, 0.7);
  decal(P.pos, 2.2, TEX.rune, c, 1.6, { add: true, spin: -2, follow: () => P.pos });
  emit(P.pos.clone().setY(0.3), { type: 'star', n: 16 + tier * 3, color: c, color2: 0xffffff, speed: 1.5, up: 6, grav: 2, life: [0.7, 1.3], size: 0.35, spread: 1, flat: true });
}
function chooseAug(k) {
  if (MODAL !== 'aug') return;
  PR.queue.shift();
  PR.offer = null;
  $('augPick').classList.add('hidden');
  sfx('pBuy', { vol: 0.6 });
  pickAug(k);
  banner(AUGS[k].n, 1.5);
  if (PR.queue.length) openAugPick(); // lên nhiều cấp cùng lúc
  else setModal(null);
}

// ---------- Cửa hàng ----------
let shopSel = null, shopSellIdx = -1, shopMsg = '', shopPv = 'sell'; // shopPv: xem trước 'upg' (nâng cấp) / 'sell' khi chọn món đang có
function itemCost(id) {
  const it = ITEMS[id], inv = [...PR.items], used = [];
  let cost = it.g;
  for (const c of it.from || []) {
    const i = inv.indexOf(c);
    if (i >= 0) { inv.splice(i, 1); cost -= ITEMS[c].g; used.push(c); }
  }
  return { cost, used };
}
// ---------- Nâng cấp trang bị ★1–★3 (chỗ tiêu vàng khi đã đủ 6 món) ----------
// mỗi bậc +25% chỉ số của món (nội tại `p` giữ nguyên). Chỉ món cuối (không dùng để ghép món khác, không phải đồ cơ bản)
const UPG = { max: 3, mult: 0.25, cost: [0.5, 0.8, 1.2] }; // giá bậc n = giá món × cost[n]
const ITEM_COMP = new Set(Object.values(ITEMS).flatMap((i) => i.from || []).map(Number));
const upgradable = (id) => !ITEMS[id].basic && !ITEM_COMP.has(+id);
const itemLv = (id) => PR.itemLv[id] || 0;
function itemSt(id, lv = itemLv(id)) {
  const k = 1 + UPG.mult * lv, o = {};
  for (const s in ITEMS[id].st || {}) o[s] = Math.round(ITEMS[id].st[s] * k);
  return o;
}
const upgStepCost = (id, lv) => Math.round((ITEMS[id].g * UPG.cost[lv]) / 50) * 50;
const upgCost = (id) => upgStepCost(id, itemLv(id));
const upgSpent = (id) => { let g = 0; for (let l = 0; l < itemLv(id); l++) g += upgStepCost(id, l); return g; };
const stars = (lv) => '★'.repeat(lv);
function canUpgrade(id) {
  if (!upgradable(id)) return 'Món này không nâng cấp được';
  if (itemLv(id) >= UPG.max) return 'Đã nâng tối đa ★' + UPG.max;
  if (!atShop()) return 'Chỉ nâng cấp ở bệ hồi sinh (B để về)';
  if (PR.gold < upgCost(id)) return `Thiếu ${upgCost(id) - PR.gold} vàng`;
  return '';
}
function upgradeItem(id) {
  const why = canUpgrade(id);
  if (why) { shopMsg = why; return renderShop(); }
  PR.gold -= upgCost(id);
  PR.itemLv[id] = itemLv(id) + 1;
  shopMsg = '';
  sfx('pBuy', { vol: 0.8 });
  sfx('pAug', { vol: 0.4 });
  const x3 = itemX3(id);
  pillar(P.pos, x3 ? 0xffd166 : 0x7cd8ff, x3 ? 8 : 6, 0.8, 0.9);
  emit(P.pos.clone().setY(0.3), { type: 'star', n: x3 ? 24 : 14, color: x3 ? 0xffd166 : 0x7cd8ff, color2: 0xffffff, speed: 1, up: 5, grav: 2, life: [0.5, 1], size: 0.3, spread: 0.8, flat: true });
  if (x3) toast(`${ITEMS[id].n} ★3: ${x3.d}`, '#ffd166');
  recalcStats();
  renderShop();
  renderProgressHud();
}
// ---------- Mua thêm lõi ngẫu nhiên (ngoài mốc cấp) ----------
const AUG_BUY = { base: 8000, step: 2000, odds: [[1, 0.55], [4, 0.33], [8, 0.12]] }; // bậc: Bạc / Vàng / Kim Cương
const augBuyCost = () => AUG_BUY.base + AUG_BUY.step * (PR.augBuys || 0);
function canBuyAug() {
  if (!atShop()) return 'Chỉ mua ở bệ hồi sinh';
  if (PR.queue.length) return 'Đang có lõi chưa chọn (bấm N)';
  if (PR.gold < augBuyCost()) return `Thiếu ${augBuyCost() - PR.gold} vàng`;
  return '';
}
function buyAug() {
  const why = canBuyAug();
  if (why) { shopMsg = why; return renderShop(); }
  // bậc ngẫu nhiên; bậc đã hết lõi thì lùi sang bậc khác còn lõi
  let r = Math.random(), tier = 1;
  for (const [t, p] of AUG_BUY.odds) { if ((r -= p) < 0) { tier = t; break; } }
  const left = (t) => rollOffer(t).length > 0;
  if (!left(tier)) tier = AUG_BUY.odds.map(([t]) => t).find(left);
  if (!tier) { shopMsg = 'Đã hết lõi để mua'; return renderShop(); }
  PR.gold -= augBuyCost();
  PR.augBuys = (PR.augBuys || 0) + 1;
  PR.queue.push(tier);
  shopMsg = '';
  toggleShop(false);
  openAugPick();
}
// chỉ mua / bán khi đứng trên bệ hồi sinh (xem được cửa hàng ở mọi chỗ)
const atShop = () => horizDist(P.pos, BASE.spawn) < BASE.fountainR + 0.5 || (DS.open && horizDist(P.pos, R_PAD) < 4.9) || (VOID.on && horizDist(P.pos, V_PAD) < 4.9) || (ABY.on && horizDist(P.pos, A_PAD) < 4.9);
function canBuy(id) {
  const it = ITEMS[id], { cost, used } = itemCost(id);
  if (it.tankOnly && !CHAMP?.tank) return 'Chỉ tướng đỡ đòn mới mua được';
  if (!atShop()) return 'Chỉ mua được ở bệ hồi sinh (B để về)';
  if (!it.basic && hasItem(id)) return 'Đã có trang bị này';
  if (it.boots && PR.items.some((x) => ITEMS[x].boots && !used.includes(x))) return 'Chỉ được mang 1 đôi giày';
  if (PR.items.length - used.length >= 6) return 'Hết ô trang bị (tối đa 6)';
  if (PR.gold < cost) return `Thiếu ${cost - PR.gold} vàng`;
  return '';
}
function buyItem(id) {
  const why = canBuy(id);
  if (why) { shopMsg = why; return renderShop(); }
  const { cost, used } = itemCost(id);
  PR.gold -= cost;
  for (const c of used) PR.items.splice(PR.items.indexOf(c), 1);
  PR.items.push(id);
  shopMsg = '';
  sfx('pBuy', { vol: 0.7 });
  recalcStats();
  renderShop();
  renderProgressHud();
}
const sellPrice = (id) => Math.round((ITEMS[id].g + upgSpent(id)) * 0.7); // 70% giá món + vàng đã nâng cấp
function sellItem(idx) {
  const id = PR.items[idx];
  if (id == null) return;
  if (!atShop()) { shopMsg = 'Chỉ bán được ở bệ hồi sinh'; return renderShop(); }
  PR.gold += sellPrice(id);
  PR.items.splice(idx, 1);
  if (id === 3084 && !hasItem(3084)) PR.hsStk = 0; // bán Trái Tim Khổng Thần: mất cộng dồn
  if (!hasItem(id)) delete PR.itemLv[id]; // bán thì mất bậc nâng cấp
  shopSellIdx = -1;
  sfx('pBuy', { vol: 0.5 });
  recalcStats();
  renderShop();
  renderProgressHud();
}
// định dạng số cho mô tả kỹ năng (help trong CHAMPS). live = tính theo chỉ số hiện tại (cấp, trang bị, lõi):
//   f.s: sát thương kỹ năng × (1 + %ST + %ST kỹ năng) (× 1.3 nếu có Mũ Rabadon) · f.a: sát thương đòn đánh × (1 + %ST + %ST đòn đánh)
//   f.cd(slot): hồi chiêu (đã trừ điểm hồi kỹ năng) · f.p: phần trăm · f.hp(tỉ lệ): số máu tương ứng (chỉ khi live)
function skillFmt(c, live) {
  const ks = live ? (1 + pct('dmg') + pct('skill')) * (hasItem(3089) ? 1.3 : 1) : 1;
  const ka = live ? 1 + pct('dmg') + pct('atk') : 1;
  const b = (v) => `<b class="num">${Math.round(v)}</b>`;
  return {
    s: (v) => b(v * ks), a: (v) => b(v * ka),
    p: (v) => `${Math.round(v * 100)}%`,
    hp: (v) => (live ? ` (${b(CFG.player.hp * v)})` : ''),
    cd: (slot) => {
      const cd = c[slot]?.cd;
      if (!cd) return '';
      const t = `Hồi chiêu ${+(live ? realCd(slot) : cd).toFixed(1)}s`;
      return c[slot].asCd ? `${t} (giảm theo tốc đánh, tối thiểu ${c[slot].asCd}s).` : `${t}.`;
    },
  };
}
function skillText(ch, k, live) {
  const h = ch.help?.[k];
  return typeof h === 'function' ? h(live ? CFG : ch.cfg, skillFmt(live ? CFG : ch.cfg, live)) : h || '';
}
function statLines(st) {
  return Object.entries(st || {}).map(([k, v]) => {
    if (k === 'haste_r') return `+${v} Điểm hồi chiêu R`;
    if (k === 'haste_jump') return `+${v} Điểm hồi chiêu Space`;
    const unit = k === 'haste' ? '' : '%';
    return `${v > 0 ? '+' : ''}${v}${unit} ${STAT_NAMES[k] || k}`;
  }).join('<br>');
}
// chỉ số nhân vật từ 1 bộ ST (dùng cho bảng chỉ số trong shop; truyền ST giả định để xem trước khi mua/bán)
function charStats(s) {
  const B = PR.base, A = CFG.attack, f = (k) => (s[k] || 0) / 100;
  const maxHp = Math.max(60, Math.round(B.hp * (1 + f('hp'))));
  const haste = (s.haste || 0);
  return [
    ['Cấp', `${PR.lv}`],
    ['Máu', `${Math.round(Math.min(P.hp, maxHp))} / ${maxHp}`, maxHp],
    ['Hồi máu', `${(B.regen * (1 + f('hp')) + maxHp * f('regen')).toFixed(1)}/giây`, B.regen * (1 + f('hp')) + maxHp * f('regen')],
    ['Sát thương đòn', `${Math.round(B.dmg * (1 + f('dmg') + f('atk')))}`, B.dmg * (1 + f('dmg') + f('atk'))],
    ['Tốc độ đánh', `${(A.rate * (1 + f('as') + dynStat('as') / 100)).toFixed(2)}/giây`, A.rate * (1 + f('as'))],
    ['Chí mạng', `${Math.round(Math.min(1, A.critChance + f('crit') + dynStat('crit') / 100) * 100)}%`, f('crit')],
    ['ST chí mạng', `×${((A.critMult ?? 2) * (1 + f('critDmg') / 2)).toFixed(2)}`, f('critDmg')],
    ['ST kỹ năng', `+${Math.round((f('dmg') + f('skill')) * 100)}%`, f('dmg') + f('skill')],
    ['Giảm hồi chiêu', `${Math.round((1 - 1 / (1 + haste / 100)) * 100)}% (${haste} điểm)`, haste],
    ['Tốc chạy', `${(B.speed * (1 + f('ms') + dynStat('ms') / 100)).toFixed(1)} m/s`, f('ms')],
    ['Tầm đánh', `${(B.range * (1 + f('range') * (A.melee ? 0.5 : 1))).toFixed(1)} m`, f('range')],
    ['Hút máu', `${Math.round((s.ls || 0) + dynStat('ls'))}%`, s.ls || 0],
    ['Hút máu toàn phần', `${Math.round(s.omni || 0)}%`, s.omni || 0],
    ['Giảm ST nhận', `${Math.round(Math.min(75, s.dr || 0))}%`, s.dr || 0],
  ];
}
// ST nếu mua (id) / bán (ô idx) — để xem trước thay đổi chỉ số
function previewST(buyId, sellIdx) {
  const s = { ...ST };
  const add = (st, k = 1) => { for (const x in st || {}) s[x] = (s[x] || 0) + st[x] * k; };
  const own = sellIdx >= 0 ? PR.items[sellIdx] : null;
  if (own != null && shopPv === 'upg') { add(itemSt(own), -1); add(itemSt(own, itemLv(own) + 1)); } // xem trước nâng cấp
  else if (own != null) add(itemSt(own), -1);
  else if (buyId != null) { add(ITEMS[buyId].st); // xem trước cả khi chưa đủ vàng
    for (const c of itemCost(buyId).used) add(ITEMS[c].st, -1); }
  else return null;
  return s;
}
function renderShopStats() {
  if (!PR.base) return;
  const now = charStats(ST), pv = previewST(shopSel, shopSellIdx), next = pv && charStats(pv);
  let h = '<h4>CHỈ SỐ</h4>';
  now.forEach(([name, val, num], i) => {
    let cell = `<b>${val}</b>`;
    if (next && next[i][1] !== val) {
      const up = next[i][2] > num;
      cell = `<b>${val} <span class="${up ? 'up' : 'down'}">→ ${next[i][1]}</span></b>`;
    }
    h += `<div class="row"><span>${name}</span>${cell}</div>`;
  });
  h += `<div class="hint">${next ? (shopSellIdx >= 0 ? (shopPv === 'upg' ? 'Xanh: chỉ số sau khi nâng cấp.' : 'Xanh/đỏ: chỉ số sau khi bán.') : 'Xanh/đỏ: chỉ số sau khi mua.') : 'Chọn trang bị để xem chỉ số thay đổi.'} Tốc độ đánh / chạy chưa tính buff tạm thời của kỹ năng.</div>`;
  // lõi đang có: icon + tên (màu theo bậc) + mô tả
  h += `<h4 style="margin-top:14px">LÕI CÔNG NGHỆ (${PR.augs.length})</h4>`;
  if (!PR.augs.length) h += '<div class="hint" style="margin-top:0">Chưa có lõi — nhận ở cấp 5 / 10 / 15 / 20.</div>';
  for (const k of PR.augs) {
    const a = AUGS[k], t = TIER[a.r];
    h += `<div class="aug" style="--tc:${t.color}"><img src="${AUG_ICON + a.icon}" alt=""><div><b>${a.n}</b><span>${t.name}</span><p>${a.d}</p></div></div>`;
  }
  // kỹ năng: số liệu đã tính theo chỉ số hiện tại
  if (CHAMP) {
    h += `<h4 style="margin-top:14px">KỸ NĂNG</h4><div class="skl">`;
    for (const [k, l] of [['atk', 'Đánh'], ['q', 'Q'], ['e', 'E'], ['jump', 'Space'], ['r', 'R']]) {
      const t = skillText(CHAMP, k, true);
      if (t) h += `<p><span class="k">${l}</span>${t}</p>`;
    }
    h += '<div class="hint" style="margin-top:2px">Số vàng = sát thương hiện tại (đã cộng % Sát thương, % ST kỹ năng / đòn đánh từ cấp, trang bị, lõi).</div></div>';
  }
  $('shopStats').innerHTML = h;
}
function renderShop() {
  $('shopGold').innerHTML = `<span class="coin"></span>${PR.gold}`;
  renderShopStats();
  const list = $('shopList');
  list.innerHTML = '';
  for (const [title, f] of ITEM_GROUPS) {
    list.insertAdjacentHTML('beforeend', `<h4>${title}</h4>`);
    const g = document.createElement('div');
    g.className = 'sgrid';
    for (const id in ITEMS) {
      const it = ITEMS[id];
      if (!f(it)) continue;
      const { cost } = itemCost(+id), d = document.createElement('div');
      d.className = 'si' + (shopSel === +id ? ' sel' : '') + (canBuy(+id) ? ' no' : '') + (hasItem(+id) ? ' own' : '');
      d.innerHTML = `<img src="${itemIcon(id)}" alt="${it.n}" title="${it.n}"><span class="p">${cost}</span>`;
      d.onclick = () => { shopSel = +id; shopSellIdx = -1; shopMsg = ''; renderShop(); };
      d.ondblclick = () => buyItem(+id);
      g.appendChild(d);
    }
    list.appendChild(g);
  }
  // chi tiết
  const det = $('shopDetail');
  const id = shopSellIdx >= 0 ? PR.items[shopSellIdx] : shopSel;
  if (id == null) det.innerHTML = '<div style="opacity:.6;font-size:13px">Chọn trang bị để xem. Bấm đúp để mua nhanh.</div>';
  else {
    const it = ITEMS[id], { cost } = itemCost(id);
    const from = (it.from || []).map((c) => `<img src="${itemIcon(c)}" title="${ITEMS[c].n}" class="${PR.items.includes(c) ? 'have' : ''}">`).join('');
    const selling = shopSellIdx >= 0, lv = selling ? itemLv(id) : 0;
    const canUp = selling && upgradable(id) && lv < UPG.max;
    // món đang có: chỉ số theo bậc hiện tại → bậc kế
    let stats = statLines(selling ? itemSt(id) : it.st);
    if (canUp) stats += `<div style="color:#7cd8ff;margin-top:4px">★${lv + 1}: ${statLines(itemSt(id, lv + 1)).replace(/<br>/g, ' · ')}</div>`;
    det.innerHTML = `<div class="top"><img src="${itemIcon(id)}"><div><div class="nm">${it.n} <span class="stars">${stars(lv)}</span></div><div class="pr">${selling ? 'Bán được ' + sellPrice(id) : cost + ' vàng' + (cost !== it.g ? ` <span style="opacity:.6">(gốc ${it.g})</span>` : '')}</div></div></div>
      <div class="stats">${stats}</div>${it.p ? `<div class="pas">${it.p}</div>` : ''}
      ${ITEM_X3[id] && upgradable(id) ? `<div class="pas" style="color:#ffd166;${lv >= 3 ? '' : 'opacity:.55'}">★★★ ${lv >= 3 ? '' : '(khi lên ★3) '}${ITEM_X3[id].d}</div>` : ''}
      ${from ? `<div class="from">Ghép từ: ${from}</div>` : ''}
      ${selling && upgradable(id) ? `<div class="pas" style="opacity:.6;font-size:12px">Nâng cấp: mỗi bậc +${UPG.mult * 100}% chỉ số (tối đa ★${UPG.max}, lên ★3 mở thêm hiệu ứng đặc biệt). Bán lại hoàn 70% cả vàng nâng cấp.</div>` : ''}
      <div class="smsg">${shopMsg || (selling ? (canUp ? canUpgrade(id) : '') : canBuy(id))}</div>
      <div class="sbtns">${canUp ? `<div class="sbtn upg ${canUpgrade(id) ? 'off' : ''}" id="shopUpg">NÂNG CẤP ★${lv + 1} — ${upgCost(id)}</div>` : ''}
      <div class="sbtn ${selling ? (atShop() ? 'sell' : 'off') : canBuy(id) ? 'off' : ''}" id="shopAct">${selling ? 'BÁN' : 'MUA'}</div></div>`;
    $('shopAct').onclick = () => (selling ? sellItem(shopSellIdx) : buyItem(id));
    const pv = (m) => () => { if (shopPv !== m) { shopPv = m; renderShopStats(); } };
    if (selling) $('shopAct').onmouseenter = pv('sell');
    if (canUp) { $('shopUpg').onclick = () => upgradeItem(id); $('shopUpg').onmouseenter = pv('upg'); }
  }
  // mua thêm lõi ngẫu nhiên
  const ab = $('shopAug'), why = canBuyAug();
  ab.innerHTML = `✦ Lõi ngẫu nhiên — ${augBuyCost()}`;
  ab.title = why || 'Bạc 55% · Vàng 33% · Kim Cương 12%';
  ab.classList.toggle('off', !!why);
  // ô trang bị đang có
  const sl = $('shopSlots');
  sl.innerHTML = '';
  for (let i = 0; i < 6; i++) {
    const d = document.createElement('div'), x = PR.items[i];
    if (x != null) {
      d.innerHTML = `<img src="${itemIcon(x)}" title="${ITEMS[x].n}">${itemLv(x) ? `<i class="ilv">${stars(itemLv(x))}</i>` : ''}`;
      d.onclick = () => { shopSellIdx = i; shopMsg = ''; shopPv = upgradable(x) && itemLv(x) < UPG.max ? 'upg' : 'sell'; renderShop(); };
    }
    if (i === shopSellIdx) d.classList.add('sel');
    sl.appendChild(d);
  }
}
function toggleShop(on = MODAL !== 'shop', relock = true) {
  if (on) {
    if (MODAL) return;
    setModal('shop');
    shopSellIdx = -1; shopMsg = '';
    renderShop();
    $('shop').classList.remove('hidden');
  } else if (MODAL === 'shop') {
    $('shop').classList.add('hidden');
    setModal(null, relock);
  }
}
$('shopClose').onclick = () => toggleShop(false);
$('shopAug').onclick = buyAug;
$('shop').addEventListener('click', (e) => { if (e.target.id === 'shop') toggleShop(false); });
