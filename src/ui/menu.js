// ---------- preview 3D: renderer riêng trên canvas bên phải ----------
const PV = (() => {
  const cv = $('previewCv');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  const sc = new THREE.Scene();
  const cm = new THREE.PerspectiveCamera(28, 1, 0.05, 100);
  sc.add(new THREE.HemisphereLight(0xcfe0ff, 0x302030, 1.3));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.6);
  key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight(0x7fb0ff, 2.2);
  rim.position.set(-4, 3, -5);
  sc.add(key, rim);
  // bệ đứng: đĩa sáng vàng + vòng viền
  const gc = document.createElement('canvas');
  gc.width = gc.height = 128;
  const gx = gc.getContext('2d'), grad = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, '#c9a14a88'); grad.addColorStop(0.6, '#c9a14a22'); grad.addColorStop(1, '#c9a14a00');
  gx.fillStyle = grad; gx.fillRect(0, 0, 128, 128);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.1, 64), new THREE.MeshBasicMaterial({ color: 0xc9a14a, transparent: true, opacity: 0.55, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.002;
  const stage = new THREE.Group();
  sc.add(disc, ring, stage);

  const cache = {}; // id -> Promise<{ root, mixer, clips, idle, act }>
  let cur = null, curId = null, rot = 0.5, drag = null, last = performance.now(), running = false;
  const first = (n) => (Array.isArray(n) ? n[0] : n);

  async function build(id) {
    const ch = CHAMPS[id];
    const g = await loader.loadAsync(ch.model);
    const root = g.scene;
    root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const holder = new THREE.Group(); // holder: scale + căn giữa; root giữ yawOffset của model
    root.rotation.y = ch.yawOffset || 0;
    holder.add(root);
    const mixer = new THREE.AnimationMixer(root);
    let list = g.animations;
    for (const [name, [a, b]] of Object.entries(ch.clipTrim || {})) {
      const i = list.findIndex((c) => c.name === name);
      if (i >= 0) list[i] = THREE.AnimationUtils.subclip(list[i], name, a, b, 30);
    }
    const clips = Object.fromEntries(list.filter((c) => !isBrokenClip(c)).map((c) => [c.name, c]));
    const idleClip = clips[first(ch.anim.idle)] || list[0];
    const idle = idleClip ? mixer.clipAction(idleClip) : null;
    idle?.play();
    mixer.update(0.01);
    holder.updateMatrixWorld(true);
    // đo hộp bao theo tư thế idle (precise: tính cả skinning) -> chuẩn hoá cao 2m, đứng giữa bệ
    const box = new THREE.Box3().setFromObject(holder, true);
    const s = 2 / Math.max(0.01, box.max.y - box.min.y);
    holder.scale.setScalar(s);
    const c = box.getCenter(new THREE.Vector3());
    holder.position.set(-c.x * s, -box.min.y * s, -c.z * s);
    const it = { holder, mixer, clips, idle, act: idle, back: false };
    mixer.addEventListener('finished', (e) => {
      if (e.action !== it.act || !it.idle) return;
      it.idle.reset().play();
      it.idle.crossFadeFrom(it.act, 0.25, false);
      it.act = it.idle;
      document.querySelectorAll('.sk.playing').forEach((x) => x.classList.remove('playing'));
    });
    return it;
  }

  async function show(id) {
    curId = id;
    if (cur) { stage.remove(cur.holder); cur = null; }
    $('pvLoading').classList.remove('hidden');
    try {
      const it = await (cache[id] ||= build(id));
      if (curId !== id) return; // đã đổi tướng khác trong lúc tải
      cur = it;
      stage.add(it.holder);
    } catch (err) {
      console.error('Preview lỗi', id, err);
      delete cache[id];
    } finally {
      if (curId === id) $('pvLoading').classList.add('hidden');
    }
  }

  // phát 1 anim (tên trong ch.anim) rồi tự quay về idle
  function play(animKey) {
    const name = first(CHAMPS[curId]?.anim[animKey]);
    const clip = cur?.clips[name];
    if (!clip) return false;
    const a = cur.mixer.clipAction(clip);
    if (a === cur.idle) return false;
    a.reset().setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
    if (cur.act && cur.act !== a) a.crossFadeFrom(cur.act, 0.2, false);
    cur.act = a;
    return true;
  }

  // kéo chuột để xoay; không kéo thì tự xoay chậm
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag === null) return; rot += (e.clientX - drag) * 0.01; drag = e.clientX; });
  cv.addEventListener('pointerup', () => { drag = null; });
  cv.addEventListener('pointercancel', () => { drag = null; });

  function render(dt) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.floor(w * r.getPixelRatio()) || cv.height !== Math.floor(h * r.getPixelRatio())) {
      r.setSize(w, h, false);
      cm.aspect = w / h;
      cm.updateProjectionMatrix();
    }
    if (drag === null) rot += dt * 0.25;
    stage.rotation.y = rot;
    cur?.mixer.update(dt);
    // nhân vật đứng giữa khoảng trống bên trái bảng thông tin (đổi px -> mét ở khoảng cách camera)
    const info = $('champInfo'), free = w - (info.offsetWidth + 28);
    const dist = 8.4, mPerPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(cm.fov / 2))) / h;
    const off = Math.max(0, w / 2 - free / 2) * mPerPx;
    cm.position.set(off, 1.55, dist);
    cm.lookAt(off, 1.05, 0);
    r.render(sc, cm);
  }
  function loop() {
    if ($('start').classList.contains('hidden')) { running = false; return; }
    requestAnimationFrame(loop);
    const now = performance.now();
    render(Math.min((now - last) / 1000, 0.05));
    last = now;
  }
  function wake() { if (running) return; running = true; last = performance.now(); loop(); }
  new MutationObserver(wake).observe($('start'), { attributes: true, attributeFilter: ['class'] });
  return { show, play, wake, step: (n = 1) => { for (let i = 0; i < n; i++) render(1 / 60); } };
})();

