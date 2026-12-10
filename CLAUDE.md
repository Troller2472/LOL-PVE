# LOLPve — game bắn góc nhìn thứ 3 PvE dùng model League of Legends

Người dùng nói tiếng Việt: trả lời tiếng Việt, comment trong code tiếng Việt.

- Chạy: `node server.js` → http://localhost:5173. Trong app thì dùng preview `game` ở `.claude/launch.json`. Nếu cổng 5173 đang bận thì app tự đổi sang 5174.
- Three.js 0.170 lấy qua importmap (unpkg) trong `index.html`. Runtime vẫn nạp `game.js` (root).
- **Mã nguồn đã tách** trong `src/` theo mô hình game (xem `src/README.md` + `src/manifest.json`). `game.js` = file build tự sinh.
  - Sửa code: sửa trong `src/*` rồi chạy `node tools/build-game.js`.
  - Không sửa tay `game.js`. `game.monolith.backup.js` = bản gốc 1 cục (tham chiếu).
- Model tướng do người dùng tự tải (file `.glb` trong `~/Downloads`), mỗi tướng **dùng animation có sẵn trong model của chính nó**.
- `server.js` có thêm endpoint dev `POST /__save?path=assets/sfx/<id>/<file>.ogg` để trình duyệt ghi file âm thanh về đĩa.
- **Có thể có session Claude khác cùng sửa.**
  - Trước khi sửa, đọc lại phần liên quan trong `src/`; không ghi đè cả file bằng bản cũ.
  - Nếu file trong `assets/` bỗng biến mất, hỏi người dùng trước.

## Cấu trúc game.js (tìm theo tên, số dòng hay đổi)

| Phần | Tên trong code |
|---|---|
| Âm thanh | `AC`, `sfxBuf`, `SYNTH` (tiếng tạo bằng code), `loadSfx`, `sfx(key, {vol,pos,minGap})`, `vo(key,{chance})` (lồng tiếng, không chồng câu) |
| Tướng | `CHAMPS.<id> = {...}` (Tristana nằm trong khai báo `CHAMPS`, các tướng sau gán thêm `CHAMPS.yasuo/teemo/masteryi/ambessa/galio = {...}`) |
| Anim 2 lớp | `LOWER_RE` / `buildLowerSet` (xương nửa dưới), `Layer`, `playFull`, `lock(name,{dur,cancel,loop,speed,onEnd})` = khoá cả người, `isBrokenClip` |
| Tải tướng | `loadChampion` (áp `clipTrim`, tự scale theo `headHeight`, gán nhãn slot, tải âm thanh) |
| Kỹ năng | hàm riêng từng tướng (`triQ`, `yasQ`, `teeQ`, `yiQ`, `ambQ`, `galQ`…), bảng `SKILLS.<id> = { q, e, jump, r }` |
| Hook | `HOOKS.<id>` (xem bảng dưới) |
| VFX | `TEX` (texture canvas), `PFX` + `emit(pos, {...})` (hạt: `glow`/`star`/`smoke`), `glow`, `shockwave`, `decal`, `pillar`, `ribbon`, `dashTrail`, `zap`, `slashFx`, `boom`, `groundSlam`, `fireBurst`, `magicBurst`, `lightFlash` (4 đèn cố định), `TRAIL` (đuôi đạn theo `kind`), `updateStatusFx` (khiên, bất tử `P.invFxT`/`P.invFxColor`, hồi máu `P.healFx`, thiêu đốt). Bloom: `composer` (không MSAA, khử răng cưa bằng `fxaaPass`), tắt bằng `GAME.bloom(false)` |
| Hiệu năng | `QUALITY` / `setQuality` / `watchQuality` (tự hạ cấp khi < 57 fps: pixel ratio, cỡ bóng, bóng cập nhật cách frame, tắt bóng, tắt bloom; ép cấp `GAME.quality(n)`, `-1` = tự động). `PERF` + `GAME.perf.on = true` đo ms từng phần của `step`. Quái: LOD anim theo khoảng cách / ngoài khung nhìn, tự ẩn model ngoài khung nhìn, bóng tròn giả `BLOB_MAT`. Hạt: `emit` tự bớt khi pool đầy, `uMaxPx` giới hạn cỡ hạt |
| Bắn / đánh | `tryAttack` (bắn xa, `fireShot`), `meleeAttack` / `meleeHit` (cận chiến), `spawnProj` (đạn: `kind`, `pierce`, `homing`, `visual`), `onPlayerHit` |
| Thân trên ngắm | `AIM`, `setupAimPose`, `applyAimPose` (chạy sau `mixer.update`) |
| Quái | `CREEPS`, `ETYPES`, `updateEnemies` (field quái: `slowT`, `rootT`, `blindT`, `kupT`, `poison`, `bomb`) |
| Mini boss | `ai: 'miniboss'` (Bùa Đỏ `red`, Bùa Xanh `blue`): `atk` + `skills` trong `ETYPES`, hàm skill trong `MINI_SKILLS`, chạy qua `startCast` / `tickCast` / `cancelCast` (cảnh báo `teleCircle` / `teleLine`). Ra ở đợt lẻ từ `DIFF.miniFrom`, luân phiên `DIFF.miniTypes` |
| Tiến triển | `PR` (cấp, exp, vàng, `items`, `augs`), `ST` (chỉ số tổng, đơn vị %), `AUGS` (lõi), `ITEMS` (trang bị, key = id LoL, `role`: `tank`/`ap`/`fighter`/`adc` = nhóm trong cửa hàng `ITEM_GROUPS`; hook `onHit`/`onCast`/`onKill`/`onHurt`/`afterHurt`/`update`/`dyn`/`dmgMult(e, src)`), `recalcStats`, `updateProgress`, `HIT_SRC`/`withSrc` (nguồn sát thương `atk`/`skill`/`aug`), `MODAL` (`'aug'`/`'shop'` = tạm dừng game) |
| Căn cứ | Bố cục (cạnh phần Map): `BASE` (bệ hồi sinh `spawn` z=+36, hồi máu nhanh), `STRUCTS` (0 = nhà chính `NEXUS`, 1–2 trụ ta, 3–5 trụ địch), `LANES` (cổng quái `spawn`, điểm đi `pts`, `goal`), `laneBlocked` (không đặt cột trên đường), `addStructPillars` / `structCollide` (công trình là 1 mục trong `pillars`, có `st`). Hành vi (sau phần Đợt): `TUR`, `structMax`, `turretDmg`, `turretShot` / `turretPick`, `hitStruct`, `creepHitStruct`, `playerHitStruct` (chỉ đòn đánh thường), `destroyStruct` / `rebuildStruct`, `creepTarget` (mục tiêu quái), `loseGame` / `showLose` / `restartGame`, `updateBase`. Model ở `assets/objects/` |
| Long Giới (rồng) | Phần `LONG GIỚI` (sau `updateBase`): `DR_C` (0,0,-520), `inRealm` (z < `REALM_Z`), `RG`, `ARMS` (fire N / water E / earth S / chem W), `DRAGON`, `SOULS`, `DR_HP`, `ETYPES.d_<el>` (`ai: 'dragon'`, `boss: true`, `skills`, `mechAt`), quái phụ `d_core` / `d_spirit` (`ai: 'dadd'`, `proc` = dựng bằng code `procModel`). Trạng thái `DS`. Kỹ năng `DSK` + `DPLAN` (chủ phòng chọn tham số) + cơ chế `DMECH`, gửi qua `EACT.dsk` / `EACT.dmech`. Hệ thống: `lob`, `hazard`, `warnAt`, `dobj`, `EP` (cột đá Thổ Long). AI `dragonThink`, `updateDragonUnit`, `bossTakeMult`. Luồng: `openRealm` / `startCine` / `startFight` / `resetFight` / `onDragonDeath` / `dragonDead` / `setSoul` / `winGame`. Mỗi frame `updateRealm` + `updateRealmHud`. Model `assets/bosses/<el>.glb` (chem = `chemtech.glb`) |
| Hư Không (màn cuối) | Phần `HƯ KHÔNG` (sau `updateRealmHud`): `VOID_C` (0,0,+620), `inVoid` (z > `VOID_Z`), `VB`, `voidClamp`, `V_CAMP` / `V_PAD` / `VG_POS`, `VRIFTS` (6 khe nứt), `VOID` (trạng thái, `ph`: load/intro/rest/wave/outro/escort/won/lost), `VCREEPS` + `ETYPES.v_*`, `loadVoid`, `buildVoid`. Vua Poro `PORO` (giả công trình `kind: 'poro'`), `PSK` / `poroCast` / `poroThink`, `poroHurt` / `poroDamage`, bánh quy `buyCookie` (phím F). Boss `ai: 'vboss'` (`def.vb`): `VSK` + `VPLAN`, `voidBossThink`, `voidBossAtk` (`EACT.vsk` / `EACT.vatk`), `voidBossSetup`, `onVoidBossDeath`. Cơ chế boss `VM` (`def.vmAt` / `def.vmech`, trạng thái `e.vm`, `vmEndHost`, `vStun`, `vmStatus`), quái phụ `ai: 'vadd'` (`v_egg` / `v_eye` / `v_portal`, model `VPROC`, `updateVoidAdd`). Lồng tiếng boss `VVO` / `loadVoidVo` / `bossVo`, tiếng skill `VSK_SFX`. Đợt: `voidHost`, `startVoidWave`, `voidSwarm`, `escortTick`. Cảnh phim `VC` / `VC_SLIDES` / `voidCineCamera`. Mạng `netSendVoid` / `voidSync` / `voidNetEvent` (`vd`, `vps`, `vw`, `vck`). HUD `updateVoidHud`. Model `assets/void/` |
| Lòng Hư Không (sau Hư Không) | Phần `LÒNG HƯ KHÔNG` (trước `P.pos.copy(BASE.spawn)`): `ABY_C` (0,0,1500), `inAbyss`, `AISL` / `ABR` / `ALAMP` / `ARIFT` / `APED` / `AFLOAT`, `ABY` (trạng thái, `ph`), `loadAbyss` / `buildAbyss`, `abyClamp` / `abyTarget`, Kai'Sa `KAI` / `KSK` / `kaiThink`, boss `v_rq` / `v_bel` (VSK `rq*` / `b*`, VM `tunnel` / `ascend` / `devour`), `abyHost`, `abyNetEvent`, `updateAbyss` / `updateAbyssHud`, cảnh phim `VC_SLIDES.fall/throne/flee/end` + `abyCineShot` |
| Map | **Chỉ 1 map** `MAPS.valley` "Thung Lũng Hoàng Hôn": vùng chơi chữ nhật `bounds {hw, hl}` (`pushOut` + camera kẹp theo đó), vòm trời `skyDome`, đường đất / sông / cầu / cây / vách đá / núi dựng trong `buildMap` (InstancedMesh qua `instanced`, dải theo đường cong `stripGeo`, texture điểm ảnh `pixelTex` + `vnoise`, loang màu nền nhân trong shader `GROUND_MACRO`). Vật cản = mục trong `pillars` có hitbox vô hình. Ô chọn map ở sảnh tự ẩn khi chỉ 1 map |
| Chơi chung | `NET` (ws, `on`, `id`, `host`, `players`, `remotes`), quái qua mạng: `ENID`, `EACT` / `enemyAct`, `netSendEnemies`, `netEnemyEvent`, `ghostMove`, `netApplyHits`, `coopCount` / `coopHp`, `netConnect` / `netLeave` / `netSend` / `netEv`, `netSendState` (20 lần/giây), avatar người khác `avatarSrc` / `makeAvatar` / `avPlay` / `avAim` / `updateRemotes` (nội suy trễ `NET_DELAY`), `netEvent` (`shot`, `slash` — chỉ hình ảnh, đạn `owner: 'remote'`), sảnh `renderLobby` (`#mpBox`). Server: phòng WebSocket `/ws` trong `server.js` |
| Debug | Bảng debug người chơi: phím **F9** hoặc `?debug=1` (`DBG`, `dbgToggle`, `dbgWave`, `dbgVoid`, `dbgAbyss`, `dbgRealm`; bất tử `DBG.god` chặn trong `hurtPlayer` / `die`, kháng choáng `DBG.noCC` trong `hurtPlayer`, 1 hit 1 kill `DBG.oneHit` trong `damageEnemy`). `window.GAME`: `panel()` (bảng anim, phím Tab đã tắt), `chooseChamp`, `step(n)`, `key(code)`, `shoot(on)`, `keys`, `cam`, `orbit(a)`, `freeze(on)`, `P`, `enemies`, `sfxBuf`, `upper`, `lower`, `AP`, `CFG`, `ANIM` |

