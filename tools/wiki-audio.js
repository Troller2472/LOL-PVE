// Tải âm thanh tướng từ wiki.leagueoflegends.com về assets/sfx/<id>/ (chạy TRONG trình duyệt, ở trang game localhost).
// curl/Node bị wiki chặn (403) — trình duyệt thì được (API cho CORS *), rồi POST file về dev server (/__save trong server.js).
//
// Trong console / javascript_tool của trang http://localhost:<port>/ :
//   const W = await import('/tools/wiki-audio.js');
//   await W.listAudio('Master Yi')                       // -> { 'Original Q': 7, 'Original R': 8, 'PROJECT Q': 4, ... }
//   await W.downloadAudio('Master Yi', 'Original', 'masteryi', ['BasicAttack','Attack','Q','W','E','R','Death','Laugh','Joke','Taunt'])
//      -> lưu assets/sfx/masteryi/Q_0.ogg, Q_1.ogg ... ; trả về số file mỗi nhóm để điền seq('Q_', n) trong CHAMPS.<id>.sfx
//   Key có dấu cách (nhóm SFX, vd 'SFX BasicAttack OnCast') được lưu thành SFX_BasicAttack_OnCast_0.ogg
//
// Chọn skin: tên anim trong model kiểu masteryi_2013_* / *.ASU_Teemo.anm / Attack1 trơn = skin gốc -> 'Original'.
// Wiki thường CHỈ có lồng tiếng (VO), không có tiếng hiệu ứng skill -> tiếng cast/hit tạo bằng SYNTH trong game.js.

const API = 'https://wiki.leagueoflegends.com/en-us/api.php?origin=*&format=json&action=query';

async function allFiles(champ) {
  const title = encodeURIComponent(champ.replace(/ /g, '_') + '/Audio');
  const out = [];
  let cont = '';
  for (let k = 0; k < 20; k++) {
    const r = await fetch(`${API}&prop=images&imlimit=500&titles=${title}${cont}`).then((x) => x.json());
    for (const p of Object.values(r.query.pages)) out.push(...(p.images || []).map((i) => i.title));
    if (!r.continue) break;
    cont = '&imcontinue=' + encodeURIComponent(r.continue.imcontinue);
  }
  return out.filter((t) => t.endsWith('.ogg'));
}

// Liệt kê nhóm âm thanh: "<Skin> <Key>" -> số file
export async function listAudio(champ) {
  const files = await allFiles(champ);
  const groups = {};
  const pre = `File:${champ} `;
  for (const t of files) {
    if (!t.startsWith(pre)) continue;
    const k = t.slice(pre.length).replace(/ \d+\.ogg$/, '').replace(/\.ogg$/, '');
    if (/FirstEncounter|BuyItem|Ping|UseItem|ShopOpen|Kill[A-Z]\w+/.test(k)) continue; // bỏ bớt câu không dùng
    groups[k] = (groups[k] || 0) + 1;
  }
  return groups;
}

// Tải các nhóm keys của 1 skin, lưu thành <Key>_<n>.ogg (n từ 0). Trả về { Key: số file }.
export async function downloadAudio(champ, skin, id, keys) {
  const files = await allFiles(champ);
  // key có thể chứa dấu cách (vd 'SFX BasicAttack OnCast') -> lưu file thay dấu cách bằng '_'
  const re = new RegExp(`^File:${champ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ${skin} (.+?)(?: \\d+)?\\.ogg$`);
  const sel = files.filter((t) => { const m = t.match(re); return m && keys.includes(m[1]); }).sort();
  const urls = {};
  for (let i = 0; i < sel.length; i += 40) {
    const r = await fetch(`${API}&prop=imageinfo&iiprop=url&titles=${encodeURIComponent(sel.slice(i, i + 40).join('|'))}`).then((x) => x.json());
    for (const p of Object.values(r.query.pages)) urls[p.title] = p.imageinfo?.[0]?.url;
  }
  const count = {}, errors = [];
  for (const t of sel) {
    const k = t.match(re)[1];
    const n = (count[k] = (count[k] ?? 0) + 1) - 1;
    if (!urls[t]) { errors.push('không có url: ' + t); continue; }
    const blob = await fetch(urls[t]).then((x) => x.blob());
    const fname = k.replace(/\s+/g, '_');
    const res = await fetch('/__save?path=' + encodeURIComponent(`assets/sfx/${id}/${fname}_${n}.ogg`), { method: 'POST', body: blob }).then((x) => x.text());
    if (res !== 'ok') errors.push(t + ': ' + res);
  }
  return { count, errors, missing: keys.filter((k) => !count[k]) };
}
