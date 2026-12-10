// Static server tối giản (không cần cài gì). Chạy: node server.js  ->  http://localhost:5173
// Có thêm phòng chơi chung qua WebSocket ở /ws (tự cài, không cần npm). Nhiều phòng (mã 4 ký tự), mỗi phòng tối đa 8 người.
// GET /rooms -> danh sách phòng đang mở (JSON).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PORT = process.env.PORT || 5173;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

// Request đến thẳng từ máy này (không qua ngrok/proxy). ngrok agent cũng nối từ localhost
// nhưng luôn thêm header x-forwarded-for, nên phải kiểm cả hai.
function isLocal(req) {
  const a = req.socket.remoteAddress || '';
  const loop = a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
  return loop && !req.headers['x-forwarded-for'] && !req.headers['x-real-ip'] && !req.headers.forwarded;
}

const server = http.createServer((req, res) => {
  // Dev: lưu file âm thanh tải từ trình duyệt vào assets/sfx/<champ>/<file>.ogg — chỉ cho máy này
  if (req.method === 'POST' && req.url.startsWith('/__save?')) {
    if (!isLocal(req)) {
      res.writeHead(403);
      return res.end('local only');
    }
    const rel = new URLSearchParams(req.url.split('?')[1]).get('path') || '';
    if (!/^assets\/sfx\/[a-z0-9_]+\/[A-Za-z0-9_.-]+\.(ogg|mp3)$/.test(rel)) {
      res.writeHead(400);
      return res.end('bad path');
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const file = path.join(ROOT, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.concat(chunks));
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end();
  }
  if (req.url.split('?')[0] === '/rooms') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(roomList()));
  }
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  // chặn thoát khỏi thư mục game và file/thư mục ẩn (.claude, .git...)
  if (!file.startsWith(ROOT + path.sep) || path.relative(ROOT, file).split(path.sep).some((s) => s.startsWith('.'))) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('404');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
});