## Quy trình thêm tướng mới

### 1. Copy model và soi

```
cp ~/Downloads/<file>.glb assets/<id>.glb        # id: chữ thường, không dấu cách (masteryi, teemo)
node tools/inspect-glb.js assets/<id>.glb
node tools/inspect-glb.js assets/<id>.glb <anim đánh> <anim skill>   # biểu đồ chuyển động theo khung
```

Script in ra những thứ sau; đọc kỹ trước khi viết config:

- **Xương chính và vũ khí**:
  - Chọn `muzzle` là xương ở đầu nòng hoặc mũi kiếm, ghi tay nào đang cầm.
  - Nếu vũ khí không nằm dưới xương tay, khai báo `weapon: { root, hand }` để vũ khí bám theo tay.
- **[HỎNG]**: anim gần như không có dữ liệu. Game tự thay bằng idle, nên đừng gán cho skill (Yasuo `Spell1_Wind` làm tướng lún xuống đất).
- **giật đầu / giật cuối**: khung đầu hoặc khung cuối ở thân, đầu, vai nhảy mạnh. Cắt bằng `clipTrim`.
- **Biểu đồ**: số lớn là đoạn đang vung hoặc chém. Dãy số nhỏ kéo dài phía sau là đoạn thu tay về idle; với anim đánh thì cắt bỏ đoạn này. Anim đánh của Yi dài 1.83s nhưng nhát chém chỉ ở khung 5–12.

### 2. Tải âm thanh từ wiki

Không tải được bằng curl hay Node vì wiki trả 403; không tìm cách vượt chặn. Cách làm:

1. Mở trang game trong browser pane.
2. Chạy bằng `javascript_tool`:

```js
const W = await import('/tools/wiki-audio.js?v=' + Date.now());
await W.listAudio('Master Yi');            // xem các nhóm: '<Skin> <Key>': số file
await W.downloadAudio('Master Yi', 'Original', 'masteryi',
  ['BasicAttack','Attack','Q','W','E','R','Death','Laugh','Joke','Taunt','Recall','Respawn','Kill']);
// -> { count: { Q: 7, ... }, missing: [...] }  ; file lưu thành assets/sfx/<id>/<Key>_<n>.ogg (n từ 0)
```

- **Chọn skin**: tên anim kiểu `masteryi_2013_*`, `*.ASU_Teemo.anm` hoặc `Attack1` trơn nghĩa là skin gốc, dùng `Original`. Nếu model là skin khác thì dùng tên skin đó (vd `PROJECT`).
- **Wiki thường chỉ có lồng tiếng (VO)**, không có tiếng hiệu ứng skill. Khi đó tiếng cast/hit/nổ dùng `SYNTH` trong game.js:
  - `cannon`, `bigCannon`, `impact`, `explosion`, `whoosh`, `toss`, `stick`, `powerUp`;
  - `blow`, `gasPuff`, `shimmer`, `swish`, `bladeHit`, `hum`.

  Cần tiếng mới thì thêm recipe vào `SYNTH`. Nếu wiki có nhóm `SFX ...` (như Yasuo, Ambessa) thì dùng file thật.
- `count` trả về dùng để điền `seq('Q_', n)`. Key có dấu cách được lưu bằng `_`, ví dụ `SFX_BasicAttack_OnCast_0`.

### 3. Viết config `CHAMPS.<id>`

Viết trước dòng `let CHAMP = null;`. Copy từ tướng cùng kiểu: bắn xa thì theo `teemo` / `tristana`, cận chiến thì theo `yasuo` / `masteryi`.

