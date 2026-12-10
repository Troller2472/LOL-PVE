const AC = new (window.AudioContext || window.webkitAudioContext)();
const master = AC.createGain();
master.connect(AC.destination);
// Cài đặt âm thanh (lưu localStorage): tổng / hiệu ứng / lồng tiếng, 0..1; mute = phím M
const VOL = Object.assign({ master: 0.6, sfx: 1, vo: 1, mute: false }, JSON.parse(localStorage.getItem('lolpve.vol') || '{}'));
const busSfx = AC.createGain(), busVo = AC.createGain();
busSfx.connect(master); busVo.connect(master);
function applyVol(save = true) {
  master.gain.value = VOL.mute ? 0 : VOL.master;
  busSfx.gain.value = VOL.sfx; busVo.gain.value = VOL.vo;
  if (save) localStorage.setItem('lolpve.vol', JSON.stringify(VOL));
}
applyVol(false);
// file có đuôi riêng (vd 'Splash.mp3') thì giữ nguyên, không thì thêm .ogg
const sndUrl = (base, f) => base + f + (/\.\w{2,4}$/.test(f) ? '' : '.ogg');
const sfxBuf = {};
const lastPlay = {};
const seq = (prefix, n) => Array.from({ length: n }, (_, i) => prefix + i);
// ---- Tiếng tổng hợp bằng code (wiki không có SFX cho Tristana, chỉ có lồng tiếng) ----
// mỗi recipe: (t, i, sr, st) => mẫu; st = trạng thái riêng (bộ lọc, pha)
function synthBuf(len, fn) {
  const sr = AC.sampleRate, n = Math.floor(len * sr);
  const b = AC.createBuffer(1, n, sr), d = b.getChannelData(0);
  const st = { lp: 0, lp2: 0, ph: 0, ph2: 0 };
  let peak = 0;
  for (let i = 0; i < n; i++) { d[i] = fn(i / sr, st, sr); peak = Math.max(peak, Math.abs(d[i])); }
  if (peak > 0) for (let i = 0; i < n; i++) d[i] *= 0.9 / peak;
  return b;
}
const noise = () => Math.random() * 2 - 1;
const lowpass = (st, k, x, key = 'lp') => (st[key] += (x - st[key]) * k);
const SYNTH = {
  // pháo nổ ngắn: tiếng "bụp" trầm + tạp âm
  cannon: (v) => synthBuf(0.32, (t, st, sr) => {
    const f = (130 + v * 25) * Math.exp(-t * 9);
    st.ph += (2 * Math.PI * f) / sr;
    const body = Math.sin(st.ph) * Math.exp(-t * 14);
    const crack = lowpass(st, 0.35, noise()) * Math.exp(-t * 38) * 1.4;
    const tail = lowpass(st, 0.06, noise(), 'lp2') * Math.exp(-t * 9) * 2.5;
    return body + crack + tail;
  }),
  // phát to (chí mạng / R): trầm hơn, dài hơn
  bigCannon: (v) => synthBuf(0.75, (t, st, sr) => {
    const f = (70 + v * 12) * Math.exp(-t * 4);
    st.ph += (2 * Math.PI * f) / sr;
    const body = Math.sin(st.ph) * Math.exp(-t * 5) * 1.3;
    const crack = lowpass(st, 0.5, noise()) * Math.exp(-t * 25) * 1.6;
    const tail = lowpass(st, 0.03, noise(), 'lp2') * Math.exp(-t * 4) * 4;
    return body + crack + tail;
  }),
  // trúng đích: tiếng "cộp" ngắn
  impact: (v) => synthBuf(0.12, (t, st, sr) => {
    st.ph += (2 * Math.PI * (220 + v * 40) * Math.exp(-t * 20)) / sr;
    return Math.sin(st.ph) * Math.exp(-t * 40) + lowpass(st, 0.5, noise()) * Math.exp(-t * 60) * 0.8;
  }),
  // vụ nổ: tạp âm trầm kéo dài + rung đất
  explosion: (v) => synthBuf(1.3, (t, st, sr) => {
    st.ph += (2 * Math.PI * (48 + v * 6) * Math.exp(-t * 1.5)) / sr;
    const rumble = Math.sin(st.ph) * Math.exp(-t * 3.5) * 1.2;
    const blast = lowpass(st, 0.12 * Math.exp(-t * 2) + 0.01, noise()) * Math.exp(-t * 3) * 3.5;
    const pop = noise() * Math.exp(-t * 60) * 0.6;
    return rumble + blast + pop;
  }),
  // tiếng gió khi bay lên
  whoosh: (v) => synthBuf(0.7, (t, st) => {
    const env = Math.sin(Math.PI * Math.min(1, t / 0.7)) ** 2;
    const k = 0.02 + 0.12 * (t / 0.7);
    const x = lowpass(st, k, noise());
    return (x - lowpass(st, k * 0.3, x, 'lp2')) * env * 5;
  }),
  // ném bom: "phụt" nhẹ
  toss: (v) => synthBuf(0.2, (t, st) => lowpass(st, 0.25, noise()) * Math.exp(-t * 22) * (1 - Math.exp(-t * 300))),
  // dính bom: tiếng "tách" kim loại
  stick: (v) => synthBuf(0.15, (t, st, sr) => {
    st.ph += (2 * Math.PI * 1800) / sr; st.ph2 += (2 * Math.PI * 2650) / sr;
    return (Math.sin(st.ph) + 0.6 * Math.sin(st.ph2)) * Math.exp(-t * 45) + noise() * Math.exp(-t * 120) * 0.5;
  }),
  // quái: gầm gừ
  growl: (v) => synthBuf(0.55, (t, st, sr) => {
    const f = 70 + v * 15 + Math.sin(t * 60) * 12;
    st.ph += (2 * Math.PI * f) / sr;
    const saw = ((st.ph / (2 * Math.PI)) % 1) * 2 - 1;
    return lowpass(st, 0.08, saw + noise() * 0.6) * Math.min(1, t * 20) * Math.exp(-t * 4) * 3;
  }),
  // quái cắn / đập trúng
  thud: (v) => synthBuf(0.16, (t, st, sr) => {
    st.ph += (2 * Math.PI * (110 + v * 20) * Math.exp(-t * 12)) / sr;
    return Math.sin(st.ph) * Math.exp(-t * 22) + lowpass(st, 0.3, noise()) * Math.exp(-t * 50) * 0.7;
  }),
  // quái chết: rên trầm đi xuống
  creepDie: (v) => synthBuf(0.6, (t, st, sr) => {
    st.ph += (2 * Math.PI * (160 + v * 30) * Math.exp(-t * 2.5)) / sr;
    const saw = ((st.ph / (2 * Math.PI)) % 1) * 2 - 1;
    return lowpass(st, 0.1, saw) * Math.exp(-t * 4) * 3 + lowpass(st, 0.2, noise(), 'lp2') * Math.exp(-t * 10) * 0.5;
  }),
  // ống thổi: "phụt" gió ngắn + tiếng tách cao
  blow: (v) => synthBuf(0.16, (t, st, sr) => {
    const x = lowpass(st, 0.45, noise());
    const air = (x - lowpass(st, 0.08, x, 'lp2')) * Math.exp(-t * 28) * (1 - Math.exp(-t * 400)) * 2;
    st.ph += (2 * Math.PI * (1400 + v * 200)) / sr;
    return air + Math.sin(st.ph) * Math.exp(-t * 90) * 0.35;
  }),
  // nấm nổ: phụt khí độc phồng lên rồi xì ra
  gasPuff: (v) => synthBuf(0.9, (t, st) => {
    const env = Math.min(1, t * 25) * Math.exp(-t * 4.5);
    return lowpass(st, 0.05 + 0.1 * Math.exp(-t * 6), noise()) * env * 4 + noise() * Math.exp(-t * 80) * 0.4;
  }),
  // tàng hình: âm lấp lánh đi xuống
  shimmer: (v) => synthBuf(0.7, (t, st, sr) => {
    const f = 1500 * Math.pow(0.35, t / 0.7);
    st.ph += (2 * Math.PI * f) / sr; st.ph2 += (2 * Math.PI * f * 1.51) / sr;
    return (Math.sin(st.ph) + 0.5 * Math.sin(st.ph2)) * (0.5 + 0.5 * Math.sin(t * 90)) * Math.min(1, t * 40) * Math.exp(-t * 4);
  }),
  // chém kiếm: tiếng xé gió sắc, ngắn
  swish: (v) => synthBuf(0.22, (t, st) => {
    const env = Math.sin(Math.PI * Math.min(1, t / 0.22)) ** 3;
    const k = 0.15 + 0.5 * (t / 0.22);
    const x = lowpass(st, k, noise());
    return (x - lowpass(st, k * 0.25, x, 'lp2')) * env * 4 * (1 + v * 0.1);
  }),
  // kiếm trúng: "xoẹt" kim loại + thịt
  bladeHit: (v) => synthBuf(0.2, (t, st, sr) => {
    st.ph += (2 * Math.PI * (2300 + v * 300)) / sr; st.ph2 += (2 * Math.PI * (3400 + v * 200)) / sr;
    const ring = (Math.sin(st.ph) + 0.5 * Math.sin(st.ph2)) * Math.exp(-t * 30) * 0.5;
    return ring + lowpass(st, 0.4, noise()) * Math.exp(-t * 35) + Math.sin(t * 2 * Math.PI * 140) * Math.exp(-t * 30) * 0.6;
  }),
  // thiền: tiếng ngân trầm
  hum: (v) => synthBuf(1.6, (t, st, sr) => {
    st.ph += (2 * Math.PI * 196) / sr; st.ph2 += (2 * Math.PI * 293.7) / sr;
    return (Math.sin(st.ph) + 0.6 * Math.sin(st.ph2) + 0.25 * Math.sin(st.ph * 3)) * Math.min(1, t * 8) * Math.exp(-t * 1.8);
  }),
  // rồng gầm: trầm, dài, rung + hơi thở
  roar: (v) => synthBuf(1.8, (t, st, sr) => {
    const f = 55 + v * 8 + Math.sin(t * 38) * 9 + 18 * Math.exp(-t * 2);
    st.ph += (2 * Math.PI * f) / sr;
    const saw = ((st.ph / (2 * Math.PI)) % 1) * 2 - 1;
    return (lowpass(st, 0.07, saw + noise() * 0.8) * 3 + lowpass(st, 0.25, noise(), 'lp2') * 0.8) * Math.min(1, t * 6) * Math.exp(-t * 1.4);
  }),
  // phun lửa / khí: tạp âm dày kéo dài
  breath: (v) => synthBuf(1.6, (t, st) => {
    const env = Math.min(1, t * 10) * (t < 1.2 ? 1 : Math.exp(-(t - 1.2) * 8));
    return (lowpass(st, 0.18 + 0.05 * Math.sin(t * 30), noise()) * 2.2 + lowpass(st, 0.03, noise(), 'lp2') * 4) * env * (0.8 + 0.2 * Math.sin(t * 45 + v));
  }),
  // động đất: rung trầm
  rumble: (v) => synthBuf(2.0, (t, st, sr) => {
    st.ph += (2 * Math.PI * (32 + v * 4 + Math.sin(t * 7) * 4)) / sr;
    return (Math.sin(st.ph) * 1.2 + lowpass(st, 0.02, noise()) * 6) * Math.min(1, t * 5) * Math.exp(-t * 1.5);
  }),
  // nước bắn tung
  splash: (v) => synthBuf(0.8, (t, st) => {
    const x = lowpass(st, 0.4 * Math.exp(-t * 3) + 0.03, noise());
    return (x - lowpass(st, 0.02, x, 'lp2')) * Math.min(1, t * 60) * Math.exp(-t * 5) * 4 + noise() * Math.exp(-t * 40) * 0.3;
  }),
  // cổng mở: hợp âm ngân dâng lên
  portal: (v) => synthBuf(3.0, (t, st, sr) => {
    const f = 110 * Math.pow(2, t / 3);
    st.ph += (2 * Math.PI * f) / sr; st.ph2 += (2 * Math.PI * f * 1.498) / sr;
    const env = Math.min(1, t * 1.5) * Math.exp(-Math.max(0, t - 2.2) * 4);
    return (Math.sin(st.ph) + 0.6 * Math.sin(st.ph2) + 0.3 * Math.sin(st.ph * 2.01) + lowpass(st, 0.05, noise()) * 1.5) * env * (0.8 + 0.2 * Math.sin(t * 20));
  }),
  // Q: tăng lực (âm vút lên)
  powerUp: (v) => synthBuf(0.5, (t, st, sr) => {
    const f = 260 * Math.pow(3.2, t / 0.5);
    st.ph += (2 * Math.PI * f) / sr; st.ph2 += (2 * Math.PI * f * 1.5) / sr;
    const env = Math.min(1, t * 30) * Math.exp(-t * 3) * (0.75 + 0.25 * Math.sin(t * 80));
    return (Math.sin(st.ph) + 0.4 * Math.sin(st.ph2)) * env;
  }),
};

