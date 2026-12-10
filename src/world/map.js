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