```js
CHAMPS.<id> = {
  name, model: 'assets/<id>.glb',
  headHeight: 2.55,          // tự scale để xương Head cao từng này (m). Yordle đầu to: ~1.0 (Teemo) — kiểm tra bằng mắt
  // hoặc scale: 1.6           // scale cố định (Tristana)
  yawOffset: 0,
  muzzle: ['<đầu nòng>', '<dự phòng>', 'R_Hand'],
  weapon: { root, hand },    // chỉ khi vũ khí không gắn vào tay
  lowerRoots: ['Root_Lower'],// chỉ khi skeleton đã tách sẵn nửa dưới (Yasuo); còn lại dùng LOWER_RE
  clipTrim: { '<anim>': [frameĐầu, frameCuối] },  // @30fps, frameCuối KHÔNG lấy (AnimationUtils.subclip)
  sfx: { base: 'assets/sfx/<id>/', sounds: { voAtk: [...], voQ: seq('Q_', n), death: [...], recall, respawn, laugh, joke, taunt, dance }, synth: { key: 'recipe' } },
  slots: { q, e, jump, r },  // nhãn ô skill (HTML, <br>)
  help: { q, e, jump, r },   // mô tả trên thẻ chọn tướng
  cfg: { camera, player, attack, q, e, jump, r },
  anim: { idle, idleAlt, idleIn, run, runFast, runHaste, runSlow, attacks: [...], crit, q, e, jump, r,
          death, respawn, recall, recallEnd, stunned, knockIn, knock, danceIn, dance, laugh, taunt, joke },
};
```

**Phím:**

| Phím | Slot |
|---|---|
| Q | `q` |
| E | `e` |
| Space | `jump` |
| R | `r` |
| B | về nhà |
| 1–4 | emote |

**Tên âm thanh mà code chung tự phát:**

| Key | Khi nào phát |
|---|---|
| `shot` / `critShot` / `hit` | bắn xa (`fireShot`, `onPlayerHit`) |
| `atkCast` / `critCast` / `atkHit` / `critHit` / `empHit` | cận chiến |
| `voAtk` | thỉnh thoảng nói khi đánh |
| `voKill` / `voMulti` | hạ quái |
| `death` / `voDeath` | chết |
| `respawn` | hồi sinh |
| `recall` / `voRecall` | về nhà |
| `dance` / `laugh` / `joke` / `taunt` | emote |

`growl`, `thud`, `creepDie`, `spit`, `boom` là tiếng của quái, `loadSfx` tự thêm.

**Các tùy chọn `cfg.attack`:**

| Field | Dùng cho |
|---|---|
| `rate`, `damage`, `critChance`, `color` | chung |
| `projSpeed`, `range` | bắn xa |
| `holdPose: true` | anim bắn ngắn hơn nhịp bắn: giữ tư thế ngắm tới phát sau (Teemo) |
| `melee: true`, `range`, `arc` | cận chiến: hình quạt trúng |
| `lockFrac` | phần nhịp đứng yên |
| `hitFrac` | thời điểm trúng trong lúc khoá |
| `lunge` | lao tới |
| `critMult` | hệ số chí mạng |
| `animSpan` | anim trải bao nhiêu nhịp, mặc định 1.5 |

Riêng `P.hasteT` dùng `CFG.q.moveMult` / `CFG.q.rateMult` và anim `runHaste`. Tướng nào dùng nó cho skill khác (E của Teemo, R của Yi) thì vẫn đặt hai giá trị đó trong `q` và ghi chú lại.

### 4. Viết kỹ năng và hook

Hàm skill đặt trước dòng `// hook riêng từng tướng`, rồi đăng ký vào `SKILLS.<id>` và `HOOKS.<id>`.

**Mẫu hàm skill:**

```js
function xxQ() {
  if (P.cd.q > 0 || P.state !== 'loco') return;
  P.cd.q = CFG.q.cd;
  // anim: lock(ANIM.q, {...}) = cả người đứng yên;
  //       hoặc upper.play(...) + P.upperT = ... (nếu không di chuyển thì lower.play(...)) = vừa đi vừa cast
  // hiệu ứng trễ: after(giây, () => { if (P.state === 'dead') return; ... })
  // âm thanh: sfx('qCast'); vo('voQ', { chance: 0.8 });
}
```

**Các hook trong `HOOKS.<id>` (đều tùy chọn):**

| Hook | Khi nào chạy / dùng để làm gì |
|---|---|
| `update(dt)` | mỗi frame |
| `active()` | trả `{ q, e, jump, r }`: ô skill sáng viền |
| `passive()` | chuỗi hiện dưới thanh máu |
| `onAttack()` | lúc bắn |
| `onHit(pr, e)` | đạn của người chơi trúng quái |
| `onKill(e)` | hạ quái |
| `beforeSwing()` | cận chiến: trả `{ name, double, lunge, mult, emp, aoe }` (`aoe` = bán kính đập đất trước mặt, nội tại Galio) |
| `attackPool()` | danh sách anim đánh |
| `bonusDmg()` | sát thương cộng thêm |
| `dmgTaken()` | hệ số sát thương nhận vào |
| `ccImmune()` | trả true = miễn hất tung / choáng khi bị đánh (Ambessa W, R) |
| `voAtk()` | key lồng tiếng khi đánh |
| `locoAnim(anim, moving)` | đổi anim đi/đứng (Galio E vận khiên: `spell2_idle` / `spell2_run`) |
| `moveMult()` | hệ số tốc chạy |
| `noAttack()` | true = không đánh thường (đang vận / cast thân trên) |

Bị khống chế: `hurtPlayer` đặt `P.ccLock = true` (lock do choáng / hất tung, `lock()` / `endLock` tự xoá) và `P.stunT` (sao vàng quanh đầu, `updateStunStars`). Skill dùng được khi bị khống chế: kiểm `P.ccLock` rồi `endLock(true)` (xem `galCanCast(true)`).

Không cần sửa `index.html`: thẻ chọn tướng và nhãn ô skill tự sinh từ `CHAMPS`.

`help` là hàm `(c, f) => chuỗi` có **số liệu cụ thể** (`atk` = đánh thường): `c` = cfg, `f.s(x)` sát thương kỹ năng, `f.a(x)` sát thương đòn đánh, `f.cd(slot)`, `f.p(tỉ lệ)`, `f.hp(tỉ lệ)` (xem `skillFmt` / `skillText`). Màn chọn tướng + mục KỸ NĂNG trong cửa hàng (P) hiện số đã cộng chỉ số hiện tại.

### 5. Kiểm tra (bắt buộc, trong browser pane)

- **Mở tướng:** `navigate http://localhost:<port>/?champ=<id>`, đợi tải xong, chạy `await GAME.chooseChamp('<id>')`.
  - Mỗi lần sửa `game.js` thì tải lại trang.
  - Đổi tướng thì cũng phải tải lại trang (`?champ=`).
- **Rồi điều khiển bằng script:**
  - Pane bị ẩn thì `requestAnimationFrame` không chạy: dùng `GAME.step(n)` (n frame, 1/60s) thay vì đợi.
  - `G.P.invT = 9999` để không chết.
  - Kéo quái về một chỗ: `G.enemies.forEach(e => { e.pos.set(...); e.def.speed = 0; e.atkT = 99 })`.
  - `G.shoot(true/false)` để bắn, `G.key('KeyQ')` để bấm phím, `G.keys.KeyW = true` để giữ phím di chuyển.
- **Kiểm tra từng skill có tác dụng:** máu quái, `blindT`, `poison`, cooldown, `sfxBuf` có đủ key.
- **Chụp màn hình:**
  - Xoay camera: `G.orbit(góc)`, `G.cam.pitch`.
  - `G.freeze(true)` dừng game để chụp đúng khung.
  - Bảng Tab (`#animList button`) để xem từng anim.
- **Đo thân trên có giật không:** trong lúc đứng bắn, chạy bắn và ngắm lệch hướng, mỗi frame lấy `bone.getWorldQuaternion` của `Spine1` / `Head` và so góc với frame trước.
  - Quay liên tục trên 20°/frame là lỗi.
  - Riêng khung bắt đầu cú vung của anim thì giật mạnh là bình thường.
