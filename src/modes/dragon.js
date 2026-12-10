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