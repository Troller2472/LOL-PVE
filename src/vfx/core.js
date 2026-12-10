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