async function loadSfx(def) {
  for (const k in sfxBuf) delete sfxBuf[k];
  if (!def) return;
  // tiếng chung (quái) + tiếng riêng tổng hợp của tướng
  // pLevel/pAug/pBuy/pZap/pSwing: tiếng lên cấp, chọn lõi, mua đồ, sét, vung rìu (phần Tiến triển)
  const synth = { growl: 'growl', thud: 'thud', creepDie: 'creepDie', spit: 'toss', boom: 'explosion',
    pLevel: 'powerUp', pAug: 'shimmer', pBuy: 'stick', pZap: 'impact', pSwing: 'whoosh',
    tShot: 'cannon', tFall: 'bigCannon', smPunch: 'bigCannon', // trụ bắn / công trình sụp / Siêu Lính đấm (phần Căn cứ)
    dRoar: 'roar', dBreath: 'breath', dRumble: 'rumble', dSplash: 'splash', dPortal: 'portal', dGas: 'gasPuff', dShield: 'shimmer', // rồng / Long Giới
    vRoar: 'roar', vZap: 'impact', vHum: 'hum', vHeal: 'powerUp', vSnow: 'toss', vWhoosh: 'whoosh', // Hư Không
    ...(def.synth || {}) };
  for (const [key, recipe] of Object.entries(synth)) sfxBuf[key] = [0, 1, 2].map((v) => SYNTH[recipe](v));
  await Promise.all(Object.entries(def.sounds).map(async ([key, files]) => {
    const bufs = await Promise.all(files.map((f) =>
      fetch(sndUrl(def.base, f)).then((r) => r.arrayBuffer()).then((b) => AC.decodeAudioData(b)).catch(() => null)));
    sfxBuf[key] = bufs.filter(Boolean);
  }));
}
// key: tên âm thanh; minGap: chống phát dồn (giây); pos: âm nhỏ dần theo khoảng cách
function sfx(key, { vol = 1, pos = null, minGap = 0.04, bus = busSfx } = {}) {
  const arr = sfxBuf[key];
  if (!arr || !arr.length) return null;
  const now = AC.currentTime;
  if (now - (lastPlay[key] ?? -1) < minGap) return null;
  lastPlay[key] = now;
  if (AC.state === 'suspended') AC.resume();
  const src = AC.createBufferSource();
  src.buffer = arr[(Math.random() * arr.length) | 0];
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const g = AC.createGain();
  let v = vol;
  if (pos) v *= Math.max(0.15, 1 - pos.distanceTo(P.pos) / 45);
  g.gain.value = v;
  src.connect(g).connect(bus);
  src.start();
  return src;
}
const stopSnd = (s) => { try { s?.stop(); } catch {} };
// lồng tiếng: không cho 2 câu nói chồng lên nhau; chance = xác suất nói
let voEnd = 0;
function vo(key, { chance = 1, vol = 0.9 } = {}) {
  if (Math.random() > chance || AC.currentTime < voEnd) return null;
  FX.depth++; // lồng tiếng không gửi cho người khác
  let s;
  try { s = sfx(key, { vol, minGap: 0, bus: busVo }); } finally { FX.depth--; }
  if (s) voEnd = AC.currentTime + s.buffer.duration + 0.5;
  return s;
}
