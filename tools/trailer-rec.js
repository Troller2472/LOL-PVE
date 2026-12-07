// Công cụ quay video giới thiệu (chạy trong trình duyệt, cần pane hiện để requestAnimationFrame chạy).
// Dùng: const R = await import('/tools/trailer-rec.js?v=' + Date.now());
//   await R.start();  R.cap('Tiêu đề', 'dòng phụ', 3);  ...  await R.stop('clip1');
// File lưu tạm: assets/sfx/zz_trailer/<tên>.mp3 (thực chất là mp4, /__save chỉ nhận .ogg/.mp3).
const G = window.GAME;
const OUT_W = 1280, OUT_H = 720, FPS = 30;
let cv, g, rec, chunks, run = false, caps = [], fade = { a: 1, to: 0 }, letter = 0;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const MIME = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.640028,mp4a.40.2')
  ? 'video/mp4;codecs=avc1.640028,mp4a.40.2' : 'video/webm;codecs=vp9,opus';

// chữ trên video: { t, sub, d, t0, pos: 'low' | 'mid' }
export function cap(t, sub = '', d = 3, pos = 'low') { caps.push({ t, sub, d, t0: performance.now(), pos }); }
export function setLetterbox(on) { letter = on ? 1 : 0; }
export function fadeTo(a) { fade.to = a; }

function draw() {
  if (!run) return;
  requestAnimationFrame(draw);
  const src = G.renderer.domElement;
  // cắt giữa cho đúng 16:9
  const sr = src.width / src.height, dr = OUT_W / OUT_H;
  let sw = src.width, sh = src.height, sx = 0, sy = 0;
  if (sr > dr) { sw = sh * dr; sx = (src.width - sw) / 2; } else { sh = sw / dr; sy = (src.height - sh) / 2; }
  g.drawImage(src, sx, sy, sw, sh, 0, 0, OUT_W, OUT_H);
  if (letter) { g.fillStyle = '#000'; g.fillRect(0, 0, OUT_W, 60); g.fillRect(0, OUT_H - 60, OUT_W, 60); }
  const now = performance.now();
  caps = caps.filter((c) => now - c.t0 < c.d * 1000);
  for (const c of caps) {
    const k = (now - c.t0) / 1000, a = Math.min(1, k / 0.4, (c.d - k) / 0.4);
    g.save();
    g.globalAlpha = Math.max(0, a);
    g.textAlign = 'center';
    const y = c.pos === 'mid' ? OUT_H / 2 - 10 : OUT_H - 110;
    if (c.pos === 'low') {
      const grd = g.createLinearGradient(0, y - 70, 0, OUT_H);
      grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.65)');
      g.fillStyle = grd; g.fillRect(0, y - 70, OUT_W, OUT_H - y + 70);
    }
    g.shadowColor = '#000'; g.shadowBlur = 12;
    g.fillStyle = '#ffd77a';
    g.font = `800 ${c.pos === 'mid' ? 72 : 44}px "Segoe UI", sans-serif`;
    g.fillText(c.t, OUT_W / 2, y + (8 - 8 * Math.min(1, k / 0.4)));
    if (c.sub) { g.fillStyle = '#f2f2f2'; g.font = `500 ${c.pos === 'mid' ? 28 : 24}px "Segoe UI", sans-serif`; g.fillText(c.sub, OUT_W / 2, y + (c.pos === 'mid' ? 52 : 40)); }
    g.restore();
  }
  const fdt = Math.min(0.1, (now - (fade.last || now)) / 1000); fade.last = now;
  fade.a += Math.sign(fade.to - fade.a) * Math.min(Math.abs(fade.to - fade.a), fdt * 2.2);
  if (fade.a > 0.003) { g.fillStyle = `rgba(0,0,0,${fade.a})`; g.fillRect(0, 0, OUT_W, OUT_H); }
}

