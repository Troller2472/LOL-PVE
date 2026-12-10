const NET = { ws: null, on: false, id: null, host: null, token: sessionStorage.getItem('lolpve.token') || '', name: '', room: '', rname: '', players: new Map(), remotes: new Map(), sendAcc: 0, leaving: false, closeMsg: '' };
const NET_HZ = 20, NET_DELAY = 0.1;
const r2 = (v) => Math.round(v * 100) / 100;
const isHost = () => NET.on && NET.id === NET.host;

function netSend(o) { if (NET.ws?.readyState === 1) NET.ws.send(JSON.stringify(o)); }
function netEv(o) { if (NET.on) netSend({ t: 'ev', ...o }); }
// opt: { create: true, rname } = tạo phòng mới · { room: 'ABCD' } = vào phòng theo mã · {} = vào nhanh phòng còn chỗ
function netConnect(name, opt = {}) {
  if (NET.ws) return;
  NET.name = name;
  NET.closeMsg = '';
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  NET.ws = ws;
  mpNote('Đang kết nối…');
  renderLobby();
  ws.onopen = () => netSend({ t: 'hello', name, champ: CHAMP?.id || selId, token: NET.token, room: opt.room || '', create: !!opt.create, rname: opt.rname || '' });
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } netMsg(m); };
  ws.onclose = () => {
    const was = NET.on;
    NET.ws = null; NET.on = false; NET.id = null; NET.host = null; NET.room = ''; NET.rname = '';
    adoptGhosts(); // chơi tiếp một mình với quái đang có
    for (const id of [...NET.remotes.keys()]) removeAvatar(id);
    clearHeimTurrets(null, true); // trụ tối thượng của người khác (kể cả người chưa có avatar)
    clearRemoteShrooms();
    NET.players.clear();
    if (NET.leaving) { NET.leaving = false; mpNote(''); }
    else {
      mpNote(NET.closeMsg || (was ? 'Mất kết nối phòng.' : 'Không vào được phòng.'));
      if (started) banner(NET.closeMsg || 'Mất kết nối phòng', 3);
    }
    renderLobby();
  };
}
function netLeave() { NET.leaving = true; sessionStorage.removeItem('lolpve.net'); sessionStorage.removeItem('lolpve.room'); netSend({ t: 'bye' }); NET.ws?.close(); }
// đứng thành vòng quanh tâm map theo thứ tự vào phòng
function placeAtSpawn() {
  const ids = [...NET.players.values()].sort((a, b) => a.joined - b.joined).map((p) => p.id);
  const i = Math.max(0, ids.indexOf(NET.id)), a = (i / 8) * Math.PI * 2;
  const S = curSpawn();
  P.pos.set(S.x + Math.cos(a) * 3, 0, S.z + Math.sin(a) * 3); // quanh bệ hồi sinh
}
function netMsg(m) {
  switch (m.t) {
    case 'welcome': {
      NET.on = true; NET.id = m.id; NET.host = m.host; NET.token = m.token;
      sessionStorage.setItem('lolpve.token', m.token);
      sessionStorage.setItem('lolpve.net', NET.name);
      NET.room = m.room || ''; NET.rname = m.rname || '';
      sessionStorage.setItem('lolpve.room', NET.room);
      // mã phòng lên thanh địa chỉ để copy link mời bạn
      try { const u = new URL(location.href); u.searchParams.set('room', NET.room); history.replaceState(null, '', u); } catch {}
      NET.players.clear();
      for (const p of m.players) NET.players.set(p.id, p);
      // người đầu tiên vào phòng: lấy map đang chọn ở máy mình
      if (isHost() && NET.players.size === 1 && m.map !== MAP_ID) netSend({ t: 'map', id: MAP_ID });
      else if (m.map !== MAP_ID) buildMap(m.map);
      if (CHAMP) placeAtSpawn();
      if (!isHost()) { clearEnemies(); ROSTER.clear(); }
      mpNote('');
      renderLobby();
      banner(`Đã vào phòng ${NET.room}`, 2);
      break;
    }
    case 'full': NET.closeMsg = 'Phòng đã đủ 8 người.'; sessionStorage.removeItem('lolpve.room'); break;
    case 'noroom':
      NET.closeMsg = m.why === 'many' ? 'Server đã quá nhiều phòng, thử lại sau.' : `Không có phòng ${m.room || ''} (có thể đã đóng).`;
      sessionStorage.removeItem('lolpve.room');
      break;
    case 'join': NET.players.set(m.p.id, m.p); renderLobby(); banner(`${m.p.name} vào phòng`); break;
    case 'info': {
      const p = NET.players.get(m.id);
      if (p) Object.assign(p, { name: m.name, champ: m.champ });
      else NET.players.set(m.id, { id: m.id, name: m.name, champ: m.champ, joined: m.joined });
      NET.remotes.get(m.id)?.setName?.(m.name);
      renderLobby();
      break;
    }
    case 'leave': {
      const p = NET.players.get(m.id);
      NET.players.delete(m.id);
      removeAvatar(m.id);
      renderLobby();
      if (p) banner(`${p.name} rời phòng`);
      break;
    }
    case 'host':
      NET.host = m.id;
      if (m.id === NET.id) adoptGhosts(); // mình thành chủ phòng: tiếp quản quái
      for (const av of NET.remotes.values()) av.setName(av.name);
      renderLobby();
      if (m.id === NET.id) banner('Bạn là chủ phòng');
      break;
    case 'map':
      if (m.id !== MAP_ID) { buildMap(m.id); pushOut(P.pos, CFG.player.radius); if (started) banner(`Map: ${MAP.name}`); }
      localStorage.setItem('lolpve.map', MAP_ID);
      renderLobby();
      break;
    case 'st': netState(m); break;
    case 'ev': netEvent(m); break;
  }
}

// ---------- gửi trạng thái tướng của mình ----------
function netSendState(dt) {
  if (!NET.on || !CHAMP || !lower) return;
  if ((NET.sendAcc += dt) < 1 / NET_HZ) return;
  NET.sendAcc = 0;
  const L = (l) => (l.cur ? [l.curName, r2(l.cur.time), r2(l.cur.timeScale), l.cur.loop === THREE.LoopRepeat ? 1 : 0] : null);
  netSend({
    t: 'st', c: CHAMP.id, p: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)], y: r2(P.obj.rotation.y),
    lo: L(lower), up: L(upper), tw: r2(AP.twist * AP.w), pt: r2(AP.pitch * AP.w), ay: r2(aimYaw()),
    hp: Math.round(P.hp), mh: Math.round(CFG.player.hp), d: P.state === 'dead' ? 1 : 0, sl: P.stealthT > 0 ? 1 : 0,
    iv: model.visible ? 0 : 1, bu: P.state === 'dead' ? 0 : P.invFxT > gameTime ? P.invFxColor : P.shield > 0 ? 0x8fd0ff : P.ambParryT > 0 ? 0xffb070 : 0,
    lv: PR.lv, rv: DOWN.on ? r2(DOWN.rv) : 0, dn: DOWN.on ? Math.ceil(DOWN.t) : 0, // cấp · tiến độ được cứu · giây còn gục
  });
  netFlushFx();
}