// =====================================================================
//  WebSocket tối giản (RFC 6455): chỉ text frame, ping/pong, close
// =====================================================================
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
function wsSend(sock, str) {
  if (sock.destroyed) return;
  const data = Buffer.from(str);
  const n = data.length;
  let head;
  if (n < 126) head = Buffer.from([0x81, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  sock.write(Buffer.concat([head, data]));
}
function wsControl(sock, op, payload = Buffer.alloc(0)) {
  if (!sock.destroyed) sock.write(Buffer.concat([Buffer.from([0x80 | op, payload.length]), payload]));
}
// đọc các frame đã đủ trong buf; trả phần còn thừa
function wsParse(buf, onFrame) {
  for (;;) {
    if (buf.length < 2) return buf;
    const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80;
    let len = buf[1] & 0x7f, off = 2;
    if (len === 126) { if (buf.length < 4) return buf; len = buf.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (buf.length < 10) return buf; len = Number(buf.readBigUInt64BE(2)); off = 10; }
    if (len > 1 << 20) return null; // quá lớn: đóng kết nối
    const mOff = off;
    if (masked) off += 4;
    if (buf.length < off + len) return buf;
    const data = Buffer.from(buf.subarray(off, off + len));
    if (masked) for (let i = 0; i < len; i++) data[i] ^= buf[mOff + (i & 3)];
    onFrame(op, data, !!fin);
    buf = buf.subarray(off + len);
  }
}

// =====================================================================
//  PHÒNG: nhiều phòng / server, mỗi phòng có mã 4 ký tự (rooms: mã -> phòng). Phòng trống thì xoá.
//  Chủ phòng = người vào sớm nhất; rời thì chuyển cho người kế tiếp.
//  Khi tải lại trang (đổi tướng), client gửi lại token cũ: giữ chỗ 10s để không mất quyền chủ phòng.
//  Tin nhắn JSON { t: ... }:
//   client -> server: hello{name,champ,token,room?,create?,rname?} · bye · st{...} (trạng thái ~20Hz) · ev{...} (sự kiện) · map{id} (chủ phòng) · info{champ,name}
//     hello: create = tạo phòng mới (tên rname) · room = mã phòng muốn vào · không có cả hai = vào nhanh phòng còn chỗ (không có thì tạo)
//   server -> client: welcome{id,host,map,players,room,rname} · join{p} · leave{id} · host{id} · map{id} · info{id,...} · full · noroom
//   st / ev được chuyển tiếp nguyên văn cho người khác (cùng phòng) kèm f = id người gửi
// =====================================================================
const MAX_PLAYERS = 8, GRACE_MS = 10000, MAX_ROOMS = 60;
const rooms = new Map();
const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ I/O/0/1 cho dễ đọc
function newRoom(rname) {
  let code;
  do { code = Array.from({ length: 4 }, () => CODE_CH[crypto.randomInt(CODE_CH.length)]).join(''); } while (rooms.has(code));
  const room = { code, rname: rname || 'Phòng ' + code, players: new Map(), host: null, map: 'valley', seq: 0, created: Date.now() };
  rooms.set(code, room);
  console.log(`[phòng ${code}] tạo (${rooms.size} phòng)`);
  return room;
}
const online = (room) => [...room.players.values()].filter((p) => p.sock);
function roomList() {
  return [...rooms.values()].map((r) => ({
    code: r.code, name: r.rname, n: r.players.size, max: MAX_PLAYERS,
    host: r.players.get(r.host)?.name || '', map: r.map,
  })).sort((x, y) => y.n - x.n);
}
const pub = (p) => ({ id: p.id, name: p.name, champ: p.champ, joined: p.joined });
function broadcast(room, obj, except) {
  const s = typeof obj === 'string' ? obj : JSON.stringify(obj);
  for (const p of room.players.values()) if (p.sock && p !== except) wsSend(p.sock, s);
}
function pickHost(room) {
  const alive = online(room).sort((a, b) => a.joined - b.joined);
  const h = alive[0]?.id ?? null;
  if (h !== room.host) { room.host = h; if (h) broadcast(room, { t: 'host', id: h }); }
}
function dropPlayer(p) {
  const room = p.room;
  room.players.delete(p.id);
  broadcast(room, { t: 'leave', id: p.id });
  if (room.host === p.id) pickHost(room);
  console.log(`[phòng ${room.code}] ${p.name} rời (${room.players.size}/${MAX_PLAYERS})`);
  if (!room.players.size) { rooms.delete(room.code); console.log(`[phòng ${room.code}] xoá (${rooms.size} phòng)`); }
}
function findToken(token) {
  for (const r of rooms.values()) for (const p of r.players.values()) if (p.token === token) return p;
  return null;
}
const clean = (s, n) => String(s ?? '').replace(/[<>&"'`]/g, '').trim().slice(0, n);

server.on('upgrade', (req, sock) => {
  if (req.url.split('?')[0] !== '/ws' || !req.headers['sec-websocket-key']) return sock.destroy();
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + WS_GUID).digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sock.setNoDelay(true);
  let buf = Buffer.alloc(0), me = null, frag = [];

  const onMsg = (txt) => {
    let m;
    try { m = JSON.parse(txt); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (!me) {
      if (m.t !== 'hello') return;
      const token = clean(m.token, 40) || crypto.randomUUID();
      const want = clean(m.room, 8).toUpperCase();
      let old = findToken(token);
      // vào lại trong thời gian giữ chỗ — chỉ khi không đòi tạo phòng mới / vào phòng khác
      if (old && (m.create || (want && want !== old.room.code))) {
        clearTimeout(old.dropT);
        if (old.sock) { old.sock.destroy(); old.sock = null; }
        dropPlayer(old);
        old = null;
      }
      let room;
      if (old) {
        clearTimeout(old.dropT);
        old.sock?.destroy();
        me = old;
        room = me.room;
      } else {
        if (m.create) {
          if (rooms.size >= MAX_ROOMS) { wsSend(sock, JSON.stringify({ t: 'noroom', why: 'many' })); return sock.end(); }
          room = newRoom(clean(m.rname, 24));
        } else if (want) {
          room = rooms.get(want);
          if (!room) { wsSend(sock, JSON.stringify({ t: 'noroom', room: want })); return sock.end(); }
        } else {
          room = [...rooms.values()].filter((r) => r.players.size < MAX_PLAYERS).sort((x, y) => y.players.size - x.players.size)[0] || newRoom('');
        }
        if (room.players.size >= MAX_PLAYERS) { wsSend(sock, JSON.stringify({ t: 'full' })); return sock.end(); }
        me = { id: 'p' + ++room.seq, token, joined: Date.now(), room };
        room.players.set(me.id, me);
      }
      me.sock = sock;
      me.name = clean(m.name, 16) || 'Người chơi ' + me.id.slice(1);
      me.champ = clean(m.champ, 20);
      if (!room.host) room.host = me.id;
      wsSend(sock, JSON.stringify({ t: 'welcome', id: me.id, token, host: room.host, map: room.map, room: room.code, rname: room.rname, players: online(room).map(pub) }));
      broadcast(room, { t: old ? 'info' : 'join', p: pub(me), ...pub(me) }, me);
      console.log(`[phòng ${room.code}] ${me.name} ${old ? 'vào lại' : 'vào'} (${room.players.size}/${MAX_PLAYERS})`);
      return;
    }
    const room = me.room;
    switch (m.t) {
      case 'st': case 'ev': {
        m.f = me.id;
        const to = m.to && room.players.get(m.to); // gửi riêng 1 người (vd đòn đánh quái -> chủ phòng)
        if (to) { if (to.sock) wsSend(to.sock, JSON.stringify(m)); }
        else broadcast(room, m, me);
        break;
      }
      case 'info':
        if (m.name != null) me.name = clean(m.name, 16) || me.name;
        if (m.champ != null) me.champ = clean(m.champ, 20);
        broadcast(room, { t: 'info', ...pub(me) });
        wsSend(sock, JSON.stringify({ t: 'info', ...pub(me) }));
        break;
      case 'map':
        if (me.id !== room.host) return;
        room.map = clean(m.id, 20) || room.map;
        broadcast(room, { t: 'map', id: room.map });
        break;
      case 'bye': // bấm Rời phòng: rời ngay, không giữ chỗ
        me.sock = null;
        dropPlayer(me);
        me = null;
        sock.end();
        break;
      case 'ping':
        wsSend(sock, JSON.stringify({ t: 'pong', c: m.c }));
        break;
    }
  };

  sock.on('data', (chunk) => {
    buf = wsParse(Buffer.concat([buf, chunk]), (op, data, fin) => {
      if (op === 8) return sock.end();
      if (op === 9) return wsControl(sock, 10, data);
      if (op === 1 || op === 0) {
        frag.push(data);
        if (fin) { const txt = Buffer.concat(frag).toString('utf8'); frag = []; onMsg(txt); }
      }
    });
    if (buf === null) sock.destroy();
  });
  const onClose = () => {
    if (!me || me.sock !== sock) return;
    me.sock = null;
    // giữ quyền chủ phòng trong thời gian chờ vào lại; hết hạn thì dropPlayer chuyển cho người kế tiếp
    const p = me;
    p.dropT = setTimeout(() => dropPlayer(p), GRACE_MS);
  };
  sock.on('close', onClose);
  sock.on('error', () => sock.destroy());
});

server.listen(PORT, () => console.log(`Game: http://localhost:${PORT}`));