export async function start() {
  cv = document.createElement('canvas');
  cv.width = OUT_W; cv.height = OUT_H;
  g = cv.getContext('2d');
  caps = []; fade = { a: 1, to: 0 }; letter = 0;
  if (G.AC.state !== 'running') await G.AC.resume();
  const dest = G.AC.createMediaStreamDestination();
  G.master.connect(dest);
  const st = new MediaStream([...cv.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  chunks = [];
  rec = new MediaRecorder(st, { mimeType: MIME, videoBitsPerSecond: 8e6, audioBitsPerSecond: 160e3 });
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec._dest = dest;
  run = true;
  draw();
  rec.start(500);
  return MIME;
}

export async function stop(name, fadeOut = true) {
  if (fadeOut) { fade.to = 1; await sleep(600); }
  const done = new Promise((r) => (rec.onstop = r));
  rec.stop();
  await done;
  run = false;
  try { G.master.disconnect(rec._dest); } catch {}
  const blob = new Blob(chunks, { type: MIME });
  const r = await fetch(`/__save?path=assets/sfx/zz_trailer/${name}.mp3`, { method: 'POST', body: blob });
  return { ok: r.ok, size: blob.size };
}

// xem nhanh: phát clip, chụp n khung thành 1 ảnh, lưu assets/sfx/zz_trailer/sheet.mp3 (jpg)
export async function sheet(name, n = 8) {
  const v = document.createElement('video');
  v.muted = true; v.src = `/assets/sfx/zz_trailer/${name}.mp3?${Date.now()}`;
  v.style.cssText = 'position:fixed;left:0;top:0;width:64px;opacity:0.01';
  document.body.appendChild(v);
  await new Promise((r) => (v.onloadedmetadata = r));
  let d = v.duration;
  if (!isFinite(d)) { v.currentTime = 1e9; await new Promise((r) => (v.onseeked = r)); d = v.duration; }
  const c = document.createElement('canvas'); c.width = 4 * 320; c.height = Math.ceil(n / 4) * 180;
  const g2 = c.getContext('2d');
  // video đang dừng thì seek không vẽ khung -> phát nhanh rồi chụp theo thời điểm
  v.currentTime = 0; v.playbackRate = 4;
  await v.play();
  for (let i = 0; i < n; i++) {
    const at = (d * (i + 0.5)) / n;
    while (v.currentTime < at && !v.ended) await sleep(20);
    g2.drawImage(v, (i % 4) * 320, Math.floor(i / 4) * 180, 320, 180);
  }
  v.remove();
  const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  await fetch('/__save?path=assets/sfx/zz_trailer/sheet.mp3', { method: 'POST', body: b });
  return d;
}

// ---- tiện ích điều khiển ----
// gọi 1 bầy quái trước mặt (z), máu thấp + chạy chậm cho cảnh quay thoáng
export function pack(types, z, n, { x = 0, spread = 14, wave = 3, hpK = 0.35, spd = 0.45 } = {}) {
  const V = G.P.pos.constructor, out = [];
  for (let i = 0; i < n; i++) {
    const e = G.makeEnemy(types[i % types.length], new V(x + (Math.random() - 0.5) * spread, 0, z - Math.random() * 6), wave);
    if (!e) continue;
    if (!G.enemies.includes(e)) G.enemies.push(e);
    e.hp *= hpK; if (e.maxHp) e.maxHp *= hpK; e.def.speed *= spd;
    out.push(e);
  }
  return out;
}
// tự chọn lõi khi lên cấp (chơi 1 người bảng lõi dừng game)
export function unmodal() { if (G.MODAL === 'aug') G.key('Digit1'); }
// đánh quanh: ngắm quái gần nhất, gọi skill theo lịch [[giây, phím hoặc hàm], ...]
export async function fight(sec, plan = [], { shoot = true, idleYaw = 0, pitchK = G.CFG.attack.melee ? 0 : 1.4 } = {}) {
  const t0 = performance.now(), done = new Set();
  if (shoot) G.shoot(true);
  while (performance.now() - t0 < sec * 1000) {
    unmodal();
    const k = (performance.now() - t0) / 1000, e = nearest();
    // tia ngắm đi từ camera: chúc xuống quá thì đạn cắm đất -> chỉnh pitch theo khoảng cách
    if (e) { aimAt(e.pos); if (pitchK) G.cam.pitch = Math.min(0.25, Math.max(0.03, pitchK / e.pos.distanceTo(G.P.pos))); } else G.cam.yaw = idleYaw;
    plan.forEach((p, i) => { if (!done.has(i) && k >= p[0]) { done.add(i); typeof p[1] === 'function' ? p[1]() : G.key(p[1]); } });
    await sleep(16);
  }
  G.shoot(false);
}
export function clear() { G.enemies.slice().forEach((e) => G.killEnemy(e, false)); }
export function aimAt(p) { const P = G.P; G.cam.yaw = Math.atan2(p.x - P.pos.x, p.z - P.pos.z) + Math.PI; }
export function nearest() {
  let best = null, bd = 1e9;
  for (const e of G.enemies) { if (e.dying || e.hp <= 0) continue; const d = e.pos.distanceTo(G.P.pos); if (d < bd) { bd = d; best = e; } }
  return best;
}
