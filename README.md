# 节气钟 · 交互版

直接双击 **index.html**。从立春开始，按 **←** 看上一节气，按 **→** 看下一节气；大寒与立春首尾相接。触屏上可横向轻扫。停在一景就不会自己翻页，切换才会听到一声轻柔的钟表走格声。

保留原版的 24 张定稿构图、两轮十二刻度、单根连续转动的光针（无残留、无扇面）、字光交接、场景叠化及水纹、流萤、月影等细节。左右方向都支持过渡；系统「减少动态效果」时改为直接切换。声音取自公开授权的真实小钟上弦单格录音，经短裁切、轻微滤波和淡入淡出。连按时单声道播放，不会多声叠加。

## 项目

- `index.html`：独立本地入口。原生 HTML、CSS 与 JavaScript；没有依赖安装、构建或联网要求。移动端可通过任意静态文件服务器访问。
- `src/main.js`：按键、手势、资源预取、画面更新与交互声。
- `src/clock.js`：Canvas 双向转场、表盘和自然光影。
- `src/dial.css`：响应式排版与原版的思源宋体节气字形子集（Noto Serif SC；SIL OFL 1.1 许可全文随样式保留）。
- `assets/scenes/`、`assets/scenes-4k/`：按显示分辨率取用的 24 景 1080p 与 4K WebP，仅为当前停稳的节气下载对应清晰度。编号 01–24 按立春到大寒排序。
- `assets/scenes-preview/`：24 张 960 × 540 轻量 WebP。首屏先显示立春，不等左右邻图；按键后优先解码前进路线，弱网或省流模式减少预取。首次停稳后渐变至高清定稿；已经加载过高清图的节气再次访问时直接恢复高清图，不再显示预览，解码期间保持原画面；宽屏且实际显示宽度超过 2304 个物理像素时直接取 4K，小屏触控设备不因高 DPR 强制下载 4K。未解码时保持画面和指针同步，不跳到错误的节气。
- 同时最多两张预览和一张高清请求；浏览器使用普通静态文件缓存，不要求 Service Worker。直接双击与部署到 GitHub Pages 的仓库子路径共用同一入口。
- `assets/scenes-blur/`：24 张由同一高清定稿直接缩小为 480 × 270 的压缩 WebP 副本。仅在画面存在原始留空时加载，作为浏览器整屏底层图片并施加 CSS 高斯模糊；只在高清图与底图真正相接的边沿做窄幅渐变融合；中部清晰，表盘与指针不受影响，16:9 无留空时不开底层。
- `assets/mark.svg`：原项目图标。

画面资产从原项目 `solar-terms-clock` 的定稿直接复用，未重新生图：雨水来自用户提供的图片，清明基于用户的木舟图扩展，其余 22 景来自原项目记录的生成作品。此目录独立运行，不修改也不依赖原项目。

交互声设计曾参考：[Apple · Designing Sound (WWDC17)](https://developer.apple.com/videos/play/wwdc2017/803/) 与 [Apple · Explore immersive sound design (WWDC23)](https://developer.apple.com/videos/play/wwdc2023/10271/) 中关于轻量反馈、重复操作响度和过渡运动感的原则。本站未使用 Apple 演示中的音频。当前切换声来自下方 CC0 素材。

### 切换音效授权

assets/switch.wav 为「小钟稳拨一格」的微调版本：基于 BMacZero / Brian MacIntosh 的 [Clock Wind Sounds](https://opengameart.org/content/clock-wind-sounds)（[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)），原始文件 [SingleWind3.wav](https://opengameart.org/sites/default/files/singlewind3.wav)。真实的小钟中等力度上弦一格录音，先裁切、滤波和调音形成入选 I 音效，再由 Codex 微调，当前采用用户确认的微调版本。无音乐、无循环播放。