// ---------- model người khác: tải 1 lần mỗi tướng, clone cho từng người ----------
const AV_SRC = {};
function avatarSrc(id) {
  return (AV_SRC[id] ??= (async () => {
    const ch = CHAMPS[id];
    const g = await loader.loadAsync(ch.model);
    const list = g.animations.slice();
    for (const [name, [a, b]] of Object.entries(ch.clipTrim || {})) {
      const i = list.findIndex((c) => c.name === name);
      if (i >= 0) list[i] = THREE.AnimationUtils.subclip(list[i], name, a, b, 30);
    }
    const broken = new Set(list.filter(isBrokenClip).map((c) => c.name));
    const lowerSet = new Set();
    if (ch.lowerRoots) for (const r of ch.lowerRoots) g.scene.getObjectByName(r)?.traverse((o) => lowerSet.add(o.name));
    else g.scene.traverse((o) => { if (LOWER_RE.test(o.name)) lowerSet.add(o.name); });
    const split = (c, isL) => { const x = c.clone(); x.tracks = x.tracks.filter((t) => lowerSet.has(t.name.split('.')[0]) === isL); return x; };
    const src = { ch, scene: g.scene, broken, clipsL: {}, clipsU: {}, rootInterp: {}, dur: {}, scale: ch.scale || 1, headY: 2 };
    for (const c of list) {
      src.clipsL[c.name] = split(c, true);
      src.clipsU[c.name] = split(c, false);
      src.dur[c.name] = c.duration;
      const t = c.tracks.find((t) => t.name === 'Root.quaternion');
      if (t) src.rootInterp[c.name] = t.createInterpolant();
    }
    // scale giống loadChampion: theo chiều cao xương Head trong tư thế idle
    const tmp = SkeletonUtils.clone(g.scene), mx = new THREE.AnimationMixer(tmp);
    tmp.rotation.y = ch.yawOffset || 0;
    const idle = list.find((c) => c.name === ch.anim.idle);
    if (idle) mx.clipAction(idle).play();
    mx.update(0.01);
    tmp.updateMatrixWorld(true);
    const head = tmp.getObjectByName('Head');
    const y = head ? head.getWorldPosition(new THREE.Vector3()).y : 2;
    if (ch.headHeight) src.scale = ch.headHeight / Math.max(0.01, y);
    src.headY = Math.max(1, y * src.scale);
    mx.stopAllAction();
    return src;
  })());
}
function makeAvatar(id, champ) {
  const obj = new THREE.Group();
  scene.add(obj);
  const lblCv = document.createElement('canvas');
  lblCv.width = 256; lblCv.height = 64;
  const lblTex = new THREE.CanvasTexture(lblCv);
  lblTex.colorSpace = THREE.SRGBColorSpace;
  const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: lblTex, depthTest: false, depthWrite: false, fog: false, transparent: true }));
  lbl.scale.set(2.6, 0.65, 1);
  lbl.renderOrder = 10;
  lbl.position.y = 2.6;
  obj.add(lbl);
  const av = {
    id, champ, obj, lbl, lblCv, lblTex, buf: [], st: null, lastT: performance.now() / 1000, ready: false, src: null,
    name: NET.players.get(id)?.name || '?', hpK: -1, cur: { tw: 0, pt: 0, ay: 0 },
    setName(n) { this.name = n; this.hpK = -1; },
  };
  NET.remotes.set(id, av);
  loadRemoteSfx(champ);
  avatarSrc(champ).then((src) => {
    if (NET.remotes.get(id) !== av) return; // đã rời / đổi tướng trong lúc tải
    const model = SkeletonUtils.clone(src.scene);
    model.rotation.y = src.ch.yawOffset || 0;
    model.scale.setScalar(src.scale);
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    obj.add(model);
    Object.assign(av, {
      src, model, mixer: new THREE.AnimationMixer(model), save: new Map(),
      lo: { clips: src.clipsL, acts: {}, cur: null, name: null }, up: { clips: src.clipsU, acts: {}, cur: null, name: null },
      spines: ['Spine1', 'SpineMid', 'Spine2', 'Spine3'].map((n) => model.getObjectByName(n)).filter(Boolean),
      rootBone: model.getObjectByName('Root'), ready: true,
    });
    lbl.position.y = src.headY + 0.75;
    if (av.st) avAnim(av, av.st);
  }).catch((err) => console.warn('Không tải được model người chơi', champ, err));
  return av;
}
function removeAvatar(id) {
  clearRemoteShrooms(id);
  clearHeimTurrets(id); // trụ Heimerdinger của người rời phòng (kể cả khi chưa có avatar)
  const av = NET.remotes.get(id);
  if (!av) return;
  NET.remotes.delete(id);
  av.mixer?.stopAllAction();
  scene.remove(av.obj);
  if (av.bubble) { scene.remove(av.bubble); av.bubble.material.dispose(); }
  removeRing(id);
  av.lbl.material.dispose();
  av.lblTex.dispose();
}
function netState(m) {
  if (!NET.players.has(m.f) || !CHAMPS[m.c] || !Array.isArray(m.p)) return;
  let av = NET.remotes.get(m.f);
  if (av && av.champ !== m.c) { removeAvatar(m.f); av = null; }
  if (!av) av = makeAvatar(m.f, m.c);
  const now = performance.now() / 1000;
  if (!av.buf.length) av.obj.position.set(m.p[0], m.p[1], m.p[2]);
  av.lastT = now;
  av.buf.push({ t: now, x: m.p[0], y: m.p[1], z: m.p[2], yaw: m.y, tw: m.tw || 0, pt: m.pt || 0, ay: m.ay || 0 });
  if (av.buf.length > 30) av.buf.shift();
  av.st = m;
  if (av.ready) avAnim(av, m);
}
// đổi clip khi tên khác; cùng clip mà lệch thời điểm > 0.25s (vd đánh lại từ đầu) thì nhảy tới đúng chỗ
function avPlay(av, L, s) {
  if (!s) return;
  let [name, time, speed, loop] = s;
  if (!name || !L.clips[name] || av.src.broken.has(name)) name = av.src.ch.anim.idle;
  if (!L.clips[name]) return;
  const a = (L.acts[name] ??= av.mixer.clipAction(L.clips[name]));
  if (L.name !== name) {
    a.reset();
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = !loop;
    a.setEffectiveWeight(1);
    a.play();
    if (L.cur && L.cur !== a) a.crossFadeFrom(L.cur, 0.15, false);
    L.cur = a; L.name = name;
    a.time = time;
  } else {
    const d = Math.abs(a.time - time), D = av.src.dur[name] || 1;
    if (d > 0.25 && !(loop && Math.abs(d - D) < 0.25)) { a.paused = false; a.enabled = true; a.time = time; }
  }
  a.timeScale = speed ?? 1;
}
function avAnim(av, m) { avPlay(av, av.lo, m.lo); avPlay(av, av.up, m.up); }
// thân trên: bù Root khi thân trên chạy clip khác chân + xoay/cúi theo hướng ngắm (bản rút gọn của applyAimPose)
function avAim(av) {
  const sp = av.spines;
  if (!sp.length) return;
  for (const b of sp) {
    let s = av.save.get(b);
    if (!s) av.save.set(b, (s = { bq: new THREE.Quaternion(), mq: new THREE.Quaternion(), ok: false }));
    if (s.ok && b.quaternion.equals(s.mq)) b.quaternion.copy(s.bq);
    s.bq.copy(b.quaternion);
  }
  if (av.rootBone && av.up.cur) {
    _qc.identity();
    let cum = 0;
    for (const name in av.up.acts) {
      const act = av.up.acts[name];
      const w = act.isScheduled() ? act.getEffectiveWeight() : 0;
      if (w < 0.001) continue;
      cum += w;
      const it = av.src.rootInterp[name];
      if (it && name !== av.lo.name) {
        const r = it.evaluate(act.time);
        _qb.set(r[0], r[1], r[2], r[3]);
        _qa.copy(av.rootBone.quaternion).invert().multiply(_qb);
      } else _qa.identity();
      _qc.slerp(_qa, w / cum);
    }
    if (cum > 0) { _qc.slerp(_ID, 1 - Math.min(1, cum)); sp[0].quaternion.premultiply(_qc); }
  }
  const c = av.cur, n = sp.length;
  if (Math.abs(c.tw) + Math.abs(c.pt) > 0.005) {
    const pitchAxis = new THREE.Vector3(Math.cos(c.ay), 0, -Math.sin(c.ay));
    for (const b of sp) { rotBoneWorld(b, UP, c.tw / n); rotBoneWorld(b, pitchAxis, c.pt / n); }
  }
  for (const b of sp) { const s = av.save.get(b); s.mq.copy(b.quaternion); s.ok = true; }
}
function avDrawLabel(av) {
  const st = av.st, k = st ? THREE.MathUtils.clamp(st.hp / Math.max(1, st.mh), 0, 1) : 1;
  const down = !!st?.d;
  const key = Math.round(k * 50) + (av.id === NET.host ? 100 : 0) + av.name + '|' + (st?.lv || 1) + '|' + (down ? 'd' + (st.dn || 0) + ':' + Math.round((st.rv || 0) * 20) : '');
  if (key === av.hpK) return;
  av.hpK = key;
  const g = av.lblCv.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  g.font = 'bold 24px sans-serif';
  g.textAlign = 'center';
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(0,0,0,.75)';
  const txt = (av.id === NET.host ? '★ ' : '') + av.name;
  g.strokeText(txt, 128, 26);
  g.fillStyle = down ? '#ff8a7a' : av.id === NET.host ? '#e8c060' : '#d8e2ee';
  g.fillText(txt, 128, 26);
  g.fillStyle = 'rgba(0,0,0,.7)';
  g.fillRect(14, 33, 34, 20); // ô cấp bên trái thanh máu
  g.fillRect(46, 36, 164, 14);
  g.font = 'bold 16px sans-serif';
  g.fillStyle = '#ffd166';
  g.fillText(String(st?.lv || 1), 31, 49);
  if (down) { // gục: thanh xanh = tiến độ được cứu + số giây còn lại
    g.fillStyle = '#7dff9a';
    g.fillRect(48, 38, 160 * THREE.MathUtils.clamp(st.rv || 0, 0, 1), 10);
    g.font = 'bold 15px sans-serif';
    g.fillStyle = '#ff8a7a';
    g.fillText(`GỤC ${st.dn || 0}s`, 232, 49);
  } else {
    g.fillStyle = k > 0.5 ? '#3fbf5f' : k > 0.25 ? '#d9a62e' : '#d9443a';
    g.fillRect(48, 38, 160 * k, 10);
  }
  av.lblTex.needsUpdate = true;
}
function updateRemotes(dt) {
  netFxReplay();
  updateRemoteShrooms(dt);
  if (!NET.remotes.size) return updateReviveTip();
  const now = performance.now() / 1000, rt = now - NET_DELAY;
  for (const av of NET.remotes.values()) {
    const stale = now - av.lastT > 60; // tab bạn bè bị ẩn thì trình duyệt ngừng gửi: vẫn đứng đó, quá 60s mới ẩn
    av.obj.visible = !stale;
    if (stale || !av.buf.length) continue;
    // nội suy giữa 2 mẫu bao quanh thời điểm rt
    const b = av.buf;
    let i = b.length - 1;
    while (i > 0 && b[i].t > rt) i--;
    const s0 = b[i], s1 = b[Math.min(i + 1, b.length - 1)];
    const k = s1 === s0 ? 1 : THREE.MathUtils.clamp((rt - s0.t) / Math.max(1e-3, s1.t - s0.t), 0, 1);
    av.obj.position.set(s0.x + (s1.x - s0.x) * k, s0.y + (s1.y - s0.y) * k, s0.z + (s1.z - s0.z) * k);
    av.obj.rotation.y = lerpAngle(s0.yaw, s1.yaw, k);
    av.cur.tw = s0.tw + (s1.tw - s0.tw) * k;
    av.cur.pt = s0.pt + (s1.pt - s0.pt) * k;
    av.cur.ay = lerpAngle(s0.ay, s1.ay, k);
    if (av.ready) { av.mixer.update(dt); if (!av.st?.d) avAim(av); avStatus(av); }
    avDrawLabel(av);
    av.lbl.visible = true;
    reviveRing(av.id, av.obj.position, !!av.st?.d, av.st?.rv || 0);
  }
  updateReviveTip();
}
// =====================================================================
//  CHƠI CHUNG — giai đoạn 4: gục / cứu đồng đội
//  Có người khác trong phòng thì chết = gục tại chỗ. Đồng đội còn sống đứng trong REVIVE_R đủ REVIVE_T giây
//  -> dậy tại chỗ với REVIVE_HP máu. Không ai cứu: hết DOWN.t thì hồi sinh ở giữa map (Enter bị khoá).
//  Cả đội cùng gục: còn tối đa WIPE_T giây. Máy người gục tự tính tiến độ từ vị trí avatar người khác,
//  gửi rv / dn trong st để người khác vẽ vòng tiến độ + nhãn "GỤC".
//  Cấp / vàng / lõi / cửa hàng vốn đã riêng từng máy (PR); chơi chung không dừng game nên bảng lõi chỉ tự mở khi an toàn.
// =====================================================================
const REVIVE_R = 2.6, REVIVE_T = 3, REVIVE_HP = 0.4, WIPE_T = 5;
const DOWN = { on: false, t: 0, rv: 0, by: null, wipe: false, txt: '' };
const liveRemotes = () => [...NET.remotes.values()].filter((av) => av.obj.visible && av.st && !av.st.d);
const coopDown = () => NET.on && [...NET.remotes.values()].some((av) => av.obj.visible && av.st);
const downTime = () => Math.min(30, 8 + 1.2 * W.n);
function augSafe() {
  if (VC.on || CINE.on) return false; // đang chiếu cảnh phim: chọn lõi sau
  if (!NET.on) return true;
  return !W.active || !enemies.some((e) => !e.dying && horizDist(e.pos, P.pos) < 14);
}
function startDown() {
  Object.assign(DOWN, { on: true, t: downTime(), rv: 0, by: null, wipe: false, txt: '' });
  $('dead').style.background = 'linear-gradient(#300a0a00 40%, #300a0aaa)'; // nhìn thấy đồng đội đến cứu
}
function endDown() {
  if (!DOWN.on) return;
  DOWN.on = false;
  $('dead').style.background = '';
  $('respawnBtn').textContent = 'Enter — Hồi sinh';
  removeRing('me');
}
function updateDown(dt) {
  if (!DOWN.on) return;
  if (P.state !== 'dead') return endDown();
  const alive = liveRemotes();
  const helper = alive.find((av) => horizDist(av.obj.position, P.pos) < REVIVE_R);
  if (helper) { DOWN.rv += dt / REVIVE_T; DOWN.by = helper.name; }
  else DOWN.rv = Math.max(0, DOWN.rv - dt / REVIVE_T);
  if (!alive.length && !DOWN.wipe) { DOWN.wipe = true; DOWN.t = Math.min(DOWN.t, WIPE_T); banner('Cả đội bị hạ!', 2); }
  if (alive.length) DOWN.wipe = false;
  DOWN.t -= dt;
  reviveRing('me', P.pos, true, DOWN.rv);
  if (DOWN.rv >= 1) return respawn(true, true);
  if (DOWN.t <= 0) return respawn(true);
  const txt = helper ? `${helper.name} đang cứu bạn… ${Math.round(DOWN.rv * 100)}%`
    : `Đồng đội đứng cạnh để cứu · tự hồi sinh sau ${Math.ceil(DOWN.t)}s`;
  if (txt !== DOWN.txt) $('respawnBtn').textContent = DOWN.txt = txt;
}
// vòng cứu dưới người gục: viền mờ = vùng đứng cứu, cung sáng = tiến độ
const RINGS = new Map();
const RING_MAT = new THREE.MeshBasicMaterial({ color: 0x7dff9a, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
const RING_MAT2 = new THREE.MeshBasicMaterial({ color: 0x7dff9a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
function reviveRing(key, pos, show, k) {
  let r = RINGS.get(key);
  if (!show) { if (r) r.g.visible = false; return; }
  if (!r) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.RingGeometry(REVIVE_R - 0.08, REVIVE_R, 48), RING_MAT);
    const bar = new THREE.Mesh(new THREE.RingGeometry(REVIVE_R - 0.3, REVIVE_R - 0.1, 48, 1, 0, 0.001), RING_MAT2);
    base.rotation.x = bar.rotation.x = -Math.PI / 2;
    g.add(base, bar);
    scene.add(g);
    RINGS.set(key, (r = { g, bar, k: -1 }));
  }
  r.g.visible = true;
  r.g.position.set(pos.x, 0.07, pos.z);
  const q = Math.round(THREE.MathUtils.clamp(k, 0, 1) * 48) / 48;
  if (q !== r.k) { // dựng lại cung (ít khi: tối đa 48 bước)
    r.k = q;
    r.bar.geometry.dispose();
    r.bar.geometry = new THREE.RingGeometry(REVIVE_R - 0.3, REVIVE_R - 0.1, 48, 1, Math.PI / 2, Math.max(0.001, q * Math.PI * 2));
  }
}
function removeRing(key) {
  const r = RINGS.get(key);
  if (!r) return;
  scene.remove(r.g);
  r.g.children.forEach((m) => m.geometry.dispose());
  RINGS.delete(key);
}
// dòng chữ giữa màn hình khi mình đang đứng cứu người khác
let reviveTipEl = null;
function updateReviveTip() {
  let txt = '';
  if (P.state !== 'dead') for (const av of NET.remotes.values()) {
    if (av.obj.visible && av.st?.d && horizDist(av.obj.position, P.pos) < REVIVE_R) { txt = `Đang cứu ${av.name}… ${Math.round((av.st.rv || 0) * 100)}%`; break; }
  }
  if (!reviveTipEl) {
    if (!txt) return;
    reviveTipEl = Object.assign(document.createElement('div'), { id: 'reviveTip' });
    reviveTipEl.style.cssText = 'position:fixed;left:50%;top:62%;transform:translateX(-50%);color:#7dff9a;font:bold 20px sans-serif;text-shadow:0 0 6px #000,0 0 2px #000;pointer-events:none;z-index:20';
    document.body.appendChild(reviveTipEl);
  }
  if (reviveTipEl.textContent !== txt) reviveTipEl.textContent = txt;
}

// sự kiện từ người khác (giai đoạn 1: chỉ hình ảnh, không gây sát thương)
function netEvent(m) {
  if (m.k === 'fx') return netFxIn(m);
  if (m.k === 'wall' || m.k === 'shroom' || m.k === 'shroomx' || m.k === 'heimt' || m.k === 'heimtx' || m.k === 'heimth') return netSkillEvent(m);
  if (m.k[0] === 'e' || m.k === 'wave') return netEnemyEvent(m);
  if (m.k[0] === 'v') return voidNetEvent(m); // Hư Không
  const av = NET.remotes.get(m.f);
  if (m.k === 'shot' && Array.isArray(m.o) && Array.isArray(m.d)) {
    const pos = new THREE.Vector3(m.o[0], m.o[1], m.o[2]), dir = new THREE.Vector3(m.d[0], m.d[1], m.d[2]).normalize();
    spawnProj({ owner: 'remote', kind: 'shot', pos, dir, speed: m.s || 60, radius: m.r || 0.15, dmg: 0, color: m.c ?? 0xffffff, range: m.rg || 40 });
    flash(pos, m.c ?? 0xffffff, m.cr ? 0.5 : 0.3);
  } else if (m.k === 'slash' && av?.ready) {
    slashFx(av.obj.position, m.y, m.rg || 3, m.c ?? 0xffffff, m.a || 1);
  }
}

// =====================================================================
//  CHƠI CHUNG — giai đoạn 2: quái + đợt chạy ở máy chủ phòng.
//  Chủ phòng: AI quái (nhắm người chơi gần nhất, cả người khác), gửi 'es' (vị trí/máu) ENET_HZ lần/giây,
//    'en' khi tạo quái, 'er' (danh sách đầy đủ) mỗi 2s cho người vào sau, 'ea' khi quái ra đòn, 'wave' đầu/cuối đợt.
//  Máy khác: quái là bản sao (e.ghost) — không chạy AI. Sát thương + khống chế mình gây ra gửi chủ phòng ('eh').
//  Đòn của quái phát lại trên mọi máy (EACT); mỗi máy chỉ tự kiểm tra trúng tướng của chính mình (hurtPlayer).
// =====================================================================
// id quái: mỗi máy bắt đầu từ 1 dải ngẫu nhiên riêng -> đổi chủ phòng không trùng id cũ
const ENID = { seq: Math.floor(Math.random() * 1000) * 1e6, map: new Map() };
const ENET_HZ = 12;
const NE = { sendAcc: 0, rosterAcc: 0, hits: new Map(), hitAcc: 0 };
// số người trong phòng -> nhân số quái thường (tối đa ×2) và máu (tổng sức chịu đòn ≈ 1 + 0.8×(số người − 1))
const coopN = () => (NET.on ? Math.max(1, NET.players.size) : 1);
const coopCount = () => Math.min(2, 1 + 0.25 * (coopN() - 1));
const coopHp = (def) => { const f = 1 + 0.8 * (coopN() - 1); return def.mini || def.rank === 'boss' ? f : f / coopCount(); };

// người chơi quái có thể nhắm: mình + người khác (vị trí nội suy). ok = nhắm được, live = còn sống (để không đè lên)
function targetList() {
  const L = [{ id: NET.on ? NET.id : null, pos: P.pos, live: P.state !== 'dead', ok: P.state !== 'dead' && !(P.stealthT > 0) }];
  if (NET.on) for (const av of NET.remotes.values()) {
    if (!av.obj.visible || !av.st) continue;
    L.push({ id: av.id, pos: av.obj.position, live: !av.st.d, ok: !av.st.d && !av.st.sl });
  }
  return L;
}
function nearestTarget(L, pos) {
  let best = null, bd = Infinity;
  for (const t of L) {
    if (!t.ok) continue;
    const d = horizDist(t.pos, pos);
    if (d < bd) { bd = d; best = t; }
  }
  return best || { pos: P.pos, ok: false };
}

// ---------- đòn của quái: chủ phòng gọi enemyAct (chạy + gửi), máy khác chạy EACT trên bản sao ----------
function biteHit(e) {
  if (e.def.punch) { // Siêu Lính: cú đấm nặng
    const p = e.pos.clone().addScaledVector(new THREE.Vector3(Math.sin(e.root.rotation.y), 0, Math.cos(e.root.rotation.y)), e.def.r + 0.8).setY(0.3);
    shockwave(p, 2.2, e.def.color, 0.3);
    emit(p, { type: 'smoke', n: 6, color: 0x5a5048, speed: 3, flat: true, up: 0.6, life: [0.3, 0.6], size: 0.6, sizeEnd: 1.6, alpha: 0.4 });
    sfx('smPunch', { pos: e.pos.clone(), vol: 0.6, minGap: 0.05 });
  }
  if (playerHittable() && horizDist(P.pos, e.pos) < e.def.range + 0.6) { hurtPlayer(e.def.dmg); sfx('thud', { vol: 0.5 }); if (e.def.punch) shake(0.25); }
  creepHitStruct(e, 0.6, e.def.dmg);
  if (!e.ghost) creepHitHeimTurret(e.pos, e.def.range + 0.8, e.def.dmg);
}
const EACT = {
  bite(e, o) { creepAttack(e, o.n, o.T, 0.5, () => biteHit(e)); },
  // chuỗi đấm (def.combo): mỗi cú = 1 anim, cú sau nối ngay khi cú trước xong (bị hất tung / chết thì dừng chuỗi)
  combo(e) {
    const seq = e.def.combo;
    const go = (i) => {
      if (i >= seq.length || e.dying || e.kupT > 0) return;
      const [n, T, h] = seq[i];
      creepAttack(e, n, T, h, () => biteHit(e));
      after(T, () => go(i + 1));
    };
    go(0);
  },
  shoot(e, o) { creepAttack(e, o.n, 0.7, 0.45, () => enemyShoot(e, o.to)); },
  slam(e, o) {
    const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(e.pos.x, 0.06, e.pos.z);
    scene.add(ring);
    if (e.slam) scene.remove(e.slam.ring);
    e.slam = { t: 0.9, pos: e.pos.clone(), ring };
    creepAttack(e, o.n, 1.05, 1, () => {});
    sfx('growl', { pos: e.pos.clone(), vol: 0.7 });
  },
  pounce(e, o) {
    const to = new THREE.Vector3(o.to[0], 0, o.to[1]);
    e.leap = { from: e.pos.clone(), to, t: 0, T: 0.55 };
    const c = e.clips[e.anims.pounce];
    if (c) playE(e, e.anims.pounce, { loop: false, speed: c.duration / 0.55, fade: 0.05, restart: true });
    sfx('growl', { pos: e.pos.clone(), vol: 0.6 });
  },
  matk(e) {
    const def = e.def, [an, T, hf] = def.atk;
    creepAttack(e, an, T, hf, () => {
      if (playerHittable() && horizDist(P.pos, e.pos) < def.range + 0.8) { hurtPlayer(def.dmg); sfx('thud', { vol: 0.7 }); sparks(P.pos.clone().setY(1.2), def.color, 5); }
      creepHitStruct(e, 0.8, def.dmg);
      creepHitHeimTurret(e.pos, def.range + 0.8, def.dmg);
    });
  },
  sk(e, o) {
    const sk = e.def.skills?.[o.s];
    if (!sk) return false;
    e.tgt = new THREE.Vector3(o.to[0], 0, o.to[2]);
    return MINI_SKILLS[sk.fn](e, sk);
  },
};
// kỹ năng / cơ chế rồng (phần LONG GIỚI)
EACT.dsk = (e, o) => (DSK[o.s] ? DSK[o.s](e, o) : false);
EACT.dmech = (e, o) => (DMECH[o.m] ? DMECH[o.m](e, o) : false);
// boss Hư Không (phần HƯ KHÔNG)
// tiếng skill (wiki) + câu thoại boss khi dùng skill
const VSK_SFX = { rupture: 'choQ', scream: 'choW', feast: 'choR', call: 'malQ', visions: 'malE', grasp: 'malR' };
const VB_VO = { cho: 'choVo', vel: 'velVo', malz: 'malVo' };
Object.assign(VSK_SFX, { rqShriek: 'growl', bw: 'belW', be: 'belE', bq: 'belQ', bSpear: 'belE', bTide: 'belW', bSweep: 'belQ', bPull: 'belR', bRain: 'belW' }); // Lòng Hư Không
Object.assign(VB_VO, { bel: 'belVo', rq: 'growl' });
EACT.vsk = (e, o) => {
  if (!VSK[o.s]) return false;
  if (VSK_SFX[o.s]) sfx(VSK_SFX[o.s], { pos: e.pos.clone(), vol: 1 });
  if (e.def.vb && !o.s.startsWith('vm') && o.s !== 'eyeShot' && o.s !== 'gkEnd') bossVo(e, VB_VO[e.def.vb], 0.4);
  return VSK[o.s](e, o);
};
EACT.vatk = voidBossAtk;
function enemyAct(e, a, o) {
  const r = EACT[a](e, o);
  if (r !== false && NET.on) netEv({ ...o, k: 'ea', i: e.nid, a }); // o không được có khoá k / i / a
  return r;
}

// ---------- máy khác: gom sát thương / khống chế lên bản sao, gửi chủ phòng ----------
const CC_KEYS = ['slowT', 'rootT', 'blindT', 'kupT'];
function netQueueHit(e, dmg) {
  const h = NE.hits.get(e.nid) || { d: 0 };
  h.d += dmg;
  NE.hits.set(e.nid, h);
}
// skill đặt slowT / rootT / blindT / kupT / kb trực tiếp lên quái: so với giá trị frame trước để biết mình vừa gây
function netCCDetect(e) {
  const pv = e._pv;
  let h = null;
  for (const k of CC_KEYS) {
    if (e[k] > (pv?.[k] ?? 0) + 1e-3) { h ??= NE.hits.get(e.nid) || { d: 0 }; h[k] = e[k]; }
  }
  if (e.kb.lengthSq() > 0.05) { h ??= NE.hits.get(e.nid) || { d: 0 }; h.kb = [r2(e.kb.x), r2(e.kb.z)]; }
  if (h) NE.hits.set(e.nid, h);
}
function netCCStore(e) {
  const pv = (e._pv ??= {});
  for (const k of CC_KEYS) pv[k] = e[k];
}
function netSendHits(dt) {
  if ((NE.hitAcc += dt) < 1 / NET_HZ || !NE.hits.size) return;
  NE.hitAcc = 0;
  const h = [];
  for (const [id, x] of NE.hits) h.push([id, Math.round(x.d * 10) / 10, x.slowT, x.rootT, x.blindT, x.kupT, x.kb]);
  NE.hits.clear();
  netSend({ t: 'ev', k: 'eh', to: NET.host, h });
}
// chủ phòng nhận đòn của người khác (đã tính chỉ số người đánh, không áp lại modDmg)
function netApplyHits(m) {
  for (const [id, d, slowT, rootT, blindT, kupT, kb] of m.h || []) {
    const e = ENID.map.get(id);
    if (!e || e.dying) continue;
    if (slowT) e.slowT = Math.max(e.slowT, slowT);
    if (rootT) e.rootT = Math.max(e.rootT, rootT);
    if (blindT) e.blindT = Math.max(e.blindT, blindT);
    if (kupT) knockupEnemy(e, kupT);
    if (kb) e.kb.set(kb[0], 0, kb[1]);
    if (d > 0 && !(e.imm || e.immT > 0)) {
      e.hp -= d;
      e.flashT = 1;
      e.aggroT = gameTime + 4;
      if (e.hp <= 0) killEnemy(e, false);
    }
  }
}

// ---------- chủ phòng gửi trạng thái quái ----------
function netSendEnemies(dt) {
  if ((NE.sendAcc += dt) < 1 / ENET_HZ) return;
  NE.sendAcc = 0;
  const L = [];
  for (const e of enemies) {
    if (e.dying && e.dieT > 0.5) continue;
    L.push([e.nid, r2(e.pos.x), r2(e.pos.z), r2(Math.max(0, e.pos.y)), r2(e.root.rotation.y), Math.ceil(Math.max(0, e.hp))]);
  }
  netSend({ t: 'ev', k: 'es', w: W.n, q: W.queue.length, e: L, s: STRUCTS.map((s) => (s.alive ? Math.max(1, Math.ceil(s.hp)) : 0)) });
  if ((NE.rosterAcc += 1 / ENET_HZ) >= 2) {
    NE.rosterAcc = 0;
    netSend({ t: 'ev', k: 'er', e: enemies.filter((e) => !e.dying).map((e) => [e.nid, e.type, e.def.rank, e.n, Math.round(e.maxHp)]) });
  }
}
// ---------- máy khác: dựng / cập nhật bản sao ----------
const GONE = new Set(); // id quái đã chết ở máy này: không dựng lại từ danh sách cũ
function ghostSpawn(nid, type, rank, n, maxHp, x, z) {
  if (ENID.map.has(nid) || GONE.has(nid) || !ETYPES[type] || (!ETYPES[type].proc && !CREEP_GLTF[ETYPES[type].model])) return null;
  return makeEnemy(type, new THREE.Vector3(x ?? 0, 0, z ?? 0), n, rank, { ghost: true, nid, maxHp });
}
const ROSTER = new Map(); // id -> thông tin tạo, chờ có vị trí trong 'es'
function netEnemyState(m) {
  if (isHost()) return;
  W.n = m.w; W.queueN = m.q;
  if (Array.isArray(m.s)) structSync(m.s);
  const now = performance.now() / 1000;
  for (const [id, x, z, y, yaw, hp] of m.e) {
    let e = ENID.map.get(id);
    if (!e) {
      const r = ROSTER.get(id);
      if (!r || hp <= 0) continue;
      e = ghostSpawn(id, r[1], r[2], r[3], r[4], x, z);
      if (!e) continue;
    }
    if (!e.ghost) continue;
    e.gSeen = now;
    e.nbuf.push({ t: now, x, z, y, yaw });
    if (e.nbuf.length > 20) e.nbuf.shift();
    if (hp < e.hp) e.hp = hp; // máu chỉ giảm: lấy thấp hơn giữa máy mình (đòn vừa đánh) và chủ phòng
    if (e.hp <= 0 && !e.dying) killEnemy(e, false);
  }
  // quái chủ phòng không còn gửi (chủ phòng tải lại trang...): xoá im lặng, không tính hạ gục
  for (const e of enemies) {
    if (!e.ghost || e.dying || now - (e.gSeen ?? now) <= 1.5) continue;
    e.dying = true; e.dieT = 1; e.bar.visible = false; cancelCast(e);
    playE(e, e.anims.death, { loop: false, fade: 0.1, speed: 1.4, restart: true });
  }
}
function ghostMove(e, dt) {
  const b = e.nbuf;
  if (!b.length) { e.gSpd = 0; return; }
  const rt = performance.now() / 1000 - NET_DELAY;
  let i = b.length - 1;
  while (i > 0 && b[i].t > rt) i--;
  const s0 = b[i], s1 = b[Math.min(i + 1, b.length - 1)];
  const k = s1 === s0 ? 1 : THREE.MathUtils.clamp((rt - s0.t) / Math.max(1e-3, s1.t - s0.t), 0, 1);
  const x = s0.x + (s1.x - s0.x) * k, z = s0.z + (s1.z - s0.z) * k;
  const v = dt > 0 ? Math.hypot(x - e.pos.x, z - e.pos.z) / dt : 0;
  e.gSpd = (e.gSpd ?? 0) + (Math.min(v, 15) - (e.gSpd ?? 0)) * Math.min(1, dt * 8);
  if (!e.leap) {
    e.pos.x = x; e.pos.z = z;
    if (!(e.kupT > 0)) e.pos.y = s0.y + (s1.y - s0.y) * k;
    e.root.rotation.y = lerpAngle(s0.yaw, s1.yaw, k);
  }
}
// bỏ quái của máy mình (vào phòng người khác) / chuyển bản sao thành quái thật (thành chủ phòng, mất kết nối)
function clearEnemies() {
  for (const e of enemies) { cancelCast(e); if (e.slam) scene.remove(e.slam.ring); scene.remove(e.root); e.mixer.stopAllAction(); }
  enemies.length = 0;
  ENID.map.clear();
  enemyMeshes = [];
  W.queue = []; W.active = false; W.restT = WAVE_REST;
}
function adoptGhosts() {
  for (const e of enemies) { e.ghost = false; e.nbuf = null; }
  W.queueN = 0;
  if (enemies.some((e) => !e.dying)) W.active = true; // đợt đang dở: đánh hết quái thì sang đợt mới
}
function netEnemyEvent(m) {
  switch (m.k) {
    case 'es': netEnemyState(m); break;
    case 'er': if (!isHost()) for (const r of m.e) ROSTER.set(r[0], r); break;
    case 'en': if (!isHost()) { ROSTER.set(m.e[0], m.e); ghostSpawn(...m.e); } break;
    case 'ea': { const e = ENID.map.get(m.i); if (started && e?.ghost && !e.dying) EACT[m.a]?.(e, m); break; }
    case 'eh': if (isHost()) netApplyHits(m); break;
    case 'esd': if (isHost() && STRUCTS[m.i]) hitStruct(STRUCTS[m.i], +m.d || 0); break; // người khác đánh trụ địch
    case 'etf': { const s = STRUCTS[m.i]; if (started && s && !isHost()) turretShot(s, m.e != null ? { e: m.e } : { p: m.p }); break; }
    case 'elose': if (!isHost()) { NEXUS.hp = 0; if (NEXUS.alive) destroyStruct(NEXUS); loseGame(false); } break;
    case 'ed': if (!isHost()) realmSync(m); break; // trạng thái Long Giới
    case 'edr': if (!isHost()) resetFight(m.el, false); break; // huỷ trận rồng
    case 'erst': if (LOSE.on || DS.won || VOID.end || PORO.on && !PORO.alive) location.href = location.pathname + (CHAMP ? '?champ=' + CHAMP.id : ''); break;
    case 'wave':
      if (isHost()) break;
      W.n = m.n;
      W.active = !m.end;
      if (m.end) { W.restT = m.rt ?? WAVE_REST; banner(`Xong đợt ${m.n}! Đợt kế sau ${Math.round(W.restT)}s`, 3); addGold(GOLD.wave(m.n), true); }
      else banner(m.txt, m.T || 2);
      break;
  }
}
function netUpdateEnemies(dt) {
  if (!NET.on) return;
  if (isHost()) netSendEnemies(dt);
  else netSendHits(dt);
}

// =====================================================================
//  CHƠI CHUNG — giai đoạn 3: thấy skill / hiệu ứng / tiếng của người khác.
//  Ghi tự động: các hàm hiệu ứng (FX_NAMES) được bọc lại. Khi FX.rec bật (đang chạy code tướng của mình:
//  phím, updatePlayer, hẹn giờ tạo ra trong lúc đó, đạn của mình, lõi) thì lời gọi + tham số được gửi đi
//  ('fx'), máy khác phát lại trễ NET_DELAY cho khớp vị trí avatar. Chỉ ghi lời gọi ngoài cùng (FX.depth).
//  Tham số: Vector3 -> {V}, texture -> {T}, quái -> {E: nid}, follow: () => P.pos -> {F:'P'} (bám avatar người gửi),
//  hàm khác -> bỏ cả lời gọi. emit lẻ tẻ (n < 3, hạt mỗi frame) không gửi, emit bị giới hạn FX_EMIT_RATE/giây.
//  Thứ không đi qua hàm hiệu ứng thì gửi riêng: tường gió ('wall'), nấm ('shroom'/'shroomx'),
//  tàng hình / ẩn model / khiên đi trong 'st' (sl, iv, bu).
// =====================================================================
const FX_NAMES = ['boom', 'sparks', 'flash', 'glow', 'shockwave', 'decal', 'pillar', 'ribbon', 'dashTrail', 'zap', 'slashFx',
  'groundSlam', 'fireBurst', 'magicBurst', 'emit', 'spawnProj', 'windThrust', 'yiAfterimage', 'ambTrail', 'lightFlash', 'sfx'];
const FX_EMIT_RATE = 30;
const FXN = { out: [], tok: FX_EMIT_RATE, inQ: [], last: performance.now(), texName: null };
const DROP = Symbol('drop');
function fxSer(v, key) {
  if (v == null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isInteger(v) ? v : Math.round(v * 1000) / 1000;
  if (typeof v === 'function') return key === 'follow' && v() === P.pos ? { F: 'P' } : DROP;
  if (v.isVector3) return { V: [r2(v.x), r2(v.y), r2(v.z)] };
  if (v.isColor) return v.getHex();
  if (v.isTexture) {
    FXN.texName ??= new Map(Object.entries(TEX).map(([k, t]) => [t, k]));
    return FXN.texName.has(v) ? { T: FXN.texName.get(v) } : undefined;
  }
  if (v.nid != null && v.def) return { E: v.nid };
  if (v.isObject3D || v instanceof Set || v instanceof Map) return undefined;
  if (Array.isArray(v)) { const a = v.map((x) => fxSer(x)); return a.includes(DROP) ? DROP : a; }
  const o = {};
  for (const k in v) { const x = fxSer(v[k], k); if (x === DROP) return DROP; if (x !== undefined) o[k] = x; }
  return o;
}
function fxDes(v, av) {
  if (v == null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => fxDes(x, av));
  if (v.V) return new THREE.Vector3(v.V[0], v.V[1], v.V[2]);
  if (v.T) return TEX[v.T];
  if (v.E != null) return ENID.map.get(v.E) || null;
  if (v.F) { const p = av?.obj.position || new THREE.Vector3(); return () => p; }
  const o = {};
  for (const k in v) o[k] = fxDes(v[k], av);
  return o;
}
function fxRecord(name, args) {
  if (name === 'emit') {
    if ((args[1]?.n ?? 6) < 3) return;
    const now = performance.now();
    FXN.tok = Math.min(FX_EMIT_RATE, FXN.tok + ((now - FXN.last) / 1000) * FX_EMIT_RATE);
    FXN.last = now;
    if (FXN.tok < 1) return;
    FXN.tok--;
  }
  if (name === 'sfx') { // tiếng không có vị trí = tiếng của tướng mình -> phát ở chỗ avatar
    const o = args[1] || {};
    FXN.out.push(['sfx', args[0], r2(o.vol ?? 1), fxSer(o.pos || P.pos)]);
    return;
  }
  const a = fxSer(args);
  if (a !== DROP) FXN.out.push([name, ...a]);
}
// bọc hàm hiệu ứng: function declaration nên gán lại được, mọi chỗ gọi đều đi qua bản bọc
const FX_ORIG = {};
const FX_FNS = { boom, sparks, flash, glow, shockwave, decal, pillar, ribbon, dashTrail, zap, slashFx, groundSlam, fireBurst, magicBurst, emit, spawnProj, windThrust, yiAfterimage, ambTrail, lightFlash, sfx };
for (const name of FX_NAMES) {
  const fn = (FX_ORIG[name] = FX_FNS[name]);
  const w = function (...args) {
    if (FX.rec && !FX.depth && NET.on) fxRecord(name, args);
    FX.depth++;
    try { return fn.apply(this, args); } finally { FX.depth--; }
  };
  ({ boom: () => (boom = w), sparks: () => (sparks = w), flash: () => (flash = w), glow: () => (glow = w), shockwave: () => (shockwave = w),
    decal: () => (decal = w), pillar: () => (pillar = w), ribbon: () => (ribbon = w), dashTrail: () => (dashTrail = w), zap: () => (zap = w),
    slashFx: () => (slashFx = w), groundSlam: () => (groundSlam = w), fireBurst: () => (fireBurst = w), magicBurst: () => (magicBurst = w),
    emit: () => (emit = w), spawnProj: () => (spawnProj = w), windThrust: () => (windThrust = w), yiAfterimage: () => (yiAfterimage = w),
    ambTrail: () => (ambTrail = w), lightFlash: () => (lightFlash = w), sfx: () => (sfx = w) })[name]();
}
function netFlushFx() {
  if (!FXN.out.length) return;
  netSend({ t: 'ev', k: 'fx', l: FXN.out });
  FXN.out = [];
}
// nhận: xếp hàng, phát lại sau NET_DELAY
function netFxIn(m) {
  const at = performance.now() / 1000 + NET_DELAY;
  for (const c of m.l || []) FXN.inQ.push({ at, f: m.f, c });
  if (FXN.inQ.length > 600) FXN.inQ.splice(0, FXN.inQ.length - 600);
}
function netFxReplay() {
  if (!FXN.inQ.length) return;
  const now = performance.now() / 1000;
  let n = 0;
  while (n < FXN.inQ.length && FXN.inQ[n].at <= now) n++;
  if (!n) return;
  const batch = FXN.inQ.splice(0, n);
  FX.replay = true;
  try {
    for (const { f, c } of batch) {
      const av = NET.remotes.get(f);
      const [name, ...raw] = c;
      try {
        if (name === 'sfx') { rsfx(av, raw[0], raw[1], fxDes(raw[2])); continue; }
        if (!FX_ORIG[name]) continue;
        const args = fxDes(raw, av);
        if (name === 'spawnProj') { replayProj(args[0]); continue; }
        FX_ORIG[name](...args);
      } catch (err) { console.warn('fx phát lại lỗi', name, err); }
    }
  } finally { FX.replay = false; }
}
// đạn của người khác: chỉ hình ảnh
function replayProj(o) {
  if (!o?.pos || !o.dir) return;
  o.owner = 'remote'; o.dmg = 0; o.hitSet = new Set(); o.homing = o.homing || null;
  if (o.kind === 'tornado') {
    const tw = makeTornado({ rTop: o.radius * 1.4, rBottom: o.radius * 0.35, h: o.radius * 2.8, opacity: 0.95 });
    tw.position.y = -1.2;
    o.visual = tw;
  }
  FX_ORIG.spawnProj(o);
}

// ---------- tiếng của người khác: bộ âm thanh riêng từng tướng (tên key trùng nhau giữa các tướng) ----------
const RSFX = {};
function loadRemoteSfx(id) {
  if (RSFX[id]) return;
  const def = CHAMPS[id].sfx, map = (RSFX[id] = { last: {} });
  if (!def) return;
  for (const [key, recipe] of Object.entries(def.synth || {})) if (SYNTH[recipe]) map[key] = [0, 1, 2].map((v) => SYNTH[recipe](v));
  for (const [key, files] of Object.entries(def.sounds || {})) {
    if (key.startsWith('vo')) continue; // lồng tiếng của người khác: bỏ cho đỡ ồn
    Promise.all(files.map((f) => fetch(sndUrl(def.base, f)).then((r) => r.arrayBuffer()).then((b) => AC.decodeAudioData(b)).catch(() => null)))
      .then((bufs) => { map[key] = bufs.filter(Boolean); });
  }
}
function rsfx(av, key, vol, pos) {
  if (!av) return;
  const map = RSFX[av.champ];
  const arr = map?.[key]?.length ? map[key] : sfxBuf[key];
  if (!arr?.length || !pos) return;
  const now = AC.currentTime;
  if (now - (map.last[key] ?? -1) < 0.05) return;
  map.last[key] = now;
  const src = AC.createBufferSource();
  src.buffer = arr[(Math.random() * arr.length) | 0];
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const g = AC.createGain();
  g.gain.value = (vol ?? 1) * 0.7 * Math.max(0, 1 - pos.distanceTo(P.pos) / 40);
  if (g.gain.value < 0.02) return;
  src.connect(g).connect(busSfx);
  src.start();
}

// ---------- tường gió / nấm của người khác ----------
const RSHROOMS = new Map(); // "người:id" -> nấm (chỉ hình ảnh)
function netSkillEvent(m) {
  switch (m.k) {
    case 'wall': makeWall(new THREE.Vector3(m.c[0], 0, m.c[1]), m.yaw, m.T, m.w); break;
    case 'shroom': {
      const g = makeShroom();
      const from = new THREE.Vector3(...m.from), to = new THREE.Vector3(...m.to);
      g.position.copy(from);
      scene.add(g);
      RSHROOMS.set(m.f + ':' + m.id, { obj: g, from, to, t: -NET_DELAY, T: m.T });
      break;
    }
    case 'shroomx': {
      const s = RSHROOMS.get(m.f + ':' + m.id);
      if (s) { scene.remove(s.obj); RSHROOMS.delete(m.f + ':' + m.id); }
      break;
    }
    case 'heimt': {
      if (!HEIM.base) break;
      const pos = new THREE.Vector3(m.p[0], 0, m.p[1]);
      makeHeimTurret(pos, !!m.a, false, m.id, m.f + ':' + m.id);
      break;
    }
    case 'heimtx': {
      const t = heimTurrets.find((o) => !o.local && o.owner === m.f + ':' + m.id);
      if (t) heimTurretDie(t);
      break;
    }
    case 'heimth': {
      // sát thương vào trụ của người khác: chỉ chủ sở hữu trụ xử lý
      if (!CHAMP || CHAMP.id !== 'heimerdinger') break;
      if (m.owner && m.owner !== NET.id + ':' + m.id) break;
      const t = heimTurrets.find((o) => o.local && o.id === m.id);
      if (t) damageHeimTurret(t, +m.d || 0);
      break;
    }
  }
}
function updateRemoteShrooms(dt) {
  for (const s of RSHROOMS.values()) {
    if (s.t >= s.T) { s.obj.scale.setScalar(THREE.MathUtils.lerp(s.obj.scale.x, 1, 1 - Math.exp(-8 * dt))); continue; }
    s.t += dt;
    const k = THREE.MathUtils.clamp(s.t / s.T, 0, 1);
    s.obj.position.lerpVectors(s.from, s.to, k);
    s.obj.position.y += 2.2 * 4 * k * (1 - k) * (1 - k * 0.3);
    s.obj.rotation.y += dt * 12;
    if (k >= 1) { s.obj.position.copy(s.to); s.obj.scale.setScalar(1.3); }
  }
}
function clearRemoteShrooms(f) {
  for (const [k, s] of RSHROOMS) if (!f || k.startsWith(f + ':')) { scene.remove(s.obj); RSHROOMS.delete(k); }
}
// trạng thái hiển thị của avatar: tàng hình (sl), ẩn model (iv: Yi Q), bong bóng khiên (bu = màu)
function avStatus(av) {
  const st = av.st;
  if (!st || !av.ready) return;
  av.model.visible = !st.iv;
  const sl = !!st.sl;
  if (av.slOn !== sl) {
    av.slOn = sl;
    av.model.traverse((o) => {
      if (!o.isMesh) return;
      if (!av.ownMats) o.material = o.material.clone(); // vật liệu riêng (clone model dùng chung vật liệu)
      o.material.transparent = sl; o.material.opacity = sl ? 0.22 : 1; o.material.depthWrite = !sl; o.material.needsUpdate = true;
      o.castShadow = !sl;
    });
    av.ownMats = true;
    av.lbl.material.opacity = sl ? 0.35 : 1;
  }
  if (st.bu && !st.d) {
    if (!av.bubble) { av.bubble = new THREE.Mesh(bubble.geometry, bubbleMat(st.bu)); av.bubble.renderOrder = 6; scene.add(av.bubble); }
    const h = av.src.headY * 1.15, u = av.bubble.material.uniforms;
    av.bubble.visible = true;
    u.uColor.value.set(st.bu); u.uT.value = gameTime; u.uOp.value = 0.75;
    av.bubble.position.copy(av.obj.position).setY(av.obj.position.y + h * 0.5);
    av.bubble.scale.set(h * 0.55, h * 0.65, h * 0.55);
  } else if (av.bubble) av.bubble.visible = false;
}

// ---------- sảnh trong màn chọn tướng ----------
function mpNote(t) { $('mpNote').textContent = t; }
function renderLobby() {
  const connecting = !!NET.ws && !NET.on;
  $('mpJoin').classList.toggle('hidden', NET.on);
  $('mpRoom').classList.toggle('hidden', !NET.on);
  for (const id of ['mpCreate', 'mpBtn', 'mpQuick']) $(id).classList.toggle('busy', connecting);
  $('mpBtn').textContent = connecting ? 'Đang vào…' : 'Vào';
  $('mpCount').textContent = NET.on ? `${NET.players.size}/8` : '';
  $('mpCode').textContent = NET.on ? NET.room : '';
  $('mpRName').textContent = NET.on ? NET.rname : '';
  renderRooms();
  const list = $('mpList');
  list.innerHTML = '';
  for (const p of [...NET.players.values()].sort((a, b) => a.joined - b.joined)) {
    const row = document.createElement('div');
    row.className = 'mpp' + (p.id === NET.id ? ' me' : '');
    const nm = document.createElement('b');
    nm.textContent = (p.id === NET.host ? '★ ' : '') + p.name + (p.id === NET.id ? ' (bạn)' : '');
    const ch = document.createElement('span');
    ch.textContent = CHAMPS[p.champ]?.name || '—';
    row.append(nm, ch);
    list.appendChild(row);
  }
  const sel = $('mapSel');
  if (!sel.options.length) for (const id in MAPS) sel.add(new Option(MAPS[id].name, id));
  sel.closest('.mprow')?.classList.toggle('hidden', Object.keys(MAPS).length < 2); // chỉ 1 map: ẩn ô chọn
  sel.value = MAP_ID;
  sel.disabled = NET.on && !isHost();
  sel.title = sel.disabled ? 'Chỉ chủ phòng đổi được map' : '';
}
// danh sách phòng đang mở (GET /rooms), tự làm mới khi đang ở màn chọn tướng và chưa vào phòng
const ROOMS = { list: [], t: 0, busy: false };
async function fetchRooms(force) {
  if (ROOMS.busy || NET.on || (!force && Date.now() - ROOMS.t < 3000)) return;
  if (started || $('start').classList.contains('hidden')) return;
  ROOMS.busy = true;
  try { const r = await fetch('rooms', { cache: 'no-store' }); if (r.ok) ROOMS.list = await r.json(); } catch {}
  ROOMS.busy = false; ROOMS.t = Date.now();
  renderRooms();
}
function renderRooms() {
  const box = $('mpRooms');
  box.classList.toggle('hidden', NET.on);
  if (NET.on) return;
  box.innerHTML = '';
  if (!ROOMS.list.length) { const e = document.createElement('div'); e.className = 'mpEmpty'; e.textContent = 'Chưa có phòng nào — tạo phòng mới nhé.'; box.appendChild(e); return; }
  for (const r of ROOMS.list) {
    const row = document.createElement('div');
    row.className = 'mpp mpr' + (r.n >= r.max ? ' full' : '');
    const nm = document.createElement('b');
    nm.textContent = r.name;
    const info = document.createElement('span');
    info.textContent = `${r.code} · ${r.n}/${r.max}`;
    row.title = r.host ? 'Chủ phòng: ' + r.host : '';
    row.append(nm, info);
    if (r.n < r.max) row.onclick = () => mpGo({ room: r.code });
    box.appendChild(row);
  }
}
setInterval(fetchRooms, 1000);
function mpGo(opt) {
  if (NET.ws) return;
  const name = $('mpName').value.trim().slice(0, 16) || 'Người chơi';
  localStorage.setItem('lolpve.name', name);
  netConnect(name, opt);
}
$('mpName').value = localStorage.getItem('lolpve.name') || '';
{ const q = new URLSearchParams(location.search).get('room'); if (q) $('mpCodeIn').value = q.toUpperCase().slice(0, 4); }
$('mpCreate').onclick = () => {
  const nm = $('mpName').value.trim().slice(0, 16);
  mpGo({ create: true, rname: nm ? 'Phòng của ' + nm : '' });
};
$('mpBtn').onclick = () => {
  const code = $('mpCodeIn').value.trim().toUpperCase();
  if (!code) { mpNote('Nhập mã phòng (4 ký tự) hoặc chọn phòng trong danh sách.'); return; }
  mpGo({ room: code });
};
$('mpQuick').onclick = () => mpGo({});
$('mpCodeIn').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
$('mpCodeIn').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') $('mpBtn').onclick(); });
$('mpName').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') $('mpCreate').onclick(); });
$('mpCopy').onclick = async () => {
  const u = new URL(location.href); u.search = ''; u.searchParams.set('room', NET.room);
  try { await navigator.clipboard.writeText(u.href); mpNote('Đã copy link mời: ' + u.href); }
  catch { mpNote('Link mời: ' + u.href); }
};
$('mpLeave').onclick = () => netLeave();
$('mapSel').onchange = (e) => {
  const id = e.target.value;
  if (NET.on) { if (isHost()) netSend({ t: 'map', id }); else e.target.value = MAP_ID; return; }
  buildMap(id);
  pushOut(P.pos, CFG.player.radius);
  localStorage.setItem('lolpve.map', MAP_ID);
};
renderLobby();

// =====================================================================
//  Màn chọn tướng: danh sách bên trái, preview 3D bên phải, nút Bắt đầu.
//  Đã load tướng khác -> tải lại trang với ?champ=
// =====================================================================
for (const id in CHAMPS) CHAMPS[id].id = id;
THREE.Cache.enabled = true; // model đã tải cho preview thì loadChampion lấy lại từ cache, không tải 2 lần
const creepsReady = loadCreeps();
async function chooseChamp(id) {
  AC.resume();
  if (CHAMP && CHAMP.id !== id) { location.search = '?champ=' + id; return; }
  if (!CHAMP) { await loadChampion(id); initProgress(); renderCards(); if (NET.on) { placeAtSpawn(); netSend({ t: 'info', champ: id }); } }
  started = true;
  lockPointer();
}
