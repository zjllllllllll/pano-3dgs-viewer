/**
 * Week 9 漫游页主脚本
 * 用 @mkkellogg/gaussian-splats-3d@0.4.7 的「自驱动集成模式」渲染高斯，
 * 自己掌管 three 的 renderer / camera / 渲染循环，从而实现：
 *   - WASD 第一人称漫游 + 鼠标看向（指针锁定）
 *   - 两个模型按钮切换，切换时相机位姿保持不变（相机由本脚本持有，不会被库重置）
 */

import * as THREE from 'three';
import * as GaussianSplats3D from '@mkkellogg/gaussian-splats-3d';

// ========================= 可调参数 =========================
// 模型已转成压缩的 .ksplat（SH 等级 0 + 16bit 量化）：before 172MB→17MB、after 59MB→21MB，
// 体积小到可随站点一起部署在 Vercel 同源 —— 不依赖外部托管、无跨域、加载快。
const MODELS = {
    before: 'assets/models/before.ksplat',
    after:  'assets/models/after.ksplat',
};
const DEFAULT_MODEL = 'after';

// 本场景的视觉「上」方向。3DGS 常用 OpenCV 约定（Y 朝下），故视觉上为 (0,-1,0)。
// 若首次跑起来发现画面上下颠倒，把它改成 (0,1,0) 即可。
const WORLD_UP = new THREE.Vector3(0, -1, 0);

const START_POS   = new THREE.Vector3(0, -1.0, -3); // 初始相机位置
const START_YAW   = 0;   // yaw=0 时朝向 +Z（看向原点方向）
const START_PITCH = 0;
const MOVE_SPEED  = 2.0;                              // 米/秒
const LOOK_SENS   = 0.0022;                           // 鼠标灵敏度（弧度/像素）
const PITCH_LIMIT = THREE.MathUtils.degToRad(89);     // 俯仰角夹紧，防止翻转
const MAX_LOOK_DELTA = 100;                           // 单次鼠标位移上限，过滤指针锁定偶发尖刺(Chromium/Win bug)

// ========================= three 环境 =========================
const container = document.getElementById('canvas-container');

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // 限制 DPR，大场景下保帧率
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(
    65, window.innerWidth / window.innerHeight, 0.1, 500,
);
camera.up.copy(WORLD_UP);
camera.position.copy(START_POS);

const threeScene = new THREE.Scene();

// 自驱动模式：selfDrivenMode=false + 自带 renderer/camera + 关闭内置控制
const viewer = new GaussianSplats3D.Viewer({
    selfDrivenMode: false,
    renderer,
    camera,
    threeScene,
    useBuiltInControls: false,
    sharedMemoryForWorkers: false,  // 本地 python -m http.server 无 COOP/COEP 头，必须关
});

// ========================= 第一人称视角 =========================
let yaw = START_YAW;
let pitch = START_PITCH;

// 与 WORLD_UP 正交的两个水平基向量；当 up=(0,-1,0) 时 e1=(1,0,0)、e2=(0,0,1)，张成 XZ 平面
const e1 = new THREE.Vector3(1, 0, 0);
const e2 = new THREE.Vector3().crossVectors(WORLD_UP, e1).normalize();

// 复用的临时向量，避免每帧 new
const fh      = new THREE.Vector3(); // 水平朝向（忽略俯仰，供移动用）
const forward = new THREE.Vector3(); // 完整朝向（含俯仰，供看向用）
const right   = new THREE.Vector3(); // 水平右向（供平移用）
const target  = new THREE.Vector3();

// 由 yaw/pitch 算出 fh / forward / right
function computeBasis() {
    fh.copy(e1).multiplyScalar(Math.sin(yaw)).addScaledVector(e2, Math.cos(yaw));
    forward.copy(fh).multiplyScalar(Math.cos(pitch)).addScaledVector(WORLD_UP, Math.sin(pitch));
    right.crossVectors(fh, WORLD_UP).normalize();
}

// 把相机朝向应用到 lookAt
function applyLook() {
    target.copy(camera.position).add(forward);
    camera.up.copy(WORLD_UP);
    camera.lookAt(target);
}

// 键盘状态
const keys = Object.create(null);
window.addEventListener('keydown', (e) => { keys[e.code] = true; });
window.addEventListener('keyup',   (e) => { keys[e.code] = false; });

// 快捷键：Q→补图前(before)，E→补图后(after)，Esc→返回展示页
window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyQ') loadModel('before');
    else if (e.code === 'KeyE') loadModel('after');
    else if (e.code === 'Escape') location.href = 'index.html';
});