// ---------- danh sách tướng + bảng thông tin ----------
const wantParam = new URLSearchParams(location.search).get('champ');
let selId = (wantParam && CHAMPS[wantParam] && wantParam) || (CHAMPS[localStorage.getItem('lolpve.champ')] && localStorage.getItem('lolpve.champ')) || Object.keys(CHAMPS)[0];
const hexColor = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c || '#c9a14a');
const roleOf = (c) => (c.cfg.attack?.melee ? 'Cận chiến' : 'Bắn xa');

function selectChamp(id) {
  selId = id;
  localStorage.setItem('lolpve.champ', id);
  if (NET.on && !CHAMP) netSend({ t: 'info', champ: id });
  renderCards();
  PV.show(id);
}
function renderCards() {
  const wrap = $('champCards');
  wrap.innerHTML = '';
  for (const id in CHAMPS) {
    const c = CHAMPS[id];
    const d = document.createElement('div');
    d.className = 'card' + (selId === id ? ' sel' : '');
    d.style.setProperty('--acc', hexColor(c.cfg.attack?.color));
    d.innerHTML = `<div class="mono">${c.name[0]}</div><div><div class="cname">${c.name}</div><div class="crole">${roleOf(c)}</div></div>${CHAMP?.id === id ? '<div class="now">đang chơi</div>' : ''}`;
    d.onclick = () => { if (selId !== id) selectChamp(id); };
    wrap.appendChild(d);
  }
  // bảng thông tin tướng đang chọn
  const c = CHAMPS[selId];
  $('ciRole').textContent = roleOf(c);
  $('ciName').textContent = c.name;
  const sk = $('ciSkills');
  sk.innerHTML = '';
  const live = CHAMP?.id === selId && !!PR.base; // đang chơi tướng này: số liệu theo chỉ số hiện tại
  for (const [k, label] of [['atk', 'Đánh'], ['q', 'Q'], ['e', 'E'], ['jump', 'Space'], ['r', 'R']]) {
    if (!c.help?.[k]) continue;
    const row = document.createElement('div');
    row.className = 'sk';
    row.innerHTML = `<span class="k">${label}</span><span>${skillText(c, k, live)}</span>`;
    row.onclick = () => {
      if (!PV.play(k)) return;
      sk.querySelectorAll('.sk').forEach((x) => x.classList.remove('playing'));
      row.classList.add('playing');
    };
    sk.appendChild(row);
  }
  $('startBtn').textContent = CHAMP?.id === selId ? 'TIẾP TỤC' : CHAMP ? 'ĐỔI TƯỚNG' : 'BẮT ĐẦU';
}
async function startGame() {
  const b = $('startBtn');
  if (b.classList.contains('busy')) return;
  b.classList.add('busy');
  try { await chooseChamp(selId); } finally { b.classList.remove('busy'); }
}
$('startBtn').onclick = startGame;
// ---------- Cài đặt (nút ở menu ESC): âm lượng tổng / hiệu ứng / lồng tiếng, lưu localStorage ----------
const VOL_UI = { volMaster: 'master', volSfx: 'sfx', volVo: 'vo' };
function syncSettings() {
  for (const [id, k] of Object.entries(VOL_UI)) { $(id).value = Math.round(VOL[k] * 100); $(id + 'V').textContent = $(id).value; }
  $('volMute').checked = VOL.mute;
}
for (const [id, k] of Object.entries(VOL_UI)) {
  $(id).addEventListener('input', () => {
    VOL[k] = $(id).value / 100; $(id + 'V').textContent = $(id).value;
    applyVol();
  });
  // thả thanh trượt: phát thử 1 tiếng để nghe mức mới
  $(id).addEventListener('change', () => { if (k === 'vo') vo('voAtk'); else sfx(sfxBuf.atkHit?.length ? 'atkHit' : 'pBuy'); });
}
$('volMute').onchange = () => { VOL.mute = $('volMute').checked; applyVol(); };
const openSettings = (on) => { if (on) syncSettings(); $('settings').classList.toggle('hidden', !on); };
$('setBtn').onclick = () => openSettings(true);
$('setClose').onclick = () => openSettings(false);
$('settings').addEventListener('click', (e) => { if (e.target.id === 'settings') openSettings(false); });
syncSettings();
$('ctrlToggle').onclick = () => {
  const ctl = document.querySelector('#start .controls');
  ctl.classList.toggle('hidden');
  $('ctrlToggle').textContent = (ctl.classList.contains('hidden') ? '▸' : '▾') + ' Điều khiển';
};
// phím trên màn chọn: ↑ ↓ đổi tướng, Enter bắt đầu
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if ($('start').classList.contains('hidden') || !$('loading').classList.contains('hidden')) return;
  const ids = Object.keys(CHAMPS);
  if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
    e.preventDefault();
    const i = (ids.indexOf(selId) + (e.code === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length;
    selectChamp(ids[i]);
  } else if (e.code === 'Enter' && P.state !== 'dead') startGame();
});
selectChamp(selId);
PV.wake();
if (wantParam && CHAMPS[wantParam]) { await loadChampion(wantParam); initProgress(); renderCards(); }
// đổi tướng xong tự vào lại phòng cũ (server nhận lại token trong 10s giữ chỗ)
if (sessionStorage.getItem('lolpve.net')) netConnect(sessionStorage.getItem('lolpve.net'), { room: sessionStorage.getItem('lolpve.room') || '' });
