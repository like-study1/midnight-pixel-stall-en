// 深夜像素排档：终极版 v4.0 — 动态 2D 像素光影、4 段夜色流转、4 城实时天气、微震屏与物理飞币引擎
// 严格遵循 60fps 零 GC 复用池、0 逐帧 createRadialGradient/createLinearGradient、0 shadowBlur！

import { PALETTE } from './config.js';
import {
  drawSprite,
  invalidateCtxGuard,
  syncFillStyle,
  syncGlobalAlpha,
} from './pixel-sprites.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ==================== 1. 预烘 64×64 径向柔光印章缓存（仅初始化 1 次，合计 ~64 KB 显存！）====================

const GLOW_STAMP_SIZE = 64;
const GLOW_PALETTES = {
  amber: [255, 188, 82],  // 暖琥珀（灯笼、炭火、暖灶）
  cyan: [92, 230, 255],   // 赛博青（蓝焰、霓虹雨夜、天台冷光）
  pink: [255, 110, 199],  // 霓虹粉（霓虹不夜街、落樱微光）
  gold: [255, 240, 168],  // 暖白金（满堂红爆发、黄金火候、门头金辉）
};

let _glowCache = null;
let _glowBakeCalls = 0;

function createOffscreen64() {
  if (typeof globalThis !== 'undefined') {
    if (typeof globalThis.document !== 'undefined' && typeof globalThis.document.createElement === 'function') {
      const c = globalThis.document.createElement('canvas');
      c.width = GLOW_STAMP_SIZE;
      c.height = GLOW_STAMP_SIZE;
      return c;
    }
    if (typeof globalThis.OffscreenCanvas === 'function') {
      return new globalThis.OffscreenCanvas(GLOW_STAMP_SIZE, GLOW_STAMP_SIZE);
    }
  }
  return null;
}