- **Đo FPS:** pane bị ẩn/máy dao động ±30% nên lấy trung vị thời gian `GAME.step(1)` + `gl.readPixels` 1 pixel (ép đợi GPU), chạy 2–3 lượt lấy tốt nhất. Mốc: 60 quái + đánh nhau ≥ 60 fps ở cấp chất lượng 0 trên máy dev (i5-12450H, GPU Intel UHD, 1024×768).
- `read_console_messages` (onlyErrors) phải sạch.
- Kiểm tra lại cả các tướng cũ nếu có sửa code chung: `applyAimPose`, `tryAttack`, `meleeAttack`, `Layer`.

## Chơi chung (đang làm theo giai đoạn)

- `server.js` chứa **nhiều phòng** (`rooms`: mã 4 ký tự -> phòng, tối đa `MAX_ROOMS`), mỗi phòng tối đa 8. Phòng trống tự xoá. Sảnh: Tạo phòng (`hello.create`), nhập mã / bấm phòng trong danh sách (`hello.room`, danh sách lấy từ `GET /rooms` mỗi 3s), Vào nhanh (không mã = phòng đông nhất còn chỗ). Mã không tồn tại -> `noroom`. Link mời = `?room=MÃ` (tự điền ô mã, nút Copy link). Mọi tin nhắn chỉ chuyển trong cùng phòng (`me.room`). Chủ phòng = người vào sớm nhất; rời phòng thì chuyển cho người kế tiếp. Chỉ chủ phòng đổi map.
- Mỗi máy tự mô phỏng tướng của mình, gửi `st` (vị trí, hướng, tên clip + thời điểm của 2 lớp anim, xoay thân trên, máu). Server chỉ chuyển tiếp `st` / `ev` kèm `f` = id người gửi.
- Đổi tướng = tải lại trang: `sessionStorage` giữ `lolpve.net` (tên) + `lolpve.token` + `lolpve.room` (mã phòng), server giữ chỗ 10s nên vào lại không mất quyền chủ phòng. Bấm Rời phòng gửi `bye` để rời ngay.
- Giai đoạn 1 (xong): sảnh, map, thấy nhau đi lại / ngắm / đánh thường.
- Giai đoạn 2 (xong): quái + đợt chạy ở **chủ phòng** (`updateWaves`, AI trong `updateEnemies`). Máy khác giữ **bản sao** (`e.ghost`): không chạy AI, vị trí nội suy từ `es` (`ghostMove`), máu = min(máy mình, chủ phòng).
  - Quái nhắm người gần nhất: `targetList` / `nearestTarget` (cả avatar người khác, bỏ qua người chết / tàng hình `st.sl`). Mục tiêu lưu ở `e.tgt` — skill quái dùng `e.tgt`, **không dùng `P.pos`**.
  - Đòn quái: chủ phòng gọi `enemyAct(e, kiểu, o)` = chạy `EACT[kiểu]` + gửi `ea`; máy khác chạy cùng `EACT` trên bản sao. Mỗi máy chỉ kiểm tra trúng **tướng của chính mình** (`hurtPlayer`, `playerHittable`). Thêm đòn quái mới thì viết vào `EACT`, dữ liệu trong `o` không được dùng khoá `k` / `i` / `a`.
  - Người chơi đánh bản sao: `damageEnemy` gom vào `netQueueHit`; khống chế (`slowT`, `rootT`, `blindT`, `kupT`, `kb`) tự phát hiện bằng `netCCDetect`; gửi `eh` riêng cho chủ phòng (`to`), chủ phòng áp bằng `netApplyHits` (không áp lại chỉ số).
  - Hạ quái: ai cũng nhận exp + vàng (`progressKill`, chia `coopCount()`); hiệu ứng "khi hạ gục" chỉ chạy ở người hạ (`killEnemy(e, mine)`).
  - Độ khó: `coopCount()` (quái thường ×1 → ×2 tối đa), `coopHp(def)` (tổng máu ≈ 1 + 0.8×(số người − 1); mini boss / thủ lĩnh chỉ tăng máu).
  - Chủ phòng rời: người kế tiếp `adoptGhosts()` tiếp quản; mất kết nối thì chơi tiếp một mình với quái đang có. Vào phòng người khác thì `clearEnemies()`.
  - Khi `NET.on` game **không dừng** khi mở menu / cửa hàng / chọn lõi. Chủ phòng thu nhỏ tab thì quái đứng yên với mọi người (trình duyệt ngừng `requestAnimationFrame`).
- Giai đoạn 3 (xong): người khác thấy skill + nghe tiếng.
  - **Ghi lại hiệu ứng**: các hàm VFX (`emit`, `boom`, `slashFx`, `shockwave`, `sfx`, `spawnProj`…, danh sách `FX_NAMES`) được bọc. Khi `FX.rec` bật, lời gọi được tuần tự hoá (`fxSer`) và gửi thành sự kiện `fx` trong `netSendState`; máy nhận phát lại sau `NET_DELAY` (`netFxReplay`, `FX.replay`). `FX.rec` bật quanh `updatePlayer`, `updateProgress`, `onKey`, đạn của người chơi; `after()` nhớ `FX.rec` lúc hẹn giờ. `vo()` không gửi (lồng tiếng chỉ máy mình).
  - `emit` < 3 hạt bị bỏ, có giới hạn tốc độ (`FX_EMIT_RATE`). Đạn phát lại = `owner: 'remote'`, dmg 0 (`replayProj`). Tiếng phát lại dùng bộ âm của tướng người kia (`loadRemoteSfx` / `rsfx`).
  - **Skill mới thường không cần làm gì thêm** nếu chỉ dùng các hàm VFX đã bọc. Phải gửi sự kiện riêng khi skill tạo mesh/vật thể tồn tại lâu ngoài các hàm đó: tường Yasuo (`wall`), nấm Teemo (`shroom` / `shroomx`) → `netSkillEvent`.
  - Trạng thái kéo dài gửi trong `st`: `sl` tàng hình, `iv` ẩn model (Yi Q), `bu` màu khiên/bất tử → `avStatus`.
  - Chưa đồng bộ: hào quang emit từng frame dưới ngưỡng, khiên `addFx` của Ambessa W (chỉ có `bu`), bom Tristana dính trên quái, rune/hào quang chạy nhanh của Yi.
- Giai đoạn 4 (xong): cấp / vàng / lõi / cửa hàng vốn riêng từng máy (`PR`), cấp hiện trên nhãn avatar (`lv` trong `st`).
  - Bảng lõi: chơi chung không dừng game nên chỉ tự mở khi `augSafe()` (giữa 2 đợt hoặc không quái trong 14m); còn lại bấm **N**. Máy khách cập nhật `W.active` từ sự kiện `wave`.
  - Gục / cứu (`DOWN`, `startDown` / `updateDown` / `endDown`): có người khác trong phòng thì chết = gục tại chỗ, Enter bị khoá. Đồng đội còn sống đứng trong `REVIVE_R` đủ `REVIVE_T` giây thì dậy tại chỗ với `REVIVE_HP` máu, giữ hồi chiêu. Hết `downTime()` (8s + 1.2s/đợt, tối đa 30s) thì hồi sinh ở điểm xuất phát. Cả đội gục: còn tối đa `WIPE_T` giây.
  - Máy người gục tự tính tiến độ từ vị trí avatar người khác, gửi `rv` / `dn` trong `st`. Người khác vẽ `reviveRing` + nhãn "GỤC Ns" + chữ "Đang cứu…" (`updateReviveTip`).
  - `respawn(force, here)`: gọi thường = Enter (bị chặn khi đang gục chơi chung).
- Giai đoạn 5: map cũ (meadow / ashen / moon) đã bỏ, chỉ còn `valley` (xem bảng cấu trúc). Code giếng hồi máu (`pool`) / đom đóm (`flies`) trong `buildMapExtras` vẫn giữ.
  - Chi tiết riêng map dựng trong `buildMapExtras` (cho vào `mapGroup` để tự dọn), chạy mỗi frame trong `updateMapFx`. **Không thêm đèn** cho map.
  - Mọi thứ dựng từ `rng(seed)` cố định để mọi máy giống nhau. Hồi máu ở giếng: mỗi máy tự tính cho tướng của mình.
  - Chụp màn hình khi pane bị ẩn (screenshot trả ảnh cũ): vẽ `renderer.domElement` sang canvas ngay sau `GAME.step`, `toBlob`, POST `/__save?path=assets/sfx/<thư mục tạm>/x.ogg`, đổi tên sang .jpg ngoài project rồi xem; xong xoá thư mục tạm.
