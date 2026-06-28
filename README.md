# Panoramic Indoor 3DGS — Web Viewer

单张室内全景图 → 完整 3D Gaussian Splatting 重建的展示落地页 + 第一人称漫游 viewer。

## 在线 Demo

> 部署后在此填入 Vercel URL

## 本地运行

```bash
python -m http.server 8080
```
打开 <http://localhost:8080>（不要直接双击 `index.html`，`file://` 下 ES 模块和相对资源都加载不了）。

> 本地运行时 viewer 读取 `assets/models/` 下的本地 `.ply`；这些大模型不在仓库里（见下），本地调试需自行放入。

## 结构

- `index.html` — 落地页（问题 → 流程 → 结果 → 漫游入口）
- `viewer.html` — 高斯漫游页
- `main.js` — viewer 逻辑（`@mkkellogg/gaussian-splats-3d` 自驱动集成模式）
- `style.css` / `css/` / `js/` — 样式与落地页脚本
- `assets/` — 图片、视频（大 `.ply` 模型除外）

## 模型托管

两个高斯模型（`before.ply` ≈172MB、`after.ply` ≈59MB）体积过大，不进 Git 仓库、也放不进 Vercel，
托管在 **HuggingFace**（`resolve` 直链带 CORS，可跨域加载）。viewer 在 `localhost` 用本地文件，
部署后（非 localhost）自动指向 HF 直链——见 `main.js` 顶部 `HF_BASE`。

## 操作

| 输入 | 作用 |
|---|---|
| 点击画面 | 进入漫游（指针锁定） |
| 移动鼠标 | 看向 |
| W A S D | 移动 |
| Q / E | 切换补图前 / 后模型 |
| Esc | 返回落地页 |

技术栈：原生 HTML/CSS/JS · Three.js · @mkkellogg/gaussian-splats-3d