function bakeSingleGlowStamp(rgb) {
  const c = createOffscreen64();
  if (!c) {
    return {
      isFallback: true,
      width: GLOW_STAMP_SIZE,
      height: GLOW_STAMP_SIZE,
      rgb,
      rgbaCore: `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.42)`,
      rgbaMid: `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.18)`,
    };
  }
  const gctx = c.getContext && c.getContext('2d');
  if (!gctx || typeof gctx.createImageData !== 'function') {
    return {
      isFallback: true,
      width: GLOW_STAMP_SIZE,
      height: GLOW_STAMP_SIZE,
      rgb,
      rgbaCore: `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.42)`,
      rgbaMid: `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.18)`,
    };
  }
  // 纯像素数学预烘平滑径向柔光（绝对 0 次 createRadialGradient 调用！）
  const img = gctx.createImageData(GLOW_STAMP_SIZE, GLOW_STAMP_SIZE);
  const data = img.data;
  const half = (GLOW_STAMP_SIZE - 1) * 0.5;
  const invR = 1 / (GLOW_STAMP_SIZE * 0.49);
  for (let y = 0; y < GLOW_STAMP_SIZE; y++) {
    const dy = (y - half) * invR;
    const dy2 = dy * dy;
    for (let x = 0; x < GLOW_STAMP_SIZE; x++) {
      const dx = (x - half) * invR;
      const d2 = dx * dx + dy2;
      const idx = (y * GLOW_STAMP_SIZE + x) * 4;
      if (d2 >= 1) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      } else {
        const d = Math.sqrt(d2);
        const s = 1 - d;
        const falloff = s * s * (0.35 + 0.65 * s);
        const coreBoost = d < 0.28 ? (0.28 - d) * 0.45 : 0;
        const alpha = clamp(falloff + coreBoost, 0, 1);
        data[idx] = Math.min(255, Math.round(rgb[0] + coreBoost * 90));
        data[idx + 1] = Math.min(255, Math.round(rgb[1] + coreBoost * 80));
        data[idx + 2] = Math.min(255, Math.round(rgb[2] + coreBoost * 60));
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
  }
  gctx.putImageData(img, 0, 0);
  return c;
}

export function ensureGlowStamps() {
  if (_glowCache) return _glowCache;
  _glowBakeCalls += 1;
  _glowCache = {
    amber: bakeSingleGlowStamp(GLOW_PALETTES.amber),
    cyan: bakeSingleGlowStamp(GLOW_PALETTES.cyan),
    pink: bakeSingleGlowStamp(GLOW_PALETTES.pink),
    gold: bakeSingleGlowStamp(GLOW_PALETTES.gold),
  };
  return _glowCache;
}

export function getGlowCacheStats() {
  const ready = Boolean(_glowCache);
  return {
    ready,
    bakeCalls: _glowBakeCalls,
    stampCount: 4,
    stampSize: GLOW_STAMP_SIZE,
    vramBytes: 4 * GLOW_STAMP_SIZE * GLOW_STAMP_SIZE * 4, // 65,536 bytes (~64 KB)
  };
}

export function drawGlowStamp(ctx, colorKey, cx, cy, radius, alpha) {
  if (!ctx || radius <= 2 || alpha <= 0.01) return;
  const stamps = ensureGlowStamps();
  const stamp = stamps[colorKey] || stamps.amber;
  const r = Math.max(4, Math.round(radius));
  const a = clamp(alpha, 0, 1);

  if (stamp && !stamp.isFallback && typeof ctx.drawImage === 'function') {
    const prevOp = ctx.globalCompositeOperation || 'source-over';
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = a;
    ctx.drawImage(stamp, Math.round(cx - r), Math.round(cy - r), r * 2, r * 2);
    ctx.globalCompositeOperation = prevOp;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    invalidateCtxGuard();
    return;
  }

  // Headless / mock ctx 轻量无错兜底（2 阶柔和像素晕）
  const rMid = Math.round(r * 0.56);
  syncGlobalAlpha(ctx, a);
  syncFillStyle(ctx, stamp.rgbaMid);
  ctx.fillRect(Math.round(cx - r), Math.round(cy - r * 0.8), r * 2, Math.round(r * 1.6));
  syncFillStyle(ctx, stamp.rgbaCore);
  ctx.fillRect(Math.round(cx - rMid), Math.round(cy - rMid * 0.8), rMid * 2, Math.round(rMid * 1.6));
  syncGlobalAlpha(ctx, 1);
}

// ==================== 2. 零 GC 特效池数据结构（48 天气槽 + 32 飞币槽 + 24 烟花槽）====================

export const WEATHER_POOL_SIZE = 48;
export const FLYING_COIN_POOL_SIZE = 32;
export const FIREWORK_POOL_SIZE = 48;

export function createV4FxState() {
  const weather = new Array(WEATHER_POOL_SIZE);
  for (let i = 0; i < WEATHER_POOL_SIZE; i++) {
    weather[i] = {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      phase: (i * 1.37) % 6.283,
      life: 0,
      maxLife: 1,
      kind: 0,
    };
  }
  const flyingCoins = new Array(FLYING_COIN_POOL_SIZE);
  for (let i = 0; i < FLYING_COIN_POOL_SIZE; i++) {
    flyingCoins[i] = {
      active: false,
      startX: 0,
      startY: 0,
      ctrlX: 0,
      ctrlY: 0,
      targetX: 0,
      targetY: 0,
      x: 0,
      y: 0,
      t: 0,
      duration: 0.55,
      size: 16,
    };
  }
  const fireworks = new Array(FIREWORK_POOL_SIZE);
  for (let i = 0; i < FIREWORK_POOL_SIZE; i++) {
    fireworks[i] = {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      color: '#ffd659',
      size: 5,
      life: 0,
      maxLife: 1,
    };
  }
  return {
    districtId: 'harbor',
    weather,
    weatherInitDone: false,
    meteorTimerSec: 2.5,
    meteor: { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.65 },
    flyingCoins,
    activeFlyingCoins: 0,
    coinHudPulse: 0,
    fireworks,
    fireworkTimerSec: 0,
    shakeRemainMs: 0,
    shakeDurationMs: 150,
    shakeIntensity: 0,
    shakeX: 0,
    shakeY: 0,
    rng: 40404041,
  };
}

function fxRand(fx) {
  fx.rng = (fx.rng * 1664525 + 1013904223) >>> 0;
  return fx.rng / 4294967296;
}

export function triggerScreenShake(fx, intensityPx, durationMs) {
  if (!fx) return;
  const intensity = clamp(Number(intensityPx) || 3, 1.5, 5.5);
  const dur = clamp(Number(durationMs) || 150, 80, 260);
  if (intensity >= fx.shakeIntensity || fx.shakeRemainMs <= 20) {
    fx.shakeIntensity = intensity;
    fx.shakeDurationMs = dur;
    fx.shakeRemainMs = dur;
  }
}

export function spawnFlyingCoins(fx, fromX, fromY, toX, toY, count) {
  if (!fx || !fx.flyingCoins) return 0;
  const n = clamp(Math.floor(count || 4), 1, 8);
  let spawned = 0;
  for (let k = 0; k < n; k++) {
    let slot = null;
    for (let i = 0; i < FLYING_COIN_POOL_SIZE; i++) {
      if (!fx.flyingCoins[i].active) {
        slot = fx.flyingCoins[i];
        break;
      }
    }
    if (!slot) {
      // 复用最接近终点的老槽，绝对零数组扩张！
      let oldest = fx.flyingCoins[0];
      for (let i = 1; i < FLYING_COIN_POOL_SIZE; i++) {
        if (fx.flyingCoins[i].t > oldest.t) oldest = fx.flyingCoins[i];
      }
      slot = oldest;
    }
    const sx = fromX + (fxRand(fx) - 0.5) * 28;
    const sy = fromY + (fxRand(fx) - 0.5) * 18;
    const midX = (sx + toX) * 0.5 + (fxRand(fx) - 0.5) * 90;
    const midY = Math.min(sy, toY) - 42 - fxRand(fx) * 56;
    slot.active = true;
    slot.startX = sx;
    slot.startY = sy;
    slot.ctrlX = midX;
    slot.ctrlY = midY;
    slot.targetX = toX;
    slot.targetY = toY;
    slot.x = sx;
    slot.y = sy;
    slot.t = -k * 0.07; // 轻度错峰发射更有连珠飞币爽感！
    slot.duration = 0.5 + fxRand(fx) * 0.16;
    slot.size = 15 + Math.floor(fxRand(fx) * 4);
    spawned += 1;
  }
  return spawned;
}

export function spawnFireworkBurst(fx, cx, cy) {
  if (!fx || !fx.fireworks) return;
  const palette = ['#ffd659', '#ff6ec7', '#6cd9ff', '#5ee39a', '#ff8a30', '#fff7cc'];
  const baseCol = palette[Math.floor(fxRand(fx) * palette.length)];
  const altCol = palette[Math.floor(fxRand(fx) * palette.length)];
  let count = 0;
  for (let i = 0; i < FIREWORK_POOL_SIZE && count < 12; i++) {
    const fw = fx.fireworks[i];
    if (fw.active) continue;
    const ang = (count / 12) * Math.PI * 2 + (fxRand(fx) - 0.5) * 0.22;
    const spd = 72 + fxRand(fx) * 95;
    fw.active = true;
    fw.x = cx;
    fw.y = cy;
    fw.vx = Math.cos(ang) * spd;
    fw.vy = Math.sin(ang) * spd - 24;
    fw.color = count % 2 === 0 ? baseCol : altCol;
    fw.size = 4 + Math.floor(fxRand(fx) * 4);
    fw.life = 0.85 + fxRand(fx) * 0.5;
    fw.maxLife = fw.life;
    count += 1;
  }
}

export function clearTransientV4Fx(fx) {
  if (!fx) return;
  for (let i = 0; i < FLYING_COIN_POOL_SIZE; i++) fx.flyingCoins[i].active = false;
  for (let i = 0; i < FIREWORK_POOL_SIZE; i++) fx.fireworks[i].active = false;
  fx.activeFlyingCoins = 0;
  fx.shakeRemainMs = 0;
  fx.shakeX = 0;
  fx.shakeY = 0;
  fx.coinHudPulse = 0;
  fx.meteor.active = false;
}

export function getV4FxPoolCounts(fx) {
  if (!fx) return { weatherActive: 0, flyingCoinsActive: 0, fireworksActive: 0, weatherCap: WEATHER_POOL_SIZE, coinCap: FLYING_COIN_POOL_SIZE };
  let w = 0;
  for (let i = 0; i < fx.weather.length; i++) if (fx.weather[i].active) w += 1;
  let c = 0;
  for (let i = 0; i < fx.flyingCoins.length; i++) if (fx.flyingCoins[i].active) c += 1;
  let f = 0;
  for (let i = 0; i < fx.fireworks.length; i++) if (fx.fireworks[i].active) f += 1;
  return {
    weatherActive: w,
    flyingCoinsActive: c,
    fireworksActive: f,
    weatherCap: fx.weather.length,
    coinCap: fx.flyingCoins.length,
    fireworkCap: fx.fireworks.length,
  };
}

// ==================== 3. 实时夜色 4 段流转（19:00 黄昏暮色 → 22:30 繁星深夜 → 01:30 午夜极深 → 04:00 破晓微光）====================

const NIGHT_STAGES = [
  { index: 0, name: '黄昏暮色', tintTop: 'rgba(130, 56, 78, 0.14)', tintBot: 'rgba(255, 146, 78, 0.10)', starAlpha: 0.28 },
  { index: 1, name: '繁星深夜', tintTop: 'rgba(20, 30, 74, 0.12)', tintBot: 'rgba(34, 50, 96, 0.06)', starAlpha: 0.78 },
  { index: 2, name: '午夜极深', tintTop: 'rgba(8, 10, 30, 0.22)', tintBot: 'rgba(14, 18, 42, 0.14)', starAlpha: 0.95 },
  { index: 3, name: '破晓微光', tintTop: 'rgba(72, 56, 108, 0.10)', tintBot: 'rgba(255, 178, 128, 0.14)', starAlpha: 0.42 },
];

const SKY_STAR_COORDS = [
  [0.10, 0.16], [0.22, 0.24], [0.34, 0.13], [0.47, 0.21],
  [0.58, 0.15], [0.71, 0.26], [0.83, 0.14], [0.91, 0.23],
  [0.27, 0.36], [0.53, 0.34], [0.77, 0.38], [0.16, 0.40],
];

export function getNightClockInfo(dayElapsedSec, durationSec) {
  const dur = Math.max(1, Number(durationSec) || 90);
  const progress = clamp((Number(dayElapsedSec) || 0) / dur, 0, 1);
  // 19:00 (1140 min) -> 04:30 (+570 min)
  const totalMin = Math.floor(19 * 60 + progress * 570);
  const hh = Math.floor(totalMin / 60) % 24;
  const mm = totalMin % 60;
  const clockStr = `${hh < 10 ? '0' : ''}${hh}:${mm < 10 ? '0' : ''}${mm}`;
  const stageIndex = progress < 0.25 ? 0 : progress < 0.55 ? 1 : progress < 0.82 ? 2 : 3;
  const stage = NIGHT_STAGES[stageIndex];
  return {
    stageIndex,
    stageName: stage.name,
    clockStr,
    progress,
    stage,
  };
}

export function drawNightCycleAtmosphere(ctx, state, layout) {
  if (!ctx || !layout) return;
  const dur = 90;
  const info = getNightClockInfo(state.dayElapsedSec || 0, dur);
  const st = info.stage;
  const topY = Math.round(layout.diningY || 0);
  const botY = Math.round(layout.counterY || layout.height * 0.5);
  const spanH = Math.max(20, botY - topY);
  const midH = Math.round(spanH * 0.52);

  // 低透明双段夜色色带（不盖住夜景细节，增强时间流逝氛围）
  syncFillStyle(ctx, st.tintTop);
  ctx.fillRect(0, topY, layout.width, midH);
  syncFillStyle(ctx, st.tintBot);
  ctx.fillRect(0, topY + midH, layout.width, spanH - midH);

  // 破晓阶段在窗沿地平线叠加一抹柔粉金微光带
  if (info.stageIndex === 3) {
    const dawnH = Math.max(8, Math.round(spanH * 0.14));
    syncFillStyle(ctx, 'rgba(255, 204, 142, 0.14)');
    ctx.fillRect(0, topY + Math.round(spanH * 0.56), layout.width, dawnH);
  }

  // 闪烁像素星辰（仅在顶窗区轻闪烁）
  const px = layout.isCard ? 2 : 3;
  const timeSec = state.timeSec || 0;
  for (let i = 0; i < SKY_STAR_COORDS.length; i++) {
    const tw = 0.5 + 0.5 * Math.sin(timeSec * (1.8 + (i % 4) * 0.6) + i * 2.1);
    const a = st.starAlpha * (0.35 + tw * 0.65);
    if (a < 0.15) continue;
    const sx = Math.round(layout.width * SKY_STAR_COORDS[i][0]);
    const sy = Math.round(topY + spanH * SKY_STAR_COORDS[i][1]);
    syncGlobalAlpha(ctx, a);
    syncFillStyle(ctx, i % 3 === 0 ? '#fff6c2' : '#d6eaff');
    ctx.fillRect(sx, sy, px, px);
  }
  syncGlobalAlpha(ctx, 1);
}

// ==================== 4. 4 城实时动态天气更新与渲染（零 GC）====================

function resetWeatherSlot(fx, slot, districtId, w, topY, botY, scatterY) {
  const spanH = Math.max(60, botY - topY);
  slot.active = true;
  slot.phase = fxRand(fx) * 6.283;
  if (districtId === 'neon') {
    // 赛博斜雨线 + 少量窗台水花
    const isSplash = fxRand(fx) < 0.16;
    slot.kind = isSplash ? 1 : 0;
    slot.x = fxRand(fx) * (w + 60) - 20;
    slot.y = isSplash ? botY - 8 - fxRand(fx) * 28 : (scatterY ? topY + fxRand(fx) * spanH : topY - fxRand(fx) * 40);
    slot.vx = isSplash ? 0 : -55 - fxRand(fx) * 35;
    slot.vy = isSplash ? 0 : 210 + fxRand(fx) * 110;
    slot.size = isSplash ? 3 : 8 + Math.floor(fxRand(fx) * 7);
    slot.maxLife = isSplash ? 0.36 + fxRand(fx) * 0.25 : 2.2;
    slot.life = slot.maxLife;
  } else if (districtId === 'canal') {
    // 飘零粉白夜樱花瓣 + 河灯金闪
    const isGlint = fxRand(fx) < 0.24;
    slot.kind = isGlint ? 1 : 0;
    slot.x = fxRand(fx) * w;
    slot.y = isGlint ? topY + spanH * (0.48 + fxRand(fx) * 0.24) : (scatterY ? topY + fxRand(fx) * spanH : topY - fxRand(fx) * 24);
    slot.vx = isGlint ? 0 : -14 - fxRand(fx) * 16;
    slot.vy = isGlint ? 0 : 18 + fxRand(fx) * 20;
    slot.size = isGlint ? 4 : 10 + Math.floor(fxRand(fx) * 5);
    slot.maxLife = 3.5 + fxRand(fx) * 2.5;
    slot.life = slot.maxLife;
  } else if (districtId === 'skyline') {
    // 摩天闪烁灯点 + 金星微尘
    const isBldg = fxRand(fx) < 0.35;
    slot.kind = isBldg ? 1 : 0;
    slot.x = fxRand(fx) * w;
    slot.y = isBldg ? topY + spanH * (0.42 + fxRand(fx) * 0.32) : (scatterY ? topY + fxRand(fx) * spanH : topY + fxRand(fx) * spanH * 0.65);
    slot.vx = isBldg ? 0 : (fxRand(fx) - 0.5) * 10;
    slot.vy = isBldg ? 0 : -6 - fxRand(fx) * 10;
    slot.size = isBldg ? 3 : 9 + Math.floor(fxRand(fx) * 5);
    slot.maxLife = 2.4 + fxRand(fx) * 2.2;
    slot.life = slot.maxLife;
  } else {
    // harbor: 暖金萤火虫 + 袅袅炊烟 + 远海微光波纹
    const r = fxRand(fx);
    slot.kind = r < 0.55 ? 0 : r < 0.8 ? 1 : 2; // 0=firefly, 1=smoke, 2=sea shimmer
    slot.x = fxRand(fx) * w;
    if (slot.kind === 2) {
      slot.y = topY + spanH * (0.46 + fxRand(fx) * 0.16);
      slot.vx = 4 + fxRand(fx) * 6;
      slot.vy = 0;
      slot.size = 10 + Math.floor(fxRand(fx) * 12);
    } else if (slot.kind === 1) {
      slot.y = scatterY ? topY + spanH * (0.35 + fxRand(fx) * 0.6) : botY - 12;
      slot.vx = (fxRand(fx) - 0.5) * 8;
      slot.vy = -14 - fxRand(fx) * 12;
      slot.size = 5 + Math.floor(fxRand(fx) * 4);
    } else {
      slot.y = topY + fxRand(fx) * spanH * 0.85;
      slot.vx = (fxRand(fx) - 0.5) * 16;
      slot.vy = (fxRand(fx) - 0.5) * 10;
      slot.size = 10 + Math.floor(fxRand(fx) * 4);
    }
    slot.maxLife = 2.8 + fxRand(fx) * 2.4;
    slot.life = slot.maxLife;
  }
}

export function updateV4Fx(fx, state, dtMs, viewportW, topY, botY) {
  if (!fx) return;
  const clampedMs = clamp(Number(dtMs) || 0, 0, 100);
  const dtSec = clampedMs / 1000;
  const w = Math.max(240, viewportW || 720);
  const y0 = Math.max(0, topY || 40);
  const y1 = Math.max(y0 + 80, botY || 380);
  const distId = (state && state.currentDistrict) || 'harbor';
  const lowPower = Boolean(state && state.lowPowerMode);

  // 1. 震屏衰减（整数像素微震）
  if (fx.shakeRemainMs > 0) {
    fx.shakeRemainMs = Math.max(0, fx.shakeRemainMs - clampedMs);
    if (fx.shakeRemainMs <= 0) {
      fx.shakeX = 0;
      fx.shakeY = 0;
      fx.shakeIntensity = 0;
    } else {
      const decay = fx.shakeRemainMs / Math.max(1, fx.shakeDurationMs);
      const amp = fx.shakeIntensity * decay;
      fx.shakeX = Math.round((fxRand(fx) * 2 - 1) * amp);
      fx.shakeY = Math.round((fxRand(fx) * 2 - 1) * amp);
    }
  }

  // 2. 顶栏金币图标跳动闪烁衰减
  if (fx.coinHudPulse > 0) {
    fx.coinHudPulse = Math.max(0, fx.coinHudPulse - dtSec * 4.5);
  }

  // 3. 物理飞币弧线推进（二次贝塞尔曲线）
  let activeCoins = 0;
  for (let i = 0; i < FLYING_COIN_POOL_SIZE; i++) {
    const c = fx.flyingCoins[i];
    if (!c.active) continue;
    c.t += dtSec / Math.max(0.2, c.duration);
    if (c.t >= 1) {
      c.active = false;
      fx.coinHudPulse = 1.0;
      continue;
    }
    activeCoins += 1;
    if (c.t <= 0) {
      c.x = c.startX;
      c.y = c.startY;
    } else {
      const u = 1 - c.t;
      c.x = u * u * c.startX + 2 * u * c.t * c.ctrlX + c.t * c.t * c.targetX;
      c.y = u * u * c.startY + 2 * u * c.t * c.ctrlY + c.t * c.t * c.targetY;
    }
  }
  fx.activeFlyingCoins = activeCoins;

  // 4. 烟花庆典粒子更新（在天幕与庆典四周绽放缤纷像素礼花！）
  if (state && state.phase === 'victory_celebration') {
    fx.fireworkTimerSec -= dtSec;
    if (fx.fireworkTimerSec <= 0) {
      fx.fireworkTimerSec = 0.34 + fxRand(fx) * 0.26;
      const sidePick = fxRand(fx);
      const bx = sidePick < 0.35 ? w * (0.10 + fxRand(fx) * 0.22) : sidePick < 0.7 ? w * (0.68 + fxRand(fx) * 0.22) : w * (0.28 + fxRand(fx) * 0.44);
      const by = y0 + (y1 - y0) * (0.08 + fxRand(fx) * 0.28);
      spawnFireworkBurst(fx, bx, by);
    }
  }
  for (let i = 0; i < FIREWORK_POOL_SIZE; i++) {
    const fw = fx.fireworks[i];
    if (!fw.active) continue;
    fw.life -= dtSec;
    if (fw.life <= 0) {
      fw.active = false;
      continue;
    }
    fw.vy += 120 * dtSec;
    fw.x += fw.vx * dtSec;
    fw.y += fw.vy * dtSec;
  }

  // 5. 4 城实时天气粒子（按分店自动重置，30fps 省电模式自动减半活性）
  const targetActive = lowPower ? 20 : distId === 'neon' ? 38 : 28;
  const distChanged = fx.districtId !== distId || !fx.weatherInitDone;
  if (distChanged) {
    fx.districtId = distId;
    fx.weatherInitDone = true;
    for (let i = 0; i < WEATHER_POOL_SIZE; i++) {
      if (i < targetActive) {
        resetWeatherSlot(fx, fx.weather[i], distId, w, y0, y1, true);
      } else {
        fx.weather[i].active = false;
      }
    }
  }

  const timeSec = (state && state.timeSec) || 0;
  for (let i = 0; i < WEATHER_POOL_SIZE; i++) {
    const slot = fx.weather[i];
    if (i >= targetActive) {
      slot.active = false;
      continue;
    }
    if (!slot.active) {
      resetWeatherSlot(fx, slot, distId, w, y0, y1, false);
      continue;
    }
    slot.life -= dtSec;
    if (distId === 'canal' && slot.kind === 0) {
      slot.x += (slot.vx + Math.sin(timeSec * 2.2 + slot.phase) * 16) * dtSec;
      slot.y += slot.vy * dtSec;
    } else if (distId === 'harbor' && slot.kind === 0) {
      slot.x += (slot.vx + Math.sin(timeSec * 1.8 + slot.phase) * 12) * dtSec;
      slot.y += (slot.vy + Math.cos(timeSec * 1.5 + slot.phase) * 9) * dtSec;
    } else {
      slot.x += slot.vx * dtSec;
      slot.y += slot.vy * dtSec;
    }

    const outOfBounds = slot.y > y1 + 14 || slot.y < y0 - 44 || slot.x < -40 || slot.x > w + 40;
    if (slot.life <= 0 || outOfBounds) {
      resetWeatherSlot(fx, slot, distId, w, y0, y1, false);
    }
  }

  // 6. skyline 偶发斜划像素流星
  if (distId === 'skyline') {
    if (fx.meteor.active) {
      fx.meteor.life -= dtSec;
      fx.meteor.x += fx.meteor.vx * dtSec;
      fx.meteor.y += fx.meteor.vy * dtSec;
      if (fx.meteor.life <= 0) fx.meteor.active = false;
    } else {
      fx.meteorTimerSec -= dtSec;
      if (fx.meteorTimerSec <= 0) {
        fx.meteorTimerSec = 3.2 + fxRand(fx) * 3.8;
        fx.meteor.active = true;
        fx.meteor.x = w * (0.55 + fxRand(fx) * 0.4);
        fx.meteor.y = y0 + (y1 - y0) * (0.06 + fxRand(fx) * 0.16);
        fx.meteor.vx = -210 - fxRand(fx) * 80;
        fx.meteor.vy = 95 + fxRand(fx) * 45;
        fx.meteor.maxLife = 0.55 + fxRand(fx) * 0.25;
        fx.meteor.life = fx.meteor.maxLife;
      }
    }
  } else {
    fx.meteor.active = false;
  }
}

export function drawWeatherFx(ctx, fx, state, layout, assets) {
  if (!ctx || !fx || !layout) return;
  const distId = fx.districtId || 'harbor';
  const timeSec = (state && state.timeSec) || 0;
  const isCard = Boolean(layout.isCard);

  // Day 9 BOSS 暴雨雷电夜：叠加冷青急雨线增强氛围
  const isBossStorm = Boolean(state && state.activeBoss && state.activeBoss.stormMode);

  for (let i = 0; i < WEATHER_POOL_SIZE; i++) {
    const s = fx.weather[i];
    if (!s.active) continue;
    const lifeRatio = clamp(s.life / Math.max(0.1, s.maxLife), 0, 1);
    const fade = lifeRatio < 0.2 ? lifeRatio * 5 : lifeRatio > 0.85 ? (1 - lifeRatio) / 0.15 : 1;
    const rx = Math.round(s.x);
    const ry = Math.round(s.y);

    if (distId === 'neon' || isBossStorm) {
      if (s.kind === 1) {
        // 窗台雨滴微水花
        syncGlobalAlpha(ctx, clamp(fade * 0.65, 0, 1));
        syncFillStyle(ctx, i % 3 === 0 ? '#ff96dc' : '#8eeeff');
        const spread = Math.round((1 - lifeRatio) * 6);
        ctx.fillRect(rx - spread, ry, 2, 2);
        ctx.fillRect(rx + spread, ry, 2, 2);
        ctx.fillRect(rx, ry - Math.max(1, Math.round(spread * 0.5)), 2, 2);
      } else {
        // 斜飞像素细雨线（3 段错位整数 fillRect）
        syncGlobalAlpha(ctx, clamp(fade * 0.44, 0, 0.52));
        syncFillStyle(ctx, isBossStorm ? '#9ee8ff' : i % 4 === 0 ? '#ff8ad8' : '#7ae4ff');
        const seg = Math.max(2, Math.round(s.size / 3));
        ctx.fillRect(rx, ry, 2, seg);
        ctx.fillRect(rx - 1, ry + seg, 2, seg);
        ctx.fillRect(rx - 2, ry + seg * 2, 2, seg);
      }
    } else if (distId === 'canal') {
      if (s.kind === 1) {
        // 河灯金光微闪
        const tw = 0.4 + 0.6 * Math.sin(timeSec * 3.2 + s.phase);
        syncGlobalAlpha(ctx, clamp(fade * tw * 0.72, 0, 0.8));
        syncFillStyle(ctx, '#ffe285');
        ctx.fillRect(rx - 2, ry, 6, 2);
        syncFillStyle(ctx, '#fffbe0');
        ctx.fillRect(rx, ry, 2, 2);
      } else {
        // 飘零粉白夜樱花瓣（使用 fx_petal 精灵）
        syncGlobalAlpha(ctx, clamp(fade * 0.88, 0, 0.95));
        const sz = isCard ? 8 : s.size;
        drawSprite(ctx, 'fx_petal', rx - sz * 0.5, ry - sz * 0.5, sz, sz, assets);
      }
    } else if (distId === 'skyline') {
      if (s.kind === 1) {
        // 摩天楼闪烁灯点
        const tw = Math.sin(timeSec * 2.8 + s.phase) > 0 ? 0.82 : 0.22;
        syncGlobalAlpha(ctx, clamp(fade * tw, 0, 0.85));
        syncFillStyle(ctx, i % 2 === 0 ? '#ffe078' : '#6cd9ff');
        ctx.fillRect(rx, ry, s.size, s.size);
      } else {
        // 金星微尘（使用 fx_sparkle 精灵）
        const tw = 0.45 + 0.55 * Math.sin(timeSec * 4.2 + s.phase);
        syncGlobalAlpha(ctx, clamp(fade * tw * 0.85, 0, 0.9));
        const sz = isCard ? 8 : s.size;
        drawSprite(ctx, 'fx_sparkle', rx - sz * 0.5, ry - sz * 0.5, sz, sz, assets);
      }
    } else {
      // harbor
      if (s.kind === 2) {
        // 远海微光波纹
        const tw = 0.3 + 0.7 * Math.sin(timeSec * 2.4 + s.phase);
        syncGlobalAlpha(ctx, clamp(fade * tw * 0.36, 0, 0.45));
        syncFillStyle(ctx, '#ffdfa0');
        ctx.fillRect(rx, ry, s.size, 2);
      } else if (s.kind === 1) {
        // 袅袅炊烟微团
        syncGlobalAlpha(ctx, clamp(fade * 0.24, 0, 0.32));
        syncFillStyle(ctx, '#fff3dc');
        ctx.fillRect(rx, ry, s.size, s.size);
      } else {
        // 漂浮暖金萤火虫（fx_firefly + 柔光微核）
        const tw = 0.4 + 0.6 * Math.sin(timeSec * 3.8 + s.phase);
        const alpha = clamp(fade * tw * 0.9, 0, 0.95);
        syncGlobalAlpha(ctx, alpha);
        const sz = isCard ? 8 : s.size;
        drawSprite(ctx, 'fx_firefly', rx - sz * 0.5, ry - sz * 0.5, sz, sz, assets);
        if (!isCard && tw > 0.65 && i % 3 === 0) {
          drawGlowStamp(ctx, 'amber', rx, ry, sz * 1.4, alpha * 0.22);
        }
      }
    }
  }

  // skyline 像素流星绘制
  if (fx.meteor && fx.meteor.active) {
    const mr = clamp(fx.meteor.life / Math.max(0.1, fx.meteor.maxLife), 0, 1);
    const mx = Math.round(fx.meteor.x);
    const my = Math.round(fx.meteor.y);
    for (let step = 0; step < 5; step++) {
      syncGlobalAlpha(ctx, clamp(mr * (1 - step * 0.18), 0, 1));
      syncFillStyle(ctx, step === 0 ? '#ffffff' : step <= 2 ? '#fff0a8' : '#7ae4ff');
      const px = Math.max(2, 4 - Math.floor(step * 0.6));
      ctx.fillRect(mx + step * 7, my - step * 3, px, px);
    }
  }

  syncGlobalAlpha(ctx, 1);
}

// ==================== 5. 活跃灶台动态火舌 / 暖锅翻滚气泡 / 物理飞币 / 通关烟花 ====================

export function drawLiveStoveFlames(ctx, x, y, w, h, timeSec, seed, isBlueFlame, isPot, isCard) {
  const px = isCard ? 2 : 3;
  if (isPot) {
    // 暖锅表面翻滚像素气泡
    for (let b = 0; b < 3; b++) {
      const ph = (timeSec * (1.8 + b * 0.45) + seed * 1.3 + b * 0.37) % 1;
      const bx = Math.round(x + w * (0.28 + b * 0.22) + Math.sin(timeSec * 5 + b + seed) * 2);
      const by = Math.round(y + h * 0.38 - ph * (isCard ? 4 : 7));
      const bsz = ph < 0.7 ? px : px + 1;
      syncGlobalAlpha(ctx, ph > 0.85 ? 0.35 : 0.78);
      syncFillStyle(ctx, '#fff7d6');
      ctx.fillRect(bx, by, bsz, bsz);
    }
    syncGlobalAlpha(ctx, 1);
    return;
  }

  // 烤炉底部动态跳动火舌（纯整数 fillRect！）
  const baseY = Math.round(y + h - (isCard ? 10 : 15));
  const flames = isCard ? 3 : 4;
  for (let f = 0; f < flames; f++) {
    const wave = 0.5 + 0.5 * Math.sin(timeSec * (15 + f * 2.5) + seed * 2.1 + f * 1.7);
    const fx = Math.round(x + w * (0.2 + (f / Math.max(1, flames - 1)) * 0.6));
    const fh = Math.max(px, Math.round((isCard ? 4 : 8) * (0.45 + wave * 0.75)));
    syncFillStyle(ctx, isBlueFlame ? '#3ab7ff' : '#ff5a26');
    ctx.fillRect(fx - px, baseY - fh, px * 2, fh);
    syncFillStyle(ctx, isBlueFlame ? '#c4f6ff' : '#ffd85c');
    ctx.fillRect(fx - Math.floor(px * 0.5), baseY - Math.max(px, Math.round(fh * 0.62)), px, Math.max(px, Math.round(fh * 0.62)));
  }
}

export function drawFlyingCoins(ctx, fx, assets, scale) {
  if (!ctx || !fx || !fx.flyingCoins || fx.activeFlyingCoins <= 0) return;
  for (let i = 0; i < FLYING_COIN_POOL_SIZE; i++) {
    const c = fx.flyingCoins[i];
    if (!c.active || c.t < 0) continue;
    const sz = Math.max(10, Math.round(c.size * (scale || 1)));
    const rx = Math.round(c.x - sz * 0.5);
    const ry = Math.round(c.y - sz * 0.5);
    drawSprite(ctx, 'fx_coin', rx, ry, sz, sz, assets);
    // 末尾微弱金星尾迹
    if (c.t > 0.12 && c.t < 0.92) {
      syncGlobalAlpha(ctx, 0.55);
      syncFillStyle(ctx, '#fff3a8');
      ctx.fillRect(rx + Math.round(sz * 0.35), ry + Math.round(sz * 0.7), 3, 3);
      syncGlobalAlpha(ctx, 1);
    }
  }
}

export function drawVictoryFireworks(ctx, fx, clipRect) {
  if (!ctx || !fx || !fx.fireworks) return;
  for (let i = 0; i < FIREWORK_POOL_SIZE; i++) {
    const fw = fx.fireworks[i];
    if (!fw.active) continue;
    const rx = Math.round(fw.x);
    const ry = Math.round(fw.y);
    if (clipRect && (rx < clipRect.x || rx > clipRect.x + clipRect.w || ry < clipRect.y || ry > clipRect.y + clipRect.h)) {
      continue;
    }
    const a = clamp(fw.life / Math.max(0.1, fw.maxLife), 0, 1);
    if (i % 4 === 0 && a > 0.35) {
      const glowCol = fw.color === '#ff6ec7' ? 'pink' : fw.color === '#6cd9ff' ? 'cyan' : 'gold';
      drawGlowStamp(ctx, glowCol, rx + fw.size * 0.5, ry + fw.size * 0.5, fw.size * 3.4, a * 0.32);
    }
    // 像素拖尾微星
    syncGlobalAlpha(ctx, a * 0.55);
    syncFillStyle(ctx, fw.color);
    ctx.fillRect(Math.round(rx - fw.vx * 0.025), Math.round(ry - fw.vy * 0.025), Math.max(2, fw.size - 2), Math.max(2, fw.size - 2));
    syncGlobalAlpha(ctx, a);
    syncFillStyle(ctx, fw.color);
    ctx.fillRect(rx, ry, fw.size, fw.size);
    syncFillStyle(ctx, '#ffffff');
    ctx.fillRect(rx + 1, ry + 1, Math.max(1, fw.size - 2), Math.max(1, fw.size - 2));
  }
  syncGlobalAlpha(ctx, 1);
}

// 整数像素呼吸偏移（食客与员工细腻生命力，绝不糊边！）
export function getBreathOffset(timeSec, seed) {
  return Math.round(Math.sin((timeSec || 0) * 2.6 + (seed || 0) * 1.4) * 1);
}
