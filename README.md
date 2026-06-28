# Panoramic Indoor 3DGS — Web Viewer

单张室内全景图 → 完整 3D Gaussian Splatting 重建的展示落地页 + 第一人称漫游 viewer。

## 在线 Demo

> 部署后在此填入 Vercel URL

## 本地运行

```bash
python -m http.server 8080
```
打开 <http://localhost:8080>（不要直接双击 `index.html`，`file://` 下 ES 模块和相对资源都加载不了）。

> viewer 读取 `assets/models/` 下的 `.ksplat` 模型，已随仓库一并提供，`clone` 后即可本地运行。

## 结构

- `index.html` — 落地页（问题 → 流程 → 结果 → 漫游入口）
- `viewer.html` — 高斯漫游页
- `main.js` — viewer 逻辑（`@mkkellogg/gaussian-splats-3d` 自驱动集成模式）
- `style.css` / `css/` / `js/` — 样式与落地页脚本
- `assets/` — 图片、视频（大 `.ply` 模型除外）

## 模型格式

原始训练产物是未压缩 `.ply`（before 172MB / after 59MB），加载慢。用 GaussianSplats3D 官方
`create-ksplat.js` 转成压缩的 `.ksplat`（SH 等级 0 + 16bit 量化），体积降到 **17MB / 21MB**，
解析也更快（格式即库内部布局）。两个 `.ksplat` 合计 38MB，连同站点 < 100MB，
**直接随站点部署在 Vercel 同源**——无外部托管、无跨域、加载快。

## 操作

| 输入 | 作用 |
|---|---|
| 点击画面 | 进入漫游（指针锁定） |
| 移动鼠标 | 看向 |
| W A S D | 移动 |
| Q / E | 切换补图前 / 后模型 |
| Esc | 返回落地页 |

技术栈：原生 HTML/CSS/JS · Three.js · @mkkellogg/gaussian-splats-3d