function updateMovement(dt) {
    const v = MOVE_SPEED * dt;
    if (keys['KeyW']) camera.position.addScaledVector(fh, v);
    if (keys['KeyS']) camera.position.addScaledVector(fh, -v);
    if (keys['KeyD']) camera.position.addScaledVector(right, v);
    if (keys['KeyA']) camera.position.addScaledVector(right, -v);
}

// 鼠标看向：点击画面进入指针锁定，之后移动鼠标即转视角（无需拖动）
const overlay = document.getElementById('overlay');
const canvas = renderer.domElement;
canvas.addEventListener('click', () => {
    // unadjustedMovement: 取原始鼠标输入、绕过系统指针加速，从源头减少尖刺；不支持则回退普通锁定
    const p = canvas.requestPointerLock({ unadjustedMovement: true });
    if (p && typeof p.catch === 'function') p.catch(() => canvas.requestPointerLock());
});
let hasLocked = false;
document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
        hasLocked = true;
        overlay.style.display = 'none';
    } else if (hasLocked) {
        // 退出锁定（用户按了 Esc）→ 返回展示页。
        // 锁定状态下浏览器不派发 Escape 的 keydown，故在这里处理返回。
        location.href = 'index.html';
    }
});
document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    // 限幅：指针锁定偶发会上报异常大的 movement（尖刺），夹到 ±MAX_LOOK_DELTA 防止视角被猛甩
    const mx = Math.max(-MAX_LOOK_DELTA, Math.min(MAX_LOOK_DELTA, e.movementX));
    const my = Math.max(-MAX_LOOK_DELTA, Math.min(MAX_LOOK_DELTA, e.movementY));
    yaw   += mx * LOOK_SENS;
    pitch -= my * LOOK_SENS;
    pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
});

// ========================= 模型加载 / 切换 =========================
const buttons = Array.from(document.querySelectorAll('#model-switch button'));
const statusEl = document.getElementById('status');
let current = null;
let isLoading = false;  // 互斥锁：防止切换过程中重复触发
let started = false;    // 渲染循环是否已启动

function setStatus(text) {
    if (text) { statusEl.textContent = text; statusEl.hidden = false; }
    else { statusEl.hidden = true; }
}
function setButtonsDisabled(d) { buttons.forEach((b) => { b.disabled = d; }); }
function updateActiveButton() {
    buttons.forEach((b) => b.classList.toggle('active', b.dataset.model === current));
}

async function loadModel(key) {
    if (isLoading || key === current || !MODELS[key]) return;
    isLoading = true;
    setButtonsDisabled(true);
    setStatus('加载中…');

    // 始终维持单场景在 index 0：先移除旧场景，再加载新场景。
    // 相机由本脚本持有，整个过程不动，因此切换后位姿自动保持。
    if (viewer.getSceneCount() > 0) {
        await viewer.removeSplatScene(0, false);
    }
    await viewer.addSplatScene(MODELS[key], {
        showLoadingUI: true,
        progressiveLoad: true,        // 流式加载，缓解大 .ply 的首屏等待（如出问题可去掉）
        splatAlphaRemovalThreshold: 5, // 丢弃近透明高斯，省显存
    });

    current = key;
    updateActiveButton();
    setStatus(null);
    isLoading = false;
    setButtonsDisabled(false);

    if (!started) { started = true; animate(); }

    warmOtherModel(); // 当前模型就绪后，后台预热另一个模型（直接进 viewer 的人首次切换也不卡）
}

// 后台预取「非当前」模型，只暖浏览器缓存、不解析（直接进 viewer 未经落地页预取时的兜底）
let warmed = false;
function warmOtherModel() {
    if (warmed) return;
    warmed = true;
    const otherUrl = current === 'after' ? MODELS.before : MODELS.after;
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = otherUrl;
    document.head.appendChild(link);
}

buttons.forEach((b) => b.addEventListener('click', () => loadModel(b.dataset.model)));

// ========================= 渲染循环 + 帧率 =========================
const fpsEl = document.getElementById('fps');
let lastTime = performance.now();
let fpsLast = lastTime;
let fpsFrames = 0;

function animate() {
    requestAnimationFrame(animate);

    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.1); // 夹紧 dt，切换卡顿后不瞬移
    lastTime = now;

    computeBasis();
    updateMovement(dt);
    applyLook();

    viewer.update();
    viewer.render();

    // 每 0.5s 刷新一次 FPS 显示
    fpsFrames++;
    if (now - fpsLast >= 500) {
        fpsEl.textContent = 'FPS ' + Math.round((fpsFrames * 1000) / (now - fpsLast));
        fpsLast = now;
        fpsFrames = 0;
    }
}

// ========================= 窗口缩放 =========================
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// ========================= 入口 =========================
const params = new URLSearchParams(location.search);
const initialModel = MODELS[params.get('model')] ? params.get('model') : DEFAULT_MODEL;
updateActiveButton();
loadModel(initialModel);
