// AUTO-GENERATED tu src/* - KHONG sua truc tiep.
// Sua file trong src/ roi chay: node tools/build-game.js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

// =====================================================================
//  CẤU HÌNH CHUNG — chỉ số riêng từng tướng nằm trong CHAMPS bên dưới
// =====================================================================
const CFG = {
  arenaRadius: 50,
  recall: { time: 8 },
  camera: { dist: 4.4, height: 1.9, side: 0.85, sens: 0.0022 },
  // các mục player / attack / q / e / jump / r được lấy từ tướng đã chọn
};

// =====================================================================
//  DANH SÁCH TƯỚNG — thêm tướng mới: copy 1 khối, đổi model + tên animation + chỉ số
//  anim = null  -> dùng idle thay thế (khi model thiếu animation đó)
// =====================================================================
// =====================================================================
//  ÂM THANH — mỗi tướng khai báo sfx: { base, sounds: { key: [file,...] } }, phát ngẫu nhiên 1 file
// =====================================================================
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

const CHAMPS = {
  tristana: {
    name: 'Tristana',
    model: 'assets/tristana.glb',
    scale: 1.6,
    yawOffset: 0, // đổi thành Math.PI nếu nhân vật quay ngược hướng chạy
    muzzle: ['WeaponTip_Scale', 'Weapon_Base'],
    sfx: {
      base: 'assets/sfx/tristana/',
      // lồng tiếng gốc từ wiki
      sounds: {
        voAtk: [...seq('BasicAttack_', 8), ...seq('Attack_', 21)],
        voQ: seq('Q_', 7), voW: seq('W_', 12), voWHit: seq('W_hit_', 6), voE: seq('E_', 11),
        voR: [...seq('R_hit_', 8), ...seq('R_hit_CloseRange_', 3)],
        voKill: seq('Kill_', 10), voMulti: seq('KillMulti_', 6), respawn: seq('Respawn_', 3),
        recall: seq('Recall_', 3), death: seq('Death_', 4),
        dance: seq('Dance_', 4), laugh: seq('Laugh_', 4), joke: seq('Joke_', 4), taunt: seq('Taunt_', 3),
      },
      // hiệu ứng tạo bằng code
      synth: { shot: 'cannon', critShot: 'bigCannon', hit: 'impact', boom: 'explosion', whoosh: 'whoosh', toss: 'toss', stick: 'stick', power: 'powerUp' },
    },
    slots: { q: 'Bắn<br>nhanh', e: 'Bom<br>dính', jump: 'Nhảy<br>pháo', r: 'Đạn<br>đẩy lùi' },
    help: {
      // (c = cfg, f = định dạng số: f.s sát thương kỹ năng, f.a sát thương đòn đánh, f.cd hồi chiêu, f.p phần trăm) — xem skillFmt
      atk: (c, f) => `Bắn đạn pháo ${f.a(c.attack.damage)} sát thương, tầm ${c.attack.range}m.`,
      q: (c, f) => `Bắn nhanh: ${c.q.dur}s tốc bắn ×${c.q.rateMult}, tốc chạy +${f.p(c.q.moveMult - 1)}. ${f.cd('q')}`,
      e: (c, f) => `Bom dính: bom (${f.s(8)} sát thương) dính lên quái, sau ${c.e.fuse}s nổ gây ${f.s(c.e.damage)} sát thương trong ${c.e.radius}m. Mỗi phát bắn trúng quái đó: +${f.p(c.e.stackBonus)} sát thương nổ. ${f.cd('e')}`,
      jump: (c, f) => `Nhảy pháo tới điểm ngắm (tối đa ${c.jump.range}m). Khi đáp: ${f.s(c.jump.damage)} sát thương trong ${c.jump.radius}m, làm chậm 50% trong ${c.jump.slow}s. ${f.cd('jump')}`,
      r: (c, f) => `Đạn đẩy lùi: ${f.s(c.r.damage)} sát thương lên mục tiêu, ${f.s(c.r.damage * 0.6)} lên quái trong ${c.r.radius}m, đẩy lùi mạnh (quái to / Bùa bị đẩy một nửa). ${f.cd('r')}`,
    },
    cfg: {
      camera: { dist: 4.4, height: 1.9, side: 0.85 },
      player: { hp: 320, speed: 6.5, sprint: 9.5, slow: 3, regen: 5, radius: 0.5, height: 2.2 },
      attack: { rate: 1.4, damage: 22, critChance: 0.2, projSpeed: 50, range: 55, color: 0xff8a2a },
      q: { cd: 12, dur: 6, rateMult: 2, moveMult: 1.25 },
      e: { cd: 9, fuse: 3, damage: 70, radius: 4, stackBonus: 0.3 },
      jump: { cd: 8, range: 14, damage: 45, radius: 3.6, slow: 1.6 },
      r: { cd: 16, damage: 140, knockback: 18, radius: 2.8 },
    },
    anim: {
      idle: 'Idle1_Base', idleAlt: 'Idle2_Base', idleIn: 'Idle_In',
      run: 'Run', runFast: 'Run_Fast', runHaste: 'Run_Haste', runSlow: 'Run_Slow',
      attacks: ['Attack1', 'Attack2'], attacksFast: null, crit: 'Crit',
      q: 'Spell1', e: 'Spell3', r: 'Spell4',
      jumpIn: 'Spell2_In', jumpShort: 'Spell2_Shrt', jumpMid: 'Spell2_Mid', jumpLong: 'Spell2_LNG',
      death: 'Death', respawn: 'Respawn', recall: 'Recall', recallEnd: 'Recall_Winddown',
      stunned: 'Stunned', knockIn: 'KnockedUp_In', knock: 'Tristana_KnockedUp.anm',
      danceIn: 'Tristana_Dance_IN.anm', dance: 'Tristana_Dance_LOOP.anm',
      laugh: 'Laugh', taunt: 'Taunt', joke: 'Joke',
    },
  },
};

CHAMPS.yasuo = {
  name: 'Yasuo',
  model: 'assets/yasuo.glb',
  headHeight: 2.6,
  yawOffset: 0,
  muzzle: ['Cstm_Buffbone_Weapon_Tip', 'Sword', 'R_Hand'],
  lowerRoots: ['Root_Lower'], // skeleton đã tách sẵn thân trên / thân dưới
  sfx: {
    base: 'assets/sfx/yasuo/',
    sounds: {
      atkCast: [...seq('BasicAttack_OnCast_', 6), ...seq('BasicAttack2_OnCast_', 8), ...seq('BasicAttack3_OnCast_', 8)],
      atkHit: [...seq('BasicAttack_OnHit_flesh_', 4), ...seq('BasicAttack2_OnHit_flesh_', 4), ...seq('BasicAttack3_OnHit_flesh_', 4)],
      critCast: [...seq('CritAttack_OnCast_', 4), ...seq('CritAttack2_OnCast_', 4)],
      critHit: [...seq('CritAttack_OnHit_', 4), ...seq('CritAttack2_OnHit_', 4)],
      qCast: seq('Q2_OnCast_', 5), qHit: seq('Q_hit_', 4),
      q3Ready: seq('Q3_W_OnBuffActivate_', 2), q3Lost: seq('Q3_W_OnBuffDeactivate_', 4),
      q3Cast: seq('Q3_W_OnCast_', 5), q3Launch: seq('Q3_W_missilelaunch_', 3), q3Hit: seq('Q3_W_hit_', 3),
      eqCast: seq('Q_EQComboSoundHit_OnBuffActivate_', 3), eqHit: seq('Q_EQComboSoundHit_OnHit_', 4),
      wCast: seq('W_MovingWall_OnCast_', 4), wBlock: seq('W_MovingWall_hit_', 4),
      eCast: seq('E_cast_', 4), eHit: seq('E_hit_', 4),
      rCast: seq('R_DummySpell_OnCast_', 3), rCombo: ['R_KnockUpCombo_OnBuffActivate_0', ...seq('R_KnockUpCombo_OnBuffActivate_1_', 3)], rLand: seq('R_KnockUpCombo_hit_land_', 4),
      recall: ['Recall'], death: ['Death'], dance: ['Dance'], laugh: ['Laugh'], joke: ['Joke'], taunt: ['Taunt_buffactivate'],
    },
  },
  slots: { q: 'Bão<br>kiếm', e: 'Tường<br>gió', jump: 'Lướt<br>kiếm', r: 'Trăn<br>trối' },
  help: {
    atk: (c, f) => `Chém ${f.a(c.attack.damage)} sát thương (hình quạt ${c.attack.range}m), chí mạng ×${c.attack.critMult}.`,
    q: (c, f) => `Bão kiếm: đâm ${c.q.range}m gây ${f.a(c.q.damage)} sát thương (tính là đòn đánh: chí mạng + hiệu ứng khi đánh trúng). Trúng 2 lần (trong ${c.q.stackTime}s) thì lần 3 thành lốc xoáy bay ${c.q.tornadoRange}m: ${f.a(c.q.damage)} sát thương + hất tung ${c.q.knockup}s. Q khi đang lướt = chém vòng ${c.q.circleRadius}m. ${f.cd('q')}`,
    e: (c, f) => `Tường gió rộng ${c.e.width}m chặn mọi đạn của quái trong ${c.e.dur}s. ${f.cd('e')}`,
    jump: (c, f) => `Lướt kiếm ${c.jump.dist}m theo hướng ngắm, ${f.s(c.jump.damage)} sát thương lên quái trên đường. ${f.cd('jump')}`,
    r: (c, f) => `Trăn trối: dịch chuyển tới quái đang bị hất tung (trong ${c.r.range}m), giữ trên không thêm 1.5s, chém 4 nhát tổng ${f.s(c.r.damage)} sát thương lên mọi quái bị hất tung trong ${c.r.radius}m. Không bị đánh trúng 1.6s. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 4.8, height: 2.3, side: 0.9 },
    player: { hp: 380, speed: 7, sprint: 10, slow: 3, regen: 6, radius: 0.5, height: 2.7 },
    // melee: đánh thường đứng yên (lockFrac của mỗi nhịp), tốc đánh cao để giữa các nhát vẫn đi được
    attack: { melee: true, rate: 2.4, damage: 26, critChance: 0.3, critMult: 1.8, range: 3.0, arc: 1.1, lockFrac: 0.65, hitFrac: 0.45, lunge: 0.5, color: 0x9fd8ff },
    // asCd: hồi chiêu Q giảm theo tốc đánh (không theo điểm hồi kỹ năng), tối thiểu 0.5s
    q: { cd: 2.5, asCd: 0.5, damage: 55, range: 5.5, width: 1.2, stackTime: 6, tornadoSpeed: 22, tornadoRange: 16, tornadoWidth: 2.0, knockup: 1.0, circleRadius: 3.6 },
    e: { cd: 16, dur: 4, width: 6.5 },
    jump: { cd: 1.4, dist: 6.5, time: 0.28, damage: 45, width: 1.5 },
    r: { cd: 20, damage: 260, radius: 5.5, range: 18 },
  },
  anim: {
    idle: 'Yasuo_Idle1.anm', idleAlt: 'Yasuo_Idle2.anm', idleIn: 'Yasuo_Idle_IN.anm',
    run: 'Yasuo_Run1.anm', runFast: 'Run_Fast_Loop', runHaste: 'Run_Haste', runSlow: 'Yasuo_Sheath_Run.anm',
    attacks: ['Attack1', 'Attack2', 'Attack3', 'Attack4'], attackFirst: 'Attack_First', crit: null,
    q: ['Spell1A', 'Spell1B'], q3: 'Spell1C', qDash: 'Spell1_Dash', // Spell1_Wind trong file bị hỏng (thân không có keyframe)
    e: 'Yasuo_Spell2.anm', jump: 'Spell3', r: 'Spell4',
    death: 'Death', respawn: 'Yasuo_Idle_in_Sheathed.anm', recall: 'Recall', recallEnd: 'Recall_Winddown',
    stunned: null, knockIn: null, knock: null,
    danceIn: 'Yasuo_Dance_In.anm', dance: 'Yasuo_Dance_loop.anm',
    laugh: 'Laugh', taunt: 'Taunt', joke: 'Joke',
  },
};

CHAMPS.teemo = {
  name: 'Teemo',
  model: 'assets/teemo.glb',
  headHeight: 1.0, // đầu Teemo rất to nên mốc đầu thấp hơn tướng khác
  yawOffset: 0,
  muzzle: ['Blowgun5', 'Buffbone_Glb_Weapon_1', 'L_Hand'], // ống thổi cầm tay trái
  // anim trong file có khung giật: cuối đòn bắn người gập hẳn xuống, đầu R xoay 100°
  clipTrim: { 'Attack1.ASU_Teemo.anm': [0, 7], 'Crit.ASU_Teemo.anm': [0, 7], Spell1: [0, 7], Spell4_0: [1, 14] },
  sfx: {
    base: 'assets/sfx/teemo/',
    sounds: {
      voAtk: [...seq('BasicAttack_', 4), ...seq('Attack_', 13)],
      voQ: seq('Q_', 6), voW: seq('W_', 3), voR: seq('R_', 9), voRHit: seq('RHit_', 5),
      voP: seq('P_', 6), voPEnd: seq('PEnd_', 3),
      voKill: [...seq('Kill_', 8), ...seq('KillR_', 3)],
      respawn: seq('Respawn_', 5), recall: seq('Recall_', 6), death: seq('Death_', 3),
      laugh: seq('Laugh_', 3), joke: seq('Joke_', 2), taunt: seq('Taunt_', 4), dance: seq('Laugh_', 3),
    },
    synth: { shot: 'blow', critShot: 'blow', hit: 'impact', dart: 'blow', puff: 'gasPuff', plant: 'toss', stealth: 'shimmer', power: 'powerUp' },
  },
  slots: { q: 'Phi tiêu<br>mù', e: 'Chạy<br>nhanh', jump: 'Ngụy<br>trang', r: 'Nấm<br>độc' },
  help: {
    atk: (c, f) => `Phi tiêu ${f.a(c.attack.damage)} sát thương + độc ${f.s(c.attack.poisonDps)} sát thương/giây trong ${c.attack.poisonT}s (không cộng dồn).`,
    q: (c, f) => `Phi tiêu mù: ${f.s(c.q.damage)} sát thương + độc, làm mù ${c.q.blind}s (quái không đánh được). ${f.cd('q')}`,
    e: (c, f) => `Chạy nhanh: +${f.p(c.q.moveMult - 1)} tốc chạy trong ${c.e.dur}s. ${f.cd('e')}`,
    jump: (c, f) => `Ngụy trang: tàng hình tối đa ${c.jump.dur}s, quái mất dấu. Ra khỏi tàng hình: +${f.p(c.jump.bonusRate - 1)} tốc đánh trong ${c.jump.bonusT}s. ${f.cd('jump')}`,
    r: (c, f) => `Nấm độc (${c.r.charges} lượt tích, ${c.r.chargeT}s hồi 1 lượt, tối đa ${c.r.max} nấm): ném xa ${c.r.range}m. Quái dẫm lên: nổ ${c.r.radius}m, ${f.s(c.r.damage)} sát thương + độc ${f.s(c.r.dps)}/giây trong ${c.r.poisonT}s, làm chậm 50% ${c.r.slow}s.`,
  },
  cfg: {
    camera: { dist: 4.0, height: 1.6, side: 0.8 },
    player: { hp: 300, speed: 6.8, sprint: 9.8, slow: 3, regen: 5, radius: 0.45, height: 1.7 },
    // mỗi phát bắn trúng gây độc (độc không cộng dồn, chỉ làm mới thời gian)
    attack: { rate: 1.5, damage: 18, critChance: 0.15, projSpeed: 60, range: 50, color: 0x9be35a, poisonDps: 10, poisonT: 4, holdPose: true },
    q: { cd: 7, damage: 90, blind: 2.5, speed: 55, moveMult: 1.5 }, // moveMult: dùng cho E (chạy nhanh, P.hasteT)
    e: { cd: 14, dur: 4 },
    jump: { cd: 16, dur: 6, bonusRate: 1.6, bonusT: 3 },
    r: { cd: 0.6, charges: 3, chargeT: 9, range: 18, trigger: 1.2, radius: 3.4, damage: 40, dps: 30, poisonT: 4, slow: 3, arm: 0.7, max: 12 },
  },
  anim: {
    idle: 'Idle1_Base', idleAlt: 'Idle1_Base', idleIn: 'Idle_In',
    run: 'Run_Base', runFast: 'Run_Homeguard', runHaste: 'Run_Homeguard', runSlow: 'Run_Base',
    // 2 clip gần giống nhau, luân phiên để có crossfade giữa các phát (cùng 1 clip restart thì bị giật)
    attacks: ['Attack1.ASU_Teemo.anm', 'Crit.ASU_Teemo.anm'], crit: 'Crit.ASU_Teemo.anm',
    q: 'Spell1', e: 'Spell2', jump: 'Idle_stealth_in.ASU_Teemo.anm', r: 'Spell4_0',
    death: 'Death', respawn: 'Respawn', recall: 'Recall', recallEnd: 'Recall_Winddown',
    stunned: 'Stunned', knockIn: 'KnockUp', knock: 'KnockUp',
    danceIn: 'Dance1', dance: 'Dance_1_Spam.ASU_Teemo.anm',
    laugh: 'Laugh', taunt: 'Taunt', joke: 'Joke_Out',
  },
};

CHAMPS.masteryi = {
  name: 'Master Yi',
  model: 'assets/masteryi.glb',
  headHeight: 2.55,
  yawOffset: 0,
  muzzle: ['Buffbone_Cstm_Sword4_Loc', 'Sword', 'L_Hand'], // kiếm cầm tay trái
  // anim đánh trong file dài 1.83s: nhát chém ở khung 5–12, phần sau là thu kiếm về idle -> cắt bỏ
  clipTrim: {
    'masteryi_2013_attack1.anm': [3, 16], 'masteryi_2013_attack2.anm': [3, 16],
    'masteryi_2013_crit.anm': [3, 14], 'masteryi_2013_passive.anm': [3, 16],
  },
  sfx: {
    base: 'assets/sfx/masteryi/',
    sounds: {
      voAtk: [...seq('BasicAttack_', 4), ...seq('Attack_', 6)],
      voQ: seq('Q_', 7), voW: seq('W_', 7), voE: seq('E_', 4), voR: seq('R_', 8),
      death: seq('Death_', 4), laugh: seq('Laugh_', 4), joke: seq('Joke_', 3), taunt: seq('Taunt_', 3),
      atkCast: ['Splash.mp3'], critCast: ['Splash.mp3'], // tiếng vung kiếm
    },
    synth: { atkHit: 'bladeHit', critHit: 'bladeHit', empHit: 'bladeHit', qCast: 'shimmer', qHit: 'bladeHit', blink: 'whoosh', hum: 'hum', power: 'powerUp' },
  },
  slots: { q: 'Tuyệt kỹ<br>Alpha', e: 'Kiếm<br>Wuju', jump: 'Thiền<br>định', r: 'Chiến<br>binh' },
  help: {
    atk: (c, f) => `Chém ${f.a(c.attack.damage)} sát thương, chí mạng ×${c.attack.critMult}. Nhát thứ ${c.attack.passiveEvery} chém đôi.`,
    q: (c, f) => `Alpha Strike: biến mất, chém ${c.q.hits} nhát vào quái gần tâm ngắm (trong ${c.q.range}m), mỗi nhát ${f.s(c.q.damage)} sát thương (+${c.e.bonus} khi có Kiếm Wuju). Không bị đánh trúng khi chém. ${f.cd('q')}`,
    e: (c, f) => `Kiếm Wuju: ${c.e.dur}s mỗi nhát chém +${f.a(c.e.bonus)} sát thương. ${f.cd('e')}`,
    jump: (c, f) => `Thiền định: đứng yên ${c.jump.dur}s, hồi ${f.p(c.jump.heal)} máu tối đa${f.hp(c.jump.heal)}, giảm ${f.p(c.jump.reduce)} sát thương nhận. Di chuyển để huỷ. ${f.cd('jump')}`,
    r: (c, f) => `Chiến binh Wuju: ${c.r.dur}s tốc đánh ×${c.q.rateMult}, tốc chạy +${f.p(c.q.moveMult - 1)}. Hạ quái: kéo dài thêm ${c.r.killExtend}s, hồi chiêu Q còn lại giảm ${f.p(1 - c.r.killQCut)}. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 4.8, height: 2.3, side: 0.9 },
    player: { hp: 400, speed: 7, sprint: 10, slow: 3, regen: 6, radius: 0.5, height: 2.6 },
    // passiveEvery: mỗi nhát thứ N chém đôi; animSpan: anim đánh trải dài bao nhiêu nhịp đánh
    attack: { melee: true, rate: 1.9, damage: 28, critChance: 0.25, critMult: 1.8, range: 3.0, arc: 1.0, lockFrac: 0.7, hitFrac: 0.62, lunge: 0.45, color: 0xc6ff7a, animSpan: 1.0, passiveEvery: 4 },
    q: { cd: 9, damage: 70, range: 11, hits: 4, step: 0.13, rateMult: 1.7, moveMult: 1.35 }, // rateMult/moveMult: dùng cho R (P.hasteT)
    e: { cd: 12, dur: 5, bonus: 20, color: 0xffd34a },
    jump: { cd: 16, dur: 3, heal: 0.35, reduce: 0.7 },
    r: { cd: 32, dur: 8, killExtend: 1.5, killQCut: 0.5 },
  },
  anim: {
    idle: 'masteryi_2013_idle1.anm', idleAlt: 'masteryi_2013_idle2.anm', idleIn: 'masteryi_2013_idle_enter.anm',
    run: 'Run', runFast: 'Run_Fast', runHaste: 'Run_Haste', runSlow: 'Run',
    attacks: ['masteryi_2013_attack1.anm', 'masteryi_2013_attack2.anm'], crit: 'masteryi_2013_crit.anm', passive: 'masteryi_2013_passive.anm',
    q: 'masteryi_2013_crit.anm', jump: 'Spell2_In', jumpLoop: 'Spell2_Loop',
    death: 'Death', respawn: 'Respawn', recall: 'Recall_In', recallEnd: 'Recall_Winddown',
    stunned: 'Stunned', knockIn: null, knock: null,
    danceIn: 'Dance', dance: 'Dance',
    laugh: 'masteryi_2013_laugh.anm', taunt: 'masteryi_2013_taunt.anm', joke: 'masteryi_2013_joke.anm',
  },
};

CHAMPS.ambessa = {
  name: 'Ambessa',
  model: 'assets/ambessa.glb',
  headHeight: 2.7,
  yawOffset: 0,
  muzzle: ['R_Weapon', 'R_Hand'], // 2 lưỡi chó săn ở 2 tay, lấy tay phải
  // anim trong file dài 2.3–2.8s: phần sau là thu thế về idle -> cắt bỏ (xem inspect-glb.js)
  clipTrim: {
    Attack1: [0, 16], Attack2: [0, 16], Crit1: [0, 16],
    'Spell1A.Domina.anm': [0, 31], 'Spell1B.Domina.anm': [0, 31], 'Spell2.Domina.anm': [0, 25],
    'Spell3.Domina.anm': [0, 20], 'Spell4_Hit.Domina.anm': [0, 31],
    'PassiveDash_Spell1A.Domina.anm': [2, 27], 'PassiveDash_Spell1B.Domina.anm': [0, 26], 'PassiveDash_Spell2.Domina.anm': [0, 20],
    'PassiveDash_Spell3.Domina.anm': [0, 26], 'PassiveDash_Spell4.Domina.anm': [3, 26], // khung đầu của 2 anim lướt bị giật
    KnockUp: [0, 28], // khung cuối vai giật ~38°
  },
  sfx: {
    base: 'assets/sfx/ambessa/',
    sounds: {
      voAtk: [...seq('BasicAttack_', 5), ...seq('Attack_', 20)],
      atkCast: [...seq('SFX_BasicAttack_OnCast_', 3), ...seq('SFX_BasicAttackChained1_OnCast_', 3)],
      atkHit: [...seq('SFX_BasicAttack_OnHit_', 3), ...seq('SFX_BasicAttackChained1_OnHit_', 3)],
      critCast: [...seq('SFX_CritAttack_OnCast_', 3), ...seq('SFX_CritAttackChained1_OnCast_', 3)],
      critHit: seq('SFX_CritAttack_OnHit_', 3), empHit: seq('SFX_CritAttackChained1_OnHit_', 3),
      dashCast: seq('SFX_PDash_OnCast_', 2), pReady: ['SFX_PAttackReady_buffactivate_0'],
      q1Cast: seq('SFX_Q1_OnCast_', 3), q1Hit: seq('SFX_Q1_hit_', 3), q1Sweet: seq('SFX_Q1SweetSpot_hit_', 3),
      q2Cast: seq('SFX_Q2_OnCast_', 3), q2Hit: [...seq('SFX_Q2_hit_0_', 3), ...seq('SFX_Q2_hit_1_', 3)], qReady: seq('SFX_QEmpowerReady_OnBuffActivate_0_', 3),
      wCast: seq('SFX_W_OnCast_', 3), wBlock: seq('SFX_W_block_small_', 3), wBlockBig: seq('SFX_W_block_large_', 3),
      wRelease: seq('SFX_WRelease_lesser_buffactivate_', 3), wReleaseBig: seq('SFX_WRelease_greater_buffactivate_', 3), wHit: seq('SFX_WTarget_hit_', 3),
      eCast: seq('SFX_E_OnCast_', 3), eHit: seq('SFX_E_hit_', 2),
      rCast: ['SFX_R_OnCast_0'], rSupp: ['SFX_RBuffSuppressing_OnBuffCast_0'], rEnd: ['SFX_RBuffSuppressing_OnBuffDeactivate_0'],
      voQ1: seq('Q1_', 5), voQ2: seq('Q2_', 5), voW: seq('WParry_', 5), voE: seq('E_', 5), voR: seq('R_', 5),
      voKill: seq('Kill_', 8), voDeath: seq('Death_', 4), death: ['SFX_Death_0'],
      recall: ['SFX_Recall_0'], voRecall: seq('Recall_', 5), respawn: seq('Respawn_', 5),
      dance: ['SFX_Dance_intro_0'], laugh: ['Laugh_0'], joke: ['Joke_0'], taunt: ['Taunt_0'],
    },
    synth: { whoosh: 'whoosh', power: 'powerUp' },
  },
  slots: { q: 'Quét /<br>Đập', e: 'Xé<br>toạc', jump: 'Cự<br>tuyệt', r: 'Hành<br>quyết' },
  help: {
    atk: (c, f) => `Chém ${f.a(c.attack.damage)} sát thương, chí mạng ×${c.attack.critMult}. Nội tại: trong ${c.attack.dashT}s sau Q/R, bấm phím di chuyển để lướt ${c.attack.dashDist}m; nhát đánh kế ×${c.attack.dashMult} sát thương.`,
    q: (c, f) => `Quét kiếm hình quạt ${c.q.range}m: ${f.s(c.q.damage)} sát thương (mép ngoài ${f.s(c.q.damage * c.q.sweetMult)}). Trúng thì trong ${c.q.recast}s bấm Q lần 2: đập đất đường thẳng ${c.q.q2Range}m, ${f.s(c.q.q2Damage)} sát thương + chậm 50% ${c.q.slow}s. ${f.cd('q')}`,
    e: (c, f) => `Xé toạc: xoay chém 2 lần (lướt ${c.e.dashDist}m giữa 2 lần), mỗi lần ${f.s(c.e.damage)} sát thương trong ${c.e.radius}m + chậm 50% ${c.e.slow}s. ${f.cd('e')}`,
    jump: (c, f) => `Cự tuyệt: vận ${c.jump.parry}s (giảm ${f.p(c.jump.reduce)} sát thương nhận, miễn khống chế) rồi lướt ${c.jump.dashDist}m đập đất ${c.jump.radius}m: ${f.s(c.jump.damage)} sát thương, đỡ được đòn thì ${f.s(c.jump.damage * c.jump.parryMult)}. ${f.cd('jump')}`,
    r: (c, f) => `Hành quyết: lao tới quái gần tâm ngắm (trong ${c.r.range}m), khoá chặt rồi đập xuống: ${f.s(c.r.damage)} sát thương lên mục tiêu, ${f.s(c.r.splash)} lên quái trong ${c.r.radius}m, choáng ${c.r.stun}s. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 4.9, height: 2.4, side: 0.9 },
    player: { hp: 420, speed: 7, sprint: 10, slow: 3, regen: 6, radius: 0.55, height: 2.8 },
    // nội tại Bước Chó Săn: sau Q/R (trong dashT giây) ấn phím di chuyển -> lướt dashDist trong dashTime giây;
    // nhát đánh kế trong empT giây được nhân dashMult
    attack: { melee: true, rate: 1.8, damage: 30, critChance: 0.2, critMult: 1.8, range: 3.2, arc: 1.0, lockFrac: 0.7, hitFrac: 0.7, lunge: 0.45, color: 0xff6a3a, animSpan: 1.0, dashDist: 4.5, dashTime: 0.22, dashMult: 1.6, dashT: 4, empT: 3 },
    // q1Hit / q2Hit / e.hits: thời điểm trúng trong anim (giây, tốc độ 1x)
    q: { cd: 7, damage: 60, range: 6, arc: 0.9, sweet: 0.6, sweetMult: 1.5, recast: 4, q1Hit: 0.33, q2Damage: 90, q2Range: 7.5, q2Width: 1.4, q2Hit: 0.3, slow: 1.5 },
    // hit1: lúc xoay lần 1 (giây @1x của Spell3); spin1: thời gian đứng xoay trước khi lướt; spin2Frame: khung xoay của anim lướt
    e: { cd: 8, damage: 40, radius: 4, slow: 1.5, hit1: 0.13, spin1: 0.25, dashDist: 4, dashT: 0.22, spin2Frame: 14 },
    // parry: thời gian vận sức (thủ thế = khung 0..windFrame của Spell2); slamFrame: khung đập của anim lướt sau W
    jump: { cd: 12, parry: 0.45, windFrame: 12, dashDist: 5, dashT: 0.22, slamFrame: 12, reduce: 0.8, damage: 70, parryMult: 1.8, radius: 4.5 },
    r: { cd: 30, range: 15, windup: 0.3, slamT: 0.64, damage: 220, splash: 110, radius: 3.5, stun: 1.2 },
  },
  anim: {
    idle: 'IdleBase', idleAlt: 'IdleIn_01.Domina.anm', idleIn: 'IdleChained_toIdleCombat.Domina.anm', // IdleIn_01 dài 5.2s, không dùng để khoá lúc vào game
    run: 'RunSlow', runFast: 'RunFast', runHaste: 'RunFast', runSlow: 'RunSlow',
    attacks: ['Attack1', 'Attack2'], crit: 'Crit1',
    q: 'Spell1A.Domina.anm', q2: 'Spell1B.Domina.anm', e: 'Spell3.Domina.anm', jump: 'Spell2.Domina.anm',
    rIn: 'Spell4_Windup', r: 'Spell4_Hit.Domina.anm',
    // anim lướt của nội tại, theo skill vừa dùng
    dash: { q: 'PassiveDash_Spell1A.Domina.anm', q2: 'PassiveDash_Spell1B.Domina.anm', e: 'PassiveDash_Spell3.Domina.anm', jump: 'PassiveDash_Spell2.Domina.anm', r: 'PassiveDash_Spell4.Domina.anm' },
    death: 'Death', respawn: 'Respawn', recall: 'Recall', recallEnd: 'Recall_Winddown',
    stunned: 'Stunned', knockIn: 'KnockUp', knock: 'KnockUp',
    danceIn: 'Dance_Intro', dance: 'Dance_Loop',
    laugh: 'Laugh', taunt: 'Taunt_Intro', joke: 'Joke',
  },
};

CHAMPS.galio = {
  name: 'Galio',
  model: 'assets/galio.glb',
  headHeight: 3.3, // tượng khổng lồ: to hơn tướng khác
  tank: true, // tướng đỡ đòn: mua được trang bị chỉ dành cho đỡ đòn (tankOnly)
  yawOffset: 0,
  muzzle: ['Buffbone_Glb_Weapon_1', 'R_Hand'],
  // anim đánh dài 2s: cú đấm ở khung ~10, phần sau là thu tay về idle -> cắt bỏ. Spell4: khung cuối giật đầu/vai
  clipTrim: {
    Attack1: [0, 20], Attack2: [0, 20], Attack3: [0, 20], Attack4: [0, 20], Crit: [0, 20], Attack_Passive: [0, 24],
    Spell4_In: [0, 28], Spell4_Channel: [0, 26],
  },
  sfx: {
    base: 'assets/sfx/galio/',
    sounds: {
      voAtk: [...seq('BasicAttack_', 3), ...seq('Attack_', 24)], voP: seq('PAttack_', 10),
      atkCast: seq('SFX_BasicAttack_OnCast_', 3), critCast: seq('SFX_BasicAttack_OnCast_', 3), atkHit: ['SFX_BasicAttack_OnHit_0'], critHit: ['SFX_BasicAttack_OnHit_0'],
      pReady: ['SFX_P_Buff_OnBuffActivate_0'], pCast: ['SFX_P_Attack_OnCast_0'], empHit: ['SFX_P_Attack_OnHit_0'],
      qCast: ['SFX_Q_OnCast_0'], qLaunch: ['SFX_Q_OnMissileLaunch_0'], qStorm: ['SFX_Q_buffactivate_0'], qHit: seq('SFX_Q_hit_', 3),
      wCast: ['SFX_W_OnCast_0'], wOn: ['SFX_W_OnBuffActivate_0'], wOff: ['SFX_W_OnBuffDeactivate_0'], wShield: seq('SFX_W_ShieldActivation_', 3), wHit: ['SFX_W_hit_0'],
      eCast: ['SFX_E_OnCast_0'], eMove: ['SFX_E_Move_buffactivate_0'], eHit: ['SFX_E_hit_0'],
      rCast: ['SFX_R_OnCast_0'], rHover: ['SFX_R_Hover_buffactivate_0'], rDescent: ['SFX_R_Descent_buffactivate_0'], rLand: ['SFX_R_land_0'], rAoe: ['SFX_R_aoe_0'], rShield: seq('SFX_R_Shield_OnBuffCast_', 3),
      voQ: seq('Q_', 13), voW: seq('W_', 15), voE: seq('E_', 18), voR: ['R_0'],
      voKill: seq('Kill_', 7), voDeath: seq('Death_', 6), death: ['SFX_Death_0'],
      recall: ['SFX_Recall_leadin_0'], voRecall: seq('Recall_', 6), respawn: seq('Respawn_', 7),
      dance: ['SFX_Dance_buffactivate_0'], laugh: ['SFX_Laugh_0'], joke: ['SFX_Joke_0'], taunt: ['SFX_Taunt_0'],
    },
    synth: { whoosh: 'whoosh', power: 'powerUp' },
  },
  slots: { q: 'Gió<br>chiến', e: 'Khiên<br>Durand', jump: 'Đấm<br>công lý', r: 'Người<br>hùng' },
  help: {
    atk: (c, f) => `Đấm ${f.a(c.attack.damage)} sát thương. Nội tại: mỗi ${c.attack.passiveCd}s, cú đấm kế đập đất ${c.attack.passiveR}m, ×${c.attack.passiveMult} sát thương.`,
    q: (c, f) => `Gió chiến: 2 luồng gió bay tới điểm ngắm (tối đa ${c.q.range}m), mỗi luồng ${f.s(c.q.damage)} sát thương, rồi thành lốc xoáy ${c.q.storm}s gây ${f.s(c.q.stormDps)} sát thương/giây trong ${c.q.stormR}m. ${f.cd('q')}`,
    e: (c, f) => `Khiên Durand: vận ${c.e.channel}s giảm ${f.p(c.e.reduce)} sát thương nhận, miễn khống chế, rồi thả ra: ${f.s(c.e.damage)} sát thương trong ${c.e.radius}m, choáng ${c.e.stun}s. ${f.cd('e')}`,
    jump: (c, f) => `Đấm công lý: lấy đà rồi lao ${c.jump.dist}m, ${f.s(c.jump.damage)} sát thương + hất tung ${c.jump.knockup}s quái trên đường. ${f.cd('jump')}`,
    r: (c, f) => `Người hùng xuất trận: bay tới điểm ngắm (tối đa ${c.r.range}m), đáp xuống: ${f.s(c.r.damage)} sát thương trong ${c.r.radius}m + hất tung ${c.r.knockup}s. Không bị đánh trúng khi bay. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 5.6, height: 2.9, side: 1.1 },
    player: { hp: 520, speed: 6.6, sprint: 9.5, slow: 3, regen: 7, radius: 0.75, height: 3.4 },
    // nội tại Cú Đấm Khổng Lồ: mỗi passiveCd giây, nhát đánh kế đập đất vùng passiveR, nhân passiveMult
    attack: { melee: true, rate: 1.4, damage: 34, critChance: 0.15, critMult: 1.8, range: 3.4, arc: 1.05, lockFrac: 0.72, hitFrac: 0.6, lunge: 0.35, color: 0x7fd8ff, animSpan: 1.0,
      passiveCd: 7, passiveMult: 1.8, passiveR: 3.6 },
    // windFrame: lúc vung tay ném gió (giây @1x Spell1); storm: lốc xoáy tồn tại / tick
    q: { cd: 7, range: 16, damage: 45, windSpeed: 26, windFrame: 0.25, storm: 2, tick: 0.25, stormDps: 60, stormR: 2.6 },
    e: { cd: 13, channel: 1.1, reduce: 0.6, radius: 5, damage: 60, stun: 1.2 },
    jump: { cd: 10, windup: 0.32, dist: 9, T: 0.34, damage: 70, width: 1.5, knockup: 0.8 },
    r: { cd: 40, range: 24, rise: 0.9, fly: 0.75, radius: 6, damage: 160, knockup: 1.0 },
  },
  anim: {
    idle: 'Idle1_Base', idleAlt: 'Idle2_Base', idleIn: 'Spell1_To_Run', // IdleIn dài 3.7s, không dùng để khoá lúc vào game
    run: 'Run_Base', runFast: 'Run_Base', runHaste: 'Run_Haste', runSlow: 'Run_Base',
    attacks: ['Attack1', 'Attack2', 'Attack3', 'Attack4'], crit: 'Crit', passive: 'Attack_Passive',
    q: 'Spell1',
    eIn: 'Spell2_TRA', eLoop: 'Galio_spell2_idle.anm', e: 'Spell2_Idle_Cast',
    eRun: 'Galio_spell2_run.anm', eRunCast: 'Spell2_Run_Cast', // E vừa chạy vừa vận / thả
    jumpIn: 'Spell3_Windup', jump: 'Spell3', jumpHit: 'Spell3_Hit',
    rIn: 'Spell4_In', rFly: 'Spell4_Channel', r: 'Spell4_Out',
    death: 'Death', respawn: 'Respawn', recall: 'Recall', recallEnd: 'Recall_Winddown',
    stunned: 'Idle1_Base', knockIn: null, knock: null,
    danceIn: 'Dance_In', dance: 'Dance_Loop',
    laugh: 'Laugh', taunt: 'Taunt', joke: 'Joke',
  },
};

CHAMPS.heimerdinger = {
  name: 'Heimerdinger',
  model: 'assets/heimerdinger.glb',
  headHeight: 1.25, // yordle đầu to, thấp hơn tướng người
  yawOffset: 0,
  muzzle: ['Buffbone_Glb_Weapon_1', 'R_Weapon', 'R_Hand'],
  // anim đánh có khung đầu giật mạnh (R_Shoulder ~65°); cắt phần thu tay về idle
  clipTrim: {
    Attack1: [1, 34], Attack2: [1, 34], Crit: [1, 38],
    'Heimerdinger_Base_Spell1.anm': [0, 20], 'Heimerdinger_Base_Spell2.anm': [0, 18], 'Spell3_Base': [0, 28],
    Run: [0, 23], Run_Fast: [0, 23],
  },
  sfx: {
    base: 'assets/sfx/heimerdinger/',
    sounds: {},
    synth: {
      shot: 'cannon', critShot: 'bigCannon', hit: 'impact',
      qCast: 'powerUp', deploy: 'stick', turretShot: 'cannon',
      charge: 'powerUp', chargeShot: 'bigCannon',
      eCast: 'toss', eBoom: 'explosion', rocket: 'whoosh', rocketHit: 'impact',
      rCast: 'powerUp', rBoom: 'bigCannon', death: 'explosion',
    },
  },
  slots: { q: 'Trụ<br>súng', e: 'Lựu<br>đạn', jump: 'Tên<br>lửa', r: 'Turret<br>tối thượng' },
  help: {
    atk: (c, f) => `Bắn đạn năng lượng ${f.a(c.attack.damage)} sát thương.`,
    q: (c, f) => `Đặt trụ H-28G (tối đa ${c.q.max}, ${c.q.hp} HP): bắn ${f.s(c.q.damage)} sát thương mỗi ${c.q.rate}s trong ${c.q.atkRange}m. Quái có thể phá trụ. Cứ ${c.q.charge}s tụ lực bắn tia xuyên mọi mục tiêu, sát thương ×${c.q.chargeMult}. ${f.cd('q')}`,
    e: (c, f) => `Lựu đạn điện: nổ ${c.e.radius}m, ${f.s(c.e.damage)} sát thương, làm chậm ${c.e.slow}s và tê liệt ${c.e.stun}s. ${f.cd('e')}`,
    jump: (c, f) => `Loạt ${c.jump.count} tên lửa hình quạt, mỗi quả ${f.s(c.jump.damage)} sát thương. ${f.cd('jump')}`,
    r: (c, f) => `Turret tối thượng (tối đa ${c.r.max}, ${c.r.hp} HP): bắn ${f.s(c.r.damage)} sát thương mỗi ${c.r.rate}s trong ${c.r.atkRange}m, tồn tại ${c.r.life}s, tốc độ bắn gấp đôi. Quái có thể phá trụ. Cứ ${c.r.charge}s tụ lực bắn tia xuyên mọi mục tiêu, sát thương ×${c.r.chargeMult}. ${f.cd('r')}`,
  },
  cfg: {
    camera: { dist: 4.3, height: 1.9, side: 0.85 },
    player: { hp: 340, speed: 6.6, sprint: 9.6, slow: 3, regen: 5, radius: 0.45, height: 1.9 },
    attack: { rate: 1.4, damage: 17, critChance: 0.15, projSpeed: 58, range: 50, color: 0x7fe3ff, holdPose: true },
    q: { cd: 9, placeRange: 16, damage: 26, rate: 1.0, atkRange: 11, hp: 320, max: 3, color: 0x7fe3ff, charge: 4.5, chargeMult: 2, chargeRange: 44 },
    e: { cd: 12, placeRange: 14, radius: 3.2, damage: 65, slow: 2, stun: 0.9, delay: 0.45 },
    jump: { cd: 11, count: 5, damage: 24, speed: 64, range: 34, side: 2.6, color: 0xffb347 },
    r: { cd: 42, placeRange: 18, damage: 55, rate: 0.4, atkRange: 12, life: 28, hp: 700, max: 1, color: 0xffb347, charge: 3.5, chargeMult: 2, chargeRange: 50 },
  },
  anim: {
    idle: 'Idle1_Base', idleAlt: 'Heimerdinger_Base_Idle4.anm', idleIn: 'Idle_In1',
    run: 'Run', runFast: 'Run_Fast', runHaste: 'Heimerdinger_Base_Run_Haste1.anm', runSlow: 'Run_Swag',
    attacks: ['Attack1', 'Attack2'], crit: 'Crit',
    q: 'Heimerdinger_Base_Spell1.anm', e: 'Spell3_Base', jump: 'Heimerdinger_Base_Spell2.anm',
    rIn: 'Spell4_In', r: 'Spell4_Loop', rEnd: 'Spell4_Winddown',
    death: 'Death_Base', respawn: 'Heimerdinger_Base_Respawn.anm', recall: 'Heimerdinger_Base_Recall.anm', recallEnd: 'Spell4_Winddown',
    stunned: 'Idle1_Base', knockIn: null, knock: null,
    danceIn: 'Dance_Windup', dance: 'Dance_Loop',
    laugh: 'Heimerdinger_Base_Laugh.anm', taunt: 'Taunt_Base', joke: 'Heimerdinger_Base_Joke.anm',
  },
};

let CHAMP = null; // tướng đang chơi
const ANIM = {};

// Xương thuộc "nửa dưới" — để vừa chạy vừa bắn (chân chạy, thân trên bắn)
const LOWER_RE = /^(Root|Pelvis|[LR]_Hip|[LR]_Knee|[LR]_Foot|[LR]_Toe|[LR]_Coat)/i;

// =====================================================================
//  Scene
// =====================================================================
const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x24304a);
scene.fog = new THREE.Fog(0x24304a, 45, 120);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 300);

const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x40302a, 1.2);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(18, 34, 12);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 100 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

// hậu kỳ: bloom làm hiệu ứng cộng màu (additive) toả sáng. Tắt: GAME.bloom(false) / localStorage 'lolpve.bloom' = '0'
// KHÔNG dùng MSAA (samples) cho render target HalfFloat: tốn ~6ms GPU (60 → 48 fps khi đông quái). Khử răng cưa bằng FXAA.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.45, 0.92);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
const fxaaPass = new ShaderPass(FXAAShader);
composer.addPass(fxaaPass);
let useBloom = localStorage.getItem('lolpve.bloom') !== '0';
function resizeRender() {
  const pr = renderer.getPixelRatio();
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(pr);
  composer.setSize(innerWidth, innerHeight);
  fxaaPass.material.uniforms.resolution.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr));
}
resizeRender();

// ---------- tự hạ / nâng chất lượng để giữ FPS ≥ 60 ----------
// cấp 0 đẹp nhất. Đo khoảng cách giữa 2 frame thật (rAF) trong lúc chơi; chậm thì hạ cấp, rất nhanh thì nâng lại.
// Ép cấp: GAME.quality(n) (n = 0..4, -1 = tự động)
const QUALITY = [
  { pr: 2, shadow: 2048, shadowEvery: 1, bloom: true },
  { pr: 1.5, shadow: 1024, shadowEvery: 1, bloom: true },
  { pr: 1, shadow: 1024, shadowEvery: 2, bloom: true },
  { pr: 0.85, shadow: 0, shadowEvery: 1, bloom: true },
  { pr: 0.7, shadow: 0, shadowEvery: 1, bloom: false },
];
const QA = { level: -1, auto: true, t: 0, n: 0, work: 0, good: 0, cool: 3, frame: 0, drops: {} };
function setQuality(l) {
  l = THREE.MathUtils.clamp(l, 0, QUALITY.length - 1);
  if (l === QA.level) return;
  const q = QUALITY[l], old = QUALITY[QA.level];
  QA.level = l;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pr));
  if (!old || old.shadow !== q.shadow) {
    if (q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    if (!old || !!old.shadow !== !!q.shadow) sun.castShadow = !!q.shadow; // đổi bật/tắt bóng: compile lại shader 1 lần
  }
  renderer.shadowMap.autoUpdate = q.shadowEvery === 1;
  resizeRender();
}
setQuality(0);
// dt: khoảng giữa 2 frame thật · work: ms CPU của frame này
// rAF bị khoá theo tần số màn hình (60Hz -> tối đa 60 fps) nên nâng cấp dựa vào thời gian CPU còn dư.
// Cấp nào đã phải hạ 2 lần thì không nâng lên lại nữa (tránh nhảy qua lại gây giật).
function watchQuality(dt, work, active) {
  if (!QA.auto || !active || document.hidden) { QA.t = QA.n = QA.work = 0; return; }
  if (QA.cool > 0) { QA.cool -= dt; return; } // vừa đổi cấp / mới vào game: bỏ qua lúc compile shader
  QA.t += dt; QA.n++; QA.work += work;
  if (QA.t < 1.5) return;
  const fps = QA.n / QA.t, w = QA.work / QA.n;
  QA.t = QA.n = QA.work = 0;
  if (fps < 57 && QA.level < QUALITY.length - 1) {
    QA.drops[QA.level] = (QA.drops[QA.level] || 0) + 1;
    setQuality(QA.level + 1); QA.good = 0; QA.cool = 1;
  } else if (fps >= 58 && w < 6 && QA.level > 0 && (QA.drops[QA.level - 1] || 0) < 2) {
    if (++QA.good >= 6) { setQuality(QA.level - 1); QA.good = 0; QA.cool = 1; } // ổn định ~9 giây mới nâng
  } else QA.good = 0;
}
function renderFrame() {
  PFX_U.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  PFX_U.uMaxPx.value = renderer.domElement.height * 0.22;
  if (!renderer.shadowMap.autoUpdate) renderer.shadowMap.needsUpdate = (++QA.frame % QUALITY[QA.level].shadowEvery) === 0;
  if (useBloom && QUALITY[QA.level].bloom) composer.render(); else renderer.render(scene, camera);
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  resizeRender();
});

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =====================================================================
//  MAP: dữ liệu từng map trong MAPS, dựng bằng buildMap(id). Thêm map mới = thêm 1 mục MAPS.
//  pillars / pillarMeshes / ground giữ nguyên tham chiếu (pushOut, aimHit, đạn chạm vật cản dùng chung).
// =====================================================================
const MAPS = {
  // 1 map duy nhất: thung lũng dài (trục z), 3 đường quái uốn lượn từ cổng địch (-z) xuống nhà chính (+z),
  // sông cắt ngang giữa map, rừng cây giữa các đường, vách đá bao quanh + rừng / núi xa phía ngoài cho chiều sâu.
  valley: {
    name: 'Thung Lũng Hoàng Hôn',
    bounds: { hw: 46, hl: 74 },                // nửa rộng (x) / nửa dài (z) vùng chơi
    sky: { top: 0x1c2b52, mid: 0x6a5a8a, horizon: 0xe89a6a }, fog: [55, 175], fogColor: 0x9a7470,
    hemi: [0xffe6cc, 0x3a3222, 1.15], sun: [0xffd6a8, 2.5],
    ground: { base: '#4a6834', hue: [78, 40], sat: [26, 24], light: [18, 16] },
    lane: { w: 7.5, stone: 0x8a7f72 },
    river: { z: -10, amp: 3.2, freq: 0.075, w: 7, color: 0x3fa6c8 },
    trees: { seed: 77, n: 46, gap: 4.5 },      // cây chặn đường giữa các đường quái
    boulders: { n: 14 }, ruins: { n: 10 },
    flies: { n: 220, color: 0xffd88a },
  },
};
let MAP = null, MAP_ID = null;

function groundTexture(gd, repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = gd.base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = `hsl(${gd.hue[0] + Math.random() * gd.hue[1]},${gd.sat[0] + Math.random() * gd.sat[1]}%,${gd.light[0] + Math.random() * gd.light[1]}%)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2 + Math.random() * 4);
  }
  g.strokeStyle = 'rgba(0,0,0,.10)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const mapGroup = new THREE.Group();
scene.add(mapGroup);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
// texture loang màu phủ vùng chơi: uv nền (0..1 trên cả mặt đất) -> uv loang = (uv - 0.5) × tỉ lệ + 0.5, ngoài vùng = trung tính
const GROUND_MACRO = { value: null }, GROUND_MACRO_UV = { value: new THREE.Vector2(1, 1) };
ground.material.onBeforeCompile = (sh) => {
  sh.uniforms.macroMap = GROUND_MACRO;
  sh.uniforms.macroUv = GROUND_MACRO_UV;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMacro;\nuniform vec2 macroUv;')
    .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMacro = (uv - 0.5) * macroUv + 0.5;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMacro;\nuniform sampler2D macroMap;')
    .replace('#include <map_fragment>', '#include <map_fragment>\nif (vMacro.x > 0.0 && vMacro.x < 1.0 && vMacro.y > 0.0 && vMacro.y < 1.0) diffuseColor.rgb *= texture2D(macroMap, vMacro).rgb * 2.0;');
};
const pillars = [];      // { x, z, r, h, mesh } — vật cản (va chạm hình tròn, mesh = hitbox cho tia ngắm)
const pillarMeshes = [];
// bầu trời: vòm gradient (đỉnh xanh đậm -> tím -> chân trời cam) + quầng mặt trời lặn phía địch. Đi theo camera
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), new THREE.ShaderMaterial({
  uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.3, 0.1, -1).normalize() } },
  vertexShader: `varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 top, mid, hor, sunDir; varying vec3 vP;
  void main() {
    float h = vP.y;
    vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, h));
    c = mix(c, top, smoothstep(0.22, 0.75, h));
    float s = max(dot(vP, sunDir), 0.0);
    c += vec3(1.0, 0.72, 0.42) * (pow(s, 400.0) * 3.0 + pow(s, 24.0) * 0.45 + pow(s, 4.0) * 0.12);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`,
  side: THREE.BackSide, depthWrite: false, fog: false,
}));
skyDome.renderOrder = -10;
skyDome.frustumCulled = false;
scene.add(skyDome);

// texture canvas vẽ từng điểm ảnh (fn(u, v) -> [r, g, b, a] 0..255)
function pixelTex(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) img.data.set(fn(x / (w - 1), y / (h - 1), x, y), (y * w + x) * 4);
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// nhiễu giá trị đơn giản (lặp lại theo chu kỳ p) cho texture
function vnoise(seed, p) {
  const r = rng(seed), g = Array.from({ length: p * p }, r);
  const at = (x, y) => g[((y % p) + p) % p * p + (((x % p) + p) % p)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(xi, yi), at(xi + 1, yi), sx), THREE.MathUtils.lerp(at(xi, yi + 1), at(xi + 1, yi + 1), sx), sy);
  };
}
// dải phẳng chạy theo đường cong (đường đất, sông): u = ngang (0..1), v = dọc theo chiều dài / vScale
function stripGeo(pts, w, vScale, y = 0) {
  const pos = [], uv = [], nor = [], idx = [], n = pts.length - 1;
  let v = 0;
  for (let i = 0; i <= n; i++) {
    const p = pts[i], q = pts[Math.min(n, i + 1)], o = pts[Math.max(0, i - 1)];
    let tx = q.x - o.x, tz = q.z - o.z;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    if (i) v += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) / vScale;
    pos.push(p.x - tz * w / 2, y, p.z + tx * w / 2, p.x + tz * w / 2, y, p.z - tx * w / 2);
    uv.push(0, v, 1, v);
    nor.push(0, 1, 0, 0, 1, 0);
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// InstancedMesh từ danh sách { x, y, z, sx, sy, sz, ry, rx, rz, c }
const _im = new THREE.Object3D(), _ic = new THREE.Color();
function instanced(geo, mat, list, { cast = false, recv = true } = {}) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => {
    _im.position.set(o.x, o.y ?? 0, o.z);
    _im.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    _im.scale.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1);
    _im.updateMatrix();
    m.setMatrixAt(i, _im.matrix);
    if (o.c != null) m.setColorAt(i, _ic.setHex(o.c));
  });
  m.castShadow = cast; m.receiveShadow = recv;
  m.computeBoundingSphere();
  mapGroup.add(m);
  return m;
}
const riverZ = (x) => MAP.river.z + MAP.river.amp * Math.sin(x * MAP.river.freq);
const inRiver = (x, z, pad = 0) => Math.abs(z - riverZ(x)) < MAP.river.w / 2 + pad;
const hitMatInv = new THREE.MeshBasicMaterial({ visible: false });

function buildMap(id) {
  const M = MAPS[id] || Object.values(MAPS)[0];
  MAP = M; MAP_ID = MAPS[id] ? id : Object.keys(MAPS)[0];
  const B = M.bounds;
  // dọn map cũ
  mapGroup.traverse((o) => { if (o.isMesh || o.isPoints) { o.geometry.dispose(); } });
  for (const m of new Set(mapGroup.children.map((o) => o.material))) { m?.map?.dispose?.(); m?.dispose?.(); }
  mapGroup.clear();
  pillars.length = 0; pillarMeshes.length = 0;
  // trời, sương, đèn
  skyDome.material.uniforms.top.value.setHex(M.sky.top);
  skyDome.material.uniforms.mid.value.setHex(M.sky.mid);
  skyDome.material.uniforms.hor.value.setHex(M.sky.horizon);
  scene.background = new THREE.Color(M.fogColor);
  scene.fog = new THREE.Fog(M.fogColor, M.fog[0], M.fog[1]);
  hemi.color.setHex(M.hemi[0]); hemi.groundColor.setHex(M.hemi[1]); hemi.intensity = M.hemi[2];
  sun.color.setHex(M.sun[0]); sun.intensity = M.sun[1];
  const r = rng(M.trees.seed);
  // ---------- nền cỏ (rộng tới chân núi) + lớp loang màu lớn không lặp ----------
  const GW = 460, GL = 500;
  ground.geometry.dispose();
  ground.geometry = new THREE.PlaneGeometry(GW, GL);
  ground.material.map?.dispose();
  ground.material.map = groundTexture(M.ground, 1);
  ground.material.map.repeat.set(GW * 0.42, GL * 0.42);
  ground.material.needsUpdate = true;
  // loang màu lớn không lặp (mảng cỏ tối / cỏ úa sáng): nhân thẳng vào màu nền trong shader (không thêm lớp trong suốt phủ màn hình)
  const nz = vnoise(5, 8), nz2 = vnoise(9, 24);
  GROUND_MACRO.value?.dispose();
  GROUND_MACRO.value = pixelTex(192, 256, (u, v) => {
    const k = nz(u * 8, v * 8) * 0.7 + nz2(u * 24, v * 24) * 0.3;
    return k > 0.5 ? [128 - (k - 0.5) * 150, 124 - (k - 0.5) * 150, 112 - (k - 0.5) * 170, 255] : [128 + (0.5 - k) * 70, 126 + (0.5 - k) * 60, 120 + (0.5 - k) * 20, 255];
  });
  GROUND_MACRO.value.colorSpace = THREE.NoColorSpace;
  GROUND_MACRO_UV.value.set(GW / ((B.hw + 30) * 2), GL / ((B.hl + 30) * 2));

  // ---------- đường quái: dải đất uốn lượn, viền đá, đèn đá phát sáng ----------
  const dn = vnoise(13, 16);
  const dn2 = vnoise(31, 32), grain = rng(41);
  const dirt = pixelTex(128, 256, (u, v) => {
    const edge = Math.min(u, 1 - u) * 2, k = dn(u * 4, v * 16), k2 = dn2(u * 16, v * 32);
    const rut = Math.exp(-(((u - 0.32) / 0.05) ** 2)) + Math.exp(-(((u - 0.68) / 0.05) ** 2)); // vệt bánh xe
    const a = THREE.MathUtils.clamp((edge - 0.04 + (k - 0.5) * 0.35) / 0.28, 0, 1);
    const l = 0.72 + k * 0.25 + k2 * 0.18 - rut * 0.12 + (grain() - 0.5) * 0.12;
    const peb = k2 > 0.82 ? 0.25 : 0; // sỏi
    return [(128 + peb * 80) * l, (106 + peb * 80) * l, (82 + peb * 80) * l, a * 245];
  });
  dirt.wrapT = THREE.RepeatWrapping;
  const laneMat = new THREE.MeshStandardMaterial({ map: dirt, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  const edgeStones = [], lamps = [], lampGlow = [];
  LANES.forEach((L, li) => {
    const pts = L.curve.getSpacedPoints(Math.ceil(L.curve.getLength() / 1.2));
    const m = new THREE.Mesh(stripGeo(pts, M.lane.w, 7, 0.02 + li * 0.003), laneMat);
    m.receiveShadow = true; m.renderOrder = 1;
    mapGroup.add(m);
    const len = L.curve.getLength(), lr = rng(100 + li);
    for (let d = 5; d < len - 6; d += 2.3) {
      const t = d / len, p = L.curve.getPointAt(t), tg = L.curve.getTangentAt(t);
      for (const side of [-1, 1]) {
        if (lr() < 0.35) continue;
        const o = M.lane.w / 2 + 0.1 + lr() * 0.5, s = 0.25 + lr() * 0.35;
        const x = p.x - tg.z * o * side, z = p.z + tg.x * o * side;
        if (inRiver(x, z, 0.5)) continue;
        edgeStones.push({ x, y: s * 0.25, z, s, sy: s * 0.6, ry: lr() * 6, rx: lr() * 0.5, c: [0x8a7f72, 0x9a8f80, 0x6f675e][(lr() * 3) | 0] });
      }
    }
    // đèn đá hai bên đường, so le
    for (let d = 14, k = 0; d < len - 8; d += 17, k++) {
      const t = d / len, p = L.curve.getPointAt(t), tg = L.curve.getTangentAt(t), side = k % 2 ? 1 : -1, o = M.lane.w / 2 + 1.1;
      const x = p.x - tg.z * o * side, z = p.z + tg.x * o * side;
      if (inRiver(x, z, 1)) continue;
      lamps.push({ x, z });
    }
  });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  instanced(new THREE.DodecahedronGeometry(1, 0), stoneMat, edgeStones);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.9, flatShading: true });
  instanced(new THREE.CylinderGeometry(0.13, 0.2, 2.4, 6).translate(0, 1.2, 0), postMat, lamps, { cast: true });
  instanced(new THREE.BoxGeometry(0.55, 0.12, 0.55).translate(0, 2.42, 0), postMat, lamps);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xffa040, emissiveIntensity: 2.2, flatShading: true });
  instanced(new THREE.OctahedronGeometry(0.26, 0).translate(0, 2.8, 0), lampMat, lamps);
  for (const l of lamps) lampGlow.push(l.x, 2.8, l.z);
  // ---------- sông cắt ngang giữa map + cầu gỗ ở chỗ đường quái vượt sông ----------
  const RV = M.river, rpts = [];
  for (let x = -B.hw - 90; x <= B.hw + 90; x += 1.5) rpts.push(new THREE.Vector3(x, 0, riverZ(x)));
  const bank = new THREE.Mesh(stripGeo(rpts, RV.w + 3, 6, 0.015), new THREE.MeshStandardMaterial({
    map: pixelTex(32, 64, (u) => { const e = Math.min(u, 1 - u) * 2; return [70, 58, 40, THREE.MathUtils.clamp(e / 0.35, 0, 1) * 220]; }),
    transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3,
  }));
  bank.material.map.wrapT = THREE.RepeatWrapping;
  bank.renderOrder = 2;
  const rn = vnoise(21, 16);
  const ripple = pixelTex(64, 128, (u, v) => {
    const e = Math.min(u, 1 - u) * 2, k = rn(u * 4, v * 16), foam = THREE.MathUtils.clamp((0.18 - e) / 0.1, 0, 1);
    const l = 0.8 + k * 0.45 + foam * 0.8;
    return [60 * l + foam * 120, 150 * l + foam * 60, 190 * l + foam * 40, THREE.MathUtils.clamp(e / 0.12, 0, 1) * 215];
  });
  ripple.wrapT = THREE.RepeatWrapping;
  const water = new THREE.Mesh(stripGeo(rpts, RV.w, 8, 0.04), new THREE.MeshStandardMaterial({
    map: ripple, transparent: true, depthWrite: false, roughness: 0.15, metalness: 0.2, emissive: 0x0b3a52, emissiveIntensity: 0.6,
    polygonOffset: true, polygonOffsetFactor: -4,
  }));
  water.renderOrder = 3;
  mapGroup.add(bank, water);
  const bankRocks = [];
  for (let x = -B.hw - 2; x <= B.hw + 2; x += 1.6) for (const side of [-1, 1]) {
    if (r() < 0.45) continue;
    const z = riverZ(x) + side * (RV.w / 2 + 0.2 + r() * 0.6), s = 0.3 + r() * 0.45;
    if (LANES.some((L) => L.path.some((p, i) => i && segDist(x, z, L.path[i - 1], p) < M.lane.w / 2 + 1.5))) continue;
    bankRocks.push({ x, y: s * 0.2, z, s, sy: s * 0.55, ry: r() * 6, c: [0x6a6a66, 0x7d776c, 0x58564f][(r() * 3) | 0] });
  }
  instanced(new THREE.DodecahedronGeometry(1, 0), stoneMat, bankRocks);
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.9, flatShading: true });
  const bridges = [], rails = [], posts = [];
  for (const L of LANES) {
    // điểm đường quái cắt sông
    let best = null;
    for (let t = 0; t <= 1; t += 0.002) { const p = L.curve.getPointAt(t), d = Math.abs(p.z - riverZ(p.x)); if (!best || d < best.d) best = { d, t, p }; }
    const tg = L.curve.getTangentAt(best.t), ry = Math.atan2(tg.x, tg.z), bl = RV.w + 3.5, bw = M.lane.w * 0.8;
    bridges.push({ x: best.p.x, y: 0.09, z: best.p.z, sx: bw, sy: 1, sz: bl, ry });
    for (const side of [-1, 1]) {
      const ox = Math.cos(ry) * side * bw / 2, oz = -Math.sin(ry) * side * bw / 2;
      rails.push({ x: best.p.x + ox, y: 0.85, z: best.p.z + oz, sx: 1, sy: 1, sz: bl, ry });
      for (const k of [-0.5, -0.17, 0.17, 0.5]) posts.push({ x: best.p.x + ox + Math.sin(ry) * bl * k, y: 0.5, z: best.p.z + oz + Math.cos(ry) * bl * k, ry });
    }
  }
  instanced(new THREE.BoxGeometry(1, 0.18, 1), wood, bridges, { cast: false });
  instanced(new THREE.BoxGeometry(0.14, 0.12, 1), wood, rails, { cast: true });
  instanced(new THREE.BoxGeometry(0.18, 1, 0.18), wood, posts, { cast: true });

  // ---------- quảng trường đá quanh nhà chính + bệ hồi sinh, đất nhiễm tím quanh cổng quái ----------
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({
    map: pixelTex(256, 256, (u, v) => {
      const x = (u - 0.5) * 2, y = (v - 0.5) * 2, d = Math.hypot(x, y), a = Math.atan2(y, x);
      const ring = Math.floor(d * 9), seg = Math.floor(((a / Math.PI + 1) * (8 + ring * 5)));
      const ex = Math.abs((d * 9) % 1 - 0.5) > 0.44 || Math.abs((((a / Math.PI + 1) * (8 + ring * 5)) % 1) - 0.5) > 0.45;
      const l = ex ? 0.5 : 0.85 + (((seg * 31 + ring * 17) % 7) / 7) * 0.25;
      return [128 * l, 132 * l, 140 * l, THREE.MathUtils.clamp((1 - d) / 0.12, 0, 1) * 235];
    }),
    transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.022, (NEXUS.z + BASE.spawn.z) / 2);
  plaza.scale.set(1, 1.25, 1);
  plaza.renderOrder = 1; plaza.receiveShadow = true;
  mapGroup.add(plaza);
  const blight = new THREE.MeshBasicMaterial({
    map: pixelTex(128, 128, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2, k = dn(u * 6, v * 6); return [40, 14, 60, THREE.MathUtils.clamp(1 - d + (k - 0.5) * 0.5, 0, 1) * 200]; }),
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  });
  for (const L of LANES) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), blight);
    m.rotation.x = -Math.PI / 2;
    m.position.set(L.spawn[0], 0.018, L.spawn[1] - 2);
    mapGroup.add(m);
  }

  // ---------- vật cản trong vùng chơi: cây (thông / tán tròn), tảng đá, cột đổ nát ----------
  const free = (x, z, rad, gap) => !laneBlocked(x, z, rad) && !inRiver(x, z, rad + 1.5) && Math.abs(x) < B.hw - rad - 2 && Math.abs(z) < B.hl - rad - 2
    && !(z > NEXUS.z - 18 && Math.abs(x) < 24) && pillars.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + rad + gap);
  const addObstacle = (x, z, rad, h) => {
    const hit = new THREE.Mesh(structHitGeo, hitMatInv);
    hit.scale.set(rad, h, rad);
    hit.position.set(x, h / 2, z);
    mapGroup.add(hit);
    pillars.push({ x, z, r: rad, h, mesh: hit });
    pillarMeshes.push(hit);
  };
  addStructPillars(); // trụ + nhà chính cũng là vật cản (chặn đường đi, đạn, camera)
  // cây trong vùng chơi (đổ bóng) / ngoài biên (không đổ bóng — bóng chỉ thấy quanh người chơi)
  const TR = { in: { trunks: [], pineLo: [], pineHi: [], leafy: [] }, out: { trunks: [], pineLo: [], pineHi: [], leafy: [] } };
  const tree = (x, z, s, collide) => {
    const T = TR[collide ? 'in' : 'out'];
    const pine = r() < 0.6, c = pine ? [0x2f5a32, 0x3a6a36, 0x28502e][(r() * 3) | 0] : [0x4f7a34, 0x6a8a3a, 0x8a7a34, 0x9a5a2a][(r() * 4) | 0];
    T.trunks.push({ x, z, s, ry: r() * 6, c: 0x5a4030 });
    if (pine) { T.pineLo.push({ x, y: 2.2 * s, z, s, ry: r() * 6, c }); T.pineHi.push({ x, y: 3.9 * s, z, s, ry: r() * 6, c }); }
    else T.leafy.push({ x, y: 3.2 * s, z, sx: s * (1 + r() * 0.3), sy: s * (0.85 + r() * 0.3), sz: s * (1 + r() * 0.3), ry: r() * 6, c });
    if (collide) addObstacle(x, z, 0.75 * s, 6 * s);
  };
  const place = (n, rad0, rad1, gap, fn) => {
    for (let i = 0; i < n; i++) for (let tries = 0; tries < 60; tries++) {
      const rad = rad0 + r() * (rad1 - rad0), x = (r() * 2 - 1) * (B.hw - 3), z = (r() * 2 - 1) * (B.hl - 3);
      if (free(x, z, rad, gap)) { fn(x, z, rad); break; }
    }
  };
  place(M.trees.n, 0.8, 1.1, M.trees.gap, (x, z, rad) => tree(x, z, rad / 0.75 * 0.85, true));
  const boulders = [];
  place(M.boulders.n, 1.1, 1.7, 4, (x, z, rad) => {
    boulders.push({ x, y: rad * 0.35, z, sx: rad * 1.1, sy: rad * 0.9, sz: rad, ry: r() * 6, rx: r() * 0.4, c: [0x7a746a, 0x6a665e, 0x8a8274][(r() * 3) | 0] });
    addObstacle(x, z, rad, rad * 1.3);
  });
  const cols = [], caps = [], rubble = [];
  place(M.ruins.n, 0.6, 0.75, 6, (x, z, rad) => {
    const h = 1.6 + r() * 3.2;
    cols.push({ x, y: h / 2, z, sx: rad, sy: h, sz: rad, ry: r() * 6, rz: (r() - 0.5) * 0.08, c: 0xb8ae9a });
    if (h > 3.4) caps.push({ x, y: h + 0.15, z, sx: rad * 2.6, sy: 0.35, sz: rad * 2.6, ry: r() * 6, c: 0xa89e8a });
    for (let k = 0; k < 3; k++) rubble.push({ x: x + (r() - 0.5) * 3.5, y: 0.15, z: z + (r() - 0.5) * 3.5, s: 0.25 + r() * 0.3, ry: r() * 6, rx: r(), c: 0xa89e8a });
    addObstacle(x, z, rad, h);
  });
  // ---------- ngoài vùng chơi: vách đá (2 lớp) + rừng nhiều hàng + núi xa — tạo chiều sâu ----------
  const cliffs = [];
  const ring = (off, step, fn) => {
    const W2 = B.hw + off, L2 = B.hl + off;
    for (let x = -W2; x <= W2; x += step) { fn(x, -L2, 0); fn(x, L2, 0); }
    for (let z = -L2 + step; z < L2; z += step) { fn(-W2, z, 1); fn(W2, z, 1); }
  };
  ring(3, 2.8, (x, z) => { const s = 1.6 + r() * 1.4; cliffs.push({ x: x + (r() - 0.5) * 1.5, y: s * 0.5, z: z + (r() - 0.5) * 1.5, sx: s, sy: s * (1 + r() * 0.8), sz: s, ry: r() * 6, rx: (r() - 0.5) * 0.3, c: [0x6e665c, 0x7a7064, 0x5e584f][(r() * 3) | 0] }); });
  const nInner = cliffs.length;
  ring(8, 4, (x, z) => { const s = 2.6 + r() * 2; cliffs.push({ x: x + (r() - 0.5) * 3, y: s * 1.2, z: z + (r() - 0.5) * 3, sx: s, sy: s * (2.2 + r() * 1.8), sz: s * 1.1, ry: r() * 6, rx: (r() - 0.5) * 0.2, c: [0x6a6158, 0x5c554d, 0x786d60][(r() * 3) | 0] }); });
  instanced(new THREE.DodecahedronGeometry(1, 0), stoneMat, cliffs.slice(0, nInner), { cast: true });   // lớp sát biên: đổ bóng
  instanced(new THREE.DodecahedronGeometry(1, 0), stoneMat, cliffs.slice(nInner), { recv: false }); // lớp ngoài
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, k = 1 + r() * 0.7;
    const x = Math.cos(a) * (B.hw + 13) * k * 1.15, z = Math.sin(a) * (B.hl + 13) * k * 1.05;
    if (Math.abs(x) < B.hw + 12 && Math.abs(z) < B.hl + 12) continue;
    tree(x, z, 1 + r() * 0.9, false);
  }
  const mtn = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + r() * 0.2, d = 125 + r() * 45, h = 35 + r() * 45;
    mtn.push({ x: Math.cos(a) * d * 1.0, y: h / 2 - 2, z: Math.sin(a) * d * 1.15, sx: 28 + r() * 22, sy: h, sz: 28 + r() * 22, ry: r() * 6, c: [0x4a4a5e, 0x55506a, 0x3f4458][(r() * 3) | 0] });
  }
  instanced(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), mtn, { recv: false });
  // tạo mesh cây / đá / cột sau khi đã rải xong (trong + ngoài vùng chơi chung 1 lần vẽ)
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 2.6, 6).translate(0, 1.3, 0), lo = new THREE.ConeGeometry(1.9, 3.2, 7), hi = new THREE.ConeGeometry(1.35, 2.6, 7), ball = new THREE.IcosahedronGeometry(1.7, 0);
  for (const [k, T] of Object.entries(TR)) {
    const o = k === 'in' ? { cast: true } : { recv: false };
    instanced(trunkGeo, postMat, T.trunks, o);
    instanced(lo, leafMat, T.pineLo, o);
    instanced(hi, leafMat, T.pineHi, o);
    instanced(ball, leafMat, T.leafy, o);
  }
  instanced(new THREE.DodecahedronGeometry(1, 0), stoneMat, [...boulders, ...rubble], { cast: true });
  instanced(new THREE.CylinderGeometry(1, 1.1, 1, 8), stoneMat, cols, { cast: true });
  instanced(new THREE.BoxGeometry(1, 1, 1), stoneMat, caps, { cast: true });
  // ---------- cỏ bụi + hoa (không va chạm, không đổ bóng) ----------
  const tufts = [], flowers = [];
  for (let i = 0; i < 1400; i++) {
    const x = (r() * 2 - 1) * (B.hw + 2), z = (r() * 2 - 1) * (B.hl + 2);
    if (inRiver(x, z, 0.8) || LANES.some((L) => L.path.some((p, k) => k && segDist(x, z, L.path[k - 1], p) < M.lane.w / 2 + 0.3))) continue;
    if (Math.hypot(x, (z - (NEXUS.z + BASE.spawn.z) / 2) / 1.25) < 16) continue;
    const s = 0.5 + r() * 0.7;
    if (r() < 0.14) flowers.push({ x, y: 0.28 * s, z, s: 0.11 * s, c: [0xff7aa8, 0xffe06a, 0xf4f0ff, 0xb08aff][(r() * 4) | 0] });
    else tufts.push({ x, y: 0.25 * s, z, s, sy: s * (0.8 + r() * 0.8), ry: r() * 6, rz: (r() - 0.5) * 0.4, c: [0x4f7a30, 0x6a8a38, 0x3f6a2e, 0x8a8a40][(r() * 4) | 0] });
  }
  instanced(new THREE.ConeGeometry(0.16, 0.6, 4), leafMat, tufts, { recv: false });
  instanced(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x332222, roughness: 0.6 }), flowers, { recv: false });

  buildMapExtras(M, lampGlow, water);
  buildBaseDecor();
}
// chi tiết riêng từng map (giếng hồi máu, đom đóm). Không thêm đèn: đổi số đèn = compile lại mọi shader
const MAPFX = { pool: null, flies: null, t: 0 };
function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
function buildMapExtras(M, lampGlow = [], water = null) {
  MAPFX.flies?.pts.material.map?.dispose();
  MAPFX.pool = MAPFX.flies = MAPFX.lamps = null;
  MAPFX.water = water;
  if (lampGlow.length) { // quầng sáng đèn đá (1 lần vẽ cho mọi đèn)
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lampGlow, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffa850, size: 2.6, map: softDot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
    mapGroup.add(pts);
    MAPFX.lamps = pts;
  }
  if (M.pool) {
    const P0 = M.pool, add = { color: P0.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
    const disc = new THREE.Mesh(new THREE.CircleGeometry(P0.r, 48), new THREE.MeshBasicMaterial({ ...add, opacity: 0.16 }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(P0.r - 0.18, P0.r, 64), new THREE.MeshBasicMaterial({ ...add, opacity: 0.7 }));
    const inner = new THREE.Mesh(new THREE.RingGeometry(P0.r * 0.45, P0.r * 0.5, 48), new THREE.MeshBasicMaterial({ ...add, opacity: 0.35 }));
    for (const m of [disc, rim, inner]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 1; mapGroup.add(m); }
    disc.position.y = 0.03; rim.position.y = 0.04; inner.position.y = 0.045;
    // đá viền giếng
    const st = new THREE.MeshStandardMaterial({ color: 0x5a7486, roughness: 0.8, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, s = 0.35 + (i % 3) * 0.08;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), st);
      m.position.set(Math.cos(a) * (P0.r + 0.35), s * 0.35, Math.sin(a) * (P0.r + 0.35));
      m.rotation.set(i, i * 2, i * 3);
      mapGroup.add(m);
    }
    MAPFX.pool = { def: P0, disc, rim, inner };
  }
  if (M.flies) {
    const F = M.flies, n = F.n, r = rng(F.n * 7 + 3), pos = new Float32Array(n * 3), base = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      if (M.bounds) { base.set([(r() * 2 - 1) * M.bounds.hw, 0.6 + r() * 2.6, (r() * 2 - 1) * M.bounds.hl, r() * 10], i * 4); continue; }
      const a = r() * Math.PI * 2, d = F.dist[0] + r() * (F.dist[1] - F.dist[0]);
      base.set([Math.cos(a) * d, 0.6 + r() * 2.6, Math.sin(a) * d, r() * 10], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: F.color, size: 0.22, map: softDot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false;
    mapGroup.add(pts);
    MAPFX.flies = { pts, base, n };
  }
}
// mỗi frame: đom đóm bay lượn, giếng nhấp nháy, hồi máu cho tướng của mình khi đứng trong giếng
function updateMapFx(dt) {
  const t = (MAPFX.t += dt);
  skyDome.position.copy(camera.position);
  if (MAPFX.water) MAPFX.water.material.map.offset.y -= dt * 0.06; // nước chảy
  if (MAPFX.lamps) MAPFX.lamps.material.opacity = 0.7 + Math.sin(t * 3.1) * 0.06 + Math.sin(t * 7.3) * 0.04;
  const F = MAPFX.flies;
  if (F) {
    const p = F.pts.geometry.attributes.position.array, b = F.base;
    for (let i = 0; i < F.n; i++) {
      const o = b[i * 4 + 3], k = t * 0.35 + o;
      p[i * 3] = b[i * 4] + Math.sin(k) * 1.6 + Math.sin(k * 2.3) * 0.4;
      p[i * 3 + 1] = b[i * 4 + 1] + Math.sin(k * 1.7) * 0.5;
      p[i * 3 + 2] = b[i * 4 + 2] + Math.cos(k * 0.9) * 1.6;
    }
    F.pts.geometry.attributes.position.needsUpdate = true;
    F.pts.material.opacity = 0.75 + Math.sin(t * 2.1) * 0.25;
  }
  const W0 = MAPFX.pool;
  if (W0) {
    const D = W0.def, inside = CHAMP && P.state !== 'dead' && Math.hypot(P.pos.x, P.pos.z) < D.r;
    const calm = inside && gameTime - (P.lastHurt ?? -99) > D.calm;
    W0.rim.material.opacity = 0.55 + Math.sin(t * 2) * 0.15 + (calm ? 0.2 : 0);
    W0.inner.rotation.z += dt * 0.3;
    W0.inner.material.opacity = 0.25 + Math.sin(t * 1.3) * 0.1;
    W0.disc.material.opacity = calm ? 0.24 : 0.14;
    if (calm && P.hp < CFG.player.hp) healP(CFG.player.hp * D.heal * dt);
  }
}
// =====================================================================
//  CĂN CỨ — bố cục chung mọi map (+z = phía nhà mình, -z = phía quái):
//    3 trụ địch + 3 cổng quái ở đầu map, quái đi theo 3 đường LANES xuống
//    2 trụ đồng minh (cuối đường trái / phải), nhà chính, bệ hồi sinh (hồi máu nhanh) ở đáy map.
//  Phần hành vi (máu, bắn, thua) nằm ở mục "CĂN CỨ — hành vi" sau phần Đợt quái.
// =====================================================================
const BASE = { spawn: new THREE.Vector3(0, 0, 57), fountainR: 5, fountainHeal: 0.12 }; // hồi 12% máu/giây trên bệ
const STRUCTS = [
  { kind: 'nexus', team: 'ally', x: 0, z: 42 },
  { kind: 'turret', team: 'ally', x: -15, z: 31 },
  { kind: 'turret', team: 'ally', x: 15, z: 31 },
  { kind: 'turret', team: 'enemy', x: -30, z: -63 },
  { kind: 'turret', team: 'enemy', x: 0, z: -67 },
  { kind: 'turret', team: 'enemy', x: 30, z: -63 },
].map((d, i) => ({
  ...d, i, r: d.kind === 'nexus' ? 4 : 1.6, h: d.kind === 'nexus' ? 6 : 7.5,
  hp: 0, maxHp: 0, alive: true, atkT: 1.5, tgt: null, rebuild: 0, hurtT: -99, sink: 0,
  root: null, model: null, mixer: null, acts: null, hit: null, bar: null, fg: null,
}));
const NEXUS = STRUCTS[0];
// ctrl = điểm điều khiển (điểm đầu = cổng quái ngay trước trụ địch); đường cong Catmull-Rom qua các điểm này
// được lấy mẫu mỗi ~5m thành pts (quái đi lần lượt). goal = công trình đánh cuối đường (vỡ thì tới nhà chính).
// Đường trái / phải men theo mép map, đường giữa lượn chữ S qua sông -> dài ~2 lần bản cũ.
const LANES = [
  { ctrl: [[-29, -56], [-38, -42], [-40, -22], [-31, -7], [-36, 10], [-30, 23], [-22, 28]], goal: 1 },
  { ctrl: [[0, -59], [-8, -45], [7, -30], [-7, -14], [6, 4], [-4, 20], [0, 31]], goal: 0 },
  { ctrl: [[29, -56], [39, -40], [33, -21], [40, -5], [32, 12], [29, 23], [22, 28]], goal: 2 },
];
for (const L of LANES) {
  const g = STRUCTS[L.goal];
  L.curve = new THREE.CatmullRomCurve3([...L.ctrl, [g.x, g.z]].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const sp = L.curve.getSpacedPoints(Math.max(4, Math.round(L.curve.getLength() / 5))).map((v) => [+v.x.toFixed(2), +v.z.toFixed(2)]);
  L.spawn = sp[0];
  L.pts = sp.slice(1, -1).filter((p) => Math.hypot(p[0] - g.x, p[1] - g.z) > g.r + 3);
  L.path = [L.spawn, ...L.pts, [g.x, g.z]];
}
const LOSE = { on: false, t: 0, frozen: false }; // nhà chính bể
function segDist(x, z, a, b) {
  const vx = b[0] - a[0], vz = b[1] - a[1], k = THREE.MathUtils.clamp(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1), 0, 1);
  return Math.hypot(x - a[0] - vx * k, z - a[1] - vz * k);
}
// vị trí (x, z, bán kính rad) chắn đường quái / đè lên công trình / bệ hồi sinh -> không đặt cột ở đó
function laneBlocked(x, z, rad) {
  for (const L of LANES) for (let i = 0; i + 1 < L.path.length; i++) if (segDist(x, z, L.path[i], L.path[i + 1]) < rad + 3.5) return true;
  for (const s of STRUCTS) if (Math.hypot(x - s.x, z - s.z) < s.r + rad + 4) return true;
  return Math.hypot(x - BASE.spawn.x, z - BASE.spawn.z) < BASE.fountainR + rad + 3 || Math.hypot(x - NEXUS.x, z - (NEXUS.z + BASE.spawn.z) / 2) < 8;
}
const structHitGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
function addStructPillars() {
  for (const s of STRUCTS) {
    if (!s.hit) { // hitbox vô hình: tia ngắm + đạn trúng trụ
      s.hit = new THREE.Mesh(structHitGeo, new THREE.MeshBasicMaterial({ visible: false }));
      s.hit.scale.set(s.r, s.h, s.r);
      s.hit.position.set(s.x, s.h / 2, s.z);
      s.hit.userData.struct = s;
      scene.add(s.hit);
    }
    if (s.alive) { pillars.push({ x: s.x, z: s.z, r: s.r, h: s.h, mesh: s.hit, st: s }); pillarMeshes.push(s.hit); }
  }
}
function structCollide(s, on) {
  const i = pillars.findIndex((p) => p.st === s);
  if (!on && i >= 0) { pillars.splice(i, 1); pillarMeshes.splice(pillarMeshes.indexOf(s.hit), 1); }
  if (on && i < 0) { pillars.push({ x: s.x, z: s.z, r: s.r, h: s.h, mesh: s.hit, st: s }); pillarMeshes.push(s.hit); }
}
// vẽ đường quái (dải tối mờ), cổng quái (vòng tím), bệ hồi sinh (vòng xanh) — vào mapGroup để tự dọn khi đổi map
const BASEFX = { portals: [], fountain: null };
function buildBaseDecor() {
  BASEFX.portals = [];
  const add = (color, op) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (const L of LANES) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.5, 48), add(0xb04aff, 0.8));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), add(0x7a2aff, 0.22));
    for (const m of [ring, disc]) { m.rotation.x = -Math.PI / 2; m.position.set(L.spawn[0], 0.05, L.spawn[1]); m.renderOrder = 1; mapGroup.add(m); }
    BASEFX.portals.push({ ring, disc, x: L.spawn[0], z: L.spawn[1] });
  }
  const fr = new THREE.Mesh(new THREE.RingGeometry(BASE.fountainR - 0.25, BASE.fountainR, 64), add(0x59b3ff, 0.7));
  const fd = new THREE.Mesh(new THREE.CircleGeometry(BASE.fountainR, 48), add(0x2a7aff, 0.12));
  for (const m of [fr, fd]) { m.rotation.x = -Math.PI / 2; m.position.set(BASE.spawn.x, 0.05, BASE.spawn.z); m.renderOrder = 1; mapGroup.add(m); }
  BASEFX.fountain = { ring: fr, disc: fd };
}
buildMap(Object.keys(MAPS)[0]); // chỉ còn 1 map

function pushOut(pos, rad) {
  for (const p of pillars) {
    const dx = pos.x - p.x, dz = pos.z - p.z;
    const d = Math.hypot(dx, dz), min = p.r + rad;
    if (d < min && d > 1e-4) { pos.x = p.x + (dx / d) * min; pos.z = p.z + (dz / d) * min; }
  }
  if (pos.z < REALM_Z) return realmClamp(pos, rad); // Long Giới: sảnh + hành lang + đấu trường
  if (pos.z > ABY_Z) return abyClamp(pos, rad);     // Lòng Hư Không: đảo trôi + cầu
  if (pos.z > VOID_Z) return voidClamp(pos, rad);   // Hư Không: sân chữ nhật
  const B = MAP.bounds; // vùng chơi hình chữ nhật
  pos.x = THREE.MathUtils.clamp(pos.x, -B.hw + rad, B.hw - rad);
  pos.z = THREE.MathUtils.clamp(pos.z, -B.hl + rad, B.hl - rad);
}

// =====================================================================
//  Tiện ích: timers, FX, số sát thương
// =====================================================================
let gameTime = 0;
// FX.rec: đang chạy code tướng của mình (hiệu ứng được ghi gửi cho người khác — xem phần CHƠI CHUNG giai đoạn 3)
// FX.depth: đang ở trong 1 hàm hiệu ứng (chỉ ghi lời gọi ngoài cùng) · FX.replay: đang phát lại hiệu ứng người khác
const FX = { rec: false, depth: 0, replay: false };
const timers = [];
const after = (t, fn) => timers.push({ t, fn, rec: FX.rec }); // hẹn giờ giữ ngữ cảnh ghi lúc tạo

const SPHERE = new THREE.SphereGeometry(1, 14, 10);
const RING = new THREE.RingGeometry(0.85, 1, 40);
const fxList = [];
function addFx(obj, T, upd) { scene.add(obj); fxList.push({ obj, t: 0, T, upd }); }

// =====================================================================
//  VFX — texture mềm vẽ bằng canvas, hệ hạt (particle pool), glow, sóng xung kích,
//  vệt chém quét, dải sáng (sét / vệt lướt), vết trên đất, đèn chớp, bloom.
//  Hàm gọi chung: boom · sparks · flash · glow · emit · shockwave · decal · pillar · ribbon · zap · slashFx
// =====================================================================
const ADD = THREE.AdditiveBlending;
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return new THREE.CanvasTexture(c);
}
const radial = (g, cx, cy, r, stops) => {
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [k, c] of stops) gr.addColorStop(k, c);
  return gr;
};
const TEX = {
  // chấm sáng mềm
  glow: canvasTex(64, 64, (g) => { g.fillStyle = radial(g, 32, 32, 32, [[0, '#fff'], [0.18, 'rgba(255,255,255,.85)'], [0.45, 'rgba(255,255,255,.28)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 64, 64); }),
  // sao 4 cánh (tia lửa)
  star: canvasTex(64, 64, (g) => {
    g.fillStyle = radial(g, 32, 32, 20, [[0, '#fff'], [0.3, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(0, 0, 64, 64);
    for (const [w, h] of [[64, 3], [3, 64]]) {
      const gr = w > h ? g.createLinearGradient(0, 0, 64, 0) : g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(32 - w / 2, 32 - h / 2, w, h);
    }
  }),
  // khói: nhiều đốm mềm chồng lên nhau
  smoke: canvasTex(64, 64, (g) => {
    const r = rng(7);
    for (let i = 0; i < 14; i++) {
      const x = 18 + r() * 28, y = 18 + r() * 28, s = 8 + r() * 14;
      g.fillStyle = radial(g, x, y, s, [[0, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);
      g.fillRect(0, 0, 64, 64);
    }
  }),
  // vòng sóng xung kích (mép ngoài sáng, trong mờ dần)
  ring: canvasTex(128, 128, (g) => {
    g.fillStyle = radial(g, 64, 64, 64, [[0, 'rgba(255,255,255,0)'], [0.55, 'rgba(255,255,255,.05)'], [0.82, 'rgba(255,255,255,.55)'], [0.92, '#fff'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(0, 0, 128, 128);
  }),
  // vết cháy xém trên đất
  scorch: canvasTex(128, 128, (g) => {
    const r = rng(3);
    g.fillStyle = radial(g, 64, 64, 64, [[0, 'rgba(0,0,0,.75)'], [0.5, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(0,0,0,.5)';
    for (let i = 0; i < 9; i++) {
      let x = 64, y = 64, a = r() * 6.28;
      g.lineWidth = 2 + r() * 2;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 6; j++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); }
      g.stroke();
    }
  }),
  // vết nứt đất (dùng cả bản tối + bản phát sáng)
  crack: canvasTex(256, 256, (g) => {
    const r = rng(19);
    g.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      let x = 128, y = 128, a = (i / 11) * 6.28 + r() * 0.4, w = 7;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 9; j++) {
        a += (r() - 0.5) * 0.8; x += Math.cos(a) * 13; y += Math.sin(a) * 13; w *= 0.84;
        g.lineWidth = w; g.strokeStyle = `rgba(255,255,255,${0.95 - j * 0.08})`; g.lineTo(x, y); g.stroke(); g.beginPath(); g.moveTo(x, y);
      }
    }
    g.fillStyle = radial(g, 128, 128, 40, [[0, '#fff'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(0, 0, 256, 256);
  }),
  // vòng ma pháp dưới chân (rune)
  rune: canvasTex(256, 256, (g) => {
    g.strokeStyle = '#fff'; g.fillStyle = '#fff';
    const c = 128;
    for (const [r, w] of [[122, 4], [108, 2], [70, 3]]) { g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, 6.29); g.stroke(); }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.28;
      g.save(); g.translate(c + Math.cos(a) * 115, c + Math.sin(a) * 115); g.rotate(a);
      g.fillRect(-1.5, -5 - (i % 3 ? 0 : 3), 3, 10 + (i % 3 ? 0 : 6)); g.restore();
    }
    g.lineWidth = 2.5;
    g.beginPath();
    for (let i = 0; i <= 6; i++) { const a = (i * 2 * 6.28) / 6 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * 104, c + Math.sin(a) * 104); }
    g.stroke();
    g.beginPath();
    for (let i = 0; i <= 6; i++) { const a = (i * 6.28) / 6; g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * 70, c + Math.sin(a) * 70); }
    g.stroke();
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = radial(g, c, c, 60, [[0, 'rgba(0,0,0,.9)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(0, 0, 256, 256);
  }),
  // dải sáng: sáng giữa, mờ 2 mép (theo v)
  beam: canvasTex(8, 64, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(0.65, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 8, 64);
  }),
  // cột sáng: mờ dần lên trên
  pillar: canvasTex(64, 128, (g) => {
    const gr = g.createLinearGradient(0, 128, 0, 0);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    const r = rng(5);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.4})`; g.fillRect(r() * 64, 0, 2 + r() * 6, 128); }
  }),
};
TEX.pillar.wrapS = THREE.RepeatWrapping;
const PLANE = new THREE.PlaneGeometry(2, 2);

// ---------- hệ hạt: mỗi pool = 1 THREE.Points, cập nhật bằng CPU ----------
const PFX_U = { uScale: { value: 600 }, uMaxPx: { value: 160 } };
const PFX_VS = `
attribute float size; attribute float alpha; attribute vec3 pcolor; attribute float rot;
uniform float uScale; uniform float uMaxPx;
varying float vA; varying vec3 vC; varying float vR;
void main() {
  vA = alpha; vC = pcolor; vR = rot;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(size * uScale / max(0.1, -mv.z), uMaxPx); // giới hạn hạt sát camera (vẽ chồng tốn GPU)
  gl_Position = projectionMatrix * mv;
}`;
const PFX_FS = `
uniform sampler2D map;
varying float vA; varying vec3 vC; varying float vR;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vR), s = sin(vR);
  p = mat2(c, -s, s, c) * p + 0.5;
  vec4 t = texture2D(map, p);
  gl_FragColor = vec4(vC * t.rgb, t.a * vA);
}`;
class Particles {
  constructor(max, map, blending, fadeIn, order) {
    this.max = max; this.n = 0; this.fadeIn = fadeIn;
    const f = (k) => new Float32Array(max * k);
    Object.assign(this, { p: f(3), c: f(3), s: f(1), a: f(1), r: f(1), v: f(3), life: f(1), T: f(1), s0: f(1), s1: f(1), a0: f(1), gr: f(1), dr: f(1), sp: f(1) });
    const g = new THREE.BufferGeometry();
    for (const [name, arr, k] of [['position', this.p, 3], ['pcolor', this.c, 3], ['size', this.s, 1], ['alpha', this.a, 1], ['rot', this.r, 1]])
      g.setAttribute(name, new THREE.BufferAttribute(arr, k).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.g = g;
    const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: map }, ...PFX_U }, vertexShader: PFX_VS, fragmentShader: PFX_FS, transparent: true, depthWrite: false, blending });
    this.pts = new THREE.Points(g, mat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = order;
    scene.add(this.pts);
  }
  spawn(x, y, z, vx, vy, vz, T, s0, s1, r, g, b, a0, gr, dr, sp) {
    let i = this.n;
    if (i >= this.max) i = (Math.random() * this.max) | 0; // đầy thì ghi đè ngẫu nhiên
    else this.n++;
    const i3 = i * 3;
    this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z;
    this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.c[i3] = r; this.c[i3 + 1] = g; this.c[i3 + 2] = b;
    this.life[i] = 0; this.T[i] = T; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0; this.gr[i] = gr; this.dr[i] = dr; this.sp[i] = sp;
    this.r[i] = Math.random() * 6.28; this.s[i] = s0; this.a[i] = 0;
  }
  copy(d, s) {
    for (const k of ['p', 'v', 'c']) for (let j = 0; j < 3; j++) this[k][d * 3 + j] = this[k][s * 3 + j];
    for (const k of ['life', 'T', 's0', 's1', 'a0', 'gr', 'dr', 'sp', 'r', 's', 'a']) this[k][d] = this[k][s];
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if ((this.life[i] += dt) >= this.T[i]) { this.copy(i, --this.n); i--; continue; }
      const k = this.life[i] / this.T[i], i3 = i * 3, damp = Math.exp(-this.dr[i] * dt);
      this.v[i3] *= damp; this.v[i3 + 1] = this.v[i3 + 1] * damp - this.gr[i] * dt; this.v[i3 + 2] *= damp;
      this.p[i3] += this.v[i3] * dt; this.p[i3 + 1] += this.v[i3 + 1] * dt; this.p[i3 + 2] += this.v[i3 + 2] * dt;
      if (this.p[i3 + 1] < 0.03) { this.p[i3 + 1] = 0.03; this.v[i3 + 1] *= -0.3; }
      this.s[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      this.a[i] = this.a0[i] * (1 - k) * (this.fadeIn ? Math.min(1, k * 6) : 1);
      this.r[i] += this.sp[i] * dt;
    }
    for (const k of ['position', 'pcolor', 'size', 'alpha', 'rot']) this.g.attributes[k].needsUpdate = true;
    this.g.setDrawRange(0, this.n);
  }
}
const PFX = {
  glow: new Particles(2500, TEX.glow, ADD, false, 3),  // hạt phát sáng (lửa, phép)
  star: new Particles(1200, TEX.star, ADD, false, 4),  // tia lửa lấp lánh
  smoke: new Particles(500, TEX.smoke, THREE.NormalBlending, true, 2), // khói / bụi (to, vẽ chồng -> ít hơn)
};
// phát hạt. o: n, color, color2 (màu ngẫu nhiên giữa 2 màu), speed, up (cộng vận tốc lên), dir + cone (phun theo hướng),
//   flat (chỉ toả ngang), spread (bán kính vị trí ngẫu nhiên), life [min, max], size, sizeEnd, grav, drag, alpha, spin, type
const _ec = new THREE.Color(), _ec2 = new THREE.Color(), _ev = new THREE.Vector3();
function emit(pos, o = {}) {
  const pool = PFX[o.type || 'glow'];
  const n = Math.round(o.n ?? 6);
  _ec.set(o.color ?? 0xffffff);
  if (o.color2 != null) _ec2.set(o.color2); else _ec2.copy(_ec);
  const sp = o.speed ?? 5, life = o.life ?? [0.3, 0.6], size = o.size ?? 0.25, spread = o.spread ?? 0;
  // LOD: pool đầy quá nửa thì bỏ bớt hạt mới (đông quái + nhiều lõi vẫn giữ FPS), smoke bớt mạnh hơn
  const load = pool.n / pool.max, thin = o.type === 'smoke' ? 0.3 : 0.5;
  for (let i = 0; i < n; i++) {
    if (load > thin && Math.random() < (load - thin) / (1 - thin)) continue;
    if (o.dir) {
      _ev.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2 * (o.cone ?? 0.4)).add(o.dir).normalize();
    } else {
      _ev.set(Math.random() * 2 - 1, o.flat ? 0 : Math.random() * 2 - 1, Math.random() * 2 - 1);
      if (_ev.lengthSq() < 1e-4) _ev.set(1, 0, 0);
      _ev.normalize();
    }
    const v = sp * (0.35 + Math.random() * 0.65);
    const t = Math.random(), T = life[0] + Math.random() * (life[1] - life[0]);
    const ox = spread ? (Math.random() * 2 - 1) * spread : 0, oz = spread ? (Math.random() * 2 - 1) * spread : 0, oy = spread && !o.flat ? (Math.random() * 2 - 1) * spread * 0.5 : 0;
    pool.spawn(pos.x + ox, pos.y + oy, pos.z + oz, _ev.x * v, _ev.y * v + (o.up ?? 0) * (0.6 + Math.random() * 0.4), _ev.z * v, T,
      size * (0.7 + Math.random() * 0.6), (o.sizeEnd ?? size * 0.2) * (0.7 + Math.random() * 0.6),
      _ec.r + (_ec2.r - _ec.r) * t, _ec.g + (_ec2.g - _ec.g) * t, _ec.b + (_ec2.b - _ec.b) * t,
      o.alpha ?? 1, o.grav ?? 0, o.drag ?? 1.5, o.spin ?? 0);
  }
}

// ---------- đèn chớp (pool cố định: đổi số đèn trong scene sẽ phải compile lại shader) ----------
const FXL = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffffff, 0, 10, 2); scene.add(l); return { l, t: 1, T: 1, I: 0 }; });
function lightFlash(pos, color, I = 30, dist = 8, T = 0.3) {
  const s = FXL.reduce((a, b) => (a.T - a.t < b.T - b.t ? a : b));
  s.l.position.copy(pos); s.l.color.set(color); s.l.distance = dist;
  s.t = 0; s.T = T; s.I = I;
}

// sprite phát sáng ngắn (chấm sáng, nở ra rồi tắt)
function glow(pos, color, size, T = 0.15, o = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: o.map || TEX.glow, color, blending: ADD, transparent: true, depthWrite: false, depthTest: o.depthTest ?? true, opacity: o.opacity ?? 1 }));
  s.position.copy(pos);
  s.renderOrder = 5;
  const op = o.opacity ?? 1, grow = o.grow ?? 0.6, rot = Math.random() * 6.28;
  s.material.rotation = rot;
  addFx(s, T, (k) => { s.scale.setScalar(size * (1 + grow * k)); s.material.opacity = op * (1 - k) * (1 - k); if (o.follow) s.position.copy(o.follow()); });
  return s;
}
// vòng sóng xung kích nằm trên đất (hoặc dựng đứng nếu o.up)
function shockwave(pos, radius, color, T = 0.45, o = {}) {
  const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: o.map || TEX.ring, color, transparent: true, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(pos.x, o.y ?? 0.06, pos.z);
  if (o.upright) { m.position.y = pos.y; m.lookAt(camera.position.x, pos.y, camera.position.z); } else m.rotation.x = -Math.PI / 2;
  if (o.spin) m.rotation.z = Math.random() * 6.28;
  m.renderOrder = 3;
  const from = o.from ?? 0.15, op = o.opacity ?? 1;
  addFx(m, T, (k, dt) => {
    const e = 1 - (1 - k) ** 3; // nở nhanh rồi chậm dần
    m.scale.setScalar(radius * (from + (1 - from) * e));
    m.material.opacity = op * (1 - k);
    if (o.spin) m.rotation.z += o.spin * dt;
  });
  return m;
}
// hình vẽ trên đất (vết cháy, vết nứt, vòng rune). blend: 'add' | 'normal'
function decal(pos, radius, map, color, T, o = {}) {
  const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, blending: o.add ? ADD : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = o.rot ?? Math.random() * 6.28;
  m.position.set(pos.x, o.y ?? 0.035, pos.z);
  m.scale.setScalar(radius);
  m.renderOrder = o.add ? 2 : 1;
  const op = o.opacity ?? 1, fin = o.fadeIn ?? 0.05, fout = o.fadeOut ?? 0.4;
  addFx(m, T, (k, dt) => {
    m.material.opacity = op * Math.min(1, k / fin, (1 - k) / fout);
    if (o.spin) m.rotation.z += o.spin * dt;
    if (o.follow) { const p = o.follow(); m.position.x = p.x; m.position.z = p.z; }
    if (o.grow) m.scale.setScalar(radius * (1 + o.grow * k));
  });
  return m;
}
// cột sáng thẳng đứng (lên cấp, chọn lõi, hồi sinh)
function pillar(pos, color, h = 6, r = 1, T = 0.9) {
  const tex = TEX.pillar.clone();
  tex.needsUpdate = true;
  tex.repeat.x = 2;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, h, 28, 1, true), new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
  m.userData.ownGeo = true;
  m.position.set(pos.x, h / 2, pos.z);
  addFx(m, T, (k, dt) => {
    tex.offset.x += dt * 0.6;
    m.scale.set(1 - k * 0.5, Math.min(1, k * 6), 1 - k * 0.5);
    m.position.y = (h * m.scale.y) / 2;
    m.material.opacity = 0.7 * Math.min(1, (1 - k) * 2);
    if (k >= 1) tex.dispose();
  });
}
// dải sáng nối các điểm, quay về phía camera. width: số hoặc hàm (t 0..1) -> độ rộng
function ribbonGeo(pts, width) {
  const n = pts.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
  const view = new THREE.Vector3(), side = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    d.subVectors(b, a).normalize();
    view.subVectors(camera.position, pts[i]).normalize();
    side.crossVectors(d, view);
    if (side.lengthSq() < 1e-6) side.set(0, 1, 0);
    side.normalize().multiplyScalar((typeof width === 'function' ? width(i / (n - 1)) : width) / 2);
    pos.set([pts[i].x + side.x, pts[i].y + side.y, pts[i].z + side.z, pts[i].x - side.x, pts[i].y - side.y, pts[i].z - side.z], i * 6);
    uv.set([i / (n - 1), 1, i / (n - 1), 0], i * 4);
    if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
function ribbon(pts, width, color, T = 0.3, o = {}) {
  const m = new THREE.Mesh(ribbonGeo(pts, width), new THREE.MeshBasicMaterial({ map: TEX.beam, color, transparent: true, blending: ADD, depthWrite: false, side: THREE.DoubleSide, opacity: o.opacity ?? 1 }));
  m.userData.ownGeo = true;
  m.renderOrder = 4;
  const op = o.opacity ?? 1;
  addFx(m, T, (k) => { m.material.opacity = op * (o.flicker ? 0.6 + Math.random() * 0.4 : 1) * (1 - k) ** (o.pow ?? 1.5); });
  return m;
}
// vệt lướt: dải sáng thon 2 đầu + hạt dọc đường đi
function dashTrail(a, b, color, { y = 1.1, width = 0.9, T = 0.35, n = 10 } = {}) {
  const pts = [];
  for (let i = 0; i <= 12; i++) pts.push(a.clone().lerp(b, i / 12).setY(y));
  ribbon(pts, (t) => width * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.05, color, T);
  ribbon(pts, (t) => width * 0.3 * Math.sin(Math.PI * t) + 0.02, 0xffffff, T * 0.7);
  for (let i = 0; i < n; i++) emit(pts[(Math.random() * 13) | 0], { n: 1, color, color2: 0xffffff, speed: 1.2, up: 0.8, life: [0.3, 0.6], size: 0.22 });
}
// tia sét gấp khúc (lõi trắng + viền màu) — dùng cho lõi sét, đạn bị chặn...
function zap(a, b, color = 0x9fe8ff, o = {}) {
  const segs = o.segs ?? 9, jit = o.jitter ?? a.distanceTo(b) * 0.12;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const p = a.clone().lerp(b, i / segs);
    if (i && i < segs) p.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(jit * 2 * Math.sin((Math.PI * i) / segs)));
    pts.push(p);
  }
  ribbon(pts, o.width ?? 0.35, color, o.T ?? 0.22, { flicker: true });
  ribbon(pts, (o.width ?? 0.35) * 0.3, 0xffffff, (o.T ?? 0.22) * 0.8, { flicker: true });
  // nhánh phụ
  if (o.branch !== false) for (let k = 0; k < 2; k++) {
    const s = pts[1 + ((Math.random() * (segs - 2)) | 0)], e2 = s.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).multiplyScalar(Math.min(1.5, jit * 2.5)));
    ribbon([s, s.clone().lerp(e2, 0.5).add(new THREE.Vector3(0, jit * 0.5, 0)), e2], 0.12, color, 0.15, { flicker: true });
  }
  glow(b, color, 1.2, 0.18);
  emit(b, { type: 'star', n: 5, color, color2: 0xffffff, speed: 5, life: [0.15, 0.3], size: 0.3 });
}

// ---------- 3 hiệu ứng chung (giữ tên cũ: mọi skill/lõi đều gọi) ----------
const _dark = new THREE.Color();
function boom(pos, radius, color = 0xff7a2a, o = {}) {
  const ground = pos.clone().setY(0);
  glow(pos, 0xffffff, radius * 0.8, 0.12, { grow: 0.3, opacity: 0.8 });
  glow(pos, color, radius * 2, 0.35, { grow: 0.4, opacity: 0.5 });
  // quả cầu nổ
  const m = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color, transparent: true, blending: ADD, depthWrite: false }));
  m.position.copy(pos);
  addFx(m, 0.35, (k) => { m.scale.setScalar(0.2 + radius * 0.8 * Math.sqrt(k)); m.material.opacity = 0.4 * (1 - k) ** 2; });
  // sóng xung kích trên đất (2 lớp)
  if (pos.y < 2.5) {
    shockwave(ground, radius * 1.25, color, 0.5);
    shockwave(ground, radius * 0.85, 0xffffff, 0.3, { opacity: 0.6 });
    if (o.scorch !== false) decal(ground, radius * 0.75, TEX.scorch, 0xffffff, 3, { opacity: 0.55, fadeOut: 0.5 });
  }
  // tia lửa + than hồng + khói
  emit(pos, { type: 'star', n: 6 + radius * 3, color, color2: 0xffffff, speed: 4 + radius * 3, up: radius * 1.5, grav: 12, life: [0.3, 0.6], size: 0.35, drag: 2.5 });
  emit(pos, { n: 8 + radius * 4, color, color2: 0xffffff, speed: 2 + radius * 2.5, up: radius * 0.8, grav: 3, life: [0.35, 0.8], size: 0.25 + radius * 0.08, drag: 3 });
  if (o.smoke !== false) {
    _dark.set(color).lerp(_ec.set(0x302a28), 0.7);
    emit(pos, { type: 'smoke', n: 3 + radius * 1.5, color: _dark.getHex(), speed: 1 + radius * 0.6, up: 1.2, grav: -0.8, life: [0.7, 1.3], size: radius * 0.6, sizeEnd: radius * 1.5, drag: 2.5, alpha: 0.5, spread: radius * 0.25, spin: 0.8 });
  }
  lightFlash(pos, color, 25 + radius * 12, 4 + radius * 3, 0.35);
  shake(Math.min(0.35, radius * 0.06));
}
function sparks(pos, color, n = 4) {
  emit(pos, { type: 'star', n: n * 1.5, color, color2: 0xffffff, speed: 7, up: 2, grav: 16, life: [0.2, 0.45], size: 0.22, drag: 2 });
  if (n >= 3) glow(pos, color, 0.4 + n * 0.08, 0.12);
}
function flash(pos, color, size = 0.35) {
  glow(pos, color, size * 3.2, 0.14, { opacity: 0.9 });
  glow(pos, 0xffffff, size * 1.4, 0.08);
  if (size >= 0.5) lightFlash(pos, color, 12 + size * 10, 3 + size * 3, 0.12);
}
// đập đất: nổ + vết nứt (tối + phát sáng) + bụi toả ngang
function groundSlam(pos, radius, color, o = {}) {
  const g = pos.clone().setY(0);
  boom(pos, radius, color, { scorch: false, smoke: false });
  decal(g, radius * 1.1, TEX.crack, 0x000000, o.T ?? 3.5, { opacity: 0.7, fadeOut: 0.4 });
  decal(g, radius * 1.1, TEX.crack, color, 0.9, { add: true, opacity: 1, fadeOut: 0.8, rot: undefined });
  emit(g.setY(0.3), { type: 'smoke', n: 6 + radius * 3, color: 0x8a7a68, speed: 3 + radius * 2, flat: true, up: 0.8, life: [0.6, 1.1], size: 0.8, sizeEnd: 2 + radius * 0.4, drag: 3, alpha: 0.5, spread: radius * 0.2, spin: 1 });
  emit(g.setY(0.2), { type: 'star', n: 4 + radius * 2, color: 0x9a8a78, color2: color, speed: 5, up: 6, grav: 18, life: [0.4, 0.8], size: 0.25 });
}
// bùng lửa nhỏ (lõi lửa / thiêu đốt)
function fireBurst(pos, size = 1, color = 0xff6a1a) {
  glow(pos, color, size * 2.2, 0.25);
  emit(pos, { n: 8 * size, color, color2: 0xffd060, speed: 3 * size, up: 2.5, grav: -1, life: [0.25, 0.5], size: 0.35 * size, drag: 3 });
  emit(pos, { type: 'smoke', n: 2, color: 0x3a3030, speed: 0.8, up: 1.5, life: [0.6, 1], size: 0.5 * size, sizeEnd: 1.4 * size, alpha: 0.4 });
}
// hiệu ứng bùng phép tại 1 điểm: chớp + vòng đứng + sao toả
function magicBurst(pos, color, size = 1) {
  glow(pos, color, size * 2.5, 0.3);
  glow(pos, 0xffffff, size * 1.1, 0.12);
  shockwave(pos, size * 1.4, color, 0.3, { upright: true, from: 0.2 });
  emit(pos, { type: 'star', n: 8 * size, color, color2: 0xffffff, speed: 6 * size, life: [0.2, 0.4], size: 0.3, drag: 3 });
}
// trạng thái mỗi frame: hạt + đèn
function updateVfxCore(dt) {
  for (const k in PFX) PFX[k].update(dt);
  for (const s of FXL) { s.t += dt; s.l.intensity = s.t < s.T ? s.I * (1 - s.t / s.T) ** 2 : 0; }
}
function updateFx(dt) {
  for (let i = fxList.length - 1; i >= 0; i--) {
    const f = fxList[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.T);
    f.upd(k, dt);
    if (k >= 1) {
      scene.remove(f.obj);
      f.obj.traverse((o) => { o.material?.dispose(); if (o.userData.ownGeo) o.geometry.dispose(); });
      fxList.splice(i, 1);
    }
  }
}

const dmgNums = [];
function dmgNumber(pos, text, color = '#fff', size = 18) {
  const el = document.createElement('div');
  el.className = 'dmg';
  el.textContent = text;
  el.style.color = color;
  el.style.fontSize = size + 'px';
  $('dmgLayer').appendChild(el);
  dmgNums.push({ el, pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, 0)), t: 0 });
}
const _v = new THREE.Vector3();
function updateDmgNums(dt) {
  for (let i = dmgNums.length - 1; i >= 0; i--) {
    const d = dmgNums[i];
    d.t += dt;
    d.pos.y += dt * 1.6;
    _v.copy(d.pos).project(camera);
    if (d.t > 0.9 || _v.z > 1) { d.el.remove(); dmgNums.splice(i, 1); continue; }
    d.el.style.left = ((_v.x + 1) / 2) * innerWidth + 'px';
    d.el.style.top = ((1 - _v.y) / 2) * innerHeight + 'px';
    d.el.style.opacity = 1 - Math.max(0, d.t - 0.5) / 0.4;
  }
}

let shakeAmt = 0;
const shake = (a) => { if (!FX.replay) shakeAmt = Math.max(shakeAmt, a); }; // hiệu ứng của người khác không rung màn hình mình

let bannerTimer = 0;
function banner(text, t = 2) { $('banner').textContent = text; $('banner').classList.add('show'); bannerTimer = t; }

// =====================================================================
//  Input
// =====================================================================
const keys = {};
let mouseDown = false;
let locked = false;
let fallback = false; // trình duyệt không cho pointer lock -> giữ chuột phải để xoay camera
let rmb = false;
let panelOpen = false;
let started = false;
const cam = { yaw: 0, pitch: 0.22 }; // yaw 0 = nhìn về -z (phía quái)

addEventListener('keydown', (e) => {
  // bảng Cài đặt đang mở: ESC đóng bảng, không tới game
  if (!$('settings').classList.contains('hidden')) { if (e.code === 'Escape') openSettings(false); return; }
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; // đang gõ tên / chọn map
  if (e.code === 'Tab') e.preventDefault();
  if (e.code === 'Space') e.preventDefault();
  keys[e.code] = true;
  if (!e.repeat) { FX.rec = true; try { onKey(e.code); } finally { FX.rec = false; } }
});
addEventListener('keyup', (e) => (keys[e.code] = false));
let MODAL = null; // 'aug' (chọn lõi) | 'shop' — đang mở thì game tạm dừng
const playing = () => (locked || fallback) && !MODAL;
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousedown', (e) => {
  if (e.target !== renderer.domElement) return;
  if (e.button === 0 && playing()) mouseDown = true;
  if (e.button === 2) rmb = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) rmb = false; });
// lăn chuột: zoom in / out (nhân với khoảng cách camera của tướng)
let zoom = 1, zoomTarget = 1;
addEventListener('wheel', (e) => {
  if (e.target !== renderer.domElement) return;
  e.preventDefault();
  zoomTarget = THREE.MathUtils.clamp(zoomTarget * Math.exp(e.deltaY * 0.0012), 0.45, 2.6);
}, { passive: false });
addEventListener('mousemove', (e) => {
  if (!locked && !(fallback && rmb)) return;
  cam.yaw -= e.movementX * CFG.camera.sens;
  cam.pitch = THREE.MathUtils.clamp(cam.pitch + e.movementY * CFG.camera.sens, -0.55, 1.1);
});
function lockPointer() {
  $('start').classList.add('hidden');
  try {
    const r = renderer.domElement.requestPointerLock();
    if (r && r.catch) r.catch(() => (fallback = true));
  } catch { fallback = true; }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (!locked) mouseDown = false;
  if (started && !locked && !fallback && !panelOpen && !MODAL && P.state !== 'dead' && !LOSE.on) $('start').classList.remove('hidden');
  if (locked) $('start').classList.add('hidden');
});
$('respawnBtn').onclick = () => respawn();
renderer.domElement.addEventListener('click', () => { if (started && !locked && !panelOpen) lockPointer(); });

// =====================================================================
//  Player (model + animation layers)
// =====================================================================
const loader = new GLTFLoader();
// Trụ của Heimerdinger: tải sẵn 1 lần, mỗi trụ nhân bản bằng SkeletonUtils
const HEIM = { base: null, clips: {}, scale: 1, lift: 0, offX: 0, offZ: 0, p: null };
function loadHeimAssets() {
  if (HEIM.p) return HEIM.p;
  HEIM.p = loader.loadAsync('assets/heimerdinger_turret.glb').then((g) => {
    const base = g.scene;
    base.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(base);
    const size = new THREE.Vector3(), ctr = new THREE.Vector3();
    box.getSize(size); box.getCenter(ctr);
    HEIM.base = base;
    HEIM.clips = Object.fromEntries(g.animations.map((c) => [c.name, c]));
    HEIM.scale = 1.8 / Math.max(0.01, size.y);
    HEIM.lift = -box.min.y * HEIM.scale;
    HEIM.offX = -ctr.x * HEIM.scale;
    HEIM.offZ = -ctr.z * HEIM.scale;
  }).catch((err) => {
    console.warn('Không tải được trụ Heimerdinger', err);
    HEIM.p = null;
  });
  return HEIM.p;
}
loadHeimAssets();
const playerObj = new THREE.Group();
scene.add(playerObj);
let LOWER_SET = new Set();
let BROKEN = new Set();
// Anim hỏng: hầu hết track xoay/dịch đều là giá trị mặc định (identity) -> thân co về gốc
function isBrokenClip(clip) {
  let total = 0, moving = 0;
  for (const t of clip.tracks) {
    const path = t.name.split('.').pop();
    if (path === 'scale') continue;
    total++;
    const v = t.values, q = path === 'quaternion';
    for (let i = 0; i < v.length; i++) {
      const id = q ? (i % 4 === 3 ? 1 : 0) : 0;
      if (Math.abs(v[i] - id) > 1e-4) { moving++; break; }
    }
  }
  return total > 20 && moving / total < 0.3;
}
function buildLowerSet(ch) {
  LOWER_SET = new Set();
  if (ch.lowerRoots) for (const r of ch.lowerRoots) model.getObjectByName(r)?.traverse((o) => LOWER_SET.add(o.name));
  else model.traverse((o) => { if (LOWER_RE.test(o.name)) LOWER_SET.add(o.name); });
}
let model = null, mixer = null, clips = {}, lower = null, upper = null, muzzleBone = null, animList = [];
const dur = (n) => clips[n]?.duration ?? 1;

function splitClip(clip, isLower) {
  const c = clip.clone();
  c.tracks = c.tracks.filter((t) => LOWER_SET.has(t.name.split('.')[0]) === isLower);
  return c;
}
class Layer {
  constructor(isLower) {
    this.actions = {};
    this.cur = null;
    this.curName = null;
    for (const n in clips) this.actions[n] = mixer.clipAction(splitClip(clips[n], isLower));
  }
  play(name, { loop = true, speed = 1, fade = 0.18, restart = false } = {}) {
    if (!name || !this.actions[name] || BROKEN.has(name)) name = ANIM.idle; // thiếu / hỏng -> idle
    const a = this.actions[name];
    if (!a) return null;
    if (this.curName === name && !restart) { a.timeScale = speed; return a; }
    a.reset();
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = !loop;
    a.timeScale = speed;
    a.setEffectiveWeight(1);
    a.play();
    if (this.cur && this.cur !== a) a.crossFadeFrom(this.cur, fade, false);
    this.cur = a;
    this.curName = name;
    return a;
  }
}
function playFull(name, opts) { lower.play(name, opts); upper.play(name, opts); }
function syncUpper() { if (upper.curName === lower.curName && upper.cur && lower.cur) upper.cur.time = lower.cur.time; }

async function loadChampion(id) {
  const ch = CHAMPS[id];
  CHAMP = ch;
  for (const k in ch.cfg) CFG[k] = { ...(CFG[k] || {}), ...ch.cfg[k] };
  Object.assign(ANIM, ch.anim);
  $('loading').classList.remove('hidden');
  const gltf = await loader.loadAsync(ch.model, (x) => {
    if (x.total) $('loadpct').textContent = Math.round((x.loaded / x.total) * 100) + '%';
  });
  model = gltf.scene;
  model.rotation.y = ch.yawOffset || 0;
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  playerObj.add(model);
  mixer = new THREE.AnimationMixer(model);
  animList = gltf.animations;
  // cắt bỏ khung lỗi trong file (khung đầu/cuối bị giật tư thế): clipTrim: { tên: [frameĐầu, frameCuối] } @30fps
  for (const [name, [a, b]] of Object.entries(ch.clipTrim || {})) {
    const i = animList.findIndex((c) => c.name === name);
    if (i >= 0) animList[i] = THREE.AnimationUtils.subclip(animList[i], name, a, b, 30);
  }
  BROKEN = new Set(animList.filter(isBrokenClip).map((c) => c.name));
  if (BROKEN.size) console.warn('Animation hỏng (bỏ qua, dùng idle):', [...BROKEN]);
  clips = Object.fromEntries(animList.map((c) => [c.name, c]));
  buildLowerSet(ch);
  lower = new Layer(true);
  upper = new Layer(false);
  muzzleBone = ch.muzzle.map((n) => model.getObjectByName(n)).find(Boolean) || model;
  setupAimPose();

  // scale: cố định, hoặc tự tính theo chiều cao đầu trong tư thế idle
  if (ch.headHeight) {
    model.scale.setScalar(1);
    playFull(ANIM.idle, { fade: 0 });
    mixer.update(0.01);
    model.updateMatrixWorld(true);
    const head = model.getObjectByName('Head');
    const y = head ? head.getWorldPosition(new THREE.Vector3()).y - playerObj.position.y : 1;
    model.scale.setScalar(ch.headHeight / Math.max(0.01, y));
  } else model.scale.setScalar(ch.scale || 1);

  // HUD theo tướng
  for (const k in ch.slots) document.querySelector(`.slot[data-k="${k}"] .lbl`).innerHTML = ch.slots[k];
  $('animList').innerHTML = '';
  for (const c of animList) {
    const b = document.createElement('button');
    b.innerHTML = `${c.name}${BROKEN.has(c.name) ? ' <i style="color:#f66">(hỏng)</i>' : ''}<span>${c.duration.toFixed(2)}s</span>`;
    b.onclick = () => {
      if (P.state === 'dead') return;
      P.kup = null; P.air = null; P.pos.y = 0;
      lock(c.name, { cancel: true, loop: true, dur: Infinity });
    };
    $('animList').appendChild(b);
  }
  $('animTitle').textContent = `${ch.name}: ${animList.length} animation (Tab đóng)`;
  P.hp = CFG.player.hp;
  $('loadpct').textContent = 'Âm thanh + quái…';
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

// ---------- actions ----------
function tryAttack(isMov) {
  if (P.atkCd > 0) return;
  if (CFG.attack.melee) return meleeAttack();
  const rate = CFG.attack.rate * atkRate();
  const period = 1 / rate;
  P.atkCd = period;
  let crit = Math.random() < critChance();
  P.alt = (P.alt + 1) % ANIM.attacks.length;
  let name = crit ? ANIM.crit : ANIM.attacks[P.alt];
  // tránh chạy lại đúng clip đang giữ (restart cùng clip = nhảy cóc về khung đầu, không crossfade được)
  if (name === upper.curName) name = ANIM.attacks.find((n) => n !== name) || name;
  const sp = Math.max(1, dur(name) / (period * 1.1));
  const fade = CFG.attack.holdPose ? 0.1 : 0.06;
  upper.play(name, { loop: false, speed: sp, fade, restart: true });
  if (!isMov) lower.play(name, { loop: false, speed: sp, fade, restart: true });
  // holdPose: anim bắn ngắn hơn nhịp bắn -> giữ tư thế ngắm tới phát sau (khỏi giơ/hạ tay liên tục)
  P.upperT = CFG.attack.holdPose ? period * 1.05 : Math.min(period * 1.05, dur(name) / sp);
  P.aimT = 0.7;
  if (!isMov) P.yaw = aimYaw();
  P.anim = name;
  HOOKS[CHAMP.id]?.onAttack?.();
  after(0.08, () => fireShot(crit));
  vo('voAtk', { chance: 0.1 });
}

function triQ() {
  if (P.cd.q > 0 || P.state !== 'loco') return;
  P.cd.q = CFG.q.cd;
  P.hasteT = CFG.q.dur;
  upper.play(ANIM.q, { loop: false, speed: 2, restart: true, fade: 0.08 });
  if (!moving()) lower.play(ANIM.q, { loop: false, speed: 2, restart: true, fade: 0.08 });
  P.upperT = dur(ANIM.q) / 2;
  P.anim = ANIM.q;
  boom(P.pos.clone().setY(0.3), 2.2, 0xffd040, { scorch: false, smoke: false });
  pillar(P.pos, 0xffc23a, 3.5, 0.9, 0.5);
  sfx('power', { vol: 0.6 });
  vo('voQ');
}
function triE() {
  if (P.cd.e > 0 || P.state !== 'loco') return;
  P.cd.e = CFG.e.cd;
  if (!moving()) P.yaw = aimYaw();
  P.aimT = 0.6;
  upper.play(ANIM.e, { loop: false, speed: 1.4, restart: true, fade: 0.06 });
  if (!moving()) lower.play(ANIM.e, { loop: false, speed: 1.4, restart: true, fade: 0.06 });
  P.upperT = dur(ANIM.e) / 1.4;
  P.anim = ANIM.e;
  after(0.18, () => {
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    const dir = aimHit().point.sub(from).normalize();
    spawnProj({ owner: 'player', kind: 'bomb', pos: from, dir, speed: 38, radius: 0.24, dmg: 8, color: 0xff3355 });
    flash(from, 0xff3355, 0.5);
    sfx('toss', { vol: 0.7 });
    vo('voE', { chance: 0.7 });
  });
}
function triJump() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  const hit = aimHit();
  const tgt = hit.point.clone().setY(0);
  const dir = tgt.clone().sub(P.pos).setY(0);
  let d = dir.length();
  if (d < 0.01) dir.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  dir.normalize();
  d = THREE.MathUtils.clamp(d, 3, CFG.jump.range);
  tgt.copy(P.pos).setY(0).addScaledVector(dir, d);
  pushOut(tgt, CFG.player.radius);
  d = tgt.distanceTo(P.pos.clone().setY(0));
  const name = d < 5.5 ? ANIM.jumpShort : d < 10 ? ANIM.jumpMid : ANIM.jumpLong;
  P.cd.jump = CFG.jump.cd;
  P.yaw = Math.atan2(dir.x, dir.z);
  lock(ANIM.jumpIn, { dur: dur(ANIM.jumpIn), fade: 0.05, onEnd: () => {
    const T = 0.45 + d * 0.04;
    P.state = 'air';
    P.air = { from: P.pos.clone(), to: tgt, t: 0, T, h: 1.6 + d * 0.2 };
    P.anim = name;
    playFull(name, { loop: false, speed: dur(name) / (T + 0.35), restart: true, fade: 0.05 });
    // phóng bằng pháo: khói + lửa dưới chân
    emit(P.pos.clone().setY(0.2), { type: 'smoke', n: 14, color: 0x9a9088, speed: 5, flat: true, up: 1, life: [0.5, 0.9], size: 0.8, sizeEnd: 2.2, drag: 3, alpha: 0.55, spin: 1 });
    fireBurst(P.pos.clone().setY(0.3), 1.2, 0xffa040);
    shockwave(P.pos, 2.4, 0xffd0a0, 0.35);
    sfx('critShot', { vol: 0.6 });
    sfx('whoosh', { vol: 0.7 });
    vo('voW', { chance: 0.8 });
  } });
}
function triR() {
  if (P.cd.r > 0 || P.state !== 'loco') return;
  P.cd.r = CFG.r.cd;
  P.yaw = aimYaw();
  const sp = 1.15;
  lock(ANIM.r, { speed: sp, fade: 0.08 });
  after(0.32 / sp, () => {
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    const dir = aimHit().point.sub(from).normalize();
    spawnProj({ owner: 'player', kind: 'buster', pos: from, dir, speed: 42, radius: 0.45, dmg: CFG.r.damage, color: 0x66e0ff, crit: true });
    flash(from, 0x66e0ff, 1.2);
    shockwave(from, 2.2, 0x66e0ff, 0.35, { upright: true, from: 0.1 });
    emit(from, { type: 'smoke', n: 8, color: 0x6a7a88, dir, cone: 0.5, speed: 6, life: [0.4, 0.8], size: 0.6, sizeEnd: 1.8, drag: 4, alpha: 0.5 });
    emit(from, { type: 'star', n: 12, color: 0x66e0ff, color2: 0xffffff, dir, cone: 0.4, speed: 14, life: [0.15, 0.35], size: 0.3, drag: 5 });
    shake(0.3);
    sfx('critShot', { vol: 1 });
    P.pos.addScaledVector(dir.clone().setY(0).normalize(), -0.8);
  });
}


// =====================================================================
//  Cận chiến (melee): mỗi nhát đứng yên một chút, tốc đánh nhanh
// =====================================================================
function meleeAttack() {
  const A = CFG.attack;
  const H = HOOKS[CHAMP.id] || {};
  const period = 1 / (A.rate * atkRate());
  P.atkCd = period;
  const fresh = gameTime - P.lastSwing > 1.2;
  P.lastSwing = gameTime;
  const pool = H.attackPool?.() || ANIM.attacks;
  let name;
  if (fresh && ANIM.attackFirst) { name = ANIM.attackFirst; P.alt = -1; }
  else { P.alt = (P.alt + 1) % pool.length; name = pool[P.alt]; }
  const crit = Math.random() < critChance();
  const ex = H.beforeSwing?.() || {};
  if (ex.name) name = ex.name;
  else if (crit && ANIM.crit) name = ANIM.crit;
  P.yaw = aimYaw();
  const lockT = period * A.lockFrac;
  lock(name, { dur: lockT, speed: dur(name) / (period * (A.animSpan ?? 1.5)), fade: 0.05 });
  sfx(crit ? 'critCast' : 'atkCast', { vol: 0.7 });
  vo(H.voAtk?.() || 'voAtk', { chance: 0.08 });
  P.lunge = { t: 0, T: lockT * 0.5, d: ex.lunge ?? A.lunge };
  after(lockT * A.hitFrac, () => meleeHit(crit, ex));
  if (ex.double) after(lockT * A.hitFrac + 0.14, () => meleeHit(false, { mult: 0.5 }));
}
// vệt chém hình cung: quét từ 1 mép sang mép kia, mép ngoài sáng trắng, đuôi mờ dần
const SLASH_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SLASH_FS = `
uniform vec3 uColor; uniform float uHead; uniform float uFade;
varying vec2 vUv;
void main() {
  float u = vUv.x, v = vUv.y;                      // u: dọc cung (0 -> 1 theo chiều quét), v: trong (0) -> ngoài (1)
  float tail = clamp((u - (uHead - 0.8)) / 0.8, 0.0, 1.0);
  tail = tail * tail * (1.0 - smoothstep(uHead - 0.02, uHead + 0.04, u));
  float body = pow(max(v, 0.0), 1.8) * (1.0 - smoothstep(0.9, 1.0, v));  // dày ở mép ngoài
  float core = smoothstep(0.72, 0.93, v) * (1.0 - smoothstep(0.94, 1.0, v));
  float a = tail * (body + core) * uFade;
  vec3 c = mix(uColor, vec3(1.0), core * 0.85);
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
}`;
// cung trong mặt XZ, giữa cung hướng +Z. lift: mép trong thấp hơn mép ngoài (hình lòng chảo)
// để nhìn từ camera sau lưng vẫn thấy rõ vệt chém, không bị dẹt thành 1 đường
function arcGeo(r0, r1, arc, segs = 36, lift = 0) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, a = -arc + 2 * arc * u;
    for (let j = 0; j <= 2; j++) {
      const v = j / 2, r = r0 + (r1 - r0) * v;
      pos.push(Math.sin(a) * r, -(1 - v) * lift, Math.cos(a) * r);
      uv.push(u, v);
    }
    if (i < segs) for (let j = 0; j < 2; j++) { const q = i * 3 + j; idx.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// o: tilt (nghiêng quanh trục trước mặt), T, flip (đổi chiều quét), width (tỉ lệ độ dày), sparks
function slashFx(pos, yaw, range, color, arc, y = 1.3, o = {}) {
  arc = Math.min(arc, Math.PI);
  const T = o.T ?? 0.24;
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uHead: { value: 0 }, uFade: { value: 1 } },
    vertexShader: SLASH_VS, fragmentShader: SLASH_FS, transparent: true, depthWrite: false, blending: ADD, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(arcGeo(range * (1 - (o.width ?? 0.45)), range, arc, 36, o.lift ?? range * (o.width ?? 0.45) * 0.9), mat);
  m.userData.ownGeo = true;
  m.renderOrder = 4;
  const flip = o.flip ?? Math.random() < 0.5;
  if (flip) m.scale.x = -1;
  g.add(m);
  g.position.set(pos.x, y, pos.z);
  g.rotation.set(0, yaw, 0, 'YXZ');
  g.rotation.z = o.tilt ?? (Math.random() - 0.5) * 0.5;
  addFx(g, T, (k) => {
    mat.uniforms.uHead.value = Math.min(1.8, k * 2.8);
    mat.uniforms.uFade.value = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
    g.scale.setScalar(0.92 + 0.12 * k);
  });
  // tia lửa văng theo mép cung
  if (o.sparks !== false) {
    const n = Math.min(10, 3 + Math.round(arc * 3));
    for (let i = 0; i < n; i++) {
      const a = yaw + (Math.random() * 2 - 1) * arc, r = range * (0.85 + Math.random() * 0.15);
      _ev.set(pos.x + Math.sin(a) * r, y, pos.z + Math.cos(a) * r);
      emit(_ev, { type: i % 2 ? 'star' : 'glow', n: 1, color, color2: 0xffffff, dir: new THREE.Vector3(Math.cos(a) * (flip ? 1 : -1), 0.2, -Math.sin(a) * (flip ? 1 : -1)), cone: 0.5, speed: 6, life: [0.15, 0.35], size: 0.2, drag: 4 });
    }
  }
  return g;
}
function meleeHit(crit, ex = {}) {
  if (P.state === 'dead') return;
  const A = CFG.attack;
  const dmg = (A.damage * (crit ? A.critMult : 1) + (HOOKS[CHAMP.id]?.bonusDmg?.() || 0)) * (ex.mult || 1);
  slashFx(P.pos, P.yaw, A.range, crit ? 0xffe14a : A.color, A.arc);
  let hit = false;
  const done = new Set();
  for (const e of enemies) {
    if (e.dying) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > A.range + e.def.r) continue;
    if (d > e.def.r + 0.6 && Math.abs(wrapAngle(Math.atan2(dx, dz) - P.yaw)) > A.arc) continue;
    withSrc('atk', () => damageEnemy(e, dmg, crit || !!ex.emp)); // 'atk': lõi/trang bị "khi đánh trúng" kích hoạt
    sparks(e.pos.clone().setY(e.baseY), crit ? 0xffe14a : A.color, 4);
    done.add(e);
    hit = true;
  }
  if (ex.aoe) { // nhát đập đất (nội tại Galio): trúng cả vùng tròn trước mặt
    const c = P.pos.clone().setY(0).addScaledVector(new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), A.range * 0.5);
    groundSlam(c.clone().setY(0.3), ex.aoe, A.color);
    shockwave(c.clone().setY(0.3), ex.aoe * 1.8, 0xbff4ff, 0.4);
    for (const e of enemies) {
      if (e.dying || done.has(e) || horizDist(e.pos, c) > ex.aoe + e.def.r) continue;
      withSrc('atk', () => damageEnemy(e, dmg, true));
      hit = true;
    }
  }
  for (const s of STRUCTS) { // trụ địch trong tầm chém
    if (!s.alive || s.team !== 'enemy') continue;
    const dx = s.x - P.pos.x, dz = s.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > A.range + s.r || (d > s.r + 0.6 && Math.abs(wrapAngle(Math.atan2(dx, dz) - P.yaw)) > A.arc)) continue;
    playerHitStruct(s, dmg, crit);
    sparks(new THREE.Vector3(P.pos.x + dx * (1 - s.r / d), 1.5, P.pos.z + dz * (1 - s.r / d)), crit ? 0xffe14a : A.color, 6);
    hit = true;
  }
  if (hit) { shake(crit || ex.emp ? 0.12 : 0.06); sfx(ex.emp && sfxBuf.empHit ? 'empHit' : crit ? 'critHit' : 'atkHit', { vol: 0.8 }); }
}
// quái nằm trong hình chữ nhật từ origin theo dir
function lineHit(origin, dir, len, width) {
  return enemies.filter((e) => {
    if (e.dying) return false;
    const dx = e.pos.x - origin.x, dz = e.pos.z - origin.z;
    const t = dx * dir.x + dz * dir.z;
    const perp = Math.abs(dx * dir.z - dz * dir.x);
    return t > -e.def.r && t < len + e.def.r && perp < width + e.def.r;
  });
}
function knockupEnemy(e, T) {
  if (e.dying) return;
  e.kupT = T;
  e.kupTotal = T;
  e.airMark = gameTime + T; // boss miễn hất tung (kupT bị xoá mỗi frame) nhưng vẫn tính là "bị hất" cho Yasuo R
  if (e.slam) { scene.remove(e.slam.ring); e.slam = null; e.atkT = 1.5; }
}

// ---------- Yasuo ----------
const walls = [];
const fwdOf = (yaw) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
function qHitStack(hits) {
  if (!hits.length) return;
  P.qStacks = Math.min(2, P.qStacks + 1);
  P.qStackT = gameTime + CFG.q.stackTime;
  if (P.qStacks === 2) sfx('q3Ready');
  if (P.qStacks === 2) dmgNumber(P.pos.clone().setY(3), 'Lốc xoáy sẵn sàng!', '#bfefff', 18);
}
function yasQ() {
  if (P.cd.q > 0) return;
  const Q = CFG.q;
  if (P.state === 'air' && P.air?.dash) { P.cd.q = slotCd('q'); P.air.qQueued = true; return; }
  if (P.state !== 'loco') return;
  P.cd.q = slotCd('q');
  if (gameTime > P.qStackT) P.qStacks = 0;
  P.yaw = aimYaw();
  const fwd = fwdOf(P.yaw);
  if (P.qStacks >= 2) {
    P.qStacks = 0;
    lock(ANIM.q3, { dur: 0.45, speed: dur(ANIM.q3) / 0.65, fade: 0.05 });
    sfx('q3Cast');
    after(0.18, () => {
      if (P.state === 'dead') return;
      const tw = makeTornado({ rTop: Q.tornadoWidth * 1.4, rBottom: Q.tornadoWidth * 0.35, h: Q.tornadoWidth * 2.8, opacity: 0.95 }); // cao theo bề rộng
      tw.position.y = -1.2; // chân phễu chạm đất
      sfx('q3Launch');
      const crit = Math.random() < critChance(); // Q3 cũng tính là đòn đánh: có chí mạng (onPlayerHit coi 'tornado' là 'atk')
      spawnProj({ visual: tw, owner: 'player', kind: 'tornado', pos: P.pos.clone().setY(1.2), dir: fwd, speed: Q.tornadoSpeed, radius: Q.tornadoWidth, dmg: Q.damage * (crit ? CFG.attack.critMult : 1), crit, pierce: true, hitSet: new Set(), range: Q.tornadoRange, color: 0xbfefff });
      shake(0.1);
    });
  } else {
    P.qAlt = (P.qAlt + 1) % ANIM.q.length;
    const name = ANIM.q[P.qAlt];
    lock(name, { dur: 0.32, speed: dur(name) / 0.55, fade: 0.05 });
    sfx('qCast');
    after(0.12, () => {
      if (P.state === 'dead') return;
      const o = P.pos.clone();
      windThrust(o, fwd, Q.range, 0xbfefff);
      const hits = lineHit(o, fwd, Q.range, Q.width);
      const crit = Math.random() < critChance();
      for (const e of hits) { yasQHit(e, crit); sparks(e.pos.clone().setY(e.baseY), crit ? 0xffe14a : 0xbfefff, 4); }
      if (hits.length) sfx('qHit');
      qHitStack(hits);
    });
  }
}
// Q Yasuo tính là đòn đánh (như LoL): nguồn 'atk' (cộng chỉ số đánh, kích hoạt "khi đánh trúng"), chí mạng ×critMult
function yasQHit(e, crit) {
  const dmg = CFG.q.damage * (crit ? CFG.attack.critMult : 1);
  withSrc('atk', () => damageEnemy(e, dmg, crit));
}
// Q Yasuo: mũi kiếm gió đâm thẳng (dải sáng thon + gió cuốn dọc đường)
function windThrust(o, fwd, len, color) {
  const pts = [];
  for (let i = 0; i <= 10; i++) pts.push(o.clone().addScaledVector(fwd, 0.6 + (len - 0.6) * (i / 10)).setY(1.25));
  ribbon(pts, (t) => 1.1 * (1 - t) ** 0.7 + 0.04, color, 0.22, { pow: 2 });
  ribbon(pts, (t) => 0.35 * (1 - t) + 0.02, 0xffffff, 0.16);
  for (let i = 0; i < 10; i++) emit(pts[(Math.random() * 11) | 0], { n: 1, type: i % 3 ? 'glow' : 'star', color, color2: 0xffffff, dir: fwd, cone: 0.25, speed: 9, life: [0.15, 0.3], size: 0.25, drag: 5 });
  shockwave(pts[10], 0.9, color, 0.2, { upright: true, from: 0.2 });
}
function yasQCircle() {
  const Q = CFG.q;
  lock(ANIM.qDash, { dur: 0.4, speed: dur(ANIM.qDash) / 0.7, fade: 0.04 });
  sfx('eqCast');
  const tornado = gameTime <= P.qStackT && P.qStacks >= 2;
  boom(P.pos.clone().setY(0.6), Q.circleRadius, tornado ? 0xffffff : 0xbfefff, { scorch: false });
  slashFx(P.pos, P.yaw, Q.circleRadius, 0xbfefff, Math.PI, 0.9, { tilt: 0, T: 0.3, width: 0.6 });
  const hits = enemies.filter((e) => !e.dying && horizDist(e.pos, P.pos) < Q.circleRadius + e.def.r);
  const crit = Math.random() < critChance();
  for (const e of hits) { yasQHit(e, crit); if (tornado) knockupEnemy(e, Q.knockup); }
  if (hits.length) sfx(tornado ? 'q3Hit' : 'eqHit');
  if (tornado) P.qStacks = 0; else qHitStack(hits);
}
function yasWall() {
  if (P.cd.e > 0 || P.state !== 'loco') return;
  P.cd.e = CFG.e.cd;
  P.yaw = aimYaw();
  lock(ANIM.e, { dur: 0.35, speed: dur(ANIM.e) / 0.5, fade: 0.05 });
  sfx('wCast');
  after(0.15, () => {
    const yaw = P.yaw;
    const c = P.pos.clone().setY(0).addScaledVector(fwdOf(yaw), 3);
    makeWall(c, yaw, CFG.e.dur, CFG.e.width);
    netEv({ k: 'wall', c: [r2(c.x), r2(c.z)], yaw: r2(yaw), T: CFG.e.dur, w: CFG.e.width }); // tường chặn đạn quái ở máy người khác
    sparks(c.clone().setY(1), 0xaef3ff, 8);
    emit(c.clone().setY(0.2), { type: 'smoke', n: 10, color: 0xd8f4ff, speed: 3, flat: true, up: 2, life: [0.5, 0.9], size: 0.8, sizeEnd: 2, alpha: 0.35, spread: CFG.e.width * 0.3 });
  });
}
// tường gió (cả tường của Yasuo người khác: chặn đạn quái bắn vào mình)
function makeWall(c, yaw, T, width) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 3.4, 12, 1),
    new THREE.MeshBasicMaterial({ color: 0xaef3ff, map: wallTex(), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  m.userData.ownGeo = true;
  m.position.copy(c).setY(1.7);
  m.rotation.y = yaw;
  scene.add(m);
  walls.push({ m, c, yaw, t: T, w: width });
}
// tường gió: vệt gió dọc + viền sáng 2 mép
function wallTex() {
  const t = canvasTex(128, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,.5)'); gr.addColorStop(1, '#fff');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'destination-out';
    const r = rng(23);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.5})`; g.fillRect(r() * 128, 0, 2 + r() * 7, 128); }
    g.globalCompositeOperation = 'source-over';
    for (const x of [0, 124]) { g.fillStyle = '#fff'; g.fillRect(x, 0, 4, 128); }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
function updateWalls(dt) {
  for (let i = walls.length - 1; i >= 0; i--) {
    const w = walls[i];
    w.t -= dt;
    w.m.material.opacity = Math.min(1, w.t) * (0.55 + 0.15 * Math.sin(gameTime * 12));
    w.m.material.map.offset.x += dt * 0.8;
    if (Math.random() < dt * 12) emit(_ev.copy(w.c).add(new THREE.Vector3(Math.cos(w.yaw), 0, -Math.sin(w.yaw)).multiplyScalar((Math.random() - 0.5) * w.w)).setY(0.2 + Math.random() * 2.5), { n: 1, color: 0xaef3ff, speed: 0.4, up: 1.5, life: [0.4, 0.7], size: 0.22 });
    if (w.t <= 0) { scene.remove(w.m); w.m.geometry.dispose(); w.m.material.map.dispose(); w.m.material.dispose(); walls.splice(i, 1); }
  }
}
function wallBlocks(pos) {
  for (const w of walls) {
    const dx = pos.x - w.c.x, dz = pos.z - w.c.z;
    const along = dx * Math.cos(w.yaw) - dz * Math.sin(w.yaw);
    const depth = dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw);
    if (Math.abs(along) < w.w / 2 && Math.abs(depth) < 0.7 && pos.y < 3.4) return true;
  }
  return false;
}
function yasDash() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  const J = CFG.jump;
  P.cd.jump = J.cd;
  P.yaw = aimYaw();
  const fwd = fwdOf(P.yaw);
  const from = P.pos.clone().setY(0);
  const to = from.clone().addScaledVector(fwd, J.dist);
  pushOut(to, CFG.player.radius);
  const a = { from: P.pos.clone(), to, t: 0, T: J.time, h: 0.25, dash: true, qQueued: false };
  a.onLand = () => {
    dashTrail(from, P.pos, 0x9fd8ff, { y: 1, width: 0.8 });
    const hits = lineHit(from, fwd, from.distanceTo(to), J.width);
    for (const e of hits) { damageEnemy(e, J.damage); sparks(e.pos.clone().setY(e.baseY), 0x9fd8ff, 4); }
    if (hits.length) sfx('eHit');
    if (a.qQueued) yasQCircle();
    else { P.state = 'lock'; P.lockT = 0.06; P.lockCancel = true; P.onLockEnd = null; }
  };
  P.state = 'air';
  P.air = a;
  P.anim = ANIM.jump;
  playFull(ANIM.jump, { loop: false, speed: dur(ANIM.jump) / (J.time + 0.3), restart: true, fade: 0.04 });
  sfx('eCast');
  emit(from.clone().setY(0.2), { type: 'smoke', n: 8, color: 0xd8eef8, speed: 3, flat: true, up: 0.8, life: [0.4, 0.7], size: 0.6, sizeEnd: 1.6, alpha: 0.4 });
}
function yasR() {
  if (P.cd.r > 0 || P.state !== 'loco') return;
  const R = CFG.r;
  const isAir = (e) => e.kupT > 0 || e.airMark > gameTime; // airMark: boss (rồng / Hư Không) trúng Q3
  const air = enemies.filter((e) => !e.dying && isAir(e) && horizDist(e.pos, P.pos) < R.range + e.def.r);
  if (!air.length) { banner('Cần quái đang bị hất tung (Q lần 3)', 1.2); return; }
  air.sort((a, b) => horizDist(a.pos, P.pos) - horizDist(b.pos, P.pos));
  const tgt = air[0];
  P.cd.r = R.cd;
  flash(P.pos.clone().setY(1.3), 0xbfefff, 1.2);
  const dir = new THREE.Vector3(tgt.pos.x - P.pos.x, 0, tgt.pos.z - P.pos.z).normalize();
  const rFrom = P.pos.clone();
  const off = 1.3 + (tgt.def.boss || tgt.def.vb ? tgt.def.r : 0); // boss to: đứng ngoài thân
  P.pos.set(tgt.pos.x - dir.x * off, 0, tgt.pos.z - dir.z * off);
  pushOut(P.pos, CFG.player.radius);
  dashTrail(rFrom, P.pos, 0xbfefff, { y: 1.3, width: 1.2, T: 0.45 });
  P.yaw = Math.atan2(dir.x, dir.z);
  P.invT = Math.max(P.invT, 1.6);
  const group = enemies.filter((e) => !e.dying && isAir(e) && (e === tgt || horizDist(e.pos, tgt.pos) < R.radius + e.def.r));
  for (const e of group) knockupEnemy(e, 1.5);
  lock(ANIM.r, { fade: 0.05 });
  sfx('rCast');
  after(0.2, () => sfx('rCombo'));
  const n = 4;
  for (let i = 0; i < n; i++) {
    after(0.25 + i * 0.22, () => {
      for (const e of group) {
        if (e.dying) continue;
        damageEnemy(e, R.damage / n, i === n - 1);
        slashFx(e.pos, Math.random() * 6.28, 2.2, i % 2 ? 0xffffff : 0xbfefff, 0.9, e.baseY + 1, { tilt: (Math.random() - 0.5) * 2.6, width: 0.3 });
        emit(_ev.copy(e.pos).setY(e.pos.y + e.baseY + 1), { type: 'star', n: 4, color: 0xbfefff, color2: 0xffffff, speed: 7, life: [0.15, 0.3], size: 0.3 });
      }
      shake(i === n - 1 ? 0.35 : 0.08);
      if (i < n - 1) sfx('atkHit', { vol: 0.6 });
      if (i === n - 1) { groundSlam(tgt.pos.clone().setY(1), R.radius, 0xbfefff); sfx('rLand'); }
    });
  }
}

// =====================================================================
//  Teemo
// =====================================================================
function teeCast(name, speed) {
  if (!moving()) { P.yaw = aimYaw(); lower.play(name, { loop: false, speed, restart: true, fade: 0.06 }); }
  upper.play(name, { loop: false, speed, restart: true, fade: 0.06 });
  P.upperT = dur(name) / speed;
  P.aimT = 0.6;
  P.anim = name;
}
function poison(e, dps, T) {
  if (e.dying) return;
  e.poison = { dps: Math.max(dps, e.poison?.t > 0 ? e.poison.dps : 0), t: T, acc: e.poison?.acc || 0 };
}
// tàng hình: làm mờ model
const teeMats = [];
function setStealth(on) {
  if (!teeMats.length) model.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { m.transparent = true; teeMats.push(m); } });
  for (const m of teeMats) { m.opacity = on ? 0.28 : 1; m.depthWrite = !on; m.needsUpdate = true; }
  model.traverse((o) => { if (o.isMesh) o.castShadow = !on; });
}
function breakStealth() {
  if (!(P.stealthT > 0)) return;
  P.stealthT = 0;
  P.atkBuffT = CFG.jump.bonusT;
  setStealth(false);
  sfx('stealth', { vol: 0.4 });
  vo('voPEnd', { chance: 0.5 });
  dmgNumber(P.pos.clone().setY(2.4), 'Phục kích!', '#b6ff6a', 20);
}
function teeQ() {
  if (P.cd.q > 0 || P.state !== 'loco') return;
  P.cd.q = CFG.q.cd;
  teeCast(ANIM.q, 1);
  after(0.12, () => {
    if (P.state === 'dead') return;
    breakStealth();
    const from = muzzleWorld();
    const dir = aimHit().point.sub(from).normalize();
    spawnProj({ owner: 'player', kind: 'blind', pos: from, dir, speed: CFG.q.speed, radius: 0.3, dmg: CFG.q.damage, crit: true, color: 0xd7ff4a, range: 40 });
    flash(from, 0xd7ff4a, 0.6);
    sfx('dart', { vol: 0.9 });
    vo('voQ', { chance: 0.8 });
  });
}
function teeE() {
  if (P.cd.e > 0 || P.state !== 'loco') return;
  P.cd.e = CFG.e.cd;
  P.hasteT = CFG.e.dur;
  upper.play(ANIM.e, { loop: false, speed: 1.4, restart: true, fade: 0.08 });
  if (!moving()) lower.play(ANIM.e, { loop: false, speed: 1.4, restart: true, fade: 0.08 });
  P.upperT = dur(ANIM.e) / 1.4;
  P.anim = ANIM.e;
  emit(P.pos.clone().setY(0.3), { n: 16, color: 0xb6ff6a, color2: 0xffffff, speed: 3, flat: true, up: 3, life: [0.4, 0.8], size: 0.3, drag: 2 });
  shockwave(P.pos, 2, 0xb6ff6a, 0.4);
  sfx('power', { vol: 0.5 });
  vo('voW');
}
function teeStealth() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  P.cd.jump = CFG.jump.cd;
  P.stealthT = CFG.jump.dur;
  setStealth(true);
  lock(ANIM.jump, { cancel: true, speed: 2, fade: 0.1 });
  // phụt khói xanh rồi biến mất
  emit(P.pos.clone().setY(0.6), { type: 'smoke', n: 18, color: 0x6dbf4a, speed: 3, up: 1.2, life: [0.6, 1.1], size: 0.7, sizeEnd: 2, drag: 3, alpha: 0.6, spread: 0.4, spin: 1.5 });
  emit(P.pos.clone().setY(0.8), { type: 'star', n: 10, color: 0xb6ff6a, color2: 0xffffff, speed: 4, life: [0.3, 0.6], size: 0.25 });
  shockwave(P.pos, 1.8, 0x6dcf3a, 0.4);
  sfx('stealth', { vol: 0.7 });
  vo('voP');
}
const shrooms = [];
function makeShroom() {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.35, 10), new THREE.MeshStandardMaterial({ color: 0xf2e6c8 }));
  stem.position.y = 0.17;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a3fb8, emissive: 0x2a0a40 }));
  cap.position.y = 0.32;
  cap.scale.y = 0.75;
  for (let i = 0; i < 7; i++) {
    const dot = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0xb6ff6a }));
    const a = i * 2.4, r = i ? 0.22 : 0;
    dot.scale.setScalar(0.05);
    dot.position.set(Math.cos(a) * r, 0.32 + Math.sqrt(Math.max(0, 0.34 ** 2 - r * r)) * 0.75, Math.sin(a) * r);
    g.add(dot);
  }
  g.add(stem, cap);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function teeR() {
  if (P.cd.r > 0 || P.state !== 'loco' || P.shrooms < 1) return;
  const R = CFG.r;
  P.shrooms--;
  P.cd.r = R.cd;
  teeCast(ANIM.r, 1.3);
  breakStealth();
  const tgt = aimHit().point.setY(0);
  const d = tgt.clone().sub(P.pos).setY(0);
  if (d.length() > R.range) tgt.copy(P.pos).setY(0).addScaledVector(d.normalize(), R.range);
  pushOut(tgt, 0.4);
  after(0.18, () => {
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    const g = makeShroom();
    g.position.copy(from);
    scene.add(g);
    // bay vòng cung tới chỗ ngắm
    const T = 0.35 + from.distanceTo(tgt) * 0.02;
    const id = (teeR.n = (teeR.n || 0) + 1);
    shrooms.push({ id, obj: g, pos: g.position, from, to: tgt.clone(), t: 0, T, armT: R.arm, flying: true });
    netEv({ k: 'shroom', id, from: [r2(from.x), r2(from.y), r2(from.z)], to: [r2(tgt.x), 0, r2(tgt.z)], T: r2(T) });
    if (shrooms.length > R.max) { const old = shrooms.shift(); scene.remove(old.obj); netEv({ k: 'shroomx', id: old.id }); }
    sfx('plant', { vol: 0.6 });
    vo('voR', { chance: 0.35 });
  });
}
function explodeShroom(s) {
  const R = CFG.r;
  scene.remove(s.obj);
  netEv({ k: 'shroomx', id: s.id });
  boom(s.pos.clone().setY(0.4), R.radius, 0x7bd43a, { scorch: false, smoke: false });
  glow(s.pos.clone().setY(1.2), 0x9a4fd0, R.radius * 1.6, 0.4);
  // đám mây độc lơ lửng
  emit(s.pos.clone().setY(0.6), { type: 'smoke', n: 26, color: 0x6aa83a, color2: 0x7a4aa0, speed: R.radius * 1.6, up: 0.6, grav: -0.3, life: [1.4, 2.4], size: 1.2, sizeEnd: 2.6, drag: 2.5, alpha: 0.5, spin: 0.6 });
  emit(s.pos.clone().setY(0.6), { n: 20, color: 0xb6ff6a, color2: 0xc07aff, speed: R.radius * 1.4, up: 1, life: [0.8, 1.6], size: 0.3, drag: 2 });
  decal(s.pos, R.radius, TEX.glow, 0x7bd43a, 2.2, { add: true, opacity: 0.5 });
  sfx('puff', { pos: s.pos.clone() });
  let n = 0;
  for (const e of enemies) {
    if (e.dying || horizDist(e.pos, s.pos) > R.radius + e.def.r) continue;
    damageEnemy(e, R.damage, false, 'NẤM ');
    poison(e, R.dps, R.poisonT);
    e.slowT = Math.max(e.slowT, R.slow);
    n++;
  }
  if (n) vo('voRHit', { chance: 0.5 });
}
function updateTeemo(dt) {
  const R = CFG.r;
  P.atkBuffT = (P.atkBuffT || 0) - dt;
  if (P.stealthT > 0 && (P.stealthT -= dt) <= 0) { P.stealthT = 1e-6; breakStealth(); }
  // hồi lượt nấm
  if (P.shrooms < R.charges) { P.shroomT += dt; if (P.shroomT >= R.chargeT) { P.shroomT = 0; P.shrooms++; } } else P.shroomT = 0;
  // độc trên quái
  for (const e of enemies) {
    const ps = e.poison;
    if (!ps || e.dying) continue;
    ps.t -= dt; ps.acc += dt;
    if (ps.acc >= 0.5) { ps.acc -= 0.5; damageEnemy(e, ps.dps * 0.5, false, '☠'); }
    // bong bóng độc + hơi độc bốc lên
    if (Math.random() < dt * 10) emit(_ev.copy(e.pos).setY(e.pos.y + e.baseY * (0.5 + Math.random())), { n: 1, color: 0x8fe04a, color2: 0xb6ff6a, speed: 0.4, up: 1.4, life: [0.4, 0.8], size: 0.28, sizeEnd: 0.4, spread: e.def.r * 0.6 });
    if (Math.random() < dt * 3) emit(_ev, { type: 'smoke', n: 1, color: 0x5f9a30, speed: 0.3, up: 0.8, life: [0.8, 1.2], size: 0.6, sizeEnd: 1.4, alpha: 0.35 });
    if (ps.t <= 0) e.poison = null;
  }
  // nấm
  for (let i = shrooms.length - 1; i >= 0; i--) {
    const s = shrooms[i];
    if (s.flying) {
      s.t += dt;
      const k = Math.min(1, s.t / s.T);
      s.pos.lerpVectors(s.from, s.to, k);
      s.pos.y += 2.2 * 4 * k * (1 - k) * (1 - k * 0.3);
      s.obj.rotation.y += dt * 12;
      if (k >= 1) { s.flying = false; s.pos.copy(s.to); s.obj.scale.setScalar(1.3); }
      continue;
    }
    s.obj.scale.setScalar(THREE.MathUtils.lerp(s.obj.scale.x, 1, 1 - Math.exp(-8 * dt)));
    if ((s.armT -= dt) > 0) continue;
    if (Math.random() < dt * 1.5) emit(_ev.copy(s.pos).setY(0.45), { n: 1, color: 0xb6ff6a, speed: 0.2, up: 0.6, life: [0.6, 1], size: 0.25 }); // nấm đã gài: phát sáng nhẹ
    if (enemies.some((e) => !e.dying && horizDist(e.pos, s.pos) < R.trigger + e.def.r)) { shrooms.splice(i, 1); explodeShroom(s); }
  }
}

// =====================================================================
//  Master Yi
// =====================================================================
function yiAfterimage(a, b) {
  dashTrail(a, b, 0xd9ff6a, { y: 1.2, width: 1, T: 0.4 });
  glow(a.clone().setY(1.2), 0xd9ff6a, 2.2, 0.3);
}
function yiQ() {
  const Q = CFG.q;
  const swinging = P.state === 'lock' && gameTime - P.lastSwing < 0.6; // cho huỷ nhịp chém để dùng Q
  if (P.cd.q > 0 || (P.state !== 'loco' && !swinging)) return;
  const aim = aimHit().point;
  const near = enemies.filter((e) => !e.dying && horizDist(e.pos, P.pos) < Q.range);
  if (!near.length) { dmgNumber(P.pos.clone().setY(2.8), 'Không có mục tiêu', '#ccc', 16); return; }
  near.sort((a, b) => horizDist(a.pos, aim) - horizDist(b.pos, aim));
  const targets = near.slice(0, Q.hits);
  P.cd.q = Q.cd;
  const T = Q.hits * Q.step;
  P.invT = Math.max(P.invT, T + 0.35); // không bị đánh trúng khi đang lướt
  model.visible = false;
  sfx('qCast');
  vo('voQ');
  boom(P.pos.clone().setY(0.5), 1.4, 0xd9ff6a);
  lock(ANIM.idle, { dur: T + 0.02, fade: 0.05, onEnd: () => {
    model.visible = true;
    lock(ANIM.q, { speed: 1.4, fade: 0.05 });
  } });
  let last = null;
  for (let i = 0; i < Q.hits; i++) {
    after(i * Q.step + 0.02, () => {
      if (P.state === 'dead') return;
      let e = targets[i % targets.length];
      if (e.dying) e = targets.find((o) => !o.dying) || enemies.find((o) => !o.dying && horizDist(o.pos, P.pos) < Q.range);
      if (!e) return;
      const from = P.pos.clone();
      const a = Math.random() * Math.PI * 2, d = e.def.r + 0.8;
      P.pos.set(e.pos.x + Math.cos(a) * d, 0, e.pos.z + Math.sin(a) * d);
      pushOut(P.pos, CFG.player.radius);
      P.yaw = Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
      yiAfterimage(from, P.pos);
      slashFx(e.pos, Math.random() * Math.PI * 2, 2.4, 0xd9ff6a, 0.7, e.baseY + 0.4, { tilt: (Math.random() - 0.5) * 2.4, width: 0.3 });
      magicBurst(e.pos.clone().setY(e.pos.y + e.baseY), 0xd9ff6a, 0.8);
      damageEnemy(e, Q.damage + (HOOKS.masteryi.bonusDmg() || 0), true, 'α ');
      sparks(e.pos.clone().setY(e.baseY), 0xd9ff6a, 6);
      sfx('qHit', { minGap: 0.02 });
      sfx('blink', { vol: 0.4, minGap: 0.02 });
      shake(0.08);
      last = e;
    });
  }
}
let yiLight = null;
function yiE() {
  if (P.cd.e > 0 || P.state === 'dead' || P.state === 'air') return;
  P.cd.e = CFG.e.cd;
  P.wujuT = CFG.e.dur;
  sfx('power', { vol: 0.6 });
  vo('voE');
  magicBurst(muzzleWorld(), CFG.e.color, 1.2);
  emit(P.pos.clone().setY(1), { n: 14, color: CFG.e.color, color2: 0xffffff, speed: 3, up: 2, life: [0.4, 0.7], size: 0.3, spread: 0.5 });
}
function yiMeditate() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  P.cd.jump = CFG.jump.cd;
  P.medT = CFG.jump.dur;
  stopSnd(P.lockSnd);
  P.lockSnd = sfx('hum', { vol: 0.6 });
  vo('voW', { chance: 0.8 });
  lock(ANIM.jump, { cancel: true, fade: 0.1, onEnd: () => lock(ANIM.jumpLoop, { cancel: true, loop: true, dur: Math.max(0.1, P.medT) }) });
}
function yiR() {
  if (P.cd.r > 0 || P.state === 'dead') return;
  P.cd.r = CFG.r.cd;
  P.hasteT = CFG.r.dur; // P.hasteT: chạy nhanh + đánh nhanh (CFG.q.moveMult / rateMult)
  boom(P.pos.clone().setY(0.4), 2.6, 0xffd34a, { scorch: false });
  pillar(P.pos, 0xffd34a, 6, 1.1, 0.8);
  sfx('power', { vol: 0.9 });
  vo('voR');
  banner('CHIẾN BINH WUJU', 1.2);
}
function updateYi(dt) {
  P.wujuT = (P.wujuT || 0) - dt;
  if (P.state === 'dead') { model.visible = true; P.medT = 0; }
  // kiếm Wuju: kiếm phát sáng vàng, vệt chém đổi màu
  if (!yiLight) { yiLight = new THREE.PointLight(CFG.e.color, 0, 5); (model.getObjectByName('Sword') || model).add(yiLight); }
  yiLight.intensity = P.wujuT > 0 ? 6 + Math.sin(gameTime * 20) * 2 : 0;
  CFG.attack.color = P.wujuT > 0 ? CFG.e.color : 0xc6ff7a;
  if (P.wujuT > 0 && Math.random() < dt * 40) emit(muzzleWorld(), { n: 1, color: CFG.e.color, color2: 0xffffff, speed: 0.4, life: [0.15, 0.3], size: 0.3, sizeEnd: 0.05 }); // kiếm Wuju để lại vệt sáng
  // thiền: hồi máu khi còn đang khoá trong anim thiền
  if (P.medT > 0) {
    const meditating = P.state === 'lock' && (P.anim === ANIM.jump || P.anim === ANIM.jumpLoop);
    if (!meditating) P.medT = 0;
    else {
      P.medT -= dt;
      P.hp = Math.min(CFG.player.hp, P.hp + (CFG.player.hp * CFG.jump.heal * dt) / CFG.jump.dur);
      if (Math.random() < dt * 14) emit(_ev.copy(P.pos).setY(0.2), { n: 1, color: 0xffe9a0, color2: 0xfff6d0, speed: 0.2, up: 1.6, life: [0.7, 1.2], size: 0.25, spread: 0.9, flat: true });
      if (!P.medRune?.parent) P.medRune = decal(P.pos, 1.8, TEX.rune, 0xffd870, Math.max(0.3, P.medT + 0.3), { add: true, spin: 0.8, opacity: 0.85, follow: () => P.pos });
      if (P.medT <= 0) stopSnd(P.lockSnd);
    }
  }
  if (!(P.medT > 0) && P.medRune?.parent) { scene.remove(P.medRune); P.medRune = null; } // hết thiền: bỏ vòng rune
  // R: hào quang vàng
  if (P.hasteT > 0 && Math.random() < dt * 24) emit(_ev.copy(P.pos).setY(0.2 + Math.random() * 0.6), { n: 1, color: 0xffd34a, color2: 0xff9a2a, speed: 0.3, up: 2.4, grav: -1, life: [0.35, 0.6], size: 0.35, sizeEnd: 0.05, spread: 0.5 }); // hào quang vàng bốc lên
}

// =====================================================================
//  Ambessa
// =====================================================================
// cho huỷ nhịp chém thường để dùng skill (không huỷ skill đang cast)
function ambCanCast() {
  if (P.state === 'loco') return true;
  return P.state === 'lock' && P.lastSwing > (P.ambCastT ?? -9) && gameTime - P.lastSwing < 0.6;
}
// nội tại Bước Chó Săn (Q, R): sau khi skill trúng (delay giây), ấn phím di chuyển thì lướt theo hướng đó
function ambReady(slot, delay = 0) {
  P.ambDashT = CFG.attack.dashT + delay;
  P.ambDashFrom = gameTime + delay;
  P.ambDashAnim = ANIM.dash[slot];
}
// lướt mặt đất tới dir*dist trong T giây (dùng state 'air' độ cao thấp), onLand chạy khi chạm đích
function ambDash(dir, dist, T, anim, speed, onLand) {
  const from = P.pos.clone().setY(0);
  const to = from.clone().addScaledVector(dir, dist);
  pushOut(to, CFG.player.radius);
  P.yaw = Math.atan2(dir.x, dir.z);
  P.state = 'air';
  P.onLockEnd = null;
  P.lockCancel = false;
  P.lunge = null;
  P.air = { from: P.pos.clone(), to, t: 0, T, h: 0.12, onLand: () => { ambTrail(from, P.pos); onLand?.(); } };
  P.anim = anim;
  playFull(anim, { loop: false, speed, restart: true, fade: 0.05 });
  sfx('dashCast', { vol: 0.8 });
}
// khoá ngắn sau khi đáp (di chuyển thì huỷ)
function ambLandLock(T) {
  P.state = 'lock';
  P.lockT = P.lockTotal = T;
  P.lockCancel = true;
  P.onLockEnd = null;
}
function ambPassiveDash() {
  const A = CFG.attack;
  P.ambDashT = 0;
  const dir = moveInput().clone().normalize();
  const anim = P.ambDashAnim;
  ambDash(dir, A.dashDist, A.dashTime, anim, dur(anim) / (A.dashTime + 0.45), () => {
    P.ambEmpT = A.empT; // nhát đánh kế được cường hoá
    ambLandLock(0.12);
  });
}
function ambTrail(a, b, color = 0xff6a3a) {
  dashTrail(a, b, color, { y: 1.1, width: 0.9, T: 0.35 });
  emit(a.clone().setY(0.2), { type: 'smoke', n: 6, color: 0x8a7a68, speed: 2.5, flat: true, up: 0.6, life: [0.4, 0.7], size: 0.6, sizeEnd: 1.5, alpha: 0.45 });
}
// quái trong hình quạt trước mặt
function ambCone(range, arc) {
  return enemies.filter((e) => {
    if (e.dying) return false;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > range + e.def.r) return false;
    return d < e.def.r + 0.6 || Math.abs(wrapAngle(Math.atan2(dx, dz) - P.yaw)) <= arc;
  });
}
function ambQ() {
  const Q = CFG.q;
  if (P.cd.q > 0 || !ambCanCast()) return;
  P.ambCastT = gameTime;
  P.yaw = aimYaw();
  const fwd = fwdOf(P.yaw);
  if (P.ambQ2T > 0) {
    // Q2: đập đất theo đường thẳng
    P.ambQ2T = 0;
    P.cd.q = Q.cd;
    const sp = 1.5;
    lock(ANIM.q2, { speed: sp, dur: dur(ANIM.q2) / sp, fade: 0.05 });
    sfx('q2Cast');
    vo('voQ2', { chance: 0.7 });
    after(Q.q2Hit / sp, () => {
      if (P.state === 'dead') return;
      const o = P.pos.clone().setY(0);
      for (let i = 1; i <= 4; i++) after(i * 0.04, () => groundSlam(o.clone().addScaledVector(fwd, (Q.q2Range * i) / 4).setY(0.3), 1.3, 0xff7a3a, { T: 2 }));
      const hits = lineHit(o, fwd, Q.q2Range, Q.q2Width);
      for (const e of hits) { damageEnemy(e, Q.q2Damage); e.slowT = Math.max(e.slowT, Q.slow); sparks(e.pos.clone().setY(e.baseY), 0xff7a3a, 5); }
      shake(0.2);
      if (hits.length) sfx('q2Hit');
    });
    ambReady('q2', Q.q2Hit / sp);
    return;
  }
  // Q1: quét hình quạt, mép ngoài sát thương cao hơn; trúng thì mở Q2
  P.cd.q = Q.cd;
  const sp = 1.5;
  lock(ANIM.q, { speed: sp, dur: dur(ANIM.q) / sp, fade: 0.05 });
  sfx('q1Cast');
  vo('voQ1', { chance: 0.7 });
  after(Q.q1Hit / sp, () => {
    if (P.state === 'dead') return;
    slashFx(P.pos, P.yaw, Q.range, 0xff8a4a, Q.arc, 1.3, { width: 0.35, tilt: 0.15 });
    slashFx(P.pos, P.yaw, Q.range * 0.8, 0xffd080, Q.arc * 0.9, 1.2, { width: 0.2, tilt: 0.15, sparks: false });
    const hits = ambCone(Q.range, Q.arc);
    let sweet = false;
    for (const e of hits) {
      const s = horizDist(e.pos, P.pos) > Q.range * Q.sweet;
      sweet ||= s;
      damageEnemy(e, Q.damage * (s ? Q.sweetMult : 1), s);
      sparks(e.pos.clone().setY(e.baseY), s ? 0xffe14a : 0xff8a4a, 4);
    }
    if (!hits.length) return;
    shake(0.1);
    sfx(sweet ? 'q1Sweet' : 'q1Hit');
    sfx('qReady', { vol: 0.6 });
    P.ambQ2T = Q.recast;
    P.cd.q = Math.min(P.cd.q, 0.4);
  });
  ambReady('q', Q.q1Hit / sp);
}
function ambE() {
  const E = CFG.e;
  if (P.cd.e > 0 || !ambCanCast()) return;
  P.cd.e = E.cd;
  P.ambCastT = gameTime;
  P.yaw = aimYaw();
  const sp = 1.3;
  const spin = (i) => {
    if (P.state === 'dead') return;
    slashFx(P.pos, P.yaw + i * Math.PI, E.radius, 0xff6a3a, Math.PI, 1.1, { tilt: 0, width: 0.4, T: 0.3 });
    emit(P.pos.clone().setY(0.2), { type: 'smoke', n: 8, color: 0x8a7a68, speed: 4, flat: true, life: [0.4, 0.7], size: 0.6, sizeEnd: 1.4, alpha: 0.4 });
    const hits = enemies.filter((e) => !e.dying && horizDist(e.pos, P.pos) < E.radius + e.def.r);
    for (const e of hits) { damageEnemy(e, E.damage); e.slowT = Math.max(e.slowT, E.slow); sparks(e.pos.clone().setY(e.baseY), 0xff6a3a, 3); }
    if (hits.length) { sfx('eHit'); shake(0.07); }
  };
  sfx('eCast');
  vo('voE', { chance: 0.6 });
  // xoay lần 1 tại chỗ -> lướt theo phím di chuyển (không ấn thì theo hướng đang quay) -> xoay lần 2 khi đáp
  lock(ANIM.e, { speed: sp, dur: E.spin1, fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    const inp = moveInput();
    const dir = inp.lengthSq() > 0 ? inp.clone().normalize() : fwdOf(P.yaw);
    const anim = ANIM.dash.e;
    // anim lướt sau E: vòng xoay ở khung ~14 -> canh cho trùng lúc đáp
    ambDash(dir, E.dashDist, E.dashT, anim, E.spin2Frame / 30 / (E.dashT + 0.03), () => {
      spin(1);
      ambLandLock(0.25);
    });
  } });
  after(E.hit1 / sp, () => spin(0));
}
function ambW() {
  const J = CFG.jump;
  if (P.cd.jump > 0 || !ambCanCast()) return;
  P.cd.jump = J.cd;
  P.ambCastT = gameTime;
  P.yaw = aimYaw();
  P.ambParryT = J.parry;
  P.ambParried = false;
  // vận sức (thủ thế) = phần đầu Spell2, hết thì lướt tới trước rồi đập
  lock(ANIM.jump, { dur: J.parry, speed: J.windFrame / 30 / J.parry, fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    const dir = fwdOf(aimYaw());
    const anim = ANIM.dash.jump;
    // anim lướt sau W: nhát đập ở khung ~12 -> canh cho trùng lúc đáp
    ambDash(dir, J.dashDist, J.dashT, anim, J.slamFrame / 30 / (J.dashT + 0.03), () => {
      wSlam();
      ambLandLock(0.3);
    });
  } });
  sfx('wCast');
  // vòng khiên quanh người trong lúc thủ thế
  const shield = new THREE.Mesh(bubble.geometry, bubbleMat(0xffb070));
  addFx(shield, J.parry + J.dashT, (k) => {
    shield.position.copy(P.pos).setY(1.3);
    shield.scale.set(1.3, 1.6, 1.3);
    shield.material.uniforms.uT.value = gameTime;
    shield.material.uniforms.uColor.value.set(P.ambParried ? 0xffd040 : 0xffb070);
    shield.material.uniforms.uOp.value = (P.ambParried ? 1 : 0.6) * (1 - k * k);
  });
  const wSlam = () => {
    if (P.state === 'dead') return;
    const big = P.ambParried;
    const c = P.pos.clone().setY(0).addScaledVector(fwdOf(P.yaw), 1.5);
    groundSlam(c.clone().setY(0.3), J.radius, big ? 0xffd040 : 0xff7a3a);
    shake(big ? 0.3 : 0.15);
    sfx(big ? 'wReleaseBig' : 'wRelease');
    if (big) vo('voW');
    const hits = enemies.filter((e) => !e.dying && horizDist(e.pos, c) < J.radius + e.def.r);
    for (const e of hits) damageEnemy(e, J.damage * (big ? J.parryMult : 1), big);
    if (hits.length) sfx('wHit');
  };
}
function ambR() {
  const R = CFG.r;
  if (P.cd.r > 0 || !ambCanCast()) return;
  const aim = aimHit().point;
  const near = enemies.filter((e) => !e.dying && horizDist(e.pos, P.pos) < R.range);
  if (!near.length) { dmgNumber(P.pos.clone().setY(2.8), 'Không có mục tiêu', '#ccc', 16); return; }
  near.sort((a, b) => horizDist(a.pos, aim) - horizDist(b.pos, aim));
  const tgt = near[0];
  P.cd.r = R.cd;
  P.ambCastT = gameTime;
  const dir = new THREE.Vector3(tgt.pos.x - P.pos.x, 0, tgt.pos.z - P.pos.z);
  const dist = Math.max(0, dir.length() - tgt.def.r - 0.9);
  dir.normalize();
  P.yaw = Math.atan2(dir.x, dir.z);
  P.invT = Math.max(P.invT, R.windup + R.slamT + 0.2);
  P.ambRT = R.windup + R.slamT + 0.2;
  tgt.rootT = Math.max(tgt.rootT, R.windup + R.slamT + R.stun);
  sfx('rCast');
  vo('voR');
  const from = P.pos.clone();
  // anim Spell4_Hit bắt đầu với Root lùi sau ~5m rồi lao tới -> đặt P.pos ở đích ngay đầu anim Hit
  lock(ANIM.rIn, { dur: R.windup, speed: dur(ANIM.rIn) / (R.windup * 1.2), fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    P.pos.copy(from).addScaledVector(dir, dist).setY(0);
    pushOut(P.pos, CFG.player.radius);
    ambTrail(from, P.pos);
    sfx('rSupp');
    if (!tgt.dying) P.yaw = Math.atan2(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z);
    const sp = 1.3;
    lock(ANIM.r, { speed: sp, dur: dur(ANIM.r) / sp, fade: 0.05 });
    after(R.slamT, () => {
      if (P.state === 'dead') return;
      const c = tgt.dying ? P.pos.clone().addScaledVector(fwdOf(P.yaw), 1.5) : tgt.pos.clone();
      c.y = 0;
      groundSlam(c.clone().setY(0.4), R.radius, 0xffa040, { T: 5 });
      shockwave(c, R.radius * 2.2, 0xffd080, 0.7, { opacity: 0.7 });
      shake(0.45);
      sfx('rEnd');
      sfx('wHit');
      damageEnemy(tgt, R.damage, true, 'R ');
      for (const e of enemies) {
        if (e.dying || e === tgt || horizDist(e.pos, c) > R.radius + e.def.r) continue;
        damageEnemy(e, R.splash);
        e.rootT = Math.max(e.rootT, R.stun);
      }
      ambReady('r');
    });
  } });
}
function updateAmbessa(dt) {
  P.ambDashT -= dt; P.ambParryT -= dt; P.ambRT -= dt; P.ambEmpT -= dt;
  // nội tại: ấn phím di chuyển sau Q/R -> lướt (huỷ được phần thu thế của Q/R)
  if (P.ambDashT > 0 && gameTime >= P.ambDashFrom && moving()) {
    const skillTail = P.state === 'lock' && [ANIM.q, ANIM.q2, ANIM.r].includes(P.anim);
    if (P.state === 'loco' || skillTail) ambPassiveDash();
  }
  // Q2 hết hạn mà chưa dùng: Q hồi lại phần lớn thời gian
  if (P.ambQ2T > 0) {
    P.ambQ2T -= dt;
    if (P.ambQ2T <= 0) P.cd.q = Math.max(P.cd.q, CFG.q.cd * 0.6);
  }
  if (P.ambDashT > 0 && Math.random() < dt * 25) emit(muzzleWorld(), { n: 1, color: 0xff8a4a, color2: 0xffd080, speed: 0.6, up: 1, life: [0.2, 0.4], size: 0.3 }); // sẵn sàng lướt
}

// ---------- Galio ----------
// dùng skill ngay cả khi đang trong nhịp đấm (huỷ phần thu tay), nhưng không huỷ skill khác
// cc = true (E, Space): dùng được cả khi đang bị choáng / hất tung -> giải khống chế
function galCanCast(cc = false) {
  if (P.galWOn) return false; // đang vận Khiên Durand
  if (P.state === 'loco') return true;
  if (cc && P.state === 'lock' && P.ccLock) {
    P.kup = null; P.pos.y = 0; P.stunT = 0;
    return true;
  }
  return P.state === 'lock' && P.lastSwing > (P.galCastT ?? -9) && gameTime - P.lastSwing < 0.6;
}
function galCast() {
  P.galCastT = gameTime; P.lunge = null;
  if (P.state === 'lock') endLock(true); // huỷ nhịp đấm / khống chế để Q, E vừa đi vừa cast
}
// sau khi thi triển: kháng khống chế thêm 2s (t = thời gian còn lại của skill)
function galCcAfter(t) { P.galCcT = Math.max(P.galCcT || 0, t + 2); }
// Q: 2 luồng gió từ 2 bên bay tới điểm ngắm, chạm đích thì thành lốc xoáy gây sát thương liên tục
function galQ() {
  const Q = CFG.q;
  if (P.cd.q > 0 || !galCanCast()) return;
  P.cd.q = Q.cd;
  galCast();
  const aim = aimHit().point.clone().setY(0);
  const dir = aim.clone().sub(P.pos).setY(0);
  let d = dir.length();
  if (d < 0.01) dir.copy(fwdOf(P.yaw));
  dir.normalize();
  d = THREE.MathUtils.clamp(d, 4, Q.range);
  const tgt = P.pos.clone().setY(0).addScaledVector(dir, d);
  P.yaw = Math.atan2(dir.x, dir.z);
  const sp = 1.2, T = dur(ANIM.q) / sp * 0.75;
  // chỉ thân trên ném gió, chân vẫn chạy được (đứng yên thì cả người cùng anim)
  upper.play(ANIM.q, { loop: false, speed: sp, restart: true, fade: 0.05 });
  if (!moving()) lower.play(ANIM.q, { loop: false, speed: sp, restart: true, fade: 0.05 });
  P.upperT = T;
  P.anim = ANIM.q;
  after(T, () => { if (P.state !== 'dead') galCcAfter(0); });
  sfx('qCast');
  vo('voQ', { chance: 0.7 });
  after(Q.windFrame / sp, () => {
    if (P.state === 'dead') return;
    sfx('qLaunch');
    const side = new THREE.Vector3(dir.z, 0, -dir.x);
    for (const s of [-1, 1]) {
      const from = P.pos.clone().setY(2.2).addScaledVector(side, s * 1.2);
      const to = tgt.clone().setY(1.0);
      const v = to.clone().sub(from);
      spawnProj({ owner: 'player', kind: 'gwind', pos: from, dir: v.clone().normalize(), speed: Q.windSpeed, radius: 0.6, dmg: Q.damage, color: 0x9fe8ff, range: v.length(), pierce: true, hitSet: new Set(), spinRing: true });
    }
    after(d / Q.windSpeed, () => galStorm(tgt));
  });
}
function galStorm(c) {
  const Q = CFG.q, n = Math.round(Q.storm / Q.tick);
  sfx('qStorm', { pos: c.clone() });
  shockwave(c.clone().setY(0.2), Q.stormR * 1.8, 0xbff4ff, 0.4);
  pillar(c.clone(), 0x9fe8ff, 5, Q.stormR * 0.7, Q.storm);
  decal(c, Q.stormR * 1.1, TEX.crack, 0x9fe8ff, Q.storm, { add: true, opacity: 0.6, fadeOut: 0.5 });
  for (let i = 0; i < n; i++) after(i * Q.tick, () => {
    emit(c.clone().setY(0.4), { type: 'smoke', n: 5, color: 0xcfefff, speed: 4, flat: true, up: 3, life: [0.4, 0.8], size: 0.7, sizeEnd: 1.8, alpha: 0.35, spin: 4, spread: Q.stormR * 0.5 });
    emit(c.clone().setY(1.5), { type: 'glow', n: 4, color: 0x9fe8ff, speed: 3, up: 2, life: [0.3, 0.5], size: 0.35, spread: Q.stormR * 0.6 });
    let hit = false;
    for (const e of enemies) {
      if (e.dying || horizDist(e.pos, c) > Q.stormR + e.def.r) continue;
      damageEnemy(e, Q.stormDps * Q.tick);
      hit = true;
    }
    if (hit && i % 3 === 0) sfx('qHit', { pos: c.clone(), vol: 0.6, minGap: 0.2 });
  });
}
// E (W trong LoL): vận sức giảm sát thương + miễn khống chế, thả ra làm choáng quái xung quanh
function galW() {
  const E = CFG.e;
  if (P.cd.e > 0 || !galCanCast(true)) return;
  P.cd.e = E.cd;
  galCast();
  P.galWT = E.channel;
  P.galWOn = true; // vận sức: vẫn đi được (anim spell2_idle / spell2_run qua hook locoAnim)
  galCcAfter(E.channel + 0.6);
  P.yaw = aimYaw();
  sfx('wCast');
  sfx('wOn', { vol: 0.7 });
  vo('voW', { chance: 0.6 });
  const shield = new THREE.Mesh(bubble.geometry, bubbleMat(0x9fe8ff));
  addFx(shield, E.channel, (k) => {
    shield.position.copy(P.pos).setY(1.7);
    shield.scale.set(1.8, 2.1, 1.8);
    shield.material.uniforms.uT.value = gameTime;
    shield.material.uniforms.uOp.value = 0.35 + 0.5 * k; // sáng dần tới lúc thả
  });
  const release = () => {
    P.galWT = 0;
    P.galWOn = false;
    if (P.state === 'dead') return;
    // thả khiên: đang chạy thì dùng bản vừa chạy vừa cast
    const mv = moving(), name = mv ? ANIM.eRunCast : ANIM.e;
    if (P.state === 'loco') {
      upper.play(name, { loop: false, restart: true, fade: 0.05 });
      if (!mv) lower.play(name, { loop: false, restart: true, fade: 0.05 });
      P.upperT = dur(name) * 0.85;
      P.anim = name;
    }
    galCcAfter(dur(name) * 0.85);
    const c = P.pos.clone().setY(0);
    groundSlam(c.clone().setY(0.3), E.radius, 0x7fd8ff);
    shockwave(c.clone().setY(0.4), E.radius * 2, 0xbff4ff, 0.5, { opacity: 0.8 });
    shake(0.2);
    sfx('wOff', { vol: 0.7 });
    let n = 0;
    for (const e of enemies) {
      if (e.dying || horizDist(e.pos, c) > E.radius + e.def.r) continue;
      damageEnemy(e, E.damage);
      e.rootT = Math.max(e.rootT, E.stun); // khiêu khích = đứng đơ, không đánh được
      e.blindT = Math.max(e.blindT, E.stun);
      sparks(e.pos.clone().setY(e.baseY), 0x9fe8ff, 4);
      n++;
    }
    if (n) { sfx('wHit'); dmgNumber(P.pos.clone().setY(3.8), 'Khiêu khích!', '#9fe8ff', 20); }
  };
  upper.play(ANIM.eIn, { loop: false, restart: true, fade: 0.05 });
  if (!moving()) lower.play(ANIM.eIn, { loop: false, restart: true, fade: 0.05 });
  P.upperT = 0.25;
  P.anim = ANIM.eIn;
  after(E.channel, release);
}
// Space (E trong LoL): lấy đà rồi lao tới, hất tung quái trên đường
function galE() {
  const J = CFG.jump;
  if (P.cd.jump > 0 || !galCanCast(true)) return;
  P.cd.jump = J.cd;
  galCast();
  galCcAfter(J.windup + J.T + 0.32); // miễn khống chế từ lúc lấy đà tới 2s sau khi đáp
  P.yaw = aimYaw();
  sfx('eCast');
  vo('voE', { chance: 0.6 });
  lock(ANIM.jumpIn, { dur: J.windup, speed: dur(ANIM.jumpIn) / (J.windup + 0.1), fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    const dir = fwdOf(P.yaw), from = P.pos.clone().setY(0);
    const to = from.clone().addScaledVector(dir, J.dist);
    pushOut(to, CFG.player.radius);
    const d = Math.max(0.5, to.distanceTo(from));
    P.state = 'air';
    P.onLockEnd = null; P.lockCancel = false; P.lunge = null;
    P.air = { from: P.pos.clone(), to, t: 0, T: J.T, h: 0.15, onLand: () => {
      dashTrail(from, P.pos, 0x7fd8ff, { y: 1.6, width: 1.3, T: 0.4 });
      lock(ANIM.jumpHit, { dur: 0.32, fade: 0.12 });
    } };
    P.anim = ANIM.jump;
    playFull(ANIM.jump, { loop: false, speed: dur(ANIM.jump) / (J.T + 0.1), restart: true, fade: 0.05 });
    sfx('eMove');
    emit(from.clone().setY(0.2), { type: 'smoke', n: 10, color: 0x8a8a90, speed: 4, flat: true, up: 0.8, life: [0.4, 0.8], size: 0.8, sizeEnd: 2, alpha: 0.5 });
    // quái trên đường lao: trúng lúc Galio đi ngang qua
    for (const e of lineHit(from, dir, d, J.width)) {
      const k = THREE.MathUtils.clamp(((e.pos.x - from.x) * dir.x + (e.pos.z - from.z) * dir.z) / d, 0, 1);
      after(k * J.T, () => {
        if (e.dying) return;
        damageEnemy(e, J.damage);
        knockupEnemy(e, J.knockup);
        sparks(e.pos.clone().setY(e.baseY), 0x9fe8ff, 6);
        sfx('eHit', { minGap: 0.1 });
        shake(0.08);
      });
    }
  } });
}
// R: bay lên rồi đáp xuống điểm ngắm, hất tung quái trong vùng. Không bị đánh trúng từ lúc bay
function galR() {
  const R = CFG.r;
  if (P.cd.r > 0 || !galCanCast()) return;
  const aim = aimHit().point.clone().setY(0);
  const dir = aim.clone().sub(P.pos).setY(0);
  let d = dir.length();
  if (d < 0.01) dir.copy(fwdOf(P.yaw));
  dir.normalize();
  d = THREE.MathUtils.clamp(d, 0, R.range);
  const tgt = P.pos.clone().setY(0).addScaledVector(dir, d);
  pushOut(tgt, CFG.player.radius);
  P.cd.r = R.cd;
  galCast();
  P.yaw = Math.atan2(dir.x, dir.z);
  P.galRT = R.rise + R.fly + 0.3;
  P.invT = Math.max(P.invT, P.galRT);
  sfx('rCast');
  sfx('rHover', { vol: 0.7 });
  vo('voR');
  // vòng báo hiệu chỗ đáp
  const ring = new THREE.Mesh(new THREE.RingGeometry(R.radius - 0.3, R.radius, 64), new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(tgt).setY(0.06);
  addFx(ring, R.rise + R.fly, (k) => { ring.material.opacity = 0.4 + 0.5 * k; ring.rotation.z += 0.02; });
  const land = () => {
    if (P.state === 'dead') return;
    lock(ANIM.r, { dur: dur(ANIM.r) * 0.7, fade: 0.05 });
    galCcAfter(dur(ANIM.r) * 0.7);
    const c = P.pos.clone().setY(0);
    groundSlam(c.clone().setY(0.4), R.radius, 0x7fd8ff, { T: 5 });
    shockwave(c.clone().setY(0.3), R.radius * 2.2, 0xbff4ff, 0.7, { opacity: 0.8 });
    lightFlash(c.clone().setY(2), 0x9fe8ff, 40, 14, 0.4);
    shake(0.5);
    sfx('rLand');
    sfx('rAoe');
    for (const e of enemies) {
      if (e.dying || horizDist(e.pos, c) > R.radius + e.def.r) continue;
      damageEnemy(e, R.damage, true, 'R ');
      knockupEnemy(e, R.knockup);
    }
  };
  lock(ANIM.rIn, { dur: R.rise, speed: dur(ANIM.rIn) / R.rise, fade: 0.05, onEnd: () => {
    if (P.state === 'dead') return;
    P.state = 'air';
    P.onLockEnd = null; P.lockCancel = false; P.lunge = null;
    P.air = { from: P.pos.clone(), to: tgt, t: 0, T: R.fly, h: 6, onLand: land };
    P.anim = ANIM.rFly;
    playFull(ANIM.rFly, { loop: false, speed: dur(ANIM.rFly) / R.fly, restart: true, fade: 0.1 });
    sfx('rDescent');
    emit(P.pos.clone().setY(0.2), { type: 'smoke', n: 14, color: 0x8a8a90, speed: 5, flat: true, up: 1, life: [0.5, 0.9], size: 0.9, sizeEnd: 2.4, alpha: 0.5 });
  } });
}
function updateGalio(dt) {
  P.galWT -= dt; P.galRT -= dt;
  P.galCcT = (P.galCcT || 0) - dt;
  if (P.galCcT > 0 && P.state !== 'dead' && Math.random() < dt * 10) emit(_ev.copy(P.pos).setY(P.pos.y + 0.3), { n: 1, color: 0x9fe8ff, color2: 0xffffff, speed: 0.4, up: 2.5, life: [0.4, 0.7], size: 0.22, spread: 0.9, flat: true }); // kháng khống chế
  const was = P.galPT > 0;
  P.galPT = (P.galPT ?? 0) - dt;
  if (was && P.galPT <= 0) sfx('pReady', { vol: 0.6 }); // nội tại sẵn sàng
  if (P.galPT <= 0 && P.state !== 'dead' && Math.random() < dt * 20) emit(muzzleWorld(), { n: 1, color: 0x7fd8ff, color2: 0xffffff, speed: 0.8, up: 1, life: [0.2, 0.4], size: 0.35 });
}

// =====================================================================
//  Heimerdinger: trụ H-28G, lựu đạn điện, tên lửa, turret tối thượng
// =====================================================================
const heimTurrets = [];
let heimN = 0;

function heimCast(name, speed = 1) {
  if (!moving()) { P.yaw = aimYaw(); lower.play(name, { loop: false, speed, restart: true, fade: 0.06 }); }
  upper.play(name, { loop: false, speed, restart: true, fade: 0.06 });
  P.upperT = dur(name) / speed;
  P.aimT = 0.6;
  P.anim = name;
}

function makeHeimTurret(pos, apex, local, id, owner = null) {
  if (!HEIM.base) return null;
  const obj = new THREE.Group();
  const mdl = SkeletonUtils.clone(HEIM.base);
  const k = apex ? 1.35 : 1;
  mdl.scale.setScalar(HEIM.scale * k);
  mdl.position.set(HEIM.offX * k, HEIM.lift * k, HEIM.offZ * k);
  mdl.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  obj.add(mdl);
  obj.position.set(pos.x, 0, pos.z);
  obj.rotation.y = apex ? P.yaw : aimYaw();
  scene.add(obj);
  let ring = null;
  if (apex) { // vòng sáng dưới trụ tối thượng
    ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.55, 40), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: ADD }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    obj.add(ring);
  }
  const mixer = new THREE.AnimationMixer(mdl);
  const acts = {};
  for (const n in HEIM.clips) acts[n] = mixer.clipAction(HEIM.clips[n]);
  acts.Idle1?.reset().play();
  if (acts.Spawn) { // trồi lên rồi mờ dần sang Idle1 (tuỳ chọn — model nào thiếu clip thì thôi)
    acts.Spawn.reset();
    acts.Spawn.setLoop(THREE.LoopOnce, 1);
    acts.Spawn.clampWhenFinished = true;
    acts.Spawn.play();
    if (acts.Idle1) acts.Spawn.crossFadeTo(acts.Idle1, Math.min(0.6, acts.Spawn.getClip().duration), false);
  } else acts.Idle1?.reset().play();
  const C0 = apex ? CFG.r : CFG.q;
  const C = (local || CHAMP?.id === 'heimerdinger') ? C0 : (apex
    ? { life: 28, hp: 700, rate: 0.4, atkRange: 12, damage: 55, color: 0xffb347, charge: 3.5, chargeMult: 2, chargeRange: 50 }
    : { life: Infinity, hp: 320, rate: 1.0, atkRange: 11, damage: 26, color: 0x7fe3ff, charge: 4.5, chargeMult: 2, chargeRange: 44 });
  const t = {
    id, owner, local, apex, obj, pos: obj.position, mixer, acts, ring,
    life: apex ? (C.life ?? 28) : Infinity, // Q: không hết hạn theo thời gian, chỉ mất khi bị phá
    hp: C.hp ?? 300, maxHp: C.hp ?? 300, r: apex ? 1.0 : 0.75, hitH: apex ? 2.4 : 1.8,
    atkT: 0.35, atkCd: C.rate, atkRange: C.atkRange, dmg: C.damage,
    color: C.color, tgt: null, atkBack: 0, dead: false, deadT: 0,
    chg: C.charge ?? 4, chgMax: C.charge ?? 4, chgMult: C.chargeMult ?? 2, chgRange: C.chargeRange ?? 44,
    muzzle: mdl.getObjectByName('Buffbone_Glb_Weapon_1'),
  };
  // thanh máu trụ
  const bw = apex ? 1.4 : 1.1;
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(bw + 0.08, 0.18), barBgMat);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(bw, 0.12).translate(bw / 2, 0, 0), new THREE.MeshBasicMaterial({ color: apex ? 0xffc35a : 0x7fe3ff, depthTest: false }));
  fg.position.x = -bw / 2; bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg); bar.position.y = apex ? 2.8 : 2.2; obj.add(bar);
  t.bar = bar; t.fg = fg; t.bw = bw;
  heimTurrets.push(t);
  return t;
}

function heimTurretDie(t) {
  if (t.dead) return;
  t.dead = true;
  t.deadT = 1.5;
  t.life = 0;
  t.hp = 0;
  if (t.bar) t.bar.visible = false;
  if (t.local) netEv({ k: 'heimtx', id: t.id });
  for (const k in t.acts) if (k !== 'Death') t.acts[k].stop();
  const a = t.acts.Death;
  if (a) { a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); }
  boom(t.pos.clone().setY(0.6), t.apex ? 2.2 : 1.5, t.apex ? 0xffb347 : 0x7fe3ff, { scorch: false });
  sfx('hit', { pos: t.pos.clone(), vol: 0.55 });
}

function damageHeimTurret(t, dmg) {
  if (!t || t.dead || !(dmg > 0)) return false;
  if (t.local) {
    t.hp -= dmg;
    dmgNumber(t.pos.clone().setY((t.hitH || 1.8) + 0.5), Math.round(dmg) + '', '#ffd0a0', 14);
    if (t.hp <= 0) heimTurretDie(t);
    return true;
  }
  // host chạy quái: báo chủ sở hữu trừ HP thật; host chỉ trừ bản sao để tránh spam
  if (NET.on && isHost() && t.owner) {
    const [oid, tid] = String(t.owner).split(':');
    netSend({ t: 'ev', to: oid, k: 'heimth', id: +tid, d: Math.round(dmg) });
    t.hp -= dmg;
    if (t.hp <= 0) { t.hp = 0; /* đợi chủ sở hữu gửi heimtx */ }
    return true;
  }
  return false;
}

function clearHeimTurrets(ownerPrefix, remoteOnly = false) {
  for (let i = heimTurrets.length - 1; i >= 0; i--) {
    const t = heimTurrets[i];
    if (remoteOnly && t.local) continue;
    if (ownerPrefix && !(t.owner || '').startsWith(ownerPrefix + ':')) continue;
    scene.remove(t.obj);
    t.mixer.stopAllAction();
    heimTurrets.splice(i, 1);
  }
}

function heimPlacePoint(maxRange) {
  const tgt = aimHit().point.setY(0);
  const d = tgt.clone().sub(P.pos).setY(0);
  if (d.length() > maxRange) tgt.copy(P.pos).setY(0).addScaledVector(d.normalize(), maxRange);
  pushOut(tgt, 0.75);
  return tgt;
}

function placeHeimTurret(apex, at = null) {
  const C = apex ? CFG.r : CFG.q;
  const tgt = at ? at.clone().setY(0) : heimPlacePoint(C.placeRange);
  pushOut(tgt, 0.75);
  const mine = heimTurrets.filter((t) => t.local && t.apex === apex && !t.dead);
  if (mine.length >= C.max) heimTurretDie(mine[0]); // bỏ trụ cũ nhất
  const id = ++heimN;
  const t = makeHeimTurret(tgt, apex, true, id);
  if (!t) { dmgNumber(P.pos.clone().setY(2.4), 'Trụ đang tải…', '#9fe8ff', 16); return; }
  netEv({ k: 'heimt', id, p: [r2(tgt.x), r2(tgt.z)], a: apex ? 1 : 0 });
  const col = apex ? 0xffb347 : 0x7fe3ff;
  boom(tgt.clone().setY(0.2), apex ? 2.6 : 1.7, col, { scorch: false, smoke: false });
  shockwave(tgt.clone().setY(0.08), apex ? 4 : 2.6, col, 0.45, { upright: true, from: 0.08 });
  emit(tgt.clone().setY(0.4), { n: 20, color: col, color2: 0xffffff, speed: 4, up: 3, life: [0.25, 0.55], size: 0.25, drag: 3 });
  sfx('deploy', { pos: tgt.clone(), vol: 0.75 });
}

function heimQ() {
  if (P.cd.q > 0 || P.state !== 'loco') return;
  P.cd.q = CFG.q.cd;
  heimCast(ANIM.q, 1.15);
  sfx('qCast', { vol: 0.5 });
  after(0.32, () => { if (P.state !== 'dead') placeHeimTurret(false); }); // khung vung tay của Spell1 (~11–13)
}

function heimGrenadeBoom(tgt) {
  const E = CFG.e;
  boom(tgt.clone().setY(0.45), E.radius, 0x9fe8ff, { scorch: false });
  shockwave(tgt.clone().setY(0.15), E.radius * 1.8, 0x9fe8ff, 0.5);
  emit(tgt.clone().setY(0.7), { type: 'star', n: 24, color: 0x9fe8ff, color2: 0xffffff, speed: 12, life: [0.2, 0.45], size: 0.3, drag: 2.5 });
  emit(tgt.clone().setY(0.5), { type: 'smoke', n: 14, color: 0x5f9fd0, speed: 4, up: 1, life: [0.5, 1], size: 0.8, sizeEnd: 2, alpha: 0.4 });
  sfx('eBoom', { pos: tgt.clone() });
  for (const e of enemies) {
    if (e.dying || horizDist(e.pos, tgt) > E.radius + e.def.r) continue;
    withSrc('skill', () => damageEnemy(e, E.damage, false, 'ĐIỆN '));
    e.slowT = Math.max(e.slowT, E.slow);
    if (!e.def.boss && !e.def.vb) e.rootT = Math.max(e.rootT, E.stun); // boss không bị tê liệt
  }
}

function heimE() {
  if (P.cd.e > 0 || P.state !== 'loco') return;
  P.cd.e = CFG.e.cd;
  heimCast(ANIM.e, 1.15);
  sfx('eCast', { vol: 0.6 });
  const tgt = heimPlacePoint(CFG.e.placeRange);
  after(0.34, () => { // khung ném của Spell3 (~10–13)
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    const T = CFG.e.delay + Math.min(0.35, from.distanceTo(tgt) * 0.012);
    const n = 9;
    for (let i = 0; i <= n; i++) {
      after((T * i) / n, () => {
        const k = i / n;
        const p = from.clone().lerp(tgt, k);
        p.y += Math.sin(Math.PI * k) * 4.2;
        glow(p, 0x9fe8ff, 1.05, 0.18);
        if (i === n) heimGrenadeBoom(tgt);
      });
    }
  });
}

function heimJump() {
  if (P.cd.jump > 0 || P.state !== 'loco') return;
  const J = CFG.jump;
  P.cd.jump = J.cd;
  heimCast(ANIM.jump, 1.2);
  after(0.22, () => { // khung giơ tay của Spell2 (~7–8)
    if (P.state === 'dead') return;
    const from = muzzleWorld();
    // quạt tên lửa: mỗi quả nhắm 1 điểm lệch ngang quanh điểm ngắm (giữ độ tản ổn định ở mọi cự ly)
    const ctr = aimHit().point.clone();
    const fwd = ctr.clone().sub(from).setY(0);
    if (fwd.lengthSq() < 0.01) fwd.set(0, 0, 1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    for (let i = 0; i < J.count; i++) {
      after(i * 0.045, () => {
        const k = (i - (J.count - 1) / 2) / Math.max(1, (J.count - 1) / 2);
        const tgt = ctr.clone().addScaledVector(right, k * J.side);
        const dir = tgt.sub(from).normalize();
        spawnProj({ owner: 'player', kind: 'hrocket', pos: from.clone(), dir, speed: J.speed, radius: 0.3, dmg: J.damage, color: J.color, range: J.range, label: 'TÊN LỬA ' });
        flash(from, J.color, 0.5);
        sfx('rocket', { vol: 0.45, minGap: 0.02 });
      });
    }
  });
}

function heimR() {
  if (P.cd.r > 0 || P.state !== 'loco') return;
  P.cd.r = CFG.r.cd;
  heimCast(ANIM.rIn, 1);
  sfx('rCast', { vol: 0.7 });
  const tgt = heimPlacePoint(CFG.r.placeRange);
  emit(P.pos.clone().setY(1.1), { n: 24, color: 0xffd27a, color2: 0xffffff, speed: 4, up: 4, life: [0.4, 0.8], size: 0.3, drag: 2 });
  after(0.45, () => { if (P.state !== 'dead') placeHeimTurret(true, tgt); });
}

function heimMuzzleWorld(t) {
  t.obj.updateMatrixWorld(true);
  return t.muzzle ? t.muzzle.getWorldPosition(new THREE.Vector3()) : t.pos.clone().setY(1.2);
}

function nearestHeimTurret(pos, maxR = Infinity) {
  let best = null, bd = maxR;
  for (const t of heimTurrets) {
    if (t.dead) continue;
    const d = horizDist(pos, t.pos) - (t.r || 0.75);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function creepHitHeimTurret(pos, reach, dmg) {
  const t = nearestHeimTurret(pos, reach);
  if (!t) return false;
  damageHeimTurret(t, dmg);
  return true;
}

// Tia tụ lực: xuyên mọi mục tiêu trên đường bay, sát thương ×chgMult
function heimChargeShot(t) {
  const from = heimMuzzleWorld(t);
  const tgt = t.tgt;
  // bắn ngang ở độ cao ngực mục tiêu để tia xuyên qua cả hàng quái phía sau
  const y = tgt.pos.y + (tgt.def.h ?? 1) * 0.5;
  const dir = tgt.pos.clone().setY(0).sub(from.clone().setY(0));
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); else dir.normalize();
  spawnProj({
    owner: t.local ? 'player' : 'remote', kind: 'hbeam', pos: from.clone().setY(y), dir,
    speed: 62, radius: 0.55, dmg: t.local ? t.dmg * t.chgMult : 0,
    color: t.color, range: t.chgRange, pierce: true, hitSet: new Set(), label: 'TRỤ XUYÊN ',
  });
  flash(from, t.color, 0.85);
  emit(from, { type: 'star', n: 10, color: t.color, color2: 0xffffff, speed: 8, life: [0.15, 0.3], size: 0.3, drag: 3 });
  shockwave(t.pos.clone().setY(0.1), t.apex ? 3 : 2, t.color, 0.35);
  sfx('chargeShot', { pos: t.pos.clone(), vol: t.apex ? 0.75 : 0.6 });
}

function updateHeimTurrets(dt) {
  for (let i = heimTurrets.length - 1; i >= 0; i--) {
    const t = heimTurrets[i];
    t.mixer.update(dt);
    if (t.ring) t.ring.scale.setScalar(1 + Math.sin(gameTime * 3.2) * 0.08);
    if (t.dead) {
      t.deadT -= dt;
      if (t.deadT <= 0) { scene.remove(t.obj); t.mixer.stopAllAction(); heimTurrets.splice(i, 1); }
      continue;
    }
    if ((t.life -= dt) <= 0) { heimTurretDie(t); continue; }
    if (t.bar) { t.bar.quaternion.copy(camera.quaternion); t.fg.scale.x = Math.max(0.001, t.hp / t.maxHp); }
    // chọn mục tiêu gần nhất trong tầm
    let tgt = t.tgt;
    if (!tgt || tgt.dying || horizDist(tgt.pos, t.pos) > t.atkRange + tgt.def.r) {
      tgt = null;
      let bd = Infinity;
      for (const e of enemies) {
        if (e.dying) continue;
        const d = horizDist(e.pos, t.pos);
        if (d < t.atkRange + e.def.r && d < bd) { bd = d; tgt = e; }
      }
      t.tgt = tgt;
    }
    if (tgt) {
      const yaw = Math.atan2(tgt.pos.x - t.pos.x, tgt.pos.z - t.pos.z);
      t.obj.rotation.y = lerpAngle(t.obj.rotation.y, yaw, 1 - Math.exp(-9 * dt));
      // tụ lực: đếm ngược khi có mục tiêu, đầy thì phát kế tiếp là tia xuyên ×2
      t.chg -= dt;
      if (t.chg < 1.1 && t.chg > 0) {
        const from = heimMuzzleWorld(t);
        const k = 1 - t.chg / 1.1;
        if (Math.random() < dt * (12 + k * 18)) glow(from, t.color, 0.28 + k * 0.5, 0.18);
      }
      if (t.chg < 0.7 && t.chg + dt >= 0.7) sfx('charge', { pos: t.pos.clone(), vol: 0.35, minGap: 0.25 });
      const charged = t.chg <= 0;
      if ((t.atkT -= dt) <= 0 || charged) {
        t.atkT = t.atkCd;
        if (charged) {
          t.chg = t.chgMax;
          heimChargeShot(t);
        } else {
          const from = heimMuzzleWorld(t);
          spawnProj({
            owner: t.local ? 'player' : 'remote', kind: 'hbolt', pos: from, dir: new THREE.Vector3(0, 0, 1),
            speed: 40, radius: 0.28, dmg: t.local ? t.dmg : 0, color: t.color, range: 42, homing: tgt, label: 'TRỤ ',
          });
          flash(from, t.color, 0.5);
          sfx('turretShot', { pos: t.pos.clone(), vol: 0.4, minGap: 0.05 });
        }
        const a = t.acts.Attack1;
        if (a) {
          a.reset().setLoop(THREE.LoopOnce, 1);
          a.clampWhenFinished = true;
          a.play();
          if (t.acts.Idle1) a.crossFadeFrom(t.acts.Idle1, 0.1, false);
          t.atkBack = Math.min(0.7, t.atkCd * 0.8);
        }
      }
    } else {
      // không có mục tiêu: nạp lại dần
      t.chg = Math.min(t.chgMax, t.chg + dt);
    }
    if (t.atkBack > 0 && (t.atkBack -= dt) <= 0) {
      t.acts.Attack1?.stop();
      t.acts.Idle1?.reset().play();
    }
  }
}

// hook riêng từng tướng (đánh thường cận chiến, hạ quái, HUD)
const HOOKS = {
  galio: {
    update: updateGalio,
    // nội tại Cú Đấm Khổng Lồ: nhát đánh kế đập đất cả vùng
    beforeSwing: () => {
      if (P.galPT > 0) return {};
      const A = CFG.attack;
      P.galPT = A.passiveCd;
      sfx('pCast', { vol: 0.8 });
      vo('voP', { chance: 0.4 });
      return { name: ANIM.passive, mult: A.passiveMult, emp: true, aoe: A.passiveR };
    },
    dmgTaken: () => {
      if (!(P.galWT > 0)) return 1;
      sfx('wShield', { minGap: 0.25, vol: 0.6 });
      return 1 - CFG.e.reduce;
    },
    ccImmune: () => P.galWT > 0 || P.galRT > 0 || P.galCcT > 0,
    active: () => ({ e: P.galWT > 0 }),
    // Khiên Durand: vừa đi vừa vận, chậm lại, không đấm
    locoAnim: (a, mv) => (P.galWOn ? (mv ? ANIM.eRun : ANIM.eLoop) : a),
    moveMult: () => (P.galWOn ? 0.7 : 1),
    noAttack: () => P.galWOn || (P.upperT > 0 && (P.anim === ANIM.q || P.anim === ANIM.eIn)),
    passive: () => (P.galPT > 0 ? `Cú Đấm Khổng Lồ ${Math.ceil(P.galPT)}s` : 'Cú Đấm Khổng Lồ sẵn sàng!') + (P.galWT > 0 ? '  ·  Khiên Durand' : '') + (P.galCcT > 0 && !(P.galWT > 0) ? `  ·  Kháng khống chế ${P.galCcT.toFixed(1)}s` : ''),
  },
  ambessa: {
    update: updateAmbessa,
    // nội tại: nhát đánh đầu tiên sau khi lướt được cường hoá
    beforeSwing: () => {
      if (!(P.ambEmpT > 0)) return {};
      P.ambEmpT = 0;
      return { mult: CFG.attack.dashMult, emp: true };
    },
    dmgTaken: () => {
      if (P.ambParryT > 0) {
        sfx(P.ambParried ? 'wBlock' : 'wBlockBig', { minGap: 0.1 });
        if (!P.ambParried) dmgNumber(P.pos.clone().setY(3), 'Đỡ!', '#ffd040', 22);
        P.ambParried = true;
        return 1 - CFG.jump.reduce;
      }
      return 1;
    },
    ccImmune: () => P.ambParryT > 0 || P.ambRT > 0,
    active: () => ({ q: P.ambQ2T > 0, jump: P.ambParryT > 0 }),
    passive: () => [P.ambDashT > 0 ? 'Bước Chó Săn: ấn di chuyển để lướt!' : P.ambEmpT > 0 ? 'Nhát đánh cường hoá!' : 'Bước Chó Săn', P.ambQ2T > 0 ? `Q: Đập đất ${P.ambQ2T.toFixed(1)}s` : ''].filter(Boolean).join('  ·  '),
  },
  yasuo: {
    passive: () => { const st = gameTime <= P.qStackT ? P.qStacks : 0; return st >= 2 ? 'Q: Lốc xoáy sẵn sàng!' : `Bão kiếm ${st}/2`; },
  },
  tristana: { active: () => ({ q: P.hasteT > 0 }) },
  masteryi: {
    update: updateYi,
    // nội tại Song kiếm: mỗi nhát thứ N chém 2 lần
    beforeSwing: () => {
      P.yiHits = (P.yiHits || 0) + 1;
      if (P.yiHits % CFG.attack.passiveEvery === 0) return { name: ANIM.passive, double: true };
      return {};
    },
    bonusDmg: () => (P.wujuT > 0 ? CFG.e.bonus : 0),
    dmgTaken: () => (P.medT > 0 ? 1 - CFG.jump.reduce : 1),
    onKill: () => {
      if (P.hasteT > 0) { P.hasteT += CFG.r.killExtend; P.cd.q *= CFG.r.killQCut; }
    },
    active: () => ({ e: P.wujuT > 0, jump: P.medT > 0, r: P.hasteT > 0 }),
    passive: () => {
      const n = (P.yiHits || 0) % CFG.attack.passiveEvery;
      const parts = [n === CFG.attack.passiveEvery - 1 ? 'Song kiếm sẵn sàng!' : `Song kiếm ${n}/${CFG.attack.passiveEvery - 1}`];
      if (P.hasteT > 0) parts.push(`Wuju ${P.hasteT.toFixed(1)}s`);
      if (P.medT > 0) parts.push('Thiền định');
      return parts.join('  ·  ');
    },
  },
  teemo: {
    update: updateTeemo,
    active: () => ({ e: P.hasteT > 0, jump: P.stealthT > 0 }),
    passive: () => [P.stealthT > 0 ? `Tàng hình ${P.stealthT.toFixed(1)}s` : P.atkBuffT > 0 ? 'Phục kích: bắn nhanh!' : '', `Nấm ${P.shrooms}/${CFG.r.charges}`].filter(Boolean).join('  ·  '),
    onAttack: breakStealth,
    onHit: (pr, e) => {
      if (pr.kind === 'shot' || pr.kind === 'blind') poison(e, CFG.attack.poisonDps, CFG.attack.poisonT);
      if (pr.kind === 'blind') { e.blindT = CFG.q.blind; dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 1.4), 'MÙ', '#d7ff4a', 20); }
    },
  },
  heimerdinger: {
    active: () => ({ r: heimTurrets.some((t) => t.local && t.apex && !t.dead) }),
    passive: () => {
      const q = heimTurrets.filter((t) => t.local && !t.apex && !t.dead).length;
      const r = heimTurrets.filter((t) => t.local && t.apex && !t.dead).length;
      return `Trụ ${q}/${CFG.q.max}${r ? '  ·  Turret tối thượng' : ''}`;
    },
  },
};
const atkRate = () => (P.hasteT > 0 ? CFG.q.rateMult || 1 : 1) * (P.atkBuffT > 0 ? CFG.jump.bonusRate || 1 : 1)
  * (1 + pct('as') + dynStat('as') / 100); // tốc đánh từ cấp / trang bị / lõi

const SKILLS = {
  tristana: { q: triQ, e: triE, jump: triJump, r: triR },
  yasuo: { q: yasQ, e: yasWall, jump: yasDash, r: yasR },
  teemo: { q: teeQ, e: teeE, jump: teeStealth, r: teeR },
  heimerdinger: { q: heimQ, e: heimE, jump: heimJump, r: heimR },
  masteryi: { q: yiQ, e: yiE, jump: yiMeditate, r: yiR },
  ambessa: { q: ambQ, e: ambE, jump: ambW, r: ambR },
  galio: { q: galQ, e: galW, jump: galE, r: galR },
};
const castQ = () => SKILLS[CHAMP.id].q();
const castE = () => SKILLS[CHAMP.id].e();
const castJump = () => SKILLS[CHAMP.id].jump();
const castR = () => SKILLS[CHAMP.id].r();

function castRecall() {
  if (P.cd.b > 0 || P.state !== 'loco') return;
  stopSnd(P.lockSnd);
  P.lockSnd = sfx('recall', { vol: 0.8 });
  vo('voRecall', { chance: 0.6 });
  lock(ANIM.recall, { dur: CFG.recall.time, cancel: true, recall: true, onEnd: () => {
    P.hp = CFG.player.hp;
    P.cd.b = 3;
    if (NET.on) placeAtSpawn(); else P.pos.copy(curSpawn()); // về bệ hồi sinh (Long Giới mở: bệ trong sảnh)
    boom(P.pos.clone().setY(1), 2.5, 0x59b3ff);
    dmgNumber(P.pos.clone().setY(2.6), 'Đầy máu!', '#7cf', 20);
    lock(ANIM.recallEnd, { cancel: true });
  } });
}
function emote(which) {
  if (P.state !== 'loco') return;
  stopSnd(P.lockSnd);
  P.lockSnd = sfx(which, { vol: 0.8 });
  if (which === 'dance') lock(ANIM.danceIn, { cancel: true, onEnd: () => lock(ANIM.dance, { cancel: true, loop: true, dur: Infinity }) });
  else lock(ANIM[which], { cancel: true });
}

// gọi kỹ năng; hồi chiêu tăng lên nghĩa là đã dùng thật -> báo cho lõi/trang bị (onCast)
const castSlot = (slot, fn) => () => {
  if (slot === 'r' && hasAug('basics')) return banner('Đơn Giản Hóa: không dùng được R', 1);
  const before = P.cd[slot];
  fn();
  if (P.cd[slot] > before + 0.01) progressCast(slot);
};
function onKey(code) {
  // đang mở bảng chọn lõi / cửa hàng: chỉ nhận phím của bảng đó
  // ESC: chỉ đóng cửa hàng, không khoá chuột lại (trình duyệt không cho khoá chuột từ phím ESC -> rơi về menu); bấm vào màn hình để chơi tiếp
  if (MODAL === 'shop') { if (code === 'KeyP') toggleShop(false); else if (code === 'Escape') toggleShop(false, false); return; }
  if (MODAL === 'aug') { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(code); if (i >= 0 && PR.offer?.[i]) chooseAug(PR.offer[i]); else if (code === 'KeyR') rerollAug(); return; }
  if (code === 'KeyP' && started && CHAMP) return toggleShop(true);
  if (code === 'KeyN' && started && CHAMP && PR.queue.length && P.state !== 'dead') return openAugPick();
  // phím Tab (bảng xem anim) đã tắt theo yêu cầu; bảng vẫn mở được bằng GAME.panel() khi debug
  if (code === 'KeyM') { VOL.mute = !VOL.mute; applyVol(); syncSettings(); banner(VOL.mute ? 'Tắt âm thanh' : 'Bật âm thanh', 0.8); return; }
  if (CINE.on) return; // đang chiếu cảnh mở cổng
  if (VC.on) { if (code === 'Space' || code === 'Enter' || code === 'Escape') skipVoidCine(); return; } // cảnh phim Hư Không
  if (code === 'KeyF' && started && CHAMP) return buyCookie(); // Bánh Quy Poro
  if (code === 'Enter' && P.state === 'dead') return respawn();
  if (code === 'Escape' && fallback) { fallback = false; $('start').classList.remove('hidden'); return; }
  if (!started || !CHAMP) return;
  ({
    KeyQ: castSlot('q', castQ), KeyE: castSlot('e', castE), Space: castSlot('jump', castJump), KeyR: castSlot('r', castR), KeyB: castRecall,
    Digit1: () => emote('dance'), Digit2: () => emote('laugh'), Digit3: () => emote('taunt'), Digit4: () => emote('joke'),
  })[code]?.();
}

// ---------- damage / death ----------
// trueDmg: sát thương chuẩn — bỏ qua mọi giảm sát thương (kỹ năng tướng, % giảm, lõi/trang bị onHurt), khiên vẫn đỡ
function hurtPlayer(dmg, { knock = false, stun = 0, trueDmg = false } = {}) {
  if (P.state === 'dead' || P.invT > 0 || DBG.god) return; // DBG.god: bảng debug F9
  if (!trueDmg) dmg *= HOOKS[CHAMP.id]?.dmgTaken?.() ?? 1;
  if (HOOKS[CHAMP.id]?.ccImmune?.() || DBG.noCC) { knock = false; stun = 0; } // miễn khống chế (Ambessa W/R, bảng debug)
  const raw = dmg;
  if (trueDmg) { if (P.shield > 0) { const a = Math.min(P.shield, dmg); P.shield -= a; dmg -= a; } }
  else dmg = progressHurt(dmg); // giảm sát thương / lõi / khiên
  P.hp -= dmg;
  P.lastHurt = gameTime;
  if (ABY.on && dmg > 0) abyHurtCor(dmg); // Lòng Hư Không: trúng đòn tăng Ăn Mòn
  dmgNumber(P.pos.clone().setY(P.pos.y + 2.5), dmg > 0.5 ? '-' + Math.round(dmg) : 'Khiên', dmg > 0.5 ? '#ff5a5a' : '#e8eef8', 20);
  $('hurt').style.opacity = 0.7;
  setTimeout(() => ($('hurt').style.opacity = 0), 120);
  if (P.recalling) endLock(true);
  if (P.hp <= 0 && !tryRevive()) return die();
  progressAfterHurt(raw);
  if (P.state === 'air') return;
  if (knock) {
    P.kup = { t: 0, T: 1.0 };
    lock(ANIM.knockIn, { dur: dur(ANIM.knockIn), fade: 0.05, onEnd: () => { lock(ANIM.knock, { dur: 1.0 - dur(ANIM.knockIn) + 0.25 }); P.ccLock = true; } });
    P.ccLock = true;
  } else if (stun > 0) {
    lock(ANIM.stunned, { dur: stun, loop: true, fade: 0.08 });
    P.ccLock = true;
    P.stunT = gameTime + stun; // sao bay quanh đầu (updateStatusFx)
  }
}
function die() {
  if (DBG.god) { P.hp = CFG.player.hp; return; } // bảng debug: bất tử (rơi vực, ăn mòn…)
  progressDeath();
  stopSnd(P.lockSnd);
  sfx('death');
  vo('voDeath');
  P.hp = 0;
  P.state = 'dead';
  P.kup = null;
  P.air = null;
  P.pos.y = 0;
  P.anim = ANIM.death;
  playFull(ANIM.death, { loop: false, restart: true, fade: 0.1 });
  $('dead').classList.remove('hidden');
  document.exitPointerLock();
  if (coopDown()) startDown(); // chơi chung: gục tại chỗ, chờ đồng đội cứu
}
// force: hết giờ gục (chơi chung) · here: được đồng đội cứu dậy tại chỗ
function respawn(force = false, here = false) {
  if (P.state !== 'dead') return;
  if (DOWN.on && DOWN.t > 0 && !force) return; // chơi chung: phải đợi cứu hoặc hết giờ
  const by = DOWN.by;
  endDown();
  $('dead').classList.add('hidden');
  P.hp = CFG.player.hp * (here ? REVIVE_HP : 1);
  if (!here) {
    if (NET.on) placeAtSpawn(); else P.pos.copy(curSpawn());
    for (const k in P.cd) P.cd[k] = 0;
  }
  P.invT = here ? 2 : 3;
  lock(ANIM.respawn, { fade: 0.1 });
  stopSnd(P.lockSnd);
  P.lockSnd = sfx('respawn');
  boom(P.pos.clone().setY(1), 3, here ? 0x7dff9a : 0x59b3ff);
  if (here && by) toast(`${by} đã cứu bạn!`, '#9f9');
  lockPointer();
}

// ---------- movement ----------
const _in = new THREE.Vector3();
function moveInput() {
  if (CINE.on) return _in.set(0, 0, 0);
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
  // forward = (-sin, -cos), right = (cos, -sin)
  _in.set(-sy * f + cy * r, 0, -cy * f - sy * r);
  if (_in.lengthSq() > 1) _in.normalize();
  return _in;
}
const moving = () => moveInput().lengthSq() > 0;
function wrapAngle(a) {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

// =====================================================================
//  Aim pose — chạy sau mixer.update: chân giữ anim đi, thân trên giữ anim bắn
// =====================================================================
const AIM = {
  maxLegOffset: 1.2,   // chân lệch tối đa so với hướng ngắm (rad ~70°)
  backAngle: 1.8,      // lệch hơn góc này -> coi là đi lùi
  backSpeed: 0.75,     // tốc độ khi đi lùi
  maxTwist: 1.4,       // thân trên xoay tối đa (rad)
  pitchScale: 0.9,     // cúi/ngửa theo camera
  pitchZero: 0.22,     // pitch camera ứng với ngắm ngang
};
const AP = { twist: 0, pitch: 0, w: 0, rootBone: null, spines: [], rootInterp: {}, gun: null, hand: null };
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _ID = new THREE.Quaternion();
const _ax = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function setupAimPose() {
  AP.rootBone = model.getObjectByName('Root');
  AP.spines = ['Spine1', 'SpineMid', 'Spine2', 'Spine3'].map((n) => model.getObjectByName(n)).filter(Boolean);
  AP.gun = CHAMP.weapon ? model.getObjectByName(CHAMP.weapon.root) : null;
  AP.hand = CHAMP.weapon ? model.getObjectByName(CHAMP.weapon.hand) : null;
  AP.rootInterp = {};
  AP_SAVE.clear();
  for (const c of animList) {
    const t = c.tracks.find((t) => t.name === 'Root.quaternion');
    if (t) AP.rootInterp[c.name] = t.createInterpolant();
  }
}
function rotBoneWorld(bone, axisWorld, angle) {
  bone.parent.getWorldQuaternion(_qp);
  _ax.copy(axisWorld).applyQuaternion(_qp.invert());
  _qa.setFromAxisAngle(_ax, angle);
  bone.quaternion.premultiply(_qa);
}
// Mixer chỉ ghi xương khi giá trị anim đổi so với khung trước (vd anim dừng ở khung cuối) -> phần xoay
// cộng thêm của khung trước sẽ còn nguyên và bị cộng dồn (thân trên lộn vòng). Nên: nếu xương vẫn giữ
// đúng giá trị mình đã sửa thì trả về giá trị gốc của anim trước khi sửa tiếp.
const AP_SAVE = new Map(); // bone -> { base, mod } (quaternion + position)
function aimRestore(bones) {
  for (const b of bones) {
    let s = AP_SAVE.get(b);
    if (!s) AP_SAVE.set(b, (s = { bq: new THREE.Quaternion(), mq: new THREE.Quaternion(), bp: new THREE.Vector3(), mp: new THREE.Vector3(), ok: false }));
    if (s.ok && b.quaternion.equals(s.mq) && b.position.equals(s.mp)) { b.quaternion.copy(s.bq); b.position.copy(s.bp); }
    s.bq.copy(b.quaternion); s.bp.copy(b.position);
  }
}
function aimSave() { for (const [b, s] of AP_SAVE) { s.mq.copy(b.quaternion); s.mp.copy(b.position); s.ok = true; } }
function applyAimPose(dt) {
  if (!model || !AP.spines.length || P.state === 'dead') return;
  aimRestore(AP.gun ? [...AP.spines, AP.gun] : AP.spines);
  aimPoseInner(dt);
  aimSave();
}
function aimPoseInner(dt) {
  const spine1 = AP.spines[0];

  // 1) Thân trên đang chơi anim khác chân -> giữ đúng tư thế thân của anim bắn
  //    (Root thuộc nửa dưới nên phải bù xoay Root của anim bắn vào Spine1)
  //    Tính theo trọng số mọi anim thân trên đang chạy (lúc crossfade giữa 2 anim bắn không bị giật)
  if (upper.cur && AP.rootBone) {
    _qc.identity();
    let cum = 0;
    for (const name in upper.actions) {
      const act = upper.actions[name];
      const w = act.isScheduled() ? act.getEffectiveWeight() : 0;
      if (w < 0.001) continue;
      cum += w;
      const it = AP.rootInterp[name];
      if (it && name !== lower.curName) {
        const r = it.evaluate(act.time);
        _qb.set(r[0], r[1], r[2], r[3]);                          // Root của anim thân trên
        _qa.copy(AP.rootBone.quaternion).invert().multiply(_qb);  // Run^-1 * Attack
      } else _qa.identity();
      _qc.slerp(_qa, w / cum);
    }
    if (cum > 0) {
      _qc.slerp(_ID, 1 - Math.min(1, cum));
      spine1.quaternion.premultiply(_qc);
    }
  }

  // 2) Xoay + cúi thân trên về hướng ngắm
  const aiming = P.state === 'loco' && P.aimT > 0;
  const k = 1 - Math.exp(-14 * dt);
  AP.w += ((aiming ? 1 : 0) - AP.w) * k;
  const twistT = aiming ? THREE.MathUtils.clamp(wrapAngle(aimYaw() - P.yaw), -AIM.maxTwist, AIM.maxTwist) : 0;
  AP.twist += (twistT - AP.twist) * k;
  const pitchT = aiming ? THREE.MathUtils.clamp((cam.pitch - AIM.pitchZero) * AIM.pitchScale, -0.7, 0.7) : 0;
  AP.pitch += (pitchT - AP.pitch) * k;
  if (AP.w < 0.01) return;
  // súng rời: ghi lại vị trí súng so với tay trước khi xoay thân
  const gunFollow = AP.gun && AP.hand;
  if (gunFollow) {
    model.updateMatrixWorld(true);
    _m1.copy(AP.hand.matrixWorld).invert().multiply(AP.gun.matrixWorld); // hand^-1 * gun
  }
  const n = AP.spines.length;
  const ay = aimYaw();
  const pitchAxis = new THREE.Vector3(Math.cos(ay), 0, -Math.sin(ay)); // up × hướng ngắm
  for (const b of AP.spines) {
    rotBoneWorld(b, UP, (AP.twist * AP.w) / n);
    rotBoneWorld(b, pitchAxis, (AP.pitch * AP.w) / n);
  }
  if (gunFollow) {
    model.updateMatrixWorld(true);
    _m2.copy(AP.gun.parent.matrixWorld).invert().multiply(AP.hand.matrixWorld).multiply(_m1);
    _m2.decompose(AP.gun.position, AP.gun.quaternion, AP.gun.scale);
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function updatePlayer(dt) {
  for (const k in P.cd) P.cd[k] = Math.max(0, P.cd[k] - dt * cdRate(k)); // cdRate: điểm hồi kỹ năng
  P.atkCd -= dt; P.upperT -= dt; P.aimT -= dt; P.hasteT -= dt; P.invT -= dt;
  if (P.state === 'dead') return;
  HOOKS[CHAMP.id]?.update?.(dt);
  if (gameTime - P.lastHurt > 5) P.hp = Math.min(CFG.player.hp, P.hp + CFG.player.regen * dt);

  // knock-up vật lý
  if (P.kup) {
    P.kup.t += dt;
    const k = Math.min(1, P.kup.t / P.kup.T);
    P.pos.y = 4 * 1.8 * k * (1 - k);
    if (k >= 1) { P.kup = null; P.pos.y = 0; }
  }

  const inp = moveInput();
  const isMoving = inp.lengthSq() > 0;

  if (P.lunge) {
    P.lunge.t += dt;
    if (P.lunge.t < P.lunge.T && P.state === 'lock') {
      const v = (P.lunge.d / P.lunge.T) * dt;
      P.pos.x += Math.sin(P.yaw) * v;
      P.pos.z += Math.cos(P.yaw) * v;
      pushOut(P.pos, CFG.player.radius);
    } else P.lunge = null;
  }

  if (P.state === 'lock') {
    if (P.lockCancel && isMoving) endLock(true);
    else { P.lockT -= dt; if (P.lockT <= 0) endLock(false); }
    if (P.state === 'lock') { P.obj.rotation.y = P.yaw; return; }
  }

  if (P.state === 'air') {
    const a = P.air;
    a.t += dt;
    const k = Math.min(1, a.t / a.T);
    P.pos.lerpVectors(a.from, a.to, k);
    P.pos.y = 4 * a.h * k * (1 - k);
    P.obj.rotation.y = P.yaw;
    if (k >= 1 && a.onLand) {
      P.pos.y = 0;
      P.air = null;
      pushOut(P.pos, CFG.player.radius);
      a.onLand();
    } else if (k >= 1) {
      P.pos.y = 0;
      P.air = null;
      boom(P.pos.clone().setY(0.4), CFG.jump.radius, 0xffa040);
      sfx('boom', { vol: 0.7 });
      let landHits = 0;
      for (const e of enemies) {
        if (!e.dying && horizDist(e.pos, P.pos) < CFG.jump.radius + e.def.r) {
          damageEnemy(e, CFG.jump.damage);
          e.slowT = CFG.jump.slow;
          landHits++;
        }
      }
      if (landHits) vo('voWHit', { chance: 0.7 });
      P.state = 'lock';
      P.lockT = 0.3;
      P.lockCancel = false;
      P.onLockEnd = null;
    }
    return;
  }

  // ---- loco ----
  let speed = CFG.player.speed, anim = ANIM.run;
  if (P.hasteT > 0) { speed *= CFG.q.moveMult; anim = ANIM.runHaste; }
  if (keys.ShiftLeft || keys.ShiftRight) { speed = CFG.player.sprint * (P.hasteT > 0 ? 1.1 : 1); anim = ANIM.runFast; }
  else if (keys.KeyC || keys.ControlLeft) { speed = CFG.player.slow; anim = ANIM.runSlow; }
  if (P.upperT > 0) speed *= 0.8;
  const PH = HOOKS[CHAMP.id] || {};
  speed *= PH.moveMult?.() ?? 1; // vd Galio vận Khiên Durand: đi chậm lại

  // Hướng chân: chạy theo hướng di chuyển; khi đang ngắm thì chân lệch tối đa ~70° so với hướng ngắm,
  // đi lùi thì chân quay về hướng ngắm và chạy ngược anim (backpedal). Thân trên xoay bù về hướng ngắm.
  if (mouseDown && playing() && !CFG.attack.melee) P.aimT = Math.max(P.aimT, 0.4); // giữ chuột = luôn ngắm
  const aiming = P.aimT > 0;
  const mvYaw = Math.atan2(inp.x, inp.z);
  let legYaw = P.yaw, runDir = 1;
  if (aiming && isMoving) {
    const ay = aimYaw();
    let rel = wrapAngle(mvYaw - ay);
    if (Math.abs(rel) > AIM.backAngle) { rel = wrapAngle(rel - Math.PI); runDir = -1; speed *= AIM.backSpeed; }
    legYaw = ay + THREE.MathUtils.clamp(rel, -AIM.maxLegOffset, AIM.maxLegOffset);
  } else if (aiming) legYaw = aimYaw();
  else if (isMoving) legYaw = mvYaw;

  if (isMoving) {
    P.pos.addScaledVector(inp, speed * dt);
    P.idleT = 0;
  } else {
    P.idleT += dt;
    const alt = dur(ANIM.idleAlt);
    anim = P.idleT > 12 && P.idleT < 12 + alt ? ANIM.idleAlt : ANIM.idle;
    if (P.idleT >= 12 + alt) P.idleT = 0;
  }
  pushOut(P.pos, CFG.player.radius);
  anim = PH.locoAnim?.(anim, isMoving) ?? anim; // anim đi/đứng riêng khi đang vận skill (Galio E)

  P.yaw = lerpAngle(P.yaw, legYaw, 1 - Math.exp(-12 * dt));
  P.obj.rotation.y = P.yaw;

  const upperBusy = P.upperT > 0;
  const sp = isMoving ? runDir : 1;
  if (!(upperBusy && !isMoving)) lower.play(anim, { fade: 0.15, speed: sp });
  if (!upperBusy && upper.curName !== anim) { upper.play(anim, { fade: 0.2, speed: sp }); syncUpper(); }
  else if (!upperBusy && upper.cur) upper.cur.timeScale = sp;
  if (!upperBusy) P.anim = anim;

  if (mouseDown && playing() && !PH.noAttack?.()) tryAttack(isMoving);
}

// =====================================================================
//  Enemies
// =====================================================================
// Quái PvE = model trong assets/creeps (bãi quái rừng). anim: tên clip trong file .glb
const CREEPS = {
  wolf_mini: { file: 'assets/creeps/wolf_mini.glb', anim: { idle: 'SRU_MurkwolfMini_idle_aggro1.anm', run: 'Run_Base', attacks: ['Attack1_BASE', 'Attack2_BASE'], death: 'Death_Base', spawn: 'SRU_MurkwolfMini_spawn_left.anm' } },
  wolf: { file: 'assets/creeps/wolf.glb', anim: { idle: 'SRU_Murkwolf_idle_aggro1.anm', run: 'Run_Base', attacks: ['Attack1_BASE', 'Attack2_BASE'], pounce: 'SRU_Murkwolf_pounce.anm', death: 'SRU_Murkwolf_Death.anm', spawn: 'SRU_Murkwolf_spawn.anm' } },
  raptor_mini: { file: 'assets/creeps/raptor_mini.glb', anim: { idle: 'Idle_Aggro1', run: 'Run', attacks: ['Attack1', 'Attack2_BASE'], death: 'Death_Base', spawn: 'Spawn2' } },
  raptor: { file: 'assets/creeps/raptor.glb', anim: { idle: 'Idle_Aggro1', run: 'Run', attacks: ['Attack1', 'Attack2_BASE'], ranged: 'SRU_RazorBeak_ranged_attack3.anm', death: 'Death_Base', spawn: 'Spawn' } },
  krug_small: { file: 'assets/creeps/krug_small.glb', anim: { idle: 'Krug_Idle_Aggro2.anm', run: 'Run', attacks: ['Attack1_BASE', 'Attack2_BASE'], death: 'Death', spawn: null } }, // Spawn của krug lộn nhào
  krug: { file: 'assets/creeps/krug.glb', anim: { idle: 'Krug_Idle_Aggro2.anm', run: 'Run', attacks: ['Attack1', 'Attack2', 'Attack3'], death: 'Death', spawn: null } },
  // mini boss: Bùa Đỏ (Brambleback) + con nhỏ nó gọi ra, Bùa Xanh (Sentinel). Spawn gốc dài 4–5.7s nên bỏ
  red_mini: { file: 'assets/creeps/red_mini.glb', anim: { idle: 'SRU_RedMini_idle1_Aggro2.anm', run: 'Run', attacks: ['Attack1', 'Attack2'], death: 'SRU_RedMini_Death2.anm', spawn: 'SRU_RedMini_Spawn.anm' } },
  red: { file: 'assets/creeps/red.glb', anim: { idle: 'SRU_Red_Idle1_aggro.anm', run: 'Run', attacks: ['Attack1'], slam: 'Attack2', roar: 'SRU_Red_Idle_n2a.anm', death: 'Death', spawn: null } },
  // Siêu Lính (phe địch): ra khi người chơi phá trụ địch (destroyStruct)
  super_chaos: { file: 'assets/creeps/super_chaos.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['Attack1', 'Attack2'], death: 'superminion_red_death2.anm', spawn: null } },
  blue: { file: 'assets/creeps/blue.glb', anim: { idle: 'SRU_Blue_Idle_aggro.anm', run: 'Run', attacks: ['Attack1', 'Attack2'], wave: 'Attack3', cast: 'SRU_Blue_idle_n2a.anm', death: 'Death', spawn: null } },
};
// ai: melee (cắn) · pounce (vồ từ xa rồi cắn) · caster (bắn từ xa) · brute (đập đất, hất tung)
// h: chiều cao model (m), r: bán kính va chạm, runRef: tốc độ (m/s) ứng với anim chạy 1x
const ETYPES = {
  wolfling: { model: 'wolf_mini', ai: 'melee', hp: 55, speed: 5.0, r: 0.6, h: 1.25, dmg: 8, range: 1.9, atkCd: 1.0, color: 0x7f9cff, score: 10, runRef: 5 },
  raptorling: { model: 'raptor_mini', ai: 'melee', hp: 45, speed: 5.6, r: 0.5, h: 1.25, dmg: 7, range: 1.7, atkCd: 0.9, color: 0xff8a4a, score: 10, runRef: 6 },
  krugling: { model: 'krug_small', ai: 'melee', hp: 130, speed: 3.2, r: 0.8, h: 1.5, dmg: 12, range: 2.1, atkCd: 1.5, color: 0xb8a070, score: 20, runRef: 3 },
  wolf: { model: 'wolf', ai: 'pounce', hp: 170, speed: 4.6, r: 0.9, h: 1.9, dmg: 16, range: 2.4, atkCd: 1.3, pounce: { min: 4, max: 10, cd: 4, dmg: 14 }, color: 0x5a6cff, score: 30, runRef: 5 },
  raptor: { model: 'raptor', ai: 'caster', hp: 90, speed: 3.6, r: 0.7, h: 1.9, dmg: 10, range: 15, atkCd: 2.6, color: 0xff5030, score: 20, runRef: 4 },
  krug: { model: 'krug', ai: 'brute', hp: 320, speed: 2.4, r: 1.3, h: 2.9, dmg: 26, range: 3.4, atkCd: 3.0, color: 0xc0a060, score: 40, runRef: 2.5 },
  // con nhỏ do Bùa Đỏ gọi ra: thưởng ít (tránh nuôi exp)
  redling: { model: 'red_mini', ai: 'melee', hp: 50, speed: 4.6, r: 0.6, h: 1.35, dmg: 8, range: 1.9, atkCd: 1.1, color: 0xff5a3a, score: 4, runRef: 4.5 },
  // Siêu Lính: đấm rất đau + rất trâu, đi theo đường trụ vừa vỡ. fixed = máu / sát thương cố định (không theo đợt, không theo số người)
  //   combo: [anim, thời gian, mốc trúng] đấm liên tiếp (Attack1 trúng khung ~12–14/48, Attack2 ~9–12/48), xong nghỉ tới hết atkCd
  superm: { model: 'super_chaos', ai: 'melee', punch: true, fixed: true, hp: 10000, speed: 3.3, r: 1.2, h: 3.0, dmg: 300, range: 2.8, atkCd: 3.8, color: 0xff3a7a, score: 80, runRef: 3.5,
    combo: [['Attack1', 1.0, 0.28], ['Attack2', 1.0, 0.25]] },
  // mini boss (ai 'miniboss'): đánh thường atk = [anim, thời gian, mốc trúng] + 2 skill trong skills (xem MINI_SKILLS)
  //   cd: hồi chiêu · first: chờ lần đầu · range: chỉ dùng khi người chơi trong tầm này
  red: {
    model: 'red', ai: 'miniboss', mini: true, hp: 900, speed: 2.9, r: 1.5, h: 3.4, dmg: 22, range: 3.6, atkCd: 1.9, color: 0xff4a2a, score: 120, runRef: 3,
    atk: ['Attack1', 1.0, 0.31],
    skills: {
      slam: { fn: 'redSlam', cd: 7, first: 2.5, range: 5, radius: 5.5, mult: 1.6, tele: 0.65 },       // Đập Gai: vòng đỏ rồi hất tung
      summon: { fn: 'redSummon', cd: 13, first: 4, range: 30, count: 3, maxAlive: 6 },              // Gọi Bầy: gầm, gọi 3 Bùa Đỏ nhỏ
    },
  },
  blue: {
    model: 'blue', ai: 'miniboss', mini: true, hp: 800, speed: 2.7, r: 1.5, h: 4.2, dmg: 20, range: 3.8, atkCd: 2.0, color: 0x3a9cff, score: 120, runRef: 3,
    atk: ['Attack1', 1.2, 0.29],
    skills: {
      wave: { fn: 'blueWave', cd: 7, first: 2, range: 15, len: 17, width: 1.4, mult: 1.4, tele: 0.7 },  // Sóng Hư Không: dải đất nứt thẳng tới, hất tung
      orbs: { fn: 'blueOrbs', cd: 9, first: 5, range: 24, n: 5, spread: 0.7, mult: 0.6, stun: 0.5 },   // Cầu Mana: 2 loạt 5 quả cầu toả quạt, choáng nhẹ
    },
  },
};
for (const k in ETYPES) ETYPES[k].hover = 0;
const CREEP_GLTF = {};
async function loadCreeps() {
  await Promise.all(Object.entries(CREEPS).map(async ([id, c]) => {
    const g = await loader.loadAsync(c.file);
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
    // chiều cao tự nhiên trong tư thế idle -> để scale theo ETYPES.h
    const tmp = SkeletonUtils.clone(g.scene);
    const mx = new THREE.AnimationMixer(tmp);
    if (clips[c.anim.idle]) mx.clipAction(clips[c.anim.idle]).play();
    mx.update(0.01);
    tmp.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(tmp, true);
    CREEP_GLTF[id] = { scene: g.scene, clips, height: Math.max(0.05, box.max.y - Math.min(0, box.min.y)) };
  }));
}

const enemies = [];
const barBgMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthTest: false });
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

// =====================================================================
//  ĐỘ KHÓ THEO ĐỢT — quái mạnh dần để theo kịp người chơi (cấp + trang bị + lõi)
//  Ước lượng sức người chơi (kinh tế thật + build đồ, tính ở ngoài):
//    đợt 5 ≈ cấp 7, 2 đồ cơ bản, 1 lõi (DPS ×2) · đợt 10 ≈ cấp 19, 3–4 đồ lớn, 2 lõi (DPS ×12)
//    sau đợt 11 người chơi gần như chạm trần (cấp 20, đủ 6 ô) -> quái vẫn tăng nhưng chậm hơn:
//    chơi giỏi qua được ~đợt 15, sau đó là tường độ khó (game sinh tồn).
// =====================================================================
const DIFF = {
  // máu: ×1.25/đợt tới đợt 11, sau đó ×1.12/đợt — đợt 5 ×2.4 · 10 ×7.5 · 15 ×14.6 · 20 ×26
  hp: (n) => (n <= 11 ? Math.pow(1.25, n - 1) : Math.pow(1.25, 10) * Math.pow(1.12, n - 11)),
  dmg: (n) => 1 + 0.12 * (n - 1) + 0.008 * (n - 1) ** 2,  // sát thương: đợt 5 ×1.6 · 10 ×2.7 · 15 ×4.3 · 20 ×6.2
  speed: (n) => Math.min(1.3, 1 + 0.02 * (n - 1)),        // tốc chạy: tối đa +30%
  atkCd: (n) => Math.max(0.7, 1 - 0.02 * (n - 1)),        // nhịp đánh: nhanh dần, tối đa -30%
  spawnGap: (n) => Math.max(0.2, 0.45 - 0.02 * (n - 1)),  // khoảng cách ra quái
  // quái tinh anh: to hơn, viền vàng, thưởng ×3
  eliteFrom: 4, eliteChance: (n) => Math.min(0.3, 0.05 + 0.025 * (n - 4)),
  elite: { hp: 2.5, dmg: 1.5, size: 1.25, speed: 1.1, reward: 3, color: 0xffc23a },
  // đợt thủ lĩnh: mỗi 5 đợt thêm 1 con rất to (số con tăng sau đợt 10)
  miniFrom: 3, miniTypes: ['red', 'blue'], // luân phiên: đợt 3 Bùa Đỏ, 7 Xanh, 9 Đỏ…
  bossEvery: 5, boss: { type: 'krug', hp: 4, dmg: 2, size: 1.7, speed: 0.95, reward: 12, color: 0xff3a3a },
};
// tạo bản chỉ số riêng cho từng con (không sửa ETYPES dùng chung)
function scaledDef(type, n, rank) {
  const b = ETYPES[type], m = rank ? DIFF[rank] : { hp: 1, dmg: 1, size: 1, speed: 1, reward: 1 };
  if (b.fixed) return { ...b, rank }; // chỉ số cố định (Siêu Lính)
  const dm = DIFF.dmg(n) * m.dmg;
  return {
    ...b, rank,
    hp: b.hp * DIFF.hp(n) * m.hp,
    dmg: b.dmg * dm,
    pounce: b.pounce && { ...b.pounce, dmg: b.pounce.dmg * dm },
    speed: b.speed * DIFF.speed(n) * m.speed,
    atkCd: b.atkCd * DIFF.atkCd(n),
    h: b.h * m.size, r: b.r * m.size, range: b.range * (b.ai === 'caster' ? 1 : m.size),
    score: Math.round(b.score * m.reward),
    color: m.color ?? b.color,
  };
}

// bóng tròn giả dưới chân quái (dùng chung 1 vật liệu)
const BLOB_MAT = new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, (g) => { g.fillStyle = radial(g, 32, 32, 32, [[0, 'rgba(0,0,0,.55)'], [0.6, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, 64, 64); }),
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
});
const _frus = new THREE.Frustum(), _fm = new THREE.Matrix4(), _sph = new THREE.Sphere();
// o.ghost: bản sao quái của chủ phòng (máy khác trong phòng) — không chạy AI, vị trí/máu lấy từ chủ phòng
function makeEnemy(type, pos, n = 1, rank = null, o = {}) {
  const def = scaledDef(type, n, rank);
  if (o.maxHp) def.hp = o.maxHp;
  else if (NET.on && !def.fixed) def.hp *= coopHp(def); // chơi chung: máu theo số người
  const src = def.proc ? null : CREEP_GLTF[def.model], cdef = CREEPS[def.model] || { anim: {} }; // proc: quái phụ dựng bằng code (Long Giới)
  const root = new THREE.Group();
  root.position.copy(pos);
  // hitbox vô hình: dùng cho tia ngắm (raycast trên skinned mesh vừa chậm vừa sai)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(def.r, def.r, def.h, 10), hitMat);
  const baseY = def.h / 2;
  body.position.y = baseY;
  root.add(body);
  const model = def.proc ? procModel(def) : SkeletonUtils.clone(src.scene);
  if (src) model.scale.setScalar(def.h / src.height);
  const mats = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false; // quái dùng bóng tròn giả (đổ bóng thật = vẽ thêm 1 lượt skinned mỗi con, rất tốn khi đông)
    o.material = o.material.clone();
    mats.push(o.material);
  });
  root.add(model);
  const blob = new THREE.Mesh(PLANE, BLOB_MAT);
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  blob.scale.setScalar(def.r * 1.25 + 0.2);
  blob.renderOrder = 1;
  root.add(blob);
  // tinh anh / thủ lĩnh: ánh kim tự phát sáng nhẹ để dễ nhận ra
  if (rank) for (const m of mats) { m.emissive?.set(def.color); m.userData.rankGlow = rank === 'boss' ? 0.45 : 0.4; }
  const mixer = new THREE.AnimationMixer(model);
  const bar = new THREE.Group();
  const w = Math.max(1, def.r * 1.8);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, 0.16), barBgMat);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.1).translate(w / 2, 0, 0), new THREE.MeshBasicMaterial({ color: rank === 'boss' ? 0xff2a6a : def.mini ? 0xc85cff : rank === 'elite' ? 0xffc23a : 0xff4d4d, depthTest: false }));
  fg.position.x = -w / 2;
  bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg);
  bar.position.y = def.h + 0.45;
  root.add(bar);
  scene.add(root);
  const e = {
    type, def, root, body, model, mats, mixer, anims: cdef.anim, clips: src ? src.clips : {}, act: null, actName: '',
    baseY, bar, fg, pos: root.position,
    hp: def.hp, maxHp: def.hp, atkT: 1 + Math.random(), flashT: 0, slowT: 0, busyT: 0, pounceT: 2 + Math.random() * 2,
    kb: new THREE.Vector3(), rootT: 0, blindT: 0, poison: null, kupT: 0, kupTotal: 1, seed: Math.random() * 10, dying: false, dieT: 0, bomb: null, slam: null, leap: null,
    strafe: Math.random() < 0.5 ? 1 : -1,
    cast: null, skT: def.skills ? Object.fromEntries(Object.entries(def.skills).map(([k, sk]) => [k, sk.first])) : null,
  };
  body.userData.enemy = e;
  enemies.push(e);
  e.nid = o.nid ?? ++ENID.seq;
  e.ghost = !!o.ghost;
  e.n = n;
  if (e.ghost) e.nbuf = [];
  ENID.map.set(e.nid, e);
  if (NET.on && !e.ghost) netEv({ k: 'en', e: [e.nid, type, rank, n, Math.round(def.hp), r2(pos.x), r2(pos.z)] });
  const sp = cdef.anim.spawn;
  if (sp && src?.clips[sp]) { e.busyT = Math.min(1.2, src.clips[sp].duration); playE(e, sp, { loop: false, fade: 0, speed: src.clips[sp].duration / e.busyT }); }
  else playE(e, cdef.anim.idle, { fade: 0 });
  boom(pos.clone().setY(1), def.r * 2, def.color);
  if (def.boss) dragonSetup(e); // rồng: thức tỉnh, đấu trường, cơ chế
  if (def.vb) voidBossSetup(e); // boss Hư Không
  return e;
}
function playE(e, name, { loop = true, speed = 1, fade = 0.15, restart = false } = {}) {
  const clip = e.clips[name];
  if (!clip) return null;
  if (e.actName === name && !restart) { e.act.timeScale = speed; return e.act; }
  const a = e.mixer.clipAction(clip);
  a.reset();
  a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  a.clampWhenFinished = !loop;
  a.timeScale = speed;
  a.play();
  if (e.act && e.act !== a) a.crossFadeFrom(e.act, fade, false);
  e.act = a;
  e.actName = name;
  return a;
}
// đánh: chơi anim trong T giây, gây hiệu ứng ở mốc hitFrac
function creepAttack(e, name, T, hitFrac, fn) {
  const clip = e.clips[name];
  e.busyT = T;
  if (clip) playE(e, name, { loop: false, speed: clip.duration / T, fade: 0.08, restart: true });
  after(T * hitFrac, () => { if (!e.dying && e.kupT <= 0) fn(); });
}
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function horizDist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

let kills = 0, score = 0;
function damageEnemy(e, dmg, crit = false, label = '') {
  if (e.dying) return;
  const bm = bossTakeMult(e); // rồng: khiên miễn sát thương / Giáp Đá / choáng
  if (!bm) { if (gameTime - (e.immNum || 0) > 0.4) { e.immNum = gameTime; dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), 'Miễn', '#bbb', 16); } return; }
  dmg = modDmg(e, dmg, crit) * bm; // cấp / trang bị / lõi
  if (DBG.oneHit) dmg = Math.max(dmg, e.hp + 1); // bảng debug: 1 hit 1 kill (khiên miễn sát thương / cơ chế boss vẫn giữ)
  e.hp -= dmg;
  e.aggroT = gameTime + 4; // bị đánh: đuổi theo người chơi xa hơn (creepTarget)
  e.flashT = 1;
  const fromAug = HIT_SRC === 'aug'; // sát thương lõi/trang bị: số nhỏ màu tím cho đỡ rối
  dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), label + Math.round(dmg) + (crit ? '!' : ''), crit ? '#ffd23f' : fromAug ? '#d2b8ff' : '#fff', crit ? (fromAug ? 20 : 26) : fromAug ? 14 : 17);
  $('crosshair').classList.add('hit');
  setTimeout(() => $('crosshair').classList.remove('hit'), 90);
  if (e.ghost) netQueueHit(e, dmg);
  afterHit(e, dmg, crit);
  if (e.hp <= 0) killEnemy(e);
}
// mine = false: người khác hạ (chơi chung) -> vẫn chia exp + vàng, nhưng không kích hoạt hiệu ứng "khi hạ gục"
function killEnemy(e, mine = true) {
  if (e.dying) return;
  if (e.def.revive && !e.revived) { if (e.ghost) e.hp = 1; else dragonRevive(e); return; } // Hóa Kỹ Long: tái sinh 1 lần (chủ phòng quyết định)
  if (e.def.vb === 'bel' && !e.finalOk) { belNoDie(e); return; } // Bel'Veth: hết máu pha 2 -> pha 3, hết máu pha 3 -> Tim Hư Không
  e.dying = true;
  kills++;
  score += e.def.score * (VOID.on ? vLv() : W.n);
  if (mine) {
    P.killTimes = (P.killTimes || []).filter((t) => gameTime - t < 2.5);
    P.killTimes.push(gameTime);
    if (P.killTimes.length >= 3) { vo('voMulti'); P.killTimes = []; } else vo('voKill', { chance: 0.15 });
    HOOKS[CHAMP.id]?.onKill?.(e);
  }
  progressKill(e, mine); // exp + vàng + lõi "khi hạ gục"
  if (e.ghost) { ROSTER.delete(e.nid); GONE.add(e.nid); if (GONE.size > 2000) GONE.clear(); }
  if (e.slam) { scene.remove(e.slam.ring); e.slam = null; }
  e.leap = null;
  e.pos.y = 0;
  playE(e, e.anims.death, { loop: false, fade: 0.1, speed: e.def.boss || e.def.vb ? 1.1 : 1.4, restart: true });
  if (e.def.boss) onDragonDeath(e);
  if (e.def.vb) onVoidBossDeath(e);
  sparks(e.pos.clone().setY(e.baseY), e.def.color, 12);
  emit(e.pos.clone().setY(0.4), { type: 'smoke', n: 4 + e.def.r * 4, color: 0x5a5048, speed: 2, flat: true, up: 0.8, life: [0.5, 0.9], size: 0.6 + e.def.r * 0.4, sizeEnd: 1.4 + e.def.r, alpha: 0.45 });
  sfx('creepDie', { pos: e.pos.clone(), vol: 0.5, minGap: 0.05 });
  e.bar.visible = false;
  if (e.bomb) detonate(e);
}
function attachBomb(e) {
  if (e.bomb || e.dying) return;
  const m = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0xff2244 }));
  m.scale.setScalar(0.18);
  m.add(new THREE.Sprite(projMat('halo', 0xff3355)));
  m.children[0].scale.setScalar(6);
  m.position.set(0, e.def.h * 0.5 + e.def.hover, e.def.r * 0.95);
  e.root.add(m);
  e.bomb = { t: CFG.e.fuse, stacks: 0, mesh: m };
  sfx('stick', { vol: 0.6, pos: e.pos.clone() });
}
// bom Tristana E dính trên quái: đếm ngược, nhấp nháy, hết giờ thì nổ
function tickBomb(e, dt) {
  if (!e.bomb) return;
  e.bomb.t -= dt;
  e.bomb.mesh.visible = Math.sin(gameTime * (10 + (3 - e.bomb.t) * 8)) > -0.3;
  e.bomb.mesh.scale.setScalar(0.18 + e.bomb.stacks * 0.03);
  if (Math.random() < dt * 14) emit(e.bomb.mesh.getWorldPosition(_ev), { type: 'star', n: 1, color: 0xffb040, speed: 2.5, up: 2, grav: 8, life: [0.15, 0.3], size: 0.18 }); // ngòi nổ
  if (e.bomb.t <= 0) detonate(e);
}
function detonate(e) {
  const b = e.bomb;
  if (!b) return;
  e.bomb = null;
  e.root.remove(b.mesh);
  const p = e.pos.clone().setY(e.baseY);
  const dmg = CFG.e.damage * (1 + CFG.e.stackBonus * b.stacks);
  boom(p, CFG.e.radius * (1 + 0.06 * b.stacks), 0xff3355);
  fireBurst(p, 1.2 + b.stacks * 0.1, 0xff5a2a);
  sfx('boom', { pos: p });
  dmgNumber(p.clone().setY(p.y + 1.6), `BOOM x${b.stacks}`, '#ff6680', 22);
  for (const o of enemies) if (!o.dying && horizDist(o.pos, p) < CFG.e.radius + o.def.r) damageEnemy(o, dmg, true);
}

function enemyShoot(e, at) {
  const from = e.pos.clone().setY(e.pos.y + e.def.h * 0.75);
  const to = at ? new THREE.Vector3(at[0], at[1] + 1.1, at[2]) : P.pos.clone().setY(P.pos.y + 1.1);
  spawnProj({ owner: 'enemy', kind: 'orb', pos: from, dir: to.sub(from).normalize(), speed: 15, radius: 0.28, dmg: e.def.dmg, stun: 0.9, color: 0xff7040, range: 40,
    sdmg: e.ghost ? 0 : e.def.dmg }); // sdmg: sát thương lên công trình, chỉ tính ở chủ phòng
  sfx('spit', { pos: e.pos.clone(), vol: 0.5 });
}

// =====================================================================
//  MINI BOSS (ai 'miniboss'): đánh thường + 2 skill. Skill = e.cast: chạy anim, vẽ cảnh báo trên đất,
//  các mốc hits [[giây, fn]] chạy theo e.cast.t. Bị hất tung / chết thì huỷ (cancelCast).
// =====================================================================
const CIRCLE = new THREE.CircleGeometry(1, 40);
// vùng cảnh báo trên đất: viền + phần lấp đầy lớn dần theo thời gian chờ
function teleCircle(pos, radius, color) {
  const mk = (geo, op) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.07, pos.z);
    m.scale.setScalar(radius);
    m.renderOrder = 2;
    scene.add(m);
    return m;
  };
  const edge = mk(RING, 0.75), fill = mk(CIRCLE, 0.22);
  return { fx: [edge, fill], upd: (k) => fill.scale.setScalar(radius * Math.max(0.02, k)) };
}
// dải chữ nhật từ from theo hướng dir dài len, rộng 2*half
function teleLine(from, dir, len, half, color) {
  const yaw = Math.atan2(dir.x, dir.z);
  const mk = (op) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
    m.userData.ownGeo = true;
    m.rotation.set(-Math.PI / 2, 0, yaw + Math.PI); // trục +y của plane (sau khi nằm) = hướng dir
    m.position.set(from.x, 0.07, from.z);
    m.scale.set(half * 2, len, 1);
    m.renderOrder = 2;
    scene.add(m);
    return m;
  };
  const base = mk(0.18), fill = mk(0.3);
  return { fx: [base, fill], upd: (k) => fill.scale.set(half * 2, len * Math.max(0.02, k), 1) };
}
function cancelCast(e) {
  if (!e.cast) return;
  for (const m of e.cast.fx) { scene.remove(m); m.material.dispose(); if (m.userData.ownGeo) m.geometry.dispose(); }
  e.cast = null;
}
// bắt đầu skill: anim name chạy trong T giây (speed tự tính), busy thêm rec giây sau đó
function startCast(e, name, T, { speed, rec = 0.3, tele = null, teleT = T, hits = [] } = {}) {
  cancelCast(e);
  const clip = e.clips[name];
  if (clip) playE(e, name, { loop: false, speed: speed ?? clip.duration / T, fade: 0.1, restart: true });
  e.busyT = T + rec;
  e.cast = { t: 0, T, teleT, fx: tele ? tele.fx : [], upd: tele?.upd, hits: hits.slice().sort((a, b) => a[0] - b[0]) };
}
function tickCast(e, dt) {
  const c = e.cast;
  c.t += dt;
  c.upd?.(Math.min(1, c.t / c.teleT));
  while (c.hits.length && c.t >= c.hits[0][0]) c.hits.shift()[1]();
  if (e.cast === c && c.t >= c.teleT && c.fx.length) { for (const m of c.fx) { scene.remove(m); m.material.dispose(); if (m.userData.ownGeo) m.geometry.dispose(); } c.fx = []; }
  if (e.cast === c && c.t >= c.T && !c.hits.length) e.cast = null;
}
const miniSize = (e) => e.def.h / ETYPES[e.type].h; // tinh anh / thủ lĩnh to hơn -> skill rộng hơn
const playerHittable = () => P.state !== 'dead' && !(P.stealthT > 0);
const MINI_SKILLS = {
  // Bùa Đỏ — Đập Gai: giơ tay, vòng đỏ quanh mình rồi đập đất: sát thương + hất tung
  redSlam(e, s) {
    const R = s.radius * miniSize(e), at = e.pos.clone();
    // Attack2: cú đập ở khung 11/50 (0.37s) -> chạy chậm cho trùng lúc vòng cảnh báo đầy
    const speed = 0.37 / s.tele;
    startCast(e, e.anims.slam, s.tele + 0.25, { speed, rec: 0.45, teleT: s.tele, tele: teleCircle(at, R, 0xff3020), hits: [[s.tele, () => {
      groundSlam(at.clone().setY(0.3), R * 0.8, 0xff5a2a);
      shockwave(at, R * 1.1, 0xff8040, 0.5);
      emit(at.clone().setY(0.5), { type: 'star', n: 18, color: 0xff6a2a, color2: 0xffd080, speed: 9, up: 5, grav: 14, life: [0.3, 0.6], size: 0.3, drag: 2 });
      sfx('boom', { pos: at.clone(), vol: 0.8 });
      if (playerHittable() && P.state !== 'air' && horizDist(P.pos, at) < R + CFG.player.radius) hurtPlayer(e.def.dmg * s.mult, { knock: true });
    }]] });
    sfx('growl', { pos: e.pos.clone(), vol: 0.8 });
  },
  // Bùa Đỏ — Gọi Bầy: gầm lên, gọi Bùa Đỏ nhỏ mọc quanh mình
  redSummon(e, s) {
    const alive = enemies.filter((o) => !o.dying && o.owner === e).length;
    const n = e.ghost ? s.count : Math.min(s.count, s.maxAlive - alive);
    if (n <= 0) return false;
    // n2a: gầm ở khung ~21 (0.7s) -> chạy 1.4x
    startCast(e, e.anims.roar, 2.87 / 1.4, { speed: 1.4, rec: 0, hits: [[0.5, () => {
      shockwave(e.pos, 6, 0xff5030, 0.6);
      magicBurst(e.pos.clone().setY(e.def.h * 0.8), 0xff5030, 1.4);
      sfx('growl', { pos: e.pos.clone(), vol: 1 });
      if (e.ghost) return; // quái con do chủ phòng tạo, gửi sang sau
      for (let i = 0; i < n; i++) {
        const a = e.root.rotation.y + (i - (n - 1) / 2) * 1.1;
        const pos = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 1.6));
        pushOut(pos, 0.7);
        const m = makeEnemy('redling', pos, W.n);
        m.owner = e;
        m.root.rotation.y = a;
      }
    }]] });
  },
  // Bùa Xanh — Sóng Hư Không: đập tay xuống, dải đất nứt chạy thẳng tới người chơi: hất tung
  blueWave(e, s) {
    const sz = miniSize(e), len = s.len * sz, half = s.width * sz;
    const T = e.tgt || P.pos;
    const dir = new THREE.Vector3(T.x - e.pos.x, 0, T.z - e.pos.z).normalize();
    const from = e.pos.clone().setY(0).addScaledVector(dir, e.def.r * 0.6);
    e.root.rotation.y = Math.atan2(dir.x, dir.z);
    // Attack3: cú đập ở khung 15 (0.5s)
    const speed = 0.5 / s.tele;
    let hit = false;
    const hits = [];
    const N = Math.ceil(len / 1.6), gap = 0.035;
    for (let i = 0; i < N; i++) {
      hits.push([s.tele + i * gap, () => {
        const p = from.clone().addScaledVector(dir, (i + 0.5) * (len / N));
        groundSlam(p.clone().setY(0.3), half * 1.1, 0x3a9cff, { T: 2 });
        if (i % 3 === 0) emit(p.clone().setY(0.3), { type: 'star', n: 6, color: 0x7ac8ff, color2: 0xffffff, speed: 3, up: 8, grav: 16, life: [0.3, 0.6], size: 0.3 });
        if (i % 4 === 0) sfx('boom', { pos: p.clone(), vol: 0.45, minGap: 0.05 });
        if (!hit && playerHittable() && P.state !== 'air' && horizDist(P.pos, p) < half + CFG.player.radius + 0.3) {
          hit = true;
          hurtPlayer(e.def.dmg * s.mult, { knock: true });
        }
      }]);
    }
    startCast(e, e.anims.wave, s.tele + N * gap + 0.1, { speed, rec: 0.5, teleT: s.tele, tele: teleLine(from, dir, len, half, 0x3a8cff), hits });
    sfx('growl', { pos: e.pos.clone(), vol: 0.6 });
  },
  // Bùa Xanh — Cầu Mana: niệm phép, bắn 2 loạt cầu xanh toả hình quạt (loạt 2 lệch nửa khe)
  blueOrbs(e, s) {
    const volley = (off) => {
      if (e.dying) return;
      const from = e.pos.clone().setY(e.def.h * 0.7), T = e.tgt || P.pos;
      const base = Math.atan2(T.x - e.pos.x, T.z - e.pos.z);
      const step = s.spread / (s.n - 1);
      for (let i = 0; i < s.n; i++) {
        const a = base + (i - (s.n - 1) / 2) * step + off * step;
        spawnProj({ owner: 'enemy', kind: 'orb', pos: from.clone(), dir: new THREE.Vector3(Math.sin(a), -0.04, Math.cos(a)).normalize(), speed: 13, radius: 0.35, dmg: e.def.dmg * s.mult, stun: s.stun, color: 0x4ab0ff, range: 34 });
      }
      magicBurst(from, 0x4ab0ff, 1.1);
      sfx('spit', { pos: e.pos.clone(), vol: 0.7 });
    };
    // n2a: tung phép ở khung ~31 (1.03s) -> chạy 1.4x = 0.74s
    startCast(e, e.anims.cast, 2.33 / 1.4, { speed: 1.4, rec: 0, hits: [[0.74, () => volley(0)], [1.1, () => volley(0.5)]] });
    glow(e.pos.clone().setY(e.def.h * 0.7), 0x4ab0ff, 3, 0.7);
  },
};

function updateEnemies(dt) {
  const camQ = camera.quaternion;
  const TG = targetList(); // người chơi quái có thể nhắm (cả người khác trong phòng)
  _frus.setFromProjectionMatrix(_fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const e of enemies) {
    // LOD anim: quái xa / ngoài màn hình cập nhật mixer thưa hơn (~0.07ms/con mỗi lần, rất tốn khi đông quái)
    const far = horizDist(e.pos, P.pos);
    _sph.center.copy(e.pos).setY(e.pos.y + e.baseY); _sph.radius = e.def.h;
    const onScreen = _frus.intersectsSphere(_sph);
    const every = (e.dying && e.dieT < 1.6) || ((e.def.boss || e.def.vb) && onScreen) ? 1 : !onScreen ? 4 : far < 16 ? 1 : far < 28 ? 2 : 3;
    e.animAcc = (e.animAcc || 0) + dt;
    const upd = ++e.animN >= every || !(e.animN > 0);
    if (upd) { e.mixer.update(e.animAcc); e.animAcc = 0; e.animN = 0; }
    if (e.cast && (e.dying || e.kupT > 0)) cancelCast(e); // chết / bị hất tung: huỷ skill đang niệm
    if (e.dying) {
      e.dieT += dt;
      const sink = e.def.boss || e.def.vb ? 6.5 : 1.4; // rồng / boss Hư Không: anim chết dài
      if (e.dieT > sink && e.dieT < 50) e.pos.y = -(e.dieT - sink) * 1.5; // chìm xuống đất
      continue;
    }
    const def = e.def;
    if (e.ghost) netCCDetect(e);
    e.atkT -= dt; e.slowT -= dt; e.rootT -= dt; e.busyT -= dt; e.pounceT -= dt; e.blindT -= dt;
    if (e.skT) for (const k in e.skT) e.skT[k] -= dt;
    e.flashT = Math.max(0, e.flashT - dt * 6);
    for (const m of e.mats) {
      if (!m.emissive) continue;
      const g = m.userData.rankGlow; // tinh anh / thủ lĩnh: giữ ánh màu, cộng thêm chớp khi trúng đòn
      if (g) m.emissive.set(def.color).multiplyScalar(g).addScalar(e.flashT * 0.6);
      else m.emissive.setScalar(e.flashT * 0.6);
    }
    if (def.ai === 'vadd') { // quái phụ cơ chế boss Hư Không (trứng / mắt / cổng)
      updateVoidAdd(e, dt);
      tickBomb(e, dt);
      e.bar.quaternion.copy(camQ).premultiply(e.root.quaternion.clone().invert());
      e.fg.scale.x = Math.max(0.001, e.hp / e.maxHp);
      continue;
    }
    if (def.ai === 'dragon' || def.ai === 'dadd') { // rồng + quái phụ Long Giới: AI riêng (phần LONG GIỚI)
      updateDragonUnit(e, dt, TG);
      tickBomb(e, dt); // bom Tristana E: nhánh rồng `continue` nên phải tick ở đây
      e.bar.quaternion.copy(camQ).premultiply(e.root.quaternion.clone().invert());
      e.fg.scale.x = Math.max(0.001, e.hp / e.maxHp);
      continue;
    }

    if (def.vb) { e.kupT = 0; e.rootT = 0; e.blindT = 0; e.kb.set(0, 0, 0); } // boss Hư Không: miễn hất tung / trói / mù / đẩy lùi
    if (e.ghost) { e.kb.set(0, 0, 0); netCCStore(e); } // vị trí bản sao do chủ phòng tính (đẩy lùi đã gửi đi)
    else if (e.kb.lengthSq() > 0.05) { e.pos.addScaledVector(e.kb, dt); e.kb.multiplyScalar(Math.exp(-5 * dt)); }

    // mục tiêu (creepTarget): người chơi gần còn sống, không tàng hình / điểm trên đường / công trình (bản sao: chủ phòng quyết định)
    const T = e.ghost ? null : creepTarget(e, TG);
    const tg = T ? T.pos : P.pos;
    if (T && !T.st && !T.wp) e.tgt = tg;
    if (!e.ghost) e.tgS = T?.st || null;
    const dx = tg.x - e.pos.x, dz = tg.z - e.pos.z;
    const d0 = Math.hypot(dx, dz) || 0.001;
    const nx = dx / d0, nz = dz / d0;
    const dist = T?.st ? Math.max(0.001, d0 - T.st.r) : d0; // tới công trình: tính từ mép
    let spd = e.rootT > 0 ? 0 : def.speed * (e.slowT > 0 ? 0.5 : 1);
    const alive = !!T?.ok;
    const canAct = e.busyT <= 0 && e.rootT <= 0 && !(e.blindT > 0); // bị mù: không đánh được
    let mv = 0, face = true;
    if (e.ghost) { ghostMove(e, dt); mv = e.gSpd > 0.4 ? 1 : 0; spd = e.gSpd; face = false; }

    if (e.kupT > 0) {
      // bị hất tung: lơ lửng, không làm gì
      e.kupT -= dt;
      const k = 1 - Math.max(0, e.kupT) / e.kupTotal;
      e.pos.y = 4 * 1.6 * k * (1 - k);
      if (e.kupT <= 0) e.pos.y = 0;
    } else if (e.leap) {
      // sói vồ: bay theo cung parabol
      const L = e.leap;
      L.t += dt;
      const k = Math.min(1, L.t / L.T);
      e.pos.lerpVectors(L.from, L.to, k);
      e.pos.y = 4 * 1.3 * k * (1 - k);
      if (k >= 1) {
        e.pos.y = 0;
        e.leap = null;
        boom(e.pos.clone().setY(0.2), 1.6, def.color);
        if (P.state !== 'dead' && P.state !== 'air' && horizDist(P.pos, e.pos) < def.range + 0.4) hurtPlayer(def.pounce.dmg, { knock: !!def.pounce.knock }); // Rek'Sai: hất tung
        e.busyT = 0.4;
      }
      face = false;
    } else if (e.busyT > 0 || e.slam || e.cast) {
      // đang đánh / đang mọc lên / đang niệm skill: đứng yên
      if (e.cast) tickCast(e, dt);
      if (e.slam) {
        e.slam.t -= dt;
        const k = 1 - e.slam.t / 0.9;
        e.slam.ring.scale.setScalar(0.3 + 3.4 * k);
        e.slam.ring.material.opacity = 0.3 + 0.5 * k;
        if (e.slam.t <= 0) {
          boom(e.slam.pos.clone().setY(0.3), 3.6, 0xff5050);
          sfx('boom', { pos: e.slam.pos.clone(), vol: 0.6 });
          if (playerHittable() && P.state !== 'air' && horizDist(P.pos, e.slam.pos) < 3.7) hurtPlayer(def.dmg, { knock: true });
          if (!e.ghost && e.tgS?.alive && horizDist(e.slam.pos, e.tgS) < 3.7 + e.tgS.r) hitStruct(e.tgS, def.dmg);
          if (!e.ghost) creepHitHeimTurret(e.slam.pos, 3.7, def.dmg);
          scene.remove(e.slam.ring);
          e.slam = null;
          e.atkT = def.atkCd;
        }
      }
      face = false;
    } else if (e.ghost) {
      // bản sao: chỉ di chuyển theo chủ phòng (ghostMove); đòn đánh tới qua sự kiện 'ea'
    } else if (T?.wp) {
      // đi theo đường quái tới điểm kế tiếp
      e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; mv = spd > 0 ? 1 : 0;
    } else if (def.ai === 'vboss') {
      mv = voidBossThink(e, dt, T, tg, dist, nx, nz, spd, alive, canAct); // boss Hư Không (phần HƯ KHÔNG)
    } else if (def.ai === 'caster') {
      if (alive) {
        let fx = 0, fz = 0;
        if (dist > 14) { fx = nx; fz = nz; } else if (dist < 9) { fx = -nx; fz = -nz; }
        fx += -nz * 0.5 * e.strafe; fz += nx * 0.5 * e.strafe;
        e.pos.x += fx * spd * dt; e.pos.z += fz * spd * dt; mv = spd > 0 ? 1 : 0;
        if (Math.random() < dt * 0.3) e.strafe *= -1;
        if (canAct && e.atkT <= 0 && dist < 22) {
          e.atkT = def.atkCd;
          enemyAct(e, 'shoot', { n: e.anims.ranged || e.anims.attacks[0], to: [r2(tg.x), r2(tg.y), r2(tg.z)] });
        }
      }
    } else if (def.ai === 'brute') {
      if (alive && dist > def.range - 0.5) { e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; mv = spd > 0 ? 1 : 0; }
      else if (alive && canAct && e.atkT <= 0) enemyAct(e, 'slam', { n: pick(e.anims.attacks) });
    } else if (def.ai === 'miniboss') {
      // mini boss: ưu tiên skill sẵn sàng (đúng tầm), không thì áp sát đánh thường
      let cast = false;
      if (alive && canAct && !T.st) { // skill chỉ dùng lên người chơi
        for (const k in def.skills) {
          const sk = def.skills[k];
          if (e.skT[k] > 0 || dist > sk.range) continue;
          if (enemyAct(e, 'sk', { s: k, to: [r2(tg.x), 0, r2(tg.z)] }) === false) { e.skT[k] = 2; continue; }
          e.skT[k] = sk.cd;
          // 2 skill không dùng sát nhau
          for (const k2 in e.skT) if (k2 !== k) e.skT[k2] = Math.max(e.skT[k2], 2.5);
          cast = true;
          break;
        }
      }
      if (!cast && alive) {
        if (dist > def.range) { e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; mv = spd > 0 ? 1 : 0; }
        else if (canAct && e.atkT <= 0) {
          e.atkT = def.atkCd;
          enemyAct(e, 'matk', {});
        }
      }
    } else {
      // melee / pounce
      const P0 = def.pounce;
      if (alive && P0 && !T.st && canAct && e.pounceT <= 0 && dist > P0.min && dist < P0.max) {
        e.pounceT = P0.cd;
        const to = tg.clone().setY(0).addScaledVector(new THREE.Vector3(nx, 0, nz), -def.r - 0.4);
        enemyAct(e, 'pounce', { to: [r2(to.x), r2(to.z)] });
      } else if (alive && dist > def.range) { e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; mv = spd > 0 ? 1 : 0; }
      else if (alive && canAct && e.atkT <= 0) {
        e.atkT = def.atkCd;
        if (def.combo) enemyAct(e, 'combo', {}); // Siêu Lính: đấm liên tiếp rồi nghỉ
        else enemyAct(e, 'bite', { n: pick(e.anims.attacks), T: r2(Math.min(0.8, def.atkCd * 0.8)) });
      }
    }

    // tách nhau (bản sao: chủ phòng đã tính)
    if (!e.ghost) for (const o of enemies) {
      if (o === e || o.dying) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z;
      const d = Math.hypot(ox, oz), min = def.r + o.def.r;
      if (d < min && d > 1e-4) { const push = (min - d) * 0.5; e.pos.x += (ox / d) * push; e.pos.z += (oz / d) * push; }
    }
    if (!e.ghost) {
      for (const t of TG) { // không đè lên người chơi
        if (!t.live) continue;
        const ox = e.pos.x - t.pos.x, oz = e.pos.z - t.pos.z, pd = Math.hypot(ox, oz), min = def.r + CFG.player.radius;
        if (pd < min && pd > 1e-4 && t.pos.y < 0.5) { e.pos.x += (ox / pd) * (min - pd); e.pos.z += (oz / pd) * (min - pd); }
      }
      pushOut(e.pos, def.r);
    }

    // anim di chuyển
    if (e.busyT <= 0 && !e.leap && !e.slam && !e.cast) {
      if (e.kupT > 0) playE(e, e.anims.idle, { speed: 0.3 });
      else if (mv) playE(e, e.anims.run, { speed: THREE.MathUtils.clamp(spd / def.runRef, 0.6, 2), fade: 0.2 });
      else playE(e, e.anims.idle, { fade: 0.25 });
    }
    if (face && (alive || mv)) {
      const want = def.ai === 'caster' && mv && dist > 14 ? Math.atan2(nx, nz) : Math.atan2(nx, nz);
      e.root.rotation.y = lerpAngle(e.root.rotation.y, want, 1 - Math.exp(-10 * dt));
    } else if (e.leap) e.root.rotation.y = Math.atan2(e.leap.to.x - e.leap.from.x, e.leap.to.z - e.leap.from.z);

    tickBomb(e, dt);

    e.bar.quaternion.copy(camQ).premultiply(e.root.quaternion.clone().invert());
    e.fg.scale.x = Math.max(0.001, e.hp / e.maxHp);
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dying && e.dieT > (e.def.boss || e.def.vb ? 8.5 : 2.6)) {
      ENID.map.delete(e.nid);
      scene.remove(e.root);
      e.mixer.stopAllAction();
      for (const m of e.mats) m.dispose();
      e.body.geometry.dispose();
      enemies.splice(i, 1);
    }
  }
  enemyMeshes = enemies.filter((e) => !e.dying).map((e) => e.body);
}

// =====================================================================
//  Projectiles
// =====================================================================
function updateProjectiles(dt) {
  outer: for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    FX.rec = pr.owner === 'player'; // đạn của mình trúng: hiệu ứng gửi cho người khác
    const steps = 3, step = (pr.speed * dt) / steps;
    if (pr.homing && !pr.homing.dying) pr.dir.copy(pr.homing.pos).setY(pr.homing.baseY).sub(pr.pos).normalize();
    projTrail(pr, pr.speed * dt);
    for (let s = 0; s < steps; s++) {
      pr.pos.addScaledVector(pr.dir, step);
      pr.dist += step;
      if (pr.owner === 'enemy' && PORO.on && PORO.alive && horizDist(pr.pos, PORO) < PORO.r + pr.radius && pr.pos.y < PORO.h + 0.5) {
        if (pr.sdmg > 0) poroHurt(pr.sdmg); // Vua Poro chắn đạn quái (sát thương chỉ ở chủ phòng)
        sparks(pr.pos, pr.color, 4);
        killProj(i);
        continue outer;
      }
      if (pr.owner === 'player') {
        for (const e of enemies) {
          if (e.dying) continue;
          const hy = pr.pos.y - (e.def.hover);
          if (horizDist(pr.pos, e.pos) < e.def.r + pr.radius && hy > -0.2 && hy < e.def.h + 0.3) {
            if (pr.pierce) {
              if (pr.hitSet.has(e)) continue;
              pr.hitSet.add(e);
              onPlayerHit(pr, e);
              pr.dmg *= pr.falloff ?? 1;
              continue;
            }
            onPlayerHit(pr, e);
            killProj(i);
            continue outer;
          }
        }
      } else if (pr.owner === 'remote') {
        // đạn của người chơi khác: chỉ hình ảnh (sát thương tính ở máy người bắn — giai đoạn 2)
        if (enemies.some((e) => !e.dying && horizDist(pr.pos, e.pos) < e.def.r + pr.radius)) { sparks(pr.pos, pr.color, 3); killProj(i); continue outer; }
      } else if (pr.owner === 'turret') {
        // đạn trụ đồng minh: đuổi theo 1 con quái; sát thương chỉ ở chủ phòng (dmg > 0)
        const e = pr.homing;
        if (!e || e.dying) { sparks(pr.pos, pr.color, 3); killProj(i); continue outer; }
        if (horizDist(pr.pos, e.pos) < e.def.r + pr.radius + 0.2 && pr.pos.y < e.pos.y + e.def.h + 0.5) {
          if (pr.dmg > 0) turretHitEnemy(e, pr.dmg);
          sparks(pr.pos, pr.color, 6);
          killProj(i);
          continue outer;
        }
      } else {
        if (pr.owner === 'enemy' && typeof nearestHeimTurret === 'function') {
          const ht = nearestHeimTurret(pr.pos, pr.radius + 0.4);
          if (ht && pr.pos.y < (ht.hitH || 1.8) + 0.4) {
            const did = damageHeimTurret(ht, pr.sdmg || pr.dmg || 0);
            if (did) { sparks(pr.pos, pr.color, 4); killProj(i); continue outer; }
          }
        }
        if (walls.length && wallBlocks(pr.pos)) {
          sfx('wBlock', { pos: pr.pos.clone(), minGap: 0.08 });
          sparks(pr.pos, 0xaef3ff, 5);
          killProj(i);
          continue outer;
        } else if (P.state !== 'dead') {
          const hy = pr.pos.y - P.pos.y;
          if (horizDist(pr.pos, P.pos) < CFG.player.radius + pr.radius && hy > 0 && hy < CFG.player.height) {
            hurtPlayer(pr.dmg, { stun: pr.stun });
            flash(pr.pos, pr.color, 0.6);
            killProj(i);
            continue outer;
          }
        }
      }
      let hitWorld = pr.pos.y < 0, hitP = null;
      for (const p of pillars) if (!hitWorld && pr.pos.y < p.h && Math.hypot(pr.pos.x - p.x, pr.pos.z - p.z) < p.r) { hitWorld = true; hitP = p; }
      if (hitWorld && (pr.kind === 'tornado' || pr.kind === 'tbolt')) hitWorld = false; // bay xuyên vật cản (đạn trụ bắn từ trên cao)
      if (hitWorld) {
        if (hitP?.st) structProjHit(pr, hitP.st);
        if (pr.kind === 'buster' && pr.owner !== 'remote') explodeBuster(pr, null);
        else sparks(pr.pos, pr.color, 4);
        killProj(i);
        continue outer;
      }
      if (pr.dist > pr.range) { killProj(i); continue outer; }
    }
  }
  FX.rec = false;
}
function onPlayerHit(pr, e) {
  if (pr.kind === 'buster') return explodeBuster(pr, e);
  if (e.bomb && pr.kind === 'shot') e.bomb.stacks++;
  if (pr.kind === 'shot' || pr.kind === 'blind') sfx('hit', { vol: 0.4, pos: pr.pos.clone(), minGap: 0.03 });
  // nguồn sát thương: shot / tornado (Q3 Yasuo) = đòn đánh thường, aug = đạn của lõi/trang bị, còn lại = kỹ năng
  withSrc(pr.kind === 'shot' || pr.kind === 'tornado' ? 'atk' : pr.kind === 'aug' ? 'aug' : 'skill', () => damageEnemy(e, pr.dmg, pr.crit, pr.label));
  if (pr.kind === 'aug') return sparks(pr.pos, pr.color, 3);
  if (pr.kind === 'bomb') attachBomb(e);
  if (pr.kind === 'tornado') { knockupEnemy(e, CFG.q.knockup); sfx('q3Hit', { minGap: 0.12 }); }
  HOOKS[CHAMP.id]?.onHit?.(pr, e);
  sparks(pr.pos, pr.color, 4);
}
function explodeBuster(pr, target) {
  boom(pr.pos.clone(), CFG.r.radius, 0x66e0ff);
  shockwave(pr.pos, CFG.r.radius * 1.6, 0xbff4ff, 0.5, { upright: true, from: 0.1 });
  emit(pr.pos, { type: 'star', n: 30, color: 0x66e0ff, color2: 0xffffff, speed: 16, life: [0.25, 0.55], size: 0.4, drag: 3 });
  sfx('boom', { pos: pr.pos.clone() });
  if (target) vo('voR', { chance: 0.85 });
  for (const o of enemies) {
    if (o.dying) continue;
    if (o === target || horizDist(o.pos, pr.pos) < CFG.r.radius + o.def.r) {
      const away = new THREE.Vector3(o.pos.x - P.pos.x, 0, o.pos.z - P.pos.z).normalize();
      o.kb.copy(away).multiplyScalar(CFG.r.knockback * (o.def.ai === 'brute' || o.def.mini ? 0.5 : 1));
      if (o.slam) { scene.remove(o.slam.ring); o.slam = null; o.atkT = 1.5; }
      damageEnemy(o, o === target ? pr.dmg : pr.dmg * 0.6, true);
    }
  }
}

// =====================================================================
//  Waves
// =====================================================================
// WAVE_REST: nghỉ giữa 2 đợt (giây) — đủ thời gian về nhà mua đồ / chọn lõi. WAVE_FIRST: chờ trước đợt 1
const WAVE_REST = 20, WAVE_FIRST = 10;
const W = { n: 0, queue: [], spawnT: 0, restT: WAVE_FIRST, active: false, miniN: 0 };
function startWave() {
  W.n++;
  W.active = true;
  structWaveStart(); // dựng lại trụ đã vỡ đủ số đợt
  const n = W.n;
  const q = [];
  // mỗi con: [loại, hạng]; từ đợt eliteFrom có tỉ lệ thành tinh anh
  const eliteP = n >= DIFF.eliteFrom ? DIFF.eliteChance(n) : 0;
  const add = (type, count) => { for (let i = 0; i < count; i++) q.push([type, Math.random() < eliteP ? 'elite' : null]); };
  add('wolfling', 2 + n);
  add('raptorling', 1 + n);
  add('raptor', Math.floor(n / 2) + (n >= 2 ? 1 : 0));
  add('krugling', n >= 2 ? Math.floor(n / 2) : 0);
  add('wolf', n >= 3 ? Math.floor((n - 1) / 2) : 0);
  add('krug', n >= 4 ? Math.floor((n - 2) / 2) : 0);
  q.sort(() => Math.random() - 0.5);
  // đợt thủ lĩnh: thủ lĩnh ra cuối cùng (queue lấy từ cuối nên đặt ở đầu mảng)
  const bosses = n % DIFF.bossEvery === 0 ? 1 + Math.floor(n / 15) : 0;
  for (let i = 0; i < bosses; i++) q.unshift([DIFF.boss.type, 'boss']);
  // mini boss (Bùa Đỏ / Bùa Xanh luân phiên): đợt lẻ từ đợt 3, trừ đợt thủ lĩnh; ra giữa đợt
  const minis = !bosses && n >= DIFF.miniFrom && n % 2 === 1 ? 1 + Math.floor(n / 14) : 0;
  const miniNames = [];
  for (let i = 0; i < minis; i++) {
    const t = DIFF.miniTypes[W.miniN++ % DIFF.miniTypes.length];
    if (!miniNames.includes(t)) miniNames.push(t);
    q.splice(Math.floor(q.length * 0.5), 0, [t, null]);
  }
  // chơi chung: thêm quái thường theo số người (quái lớn / thủ lĩnh giữ nguyên, máu tăng ở makeEnemy)
  if (NET.on && coopCount() > 1) {
    const extra = q.filter((x) => x[1] !== 'boss' && !ETYPES[x[0]].mini).length * (coopCount() - 1);
    const normals = q.filter((x) => x[1] !== 'boss' && !ETYPES[x[0]].mini);
    for (let i = 0; i < Math.round(extra); i++) q.splice(Math.floor(Math.random() * (q.length - bosses)) + bosses, 0, [...normals[i % normals.length]]);
  }
  W.queue = q;
  const miniTxt = miniNames.map((t) => (t === 'red' ? 'Bùa Đỏ' : 'Bùa Xanh')).join(' & ');
  const txt = bosses ? `Đợt ${n} — Thủ lĩnh xuất hiện!` : minis ? `Đợt ${n} — ${miniTxt} xuất hiện!` : `Đợt ${n}`;
  banner(txt, bosses || minis ? 3 : 2);
  netEv({ k: 'wave', n, txt, T: bosses || minis ? 3 : 2 });
}
function updateWaves(dt) {
  if (LOSE.on || DS.open || VOID.on) return; // đã phá hết trụ địch (hoặc đang ở Hư Không): hết đợt quái
  if (!W.active) {
    W.restT -= dt;
    if (W.restT <= 0) startWave();
    return;
  }
  if (W.queue.length) {
    W.spawnT -= dt;
    if (W.spawnT <= 0) {
      W.spawnT = DIFF.spawnGap(W.n);
      // quái ra lần lượt ở 3 cổng (trước trụ địch), đi theo đường của cổng đó
      const li = (W.laneN = ((W.laneN ?? Math.floor(Math.random() * 3)) + 1) % LANES.length), L = LANES[li];
      const pos = new THREE.Vector3(L.spawn[0] + (Math.random() - 0.5) * 3, 0, L.spawn[1] + (Math.random() - 0.5) * 3);
      pushOut(pos, 1.3);
      const [type, rank] = W.queue.pop();
      const e = makeEnemy(type, pos, W.n, rank);
      e.lane = li; e.wp = 0;
    }
  } else if (!enemies.some((e) => !e.dying)) {
    W.active = false;
    W.restT = WAVE_REST;
    banner(`Xong đợt ${W.n}! Đợt kế sau ${WAVE_REST}s`, 3);
    addGold(GOLD.wave(W.n), true);
    netEv({ k: 'wave', n: W.n, end: 1, rt: WAVE_REST });
    // xong đợt: công trình phe mình hồi 25% máu
    for (const s of STRUCTS) if (s.team === 'ally' && s.alive) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.25);
  }
}

// =====================================================================
//  CĂN CỨ — hành vi (bố cục ở BASE / STRUCTS / LANES cạnh phần Map)
//  · Trụ đồng minh bắn quái gần nhất, trụ địch bắn người chơi lại gần. Trụ địch chỉ mất máu bởi đòn đánh thường.
//  · Quái đi theo đường; gặp người chơi trong tầm gây hấn (hoặc vừa bị đánh) thì đuổi đánh, không thì
//    đánh trụ đồng minh cuối đường, trụ vỡ thì tới nhà chính. Nhà chính bể = thua.
//  · Trụ vỡ được dựng lại sau vài đợt (TUR.rebuild). Xong đợt: công trình phe mình hồi 25% máu.
//  · Chủ phòng (hoặc chơi một mình) tính máu + chọn mục tiêu trụ. Máy khác: máu nhận trong 'es' (s),
//    trụ bắn qua 'etf', đánh trụ địch gửi 'esd' cho chủ phòng, thua 'elose', chơi lại 'erst'.
// =====================================================================
const baseAuth = () => !NET.on || isHost();
const TUR = {
  ally: { range: 13, cd: 1.0, speed: 30, color: 0x59c8ff, rebuild: 2 },
  enemy: { range: 12, cd: 1.3, speed: 26, color: 0xff4a4a, rebuild: 3 },
};
function structMax(s) {
  const n = Math.max(1, W.n), N = coopN();
  if (s.team === 'enemy') return Math.round(900 * DIFF.hp(n) ** 0.85 * (1 + 0.8 * (N - 1)));
  return Math.round((s.kind === 'nexus' ? 5000 : 2600) * DIFF.dmg(n) * coopCount()); // quái đánh mạnh / đông hơn thì công trình trâu hơn
}
const turretDmg = (s, e) => (s.team === 'ally' ? 45 * DIFF.hp(Math.max(1, W.n)) ** 0.85 + 0.03 * e.maxHp : 28 * DIFF.dmg(Math.max(1, W.n)));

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
const DR_C = new THREE.Vector3(0, 0, -520);   // tâm sảnh Long Giới (xa thung lũng, sương che hết)
const REALM_Z = -300;                          // z < REALM_Z = đang ở Long Giới
const inRealm = (p) => p.z < REALM_Z;
const RG = { hubR: 23, armW: 9, arenaR: 26, arenaD: 76 };
const ARMS = [
  { el: 'fire', dir: [0, -1] }, { el: 'water', dir: [1, 0] }, { el: 'earth', dir: [0, 1] }, { el: 'chem', dir: [-1, 0] },
];
for (const a of ARMS) a.c = new THREE.Vector3(DR_C.x + a.dir[0] * RG.arenaD, 0, DR_C.z + a.dir[1] * RG.arenaD);
const armOf = (el) => ARMS.find((a) => a.el === el);
const ELS = ['fire', 'water', 'earth', 'chem', 'elder'];
const R_PAD = new THREE.Vector3(DR_C.x + 12, 0, DR_C.z + 12);   // bệ hồi sinh + cửa hàng trong sảnh
const R_GATE = new THREE.Vector3(DR_C.x - 12, 0, DR_C.z + 12);  // cổng về thung lũng
const V_GATE = new THREE.Vector3(0, 0, -50);                      // cổng Long Giới ở thung lũng (giữa 3 trụ địch)
const DRAGON = {
  fire: { name: 'Hỏa Long', color: 0xff6a2a, c2: 0xffd070, css: '#ff8a4a', tint: [150, 86, 70], hint: 'Khi rồng dựng Hỏa Ngục: phá 3 Lõi Dung Nham trong 18 giây' },
  water: { name: 'Thủy Long', color: 0x3ab8ff, c2: 0xc8f4ff, css: '#5ac8ff', tint: [80, 112, 140], hint: 'Triều Cường: diệt Linh Thủy trước khi chúng bơi tới hồi máu cho rồng' },
  earth: { name: 'Thổ Long', color: 0xd89a50, c2: 0xffe6b0, css: '#e0a860', tint: [132, 110, 84], hint: 'Giáp Đá giảm 70% sát thương: dụ rồng húc vào cột đá để phá giáp' },
  chem: { name: 'Hóa Kỹ Long', color: 0x8aff3a, c2: 0xe8ff90, css: '#9aff5a', tint: [92, 124, 88], hint: 'Chạy xa >20m để đứt Xích Độc · rồng tái sinh 1 lần' },
  elder: { name: 'Rồng Ngàn Tuổi', color: 0xc08aff, c2: 0xffe0a0, css: '#c9a0ff', tint: [120, 110, 140], hint: 'Bị Ấn thì tránh xa đồng đội · Thiên Thạch: đứng trong khe sáng' },
};
// Linh hồn rồng: con hạ đầu tiên (cả phòng cùng nhận). Gắn như 1 nguồn hook (hookSrcs) + chỉ số (recalcStats)
const SOULS = {
  fire: { n: 'Linh Hồn Hỏa Long', d: '+18% Sát thương. Đòn đánh và kỹ năng thiêu đốt kẻ địch.', st: { dmg: 18 },
    onHit: (e, dmg, c, src) => { if (src !== 'aug') burn(e, AD() * 0.35, 3); } },
  water: { n: 'Linh Hồn Thủy Long', d: 'Hồi 4% máu tối đa mỗi giây khi không bị đánh, +8% Hút máu toàn phần, +20 Điểm hồi kỹ năng.', st: { regen: 4, omni: 8, haste: 20 } },
  earth: { n: 'Linh Hồn Thổ Long', d: '+30% Máu tối đa, +12% Giảm sát thương nhận. Mỗi 8 giây nhận khiên 12% máu tối đa.', st: { hp: 30, dr: 12 },
    update: () => { if (ready('soulEarth', 8)) addShield(CFG.player.hp * 0.12, 6); } },
  chem: { n: 'Linh Hồn Hóa Kỹ Long', d: 'Dưới 50% máu: +25% sát thương, giảm 20% sát thương nhận, hút 15% sát thương gây ra.',
    dmgMult: () => (P.hp < CFG.player.hp * 0.5 ? 1.25 : 1),
    onHurt: (d) => (P.hp < CFG.player.hp * 0.5 ? d * 0.8 : d),
    onHit: (e, dmg) => { if (P.hp < CFG.player.hp * 0.5) healP(dmg * 0.15); } },
};

// ---------- loại quái rồng (dùng chung makeEnemy / mạng của quái) ----------
// mechAt: mốc % máu kích hoạt cơ chế đặc biệt · skills: cd / first / range (min: tầm tối thiểu, p2: chỉ phase 2)
const DR_HP = 110000; // đo: Tristana cấp 13 + 4 món ~800–1100 DPS, đánh trúng ~60% thời gian -> ~4 phút / rồng (1 người)
const DR_BASE = { ai: 'dragon', mini: true, boss: true, speed: 3.4, r: 3.0, h: 5.4, range: 7, atkCd: 2.6, runRef: 5, hover: 0, score: 450 };
const DR_DMG = 2; // hệ số sát thương rồng (x2: buộc người chơi né chiêu thay vì đứng đỡ)
Object.assign(ETYPES, {
  d_fire: { ...DR_BASE, model: 'd_fire', el: 'fire', hp: DR_HP, dmg: 95 * DR_DMG, color: 0xff6a2a, mechAt: [0.67, 0.34],
    skills: { fireball: { cd: 6.5, first: 3, range: 34 }, breath: { cd: 11, first: 7, range: 15 }, meteor: { cd: 17, first: 12, range: 60 } } },
  d_water: { ...DR_BASE, model: 'd_water', el: 'water', hp: DR_HP, dmg: 90 * DR_DMG, color: 0x3ab8ff, mechAt: [0.7, 0.36],
    skills: { bubbles: { cd: 7, first: 3, range: 30 }, whirl: { cd: 12, first: 8, range: 32 }, tide: { cd: 16, first: 12, range: 60 } } },
  d_earth: { ...DR_BASE, model: 'd_earth', el: 'earth', hp: DR_HP * 0.62, dmg: 100 * DR_DMG, color: 0xd89a50, speed: 3.0, // giáp đá giảm 70% -> máu thật thấp hơn
    skills: { rock: { cd: 6, first: 3, range: 34 }, charge: { cd: 11, first: 5, range: 50, min: 7 }, quake: { cd: 15, first: 9, range: 24 } } },
  d_chem: { ...DR_BASE, model: 'd_chem', el: 'chem', hp: DR_HP * 0.8, dmg: 90 * DR_DMG, color: 0x8aff3a, revive: true, // + 40% máu khi tái sinh
    skills: { acid: { cd: 7, first: 3, range: 32 }, tether: { cd: 16, first: 6, range: 22 }, bombs: { cd: 13, first: 10, range: 60 } } },
  d_elder: { ...DR_BASE, model: 'd_elder', el: 'elder', hp: DR_HP * 2.4, dmg: 115 * DR_DMG, r: 3.8, h: 6.6, range: 8, atkCd: 2.4, color: 0xc08aff, score: 1500, mechAt: [0.5],
    skills: { spiral: { cd: 14, first: 5, range: 60 }, mark: { cd: 18, first: 11, range: 60 }, breath: { cd: 10, first: 8, range: 17 },
      elemental: { cd: 13, first: 3, range: 60, p2: true }, skyfall: { cd: 24, first: 9, range: 60, p2: true } } },
  // quái phụ dựng bằng code (không có model): Lõi Dung Nham (Hỏa Ngục), Linh Thủy (Triều Cường)
  d_core: { ai: 'dadd', proc: 'core', mini: true, hp: DR_HP * 0.045, speed: 0, r: 1.1, h: 2.6, dmg: 0, range: 0, atkCd: 99, color: 0xff6a2a, score: 15, runRef: 1, hover: 0 },
  d_spirit: { ai: 'dadd', proc: 'spirit', mini: true, hp: DR_HP * 0.03, speed: 2.8, r: 0.9, h: 1.9, dmg: 0, range: 0, atkCd: 99, color: 0x5ad0ff, score: 15, runRef: 1, hover: 0 },
});
const DS = {
  open: false, loaded: false, st: { fire: 'idle', water: 'idle', earth: 'idle', chem: 'idle', elder: 'lock' }, // idle / fight / dead · elder: lock / wait / fight / dead
  soul: null, won: false, leash: {}, elderT: 0, zone: 'valley', sendAcc: 0, tpT: 0, seen: false,
};
const dmgK = () => 1 + 0.15 * (coopN() - 1);
const Dm = (e, m = 1) => e.def.dmg * m * dmgK() * (e.enr || 1);
const isMe = (id) => (NET.on ? id === NET.id : true);
const posOfId = (id) => (isMe(id) ? P.pos : NET.remotes.get(id)?.obj.position || null);
const hitMe = (p, R) => playerHittable() && P.state !== 'air' && horizDist(P.pos, p) < R + CFG.player.radius;
function inCone(p, c, yaw, range, half) {
  const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
  if (d > range + 0.5) return false;
  if (d < 1.5) return true;
  return Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < half + Math.atan(0.6 / d);
}
function mouthPos(e) {
  if (e.mouthB) return e.mouthB.getWorldPosition(new THREE.Vector3());
  const y = e.root.rotation.y;
  return e.pos.clone().add(new THREE.Vector3(Math.sin(y) * e.def.r, e.def.h * 0.6, Math.cos(y) * e.def.r));
}
const dirOf = (yaw) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));

// ---------- tải model rồng (nền, sau khi vào game) ----------
// Attack1 / Spell1 chỉ có dữ liệu cổ-đầu-hàm (bị đánh dấu HỎNG): ghép thêm phần còn lại từ idle -> 'bite' / 'breath'
const DRAGON_ANIM = { idle: 'SRU_dragon_idle_aggro1.anm', run: 'Run', attacks: ['bite'], death: 'Death', spawn: null, roar: 'Spell2', land: 'Landing', rise: 'SRU_Dragon_Spawn.anm', stun: 'SRU_dragon_idle_alert3.anm' };
function mergeClip(name, part, base) {
  const vary = (t) => { const v = t.values, n = t.getValueSize(); for (let i = n; i < v.length; i++) if (Math.abs(v[i] - v[i % n]) > 1e-3) return true; return false; };
  const keep = part.tracks.filter((t) => vary(t) && t.name !== 'Root.position');
  const have = new Set(keep.map((t) => t.name));
  return new THREE.AnimationClip(name, part.duration, [...keep.map((t) => t.clone()), ...base.tracks.filter((t) => !have.has(t.name)).map((t) => t.clone())]);
}
let dragonsReady = null;
function loadDragons() {
  return (dragonsReady ??= Promise.all(ELS.map(async (el) => {
    const id = 'd_' + el, g = await loader.loadAsync(`assets/bosses/${el === 'chem' ? 'chemtech' : el}.glb`);
    g.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
    const idle = clips[DRAGON_ANIM.idle];
    clips.bite = mergeClip('bite', clips.Attack1, idle);
    clips.breath = mergeClip('breath', clips.Spell1, idle);
    CREEPS[id] = { file: `assets/bosses/${el === 'chem' ? 'chemtech' : el}.glb`, anim: { ...DRAGON_ANIM, rise: el === 'elder' ? 'SRU_Dragon_elder_Spawn.anm' : DRAGON_ANIM.rise } };
    const tmp = SkeletonUtils.clone(g.scene), mx = new THREE.AnimationMixer(tmp);
    mx.clipAction(idle).play();
    mx.update(0.01);
    tmp.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(tmp, true);
    CREEP_GLTF[id] = { scene: g.scene, clips, height: Math.max(0.05, box.max.y - Math.min(0, box.min.y)) };
  })).then(() => { DS.loaded = true; }).catch((err) => { console.warn('Không tải được model rồng', err); dragonsReady = null; }));
}
// model quái phụ dựng bằng code
function procModel(def) {
  if (VPROC[def.proc]) return VPROC[def.proc](def); // quái phụ cơ chế boss Hư Không
  const g = new THREE.Group();
  const halo = (color, s, y) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, blending: ADD, transparent: true, depthWrite: false })); sp.scale.setScalar(s); sp.position.y = y; g.add(sp); return sp; };
  if (def.proc === 'core') {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), new THREE.MeshStandardMaterial({ color: 0x2a1610, emissive: 0xff4a10, emissiveIntensity: 0.6, roughness: 0.8, flatShading: true }));
    rock.position.y = 1.5;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), new THREE.MeshBasicMaterial({ color: 0xffc060 }));
    core.position.y = 1.5;
    g.add(rock, core);
    halo(0xff6a2a, 4.5, 1.5);
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), new THREE.MeshStandardMaterial({ color: 0x3a2a24, roughness: 1, flatShading: true }));
      const a = (i / 5) * Math.PI * 2;
      s.position.set(Math.cos(a) * 1.1, 0.2, Math.sin(a) * 1.1);
      g.add(s);
    }
    g.userData.spin = rock;
  } else {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 14), new THREE.MeshStandardMaterial({ color: 0x3ab8ff, emissive: 0x1a70c0, emissiveIntensity: 0.8, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.8 }));
    orb.position.y = 1.1;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshBasicMaterial({ color: 0xe0faff }));
    core.position.y = 1.1;
    g.add(orb, core);
    halo(0x5ad0ff, 3.5, 1.1);
    g.userData.spin = orb;
  }
  return g;
}

// ---------- vùng đi lại trong Long Giới: sảnh + 4 hành lang + 4 đấu trường (hành lang bị chặn khi đang đánh) ----------
function realmClamp(pos, rad) {
  const lx = pos.x - DR_C.x, lz = pos.z - DR_C.z;
  let bx = lx, bz = lz, bd = Infinity;
  const tryPt = (x, z) => { const d = (x - lx) ** 2 + (z - lz) ** 2; if (d < bd) { bd = d; bx = x; bz = z; } return d < 1e-8; };
  const circ = (cx, cz, R) => {
    const r = R - rad, dx = lx - cx, dz = lz - cz, d = Math.hypot(dx, dz);
    return d <= r ? tryPt(lx, lz) : tryPt(cx + (dx / (d || 1)) * r, cz + (dz / (d || 1)) * r);
  };
  if (circ(0, 0, RG.hubR)) return;
  for (const a of ARMS) {
    const [dx, dz] = a.dir;
    if (circ(dx * RG.arenaD, dz * RG.arenaD, RG.arenaR)) return;
    // cửa 1 chiều: tướng mình chỉ bị chặn khi đã ở trong đấu trường đó (người vào sau vẫn vào được); quái / vật khác luôn bị chặn
    const closed = DS.st[a.el] === 'fight' && (rad !== CFG.player.radius || P.arenaEl === a.el);
    const s0 = RG.hubR - 4, s1 = (closed ? RG.arenaD - RG.arenaR - 1.5 : RG.arenaD - RG.arenaR + 4) - (closed ? rad : 0);
    const along = lx * dx + lz * dz, side = -lx * dz + lz * dx, h = RG.armW / 2 - rad;
    const al = THREE.MathUtils.clamp(along, s0, s1), sd = THREE.MathUtils.clamp(side, -h, h);
    if (tryPt(al * dx - sd * dz, al * dz + sd * dx)) return;
  }
  pos.x = DR_C.x + bx; pos.z = DR_C.z + bz;
}

// ---------- dựng Long Giới (1 lần lúc tải trang) ----------
const realmGroup = new THREE.Group();
scene.add(realmGroup);
const RFX = { gates: {}, labels: {}, rings: {}, pad: null, sigil: null, flame: null };
const REALM_PAL = { sky: { top: 0x05030e, mid: 0x24103c, horizon: 0x7a3a6a }, fog: [50, 190], fogColor: 0x1a0f26, hemi: [0xdcd0ff, 0x2a1830, 1.05], sun: [0xffe0f0, 2.3] };
function applyPalette(M) {
  const u = skyDome.material.uniforms;
  u.top.value.setHex(M.sky.top); u.mid.value.setHex(M.sky.mid); u.hor.value.setHex(M.sky.horizon);
  scene.background.setHex(M.fogColor);
  scene.fog.color.setHex(M.fogColor); scene.fog.near = M.fog[0]; scene.fog.far = M.fog[1];
  hemi.color.setHex(M.hemi[0]); hemi.groundColor.setHex(M.hemi[1]); hemi.intensity = M.hemi[2];
  sun.color.setHex(M.sun[0]); sun.intensity = M.sun[1];
}
function realmFloorTex(tint, seed) {
  const nz = vnoise(seed, 16), nz2 = vnoise(seed + 9, 32);
  const t = pixelTex(256, 256, (u, v, x, y) => {
    const gx = x % 64, gy = y % 64, tile = (((x >> 6) * 7 + (y >> 6) * 13) % 5) / 5;
    const edge = gx < 2 || gy < 2 ? 0.5 : gx < 4 || gy < 4 ? 0.8 : 1;
    const l = (0.72 + nz(u * 16, v * 16) * 0.3 + nz2(u * 32, v * 32) * 0.12 + tile * 0.12) * edge;
    return [tint[0] * l, tint[1] * l, tint[2] * l, 255];
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function textSprite(text, css, sub = '') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.font = '800 64px sans-serif';
  g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.75)';
  g.strokeText(text, 256, 78); g.fillStyle = css; g.fillText(text, 256, 78);
  if (sub) { g.font = '700 34px sans-serif'; g.lineWidth = 7; g.strokeText(sub, 256, 132); g.fillStyle = '#fff'; g.fillText(sub, 256, 132); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
  s.scale.set(12, 3.75, 1);
  return s;
}
// cổng xoáy: vòng đá + mặt xoáy (shader) đứng thẳng
function makePortal(pos, color, color2, face = 0) {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = face;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.3, 12, 48), new THREE.MeshStandardMaterial({ color: 0x2a2232, emissive: color, emissiveIntensity: 1.4, roughness: 0.5, metalness: 0.3, flatShading: true }));
  ring.position.y = 2.9;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48), new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, c1: { value: new THREE.Color(color) }, c2: { value: new THREE.Color(color2) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; uniform vec3 c1, c2; varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0; float r = clamp(length(p), 0.0, 1.0); float a = atan(p.y, p.x);
      float s1 = sin(a * 3.0 + r * 11.0 - t * 4.0) * 0.5 + 0.5, s2 = sin(a * 5.0 - r * 15.0 + t * 6.0) * 0.5 + 0.5;
      vec3 c = mix(c1, c2, s1 * s2) * (0.5 + 1.3 * (1.0 - r)) * (0.75 + 0.5 * s1);
      gl_FragColor = vec4(c, clamp((1.0 - r) * 3.0, 0.0, 1.0));
    }`,
    transparent: true, depthWrite: false, blending: ADD, side: THREE.DoubleSide,
  }));
  disc.position.y = 2.9;
  const stone = new THREE.MeshStandardMaterial({ color: 0x4a4250, roughness: 0.9, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.5, 10), stone);
  base.position.y = 0.25;
  g.add(ring, disc, base);
  for (const s of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.6, 0.7), stone);
    col.position.set(s * 2.9, 2.8, 0);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshBasicMaterial({ color: color2 }));
    gem.position.set(s * 2.9, 6, 0);
    g.add(col, gem);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, blending: ADD, transparent: true, depthWrite: false, opacity: 0.7 }));
  halo.scale.setScalar(9); halo.position.y = 2.9;
  g.add(halo);
  scene.add(g);
  return { g, ring, disc, u: disc.material.uniforms, open: 1, color, color2 };
}
const VP = makePortal(V_GATE, 0xb070ff, 0xffc070, 0); // cổng ở thung lũng (ẩn tới khi mở)
VP.g.visible = false; VP.open = 0;
const RP = makePortal(R_GATE, 0x59b3ff, 0xffe0a0, Math.atan2(DR_C.x - R_GATE.x, DR_C.z - R_GATE.z)); // cổng về
function buildRealm() {
  const G = realmGroup;
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2e2636, roughness: 1, flatShading: true });
  const flat = (geo, mat, x, z, y = 0) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; G.add(m); return m; };
  const addMat = (color, opacity, map = null) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
  // sảnh
  const hubTex = realmFloorTex([118, 110, 132], 71);
  hubTex.repeat.set(RG.hubR / 4, RG.hubR / 4);
  flat(new THREE.CircleGeometry(RG.hubR, 72), new THREE.MeshStandardMaterial({ map: hubTex, roughness: 0.9 }), DR_C.x, DR_C.z);
  const under = (x, z, R) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.3, 18, 22), rockMat); m.position.set(x, -9.1, z); G.add(m); };
  under(DR_C.x, DR_C.z, RG.hubR);
  RFX.sigil = flat(PLANE, addMat(0xc08aff, 0.28, TEX.rune), DR_C.x, DR_C.z, 0.03);
  RFX.sigil.scale.setScalar(13); RFX.sigil.renderOrder = 2;
  const hubRing = flat(new THREE.RingGeometry(RG.hubR - 0.35, RG.hubR, 96), addMat(0xc08aff, 0.5), DR_C.x, DR_C.z, 0.04);
  hubRing.renderOrder = 2;
  // vòng lửa phase 2 của Rồng Ngàn Tuổi (ẩn)
  RFX.flame = flat(new THREE.RingGeometry(RG.hubR - 4, RG.hubR, 96), addMat(0xff6a2a, 0), DR_C.x, DR_C.z, 0.05);
  RFX.flame.visible = false; RFX.flame.renderOrder = 3;
  // bệ hồi sinh / cửa hàng
  const pr = flat(new THREE.RingGeometry(4.2, 4.6, 64), addMat(0x59b3ff, 0.7), R_PAD.x, R_PAD.z, 0.05);
  const pd = flat(new THREE.CircleGeometry(4.4, 48), addMat(0x2a7aff, 0.14), R_PAD.x, R_PAD.z, 0.045);
  RFX.pad = { ring: pr, disc: pd };
  const padLabel = textSprite('BỆ HỒI SINH', '#8fd0ff', 'P: Cửa hàng');
  padLabel.position.set(R_PAD.x, 4.2, R_PAD.z); padLabel.scale.multiplyScalar(0.55);
  G.add(padLabel);
  const gateLabel = textSprite('VỀ CĂN CỨ', '#8fd0ff');
  gateLabel.position.set(R_GATE.x, 7.4, R_GATE.z); gateLabel.scale.multiplyScalar(0.5);
  G.add(gateLabel);
  const rims = [], spires = [], crystals = [];
  const rimAround = (cx, cz, R, skip) => {
    const n = Math.round((Math.PI * 2 * R) / 1.7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      if (skip.some(([sx, sz]) => dx * sx + dz * sz > Math.cos(Math.atan((RG.armW / 2 + 0.8) / R)))) continue;
      const s = 0.45 + ((i * 37) % 7) * 0.06;
      rims.push({ x: cx + dx * (R + 0.4), y: s * 0.3, z: cz + dz * (R + 0.4), s, sy: s * (1 + ((i * 13) % 5) * 0.25), ry: i, c: [0x4a4252, 0x3e3846, 0x58505e][i % 3] });
    }
  };
  rimAround(DR_C.x, DR_C.z, RG.hubR, ARMS.map((a) => a.dir));
  ARMS.forEach((a, ai) => {
    const D = DRAGON[a.el], [dx, dz] = a.dir;
    // hành lang
    const len = RG.arenaD - RG.arenaR - RG.hubR + 2, mid = RG.hubR + len / 2 - 1, alongZ = dx === 0;
    const ct = realmFloorTex([104, 98, 116], 80 + ai);
    ct.repeat.set(RG.armW / 4, len / 4);
    const cor = flat(new THREE.PlaneGeometry(RG.armW, len), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.9 }), DR_C.x + dx * mid, DR_C.z + dz * mid, -0.01);
    if (!alongZ) cor.rotation.z = Math.PI / 2;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(alongZ ? RG.armW : len, 3, alongZ ? len : RG.armW), rockMat);
    slab.position.set(DR_C.x + dx * mid, -1.6, DR_C.z + dz * mid);
    G.add(slab);
    for (let s = RG.hubR + 1; s < RG.arenaD - RG.arenaR; s += 3.2) for (const sd of [-1, 1]) {
      const x = DR_C.x + dx * s - dz * sd * (RG.armW / 2 + 0.35), z = DR_C.z + dz * s + dx * sd * (RG.armW / 2 + 0.35);
      rims.push({ x, y: 0.2, z, s: 0.4, sy: 0.6, ry: s, c: 0x4a4252 });
      crystals.push({ x, y: 1.0, z, s: 0.26, sy: 0.6, ry: s, c: D.color });
    }
    // đấu trường
    const at = realmFloorTex(D.tint, 90 + ai);
    at.repeat.set(RG.arenaR / 4, RG.arenaR / 4);
    flat(new THREE.CircleGeometry(RG.arenaR, 80), new THREE.MeshStandardMaterial({ map: at, roughness: 0.9 }), a.c.x, a.c.z);
    under(a.c.x, a.c.z, RG.arenaR);
    const rune = flat(PLANE, addMat(D.color, 0.3, TEX.rune), a.c.x, a.c.z, 0.03);
    rune.scale.setScalar(RG.arenaR * 0.62); rune.renderOrder = 2;
    const crack = flat(PLANE, addMat(D.color, 0.32, TEX.crack), a.c.x, a.c.z, 0.035);
    crack.scale.setScalar(RG.arenaR * 0.95); crack.renderOrder = 2;
    const ring = flat(new THREE.RingGeometry(RG.arenaR - 0.4, RG.arenaR, 112), addMat(D.color, 0.6), a.c.x, a.c.z, 0.04);
    ring.renderOrder = 2;
    RFX.rings[a.el] = [rune, crack, ring];
    rimAround(a.c.x, a.c.z, RG.arenaR, [[-dx, -dz]]);
    for (let i = 0; i < 9; i++) {
      const ang = Math.atan2(-dx, -dz) + 0.45 + (i / 9) * (Math.PI * 2 - 0.9);
      const h = 5 + ((i * 7) % 4) * 1.6;
      spires.push({ x: a.c.x + Math.sin(ang) * (RG.arenaR + 2.4), y: h / 2, z: a.c.z + Math.cos(ang) * (RG.arenaR + 2.4), sx: 1, sy: h, sz: 1, ry: i, c: D.color });
    }
    // tường chắn (hiện khi đang đánh) + biển tên
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(RG.armW + 1, 7), addMat(D.color, 0));
    gate.position.set(DR_C.x + dx * (RG.arenaD - RG.arenaR - 0.6), 3.5, DR_C.z + dz * (RG.arenaD - RG.arenaR - 0.6));
    gate.rotation.y = alongZ ? 0 : Math.PI / 2;
    gate.visible = false; gate.renderOrder = 4;
    G.add(gate);
    RFX.gates[a.el] = gate;
    const lb = textSprite(D.name.toUpperCase(), D.css, 'Đấu trường');
    lb.position.set(DR_C.x + dx * (RG.arenaD - RG.arenaR - 3), 7.5, DR_C.z + dz * (RG.arenaD - RG.arenaR - 3));
    G.add(lb);
    RFX.labels[a.el] = lb;
  });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.4, flatShading: true });
  const inst = (geo, mat, list, o) => { const m = instanced(geo, mat, list, o); if (m) { mapGroup.remove(m); G.add(m); } return m; };
  inst(new THREE.DodecahedronGeometry(1, 0), stoneMat, rims, { cast: false });
  inst(new THREE.OctahedronGeometry(1, 0), glowMat, crystals, { recv: false });
  inst(new THREE.ConeGeometry(0.9, 1, 5).translate(0, 0, 0), glowMat, spires, { cast: false, recv: false });
  // đá trôi lơ lửng xung quanh + sao
  const r = rng(4242), floaters = [];
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2, d = 40 + r() * 140, x = DR_C.x + Math.cos(a) * d, z = DR_C.z + Math.sin(a) * d, y = -35 + r() * 55;
    const lx = x - DR_C.x, lz = z - DR_C.z;
    if (y > -8 && (Math.hypot(lx, lz) < RG.hubR + 8 || ARMS.some((A) => Math.hypot(x - A.c.x, z - A.c.z) < RG.arenaR + 8) || (Math.abs(lx) < 10 || Math.abs(lz) < 10) && Math.hypot(lx, lz) < RG.arenaD)) continue;
    const s = 1 + r() * 4;
    floaters.push({ x, y, z, sx: s, sy: s * (0.6 + r() * 0.8), sz: s, ry: r() * 6, rx: r(), c: [0x3a3242, 0x4a4050, 0x2e2836][(r() * 3) | 0] });
  }
  inst(new THREE.DodecahedronGeometry(1, 0), stoneMat, floaters, { recv: false });
  const sp = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const u = r() * 2 - 1, t = r() * Math.PI * 2, k = Math.sqrt(1 - u * u);
    sp.set([DR_C.x + k * Math.cos(t) * 200, Math.abs(u) * 140 - 20, DR_C.z + k * Math.sin(t) * 200], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xe8e0ff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, map: softDot(), depthWrite: false }));
  stars.frustumCulled = false;
  G.add(stars);
}
buildRealm();

// ---------- các vật thể kỹ năng (mọi máy tự mô phỏng, chỉ tính trúng tướng của mình) ----------
const LOBS = [], HAZ = [], TELE = [], DOBJ = [];
const LOB_GEO = new THREE.IcosahedronGeometry(1, 1), ROCK_GEO = new THREE.DodecahedronGeometry(1, 0);
// quả cầu bay theo cung parabol (h = độ cao đỉnh), chạm đất gọi onLand
function lob(from, to, T, color, size, onLand, { h = 6, rock = false } = {}) {
  const m = new THREE.Mesh(rock ? ROCK_GEO : LOB_GEO, rock ? new THREE.MeshStandardMaterial({ color: 0x6a5540, roughness: 1, flatShading: true }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4) }));
  m.scale.setScalar(size);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, blending: ADD, transparent: true, depthWrite: false }));
  halo.scale.setScalar(rock ? 3 : 5);
  m.add(halo);
  m.position.copy(from);
  scene.add(m);
  LOBS.push({ m, from: from.clone(), to: to.clone(), t: 0, T, h, color, size, rock, onLand });
}
function updateLobs(dt) {
  for (let i = LOBS.length - 1; i >= 0; i--) {
    const L = LOBS[i];
    L.t += dt;
    const k = Math.min(1, L.t / L.T);
    L.m.position.lerpVectors(L.from, L.to, k);
    L.m.position.y += L.h * 4 * k * (1 - k);
    L.m.rotation.x += dt * 4; L.m.rotation.y += dt * 3;
    if (Math.random() < 0.7) emit(L.m.position, { n: 1, color: L.color, color2: L.rock ? 0x8a7a68 : 0xffffff, speed: 0.6, life: [0.2, 0.4], size: L.size * 1.4, sizeEnd: 0.05, drag: 3 });
    if (k >= 1) {
      scene.remove(L.m);
      L.m.material.dispose(); L.m.children[0].material.dispose();
      LOBS.splice(i, 1);
      L.onLand?.();
    }
  }
}
// vùng nguy hiểm trên đất (dung nham, axit, khí độc): gây dps mỗi 0.5s cho tướng của mình
function hazard(pos, r, T, dps, color, kind = 'lava') {
  const mk = (geo, op) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.06, pos.z); m.scale.setScalar(r); m.renderOrder = 2; m.userData.op = op;
    scene.add(m);
    return m;
  };
  HAZ.push({ pos: pos.clone().setY(0), r, T, t: 0, dps, color, kind, acc: 0.25, ms: [mk(CIRCLE, 0.28), mk(RING, 0.7)] });
}
function updateHazards(dt) {
  for (let i = HAZ.length - 1; i >= 0; i--) {
    const H = HAZ[i];
    H.t += dt;
    const f = Math.min(1, H.t * 4, (H.T - H.t) * 1.5) * (0.85 + 0.15 * Math.sin(gameTime * 7 + i));
    for (const m of H.ms) m.material.opacity = m.userData.op * f;
    if (Math.random() < dt * (H.kind === 'gas' ? 10 : 6)) {
      const p = H.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * H.r * 1.6, 0.2, (Math.random() - 0.5) * H.r * 1.6));
      if (H.kind === 'gas') emit(p.setY(0.6), { type: 'smoke', n: 1, color: H.color, speed: 0.5, up: 0.8, life: [0.8, 1.4], size: 1.4, sizeEnd: 3, alpha: 0.35 });
      else emit(p, { n: 1, color: H.color, color2: 0xffffff, speed: 0.6, up: 2.2, life: [0.4, 0.8], size: 0.3 });
    }
    if (H.dps > 0 && horizDist(P.pos, H.pos) < H.r + CFG.player.radius * 0.5 && playerHittable() && P.state !== 'air') {
      if ((H.acc += dt) >= 0.5) { H.acc -= 0.5; hurtPlayer(H.dps * 0.5); }
    }
    if (H.t >= H.T) {
      for (const m of H.ms) { scene.remove(m); m.material.dispose(); }
      HAZ.splice(i, 1);
    }
  }
}
// cảnh báo (teleCircle / teleLine / teleCone) tự lấp đầy trong T giây rồi biến mất
function warnAt(tele, T) { TELE.push({ ...tele, t: 0, T }); return tele; }
function updateTele(dt) {
  for (let i = TELE.length - 1; i >= 0; i--) {
    const w = TELE[i];
    w.t += dt;
    w.upd?.(Math.min(1, w.t / w.T));
    if (w.t >= w.T) { for (const m of w.fx) { scene.remove(m); m.material.dispose(); if (m.userData.ownGeo) m.geometry.dispose(); } TELE.splice(i, 1); }
  }
}
// vật thể có logic riêng (sóng, vòng địa chấn, xích, ấn, xoáy nước): o.upd(dt) trả false = xoá, o.end() dọn
function dobj(o) { o.t = 0; DOBJ.push(o); return o; }
function updateDobj(dt) {
  for (let i = DOBJ.length - 1; i >= 0; i--) {
    const o = DOBJ[i];
    o.t += dt;
    if (o.upd(dt) === false) { o.end?.(); DOBJ.splice(i, 1); }
  }
}
function teleCone(pos, yaw, range, half, color) {
  const geo = new THREE.CircleGeometry(1, 40, -Math.PI / 2 - half, half * 2);
  const mk = (op) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
    m.userData.ownGeo = true;
    m.rotation.set(-Math.PI / 2, 0, yaw);
    m.position.set(pos.x, 0.08, pos.z);
    m.scale.setScalar(range);
    m.renderOrder = 2;
    scene.add(m);
    return m;
  };
  const base = mk(0.16), fill = mk(0.3);
  return { fx: [base, fill], upd: (k) => fill.scale.setScalar(range * Math.max(0.02, k)) };
}
// khiên / cột nước bao quanh rồng khi miễn sát thương
function shieldFx(e, on, color = 0xffffff) {
  if (e.shield) { e.root.remove(e.shield); e.shield.material.dispose(); e.shield = null; }
  if (!on) return;
  const m = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
  m.scale.set(e.def.r * 1.5, e.def.h * 0.75, e.def.r * 1.5);
  m.position.y = e.def.h * 0.45;
  e.root.add(m);
  e.shield = m;
  sfx('dShield', { pos: e.pos.clone(), vol: 0.8 });
}
// thông báo cho người đang ở gần đấu trường của rồng e
function arenaBanner(e, text, T = 3) { if (e.arena && horizDist(P.pos, e.arena.c) < e.arena.R + 12) banner(text, T); }
function clearArenaFx(c, R) {
  const inA = (p) => horizDist(p, c) < R + 4;
  for (let i = HAZ.length - 1; i >= 0; i--) if (inA(HAZ[i].pos)) { for (const m of HAZ[i].ms) { scene.remove(m); m.material.dispose(); } HAZ.splice(i, 1); }
  for (let i = DOBJ.length - 1; i >= 0; i--) if (!DOBJ[i].c || inA(DOBJ[i].c)) { DOBJ[i].end?.(); DOBJ.splice(i, 1); }
}

// ---------- Thổ Long: cột đá trong đấu trường (chặn đạn, rồng húc vào thì vỡ giáp) ----------
const EP = [];
const EP_MAT = new THREE.MeshStandardMaterial({ color: 0x7a6650, roughness: 1, flatShading: true });
function earthPillars(reset) {
  const a = armOf('earth');
  if (!EP.length) for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.3, x = a.c.x + Math.sin(ang) * 14, z = a.c.z + Math.cos(ang) * 14;
    const g = new THREE.Group();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.1, 5.6, 7), EP_MAT);
    col.position.y = 2.8; col.castShadow = true; col.receiveShadow = true;
    const top = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 0), EP_MAT);
    top.position.y = 5.8; top.rotation.set(i, i * 2, 0);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffc070 }));
    gem.position.y = 3.4; gem.position.z = 1.7;
    g.add(col, top, gem);
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(a.c.x - x, a.c.z - z);
    realmGroup.add(g);
    const hit = new THREE.Mesh(structHitGeo, hitMatInv);
    hit.scale.set(1.9, 6, 1.9);
    hit.position.set(x, 3, z);
    realmGroup.add(hit);
    EP.push({ x, z, r: 1.9, h: 6, mesh: hit, g, alive: false, rise: 1 });
  }
  if (reset) for (const p of EP) epSet(p, true, true);
}
function epSet(p, on, instant = false) {
  const i = pillars.findIndex((q) => q === p.col);
  if (!on && i >= 0) { pillars.splice(i, 1); pillarMeshes.splice(pillarMeshes.indexOf(p.mesh), 1); }
  if (on && i < 0) { p.col = { x: p.x, z: p.z, r: p.r, h: p.h, mesh: p.mesh }; pillars.push(p.col); pillarMeshes.push(p.mesh); }
  p.alive = on;
  p.rise = on ? (instant ? 1 : 0) : 1;
  p.g.visible = on;
  if (on) p.g.position.y = instant ? 0 : -6;
}
function updateEarthPillars(dt) {
  for (const p of EP) if (p.alive && p.rise < 1) {
    p.rise = Math.min(1, p.rise + dt / 1.6);
    p.g.position.y = -6 * (1 - p.rise) ** 2;
    if (Math.random() < 0.5) emit(new THREE.Vector3(p.x, 0.3, p.z), { type: 'smoke', n: 1, color: 0x8a7a68, speed: 2, flat: true, up: 0.6, life: [0.5, 0.9], size: 1, sizeEnd: 2.2, alpha: 0.4 });
  }
}

// ---------- kỹ năng rồng (chạy trên mọi máy qua EACT.dsk) ----------
const DSK = {
  // cắn: hình quạt trước mặt
  bite(e, o) {
    if (o.yw != null) e.root.rotation.y = o.yw;
    const col = e.def.color;
    creepAttack(e, 'bite', 1.1, 0.42, () => {
      const yw = e.root.rotation.y, f = e.pos.clone().addScaledVector(dirOf(yw), e.def.r + 1.6);
      shockwave(f, 3.2, col, 0.35);
      emit(f.clone().setY(1), { type: 'star', n: 10, color: col, color2: 0xffffff, speed: 7, up: 3, grav: 12, life: [0.25, 0.5], size: 0.35 });
      if (playerHittable() && inCone(P.pos, e.pos, yw, e.def.range + e.def.r * 0.4, 0.85)) { hurtPlayer(Dm(e, 1)); sfx('thud', { vol: 0.9 }); }
    });
    sfx('growl', { pos: e.pos.clone(), vol: 0.7 });
  },
  // phun lửa quét: cảnh báo hình quạt rộng (cả vùng quét) rồi quét từ trái sang phải
  breath(e, o) {
    const col = o.col ?? e.def.color, c2 = DRAGON[e.def.el].c2, range = e.def.el === 'elder' ? 19 : 16, tele = 0.95, dur = 1.7;
    e.root.rotation.y = o.yw;
    const hits = [], N = 16;
    for (let i = 0; i < N; i++) hits.push([tele + (i / N) * dur, () => {
      const k = i / (N - 1), yw = o.yw + o.sw * (k * 2 - 1);
      e.root.rotation.y = yw;
      const m = mouthPos(e), dir = dirOf(yw).setY(-0.1).normalize();
      emit(m, { n: 9, dir, cone: 0.22, color: col, color2: c2, speed: 24, life: [0.35, 0.7], size: 0.8, sizeEnd: 2.6, drag: 1.1 });
      if (i % 3 === 0) emit(m, { type: 'smoke', n: 3, dir, cone: 0.3, color: 0x3a2a2a, speed: 14, life: [0.5, 0.9], size: 1.2, sizeEnd: 3.4, alpha: 0.35 });
      if (i % 4 === 0) lightFlash(m.clone().addScaledVector(dir, 6), col, 30, 14, 0.3);
      if (i % 2 === 0 && playerHittable() && P.state !== 'air' && inCone(P.pos, e.pos, yw, range, 0.3)) hurtPlayer(Dm(e, 0.42));
    }]);
    hits.push([tele, () => sfx('dBreath', { pos: e.pos.clone(), vol: 1 })]);
    startCast(e, 'breath', tele + dur + 0.15, { rec: 0.35, tele: teleCone(e.pos, o.yw, range, 0.3 + Math.abs(o.sw), col), teleT: tele, hits });
  },
  // Hỏa Long — Cầu Lửa: 3 quả cầu lửa bay vòng cung, nổ + để lại dung nham
  fireball(e, o) { DSK.lobs(e, o, { col: e.def.color, R: 3, mult: 1.0, kind: 'lava', haz: [2.8, 5, 0.35] }); },
  // Hóa Kỹ Long — Phun Axit: như cầu lửa nhưng vũng axit lâu hơn
  acid(e, o) { DSK.lobs(e, o, { col: e.def.color, R: 3.2, mult: 0.8, kind: 'acid', haz: [3.2, 8, 0.35] }); },
  // Thổ Long — Ném Đá: 1 tảng đá to, choáng
  rock(e, o) { DSK.lobs(e, o, { col: 0xd89a50, R: 3.2, mult: 1.15, stun: 0.8, rock: true }); },
  lobs(e, o, { col, R, mult, kind, haz, stun = 0, rock = false }) {
    e.root.rotation.y = o.yw;
    startCast(e, 'bite', 1.0, { rec: 0.25, hits: [[0.42, () => {
      const m = mouthPos(e);
      sfx(rock ? 'dRumble' : 'spit', { pos: e.pos.clone(), vol: rock ? 0.5 : 0.8 });
      o.to.forEach(([x, z], i) => {
        const p = new THREE.Vector3(x, 0, z);
        warnAt(teleCircle(p, R, col), 1.0 + i * 0.12);
        after(i * 0.12, () => lob(m, p, 1.0, col, rock ? 1.1 : 0.55, () => {
          if (rock) { groundSlam(p.clone().setY(0.3), R * 0.9, col); sfx('dRumble', { pos: p.clone(), vol: 0.6 }); }
          else { boom(p.clone().setY(0.6), R * 0.85, col); sfx('boom', { pos: p.clone(), vol: 0.6, minGap: 0.05 }); }
          if (hitMe(p, R)) hurtPlayer(Dm(e, mult), { stun });
          if (haz) hazard(p, haz[0], haz[1], Dm(e, haz[2]), col, kind);
        }, { rock, h: rock ? 8 : 6 }));
      });
    }]] });
  },
  // Hỏa Long — Mưa Thiên Thạch (cũng là đòn nguyên tố Lửa của Rồng Ngàn Tuổi)
  meteor(e, o) {
    const col = o.col ?? e.def.color;
    startCast(e, e.anims.roar, 2.2, { speed: 3 / 2.2, rec: 0.3, hits: [[0.5, () => { shockwave(e.pos, 9, col, 0.7); sfx('dRoar', { pos: e.pos.clone() }); }]] });
    o.to.forEach(([x, z], i) => {
      const p = new THREE.Vector3(x, 0, z), R = 3.2;
      after(0.6 + i * 0.12, () => {
        warnAt(teleCircle(p, R, col), 1.5);
        after(1.0, () => lob(p.clone().add(new THREE.Vector3(5, 28, -5)), p, 0.5, col, 1.1, () => {
          boom(p.clone().setY(0.8), R, col);
          sfx('boom', { pos: p.clone(), vol: 0.7, minGap: 0.04 });
          if (hitMe(p, R)) hurtPlayer(Dm(e, 1.3));
          hazard(p, R * 0.8, 4.5, Dm(e, 0.3), col, 'lava');
        }, { h: 0 }));
      });
    });
  },
  // Thủy Long — Bọt Nước: 2 loạt bong bóng chậm toả quạt, choáng
  bubbles(e, o) {
    e.root.rotation.y = o.yw;
    const vol = (off) => {
      if (e.dying) return;
      const from = mouthPos(e), n = 5 + Math.min(3, coopN() - 1), spread = 1.0;
      for (let i = 0; i < n; i++) {
        const a = o.yw + (i - (n - 1) / 2 + off) * (spread / (n - 1));
        spawnProj({ owner: 'enemy', kind: 'orb', pos: from.clone().setY(1.3), dir: dirOf(a), speed: 10, radius: 0.6, dmg: Dm(e, 0.55), stun: 1.0, color: 0x6ad8ff, range: 42 });
      }
      sfx('dSplash', { pos: e.pos.clone(), vol: 0.7 });
    };
    startCast(e, 'bite', 1.3, { rec: 0.3, hits: [[0.42, () => vol(0)], [0.85, () => vol(0.5)]] });
  },
  // Thủy Long — Xoáy Nước: kéo vào tâm, đứng ở tâm bị nhấn chìm
  whirl(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 7, col = e.def.color;
    startCast(e, 'breath', 1.2, { speed: 2.67 / 1.2, rec: 0.2 });
    warnAt(teleCircle(p, R, col), 1.0);
    after(1.0, () => {
      decal(p, R, TEX.rune, col, 4.5, { add: true, spin: -2.5, opacity: 0.8 });
      decal(p, R * 0.55, TEX.ring, 0xc8f4ff, 4.5, { add: true, spin: 4, opacity: 0.9 });
      sfx('dSplash', { pos: p.clone(), vol: 0.8 });
      dobj({ c: p, acc: 0, upd(dt) {
        if (Math.random() < 0.8) { const a = Math.random() * 6.28, r = R * Math.random(); emit(p.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.3, Math.sin(a) * r)), { n: 1, color: col, color2: 0xffffff, speed: 1, up: 1.5, life: [0.3, 0.6], size: 0.35 }); }
        const d = horizDist(P.pos, p);
        if (d < R + 0.5 && playerHittable() && P.state !== 'air' && d > 0.3) {
          P.pos.x += ((p.x - P.pos.x) / d) * 4.2 * dt; P.pos.z += ((p.z - P.pos.z) / d) * 4.2 * dt;
          pushOut(P.pos, CFG.player.radius);
          if (d < 2.6 && (this.acc += dt) >= 0.5) { this.acc -= 0.5; hurtPlayer(Dm(e, 0.3)); }
        }
        return this.t < 4.5;
      } });
    });
  },
  // Thủy Long — Sóng Thần: bức tường nước quét ngang đấu trường, chừa 2 khe
  tide(e, o) {
    const A = e.arena, col = o.col ?? 0x3ab8ff, dir = dirOf(o.ang), side = new THREE.Vector3(dir.z, 0, -dir.x);
    const span = A.R + 3, gw = 3, tele = 1.6, v = 11;
    startCast(e, e.anims.roar, 2.0, { speed: 1.5, rec: 0.3, hits: [[0.4, () => sfx('dRoar', { pos: e.pos.clone(), vol: 0.8 })]] });
    const g = new THREE.Group();
    g.rotation.y = o.ang;
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
    const foam = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.3, blending: ADD, depthWrite: false });
    const cuts = o.gaps.slice().sort((a, b) => a - b);
    let s0 = -span;
    const segs = [];
    for (const gpos of [...cuts, span + gw]) {
      const s1 = Math.min(span, gpos - gw);
      if (s1 > s0 + 0.5) segs.push([s0, s1]);
      s0 = gpos + gw;
    }
    for (const [a, b] of segs) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(b - a, 3.4, 1.8), mat);
      w.position.set((a + b) / 2, 1.7, 0);
      const f = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.35, 2.0), foam);
      f.position.set((a + b) / 2, 3.45, 0);
      g.add(w, f);
    }
    scene.add(g);
    const inGap = (sd) => cuts.some((c) => Math.abs(sd - c) < gw - 0.3);
    let hit = false;
    dobj({ c: A.c, upd(dt) {
      const moving = this.t > tele, front = -span + Math.max(0, this.t - tele) * v;
      g.position.copy(A.c).addScaledVector(dir, front);
      mat.opacity = moving ? 0.42 : 0.12 + 0.1 * Math.sin(this.t * 14);
      foam.opacity = moving ? 0.55 : 0.15;
      if (moving && Math.random() < 0.9) for (const [a, b] of segs) emit(g.position.clone().addScaledVector(side, a + Math.random() * (b - a)).setY(3.2), { n: 2, color: 0xe8fbff, color2: col, speed: 3, up: 3, grav: 9, life: [0.3, 0.6], size: 0.4 });
      if (moving && !hit && playerHittable() && P.state !== 'air' && horizDist(P.pos, A.c) < A.R + 2) {
        const rel = P.pos.clone().sub(A.c), al = rel.dot(dir), sd = rel.dot(side);
        if (Math.abs(al - front) < 1.2 && !inGap(sd)) { hit = true; hurtPlayer(Dm(e, 1.2), { knock: true }); sfx('dSplash', { vol: 1 }); }
      }
      if (moving && this.t - tele < 0.05) sfx('dSplash', { pos: g.position.clone(), vol: 1 });
      return front < span;
    }, end() { scene.remove(g); g.traverse((m) => m.geometry?.dispose()); mat.dispose(); foam.dispose(); } });
  },
  // Thổ Long — Địa Chấn: 3 vòng sóng đất lan ra, mỗi vòng có 1 khe để đứng
  quake(e, o) {
    const c = e.pos.clone().setY(0), col = o.col ?? 0xd89a50, GH = 0.5;
    const ring = (g) => {
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 96, 1, g - Math.PI / 2 + GH, Math.PI * 2 - GH * 2), mat);
      m.rotation.x = -Math.PI / 2; m.position.set(c.x, 0.09, c.z); m.renderOrder = 3;
      scene.add(m);
      groundSlam(c.clone().setY(0.3), 4, col);
      sfx('dRumble', { pos: c.clone(), vol: 0.8 });
      let R = e.def.r, hit = false;
      dobj({ c, upd(dt) {
        R += 9 * dt;
        m.scale.setScalar(R);
        mat.opacity = 0.85 * Math.min(1, (RG.arenaR + 6 - R) / 4);
        for (let k = 0; k < 2; k++) {
          const a = g + GH + Math.random() * (Math.PI * 2 - GH * 2);
          emit(c.clone().add(new THREE.Vector3(Math.sin(a) * R, 0.3, Math.cos(a) * R)), { type: 'smoke', n: 1, color: 0x8a7a68, speed: 1.5, up: 1, life: [0.4, 0.7], size: 0.8, sizeEnd: 1.8, alpha: 0.45 });
        }
        if (!hit && playerHittable() && P.state !== 'air') {
          const d = horizDist(P.pos, c), ang = Math.atan2(P.pos.x - c.x, P.pos.z - c.z);
          if (Math.abs(d - R) < 0.9 && Math.abs(wrapAngle(ang - g)) > GH - 0.08) { hit = true; hurtPlayer(Dm(e, 0.9), { knock: true }); }
        }
        return R < RG.arenaR + 6;
      }, end() { scene.remove(m); m.geometry.dispose(); mat.dispose(); } });
    };
    startCast(e, e.anims.roar, 2.9, { speed: 3 / 2.9, rec: 0.4, hits: o.gaps.map((g, i) => [0.8 + i * 0.9, () => ring(g)]) });
  },
  // Thổ Long — Húc Núi: cảnh báo dải thẳng, lao tới; đâm vào cột đá thì vỡ giáp + choáng
  charge(e, o) {
    e.root.rotation.y = o.yw;
    const dir = dirOf(o.yw), from = e.pos.clone().setY(0);
    startCast(e, e.anims.roar, 1.3, { speed: 3 / 1.3, rec: 0, tele: teleLine(from, dir, o.len + e.def.r, e.def.r * 0.85, 0xff8a3a), teleT: 1.3,
      hits: [[1.3, () => { e.dash = { from, dir, len: o.len, t: 0, T: o.len / 30, hit: false, pil: o.pil }; e.busyT = o.len / 30 + 0.2; playE(e, e.anims.run, { speed: 2.4, fade: 0.05 }); sfx('dRoar', { pos: e.pos.clone(), vol: 0.8 }); }]] });
  },
  // Hóa Kỹ Long — Xích Độc: nối dây độc tới 1–2 người, đứng gần càng lâu càng đau, chạy xa > 20m để đứt
  tether(e, o) {
    startCast(e, 'breath', 1.0, { speed: 2.67, rec: 0.2 });
    sfx('dGas', { pos: e.pos.clone(), vol: 0.8 });
    for (const id of o.ps) {
      const mat = new THREE.MeshBasicMaterial({ color: e.def.color, transparent: true, opacity: 0.7, blending: ADD, depthWrite: false });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1, 8, 1, true), mat);
      scene.add(beam);
      let n = 0, acc = 0;
      const me = isMe(id), up = new THREE.Vector3(0, 1, 0);
      if (me) toast('Xích Độc! Chạy xa rồng > 20m', '#9aff5a');
      dobj({ c: e.arena.c, upd(dt) {
        const tp = posOfId(id);
        if (e.dying || !tp || this.t > 6.5) return false;
        const a = mouthPos(e), b = tp.clone().setY(tp.y + 1.2), d = horizDist(tp, e.pos);
        beam.position.copy(a).lerp(b, 0.5);
        beam.scale.set(1 + 0.3 * Math.sin(this.t * 20), a.distanceTo(b), 1);
        beam.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
        mat.color.setHex(d > 15 ? 0xffe060 : e.def.color);
        mat.opacity = 0.5 + 0.3 * Math.sin(this.t * 12);
        if (Math.random() < 0.5) emit(a.clone().lerp(b, Math.random()), { n: 1, color: e.def.color, speed: 0.5, life: [0.3, 0.5], size: 0.3 });
        if (d > 20) { zap(a, b, 0xe8ff90, { T: 0.3 }); if (me) toast('Đứt Xích Độc!', '#e8ff90'); return false; }
        if (me && this.t > 0.6 && P.state !== 'dead' && (acc += dt) >= 0.5) { acc -= 0.5; hurtPlayer(Dm(e, 0.11 * (1 + 0.35 * n++))); }
        return true;
      }, end() { scene.remove(beam); beam.geometry.dispose(); mat.dispose(); } });
    }
  },
  // Hóa Kỹ Long — Bom Hóa Học: ném bình, bình nhấp nháy rồi nổ thành mây độc
  bombs(e, o) {
    const col = o.col ?? 0x8aff3a;
    startCast(e, e.anims.roar, 2.0, { speed: 1.5, rec: 0.3 });
    o.to.forEach(([x, z], i) => {
      const p = new THREE.Vector3(x, 0, z), R = 4.2;
      after(0.5 + i * 0.1, () => {
        warnAt(teleCircle(p, R, col), 2.3);
        lob(mouthPos(e), p, 1.0, col, 0.45, () => {
          const can = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0x5a6a4a, emissive: col, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.4 }));
          can.position.set(p.x, 0.45, p.z);
          scene.add(can);
          dobj({ c: p, upd() { can.material.emissiveIntensity = Math.sin(this.t * (10 + this.t * 25)) > 0 ? 2 : 0.3; return this.t < 1.3; }, end() {
            scene.remove(can); can.geometry.dispose(); can.material.dispose();
            boom(p.clone().setY(0.8), R * 0.8, col);
            sfx('dGas', { pos: p.clone(), vol: 0.7, minGap: 0.05 });
            if (hitMe(p, R)) hurtPlayer(Dm(e, 1.0));
            hazard(p, 4.5, 6, Dm(e, 0.3), col, 'gas');
          } });
        });
      });
    });
  },
  // Rồng Ngàn Tuổi — Tinh Cầu Xoắn: các tay xoắn bắn cầu sáng (phase 2: 2 chiều ngược nhau)
  spiral(e, o) {
    const T = o.dur, hits = [], col = e.def.color;
    for (let t = 0.6; t < T + 0.6; t += 0.16) hits.push([t, () => {
      if (e.dying) return;
      const from = e.pos.clone().setY(1.25);
      for (const sgn of o.dirs) for (let j = 0; j < o.n; j++) {
        const a = o.a0 + (j * Math.PI * 2) / o.n + sgn * (t - 0.6) * 1.15;
        spawnProj({ owner: 'enemy', kind: 'orb', pos: from.clone().addScaledVector(dirOf(a), e.def.r), dir: dirOf(a), speed: 9, radius: 0.45, dmg: Dm(e, 0.38), color: sgn > 0 ? col : 0xffc070, range: 34 });
      }
    }]);
    hits.push([0.6, () => { magicBurst(e.pos.clone().setY(3), col, 2); sfx('dShield', { pos: e.pos.clone() }); }]);
    startCast(e, e.anims.roar, T + 0.8, { speed: 3 / (T + 0.8), rec: 0.3, hits });
  },
  // Rồng Ngàn Tuổi — Ấn Thiên Phạt: đánh dấu mọi người, 3.6s sau nổ quanh người bị Ấn (đứng gần nhau = ăn nhiều lần)
  mark(e, o) {
    const col = e.def.color, R = 4.5;
    startCast(e, 'breath', 1.0, { speed: 2.67, rec: 0.2, hits: [[0.3, () => sfx('dRoar', { pos: e.pos.clone(), vol: 0.7 })]] });
    for (const id of o.ps) {
      const mk = (geo, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; scene.add(m); return m; };
      const edge = mk(RING, 0.85), fill = mk(CIRCLE, 0.25);
      if (isMe(id)) toast('Bạn bị Ấn! Tránh xa đồng đội', '#c9a0ff');
      dobj({ c: e.arena.c, upd() {
        const tp = posOfId(id);
        if (!tp) return false;
        for (const m of [edge, fill]) m.position.set(tp.x, 0.1, tp.z);
        edge.scale.setScalar(R); fill.scale.setScalar(R * Math.min(1, this.t / 3.6));
        if (Math.random() < 0.4) emit(tp.clone().setY(2.6), { type: 'star', n: 1, color: col, speed: 1, life: [0.3, 0.5], size: 0.35 });
        if (this.t >= 3.6) {
          boom(tp.clone().setY(1), R * 0.8, col);
          pillar(tp, col, 9, 1.4, 0.7);
          sfx('boom', { pos: tp.clone(), vol: 0.7, minGap: 0.03 });
          if (hitMe(tp, R)) hurtPlayer(Dm(e, 1.4));
          return false;
        }
        return true;
      }, end() { for (const m of [edge, fill]) { scene.remove(m); m.material.dispose(); } } });
    }
  },
  // Rồng Ngàn Tuổi — Thiên Thạch Trưởng Lão: cả sảnh trúng đòn trừ 1 khe hình quạt
  skyfall(e, o) {
    const A = e.arena, col = e.def.color, GH = 0.55, T = 3.4, R = A.R + 1;
    startCast(e, e.anims.roar, 2.4, { speed: 3 / 2.4, rec: 0.4, hits: [[0.4, () => sfx('dRoar', { pos: e.pos.clone() })]] });
    const geo = new THREE.CircleGeometry(1, 72, o.ang - Math.PI / 2 + GH, Math.PI * 2 - GH * 2);
    const safeGeo = new THREE.CircleGeometry(1, 24, o.ang - Math.PI / 2 - GH, GH * 2);
    const mk = (g, color, op) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false })); m.userData.ownGeo = true; m.rotation.x = -Math.PI / 2; m.position.set(A.c.x, 0.1, A.c.z); m.scale.setScalar(R); m.renderOrder = 2; scene.add(m); return m; };
    const base = mk(geo, 0xff3a6a, 0.14), fill = mk(geo, 0xff3a6a, 0.3), safe = mk(safeGeo, 0x9affc0, 0.22);
    warnAt({ fx: [base, fill, safe], upd: (k) => { fill.scale.setScalar(R * Math.max(0.02, k)); safe.material.opacity = 0.18 + 0.12 * Math.sin(k * 30); } }, T);
    after(T, () => {
      for (let i = 0; i < 16; i++) {
        const a = o.ang + GH + Math.random() * (Math.PI * 2 - GH * 2), r = 3 + Math.random() * (A.R - 3);
        const p = A.c.clone().add(new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
        after(Math.random() * 0.35, () => { pillar(p, col, 14, 1.6, 0.6); boom(p.clone().setY(0.6), 3, Math.random() < 0.5 ? col : 0xffc070); });
      }
      shake(0.6);
      sfx('dRumble', { vol: 1 });
      if (playerHittable() && horizDist(P.pos, A.c) < R + 1) {
        const d = horizDist(P.pos, A.c), ang = Math.atan2(P.pos.x - A.c.x, P.pos.z - A.c.z);
        if (d < 3 || Math.abs(wrapAngle(ang - o.ang)) > GH - 0.05) hurtPlayer(Dm(e, 2.4));
      }
    });
  },
  // Rồng Ngàn Tuổi phase 2 — Nguyên Tố Luân Hồi: lần lượt dùng đòn đặc trưng của 4 rồng
  elemental(e, o) { DSK[o.sub](e, o); },
};
// chủ phòng chọn tham số cho kỹ năng (vị trí ngắm, góc, ngẫu nhiên) — gửi kèm để mọi máy giống nhau
const rnd2 = (v) => [r2(v.x), r2(v.z)];
function arenaPts(e, n, near = []) {
  const A = e.arena, out = near.map((p) => rnd2(p));
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (A.R - 2); out.push([r2(A.c.x + Math.sin(a) * r), r2(A.c.z + Math.cos(a) * r)]); }
  return out;
}
const yawTo = (e, p) => r2(Math.atan2(p.x - e.pos.x, p.z - e.pos.z));
const inArenaTargets = (e, TG) => TG.filter((t) => t.ok && horizDist(t.pos, e.arena.c) < e.arena.R + 1);
const DPLAN = {
  fireball: (e, t) => ({ yw: yawTo(e, t.pos), to: [rnd2(t.pos), ...arenaPts(e, 0, [t.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8)), t.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8))])] }),
  acid: (e, t) => DPLAN.fireball(e, t),
  rock: (e, t) => ({ yw: yawTo(e, t.pos), to: [rnd2(t.pos)] }),
  breath: (e, t) => ({ yw: yawTo(e, t.pos), sw: Math.random() < 0.5 ? 0.6 : -0.6 }),
  meteor: (e, t, TG) => ({ to: arenaPts(e, 8 + 2 * coopN(), inArenaTargets(e, TG).map((x) => x.pos)) }),
  bubbles: (e, t) => ({ yw: yawTo(e, t.pos) }),
  whirl: (e, t) => ({ to: rnd2(t.pos) }),
  tide: (e) => {
    const g1 = (Math.random() * 2 - 1) * (RG.arenaR - 6);
    let g2 = (Math.random() * 2 - 1) * (RG.arenaR - 6);
    if (Math.abs(g2 - g1) < 11) g2 = g1 > 0 ? g1 - 13 : g1 + 13;
    return { ang: r2(Math.random() * Math.PI * 2), gaps: coopN() >= 3 ? [r2(g1)] : [r2(g1), r2(g2)] };
  },
  quake: () => ({ gaps: [0, 1, 2].map(() => r2(Math.random() * Math.PI * 2)) }),
  charge(e, t) {
    const yw = Math.atan2(t.pos.x - e.pos.x, t.pos.z - e.pos.z), dir = dirOf(yw), A = e.arena;
    const rel = e.pos.clone().sub(A.c).setY(0), b = rel.dot(dir), cc = rel.lengthSq() - (A.R - e.def.r) ** 2;
    let len = Math.max(4, -b + Math.sqrt(Math.max(0, b * b - cc))), pil = -1;
    EP.forEach((p, i) => {
      if (!p.alive) return;
      const q = new THREE.Vector3(p.x - e.pos.x, 0, p.z - e.pos.z), along = q.dot(dir), perp = Math.sqrt(Math.max(0, q.lengthSq() - along * along)), rr = p.r + e.def.r * 0.7;
      if (along > 0 && perp < rr) { const s = along - Math.sqrt(rr * rr - perp * perp); if (s < len) { len = Math.max(1, s); pil = i; } }
    });
    return { yw: r2(yw), len: r2(len), pil };
  },
  tether: (e, t, TG) => ({ ps: inArenaTargets(e, TG).sort((a, b) => horizDist(a.pos, e.pos) - horizDist(b.pos, e.pos)).slice(0, 2).map((x) => x.id) }),
  bombs: (e, t, TG) => ({ to: arenaPts(e, 4 + coopN(), inArenaTargets(e, TG).map((x) => x.pos)) }),
  spiral: (e) => ({ n: 4 + Math.min(2, coopN() - 1), dirs: e.phase === 2 ? [1, -1] : [Math.random() < 0.5 ? 1 : -1], a0: r2(Math.random() * 6.28), dur: 3.2 }),
  mark: (e, t, TG) => ({ ps: inArenaTargets(e, TG).map((x) => x.id) }),
  skyfall: () => ({ ang: r2(Math.random() * Math.PI * 2) }),
  elemental(e, t, TG) {
    const sub = ['meteor', 'quake', 'bombs', 'tide'][e.elemI++ % 4];
    return { ...DPLAN[sub](e, t, TG), sub, col: DRAGON[{ meteor: 'fire', quake: 'earth', bombs: 'chem', tide: 'water' }[sub]].color };
  },
};

// ---------- cơ chế đặc biệt (EACT.dmech) ----------
const DMECH = {
  // Hỏa Long — Hỏa Ngục: khiên lửa + 3 Lõi Dung Nham; phá hết trong 18s thì rồng choáng, không thì nổ cả đấu trường
  inferno(e, o) {
    e.mech = { k: 'inferno', t: 0, T: o.T };
    e.imm = true;
    shieldFx(e, true, 0xff6a2a);
    startCast(e, e.anims.roar, 2.0, { speed: 1.5, rec: 0.2, hits: [[0.5, () => { sfx('dRoar', { pos: e.pos.clone() }); shockwave(e.pos, 12, 0xff6a2a, 0.8); }]] });
    arenaBanner(e, 'HỎA NGỤC! Phá 3 Lõi Dung Nham!', 3);
    if (!e.ghost) e.mech.adds = o.pts.map(([x, z]) => { const c = makeEnemy('d_core', new THREE.Vector3(x, 0, z), 1); c.owner = e; return c; });
  },
  infernoEnd(e, o) {
    e.mech = null; e.imm = false;
    shieldFx(e, false);
    const A = e.arena;
    if (o.ok) {
      e.vulnT = 8; e.busyT = 5; cancelCast(e);
      playE(e, e.anims.stun, { speed: 1, fade: 0.2 });
      magicBurst(e.pos.clone().setY(3), 0xffd070, 2.5);
      arenaBanner(e, 'Hỏa Long bị choáng! +35% sát thương', 3);
    } else {
      shockwave(A.c, A.R * 1.2, 0xff6a2a, 1.1);
      for (let i = 0; i < 12; i++) after(i * 0.06, () => { const a = Math.random() * 6.28, r = Math.random() * A.R; boom(A.c.clone().add(new THREE.Vector3(Math.sin(a) * r, 1, Math.cos(a) * r)), 4, 0xff6a2a); });
      shake(0.7);
      sfx('dRumble', { vol: 1 });
      if (playerHittable() && horizDist(P.pos, A.c) < A.R + 2) hurtPlayer(CFG.player.hp * 0.6, { knock: true });
      if (!e.ghost) { for (const c of enemies) if (c.def.proc === 'core' && !c.dying) removeQuiet(c, true); e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.08); }
    }
  },
  // Thủy Long — Triều Cường: chìm vào cột nước (miễn sát thương, hồi máu), Linh Thủy bơi về hồi thêm
  surge(e, o) {
    e.mech = { k: 'surge', t: 0, T: 22 };
    e.imm = true;
    shieldFx(e, true, 0x3ab8ff);
    startCast(e, e.anims.roar, 2.0, { speed: 1.5, rec: 0.2, hits: [[0.5, () => { sfx('dSplash', { pos: e.pos.clone() }); shockwave(e.pos, 10, 0x3ab8ff, 0.8); }]] });
    arenaBanner(e, 'TRIỀU CƯỜNG! Chặn Linh Thủy!', 3);
    if (!e.ghost) e.mech.adds = o.pts.map(([x, z]) => { const c = makeEnemy('d_spirit', new THREE.Vector3(x, 0, z), 1); c.owner = e; return c; });
  },
  surgeEnd(e) {
    e.mech = null; e.imm = false;
    shieldFx(e, false);
    boom(e.pos.clone().setY(2), 5, 0x3ab8ff);
    sfx('dSplash', { pos: e.pos.clone() });
    if (!e.ghost) for (const c of enemies) if (c.def.proc === 'spirit' && !c.dying) removeQuiet(c, true);
  },
  // Linh Thủy chạm rồng: hồi máu rồng (chủ phòng), biến mất
  absorb(e) {
    boom(e.pos.clone().setY(1), 2, 0x5ad0ff);
    sfx('dSplash', { pos: e.pos.clone(), vol: 0.7 });
    removeQuiet(e, false);
  },
  // Thổ Long — cột đá mọc lại
  rise() { for (const p of EP) if (!p.alive) epSet(p, true); pushOut(P.pos, CFG.player.radius); sfx('dRumble', { vol: 0.7 }); },
  // Hóa Kỹ Long — Tái Sinh: hết máu lần đầu thì sống lại 40% máu, nhanh + mạnh hơn nhưng máu tự giảm
  revive(e, o) {
    e.revived = true; e.imm = true; e.hp = Math.max(e.hp, 1);
    cancelCast(e); e.dash = null;
    e.mech = { k: 'revive', t: 0, T: 3.2, hold: true };
    const rise = e.clips[e.anims.rise];
    if (rise) playE(e, e.anims.rise, { loop: false, speed: rise.duration / 3.2, restart: true, fade: 0.2 });
    pillar(e.pos, 0x8aff3a, 14, 3, 3.2);
    arenaBanner(e, 'HÓA KỸ LONG TÁI SINH!', 3);
    sfx('dRoar', { pos: e.pos.clone() });
    after(3.2, () => {
      if (e.dying) return;
      e.imm = false; e.mech = null; e.zomb = true;
      e.hp = o.hp; e.enr = 1.3; e.cdK = 0.65; e.spdK = 1.35;
      for (const m of e.mats) { if (m.emissive) m.userData.rankGlow = 0.5; }
      e.def = { ...e.def, color: 0xb0ff40 };
      magicBurst(e.pos.clone().setY(3), 0x8aff3a, 3);
      shockwave(e.pos, 12, 0x8aff3a, 0.8);
    });
  },
  // Rồng Ngàn Tuổi — sang phase 2: bay lên, đáp xuống thổi bay cả sảnh, vòng lửa ở mép sảnh
  ascend(e) {
    e.mech = { k: 'ascend', t: 0, T: 5.2, hold: true };
    e.imm = true;
    cancelCast(e);
    shieldFx(e, true, 0xffc070);
    playE(e, e.anims.roar, { loop: false, speed: 1.4, restart: true, fade: 0.2 });
    arenaBanner(e, 'RỒNG NGÀN TUỔI NỔI GIẬN!', 3.5);
    sfx('dRoar', { pos: e.pos.clone() });
    after(2.1, () => { if (!e.dying) playE(e, e.anims.land, { loop: false, speed: 5.67 / 2.9, restart: true, fade: 0.2 }); });
    after(4.6, () => {
      if (e.dying) return;
      const A = e.arena;
      shockwave(A.c, A.R * 1.3, 0xffc070, 1.0);
      shockwave(A.c, A.R, 0xc08aff, 0.7);
      groundSlam(e.pos.clone().setY(0.3), 8, 0xc08aff);
      shake(0.8);
      sfx('dRumble', { vol: 1 });
      if (playerHittable() && horizDist(P.pos, A.c) < A.R + 2) hurtPlayer(Dm(e, 1.0), { knock: true });
      RFX.flame.visible = true;
    });
    after(5.2, () => {
      if (e.dying) return;
      e.mech = null; e.imm = false; e.phase = 2; e.enr = 1.2; e.cdK = 0.75; e.spdK = 1.15;
      shieldFx(e, false);
      for (const m of e.mats) if (m.emissive) m.userData.rankGlow = 0.35;
      e.def = { ...e.def, color: 0xffa060 };
    });
  },
};
// bỏ quái im lặng (không thưởng, không anim chết): huỷ trận, Linh Thủy chạm rồng, lõi còn lại khi Hỏa Ngục nổ
function removeQuiet(e, fx = false) {
  if (e.dying) return;
  if (fx) boom(e.pos.clone().setY(1), 2, e.def.color);
  cancelCast(e); e.dash = null; e.mech = null;
  shieldFx(e, false);
  e.dying = true; e.dieT = 99; e.root.visible = false; e.bar.visible = false;
  GONE.add(e.nid);
}
// chủ phòng: Hóa Kỹ Long hết máu lần đầu
function dragonRevive(e) { e.hp = 1; enemyAct(e, 'dmech', { m: 'revive', hp: Math.round(e.maxHp * 0.4) }); }
// boss nhận sát thương: miễn (khiên / đang thức tỉnh), Giáp Đá, choáng (+35%)
function bossTakeMult(e) {
  if (e.def.vb) return e.vImmT > 0 || e.vShield ? 0 : e.vulnT > 0 ? 1.35 : 1; // boss Hư Không: miễn khi vừa xuất hiện / Trỗi Dậy / khiên cơ chế; choáng +35%
  if (!e.def.boss) return 1;
  if (e.imm || e.immT > 0) return 0;
  let m = 1;
  if (e.def.el === 'earth' && !(e.armorT > 0)) m *= 0.3;
  if (e.vulnT > 0) m *= 1.35;
  return m;
}

// gọi trong makeEnemy (mọi máy) khi tạo rồng
function dragonSetup(e) {
  const el = e.def.el, a = armOf(el);
  e.arena = el === 'elder' ? { c: DR_C, R: RG.hubR } : { c: a.c, R: RG.arenaR };
  e.mouthB = e.model.getObjectByName('Buffbone_Cstm_FireStart');
  e.mechDone = []; e.phase = 1; e.enr = 1; e.cdK = 1; e.spdK = 1; e.elemI = 0; e.immT = 0; e.vulnT = 0; e.armorT = 0;
  const rise = e.clips[e.anims.rise], T = rise ? rise.duration / 3 : 2;
  if (rise) playE(e, e.anims.rise, { loop: false, fade: 0, speed: 3, restart: true });
  e.busyT = T; e.immT = T;
  if (el === 'earth') earthPillars(true);
  if (DS.st[el] !== 'fight') DS.st[el] = 'fight';
  pillar(e.pos, e.def.color, 16, e.def.r * 1.2, 2.2);
  shockwave(e.pos, 14, e.def.color, 1.0);
  after(T * 0.6, () => { if (!e.dying) { sfx('dRoar', { pos: e.pos.clone() }); shockwave(e.pos, 16, e.def.color, 0.8); if (horizDist(P.pos, e.pos) < 40) shake(0.4); } });
  if (horizDist(P.pos, e.arena.c) < e.arena.R + 12) { banner(`${DRAGON[el].name} thức tỉnh!`, 3); after(3, () => toast(DRAGON[el].hint, DRAGON[el].css)); }
}
// mỗi frame cho rồng + quái phụ (thay phần AI chung trong updateEnemies)
function updateDragonUnit(e, dt, TG) {
  const def = e.def;
  e.kupT = 0; e.rootT = 0; e.blindT = 0; e.kb.set(0, 0, 0); e.pos.y = 0; // miễn hất tung / trói / mù / đẩy lùi
  e.vulnT -= dt; e.armorT -= dt; e.immT -= dt;
  if (def.ai === 'dadd') return updateDragonAdd(e, dt);
  if (e.mech) e.mech.t += dt;
  // hiệu ứng trạng thái
  if (e.shield) { e.shield.material.opacity = 0.18 + 0.1 * Math.sin(gameTime * 6); e.shield.rotation.y += dt; }
  if (e.zomb && (e.trailT = (e.trailT ?? 0) - dt) <= 0) { e.trailT = 1.1; hazard(e.pos, 2.6, 5, Dm(e, 0.22), 0x8aff3a, 'gas'); }
  if (def.el === 'earth' && e.armorT > 0 && Math.random() < dt * 6) emit(e.pos.clone().setY(def.h * 0.6), { type: 'star', n: 1, color: 0xffc070, speed: 2, up: 1, life: [0.3, 0.5], size: 0.3, spread: def.r });
  if (e.vulnT > 0 && Math.random() < dt * 8) emit(e.pos.clone().setY(def.h + 0.5), { type: 'star', n: 1, color: 0xffe080, speed: 1.5, life: [0.3, 0.6], size: 0.4, spread: 1 });
  if (e.dash) dragonDash(e, dt);
  if (e.cast) tickCast(e, dt);
  let mv = false, spd = 0;
  if (e.ghost) { ghostMove(e, dt); spd = e.gSpd; mv = spd > 0.5; }
  else if (!e.dash) { spd = dragonThink(e, dt, TG); mv = spd > 0; }
  if (e.busyT <= 0 && !e.cast && !e.dash && !e.mech?.hold) playE(e, mv ? e.anims.run : e.anims.idle, { fade: 0.3, speed: mv ? THREE.MathUtils.clamp(spd / def.runRef, 0.6, 1.8) : 1 });
  if (!e.ghost) {
    const A = e.arena, d = horizDist(e.pos, A.c), R = A.R - def.r * 0.8;
    if (d > R) { e.pos.x = A.c.x + ((e.pos.x - A.c.x) / d) * R; e.pos.z = A.c.z + ((e.pos.z - A.c.z) / d) * R; }
    // không đè lên cột đá (Thổ Long)
    for (const p of EP) if (p.alive && def.el === 'earth') { const dx = e.pos.x - p.x, dz = e.pos.z - p.z, dd = Math.hypot(dx, dz), mn = p.r + def.r * 0.7; if (dd < mn && dd > 1e-3) { e.pos.x = p.x + (dx / dd) * mn; e.pos.z = p.z + (dz / dd) * mn; } }
  }
}
// lao (Húc Núi): chủ phòng di chuyển; mọi máy kiểm tra trúng tướng của mình + va cột
function dragonDash(e, dt) {
  const D = e.dash;
  D.t += dt;
  const k = Math.min(1, D.t / D.T);
  if (!e.ghost) e.pos.copy(D.from).addScaledVector(D.dir, D.len * k);
  if (Math.random() < 0.8) emit(e.pos.clone().setY(0.4), { type: 'smoke', n: 2, color: 0x8a7a68, speed: 3, flat: true, up: 1, life: [0.5, 0.9], size: 1.2, sizeEnd: 2.6, alpha: 0.45 });
  if (!D.hit && playerHittable() && P.state !== 'air' && horizDist(P.pos, e.pos) < e.def.r + 1.2) { D.hit = true; hurtPlayer(Dm(e, 1.6), { knock: true }); }
  if (k < 1) return;
  e.dash = null;
  const p = EP[D.pil];
  if (p?.alive) {
    epSet(p, false);
    const at = new THREE.Vector3(p.x, 2, p.z);
    boom(at, 5, 0xd89a50);
    emit(at, { type: 'star', n: 30, color: 0x9a8a78, color2: 0xffc070, speed: 12, up: 6, grav: 18, life: [0.5, 1], size: 0.5 });
    emit(at, { type: 'smoke', n: 14, color: 0x8a7a68, speed: 5, up: 2, life: [0.8, 1.5], size: 2, sizeEnd: 4.5, alpha: 0.5 });
    sfx('dRumble', { pos: at, vol: 1 });
    if (horizDist(P.pos, at) < 30) shake(0.6);
    e.armorT = 12; e.busyT = 4.5;
    playE(e, e.anims.stun, { fade: 0.15 });
    arenaBanner(e, 'GIÁP ĐÁ VỠ! Dồn sát thương!', 3);
  } else {
    groundSlam(e.pos.clone().setY(0.3), 4, 0xd89a50);
    e.busyT = 0.8;
  }
}
// AI rồng (chủ phòng). Trả tốc độ di chuyển (0 = đứng)
function dragonThink(e, dt, TG) {
  const def = e.def, A = e.arena;
  let best = null, bd = Infinity;
  for (const t of TG) { if (!t.ok || horizDist(t.pos, A.c) > A.R + 1) continue; const d = horizDist(t.pos, e.pos); if (d < bd) { bd = d; best = t; } }
  // cơ chế đang chạy (chủ phòng quyết định kết thúc)
  const M = e.mech;
  if (M?.k === 'inferno') { if (!M.adds.some((c) => !c.dying)) enemyAct(e, 'dmech', { m: 'infernoEnd', ok: 1 }); else if (M.t >= M.T) enemyAct(e, 'dmech', { m: 'infernoEnd', ok: 0 }); }
  else if (M?.k === 'surge') { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02 * dt); if (!M.adds.some((c) => !c.dying) || M.t >= M.T) enemyAct(e, 'dmech', { m: 'surgeEnd' }); }
  if (def.el === 'earth' && EP.filter((p) => p.alive).length < 2 && !(e.riseT > gameTime)) { e.riseT = gameTime + 8; enemyAct(e, 'dmech', { m: 'rise' }); }
  if (e.zomb) { e.hp -= e.maxHp * 0.012 * dt; if (e.hp <= 0) { killEnemy(e, false); return 0; } }
  if (!best) { if (def.el === 'elder' && !e.imm) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.01 * dt); return 0; }
  e.tgt = best.pos;
  const want = Math.atan2(best.pos.x - e.pos.x, best.pos.z - e.pos.z);
  if (e.cast || e.busyT > 0 || e.mech?.hold) return 0;
  e.root.rotation.y = lerpAngle(e.root.rotation.y, want, 1 - Math.exp(-3 * dt));
  // mốc máu -> cơ chế đặc biệt
  const f = e.hp / e.maxHp;
  for (let i = 0; i < (def.mechAt?.length || 0); i++) {
    if (e.mechDone[i] || f > def.mechAt[i] || e.mech) continue;
    e.mechDone[i] = true;
    const ring = (n, r) => Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2 + Math.random(); return [r2(A.c.x + Math.sin(a) * r), r2(A.c.z + Math.cos(a) * r)]; });
    if (def.el === 'fire') enemyAct(e, 'dmech', { m: 'inferno', T: 18, pts: ring(3, 17) });
    else if (def.el === 'water') enemyAct(e, 'dmech', { m: 'surge', pts: ring(4 + Math.min(2, coopN() - 1), A.R - 2) });
    else if (def.el === 'elder') enemyAct(e, 'dmech', { m: 'ascend' });
    return 0;
  }
  // kỹ năng
  const cdK = (1 - 0.06 * Math.min(5, coopN() - 1)) * (e.cdK || 1);
  for (const k in def.skills) {
    const s = def.skills[k];
    if ((s.p2 && e.phase !== 2) || e.skT[k] > 0 || bd > s.range || bd < (s.min || 0)) continue;
    if (k === 'charge' && !EP.some((p) => p.alive)) continue;
    const o = DPLAN[k](e, best, TG);
    if (!o || (o.ps && !o.ps.length)) { e.skT[k] = 2; continue; }
    o.s = k;
    enemyAct(e, 'dsk', o);
    e.skT[k] = s.cd * cdK;
    for (const k2 in e.skT) if (k2 !== k) e.skT[k2] = Math.max(e.skT[k2], 2.2 * (e.cdK || 1));
    return 0;
  }
  // áp sát cắn
  if (bd > def.range + def.r * 0.3) {
    const sp = def.speed * (e.spdK || 1) * (e.slowT > 0 ? 0.7 : 1);
    e.pos.x += Math.sin(e.root.rotation.y) * sp * dt; e.pos.z += Math.cos(e.root.rotation.y) * sp * dt;
    return sp;
  }
  if (e.atkT <= 0 && Math.abs(wrapAngle(want - e.root.rotation.y)) < 0.6) {
    e.atkT = def.atkCd * cdK;
    enemyAct(e, 'dsk', { s: 'bite', yw: r2(e.root.rotation.y) });
  }
  return 0;
}
// quái phụ: Lõi Dung Nham đứng yên phát sáng; Linh Thủy bơi về phía rồng
function updateDragonAdd(e, dt) {
  const sp = e.model.userData.spin;
  if (sp) { sp.rotation.y += dt * 1.5; sp.rotation.x += dt * 0.7; }
  e.model.position.y = Math.sin(gameTime * 2 + e.seed) * 0.25;
  if (Math.random() < dt * 8) emit(e.pos.clone().setY(e.def.proc === 'core' ? 1.5 : 1.1), { n: 1, color: e.def.color, color2: 0xffffff, speed: 1, up: e.def.proc === 'core' ? 2 : 0.5, life: [0.3, 0.6], size: 0.35 });
  if (e.ghost) { ghostMove(e, dt); return; }
  const ow = e.owner;
  if (!ow || ow.dying) return removeQuiet(e, true);
  if (e.def.proc === 'core') {
    if ((e.zapT = (e.zapT ?? Math.random()) - dt) <= 0) { e.zapT = 1.4; zap(e.pos.clone().setY(1.5), ow.pos.clone().setY(ow.def.h * 0.6), 0xff8a3a, { T: 0.25, width: 0.25 }); }
    return;
  }
  const d = horizDist(e.pos, ow.pos);
  if (d < ow.def.r + 1.2) { ow.hp = Math.min(ow.maxHp, ow.hp + ow.maxHp * 0.08); enemyAct(e, 'dmech', { m: 'absorb' }); return; }
  const sp2 = e.def.speed * (e.slowT > 0 ? 0.5 : 1) * (e.rootT > 0 ? 0 : 1);
  e.pos.x += ((ow.pos.x - e.pos.x) / d) * sp2 * dt; e.pos.z += ((ow.pos.z - e.pos.z) / d) * sp2 * dt;
  e.root.rotation.y = Math.atan2(ow.pos.x - e.pos.x, ow.pos.z - e.pos.z);
}

// ---------- trận đánh: bắt đầu / huỷ / hạ ----------
function startFight(el) {
  if (!DS.loaded) return;
  const elder = el === 'elder', a = armOf(el);
  const pos = elder ? DR_C.clone() : a.c.clone().add(new THREE.Vector3(a.dir[0] * 7, 0, a.dir[1] * 7));
  DS.st[el] = 'fight'; DS.leash[el] = 0;
  const e = makeEnemy('d_' + el, pos, 1);
  e.root.rotation.y = elder ? Math.PI / 4 : Math.atan2(-a.dir[0], -a.dir[1]);
  netSendRealm();
}
function resetFight(el, send) {
  if (send) netEv({ k: 'edr', el });
  const A = el === 'elder' ? { c: DR_C, R: RG.hubR } : { c: armOf(el).c, R: RG.arenaR };
  for (const e of enemies) if (!e.dying && (e.def.el === el || (e.def.ai === 'dadd' && horizDist(e.pos, A.c) < A.R + 3))) removeQuiet(e);
  clearArenaFx(A.c, A.R);
  DS.st[el] = 'idle';
  if (el === 'earth') earthPillars(true);
  if (send) netSendRealm();
}
// killEnemy của rồng (mọi máy)
function onDragonDeath(e) {
  shieldFx(e, false);
  e.mech = null; e.dash = null;
  pillar(e.pos, e.def.color, 20, e.def.r * 1.4, 2.6);
  boom(e.pos.clone().setY(3), 6, e.def.color);
  shockwave(e.pos, 20, e.def.color, 1.2);
  if (horizDist(P.pos, e.pos) < 40) shake(0.6);
  sfx('dRoar', { pos: e.pos.clone() });
  for (const c of enemies) if (c.def.ai === 'dadd' && !c.dying && horizDist(c.pos, e.arena.c) < e.arena.R + 3) removeQuiet(c, true);
  clearArenaFx(e.arena.c, e.arena.R);
  if (DS.st[e.def.el] !== 'dead') dragonDead(e.def.el);
}
function dragonDead(el) {
  DS.st[el] = 'dead';
  if (el === 'elder') return elderSlain(); // chưa thắng: sang màn Hư Không
  banner(`Đã hạ ${DRAGON[el].name}!`, 3);
  const [rune, crack, ring] = RFX.rings[el];
  rune.material.opacity = 0.08; crack.material.opacity = 0.06; ring.material.color.setHex(0x8a8a9a);
  const lb = RFX.labels[el], nl = textSprite(DRAGON[el].name.toUpperCase(), '#9a9aa8', 'Đã hạ');
  lb.material.map.dispose(); lb.material.map = nl.material.map; lb.material.needsUpdate = true;
  if (!DS.soul) setSoul(el);
  if (['fire', 'water', 'earth', 'chem'].every((k) => DS.st[k] === 'dead') && DS.st.elder === 'lock') {
    DS.st.elder = 'wait'; DS.elderT = 12;
    after(3.5, () => banner('Rồng Ngàn Tuổi đang thức tỉnh giữa Long Giới!', 4));
  }
}
function setSoul(el) {
  if (!SOULS[el] || PR.soul === el) return;
  DS.soul = el; PR.soul = el;
  recalcStats();
  if (P.state !== 'dead') {
    pillar(P.pos, DRAGON[el].color, 10, 1.6, 1.6);
    shockwave(P.pos, 5, DRAGON[el].color, 0.7);
  }
  after(2.2, () => { banner(SOULS[el].n.toUpperCase(), 3); toast(SOULS[el].d, DRAGON[el].css); });
  sfx('pAug', { vol: 0.8 });
}
let winEl = null;
function winGame() {
  if (DS.won) return;
  DS.won = true;
  banner('CHIẾN THẮNG!', 5);
  if (baseAuth()) netSendRealm();
  after(6.5, showWin);
}
function showWin() {
  if (winEl) return;
  LOSE.frozen = true;
  if (MODAL === 'shop') toggleShop(false); // đóng bảng lõi / cửa hàng đang mở
  $('augPick').classList.add('hidden'); MODAL = null;
  document.exitPointerLock();
  mouseDown = false;
  const canRestart = !NET.on || isHost();
  winEl = document.createElement('div');
  winEl.className = 'overlay';
  winEl.style.cssText = 'background:#140c22d9;z-index:50';
  winEl.innerHTML = `<h1 style="color:#ffd166">CHIẾN THẮNG</h1>
    <div style="font-size:18px">Đã chinh phục Long Giới · Hạ gục <b style="color:#ffd166">${kills}</b> · Điểm <b style="color:#ffd166">${score}</b>${DS.soul ? ` · ${SOULS[DS.soul].n}` : ''}</div>
    ${canRestart ? '<div class="big" id="winRestart">Chơi lại</div>' : '<div style="opacity:.8">Chờ chủ phòng bấm Chơi lại…</div>'}`;
  document.body.appendChild(winEl);
  if (canRestart) $('winRestart').onclick = restartGame;
}

// ---------- mở cổng + cảnh phim ----------
const CINE = { on: false, t: 0, T: 7.2, el: null };
function openRealm(cine = true) {
  if (DS.open) return;
  DS.open = true; DS.openAt = gameTime;
  loadDragons();
  W.queue = []; W.active = false;
  if (baseAuth()) for (const e of enemies) if (!e.dying) killEnemy(e, false); // quái còn lại tan biến (vẫn có thưởng)
  if (cine && started && CHAMP) startCine();
  else { VP.g.visible = true; VP.open = 1; }
  if (baseAuth()) netSendRealm();
}
function startCine() {
  CINE.on = true; CINE.t = 0;
  mouseDown = false;
  P.invT = Math.max(P.invT, CINE.T + 1);
  if (P.recalling) endLock(true);
  const el = (CINE.el = document.createElement('div'));
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40';
  el.innerHTML = '<div style="position:absolute;left:0;right:0;top:0;height:0;background:#000;transition:height .8s" class="cb"></div>'
    + '<div style="position:absolute;left:0;right:0;bottom:0;height:0;background:#000;transition:height .8s" class="cb"></div>'
    + '<div id="cineCap" style="position:absolute;left:0;right:0;bottom:4%;text-align:center;opacity:0;transition:opacity .8s;text-shadow:0 2px 8px #000">'
    + '<div style="font-size:42px;font-weight:800;letter-spacing:4px;color:#e0c8ff">CỔNG LONG GIỚI ĐÃ MỞ</div>'
    + '<div style="font-size:18px;color:#ffd9a0;margin-top:6px">4 Rồng Nguyên Tố đang chờ — hạ con đầu tiên để nhận Linh Hồn của nó</div></div>';
  document.body.appendChild(el);
  requestAnimationFrame(() => el.querySelectorAll('.cb').forEach((b) => (b.style.height = '11%')));
}
function updateCine(dt) {
  const t0 = CINE.t, t = (CINE.t += dt), at = (x) => t0 < x && t >= x;
  mouseDown = false;
  const g = V_GATE.clone();
  if (at(0.5)) { decal(g, 8, TEX.crack, 0xb070ff, 6, { add: true, opacity: 1 }); groundSlam(g.clone().setY(0.3), 5, 0xb070ff); sfx('dRumble', { vol: 0.9 }); shake(0.25); }
  if (at(1.4)) { pillar(g, 0xc89aff, 18, 2.6, 2.4); sfx('dPortal', { vol: 1 }); }
  if (t > 0.8 && t < 2.4) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = 6 + Math.random() * 4; emit(g.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.5 + Math.random() * 4, Math.sin(a) * r)), { n: 1, dir: new THREE.Vector3(-Math.cos(a), 0.2, -Math.sin(a)), cone: 0.1, color: 0xb070ff, color2: 0xffc070, speed: 9, life: [0.5, 0.8], size: 0.4, drag: 0.5 }); }
  if (at(2.3)) { VP.g.visible = true; boom(g.clone().setY(2.9), 4, 0xb070ff); shockwave(g, 16, 0xffc070, 1.0); shockwave(g, 10, 0xb070ff, 0.7); shake(0.5); }
  if (t > 2.3) { const k = Math.min(1, (t - 2.3) / 1.0), q = k - 1; VP.open = 1 + 2.70158 * q * q * q + 1.70158 * q * q; }
  if (at(2.8)) $('cineCap').style.opacity = 1;
  if (at(CINE.T - 1.3)) { $('cineCap').style.opacity = 0; CINE.el.querySelectorAll('.cb').forEach((b) => (b.style.height = '0')); }
  if (t >= CINE.T) {
    CINE.on = false; VP.open = 1;
    CINE.el?.remove(); CINE.el = null;
    banner('Vào cổng giữa 3 trụ địch để tới Long Giới', 3.5);
  }
}
const _cp = new THREE.Vector3(), _cl = new THREE.Vector3();
// gọi cuối updateCamera: trộn camera thường với cảnh quay quanh cổng
function cineCamera(look) {
  const t = CINE.t, T = CINE.T, sm = THREE.MathUtils.smootherstep;
  const w = sm(t, 0, 1.2) * (1 - sm(t, T - 1.4, T));
  const a = 0.25 + (t / T) * 1.0;
  _cp.set(V_GATE.x + Math.sin(a) * 15, 5.8 - (t / T) * 2, V_GATE.z + Math.cos(a) * 15);
  _cl.set(V_GATE.x, 2.6, V_GATE.z);
  camera.position.lerp(_cp, w);
  camera.lookAt(look.clone().lerp(_cl, w));
}

// ---------- mỗi frame ----------
function teleport(dst, yaw) {
  boom(P.pos.clone().setY(1.2), 2.2, 0xb070ff);
  P.pos.copy(dst);
  P.pos.y = 0;
  cam.yaw = yaw;
  P.invT = Math.max(P.invT, 1.5);
  DS.tpT = gameTime + 1.5;
  boom(P.pos.clone().setY(1.2), 2.6, 0xc89aff);
  pillar(P.pos, 0xc89aff, 8, 1.2, 0.8);
  sfx('dPortal', { vol: 0.6 });
}
const curSpawn = () => (ABY.on && ABY.built ? abySpawnPos() : VOID.on && VOID.built ? V_PAD : DS.open ? R_PAD : BASE.spawn);
function updateRealm(dt) {
  const t = gameTime;
  for (const p of [VP, RP]) {
    p.u.t.value += dt;
    p.ring.rotation.z += dt * 0.4;
    p.g.scale.setScalar(Math.max(0.001, p.open));
    if (p.g.visible && p.open > 0.5 && Math.random() < 0.6) { const a = Math.random() * 6.28; emit(p.g.position.clone().add(new THREE.Vector3(Math.cos(a) * 2.2, 2.9 + Math.sin(a) * 2.2, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.g.rotation.y)), { n: 1, color: p.color, color2: p.color2, speed: 0.8, life: [0.4, 0.8], size: 0.3 }); }
  }
  if (CINE.on) updateCine(dt);
  if (RFX.pad) { RFX.pad.ring.material.opacity = 0.55 + Math.sin(t * 2) * 0.15; RFX.sigil.rotation.z += dt * 0.05; }
  if (RFX.flame.visible) {
    RFX.flame.material.opacity = 0.35 + 0.1 * Math.sin(t * 9);
    if (Math.random() < 0.9) { const a = Math.random() * 6.28, r = RG.hubR - Math.random() * 4; emit(new THREE.Vector3(DR_C.x + Math.sin(a) * r, 0.3, DR_C.z + Math.cos(a) * r), { n: 2, color: 0xff6a2a, color2: 0xffd070, speed: 1, up: 3.5, life: [0.4, 0.8], size: 0.5 }); }
  }
  for (const a of ARMS) {
    const gt = RFX.gates[a.el], on = DS.st[a.el] === 'fight';
    gt.visible = on;
    if (on) gt.material.opacity = 0.3 + 0.12 * Math.sin(t * 4);
  }
  // bảng màu theo vùng
  const z = inAbyss(P.pos) ? 'aby' : inVoid(P.pos) ? 'void' : inRealm(P.pos) ? 'realm' : 'valley';
  if (z !== DS.zone) {
    DS.zone = z;
    applyPalette(z === 'aby' ? ABY_PAL : z === 'void' ? VOID_PAL : z === 'realm' ? REALM_PAL : MAP);
    if (z === 'realm' && !DS.seen) { DS.seen = true; banner('LONG GIỚI', 3); after(2.5, () => toast('Mỗi nhánh là 1 rồng — bước vào đấu trường để đánh', '#e0c8ff')); }
  }
  if (CHAMP && P.state !== 'dead' && DS.open && !CINE.on && gameTime > DS.tpT) {
    if (!inRealm(P.pos) && VP.open > 0.9 && horizDist(P.pos, V_GATE) < 2.2) teleport(R_GATE.clone().add(new THREE.Vector3(3, 0, -3)), -Math.PI / 4);
    else if (inRealm(P.pos) && horizDist(P.pos, R_GATE) < 2.2) teleport(BASE.spawn, 0);
  }
  // đánh dấu đấu trường tướng mình đang đứng (dùng cho cửa 1 chiều trong realmClamp)
  if (P.arenaEl && (DS.st[P.arenaEl] !== 'fight' || horizDist(P.pos, armOf(P.arenaEl).c) > RG.arenaR + 2)) P.arenaEl = null;
  if (!P.arenaEl && inRealm(P.pos)) for (const a of ARMS) if (DS.st[a.el] === 'fight' && horizDist(P.pos, a.c) < RG.arenaR - 1) { P.arenaEl = a.el; break; }
  if (CHAMP && P.state !== 'dead' && DS.open && horizDist(P.pos, R_PAD) < 4.4 && DS.st.elder !== 'fight' && P.hp < CFG.player.hp) healP(CFG.player.hp * BASE.fountainHeal * dt);
  // không đi xuyên rồng
  if (CHAMP && inRealm(P.pos)) for (const e of enemies) {
    if (e.dying || !e.def.boss) continue;
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz), mn = e.def.r * 0.85 + CFG.player.radius;
    if (d < mn && d > 1e-3) { P.pos.x = e.pos.x + (dx / d) * mn; P.pos.z = e.pos.z + (dz / d) * mn; }
  }
  updateLobs(dt); updateHazards(dt); updateTele(dt); updateDobj(dt); updateEarthPillars(dt);
  // vòng lửa phase 2 Rồng Ngàn Tuổi
  if (RFX.flame.visible && DS.st.elder === 'fight' && playerHittable() && P.state !== 'air') {
    const d = horizDist(P.pos, DR_C);
    if (d > RG.hubR - 4 && d < RG.hubR + 1 && (DS.flameAcc = (DS.flameAcc || 0) + dt) >= 0.5) { DS.flameAcc = 0; hurtPlayer(ETYPES.d_elder.dmg * 0.25 * dmgK()); }
  }
  if (DS.open && baseAuth()) realmHost(dt);
}
function realmHost(dt) {
  if (!DS.loaded || DS.won) return;
  const TG = targetList();
  for (const a of ARMS) {
    const el = a.el, st = DS.st[el];
    if (st === 'idle' && TG.some((t) => t.ok && horizDist(t.pos, a.c) < RG.arenaR - 3)) startFight(el);
    else if (st === 'fight') {
      const inside = TG.some((t) => t.ok && horizDist(t.pos, a.c) < RG.arenaR + 0.5);
      DS.leash[el] = inside ? 0 : (DS.leash[el] || 0) + dt;
      if (DS.leash[el] > 6) resetFight(el, true);
    }
  }
  if (DS.st.elder === 'wait' && (DS.elderT -= dt) <= 0) startFight('elder');
  if ((DS.sendAcc += dt) > 1) netSendRealm();
}
function netSendRealm() {
  DS.sendAcc = 0;
  if (!NET.on || !isHost()) return;
  netEv({ k: 'ed', o: DS.open ? 1 : 0, oc: DS.open && gameTime - DS.openAt < 8 ? 1 : 0, st: ELS.map((el) => DS.st[el]), so: DS.soul, w: DS.won ? 1 : 0 });
}
// máy khác: trạng thái Long Giới từ chủ phòng
function realmSync(m) {
  if (m.o && !DS.open) openRealm(!!m.oc); // oc: cổng vừa mở -> cũng chiếu cảnh phim
  ELS.forEach((el, i) => {
    const s = m.st?.[i];
    if (!s || s === DS.st[el]) return;
    if (s === 'dead') return dragonDead(el);
    if (s === 'idle' && DS.st[el] === 'fight') return resetFight(el, false);
    if (DS.st[el] !== 'dead') DS.st[el] = s;
  });
  if (m.so && PR.soul !== m.so) setSoul(m.so);
  if (m.w && !DS.won) winGame();
}

// ---------- HUD rồng ----------
let bossHud = null, bossAcc = 0;
function updateRealmHud(dt) {
  if ((bossAcc += dt) < 0.1) return;
  bossAcc = 0;
  if (!bossHud) {
    bossHud = document.createElement('div');
    bossHud.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);width:440px;text-align:center;font-size:13px;text-shadow:0 1px 3px #000;pointer-events:none';
    $('hud').appendChild(bossHud);
  }
  if (!DS.open || !CHAMP || inVoid(P.pos)) { bossHud.innerHTML = ''; return; }
  const soul = DS.soul ? `<div style="margin-top:3px;color:${DRAGON[DS.soul].css};font-size:12px">✦ ${SOULS[DS.soul].n}</div>` : '';
  const boss = enemies.find((e) => e.def.boss && !e.dying && e.arena && horizDist(P.pos, e.arena.c) < e.arena.R + 8);
  if (boss) {
    const D = DRAGON[boss.def.el], k = Math.max(0, boss.hp / boss.maxHp) * 100, M = boss.mech;
    const n = (p) => enemies.filter((c) => c.def.proc === p && !c.dying).length;
    let st = '';
    if (boss.immT > 0) st = 'Đang thức tỉnh…';
    else if (M?.k === 'inferno') st = `HỎA NGỤC ${Math.max(0, Math.ceil(M.T - M.t))}s — phá Lõi Dung Nham (còn ${n('core')})`;
    else if (M?.k === 'surge') st = `TRIỀU CƯỜNG — diệt Linh Thủy (còn ${n('spirit')}) · rồng đang hồi máu`;
    else if (M?.k === 'revive') st = 'ĐANG TÁI SINH…';
    else if (M?.k === 'ascend') st = 'ĐANG NỔI GIẬN…';
    else if (boss.vulnT > 0) st = `CHOÁNG ${Math.ceil(boss.vulnT)}s — nhận thêm 35% sát thương`;
    else if (boss.def.el === 'earth') st = boss.armorT > 0 ? `GIÁP ĐÁ VỠ ${Math.ceil(boss.armorT)}s — dồn sát thương!` : 'GIÁP ĐÁ: giảm 70% sát thương — dụ rồng húc vào cột đá';
    else if (boss.def.el === 'chem') st = boss.zomb ? 'TÁI SINH — máu tự giảm dần' : 'Sẽ tái sinh 1 lần khi hết máu';
    else if (boss.def.el === 'elder') st = boss.phase === 2 ? 'PHASE 2 — tránh vòng lửa mép sảnh' : 'PHASE 1';
    bossHud.innerHTML = `<div style="display:flex;justify-content:space-between;font-weight:700"><span style="color:${D.css}">${D.name}</span><span>${Math.ceil(Math.max(0, boss.hp)).toLocaleString()} / ${Math.round(boss.maxHp).toLocaleString()}</span></div>`
      + `<div style="height:14px;background:#000a;border:1px solid #fff5;border-radius:3px;overflow:hidden"><div style="height:100%;width:${k.toFixed(1)}%;background:linear-gradient(${D.css},#0006);${boss.imm || boss.immT > 0 ? 'filter:grayscale(.7) brightness(1.4)' : ''}"></div></div>`
      + `<div style="color:#ffe9b0;font-weight:700;height:18px;margin-top:2px">${st}</div>${soul}`;
  } else if (inRealm(P.pos)) {
    const icons = ['fire', 'water', 'earth', 'chem'].map((el) => `<span style="color:${DS.st[el] === 'dead' ? '#777' : DRAGON[el].css};margin:0 6px">${DS.st[el] === 'dead' ? '✓ ' : ''}${DRAGON[el].name}</span>`).join('');
    const elder = DS.st.elder === 'wait' ? `<div style="color:#c9a0ff;font-weight:700">Rồng Ngàn Tuổi xuất hiện sau ${Math.max(0, Math.ceil(DS.elderT))}s</div>` : '';
    bossHud.innerHTML = `<div style="font-weight:700;color:#e0c8ff">LONG GIỚI</div><div>${icons}</div>${elder}${soul}`;
  } else bossHud.innerHTML = `<div style="margin-top:62px;color:#e0c8ff;font-weight:700">Cổng Long Giới đang mở giữa 3 trụ địch</div>${soul}`;
}
// =====================================================================
//  HƯ KHÔNG — màn cuối sau Rồng Ngàn Tuổi: bảo vệ Vua Poro
//  · Hạ Elder (elderSlain) -> 6s sau chủ phòng gọi startVoid: cả đội dịch chuyển tới The Void (VOID_C, xa ở +z, sương che).
//    Cấp / trang bị / lõi / linh hồn giữ nguyên -> quái tính độ khó từ mốc đợt VOID.lv + n (trâu hơn hẳn thung lũng).
//  · Cảnh phim (VC, VC_SLIDES): intro (Hư Không xâm lấn, Malzahar thao túng quái rừng) / outro (Malzahar gục, mở cổng) / win.
//  · 10 đợt (VN): quái rừng + sinh vật Hư Không ra từ 6 khe nứt VRIFTS, nhắm Vua Poro (PORO giả làm công trình:
//    hitStruct / creepHitStruct / đạn sdmg), người chơi trong tầm gây hấn thì đuổi đánh (voidTarget).
//    Kha'Zix / Rek'Sai (hunter) luôn đuổi tướng. Từ đợt 2: Triều Hư Không ngẫu nhiên (voidSwarm, rất đông, 1 hướng).
//    Boss (ai 'vboss', def.vb): đợt 5 Cho'Gath, 7 Vel'Koz, 10 Malzahar — kỹ năng VSK (tham số VPLAN do chủ phòng chọn),
//    đánh thường VATK, chạy qua enemyAct 'vsk' / 'vatk' nên máy khác phát lại y hệt.
//  · Vua Poro tự dùng kỹ năng (PSK: heal / snow / nova / crown). Phím F: Bánh Quy Poro (tốn vàng) hồi máu cho vua.
//  · Hạ Malzahar -> quái còn lại tan biến -> outro -> hộ tống Vua Poro tới cổng Hư Không (VG_POS) -> vào cổng = thắng. Poro gục = thua.
//  · Mạng: chủ phòng chạy AI poro + đợt, gửi 'vd' (5 lần/giây), kỹ năng poro 'vps', banner / xong đợt 'vw', bánh quy 'vck' (ai cũng gửi).
// =====================================================================
const VOID_C = new THREE.Vector3(0, 0, 620);
const VOID_Z = 300;                                      // z > VOID_Z = đang ở Hư Không
const ABY_Z = 1100;                                      // z > ABY_Z = đang ở Lòng Hư Không (màn sau Hư Không)
const inVoid = (p) => p.z > VOID_Z && p.z < ABY_Z;
const VB = { hw: 40, hl: 56 };                            // vùng đi lại: chữ nhật quanh VOID_C
const V_CAMP = new THREE.Vector3(0, 0, VOID_C.z + 26);    // chỗ Vua Poro đứng
const V_PAD = new THREE.Vector3(0, 0, VOID_C.z + 45);     // bệ hồi sinh + cửa hàng
const VG_POS = new THREE.Vector3(0, 0, VOID_C.z - 47);    // cổng Hư Không (cuối đường hộ tống)
const VRIFTS = [[-33, -36, 'Tây Bắc'], [33, -36, 'Đông Bắc'], [-37, -4, 'Tây'], [37, -4, 'Đông'], [-35, 30, 'Tây Nam'], [35, 30, 'Đông Nam']]
  .map(([x, z, n]) => ({ x: VOID_C.x + x, z: VOID_C.z + z, n, fx: null }));
const VOID_PAL = { sky: { top: 0x030110, mid: 0x1c0a3a, horizon: 0x5a1a7a }, fog: [40, 170], fogColor: 0x140826, hemi: [0xcab8ff, 0x24103a, 1.05], sun: [0xe0d0ff, 2.1] };
const VN = 10;                                            // số đợt
const VBOSS_AT = { 5: 'v_cho', 7: 'v_vel', 10: 'v_malz' };
const VEL_RAY_DMG = 1000, VEL_RAY_TICKS = 10; // Tia Phân Rã Vel'Koz: tổng sát thương khi dính trọn tia (chia đều 10 nhịp 0.25s)
const VBOSS_HP = { v_cho: 270000, v_vel: 200000, v_malz: 300000 }; // Cho ×3, Vel ×2, Malzahar ×2 so với bản đầu (90k / 100k / 150k) // ~1–1.5 phút / boss với đội hình hết đồ (rồng 110k ~4 phút lúc 4 món)
const VNAME = { v_cho: "Cho'Gath", v_vel: "Vel'Koz", v_malz: 'Malzahar' };
const VOID = {
  on: false, loaded: false, ph: 'off', n: 0, lv: 12, t: 0, restT: 0, waveT: 0, queue: [], burst: [], burstRift: 0, burstT: 0,
  spawnT: 0, riftN: 0, swarmAt: -1, bossT: -1, boss: null, sendAcc: 0, built: false, end: false, ckT: 0, curse: null, escSwarm: false, seen: false,
};
const vLv = (n = VOID.n) => VOID.lv + Math.max(1, n); // mức độ khó (DIFF) của đợt n trong Hư Không
const vActive = () => VOID.on && (VOID.ph === 'rest' || VOID.ph === 'wave' || VOID.ph === 'escort');

// ---------- quái Hư Không (model tải nền khi vào màn) ----------
const VCREEPS = {
  voidmite: { file: 'assets/void/voidmite.glb', anim: { idle: 'Idle1', run: 'Run1', attacks: ['Attack1a', 'Attack2a'], death: 'Death1', spawn: 'SRU_Horde_Mini_Hatch.anm' } },
  voidgrub: { file: 'assets/void/voidgrub.glb', anim: { idle: 'SRU_Horde_Idle1.anm', run: 'Run', attacks: ['Attack1a', 'Attack2a', 'SRU_Horde_Attack3.anm'], death: 'Death1', spawn: 'Hatch' } },
  void_spawn: { file: 'assets/void/void_spawn.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['VoidSpawn_Attack1.anm'], ranged: 'VoidSpawn_TurretAttack1.anm', death: 'Death', spawn: 'VoidSpawn_Spawn.anm' } },
  scuttle: { file: 'assets/void/scuttle.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['Crab_Dash'], death: 'Crab_Hide', spawn: 'Crab_Spawn' } },
  khazix: { file: 'assets/void/khazix.glb', anim: { idle: 'Khazix_idle1.anm', run: 'Khazix_run.anm', attacks: ['Attack1', 'Attack2'], pounce: 'Spell3', death: 'Death', spawn: null } },
  reksai: { file: 'assets/void/reksai.glb', anim: { idle: 'Idle1_Base', run: 'RekSai_run_burrowed.anm', attacks: ['Attack1', 'Attack3'], pounce: 'Spell2_Knockup', death: 'Death', spawn: 'RekSai_Spell2_unburrow.anm' } },
  chogath: { file: 'assets/void/chogath.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['Attack1', 'Attack2'], death: 'Death', spawn: null } },
  velkoz: { file: 'assets/void/velkoz.glb', anim: { idle: 'Velkoz_Idle1v2.anm', run: 'Run', attacks: ['Velkoz_Attack1.anm'], death: 'Death_Base', spawn: null } },
  malzahar: { file: 'assets/void/malzahar.glb', anim: { idle: 'Idle1', run: 'Run', attacks: ['Attack1'], death: 'Death', spawn: null } },
};
// void: quái Hư Không · hunter: luôn đuổi tướng · poroOnly: chỉ lao vào Vua Poro (trừ khi bị đánh)
// boss: vb = tên ngắn, atk = [anim, thời gian, mốc trúng], ranged = đánh thường bắn cầu, phaseAt = % máu đổi phase
Object.assign(ETYPES, {
  v_mite: { model: 'voidmite', ai: 'melee', void: true, hp: 40, speed: 5.4, r: 0.5, h: 0.9, dmg: 7, range: 1.6, atkCd: 0.9, color: 0xb04aff, score: 8, runRef: 5, hover: 0 },
  v_grub: { model: 'voidgrub', ai: 'melee', void: true, hp: 150, speed: 3.6, r: 0.9, h: 1.5, dmg: 13, range: 2.1, atkCd: 1.3, color: 0x9a3aff, score: 20, runRef: 3.5, hover: 0 },
  v_spawn: { model: 'void_spawn', ai: 'caster', void: true, hp: 100, speed: 3.4, r: 0.7, h: 1.6, dmg: 11, range: 15, atkCd: 2.4, color: 0xc060ff, score: 20, runRef: 4, hover: 0 },
  v_crab: { model: 'scuttle', ai: 'melee', void: true, poroOnly: true, hp: 130, speed: 6.4, r: 0.9, h: 1.3, dmg: 18, range: 2.0, atkCd: 1.4, color: 0x7a5aff, score: 15, runRef: 6, hover: 0 },
  v_khazix: { model: 'khazix', ai: 'pounce', void: true, hunter: true, hp: 420, speed: 5.4, r: 0.8, h: 2.5, dmg: 20, range: 2.3, atkCd: 1.1, pounce: { min: 4, max: 13, cd: 5, dmg: 32 }, color: 0x8a5aff, score: 60, runRef: 5.5, hover: 0 },
  v_reksai: { model: 'reksai', ai: 'pounce', void: true, hunter: true, hp: 560, speed: 5.0, r: 1.0, h: 2.4, dmg: 24, range: 2.6, atkCd: 1.4, pounce: { min: 4, max: 12, cd: 6, dmg: 26, knock: true }, color: 0xff7a3a, score: 60, runRef: 5, hover: 0 },
  v_cho: { model: 'chogath', ai: 'vboss', vb: 'cho', void: true, mini: true, hp: 1, speed: 3.0, r: 2.6, h: 7.2, dmg: 40, range: 5.5, atkCd: 2.2, color: 0x8a4aff, score: 1500, runRef: 3, hover: 0,
    atk: ['Attack1', 1.1, 0.45], skills: { rupture: { cd: 7, first: 3, range: 30 }, scream: { cd: 10, first: 6, range: 13 }, feast: { cd: 15, first: 9, range: 8 } } },
  v_vel: { model: 'velkoz', ai: 'vboss', vb: 'vel', void: true, mini: true, ranged: true, hp: 1, speed: 2.6, r: 2.2, h: 6.2, dmg: 50, range: 17, atkCd: 2.0, color: 0xd05aff, score: 1500, runRef: 3, hover: 0,
    atk: ['Velkoz_Attack1.anm', 1.0, 0.5], skills: { fission: { cd: 6, first: 2, range: 32 }, rift: { cd: 9, first: 5, range: 26 }, disrupt: { cd: 11, first: 8, range: 30 }, ray: { cd: 22, first: 13, range: 32 } } },
  v_malz: { model: 'malzahar', ai: 'vboss', vb: 'malz', void: true, mini: true, ranged: true, hp: 1, speed: 2.6, r: 1.7, h: 5.6, dmg: 32, range: 16, atkCd: 1.8, color: 0x6a3aff, score: 2500, runRef: 2.6, hover: 0, phaseAt: 0.5,
    atk: ['Attack1', 0.9, 0.5], skills: { call: { cd: 7, first: 3, range: 26 }, swarm: { cd: 14, first: 5, range: 60 }, visions: { cd: 9, first: 7, range: 24 }, grasp: { cd: 20, first: 12, range: 15 } } },
});
const PORO_SRC = { g: null };
let voidReady = null;
function loadVoid() {
  loadVoidVo();
  return (voidReady ??= Promise.all([
    ...Object.entries(VCREEPS).map(async ([id, c]) => {
      const g = await loader.loadAsync(c.file);
      g.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
      const tmp = SkeletonUtils.clone(g.scene), mx = new THREE.AnimationMixer(tmp);
      if (clips[c.anim.idle]) mx.clipAction(clips[c.anim.idle]).play();
      mx.update(0.01);
      tmp.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(tmp, true);
      CREEPS[id] = c;
      CREEP_GLTF[id] = { scene: g.scene, clips, height: Math.max(0.05, box.max.y - Math.min(0, box.min.y)) };
    }),
    loader.loadAsync('assets/void/poro_king.glb').then((g) => { PORO_SRC.g = g; }),
  ]).then(() => { VOID.loaded = true; }).catch((err) => { console.warn('Không tải được model Hư Không', err); voidReady = null; }));
}

// ---------- dựng map Hư Không (1 lần, khi vào màn) ----------
const voidGroup = new THREE.Group();
scene.add(voidGroup);
const VFX = { gate: null, rifts: [], pad: null, snow: null, path: null };
function voidClamp(pos, rad) {
  pos.x = THREE.MathUtils.clamp(pos.x, VOID_C.x - VB.hw + rad, VOID_C.x + VB.hw - rad);
  pos.z = THREE.MathUtils.clamp(pos.z, VOID_C.z - VB.hl + rad, VOID_C.z + VB.hl - rad);
}
function voidInst(geo, mat, list) {
  if (!list.length) return;
  const m = new THREE.InstancedMesh(geo, mat, list.length), o3 = new THREE.Object3D();
  list.forEach((o, i) => {
    o3.position.set(o.x, o.y ?? 0, o.z); o3.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); o3.scale.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1);
    o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
  });
  m.receiveShadow = true;
  m.computeBoundingSphere();
  voidGroup.add(m);
}
function buildVoid() {
  if (VOID.built) return;
  VOID.built = true;
  const G = voidGroup, R = rng(4242);
  const addMat = (color, opacity, map = null) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
  const flat = (geo, mat, x, z, y = 0) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; G.add(m); return m; };
  // nền: đá tím sẫm loang + gân Hư Không phát sáng
  const n1 = vnoise(91, 8), n2 = vnoise(17, 32), cr = vnoise(5, 6), cr2 = vnoise(55, 12);
  const tex = pixelTex(256, 256, (u, v) => {
    const l = 0.55 + n1(u * 8, v * 8) * 0.35 + n2(u * 32, v * 32) * 0.15;
    const vein = Math.max(0, 1 - Math.abs(cr(u * 6, v * 6) - 0.5) * 38) + 0.6 * Math.max(0, 1 - Math.abs(cr2(u * 12, v * 12) - 0.5) * 30);
    return [Math.min(255, 46 * l + 150 * vein), Math.min(255, 30 * l + 40 * vein), Math.min(255, 64 * l + 230 * vein), 255];
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set((VB.hw * 2 + 40) / 14, (VB.hl * 2 + 40) / 14);
  flat(new THREE.PlaneGeometry(VB.hw * 2 + 40, VB.hl * 2 + 40), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: 0x1a0830, emissiveMap: tex, emissiveIntensity: 0.6 }), VOID_C.x, VOID_C.z);
  // vực Hư Không ngoài mép: vách đá tối + gai pha lê
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a1e3a, roughness: 1, flatShading: true });
  const rocks = [], spikes = [];
  for (let i = 0; i < 120; i++) {
    const side = i % 4, k = R() * 2 - 1, out = 2 + R() * 9;
    const x = side < 2 ? VOID_C.x + k * (VB.hw + 6) : VOID_C.x + (side === 2 ? -1 : 1) * (VB.hw + out);
    const z = side < 2 ? VOID_C.z + (side === 0 ? -1 : 1) * (VB.hl + out) : VOID_C.z + k * (VB.hl + 6);
    rocks.push({ x, z, y: R() * 2, s: 2.5 + R() * 4.5, sy: 1.5 + R() * 3, ry: R() * 6, rx: R() * 0.4 });
    if (R() < 0.6) spikes.push({ x: x + (R() - 0.5) * 6, z: z + (R() - 0.5) * 6, s: 0.6 + R() * 0.9, sy: 4 + R() * 9, rx: (R() - 0.5) * 0.5, rz: (R() - 0.5) * 0.5 });
  }
  voidInst(new THREE.DodecahedronGeometry(1, 0), rockMat, rocks);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x5a2a9a, emissive: 0x9a3aff, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.2, flatShading: true });
  voidInst(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), crystalMat, spikes);
  // cụm pha lê Hư Không trong sân = vật cản (tránh đường hộ tống x≈0 và khe nứt)
  const cluster = [[-20, -18], [20, -20], [-24, 12], [22, 10], [-12, -34], [13, 36], [-15, 38]];
  const cl = [];
  for (const [cx, cz] of cluster) {
    const x = VOID_C.x + cx, z = VOID_C.z + cz;
    for (let j = 0; j < 4; j++) cl.push({ x: x + (R() - 0.5) * 2.2, z: z + (R() - 0.5) * 2.2, s: 0.5 + R() * 0.5, sy: 2.5 + R() * 3.5, rx: (R() - 0.5) * 0.6, rz: (R() - 0.5) * 0.6 });
    const hit = new THREE.Mesh(structHitGeo, hitMatInv);
    hit.scale.set(1.7, 5, 1.7); hit.position.set(x, 2.5, z);
    G.add(hit);
    pillars.push({ x, z, r: 1.7, h: 5, mesh: hit });
    pillarMeshes.push(hit);
  }
  voidInst(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), crystalMat, cl);
  // vũng Hư Không (trang trí)
  for (let i = 0; i < 14; i++) {
    const x = VOID_C.x + (R() - 0.5) * VB.hw * 1.8, z = VOID_C.z + (R() - 0.5) * VB.hl * 1.8;
    if (Math.abs(x - VOID_C.x) < 5) continue;
    const m = flat(CIRCLE, addMat(0x7a2aff, 0.18 + R() * 0.12), x, z, 0.04);
    m.scale.setScalar(1.5 + R() * 3); m.renderOrder = 1;
  }
  // đường hộ tống: dải băng mờ từ trại Vua Poro tới cổng
  VFX.path = flat(new THREE.PlaneGeometry(7, V_CAMP.z - VG_POS.z), addMat(0x7ad8ff, 0.07), VOID_C.x, (V_CAMP.z + VG_POS.z) / 2, 0.03);
  // trại Vua Poro: nền tuyết + pha lê băng (mảnh Freljord)
  const snowTex = pixelTex(128, 128, (u, v) => { const l = 0.85 + n2(u * 32, v * 32) * 0.15; return [220 * l, 235 * l, 255 * l, 255]; });
  snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping; snowTex.repeat.set(3, 3);
  flat(new THREE.CircleGeometry(10, 48), new THREE.MeshStandardMaterial({ map: snowTex, roughness: 0.6 }), V_CAMP.x, V_CAMP.z, 0.02);
  VFX.snow = flat(new THREE.RingGeometry(9.6, 10.2, 64), addMat(0x9ae8ff, 0.5), V_CAMP.x, V_CAMP.z, 0.05);
  const ice = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + R() * 0.2, r = 9 + R() * 1.5; if (Math.abs(Math.sin(a)) > 0.85 && Math.cos(a) < 0) continue; ice.push({ x: V_CAMP.x + Math.sin(a) * r, z: V_CAMP.z + Math.cos(a) * r, s: 0.35 + R() * 0.35, sy: 1.2 + R() * 2.2, rx: Math.cos(a) * 0.3, rz: -Math.sin(a) * 0.3 }); }
  voidInst(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xbfefff, emissive: 0x4aa8ff, emissiveIntensity: 0.5, roughness: 0.15, transparent: true, opacity: 0.85, flatShading: true }), ice);
  // bệ hồi sinh / cửa hàng
  VFX.pad = flat(new THREE.RingGeometry(4.2, 4.6, 64), addMat(0x59b3ff, 0.7), V_PAD.x, V_PAD.z, 0.05);
  flat(new THREE.CircleGeometry(4.4, 48), addMat(0x2a7aff, 0.12), V_PAD.x, V_PAD.z, 0.04);
  const lb = textSprite('BỆ HỒI SINH', '#8fd0ff');
  lb.position.set(V_PAD.x, 5.5, V_PAD.z); lb.scale.multiplyScalar(0.35); G.add(lb);
  // khe nứt Hư Không: cổng xoáy không khung, quay vào giữa sân
  for (const rf of VRIFTS) {
    const p = makePortal(new THREE.Vector3(rf.x, 0, rf.z), 0x8a2aff, 0x2affd0, Math.atan2(VOID_C.x - rf.x, VOID_C.z - rf.z));
    for (const c of [...p.g.children]) if (c !== p.disc && c !== p.ring && !c.isSprite) p.g.remove(c);
    p.ring.material.color.setHex(0x1a0a2a); p.ring.material.emissive.setHex(0x8a2aff);
    p.g.scale.setScalar(1.25);
    const crack = flat(PLANE, addMat(0x9a3aff, 0.55, TEX.crack), rf.x, rf.z, 0.05);
    crack.scale.setScalar(4.5); crack.renderOrder = 2;
    rf.fx = p; rf.crack = crack;
    VFX.rifts.push(p);
  }
  // cổng Hư Không (ẩn tới khi hộ tống)
  VFX.gate = makePortal(VG_POS, 0x9a4aff, 0x3affc8, 0);
  VFX.gate.g.visible = false; VFX.gate.open = 0;
  VFX.gate.scale = 1.7;
}

// ---------- Vua Poro ----------
// giả làm công trình phe ta (kind 'poro'): quái đánh qua creepHitStruct / hitStruct, đạn quái sdmg chạm vào (updateProjectiles)
const PORO = {
  kind: 'poro', team: 'ally', on: false, alive: true, x: V_CAMP.x, z: V_CAMP.z, r: 2.5, h: 4.8, hp: 1, maxHp: 1,
  pos: V_CAMP.clone(), yaw: Math.PI, tx: V_CAMP.x, tz: V_CAMP.z, tyaw: Math.PI, moving: false,
  root: null, model: null, mixer: null, clips: {}, act: null, actName: '', busyT: 0, hurtT: -99, immT: 0, numT: 0,
  skT: { heal: 10, snow: 5, nova: 8 }, crownN: -1, bar: null, fg: null, label: null, shield: null,
};
const poroMax = () => Math.round(26000 * (DIFF.dmg(vLv()) / DIFF.dmg(vLv(1))) * (1 + 0.5 * (coopN() - 1)));
function buildPoro() {
  if (PORO.root || !PORO_SRC.g) return;
  const g = PORO_SRC.g, root = new THREE.Group(), model = SkeletonUtils.clone(g.scene);
  const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
  // chiều cao tự nhiên ở tư thế idle -> scale cho cao PORO.h
  const mx = new THREE.AnimationMixer(model);
  mx.clipAction(clips.Idle1).play(); mx.update(0.01);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  model.scale.setScalar(PORO.h / Math.max(0.05, box.max.y - Math.min(0, box.min.y)));
  mx.stopAllAction();
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = o.material.clone(); } });
  root.add(model);
  const blob = new THREE.Mesh(PLANE, BLOB_MAT);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.scale.setScalar(2.4); blob.renderOrder = 1;
  root.add(blob);
  // khiên Vương Miện Băng
  const sh = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.25, blending: ADD, depthWrite: false }));
  sh.scale.set(2.6, 2.4, 2.6); sh.position.y = 1.7; sh.visible = false;
  root.add(sh);
  scene.add(root);
  // thanh máu + tên (billboard, ngoài root)
  const w = 4, bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1, 0.32), barBgMat);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.22).translate(w / 2, 0, 0), new THREE.MeshBasicMaterial({ color: 0x7ae0ff, depthTest: false }));
  fg.position.x = -w / 2; bg.renderOrder = 10; fg.renderOrder = 11;
  bar.add(bg, fg);
  scene.add(bar);
  const label = textSprite('VUA PORO', '#bfe8ff');
  label.scale.multiplyScalar(0.42);
  scene.add(label);
  Object.assign(PORO, { root, model, mixer: new THREE.AnimationMixer(model), clips, bar, fg, label, shield: sh });
  poroPlay('Idle1');
}
function poroPlay(name, { loop = true, T = 0, fade = 0.15 } = {}) {
  const clip = PORO.clips[name];
  if (!clip || !PORO.mixer) return;
  if (PORO.actName === name && loop) return;
  const a = PORO.mixer.clipAction(clip);
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop;
  a.timeScale = T ? clip.duration / T : 1;
  a.play();
  if (PORO.act && PORO.act !== a) a.crossFadeFrom(PORO.act, fade, false);
  PORO.act = a; PORO.actName = name;
  if (!loop) PORO.busyT = T || clip.duration;
}
const poroHead = () => PORO.pos.clone().setY(PORO.h * 0.85);
function poroSay(text, color = '#bfe8ff') { dmgNumber(PORO.pos.clone().setY(PORO.h + 1.6), text, color, 20); }
// chủ phòng: Vua Poro mất máu (hitStruct chuyển sang đây)
function poroHurt(dmg) {
  if (!PORO.alive || !(dmg > 0) || !vActive()) return;
  if (PORO.immT > 0) return;
  PORO.hp -= dmg;
  PORO.hurtT = gameTime;
  if (PORO.hp <= 0) { PORO.hp = 0; return poroDie(); }
  // dưới 35% máu: Vương Miện Băng (1 lần mỗi đợt)
  if (PORO.hp < PORO.maxHp * 0.35 && PORO.crownN !== VOID.n) { PORO.crownN = VOID.n; poroCast('crown', {}); }
}
// đòn của Vua Poro lên quái (chỉ chủ phòng; quái chết thì mọi người cùng nhận thưởng)
function poroDamage(e, dmg) {
  if (e.dying) return;
  if (e.def.vb) dmg *= 0.25;
  e.hp -= dmg;
  e.flashT = 1;
  dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), Math.round(dmg) + '', '#bfe8ff', 15);
  if (e.hp <= 0) killEnemy(e, false);
}
const poroDmg = () => ETYPES.wolf.hp * DIFF.hp(vLv()) * 0.6;
// kỹ năng Vua Poro: chạy ở mọi máy (hình ảnh + hồi máu tướng của mình), sát thương quái chỉ ở chủ phòng
const PSK = {
  heal() {
    poroPlay('Spawn', { loop: false, T: 1.0 });
    poroSay('Bánh Quy Vĩnh Cửu!', '#9fffc0');
    after(0.4, () => {
      pillar(PORO.pos, 0x7dffb0, 10, 2.2, 1.2);
      shockwave(PORO.pos, 18, 0x7dffb0, 0.9);
      emit(PORO.pos.clone().setY(1), { type: 'star', n: 26, color: 0x9fffc0, color2: 0xffffff, speed: 7, up: 5, life: [0.6, 1.1], size: 0.4, drag: 2 });
      sfx('vHeal', { pos: PORO.pos.clone(), vol: 0.8 });
      if (CHAMP && P.state !== 'dead' && horizDist(P.pos, PORO) < 18) { healP(CFG.player.hp * 0.22); boom(P.pos.clone().setY(1), 1.5, 0x7dffb0); }
      if (baseAuth()) PORO.hp = Math.min(PORO.maxHp, PORO.hp + PORO.maxHp * 0.04);
    });
  },
  snow(o) {
    const to = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 4.8;
    PORO.tyaw = Math.atan2(to.x - PORO.x, to.z - PORO.z);
    poroPlay('Missiles', { loop: false, T: 0.8 });
    poroSay('Cầu Tuyết Khổng Lồ!');
    warnAt(teleCircle(to, R, 0x9ae8ff), 1.25);
    after(0.3, () => {
      sfx('vSnow', { pos: PORO.pos.clone(), vol: 0.8 });
      lob(poroHead(), to, 0.95, 0xe8f8ff, 1.5, () => {
        boom(to.clone().setY(0.8), R, 0xdff6ff);
        shockwave(to, R * 1.3, 0xbfefff, 0.5);
        emit(to.clone().setY(0.5), { type: 'star', n: 30, color: 0xffffff, color2: 0x9ae8ff, speed: 10, up: 6, grav: 14, life: [0.4, 0.8], size: 0.45, drag: 1.5 });
        emit(to.clone().setY(0.4), { type: 'smoke', n: 10, color: 0xe8f4ff, speed: 3, flat: true, up: 0.6, life: [0.6, 1.2], size: 1.4, sizeEnd: 3.5, alpha: 0.5 });
        decal(to, R, TEX.crack, 0xbfefff, 3, { add: true, opacity: 0.6 });
        sfx('boom', { pos: to.clone(), vol: 0.7 });
        if (horizDist(P.pos, to) < 25) shake(0.25);
        if (baseAuth()) for (const e of nearEnemies(to, R)) { poroDamage(e, poroDmg()); e.slowT = Math.max(e.slowT, 2.5); }
      }, { h: 9 });
    });
  },
  nova() {
    poroPlay('Fire', { loop: false, T: 0.8 });
    poroSay('Gió Băng Freljord!');
    after(0.3, () => {
      shockwave(PORO.pos, 10, 0xbfefff, 0.6);
      groundSlam(PORO.pos.clone().setY(0.3), 7, 0x9ae8ff);
      emit(PORO.pos.clone().setY(0.8), { n: 40, color: 0xffffff, color2: 0x7ad8ff, speed: 16, flat: true, life: [0.3, 0.6], size: 0.5, drag: 2.5 });
      sfx('vWhoosh', { pos: PORO.pos.clone(), vol: 0.9 });
      if (baseAuth()) for (const e of nearEnemies(PORO.pos, 8.5)) {
        if (!e.def.vb) e.kb.set(e.pos.x - PORO.x, 0, e.pos.z - PORO.z).normalize().multiplyScalar(16);
        e.slowT = Math.max(e.slowT, 3);
        poroDamage(e, poroDmg() * 0.35);
      }
    });
  },
  crown() {
    PORO.immT = 5;
    poroSay('Vương Miện Băng!', '#9ae8ff');
    pillar(PORO.pos, 0x9ae8ff, 12, 2.6, 1.4);
    shockwave(PORO.pos, 8, 0x9ae8ff, 0.6);
    sfx('dShield', { pos: PORO.pos.clone(), vol: 0.9 });
  },
};
function poroCast(s, o) {
  PSK[s](o);
  if (NET.on && isHost()) netEv({ ...o, k: 'vps', s });
}
// chủ phòng: AI Vua Poro (chọn lúc dùng kỹ năng)
function poroThink(dt) {
  for (const k in PORO.skT) PORO.skT[k] -= dt;
  if (PORO.busyT > 0) return;
  const live = enemies.filter((e) => !e.dying && inVoid(e.pos));
  if (!live.length) return;
  const near = live.filter((e) => horizDist(e.pos, PORO) < 8 + e.def.r);
  if (PORO.skT.nova <= 0 && near.length >= 3) { PORO.skT.nova = 11; return poroCast('nova', {}); }
  if (PORO.skT.heal <= 0) { PORO.skT.heal = 15; return poroCast('heal', {}); }
  if (PORO.skT.snow <= 0) {
    // chỗ đông quái nhất trong tầm 28m
    let best = null, bn = 0;
    for (const e of live) {
      if (horizDist(e.pos, PORO) > 28) continue;
      let n = 0;
      for (const o of live) if (horizDist(o.pos, e.pos) < 4.5) n += o.def.vb ? 3 : 1;
      if (n > bn) { bn = n; best = e; }
    }
    if (best) { PORO.skT.snow = 7; poroCast('snow', { to: rnd2(best.pos) }); }
  }
}
function poroDie() {
  if (!PORO.alive) return;
  PORO.alive = false;
  PORO.hp = 0;
  poroPlay('King_Death', { loop: false });
  PORO.busyT = 99;
  boom(PORO.pos.clone().setY(1.5), 4, 0x9ae8ff);
  banner('VUA PORO ĐÃ GỤC!', 4);
  if (baseAuth()) { setVPh('lost'); VOID.queue = []; VOID.burst = []; }
  after(3.5, showVoidLose);
}
// mỗi frame (mọi máy): vị trí, anim, thanh máu, va chạm với tướng
function updatePoro(dt) {
  if (!PORO.root) return;
  PORO.busyT -= dt; PORO.immT -= dt;
  const host = baseAuth();
  if (!host) { // khách: nội suy theo chủ phòng
    const k = 1 - Math.exp(-8 * dt);
    const ox = PORO.pos.x, oz = PORO.pos.z;
    PORO.pos.x += (PORO.tx - PORO.pos.x) * k; PORO.pos.z += (PORO.tz - PORO.pos.z) * k;
    PORO.moving = Math.hypot(PORO.pos.x - ox, PORO.pos.z - oz) / Math.max(dt, 1e-4) > 0.4;
  }
  PORO.x = PORO.pos.x; PORO.z = PORO.pos.z;
  // quay mặt: đang đi -> hướng đi, không thì về phía quái gần nhất
  if (host && !PORO.moving && PORO.busyT <= 0) {
    let best = null, bd = 30;
    for (const e of enemies) { if (e.dying) continue; const d = horizDist(e.pos, PORO); if (d < bd) { bd = d; best = e; } }
    if (best) PORO.tyaw = Math.atan2(best.pos.x - PORO.x, best.pos.z - PORO.z);
  }
  PORO.yaw = lerpAngle(PORO.yaw, PORO.tyaw, 1 - Math.exp(-6 * dt));
  PORO.root.position.copy(PORO.pos);
  PORO.root.rotation.y = PORO.yaw;
  if (PORO.alive && PORO.busyT <= 0) poroPlay(PORO.moving ? 'Run' : 'Idle1', { fade: 0.25 });
  if (PORO.act && PORO.actName === 'Run') PORO.act.timeScale = 0.75;
  PORO.mixer.update(dt);
  PORO.shield.visible = PORO.immT > 0;
  if (PORO.immT > 0) { PORO.shield.material.opacity = 0.2 + 0.08 * Math.sin(gameTime * 8); PORO.shield.rotation.y += dt; }
  PORO.bar.visible = PORO.label.visible = PORO.alive;
  PORO.bar.position.set(PORO.x, PORO.h + 0.9, PORO.z);
  PORO.bar.quaternion.copy(camera.quaternion);
  PORO.fg.scale.x = Math.max(0.001, PORO.hp / (PORO.maxHp || 1));
  PORO.fg.material.color.setHex(PORO.immT > 0 ? 0xe0f8ff : gameTime - PORO.hurtT < 0.15 ? 0xffffff : 0x7ae0ff);
  PORO.label.position.set(PORO.x, PORO.h + 1.75, PORO.z);
  // quái (chủ phòng) không đứng chồng lên Vua Poro
  if (host && PORO.alive) for (const e of enemies) {
    if (e.dying) continue;
    const dx = e.pos.x - PORO.x, dz = e.pos.z - PORO.z, d = Math.hypot(dx, dz), mn = PORO.r + e.def.r * 0.8;
    if (d < mn && d > 1e-3) { e.pos.x = PORO.x + (dx / d) * mn; e.pos.z = PORO.z + (dz / d) * mn; }
  }
  // tướng không đi xuyên Vua Poro
  if (CHAMP && PORO.alive) {
    const dx = P.pos.x - PORO.x, dz = P.pos.z - PORO.z, d = Math.hypot(dx, dz), mn = PORO.r + CFG.player.radius;
    if (d < mn && d > 1e-3) { P.pos.x = PORO.x + (dx / d) * mn; P.pos.z = PORO.z + (dz / d) * mn; }
  }
}

// ---------- Bánh Quy Poro (phím F) ----------
const cookieCost = () => 250 + 75 * Math.max(1, VOID.n);
function buyCookie() {
  if (ABY.on) return abyCookie(); // Lòng Hư Không: Bánh Quy Băng
  if (!vActive() || !PORO.alive || !CHAMP || P.state === 'dead') return;
  if (gameTime < VOID.ckT) return;
  if (PORO.hp >= PORO.maxHp - 1) return banner('Vua Poro đang đầy máu', 1);
  const c = cookieCost();
  if (PR.gold < c) return banner(`Cần ${c} vàng để mua Bánh Quy Poro`, 1.2);
  addGold(-c);
  VOID.ckT = gameTime + 1.2;
  const m = { x: r2(P.pos.x), z: r2(P.pos.z) };
  cookieFx(m);
  if (baseAuth()) cookieHeal();
  netEv({ k: 'vck', ...m });
  sfx('pBuy', { vol: 0.7 });
}
function cookieFx(m) {
  lob(new THREE.Vector3(m.x, 2.2, m.z), poroHead(), 0.7, 0xffc070, 0.4, () => {
    emit(poroHead(), { type: 'star', n: 16, color: 0xffd080, color2: 0xff9ad0, speed: 5, up: 3, life: [0.4, 0.8], size: 0.35, drag: 2 });
    poroSay('+Bánh quy!', '#ffd080');
    sfx('vHeal', { pos: PORO.pos.clone(), vol: 0.5, minGap: 0.1 });
  }, { h: 4 });
}
function cookieHeal() { if (PORO.alive) PORO.hp = Math.min(PORO.maxHp, PORO.hp + PORO.maxHp * 0.18); }

// ---------- mục tiêu quái trong Hư Không (thay creepTarget) ----------
function voidTarget(e, TG) {
  const def = e.def, near = nearestTarget(TG, e.pos), d = near.ok ? horizDist(near.pos, e.pos) : Infinity;
  const aggro = def.vb ? 34 : (def.ai === 'caster' ? 14 : 10) + def.r + (e.aggroT > gameTime ? 10 : 0);
  if (near.ok && (def.hunter || (d < aggro && !(def.poroOnly && !(e.aggroT > gameTime))))) return near;
  if (!PORO.alive) return near;
  return { pos: (e._stv ??= new THREE.Vector3()).set(PORO.x, 0, PORO.z), ok: true, st: PORO };
}

// ---------- boss Hư Không ----------
const vHitPoro = (e, p, R, dmg) => { if (!e.ghost && PORO.alive && horizDist(PORO, p) < R + PORO.r) poroHurt(dmg); };
const vChest = (e) => e.pos.clone().setY(e.def.h * 0.55);
function segHit(p, a, dir, len, half) {
  const dx = p.x - a.x, dz = p.z - a.z, al = dx * dir.x + dz * dir.z;
  if (al < -half || al > len + half) return false;
  return Math.abs(-dx * dir.z + dz * dir.x) < half;
}
function voidBolt(e, from, dir, { speed = 22, mult = 0.8, range = 34, color = 0xb060ff, radius = 0.4, stun = 0 } = {}) {
  spawnProj({ owner: 'enemy', kind: 'orb', pos: from, dir, speed, radius, dmg: Dm(e, mult), stun, color, range, sdmg: e.ghost ? 0 : e.def.dmg * mult });
}
// gai Hư Không trồi lên quanh p (Cho'Gath — Rạn Nứt)
function vSpikes(p, R, col) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x3a1a5a, emissive: col, emissiveIntensity: 0.7, roughness: 0.4, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * 6.28, r = Math.random() * R * 0.85, m = new THREE.Mesh(VSPIKE_GEO, mat);
    m.position.set(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
    m.scale.set(0.35 + Math.random() * 0.3, 2 + Math.random() * 2.5, 0.35 + Math.random() * 0.3);
    m.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * 6, (Math.random() - 0.5) * 0.6);
    m.userData.sy = m.scale.y;
    g.add(m);
  }
  scene.add(g);
  const D = dobj({ upd: () => { const t = D.t; const k = t < 0.12 ? t / 0.12 : t > 1.2 ? Math.max(0, 1 - (t - 1.2) / 0.4) : 1; for (const m of g.children) m.scale.y = Math.max(0.01, m.userData.sy * k); return t < 1.6; },
    end: () => { scene.remove(g); mat.dispose(); } });
}
const VSPIKE_GEO = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
// kỹ năng boss: chạy ở mọi máy (o do chủ phòng chọn trong VPLAN)
const VSK = {
  // Cho'Gath — Rạn Nứt: gai trồi lên dưới chân mục tiêu, hất tung
  rupture(e, o) {
    e.root.rotation.y = o.yw;
    const R = 3.6, col = 0x9a5aff;
    startCast(e, 'Spell1', 1.2, { rec: 0.3, hits: [[0.3, () => sfx('vRoar', { pos: e.pos.clone(), vol: 0.7 })]] });
    o.to.forEach(([x, z], i) => {
      const p = new THREE.Vector3(x, 0, z), T = 1.05 + i * 0.15;
      warnAt(teleCircle(p, R, col), T);
      after(T, () => {
        if (e.dying) return;
        vSpikes(p, R, col);
        groundSlam(p.clone().setY(0.3), R * 0.9, col);
        emit(p.clone().setY(0.3), { type: 'star', n: 14, color: col, color2: 0xe0c0ff, speed: 6, up: 12, grav: 18, life: [0.4, 0.8], size: 0.45 });
        sfx('dRumble', { pos: p.clone(), vol: 0.6, minGap: 0.05 });
        if (hitMe(p, R)) hurtPlayer(Dm(e, 1.1), { knock: true });
        vHitPoro(e, p, R, e.def.dmg * 1.1);
      });
    });
  },
  // Cho'Gath — Tiếng Thét Hoang Dã: hình quạt trước mặt, choáng
  scream(e, o) {
    const range = 14, half = 0.55, col = 0xc08aff;
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell2', 1.3, { rec: 0.3, tele: teleCone(e.pos, o.yw, range, half, col), teleT: 0.8, hits: [[0.8, () => {
      const dir = dirOf(o.yw);
      emit(vChest(e), { n: 40, dir, cone: half, color: col, color2: 0xffffff, speed: 22, life: [0.3, 0.6], size: 0.7, sizeEnd: 2.2, drag: 1 });
      shockwave(e.pos.clone().addScaledVector(dir, 5), 7, col, 0.5);
      sfx('vRoar', { pos: e.pos.clone(), vol: 1 });
      if (horizDist(P.pos, e.pos) < 30) shake(0.3);
      if (playerHittable() && P.state !== 'air' && inCone(P.pos, e.pos, o.yw, range, half)) hurtPlayer(Dm(e, 0.9), { stun: 1.3 });
      if (!e.ghost && PORO.alive && inCone(PORO.pos, e.pos, o.yw, range + PORO.r, half)) poroHurt(e.def.dmg * 0.9);
    }]] });
  },
  // Cho'Gath — Ăn Tươi Nuốt Sống: cắn 1 mục tiêu rất đau, mỗi lần trúng to thêm
  feast(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 2.4;
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell4', 1.0, { rec: 0.4, tele: teleCircle(p, R, 0xff3a6a), teleT: 0.75, hits: [[0.75, () => {
      boom(p.clone().setY(1.2), 2.6, 0xff3a6a);
      emit(p.clone().setY(1), { type: 'star', n: 20, color: 0xff5a8a, color2: 0xffffff, speed: 9, up: 4, life: [0.3, 0.6], size: 0.4 });
      sfx('thud', { pos: p.clone(), vol: 1 });
      if (hitMe(p, R)) {
        hurtPlayer(Dm(e, 2.6));
        if (horizDist(P.pos, p) < R + 1) shake(0.5);
      }
      if ((e.feastN = (e.feastN || 0) + 1) <= 4) { e.model.scale.multiplyScalar(1.07); e.def.r *= 1.05; }
    }]] });
  },
  // Vel'Koz — Phân Hạch Plasma: tia thẳng, giữa đường tách đôi sang 2 bên
  fission(e, o) {
    const dir = dirOf(o.yw), from = e.pos.clone().setY(0).addScaledVector(dir, e.def.r), col = 0xd05aff;
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell1', 1.1, { rec: 0.2, tele: teleLine(from, dir, 30, 0.9, col), teleT: 0.55, hits: [[0.55, () => {
      const c = vChest(e);
      voidBolt(e, c.clone(), dir.clone(), { speed: 26, mult: 0.9, range: 30, color: col, radius: 0.55 });
      sfx('vZap', { pos: e.pos.clone(), vol: 0.7 });
      after(15 / 26, () => {
        const mid = c.clone().addScaledVector(dir, 15);
        flash(mid, col, 1.2);
        for (const s of [-1, 1]) voidBolt(e, mid.clone(), new THREE.Vector3(dir.z * s, 0, -dir.x * s), { speed: 22, mult: 0.6, range: 14, color: col });
      });
    }]] });
  },
  // Vel'Koz — Khe Nứt Hư Không: dải nổ thẳng, hất tung
  rift(e, o) {
    const dir = dirOf(o.yw), from = e.pos.clone().setY(0).addScaledVector(dir, e.def.r * 0.6), len = 24, half = 1.7, col = 0xb04aff;
    e.root.rotation.y = o.yw;
    startCast(e, 'Velkoz_Spell2.anm', 1.4, { rec: 0.3, tele: teleLine(from, dir, len, half, col), teleT: 1.0, hits: [[1.0, () => {
      for (let i = 0; i <= 8; i++) {
        const p = from.clone().addScaledVector(dir, (i / 8) * len);
        after(i * 0.03, () => { boom(p.clone().setY(0.6), 2.2, col, { scorch: i % 2 === 0, smoke: false }); emit(p.clone().setY(0.4), { n: 6, color: col, color2: 0xffffff, speed: 4, up: 6, life: [0.3, 0.6], size: 0.4 }); });
      }
      sfx('boom', { pos: e.pos.clone(), vol: 0.8 });
      if (playerHittable() && P.state !== 'air' && segHit(P.pos, from, dir, len, half + CFG.player.radius)) hurtPlayer(Dm(e, 1.0), { knock: true });
      if (!e.ghost && PORO.alive && segHit(PORO.pos, from, dir, len, half + PORO.r)) poroHurt(e.def.dmg);
    }]] });
  },
  // Vel'Koz — Địa Chấn: 3 cột năng lượng từ trời, hất tung
  disrupt(e, o) {
    const R = 3.4, col = 0xe080ff;
    startCast(e, 'Velkoz_Spell3.anm', 1.0, { rec: 0.3 });
    o.to.forEach(([x, z], i) => {
      const p = new THREE.Vector3(x, 0, z), T = 1.4 + i * 0.2;
      warnAt(teleCircle(p, R, col), T);
      after(T, () => {
        pillar(p, col, 16, R * 0.5, 0.6);
        boom(p.clone().setY(0.8), R, col);
        shockwave(p, R * 1.3, 0xffffff, 0.4);
        sfx('vZap', { pos: p.clone(), vol: 0.8, minGap: 0.05 });
        if (hitMe(p, R)) hurtPlayer(Dm(e, 1.1), { knock: true });
        vHitPoro(e, p, R, e.def.dmg * 1.1);
      });
    });
  },
  // Vel'Koz — Tia Phân Rã: tia năng lượng quét chậm trong ~2.5s, 10 nhịp, dính trọn = VEL_RAY_DMG
  ray(e, o) {
    const len = 32, half = 1.25, col = 0xd060ff, tele = 0.7, T = 3.2;
    e.root.rotation.y = o.yw;
    const from0 = e.pos.clone().setY(0);
    startCast(e, 'Spell4_Base', T, { speed: 2.83 / T, rec: 0.4, tele: teleLine(from0, dirOf(o.yw), len, half, col), teleT: tele });
    const mk = (r, c, op) => { const m = new THREE.Mesh(VRAY_GEO, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: ADD, depthWrite: false })); m.scale.set(r, r, len); scene.add(m); return m; };
    let outer = null, core = null, acc = 0.25, ticks = 0; // acc = 0.25: nhịp đầu trúng ngay khi tia bật -> đủ 10 nhịp trong 2.5s
    after(tele, () => {
      if (e.dying) return;
      outer = mk(half, col, 0.45); core = mk(half * 0.35, 0xffffff, 0.9);
      sfx('vHum', { pos: e.pos.clone(), vol: 1 });
    });
    const D = dobj({ upd: (dt) => {
      const t = D.t;
      if (!outer) return t < tele + 0.2 && !e.dying;
      if (e.dying || t > T) return false;
      const k = THREE.MathUtils.clamp((t - tele) / (T - tele), 0, 1), yw = o.yw + o.sw * k, dir = dirOf(yw);
      e.root.rotation.y = yw;
      const c = vChest(e);
      for (const m of [outer, core]) { m.position.copy(c); m.rotation.set(0, yw, 0); }
      outer.material.opacity = 0.35 + 0.15 * Math.sin(t * 30);
      if (Math.random() < 0.8) emit(c.clone().addScaledVector(dir, Math.random() * len), { n: 1, color: col, color2: 0xffffff, speed: 2, life: [0.2, 0.4], size: 0.6 });
      if ((acc += dt) >= 0.25 && ticks < VEL_RAY_TICKS) {
        acc -= 0.25; ticks++;
        const a = e.pos.clone().setY(0);
        // dính trọn VEL_RAY_TICKS lần = VEL_RAY_DMG (× hệ số chơi chung dmgK)
        if (playerHittable() && P.state !== 'air' && segHit(P.pos, a, dir, len, half + CFG.player.radius)) hurtPlayer(VEL_RAY_DMG / VEL_RAY_TICKS * dmgK() * (e.enr || 1));
        if (!e.ghost && PORO.alive && segHit(PORO.pos, a, dir, len, half + PORO.r)) poroHurt(e.def.dmg * 0.32);
      }
      return true;
    }, end: () => { for (const m of [outer, core]) if (m) { scene.remove(m); m.material.dispose(); } } });
  },
  // Malzahar — Tiếng Gọi Hư Không: dải ngang qua mục tiêu, choáng (im lặng)
  call(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), side = new THREE.Vector3(Math.cos(o.yw), 0, -Math.sin(o.yw)), len = 14, half = 1.3, col = 0x8a4aff;
    const from = p.clone().addScaledVector(side, -len / 2);
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell1', 1.0, { rec: 0.3, tele: teleLine(from, side, len, half, col), teleT: 0.8, hits: [[0.8, () => {
      for (let i = 0; i <= 6; i++) emit(from.clone().addScaledVector(side, (i / 6) * len).setY(0.8), { n: 8, color: col, color2: 0x3affd0, speed: 5, up: 4, life: [0.3, 0.6], size: 0.45 });
      ribbon([from.clone().setY(0.6), p.clone().setY(1), from.clone().addScaledVector(side, len).setY(0.6)], 1.2, col, 0.4);
      sfx('vZap', { pos: p.clone(), vol: 0.8 });
      if (playerHittable() && P.state !== 'air' && segHit(P.pos, from, side, len, half + CFG.player.radius)) hurtPlayer(Dm(e, 0.8), { stun: 1.3 });
      if (!e.ghost && PORO.alive && segHit(PORO.pos, from, side, len, half + PORO.r)) poroHurt(e.def.dmg * 0.8);
    }]] });
  },
  // Malzahar — Bầy Hư Không: gọi bọ Hư Không quanh mình
  swarm(e) {
    startCast(e, 'Spell2', 1.0, { rec: 0.2, hits: [[0.5, () => {
      magicBurst(vChest(e), 0x8a4aff, 1.4);
      shockwave(e.pos, 6, 0x8a4aff, 0.5);
      sfx('growl', { pos: e.pos.clone(), vol: 0.8 });
      if (e.ghost) return;
      for (let i = 0; i < 4; i++) {
        const a = e.root.rotation.y + (i - 1.5) * 0.9, pos = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 2));
        pushOut(pos, 0.5);
        const m = makeEnemy('v_mite', pos, vLv());
        m.owner = e;
      }
    }]] });
  },
  // Malzahar — Ảo Ảnh Ác Độc: nguyền 1 tướng, mất máu 4 giây
  visions(e, o) {
    const p = new THREE.Vector3(o.to[0], 1.2, o.to[1]);
    startCast(e, 'Spell3', 0.8, { rec: 0.2, hits: [[0.4, () => {
      zap(vChest(e), p, 0x8a4aff, { width: 0.5 });
      sfx('vZap', { pos: e.pos.clone(), vol: 0.6 });
      if (isMe(o.p) && playerHittable() && horizDist(P.pos, p) < 12) VOID.curse = { t: 4, acc: 0, dmg: Dm(e, 0.16) };
    }]] });
  },
  // Malzahar — Bóp Nghẹt Hư Không: vòng cảnh báo, đứng trong lúc nổ = bị khoá 2.4s + mất máu liên tục
  grasp(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 2.5, col = 0x6a2aff;
    startCast(e, 'Spell4', 3.2, { speed: 3.83 / 3.2, rec: 0.3, tele: teleCircle(p, R, col), teleT: 0.85, hits: [[0.85, () => {
      shockwave(p, R * 1.4, col, 0.5);
      if (!(isMe(o.p) && hitMe(p, R))) return;
      hurtPlayer(Dm(e, 0.4), { stun: 2.4 });
      let acc = 0;
      const D = dobj({ upd: (dt) => {
        acc += dt;
        if (Math.random() < 0.5) zap(vChest(e), P.pos.clone().setY(1.2), col, { width: 0.35 });
        if (acc >= 0.5) { acc = 0; if (P.state !== 'dead') hurtPlayer(Dm(e, 0.22)); }
        return !e.dying && P.state !== 'dead' && D.t < 2.4;
      } });
    }]] });
  },
  // Malzahar dưới 50% máu: Hư Không Trỗi Dậy — miễn sát thương 3s, gọi thêm quái, hồi chiêu nhanh hơn
  rise(e) {
    e.vImmT = 3;
    e.cdK = 0.7;
    startCast(e, 'Laugh', 2.4, { speed: 2.2 / 2.4, rec: 0.2, hits: [[0.6, () => {
      pillar(e.pos, 0x8a2aff, 20, 3, 2.4);
      shockwave(e.pos, 22, 0x8a2aff, 1.0);
      sfx('dPortal', { pos: e.pos.clone(), vol: 1 });
      if (horizDist(P.pos, e.pos) < 50) shake(0.5);
      banner('HƯ KHÔNG TRỖI DẬY!', 3);
      if (e.ghost) return;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, pos = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 3));
        pushOut(pos, 0.9);
        makeEnemy(i % 3 ? 'v_mite' : 'v_grub', pos, vLv()).owner = e;
      }
    }]] });
  },
};
const VRAY_GEO = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
// chủ phòng chọn tham số (false = không dùng lúc này)
const VPLAN = {
  rupture: (e, T) => {
    const extra = targetList().filter((t) => t.ok && t.pos !== T.pos && horizDist(t.pos, e.pos) < 28).slice(0, 2).map((t) => rnd2(t.pos));
    return { yw: yawTo(e, T.pos), to: [rnd2(T.pos), ...extra] };
  },
  scream: (e, T) => ({ yw: yawTo(e, T.pos) }),
  feast: (e, T) => (T.st ? false : { yw: yawTo(e, T.pos), to: rnd2(T.pos) }),
  fission: (e, T) => ({ yw: yawTo(e, T.pos) }),
  rift: (e, T) => ({ yw: yawTo(e, T.pos) }),
  disrupt: (e, T) => {
    const j = () => T.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 9, 0, (Math.random() - 0.5) * 9));
    return { to: [rnd2(T.pos), rnd2(j()), rnd2(j())] };
  },
  ray: (e, T) => { const sw = Math.random() < 0.5 ? 0.9 : -0.9; return { yw: r2(yawTo(e, T.pos) - sw * 0.4), sw }; },
  call: (e, T) => ({ yw: yawTo(e, T.pos), to: rnd2(T.pos) }),
  swarm: (e) => (enemies.filter((o) => o.owner === e && !o.dying).length >= 12 ? false : {}),
  visions: (e, T) => (T.st ? false : { p: T.id, to: rnd2(T.pos) }),
  grasp: (e, T) => (T.st ? false : { p: T.id, to: rnd2(T.pos) }),
};
// đánh thường boss: cận chiến (Cho'Gath) hoặc bắn cầu Hư Không
function voidBossAtk(e, o) {
  const def = e.def, [an, T, hf] = def.atk, to = new THREE.Vector3(o.to[0], o.to[1] + 1.1, o.to[2]);
  e.root.rotation.y = Math.atan2(to.x - e.pos.x, to.z - e.pos.z);
  creepAttack(e, an, T, hf, () => {
    if (def.ranged) {
      const from = vChest(e);
      voidBolt(e, from, to.clone().sub(from).normalize(), { mult: 0.8, color: def.color, radius: 0.45 });
      sfx(def.vb === 'malz' && sfxBuf.malAtk ? 'malAtk' : 'spit', { pos: e.pos.clone(), vol: 0.6 });
      return;
    }
    const f = e.pos.clone().addScaledVector(dirOf(e.root.rotation.y), def.r * 0.8);
    shockwave(f, 3.4, def.color, 0.35);
    const hk = { bel: 'belAtkHit', rq: 'thud' }[def.vb] || 'choAtkHit';
    sfx({ bel: 'belAtk', rq: 'growl' }[def.vb] || 'choAtk', { pos: e.pos.clone(), vol: 0.8 });
    if (playerHittable() && inCone(P.pos, e.pos, e.root.rotation.y, def.range + 0.8, 0.9)) { hurtPlayer(Dm(e, 1)); sfx(sfxBuf[hk] ? hk : 'thud', { vol: 0.9 }); }
    creepHitStruct(e, 0.8, def.dmg);
  });
}
// gọi trong makeEnemy (mọi máy) khi tạo boss Hư Không
function voidBossSetup(e) {
  e.vImmT = 2; e.cdK = 1;
  e.busyT = 2;
  playE(e, e.anims.idle, { fade: 0 });
  pillar(e.pos, e.def.color, 22, e.def.r * 1.3, 2.4);
  shockwave(e.pos, 18, e.def.color, 1.0);
  decal(e.pos, 9, TEX.crack, e.def.color, 6, { add: true, opacity: 1 });
  after(0.6, () => { if (!e.dying) { sfx('vRoar', { pos: e.pos.clone(), vol: 1 }); if (horizDist(P.pos, e.pos) < 60) shake(0.5); } });
  after(1.8, () => { if (!e.dying) bossVo(e, { cho: 'choTaunt', vel: 'velTaunt', malz: 'malTaunt', bel: 'belTaunt' }[e.def.vb]); }); // câu thoại khi xuất hiện
  banner(`${VNAME[e.type]} xuất hiện!`, 3);
}
// chủ phòng: AI boss (thay nhánh AI chung trong updateEnemies). Trả 1 nếu đang di chuyển
function voidBossThink(e, dt, T, tg, dist, nx, nz, spd, alive, canAct) {
  const def = e.def;
  if (!alive) return 0;
  // cơ chế riêng theo mốc máu (VM)
  const mi = e.mechI || 0;
  if (canAct && !e.vm && !e.gk && def.vmAt && mi < def.vmAt.length && e.hp < e.maxHp * def.vmAt[mi] && gameTime > (e.vmCd || 0)) {
    e.mechI = mi + 1;
    enemyAct(e, 'vsk', { s: 'vm_' + def.vmech[mi] });
    return 0;
  }
  if (e.vm && e.vm.k !== 'portals') return 0;
  if (canAct) for (const k in def.skills) {
    const sk = def.skills[k];
    if (e.skT[k] > 0 || dist > sk.range) continue;
    const o = VPLAN[k](e, T, sk);
    if (o === false) { e.skT[k] = 1.5; continue; }
    e.skT[k] = sk.cd * (e.cdK || 1);
    for (const k2 in e.skT) if (k2 !== k) e.skT[k2] = Math.max(e.skT[k2], 2.2);
    enemyAct(e, 'vsk', { s: k, ...o });
    return 0;
  }
  if (dist > def.range) { e.pos.x += nx * spd * dt; e.pos.z += nz * spd * dt; return spd > 0 ? 1 : 0; }
  if (canAct && e.atkT <= 0) { e.atkT = def.atkCd; enemyAct(e, 'vatk', { to: [r2(tg.x), r2(tg.y), r2(tg.z)] }); }
  return 0;
}
// killEnemy của boss Hư Không (mọi máy)
function onVoidBossDeath(e) {
  if (e.vm) { if (e.vm.tele) for (const w of TELE) if (w.fx === e.vm.tele.fx) w.T = 0; e.vm = null; }
  e.gk = null; e.vShield = false;
  if (!e.ghost) for (const o of enemies) if (o.def.ai === 'vadd' && !o.dying) removeQuiet(o, true);
  bossVo(e, { cho: 'choDeath', vel: 'velDeath', malz: 'malDeath' }[e.def.vb]);
  if (e.def.vb === 'rq' || e.def.vb === 'bel') onAbyBossDeath(e); // Lòng Hư Không
  pillar(e.pos, e.def.color, 24, e.def.r * 1.5, 2.6);
  boom(e.pos.clone().setY(3), 6, e.def.color);
  shockwave(e.pos, 22, e.def.color, 1.2);
  if (horizDist(P.pos, e.pos) < 50) shake(0.6);
  sfx('vRoar', { pos: e.pos.clone() });
  banner(`Đã hạ ${VNAME[e.type]}!`, 3);
  if (e.def.vb === 'malz' && baseAuth() && VOID.ph === 'wave') {
    VOID.queue = []; VOID.burst = []; VOID.swarmAt = -1;
    setVPh('outro');
  }
}

// ---------- lồng tiếng + tiếng skill boss (wiki, skin gốc) — nạp khi vào màn, không bị loadSfx xoá vì tướng tải trước ----------
const VVO = {
  belveth: { belVo: seq('Attack_R_Inactive_', 16), belVo2: seq('Attack_R_Active_Voiced_', 8), belQ: seq('Q_', 8), belW: seq('W_', 10), belE: seq('E_', 8), belR: seq('R_', 5),
    belDeath: seq('Death_', 3), belLaugh: ['Laugh_0'], belTaunt: ['Taunt_0'], belSQ: ['SFX_Q_cast_0'], belSQHit: ['SFX_Q_hit_0'], belSW: ['SFX_W_OnCast_0'], belSWk: seq('SFX_W_knockup_', 3),
    belSE: ['SFX_E_cast_0'], belSEHit: seq('SFX_E_hit_', 6), belSR: ['SFX_R_transform_0'], belSR2: ['SFX_R_OnCast_0'], belSpawn: seq('SFX_RMinionConverter_buffactivate_birth_spawn_', 4),
    belAtk: seq('SFX_BasicAttack_cast_slow_', 4), belAtkHit: seq('SFX_BasicAttack_OnHit_', 4) },
  kaisa: { kaiVo: seq('FilterOff_Attack_', 31), kaiVoid: seq('FilterOff_AttackVoid_', 10), kaiMoveVoid: seq('FilterOff_MoveFirstEnemyVoid_', 4), kaiQ: seq('FilterOff_Q_', 4), kaiW: seq('FilterOff_W_', 4),
    kaiR: seq('FilterOff_R_', 4), kaiWHit: seq('FilterOff_W_hit_', 26), kaiLaugh: ['FilterOff_Laugh_0'] },
  chogath: { choVo: seq('Attack_', 7), choDeath: seq('Death_', 4), choLaugh: seq('Laugh_', 3), choTaunt: ['Taunt_0'], choMove: seq('Move_', 7),
    choQ: ['SFX_Q_cast_0', 'SFX_Q_cast_1_0', 'SFX_Q_cast_1_1'], choW: seq('SFX_W_OnCast_', 3), choWHit: seq('SFX_W_hit_', 3),
    choR: seq('SFX_R_OnCast_', 2), choRHit: seq('SFX_R_OnHit_', 2), choAtk: seq('SFX_BasicAttack_OnCast_', 4), choAtkHit: seq('SFX_BasicAttack_OnHit_flesh_', 4) },
  velkoz: { velVo: seq('Attack_', 22), velDeath: seq('Death_', 4), velLaugh: seq('Laugh_', 4), velTaunt: seq('Taunt_', 2), velMove: seq('Move_', 19) },
  malzahar: { malVo: seq('Attack_', 6), malAtk: seq('BasicAttack_', 4), malDeath: seq('Death_', 4), malE: seq('E_', 4), malQ: seq('Q_', 4), malR: seq('R_hit_', 4),
    malLaugh: seq('Laugh_', 4), malTaunt: seq('Taunt_', 2), malMove: seq('Move_', 9) },
};
let vvoReady = null;
function loadVoidVo() {
  return (vvoReady ??= Promise.all(Object.entries(VVO).flatMap(([dir, keys]) => Object.entries(keys).map(async ([key, files]) => {
    const bufs = await Promise.all(files.map((f) => fetch(`assets/sfx/${dir}/${f}.ogg`).then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((b) => b && AC.decodeAudioData(b)).catch(() => null)));
    if (bufs.some(Boolean)) sfxBuf[key] = bufs.filter(Boolean);
  }))));
}
// boss nói: không chồng câu của chính nó (e.voEnd), nghe to trong cả sân
function bossVo(e, key, chance = 1) {
  if (Math.random() > chance || AC.currentTime < (e.voEnd || 0)) return;
  const s = sfx(key, { vol: Math.max(0.5, 1.3 - horizDist(P.pos, e.pos) / 70), minGap: 0 });
  if (s) e.voEnd = AC.currentTime + s.buffer.duration + 1.2;
}

// ---------- cơ chế riêng của boss Hư Không ----------
// def.vmAt: mốc % máu · def.vmech: tên cơ chế ở mốc đó. Bắt đầu = enemyAct 'vsk' { s: 'vm_<tên>' } (mọi máy),
// e.vm = trạng thái; VM[k].tick chạy mỗi frame ở mọi máy (hình ảnh), chủ phòng quyết định kết thúc -> 'vsk' { s: 'vmEnd', ok }.
// Quái phụ của cơ chế (ai 'vadd', dựng bằng code VPROC): trứng (Cho'Gath), Mắt Hư Không (Vel'Koz), Cổng Hư Không (Malzahar).
Object.assign(ETYPES, {
  v_egg: { ai: 'vadd', proc: 'egg', void: true, mini: true, hp: 220, speed: 0, r: 0.9, h: 1.6, dmg: 0, range: 0, atkCd: 99, color: 0xb04aff, score: 10, runRef: 1, hover: 0 },
  v_eye: { ai: 'vadd', proc: 'eye', void: true, mini: true, hp: 260, speed: 0, r: 1.0, h: 3.4, dmg: 16, range: 0, atkCd: 99, color: 0xe070ff, score: 10, runRef: 1, hover: 0 },
  v_portal: { ai: 'vadd', proc: 'vportal', void: true, mini: true, hp: 340, speed: 0, r: 1.4, h: 4.2, dmg: 0, range: 0, atkCd: 99, color: 0x8a3aff, score: 12, runRef: 1, hover: 0 },
});
Object.assign(ETYPES.v_cho, { vmAt: [0.7, 0.35], vmech: ['hunger', 'hunger'] });
ETYPES.v_cho.skills.eggs = { cd: 20, first: 12, range: 60 };
Object.assign(ETYPES.v_vel, { vmAt: [0.75, 0.5, 0.25], vmech: ['eyes', 'eyes', 'eyes'] }); // 3 lần Phân Tích / Tia Hủy Diệt
Object.assign(ETYPES.v_malz, { vmAt: [0.85, 0.45], vmech: ['portals', 'portals'] });
ETYPES.v_malz.skills.graspKing = { cd: 24, first: 16, range: 60 };
delete ETYPES.v_malz.phaseAt;
// model quái phụ (gọi từ procModel)
const VPROC = {
  egg(def) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 14), new THREE.MeshStandardMaterial({ color: 0x3a1a5a, emissive: 0x9a3aff, emissiveIntensity: 0.5, roughness: 0.35, flatShading: true }));
    shell.scale.set(1, 1.35, 1); shell.position.y = 1.0;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshBasicMaterial({ color: 0xe0a0ff }));
    core.position.y = 1.0;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xb04aff, blending: ADD, transparent: true, depthWrite: false }));
    halo.scale.setScalar(3.2); halo.position.y = 1.0;
    g.add(shell, core, halo);
    g.userData.pulse = shell; g.userData.halo = halo;
    return g;
  },
  eye(def) {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 16), new THREE.MeshStandardMaterial({ color: 0x2a1040, emissive: 0x6a1aaa, emissiveIntensity: 0.6, roughness: 0.3 }));
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff9af0 }));
    iris.position.z = 0.62; iris.scale.z = 0.5;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0x100010 }));
    pupil.position.z = 0.82;
    const eye = new THREE.Group();
    eye.add(ball, iris, pupil);
    eye.position.y = 2.4;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xe070ff, blending: ADD, transparent: true, depthWrite: false }));
    halo.scale.setScalar(4); halo.position.y = 2.4;
    for (let i = 0; i < 4; i++) { // xúc tu
      const t = new THREE.Mesh(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x4a1a6a, emissive: 0x8a2aff, emissiveIntensity: 0.4 }));
      const a = (i / 4) * Math.PI * 2;
      t.scale.set(0.16, 1.4, 0.16); t.rotation.set(Math.PI + Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); t.position.set(Math.sin(a) * 0.4, 2.0, Math.cos(a) * 0.4);
      g.add(t);
    }
    g.add(eye, halo);
    g.userData.eye = eye;
    return g;
  },
  vportal(def) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.22, 10, 40), new THREE.MeshStandardMaterial({ color: 0x1a0a2a, emissive: 0x8a2aff, emissiveIntensity: 1.4, flatShading: true }));
    ring.position.y = 2.3;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ map: TEX.rune, color: 0xa04aff, transparent: true, opacity: 0.8, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
    disc.position.y = 2.3;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.4, 8), new THREE.MeshStandardMaterial({ color: 0x2a1e3a, roughness: 1, flatShading: true }));
    base.position.y = 0.2;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0x8a2aff, blending: ADD, transparent: true, depthWrite: false }));
    halo.scale.setScalar(6); halo.position.y = 2.3;
    g.add(ring, disc, base, halo);
    g.userData.ring = ring; g.userData.disc = disc;
    return g;
  },
};
// mỗi frame cho quái phụ cơ chế (thay AI chung)
function updateVoidAdd(e, dt) {
  e.kupT = 0; e.rootT = 0; e.kb.set(0, 0, 0); e.pos.y = 0;
  const U = e.model.userData, host = !e.ghost, t = gameTime;
  if (e.type === 'v_egg') {
    e.hatchT ??= 10;
    e.hatchT -= dt;
    const k = 1 - Math.max(0, e.hatchT) / 10, f = 2 + k * 10;
    U.pulse.scale.set(1 + 0.08 * k * Math.sin(t * f), 1.35 + 0.1 * k * Math.sin(t * f), 1 + 0.08 * k * Math.sin(t * f));
    U.halo.material.opacity = 0.5 + 0.5 * k;
    if (host && e.hatchT <= 0) { // nở: bọ Hư Không chui ra
      boom(e.pos.clone().setY(1), 2.4, 0xb04aff);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(1.4));
        pushOut(p, 0.8);
        makeEnemy(i < 2 ? 'v_grub' : 'v_mite', p, vLv());
      }
      removeQuiet(e, true);
    }
  } else if (e.type === 'v_eye') {
    U.eye.position.y = 2.4 + Math.sin(t * 2 + (e.nid || 0)) * 0.25;
    const tg = nearestTarget(targetList(), e.pos);
    if (tg.ok) U.eye.rotation.y = lerpAngle(U.eye.rotation.y, Math.atan2(tg.pos.x - e.pos.x, tg.pos.z - e.pos.z), 1 - Math.exp(-6 * dt));
    e.shotT = (e.shotT ?? 1 + Math.random() * 2) - dt;
    if (host && e.shotT <= 0 && tg.ok) { e.shotT = 2.6; enemyAct(e, 'vsk', { s: 'eyeShot', to: [r2(tg.pos.x), r2(tg.pos.z)] }); }
  } else if (e.type === 'v_core') {
    U.gem.rotation.y += dt * 1.5;
    U.gem.position.y = 2.2 + Math.sin(t * 2.5 + (e.nid || 0)) * 0.25;
    U.halo.material.opacity = 0.6 + 0.4 * Math.sin(t * 7);
  } else if (e.type === 'v_portal') {
    U.ring.rotation.z += dt * 0.8; U.disc.rotation.z -= dt * 1.6;
    if (Math.random() < 0.3) emit(e.pos.clone().setY(2.3), { n: 1, color: 0x8a2aff, color2: 0x2affd0, speed: 1.5, life: [0.4, 0.8], size: 0.35 });
    e.spT = (e.spT ?? 2) - dt;
    if (host && e.spT <= 0) {
      e.spT = 3.5;
      if (enemies.filter((o) => !o.dying).length < VCAP) {
        const p = e.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
        pushOut(p, 0.5);
        makeEnemy('v_mite', p, vLv());
      }
    }
  }
}
const vmAdds = (type) => enemies.filter((o) => !o.dying && o.type === type);
// boss bị choáng sau khi người chơi giải cơ chế: đứng yên, nhận thêm 35% sát thương
function vStun(e, T) {
  e.busyT = T; e.vulnT = T + 1.5; e.vStunT = T;
  cancelCast(e);
  playE(e, e.anims.idle, { speed: 0.25, fade: 0.2 });
  banner(`${VNAME[e.type]} CHOÁNG ${Math.round(T)}s — dồn sát thương!`, 2.5);
}
function vmStart(e, k, o) {
  e.vm = { k, t: 0, ...o };
  VM[k].start(e, e.vm);
}
function vmEndHost(e, ok) { if (!e.ghost && e.vm && !e.vm.ending) { e.vm.ending = true; enemyAct(e, 'vsk', { s: 'vmEnd', ok: ok ? 1 : 0 }); } }
const VEL_BEAM_DMG = 5000; // Tia Hủy Diệt của Vel'Koz (trượt cơ chế Mắt Hư Không): sát thương chuẩn lên mỗi tướng
const VM = {
  // Cho'Gath — CƠN ĐÓI: đứng gầm 7s rồi nhảy lên Vua Poro ăn 70% máu vua + hồi 8% máu. Dồn đủ 8% máu Cho'Gath trong 7s để ngắt -> choáng 4.5s
  hunger: {
    T: 7,
    start(e, m) {
      m.hp0 = e.hp; m.need = e.maxHp * 0.08;
      e.busyT = 99; cancelCast(e);
      e.root.rotation.y = Math.atan2(PORO.x - e.pos.x, PORO.z - e.pos.z);
      playE(e, 'Channel', { loop: true, fade: 0.2 });
      const dir = new THREE.Vector3(PORO.x - e.pos.x, 0, PORO.z - e.pos.z), len = dir.length();
      m.tele = warnAt(teleLine(e.pos.clone().setY(0), dir.normalize(), len, 2, 0xff3a6a), this.T);
      banner("CHO'GATH ĐÓI KHÁT — dồn sát thương để ngắt, không thì nó ăn Vua Poro!", 4);
      sfx('vRoar', { pos: e.pos.clone(), vol: 1 });
      bossVo(e, 'choLaugh');
    },
    tick(e, m, dt) {
      if (Math.random() < 0.5) emit(vChest(e).setY(e.def.h * 0.7), { n: 1, color: 0xff3a6a, color2: 0x8a2aff, speed: 3, up: -2, grav: 8, life: [0.3, 0.6], size: 0.4 });
      if (!e.ghost) { if (m.hp0 - e.hp >= m.need) vmEndHost(e, true); else if (m.t >= this.T) vmEndHost(e, false); }
    },
    end(e, m, ok) {
      if (ok) { vStun(e, 4.5); sfx('choWHit', { pos: e.pos.clone(), vol: 1 }); return; }
      // nhảy lên Vua Poro
      const from = e.pos.clone(), to = PORO.pos.clone().add(new THREE.Vector3(from.x - PORO.x, 0, from.z - PORO.z).normalize().multiplyScalar(PORO.r + e.def.r * 0.7));
      e.busyT = 1.6;
      playE(e, 'Spell4', { loop: false, speed: 0.9, fade: 0.1, restart: true });
      sfx('choR', { pos: e.pos.clone(), vol: 1 });
      const D = dobj({ upd: () => {
        const k = Math.min(1, D.t / 0.7);
        if (!e.ghost) { e.pos.lerpVectors(from, to, k); e.pos.y = 5 * k * (1 - k) * 4; }
        if (k < 1) return true;
        e.pos.y = 0;
        groundSlam(to.clone().setY(0.3), 6, 0xff3a6a);
        boom(PORO.pos.clone().setY(2), 3.5, 0xff3a6a);
        sfx('choRHit', { pos: to.clone(), vol: 1 });
        if (horizDist(P.pos, to) < 30) shake(0.6);
        banner("Cho'Gath đã cắn Vua Poro!", 2.5);
        if (!e.ghost) { if (PORO.immT <= 0) poroHurt(PORO.maxHp * 0.7); e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.08); }
        return false;
      } });
    },
    status: (e, m) => `ĐÓI KHÁT ${Math.max(0, Math.ceil(VM.hunger.T - m.t))}s — ngắt: ${Math.min(100, Math.round(((m.hp0 - e.hp) / m.need) * 100))}%`,
  },
  // Vel'Koz — PHÂN TÍCH: bất tử, gọi 3 Mắt Hư Không bắn tướng. Phá hết trong 10s -> choáng 5s; không kịp -> Tia Hủy Diệt (VEL_BEAM_DMG sát thương chuẩn lên mọi tướng, 50% máu vua)
  eyes: {
    T: 10, // giây để phá hết Mắt Hư Không trước khi Tia Hủy Diệt bắn
    start(e, m) {
      e.vShield = true; e.busyT = 99; cancelCast(e);
      shieldFx(e, true, 0xe070ff);
      playE(e, 'Channel', { loop: true, fade: 0.2 });
      banner(`VEL'KOZ PHÂN TÍCH — phá 3 Mắt Hư Không trong ${VM.eyes.T} giây!`, 4);
      bossVo(e, 'velLaugh');
      if (e.ghost) return;
      for (let i = 0; i < 3; i++) {
        const a = e.root.rotation.y + Math.PI + (i - 1) * 1.6, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(13));
        voidClamp(p, 2); pushOut(p, 1.2);
        makeEnemy('v_eye', p, vLv()).owner = e;
      }
    },
    tick(e, m) {
      if (e.ghost) return;
      if (m.t > 1 && !vmAdds('v_eye').length) vmEndHost(e, true);
      else if (m.t >= this.T) vmEndHost(e, false);
    },
    end(e, m, ok) {
      e.vShield = false; shieldFx(e, false);
      if (ok) { vStun(e, 5); return; }
      // Tia Hủy Diệt: cột sáng giáng xuống từng người + vua
      for (const o of vmAdds('v_eye')) if (!e.ghost) removeQuiet(o, true);
      e.busyT = 1.5;
      playE(e, 'Spell4_Base', { loop: false, fade: 0.1, restart: true });
      bossVo(e, 'velVo');
      banner('TIA HỦY DIỆT!', 2.5);
      const hit = (p) => { pillar(p, 0xe070ff, 26, 2.2, 1.0); boom(p.clone().setY(1), 3, 0xe070ff); };
      for (const t of targetList()) if (t.live && inVoid(t.pos)) hit(t.pos.clone());
      hit(PORO.pos.clone());
      sfx('vZap', { vol: 1 }); shake(0.6);
      if (CHAMP && P.state !== 'dead' && inVoid(P.pos)) hurtPlayer(VEL_BEAM_DMG, { trueDmg: true });
      if (!e.ghost && PORO.immT <= 0) poroHurt(PORO.maxHp * 0.5);
    },
    status: (e, m) => `PHÂN TÍCH — phá Mắt Hư Không (còn ${enemies.filter((o) => !o.dying && o.type === 'v_eye').length}) · ${Math.max(0, Math.ceil(VM.eyes.T - m.t))}s`,
  },
  // Malzahar — CỔNG HƯ KHÔNG: bất tử khi còn cổng (cổng liên tục gọi bọ). Phá hết 3 cổng -> choáng 4s. Malzahar vẫn dùng skill trong lúc đó
  portals: {
    start(e, m) {
      e.vShield = true;
      shieldFx(e, true, 0x8a3aff);
      VSK.rise(e);
      banner('MALZAHAR MỞ CỔNG HƯ KHÔNG — phá cả 3 cổng để phá khiên!', 4);
      bossVo(e, 'malLaugh');
      if (e.ghost) return;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random(), p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(14));
        voidClamp(p, 2.5); pushOut(p, 1.6);
        makeEnemy('v_portal', p, vLv()).owner = e;
      }
    },
    tick(e, m) { if (!e.ghost && m.t > 1 && !vmAdds('v_portal').length) vmEndHost(e, true); },
    end(e, m, ok) { e.vShield = false; shieldFx(e, false); if (ok) vStun(e, 4); },
    status: () => `KHIÊN HƯ KHÔNG — phá Cổng Hư Không (còn ${enemies.filter((o) => !o.dying && o.type === 'v_portal').length})`,
  },
};
Object.assign(VSK, {
  vm_hunger: (e, o) => vmStart(e, 'hunger', o),
  vm_eyes: (e, o) => vmStart(e, 'eyes', o),
  vm_portals: (e, o) => vmStart(e, 'portals', o),
  vmEnd(e, o) { const m = e.vm; if (!m) return; e.vm = null; e.vmCd = gameTime + 5; if (m.tele) for (const w of TELE) if (w.fx === m.tele.fx) w.T = 0; VM[m.k].end(e, m, !!o.ok); },
  // Mắt Hư Không bắn tướng
  eyeShot(e, o) {
    const from = e.pos.clone().setY(2.4), to = new THREE.Vector3(o.to[0], 1.1, o.to[1]);
    voidBolt(e, from, to.sub(from).normalize(), { speed: 18, mult: 1, color: 0xff9af0, radius: 0.35 });
    flash(from, 0xff9af0, 0.6);
  },
  // Cho'Gath — Đẻ Trứng: nhổ 3 trứng Hư Không, 10s sau nở thành bọ
  eggs(e, o) {
    startCast(e, 'Spell1', 1.0, { rec: 0.3, hits: [[0.45, () => {
      bossVo(e, 'choVo', 0.5);
      sfx('spit', { pos: e.pos.clone(), vol: 1 });
      o.to.forEach(([x, z]) => {
        const p = new THREE.Vector3(x, 0, z);
        lob(vChest(e).setY(e.def.h * 0.75), p, 1.0, 0xb04aff, 0.8, () => {
          boom(p.clone().setY(0.6), 1.6, 0xb04aff);
          if (!e.ghost) makeEnemy('v_egg', p, vLv()).owner = e;
        }, { h: 7 });
      });
    }]] });
    banner('Trứng Hư Không — phá trước khi nở!', 2.5);
  },
  // Malzahar — Bóp Nghẹt Vua Poro: xích 6s rút máu vua. Đứng chắn trên sợi xích đủ 1.5s (cộng dồn cả đội) để cắt xích
  graspKing(e) {
    e.busyT = 6.4; cancelCast(e);
    playE(e, 'Channel', { loop: true, fade: 0.15 });
    e.root.rotation.y = Math.atan2(PORO.x - e.pos.x, PORO.z - e.pos.z);
    e.gk = { block: 0, acc: 0, send: 0 };
    banner('MALZAHAR BÓP NGHẸT VUA PORO — đứng chắn sợi xích!', 3.5);
    sfx('malR', { pos: e.pos.clone(), vol: 1 });
    const D = dobj({ upd: (dt) => {
      const G = e.gk;
      if (!G || e.dying || D.t > 6.2) { if (G && !e.ghost && !e.dying) enemyAct(e, 'vsk', { s: 'gkEnd', ok: 0 }); return false; }
      const a = e.pos.clone().setY(0), dir = new THREE.Vector3(PORO.x - a.x, 0, PORO.z - a.z), len = dir.length();
      dir.normalize();
      zap(vChest(e), PORO.pos.clone().setY(1.6), 0x8a2aff, { width: 0.5, T: 0.08, branch: false });
      const mine = CHAMP && playerHittable() && P.state !== 'air' && segHit(P.pos, a, dir, len - PORO.r, 1.3);
      if (mine) {
        if (Math.random() < 0.4) emit(P.pos.clone().setY(1.2), { n: 2, color: 0x8a2aff, color2: 0xffffff, speed: 3, life: [0.2, 0.4], size: 0.4 });
        if ((G.acc += dt) >= 0.5) { G.acc = 0; hurtPlayer(Dm(e, 0.12)); }
        if (e.ghost) { if ((G.send += dt) >= 0.25) { netEv({ k: 'vbk', i: e.nid, d: r2(G.send) }); G.send = 0; } } else G.block += dt;
      }
      if (!e.ghost) {
        if (!mine && gameTime - (G.rb || -9) > 0.4 && PORO.immT <= 0) poroHurt(PORO.maxHp * 0.03 * dt);
        if (G.block >= 1.5) enemyAct(e, 'vsk', { s: 'gkEnd', ok: 1 });
      }
      return true;
    } });
  },
  gkEnd(e, o) {
    if (!e.gk) return;
    e.gk = null;
    if (o.ok) { boom(PORO.pos.clone().setY(1.6), 2.5, 0xbfe8ff); banner('Đã cắt xích Bóp Nghẹt!', 2); vStun(e, 2.5); }
    else e.busyT = 0.3;
  },
});
Object.assign(VPLAN, {
  eggs: (e) => ({ to: [0, 1, 2].map((i) => { const a = Math.random() * 6.28, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(7 + Math.random() * 7)); voidClamp(p, 2); return rnd2(p); }) }),
  graspKing: (e) => (PORO.alive && !e.vm && PORO.immT <= 0 ? {} : false),
});
// HUD: dòng trạng thái cơ chế của boss
function vmStatus(e) {
  if (e.vm) return VM[e.vm.k].status(e, e.vm);
  if (e.gk) return `BÓP NGHẸT VUA PORO — đứng chắn sợi xích: ${Math.min(100, Math.round((e.gk.block / 1.5) * 100))}%`;
  if (e.vStunT > 0) return `CHOÁNG ${Math.ceil(e.vStunT)}s — nhận thêm 35% sát thương`;
  return '';
}

// ---------- đợt quái (chủ phòng) ----------
function setVPh(ph) {
  if (VOID.ph === ph) return;
  VOID.ph = ph;
  if (ph === 'outro') { VOID.t = VC_SLIDES.outro.T; outroStart(); }
  if (ph === 'escort') escortStart();
  if (ph === 'won') voidWin();
  netSendVoid();
}
function riftPos(i, spread = 3) {
  const rf = VRIFTS[i], pos = new THREE.Vector3(rf.x + (Math.random() - 0.5) * spread, 0, rf.z + (Math.random() - 0.5) * spread);
  pos.x += (VOID_C.x - rf.x) * 0.06; pos.z += (VOID_C.z - rf.z) * 0.06; // nhích vào trong sân
  voidClamp(pos, 1.2);
  return pos;
}
function startVoidWave() {
  const n = ++VOID.n;
  VOID.ph = 'wave'; VOID.waveT = 0; VOID.spawnT = 0;
  const q = [], eliteP = Math.min(0.3, 0.06 + 0.025 * n);
  const add = (t, c) => { for (let i = 0; i < c; i++) q.push([t, !ETYPES[t].hunter && Math.random() < eliteP ? 'elite' : null]); };
  // sinh vật Hư Không
  add('v_mite', 5 + 2 * n); add('v_grub', 1 + n); add('v_spawn', 1 + (n >> 1)); add('v_crab', n >= 2 ? 1 + (n >> 2) : 0);
  // quái rừng bị Malzahar thao túng
  add('wolfling', 2 + n); add('raptorling', 1 + (n >> 1)); add('raptor', 1 + (n >> 1)); add('krugling', n >> 1);
  add('wolf', n >= 2 ? (n + 1) >> 1 : 0); add('krug', n >= 3 ? (n - 1) >> 1 : 0);
  // sát thủ Hư Không: quấy tướng
  add('v_khazix', n >= 2 ? 1 + Math.floor(n / 4) : 0); add('v_reksai', n >= 3 ? Math.floor((n - 1) / 3) : 0);
  q.sort(() => Math.random() - 0.5);
  if (NET.on && coopCount() > 1) {
    const base = q.slice();
    for (let i = 0; i < Math.round(base.length * (coopCount() - 1)); i++) q.splice(Math.floor(Math.random() * q.length), 0, [...base[i % base.length]]);
  }
  // đợt chẵn không có boss: thêm Bùa Đỏ / Bùa Xanh bị thao túng
  if (!VBOSS_AT[n] && n % 2 === 0) q.splice(q.length >> 1, 0, [n % 4 ? 'red' : 'blue', null]);
  VOID.queue = q;
  VOID.boss = VBOSS_AT[n] || null;
  VOID.bossT = VOID.boss ? 7 : -1;
  // Triều Hư Không: từ đợt 2, ngẫu nhiên (đợt boss ít hơn)
  VOID.swarmAt = n >= 2 && Math.random() < (VOID.boss ? 0.35 : 0.55) ? 10 + Math.random() * 16 : -1;
  const txt = VOID.boss ? `Đợt ${n}/${VN} — ${VNAME[VOID.boss]} đang tới!` : `Hư Không · Đợt ${n}/${VN}`;
  banner(txt, VOID.boss ? 3.5 : 2.2);
  netEv({ k: 'vw', n, txt, T: VOID.boss ? 3.5 : 2.2 });
  netSendVoid();
}
function voidSpawn(type, rank, pos) {
  const e = makeEnemy(type, pos, vLv(), rank);
  e.root.rotation.y = Math.atan2(PORO.x - pos.x, PORO.z - pos.z);
  return e;
}
function spawnVoidBoss(type) {
  const pos = new THREE.Vector3(VOID_C.x, 0, VOID_C.z - 30);
  makeEnemy(type, pos, vLv(), null, { maxHp: VBOSS_HP[type] * (1 + 0.8 * (coopN() - 1)) });
}
function voidSwarm(ri = Math.floor(Math.random() * VRIFTS.length)) {
  const rf = VRIFTS[ri], n = Math.max(2, VOID.n);
  const txt = `TRIỀU HƯ KHÔNG từ phía ${rf.n}!`;
  banner(txt, 3);
  netEv({ k: 'vw', txt, T: 3, sw: ri });
  swarmFx(ri);
  VOID.swarmPend = true; // chưa ra quái: chưa tính xong đợt
  after(2.5, () => {
    VOID.swarmPend = false;
    if (!vActive()) return;
    const B = [];
    for (let i = 0; i < 22 + 3 * n; i++) B.push('v_mite');
    for (let i = 0; i < 2 + (n >> 2); i++) B.push('v_khazix');
    for (let i = 0; i < 1 + (n >> 2); i++) B.push('v_reksai');
    for (let i = 0; i < 2 + (n >> 1); i++) B.push('v_crab', 'v_grub');
    B.sort(() => Math.random() - 0.5);
    VOID.burst = B; VOID.burstRift = ri; VOID.burstT = 0;
  });
}
// cảnh báo khe nứt sắp tràn (mọi máy)
function swarmFx(ri) {
  const rf = VRIFTS[ri];
  if (!rf) return;
  const p = new THREE.Vector3(rf.x, 0, rf.z);
  pillar(p, 0xb04aff, 18, 3, 2.6);
  shockwave(p, 14, 0xb04aff, 1.0);
  sfx('dPortal', { pos: p.clone(), vol: 1 });
  rf.surgeT = 6;
}
const VCAP = 70; // giới hạn quái sống cùng lúc (hiệu năng)
function voidHost(dt) {
  if (VOID.ph === 'intro') { if ((VOID.t -= dt) <= 0) { VOID.ph = 'rest'; VOID.restT = 8; netSendVoid(); } return; }
  if (VOID.ph === 'outro') { if ((VOID.t -= dt) <= 0) setVPh('escort'); return; }
  if (!vActive() || !PORO.alive) return;
  poroThink(dt);
  if (PORO.hp < PORO.maxHp && gameTime - PORO.hurtT > 5) PORO.hp = Math.min(PORO.maxHp, PORO.hp + PORO.maxHp * 0.004 * dt);
  const mx = poroMax();
  if (mx !== PORO.maxHp) { PORO.hp = PORO.maxHp ? (PORO.hp / PORO.maxHp) * mx : mx; PORO.maxHp = mx; } // giữ % máu khi sang đợt
  let alive = 0;
  for (const e of enemies) if (!e.dying) alive++;
  // khe nứt đang tràn
  if (VOID.burst.length && (VOID.burstT -= dt) <= 0 && alive < VCAP + 40) { VOID.burstT = 0.07; voidSpawn(VOID.burst.pop(), null, riftPos(VOID.burstRift, 5)); }
  if (VOID.ph === 'rest') {
    if ((VOID.restT -= dt) <= 0) startVoidWave();
    return;
  }
  if (VOID.ph === 'escort') return escortTick(dt, alive);
  VOID.waveT += dt;
  if (VOID.queue.length && alive < VCAP && (VOID.spawnT -= dt) <= 0) {
    VOID.spawnT = Math.max(0.18, 0.42 - 0.02 * VOID.n);
    VOID.riftN = (VOID.riftN + 1 + Math.floor(Math.random() * 2)) % VRIFTS.length;
    const [t, rank] = VOID.queue.pop();
    voidSpawn(t, rank, riftPos(VOID.riftN));
  }
  if (VOID.bossT > 0 && (VOID.bossT -= dt) <= 0) spawnVoidBoss(VOID.boss);
  if (VOID.swarmAt > 0 && VOID.waveT >= VOID.swarmAt) { VOID.swarmAt = -1; voidSwarm(); }
  if (!VOID.queue.length && !VOID.burst.length && !VOID.swarmPend && VOID.swarmAt < 0 && VOID.bossT <= 0 && !enemies.some((e) => !e.dying)) {
    if (VOID.n >= VN) return; // đợt cuối: chờ hạ Malzahar (onVoidBossDeath)
    VOID.ph = 'rest'; VOID.restT = 15;
    const g = GOLD.wave(vLv());
    addGold(g, true);
    banner(`Xong đợt ${VOID.n}/${VN}! Đợt kế sau 15s`, 3);
    netEv({ k: 'vw', n: VOID.n, end: 1, txt: `Xong đợt ${VOID.n}/${VN}! Đợt kế sau 15s` });
    netSendVoid();
  }
}
// ---------- hộ tống ----------
function escortStart() {
  const G = VFX.gate;
  G.g.visible = true;
  banner('Hộ tống Vua Poro tới Cổng Hư Không!', 4);
  pillar(VG_POS, 0x9a4aff, 22, 3, 2.4);
  shockwave(VG_POS, 20, 0x3affc8, 1.0);
  sfx('dPortal', { pos: VG_POS.clone(), vol: 1 });
  VOID.escSwarm = false;
}
function escortTick(dt, alive) {
  // poro đi thẳng tới cổng; bị quái áp sát thì chậm lại
  const blocked = enemies.some((e) => !e.dying && horizDist(e.pos, PORO) < PORO.r + e.def.r + 1.2);
  const dx = VG_POS.x - PORO.pos.x, dz = VG_POS.z - PORO.pos.z, d = Math.hypot(dx, dz);
  const spd = blocked ? 0.5 : 1.9;
  if (PORO.busyT <= 0 && d > 0.1) {
    PORO.pos.x += (dx / d) * Math.min(d, spd * dt); PORO.pos.z += (dz / d) * Math.min(d, spd * dt);
    PORO.tyaw = Math.atan2(dx, dz);
    PORO.moving = true;
  } else PORO.moving = false;
  if (d < 3) { PORO.moving = false; return setVPh('won'); }
  const prog = 1 - d / (V_CAMP.z - VG_POS.z);
  if (!VOID.escSwarm && prog > 0.45) { VOID.escSwarm = true; voidSwarm(Math.random() < 0.5 ? 0 : 1); }
  if (alive < 45 && (VOID.spawnT -= dt) <= 0) {
    VOID.spawnT = 0.6;
    const t = pick(['v_mite', 'v_mite', 'v_mite', 'v_grub', 'v_grub', 'v_spawn', 'v_crab', 'v_khazix', 'v_reksai', 'wolf', 'raptor', 'krug']);
    voidSpawn(t, Math.random() < 0.2 ? 'elite' : null, riftPos(Math.floor(Math.random() * VRIFTS.length)));
  }
}

// ---------- vào màn / cảnh phim ----------
// hạ Rồng Ngàn Tuổi (mọi máy): chưa thắng — chủ phòng mở màn Hư Không sau vài giây
function elderSlain() {
  if (DS.elderDone) return;
  DS.elderDone = true;
  banner('Đã hạ Rồng Ngàn Tuổi!', 4);
  loadVoid();
  after(3.5, () => toast('Long Giới rung chuyển… có thứ gì đó đang gọi', '#c9a0ff'));
  if (baseAuth()) after(6.5, startVoid);
}
async function startVoid(cine = true) {
  if (VOID.on) return;
  VOID.on = true; VOID.ph = 'load';
  await loadVoid();
  if (!VOID.loaded) { VOID.on = false; VOID.ph = 'off'; return; }
  enterVoid(cine);
  VOID.ph = cine ? 'intro' : 'rest';
  VOID.t = VC_SLIDES.intro.T; VOID.restT = 8;
  PORO.maxHp = PORO.hp = poroMax();
  netSendVoid();
}
// mọi máy: dựng map, Vua Poro, đưa tướng tới bệ hồi sinh Hư Không
function enterVoid(cine) {
  buildVoid();
  buildPoro();
  VOID.on = true;
  PORO.on = true;
  if (DS.st) for (const e of enemies) if (!e.dying && !inVoid(e.pos)) removeQuiet(e); // dọn quái sót ở Long Giới
  if (CHAMP) {
    if (P.state === 'dead') respawn(true);
    boom(P.pos.clone().setY(1.2), 2.2, 0xb070ff);
    if (NET.on) placeAtSpawn(); else P.pos.copy(V_PAD);
    P.pos.y = 0;
    P.hp = CFG.player.hp;
    cam.yaw = 0;
    P.invT = Math.max(P.invT, cine ? VC_SLIDES.intro.T + 1 : 2);
    boom(P.pos.clone().setY(1.2), 2.6, 0xc89aff);
    pillar(P.pos, 0xc89aff, 8, 1.2, 0.8);
    sfx('dPortal', { vol: 0.6 });
  }
  if (cine && CHAMP) startVoidCine('intro');
  else if (!VOID.seen) { VOID.seen = true; banner('HƯ KHÔNG', 3); }
}
const VC = { on: false, t: 0, T: 0, kind: '', el: null, si: -1, cp: new THREE.Vector3(), cl: new THREE.Vector3(), init: false };
const VC_SLIDES = {
  intro: { T: 21, s: [
    [0.6, 'HƯ KHÔNG', 'Rồng Ngàn Tuổi đã ngã xuống… nhưng Long Giới rung chuyển, kéo cả đội tới một vùng đất lạ'],
    [5.6, 'VUA PORO', '"Lũ quái rừng không tự nổi điên đâu — Hư Không đã xâm lấn thung lũng của chúng ta!"'],
    [10.6, 'MALZAHAR', 'Nhà Tiên Tri Hư Không gieo lời thì thầm vào tâm trí quái rừng, điều khiển chúng cùng lũ sinh vật Hư Không'],
    [15.6, 'BẢO VỆ VUA PORO', 'Chống lại cả quái rừng bị thao túng lẫn Hư Không · F: Bánh Quy Poro hồi máu cho vua'],
  ] },
  outro: { T: 15, s: [
    [0.6, 'MALZAHAR ĐÃ GỤC', 'Quái rừng thoát khỏi lời thì thầm… nhưng khe nứt Hư Không vẫn còn mở'],
    [5.4, 'VUA PORO', '"Ta sẽ mở cổng, tiến vào Hư Không và phong ấn nó tận gốc!"'],
    [10.2, 'HỘ TỐNG VUA PORO', 'Bảo vệ Vua Poro tới Cổng Hư Không'],
  ] },
  win: { T: 6.5, s: [[0.6, 'ĐÃ PHONG ẤN HƯ KHÔNG', 'Vua Poro tiến vào cổng — thung lũng đã bình yên']] },
};
function startVoidCine(kind) {
  if (VC.on) endVoidCine();
  Object.assign(VC, { on: true, t: 0, T: VC_SLIDES[kind].T, kind, si: -1, init: false });
  mouseDown = false;
  P.invT = Math.max(P.invT, VC.T + 1);
  if (P.recalling) endLock(true);
  const el = (VC.el = document.createElement('div'));
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40';
  el.innerHTML = '<div style="position:absolute;left:0;right:0;top:0;height:0;background:#000;transition:height .8s" class="cb"></div>'
    + '<div style="position:absolute;left:0;right:0;bottom:0;height:0;background:#000;transition:height .8s" class="cb"></div>'
    + '<div class="vcap" style="position:absolute;left:8%;right:8%;bottom:3.5%;text-align:center;opacity:0;transition:opacity .6s;text-shadow:0 2px 8px #000">'
    + '<div class="vt" style="font-size:40px;font-weight:800;letter-spacing:4px;color:#d8b8ff"></div>'
    + '<div class="vs" style="font-size:19px;color:#ffe0b0;margin-top:6px"></div></div>'
    + '<div style="position:absolute;right:16px;top:13%;font-size:13px;opacity:.6">Space: bỏ qua</div>';
  document.body.appendChild(el);
  $('hud').style.visibility = 'hidden'; // ẩn HUD trong lúc chiếu
  requestAnimationFrame(() => el.querySelectorAll('.cb').forEach((b) => (b.style.height = '11%')));
}
function endVoidCine() {
  VC.on = false;
  $('hud').style.visibility = '';
  VC.el?.remove(); VC.el = null;
  if (VC.kind === 'win' && baseAuth()) startAbyss(); // phong ấn xong -> bị hút vào Lòng Hư Không
  if (VC.kind === 'end') showAbyWin();
}
function skipVoidCine() { if (VC.on && VC.t < VC.T - 1.2) VC.t = VC.T - 1.2; }
function updateVoidCine(dt) {
  const t = (VC.t += dt), S = VC_SLIDES[VC.kind].s;
  mouseDown = false;
  let si = -1;
  S.forEach((s, i) => { if (t >= s[0]) si = i; });
  const cap = VC.el?.querySelector('.vcap');
  if (cap) {
    const nxt = S[si + 1]?.[0] ?? VC.T - 1.2;
    if (si !== VC.si && si >= 0) { VC.si = si; cap.querySelector('.vt').textContent = S[si][1]; cap.querySelector('.vs').textContent = S[si][2]; }
    cap.style.opacity = si >= 0 && t < nxt - 0.5 ? 1 : 0;
  }
  if (t > VC.T - 1.2) VC.el?.querySelectorAll('.cb').forEach((b) => (b.style.height = '0'));
  if (t >= VC.T) endVoidCine();
}
// gọi cuối updateCamera: cảnh quay theo từng đoạn, trộn với camera thường ở đầu / cuối
function voidCineCamera(look) {
  const t = VC.t, T = VC.T, sm = THREE.MathUtils.smootherstep, k = VC.kind;
  const w = sm(t, 0, 1.2) * (1 - sm(t, T - 1.2, T));
  const fp = new THREE.Vector3(), cp = new THREE.Vector3();
  let a, r, h;
  const ab = abyCineShot(k, t); // cảnh phim Lòng Hư Không
  if (ab) { fp.copy(ab[0]); [, a, r, h] = ab; } else if (k === 'intro' && t > 10.2 && t < 15.4) { // nhìn về phía khe nứt phía bắc
    fp.set(VOID_C.x, 3, VOID_C.z - 26); a = (t - 10.2) * 0.06 - 0.15; r = 24; h = 11;
  } else if ((k === 'outro' && t > 9.8) || k === 'win') { // cổng Hư Không
    fp.copy(VG_POS).setY(3); a = 0.4 + t * 0.07; r = 16; h = 6;
  } else { // quanh Vua Poro
    fp.copy(PORO.pos).setY(2.2); a = Math.PI * 0.85 + t * 0.12; r = 11; h = 4.2;
  }
  cp.set(fp.x + Math.sin(a) * r, h, fp.z + Math.cos(a) * r);
  if (!VC.init) { VC.init = true; VC.cp.copy(cp); VC.cl.copy(fp); }
  const f = 1 - Math.exp(-2.2 * Math.min(0.05, 1 / 60));
  VC.cp.lerp(cp, f); VC.cl.lerp(fp, f);
  camera.position.lerp(VC.cp, w);
  camera.lookAt(look.clone().lerp(VC.cl, w));
}
function outroStart() {
  // lời thì thầm của Malzahar tan: quái còn lại tan biến (vẫn có thưởng)
  if (baseAuth()) for (const e of enemies) if (!e.dying) killEnemy(e, false);
  if (CHAMP) startVoidCine('outro');
  after(9.5, () => { const G = VFX.gate; if (G) { G.g.visible = true; pillar(VG_POS, 0x9a4aff, 22, 3, 2.4); boom(VG_POS.clone().setY(3), 4, 0x9a4aff); } });
}
function voidWin() {
  if (VOID.end) return;
  VOID.end = true;
  VOID.ph = 'won';
  VOID.queue = []; VOID.burst = []; VOID.swarmAt = -1; // Triều Hư Không dở dang lúc vào cổng: bỏ (không thì đếm "quái còn" ảo)
  PORO.moving = false;
  poroPlay('Jump', { loop: false, T: 1.2 });
  after(0.6, () => { boom(VG_POS.clone().setY(3), 5, 0x3affc8); pillar(VG_POS, 0x3affc8, 24, 3.5, 2.6); if (PORO.root) PORO.root.visible = false; PORO.bar.visible = PORO.label.visible = false; sfx('dPortal', { vol: 1 }); });
  banner('VUA PORO ĐÃ VÀO CỔNG!', 4);
  if (CHAMP) after(1.2, () => startVoidCine('win'));
  else if (baseAuth()) after(9, startAbyss); // không có tướng: vẫn sang Lòng Hư Không
}
let voidEndEl = null;
function voidOverlay(win, sub = '') {
  if (voidEndEl) return;
  LOSE.frozen = true;
  if (MODAL === 'shop') toggleShop(false);
  $('augPick').classList.add('hidden'); MODAL = null;
  document.exitPointerLock();
  mouseDown = false;
  const canRestart = !NET.on || isHost();
  voidEndEl = document.createElement('div');
  voidEndEl.className = 'overlay';
  voidEndEl.style.cssText = `background:${win ? '#0c0a24d9' : '#1a0610d9'};z-index:50`;
  voidEndEl.innerHTML = `<h1 style="color:${win ? '#9ae8ff' : '#ff6a6a'}">${win ? 'CHIẾN THẮNG' : 'THẤT BẠI'}</h1>
    <div style="font-size:18px">${win ? sub || 'Đã phong ấn Hư Không cùng Vua Poro' : `Vua Poro đã gục ở đợt <b style="color:#ffd166">${VOID.n}/${VN}</b>`} · Hạ gục <b style="color:#ffd166">${kills}</b> · Điểm <b style="color:#ffd166">${score}</b>${DS.soul ? ` · ${SOULS[DS.soul].n}` : ''}</div>
    ${canRestart ? '<div class="big" id="voidRestart">Chơi lại</div>' : '<div style="opacity:.8">Chờ chủ phòng bấm Chơi lại…</div>'}`;
  document.body.appendChild(voidEndEl);
  if (canRestart) $('voidRestart').onclick = restartGame;
}
const showVoidWin = () => voidOverlay(true);
const showVoidLose = () => voidOverlay(false);

// ---------- mạng ----------
function netSendVoid() {
  VOID.sendAcc = 0;
  if (!NET.on || !isHost() || !VOID.on || VOID.ph === 'load') return;
  netEv({ k: 'vd', ph: VOID.ph, n: VOID.n, hp: Math.ceil(PORO.hp), mx: PORO.maxHp, x: r2(PORO.pos.x), z: r2(PORO.pos.z), y: r2(PORO.tyaw), rt: r2(VOID.restT), im: PORO.immT > 0 ? 1 : 0, al: PORO.alive ? 1 : 0, vt: r2(VOID.t) }); // không dùng khoá t (netEv đặt t: 'ev')
}
// khách: trạng thái Hư Không từ chủ phòng
async function voidSync(m) {
  VOID.lastSync = m;
  if (!VOID.on) {
    VOID.on = true; VOID.ph = 'load';
    await loadVoid();
    if (!VOID.loaded) { VOID.on = false; VOID.ph = 'off'; return; }
    m = VOID.lastSync; // trạng thái mới nhất nhận trong lúc tải
    enterVoid(m.ph === 'intro' && m.vt > 3);
    VOID.ph = m.ph === 'intro' ? 'intro' : 'rest';
  } else if (VOID.ph === 'load') return; // đang tải model
  const prev = VOID.ph;
  VOID.n = m.n; VOID.restT = m.rt; VOID.t = m.vt;
  PORO.hp = m.hp; PORO.maxHp = m.mx;
  PORO.tx = m.x; PORO.tz = m.z; PORO.tyaw = m.y;
  if (m.im && !(PORO.immT > 0)) PORO.immT = 1; else if (!m.im) PORO.immT = 0;
  if (m.ph !== prev) {
    VOID.ph = m.ph;
    if (m.ph === 'outro') outroStart();
    if (m.ph === 'escort') { if (prev !== 'outro') outroStart(); escortStart(); }
    if (m.ph === 'won') voidWin();
  }
  if (!m.al && PORO.alive) poroDie();
}
function voidNetEvent(m) {
  switch (m.k) {
    case 'vd': if (!isHost()) voidSync(m); break;
    case 'vps': if (!isHost() && VOID.on && PORO.root && PSK[m.s]) PSK[m.s](m); break;
    case 'vck': if (VOID.on && PORO.root) { cookieFx(m); if (isHost()) cookieHeal(); } break;
    default: abyNetEvent(m); break; // Lòng Hư Không ('vad', 'vak', 'vab', 'vac', 'var', 'vap')
    case 'vbk': { const e = isHost() && ENID.map.get(m.i); if (e?.gk) { e.gk.block += m.d; e.gk.rb = gameTime; } break; } // khách chắn xích Bóp Nghẹt
    case 'vw':
      if (isHost()) break;
      if (m.sw != null) swarmFx(m.sw);
      if (m.end) addGold(GOLD.wave(vLv(m.n)), true);
      if (m.txt) banner(m.txt, m.T || 3);
      break;
  }
}

// ---------- mỗi frame (mọi máy) ----------
function updateVoid(dt) {
  if (!VOID.on) return;
  if (VC.on) updateVoidCine(dt);
  const t = gameTime;
  if (!ABY.on) for (const rf of VRIFTS) {
    const p = rf.fx;
    if (!p) continue;
    p.u.t.value += dt * (rf.surgeT > 0 ? 2.5 : 1);
    p.ring.rotation.z += dt * 0.6;
    rf.surgeT = (rf.surgeT || 0) - dt;
    const sg = rf.surgeT > 0;
    p.g.scale.setScalar(1.25 * (sg ? 1.35 + 0.1 * Math.sin(t * 12) : 1));
    rf.crack.material.opacity = sg ? 0.9 : 0.45 + 0.1 * Math.sin(t * 2 + rf.x);
    if (Math.random() < (sg ? 1 : 0.25)) emit(new THREE.Vector3(rf.x + (Math.random() - 0.5) * 4, 0.3, rf.z + (Math.random() - 0.5) * 4), { n: sg ? 3 : 1, color: 0x9a3aff, color2: 0x2affd0, speed: 1, up: sg ? 6 : 3, life: [0.5, 1], size: 0.4 });
  }
  const G = VFX.gate;
  if (G?.g.visible && !ABY.on) {
    G.open = Math.min(1, G.open + dt * 0.8);
    G.u.t.value += dt; G.ring.rotation.z += dt * 0.5;
    G.g.scale.setScalar(Math.max(0.001, G.open * G.scale));
    if (Math.random() < 0.7) { const a = Math.random() * 6.28; emit(VG_POS.clone().add(new THREE.Vector3(Math.cos(a) * 4, 4.9 + Math.sin(a) * 4, 0)), { n: 1, color: 0x9a4aff, color2: 0x3affc8, speed: 1, life: [0.4, 0.8], size: 0.4 }); }
  }
  if (VFX.pad) VFX.pad.material.opacity = 0.55 + Math.sin(t * 2) * 0.15;
  if (VFX.snow) VFX.snow.material.opacity = 0.35 + Math.sin(t * 1.5) * 0.12;
  if (!ABY.on) updatePoro(dt); // Lòng Hư Không: Vua Poro ở ngoài ấn
  for (const e of enemies) {
    if (!e.def.vb || e.dying) continue;
    e.vImmT = (e.vImmT || 0) - dt; e.vulnT = (e.vulnT || 0) - dt; e.vStunT = (e.vStunT || 0) - dt;
    if (e.vm) { e.vm.t += dt; VM[e.vm.k].tick(e, e.vm, dt); }
    if (e.vStunT > 0 && Math.random() < dt * 10) emit(e.pos.clone().setY(e.def.h + 0.6), { type: 'star', n: 1, color: 0xffe080, speed: 1.5, life: [0.3, 0.6], size: 0.5, spread: 1.4 });
  }
  if (baseAuth() && VOID.loaded) voidHost(dt);
  if (!CHAMP || P.state === 'dead') return;
  // bệ hồi sinh: hồi máu nhanh
  if (!ABY.on && horizDist(P.pos, V_PAD) < 4.4 && P.hp < CFG.player.hp) healP(CFG.player.hp * BASE.fountainHeal * dt);
  // không đi xuyên boss
  for (const e of enemies) {
    if (e.dying || !e.def.vb) continue;
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dz), mn = e.def.r * 0.85 + CFG.player.radius;
    if (d < mn && d > 1e-3) { P.pos.x = e.pos.x + (dx / d) * mn; P.pos.z = e.pos.z + (dz / d) * mn; }
  }
  // Ảo Ảnh Ác Độc của Malzahar
  const C = VOID.curse;
  if (C && (C.t -= dt) > 0) {
    if (Math.random() < 0.5) emit(P.pos.clone().setY(1 + Math.random()), { n: 1, color: 0x8a4aff, color2: 0x2a0a4a, speed: 1, up: 1.5, life: [0.3, 0.6], size: 0.35 });
    if ((C.acc += dt) >= 0.5) { C.acc = 0; hurtPlayer(C.dmg); }
  } else VOID.curse = null;
  if (NET.on && isHost() && (VOID.sendAcc += dt) > 0.2) netSendVoid();
}

// ---------- HUD Hư Không ----------
let voidHud = null, voidAcc = 0;
function updateVoidHud(dt) {
  if ((voidAcc += dt) < 0.1) return;
  voidAcc = 0;
  const show = VOID.on && CHAMP && inVoid(P.pos) && !VC.on && VOID.ph !== 'load';
  if (!voidHud) {
    if (!show) return;
    voidHud = document.createElement('div');
    voidHud.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);width:460px;text-align:center;font-size:13px;text-shadow:0 1px 3px #000;pointer-events:none';
    $('hud').appendChild(voidHud);
  }
  if (!show) { voidHud.innerHTML = ''; return; }
  const k = Math.max(0, PORO.hp / (PORO.maxHp || 1)) * 100;
  const ph = VOID.ph;
  let st = '';
  if (!PORO.alive) st = 'Vua Poro đã gục';
  else if (ph === 'rest') st = `Đợt ${VOID.n + 1}/${VN} sau ${Math.max(0, Math.ceil(VOID.restT))}s`;
  else if (ph === 'wave') st = `Đợt ${VOID.n}/${VN}${VBOSS_AT[VOID.n] ? ' — boss: ' + VNAME[VBOSS_AT[VOID.n]] : ''}`;
  else if (ph === 'escort') st = `Hộ tống Vua Poro: còn ${Math.max(0, Math.round(horizDist(PORO, VG_POS) - 3))}m tới cổng`;
  else if (ph === 'won') st = 'Vua Poro đã vào cổng!';
  const warn = PORO.alive && gameTime - PORO.hurtT < 1.2 && Math.sin(gameTime * 8) > -0.4 ? '<span style="color:#ff6a6a"> · đang bị tấn công!</span>' : '';
  let html = `<div style="display:flex;justify-content:space-between;font-weight:700"><span style="color:#bfe8ff">VUA PORO${PORO.immT > 0 ? ' ❄' : ''}</span><span>${Math.ceil(Math.max(0, PORO.hp)).toLocaleString()} / ${Math.round(PORO.maxHp).toLocaleString()}</span></div>`
    + `<div style="height:13px;background:#000a;border:1px solid #fff5;border-radius:3px;overflow:hidden"><div style="height:100%;width:${k.toFixed(1)}%;background:linear-gradient(#bff4ff,#3a9ad8)"></div></div>`
    + `<div style="color:#e0c8ff;font-weight:700;margin-top:2px">${st}${warn}</div>`;
  const boss = enemies.find((e) => e.def.vb && !e.dying);
  if (boss) {
    const b = Math.max(0, boss.hp / boss.maxHp) * 100;
    html += `<div style="display:flex;justify-content:space-between;font-weight:700;margin-top:6px"><span style="color:#c9a0ff">${VNAME[boss.type]}</span><span>${Math.ceil(Math.max(0, boss.hp)).toLocaleString()}</span></div>`
      + `<div style="height:11px;background:#000a;border:1px solid #fff4;border-radius:3px;overflow:hidden"><div style="height:100%;width:${b.toFixed(1)}%;background:linear-gradient(#c080ff,#5a1a9a);${boss.vImmT > 0 || boss.vShield ? 'filter:grayscale(.7) brightness(1.4)' : ''}"></div></div>`;
    const ms = vmStatus(boss);
    if (ms) html += `<div style="color:#ffb0f0;font-weight:700;margin-top:2px">${ms}</div>`;
  }
  if (vActive() && PORO.alive) html += `<div style="margin-top:4px;color:${PR.gold >= cookieCost() ? '#ffd166' : '#aaa'}">F: Bánh Quy Poro (+18% máu vua) — ${cookieCost()} vàng</div>`;
  if (voidHud.innerHTML !== html) voidHud.innerHTML = html;
}

// =====================================================================
//  LÒNG HƯ KHÔNG — màn sau khi Vua Poro phong ấn cổng: Malzahar (sắp tan) xích cả đội kéo vào Hư Không
//  · Vào: voidWin -> cảnh phim 'win' (phong ấn + bị hút) -> chủ phòng startAbyss -> cảnh phim 'fall'.
//  · Bản đồ: 5 đảo trôi AISL (+z rất xa, quanh ABY_C) nối bằng cầu năng lượng ABR. Đi lại = abyClamp (đảo tròn + dải cầu đang bật).
//    Đất biến mất dưới chân (cầu tắt / đảo sụp) = rơi (abyFall): mất máu, tăng Ăn Mòn, kéo về đảo gần nhất.
//  · Ăn Mòn (ABY.cor 0–100, riêng từng máy): tăng dần + khi trúng đòn, giảm trong vòng sáng Đèn Băng (ALAMP).
//    ≥ 50: +20% sát thương (modDmg) nhưng mất máu dần · 100: Bùng Hư Không (choáng + mất máu). F: Bánh Quy Băng (cả đội −35).
//  · Nhịp ABY.ph: fall -> lamp (thắp Đèn Băng Lớn) -> queen (Rek'Sai Nữ Hoàng v_rq) -> rifts (đóng 3 khe nứt đúng thứ tự)
//    -> ascend (tới Ngai) -> throne (cảnh phim: Bel'Veth nuốt Malzahar, Kai'Sa tới) -> boss (Bel'Veth v_bel + Kai'Sa KAI)
//    -> flee (cảnh phim) -> escape (đảo sụp dần phía sau, chạy về cổng Vua Poro mở ở Bờ Vực) -> won.
//  · Mạng: chủ phòng chạy đợt / Kai'Sa / cơ chế, gửi 'vad' (trạng thái 5 lần/giây) + 'vak' (skill Kai'Sa).
//    Khách gửi 'var' (đứng đóng khe nứt), 'vap' (đứng trên Bệ Ấn); ai cũng gửi 'vac' (bánh quy).
// =====================================================================
const ABY_C = new THREE.Vector3(0, 0, 1500);
const inAbyss = (p) => p.z > ABY_Z;
const ABY_PAL = { sky: { top: 0x020008, mid: 0x14062c, horizon: 0x4a1270 }, fog: [60, 290], fogColor: 0x0e0520, hemi: [0xbca4ff, 0x1a0a2c, 1.0], sun: [0xd8c8ff, 1.9] };
// đảo trôi: id = thứ tự trên đường đi (cầu ABR[i] nối đảo i với i + 1). Hang Nữ Hoàng + Ngai rộng gấp đôi (đấu trường boss)
const AISL = [[0, 120, 12, 'Bờ Vực'], [0, 78, 18, 'Đảo Đèn Băng'], [-50, 22, 34, 'Hang Nữ Hoàng'], [36, -20, 18, 'Đảo Khe Nứt'], [0, -100, 50, 'Ngai Hư Không']]
  .map(([x, z, r, n], id) => ({ id, x: ABY_C.x + x, z: ABY_C.z + z, r, n, on: true, gone: false, warn: false, g: null, rim: null, sinkT: 0 }));
const ABR = [0, 1, 2, 3].map((a) => ({ a, b: a + 1, half: 2.8, unl: a === 0, offT: 0, gone: false, on: a === 0, g: null, k: a === 0 ? 1 : 0.12 }));
const A_PAD = new THREE.Vector3(AISL[0].x, 0, AISL[0].z - 2);    // bệ hồi sinh + cửa hàng
const AGATE = new THREE.Vector3(AISL[0].x, 0, AISL[0].z + 7.5);  // cổng Vua Poro mở lúc chạy thoát
const ATHRONE = new THREE.Vector3(AISL[4].x, 0, AISL[4].z - 16);  // chỗ Bel'Veth
// Đèn Băng (đảo, dx, dz, bán kính, main): main = Đèn Băng Lớn (mục tiêu đảo 1, chưa sáng) · throne = đèn trên Ngai (Bel'Veth nuốt khi dùng cơ chế)
const ALAMP = [[0, -5, -4, 5.5], [1, 0, 0, 9, 1], [2, -14, 14, 6], [2, 16, -16, 6], [2, 18, 18, 5], [3, 0, 0, 5.5], [4, -34, 12, 7], [4, 34, 12, 7], [4, 0, 42, 6]]
  .map(([id, dx, dz, r, main], i) => ({ i, x: AISL[id].x + dx, z: AISL[id].z + dz, r, main: !!main, throne: id === 4, on: !main, k: main ? 0 : 1, m: null }));
// 3 khe nứt trên đảo 3 (đóng đúng thứ tự)
const ARIFT = [0, 1, 2].map((i) => { const a = i * 2.094 + 0.5; return { i, x: AISL[3].x + Math.sin(a) * 10, z: AISL[3].z + Math.cos(a) * 10, fx: null, num: null, crack: null }; });
// 3 Bệ Ấn quanh Ngai (cơ chế Nuốt Ánh Sáng) + 4 đảo nổi (Thủy Triều Tím ở phase 2)
const APED = [0, 2.2, -2.2].map((a, i) => ({ i, x: AISL[4].x + Math.sin(a) * 30, z: AISL[4].z + Math.cos(a) * 30, m: null }));
const AFLOAT = [0.785, 2.356, 3.927, 5.498].map((a) => ({ x: AISL[4].x + Math.sin(a) * 22, z: AISL[4].z + Math.cos(a) * 22, r: 4.6, m: null }));
const ASPAWN = AISL.map((I) => (I.id === 0 ? A_PAD : new THREE.Vector3(I.x, 0, I.z + 2)));
const ABY_HP = { v_rq: 160000, v_bel: 300000 }; // ×2 so với bản đầu (80k / 150k) // Bel'Veth: pha 1 + 2 dùng chung thanh máu này, pha 3 = BEL_P3 × máu đó
const BEL_P3 = 0.6;
const BEL_K = 2; // Bel'Veth: hệ số kích thước + phạm vi kỹ năng (to gấp đôi)
const KAI_AT = new THREE.Vector3(AISL[4].x - 8, 0, AISL[4].z + 34); // chỗ Kai'Sa xuất hiện (cảnh phim Ngai)
const RQ_K = 1.7; // Rek'Sai Nữ Hoàng: hệ số phạm vi kỹ năng (hang rộng gấp đôi)
const LAMP_T = 45;  // giây đứng gần Đèn Băng Lớn để thắp
const RIFT_T = 2;   // giây đứng trong khe nứt để đóng
const PED_T = 2.5;  // giây đứng trên Bệ Ấn để kích
// thời điểm sụp lúc chạy thoát (giây): ['i', đảo] / ['b', cầu]; cảnh báo 4s trước
const ESC_PLAN = [[13, 'i', 4], [16, 'b', 3], [27, 'i', 3], [31, 'b', 2], [44, 'i', 2], [48, 'b', 1], [58, 'i', 1], [61, 'b', 0]];
const ABY = {
  on: false, loaded: false, built: false, ph: 'off', t: 0, prog: 0, shards: 0, stage: 1, cp: 0, cor: 0, ckT: 0, sendAcc: 0, spawnT: 0,
  qSp: false, bSp: false, rf: null, rv: 0, rvSeen: 0, ped: [0, 0, 0], devour: false, wipeT: 0, end: false, esc: 0, floodT: 0,
  sendR: 0, sendP: 0, fallChk: 0, burstT: 0, props: [], corHurtT: 0,
};
const aLv = () => VOID.lv + VN + Math.max(1, ABY.stage); // độ khó quái (DIFF) trong Lòng Hư Không
const abyActive = () => ABY.on && ['lamp', 'queen', 'rifts', 'ascend', 'boss', 'escape'].includes(ABY.ph);
Object.assign(VNAME, { v_rq: "Rek'Sai Nữ Hoàng", v_bel: "Bel'Veth", v_core: 'Lõi Hư Không' });

// ---------- quái / boss của màn ----------
Object.assign(ETYPES, {
  v_rq: { model: 'reksai', ai: 'vboss', vb: 'rq', void: true, mini: true, hp: 1, speed: 4.6, r: 1.9, h: 4.4, dmg: 28, range: 4.2, atkCd: 1.5, color: 0xff7a3a, score: 2500, runRef: 5, hover: 0,
    atk: ['Attack1', 1.0, 0.45], skills: { rqDig: { cd: 9, first: 4, range: 70 }, rqShriek: { cd: 8, first: 7, range: 12 * RQ_K }, rqBrood: { cd: 18, first: 10, range: 90 } },
    vmAt: [0.5], vmech: ['tunnel'], home: 2 },
  v_bel: { model: 'belveth', ai: 'vboss', vb: 'bel', void: true, mini: true, hp: 1, speed: 4.2, r: 1.8 * BEL_K, h: 4.6 * BEL_K, dmg: 30, range: 5.0 * BEL_K, atkCd: 1.3, color: 0xb050ff, score: 4000, runRef: 4.5 * BEL_K, hover: 0,
    atk: ['Attack_Slow1a', 0.75, 0.5], skills: { bq: { cd: 10, first: 3, range: 140 }, bw: { cd: 9, first: 6, range: 20 * BEL_K }, be: { cd: 12, first: 9, range: 9 * BEL_K }, br: { cd: 15, first: 12, range: 140 },
      bSpear: { cd: 14, first: 15, range: 140 }, bTide: { cd: 17, first: 19, range: 140 }, bSweep: { cd: 16, first: 23, range: 24 * BEL_K }, bPull: { cd: 22, first: 27, range: 50 },
      bRain: { cd: 19, first: 31, range: 140 }, bsw: { cd: 24, first: 21, range: 140 } },
    vmAt: [0.5, 0.2], vmech: ['rage', 'devour'], home: 4 }, // pha 1: 100–50% · pha 2: 50–0% (Nuốt Ánh Sáng ở 20%) · pha 3: thanh máu mới (anim Ult)
  v_core: { ai: 'vadd', proc: 'vcore', void: true, mini: true, hp: 300, speed: 0, r: 1.3, h: 3.2, dmg: 0, range: 0, atkCd: 99, color: 0xff70e0, score: 60, runRef: 1, hover: 0 },
  v_mound: { ai: 'vadd', proc: 'mound', void: true, mini: true, hp: 300, speed: 0, r: 1.2, h: 1.8, dmg: 0, range: 0, atkCd: 99, color: 0xff8a4a, score: 10, runRef: 1, hover: 0 },
});
VPROC.mound = () => {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x3a2418, emissive: 0xff5a1a, emissiveIntensity: 0.35, roughness: 1, flatShading: true });
  const hill = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  hill.scale.y = 0.8;
  g.add(hill);
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), mat), a = (i / 5) * Math.PI * 2;
    s.position.set(Math.cos(a) * 1.2, 0.15, Math.sin(a) * 1.2);
    g.add(s);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff7a3a, blending: ADD, transparent: true, depthWrite: false }));
  halo.scale.setScalar(3); halo.position.y = 0.8;
  g.add(halo);
  g.userData.hill = hill;
  return g;
};
// Lõi Hư Không (cơ chế Tim Hư Không pha 3): tinh thể hồng lơ lửng
VPROC.vcore = () => {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x5a1a6a, emissive: 0xff70e0, emissiveIntensity: 0.9, roughness: 0.3, flatShading: true });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), mat);
  gem.scale.y = 1.6; gem.position.y = 2.2;
  g.add(gem);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x2a1030, emissive: 0x8a2aff, emissiveIntensity: 0.4, flatShading: true }));
  base.position.y = 0.25;
  g.add(base);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff70e0, blending: ADD, transparent: true, depthWrite: false }));
  halo.scale.setScalar(4.5); halo.position.y = 2.2;
  g.add(halo);
  Object.assign(g.userData, { gem, halo });
  return g;
};
const ABY_CREEPS = {
  belveth: { file: 'assets/void/belveth.glb', anim: { idle: 'Idle1_Combat.anm', run: 'Run_Combat.anm', attacks: ['Attack_Slow1a'], death: 'Death', spawn: null } },
};
const KAI_SRC = { g: null };
let abyReady = null;
function loadAbyss() {
  loadVoidVo();
  return (abyReady ??= Promise.all([
    loadVoid(),
    ...Object.entries(ABY_CREEPS).map(async ([id, c]) => {
      const g = await loader.loadAsync(c.file);
      g.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
      const tmp = SkeletonUtils.clone(g.scene), mx = new THREE.AnimationMixer(tmp);
      if (clips[c.anim.idle]) mx.clipAction(clips[c.anim.idle]).play();
      mx.update(0.01);
      tmp.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(tmp, true);
      CREEPS[id] = c;
      CREEP_GLTF[id] = { scene: g.scene, clips, height: Math.max(0.05, box.max.y - Math.min(0, box.min.y)) };
    }),
    loader.loadAsync('assets/void/kaisa.glb').then((g) => { KAI_SRC.g = g; }),
  ]).then(() => { ABY.loaded = VOID.loaded; }).catch((err) => { console.warn('Không tải được model Lòng Hư Không', err); abyReady = null; }));
}

// ---------- vùng đi lại: đảo tròn + dải cầu (chỉ phần đang bật) ----------
function abySeg(B) { const A = AISL[B.a], C = AISL[B.b]; return [A.x, A.z, C.x - A.x, C.z - A.z]; }
// khoảng vượt ra ngoài vùng đi được (≤ 0 = đang đứng trên đất) + điểm gần nhất bên trong
function abyOut(pos, rad, out) {
  let bd = Infinity;
  for (const I of AISL) {
    if (!I.on) continue;
    const dx = pos.x - I.x, dz = pos.z - I.z, d = Math.hypot(dx, dz), R = I.r - rad;
    if (d <= R) return 0;
    if (d - R < bd) { bd = d - R; if (out) out.set(I.x + (dx / d) * R, 0, I.z + (dz / d) * R); }
  }
  for (const B of ABR) {
    if (!B.on) continue;
    const [ax, az, vx, vz] = abySeg(B), t = THREE.MathUtils.clamp(((pos.x - ax) * vx + (pos.z - az) * vz) / (vx * vx + vz * vz), 0, 1);
    const px = ax + vx * t, pz = az + vz * t, dx = pos.x - px, dz = pos.z - pz, d = Math.hypot(dx, dz), H = B.half - rad;
    if (d <= H) return 0;
    if (d - H < bd) { bd = d - H; if (out) out.set(px + (dx / d) * H, 0, pz + (dz / d) * H); }
  }
  return bd;
}
const _abyO = new THREE.Vector3();
function abyClamp(pos, rad) {
  const isP = pos === P.pos;
  if (isP && P.state === 'air') return; // đang bay / nhảy: được lướt qua khoảng trống (đáp xuống không có đất = rơi)
  const o = abyOut(pos, rad, _abyO);
  if (o <= 0 || o === Infinity) return;
  if (isP && o > 0.8) { P.abyFall = true; return; } // đất biến mất dưới chân (không phải tự đi ra mép)
  pos.x = _abyO.x; pos.z = _abyO.z;
}
const abyGround = (p, m = 0.3) => abyOut(p, 0) <= m;
// đảo đang đứng (0..4), trên cầu i = i + 0.5, ngoài = -1
function abyIsle(p) {
  for (const I of AISL) if (I.on && horizDist(p, I) < I.r + 0.5) return I.id;
  for (const B of ABR) if (B.on && abyOut(p, 0) <= 0.5) {
    const [ax, az, vx, vz] = abySeg(B), t = ((p.x - ax) * vx + (p.z - az) * vz) / (vx * vx + vz * vz);
    if (t > -0.05 && t < 1.05) { const d = Math.hypot(p.x - ax - vx * t, p.z - az - vz * t); if (d < B.half + 0.5) return B.a + 0.5; }
  }
  return -1;
}
const anyOn = (id) => targetList().some((t) => t.live && horizDist(t.pos, AISL[id]) < AISL[id].r);

// ---------- mục tiêu quái (thay creepTarget): tướng gần nhất, đi vòng qua cầu nếu khác đảo ----------
function abyTarget(e, TG) {
  const near = nearestTarget(TG, e.pos);
  if (!near.ok || e.def.vb) return near;
  const ei = abyIsle(e.pos), ti = abyIsle(near.pos);
  if (ei < 0 || ti < 0 || Math.abs(ti - ei) < 0.6) return near;
  const dirn = Math.sign(ti - ei);
  const wp = (e._wp ??= new THREE.Vector3());
  if (Number.isInteger(ei)) {
    const nx = ei + dirn, B = ABR[Math.min(ei, nx)];
    if (!B?.on) return near; // cầu chưa thông: đứng chờ ở mép
    const I = AISL[ei], J = AISL[nx], d = Math.hypot(J.x - I.x, J.z - I.z);
    wp.set(I.x + ((J.x - I.x) / d) * (I.r - 1.5), 0, I.z + ((J.z - I.z) / d) * (I.r - 1.5)); // miệng cầu
    if (horizDist(e.pos, wp) < 2.5) wp.set(J.x, 0, J.z);
  } else { const J = AISL[dirn > 0 ? Math.ceil(ei) : Math.floor(ei)]; wp.set(J.x, 0, J.z); }
  return { pos: wp, ok: true, wp: true };
}

// ---------- dựng màn (1 lần) ----------
const abyGroup = new THREE.Group();
abyGroup.visible = false;
scene.add(abyGroup);
const AFX = { gate: null, pad: null, sea: null, flood: null, throne: null, fallTex: null, motes: null, orbit: null, eye: null, runes: [] };
const EYE_OFF = new THREE.Vector3(0, 0.5, -0.86).multiplyScalar(240); // Mắt Hư Không trên trời: luôn ở hướng -z (phía Ngai), đi theo camera như mặt trăng
function abyInst(geo, mat, list) {
  if (!list.length) return;
  const m = new THREE.InstancedMesh(geo, mat, list.length), o3 = new THREE.Object3D();
  list.forEach((o, i) => {
    o3.position.set(o.x, o.y ?? 0, o.z); o3.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); o3.scale.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1);
    o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
  });
  m.computeBoundingSphere();
  abyGroup.add(m);
  return m;
}
function buildAbyss() {
  if (ABY.built) return;
  ABY.built = true;
  const G = abyGroup, R = rng(777);
  const addMat = (color, opacity, map = null) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
  const flat = (geo, mat, x, z, y = 0, parent = G) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); parent.add(m); return m; };
  // biển tím phía dưới + quầng sáng
  const seaTex = pixelTex(128, 128, (u, v) => { const n = vnoise(13, 8)(u * 8, v * 8); return [120 + 80 * n, 40 + 30 * n, 200 + 55 * n, 255]; });
  seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping; seaTex.repeat.set(20, 20);
  AFX.sea = flat(new THREE.CircleGeometry(420, 48), new THREE.MeshBasicMaterial({ map: seaTex, color: 0x6a2aaa, transparent: true, opacity: 0.55, blending: ADD, depthWrite: false }), ABY_C.x, ABY_C.z, -55);
  // nền đảo: đá tím + gân Hư Không (giống sân Hư Không)
  const n1 = vnoise(31, 8), n2 = vnoise(71, 32), cr = vnoise(9, 6);
  const tex = pixelTex(256, 256, (u, v) => {
    const l = 0.55 + n1(u * 8, v * 8) * 0.35 + n2(u * 32, v * 32) * 0.15, vein = Math.max(0, 1 - Math.abs(cr(u * 6, v * 6) - 0.5) * 34);
    return [Math.min(255, 44 * l + 140 * vein), Math.min(255, 30 * l + 50 * vein), Math.min(255, 62 * l + 220 * vein), 255];
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a1e3a, roughness: 1, flatShading: true });
  for (const I of AISL) {
    const g = new THREE.Group();
    g.position.set(I.x, 0, I.z);
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(I.r / 6, I.r / 6);
    const top = flat(new THREE.CircleGeometry(I.r, 48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: 0x1a0830, emissiveMap: t, emissiveIntensity: 0.55 }), 0, 0, 0, g);
    top.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.CylinderGeometry(I.r, I.r * 0.35, I.r * 1.1, 28, 3, true), rockMat);
    side.position.y = -I.r * 0.55 - 0.02;
    const pa = side.geometry.attributes.position; // gồ ghề
    for (let k = 0; k < pa.count; k++) if (pa.getY(k) < I.r * 0.5) { const f = 1 + (R() - 0.5) * 0.25; pa.setX(k, pa.getX(k) * f); pa.setZ(k, pa.getZ(k) * f); }
    side.geometry.computeVertexNormals();
    const tip = new THREE.Mesh(new THREE.ConeGeometry(I.r * 0.35, I.r * 0.9, 8), rockMat);
    tip.rotation.x = Math.PI; tip.position.y = -I.r * 1.1 - I.r * 0.45;
    I.rim = flat(new THREE.RingGeometry(I.r - 0.35, I.r, 64), addMat(0x9a3aff, 0.55), 0, 0, 0.05, g);
    g.add(side, tip);
    // pha lê ven đảo (trang trí, ngoài vùng đi)
    for (let k = 0; k < Math.round(I.r * 0.8); k++) {
      const a = R() * Math.PI * 2, m = new THREE.Mesh(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x5a2a9a, emissive: 0x9a3aff, emissiveIntensity: 0.8, flatShading: true }));
      m.position.set(Math.sin(a) * (I.r + 0.4), -0.6, Math.cos(a) * (I.r + 0.4)); m.scale.set(0.4 + R() * 0.4, 1.5 + R() * 2.5, 0.4 + R() * 0.4);
      m.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
      g.add(m);
    }
    const lb = textSprite(I.n.toUpperCase(), '#d8b8ff');
    lb.position.set(0, 7, 0); lb.scale.multiplyScalar(0.3); lb.material.opacity = 0.75;
    if (I.id) g.add(lb);
    G.add(g);
    I.g = g; I.lb = lb;
  }
  // cầu năng lượng: dải sáng + 2 viền
  for (const B of ABR) {
    const [ax, az, vx, vz] = abySeg(B), L0 = Math.hypot(vx, vz), g = new THREE.Group();
    const ra = AISL[B.a].r - 1, rb = AISL[B.b].r - 1, len = Math.max(2, L0 - ra - rb), mid = (ra + len / 2) / L0; // chỉ vẽ đoạn giữa 2 mép đảo
    g.position.set(ax + vx * mid, 0.04, az + vz * mid); g.rotation.y = Math.atan2(vx, vz);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(B.half * 2, len), addMat(0x7ad8ff, 0.3));
    deck.rotation.x = -Math.PI / 2;
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, len), new THREE.MeshBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.9 }));
    const e2 = e1.clone(); e2.material = e1.material;
    e1.position.set(-B.half, 0.1, 0); e2.position.set(B.half, 0.1, 0);
    g.add(deck, e1, e2);
    g.userData = { deck, edge: e1.material };
    G.add(g);
    B.g = g;
  }
  // Đèn Băng: bệ đá + pha lê + vòng sáng (vùng giảm Ăn Mòn)
  for (const L of ALAMP) {
    const g = new THREE.Group();
    g.position.set(L.x, 0, L.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x4a4258, roughness: 0.9, flatShading: true }));
    base.position.y = 0.3;
    const cry = new THREE.Mesh(new THREE.OctahedronGeometry(L.main ? 1.2 : 0.7, 0), new THREE.MeshStandardMaterial({ color: 0xbfefff, emissive: 0x4ab8ff, emissiveIntensity: 1.2, roughness: 0.15, flatShading: true }));
    cry.position.y = L.main ? 2.8 : 2.0; cry.scale.y = 1.6;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0x7ad8ff, blending: ADD, transparent: true, depthWrite: false }));
    halo.scale.setScalar(L.main ? 7 : 4.5); halo.position.y = cry.position.y;
    const ring = flat(new THREE.RingGeometry(L.r - 0.25, L.r, 64), addMat(0x9ae8ff, 0.6), 0, 0, 0.06, g);
    const disc = flat(new THREE.CircleGeometry(L.r, 48), addMat(0x4aa8ff, 0.1), 0, 0, 0.05, g);
    g.add(base, cry, halo);
    G.add(g);
    L.m = { cry, halo, ring, disc };
  }
  // khe nứt (đảo 3) + số thứ tự (chỉ hiện lúc ánh sáng chỉ đường)
  for (const rf of ARIFT) {
    const p = makePortal(new THREE.Vector3(rf.x, 0, rf.z), 0x8a2aff, 0x2affd0, Math.atan2(AISL[3].x - rf.x, AISL[3].z - rf.z));
    for (const c of [...p.g.children]) if (c !== p.disc && c !== p.ring && !c.isSprite) p.g.remove(c);
    p.ring.material.color.setHex(0x1a0a2a); p.ring.material.emissive.setHex(0x8a2aff);
    p.g.scale.setScalar(0.9);
    scene.remove(p.g); G.add(p.g);
    rf.crack = flat(PLANE, addMat(0x9a3aff, 0.6, TEX.crack), rf.x, rf.z, 0.06);
    rf.crack.scale.setScalar(2.6);
    rf.ring = flat(new THREE.RingGeometry(2.3, 2.6, 48), addMat(0xff9af0, 0.5), rf.x, rf.z, 0.07);
    rf.fx = p;
  }
  // Bệ Ấn quanh Ngai + 4 đảo nổi (đá phẳng hơi cao)
  for (const pd of APED) {
    const g = new THREE.Group();
    g.position.set(pd.x, 0, pd.z);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x5a5070, roughness: 0.9, flatShading: true }));
    st.position.y = 0.25;
    const rune = flat(new THREE.CircleGeometry(1.5, 32), addMat(0x9ae8ff, 0.25, TEX.rune), 0, 0, 0.52, g);
    const ring = flat(new THREE.RingGeometry(2.3, 2.6, 48), addMat(0x9ae8ff, 0.3), 0, 0, 0.06, g);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 14, 12, 1, true), addMat(0x9ae8ff, 0));
    beam.position.y = 7;
    g.add(st, beam);
    G.add(g);
    pd.m = { rune, ring, beam };
  }
  for (const f of AFLOAT) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(f.r, f.r * 0.8, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0x4a3a62, emissive: 0x2a1a4a, emissiveIntensity: 0.5, roughness: 0.9, flatShading: true }));
    m.position.set(f.x, 0.3, f.z); m.receiveShadow = true; // cao hơn mặt Thủy Triều Tím
    const rim = flat(new THREE.RingGeometry(f.r - 0.2, f.r, 40), addMat(0x7ad8ff, 0.25), f.x, f.z, 0.62);
    G.add(m);
    f.m = rim;
  }
  // Thủy Triều Tím: mặt nước phủ Ngai (ẩn tới khi dâng)
  AFX.flood = flat(new THREE.CircleGeometry(AISL[4].r, 64), new THREE.MeshBasicMaterial({ map: seaTex.clone(), color: 0xb070ff, transparent: true, opacity: 0, blending: ADD, depthWrite: false }), AISL[4].x, AISL[4].z, 0.12);
  AFX.flood.material.map.repeat.set(3, 3); AFX.flood.material.map.needsUpdate = true; AFX.flood.visible = false;
  buildAbyssDecor(R, rockMat, addMat);
  // bệ hồi sinh + cổng Vua Poro (ẩn tới lúc chạy thoát)
  AFX.pad = flat(new THREE.RingGeometry(4.2, 4.6, 64), addMat(0x59b3ff, 0.7), A_PAD.x, A_PAD.z, 0.06);
  flat(new THREE.CircleGeometry(4.4, 48), addMat(0x2a7aff, 0.12), A_PAD.x, A_PAD.z, 0.05);
  const lb = textSprite('BỆ HỒI SINH', '#8fd0ff');
  lb.position.set(A_PAD.x, 5.5, A_PAD.z); lb.scale.multiplyScalar(0.35); G.add(lb);
  AFX.gate = makePortal(AGATE, 0x4aa8ff, 0xbfefff, Math.PI);
  scene.remove(AFX.gate.g); G.add(AFX.gate.g);
  AFX.gate.g.visible = false; AFX.gate.open = 0;
}

// trang trí Lòng Hư Không (chỉ hình, không va chạm): san hô, nấm phát sáng, cột đổ, vết nứt, thác Hư Không đổ khỏi mép đảo,
// cột cầu, vương miện gai sau Ngai, đá + pha lê quay quanh Ngai, bụi sáng, tháp gai + xương sườn khổng lồ ở xa, Mắt Hư Không trên trời
function buildAbyssDecor(R, rockMat, addMat) {
  const G = abyGroup, MID = new THREE.Vector3(0, 0, (AISL[0].z + AISL[4].z) / 2);
  // chỗ trống: tránh đèn, khe nứt, bệ, đảo nổi, Ngai, bệ hồi sinh, cổng, miệng cầu
  const keep = [...ALAMP.map((L) => [L.x, L.z, L.r + 1.5]), ...ARIFT.map((r) => [r.x, r.z, 4]), ...APED.map((p) => [p.x, p.z, 4.5]), ...AFLOAT.map((f) => [f.x, f.z, f.r + 1.5]),
    [ATHRONE.x, ATHRONE.z, 14], [A_PAD.x, A_PAD.z, 6], [AGATE.x, AGATE.z, 5]];
  const mouths = AISL.map((I) => [I.id - 1, I.id + 1].filter((j) => j >= 0 && j < AISL.length).map((j) => Math.atan2(AISL[j].x - I.x, AISL[j].z - I.z)));
  const nearMouth = (I, a, r) => mouths[I.id].some((b) => Math.abs(angDiff(a, b)) < Math.asin(Math.min(1, 6 / Math.max(6, r))));
  const spot = (I, r0, r1, pad = 1.5) => {
    for (let k = 0; k < 14; k++) {
      const a = R() * Math.PI * 2, r = I.r * (r0 + R() * (r1 - r0)), x = I.x + Math.sin(a) * r, z = I.z + Math.cos(a) * r;
      if (nearMouth(I, a, r) || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + pad)) continue;
      return { x, z, a };
    }
    return null;
  };
  // san hô Hư Không: chùm gai cong + đầu phát sáng hồng
  const stems = [], tips = [], up = new THREE.Vector3(), eu = new THREE.Euler();
  const notThrone = AISL.filter((I) => I.id !== 4); // Ngai = đấu trường Bel'Veth: không đặt vật trang trí đứng trên mặt đảo
  for (const I of notThrone) for (let n = 0; n < Math.round(I.r * 0.55); n++) {
    const s = spot(I, 0.7, 0.94);
    if (!s) continue;
    const big = 0.8 + R() * 1.3;
    for (let b = 0, nb = 3 + Math.floor(R() * 3); b < nb; b++) {
      const rx = (R() - 0.5) * 1.1, ry = R() * 6, rz = (R() - 0.5) * 1.1, sy = (2 + R() * 3.5) * big, w = (0.16 + R() * 0.14) * big;
      stems.push({ x: s.x, z: s.z, y: -0.2, rx, ry, rz, sx: w, sy, sz: w });
      up.set(0, sy, 0).applyEuler(eu.set(rx, ry, rz));
      tips.push({ x: s.x + up.x, y: -0.2 + up.y, z: s.z + up.z, s: (0.2 + R() * 0.2) * big });
    }
  }
  abyInst(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x2a1240, emissive: 0x7a2acc, emissiveIntensity: 0.45, roughness: 0.6, flatShading: true }), stems);
  abyInst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xff8af0 }), tips);
  // nấm / túi trứng phát sáng xanh ngọc
  const pods = [];
  for (const I of notThrone) for (let n = 0; n < Math.round(I.r * 0.4); n++) {
    const s = spot(I, 0.5, 0.95, 1);
    if (!s) continue;
    for (let b = 0, nb = 3 + Math.floor(R() * 4); b < nb; b++) { const k = 0.25 + R() * 0.45; pods.push({ x: s.x + (R() - 0.5) * 1.8, z: s.z + (R() - 0.5) * 1.8, y: k * 0.35, sx: k, sy: k * 0.75, sz: k }); }
  }
  abyInst(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0x0a3a3a, emissive: 0x2affd0, emissiveIntensity: 0.9, roughness: 0.4 }), pods);
  // cột đá cổ đổ nát (Hang Nữ Hoàng, Đảo Khe Nứt, Ngai) + đầu cột
  const pilMat = new THREE.MeshStandardMaterial({ color: 0x3a3050, emissive: 0x1a0a30, emissiveIntensity: 0.4, roughness: 0.9, flatShading: true });
  const cols = [], caps = [], bands = [];
  for (const id of [2, 3]) {
    const I = AISL[id];
    for (let n = 0; n < Math.round(I.r * 0.3); n++) {
      const s = spot(I, 0.8, 0.95, 2);
      if (!s) continue;
      const h = 3 + R() * 10, tilt = R() < 0.35 ? (R() - 0.5) * 0.5 : 0;
      cols.push({ x: s.x, z: s.z, y: h / 2 - 0.3, sx: 1, sy: h, sz: 1, rz: tilt, ry: R() * 6 });
      if (h > 7 && !tilt) { caps.push({ x: s.x, z: s.z, y: h - 0.1, s: 1, ry: R() * 6 }); bands.push({ x: s.x, z: s.z, y: h * 0.6, rx: Math.PI / 2, s: 1.15 }); }
    }
  }
  abyInst(new THREE.CylinderGeometry(0.8, 1, 1, 6), pilMat, cols);
  abyInst(new THREE.CylinderGeometry(1.4, 1.0, 0.7, 6), pilMat, caps);
  abyInst(new THREE.TorusGeometry(1, 0.08, 4, 16), new THREE.MeshBasicMaterial({ color: 0xb070ff }), bands); // vòng rune sáng quanh cột
  // vết nứt Hư Không phát sáng trên mặt đảo
  const cracks = [];
  for (const I of AISL) for (let n = 0; n < Math.round(I.r * 0.32); n++) { const s = spot(I, 0.05, 0.85, 0); if (s) cracks.push({ x: s.x, z: s.z, y: 0.03 + n * 0.0004, rx: -Math.PI / 2, rz: R() * 6, s: 1.5 + R() * 2.5 }); }
  abyInst(PLANE, new THREE.MeshBasicMaterial({ map: TEX.crack, color: 0x9a3aff, transparent: true, opacity: 0.5, blending: ADD, depthWrite: false }), cracks);
  // vòng rune lớn: dưới Ngai + giữa Hang Nữ Hoàng (xoay chậm)
  for (const [x, z, r, c] of [[ATHRONE.x, ATHRONE.z, 13, 0xb050ff], [AISL[2].x, AISL[2].z, 11, 0xff7a3a], [AISL[4].x, AISL[4].z, 26, 0x6a3aff]]) {
    const m = new THREE.Mesh(PLANE, addMat(c, 0.22, TEX.rune));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z); m.scale.setScalar(r);
    G.add(m); AFX.runes.push(m);
  }
  // vương miện gai pha lê sau Ngai: mọc ngoài mép đảo phía sau (không chắn đấu trường)
  const th = [];
  for (let i = 0; i < 40; i++) {
    const a = Math.PI + (i / 39 - 0.5) * 2.2, r = AISL[4].r + 1.5 + (i % 2) * 4 + R() * 3;
    th.push({ x: AISL[4].x + Math.sin(a) * r, z: AISL[4].z + Math.cos(a) * r, y: -3, s: 1.2 + R() * 1.2, sy: (i % 2 ? 14 : 8) + R() * 14, rx: (R() - 0.5) * 0.3, rz: (R() - 0.5) * 0.3 });
  }
  abyInst(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x3a1a5a, emissive: 0xb050ff, emissiveIntensity: 0.9, roughness: 0.3, flatShading: true }), th);
  // thác Hư Không đổ khỏi mép đảo (vệt sáng cuộn xuống, mờ dần)
  const fallTex = (AFX.fallTex = canvasTex(32, 128, (g) => {
    for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.55})`; g.fillRect(Math.random() * 32, Math.random() * 128, 1 + Math.random() * 3, 8 + Math.random() * 30); }
  }));
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; fallTex.repeat.set(1, 3);
  const fgeo = new THREE.PlaneGeometry(1, 1, 1, 6), fc = [];
  for (let k = 0; k < fgeo.attributes.position.count; k++) { const v = fgeo.attributes.position.getY(k) + 0.5; fc.push(v, v, v); }
  fgeo.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  fgeo.translate(0, -0.5, 0); // đỉnh thác ở mép đảo
  const falls = [];
  for (const I of AISL) for (let n = 0, nf = 2 + Math.floor(I.r / 12); n < nf; n++) {
    let a = 0;
    for (let k = 0; k < 10; k++) { a = R() * Math.PI * 2; if (!nearMouth(I, a, I.r)) break; }
    falls.push({ x: I.x + Math.sin(a) * (I.r + 0.3), z: I.z + Math.cos(a) * (I.r + 0.3), y: 0.05, ry: a, sx: 2 + R() * 3, sy: 30 + R() * 30, sz: 1 });
  }
  abyInst(fgeo, new THREE.MeshBasicMaterial({ map: fallTex, color: 0xb88aff, vertexColors: true, transparent: true, blending: ADD, depthWrite: false, side: THREE.DoubleSide }), falls);
  // cột cầu: 2 trụ pha lê ở mỗi đầu cầu
  const posts = [], gems = [];
  for (const B of ABR) for (const [i, j] of [[B.a, B.b], [B.b, B.a]]) {
    const I = AISL[i], J = AISL[j], d = Math.hypot(J.x - I.x, J.z - I.z), ux = (J.x - I.x) / d, uz = (J.z - I.z) / d;
    for (const sd of [-1, 1]) {
      const x = I.x + ux * (I.r - 0.6) + uz * sd * (B.half + 0.7), z = I.z + uz * (I.r - 0.6) - ux * sd * (B.half + 0.7);
      posts.push({ x, z, y: 1.4, sx: 0.35, sy: 2.8, sz: 0.35 });
      gems.push({ x, z, y: 3.4, sx: 0.4, sy: 0.75, sz: 0.4 });
    }
  }
  abyInst(new THREE.CylinderGeometry(0.8, 1, 1, 6), pilMat, posts);
  abyInst(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0x9ae8ff }), gems);
  // đá trôi lơ lửng quanh đảo (nhiều, xa hơn)
  const deb = [];
  for (let i = 0; i < 400 && deb.length < 160; i++) {
    const a = R() * Math.PI * 2, r = 70 + R() * 170, x = MID.x + Math.sin(a) * r, z = MID.z + Math.cos(a) * r * 1.1, y = -40 + R() * 60;
    if (y > -15 && AISL.some((I) => Math.hypot(x - I.x, z - I.z) < I.r + 35)) continue; // không lơ lửng ngang tầm camera cạnh đảo
    deb.push({ x, z, y, s: 1 + R() * 5, ry: R() * 6, rx: R() * 3 });
  }
  abyInst(new THREE.DodecahedronGeometry(1, 0), rockMat, deb);
  // đảo nhỏ trôi xa (không đi được): mặt phẳng + chóp đá + pha lê
  const mini = [], miniTip = [], miniCry = [];
  for (let i = 0; i < 18; i++) {
    const a = R() * Math.PI * 2, r = 110 + R() * 110, x = MID.x + Math.sin(a) * r, z = MID.z + Math.cos(a) * r * 1.1, y = -20 + R() * 40, s = 4 + R() * 8;
    mini.push({ x, z, y, sx: s, sy: s * 0.5, sz: s });
    miniTip.push({ x, z, y: y - s * 0.6, rx: Math.PI, sx: s * 0.8, sy: s * 1.6, sz: s * 0.8 });
    for (let k = 0; k < 3; k++) miniCry.push({ x: x + (R() - 0.5) * s, z: z + (R() - 0.5) * s, y: y + s * 0.2, sx: 0.5 + R() * 0.6, sy: 2 + R() * 4, sz: 0.5 + R() * 0.6, rz: (R() - 0.5) * 0.4 });
  }
  abyInst(new THREE.CylinderGeometry(1, 0.8, 1, 9), rockMat, mini);
  abyInst(new THREE.ConeGeometry(1, 1, 7), rockMat, miniTip);
  abyInst(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x5a2a9a, emissive: 0x9a3aff, emissiveIntensity: 0.8, flatShading: true }), miniCry);
  // vành đá + pha lê quay chậm quanh Ngai
  const orbit = (AFX.orbit = new THREE.Group());
  orbit.position.set(AISL[4].x, 0, AISL[4].z);
  const orb = [], orbCry = [], o3 = new THREE.Object3D();
  for (let i = 0; i < 46; i++) { const a = (i / 46) * Math.PI * 2 + R() * 0.1, r = 90 + R() * 14; orb.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, y: 22 + R() * 22, s: 1 + R() * 3.5, ry: R() * 6, rx: R() * 3 }); }
  for (let i = 0; i < 16; i++) { const a = R() * Math.PI * 2, r = 88 + R() * 18; orbCry.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, y: 24 + R() * 20, sx: 0.8, sy: 2.6 + R() * 2, sz: 0.8, rz: R() * 6 }); }
  for (const [geo, mat, L] of [[new THREE.DodecahedronGeometry(1, 0), rockMat, orb], [new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xd070ff }), orbCry]]) {
    const m = new THREE.InstancedMesh(geo, mat, L.length);
    L.forEach((o, i) => { o3.position.set(o.x, o.y, o.z); o3.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); o3.scale.set(o.sx ?? o.s, o.sy ?? o.s, o.sz ?? o.s); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); });
    m.computeBoundingSphere();
    orbit.add(m);
  }
  G.add(orbit);
  // tháp gai khổng lồ ở xa (hình bóng trong sương) + xương sườn của 1 sinh vật Hư Không khổng lồ sau Ngai
  const spires = [];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + R() * 0.12, r = 175 + R() * 70;
    spires.push({ x: MID.x + Math.sin(a) * r, z: MID.z + Math.cos(a) * r * 1.15, y: -90, sx: 6 + R() * 10, sy: 70 + R() * 120, sz: 6 + R() * 10, rx: (R() - 0.5) * 0.25, rz: (R() - 0.5) * 0.25 });
  }
  abyInst(VSPIKE_GEO, new THREE.MeshStandardMaterial({ color: 0x1a0c2a, emissive: 0x5a1a9a, emissiveIntensity: 0.35, roughness: 0.8, flatShading: true }), spires);
  const ribs = [];
  for (let i = 0; i < 9; i++) ribs.push({ x: MID.x + (i - 4) * 26, z: AISL[4].z - 95 - Math.abs(i - 4) * 6, y: -35, s: 62 - Math.abs(i - 4) * 5, ry: (i - 4) * 0.06, rz: 0 });
  for (let i = 0; i < 8; i++) for (const sd of [-1, 1]) ribs.push({ x: MID.x + sd * (150 + R() * 20), z: MID.z - 80 + i * 26, y: -40, s: 50 + R() * 15, ry: Math.PI / 2 + sd * 0.15 });
  abyInst(new THREE.TorusGeometry(1, 0.05, 5, 28, Math.PI), new THREE.MeshStandardMaterial({ color: 0x2a1e34, emissive: 0x8a3aff, emissiveIntensity: 0.25, roughness: 0.7, flatShading: true }), ribs);
  // bụi sáng trôi (Points, 1 lần vẽ)
  const N = 900, mp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 190; mp[i * 3] = Math.sin(a) * r; mp[i * 3 + 1] = -25 + R() * 60; mp[i * 3 + 2] = Math.cos(a) * r * 1.2; }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  AFX.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: TEX.glow, color: 0xc89aff, size: 0.9, transparent: true, opacity: 0.85, blending: ADD, depthWrite: false }));
  AFX.motes.position.copy(MID);
  G.add(AFX.motes);
  // Mắt Hư Không + tinh vân trên trời (bám theo camera, không sương)
  const eye = (AFX.eye = new THREE.Group()), spr = (c, s, x = 0, y = 0, o = {}) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: o.map ?? TEX.glow, color: c, blending: o.normal ? THREE.NormalBlending : ADD, transparent: true, depthWrite: false, fog: false, opacity: o.op ?? 1 }));
    m.scale.set(s, o.sy ?? s, 1); m.position.set(x, y, 0); m.renderOrder = -5;
    eye.add(m);
    return m;
  };
  for (const [c, s, x, y] of [[0x5a1a9a, 260, -120, 30], [0x2a3aaa, 200, 140, 60], [0x8a2a8a, 220, 40, -40], [0x3a0a6a, 300, -20, 80]]) spr(c, s, x, y, { op: 0.35 });
  spr(0xb050ff, 150);
  eye.userData.ring = spr(0xd8a0ff, 95, 0, 0, { map: TEX.ring, op: 0.9 });
  eye.userData.iris = spr(0xff70e0, 58);
  eye.userData.pupil = spr(0x05000a, 10, 0, 0, { normal: true, sy: 40 });
  G.add(eye);
}

// ---------- Kai'Sa: đồng minh trận cuối (chủ phòng điều khiển, máy khác nội suy) ----------
const KAI = {
  on: false, root: null, model: null, mixer: null, clips: {}, act: null, actName: '', busyT: 0, h: 2.9,
  pos: new THREE.Vector3(), yaw: 0, tx: 0, tz: 0, tyaw: 0, moving: false, atkT: 1.5, skT: { q: 4, w: 7, r: 6 }, label: null, ped: -1, voT: 0, bound: false, binds: null,
};
function buildKai() {
  if (KAI.root || !KAI_SRC.g) return;
  const g = KAI_SRC.g, root = new THREE.Group(), model = SkeletonUtils.clone(g.scene);
  const clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
  const mx = new THREE.AnimationMixer(model);
  mx.clipAction(clips.Idle1_Base).play(); mx.update(0.01);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  model.scale.setScalar(KAI.h / Math.max(0.05, box.max.y - Math.min(0, box.min.y)));
  mx.stopAllAction();
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  root.add(model);
  const blob = new THREE.Mesh(PLANE, BLOB_MAT);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.scale.setScalar(0.9); blob.renderOrder = 1;
  root.add(blob);
  root.visible = false;
  scene.add(root);
  const label = textSprite("KAI'SA", '#e8a0ff');
  label.scale.multiplyScalar(0.32); label.visible = false;
  scene.add(label);
  Object.assign(KAI, { root, model, mixer: new THREE.AnimationMixer(model), clips, label });
  kaiPlay('Idle1_Base');
}
function kaiPlay(name, { loop = true, T = 0, fade = 0.15, speed = 0 } = {}) {
  const clip = KAI.clips[name];
  if (!clip || !KAI.mixer) return;
  if (KAI.actName === name && loop) return;
  const a = KAI.mixer.clipAction(clip);
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop;
  a.timeScale = speed || (T ? clip.duration / T : 1);
  a.play();
  if (KAI.act && KAI.act !== a) a.crossFadeFrom(KAI.act, fade, false);
  KAI.act = a; KAI.actName = name;
  if (!loop) KAI.busyT = T || clip.duration / a.timeScale;
}
const kaiChest = () => KAI.pos.clone().setY(1.6);
// Tim Hư Không: xúc tu Hư Không trồi lên trói Kai'Sa (mọi máy, gọi từ VM.heart) — không đi, không bắn tới khi thả
function kaiBind(on) {
  if (!KAI.root) return;
  if (!on) {
    if (!KAI.bound) return;
    KAI.bound = false;
    if (KAI.binds) {
      scene.remove(KAI.binds);
      KAI.binds.traverse((o) => { o.geometry?.dispose(); });
      KAI.binds = null;
    }
    boom(kaiChest(), 2.2, 0xd070ff);
    emit(kaiChest(), { n: 20, color: 0x9a3aff, color2: 0xffffff, speed: 7, up: 3, life: [0.3, 0.6], size: 0.45 });
    KAI.busyT = 0;
    return;
  }
  if (KAI.bound) return;
  KAI.bound = true;
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x2a0a3a, emissive: 0x9a3aff, emissiveIntensity: 0.7, roughness: 0.5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, r0 = 1.8 + (i % 2) * 0.4, tw = i % 2 ? 1 : -1;
    const pts = [[r0, -0.3, 0], [1.3, 0.7, 0.5], [0.55, 1.4, 1.3], [0.5, 2.0, 2.2], [0.75, 2.6, 3.0]].map(([r, y, da]) => new THREE.Vector3(Math.cos(a + tw * da) * r, y, Math.sin(a + tw * da) * r));
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.14 - (i % 3) * 0.02, 6), mat);
    t.userData.ph = Math.random() * 6;
    g.add(t);
  }
  g.position.copy(KAI.pos);
  g.scale.set(1, 0.01, 1);
  scene.add(g);
  KAI.binds = g;
  KAI.bindT = 0;
  decal(KAI.pos, 3.2, TEX.crack, 0x9a3aff, 30, { add: true, opacity: 0.9 });
  emit(KAI.pos.clone().setY(0.3), { type: 'smoke', n: 10, color: 0x4a1a6a, speed: 3, flat: true, up: 1, life: [0.5, 1], size: 1, sizeEnd: 2.4, alpha: 0.5 });
  sfx('dRumble', { pos: KAI.pos.clone(), vol: 0.7 });
  kaiPlay('Channel', { speed: 0.5 });
  kaiSay('Xúc tu Hư Không…! Tự phá Lõi đi!');
  kaiVo('kaiVoid');
}
function kaiSay(text) { dmgNumber(KAI.pos.clone().setY(KAI.h + 1.2), text, '#e8a0ff', 18); }
function kaiVo(key, chance = 1) {
  if (Math.random() > chance || AC.currentTime < KAI.voT) return;
  const s = sfx(key, { vol: Math.max(0.45, 1.1 - horizDist(P.pos, KAI.pos) / 60), minGap: 0 });
  if (s) KAI.voT = AC.currentTime + s.buffer.duration + 2;
}
function kaiShow(at, yaw = Math.PI) {
  buildKai();
  if (!KAI.root) return;
  KAI.on = true;
  KAI.pos.copy(at).setY(0); KAI.tx = at.x; KAI.tz = at.z; KAI.yaw = KAI.tyaw = yaw;
  KAI.root.visible = KAI.label.visible = true;
  pillar(KAI.pos, 0xd070ff, 14, 1.6, 1.2);
  boom(KAI.pos.clone().setY(1.2), 2.6, 0xd070ff);
  sfx('dPortal', { pos: KAI.pos.clone(), vol: 0.8 });
  kaiPlay('Spawn', { loop: false, T: 2.4 });
  after(0.8, () => kaiVo('kaiMoveVoid'));
}
// đạn tím bay vòng cung tới quái (hình ảnh); onHit chạy khi tới
function kaiMissile(e, T, col, onHit) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: col, blending: ADD, transparent: true, depthWrite: false }));
  sp.scale.setScalar(1.1);
  const from = kaiChest().add(new THREE.Vector3(0, 0.6, 0)), side = new THREE.Vector3((Math.random() - 0.5) * 6, 2 + Math.random() * 3, (Math.random() - 0.5) * 6);
  const last = chest(e);
  sp.position.copy(from);
  scene.add(sp);
  const D = dobj({ upd: () => {
    const k = Math.min(1, D.t / T);
    if (!e.dying) last.copy(chest(e));
    sp.position.lerpVectors(from, last, k).addScaledVector(side, 4 * k * (1 - k));
    if (Math.random() < 0.6) emit(sp.position, { n: 1, color: col, color2: 0xffffff, speed: 0.5, life: [0.15, 0.3], size: 0.35, sizeEnd: 0.05 });
    if (k < 1) return true;
    flash(last, col, 0.6);
    onHit?.();
    return false;
  }, end: () => { scene.remove(sp); sp.material.dispose(); } });
}
// sát thương của Kai'Sa (chỉ chủ phòng; quái chết = mọi người cùng nhận thưởng)
const kaiDmg = (e) => (e.def.vb ? 260 : ETYPES.wolf.hp * DIFF.hp(aLv()) * 0.35);
function kaiHit(e, dmg) {
  if (!baseAuth() || e.dying) return;
  const bm = bossTakeMult(e);
  if (!bm) return;
  dmg *= bm;
  e.hp -= dmg;
  e.flashT = 1;
  dmgNumber(e.pos.clone().setY(e.pos.y + e.def.h + 0.8), Math.round(dmg) + '', '#e8a0ff', 15);
  if (e.hp <= 0) killEnemy(e, false);
}
const enemyBy = (nid) => { const e = ENID.map.get(nid); return e && !e.dying ? e : null; };
// kỹ năng Kai'Sa: chạy ở mọi máy (o do chủ phòng chọn)
const KSK = {
  atk(o) {
    const e = enemyBy(o.tg);
    if (!e) return;
    KAI.tyaw = Math.atan2(e.pos.x - KAI.pos.x, e.pos.z - KAI.pos.z);
    kaiPlay(pick(['Attack1_0', 'Attack2_0', 'Attack3_0']), { loop: false, speed: 1.3 });
    KAI.busyT = 0.45;
    after(0.2, () => {
      sfx('vZap', { pos: KAI.pos.clone(), vol: 0.3, minGap: 0.08 });
      kaiMissile(e, 0.28, 0xd070ff, () => kaiHit(e, kaiDmg(e)));
    });
    kaiVo(Math.random() < 0.5 ? 'kaiVo' : 'kaiVoid', 0.06);
  },
  // Q: Mưa Icathia — loạt đạn tự tìm quái quanh mình
  q(o) {
    kaiPlay('Kaisa_Spell1.anm', { loop: false, T: 0.7 });
    sfx('vWhoosh', { pos: KAI.pos.clone(), vol: 0.7 });
    kaiVo('kaiQ', 0.6);
    kaiSay('Mưa Icathia!');
    const L = o.tg.map(enemyBy).filter(Boolean);
    if (!L.length) return;
    for (let k = 0; k < 10; k++) after(0.1 + k * 0.04, () => { const e = L[k % L.length]; if (!e.dying) kaiMissile(e, 0.45 + Math.random() * 0.2, 0xff70e0, () => kaiHit(e, kaiDmg(e) * 0.5)); });
  },
  // W: Tia Hư Không — bắn thẳng rất xa, đánh dấu mục tiêu: nhận thêm 35% sát thương 4s
  w(o) {
    const e = enemyBy(o.tg);
    KAI.tyaw = o.yw;
    kaiPlay('Spell2_0', { loop: false, T: 0.6 });
    kaiSay('Tia Hư Không!');
    kaiVo('kaiW', 0.7);
    after(0.25, () => {
      const from = kaiChest(), dir = dirOf(o.yw), to = e && !e.dying ? chest(e) : from.clone().addScaledVector(dir, 40);
      ribbon([from, to], 0.7, 0xff70e0, 0.45);
      zap(from, to, 0xd070ff, { width: 0.4 });
      flash(to, 0xff70e0, 1.2);
      sfx('vZap', { pos: to.clone(), vol: 0.8 });
      kaiVo('kaiWHit', 0.5);
      if (!e || e.dying) return;
      e.vulnT = Math.max(e.vulnT || 0, 4);
      dmgNumber(e.pos.clone().setY(e.def.h + 1.6), 'BỊ ĐÁNH DẤU +35%', '#ff9af0', 18);
      kaiHit(e, kaiDmg(e) * 2.5);
    });
  },
  // R: Bản Năng Sát Thủ — lao tới cạnh đồng đội sắp gục, tạo khiên cho người đó
  r(o) {
    const to = new THREE.Vector3(o.to[0], 0, o.to[1]);
    boom(kaiChest(), 1.8, 0xd070ff);
    KAI.pos.copy(to); KAI.tx = to.x; KAI.tz = to.z;
    pillar(to, 0xd070ff, 10, 1.2, 0.8);
    kaiPlay('Spell4_Out', { loop: false, T: 1.2 });
    kaiSay('Bản Năng Sát Thủ!');
    kaiVo('kaiR');
    sfx('dShield', { pos: to.clone(), vol: 0.8 });
    if (CHAMP && isMe(o.p) && P.state !== 'dead') { addShield(CFG.player.hp * 0.35, 5); toast("Kai'Sa che chắn cho bạn!", '#e8a0ff'); }
  },
  // giải xong cơ chế Nuốt Ánh Sáng: loạt Mưa Icathia khổng lồ lên Bel'Veth
  bar(o) {
    const e = enemyBy(o.tg);
    kaiPlay('Kaisa_Spell1.anm', { loop: false, T: 0.8 });
    kaiSay('Giờ thì chết đi!');
    kaiVo('kaiR');
    if (!e) return;
    for (let k = 0; k < 24; k++) after(0.05 * k, () => { if (!e.dying) kaiMissile(e, 0.5 + Math.random() * 0.3, k % 2 ? 0xff70e0 : 0xd070ff, () => kaiHit(e, e.maxHp * 0.0025)); });
  },
  // phá xong 4 Lõi Hư Không: Bản Năng Sát Thủ lao tới Bel'Veth + loạt đạn kết liễu (chủ phòng gọi killEnemy sau 2.2s)
  fin(o) {
    const e = enemyBy(o.tg);
    if (!e) return;
    const away = new THREE.Vector3(KAI.pos.x - e.pos.x, 0, KAI.pos.z - e.pos.z);
    if (away.lengthSq() < 0.01) away.set(0, 0, 1);
    const to = e.pos.clone().setY(0).addScaledVector(away.normalize(), e.def.r + 4);
    boom(kaiChest(), 1.8, 0xd070ff);
    KAI.pos.copy(to); KAI.tx = to.x; KAI.tz = to.z;
    KAI.tyaw = Math.atan2(e.pos.x - to.x, e.pos.z - to.z);
    KAI.busyT = 2.6;
    pillar(to, 0xd070ff, 12, 1.4, 1);
    kaiPlay('Spell4_Out', { loop: false, T: 1.2 });
    kaiSay("Kết thúc rồi, Bel'Veth!");
    kaiVo('kaiR');
    after(0.7, () => { for (let k = 0; k < 30; k++) after(0.04 * k, () => { if (!e.dying) kaiMissile(e, 0.35 + Math.random() * 0.25, k % 2 ? 0xff70e0 : 0xd070ff); }); });
    after(2.0, () => { if (e.dying) return; pillar(e.pos, 0xff70e0, 34, e.def.r * 1.4, 1.6); boom(vChest(e), 8, 0xff70e0); shake(0.8); });
  },
};
function kaiCast(s, o) {
  KSK[s](o);
  if (NET.on && isHost()) netEv({ ...o, k: 'vak', s });
}
// chủ phòng: AI Kai'Sa — đi theo tướng gần nhất, bắn quái / ưu tiên boss, cứu người sắp gục, đứng Bệ Ấn khi Bel'Veth nuốt ánh sáng
function kaiThink(dt) {
  if (!KAI.on || !KAI.root) return;
  for (const k in KAI.skT) KAI.skT[k] -= dt;
  KAI.atkT -= dt;
  if (KAI.bound) { KAI.moving = false; return; } // xúc tu Hư Không trói (Tim Hư Không)
  const TG = targetList().filter((t) => t.live && inAbyss(t.pos));
  const live = enemies.filter((e) => !e.dying && inAbyss(e.pos));
  const boss = live.find((e) => e.def.vb);
  // chỗ muốn đứng
  let want = null;
  if (ABY.devour) {
    // giữ bệ đang đứng tới khi xong; chọn bệ chưa xong, ít người đứng nhất
    let bj = KAI.ped >= 0 && ABY.ped[KAI.ped] < PED_T ? KAI.ped : -1;
    if (bj < 0) {
      const busy = (j) => targetList().some((t) => t.live && horizDist(t.pos, APED[j]) < 3);
      for (let j = 0; j < 3; j++) if (ABY.ped[j] < PED_T && (bj < 0 || (busy(bj) && !busy(j)) || (busy(bj) === busy(j) && ABY.ped[j] < ABY.ped[bj]))) bj = j;
    }
    if (bj < 0) bj = 0;
    KAI.ped = bj;
    want = new THREE.Vector3(APED[bj].x, 0, APED[bj].z);
  } else {
    KAI.ped = -1;
    const anc = nearestTarget(TG, KAI.pos);
    if (anc.ok) {
      const away = boss ? new THREE.Vector3(anc.pos.x - boss.pos.x, 0, anc.pos.z - boss.pos.z) : new THREE.Vector3(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
      if (away.lengthSq() < 0.01) away.set(0, 0, 1);
      away.normalize();
      want = anc.pos.clone().setY(0).addScaledVector(away, boss ? 4 : 3).addScaledVector(new THREE.Vector3(away.z, 0, -away.x), 4.5);
      const kd = 6 + boss?.def.r * 2; // giữ ngoài tầm cận chiến của boss (Bel'Veth to gấp đôi)
      if (boss && horizDist(want, boss.pos) < kd) want = boss.pos.clone().setY(0).addScaledVector(new THREE.Vector3(want.x - boss.pos.x, 0, want.z - boss.pos.z).normalize(), kd);
    }
  }
  KAI.moving = false;
  if (want && KAI.busyT <= 0) {
    const dx = want.x - KAI.pos.x, dz = want.z - KAI.pos.z, d = Math.hypot(dx, dz);
    if (d > 45) { KAI.pos.copy(want); boom(KAI.pos.clone().setY(1.2), 1.6, 0xd070ff); } // tụt lại quá xa: dịch chuyển
    else if (d > 1.2) {
      const spd = Math.min(d, (ABY.ph === 'escape' ? 8.5 : 7) * dt);
      KAI.pos.x += (dx / d) * spd; KAI.pos.z += (dz / d) * spd;
      KAI.tyaw = Math.atan2(dx, dz);
      KAI.moving = true;
    }
    pushOut(KAI.pos, 0.5);
  }
  if (KAI.busyT > 0 || ABY.ph === 'throne' || ABY.ph === 'flee') return;
  if (ABY.devour && KAI.ped >= 0 && horizDist(KAI.pos, APED[KAI.ped]) < 2.4) ABY.ped[KAI.ped] += dt * 0.6; // cùng kích Bệ Ấn (chậm hơn tướng)
  // R: cứu đồng đội dưới 35% máu
  if (KAI.skT.r <= 0) {
    const low = [{ id: NET.on ? NET.id : null, pos: P.pos, hp: P.state === 'dead' ? 0 : P.hp / CFG.player.hp }];
    if (NET.on) for (const av of NET.remotes.values()) if (av.st && !av.st.d && av.obj.visible) low.push({ id: av.id, pos: av.obj.position, hp: av.st.hp / (av.st.mh || 1) });
    const t = low.find((x) => x.hp > 0 && x.hp < 0.35 && inAbyss(x.pos));
    if (t) {
      KAI.skT.r = 28;
      const to = t.pos.clone().setY(0).add(new THREE.Vector3(1.5, 0, 1.5));
      pushOut(to, 0.5);
      return kaiCast('r', { p: t.id, to: rnd2(to) });
    }
  }
  if (!live.length) return;
  const near = live.filter((e) => horizDist(e.pos, KAI.pos) < 22).sort((a, b) => horizDist(a.pos, KAI.pos) - horizDist(b.pos, KAI.pos));
  if (KAI.skT.w <= 0 && boss && horizDist(boss.pos, KAI.pos) < 36 && bossTakeMult(boss)) {
    KAI.skT.w = 13;
    return kaiCast('w', { tg: boss.nid, yw: r2(Math.atan2(boss.pos.x - KAI.pos.x, boss.pos.z - KAI.pos.z)) });
  }
  if (KAI.skT.q <= 0 && near.length) { KAI.skT.q = 9; return kaiCast('q', { tg: near.slice(0, 5).map((e) => e.nid) }); }
  if (KAI.atkT <= 0) {
    const tg = boss && horizDist(boss.pos, KAI.pos) < 26 && bossTakeMult(boss) ? boss : near[0];
    if (tg) { KAI.atkT = 0.95; kaiCast('atk', { tg: tg.nid }); }
  }
}
// mỗi frame (mọi máy): vị trí, anim, nhãn
function updateKai(dt) {
  if (!KAI.root || !KAI.on) return;
  KAI.busyT -= dt;
  if (!baseAuth()) {
    const k = 1 - Math.exp(-8 * dt), ox = KAI.pos.x, oz = KAI.pos.z;
    if (Math.hypot(KAI.tx - ox, KAI.tz - oz) > 12) KAI.pos.set(KAI.tx, 0, KAI.tz);
    else { KAI.pos.x += (KAI.tx - ox) * k; KAI.pos.z += (KAI.tz - oz) * k; }
    KAI.moving = Math.hypot(KAI.pos.x - ox, KAI.pos.z - oz) / Math.max(dt, 1e-4) > 0.6;
  }
  KAI.yaw = lerpAngle(KAI.yaw, KAI.tyaw, 1 - Math.exp(-10 * dt));
  KAI.root.position.copy(KAI.pos);
  KAI.root.rotation.y = KAI.yaw;
  if (KAI.bound) { // bị trói: đứng giãy, xúc tu quấn quanh
    KAI.moving = false;
    kaiPlay('Channel', { speed: 0.5 });
    const g = KAI.binds;
    if (g) {
      KAI.bindT += dt;
      g.position.set(KAI.pos.x, 0, KAI.pos.z);
      g.scale.y = Math.min(1, KAI.bindT / 0.5);
      for (const t of g.children) t.rotation.y = 0.12 * Math.sin(gameTime * 3 + t.userData.ph);
      if (Math.random() < dt * 8) emit(KAI.pos.clone().setY(0.4 + Math.random() * 2.2), { n: 1, color: 0x9a3aff, color2: 0xff70e0, speed: 0.8, up: 1, life: [0.3, 0.6], size: 0.3 });
    }
  } else if (KAI.busyT <= 0) kaiPlay(KAI.moving ? 'Run_Base' : 'Idle1_Base', { fade: 0.2 });
  KAI.mixer.update(dt);
  KAI.label.position.set(KAI.pos.x, KAI.h + 0.7, KAI.pos.z);
  KAI.label.visible = !VC.on;
  if (Math.random() < dt * 3) emit(KAI.pos.clone().setY(0.3 + Math.random() * 2), { n: 1, color: 0xd070ff, speed: 0.6, up: 1, life: [0.4, 0.8], size: 0.25 });
}

// ---------- Bel'Veth + Rek'Sai Nữ Hoàng: kỹ năng (chạy ở mọi máy, tham số do chủ phòng chọn trong VPLAN) ----------
const inIsle = (p, id, m = 0) => horizDist(p, AISL[id]) < AISL[id].r - m;
function clampIsle(p, id, m = 2) {
  const I = AISL[id], dx = p.x - I.x, dz = p.z - I.z, d = Math.hypot(dx, dz), R = I.r - m;
  if (d > R) { p.x = I.x + (dx / d) * R; p.z = I.z + (dz / d) * R; }
  return p;
}
function abyCorAdd(v) { if (ABY.on && CHAMP && P.state !== 'dead' && inAbyss(P.pos)) ABY.cor = THREE.MathUtils.clamp(ABY.cor + v, 0, 100); }
// độ dài tia từ p theo dir (đã chuẩn hoá) tới mép đảo id, cách mép m
function rayIsle(p, dir, id, m = 2) {
  const I = AISL[id], R = I.r - m, ox = p.x - I.x, oz = p.z - I.z, b = ox * dir.x + oz * dir.z, D = b * b - (ox * ox + oz * oz - R * R);
  return D > 0 ? Math.max(0, -b + Math.sqrt(D)) : 0;
}
// điểm ngẫu nhiên trên đảo id (cách mép m)
function randIsle(id, m = 3) { const I = AISL[id], a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (I.r - m); return new THREE.Vector3(I.x + Math.sin(a) * r, 0, I.z + Math.cos(a) * r); }
// gai Hư Không trồi lên: cả dải gai = 1 InstancedMesh (1 lần vẽ). pts = [[x, z, cỡ]], hiện sau delay, giữ T giây rồi thụt xuống
function spikeBand(pts, col, { delay = 0, T = 1.2, h = 3 } = {}) {
  if (!pts.length) return;
  const mat = new THREE.MeshStandardMaterial({ color: 0x3a1a5a, emissive: col, emissiveIntensity: 0.8, roughness: 0.4, flatShading: true });
  const m = new THREE.InstancedMesh(VSPIKE_GEO, mat, pts.length), o3 = new THREE.Object3D();
  pts.forEach(([x, z, s = 1], i) => {
    o3.position.set(x, 0, z);
    o3.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5);
    o3.scale.set(0.45 * s, h * s * (0.7 + Math.random() * 0.6), 0.45 * s);
    o3.updateMatrix(); m.setMatrixAt(i, o3.matrix);
  });
  m.computeBoundingSphere();
  m.scale.y = 0.01; m.visible = false;
  scene.add(m);
  const D = dobj({ upd: () => {
    const t = D.t - delay;
    if (t < 0) return true;
    m.visible = true;
    m.scale.y = Math.max(0.01, t < 0.1 ? t / 0.1 : t > T ? 1 - (t - T) / 0.35 : 1);
    return t < T + 0.35;
  }, end: () => { scene.remove(m); mat.dispose(); m.dispose(); } });
}
// cung tròn đơn vị trong mặt phẳng xz (góc theo yaw: x = sin, z = cos): wall = bức tường cao 1, không thì dải mỏng sát đất
function yawArcGeo(y0, L, seg = 72, wall = false) {
  const pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = y0 + (L * i) / seg, s = Math.sin(a), c = Math.cos(a);
    if (wall) pos.push(s, 0, c, s, 1, c); else pos.push(s * 0.965, 0, c * 0.965, s, 0, c);
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
Object.assign(VSK, {
  // Rek'Sai — Đào Ngầm: chui xuống đất, trồi lên dưới chân mục tiêu, hất tung
  rqDig(e, o) {
    const p = new THREE.Vector3(o.to[0], 0, o.to[1]), R = 4.2 * RQ_K, col = 0xff7a3a, T = 1.6, from = e.pos.clone();
    e.busyT = T + 0.7; cancelCast(e); e.vImmT = T;
    playE(e, 'RekSai_spell2.anm', { loop: false, fade: 0.08, restart: true });
    emit(e.pos.clone().setY(0.4), { type: 'smoke', n: 10, color: 0x6a4a3a, speed: 3, flat: true, up: 1, life: [0.5, 1], size: 1, sizeEnd: 2.5, alpha: 0.5 });
    sfx('dRumble', { pos: e.pos.clone(), vol: 0.8 });
    warnAt(teleCircle(p, R, col), T);
    const D = dobj({ upd: () => {
      const k = Math.min(1, D.t / T);
      e.model.position.y = -e.def.h * Math.min(1, D.t / 0.3);
      if (!e.ghost) e.pos.lerpVectors(from, p, THREE.MathUtils.smootherstep(k, 0, 1));
      if (Math.random() < 0.7) emit(e.pos.clone().setY(0.2), { type: 'smoke', n: 1, color: 0x7a5a40, speed: 1.5, flat: true, up: 1, life: [0.4, 0.7], size: 0.8, sizeEnd: 1.8, alpha: 0.5 });
      if (k < 1 && !e.dying) return true;
      if (e.dying) return false;
      e.model.position.y = 0;
      playE(e, 'Spell2_Knockup', { loop: false, fade: 0.05, restart: true });
      groundSlam(p.clone().setY(0.3), R * 0.9, col);
      shockwave(p, R * 1.3, col, 0.5);
      emit(p.clone().setY(0.5), { type: 'star', n: 20, color: col, color2: 0xffd080, speed: 8, up: 10, grav: 16, life: [0.4, 0.8], size: 0.45 });
      sfx('boom', { pos: p.clone(), vol: 0.8 });
      if (horizDist(P.pos, p) < 25) shake(0.35);
      if (hitMe(p, R)) hurtPlayer(Dm(e, 1.3), { knock: true });
      return false;
    }, end: () => { e.model.position.y = 0; } });
  },
  // Rek'Sai — Tiếng Thét Hư Không: hình quạt, tăng mạnh Ăn Mòn
  rqShriek(e, o) {
    const range = 12 * RQ_K, half = 0.7, col = 0xff9a5a;
    e.root.rotation.y = o.yw;
    startCast(e, 'Spell1', 1.2, { speed: 2.0 / 1.6, rec: 0.3, tele: teleCone(e.pos, o.yw, range, half, col), teleT: 0.8, hits: [[0.8, () => {
      emit(vChest(e), { n: 44, dir: dirOf(o.yw), cone: half, color: col, color2: 0xb050ff, speed: 20 * RQ_K, life: [0.3, 0.6], size: 0.7, sizeEnd: 2.4, drag: 1 });
      sfx('vRoar', { pos: e.pos.clone(), vol: 1 });
      if (playerHittable() && P.state !== 'air' && inCone(P.pos, e.pos, o.yw, range, half)) { hurtPlayer(Dm(e, 0.8)); abyCorAdd(15); toast('+15 Ăn Mòn', '#d080ff'); }
    }]] });
  },
  // Rek'Sai — Gọi Bầy: bọ Hư Không trồi lên quanh mình
  rqBrood(e) {
    startCast(e, 'Spell3', 1.2, { rec: 0.2, hits: [[0.6, () => {
      shockwave(e.pos, 7 * RQ_K, 0xff7a3a, 0.5);
      sfx('growl', { pos: e.pos.clone(), vol: 0.9 });
      if (e.ghost) return;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 4));
        clampIsle(p, 2);
        makeEnemy(i < 3 ? 'v_grub' : 'v_mite', p, aLv()).owner = e;
      }
    }]] });
  },
  // Bel'Veth — Hư Không Trỗi Dậy: lướt xuyên cả Ngai 2 lần (pha 2: 3, pha 3: 4), mỗi đường lướt có cảnh báo, trúng khi nó lướt qua
  bq(e, o) {
    const col = 0xc060ff, W = 1.8 * BEL_K, GAP = 1.15;
    e.busyT = 0.9 + o.to.length * GAP; cancelCast(e);
    let from = e.pos.clone().setY(0);
    o.to.forEach(([x, z], i) => {
      const to = new THREE.Vector3(x, 0, z), f = from.clone(), dir = to.clone().sub(f), len = Math.max(0.5, dir.length());
      dir.normalize();
      const T0 = 0.1 + i * GAP, DT = Math.min(0.45, 0.12 + len / 260), yaw = Math.atan2(dir.x, dir.z);
      after(T0, () => {
        if (e.dying) return;
        warnAt(teleLine(f, dir, len, W, col), 0.65);
        e.root.rotation.y = yaw;
        playE(e, e.def.p3 ? 'Spell1_ult_in.anm' : 'Spell1_In', { loop: false, fade: 0.05, restart: true, speed: 0.45 });
      });
      after(T0 + 0.65, () => {
        if (e.dying) return;
        e.root.rotation.y = yaw;
        playE(e, e.def.p3 ? 'Run_Ult.anm' : 'Run_Combat.anm', { fade: 0.05, speed: 2.5 });
        sfx('belSQ', { pos: f.clone(), vol: 0.9, minGap: 0.1 });
        ribbon([f.clone().setY(1.3 * BEL_K), to.clone().setY(1.3 * BEL_K)], 1.6 * BEL_K, col, 0.55);
        shockwave(f, 2.5 * BEL_K, col, 0.3);
        let hit = false;
        const cur = new THREE.Vector3();
        const D = dobj({ upd: () => {
          const k = Math.min(1, D.t / DT), s = THREE.MathUtils.smoothstep(k, 0, 1);
          cur.lerpVectors(f, to, s);
          if (!e.ghost && !e.dying) e.pos.copy(cur);
          emit(cur.clone().setY(0.8 + Math.random() * 2.5 * BEL_K), { n: 3, color: col, color2: 0xffffff, speed: 2, up: 1, life: [0.25, 0.5], size: 0.8, sizeEnd: 0.1 });
          if (!hit && playerHittable() && P.state !== 'air' && segHit(P.pos, f, dir, len * s, W + CFG.player.radius)) { hit = true; hurtPlayer(Dm(e, 0.9)); sfx('belSQHit', { vol: 0.8 }); }
          if (k < 1 && !e.dying) return true;
          shockwave(to, 3 * BEL_K, col, 0.35);
          emit(to.clone().setY(1), { type: 'star', n: 16, color: col, color2: 0xffffff, speed: 8, up: 3, life: [0.3, 0.6], size: 0.5 });
          if (!e.dying) playE(e, e.anims.idle, { fade: 0.15 });
          return false;
        } });
      });
      from = to;
    });
  },
  // Bel'Veth — Trên Và Dưới: quất đuôi thẳng phía trước, hất tung
  bw(e, o) {
    const dir = dirOf(o.yw), from = e.pos.clone().setY(0), len = (e.def.p2 ? 27 : 21) * BEL_K, half = 2.6 * BEL_K, col = 0xb050ff;
    e.root.rotation.y = o.yw;
    startCast(e, e.def.p3 ? 'Spell2_Ult_0.anm' : 'Spell2_0', 1.4, { speed: 0.5, rec: 0.35, tele: teleLine(from, dir, len, half, col), teleT: 0.85, hits: [[0.85, () => {
      for (let i = 0; i <= 18; i++) { const p = from.clone().addScaledVector(dir, (i / 18) * len); after(i * 0.02, () => { boom(p.clone().setY(0.5), 2.4 * BEL_K, col, { scorch: i % 2 === 0, smoke: false }); emit(p.clone().setY(0.3), { n: 5, color: col, color2: 0xffffff, speed: 3, up: 7, life: [0.3, 0.6], size: 0.4 }); }); }
      sfx('belSW', { pos: e.pos.clone(), vol: 0.9 });
      if (horizDist(P.pos, e.pos) < 25) shake(0.3);
      if (playerHittable() && P.state !== 'air' && segHit(P.pos, from, dir, len, half + CFG.player.radius)) { hurtPlayer(Dm(e, 1.15), { knock: true }); sfx('belSWk', { vol: 0.9 }); }
    }]] });
  },
  // Bel'Veth — Vòng Xoáy Hoàng Gia: xoay tại chỗ, chém liên tục quanh mình
  be(e) {
    const R = (e.def.p2 ? 11 : 8.5) * BEL_K, col = 0xd070ff, at = e.pos.clone();
    startCast(e, e.def.p3 ? 'Spell3_attack_fast_ult.anm' : 'Spell3_attack_slow.anm', 2.2, { speed: 1, rec: 0.3, tele: teleCircle(at, R, col), teleT: 0.6,
      hits: [0.6, 0.95, 1.3, 1.65, 2.0].map((t) => [t, () => {
        shockwave(at, R, col, 0.3);
        emit(at.clone().setY(1.2), { n: 24, color: col, color2: 0xffffff, speed: 14 * BEL_K, flat: true, life: [0.2, 0.4], size: 0.5, drag: 2 });
        sfx('belSE', { pos: at.clone(), vol: 0.6, minGap: 0.1 });
        if (hitMe(at, R)) { hurtPlayer(Dm(e, 0.32)); sfx('belSEHit', { vol: 0.6, minGap: 0.1 }); }
      }]) });
  },
  // Bel'Veth — San Hô Tím: ném 3 khối san hô, rơi xuống thành vũng Hư Không
  br(e, o) {
    const col = 0xb070ff, R = 3.8 * BEL_K;
    startCast(e, 'Channel_Wndup', 1.0, { rec: 0.2, hits: [[0.5, () => {
      o.to.forEach(([x, z]) => {
        const p = new THREE.Vector3(x, 0, z);
        warnAt(teleCircle(p, R, col), 1.0);
        lob(vChest(e).setY(e.def.h * 0.8), p, 1.0, col, 0.7, () => {
          boom(p.clone().setY(0.6), R, col);
          vSpikes(p, R * 0.7, col);
          hazard(p, R, 9, Dm(e, 0.35), col, 'acid');
          if (hitMe(p, R)) hurtPlayer(Dm(e, 0.7));
        }, { h: 8 * BEL_K });
      });
    }]] });
  },
  // Bel'Veth — Sinh Sản: san hô nở ra bọ Hư Không
  bsw(e) {
    startCast(e, 'Channel_Wndup', 1.0, { rec: 0.2, hits: [[0.5, () => {
      magicBurst(vChest(e), 0xb050ff, 1.6);
      sfx('belSpawn', { pos: e.pos.clone(), vol: 0.9 });
      if (e.ghost) return;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, p = e.pos.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(e.def.r + 3));
        clampIsle(p, 4);
        makeEnemy(i === 0 ? 'v_spawn' : 'v_mite', p, aLv()).owner = e;
      }
    }]] });
  },
  // Bel'Veth — Gai Hư Không: 8 (pha 2: 12) tia gai trồi từ chân nó toả ra tới mép Ngai, hất tung. Pha 3: thêm loạt thứ 2 xen kẽ
  bSpear(e, o) {
    const col = 0xe070ff, at = e.pos.clone().setY(0), half = 1.9, TT = 1.1, STEP = 4, n = o.n;
    startCast(e, 'Channel_Wndup', TT + (o.two ? 1.1 : 0.4), { speed: 1.03 / TT, rec: 0.3 });
    const burst = (y0, delay) => {
      const dirs = [], lens = [];
      for (let i = 0; i < n; i++) { const d = dirOf(y0 + (i / n) * Math.PI * 2); dirs.push(d); lens.push(Math.max(8, rayIsle(at, d, 4, 1))); }
      after(delay, () => { if (!e.dying) dirs.forEach((d, i) => warnAt(teleLine(at, d, lens[i], half, col), TT)); });
      const maxL = Math.max(...lens), NB = Math.ceil(maxL / STEP);
      let hit = false;
      after(delay + TT, () => {
        if (e.dying) return;
        sfx('belSWk', { pos: at.clone(), vol: 0.9 });
        if (horizDist(P.pos, at) < 60) shake(0.35);
        for (let b = 0; b < NB; b++) {
          const d0 = 2 + b * STEP, d1 = d0 + STEP;
          after(b * 0.05, () => {
            const pts = [];
            dirs.forEach((d, i) => { if (d0 > lens[i]) return; for (let k = 0; k < 2; k++) { const r = d0 + Math.random() * STEP, j = (Math.random() - 0.5) * half * 1.4; pts.push([at.x + d.x * r + d.z * j, at.z + d.z * r - d.x * j, 0.8 + Math.random() * 0.6]); } });
            spikeBand(pts, col, { T: 0.9, h: 3.2 });
            if (b % 2 === 0) dirs.forEach((d, i) => { if (d0 <= lens[i]) emit(at.clone().addScaledVector(d, d0).setY(0.4), { n: 3, color: col, color2: 0xffffff, speed: 3, up: 6, life: [0.3, 0.6], size: 0.4 }); });
            if (hit || !playerHittable() || P.state === 'air') return;
            const dx = P.pos.x - at.x, dz = P.pos.z - at.z, dist = Math.hypot(dx, dz);
            if (dist < d0 - 0.5 || dist > d1 + 0.5) return;
            if (dirs.some((d, i) => dist <= lens[i] + 1 && Math.abs(-dx * d.z + dz * d.x) < half + CFG.player.radius && dx * d.x + dz * d.z > 0)) { hit = true; hurtPlayer(Dm(e, 0.95), { knock: true }); }
          });
        }
      });
    };
    burst(o.yw, 0);
    if (o.two) burst(o.yw + Math.PI / n, 1.0);
  },
  // Bel'Veth — Sóng Thủy Triều: 3 (pha 2: 4) vòng sóng tím lan ra hết Ngai, mỗi vòng có 1 khe hở — chạy vào khe hoặc nhảy qua
  bTide(e, o) {
    const col = 0x8a6aff, at = e.pos.clone().setY(0), SPD = 15, W = 1.6, GW = 0.75, MAXR = AISL[4].r * 2.2;
    startCast(e, e.def.p3 ? 'Spell3_noattack_ult.anm' : 'Spell3_noattack.anm', 1.0 + o.g.length * 0.9, { rec: 0.3, tele: teleCircle(at, e.def.r + 4, col), teleT: 0.9 });
    o.g.forEach((g, w) => after(0.9 + w * 1.0, () => {
      if (e.dying) return;
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
      const wallMat = new THREE.MeshBasicMaterial({ color: 0xc8a0ff, transparent: true, opacity: 0.35, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(yawArcGeo(g + GW / 2, Math.PI * 2 - GW), mat), wall = new THREE.Mesh(yawArcGeo(g + GW / 2, Math.PI * 2 - GW, 72, true), wallMat);
      ring.position.set(at.x, 0.1, at.z); wall.position.set(at.x, 0, at.z);
      scene.add(ring, wall);
      groundSlam(at.clone().setY(0.3), 3 * BEL_K, col);
      sfx('belSE', { pos: at.clone(), vol: 0.7, minGap: 0.1 });
      let hit = false;
      const D = dobj({ upd: () => {
        const r = 2 + D.t * SPD;
        ring.scale.set(r, 1, r); wall.scale.set(r, 1.8, r);
        const f = Math.min(1, (MAXR - r) / 8);
        mat.opacity = 0.85 * f; wallMat.opacity = 0.35 * f;
        if (Math.random() < 0.6) { const a = g + GW / 2 + Math.random() * (Math.PI * 2 - GW); emit(new THREE.Vector3(at.x + Math.sin(a) * r, 0.5, at.z + Math.cos(a) * r), { n: 1, color: col, color2: 0xffffff, speed: 1, up: 3, life: [0.3, 0.6], size: 0.5 }); }
        if (!hit && playerHittable() && P.state !== 'air') {
          const dx = P.pos.x - at.x, dz = P.pos.z - at.z;
          if (Math.abs(Math.hypot(dx, dz) - r) < W + CFG.player.radius && Math.abs(angDiff(Math.atan2(dx, dz), g)) > GW / 2) { hit = true; hurtPlayer(Dm(e, 0.7), { knock: true }); abyCorAdd(6); }
        }
        return r < MAXR;
      }, end: () => { scene.remove(ring, wall); ring.geometry.dispose(); wall.geometry.dispose(); mat.dispose(); wallMat.dispose(); } });
    }));
  },
  // Bel'Veth — Đuôi Quét: tia đuôi dài quét 1 cung 150° (pha 2: 2 tia ngược nhau)
  bSweep(e, o) {
    const col = 0xff60c0, L = 24 * BEL_K, half = 1.8 * BEL_K, SW = 2.6, TT = 1.1, DUR = 1.5, at = e.pos.clone().setY(0);
    const a0 = o.yw - (o.sd * SW) / 2;
    e.root.rotation.y = o.yw;
    startCast(e, e.def.p3 ? 'Attack_Ult_superfast_loopmultiples1.anm' : 'AttackSwipe2.anm', TT + DUR, { rec: 0.3, tele: teleCone(at, o.yw, L, SW / 2, col), teleT: TT });
    if (o.two) warnAt(teleCone(at, o.yw + Math.PI, L, SW / 2, col), TT);
    const beams = [], mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(half * 2, L).rotateX(-Math.PI / 2).translate(0, 0.25, L / 2);
    for (let i = 0; i < (o.two ? 2 : 1); i++) { const g = new THREE.Mesh(geo, mat); g.position.copy(at); g.visible = false; scene.add(g); beams.push(g); }
    let hit = false;
    const D = dobj({ upd: () => {
      const t = D.t - TT;
      if (e.dying) return false;
      if (t < 0) return true;
      const k = Math.min(1, t / DUR), yaw = a0 + o.sd * SW * THREE.MathUtils.smoothstep(k, 0, 1);
      mat.opacity = 0.75 * Math.min(1, t * 8, (DUR + 0.2 - t) * 5);
      beams.forEach((b, i) => {
        b.visible = true; b.rotation.y = yaw + i * Math.PI;
        const d = dirOf(b.rotation.y);
        if (Math.random() < 0.8) emit(at.clone().addScaledVector(d, Math.random() * L).setY(0.6), { n: 1, color: col, color2: 0xffffff, speed: 2, up: 4, life: [0.25, 0.5], size: 0.5 });
        if (!hit && playerHittable() && P.state !== 'air' && segHit(P.pos, at, d, L, half + CFG.player.radius)) { hit = true; hurtPlayer(Dm(e, 1.0), { knock: true }); sfx('belSWk', { vol: 0.8 }); }
      });
      if (!e.ghost) e.root.rotation.y = yaw;
      return t < DUR + 0.2;
    }, end: () => { for (const b of beams) scene.remove(b); geo.dispose(); mat.dispose(); } });
  },
  // Bel'Veth — Vực Hút: xoáy Hư Không kéo mọi tướng về phía nó 2.8s rồi nổ quanh mình
  bPull(e) {
    const col = 0x9a3aff, at = e.pos.clone().setY(0), TT = 2.8, R = 7.5 * BEL_K, PR = 60;
    startCast(e, 'Channel_In', TT + 0.6, { rec: 0.4, tele: teleCircle(at, R, col), teleT: TT, hits: [[TT, () => {
      boom(at.clone().setY(1.5), R * 0.8, col);
      groundSlam(at.clone().setY(0.3), R * 0.9, col);
      shockwave(at, R * 1.4, 0xff70e0, 0.6);
      const pts = [];
      for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, r = R * (0.4 + Math.random() * 0.6); pts.push([at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, 1 + Math.random()]); }
      spikeBand(pts, col, { T: 1.0, h: 3.5 });
      sfx('belSR2', { pos: at.clone(), vol: 0.9 });
      if (horizDist(P.pos, at) < 60) shake(0.5);
      if (hitMe(at, R)) { hurtPlayer(Dm(e, 1.5), { knock: true }); abyCorAdd(10); }
    }]] });
    const vort = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: TEX.rune, color: col, transparent: true, opacity: 0, blending: ADD, depthWrite: false }));
    vort.rotation.x = -Math.PI / 2; vort.position.set(at.x, 0.09, at.z); vort.scale.setScalar(R * 1.1);
    scene.add(vort);
    const D = dobj({ upd: (dt) => {
      const t = D.t;
      vort.material.opacity = Math.min(0.7, t * 0.6) * (t > TT ? Math.max(0, 1 - (t - TT) * 3) : 1);
      vort.rotation.z += dt * (1 + t * 2);
      if (t < TT && !e.dying) {
        for (let i = 0; i < 2; i++) { const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 40, p = new THREE.Vector3(at.x + Math.sin(a) * r, 0.4 + Math.random() * 2, at.z + Math.cos(a) * r); emit(p, { n: 1, dir: at.clone().setY(1).sub(p).normalize(), cone: 0.05, speed: 14, color: col, color2: 0xff70e0, life: [0.6, 1], size: 0.5, sizeEnd: 0.1 }); }
        if (CHAMP && playerHittable() && P.state !== 'air' && inAbyss(P.pos)) {
          const dx = at.x - P.pos.x, dz = at.z - P.pos.z, d = Math.hypot(dx, dz);
          if (d < PR && d > 2) { const s = Math.min(d - 2, (3 + 3 * (1 - d / PR)) * dt); P.pos.x += (dx / d) * s; P.pos.z += (dz / d) * s; }
        }
      }
      return t < TT + 0.4;
    }, end: () => { scene.remove(vort); vort.material.dispose(); } });
  },
  // Bel'Veth — Mưa San Hô: san hô Hư Không rơi khắp Ngai (và dưới chân từng tướng)
  bRain(e, o) {
    const col = 0xc070ff, R = 2.6 * BEL_K;
    startCast(e, 'Channel_Wndup', 1.2, { rec: 0.2, hits: [[0.5, () => { magicBurst(vChest(e), col, 2); pillar(e.pos, col, 34, 1.6, 0.9); sfx('belSpawn', { pos: e.pos.clone(), vol: 0.8 }); }]] });
    o.to.forEach(([x, z], i) => after(0.5 + i * 0.11, () => {
      const p = new THREE.Vector3(x, 0, z);
      warnAt(teleCircle(p, R, col), 1.1);
      lob(p.clone().add(new THREE.Vector3(0, 45, 5)), p.clone().setY(0.5), 1.1, col, 0.9, () => {
        boom(p.clone().setY(0.6), R, col, { smoke: false });
        emit(p.clone().setY(0.4), { type: 'star', n: 8, color: col, color2: 0xffffff, speed: 6, up: 5, life: [0.3, 0.6], size: 0.4 });
        if (hitMe(p, R)) { hurtPlayer(Dm(e, 0.55)); abyCorAdd(4); }
      }, { h: 2 });
    }));
  },
  // Bel'Veth phase 2 — Thủy Triều Tím: biển tím dâng phủ Ngai, chỉ 4 đảo nổi an toàn
  bFlood(e) {
    banner('THỦY TRIỀU TÍM — đứng lên 4 ĐẢO NỔI!', 3);
    bossVo(e, 'belVo2', 0.8);
    sfx('belSR2', { vol: 0.8 });
    for (const f of AFLOAT) warnAt(teleCircle(new THREE.Vector3(f.x, 0.4, f.z), f.r, 0x7dffb0), 3);
    const W = AFX.flood, I = AISL[4];
    W.visible = true;
    let acc = 0;
    const D = dobj({ upd: (dt) => {
      const t = D.t, on = t > 3 && t < 9;
      W.material.opacity = t < 3 ? 0.08 + 0.06 * Math.sin(t * 10) : t < 9 ? Math.min(0.5, (t - 3) * 1.2) : Math.max(0, 0.5 - (t - 9) * 0.8);
      W.position.y = t < 3 ? 0.12 : 0.12 + 0.2 * Math.sin(t * 2);
      W.material.map.offset.x += dt * 0.05;
      for (const f of AFLOAT) f.m.material.opacity = on ? 0.6 + 0.3 * Math.sin(t * 6) : 0.25;
      if (on && Math.random() < 0.8) emit(new THREE.Vector3(I.x + (Math.random() - 0.5) * I.r * 1.6, 0.3, I.z + (Math.random() - 0.5) * I.r * 1.6), { n: 1, color: 0xb070ff, color2: 0xffffff, speed: 0.6, up: 2, life: [0.5, 1], size: 0.4 });
      if (on && CHAMP && playerHittable() && P.state !== 'air' && inIsle(P.pos, 4, -1) && !AFLOAT.some((f) => horizDist(P.pos, f) < f.r + 0.2)) {
        if ((acc += dt) >= 0.5) { acc = 0; hurtPlayer(CFG.player.hp * 0.07); abyCorAdd(4); }
      }
      if (t < 9.7) return true;
      W.visible = false;
      return false;
    } });
  },
});
Object.assign(VPLAN, {
  rqDig: (e, T) => (inIsle(T.pos, 2, 1) ? { to: rnd2(T.pos) } : false),
  rqShriek: (e, T) => ({ yw: yawTo(e, T.pos) }),
  rqBrood: (e) => (enemies.filter((o) => o.owner === e && !o.dying).length >= 8 ? false : {}),
  // lướt: nhắm 1 tướng, lướt xuyên qua tới tận mép Ngai bên kia
  bq: (e, T) => {
    const n = e.def.p3 ? 4 : e.def.p2 ? 3 : 2, L = [], m = e.def.r + 1.5;
    const TG = targetList().filter((t) => t.ok && inIsle(t.pos, 4));
    let p = e.pos.clone().setY(0);
    for (let i = 0; i < n; i++) {
      const tg = i === 0 || !TG.length ? T.pos : pick(TG).pos;
      const dir = tg.clone().setY(0).add(new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4)).sub(p);
      if (dir.lengthSq() < 1) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      dir.normalize();
      p = clampIsle(p.clone().addScaledVector(dir, Math.max(10, rayIsle(p, dir, 4, m))), 4, m);
      L.push(rnd2(p));
    }
    return { to: L };
  },
  bw: (e, T) => ({ yw: yawTo(e, T.pos) }),
  be: () => ({}),
  br: (e, T) => {
    const n = e.def.p2 ? 5 : 4, L = targetList().filter((t) => t.ok && inIsle(t.pos, 4)).slice(0, n).map((t) => rnd2(t.pos));
    while (L.length < n) { const p = clampIsle(T.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 20 * BEL_K, 0, (Math.random() - 0.5) * 20 * BEL_K)), 4, 3); L.push(rnd2(p)); }
    return { to: L };
  },
  bSpear: (e, T) => ({ yw: yawTo(e, T.pos), n: e.def.p2 ? 12 : 8, two: e.def.p3 ? 1 : 0 }),
  bTide: (e) => ({ g: Array.from({ length: e.def.p2 ? 4 : 3 }, () => r2(Math.random() * Math.PI * 2)) }),
  bSweep: (e, T) => ({ yw: yawTo(e, T.pos), sd: Math.random() < 0.5 ? 1 : -1, two: e.def.p2 ? 1 : 0 }),
  bPull: (e) => (targetList().some((t) => t.ok && horizDist(t.pos, e.pos) < 50 && horizDist(t.pos, e.pos) > 12) ? {} : false),
  bRain: (e) => {
    const L = [];
    for (const t of targetList()) if (t.ok && inIsle(t.pos, 4)) L.push(rnd2(t.pos));
    while (L.length < (e.def.p2 ? 22 : 16)) L.push(rnd2(randIsle(4, 3)));
    return { to: L.sort(() => Math.random() - 0.5) };
  },
  bsw: (e) => (enemies.filter((o) => o.owner === e && !o.dying).length >= 10 ? false : {}),
});
// Bel'Veth pha 2 (50%): nổi giận — skill mạnh hơn, Thủy Triều Tím định kỳ, vẫn anim thường
function belP2(e) {
  if (e.def.p2) return;
  e.def.p2 = true;
  e.def.speed *= 1.1; e.def.dmg *= 1.1;
  e.cdK = 0.85;
  if (!e.ghost) ABY.floodT = 8;
}
// Bel'Veth pha 3: dạng thật — to hơn, nhanh hơn, bộ anim Ult
function belP3(e) {
  belP2(e);
  if (e.def.p3) return;
  e.def.p3 = true;
  e.def.r *= 1.3; e.def.h *= 1.5; e.baseY *= 1.5;
  e.body.scale.set(1.3, 1.5, 1.3); e.body.position.y = e.baseY;
  e.bar.position.y = e.def.h + 0.45;
  e.anims = { ...e.anims, idle: 'Idle_Ult.anm', run: 'Run_Ult.anm' };
  e.def.atk = ['Attack_Ult_SlowToFast1.anm', 0.6, 0.55];
  e.def.speed *= 1.1; e.def.range += 1.2 * BEL_K; e.def.dmg *= 1.05;
  e.cdK = 0.7;
}
// Bel'Veth hết máu khi chưa được kết liễu (killEnemy, mọi máy): giữ 1 máu, chủ phòng mở pha 3 / Tim Hư Không
function belNoDie(e) {
  e.hp = 1;
  if (e.ghost || e.vm) return;
  e.mechI = e.def.vmAt.length; // bỏ các mốc pha 1–2 chưa kịp chạy
  enemyAct(e, 'vsk', { s: e.def.p3 ? 'vm_heart' : 'vm_ascend' });
}
Object.assign(VM, {
  // Rek'Sai — ĐÀO HẦM: chui xuống (bất tử), 4 Ụ Hầm trồi lên. Phá hết trong 16s -> trồi lên choáng 5s; không kịp -> hất tung cả đảo, hồi 10%, 2 cầu nối đảo sập 10s
  tunnel: {
    T: 16,
    start(e, m) {
      e.vShield = true; e.busyT = 99; cancelCast(e);
      playE(e, 'RekSai_spell2.anm', { loop: false, fade: 0.08, restart: true });
      after(0.35, () => { if (e.vm === m) { e.model.visible = false; e.bar.visible = false; } });
      groundSlam(e.pos.clone().setY(0.3), 4, 0xff7a3a);
      banner("REK'SAI ĐÀO HẦM — phá 4 Ụ Hầm trong 16 giây, không thì cầu sập!", 4);
      sfx('dRumble', { pos: e.pos.clone(), vol: 1 });
      if (e.ghost) return;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.random() * 0.6, p = new THREE.Vector3(AISL[2].x + Math.sin(a) * 20, 0, AISL[2].z + Math.cos(a) * 20);
        makeEnemy('v_mound', p, aLv()).owner = e;
      }
    },
    tick(e, m) {
      if (Math.random() < 0.15) { const o = pick(vmAdds('v_mound')); if (o) emit(o.pos.clone().setY(0.4), { type: 'smoke', n: 1, color: 0x7a5a40, speed: 2, flat: true, up: 1, life: [0.4, 0.8], size: 0.9, sizeEnd: 2, alpha: 0.5 }); }
      if (e.ghost) return;
      if (m.t > 1 && !vmAdds('v_mound').length) vmEndHost(e, true);
      else if (m.t >= this.T) vmEndHost(e, false);
    },
    end(e, m, ok) {
      e.vShield = false; e.model.visible = true; e.bar.visible = true;
      playE(e, 'Spell2_Knockup', { loop: false, fade: 0.05, restart: true });
      boom(e.pos.clone().setY(1), 4 * RQ_K, 0xff7a3a);
      shockwave(e.pos, 14 * RQ_K, 0xff7a3a, 0.8);
      if (ok) return vStun(e, 5);
      for (const o of vmAdds('v_mound')) if (!e.ghost) removeQuiet(o, true);
      banner('Ụ HẦM SỤP — CẦU ĐỔ!', 3);
      shake(0.6);
      if (CHAMP && inIsle(P.pos, 2, -1)) hurtPlayer(Dm(e, 1.2), { knock: true });
      e.busyT = 1;
      if (!e.ghost) { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.1); ABR[1].offT = ABR[2].offT = gameTime + 10; }
    },
    status: (e, m) => `ĐÀO HẦM — phá Ụ Hầm (còn ${vmAdds('v_mound').length}) · ${Math.max(0, Math.ceil(VM.tunnel.T - m.t))}s`,
  },
  // Bel'Veth — NỔI GIẬN (50%, vào pha 2): cảnh phim ngắn 'bp2' (không chữ) — gồng mình, gầm, gai trồi khắp Ngai, biển tím dâng sáng. Bất tử, sau đó belP2
  rage: {
    T: 6.5,
    start(e, m) {
      e.vImmT = 7; e.busyT = 99; cancelCast(e);
      playE(e, 'Channel_In', { loop: false, fade: 0.15, restart: true, speed: 0.6 });
      if (CHAMP && inAbyss(P.pos)) startVoidCine('bp2');
      sfx('belSR2', { pos: e.pos.clone(), vol: 0.7 });
      shockwave(e.pos, 12, 0xb050ff, 0.8);
      m.step = 0;
    },
    tick(e, m) {
      const col = 0xb050ff, at = e.pos.clone().setY(0);
      if (Math.random() < 0.6) emit(e.pos.clone().setY(Math.random() * e.def.h), { n: 1, color: col, color2: 0xff70e0, speed: 3, up: 2, life: [0.4, 0.8], size: 0.7 });
      // gồng: hạt Hư Không bị hút về người nó
      if (m.t < 2 && Math.random() < 0.8) { const a = Math.random() * 6.28, p = at.clone().add(new THREE.Vector3(Math.sin(a) * 14, 0.5 + Math.random() * 6, Math.cos(a) * 14)); emit(p, { n: 1, dir: vChest(e).sub(p).normalize(), cone: 0.05, speed: 10, color: col, color2: 0xffffff, life: [0.8, 1.2], size: 0.6, sizeEnd: 0.1 }); }
      if (m.step === 0 && m.t > 1.9) { // gầm
        m.step = 1;
        playE(e, 'Channel_Wndup', { loop: false, fade: 0.12, restart: true, speed: 0.55 });
        after(1.8, () => { if (e.vm === m && !e.dying) playE(e, 'Channel_Loop', { fade: 0.2, speed: 0.7 }); });
        bossVo(e, 'belVo2');
        sfx('belSR2', { pos: e.pos.clone(), vol: 1 });
        pillar(at.clone().addScaledVector(dirOf(e.root.rotation.y), -6), col, 46, 2.2, 2.2); // cột sáng sau lưng (không che mặt)
        boom(vChest(e), 6, 0xff70e0);
        for (let k = 0; k < 3; k++) after(k * 0.35, () => shockwave(at, 30 + k * 22, k % 2 ? 0xff70e0 : col, 1.2));
        if (CHAMP && inAbyss(P.pos)) shake(0.7);
        for (let b = 0; b < 6; b++) { // vòng gai toả ra khắp Ngai
          const pts = [], r0 = 8 + b * 6.5;
          for (let i = 0; i < 18 + b * 4; i++) { // chừa khe phía trước mặt (chỗ camera cảnh phim)
            const a = Math.random() * 6.28, r = r0 + Math.random() * 6.5, p = new THREE.Vector3(at.x + Math.sin(a) * r, 0, at.z + Math.cos(a) * r);
            if (inIsle(p, 4, 1) && Math.abs(angDiff(a, e.root.rotation.y)) > 0.75) pts.push([p.x, p.z, 0.9 + Math.random() * 0.8]);
          }
          spikeBand(pts, col, { delay: b * 0.12, T: 2.4, h: 3.6 });
        }
        const W = AFX.flood;
        W.visible = true;
        const D = dobj({ upd: () => { W.material.opacity = 0.45 * Math.sin(Math.min(1, D.t / 2.6) * Math.PI); W.material.map.offset.x += 0.002; if (D.t < 2.6) return true; W.visible = false; return false; } });
        for (const L of ALAMP) if (L.throne) L.k = 0; // đèn trên Ngai chớp tắt rồi sáng lại
      }
      if (m.step === 1 && m.t > 5.0) { m.step = 2; playE(e, e.anims.idle, { fade: 0.3 }); }
      if (!e.ghost && m.t >= this.T) vmEndHost(e, true);
    },
    end(e) { belP2(e); e.busyT = 0.3; },
    status: () => '',
  },
  // Bel'Veth — HIỆN NGUYÊN HÌNH (hết máu pha 2): cảnh phim 'bp3' (không chữ) — biến hình (Spell4), to dần, đèn Ngai nổ sét vào người, nổ lớn.
  //   Bất tử, hồi thanh máu mới, sau đó pha 3 (belP3, anim Ult)
  ascend: {
    T: 8.5,
    start(e, m) {
      e.vImmT = 9; e.busyT = 99; cancelCast(e);
      e.maxHp = Math.round(e.maxHp * BEL_P3); e.hp = e.maxHp;
      playE(e, 'Spell4', { loop: false, fade: 0.15, restart: true, speed: 0.72 });
      m.s0 = e.model.scale.x; m.step = 0;
      if (CHAMP && inAbyss(P.pos)) startVoidCine('bp3');
      sfx('belSR', { pos: e.pos.clone(), vol: 1 });
      bossVo(e, 'belR');
      pillar(e.pos.clone().addScaledVector(dirOf(e.root.rotation.y), -7), 0xb050ff, 30, 2.5, 3);
      shockwave(e.pos, 22, 0xb050ff, 1.2);
    },
    tick(e, m) {
      const col = 0xb050ff, at = e.pos.clone().setY(0), t = m.t;
      e.model.scale.setScalar(m.s0 * (1 + 0.5 * THREE.MathUtils.smootherstep(t, 0.8, 4.6)));
      if (Math.random() < 0.8) emit(e.pos.clone().setY(Math.random() * e.def.h * 1.5), { n: 1, color: col, color2: 0xff70e0, speed: 3, up: 3, life: [0.4, 0.9], size: 0.8 });
      if (t > 1.2 && t < 4.4 && Math.random() < 0.35) for (const L of ALAMP) if (L.throne) zap(new THREE.Vector3(L.x, 2.4, L.z), vChest(e).setY(e.def.h * (0.6 + 0.5 * Math.min(1, t / 4.6))), 0xd070ff, { width: 0.4, T: 0.09, branch: false });
      if (t < 4.4 && Math.random() < 0.5) { const a = Math.random() * 6.28, r = 5 + Math.random() * 10; emit(new THREE.Vector3(at.x + Math.sin(a) * r, 0.2, at.z + Math.cos(a) * r), { type: 'smoke', n: 1, color: 0x3a1a5a, speed: 1, up: 3, life: [0.8, 1.4], size: 1.5, sizeEnd: 3.5, alpha: 0.5 }); }
      if (m.step === 0 && t > 2.2) { m.step = 1; pillar(at.clone().addScaledVector(dirOf(e.root.rotation.y), -7), 0xff70e0, 40, 2, 1.6); shockwave(at, 18, 0xff70e0, 0.8); sfx('dRumble', { pos: at.clone(), vol: 1 }); if (CHAMP && inAbyss(P.pos)) shake(0.4); }
      if (m.step === 1 && t > 4.6) { // nổ khi thành hình
        m.step = 2;
        playE(e, 'Idle_Ult.anm', { fade: 0.25 });
        bossVo(e, 'belLaugh');
        sfx('belSR2', { pos: at.clone(), vol: 1 });
        boom(vChest(e), 9, 0xff70e0);
        for (let k = 0; k < 4; k++) after(k * 0.25, () => shockwave(at, 25 + k * 20, k % 2 ? 0xff70e0 : col, 1.3));
        pillar(at.clone().addScaledVector(dirOf(e.root.rotation.y), -9), col, 60, 3, 2.5); // sau lưng, không che mặt
        const pts = [];
        for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = 10 + Math.random() * 36, p = new THREE.Vector3(at.x + Math.sin(a) * r, 0, at.z + Math.cos(a) * r); if (inIsle(p, 4, 1) && Math.abs(angDiff(a, e.root.rotation.y)) > 0.6) pts.push([p.x, p.z, 1 + Math.random()]); }
        spikeBand(pts, 0xff70e0, { T: 2.5, h: 4.5 });
        emit(vChest(e), { type: 'star', n: 40, color: 0xff70e0, color2: 0xffffff, speed: 16, up: 6, life: [0.5, 1], size: 0.7, drag: 1.5 });
        if (CHAMP && inAbyss(P.pos)) shake(0.9);
      }
      if (m.step === 2 && t > 6.3) { m.step = 3; playE(e, 'Attack_Ult_SlowToFast1_pt2.anm', { loop: false, fade: 0.15, restart: true, speed: 0.8 }); sfx('belSW', { pos: at.clone(), vol: 0.8 }); }
      if (m.step === 3 && t > 7.7) { m.step = 4; playE(e, 'Idle_Ult.anm', { fade: 0.3 }); }
      if (!e.ghost && m.t >= this.T) vmEndHost(e, true);
    },
    end(e, m) { e.model.scale.setScalar(m.s0 * 1.5); belP3(e); e.busyT = 0.3; },
    status: () => '',
  },
  // Bel'Veth — TIM HƯ KHÔNG (hết máu pha 3): bất tử, 4 Lõi Hư Không trên 4 đảo nổi nuôi nó. Phá hết trong 30s -> Kai'Sa kết liễu.
  //   Nhịp tim mỗi 4s nổ dưới chân tướng. Không kịp -> tim đập lại: 50% máu mọi tướng, Bel'Veth hồi 25%, đánh hết máu lần nữa thì lặp lại.
  heart: {
    T: 30,
    start(e, m) {
      e.vShield = true; e.busyT = 99; cancelCast(e); e.hp = 1;
      shieldFx(e, true, 0xff70e0);
      playE(e, 'Channel_Loop', { loop: true, fade: 0.2 });
      banner("BEL'VETH KHÔNG CHỊU GỤC — Kai'Sa bị trói! Tự phá 4 LÕI HƯ KHÔNG trên đảo nổi!", 4.5);
      kaiBind(true);
      bossVo(e, 'belLaugh');
      sfx('belSR2', { vol: 1 });
      shockwave(e.pos, 30, 0xff70e0, 1.2);
      shake(0.5);
      m.next = 3;
      if (e.ghost) return;
      for (const f of AFLOAT) makeEnemy('v_core', new THREE.Vector3(f.x, 0, f.z), aLv(), null, { maxHp: Math.round(e.maxHp * 0.035) }).owner = e;
    },
    tick(e, m) {
      if (Math.random() < 0.35) { const o = pick(vmAdds('v_core')); if (o) zap(o.pos.clone().setY(2.2), vChest(e), 0xff70e0, { width: 0.35, T: 0.08, branch: false }); }
      if (m.t >= m.next) {
        m.next += 4;
        shockwave(e.pos, 14 * BEL_K, 0xff70e0, 0.6);
        sfx('dRumble', { pos: e.pos.clone(), vol: 0.6 });
        if (CHAMP && P.state !== 'dead' && inAbyss(P.pos)) { // nhịp tim: nổ dưới chân tướng của mình
          const p = P.pos.clone().setY(0), R = 6;
          warnAt(teleCircle(p, R, 0xff70e0), 1.2);
          after(1.2, () => { boom(p.clone().setY(0.5), R, 0xff70e0); if (hitMe(p, R)) { hurtPlayer(CFG.player.hp * 0.25); abyCorAdd(8); } });
        }
      }
      if (e.ghost) return;
      if (m.t > 1 && !vmAdds('v_core').length) vmEndHost(e, true);
      else if (m.t >= this.T) vmEndHost(e, false);
    },
    end(e, m, ok) {
      shieldFx(e, false);
      kaiBind(false);
      if (ok) {
        e.finalOk = true; e.busyT = 99; // bất tử tới khi Kai'Sa kết liễu
        banner("4 LÕI VỠ — XÚC TU ĐỨT, KAI'SA KẾT LIỄU!", 3);
        playE(e, e.anims.idle, { speed: 0.25, fade: 0.2 });
        if (baseAuth()) { kaiCast('fin', { tg: e.nid }); after(2.2, () => { if (!e.dying) { e.vShield = false; killEnemy(e, false); } }); }
        return;
      }
      e.vShield = false;
      if (!e.ghost) for (const o of vmAdds('v_core')) removeQuiet(o, true);
      banner("TIM HƯ KHÔNG ĐẬP LẠI — Bel'Veth hồi phục!", 3);
      bossVo(e, 'belVo2');
      boom(e.pos.clone().setY(3), 10, 0xff70e0);
      shake(0.7);
      if (CHAMP && P.state !== 'dead' && inAbyss(P.pos)) { hurtPlayer(CFG.player.hp * 0.5); abyCorAdd(25); }
      if (!e.ghost) e.hp = e.maxHp * 0.25;
      e.busyT = 1;
    },
    status: (e, m) => `TIM HƯ KHÔNG — phá Lõi Hư Không (còn ${vmAdds('v_core').length}) · ${Math.max(0, Math.ceil(VM.heart.T - m.t))}s`,
  },
  // Bel'Veth — NUỐT ÁNH SÁNG (20%, pha 2): khiên + đèn trên Ngai tắt + Ăn Mòn tăng nhanh. Kích đủ 3 Bệ Ấn trong 25s
  //   -> Kai'Sa bắn loạt đạn lớn, Bel'Veth choáng 7s; không kịp -> Hư Không nuốt chửng (60% máu mọi tướng, Bel'Veth hồi 10%)
  devour: {
    T: 25,
    start(e, m) {
      e.vShield = true; e.busyT = 99; cancelCast(e);
      shieldFx(e, true, 0xb050ff);
      playE(e, 'Channel_Loop', { loop: true, fade: 0.2 });
      ABY.devour = true; ABY.ped = [0, 0, 0];
      for (const L of ALAMP) if (L.throne) L.on = false;
      banner('BEL\'VETH NUỐT ÁNH SÁNG — kích 3 BỆ ẤN (đứng trên bệ) trong 25 giây!', 4.5);
      bossVo(e, 'belLaugh');
      sfx('belSR2', { vol: 1 });
    },
    tick(e, m) {
      if (Math.random() < 0.4) for (const L of ALAMP) if (L.throne) zap(new THREE.Vector3(L.x, 2, L.z), vChest(e).setY(e.def.h * 0.8), 0x7ad8ff, { width: 0.3, T: 0.08, branch: false });
      if (e.ghost) return;
      if (ABY.ped.every((v) => v >= PED_T)) vmEndHost(e, true);
      else if (m.t >= this.T) vmEndHost(e, false);
    },
    end(e, m, ok) {
      e.vShield = false; shieldFx(e, false);
      ABY.devour = false;
      for (const L of ALAMP) if (L.throne) L.on = true;
      for (const pd of APED) pillar(new THREE.Vector3(pd.x, 0, pd.z), ok ? 0x9ae8ff : 0x6a2aaa, 20, 1.4, 1.2);
      if (ok) {
        banner('3 BỆ ẤN SÁNG — KAI\'SA RA TAY!', 3);
        vStun(e, 7);
        if (baseAuth()) kaiCast('bar', { tg: e.nid });
        return;
      }
      banner('HƯ KHÔNG NUỐT CHỬNG!', 3);
      bossVo(e, 'belVo2');
      boom(e.pos.clone().setY(3), 8, 0xb050ff);
      shake(0.7);
      if (CHAMP && P.state !== 'dead' && inAbyss(P.pos)) { hurtPlayer(CFG.player.hp * 0.6); abyCorAdd(30); }
      if (!e.ghost) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.1);
      e.busyT = 1;
    },
    status: () => `NUỐT ÁNH SÁNG — Bệ Ấn: ${ABY.ped.filter((v) => v >= PED_T).length}/3 (${ABY.ped.map((v) => Math.min(100, Math.round((v / PED_T) * 100)) + '%').join(' · ')})`,
  },
});
Object.assign(VSK, {
  vm_tunnel: (e, o) => vmStart(e, 'tunnel', o),
  vm_rage: (e, o) => vmStart(e, 'rage', o),
  vm_ascend: (e, o) => vmStart(e, 'ascend', o),
  vm_heart: (e, o) => vmStart(e, 'heart', o),
  vm_devour: (e, o) => vmStart(e, 'devour', o),
});
// boss Lòng Hư Không gục (gọi từ onVoidBossDeath, mọi máy)
function onAbyBossDeath(e) {
  if (e.def.vb === 'bel') {
    ABY.devour = false;
    kaiBind(false);
    for (const L of ALAMP) if (L.throne) L.on = true;
    bossVo(e, 'belDeath');
  }
  if (!baseAuth()) return;
  for (const o of enemies) if (!o.dying && o !== e && o.owner === e) removeQuiet(o, true);
  if (e.def.vb === 'rq' && ABY.ph === 'queen') { ABY.shards = 2; ABR[2].unl = true; abyBanner('MẢNH ẤN 2/3 — cầu tới Đảo Khe Nứt đã thông!', 4); abySetPh('rifts'); }
  if (e.def.vb === 'bel' && ABY.ph === 'boss') {
    for (const o of enemies) if (!o.dying && inAbyss(o.pos) && o !== e) killEnemy(o, false);
    abySetPh('flee');
  }
}

// ---------- cảnh phim (dùng chung VC / startVoidCine của Hư Không) ----------
Object.assign(VC_SLIDES, {
  fall: { T: 16, s: [
    [0.6, 'LÒNG HƯ KHÔNG', 'Cả đội rơi xuống những hòn đảo trôi giữa biển tím — nơi ánh sáng bị nuốt dần'],
    [5.4, 'VUA PORO (vọng từ bên kia ấn)', '"Ta phải giữ ấn ở ngoài này! Thắp Đèn Băng để chống Ăn Mòn — cần thì ta ném bánh quy vào (F)!"'],
    [10.4, 'MỤC TIÊU', 'Thu 3 Mảnh Ấn trên 3 hòn đảo · đứng trong vòng sáng Đèn Băng để giảm Ăn Mòn'],
  ] },
  throne: { T: 19, s: [
    [0.6, 'NGAI HƯ KHÔNG', 'Malzahar lết tới ngai, cầu xin chủ nhân ban thêm sức mạnh…'],
    [5.0, "BEL'VETH", '"Kẻ hầu vô dụng." — Nữ Hoàng Hư Không nuốt chửng Malzahar'],
    [10.0, "KAI'SA", '"Ta đã săn chúng mười năm trong bóng tối này. Lần này… ta đi cùng các ngươi."'],
    [15.0, 'TRẬN CUỐI', "Hạ Bel'Veth · Kai'Sa chiến đấu cùng cả đội"],
  ] },
  flee: { T: 11, s: [
    [0.6, "BEL'VETH GỤC NGÃ", 'Hư Không gào thét — các hòn đảo bắt đầu sụp đổ'],
    [5.2, "KAI'SA", '"Cổng của Vua Poro đang mở ở Bờ Vực — chạy đi! Đừng nhìn lại!"'],
  ] },
  end: { T: 8, s: [[0.6, 'ĐÃ THOÁT KHỎI HƯ KHÔNG', "Vua Poro khoá ấn lần cuối · Kai'Sa ở lại canh khe nứt — thung lũng bình yên"]] },
  bp2: { T: 6.5, s: [] }, // Bel'Veth vào pha 2 (chỉ hình, không chữ)
  bp3: { T: 8.5, s: [] }, // Bel'Veth hiện nguyên hình (pha 3)
});
VC_SLIDES.win = { T: 10, s: [
  [0.6, 'PHONG ẤN', 'Vua Poro tiến vào cổng — Vương Miện Băng khoá chặt khe nứt…'],
  [4.8, 'MALZAHAR', '"Ta không thoát được… thì các ngươi cũng phải ở lại!" — sợi xích cuối cùng kéo cả đội vào Hư Không'],
] };
// camera cảnh phim Lòng Hư Không: trả [fp, a, r, h] hoặc null
function abyCineShot(k, t) {
  const fp = new THREE.Vector3();
  if (k === 'bp2' || k === 'bp3') { // cận cảnh Bel'Veth, a = góc quanh nó tính từ hướng mặt
    const bel = enemies.find((o) => o.type === 'v_bel' && !o.dying);
    if (!bel) { fp.set(AISL[4].x, 3, AISL[4].z); return [fp, t * 0.05, 50, 22]; }
    const fy = bel.root.rotation.y, H = bel.def.h * (bel.model.scale.x / (bel.vm?.s0 || bel.model.scale.x));
    // bám xương đầu (anim Spell4 có chuyển động gốc: model rời khỏi e.pos)
    const hb = (bel._head ??= (() => { let h = null; bel.model.traverse((o) => { if (!h && o.isBone && /head/i.test(o.name)) h = o; }); return h || bel.model; })());
    const hp = hb.getWorldPosition(new THREE.Vector3()), at = (y) => fp.set(hp.x, Math.max(y, hp.y * 0.85), hp.z);
    if (k === 'bp2') {
      if (t < 2) { at(H * 0.62); return [fp, fy + 0.55 - t * 0.12, 11, 2.6]; }          // dưới thấp nhìn lên lúc gồng
      if (t < 4.6) { at(H * 0.5); return [fp, fy - 0.35 + (t - 2) * 0.06, 24, 4]; }   // lùi ra lúc gầm, thấy gai toả
      at(H * 0.4); return [fp, fy + 0.4 + (t - 4.6) * 0.1, 40, 17];                    // toàn cảnh Ngai
    }
    if (t < 2.4) { at(H * 0.55); return [fp, fy + 0.25 + t * 0.12, 16, 2.4]; }
    if (t < 4.8) { const u = (t - 2.4) / 2.4; at(H * (0.55 + 0.2 * u)); return [fp, fy + 0.55 + u * 0.4, 16 + u * 18, 2.5 + u * 8]; } // lùi dần khi nó to ra
    if (t < 6.3) { at(H * 0.6); return [fp, fy + 0.05, 24, 3]; }                     // chính diện, thấp: lúc nổ
    at(H * 0.5); return [fp, fy - 0.4 - (t - 6.3) * 0.08, 34, 6];
  }
  if (k === 'fall') { fp.set(AISL[1].x, 2, AISL[1].z + 10); return [fp, Math.PI * 0.9 + t * 0.05, 50 - t, 32 - t * 1.4]; }
  if (k === 'throne') {
    if (t < 5) { fp.set(ATHRONE.x, 2.2, ATHRONE.z + 5); return [fp, 0.3 + t * 0.04, 10, 4]; }
    if (t < 10) { fp.copy(ATHRONE).setY(2.6).add(new THREE.Vector3(0, 0, 4)); return [fp, 1.15 + (t - 5) * 0.04, 15, 4.5]; } // nhìn ngang: thấy cả Bel'Veth lẫn Malzahar
    if (t < 15 && KAI.root) { fp.copy(KAI.pos).setY(1.8); return [fp, 2.2 + (t - 10) * 0.08, 7, 2.8]; }
    fp.set(AISL[4].x, 3, AISL[4].z); return [fp, 0.1 + t * 0.03, 58, 28];
  }
  if (k === 'flee') {
    if (t < 5) { fp.set(AISL[4].x, 3, AISL[4].z); return [fp, t * 0.08, 52, 26]; }
    fp.copy(KAI.pos).setY(1.8); return [fp, 2.6 + t * 0.05, 7, 2.8];
  }
  if (k === 'end') { fp.copy(AGATE).setY(3); return [fp, Math.PI + 0.4 + t * 0.07, 15, 6]; }
  return null;
}
// đạo cụ cảnh phim Ngai: Malzahar quỳ, Bel'Veth hiện ra nuốt hắn, Kai'Sa xuất hiện
function propModel(id, h, at, yaw, anim) {
  const src = CREEP_GLTF[id];
  if (!src) return null;
  const m = SkeletonUtils.clone(src.scene);
  m.scale.setScalar(h / src.height);
  m.position.copy(at); m.rotation.y = yaw;
  scene.add(m);
  const P0 = { m, mixer: new THREE.AnimationMixer(m), clips: src.clips };
  propPlay(P0, anim);
  ABY.props.push(P0);
  return P0;
}
function propPlay(p, name, loop = true) {
  const c = p?.clips[name];
  if (!c) return;
  const a = p.mixer.clipAction(c);
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.play();
  if (p.act && p.act !== a) a.crossFadeFrom(p.act, 0.2, false);
  p.act = a;
}
function clearProps() { for (const p of ABY.props) { scene.remove(p.m); p.mixer.stopAllAction(); } ABY.props = []; }
function throneCine() {
  clearProps();
  const mz = propModel('malzahar', 5.6, ATHRONE.clone().add(new THREE.Vector3(0, 0, 8)), Math.PI, 'Channel');
  after(5, () => {
    const bv = propModel('belveth', 4.6 * BEL_K, ATHRONE.clone(), 0, 'Spell4');
    pillar(ATHRONE, 0xb050ff, 26, 3.5, 2.5);
    shockwave(ATHRONE, 18, 0xb050ff, 1);
    sfx('belSR', { vol: 1 });
    after(3.3, () => propPlay(bv, 'Idle1_Combat.anm'));
  });
  after(6.5, () => {
    if (!mz) return;
    propPlay(mz, 'Death', false);
    for (let i = 0; i < 6; i++) after(i * 0.2, () => zap(ATHRONE.clone().setY(3), mz.m.position.clone().setY(2.5), 0xb050ff, { width: 0.5 }));
    sfx('malDeath', { vol: 1 });
  });
  after(8.6, () => { if (mz) { boom(mz.m.position.clone().setY(2), 4, 0x8a2aff); scene.remove(mz.m); } });
  after(10, () => kaiShow(KAI_AT, 2.2));
}

// ---------- vào màn ----------
async function startAbyss() {
  if (ABY.on) return;
  ABY.on = true; ABY.ph = 'load';
  await loadAbyss();
  if (!ABY.loaded) { ABY.on = false; ABY.ph = 'off'; return; }
  enterAbyss();
  ABY.t = VC_SLIDES.fall.T;
  abySetPh('fall');
}
// mọi máy: dựng map, đưa tướng tới Bờ Vực
function enterAbyss() {
  buildAbyss();
  buildKai();
  ABY.on = true;
  abyGroup.visible = true;
  voidGroup.visible = false;
  for (const rf of VRIFTS) if (rf.fx) rf.fx.g.visible = false;
  if (VFX.gate) VFX.gate.g.visible = false;
  if (PORO.root) PORO.root.visible = false;
  if (PORO.bar) PORO.bar.visible = PORO.label.visible = false;
  for (const e of enemies) if (!e.dying && !inAbyss(e.pos)) removeQuiet(e);
  VOID.curse = null;
  VOID.queue = []; VOID.burst = []; VOID.swarmAt = -1; VOID.swarmPend = false;
  if (CHAMP) {
    if (P.state === 'dead') respawn(true);
    if (NET.on) placeAtSpawn(); else P.pos.copy(A_PAD);
    P.pos.y = 0;
    P.hp = CFG.player.hp;
    cam.yaw = 0;
    P.invT = Math.max(P.invT, 3);
    pillar(P.pos, 0xb050ff, 10, 1.4, 1);
    boom(P.pos.clone().setY(1.2), 3, 0xb050ff);
    sfx('dPortal', { vol: 0.8 });
  }
}
const abySpawnPos = () => ASPAWN[AISL[ABY.cp]?.on ? ABY.cp : 0];
function abyBanner(txt, T = 3) { banner(txt, T); if (NET.on && isHost()) netEv({ k: 'vab', txt, T }); }
// đổi giai đoạn: chủ phòng gọi abySetPh, máy khác chạy abyPhStart khi nhận trạng thái
function abySetPh(ph) {
  if (ABY.ph === ph) return;
  const prev = ABY.ph;
  ABY.ph = ph;
  abyPhStart(ph, prev);
  abySend();
}
function abyPhStart(ph, prev) {
  const cine = { fall: 'fall', throne: 'throne', flee: 'flee', won: 'end' }[ph];
  if (cine && CHAMP) startVoidCine(cine);
  if (ph === 'fall') ABY.cor = 0;
  if (ph === 'lamp') { ABY.stage = 1; ABY.cp = 0; banner('Thắp ĐÈN BĂNG LỚN — đứng gần đèn giữa đảo', 3.5); }
  if (ph === 'queen') { ABY.stage = 2; ABY.cp = 1; const L = ALAMP.find((l) => l.main); pillar(new THREE.Vector3(L.x, 0, L.z), 0x9ae8ff, 22, 2, 1.6); }
  if (ph === 'rifts') { ABY.stage = 3; ABY.cp = 2; }
  if (ph === 'ascend') { ABY.cp = 3; }
  if (ph === 'throne') { ABY.stage = 4; throneCine(); }
  if (ph === 'boss') { clearProps(); ABY.cp = 3; if (!KAI.on) kaiShow(KAI_AT, 2.2); }
  if (ph === 'flee') { ABY.cp = 0; after(5, () => kaiVo('kaiMoveVoid')); }
  if (ph === 'escape') {
    ABY.esc = 0;
    AFX.gate.g.visible = true; AFX.gate.open = 0;
    pillar(AGATE, 0x9ae8ff, 24, 3, 2.4);
    banner('CHẠY VỀ CỔNG Ở BỜ VỰC — các đảo đang sụp!', 4);
  }
  if (ph === 'won' && !ABY.end) {
    ABY.end = true;
    boom(AGATE.clone().setY(3), 5, 0x9ae8ff);
    if (!CHAMP) after(6, showAbyWin);
  }
}
const showAbyWin = () => voidOverlay(true, "Đã thoát khỏi Lòng Hư Không — Bel'Veth gục ngã, Kai'Sa ở lại canh giữ khe nứt");

// ---------- quái thường của màn ----------
function abySpawnAt(id, types, rank = null) {
  const I = AISL[id], a = Math.random() * Math.PI * 2;
  const p = new THREE.Vector3(I.x + Math.sin(a) * (I.r - 1.5), 0, I.z + Math.cos(a) * (I.r - 1.5));
  emit(p.clone().setY(0.3), { n: 6, color: 0x9a3aff, color2: 0x2affd0, speed: 2, up: 4, life: [0.4, 0.7], size: 0.4 });
  const e = makeEnemy(pick(types), p, aLv(), rank ?? (Math.random() < 0.15 ? 'elite' : null));
  e.root.rotation.y = Math.atan2(I.x - p.x, I.z - p.z);
  return e;
}
function abyTrickle(dt, ids, gap, cap, types) {
  let alive = 0;
  for (const e of enemies) if (!e.dying) alive++;
  if (alive >= cap * Math.min(2, coopCount()) || (ABY.spawnT -= dt) > 0) return;
  ABY.spawnT = gap / coopCount();
  const L = ids.filter((i) => AISL[i].on);
  if (L.length) abySpawnAt(pick(L), types);
}
const A_POOL = ['v_mite', 'v_mite', 'v_mite', 'v_grub', 'v_grub', 'v_spawn', 'v_khazix'];

// ---------- khe nứt (đảo 3): đóng đúng thứ tự ánh sáng đã chỉ ----------
function riftReveal() {
  const R = ABY.rf;
  if (!R) return;
  banner('Ghi nhớ thứ tự ánh sáng!', 2.5);
  R.ord.forEach((ri, k) => after(0.8 + k * 1.1, () => {
    const rf = ARIFT[ri];
    pillar(new THREE.Vector3(rf.x, 0, rf.z), 0xfff2a0, 18, 1.4, 1.0);
    sfx('vZap', { pos: new THREE.Vector3(rf.x, 1, rf.z), vol: 0.6 });
    if (rf.num) { abyGroup.remove(rf.num); rf.num.material.map?.dispose(); rf.num.material.dispose(); }
    const s = (rf.num = textSprite(String(k + 1), '#fff2a0'));
    s.position.set(rf.x, 7.5, rf.z); s.scale.multiplyScalar(0.8);
    abyGroup.add(s);
    after(6 - k * 1.1, () => { if (rf.num === s) s.visible = false; });
  }));
}
function riftHost(dt) {
  const R = ABY.rf;
  for (let j = 0; j < 3; j++) {
    if (R.cl[j] || R.ch[j] < RIFT_T) continue;
    R.ch = [0, 0, 0];
    const rf = ARIFT[j];
    if (j === R.ord[R.step]) {
      R.cl[j] = 1; R.step++;
      abyBanner(`Đã đóng khe nứt ${R.step}/3`, 2);
      if (R.step >= 3) {
        ABY.shards = 3; ABR[3].unl = true;
        abyBanner('MẢNH ẤN 3/3 — đường tới NGAI HƯ KHÔNG đã mở!', 4);
        for (const e of enemies) if (!e.dying && inIsle(e.pos, 3, -2)) killEnemy(e, false);
        return abySetPh('ascend');
      }
    } else {
      R.cl = [0, 0, 0]; R.step = 0; R.rv++; ABY.rv = R.rv;
      abyBanner('SAI THỨ TỰ! Khe nứt mở lại — Triều Hư Không!', 3);
      for (let k = 0; k < 10 + 2 * coopN(); k++) after(k * 0.12, () => { if (ABY.ph === 'rifts') { const p = new THREE.Vector3(rf.x + (Math.random() - 0.5) * 3, 0, rf.z + (Math.random() - 0.5) * 3); makeEnemy(k % 4 ? 'v_mite' : 'v_khazix', p, aLv()); } });
      after(3, () => { if (ABY.ph === 'rifts') riftReveal(); });
    }
  }
  // quái tràn ra từ khe còn mở
  if ((ABY.burstT -= dt) <= 0 && enemies.filter((e) => !e.dying).length < 28 * coopCount()) {
    ABY.burstT = 1.3 / coopCount();
    const open = ARIFT.filter((rf) => !R.cl[rf.i]);
    const rf = pick(open);
    if (rf) makeEnemy(pick(A_POOL), new THREE.Vector3(rf.x + (Math.random() - 0.5) * 2, 0, rf.z + (Math.random() - 0.5) * 2), aLv(), Math.random() < 0.15 ? 'elite' : null);
  }
}

// ---------- chủ phòng: điều khiển nhịp màn ----------
function abyHost(dt) {
  // cầu: mở khoá / tạm sập / sụp hẳn
  for (const B of ABR) B.on = B.unl && !B.gone && !(B.offT > gameTime);
  for (const I of AISL) I.on = !I.gone;
  // boss giữ trong đảo của mình
  for (const e of enemies) if (!e.dying && e.def.home != null && inAbyss(e.pos)) clampIsle(e.pos, e.def.home, e.def.r + 0.5);
  // quái rơi khỏi đảo (đất biến mất dưới chân)
  if ((ABY.fallChk -= dt) <= 0) {
    ABY.fallChk = 0.25;
    for (const e of enemies) if (!e.dying && !e.def.vb && e.def.ai !== 'vadd' && inAbyss(e.pos) && !(e.leap) && !abyGround(e.pos, 1)) {
      emit(e.pos.clone().setY(0.5), { n: 8, color: 0x9a3aff, speed: 3, up: -4, life: [0.4, 0.8], size: 0.5 });
      killEnemy(e, false);
    }
  }
  switch (ABY.ph) {
    case 'fall': if ((ABY.t -= dt) <= 0) abySetPh('lamp'); break;
    case 'lamp': {
      const L = ALAMP.find((l) => l.main);
      if (targetList().some((t) => t.live && horizDist(t.pos, L) < L.r)) ABY.prog += dt;
      abyTrickle(dt, [1], 0.9, 30, ABY.prog > LAMP_T * 0.5 ? [...A_POOL, 'v_reksai'] : A_POOL);
      if (ABY.prog >= LAMP_T) {
        L.on = true; ABY.shards = 1; ABR[1].unl = true;
        abyBanner('ĐÈN BĂNG LỚN ĐÃ SÁNG — Mảnh Ấn 1/3 · cầu tới Hang Nữ Hoàng đã thông!', 4);
        abySetPh('queen');
      }
      break;
    }
    case 'queen':
      if (!ABY.qSp && anyOn(2)) {
        ABY.qSp = true;
        const p = new THREE.Vector3(AISL[2].x - 6, 0, AISL[2].z - 4);
        makeEnemy('v_rq', p, aLv(), null, { maxHp: ABY_HP.v_rq * (1 + 0.8 * (coopN() - 1)) });
      }
      abyTrickle(dt, ABY.qSp ? [2] : [1, 2], ABY.qSp ? 3 : 1.6, ABY.qSp ? 10 : 18, A_POOL);
      break;
    case 'rifts':
      if (!ABY.rf && anyOn(3)) {
        const ord = [0, 1, 2].sort(() => Math.random() - 0.5);
        ABY.rf = { ord, step: 0, cl: [0, 0, 0], ch: [0, 0, 0], rv: 1 };
        ABY.rv = 1;
        riftReveal();
      }
      if (ABY.rf) {
        // chủ phòng tự đứng trong khe nứt
        if (CHAMP && P.state !== 'dead') for (const rf of ARIFT) if (!ABY.rf.cl[rf.i] && horizDist(P.pos, rf) < 2.6) ABY.rf.ch[rf.i] += dt;
        riftHost(dt);
      } else abyTrickle(dt, [2], 2, 12, A_POOL);
      break;
    case 'ascend':
      if (anyOn(4)) { ABY.t = VC_SLIDES.throne.T; abySetPh('throne'); }
      break;
    case 'throne':
      if ((ABY.t -= dt) <= 0) {
        abySetPh('boss');
        if (!ABY.bSp) { ABY.bSp = true; makeEnemy('v_bel', ATHRONE.clone(), aLv(), null, { maxHp: ABY_HP.v_bel * (1 + 0.8 * (coopN() - 1)) }); }
      }
      break;
    case 'boss': {
      const boss = enemies.find((e) => e.type === 'v_bel' && !e.dying);
      if (CHAMP && ABY.devour && P.state !== 'dead') for (const pd of APED) if (horizDist(P.pos, pd) < 2.4) ABY.ped[pd.i] += dt;
      if (boss) {
        abyTrickle(dt, [4], boss.def.p2 ? 2.2 : 3.2, 14, ['v_mite', 'v_mite', 'v_grub', 'v_spawn']);
        if (boss.def.p2 && !boss.vm && !(boss.vStunT > 0) && (ABY.floodT -= dt) <= 0) { ABY.floodT = 24; enemyAct(boss, 'vsk', { s: 'bFlood' }); }
        // cả đội gục: Bel'Veth hồi 20%
        if (!targetList().some((t) => t.ok && inAbyss(t.pos))) {
          if ((ABY.wipeT += dt) > 3) { ABY.wipeT = -20; boss.hp = Math.min(boss.maxHp, boss.hp + boss.maxHp * 0.2); abyBanner("Bel'Veth hồi phục khi cả đội gục…", 3); }
        } else if (ABY.wipeT > 0) ABY.wipeT = 0;
      }
      break;
    }
    case 'flee': if ((ABY.t -= dt) <= 0) abySetPh('escape'); break;
    case 'escape': {
      ABY.esc += dt;
      for (const [T, kind, id] of ESC_PLAN) {
        const o = kind === 'i' ? AISL[id] : ABR[id];
        if (!o.gone && ABY.esc >= T) { o.gone = true; o.warn = false; }
        else if (!o.gone && ABY.esc >= T - 4) o.warn = true;
      }
      const ahead = AISL.filter((I) => I.on && I.id > 0).map((I) => I.id);
      abyTrickle(dt, ahead, 0.75, 34, ['v_mite', 'v_mite', 'v_grub', 'v_khazix', 'v_reksai']);
      const TG = targetList().filter((t) => t.live);
      if (TG.length && TG.every((t) => horizDist(t.pos, AGATE) < 4.5)) { ABY.t = VC_SLIDES.end.T; abySetPh('won'); }
      break;
    }
  }
  if (NET.on && (ABY.sendAcc += dt) > 0.2) abySend();
}

// ---------- mạng ----------
function abySend() {
  ABY.sendAcc = 0;
  if (!NET.on || !isHost() || !ABY.on || ABY.ph === 'load') return;
  const mask = (L, f) => L.reduce((m, o, j) => m | (f(o) ? 1 << j : 0), 0);
  const R = ABY.rf;
  netEv({ k: 'vad', ph: ABY.ph, pr: r2(ABY.prog), sh: ABY.shards, im: mask(AISL, (I) => !I.gone), iw: mask(AISL, (I) => I.warn), bm: mask(ABR, (B) => B.on), bw: mask(ABR, (B) => B.warn),
    lm: mask(ALAMP, (L) => L.on), vt: r2(ABY.t), es: r2(ABY.esc), pd: ABY.ped.map(r2), dv: ABY.devour ? 1 : 0,
    ro: R ? R.ord : null, rs: R ? R.step : 0, rc: R ? R.cl : null, rh: R ? R.ch.map(r2) : null, rv: ABY.rv,
    ka: KAI.on ? 1 : 0, kx: r2(KAI.pos.x), kz: r2(KAI.pos.z), ky: r2(KAI.tyaw) });
}
async function abySync(m) {
  ABY.lastSync = m;
  if (!ABY.on) {
    ABY.on = true; ABY.ph = 'load';
    await loadAbyss();
    if (!ABY.loaded) { ABY.on = false; ABY.ph = 'off'; return; }
    m = ABY.lastSync;
    enterAbyss();
  } else if (ABY.ph === 'load') return;
  const prev = ABY.ph;
  ABY.prog = m.pr; ABY.shards = m.sh; ABY.t = m.vt; ABY.esc = m.es; ABY.ped = m.pd;
  AISL.forEach((I, j) => { I.gone = !(m.im & (1 << j)); I.on = !I.gone; I.warn = !!(m.iw & (1 << j)); });
  ABR.forEach((B, j) => { B.on = !!(m.bm & (1 << j)); B.warn = !!(m.bw & (1 << j)); if (B.on) B.unl = true; });
  ALAMP.forEach((L, j) => { L.on = !!(m.lm & (1 << j)); });
  ABY.devour = !!m.dv;
  if (m.ro) { ABY.rf ??= { ord: m.ro, step: 0, cl: [0, 0, 0], ch: [0, 0, 0] }; Object.assign(ABY.rf, { ord: m.ro, step: m.rs, cl: m.rc, ch: m.rh }); }
  if (m.rv > ABY.rvSeen && ABY.rf) { ABY.rvSeen = m.rv; riftReveal(); }
  KAI.tx = m.kx; KAI.tz = m.kz; KAI.tyaw = m.ky;
  if (m.ka && !KAI.on && m.ph !== 'throne') kaiShow(new THREE.Vector3(m.kx, 0, m.kz), m.ky);
  if (m.ph !== prev) { ABY.ph = m.ph; abyPhStart(m.ph, prev); }
}
function abyNetEvent(m) {
  switch (m.k) {
    case 'vad': if (!isHost()) abySync(m); break;
    case 'vak': if (!isHost() && ABY.on && KSK[m.s]) KSK[m.s](m); break;
    case 'vab': if (!isHost()) banner(m.txt, m.T || 3); break;
    case 'vac': if (ABY.on) cookieAby(m); break;
    case 'var': if (isHost() && ABY.rf && !ABY.rf.cl[m.j]) ABY.rf.ch[m.j] += m.d; break;   // khách đứng trong khe nứt
    case 'vap': if (isHost() && ABY.devour) ABY.ped[m.j] += m.d; break;                   // khách đứng trên Bệ Ấn
  }
}

// ---------- Bánh Quy Băng (phím F): Vua Poro ném vào từ ngoài ấn, cả đội −35 Ăn Mòn ----------
const abyCookieCost = () => 400 + 150 * ABY.stage;
function abyCookie() {
  if (!abyActive() || !CHAMP || P.state === 'dead' || gameTime < ABY.ckT) return;
  const c = abyCookieCost();
  if (PR.gold < c) return banner(`Cần ${c} vàng cho Bánh Quy Băng`, 1.2);
  addGold(-c);
  ABY.ckT = gameTime + 6;
  const m = { x: r2(P.pos.x), z: r2(P.pos.z) };
  cookieAby(m);
  netEv({ k: 'vac', ...m });
  sfx('pBuy', { vol: 0.7 });
}
function cookieAby(m) {
  const to = new THREE.Vector3(m.x, 1.5, m.z);
  lob(to.clone().add(new THREE.Vector3(0, 30, 6)), to, 1.0, 0xbfefff, 0.6, () => {
    boom(to, 3, 0xbfefff);
    emit(to, { type: 'star', n: 24, color: 0xffd080, color2: 0x9ae8ff, speed: 8, up: 4, life: [0.5, 1], size: 0.4, drag: 2 });
    sfx('vHeal', { pos: to.clone(), vol: 0.7 });
    if (CHAMP && inAbyss(P.pos)) { ABY.cor = Math.max(0, ABY.cor - 35); toast('Bánh Quy Băng: −35 Ăn Mòn', '#bfefff'); }
  }, { h: 2 });
}

// ---------- Ăn Mòn (riêng tướng của mình) ----------
function abyHurtCor(dmg) { if (abyActive() && inAbyss(P.pos)) abyCorAdd(Math.max(0.5, (25 * dmg) / CFG.player.hp)); }
const inLight = (p) => ALAMP.some((L) => L.on && horizDist(p, L) < L.r);
function abyCorTick(dt) {
  if (!CHAMP || P.state === 'dead' || !inAbyss(P.pos) || VC.on || !abyActive()) return;
  if (inLight(P.pos)) ABY.cor = Math.max(0, ABY.cor - 10 * dt);
  else ABY.cor = Math.min(100, ABY.cor + (1 + (ABY.devour ? 3 : 0)) * dt);
  if (ABY.cor >= 50 && P.hp > CFG.player.hp * 0.15) P.hp -= CFG.player.hp * 0.006 * dt; // Ăn Mòn cao: mất máu dần (không tự giết)
  if (ABY.cor >= 100) { // Bùng Hư Không
    ABY.cor = 45;
    boom(P.pos.clone().setY(1.2), 3.5, 0xb050ff);
    shockwave(P.pos, 6, 0xb050ff, 0.6);
    sfx('belSR2', { vol: 0.8 });
    banner('BÙNG HƯ KHÔNG!', 2);
    const inv = P.invT; P.invT = 0;
    hurtPlayer(CFG.player.hp * 0.25, { stun: 1.8 });
    P.invT = Math.max(P.invT, inv);
  }
}
// rơi khỏi đảo: mất máu + Ăn Mòn, kéo về đảo gần nhất còn trụ
function abyFall() {
  P.abyFall = false;
  if (P.state === 'dead') return;
  let best = AISL[0], bd = Infinity;
  for (const I of AISL) { if (!I.on) continue; const d = horizDist(P.pos, I) - I.r; if (d < bd) { bd = d; best = I; } }
  emit(P.pos.clone().setY(0.5), { n: 20, color: 0x9a3aff, color2: 0xffffff, speed: 4, up: -6, life: [0.4, 0.9], size: 0.5 });
  const to = new THREE.Vector3(best.x, 0, best.z).add(new THREE.Vector3(P.pos.x - best.x, 0, P.pos.z - best.z).setLength(Math.max(0, best.r - 3)));
  P.pos.copy(to); P.pos.y = 0;
  boom(P.pos.clone().setY(1.2), 2.4, 0xb050ff);
  pillar(P.pos, 0xb050ff, 8, 1, 0.7);
  sfx('dPortal', { vol: 0.6 });
  banner('Rơi xuống Hư Không!', 1.5);
  P.hp -= CFG.player.hp * (ABY.ph === 'escape' ? 0.45 : 0.3);
  abyCorAdd(20);
  P.invT = Math.max(P.invT, 1.2);
  if (P.hp <= 0 && !tryRevive()) die();
}

// ---------- mỗi frame (mọi máy) ----------
function updateAbyss(dt) {
  if (!ABY.on || ABY.ph === 'load') return;
  const t = gameTime;
  abyGroup.visible = CHAMP ? inAbyss(P.pos) || VC.on : true;
  // đảo: cảnh báo đỏ / sụp xuống
  for (const I of AISL) {
    I.lb.visible = !VC.on; // nhãn tên đảo: ẩn lúc chiếu phim
    I.rim.material.color.setHex(I.warn ? 0xff3a3a : 0x9a3aff);
    I.rim.material.opacity = I.warn ? 0.5 + 0.4 * Math.sin(t * 14) : 0.4 + 0.1 * Math.sin(t * 2 + I.id);
    if (I.warn && Math.random() < 0.4) emit(new THREE.Vector3(I.x + (Math.random() - 0.5) * I.r * 1.6, 0.2, I.z + (Math.random() - 0.5) * I.r * 1.6), { type: 'smoke', n: 1, color: 0x5a3a6a, speed: 1, up: 2, life: [0.5, 1], size: 1, sizeEnd: 2, alpha: 0.5 });
    if (I.gone) {
      if (I.g.visible) { I.sinkT += dt; I.g.position.y = -I.sinkT * I.sinkT * 8; I.g.rotation.z = I.sinkT * 0.1; if (I.sinkT > 5) I.g.visible = false; if (I.sinkT < dt * 1.5) { shake(0.4); sfx('dRumble', { pos: new THREE.Vector3(I.x, 0, I.z), vol: 1 }); } }
    } else if (I.warn) I.g.position.y = Math.sin(t * 30) * 0.05;
  }
  // cầu: sáng dần khi bật, mờ (gạch đứt) khi chưa thông
  for (const B of ABR) {
    B.k += ((B.on ? 1 : B.gone ? 0 : 0.12) - B.k) * Math.min(1, dt * 4);
    const U = B.g.userData;
    U.deck.material.opacity = (B.warn ? 0.2 + 0.2 * Math.sin(t * 14) : 0.3) * B.k;
    U.edge.opacity = 0.9 * B.k;
    U.edge.color.setHex(B.warn ? 0xff6a6a : 0x9ae8ff);
    B.g.visible = B.k > 0.02;
  }
  // Đèn Băng
  for (const L of ALAMP) {
    const lit = L.on ? 1 : L.main && ABY.ph === 'lamp' ? Math.min(1, ABY.prog / LAMP_T) * 0.6 : 0;
    L.k += (lit - L.k) * Math.min(1, dt * 3);
    const M = L.m;
    M.cry.material.emissiveIntensity = 0.15 + 1.2 * L.k;
    M.halo.material.opacity = 0.1 + 0.9 * L.k;
    M.ring.material.opacity = (0.15 + 0.45 * L.k) * (0.85 + 0.15 * Math.sin(t * 2 + L.i));
    M.disc.material.opacity = 0.1 * L.k;
    M.cry.rotation.y += dt * (0.4 + L.k);
    if (L.main && ABY.ph === 'lamp' && Math.random() < 0.3) emit(new THREE.Vector3(L.x, 2.8, L.z), { n: 1, color: 0x9ae8ff, speed: 1.5, up: 1, life: [0.4, 0.8], size: 0.35 });
  }
  // khe nứt
  for (const rf of ARIFT) {
    const closed = ABY.rf?.cl?.[rf.i];
    rf.fx.u.t.value += dt; rf.fx.ring.rotation.z += dt * 0.6;
    rf.fx.g.visible = !closed;
    rf.crack.material.opacity = closed ? 0.15 : 0.5 + 0.1 * Math.sin(t * 3 + rf.i);
    const ch = ABY.rf?.ch?.[rf.i] || 0;
    rf.ring.material.color.setHex(closed ? 0x7dffb0 : 0xff9af0);
    rf.ring.material.opacity = closed ? 0.5 : 0.3 + 0.5 * Math.min(1, ch / RIFT_T);
    if (!closed && ABY.ph === 'rifts' && Math.random() < 0.2) emit(new THREE.Vector3(rf.x, 0.3, rf.z), { n: 1, color: 0x9a3aff, color2: 0x2affd0, speed: 1, up: 3, life: [0.5, 1], size: 0.4 });
  }
  // Bệ Ấn
  for (const pd of APED) {
    const k = Math.min(1, (ABY.ped[pd.i] || 0) / PED_T), M = pd.m;
    M.ring.material.opacity = ABY.devour ? 0.4 + 0.3 * Math.sin(t * 6) : 0.2;
    M.rune.material.opacity = 0.2 + 0.6 * k;
    M.beam.material.opacity = ABY.devour ? 0.08 + 0.35 * k : 0;
    M.rune.rotation.z += dt * (0.5 + 2 * k);
  }
  if (AFX.pad) AFX.pad.material.opacity = 0.55 + Math.sin(t * 2) * 0.15;
  // trang trí động
  if (abyGroup.visible) {
    if (AFX.fallTex) AFX.fallTex.offset.y += dt * 0.45;
    if (AFX.motes) { AFX.motes.rotation.y += dt * 0.012; AFX.motes.position.y = Math.sin(t * 0.3) * 1.5; }
    if (AFX.orbit) AFX.orbit.rotation.y += dt * 0.025;
    for (const r of AFX.runes) r.rotation.z += dt * 0.04;
    const E = AFX.eye;
    if (E) {
      E.position.copy(camera.position).add(EYE_OFF);
      const U = E.userData, bel = ABY.ph === 'boss' && enemies.find((o) => o.type === 'v_bel' && !o.dying);
      const hot = bel ? (bel.def.p3 ? 1 : bel.def.p2 ? 0.6 : 0.3) : 0; // mắt mở to dần theo pha Bel'Veth
      U.iris.scale.setScalar(58 * (1 + 0.06 * Math.sin(t * 1.3)) * (1 + hot * 0.25));
      U.iris.material.color.setHex(hot >= 1 ? 0xff5ad0 : 0xff70e0);
      U.ring.material.rotation += dt * 0.08;
      const blink = (t % 9) < 0.25 ? Math.abs(Math.sin(((t % 9) / 0.25) * Math.PI)) : 0;
      U.pupil.scale.set(10 + hot * 8, 40 * (1 - blink * 0.9), 1);
    }
  }
  const G = AFX.gate;
  if (G?.g.visible) { G.open = Math.min(1, G.open + dt * 0.8); G.u.t.value += dt; G.ring.rotation.z += dt * 0.5; G.g.scale.setScalar(Math.max(0.001, G.open * 1.5)); }
  for (const p of ABY.props) p.mixer.update(dt);
  updateKai(dt);
  if (baseAuth()) { abyHost(dt); kaiThink(dt); }
  if (!CHAMP) return;
  if (P.abyFall) { if (P.state !== 'air') abyFall(); else P.abyFall = false; }
  else if (inAbyss(P.pos) && P.state !== 'air' && P.state !== 'dead' && !abyGround(P.pos, 0.8)) abyFall();
  abyCorTick(dt);
  // khách: báo chủ phòng mình đang đứng trong khe nứt / trên Bệ Ấn
  if (NET.on && !isHost() && P.state !== 'dead') {
    if (ABY.ph === 'rifts' && ABY.rf) for (const rf of ARIFT) if (!ABY.rf.cl?.[rf.i] && horizDist(P.pos, rf) < 2.6 && (ABY.sendR += dt) >= 0.25) { netEv({ k: 'var', j: rf.i, d: r2(ABY.sendR) }); ABY.sendR = 0; }
    if (ABY.devour) for (const pd of APED) if (horizDist(P.pos, pd) < 2.4 && (ABY.sendP += dt) >= 0.25) { netEv({ k: 'vap', j: pd.i, d: r2(ABY.sendP) }); ABY.sendP = 0; }
  }
  if (P.state !== 'dead' && horizDist(P.pos, A_PAD) < 4.4 && P.hp < CFG.player.hp) healP(CFG.player.hp * BASE.fountainHeal * dt);
}

// debug (chủ phòng): nhảy tới giai đoạn — GAME.abySkip('lamp' | 'queen' | 'rifts' | 'ascend' | 'boss' | 'escape')
async function abySkip(ph) {
  if (!ABY.on) await startAbyss();
  if (VC.on) endVoidCine();
  const unl = { queen: 1, rifts: 2, ascend: 3, boss: 3, escape: 3 }[ph] || 0;
  for (let j = 1; j <= unl; j++) ABR[j].unl = true;
  ABY.shards = Math.min(3, unl);
  if (unl >= 1) ALAMP.find((l) => l.main).on = true;
  const to = { lamp: 1, queen: 2, rifts: 3, ascend: 3, boss: 4, escape: 4 }[ph];
  if (to != null && CHAMP) P.pos.set(AISL[to].x, 0, AISL[to].z + AISL[to].r * 0.6);
  if (ph === 'boss') { ABY.ph = 'throne'; ABY.t = 0.01; ABY.stage = 4; }
  else if (ph === 'escape') { ABY.ph = 'flee'; ABY.t = 0.01; ABY.stage = 4; if (!KAI.on) kaiShow(KAI_AT, 2.2); }
  else abySetPh(ph);
}

// ---------- HUD ----------
let abyHud = null, abyVig = null, abyAcc = 0;
function updateAbyssHud(dt) {
  if ((abyAcc += dt) < 0.1) return;
  abyAcc = 0;
  const show = ABY.on && CHAMP && inAbyss(P.pos) && !VC.on && ABY.ph !== 'load';
  if (!abyHud) {
    if (!show) return;
    abyHud = document.createElement('div');
    abyHud.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);width:480px;text-align:center;font-size:13px;text-shadow:0 1px 3px #000;pointer-events:none';
    $('hud').appendChild(abyHud);
    abyVig = document.createElement('div');
    abyVig.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1;transition:opacity .3s';
    document.body.appendChild(abyVig);
  }
  abyVig.style.opacity = show ? Math.min(1, ABY.cor / 100) : 0;
  abyVig.style.background = `radial-gradient(ellipse at center, transparent ${ABY.cor >= 50 ? 45 : 60}%, rgba(110,20,190,.75) 100%)`;
  if (!show) { abyHud.innerHTML = ''; return; }
  const ph = ABY.ph;
  let st = '';
  if (ph === 'lamp') st = `Thắp Đèn Băng Lớn: ${Math.min(100, Math.round((ABY.prog / LAMP_T) * 100))}% — đứng gần đèn giữa đảo`;
  else if (ph === 'queen') st = ABY.qSp ? "Hạ Rek'Sai Nữ Hoàng" : 'Qua cầu tới HANG NỮ HOÀNG';
  else if (ph === 'rifts') {
    const R = ABY.rf;
    st = R ? `Đóng khe nứt theo thứ tự đã chỉ: ${R.step}/3 — đứng trong khe ${RIFT_T}s` : 'Qua cầu dài tới ĐẢO KHE NỨT';
    const here = R && ARIFT.find((rf) => !R.cl?.[rf.i] && horizDist(P.pos, rf) < 2.6);
    if (here) st += ` · đang đóng: ${Math.min(100, Math.round(((R.ch?.[here.i] || 0) / RIFT_T) * 100))}%`;
  } else if (ph === 'ascend') st = 'Tới NGAI HƯ KHÔNG';
  else if (ph === 'boss') st = "Hạ Bel'Veth — Kai'Sa chiến đấu cùng bạn";
  else if (ph === 'escape') { const nx = ESC_PLAN.find(([T, kd, id]) => !(kd === 'i' ? AISL[id] : ABR[id]).gone); st = `CHẠY VỀ CỔNG! ${nx ? `Sụp tiếp sau ${Math.max(0, Math.ceil(nx[0] - ABY.esc))}s` : ''} · còn ${Math.max(0, Math.round(horizDist(P.pos, AGATE)))}m`; }
  const sh = '◆'.repeat(ABY.shards) + '◇'.repeat(3 - ABY.shards);
  const c = ABY.cor, cc = c >= 75 ? '#ff6af0' : c >= 50 ? '#d080ff' : '#a890ff';
  let html = `<div style="color:#e0c8ff;font-weight:700">${st}</div>`
    + `<div style="display:flex;justify-content:space-between;font-weight:700;margin-top:4px"><span style="color:${cc}">ĂN MÒN ${Math.round(c)}${c >= 50 ? ' — +20% sát thương, mất máu dần' : ''}${inLight(P.pos) ? ' <span style="color:#9ae8ff">· trong ánh sáng</span>' : ''}</span><span style="color:#bfe8ff">Mảnh Ấn ${sh}</span></div>`
    + `<div style="position:relative;height:11px;background:#000a;border:1px solid #fff4;border-radius:3px;overflow:hidden"><div style="height:100%;width:${c.toFixed(1)}%;background:linear-gradient(#e0a0ff,#6a1aaa)"></div><div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:#fff8"></div></div>`;
  const boss = enemies.find((e) => e.def.vb && !e.dying && inAbyss(e.pos));
  if (boss) {
    const b = Math.max(0, boss.hp / boss.maxHp) * 100;
    html += `<div style="display:flex;justify-content:space-between;font-weight:700;margin-top:6px"><span style="color:#c9a0ff">${VNAME[boss.type]}</span><span>${Math.ceil(Math.max(0, boss.hp)).toLocaleString()}</span></div>`
      + `<div style="height:11px;background:#000a;border:1px solid #fff4;border-radius:3px;overflow:hidden"><div style="height:100%;width:${b.toFixed(1)}%;background:linear-gradient(#c080ff,#5a1a9a);${boss.vImmT > 0 || boss.vShield ? 'filter:grayscale(.7) brightness(1.4)' : ''}"></div></div>`;
    const ms = vmStatus(boss);
    if (ms) html += `<div style="color:#ffb0f0;font-weight:700;margin-top:2px">${ms}</div>`;
  }
  if (abyActive()) html += `<div style="margin-top:4px;color:${PR.gold >= abyCookieCost() ? '#ffd166' : '#aaa'}">F: Bánh Quy Băng (cả đội −35 Ăn Mòn) — ${abyCookieCost()} vàng</div>`;
  if (abyHud.innerHTML !== html) abyHud.innerHTML = html;
}

P.pos.copy(BASE.spawn); // vào game ở bệ hồi sinh, nhìn về phía quái (-z)

// =====================================================================
//  TIẾN TRIỂN: lên cấp 1–20 · Lõi Công Nghệ ở cấp 5/10/15/20 · vàng + Cửa hàng (phím P)
//  Tên + icon lõi lấy từ op.gg (ARAM: Hỗn Loạn); hiệu ứng chuyển thể cho game PvE này.
//  Chỉ số đều là % của game (sát thương gốc mỗi tướng khác nhau nên không dùng SMCK):
//    dmg mọi sát thương · atk đòn đánh · skill kỹ năng · as tốc đánh · crit tỉ lệ chí mạng · critDmg
//    hp máu tối đa · ms tốc chạy · ls hút máu đòn đánh · omni hút máu toàn phần · dr giảm sát thương nhận
//    haste điểm hồi kỹ năng (haste_r / haste_jump: riêng 1 ô) · regen %máu/giây · range tầm đánh · healAmp
// =====================================================================
const MAX_LV = 20;
const AUG_AT = { 5: 1, 10: 4, 15: 8, 20: 8 }; // cấp -> bậc lõi: 1 Bạc · 4 Vàng · 8 Kim Cương
const xpNeed = (lv) => 30 + 20 * lv;          // exp từ cấp lv lên lv+1 (cấp 20 ≈ đợt 11)
const PER_LV = { dmg: 5, hp: 6 };             // mỗi cấp: +5% sát thương, +6% máu
const GOLD = { start: 500, perKill: 2, wave: (n) => 60 + 25 * n, perSec: 2 }; // vàng/quái = score × perKill
const TIER = { 1: { name: 'Bạc', color: '#c8d4e0' }, 4: { name: 'Vàng', color: '#ffcc4d' }, 8: { name: 'Kim Cương', color: '#c58cff' } };
const AUG_ICON = 'https://opgg-static.akamaized.net/meta/images/lol/latest/aram-augment/';
let DDV = '14.24.1'; // phiên bản Data Dragon (icon trang bị), lấy bản mới nhất lúc chạy
fetch('https://ddragon.leagueoflegends.com/api/versions.json').then((r) => r.json()).then((v) => { if (v?.[0]) DDV = v[0]; }).catch(() => {});
const itemIcon = (id) => `https://ddragon.leagueoflegends.com/cdn/${DDV}/img/item/${id}.png`;
const STAT_NAMES = { dmg: 'Sát thương', atk: 'ST đòn đánh', skill: 'ST kỹ năng', as: 'Tốc độ đánh', crit: 'Tỉ lệ chí mạng', critDmg: 'ST chí mạng', hp: 'Máu tối đa', ms: 'Tốc chạy', ls: 'Hút máu', omni: 'Hút máu toàn phần', dr: 'Giảm ST nhận', haste: 'Điểm hồi kỹ năng', regen: '%Máu hồi/giây', range: 'Tầm đánh', healAmp: 'Hồi máu & khiên' };

const PR = { lv: 1, xp: 0, gold: GOLD.start, goldAcc: 0, items: [], augs: [], bonus: {}, queue: [], offer: null, rerolls: 0, rerollBuys: 0, augBuys: 0, itemLv: {}, t: {}, base: null, gaReady: 0 };
let ST = Object.fromEntries(Object.keys(STAT_NAMES).map((k) => [k, 0])); // chỉ số tổng (cấp + đồ + lõi)
let HIT_SRC = 'skill'; // nguồn sát thương đang xử lý: atk (đòn đánh) | skill | aug (lõi/trang bị, không kích hoạt lõi khác)
function withSrc(src, fn) { const p = HIT_SRC; HIT_SRC = src; try { return fn(); } finally { HIT_SRC = p; } }
const hasAug = (k) => PR.augs.includes(k);
const hasItem = (id) => PR.items.includes(id);
const pct = (k) => (ST[k] || 0) / 100;
// sát thương 1 đòn đánh hiện tại: thước đo cho sát thương của lõi / trang bị
const AD = () => (PR.base?.dmg || CFG.attack.damage) * (1 + pct('dmg') + pct('atk'));
// hồi chiêu riêng của lõi: trả true nếu sẵn sàng (và bắt đầu đếm lại)
function ready(key, cd) { if ((PR.t[key] ?? -1e9) > gameTime) return false; PR.t[key] = gameTime + cd; return true; }
const until = (key) => (PR.t[key] ?? 0) > gameTime;
function nearEnemies(pos, r, n = 99, skip = null) {
  return enemies.filter((e) => !e.dying && e !== skip && horizDist(e.pos, pos) < r + e.def.r)
    .sort((a, b) => horizDist(a.pos, pos) - horizDist(b.pos, pos)).slice(0, n);
}
const chest = (e) => e.pos.clone().setY(e.pos.y + e.baseY);
function augMissile(from, e, dmg, color = 0xff9a3a, o = {}) {
  spawnProj({ owner: 'player', kind: 'aug', pos: from.clone(), dir: chest(e).sub(from).normalize(), speed: 28, radius: 0.13, dmg, color, homing: e, range: 60, ...o });
}
// % máu quái cho lõi / trang bị: rồng (boss) tính như quái tối đa 2500 máu, tránh xoá máu boss quá nhanh
const pctHp = (e, f, cur = false) => f * Math.min(cur ? e.hp : e.maxHp, e.def.boss || e.def.vb ? 2500 : Infinity);
function augHit(e, dmg, crit = false, label = '') { withSrc('aug', () => damageEnemy(e, dmg, crit, label)); }
// zap (tia sét) nằm ở phần VFX phía trên
function burn(e, dps, T, stack = false) {
  const cur = e.burn?.t > 0 ? e.burn.dps : 0;
  e.burn = { dps: stack ? cur + dps : Math.max(cur, dps), t: T, acc: e.burn?.acc || 0 };
}
function healP(n) {
  if (P.state === 'dead' || !(n > 0)) return;
  n *= 1 + pct('healAmp');
  const max = CFG.player.hp, over = P.hp + n - max;
  P.healFx = (P.healFx || 0) + Math.min(n, max - P.hp); // VFX hồi máu (updateStatusFx)
  P.hp = Math.min(max, P.hp + n);
  if (over > 0 && hasItem(3072)) addShield(Math.min(over, max * 0.25 - (P.shield || 0)), 6); // Huyết Kiếm: hồi thừa -> khiên
}
function addShield(v, T) {
  if (!(v > 0)) return;
  P.shield = (P.shield || 0) + v * (1 + pct('healAmp'));
  P.shieldT = Math.max(P.shieldT || 0, T);
}
function statPacks(n, tier) {
  const PACK = { dmg: 6, as: 10, crit: 8, hp: 10, ms: 5, haste: 10, omni: 4 };
  const mult = { 1: 1, 4: 1.6, 8: 2.5 }[tier], got = [];
  for (let i = 0; i < n; i++) {
    const k = Object.keys(PACK)[(Math.random() * 7) | 0], v = Math.round(PACK[k] * mult);
    PR.bonus[k] = (PR.bonus[k] || 0) + v;
    got.push(`+${v}% ${STAT_NAMES[k]}`);
  }
  toast(got.join(' · '), TIER[tier].color);
}
function grantRandomAug(tier) {
  const pool = Object.keys(AUGS).filter((k) => (!tier || AUGS[k].r === tier) && !hasAug(k) && !AUGS[k].meta && augAllowed(k));
  if (pool.length) pickAug(pool[(Math.random() * pool.length) | 0], true);
}

// ---------- Lõi Công Nghệ ----------
// st: chỉ số cố định · dyn(): chỉ số theo tình huống · onHit(e, dmg, crit, src) · onCast(slot) · onKill(e)
// onHurt(dmg) -> dmg mới · afterHurt() · onDeath() · update(dt) · onPick() · dmgMult(e)
const AUGS = {
  // ===== BẠC =====
  deft: { n: 'Khéo Léo', r: 1, icon: 'Deft_small.png', d: '+50% Tốc độ đánh.', st: { as: 50 } },
  blunt: { n: 'Vũ Lực', r: 1, icon: 'BluntForce_small.png', d: '+20% Sát thương.', st: { dmg: 20 } },
  scoped: { n: 'Lắp Kính Nhắm', r: 1, icon: 'ScopedWeapons_small.png', d: '+25% Tầm đánh (cận chiến +12%).', st: { range: 25 } },
  typhoon: { n: 'Bão Tố', r: 1, icon: 'Typhoon_small.png', d: 'Đòn đánh bắn thêm 1 tên lửa vào quái gần mục tiêu, gây 30% sát thương.',
    onHit: (e, dmg, c, src) => { if (src !== 'atk') return; const o = nearEnemies(e.pos, 12, 1, e)[0]; if (o) augMissile(chest(e), o, dmg * 0.3, 0x9fe8ff); } },
  zealot: { n: 'Cuồng Tín', r: 1, icon: 'Zealot_small.png', d: '+20% Chí mạng và +15% Tốc độ đánh.', st: { crit: 20, as: 15 } },
  legday: { n: 'Ngày Tập Chân', r: 1, icon: 'LegDay_small.png', d: '+15% Tốc chạy.', st: { ms: 15 } },
  goredrink: { n: 'Chùy Hấp Huyết', r: 1, icon: 'GoreDrink_small.png', d: '12% Hút máu toàn phần (mọi sát thương).', st: { omni: 12 } },
  heavy: { n: 'Đánh Nhừ Tử', r: 1, icon: 'HeavyHitter_small.png', d: '+25% Sát thương đòn đánh.', st: { atk: 25 } },
  mind: { n: 'Ý Thức Thắng Vật Chất', r: 1, icon: 'MindToMatter_small.png', d: '+25% Máu tối đa.', st: { hp: 25 } },
  techsoul: { n: 'Linh Hồn Công Nghệ', r: 1, icon: 'InfernalSoul_small.png', d: 'Mỗi 4 giây, đòn trúng phóng sét lan tới 3 quái, gây 60% sát thương đòn đánh và làm chậm.',
    onHit: (e, d, c, src) => {
      if (!ready('tech', 4)) return;
      let prev = chest(e);
      for (const o of [e, ...nearEnemies(e.pos, 8, 2, e)]) { zap(prev, chest(o)); prev = chest(o); lightFlash(prev, 0x9fe8ff, 20, 5, 0.2); o.slowT = Math.max(o.slowT, 1.2); augHit(o, AD() * 0.6); }
      sfx('pZap', { vol: 0.6 });
    } },
  homeguard: { n: 'Vệ Quân', r: 1, icon: 'Homeguard_small.png', d: '+40% Tốc chạy khi không nhận sát thương trong 4 giây.', dyn: () => ({ ms: gameTime - P.lastHurt > 4 ? 40 : 0 }) },
  escape: { n: 'Kế Hoạch Đào Tẩu', r: 1, icon: 'EscapePlan_small.png', d: 'Khi máu dưới 35%: nhận khiên 30% máu tối đa và +80% tốc chạy trong 3 giây (hồi 60 giây).',
    afterHurt: () => { if (P.hp < CFG.player.hp * 0.35 && ready('escape', 60)) { addShield(CFG.player.hp * 0.3, 3); PR.t.escMs = gameTime + 3; toast('Kế Hoạch Đào Tẩu!', '#c8d4e0'); shockwave(P.pos, 3, 0x8fd0ff, 0.5); magicBurst(P.pos.clone().setY(1.2), 0x8fd0ff, 1.2); } },
    dyn: () => ({ ms: until('escMs') ? 80 : 0 }) },
  dive: { n: 'Cảm Tử Quân', r: 1, icon: 'DiveBomber_small.png', d: 'Khi gục, phát nổ gây sát thương bằng 25% máu tối đa của quái xung quanh (8m).',
    onDeath: () => { boom(P.pos.clone().setY(1), 8, 0xff5a2a); fireBurst(P.pos.clone().setY(1.5), 3); pillar(P.pos, 0xff7a2a, 8, 2.5, 0.7); sfx('boom'); for (const e of nearEnemies(P.pos, 8)) augHit(e, pctHp(e, 0.25), true); } },
  juiced: { n: 'Tăng Lực', r: 1, icon: 'Juiced_small.png', d: 'Đòn đánh gây thêm 15% sát thương phép (có thể chí mạng).',
    onHit: (e, d, crit, src) => { if (src !== 'atk') return; augHit(e, AD() * 0.15 * (crit ? 2 : 1), crit); glow(chest(e), 0xb07aff, crit ? 1.6 : 1, 0.15); } },
  infernal: { n: 'Linh Hồn Hỏa Ngục', r: 1, icon: 'InfernalSoul_small.png', d: 'Đòn đánh và kỹ năng gây thêm 1 vụ nổ lửa 35% sát thương lên mỗi quái (2 giây/quái).',
    onHit: (e) => { if (gameTime < (e.infT || 0)) return; e.infT = gameTime + 2; fireBurst(chest(e), 1.1); shockwave(e.pos, e.def.r + 1.2, 0xff6a1a, 0.35); augHit(e, AD() * 0.35); } },
  stats: { n: 'Tăng Chỉ Số!', r: 1, icon: 'Stats_small.png', d: 'Nhận ngay 2 gói chỉ số ngẫu nhiên.', onPick: () => statPacks(2, 1) },
  erosion: { n: 'Xói Mòn', r: 1, icon: 'Erosion_small.png', d: 'Mỗi lần gây sát thương, quái nhận thêm 1.5% sát thương trong 4 giây (tối đa 20 cộng dồn).',
    onHit: (e) => { e.shred = { n: Math.min(20, (e.shred?.t > 0 ? e.shred.n : 0) + 1), t: 4 }; } },
  tankit: { n: 'Chiến Hoặc Chuồn', r: 1, icon: 'TankItOrLeaveIt_small.png', d: '+25% Chí mạng. Có cơ hội bằng tỉ lệ chí mạng (tối đa 50%) giảm 20% sát thương nhận vào.', st: { crit: 25 },
    onHurt: (d) => (Math.random() < Math.min(0.5, CFG.attack.critChance + pct('crit')) ? d * 0.8 : d) },
  firefox: { n: 'Lửa Hồ Ly', r: 1, icon: 'Firfox_small.png', d: 'Mỗi 7 giây khi có quái gần: phóng 3 ngọn lửa (40% sát thương mỗi ngọn) và +25% tốc chạy 2 giây.',
    update: () => {
      const t = nearEnemies(P.pos, 16, 3);
      if (!t.length || !ready('fox', 7)) return;
      for (let i = 0; i < 3; i++) after(i * 0.12, () => { const o = t[i % t.length]; if (!o.dying) augMissile(P.pos.clone().setY(2), o, AD() * 0.4, 0x66ccff, { speed: 20 }); });
      PR.t.foxMs = gameTime + 2;
    },
    dyn: () => ({ ms: until('foxMs') ? 25 : 0 }) },

  // ===== VÀNG =====
  soulsiphon: { n: 'Hút Hồn', r: 4, icon: 'SoulSiphon_small.png', d: '+25% Chí mạng. Đòn chí mạng hồi máu bằng 12% sát thương gây ra.', st: { crit: 25 },
    onHit: (e, dmg, crit, src) => { if (crit && src === 'atk') healP(dmg * 0.12); } },
  rhythm: { n: 'Nhịp Điệu Chí Mạng', r: 4, icon: 'CriticalRhythm_small.png', d: '+25% Chí mạng. Mỗi đòn chí mạng +6% tốc đánh trong 4 giây (tối đa 10 cộng dồn).', st: { crit: 25 },
    onHit: (e, d, crit, src) => { if (!crit || src !== 'atk') return; PR.t.rhN = until('rhT') ? Math.min(10, (PR.t.rhN || 0) + 1) : 1; PR.t.rhT = gameTime + 4; },
    dyn: () => ({ as: until('rhT') ? 6 * PR.t.rhN : 0 }) },
  stillhere: { n: 'Vẫn Ở Đây', r: 4, icon: 'a4b135496639e9d0.png', d: 'Mỗi 1% máu đã mất: +1% tốc đánh và +0.35% hút máu.',
    dyn: () => { const m = (1 - P.hp / CFG.player.hp) * 100; return { as: m, ls: m * 0.35 }; } },
  itscrit: { n: 'Chí Mạng Đấy', r: 4, icon: 'ItsCritical_small.png', d: '+50% Chí mạng.', st: { crit: 50 } },
  excited: { n: 'Hưng Phấn!', r: 4, icon: 'GetExcited_small.png', d: 'Hạ quái: +60% tốc chạy và +15% tốc đánh trong 4 giây.',
    onKill: () => { PR.t.exc = gameTime + 4; }, dyn: () => (until('exc') ? { ms: 60, as: 15 } : {}) },
  recursion: { n: 'Đệ Quy', r: 4, icon: 'Recursion_small.png', d: '+60 Điểm hồi kỹ năng (Q, E, Space, R hồi nhanh hơn 60%).', st: { haste: 60 } },
  statsx: { n: 'Bội Thu Chỉ Số!', r: 4, icon: 'StatsOnStats_small.png', d: 'Nhận ngay 3 gói chỉ số loại Vàng.', onPick: () => statPacks(3, 4) },
  donation: { n: 'Quyên Góp', r: 4, icon: 'Donation_small.png', d: 'Nhận 1750 vàng. Cảm ơn mọi người! :)', onPick: () => addGold(1750, true) },
  critmissile: { n: 'Tên Lửa Chí Mạng', r: 4, icon: 'CriticalMissile_small.png', d: '+25% Chí mạng. Đòn chí mạng bắn thêm 2 hỏa tiễn (30% sát thương mỗi quả).', st: { crit: 25 },
    onHit: (e, d, crit, src) => { if (!crit || src !== 'atk') return; const t = [e, ...nearEnemies(e.pos, 10, 2, e)]; for (let i = 0; i < 2; i++) augMissile(P.pos.clone().setY(2.2), t[i % t.length], AD() * 0.3, 0xffd23f); } },
  marksmage: { n: 'Xạ Thủ Ma Pháp', r: 4, icon: 'Marksmage_small.png', d: '+35% Sát thương đòn đánh.', st: { atk: 35 } },
  celestial: { n: 'Cơ Thể Thượng Nhân', r: 4, icon: 'CelestialBody_small.png', d: '+80% Máu tối đa, nhưng -10% sát thương gây ra.', st: { hp: 80, dmg: -10 } },
  dawn: { n: 'Ý Chí Thần Sứ', r: 4, icon: 'DawnbringersResolve_small.png', d: 'Khi máu dưới 50%, hồi 35% máu tối đa trong 3 giây (hồi 45 giây).',
    afterHurt: () => { if (P.hp < CFG.player.hp * 0.5 && ready('dawn', 45)) { P.hot = { rate: (CFG.player.hp * 0.35) / 3, t: 3 }; toast('Ý Chí Thần Sứ!', '#ffcc4d'); pillar(P.pos, 0xffe080, 6, 1.1, 1); decal(P.pos, 2, TEX.rune, 0xffe080, 3, { add: true, spin: 1, follow: () => P.pos }); } } },
  chili: { n: 'Dầu Ớt Của Ngoại', r: 4, icon: 'GrandmasChiliOil_small.png', d: 'Đòn đánh và kỹ năng thiêu đốt quái: 25% sát thương mỗi giây trong 3 giây.',
    onHit: (e) => burn(e, AD() * 0.25, 3) },
  decimate: { n: 'Tàn Sát Bất Tận', r: 4, icon: 'EndlessDecimate_small.png', d: 'Mỗi 8 giây khi có quái trong 5m: vung rìu quanh người, 120% sát thương (rìa ngoài 180%).',
    update: () => {
      const t = nearEnemies(P.pos, 5);
      if (!t.length || !ready('deci', 8)) return;
      slashFx(P.pos, P.yaw, 5, 0xff3a3a, Math.PI, 1.1, { tilt: 0, width: 0.5, T: 0.32 });
      slashFx(P.pos, P.yaw + 1, 3.4, 0xff8a6a, Math.PI, 1.0, { tilt: 0, width: 0.3, T: 0.26, sparks: false });
      shockwave(P.pos, 5.4, 0xff3a3a, 0.4, { opacity: 0.7 });
      sfx('pSwing', { vol: 0.7 });
      for (const e of t) augHit(e, AD() * (horizDist(e.pos, P.pos) > 3.2 ? 1.8 : 1.2), true);
    } },
  boomerang: { n: 'Boomerang OK', r: 4, icon: 'OKBoomerang_small.png', d: 'Mỗi 7 giây tự ném boomerang xuyên thấu vào quái gần nhất, 120% sát thương.',
    update: () => {
      const t = nearEnemies(P.pos, 25, 1)[0];
      if (!t || !ready('boomer', 7)) return;
      const from = P.pos.clone().setY(1.6);
      spawnProj({ owner: 'player', kind: 'aug', pierce: true, hitSet: new Set(), pos: from, dir: chest(t).sub(from).normalize(), speed: 22, radius: 0.4, dmg: AD() * 1.2, color: 0xffd24a, range: 30, spinRing: true });
    } },
  blessing: { n: 'Thần Linh Ban Phước', r: 4, icon: 'SlowActingPainkillers_small.png', d: 'Mỗi 35 giây, khi đang giao tranh: ngôi sao hộ mệnh cho bất tử 2.5 giây.',
    update: () => { if (gameTime - P.lastHurt < 1.5 && ready('bless', 35)) { P.invT = Math.max(P.invT, 2.5); P.invFxT = gameTime + 2.5; P.invFxColor = 0xffd86a; magicBurst(P.pos.clone().setY(3.2), 0xffe680, 1.4); pillar(P.pos, 0xffe680, 7, 1.2, 0.8); toast('Bất tử!', '#ffcc4d'); } } },
  basso: { n: 'Nốt Trầm Bùng Nổ', r: 4, icon: '50374f865d59d010.png', d: 'Sau khi dùng kỹ năng: đòn đánh kế tiếp (trong 6 giây) +75% tốc đánh và gây thêm 60% sát thương.',
    onCast: () => { PR.t.basso = gameTime + 6; },
    onHit: (e, d, c, src) => { if (src === 'atk' && until('basso')) { PR.t.basso = 0; magicBurst(chest(e), 0x7a8cff, 1.2); shockwave(e.pos, e.def.r + 1.6, 0x7a8cff, 0.35); augHit(e, AD() * 0.6, true); } },
    dyn: () => ({ as: until('basso') ? 75 : 0 }) },
  magicmissile: { n: 'Tên Lửa Ma Pháp', r: 4, icon: 'MagicMissile_small.png', d: 'Kỹ năng trúng quái bắn 3 hỏa tiễn, mỗi quả 2% máu tối đa của quái + 10% sát thương (1 giây/quái).',
    onHit: (e, d, c, src) => {
      if (src !== 'skill' || gameTime < (e.mmT || 0)) return;
      e.mmT = gameTime + 1;
      for (let i = 0; i < 3; i++) after(i * 0.1, () => { if (!e.dying) augMissile(P.pos.clone().setY(2.4), e, pctHp(e, 0.02) + AD() * 0.1, 0xb07aff); });
    } },
  needle: { n: 'Xe Chỉ Luồn Kim', r: 4, icon: 'ThreadTheNeedle_small.png', d: '+15% Sát thương (xuyên giáp).', st: { dmg: 15 } },
  transprism: { n: 'Chuyển Đổi: Kim Cương', r: 4, icon: 'TransmutePrismatic_small.png', d: 'Nhận 1 Lõi Kim Cương ngẫu nhiên.', meta: true, onPick: () => grantRandomAug(8) },

  // ===== KIM CƯƠNG =====
  dualwield: { n: 'Vũ Khí Hạng Nhẹ', r: 8, icon: 'DualWield_small.png', d: '+10% Tốc đánh. Mỗi đòn đánh bắn thêm 1 tia đạn vào quái gần khác, 40% sát thương.', st: { as: 10 },
    onHit: (e, dmg, c, src) => { if (src !== 'atk') return; const o = nearEnemies(e.pos, 14, 1, e)[0]; if (o) augMissile(P.pos.clone().setY(2), o, dmg * 0.4, 0xffb14a); } },
  doubletap: { n: 'Bắn Một Được Hai', r: 8, icon: 'DoubleTap_small.png', d: '+25% Chí mạng. Đòn chí mạng trúng thêm lần nữa (60% sát thương).', st: { crit: 25 },
    onHit: (e, dmg, crit, src) => { if (crit && src === 'atk') after(0.12, () => { if (!e.dying) { magicBurst(chest(e), 0xffd23f, 0.8); augHit(e, dmg * 0.6, true); } }); } },
  tapdancer: { n: 'Vũ Công Thiết Hài', r: 8, icon: 'TapDancer_small.png', d: '+30% Tốc đánh. Mỗi đòn đánh +4% tốc chạy (cộng dồn tối đa 60%, mất sau 5 giây không đánh).', st: { as: 30 },
    onHit: (e, d, c, src) => { if (src !== 'atk' || !ready('tapGap', 0.1)) return; PR.t.tapN = until('tapT') ? Math.min(15, (PR.t.tapN || 0) + 1) : 1; PR.t.tapT = gameTime + 5; },
    dyn: () => ({ ms: until('tapT') ? 4 * PR.t.tapN : 0 }) },
  bigbrain: { n: 'Tai To Mặt Lớn', r: 8, icon: '8653f2331cde606f.png', d: '+35% Sát thương chí mạng và +25% Sát thương.', st: { critDmg: 35, dmg: 25 } },
  giantslayer: { n: 'Diệt Khổng Lồ', r: 8, icon: 'GiantSlayer_small.png', d: 'Thu nhỏ, +20% tốc chạy, gây thêm 10–30% sát thương lên quái to hơn bạn.', st: { ms: 20 }, size: 0.8, not: 'goliath',
    dmgMult: (e) => 1 + Math.min(0.3, Math.max(0.1, (e.def.r - 0.4) / 3)) },
  mysticpunch: { n: 'Cú Đấm Thần Bí', r: 8, icon: 'MysticPunch_small.png', d: 'Mỗi đòn đánh giảm 0.6 giây hồi chiêu của Q, E, Space, R.',
    onHit: (e, d, c, src) => { if (src === 'atk' && ready('punch', 0.15)) { for (const k of ['q', 'e', 'jump', 'r']) P.cd[k] = Math.max(0, P.cd[k] - 0.6); emit(P.pos.clone().setY(P.pos.y + 1.4), { type: 'star', n: 2, color: 0x6ac8ff, speed: 1.5, up: 1.5, life: [0.3, 0.5], size: 0.25, spread: 0.4 }); } } },
  thirdtime: { n: 'Quá Tam Ba Họa', r: 8, icon: '6682ab3589d39d47.png', d: 'Mỗi đòn đánh thứ 3 gây thêm sát thương chuẩn bằng 8% máu tối đa của quái + 20% sát thương.',
    onHit: (e, d, c, src) => {
      if (src !== 'atk' || !ready('thrGap', 0.15)) return;
      PR.t.thrN = (PR.t.thrN || 0) + 1;
      if (PR.t.thrN % 3 === 0) { magicBurst(chest(e), 0xff5af0, 1.3); pillar(e.pos, 0xff5af0, 3.5, Math.min(1.4, e.def.r + 0.3), 0.35); augHit(e, pctHp(e, 0.08) + AD() * 0.2, true); }
    } },
  basics: { n: 'Đơn Giản Hóa', r: 8, icon: 'BackToBasics_small.png', d: 'KHÔNG dùng được R. +35% sát thương kỹ năng và +70 Điểm hồi kỹ năng.', st: { skill: 35, haste: 70 } },
  glass: { n: 'Lấy Công Bù Thủ', r: 8, icon: 'GlassCannon_small.png', d: '-30% Máu tối đa, +100% Sát thương.', st: { hp: -30, dmg: 100 } },
  archmage: { n: 'Đại Pháp Sư', r: 8, icon: 'Eureka_small.png', d: 'Dùng kỹ năng: 1 kỹ năng khác đang hồi được giảm 30% hồi chiêu của kỹ năng vừa dùng.',
    onCast: (slot) => { const o = ['q', 'e', 'jump', 'r'].filter((k) => k !== slot && P.cd[k] > 0); if (o.length) { const k = o[(Math.random() * o.length) | 0]; P.cd[k] = Math.max(0, P.cd[k] - 0.3 * (CFG[slot]?.cd || 0)); } } },
  zerohour: { n: 'Thức Tỉnh Tối Thượng', r: 8, icon: 'ZeroHour_small.png', d: 'R hồi nhanh hơn 30%. Dùng R làm mới hồi chiêu Q, E, Space.', st: { haste_r: 30 },
    onCast: (slot) => { if (slot !== 'r') return; for (const k of ['q', 'e', 'jump']) P.cd[k] = 0; shockwave(P.pos, 3, 0x6ac8ff, 0.45); emit(P.pos.clone().setY(1), { type: 'star', n: 12, color: 0x6ac8ff, color2: 0xffffff, speed: 3, up: 3, life: [0.4, 0.7], size: 0.3, spread: 0.6 }); } },
  goliath: { n: 'Khổng Lồ Hóa', r: 8, icon: 'Goliath_small.png', d: 'Hóa lớn: +35% Máu tối đa và +15% Sát thương.', st: { hp: 35, dmg: 15 }, size: 1.25, not: 'giantslayer' },
  canttouch: { n: 'Sao Mà Chạm Được', r: 8, icon: 'CantTouchThis_small.png', d: 'Dùng R: bất tử 2 giây (hồi 8 giây).',
    onCast: (slot) => { if (slot === 'r' && ready('ctt', 8)) { P.invT = Math.max(P.invT, 2); P.invFxT = gameTime + 2; P.invFxColor = 0xc58cff; magicBurst(P.pos.clone().setY(1.4), 0xc58cff, 1.2); toast('Bất tử!', '#c58cff'); } } },
  eureka: { n: 'Eureka', r: 8, icon: 'Eureka_small.png', d: '+50 Điểm hồi kỹ năng.', st: { haste: 50 } },
  fanhammer: { n: 'Xả Đạn Hàng Loạt', r: 8, icon: 'FanTheHammer_small.png', d: 'Mỗi đòn đánh bắn ra 5 hỏa tiễn vào quái quanh mục tiêu, mỗi quả 15% sát thương.',
    onHit: (e, d, c, src) => {
      if (src !== 'atk' || !ready('fan', 0.2)) return;
      const t = [e, ...nearEnemies(e.pos, 10, 4, e)];
      for (let i = 0; i < 5; i++) after(i * 0.05, () => { const o = t[i % t.length]; if (!o.dying) augMissile(P.pos.clone().setY(2.2), o, AD() * 0.15, 0xff7a3a, { speed: 34, radius: 0.09 }); });
    } },
  dropkick: { n: 'Đá Bay', r: 8, icon: 'Dropkick_small.png', d: 'Đòn đánh/kỹ năng hành quyết quái dưới 12% máu, đá văng nó và hồi 4% máu tối đa.',
    onHit: (e) => {
      if (e.dying || e.def.boss || e.def.vb || e.hp <= 0 || e.hp > e.maxHp * 0.12) return; // rồng / boss Hư Không: không hành quyết
      e.kb.set(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z).normalize().multiplyScalar(14);
      magicBurst(chest(e), 0xffb040, 1.4);
      shockwave(e.pos, e.def.r + 2, 0xffb040, 0.4);
      augHit(e, e.hp + 1, true, 'Đá bay! ');
      healP(CFG.player.hp * 0.04);
    } },
  chaos: { n: 'Chuyển Đổi: Hỗn Loạn', r: 8, icon: 'TransmuteChaos_small.png', d: 'Nhận 2 Lõi ngẫu nhiên (mọi bậc).', meta: true, onPick: () => { grantRandomAug(); grantRandomAug(); } },
  statstorm: { n: 'Cơn Bão Chỉ Số!', r: 8, icon: 'StatsOnStatsOnStats_small.png', d: 'Nhận ngay 4 gói chỉ số loại Kim Cương.', onPick: () => statPacks(4, 8) },
  dashing: { n: 'Thân Thủ Lả Lướt', r: 8, icon: 'Dashing_small.png', d: 'Kỹ năng Space hồi nhanh hơn 175%.', st: { haste_jump: 175 } },
  conduit: { n: 'Hỏa Ngục Dẫn Truyền', r: 8, icon: 'InfernalConduit_small.png', d: 'Kỹ năng thiêu đốt cộng dồn vô hạn: mỗi lần trúng +15% sát thương mỗi giây trong 3 giây.',
    onHit: (e, d, c, src) => { if (src === 'skill') burn(e, AD() * 0.15, 3, true); } },
};
const augAllowed = (k) => !AUGS[k].not || !hasAug(AUGS[k].not);

// ---------- Trang bị (icon: Data Dragon của Riot, id = id trang bị LoL) ----------
// g: tổng giá · from: thành phần (đang có thì được trừ giá) · boots: chỉ 1 đôi · basic: mua nhiều được
// role: nhóm trong cửa hàng — tank (đỡ đòn) · ap (pháp sư: ST kỹ năng) · fighter (đấu sĩ) · adc (xạ thủ)
// "ST đòn đánh" trong mô tả = sát thương 1 đòn đánh hiện tại (AD()), "máu tối đa" = máu tối đa của bạn
const ITEMS = {
  // ---------- cơ bản ----------
  1036: { n: 'Kiếm Dài', g: 350, basic: true, st: { dmg: 6 } },
  1042: { n: 'Dao Găm', g: 300, basic: true, st: { as: 12 } },
  1018: { n: 'Áo Choàng Nhanh Nhẹn', g: 600, basic: true, st: { crit: 15 } },
  1028: { n: 'Hồng Ngọc', g: 400, basic: true, st: { hp: 15 } },
  1029: { n: 'Áo Vải', g: 300, basic: true, st: { dr: 5 } },
  1053: { n: 'Huyết Trượng', g: 900, basic: true, st: { dmg: 8, ls: 8 } },
  1052: { n: 'Sách Khuếch Đại', g: 400, basic: true, st: { skill: 8 } },
  1026: { n: 'Gậy Bùng Nổ', g: 850, basic: true, st: { skill: 15 } },
  1058: { n: 'Gậy Quá Khổ', g: 1200, basic: true, st: { skill: 25 } },
  1031: { n: 'Giáp Lưới', g: 800, basic: true, st: { dr: 9 } },
  1011: { n: 'Đai Khổng Lồ', g: 900, basic: true, st: { hp: 25 } },
  3044: { n: 'Búa Gỗ', g: 1100, basic: true, st: { dmg: 6, hp: 12 } },
  3133: { n: 'Búa Chiến Caulfield', g: 1100, basic: true, st: { dmg: 8, haste: 10 } },
  // ---------- giày ----------
  1001: { n: 'Giày', g: 300, basic: true, boots: true, st: { ms: 8 } },
  3006: { n: 'Giày Cuồng Nộ', g: 1100, boots: true, from: [1001, 1042], st: { as: 25, ms: 12 } },
  3047: { n: 'Giày Thép Gai', g: 1200, boots: true, from: [1001, 1029], st: { dr: 12, ms: 12 } },
  3158: { n: 'Giày Khai Sáng Ionia', g: 950, boots: true, from: [1001], st: { haste: 20, ms: 12 } },
  3020: { n: 'Giày Pháp Sư', g: 1100, boots: true, from: [1001], st: { skill: 12, ms: 12 } },
  // ---------- xạ thủ ----------
  3031: { n: 'Vô Cực Kiếm', g: 3450, role: 'adc', from: [1036, 1018], st: { dmg: 30, crit: 25, critDmg: 40 } },
  3072: { n: 'Huyết Kiếm', g: 3400, role: 'adc', from: [1053, 1036], st: { dmg: 35, ls: 15 }, p: 'Hồi máu thừa chuyển thành khiên (tối đa 25% máu tối đa, giữ 6 giây).' },
  3153: { n: 'Gươm Của Vua Vô Danh', g: 3200, role: 'adc', from: [1053, 1042], st: { dmg: 15, as: 25, ls: 10 }, p: 'Đòn đánh gây thêm 6% máu hiện tại của quái.',
    onHit: (e, d, c, src) => { if (src === 'atk' && e.hp > 0) augHit(e, pctHp(e, 0.06, true)); } },
  3085: { n: 'Cuồng Cung Runaan', g: 2650, role: 'adc', from: [1042, 1018], st: { as: 40, crit: 25 }, p: 'Đòn đánh bắn thêm 2 tia vào quái trong 10m, mỗi tia 50% sát thương đòn đó.',
    onHit: (e, dmg, c, src) => { if (src !== 'atk' || !ready('runaan', 0.1)) return; for (const o of nearEnemies(e.pos, 10, 2, e)) augMissile(chest(e), o, dmg * 0.5, 0xb0ff8a); } },
  3094: { n: 'Đại Bác Liên Thanh', g: 2650, role: 'adc', from: [1042, 1018], st: { as: 35, crit: 25, ms: 4, range: 25 } },
  3036: { n: 'Nỏ Thần Dominik', g: 3000, role: 'adc', from: [1036, 1018], st: { dmg: 25, crit: 20 }, p: 'Đòn đánh gây thêm 25% sát thương lên quái tinh anh, Bùa Đỏ / Xanh và thủ lĩnh.',
    dmgMult: (e, src) => (src === 'atk' && (e.def.rank || e.def.mini) ? 1.25 : 1) },
  3046: { n: 'Ma Vũ Song Kiếm', g: 2600, role: 'adc', from: [1042, 1018], st: { as: 35, crit: 25, ms: 7 }, p: 'Hạ quái: +30% tốc độ đánh và +10% tốc chạy trong 3 giây.',
    onKill: () => { PR.t.pd = gameTime + 3; }, dyn: () => (until('pd') ? { as: 30, ms: 10 } : {}) },
  6672: { n: 'Đồ Sát Kraken', g: 3100, role: 'adc', from: [1036, 1042], st: { dmg: 20, as: 30 }, p: 'Mỗi đòn đánh thứ 3 gây thêm 20 + 60% ST đòn đánh.',
    onHit: (e, d, c, src) => { if (src !== 'atk') return; PR.t.krakenN = ((PR.t.krakenN || 0) + 1) % 3; if (!PR.t.krakenN) { zap(P.pos.clone().setY(1.6), chest(e), 0x6ae0ff); augHit(e, 20 + AD() * 0.6, true); } } },
  // ---------- đấu sĩ ----------
  3078: { n: 'Tam Hợp Kiếm', g: 3333, role: 'fighter', from: [1036, 1042, 1028], st: { dmg: 20, as: 30, hp: 20, haste: 20 }, p: 'Sau khi dùng kỹ năng, đòn đánh kế tiếp gây thêm 100% ST đòn đánh (hồi 1.5 giây).',
    onCast: () => { PR.t.sheen = gameTime + 10; },
    onHit: (e, d, c, src) => { if (src === 'atk' && until('sheen') && ready('sheenCd', 1.5)) { PR.t.sheen = 0; flash(chest(e), 0x9fd8ff, 0.7); augHit(e, AD(), true); } } },
  3071: { n: 'Rìu Đen', g: 3000, role: 'fighter', from: [1036, 1028], st: { dmg: 25, hp: 25, haste: 20 }, p: 'Mỗi đòn trúng làm quái nhận thêm 5% sát thương trong 5 giây (tối đa 5 lần = 25%).',
    onHit: (e) => { e.cleave = { n: Math.min(5, (e.cleave?.t > 0 ? e.cleave.n : 0) + 1), t: 5 }; } },
  3074: { n: 'Rìu Đại Mãng Xà', g: 3300, role: 'fighter', from: [1053, 1036], st: { dmg: 30, haste: 15, omni: 10 }, p: 'Đòn đánh chém lan 40% sát thương lên quái trong 3m quanh mục tiêu.',
    onHit: (e, dmg, c, src) => { if (src === 'atk') for (const o of nearEnemies(e.pos, 3, 6, e)) augHit(o, dmg * 0.4); } },
  3026: { n: 'Giáp Thiên Thần', g: 3200, role: 'fighter', from: [1036, 1029], st: { dmg: 20, dr: 15 }, p: 'Khi gục: hồi sinh tại chỗ với 40% máu tối đa (hồi 180 giây).' },
  3142: { n: 'Kiếm Ma Youmuu', g: 2800, role: 'fighter', from: [1036], st: { dmg: 25, haste: 15, ms: 5 }, p: '+20% tốc chạy khi không bị đánh trong 3 giây.',
    dyn: () => ({ ms: gameTime - P.lastHurt > 3 ? 20 : 0 }) },
  6333: { n: 'Vũ Điệu Tử Thần', g: 3300, role: 'fighter', from: [3133, 1031], st: { dmg: 25, dr: 10, haste: 15 }, p: 'Giảm thêm 12% sát thương nhận. Hạ quái: hồi 4% máu tối đa (hồi 0.5 giây).',
    onHurt: (d) => d * 0.88, onKill: () => { if (ready('dd', 0.5)) healP(CFG.player.hp * 0.04); } },
  3053: { n: 'Móng Vuốt Sterak', g: 3100, role: 'fighter', from: [1011, 3044], st: { hp: 35, dmg: 10 }, p: 'Khi máu dưới 35%: nhận khiên bằng 35% máu tối đa trong 4 giây (hồi 60 giây).',
    afterHurt: () => { if (P.hp < CFG.player.hp * 0.35 && P.state !== 'dead' && ready('sterak', 60)) { addShield(CFG.player.hp * 0.35, 4); shockwave(P.pos, 3, 0xffc070, 0.45); toast('Móng Vuốt Sterak!', '#ffc070'); } } },
  3748: { n: 'Rìu Mãng Xà Khổng Lồ', g: 3300, role: 'fighter', from: [3044, 1011], st: { dmg: 15, hp: 35 }, p: 'Đòn đánh gây thêm 10 + 2.5% máu tối đa lên mục tiêu, và 50% phần đó lên quái trong 3m.',
    onHit: (e, d, c, src) => { if (src !== 'atk') return; const b = 10 + CFG.player.hp * 0.025; augHit(e, b); for (const o of nearEnemies(e.pos, 3, 6, e)) augHit(o, b * 0.5); } },
  // ---------- đỡ đòn ----------
  3075: { n: 'Giáp Gai', g: 2700, role: 'tank', from: [1029, 1028], st: { hp: 20, dr: 20 }, p: 'Khi bị đánh: quái trong 3.5m nhận lại 30% sát thương đó.',
    afterHurt: (dmg) => { for (const e of nearEnemies(P.pos, 3.5)) augHit(e, dmg * 0.3); } },
  3083: { n: 'Giáp Máu Warmog', g: 3100, role: 'tank', from: [1011, 1028], st: { hp: 60, regen: 2 }, p: 'Hồi 2% máu tối đa mỗi giây.' },
  3065: { n: 'Giáp Tâm Linh', g: 2900, role: 'tank', from: [1028], st: { hp: 40, haste: 10, healAmp: 25 } },
  3068: { n: 'Khiên Thái Dương', g: 2700, role: 'tank', from: [1011, 1031], st: { hp: 30, dr: 12 }, p: 'Thiêu đốt quái trong 4m: mỗi giây gây 15 + 1.5% máu tối đa.',
    update: () => { if (!ready('sunfire', 0.5)) return; const ds = (15 + CFG.player.hp * 0.015) * 0.5; for (const e of nearEnemies(P.pos, 4, 12)) augHit(e, ds); } },
  3143: { n: 'Khiên Băng Randuin', g: 2700, role: 'tank', from: [1011, 1031], st: { hp: 25, dr: 18 }, p: 'Khi bị đánh: làm chậm 50% quái trong 4.5m trong 2 giây (hồi 3 giây).',
    afterHurt: () => { if (!ready('randuin', 3)) return; shockwave(P.pos, 4.5, 0x9fdcff, 0.45); for (const e of nearEnemies(P.pos, 4.5)) e.slowT = Math.max(e.slowT, 2); } },
  3110: { n: 'Tim Băng', g: 2500, role: 'tank', from: [1031], st: { dr: 16, haste: 20 }, p: 'Hào quang băng: quái trong 5m bị làm chậm 50%.',
    update: () => { if (ready('fheart', 0.25)) for (const e of nearEnemies(P.pos, 5, 20)) e.slowT = Math.max(e.slowT, 0.35); } },
  3742: { n: 'Giáp Liệt Sĩ', g: 2900, role: 'tank', from: [1011, 1031], st: { hp: 25, dr: 10, ms: 8 }, p: 'Mỗi 4 giây, đòn đánh kế tiếp gây thêm 30 + 5% máu tối đa và làm chậm 50% trong 1.5 giây.',
    onHit: (e, d, c, src) => {
      const x3 = itemX3(3742); // ★3: hồi 2s + hất lùi
      if (src !== 'atk' || !ready('dmp', x3 ? 2 : 4)) return;
      e.slowT = Math.max(e.slowT, 1.5); flash(chest(e), 0xffb060, 0.8);
      if (x3 && !e.def.boss && !e.def.vb) e.kb.set(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z).normalize().multiplyScalar(8);
      augHit(e, 30 + CFG.player.hp * 0.05, true);
    } },
  6665: { n: "Jak'Sho Vạn Biến", g: 3200, role: 'tank', from: [1011, 1031], st: { hp: 30, dr: 10 }, p: 'Đang giao tranh (bị đánh trong 5 giây qua): giảm thêm 15% sát thương nhận.',
    onHurt: (d) => (gameTime - (P.lastHurt ?? -99) < 5 ? d * 0.85 : d) },
  3084: { n: 'Trái Tim Khổng Thần', g: 3000, role: 'tank', tankOnly: true, from: [1011, 1028], st: { hp: 40, regen: 1 },
    get p() { return `Chỉ tướng đỡ đòn. Hạ 1 quái bất kỳ: +10 máu tối đa vĩnh viễn (mất khi bán). Đang có: +${(PR.hsStk || 0) * 10} máu.`; },
    onKill: () => { PR.hsStk = (PR.hsStk || 0) + 1; recalcStats(); } },
  // ---------- pháp sư (tăng sát thương kỹ năng) ----------
  3115: { n: 'Nanh Nashor', g: 3000, role: 'ap', from: [1042, 1052], st: { as: 50, skill: 20 }, p: 'Đòn đánh gây thêm 20% ST đòn đánh dưới dạng sát thương phép.',
    onHit: (e, d, c, src) => { if (src === 'atk') augHit(e, AD() * 0.2); } },
  3089: { n: 'Mũ Phù Thủy Rabadon', g: 3600, role: 'ap', from: [1058, 1026], st: { skill: 45 }, p: 'Sát thương kỹ năng ×1.3 (nhân sau mọi % cộng thêm).',
    dmgMult: (e, src) => (src === 'skill' ? 1.3 : 1) },
  3135: { n: 'Trượng Hư Vô', g: 3000, role: 'ap', from: [1026, 1052], st: { skill: 35 }, p: 'Kỹ năng gây thêm 30% sát thương lên quái tinh anh, Bùa Đỏ / Xanh và thủ lĩnh.',
    dmgMult: (e, src) => (src === 'skill' && (e.def.rank || e.def.mini) ? 1.3 : 1) },
  6655: { n: 'Vọng Âm Luden', g: 2900, role: 'ap', from: [1026, 1052], st: { skill: 30, haste: 15 }, p: 'Kỹ năng trúng quái: bắn 3 tia phép vào quái trong 10m, mỗi tia 25 + 50% ST đòn đánh (hồi 1.5 giây).',
    onHit: (e, d, c, src) => { if (src !== 'skill' || !ready('luden', 1.5)) return; const t = [e, ...nearEnemies(e.pos, 10, 2, e)]; for (let i = 0; i < 3; i++) after(i * 0.08, () => { const o = t[i % t.length]; if (!o.dying) augMissile(P.pos.clone().setY(2), o, 25 + AD() * 0.5, 0xc08aff, { speed: 30, radius: 0.12 }); }); } },
  3100: { n: 'Kiếm Tai Ương', g: 3100, role: 'ap', from: [1026, 1052], st: { skill: 25, haste: 15, ms: 4 }, p: 'Sau khi dùng kỹ năng, đòn đánh kế tiếp gây thêm 40 + 120% ST đòn đánh dưới dạng phép (hồi 1.5 giây).',
    onCast: () => { PR.t.lich = gameTime + 10; },
    onHit: (e, d, c, src) => { if (src === 'atk' && until('lich') && ready('lichCd', 1.5)) { PR.t.lich = 0; magicBurst(chest(e), 0xb070ff, 0.9); augHit(e, 40 + AD() * 1.2, true); } } },
  3157: { n: 'Đồng Hồ Cát Zhonya', g: 3250, role: 'ap', from: [1058, 1031], st: { skill: 30, dr: 12 }, p: 'Khi máu dưới 25%: bất tử 2.5 giây (hồi 90 giây).',
    afterHurt: () => { if (P.hp > 0 && P.hp < CFG.player.hp * 0.25 && P.state !== 'dead' && ready('zhonya', 90)) { P.invT = Math.max(P.invT, 2.5); P.invFxT = gameTime + 2.5; P.invFxColor = 0xffd166; magicBurst(P.pos.clone().setY(1.4), 0xffd166, 1.2); toast('Đồng Hồ Cát Zhonya!', '#ffd166'); } } },
  3116: { n: 'Quyền Trượng Pha Lê Rylai', g: 2600, role: 'ap', from: [1026, 1011], st: { skill: 20, hp: 20 }, p: 'Kỹ năng làm chậm 50% quái trúng chiêu trong 1.5 giây.',
    onHit: (e, d, c, src) => { if (src === 'skill') e.slowT = Math.max(e.slowT, 1.5); } },
  3165: { n: 'Quỷ Thư Morello', g: 2950, role: 'ap', from: [1026, 1028], st: { skill: 25, hp: 15, haste: 15 }, p: 'Kỹ năng thiêu đốt quái 3 giây, mỗi giây 10 + 15% ST đòn đánh.',
    onHit: (e, d, c, src) => { if (src === 'skill') burn(e, 10 + AD() * 0.15, 3); } },
};
const ITEM_GROUPS = [
  ['CƠ BẢN', (i) => i.basic && !i.boots], ['GIÀY', (i) => i.boots],
  ['ĐỠ ĐÒN', (i) => i.role === 'tank'], ['PHÁP SƯ', (i) => i.role === 'ap'],
  ['ĐẤU SĨ', (i) => i.role === 'fighter'], ['XẠ THỦ', (i) => i.role === 'adc'],
];

// ---------- Hiệu ứng đặc biệt khi trang bị lên ★3 (cùng kiểu hook như trang bị, chạy SAU hook gốc của món) ----------
// d: dòng mô tả hiện trong cửa hàng. Món ★3 mà hook nằm sẵn trong code gốc: 3026 (tryRevive), 3742 (onHit gốc)
// fired(key, cd): hook gốc vừa kích hoạt trong lần gọi này (ready() vừa đặt PR.t[key] = gameTime + cd)
const fired = (key, cd) => PR.t[key] === gameTime + cd;
const bossK = (e) => (e.def.boss || e.def.vb ? 2500 : Infinity);
const ITEM_X3 = {
  // ----- giày -----
  3006: { d: 'Đòn đánh: +15% tốc đánh và +10% tốc chạy trong 2 giây.',
    onHit: (e, d, c, src) => { if (src === 'atk') PR.t.x3006 = gameTime + 2; }, dyn: () => (until('x3006') ? { as: 15, ms: 10 } : {}) },
  3047: { d: 'Đòn nặng (trên 10% máu tối đa) giảm thêm 25% sát thương.',
    onHurt: (d) => (d > CFG.player.hp * 0.1 ? d * 0.75 : d) },
  3158: { d: 'Dùng kỹ năng: giảm 1 giây hồi chiêu các kỹ năng còn lại.',
    onCast: (slot) => { for (const k of ['q', 'e', 'jump', 'r']) if (k !== slot) P.cd[k] = Math.max(0, P.cd[k] - 1); } },
  3020: { d: 'Kỹ năng gây thêm 10% sát thương. Dùng kỹ năng: +15% tốc chạy 2 giây.',
    dmgMult: (e, src) => (src === 'skill' ? 1.1 : 1), onCast: () => { PR.t.x3020 = gameTime + 2; }, dyn: () => (until('x3020') ? { ms: 15 } : {}) },
  // ----- xạ thủ -----
  3031: { d: 'Đòn chí mạng nổ lan 35% sát thương lên quái trong 3m quanh mục tiêu.',
    onHit: (e, dmg, crit, src) => { if (src !== 'atk' || !crit) return; const t = nearEnemies(e.pos, 3, 5, e); if (t.length) shockwave(e.pos, 3, 0xffd166, 0.3); for (const o of t) augHit(o, dmg * 0.35); } },
  3072: { d: 'Máu dưới 50%: +20% hút máu và +15% sát thương.',
    dmgMult: () => (P.hp < CFG.player.hp * 0.5 ? 1.15 : 1), dyn: () => (P.hp < CFG.player.hp * 0.5 ? { ls: 20 } : {}) },
  3153: { d: 'Mỗi 3 giây, đòn đánh rút thêm 4% máu hiện tại của quái + 50% ST đòn đánh, hồi máu bằng một nửa.',
    onHit: (e, d, c, src) => { if (src !== 'atk' || e.hp <= 0 || !ready('x3153', 3)) return; const v = pctHp(e, 0.04, true) + AD() * 0.5; zap(chest(e), P.pos.clone().setY(P.pos.y + 1.4), 0x7affc0); augHit(e, v, true); healP(v * 0.5); } },
  3085: { d: 'Bắn thêm tia thứ 3 vào quái khác trong 10m.',
    onHit: (e, dmg, c, src) => { if (src !== 'atk' || !ready('x3085', 0.1)) return; const o = nearEnemies(e.pos, 10, 3, e)[2]; if (o) augMissile(chest(e), o, dmg * 0.5, 0xb0ff8a); } },
  3094: { d: 'Mỗi đòn đánh thứ 6 phóng tia sét nảy qua 5 quái trong 8m, mỗi quái 60% ST đòn đánh.',
    onHit: (e, d, c, src) => {
      if (src !== 'atk' || !ready('x3094g', 0.1)) return;
      PR.t.x3094n = ((PR.t.x3094n || 0) + 1) % 6;
      if (PR.t.x3094n) return;
      let a = P.pos.clone().setY(P.pos.y + 1.6);
      for (const o of [e, ...nearEnemies(e.pos, 8, 4, e)]) { const b = chest(o); zap(a, b, 0x9fe8ff); augHit(o, AD() * 0.6, true); a = b; }
    } },
  3036: { d: 'Gây thêm 15% sát thương lên rồng và boss Hư Không.',
    dmgMult: (e) => (e.def.boss || e.def.vb ? 1.15 : 1) },
  3046: { d: 'Hạ quái: bắn 1 tia vào quái gần nhất trong 12m, 80% ST đòn đánh.',
    onKill: (e) => { const o = nearEnemies(e.pos, 12, 1, e)[0]; if (o) augMissile(chest(e), o, AD() * 0.8, 0xffe08a); } },
  6672: { d: 'Đòn thứ 3 gây thêm 8% máu đã mất của quái.',
    onHit: (e, d, c, src) => { if (src === 'atk' && PR.t.krakenN === 0 && e.hp > 0) augHit(e, 0.08 * Math.min(e.maxHp - e.hp, bossK(e))); } }, // krakenN = 0: hook gốc vừa nổ đòn thứ 3
  // ----- đấu sĩ -----
  3078: { d: 'Dùng kỹ năng: +25% tốc đánh và +15% tốc chạy trong 3 giây.',
    onCast: () => { PR.t.x3078 = gameTime + 3; }, dyn: () => (until('x3078') ? { as: 25, ms: 15 } : {}) },
  3071: { d: 'Quái đủ 5 tầng Rìu Đen: đòn đánh gây thêm 3% máu tối đa của quái.',
    onHit: (e, d, c, src) => { if (src === 'atk' && e.cleave?.n >= 5 && ready('x3071', 0.2)) augHit(e, pctHp(e, 0.03)); } },
  3074: { d: 'Mỗi 4 giây, đòn đánh tung vòng chém 5m quanh bạn, 100% ST đòn đánh.',
    onHit: (e, d, c, src) => { if (src !== 'atk' || !ready('x3074', 4)) return; shockwave(P.pos, 5, 0xff9a5a, 0.35); for (const o of nearEnemies(P.pos, 5, 12)) augHit(o, AD(), true); } },
  3026: { d: 'Hồi sinh với 60% máu, bất tử 3 giây, hồi chiêu còn 120 giây.' }, // xử lý trong tryRevive
  3142: { d: 'Hạ quái: +30% tốc đánh trong 3 giây.',
    onKill: () => { PR.t.x3142 = gameTime + 3; }, dyn: () => (until('x3142') ? { as: 30 } : {}) },
  6333: { d: 'Máu xuống dưới 30%: giảm thêm 30% sát thương nhận trong 3 giây (hồi 30 giây).',
    onHurt: (d) => (until('x6333b') ? d * 0.7 : d),
    afterHurt: () => { if (P.state !== 'dead' && P.hp > 0 && P.hp < CFG.player.hp * 0.3 && ready('x6333', 30)) { PR.t.x6333b = gameTime + 3; shockwave(P.pos, 3, 0xc0a0ff, 0.4); toast('Vũ Điệu Tử Thần!', '#c0a0ff'); } } },
  3053: { d: 'Đang có khiên: +20% sát thương và +20% tốc đánh.',
    dmgMult: () => (P.shield > 0 ? 1.2 : 1), dyn: () => (P.shield > 0 ? { as: 20 } : {}) },
  3748: { d: 'Mỗi 6 giây, đòn đánh đập đất 4m gây 8% máu tối đa của bạn.',
    onHit: (e, d, c, src) => { if (src !== 'atk' || !ready('x3748', 6)) return; shockwave(e.pos, 4, 0xffb060, 0.4); for (const o of nearEnemies(e.pos, 4, 12)) augHit(o, CFG.player.hp * 0.08, true); } },
  // ----- đỡ đòn -----
  3075: { d: 'Phản thêm 20% (tổng 50%) và làm chậm quái quanh bạn 1 giây.',
    afterHurt: (dmg) => { for (const e of nearEnemies(P.pos, 3.5)) { augHit(e, dmg * 0.2); e.slowT = Math.max(e.slowT, 1); } } },
  3083: { d: 'Không bị đánh 4 giây: hồi thêm 4% máu tối đa mỗi giây.',
    update: () => { if (gameTime - P.lastHurt > 4 && P.hp < CFG.player.hp && ready('x3083', 0.5)) healP(CFG.player.hp * 0.02); } },
  3065: { d: 'Hồi 1% máu tối đa mỗi giây (được nhân tăng hồi máu).',
    update: () => { if (P.hp < CFG.player.hp && ready('x3065', 0.5)) healP(CFG.player.hp * 0.005); } },
  3068: { d: 'Vùng thiêu đốt lan tới 6m; quái trong 4m nhận thêm 50%.',
    update: () => { if (!ready('x3068', 0.5)) return; const ds = (15 + CFG.player.hp * 0.015) * 0.5; for (const e of nearEnemies(P.pos, 6, 16)) augHit(e, horizDist(e.pos, P.pos) < 4 + e.def.r ? ds * 0.5 : ds); } },
  3143: { d: 'Bị đánh: nhận khiên 6% máu tối đa trong 3 giây (hồi 6 giây).',
    afterHurt: () => { if (P.state !== 'dead' && ready('x3143', 6)) addShield(CFG.player.hp * 0.06, 3); } },
  3110: { d: 'Quái bị chậm trong hào quang 5m nhận thêm 10% sát thương.',
    dmgMult: (e) => (e.slowT > 0 && horizDist(e.pos, P.pos) < 5 + e.def.r ? 1.1 : 1) },
  3742: { d: 'Đòn cường hóa hồi mỗi 2 giây và hất lùi quái.' }, // xử lý trong onHit gốc của 3742
  6665: { d: 'Giao tranh liên tục 5 giây: +20% sát thương gây ra.',
    update: () => { if (gameTime - P.lastHurt < 5) { if (!PR.t.x6665s) PR.t.x6665s = gameTime; } else PR.t.x6665s = 0; },
    dmgMult: () => (PR.t.x6665s && gameTime - PR.t.x6665s > 5 ? 1.2 : 1) },
  3084: { d: 'Mỗi quái hạ cho +15 máu tối đa (thay vì +10).',
    onKill: () => { PR.hsStk = (PR.hsStk || 0) + 0.5; recalcStats(); } },
  // ----- pháp sư -----
  3115: { d: 'Đòn đánh giảm 0.3 giây hồi chiêu mọi kỹ năng.',
    onHit: (e, d, c, src) => { if (src === 'atk' && ready('x3115', 0.15)) for (const k of ['q', 'e', 'jump', 'r']) P.cd[k] = Math.max(0, P.cd[k] - 0.3); } },
  3089: { d: 'Kỹ năng gây thêm 20% sát thương lên quái dưới 40% máu.',
    dmgMult: (e, src) => (src === 'skill' && e.hp < e.maxHp * 0.4 ? 1.2 : 1) },
  3135: { d: 'Kỹ năng trúng: quái nhận thêm 10% sát thương từ mọi nguồn trong 3 giây.',
    onHit: (e, d, c, src) => { if (src === 'skill') e.x3135 = gameTime + 3; }, dmgMult: (e) => (e.x3135 > gameTime ? 1.1 : 1) },
  6655: { d: 'Mỗi lần kích hoạt bắn thêm 2 tia phép (tổng 5).',
    onHit: (e, d, c, src) => {
      if (src !== 'skill' || !fired('luden', 1.5)) return;
      const t = [e, ...nearEnemies(e.pos, 10, 2, e)];
      for (let i = 0; i < 2; i++) after(0.24 + i * 0.08, () => { const o = t[(i + 1) % t.length]; if (!o.dying) augMissile(P.pos.clone().setY(2), o, 25 + AD() * 0.5, 0xc08aff, { speed: 30, radius: 0.12 }); });
    } },
  3100: { d: 'Đòn Tai Ương giảm 1.5 giây hồi chiêu mọi kỹ năng.',
    onHit: (e, d, c, src) => { if (src === 'atk' && fired('lichCd', 1.5)) for (const k of ['q', 'e', 'jump', 'r']) P.cd[k] = Math.max(0, P.cd[k] - 1.5); } },
  3157: { d: 'Hết bất tử Zhonya: nổ 6m, gây 300% ST đòn đánh.',
    afterHurt: () => {
      if (!fired('zhonya', 90)) return;
      after(2.5, () => { if (P.state === 'dead') return; boom(P.pos.clone().setY(1), 6, 0xffd166); for (const o of nearEnemies(P.pos, 6, 20)) augHit(o, AD() * 3, true); });
    } },
  3116: { d: 'Kỹ năng gây thêm 15% sát thương lên quái đang bị chậm.',
    dmgMult: (e, src) => (src === 'skill' && e.slowT > 0 ? 1.15 : 1) },
  3165: { d: 'Quái đang cháy chết thì nổ, lan lửa sang quái trong 4m.',
    onKill: (e) => { if (!(e.burn?.t > 0)) return; const dps = e.burn.dps; magicBurst(chest(e), 0xff7a3a, 1); for (const o of nearEnemies(e.pos, 4, 5, e)) burn(o, dps, 3); } },
};
const itemX3 = (id) => (PR.itemLv[id] || 0) >= 3 && ITEM_X3[id];

// tất cả nguồn có hook (lõi + trang bị + hiệu ứng ★3)
const hookSrcs = () => [...PR.augs.map((k) => AUGS[k]), ...PR.items.map((id) => ITEMS[id]), ...PR.items.map(itemX3).filter(Boolean), ...(PR.soul ? [SOULS[PR.soul]] : [])]; // + linh hồn rồng
function dynStat(k) { let v = 0; for (const s of hookSrcs()) { const d = s.dyn?.(); if (d?.[k]) v += d[k]; } return v; }
const critChance = () => Math.min(1, CFG.attack.critChance + pct('crit') + dynStat('crit') / 100);
const cdRate = (k) => (k === 'b' ? 1 : 1 + ((ST.haste || 0) + (ST['haste_' + k] || 0)) / 100);
// giá trị gán vào P.cd[k]. Slot có `asCd` (Q Yasuo): thời gian hồi thật = cd / tốc đánh, tối thiểu asCd;
// nhân cdRate vì P.cd tự trừ nhanh hơn theo điểm hồi kỹ năng -> triệt tiêu, kỹ năng này chỉ ăn tốc đánh
function slotCd(k) {
  const c = CFG[k];
  return c.asCd ? Math.max(c.asCd, c.cd / atkRate()) * cdRate(k) : c.cd;
}
// thời gian hồi thật (giây) để hiện trong mô tả
const realCd = (k) => (CFG[k].asCd ? Math.max(CFG[k].asCd, CFG[k].cd / atkRate()) : CFG[k].cd / cdRate(k));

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
