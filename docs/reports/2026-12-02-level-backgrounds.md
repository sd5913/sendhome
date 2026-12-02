# 第 4–9 关背景更新报告

日期：2026-12-02。按项目成员提供的五张附件配置六个关卡，第四关与第六关共用同一张图片。

| 关卡 | 画面主题 | 资源 |
| --- | --- | --- |
| 4、6 | current | `game/art/background-current-31941354232d.png` |
| 5 | jellyfish | `game/art/background-jellyfish-18e2dedff9ac.png` |
| 7 | volcanic | `game/art/background-volcanic-f604e33384b5.png` |
| 8 | shipwreck | `game/art/background-shipwreck-651f9089a8fa.png` |
| 9 | ice-cave | `game/art/background-ice-cave-98f60641f0be.png` |

素材按提供的原图复制，未做生成、改图或拉伸；以图片内容摘要命名，避免旧背景缓存。图片由成员提供，原作者与许可仍由提供者确认。

各关卡 JSON 的 `background` 字段指定资源，共用 `game/app.mjs` 加载及绘制，按比例铺满画布、居中裁切。没有按关卡 ID 添加渲染分支，也没有复制引擎。第一至第三关及机关测试场保留原背景。指定图片加载失败时回退到原共用背景。

仅修改视觉背景，没有修改关卡碰撞地形、机关、角色与联机规则。背景中的岩石等元素仍属于装饰，不自动产生碰撞。部署脚本沿用现有美术目录打包。