- Test: 2 tab trong browser pane (`tabs_create` + `navigate`). Tab bị ẩn không chạy `requestAnimationFrame` nên không gửi `st`: gọi `GAME.step(n)` + `await` giữa các lần để tin nhắn đi.
- `/__save` chỉ nhận request từ chính máy này (loopback và không có `x-forwarded-for`, vì ngrok cũng nối từ localhost). Server chặn file/thư mục bắt đầu bằng `.`.

## Căn cứ: trụ, nhà chính, 3 đường quái

- Mọi map dùng chung bố cục: phía -z là 3 trụ địch + 3 cổng quái, phía +z là 2 trụ ta, nhà chính, bệ hồi sinh. Thêm map không cần làm gì thêm; cột của map tự tránh đường quái.
- Quái ra lần lượt ở 3 cổng (`updateWaves`), đi theo `LANES`: mỗi đường là `ctrl` (điểm điều khiển) → đường cong Catmull-Rom `L.curve`, lấy mẫu ~5m thành `pts` / `path` (dài ~105–125m). Nghỉ giữa 2 đợt `WAVE_REST` = 20s (đợt 1: `WAVE_FIRST` = 10s), HUD đếm ngược `#nextWave`. `creepTarget`: người chơi trong tầm gây hấn (10m, quái bắn xa 14m, +10m trong 4s sau khi bị đánh — `e.aggroT`) → điểm kế tiếp trên đường → trụ ta cuối đường → nhà chính.
  - Quái đang đánh công trình có `e.tgS`. Đòn quái gây sát thương công trình qua `creepHitStruct` (bite, matk), slam, đạn `sdmg`. Mini boss không dùng skill lên công trình. Thêm đòn quái mới thì gọi `creepHitStruct` nếu cần.
- Trụ ta bắn quái (đạn `owner: 'turret'`), trụ địch bắn người chơi (đạn `owner: 'enemy'`, đuổi theo). Đạn trụ `kind: 'tbolt'` bay xuyên vật cản.
- Phá trụ địch (còn trụ khác) -> 1.2s sau `summonSuper` gọi 1 Siêu Lính `ETYPES.superm` (model `assets/creeps/super_chaos.glb`, `fixed: true` = 10000 máu / 300 sát thương cố định, không theo đợt / số người; `combo` = Attack1 → Attack2 liên tiếp qua `EACT.combo` rồi nghỉ tới hết `atkCd`; `punch: true` = đấm rung màn hình) ở cổng đường đó (trụ 3/4/5 = đường 0/1/2), chỉ chủ phòng tạo.
- Trụ địch chỉ mất máu bởi đòn đánh thường (đạn `kind: 'shot'` chạm hitbox trụ, `meleeHit`). Phá được thưởng vàng + exp cho mọi người.
- Trụ vỡ dựng lại sau `TUR.<phe>.rebuild` đợt. Xong đợt: công trình phe ta hồi 25%. Máu công trình tăng theo đợt (`structMax`, giữ %).
- Nhà chính bể → `loseGame`: 2.6s sau dừng game (`LOSE.frozen`), hiện bảng Thất bại. Chơi lại = tải lại trang (`?champ=`).
- Chơi chung: chủ phòng tính máu + chọn mục tiêu trụ. Máu gửi trong `es` (`s`, 0 = vỡ → `structSync`), trụ bắn `etf`, người khác đánh trụ địch `esd` (gửi riêng chủ phòng), thua `elose`, chơi lại `erst` (chỉ chủ phòng bấm, cả phòng tải lại).

## Long Giới: 4 rồng + Rồng Ngàn Tuổi (hết map)

- Phá đủ 3 trụ địch (`destroyStruct`) -> 1.5s sau `openRealm(true)`:
  - Hết đợt quái (`updateWaves` dừng khi `DS.open`), quái còn lại tan biến.
  - Cảnh phim `CINE` (khoá điều khiển, bất tử), mở cổng `VP` ở `V_GATE` (0,0,-50).
  - Đi vào cổng -> dịch chuyển tới sảnh Long Giới (`DR_C`); cổng `RP` đưa về.
  - Hồi sinh / về nhà = bệ `R_PAD` trong sảnh (`curSpawn`), mua đồ ở đó được.
- Vùng đi được = sảnh tròn + 4 hành lang + 4 đấu trường (`realmClamp`, gọi từ `pushOut`). Bước vào đấu trường -> `startFight`. Cả đội rời đấu trường đủ lâu -> `resetFight` (rồng hồi đầy).
- Rồng dùng chung hệ quái (`makeEnemy`, `damageEnemy`, mạng `ENID`). `bossTakeMult`: 0 khi `imm` / `immT` (trồi lên, khiên cơ chế); Thổ Long giáp ×0.3 trừ khi `armorT`; `vulnT` ×1.35. Miễn hất tung / trói / mù / đẩy lùi.
- Cơ chế:
  - Hỏa `inferno`: 3 Lõi Dung Nham, phá hết trong 18s, không thì nổ toàn sân.
  - Thủy `surge`: Linh Thủy bơi về rồng, chạm = hồi 8%; rồng hồi 2%/giây khi đang triều cường.
  - Thổ: dụ `charge` húc vào cột đá -> vỡ giáp 12s; còn < 2 cột thì `rise` dựng lại.
  - Hóa Kỹ: tái sinh 1 lần (`revive`, 40% máu), thành `zomb` tự mất máu + để vệt khí độc.
  - Elder 2 phase: `ascend` ở 50%; kỹ năng `p2` (`elemental`, `skyfall`) + vòng lửa mép sảnh.
- Anim rồng (5 model chung skeleton):
  - idle `SRU_dragon_idle_aggro1.anm`, `Run`, gầm `Spell2`, `Landing`, `Death`, choáng `SRU_dragon_idle_alert3.anm`.
  - Trồi lên `SRU_Dragon_Spawn.anm` (elder: `SRU_Dragon_elder_Spawn.anm`).
  - `Attack1` / `Spell1` chỉ có cổ-đầu -> ghép với idle bằng `mergeClip` thành `bite` / `breath`. Miệng = `Buffbone_Cstm_FireStart`.
- Sát thương rồng: `dmg` trong `ETYPES.d_*` × `DR_DMG` (= 2, buộc né chiêu).
- Cân bằng: `DR_HP` = 110000 (Tristana / Yi cấp 13 + 4 món ~1100 DPS, đánh trúng ~60% -> ~4 phút). Thổ ×0.62, Hóa Kỹ ×0.8 (+40% khi tái sinh), Elder ×2.4. Nhiều người: máu `coopHp`, sát thương `dmgK` (+15%/người), hồi chiêu −6%/người.
- Linh hồn: rồng hạ đầu tiên -> `PR.soul` (cả đội). `SOULS[el]` có `st` + hook như trang bị (`hookSrcs`, `recalcStats`).
- Hạ 4 con -> 12s sau Elder thức tỉnh giữa sảnh. Hạ Elder -> `elderSlain` -> 6.5s sau chủ phòng `startVoid` (màn Hư Không, xem dưới). `winGame` / `showWin` cũ không còn được gọi.
- Chơi chung: chủ phòng chạy AI + chọn tham số skill (`DPLAN`). Sự kiện `ed` (1s/lần và khi đổi): `o` mở, `oc` vừa mở (khách cũng chiếu cảnh phim), `st`, `so`, `w`. `edr` = huỷ trận. Mỗi máy kiểm tra trúng tướng của mình (`hitMe`).
- Debug:
  - `GAME.openRealm(cine)`, `GAME.realmTp(el)` (tới cửa đấu trường; không có `el` = bệ sảnh), `GAME.DS`, `GAME.startFight(el)`.
  - Ép `d.mechDone = [1,1,1]` để bỏ cơ chế.
  - Chơi 1 người: bảng chọn lõi (`MODAL === 'aug'`) dừng game, chặn bắn → `G.key('Digit1')`.
  - Ngắm bằng `G.cam.yaw = atan2(dx, dz) + PI` bị lệch theo vai camera ở cự ly < 10m nên đạn trượt. Dùng `GAME.damageEnemy`.
  - Tab ẩn không tự chạy: rồng bên chủ phòng có thể còn `immT` (đang trồi lên) và bỏ đòn của khách.

