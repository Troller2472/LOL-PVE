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
