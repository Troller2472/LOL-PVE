// Soi model LoL (.glb) trước khi thêm tướng.
//   node tools/inspect-glb.js assets/<id>.glb              -> danh sách anim, xương quan trọng, gợi ý muzzle, anim hỏng, khung giật
//   node tools/inspect-glb.js assets/<id>.glb <tên anim>... -> thêm biểu đồ chuyển động theo từng khung (30fps) của các anim đó
//
// Đọc kết quả:
//   [HỎNG]   : giống isBrokenClip() trong game (<30% track có dữ liệu khác tư thế gốc) -> game tự thay bằng idle.
//              Đừng gán anim này cho skill (vd Yasuo Spell1_Wind làm tướng lún xuống đất).
//   giật đầu : khung 0->1 ở thân/đầu/vai xoay > 60° -> clipTrim bắt đầu từ khung 1
//   giật cuối: khung cuối ở thân/đầu/vai nhảy > 30° -> cắt bỏ khung cuối
//   (chỉ là gợi ý — xem biểu đồ + soi trong game bằng phím Tab rồi mới quyết định cắt)
//   biểu đồ  : số lớn = đang vung/chém; dãy số nhỏ kéo dài ở cuối = thu tay về idle -> cắt bỏ (clipTrim)
const fs = require('fs');
const file = process.argv[2];
if (!file) { console.log('Cách dùng: node tools/inspect-glb.js assets/<id>.glb [tên anim ...]'); process.exit(1); }
const buf = fs.readFileSync(file);
const jsonLen = buf.readUInt32LE(12);
const j = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8;

function readAcc(i) {
  const a = j.accessors[i], bv = j.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const off = binStart + (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = [];
  for (let k = 0; k < a.count; k++) { const r = []; for (let c = 0; c < n; c++) r.push(buf.readFloatLE(off + (k * n + c) * 4)); out.push(r); }
  return out;
}
const ang = (p, r) => 2 * Math.acos(Math.min(1, Math.abs(p[0] * r[0] + p[1] * r[1] + p[2] * r[2] + p[3] * r[3]))) * 57.3;
const parent = {};
j.nodes.forEach((n, i) => (n.children || []).forEach((c) => (parent[c] = i)));
const pathOf = (i) => { const a = []; while (i !== undefined) { a.push(j.nodes[i].name); i = parent[i]; } return a.reverse().join(' > '); };
const idx = (name) => j.nodes.findIndex((n) => n.name === name);
const BODY = /^(Root|Pelvis|Spine\d?|Chest|Neck|Head|[LR]_(Clavicle|Shoulder|Elbow|Hand|Hip|Knee\w*|Foot))$/;
const TORSO = /^(Root|Spine\d?|Chest|Neck|Head|[LR]_Shoulder)$/; // chân/tay vung nhanh là bình thường, chỉ báo giật ở thân/đầu/vai

// ---- xương ----
console.log(`\n== ${file}: ${j.nodes.length} node, ${j.animations.length} anim ==\n`);
console.log('-- Xương chính --');
for (const n of ['Root', 'Pelvis', 'Spine1', 'Chest', 'Head', 'L_Hand', 'R_Hand']) { const i = idx(n); console.log(i >= 0 ? pathOf(i) : `(không có ${n})`); }
console.log('\n-- Gợi ý muzzle / vũ khí (chọn xương ở đầu nòng / mũi kiếm, xem đang ở tay trái hay phải) --');
for (const [i, n] of j.nodes.entries()) if (/weapon|gun|sword|blade|tip|barrel|blowgun|muzzle/i.test(n.name)) console.log('  ' + pathOf(i));
const loose = j.nodes.map((n, i) => i).filter((i) => /(weapon|gun)_?root|^gun/i.test(j.nodes[i].name) && !/Hand/.test(pathOf(i)));
if (loose.length) console.log('  ! vũ khí KHÔNG nằm dưới tay -> cần weapon: { root, hand } để bám tay:', loose.map((i) => j.nodes[i].name).join(', '));

// ---- anim ----
console.log('\n-- Anim: thời lượng · keys · % track có dữ liệu · cảnh báo --');
const motion = {};
for (const a of j.animations) {
  let total = 0, filled = 0, maxT = 0, keys = 0;
  const notes = [];
  const prof = [];
  for (const ch of a.channels) {
    const s = a.samplers[ch.sampler];
    const t = readAcc(s.input);
    maxT = Math.max(maxT, t[t.length - 1][0]);
    keys = Math.max(keys, t.length);
    if (ch.target.path === 'scale') continue;
    // giống isBrokenClip: track "có dữ liệu" nếu có giá trị khác tư thế gốc (quaternion đơn vị / 0)
    total++;
    const vals = readAcc(s.output);
    const isQ = ch.target.path === 'rotation';
    if (vals.some((v) => v.some((x, c) => Math.abs(x - (isQ && c === 3 ? 1 : 0)) > 1e-4))) filled++;
    if (!isQ) continue;
    const bone = j.nodes[ch.target.node].name;
    if (BODY.test(bone)) for (let i = 1; i < t.length; i++) { const k = Math.round(t[i][0] * 30); prof[k] = (prof[k] || 0) + ang(vals[i - 1], vals[i]); }
    if (TORSO.test(bone) && t.length > 2) {
      const d0 = ang(vals[0], vals[1]), dl = ang(vals[vals.length - 2], vals[vals.length - 1]);
      if (d0 > 60) notes.push(`giật đầu ${bone} ${d0.toFixed(0)}°`);
      if (dl > 30) notes.push(`giật cuối ${bone} ${dl.toFixed(0)}°`);
    }
  }
  motion[a.name] = prof;
  const pct = total ? (filled / total) * 100 : 0;
  const broken = total > 20 && pct < 30 ? ' [HỎNG]' : '';
  console.log(`${a.name.padEnd(42)} ${maxT.toFixed(2)}s ${String(keys).padStart(4)}k ${pct.toFixed(0).padStart(4)}%${broken}${notes.length ? '  ' + [...new Set(notes)].slice(0, 3).join(', ') : ''}`);
}

// ---- biểu đồ chuyển động ----
const want = process.argv.slice(3);
if (want.length) {
  console.log('\n-- Chuyển động thân/tay theo khung 30fps (khung:tổng độ xoay) --');
  for (const name of want) {
    const p = motion[name];
    if (!p) { console.log(`(không có anim "${name}")`); continue; }
    console.log(`${name}:\n  ` + Array.from(p, (v, i) => `${i}:${Math.round(v || 0)}`).join(' '));
  }
}
