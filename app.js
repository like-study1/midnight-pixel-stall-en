// 《深夜像素排档》v2.6 通用 H5 独立运行入口（零第三方 SDK、零外网依赖）

import { GAME_TITLE } from './core/config.js';
import { ATLAS_META } from './core/atlas-meta.js';
import { createRestaurantGame } from './core/engine.js';
import { createAudioManager } from './audio.js';
import { loadProgress, saveProgress } from './storage.js';

const W = 720;
const H = 1560;

document.title = GAME_TITLE;

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const ctx = canvas.getContext('2d');

const view = { dpr: 1, scale: 1, ox: 0, oy: 0 };
const assets = {
  atlas: null,
  bg: null,
  meta: ATLAS_META,
  fontFamily: '"GameFont", "PingFang SC", "Microsoft YaHei", sans-serif',
};

let paused = document.hidden;
let frameId = null;
let lastTime = 0;

const audio = createAudioManager();
const initialSave = loadProgress();
if (initialSave && typeof initialSave.muted === 'boolean') {
  audio.setMuted(initialSave.muted);
}

function getSafeBox() {
  return { left: 16, top: 18, right: W - 16, bottom: H - 22 };
}

function applyCanvasSize() {
  const vw = Math.max(1, window.innerWidth || W);
  const vh = Math.max(1, window.innerHeight || H);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(1, Math.round(vw * dpr));
  const ch = Math.max(1, Math.round(vh * dpr));
  if (canvas.width !== cw || canvas.height !== ch || view.dpr !== dpr) {
    canvas.width = cw;
    canvas.height = ch;
    view.dpr = dpr;
  }
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = Math.floor((canvas.width - W * view.scale) / 2);
  view.oy = Math.floor((canvas.height - H * view.scale) / 2);
}

function drawLetterboxBackdrop() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const cw = canvas.width;
  const ch = canvas.height;
  const splitY = Math.floor(ch * 0.45);
  ctx.fillStyle = '#101528';
  ctx.fillRect(0, 0, cw, splitY);
  ctx.fillStyle = '#1c1018';
  ctx.fillRect(0, splitY, cw, ch - splitY);
  if (assets.bg && assets.bg.width > 16 && assets.bg.height > 0 && view.ox > 0) {
    const bw = assets.bg.width;
    const bh = assets.bg.height;
    const leftW = Math.ceil(view.ox) + 2;
    const rightX = Math.floor(view.ox + W * view.scale) - 2;
    const rightW = cw - rightX;
    ctx.drawImage(assets.bg, 0, 0, 10, bh, 0, 0, leftW, ch);
    ctx.drawImage(assets.bg, bw - 10, 0, 10, bh, rightX, 0, rightW, ch);
  }
}

const game = createRestaurantGame({
  mode: 'full',
  initialSave,
  fontFamily: assets.fontFamily,
  onSfx(name) {
    audio.play(name);
  },
  onSave(snapshot) {
    saveProgress(snapshot);
  },
  onEvent(type, payload) {
    if (type === 'toggle_mute') {
      audio.setMuted(Boolean(payload && payload.muted));
    }
  },
});

function render() {
  drawLetterboxBackdrop();
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  ctx.imageSmoothingEnabled = false;
  game.render(ctx, W, H, getSafeBox(), assets);
}

function scheduleFrame() {
  if (paused || frameId !== null) return;
  lastTime = performance.now();
  frameId = requestAnimationFrame(loop);
}

function loop(now) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  game.update(dt * 1000);
  render();
  scheduleFrame();
}

function pointerToDesign(e) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ux = (e.clientX - rect.left) / rect.width;
  const uy = (e.clientY - rect.top) / rect.height;
  return {
    x: (ux * canvas.width - view.ox) / view.scale,
    y: (uy * canvas.height - view.oy) / view.scale,
  };
}

function preloadAssets() {
  const atlasImg = new Image();
  atlasImg.onload = () => {
    assets.atlas = atlasImg;
    if (!paused) render();
  };
  atlasImg.src = './assets/sprites/pixel-atlas.png';

  const bgImg = new Image();
  bgImg.onload = () => {
    assets.bg = bgImg;
    if (!paused) render();
  };
  bgImg.src = './assets/sprites/tavern-bg.png';
}

async function loadFont() {
  if (typeof FontFace !== 'function' || !document.fonts) return;
  try {
    const face = await new FontFace('GameFont', 'url(./fonts/NotoSansSC-Subset.ttf)').load();
    document.fonts.add(face);
    assets.fontFamily = '"GameFont", "PingFang SC", "Microsoft YaHei", sans-serif';
    if (!paused) render();
  } catch (_) {}
}

canvas.addEventListener('pointerdown', (e) => {
  if (paused) return;
  audio.unlock();
  const pt = pointerToDesign(e);
  if (!pt) return;
  const res = game.handleTap(pt.x, pt.y);
  if (res && res.handled) {
    saveProgress(game.exportProgress());
  }
  render();
});

window.addEventListener('resize', () => {
  applyCanvasSize();
  game.setViewport(W, H, getSafeBox());
  render();
});

function flushSave() {
  saveProgress(game.exportProgress());
}

document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  audio.setPaused(paused);
  if (paused) {
    flushSave();
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
    return;
  }
  applyCanvasSize();
  scheduleFrame();
});

window.addEventListener('pagehide', flushSave);
window.addEventListener('beforeunload', flushSave);

applyCanvasSize();
game.setViewport(W, H, getSafeBox());
render();
preloadAssets();
void loadFont();
scheduleFrame();
