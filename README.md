# sendhome · 送小鱼回家

[中文](#中文) · [English](#english)

二维合作解谜游戏：三条体型、重量、速度不同的小鱼，各自穿过机关，最后在集合点会合。后续开发、提交与协作统一使用本仓库的 `main` 分支。

*A 2D co-op puzzle platformer about three fish with different weights, sizes and speeds who have to meet at the checkpoint. Development and collaboration happen on `main` in this repository.*

![关卡 2 · 钥匙与重量](docs/screenshots/level-2.png)

## 中文

### 试玩

- **在线**：<https://sd5913.github.io/sendhome/>（GitHub Pages）
- **本地**：在仓库根目录运行 `python3 -m http.server 8000`，打开 <http://localhost:8000/game/?level=level-3>；从开始界面的「海域地图」选择关卡。
- **通关后**：显示用时、该模式最佳时间和跌落次数，可前往下一关、重玩或返回海图。首次通关奖励 1 枚贝壳，可解锁衣橱装饰。
- **语言**：右上角按钮一键切换中文 / English，也可用 `?lang=en` 直接打开英文；切换不会重置关卡。

进度、单人 / 合作最佳时间和衣橱保存在当前浏览器，不跨设备或网址同步；隐私浏览及清理数据可能丢失存档。海图按通关顺序解锁；课堂演示可打开「展示模式」临时选择全部关卡，不会伪造通关记录。换装仅在本机显示，不改变能力。

### 关卡

| 关卡 | 内容 | 地编 / 蓝本 |
| --- | --- | --- |
| 关卡 1 · 基础移动 | 三鱼切换、跳跃、跌落复位与全员集合 | [`levels/level-1.json`](levels/level-1.json) · [`lv1`](design/levels/lv1-blueprint.jpg) |
| 关卡 2 · 钥匙与重量 | 一条鱼被困房间；捡钥匙开地面门，两条鱼压住压板放出它 | [`levels/level-2.json`](levels/level-2.json) · [`lv2`](design/levels/lv2-blueprint.jpg) |
| 关卡 3 · 撞门与分工 | 石屋的鱼冲刺撞门；右侧的鱼推箱上压板、再踩箱子跳过矮墙 | [`levels/level-3.json`](levels/level-3.json) · [`lv3`](design/levels/lv3-blueprint.jpg) |
| 关卡 4 · 逆流渡桥 | 石桥上有强水流，轻鱼会被冲下悬崖；让 C 驮着 A 或 B 分批过桥 | [`levels/level-4.json`](levels/level-4.json) |
| 关卡 5 · 叠罗汉取钥匙 | 钥匙挂在 8 字形摆动的气球上；把三条鱼叠起来，A 在气球降到低点时起跳 | [`levels/level-5.json`](levels/level-5.json) |
| 关卡 6 · 荡过断崖 | 秋千自动往返，踏板上的总重量越大，摆动越慢。等秋千靠近时跳上去，再借势跳到对岸。 | [`levels/level-6.json`](levels/level-6.json) |
| 关卡 7 · 配重搭桥 | 重箱开局就放在木板的靠岸端，让 C 留在这一端和箱子一起当配重，A、B 先沿木板过到对岸；C 最后在长木板翻落前冲刺起跳。 | [`levels/level-7.json`](levels/level-7.json) |
| 关卡 8 · 跷跷板接力 | A 在跷跷板右端等候，C 从阶梯跳下来砸左端，把 A 弹上右岸。A 持续踩住按钮，让 B 和 C 经伸出的踏板上岸；A 一松脚，踏板就会收回。 | [`levels/level-8.json`](levels/level-8.json) |
| 关卡 9 · 摇晃的箱塔 | 轻鱼先跳。瞄准塔顶中心，等箱塔稳住再跳向下一处；重鱼别从高处砸下来，也别落在塔顶边缘。倒下的箱子会落在石座上，形成可继续通行的阶梯。 | [`levels/level-9.json`](levels/level-9.json) |
| 机关测试场 | 推箱、压板、钥匙门、冲刺破门 | [`levels/mechanics-test.json`](levels/mechanics-test.json) |

### 操作

| 操作 | 按键 |
| --- | --- |
| 移动 | `A` / `D` 或 `←` / `→` |
| 跳跃 | `W` / `空格` / `↑` |
| 切换控制的鱼 | `1` / `2` / `3`、`Tab`，或直接点击画面里的小鱼 |
| 冲刺（撞门） | `Shift` |
| 暂停 / 重置 | `Esc` / 长按 `R` |
| 全屏 | 右上角「全屏」按钮（`Esc` 退出全屏） |

三条鱼的属性是全局规则：A `1×1` 格、重 1、速 2；B `2×1` 格、重 2、速 1.5；C `2×2` 格、重 4、速 1。站在伙伴背上会随它移动，但负重会同时降低移动、推动和跳跃能力。

### 三台电脑局域网联机

**当前局域网联机入口：[点击打开联机游戏](http://192.168.0.214:8080/game/?level=level-1)**

此入口是主机当前的局域网地址，**不是公网网站**。仅在大家连接主机所在的同一局域网、主机开机且 `node scripts/lan_server.mjs` 正在运行时可用。进入后选择相同关卡，由一人创建房间，另外两人输入该房间密码加入。

如果更换 Wi-Fi、主机或 IP 地址，请使用服务器启动时显示的新地址。把链接放在 GitHub 不会让局域网服务器变为永久在线，校外或其他网络的老师也不能直接通过此地址访问；远程单机演示请使用上方 GitHub Pages 试玩入口。

**GitHub Pages 在线试玩和 `python3 -m http.server` 只提供静态文件，不能创建联机房间。必须使用下面的 Node.js 服务，所有人从该主机打开游戏。**

启动后终端会显示“同一局域网的队友打开”的 IP 地址；`localhost` 和 `127.0.0.1` 只能指向各自电脑，不能发给队友当主机地址。服务检查地址是 `http://主机IP:8080/api/health`，正常显示 `{"service":"sendhome-lan","ok":true}`。若主机自身检查也失败，先确认服务是否启动；主机可用但队友打不开时，再检查 Wi-Fi、主机地址、端口、防火墙或访客网络隔离。页面打开联机面板时会自动检查房间服务，请求超过 4 秒会提示超时。

跨平台启动命令：`node scripts/lan_server.mjs`（需安装 Node.js，并在仓库根目录执行）。


所有电脑连接到同一个 Wi‑Fi。主机电脑在项目目录运行：

```powershell
node scripts\lan_server.mjs
```

查看主机的 Wi‑Fi IPv4 地址（Windows 可运行 `ipconfig`），三台电脑都打开 `http://主机Wi-Fi-IP:8080/game/`。在相同关卡页面点“局域网联机”：主机创建并设置至少 4 个字符的密码；其他两台输入同一密码即可加入，鱼 B、鱼 C 自动分配。房主负责物理运算和状态同步；客户端采用服务器实时推送、坐标插值以减少卡顿。若其他电脑无法访问，需在主机防火墙允许 TCP 8080，并确认 Wi‑Fi 未启用设备隔离。房间只在主机服务运行期间有效。

### 代码结构

所有关卡共用一套引擎和界面，关卡只是 `levels/` 下的 JSON 地编：

| 位置 | 职责 |
| --- | --- |
| [`game/engine.mjs`](game/engine.mjs) | 唯一的物理与玩法引擎：角色、碰撞、推鱼、承载、负重、箱子、压板、钥匙、门、水流、通关 |
| [`game/app.mjs`](game/app.mjs)、[`game/index.html`](game/index.html)、[`game/style.css`](game/style.css) | 共享输入、绘制、镜头、音效开关、暂停与界面 |
| [`game/audio.mjs`](game/audio.mjs) | 程序化音效 |
| [`levels/`](levels/) | 纯 JSON 地编；`index.json` 是关卡目录 |
| [`game/art/`](game/art/) | 从设计稿裁出的角色五帧、视差背景与终点门 |
| [`scripts/build_site.py`](scripts/build_site.py) | 部署打包：一份引擎 + 一份界面 + 全部地编 |
| [`scripts/build_art.py`](scripts/build_art.py) | 从 `assets/` 设定图生成透明游戏素材（需要 Pillow） |

新增普通关卡只需要添加 `levels/<id>.json` 并登记到 `levels/index.json`，不需要复制引擎或界面。

### 测试

```sh
node --test game/engine.test.mjs game/audio.test.mjs game/progress.test.mjs level-1/engine.test.mjs game/lan.test.mjs scripts/lan_server.test.mjs
```

覆盖关卡数据校验、三鱼移动与承载、推箱/压板/钥匙/撞门、负重跳跃、关卡 2 与关卡 3 的完整机关流程、局域网密码房间与角色分配、部署打包等。

### 美术

角色设定图、五帧动画参考与场景设定图都在 [`assets/`](assets/)；`game/art/` 里的角色精灵和终点门由 `scripts/build_art.py` 从这些图裁出，背景使用成员提供的海底插画 [`background-underwater`](game/art/background-underwater-24f80eec63d1.png)。箱子、压板、钥匙等道具目前仍是几何绘制。

关卡的平台新增水母、鱼群、珊瑚和贝壳外观。可站区域以薄亮边标示，原有碰撞和机关不变。[看分关说明与视觉参考](docs/design/marine-platforms.md)。

### 文档与进度

- [关卡手绘蓝本](design/levels/)：每关的手绘格线图与对应说明。
- [海底路线界面与结算更新报告](docs/reports/2026-12-03-adventure-ui.md)。
- [角色设计过程](CHARACTER_DESIGN.md)。
- [差异化设计方案：水流中的合作（2026-11-26，方案阶段）](docs/design/2026-11-26-current-cooperation-proposal.md)。
- 开发报告：[进度与验证](docs/reports/2026-11-26-progress.md)、[音效](docs/reports/2026-11-26-audio.md)、[仓库位置说明](docs/reports/repository-location-explanation.md)。
- 原始设计文档：[`期末teamwork.docx`](期末teamwork.docx)。

### 素材、工具与 AI 使用

- 美术为项目原创设定图；运行时是原生 ES 模块 + Canvas 2D，没有第三方前端依赖。
- 测试使用 Node.js 内置 `node:test`；素材生成脚本使用 Pillow。
- 部分代码、素材裁切脚本与文档整理在 AI 编码助手协助下完成，结果由团队成员检查后提交。

---

## English

### Overview

Three fish with different sizes, weights and speeds must work together through a series of puzzle levels. Every fish matters: light fish cannot push heavy crates, heavy riders slow a carrier down, and a fish carrying someone on its back can barely jump.

### Play

- **Online**: <https://sd5913.github.io/sendhome/>
- **Local**: run `python3 -m http.server 8000` in the repository root, then open <http://localhost:8000/game/?level=level-1>. Use the level picker at the top right.
- **After clearing a level**: a “Next level” button appears at the bottom of the canvas; the final level points you back to the level picker.
- **Language**: the top-right button switches between 中文 and English; `?lang=en` opens the English UI directly, and switching never resets the level.

### Levels

| Level | What happens |
| --- | --- |
| Level 1 · Movement | Switch fish, jump across platforms, gather all three at the checkpoint. |
| Level 2 · Key & Weight | One fish is locked in a room. Find the key, open the ground door, then weigh down the pressure plate with two fish to free it. |
| Level 3 · Break & Split | The fish in the stone room must dash through a break door; the right-hand fish pushes the crate onto a plate and then stands on the crate to clear the tall wall. |
| Level 4 · Against the Current | A strong current sweeps light fish off the bridge; C has to carry A or B across one at a time (total weight ≥ 4). |
| Level 5 · Tower of Fish | The key hangs from a balloon drifting in a figure-8; stack all three fish and let A jump when the balloon dips to its lowest point. |
| Level 6 · Swing Across | The swing moves on its own and slows with more weight on board. Time your jump onto the seat, then use its momentum to reach the far bank. |
| Level 7 · Counterweight Bridge | The heavy crate starts on the shoreward end of the plank. Keep C there beside it to counterbalance the plank while A and B cross. C goes last, dashing and jumping before the plank tips down. |
| Level 8 · Seesaw Relay | Have A wait on the right end. C jumps down from the steps onto the left end, launching A to the right bank. A holds down the button while B and C use the extended platform to reach the bank; it retracts as soon as A steps off. |
| Level 9 · Wobbly Crate Towers | Let the lighter fish jump first. Aim for the center of each tower top and wait for it to steady before jumping again. Don't drop heavy fish from high up or land them on the edge. Fallen crates settle into climbable steps, so you can keep going. |
| Mechanics Test | Crates, plates, key doors and dash-breaking in one sandbox. |

### Controls

`A`/`D` or arrows to move · `W`/`Space`/`↑` to jump · `1`/`2`/`3`, `Tab`, or click a fish to switch · `Shift` to dash · `Esc` to pause · hold `R` to reset · the 全屏 button toggles fullscreen (Esc exits).

### LAN co-op

After joining once, keep the game tabs open. The host can pick the next level on the results screen or on the map. The other tabs follow automatically and keep the same room and fish. Restart the Node server after updating the project to enable room-level switching.

**LAN multiplayer entry: use the LAN URL printed by the Node server.** This is a private LAN address, not a public deployment. All players must be on the host's LAN, with the host computer powered on and `node scripts/lan_server.mjs` running. Select the same level; one player creates a room and the other two join with its password. State updates use server push and client-side position interpolation to reduce stutter. If the host IP or network changes, use the new URL printed by the server. Publishing this link on GitHub does not keep the server running or make it reachable from outside the LAN.

GitHub Pages and Python static previews cannot host rooms. Run the Node LAN server and open its printed LAN IP URL on every computer. `localhost` on a teammate’s computer points to that teammate, not the host. Check `/api/health` for `sendhome-lan`; the room panel now detects static hosting and reports timeouts.


Connect all computers to the same Wi‑Fi. On the host, run `node scripts/lan_server.mjs` from the project directory. Find the host's Wi‑Fi IPv4 address with `ipconfig`; open `http://HOST-WIFI-IP:8080/game/` on all computers and select the same level. The host creates a room with a password of at least four characters. Other players enter that password to join; Fish B and Fish C are assigned automatically. The host browser runs the simulation. Allow inbound TCP port 8080 in the host firewall if needed.

### Architecture

One shared engine and one shared UI; levels are pure JSON data.

| Path | Role |
| --- | --- |
| `game/engine.mjs` | The only physics/gameplay engine: movement, collisions, pushing, carrying, weight, crates, plates, keys, doors, completion |
| `game/app.mjs`, `game/index.html`, `game/style.css` | Shared input, rendering, camera, audio toggle, pause and UI |
| `game/shell.mjs`, `game/progress.mjs` | Shared adventure menus, route map, results, local records and cosmetic wardrobe |
| `game/audio.mjs` | Procedural sound effects |
| `level-1/`, `game-whitebox/` | Legacy URLs that redirect to the shared runtime |
| `levels/` | Data-only level JSON; `index.json` lists the catalog |
| `game/art/` | Character strips, parallax background and goal door extracted from the design sheets |
| `scripts/build_site.py` | Packages the site: one engine, one UI, all levels |
| `scripts/build_art.py` | Regenerates the game art from `assets/` (needs Pillow) |

A new ordinary level is just a new `levels/<id>.json` plus an entry in `levels/index.json` — no engine or UI copy.

### Tests

```sh
node --test game/engine.test.mjs game/audio.test.mjs game/progress.test.mjs level-1/engine.test.mjs game/lan.test.mjs scripts/lan_server.test.mjs
```

Covers level validation, fish movement and carrying, crate/plate/key/break-door mechanics, loaded jumps, the full level 2 and level 3 puzzle flows, LAN password rooms and role assignment, and the deployment package.

### Art & credits

Character sheets, five-frame animation references and environment art live in `assets/`. The character sprites and goal door in `game/art/` are generated from them by `scripts/build_art.py`; the background is an underwater illustration supplied by a team member. No third-party art is bundled. Crates, plates and keys are still drawn as primitives.

The project uses plain ES modules and Canvas 2D with no front-end dependencies; tests use Node's built-in `node:test`. Part of the code, the art-extraction script and the documentation were prepared with an AI coding assistant and reviewed by the team before committing.

### 分关背景更新（2026-12-02）

第 4、6 关共用水流背景，第 5 关水母海域，第 7 关海底火山，第 8 关沉船沙地，第 9 关冰洞。通过关卡 JSON 的 `background` 字段配置，所有场景仍使用同一套渲染代码。[背景修改报告](docs/reports/2026-12-02-level-backgrounds.md)。

### Ocean adventure interface (2026-12-03)

Start from the title screen, then follow nine shell markers on the ocean map. Levels unlock in order; Showcase mode temporarily makes all levels selectable for review without inventing completion records. Results show elapsed time, mode-specific best and falls. First clears award shells for cosmetic accessories, displayed locally only. Records and wardrobe use browser local storage and do not sync across devices or origins. [Change and verification report](docs/reports/2026-12-03-adventure-ui.md). The English title screen uses an AI-assisted gouache-style illustration based on the team’s visual reference, with interactive wooden sign buttons. The English level selector uses a matching AI-assisted parchment illustration, numbered shell buttons and a dashed route.

### Underwater terrain art

[Play Level 1](https://sd5913.github.io/sendhome/game/?level=level-1&play=1&lang=en).
Add `&terrain=classic` to compare the previous terrain, timber and current art for that level.

- `game/app.mjs` paints shared terrain inside the existing level rectangles, stitching their exposed edges and caching the static scenery. The plank transform and current direction come from the same game state as before.
- Levels 1–3 use the default reef theme. The visual `terrainTheme` field selects deep rock in 4, 6 and 7, coral rock in 5, sand in 8, and ice in 9.
- `game/art/terrain-v1/` contains the five repeatable rock surfaces, transparent caps and stepping stones, plus a timber board, translucent wave, coral and starfish. The PNGs are ready for the browser and are baked by `python3 scripts/build_terrain_art.py` with Pillow.
- The art is exported at three pixels per world unit. One tile is 36 world units (108 PNG pixels), as defined by the engine. Body textures repeat every 4×2 tiles. Caps repeat every 4 tiles horizontally and are placed along exposed top edges.
- `reef-modules.png` is a transparent atlas for reuse. In tile coordinates, the top row contains long (0,0), medium (9,0) and short (14,0). The second row contains tall (0,2), inner corner (3,2), outer corner (6,2), ascending slope (9,2) and descending slope (12,2). Left, right, top and bottom trims are at (9,4), (11,4), (13,4) and (15,4). Slope sprites are art samples for future layouts.
