# src/ — cấu trúc game (chia từ game.js)

`game.js` ở root = file build, browser nạp trực tiếp. **Không sửa tay**.
Sửa trong `src/` rồi build:

```bash
node tools/build-game.js
```

Thứ tự ghép nằm ở `src/manifest.json` (theo dependency, trên xuống dưới).

## Map file

| File | Nội dung |
|---|---|
| `core/imports.js` | import Three.js + addons |
| `core/config.js` | `CFG` chung |
| `core/scene.js` | renderer/scene/camera/lights/bloom/FXAA, `QUALITY`, resize |
| `core/loop.js` | `step`, `frame`, `clock`, boot debug `?debug=1`, export `window.GAME` |
| `audio/audio.js` | `AC`, bus volume, `SYNTH`, `sfx`/`vo`, `loadSfx` |
| `data/champions.js` | `CHAMPS` (config + anim + sfx + cfg + help từng tướng) |
| `world/map.js` | `MAPS`, `buildMap`/extras/fx, terrain, pillars |
| `world/base.js` | `BASE`, `STRUCTS`, `LANES`, cổng, đèn, va chạm, decor căn cứ |
| `world/structures.js` | model/HP trụ-nhà chính, bắn trụ, mục tiêu quái, thua/thắng, `updateBase` |
| `vfx/core.js` | texture/hạt `PFX/emit`, đèn flash, glow/shockwave/decal/ribbon/zap/slash, `FX` recorder, status VFX |
| `player/state.js` | state `P`, `lock/endLock`, aim pose, `loadChampion` |
| `player/movement.js` | input, camera follow, di chuyển, va chạm, HUD crosshair state phụ |
| `player/damage.js` | `hurtPlayer`, chết/hồi sinh người chơi, hit helpers |
| `combat/actions.js` | đánh thường (xa/cận), Tristana skill, action wiring |
| `combat/projectiles.js` | `spawnProj`, trail, cập nhật đạn, nổ/chạm |
| `skills/yasuo.js` | Yasuo + Teemo + Master Yi + Ambessa skills |
| `skills/galio.js` | Galio + Heimerdinger skills/turret |
| `skills/registry.js` | `HOOKS`, `SKILLS`, `castSlot`/dispatch |
| `enemies/creeps.js` | `DIFF`, `ETYPES` creep, spawn/update AI, wave, aggro, creep combat |
| `modes/dragon.js` | Long Giới: map, rồng/boss, skill/cơ chế, soul, flow, HUD |
| `modes/void.js` | Hư Không: map, Poro, boss/đợt/hộ tống/cine/net hook, HUD |
| `modes/abyss.js` | Lòng Hư Không: map, Kai'Sa, Rek'Sai/Bel'Veth, cơ chế, flow, HUD |
| `progression/core.js` | `PR/ST/HIT_SRC`, helper `AD/ready/pctHp/augHit/healP...` |
| `progression/augs.js` | dữ liệu `AUGS` |
| `progression/items.js` | dữ liệu `ITEMS/ITEM_X3/ITEM_GROUPS` |
| `progression/systems.js` | `recalcStats`, exp/vàng/cấp, hook event, modal/shop/upgrade/reroll/buy |
| `ui/hud.js` | cập nhật HUD trong game |
| `net/multiplayer.js` | `NET`, sync state/fx/enemy, remote avatar, lobby net, `EACT` |
| `ui/menu.js` | preview 3D, chọn tướng, lobby UI, cài đặt, boot chọn tướng |
| `debug/debug.js` | (chưa tách riêng; debug panel nằm cuối `core/loop.js`) |

## Quy ước khi sửa

- Sửa đúng file theo bảng trên, rồi `node tools/build-game.js`.
- Thêm symbol global mới: nhớ nó nằm trong 1 file nhưng được thấy bởi file load sau (vì build nối thẳng).
- Thêm file mới: tạo trong `src/` + thêm vào `src/manifest.json` đúng vị trí dependency.
- `game.monolith.backup.js` = bản gốc 1 cục trước khi tách (chỉ tham chiếu).