## Hư Không: bảo vệ Vua Poro (màn cuối)

- Hạ Elder -> cả đội dịch chuyển tới The Void (`enterVoid`). Cấp / đồ / lõi / linh hồn giữ nguyên; độ khó quái = `DIFF` ở mức `vLv(n)` = `VOID.lv` (12) + n -> trâu hơn thung lũng.
- Cảnh phim intro (Hư Không xâm lấn, Malzahar thao túng quái rừng) -> 10 đợt (`VN`). Quái rừng + `v_mite` / `v_grub` / `v_spawn` (bắn) / `v_crab` (`poroOnly`) / `v_khazix` + `v_reksai` (`hunter`: luôn đuổi tướng; Rek'Sai vồ hất tung `pounce.knock`). Ra từ 6 khe nứt, tối đa `VCAP` con sống.
  - Mục tiêu quái: `creepTarget` -> `voidTarget` (tướng trong tầm gây hấn, không thì Vua Poro). Đòn quái lên Poro đi qua `hitStruct` (-> `poroHurt`), đạn quái `sdmg` chạm Poro trong `updateProjectiles`.
  - Triều Hư Không (`voidSwarm`): từ đợt 2, ngẫu nhiên, rất đông từ 1 khe nứt (`VOID.burst`).
  - Boss: đợt 5 Cho'Gath, 7 Vel'Koz, 10 Malzahar (`VBOSS_AT`, máu cố định `VBOSS_HP` × coop). Miễn hất tung / trói / mù / đẩy lùi; `vImmT` / `vShield` = miễn sát thương, `vulnT` = +35% (`bossTakeMult`). `pctHp` / hành quyết coi như boss.
  - Cơ chế (theo mốc máu `vmAt`, chủ phòng quyết định kết thúc bằng `vsk` `vmEnd`; giải được = `vStun` choáng + `vulnT`):
    - Cho'Gath `hunger` (70% / 35%): gầm 7s, dồn 8% máu nó để ngắt; trượt = nhảy lên Vua Poro (−70% máu vua, Cho hồi 8%). Skill `eggs`: 3 trứng, 10s nở 2 `v_grub` + 2 `v_mite`.
    - Vel'Koz `eyes` (75% / 50% / 25%): khiên + 3 Mắt Hư Không bắn tướng, 10s (`VM.eyes.T`); trượt = Tia Hủy Diệt (`VEL_BEAM_DMG` = 5000 sát thương chuẩn mỗi tướng: `hurtPlayer(d, { trueDmg: true })` bỏ qua mọi giảm sát thương, khiên vẫn đỡ; 50% máu vua).
    - Malzahar `portals` (85% / 45%, kèm `rise`): khiên khi còn cổng, cổng gọi `v_mite` 3.5s/lần, Malzahar vẫn đánh. Skill `graspKing`: xích 6s rút 3%/s máu vua, đứng chắn trên xích đủ 1.5s (cộng dồn, khách gửi `vbk`) = cắt + choáng 2.5s.
  - Âm thanh boss từ wiki (skin gốc): `assets/sfx/chogath|velkoz|malzahar/`. Nạp khi vào màn, không qua `loadSfx`.
- Vua Poro (`assets/void/poro_king.glb`, anim Idle1 / Run / Spawn / Missiles / Fire / Jump / King_Death): chủ phòng chọn kỹ năng (`poroThink`): hồi máu tướng trong 18m, cầu tuyết vào chỗ đông quái, gió băng đẩy lùi, Vương Miện Băng (miễn 5s khi < 35% máu, 1 lần/đợt). Máu `poroMax()` tăng theo đợt; tự hồi chậm khi không bị đánh 5s.
- Phím F: Bánh Quy Poro (`cookieCost`), hồi 18% máu vua. Khách gửi `vck`, chủ phòng hồi.
- Hạ Malzahar -> quái tan biến -> cảnh phim outro -> hộ tống Poro tới cổng (`escortTick`: bị áp sát thì đi chậm, giữa đường có Triều Hư Không) -> vào cổng = cảnh phim win (cổng phong ấn, Malzahar kéo cả đội vào trong) -> `startAbyss` (Lòng Hư Không, xem dưới). Poro gục = `showVoidLose`.
- Debug: `GAME.startVoid(false)` (vào thẳng, bỏ cảnh phim), `GAME.VOID` (`n`, `ph`, `restT`, `queue`), `GAME.spawnVoidBoss('v_cho' | 'v_vel' | 'v_malz')`, `GAME.voidSwarm(i)`, `GAME.setVPh('escort')`, `GAME.PORO`.

## Lòng Hư Không: Bel'Veth (màn cuối thật)

- Sau cảnh phim win của Hư Không, chủ phòng gọi `startAbyss` -> mọi máy `enterAbyss` -> cảnh phim `fall` -> rơi xuống bệ `A_PAD` (z ≈ 1560). Vùng `inAbyss` = z > `ABY_Z` (1100); `inVoid` giờ là `VOID_Z < z < ABY_Z`.
- Bản đồ: 5 đảo nổi `AISL` (0 Bờ Vực, 1 Đèn, 2 Nữ Hoàng, 3 Khe Nứt, 4 Ngai) nối bằng cầu `ABR` (khoá đến khi mở, có thể tắt `offT` / sập `gone`). Ra khỏi đảo/cầu = rơi (`abyClamp` đặt `P.abyFall`, `abyFall`: −30% máu, −45% lúc thoát, +20 ăn mòn). Quái rơi khỏi đảo thì chết.
- Ăn Mòn `ABY.cor` (0–100, `abyCorTick`): +1/s, +3/s lúc Nuốt Chửng, −10/s trong vùng sáng đèn (`inLight`); bị đánh cộng thêm (`abyHurtCor`). ≥50: mất máu dần + nhận ×1.2 sát thương (`modDmg`). 100 = bùng nổ. Phím F = Bánh Quy Băng (`abyCookie`, 400 + 150×chặng, −35 ăn mòn).
- Pha (`ABY.ph`, chủ phòng chạy `abyHost`): `fall` -> `lamp` (đứng thắp Đèn chính `LAMP_T` 45s, quái `abyTrickle`) -> `queen` (Rek'Sai Nữ Hoàng `v_rq`: `rqDig` / `rqShriek` / `rqBrood`, cơ chế `tunnel` ở 50%: trượt = tắt cầu 10s + hồi 10%) -> `rifts` (đóng 3 khe `ARIFT` đúng thứ tự số hiện ra, sai = Triều + reset) -> `ascend` -> cảnh phim `throne` (`throneCine`, Kai'Sa xuất hiện) -> `boss` Bel'Veth `v_bel` -> `flee` (cảnh phim) -> `escape` (đảo sập theo `ESC_PLAN`, chạy về `AGATE`) -> cảnh phim `end` -> `showAbyWin`.
- Kích thước: Hang Nữ Hoàng r34, Ngai r50 (gấp đôi bản đầu). Vị trí đèn `ALAMP` tính theo đảo (`[đảo, dx, dz, r, main]`), `APED` / `AFLOAT` / `KAI_AT` theo `AISL[4]`. Skill Rek'Sai nhân `RQ_K`. Cầu chỉ vẽ đoạn giữa 2 mép đảo (va chạm vẫn là đoạn tâm–tâm). Đổi kích thước đảo thì chỉnh lại `ESC_PLAN` (tốc chạy ~7.5m/s).
- Trang trí `buildAbyssDecor` (chỉ hình, không va chạm, gần hết là `abyInst` = InstancedMesh): san hô, nấm sáng, cột đổ, vết nứt, thác Hư Không (`AFX.fallTex` cuộn), cột cầu, đá + pha lê quay quanh Ngai (`AFX.orbit`), tháp gai + xương sườn ở xa, bụi sáng (`AFX.motes`), Mắt Hư Không trên trời (`AFX.eye`, bám camera theo `EYE_OFF`, mở to theo pha Bel'Veth). `spot()` tránh đèn / bệ / miệng cầu. Camera far = 300 nên vật ở xa phải trong ~280m.
- Bel'Veth: to gấp đôi, phạm vi skill gấp đôi qua hằng `BEL_K` (= 2; model tự scale theo `def.h`). 10 skill: `bq` (lướt xuyên cả Ngai tới mép bên kia, 2/3/4 lần theo pha, trúng khi lướt qua), `bw`, `be`, `br`, `bSpear` (tia gai toả sao, `spikeBand` = 1 InstancedMesh / dải), `bTide` (vòng sóng có khe hở, `yawArcGeo`), `bSweep` (tia đuôi quét cung), `bPull` (xoáy kéo tướng rồi nổ), `bRain` (mưa san hô), `bsw`. Thứ tự trong `skills` = ưu tiên. Cả đội gục -> boss hồi 20%. **3 pha** (không có chữ báo pha, chỉ cảnh phim):
  - Pha 1 (100–50%): bộ skill thường. 50% -> cơ chế `rage` = cảnh phim `bp2` 6.5s (gồng `Channel_In`, gầm `Channel_Wndup` / `Channel_Loop`, gai toả khắp Ngai) -> `belP2`.
  - Pha 2 (50–0%): skill mạnh hơn (`def.p2`: Q 4 lần lướt, W/E dài hơn), `bFlood` ngập sàn (đứng trên trụ nổi `AFLOAT`), **vẫn anim thường**. 20% -> `devour` (đứng 3 bệ `APED` đủ `PED_T`; giải = choáng 7s, trượt = hồi 10%).
  - Hết máu pha 2 -> `killEnemy` gọi `belNoDie` (giữ 1 máu) -> cơ chế `ascend` = cảnh phim `bp3` 8.5s (`Spell4` chậm, to dần, đèn Ngai phóng sét, nổ + gai, `Idle_Ult`) (thanh máu mới = `BEL_P3` × máu cũ) -> `belP3`: `def.p3`, to ×1.5, **bộ anim Ult** (skill chọn anim theo `def.p3`).
  - Cảnh phim `bp2` / `bp3`: `VC_SLIDES` với `s: []` (không chữ), camera trong `abyCineShot` bám **xương đầu** (`Spell4` có chuyển động gốc, model rời `e.pos`). Cột sáng / gai đặt sau lưng hoặc chừa khe phía trước mặt để không che camera. Nhãn tên đảo + nhãn Kai'Sa ẩn khi `VC.on`.
  - Hết máu pha 3 -> cơ chế `heart` (Tim Hư Không): bất tử, Kai'Sa bị xúc tu trói (`kaiBind`: không đi / không bắn, `KAI.bound`), 4 `v_core` (Lõi Hư Không, `VPROC.vcore`) trên 4 trụ nổi do người chơi tự phá, nhịp tim nổ dưới chân tướng mỗi 4s. Phá hết trong 30s -> `e.finalOk` + Kai'Sa `fin` kết liễu (chủ phòng `killEnemy` sau 2.2s). Trượt -> 50% máu tướng, boss hồi 25%, đánh hết máu lại lặp lại. Chỉ chết khi `e.finalOk`.
- Kai'Sa đồng minh (`KAI`, `kaiThink` chạy ở chủ phòng, gửi `vak`): theo người chơi, giữ 10m với boss, `KSK` atk / q / w (đánh dấu `vulnT` 4s) / r (khiên đồng đội máu thấp) / `bar` (loạt tên khi Nuốt Chửng thành công) / `fin` (kết liễu, sau khi xúc tu đứt). Lúc `devour` tự vận 1 bệ (giữ bệ đã chọn, tốc 0.6) -> 1 mình không giải được, người chơi phải đứng bệ.
- Mạng: `abySend` / `abySync` / `abyNetEvent` (`vad` trạng thái, `vak` Kai'Sa, `vab` / `vac` / `var` / `vap`: khách báo tiến độ đèn / khe / bệ). Sự kiện đi qua nhánh mặc định của `voidNetEvent`.
- Model `assets/void/belveth.glb`, `assets/void/kaisa.glb`; âm thanh `assets/sfx/belveth/`, `assets/sfx/kaisa/` (map trong `VVO`).
- Debug: `GAME.VOID.on = true` rồi `GAME.abySkip('lamp' | 'queen' | 'rifts' | 'boss' | 'escape')` (bỏ cảnh phim, vào thẳng pha), `GAME.ABY`, `GAME.KAI`, `GAME.AISL`, `GAME.ABR`, `GAME.abySetPh(ph)`. Ép skill / cơ chế boss: `GAME.bossCast('bTide')`, `GAME.bossCast('vm_rage')`, `GAME.bossCast('rqDig', 'v_rq')`. Chụp góc tự do: `GAME.camShot = [[x,y,z],[nhìn x,y,z]]; GAME.freeze(true)`. Đi trọn chuyển cảnh: `startVoid(false)` -> `setVPh('escort')` -> `setVPh('won')`, step ~25s.

## Cấp · Lõi Công Nghệ · Cửa hàng

- Hạ quái được exp = `score` của quái và vàng = `score × GOLD.perKill`. Xong đợt được thêm vàng. Tối đa cấp 20 (`MAX_LV`, `xpNeed`). Mỗi cấp +5% sát thương, +6% máu (`PER_LV`).
- Ở cấp 5/10/15/20 được chọn 1 trong 3 lõi theo bậc trong `AUG_AT` (1 = Bạc, 4 = Vàng, 8 = Kim Cương). Mỗi lần chọn được đổi 1 lần. Phím 1–3 để chọn nhanh.
- Tên và icon lõi lấy từ op.gg (`/vi/lol/modes/aram-mayhem/<tướng>/augments`, dữ liệu nằm trong `self.__next_f` của trang, `rarity` 1/4/8). Hiệu ứng được viết lại cho hợp game PvE.
- Trang bị `tankOnly: true` (Trái Tim Khổng Thần `3084`: +10 máu tối đa mỗi quái hạ, cộng dồn `PR.hsStk`, mất khi bán) chỉ mua được khi tướng có `tank: true` trong `CHAMPS` (hiện: Galio).
- Chỗ tiêu vàng khi đủ đồ:
  - Nâng cấp trang bị ★1–★3 (`UPG`, `upgradeItem`, `PR.itemLv[id]`): mỗi bậc +25% chỉ số `st` (nội tại giữ nguyên), giá = giá món × 0.5 / 0.8 / 1.2. Lên ★3 mở hiệu ứng đặc biệt `ITEM_X3[id]` (`d` + hook như trang bị, vào `hookSrcs` qua `itemX3(id)`, chạy sau hook gốc; `fired(key, cd)` = hook gốc vừa kích hoạt). Thêm món nâng cấp được thì viết thêm `ITEM_X3`. Riêng 3026 / 3742 xử lý trong `tryRevive` / onHit gốc. Chỉ món cuối (`upgradable`: không cơ bản, không là thành phần ghép). Chỉ số món luôn lấy qua `itemSt(id)`, không đọc thẳng `ITEMS[id].st`. Bán hoàn 70% cả vàng nâng cấp (`sellPrice`), mất bậc.
  - Đổi lõi: 1 lượt miễn phí mỗi lần chọn, sau đó trả vàng (`rerollCost`, 400 ×1.5 mỗi lần mua, tính cả game, `PR.rerollBuys`). Phím R trong bảng lõi.
  - Mua lõi ngẫu nhiên (`buyAug`, nút `#shopAug`): 8000 + 2000 mỗi lần (`AUG_BUY`), bậc Bạc 55% / Vàng 33% / Kim Cương 12%, đẩy vào `PR.queue` rồi mở bảng chọn.
- Phím P mở cửa hàng (xem ở đâu cũng được) nhưng **chỉ mua / bán khi đứng trên bệ hồi sinh** (`atShop`, kiểm trong `canBuy` / `sellItem`). Icon trang bị lấy từ Data Dragon của Riot. Mua đồ có `from` thì thành phần đang có được trừ vào giá. Chỉ được mang 1 đôi giày, tối đa 6 món. Bán lại được 70% giá.
- **Mọi sát thương của người chơi phải đi qua `damageEnemy`**: hàm này áp dụng `modDmg` (chỉ số, Xói Mòn…) và `afterHit` (hút máu, hook `onHit` của lõi và trang bị).
  - Đòn đánh thường phải gọi trong `withSrc('atk', …)`. Đạn `kind: 'shot'` và `meleeHit` đã làm sẵn.
  - Sát thương của lõi dùng `augHit` hoặc `augMissile` (`kind: 'aug'`), để không kích hoạt lõi khác (tránh vòng lặp).
- Kỹ năng mới **phải đặt `P.cd.<slot>` khi dùng**. `castSlot` dựa vào cooldown tăng lên để biết kỹ năng đã được dùng, rồi mới gọi `onCast` của lõi.
- Độ khó theo đợt nằm trong `DIFF` (trước `makeEnemy`):
  - Máu, sát thương, tốc độ và nhịp đánh của quái tăng theo đợt.
  - Từ đợt 4 bắt đầu có quái tinh anh, mỗi 5 đợt có thủ lĩnh.
  - Mỗi con quái có `def` riêng, tạo bằng `scaledDef`. Sửa `e.def` chỉ ảnh hưởng con đó; `ETYPES` vẫn là chỉ số gốc.
  - Đường máu quái được chỉnh để khớp với ước lượng sức người chơi: khoảng đợt 11 người chơi chạm trần (cấp 20, đủ 6 ô đồ), sau đó máu quái tăng chậm lại.
- Chỉ số máu, tốc chạy và tầm đánh được ghi đè vào `CFG.player` / `CFG.attack` từ `PR.base`. Đừng sửa thẳng `CFG.player.hp` ở chỗ khác.

## Lỗi đã gặp — đừng lặp lại

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Thân trên lộn vòng khi anim bắn dừng ở khung cuối | Mixer của Three.js **không ghi lại xương nếu giá trị không đổi** → phần xoay mình cộng thêm sau `mixer.update` bị cộng dồn | `applyAimPose` có `aimRestore` / `aimSave` trả xương về giá trị anim. Mọi chỗ khác sửa xương sau `mixer.update` cũng phải làm như vậy |
| Giật ở đầu mỗi phát bắn | Chạy lại đúng clip đang phát (restart) thì nhảy cóc, không crossfade được | Tướng chỉ có 1 anim bắn thì cho 2 clip luân phiên (Teemo: Attack1 + Crit). `tryAttack` đã tự tránh chọn trùng clip |
| Gập người hoặc vặn đầu ở đầu/cuối skill | Khung lỗi trong file model | `clipTrim` (xem `inspect-glb.js`) |
| Tướng lún đất, đứng đơ | Anim [HỎNG] | Chọn anim khác (Yasuo Q3 dùng `Spell1C`) |
| Tướng to gấp đôi | `headHeight` sai vì đầu Yordle rất to | Teemo dùng 1.0; chụp màn hình so với quái |
| Tàng hình không mờ | Đổi `material.transparent` sau khi đã compile | Đặt `material.needsUpdate = true` |
| Hết thời gian mà hàm kết thúc không chạy | Hàm có điều kiện `if (!(T > 0)) return` mà lại gọi sau khi đã trừ T về ≤ 0 | Gán T > 0 tạm thời rồi mới gọi (xem `breakStealth`) |
| Súng chỉ lên trời (Caitlyn cũ) | `Gun_Root` không gắn vào tay | `weapon: { root, hand }` |
| Bấm skill không ăn khi đang đánh cận chiến | Đang trong `lock` của nhịp chém | Cho phép huỷ như `yiQ` (kiểm tra `gameTime - P.lastSwing`) |
| Vào game đứng đơ vài giây | `idleIn` được `lock` lúc tải tướng; clip IdleIn của Ambessa dài 5.2s | Chọn clip `idleIn` ngắn (≤2s) |
| Tướng trượt đi rồi giật về chỗ cũ | Anim có root motion (`Root.position` x/z đổi nhiều). Spell4_Hit của Ambessa bắt đầu với Root lùi ~5m | Đo `Root.position` của clip; đặt `P.pos` ở đích lúc bắt đầu anim thay vì lướt |
| Mảng đen lớn trên màn hình | Shader ra NaN (vd `pow` số âm, `smoothstep` cạnh ngược) → bloom lan NaN | `clamp` trước `pow`; dùng `1.0 - smoothstep(lo, hi, x)` |
| Số đèn trong scene đổi giữa chừng → giật | Three.js compile lại shader mọi vật liệu | Dùng pool đèn `FXL` (`lightFlash`), không `new PointLight` trong skill |
| FPS tụt mạnh khi đông quái | MSAA (`samples`) trên render target HalfFloat của composer tốn ~6ms GPU; quái đổ bóng thật + `frustumCulled = false` | Không dùng MSAA cho composer; quái `castShadow = false` + bóng tròn; tự ẩn model ngoài khung nhìn |
| `moving is not a function` | Tham số trùng tên hàm `moving()` | Đặt tên tham số khác |
| Khách không nhận được sự kiện mạng | Sự kiện gửi qua `netEv` có khoá `t` -> đè `t: 'ev'` nên server bỏ qua | Không dùng khoá `t` (cũng như `k` / `i` / `a` của `enemyAct`) trong dữ liệu gửi đi |
| `Cannot access 'EACT' before initialization` | Gán `EACT.x` ở phần code nằm trên khai báo `const EACT` | Gán cạnh `EACT.dsk` / `EACT.dmech` |
| Boss đứng đơ mãi sau khi cơ chế thất bại | Lúc bắt đầu cơ chế đặt `e.busyT = 99`, nhánh thất bại quên trả lại | Mọi nhánh kết thúc cơ chế (`vmEndHost`) phải đặt lại `e.busyT` (vd `= 1`) |
| Bảng chọn lõi bật giữa cảnh phim, Enter không hồi sinh được | `augSafe` không biết đang chiếu phim | `augSafe` trả false khi `VC.on` / `CINE` |
| `Cannot access 'VB_VO' before initialization` | `Object.assign(VSK_SFX / VB_VO)` đặt trên dòng khai báo const | Gán sau `const VB_VO` |
| Lòng Hư Không ghi "Quái còn 45" mà không có quái | Triều Hư Không lúc hộ tống nạp `VOID.burst`, Poro vào cổng thì `voidHost` ngừng nên hàng đợi treo mãi | `voidWin` + `enterAbyss` xoá `VOID.queue` / `burst`; HUD trong Lòng Hư Không chỉ đếm quái sống |
| Bel'Veth quay lưng về camera giữa cảnh phim | Anim emote `Taunt` / `Laugh` của Bel'Veth tự xoay người | Cảnh phim dùng `Channel_*` / `Spell4` (giữ hướng mặt) |
| Bom Tristana E dính mãi trên rồng, không nổ / không cộng dồn | Nhánh `ai: 'dragon'` / `'vadd'` trong `updateEnemies` `continue` sớm, bỏ qua phần tick chung | Gọi `tickBomb(e, dt)` trong từng nhánh. Trạng thái mới trên quái cũng phải tick ở các nhánh đó |
| Yasuo R không dùng được lên boss | Boss xoá `kupT` mỗi frame (miễn hất tung) | `knockupEnemy` đặt thêm `e.airMark`; `yasR` nhận `kupT > 0 || airMark > gameTime` |
| Rồng 30k máu bay mất trong 3s | Lõi / trang bị gây % máu quái (Gươm Vô Danh `e.hp * 0.06` mỗi phát) | Dùng `pctHp(e, f, cur)`: boss tính như quái 2500 máu. Hành quyết (Đá Bay) bỏ qua boss |

## Sau khi xong

- Báo người dùng: skill nào dùng anim nào, anim nào thiếu hoặc hỏng, âm thanh nào lấy từ wiki và âm thanh nào tạo bằng code, và những gì chưa kiểm tra được (vd chưa nghe thử, chưa chơi bằng chuột thật).
- Cập nhật file này nếu gặp lỗi mới.
