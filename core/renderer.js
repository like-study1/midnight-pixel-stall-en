// 深夜像素排档 2.5 — 高精度伪像素统一渲染器与响应式布局计算器（零平台耦合）
// 兼容抖音小站（feed 720×1560 / detail full）与抖音兴趣卡（card 343×436 / landing full）
// 严格零逐帧 createLinearGradient / createRadialGradient；每次 fillText 前显式不透明重置

import {
  PALETTE,
  MODE_PROFILES,
  MAX_ACTIVE_MENU_DISHES,
  CLEAN_BOWL_TIP,
  FEVER_CONFIG,
  MATERIAL_MAP,
  DRINK_MAP,
  CUISINES,
  CUISINE_MAP,
  DISHES,
  DISH_MAP,
  DEFAULT_UNLOCKED_DISHES,
  MAX_DISH_LEVEL,
  ORDER_ITEM_MAP,
  CUSTOMERS,
  CUSTOMER_MAP,
  CUSTOMER_MOOD_THRESHOLDS,
  getCustomerMood,
  getNightEventForDay,
  WAVE_PHASES,
  DAYS,
  getDayConfig,
  SHOP_TIERS,
  UPGRADES,
  AD_CAMPAIGNS,
  STAFF_MAP,
  MAX_STAFF_LEVEL,
  getStaffStats,
  getStaffTrainCost,
  getDishEffectivePrice,
  DEX_MILESTONES,
  ACHIEVEMENTS,
  isAchievementCompleted,
  getClaimableRewardCount,
  getGrowthBadgeInfo,
} from './config.js';
import {
  drawSprite,
  drawPixelPanel,
  drawFallbackTavernBg,
} from './pixel-sprites.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// 规则 10：每次 fillText/strokeText 前必须显式重置不透明 fillStyle/strokeStyle 与 globalAlpha
function drawCrispText(ctx, text, x, y, opts) {
  const size = Math.max(8, Math.round((opts && opts.size) || 14));
  const weight = (opts && opts.weight) || 'bold';
  const family = (opts && opts.fontFamily) || 'sans-serif';
  const align = (opts && opts.align) || 'center';
  const baseline = (opts && opts.baseline) || 'middle';
  const color = (opts && opts.color) || PALETTE.textLight;
  const stroke = opts && opts.stroke;
  const strokeWidth = (opts && opts.strokeWidth) || Math.max(2, Math.round(size * 0.18));

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = 'round';
    ctx.strokeText(String(text), rx, ry);
  }
  ctx.fillStyle = color;
  ctx.fillText(String(text), rx, ry);
  ctx.restore();
}

function getActiveDishesForLayout(state, profile) {
  if (state && Array.isArray(state.activeMenuDishes) && state.activeMenuDishes.length > 0) {
    const list = state.activeMenuDishes
      .slice(0, MAX_ACTIVE_MENU_DISHES)
      .map((id) => DISH_MAP[id])
      .filter(Boolean);
    if (list.length > 0) return list;
  }
  if (state && Array.isArray(state.unlockedDishes) && state.unlockedDishes.length > 0) {
    return state.unlockedDishes
      .slice(0, MAX_ACTIVE_MENU_DISHES)
      .map((id) => DISH_MAP[id])
      .filter(Boolean);
  }
  return profile.dishIds.map((id) => DISH_MAP[id]).filter(Boolean);
}

function getSortedAchievements(state) {
  const claimed = new Set((state && state.claimedAchievements) || []);
  return [...ACHIEVEMENTS].sort((a, b) => {
    const aDone = isAchievementCompleted(a.id, state);
    const bDone = isAchievementCompleted(b.id, state);
    const aClaimed = claimed.has(a.id);
    const bClaimed = claimed.has(b.id);
    const aRank = aDone && !aClaimed ? 0 : !aClaimed ? 1 : 2;
    const bRank = bDone && !bClaimed ? 0 : !bClaimed ? 1 : 2;
    if (aRank !== bRank) return aRank - bRank;
    return ACHIEVEMENTS.indexOf(a) - ACHIEVEMENTS.indexOf(b);
  });
}

// 统一响应式布局与热区计算（引擎 handleTap 与渲染器共用同一份几何坐标）
export function computeLayout(mode, width, height, safeBox, state) {
  const isFeed = mode === 'feed';
  const isCard = mode === 'card';
  const isFull = mode === 'full';
  const profile = MODE_PROFILES[mode] || MODE_PROFILES.full;

  const box = safeBox
    ? {
        left: clamp(Math.round(safeBox.left), 0, width),
        top: clamp(Math.round(safeBox.top), 0, height),
        right: clamp(Math.round(safeBox.right), 0, width),
        bottom: clamp(Math.round(safeBox.bottom), 0, height),
      }
    : {
        left: isCard ? 4 : Math.round(width * 0.03),
        top: isCard ? 4 : Math.round(height * 0.022),
        right: isCard ? width - 4 : Math.round(width * 0.97),
        bottom: isCard ? height - 4 : Math.round(height * 0.978),
      };

  const sw = Math.max(200, box.right - box.left);
  const sh = Math.max(260, box.bottom - box.top);
  const scale = isCard ? clamp(sw / 335, 0.85, 1.2) : clamp(Math.min(sw / 460, sh / 860), 0.72, 1.45);
  const padX = isCard ? 4 : isFeed ? 6 : Math.max(6, Math.round(8 * scale));
  const innerW = sw - padX * 2;
  const gapX = isCard ? 4 : isFeed ? 6 : Math.max(6, Math.round(8 * scale));
  const gapY = isCard ? 3 : isFeed ? 6 : Math.max(6, Math.round(8 * scale));

  // 当前已上架菜品（严格上限 6 道：3 菜为 1 行，4~6 菜自适应 3 列 × 2 行，绝不挤成蚂蚁！）
  const activeDrinks = profile.drinkIds.map((id) => DRINK_MAP[id]).filter(Boolean);
  const activeDishes = getActiveDishesForLayout(state, profile);
  const activeMaterials = profile.materialIds.map((id) => MATERIAL_MAP[id]).filter(Boolean);
  const dishRows = activeDishes.length > 3 ? 2 : 1;

  // 1. 顶部 HUD + Full 专属事件/狂热/支线紧凑副条
  const hudH = isCard ? 26 : Math.round(clamp(sh * 0.058, 44, 58));
  const hudRect = { x: box.left + padX, y: box.top + (isCard ? 2 : 4), w: innerW, h: hudH };

  let subHudRect = null;
  if (isFull) {
    const subH = Math.round(clamp(sh * 0.031, 22, 28));
    subHudRect = {
      x: hudRect.x,
      y: hudRect.y + hudRect.h + 4,
      w: innerW,
      h: subH,
    };
  }

  // Feed 底部完整版暖金指引条（纯视觉提示，非可点击热区，紧贴平台主按钮上方）
  let feedGuideRect = null;
  let contentBottom = box.bottom;
  if (isFeed) {
    const guideH = Math.round(clamp(sh * 0.03, 24, 30));
    feedGuideRect = {
      x: box.left + padX,
      y: box.bottom - guideH,
      w: innerW,
      h: guideH,
    };
    contentBottom = feedGuideRect.y - 4;
  }

  // 2. 厨房操作台高度（Feed 严格保证每排 >= 88px，Card >= 48px，Full 兼容 3×2 菜品一屏不挤！）
  let row1H;
  let row2SubH;
  let row3H;
  if (isCard) {
    row1H = 48;
    row2SubH = 48;
    row3H = dishRows === 2 ? 48 : 50;
  } else if (isFeed) {
    const idealRow = dishRows === 2
      ? Math.round(clamp(sh * 0.092, 88, 96))
      : Math.round(clamp(sh * 0.1, 90, 104));
    row1H = idealRow;
    row2SubH = idealRow;
    row3H = idealRow;
  } else {
    const idealRow = dishRows === 2
      ? Math.round(clamp(sh * 0.08, 48, 80))
      : Math.round(clamp(sh * 0.095, 54, 96));
    row1H = Math.max(46, Math.round(idealRow * 0.94));
    row2SubH = Math.max(46, dishRows === 2 ? Math.round(idealRow * 0.92) : idealRow);
    row3H = Math.max(48, idealRow);
  }
  const dishBlockH = dishRows === 2 ? row2SubH * 2 + gapY : row2SubH;
  const deckH = row1H + dishBlockH + row3H + gapY * 3 + (isCard ? 2 : 6);
  const deckY = contentBottom - deckH;

  // 3. 中段吧台出餐口 / 3~4 多灶台 + 右侧常驻垃圾桶（Feed 全格严格 >= 88×88！）
  const counterH = isCard
    ? dishRows === 2 ? 52 : 54
    : isFeed
    ? Math.round(clamp(sh * 0.112, 94, 118))
    : Math.round(clamp(sh * (dishRows === 2 ? 0.122 : 0.14), 72, 124));
  const counterY = deckY - counterH - (isCard ? 3 : 5);

  // 4. 吧台 3~4 座位（扩店 Lv.2 解锁 4 席）+ 门口居中红白暖帘排队区
  const diningY = (subHudRect ? subHudRect.y + subHudRect.h : hudRect.y + hudRect.h) + (isCard ? 3 : 4);
  const diningH = Math.max(isCard ? 124 : 140, counterY - diningY);

  const porchH = isCard ? (dishRows === 2 ? 26 : 32) : Math.round(clamp(diningH * 0.21, 40, 64));
  const porchW = Math.round(innerW * (isCard ? 0.62 : 0.52));
  const queueRect = {
    x: Math.round(box.left + (sw - porchW) * 0.5),
    y: diningY + (isCard ? 1 : 2),
    w: porchW,
    h: porchH,
  };

  const seatCount = state && state.seats ? state.seats.length : profile.seatCount;
  const seatGap = isCard ? (seatCount >= 4 ? 3 : 5) : isFeed ? (seatCount >= 4 ? 4 : 6) : Math.max(4, Math.round(6 * scale));
  const seatW = Math.floor((innerW - seatGap * (seatCount - 1)) / seatCount);
  const idealSeatH = isCard
    ? Math.max(96, counterY - (diningY + (dishRows === 2 ? 20 : 24)) - 2)
    : Math.round(clamp(seatW * 1.42, 142, Math.min(234, diningH - porchH - 4)));
  const seatRowH = Math.min(idealSeatH, Math.max(92, counterY - (diningY + porchH) - 2));
  const seatRowY = counterY - seatRowH - 2;
  const seats = [];
  for (let i = 0; i < seatCount; i++) {
    const sx = box.left + padX + i * (seatW + seatGap);
    seats.push({
      id: `seat_${i}`,
      kind: 'seat',
      targetId: i,
      x: sx,
      y: seatRowY,
      w: seatW,
      h: seatRowH,
      cx: sx + seatW * 0.5,
      cy: seatRowY + seatRowH * 0.62,
      label: `座位${i + 1}`,
    });
  }

  // 5. 灶台（3~4 灶）+ 右侧垃圾桶（全模式常驻，Feed 严格 >= 88×88！）
  const stoveCount = state && state.stoves ? state.stoves.length : profile.stoveCount;
  const stoveGap = isCard ? 4 : isFeed ? (stoveCount >= 4 ? 4 : 6) : Math.max(5, Math.round(6 * scale));
  const slotH = isFeed ? Math.max(88, counterH - 6) : isCard ? Math.max(48, counterH - 4) : Math.max(56, counterH - 8);
  const slotY = counterY + Math.round((counterH - slotH) * 0.5);

  const trashW = isFeed
    ? Math.max(88, Math.min(104, Math.round(innerW * (stoveCount >= 4 ? 0.19 : 0.2))))
    : isCard
    ? Math.max(48, Math.round(innerW * (stoveCount >= 4 ? 0.148 : 0.155)))
    : Math.round(clamp(innerW * (stoveCount >= 4 ? 0.15 : 0.165), 54, 96));

  const stovesAvailW = innerW - trashW - stoveGap * stoveCount;
  const stoveW = Math.floor(stovesAvailW / stoveCount);
  const stoves = [];
  for (let i = 0; i < stoveCount; i++) {
    const sx = box.left + padX + i * (stoveW + stoveGap);
    stoves.push({
      id: `stove_${i}`,
      kind: 'stove',
      targetId: i,
      x: sx,
      y: slotY,
      w: stoveW,
      h: slotH,
      label: `出餐位${i + 1}`,
    });
  }
  const trashX = box.left + padX + stoveCount * (stoveW + stoveGap);
  const trashBtn = {
    id: 'btn_trash',
    kind: 'trash_toggle',
    targetId: 'trash',
    x: trashX,
    y: slotY,
    w: Math.max(trashW, box.left + padX + innerW - trashX),
    h: slotH,
    label: '垃圾桶',
  };

  // 原位轻量倒饮液面交互框（Feed >= 88px 高）
  const pourW = Math.round(clamp(innerW * (isCard ? 0.78 : 0.72), isFeed ? 260 : 210, 410));
  const pourH = isFeed ? Math.max(88, counterH - 4) : Math.max(48, counterH - 4);
  const pourRect = {
    id: 'pour_active',
    kind: 'pour_lock',
    targetId: 'active',
    x: Math.round(box.left + (sw - pourW) * 0.5),
    y: Math.round(counterY + (counterH - pourH) * 0.5),
    w: pourW,
    h: pourH,
    label: '定格倒饮',
  };

  // 6. 厨房按键（Row 1: 3 饮品；Row 2: 3~6 已上架菜品；Row 3: 3 补料站）
  const r1Y = deckY + (isCard ? 2 : 4);
  const r2Y = r1Y + row1H + gapY;
  const r3Y = r2Y + dishBlockH + gapY;

  const drinkBtnW = Math.floor((innerW - gapX * (activeDrinks.length - 1)) / activeDrinks.length);
  const drinkBtns = activeDrinks.map((drink, i) => ({
    id: `btn_${drink.id}`,
    kind: 'drink',
    targetId: drink.id,
    x: box.left + padX + i * (drinkBtnW + gapX),
    y: r1Y,
    w: drinkBtnW,
    h: row1H,
    label: drink.shortName,
  }));

  const dishCols = 3;
  const dishBtnW = Math.floor((innerW - gapX * (dishCols - 1)) / dishCols);
  const dishBtns = activeDishes.map((dish, i) => {
    const col = i % dishCols;
    const row = Math.floor(i / dishCols);
    return {
      id: `btn_${dish.id}`,
      kind: 'dish',
      targetId: dish.id,
      x: box.left + padX + col * (dishBtnW + gapX),
      y: r2Y + row * (row2SubH + gapY),
      w: dishBtnW,
      h: row2SubH,
      label: dish.shortName,
    };
  });

  const refillBtnW = Math.floor((innerW - gapX * (activeMaterials.length - 1)) / activeMaterials.length);
  const refillBtns = activeMaterials.map((mat, i) => ({
    id: `btn_refill_${mat.id}`,
    kind: 'refill',
    targetId: mat.id,
    x: box.left + padX + i * (refillBtnW + gapX),
    y: r3Y,
    w: refillBtnW,
    h: row3H,
    label: mat.refillHint,
  }));

  // 7. Full 模式顶栏高对比暖金「扩店·招人」大按钮 + 「暂停」按钮
  let shopBtn = null;
  let pauseBtn = null;
  if (isFull) {
    const pbW = Math.round(clamp(innerW * 0.135, 50, 74));
    const pbH = Math.max(30, hudH - 10);
    pauseBtn = {
      id: 'btn_pause',
      kind: 'open_pause',
      targetId: 'pause',
      x: hudRect.x + hudRect.w - pbW - 4,
      y: hudRect.y + Math.round((hudH - pbH) * 0.5),
      w: pbW,
      h: pbH,
      label: '暂停',
    };
    const sbW = Math.round(clamp(innerW * 0.23, 88, 136));
    const sbH = Math.max(32, hudH - 8);
    shopBtn = {
      id: 'btn_open_shop',
      kind: 'open_shop',
      targetId: 'expand',
      x: pauseBtn.x - sbW - 5,
      y: hudRect.y + Math.round((hudH - sbH) * 0.5),
      w: sbW,
      h: sbH,
      label: '扩店·招人',
    };
  }

  const modalBtns = [];
  let modalRect = null;
  let modalMeta = null;

  if (isFull && state && (state.phase === 'paused' || state.phase === 'day_summary' || state.phase === 'shop')) {
    if (state.phase === 'paused') {
      const mw = Math.round(clamp(sw * 0.82, 286, 440));
      const mh = Math.round(clamp(sh * 0.44, 306, 420));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const btnPad = 20;
      const btnW = mw - btnPad * 2;
      const topArea = Math.round(clamp(mh * 0.25, 76, 102));
      const btnGap = Math.round(clamp(mh * 0.032, 10, 14));
      const availBtnH = mh - topArea - 18 - btnGap * 3;
      const btnH = Math.max(40, Math.floor(availBtnH / 4));
      const pauseDefs = [
        { id: 'pause_resume', kind: 'pause_resume', targetId: 'resume', label: '继续营业' },
        { id: 'pause_open_shop', kind: 'open_shop', targetId: 'expand', label: '扩店·招人·菜系管理' },
        { id: 'pause_toggle_mute', kind: 'pause_toggle_mute', targetId: 'mute', label: state.muted ? '声音：已静音' : '声音：已开启' },
        { id: 'pause_restart_day', kind: 'pause_restart_day', targetId: 'restart', label: '重开本日' },
      ];
      pauseDefs.forEach((pd, idx) => {
        modalBtns.push({
          ...pd,
          x: modalRect.x + btnPad,
          y: modalRect.y + topArea + idx * (btnH + btnGap),
          w: btnW,
          h: btnH,
        });
      });
      modalMeta = { topArea };
    } else if (state.phase === 'day_summary') {
      const mw = Math.round(clamp(sw * 0.94, 316, 608));
      const mh = Math.round(clamp(sh * 0.74, 420, 860));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const actionW = Math.floor((mw - 42) / 2);
      const actionH = Math.max(44, Math.round(52 * scale));
      const actionY = modalRect.y + mh - actionH - 14;

      const selH = Math.max(30, Math.round(36 * scale));
      const selY = actionY - selH - 10;
      const stepW = Math.max(40, Math.round(52 * scale));
      modalMeta = { selRect: { x: modalRect.x + 16, y: selY, w: mw - 32, h: selH } };

      if ((state.unlockedDay || 1) > 1) {
        modalBtns.push({
          id: 'modal_prev_day',
          kind: 'summary_day_step',
          targetId: -1,
          x: modalRect.x + 16,
          y: selY,
          w: stepW,
          h: selH,
          label: '上关',
        });
        modalBtns.push({
          id: 'modal_next_day_sel',
          kind: 'summary_day_step',
          targetId: 1,
          x: modalRect.x + mw - 16 - stepW,
          y: selY,
          w: stepW,
          h: selH,
          label: '下关',
        });
      }

      const targetDay = clamp(state.summaryTargetDay || state.day + 1, 1, Math.max(1, state.unlockedDay || 1));
      const targetCfg = getDayConfig(targetDay);
      modalBtns.push({
        id: 'modal_open_shop',
        kind: 'open_shop',
        targetId: 'expand',
        x: modalRect.x + 16,
        y: actionY,
        w: actionW,
        h: actionH,
        label: '扩店·招人·菜系',
      });
      modalBtns.push({
        id: 'modal_next_day',
        kind: 'next_day',
        targetId: targetDay,
        x: modalRect.x + 26 + actionW,
        y: actionY,
        w: actionW,
        h: actionH,
        label: targetCfg.isEndless
          ? `挑战无尽第${targetDay}天`
          : targetDay === state.day
          ? `重玩第${targetDay}天`
          : `开始第${targetDay}天`,
      });
    } else if (state.phase === 'shop') {
      const mw = Math.round(clamp(sw * 0.94, 316, 616));
      const mh = Math.round(clamp(sh * 0.87, 476, 880));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const mPad = 12;
      const headerH = Math.round(clamp(mh * 0.08, 34, 50));
      const tabH = Math.round(clamp(mh * 0.068, 30, 42));
      const tabY = modalRect.y + headerH + 4;
      const tabGap = 4;
      const tabDefs = [
        { id: 'expand', label: '扩店' },
        { id: 'staff', label: '招人' },
        { id: 'dishes', label: '菜系' },
        { id: 'days', label: '选关' },
        { id: 'dex', label: '图鉴' },
      ];
      const tabW = Math.floor((mw - mPad * 2 - tabGap * (tabDefs.length - 1)) / tabDefs.length);
      tabDefs.forEach((td, idx) => {
        modalBtns.push({
          id: `tab_${td.id}`,
          kind: 'shop_tab',
          targetId: td.id,
          x: modalRect.x + mPad + idx * (tabW + tabGap),
          y: tabY,
          w: tabW,
          h: tabH,
          label: td.label,
        });
      });

      const footerH = Math.round(clamp(mh * 0.085, 38, 52));
      const footerY = modalRect.y + mh - footerH - 10;
      const contentY = tabY + tabH + 8;
      const contentH = Math.max(200, footerY - contentY - 8);
      const contentW = mw - mPad * 2;
      const activeTab = state.shopTab || 'expand';

      modalMeta = {
        headerH,
        tabY,
        tabH,
        contentX: modalRect.x + mPad,
        contentY,
        contentW,
        contentH,
        footerY,
        footerH,
        activeTab,
      };

      if (activeTab === 'expand') {
        const expH = Math.round(clamp(contentH * 0.23, 66, 114));
        const expRect = { x: modalRect.x + mPad, y: contentY, w: contentW, h: expH };
        const expBtnW = Math.round(clamp(contentW * 0.29, 86, 140));
        const expBtnH = Math.max(36, expH - 18);
        modalMeta.expandRect = expRect;
        modalBtns.push({
          id: 'btn_expand_shop',
          kind: 'expand_shop',
          targetId: 'shop_tier',
          x: expRect.x + expRect.w - expBtnW - 8,
          y: expRect.y + Math.round((expH - expBtnH) * 0.5),
          w: expBtnW,
          h: expBtnH,
          label: '店铺扩建',
          rowRect: expRect,
        });

        const gridY = expRect.y + expH + 8;
        const gridH = Math.max(120, contentY + contentH - gridY);
        const cGap = 6;
        const rGap = 6;
        const cardW = Math.floor((contentW - cGap) / 2);
        const cardH = Math.floor((gridH - rGap * 2) / 3);
        const buyH = Math.round(clamp(cardH * 0.34, 24, 34));
        UPGRADES.forEach((upg, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const cx = modalRect.x + mPad + col * (cardW + cGap);
          const cy = gridY + row * (cardH + rGap);
          const btnW = Math.round(clamp(cardW * 0.45, 64, 108));
          modalBtns.push({
            id: `buy_${upg.id}`,
            kind: 'buy_upgrade',
            targetId: upg.id,
            x: cx + cardW - btnW - 6,
            y: cy + cardH - buyH - 6,
            w: btnW,
            h: buyH,
            label: `购买${upg.name}`,
            rowRect: { x: cx, y: cy, w: cardW, h: cardH },
          });
        });
      } else if (activeTab === 'staff') {
        const adTitleH = Math.round(clamp(contentH * 0.055, 18, 26));
        const adH = Math.round(clamp(contentH * 0.135, 48, 70));
        const adY = contentY + adTitleH;
        const adGap = 5;
        const adW = Math.floor((contentW - adGap * 2) / 3);
        AD_CAMPAIGNS.forEach((ad, idx) => {
          modalBtns.push({
            id: `buy_${ad.id}`,
            kind: 'buy_ad',
            targetId: ad.id,
            x: modalRect.x + mPad + idx * (adW + adGap),
            y: adY,
            w: adW,
            h: adH,
            label: ad.name,
          });
        });

        const candLabelY = adY + adH + 6;
        const candTitleH = Math.round(clamp(contentH * 0.05, 16, 22));
        const candY = candLabelY + candTitleH;
        const candH = Math.round(clamp(contentH * 0.31, 106, 176));
        const cands = state.staffCandidates || [];
        const candCols = Math.max(2, Math.min(3, cands.length || 2));
        const candGap = 5;
        const candW = Math.floor((contentW - candGap * (candCols - 1)) / candCols);
        const hireBtnH = Math.round(clamp(candH * 0.24, 24, 34));
        const candCards = [];
        for (let idx = 0; idx < Math.min(3, cands.length); idx++) {
          const sid = cands[idx];
          const cx = modalRect.x + mPad + idx * (candW + candGap);
          const cardRect = { x: cx, y: candY, w: candW, h: candH };
          candCards.push({ id: sid, rect: cardRect });
          modalBtns.push({
            id: `hire_${sid}`,
            kind: 'hire_staff',
            targetId: sid,
            x: cx + 6,
            y: candY + candH - hireBtnH - 6,
            w: candW - 12,
            h: hireBtnH,
            label: '雇佣',
            rowRect: cardRect,
          });
        }

        const hiredLabelY = candY + candH + 6;
        const hiredTitleH = Math.round(clamp(contentH * 0.055, 18, 24));
        const hiredY = hiredLabelY + hiredTitleH;
        const hiredAvailH = Math.max(84, contentY + contentH - hiredY);
        const hiredList = state.hiredStaff || [];
        const pageSize = hiredAvailH >= 230 ? 3 : 2;
        const totalPages = Math.max(1, Math.ceil(hiredList.length / pageSize));
        const curPage = clamp(state.staffPage || 0, 0, totalPages - 1);
        const pagerH = totalPages > 1 ? 26 : 0;
        const listH = hiredAvailH - pagerH;
        const rowGap = 5;
        const rowH = Math.floor((listH - rowGap * (pageSize - 1)) / pageSize);
        const visibleHired = hiredList.slice(curPage * pageSize, curPage * pageSize + pageSize);

        const hiredRows = [];
        const staffTierCfg = SHOP_TIERS[clamp(state.shopTier || 0, 0, SHOP_TIERS.length - 1)];
        const staffAssignedCount = hiredList.filter((h) => h.assigned).length;
        const staffSlotsFull = staffAssignedCount >= staffTierCfg.staffSlots;
        visibleHired.forEach((entry, idx) => {
          const ry = hiredY + idx * (rowH + rowGap);
          const rr = { x: modalRect.x + mPad, y: ry, w: contentW, h: rowH };
          hiredRows.push({ entry, rect: rr });

          const trainW = Math.round(clamp(contentW * 0.23, 66, 108));
          const toggleW = Math.round(clamp(contentW * 0.21, 62, 94));
          const btnH = Math.max(26, Math.min(38, rowH - 14));
          const btnY = ry + Math.round((rowH - btnH) * 0.5);

          // 明确动作按钮：在岗 -> 「调休」，休息且有空位 -> 「立即上岗」，休息且满编 -> 「替换上岗」
          modalBtns.push({
            id: `toggle_${entry.id}`,
            kind: 'toggle_staff',
            targetId: entry.id,
            x: rr.x + rr.w - trainW - toggleW - 12,
            y: btnY,
            w: toggleW,
            h: btnH,
            label: entry.assigned ? '调休' : staffSlotsFull ? '替换上岗' : '立即上岗',
            rowRect: rr,
          });
          modalBtns.push({
            id: `train_${entry.id}`,
            kind: 'train_staff',
            targetId: entry.id,
            x: rr.x + rr.w - trainW - 6,
            y: btnY,
            w: trainW,
            h: btnH,
            label: '培训',
            rowRect: rr,
          });
        });

        if (totalPages > 1) {
          const py = hiredY + listH + 2;
          const pw = 64;
          if (curPage > 0) {
            modalBtns.push({
              id: 'staff_page_prev',
              kind: 'staff_page',
              targetId: -1,
              x: modalRect.x + mPad,
              y: py,
              w: pw,
              h: 24,
              label: '上页',
            });
          }
          if (curPage < totalPages - 1) {
            modalBtns.push({
              id: 'staff_page_next',
              kind: 'staff_page',
              targetId: 1,
              x: modalRect.x + mPad + contentW - pw,
              y: py,
              w: pw,
              h: 24,
              label: '下页',
            });
          }
        }

        modalMeta.staff = {
          adTitleY: contentY + adTitleH * 0.5,
          candTitleY: candLabelY + candTitleH * 0.5,
          candAreaRect: { x: modalRect.x + mPad, y: candY, w: contentW, h: candH },
          candCards,
          hiredTitleY: hiredLabelY + hiredTitleH * 0.5,
          hiredAreaRect: { x: modalRect.x + mPad, y: hiredY, w: contentW, h: listH },
          hiredRows,
          curPage,
          totalPages,
          pagerY: hiredY + listH + 13,
        };
      } else if (activeTab === 'dishes') {
        // 顶部状态条 + 4 菜系筛选条（烧烤/主食/粉面/海鲜）+ 当前菜系 3 道菜宽敞纵向大卡
        const infoH = Math.round(clamp(contentH * 0.068, 22, 30));
        const filterH = Math.round(clamp(contentH * 0.095, 30, 40));
        const filterY = contentY + infoH + 4;
        const fGap = 5;
        const fW = Math.floor((contentW - fGap * (CUISINES.length - 1)) / CUISINES.length);
        const selectedCuisine = CUISINE_MAP[state.dishCuisineFilter] ? state.dishCuisineFilter : 'bbq';

        CUISINES.forEach((c, idx) => {
          modalBtns.push({
            id: `filter_${c.id}`,
            kind: 'cuisine_filter',
            targetId: c.id,
            x: modalRect.x + mPad + idx * (fW + fGap),
            y: filterY,
            w: fW,
            h: filterH,
            label: c.name,
          });
        });

        const listY = filterY + filterH + 8;
        const listH = Math.max(150, contentY + contentH - listY);
        const rGap = 8;
        const cuisineDishes = DISHES.filter((d) => d.cuisine === selectedCuisine);
        const cardH = Math.floor((listH - rGap * Math.max(0, cuisineDishes.length - 1)) / Math.max(1, cuisineDishes.length));
        const unlockedSet = new Set(state.unlockedDishes || DEFAULT_UNLOCKED_DISHES);
        const activeMenuSet = new Set(state.activeMenuDishes || DEFAULT_UNLOCKED_DISHES);
        const dishRowsMeta = [];

        cuisineDishes.forEach((dish, idx) => {
          const cy = listY + idx * (cardH + rGap);
          const rr = { x: modalRect.x + mPad, y: cy, w: contentW, h: cardH };
          const isUnlocked = unlockedSet.has(dish.id);
          const isListed = activeMenuSet.has(dish.id);
          dishRowsMeta.push({ dish, rect: rr, isUnlocked, isListed });

          const btnH = Math.max(28, Math.min(42, Math.round(cardH * 0.44)));
          const btnY = cy + Math.round((cardH - btnH) * 0.5);

          if (!isUnlocked) {
            const unlockW = Math.round(clamp(contentW * 0.29, 86, 138));
            modalBtns.push({
              id: `unlock_${dish.id}`,
              kind: 'unlock_dish',
              targetId: dish.id,
              x: rr.x + rr.w - unlockW - 8,
              y: btnY,
              w: unlockW,
              h: btnH,
              label: '解锁',
              rowRect: rr,
            });
          } else {
            const upgW = Math.round(clamp(contentW * 0.25, 76, 118));
            const menuW = Math.round(clamp(contentW * 0.165, 50, 78));
            modalBtns.push({
              id: `menu_${dish.id}`,
              kind: 'toggle_menu_dish',
              targetId: dish.id,
              x: rr.x + rr.w - upgW - menuW - 14,
              y: btnY,
              w: menuW,
              h: btnH,
              label: isListed ? '下架' : '上架',
              rowRect: rr,
            });
            modalBtns.push({
              id: `upgrade_${dish.id}`,
              kind: 'upgrade_dish',
              targetId: dish.id,
              x: rr.x + rr.w - upgW - 8,
              y: btnY,
              w: upgW,
              h: btnH,
              label: '强化',
              rowRect: rr,
            });
          }
        });

        modalMeta.dishes = {
          infoRect: { x: modalRect.x + mPad, y: contentY, w: contentW, h: infoH },
          selectedCuisine,
          rows: dishRowsMeta,
        };
      } else if (activeTab === 'days') {
        const endlessH = Math.round(clamp(contentH * 0.16, 52, 78));
        const gridH = Math.max(160, contentH - endlessH - 8);
        const cGap = 5;
        const rGap = 5;
        const cols = 3;
        const rows = 4;
        const cellW = Math.floor((contentW - cGap * (cols - 1)) / cols);
        const cellH = Math.floor((gridH - rGap * (rows - 1)) / rows);

        DAYS.forEach((dCfg, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          modalBtns.push({
            id: `select_day_${dCfg.day}`,
            kind: 'select_day',
            targetId: dCfg.day,
            x: modalRect.x + mPad + col * (cellW + cGap),
            y: contentY + row * (cellH + rGap),
            w: cellW,
            h: cellH,
            label: dCfg.name,
            dayCfg: dCfg,
          });
        });

        const endlessY = contentY + gridH + 8;
        const endlessDay = Math.max(DAYS.length + 1, state.unlockedDay || 1);
        modalMeta.endlessRect = { x: modalRect.x + mPad, y: endlessY, w: contentW, h: endlessH };
        modalBtns.push({
          id: 'select_day_endless',
          kind: 'select_day',
          targetId: endlessDay,
          x: modalRect.x + mPad,
          y: endlessY,
          w: contentW,
          h: endlessH,
          label: '无尽夜宵',
          isEndlessBtn: true,
        });
      } else if (activeTab === 'dex') {
        // 第 5 标签「图鉴」：上半区 30 食客 6×5 网格 + 3 档里程碑领奖；下半区 10 经营成就 + 一键领奖 + 翻页
        const dexHeadH = Math.round(clamp(contentH * 0.072, 24, 34));
        const dexGridH = Math.round(clamp(contentH * 0.37, 118, 220));
        const dexGridY = contentY + dexHeadH + 4;

        // 顶部 3 档图鉴里程碑领奖按钮（右对齐）
        const mGap = 4;
        const mBtnW = Math.round(clamp(contentW * 0.195, 58, 96));
        const mStartX = modalRect.x + mPad + contentW - (mBtnW * 3 + mGap * 2);
        DEX_MILESTONES.forEach((m, idx) => {
          modalBtns.push({
            id: `claim_${m.id}`,
            kind: 'claim_dex_milestone',
            targetId: m.id,
            x: mStartX + idx * (mBtnW + mGap),
            y: contentY,
            w: mBtnW,
            h: dexHeadH,
            label: `${m.label}¥${m.reward}`,
            milestone: m,
          });
        });

        const achHeadY = dexGridY + dexGridH + 8;
        const achHeadH = Math.round(clamp(contentH * 0.068, 22, 30));
        const claimableTotal = getClaimableRewardCount(state);
        if (claimableTotal > 0) {
          const allW = Math.round(clamp(contentW * 0.25, 76, 112));
          modalBtns.push({
            id: 'btn_claim_all_rewards',
            kind: 'claim_all_rewards',
            targetId: 'all',
            x: modalRect.x + mPad + contentW - allW,
            y: achHeadY,
            w: allW,
            h: achHeadH,
            label: '一键领奖',
          });
        }

        const achListY = achHeadY + achHeadH + 5;
        const achAvailH = Math.max(96, contentY + contentH - achListY);
        const sortedAchs = getSortedAchievements(state);
        const pageSize = achAvailH >= 205 ? 4 : 3;
        const totalPages = Math.max(1, Math.ceil(sortedAchs.length / pageSize));
        const curPage = clamp(state.achPage || 0, 0, totalPages - 1);
        const pagerH = totalPages > 1 ? 24 : 0;
        const listH = achAvailH - pagerH - (pagerH > 0 ? 4 : 0);
        const rGap = 5;
        const rowH = Math.floor((listH - rGap * (pageSize - 1)) / pageSize);
        const visibleAchs = sortedAchs.slice(curPage * pageSize, curPage * pageSize + pageSize);
        const achRows = [];

        visibleAchs.forEach((ach, idx) => {
          const ry = achListY + idx * (rowH + rGap);
          const rr = { x: modalRect.x + mPad, y: ry, w: contentW, h: rowH };
          achRows.push({ ach, rect: rr });
          const actW = Math.round(clamp(contentW * 0.24, 68, 108));
          const actH = Math.max(24, Math.min(34, rowH - 10));
          modalBtns.push({
            id: `claim_${ach.id}`,
            kind: 'claim_achievement',
            targetId: ach.id,
            x: rr.x + rr.w - actW - 6,
            y: ry + Math.round((rowH - actH) * 0.5),
            w: actW,
            h: actH,
            label: `领¥${ach.reward}`,
            rowRect: rr,
            ach,
          });
        });

        if (totalPages > 1) {
          const py = achListY + listH + 4;
          const pw = 62;
          if (curPage > 0) {
            modalBtns.push({
              id: 'ach_page_prev',
              kind: 'ach_page',
              targetId: -1,
              x: modalRect.x + mPad,
              y: py,
              w: pw,
              h: 22,
              label: '上页',
            });
          }
          if (curPage < totalPages - 1) {
            modalBtns.push({
              id: 'ach_page_next',
              kind: 'ach_page',
              targetId: 1,
              x: modalRect.x + mPad + contentW - pw,
              y: py,
              w: pw,
              h: 22,
              label: '下页',
            });
          }
        }

        modalMeta.dex = {
          dexTitleY: contentY + dexHeadH * 0.5,
          dexGridRect: { x: modalRect.x + mPad, y: dexGridY, w: contentW, h: dexGridH },
          achTitleY: achHeadY + achHeadH * 0.5,
          achRows,
          curPage,
          totalPages,
          pagerY: achListY + listH + 15,
        };
      }

      modalBtns.push({
        id: 'modal_close_shop',
        kind: 'close_shop',
        targetId: 'resume',
        x: modalRect.x + 22,
        y: footerY,
        w: mw - 44,
        h: footerH,
        label: state.shopReturnPhase === 'day_summary' ? '返回账本' : '继续营业',
      });
    }
  }

  // 汇总当前有效交互热区（弹层开启时屏蔽底层交互；Feed 底部指引条绝不加入 hitboxes！）
  const hitboxes = [];
  if (modalBtns.length > 0) {
    modalBtns.forEach((b) => hitboxes.push(b));
  } else {
    if (state && state.pouring && state.pouring.active) {
      hitboxes.push(pourRect);
    }
    if (shopBtn) hitboxes.push(shopBtn);
    if (pauseBtn) hitboxes.push(pauseBtn);
    hitboxes.push(trashBtn);
    seats.forEach((s) => hitboxes.push(s));
    stoves.forEach((s) => hitboxes.push(s));
    drinkBtns.forEach((b) => hitboxes.push(b));
    dishBtns.forEach((b) => hitboxes.push(b));
    refillBtns.forEach((b) => hitboxes.push(b));
  }

  return {
    mode,
    width,
    height,
    box,
    sw,
    sh,
    scale,
    isCard,
    isFeed,
    isFull,
    dishRows,
    hudRect,
    subHudRect,
    feedGuideRect,
    diningY,
    diningH,
    queueRect,
    counterY,
    counterH,
    deckY,
    deckH,
    seats,
    stoves,
    trashBtn,
    pourRect,
    drinkBtns,
    dishBtns,
    refillBtns,
    shopBtn,
    pauseBtn,
    modalRect,
    modalBtns,
    modalMeta,
    hitboxes,
  };
}

// 醒目红色脉冲角标绘制工具（纯 fillRect，0 渐变）
function drawRedPulseBadge(ctx, text, rightX, topY, scale, timeSec, fontFamily) {
  const pulse = 0.5 + 0.5 * Math.sin((timeSec || 0) * 7.5);
  const fs = Math.round(clamp(10 * scale, 8.5, 11.5));
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    units += text.charCodeAt(i) > 127 ? 1.0 : 0.6;
  }
  const bw = Math.max(28, Math.round(units * fs + 8));
  const bh = Math.round(fs + 6);
  const bx = Math.round(rightX - bw + 3);
  const by = Math.round(topY - Math.round(bh * 0.45) - (pulse > 0.5 ? 1 : 0));
  drawPixelPanel(ctx, bx, by, bw, bh, {
    bg: pulse > 0.5 ? '#ff384c' : '#d92136',
    border: pulse > 0.5 ? '#fff2a6' : '#ffffff',
    borderSize: 1,
    dropShadow: false,
  });
  drawCrispText(ctx, text, bx + bw * 0.5, by + bh * 0.5 + 0.5, {
    size: fs,
    color: '#ffffff',
    stroke: PALETTE.outline,
    fontFamily,
  });
}

// 绘制背景图（精准分区映射 tavern-bg.png + 扩店 Lv.3 金檐装饰 + 满堂红狂热炽烈金红脉冲边！）
function drawBackground(ctx, state, layout, assets) {
  const { width, height, counterY, deckY } = layout;
  const bg = assets && assets.bg;
  const bgReady = Boolean(bg && (bg.width > 0 || bg.naturalWidth > 0) && bg.complete !== false);

  if (bgReady) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const iw = bg.naturalWidth || bg.width;
    const ih = bg.naturalHeight || bg.height;
    const srcCounterTop = Math.round(ih * 0.51);
    const srcCounterBot = Math.round(ih * 0.61);

    const topDstH = Math.max(1, Math.round(counterY));
    ctx.drawImage(bg, 0, 0, iw, srcCounterTop, 0, 0, width, topDstH);

    const midDstH = Math.max(1, Math.round(deckY - counterY));
    ctx.drawImage(bg, 0, srcCounterTop, iw, srcCounterBot - srcCounterTop, 0, topDstH, width, midDstH);

    const botDstH = Math.max(1, height - topDstH - midDstH);
    ctx.drawImage(bg, 0, srcCounterBot, iw, ih - srcCounterBot, 0, topDstH + midDstH, width, botDstH);

    const deckStart = deckY - 6;
    const deckH = Math.max(1, height - deckStart);
    const dStep = Math.ceil(deckH / 3);
    ctx.fillStyle = 'rgba(18, 10, 16, 0.24)';
    ctx.fillRect(0, deckStart, width, dStep);
    ctx.fillStyle = 'rgba(16, 9, 14, 0.40)';
    ctx.fillRect(0, deckStart + dStep, width, dStep);
    ctx.fillStyle = 'rgba(14, 8, 13, 0.58)';
    ctx.fillRect(0, deckStart + dStep * 2, width, Math.max(0, height - (deckStart + dStep * 2)));

    const topEnd = (layout.subHudRect ? layout.subHudRect.y + layout.subHudRect.h : layout.hudRect.y + layout.hudRect.h) + 8;
    const tStep = Math.ceil(topEnd / 2);
    ctx.fillStyle = 'rgba(14, 10, 20, 0.52)';
    ctx.fillRect(0, 0, width, tStep);
    ctx.fillStyle = 'rgba(14, 10, 20, 0.24)';
    ctx.fillRect(0, tStep, width, Math.max(0, topEnd - tStep));

    if ((state.shopTier || 0) >= 3) {
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(0, topEnd - 2, width, 3);
      ctx.fillStyle = 'rgba(255, 214, 89, 0.16)';
      ctx.fillRect(0, topEnd + 1, width, 8);
    }
    ctx.restore();
    return true;
  }

  drawFallbackTavernBg(ctx, width, height, state.timeSec, layout);
  return false;
}

// 绘制摇曳的暖琥珀灯笼像素分层光晕（狂热时刻闪炽烈金红光！）
function drawLanternLighting(ctx, state, layout, assets, bgReady) {
  const { width, counterY, isCard, scale } = layout;
  const tier = state.shopTier || 0;
  const isFever = Boolean(state.feverActive);
  const xs = bgReady ? [0.12, 0.34, 0.66, 0.88] : (isCard ? [0.24, 0.76] : [0.22, 0.5, 0.78]);
  const ly = bgReady ? Math.round(counterY * 0.16) : layout.diningY + (isCard ? 2 : 4);
  const size = isCard ? 20 : Math.round(28 * scale);
  const boost = isFever ? 1.35 : tier >= 3 ? 1.25 : tier >= 1 ? 1.12 : 1.0;

  for (let i = 0; i < xs.length; i++) {
    const sway = bgReady ? 0 : Math.sin(state.timeSec * 1.6 + i * 2.1) * (isCard ? 2 : 4);
    const lx = Math.round(width * xs[i] + sway);
    const cy = Math.round(ly + size * 0.35);
    const pulse = (0.86 + 0.14 * Math.sin(state.timeSec * (isFever ? 8.5 : 3.0) + i * 1.5)) * boost;
    const rOuter = Math.round(size * (isCard ? 1.5 : 2.0) * pulse);
    const rMid = Math.round(rOuter * 0.65);
    const rCore = Math.round(rOuter * 0.36);

    ctx.save();
    ctx.fillStyle = isFever ? 'rgba(255, 78, 52, 0.16)' : tier >= 3 ? 'rgba(255, 200, 72, 0.14)' : 'rgba(255, 138, 48, 0.10)';
    ctx.fillRect(lx - rOuter, cy - Math.round(rOuter * 0.75), rOuter * 2, Math.round(rOuter * 1.5));
    ctx.fillStyle = isFever ? 'rgba(255, 198, 66, 0.22)' : tier >= 1 ? 'rgba(255, 198, 86, 0.16)' : 'rgba(255, 186, 78, 0.14)';
    ctx.fillRect(lx - rMid, cy - Math.round(rMid * 0.78), rMid * 2, Math.round(rMid * 1.56));
    ctx.fillStyle = 'rgba(255, 230, 145, 0.20)';
    ctx.fillRect(lx - rCore, cy - Math.round(rCore * 0.8), rCore * 2, Math.round(rCore * 1.6));
    ctx.restore();

    if (!bgReady || tier >= 3) {
      drawSprite(ctx, 'prop_lantern', lx - size * 0.5, ly, size, size, assets);
    }
  }
}

// 顶部像素 HUD + 暖金发光「扩店·招人」大按钮(红点脉冲角标) + 「暂停」按钮 + Full 主题/狂热/支线副条
function drawHud(ctx, state, layout, assets, fontFamily) {
  const { hudRect, subHudRect, isCard, isFull, scale, shopBtn, pauseBtn } = layout;
  const wave = WAVE_PHASES[state.waveIndex] || WAVE_PHASES[0];
  const isFever = Boolean(state.feverActive);

  drawPixelPanel(ctx, hudRect.x, hudRect.y, hudRect.w, hudRect.h, {
    bg: isFever ? 'rgba(68, 20, 22, 0.92)' : 'rgba(24, 14, 22, 0.90)',
    border: isFever ? '#ffdf6b' : (state.shopTier || 0) >= 3 ? PALETTE.gold : PALETTE.woodLight,
    highlight: isFever ? '#ff9966' : (state.shopTier || 0) >= 3 ? '#ffe899' : '#b87646',
    borderSize: 2,
  });

  const midY = hudRect.y + hudRect.h * 0.5;
  const iconSz = isCard ? 16 : Math.round(21 * scale);
  let curX = hudRect.x + (isCard ? 5 : 8);

  drawSprite(ctx, 'fx_coin', curX, midY - iconSz * 0.5, iconSz, iconSz, assets);
  curX += iconSz + (isCard ? 2 : 3);
  const coinText = `¥${state.coins}`;
  const coinSize = isCard ? 12 : Math.round(clamp(16 * scale, 12, 18));
  drawCrispText(ctx, coinText, curX, midY + 1, {
    size: coinSize,
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const coinEndX = curX + Math.round(coinText.length * coinSize * 0.64) + 6;

  if (isFull && shopBtn && pauseBtn) {
    const dayCfg = getDayConfig(state.day);
    const remSec = Math.max(0, Math.ceil(dayCfg.durationSec - state.dayElapsedSec));
    const mm = Math.floor(remSec / 60);
    const ss = remSec % 60;
    const timeStr = `${mm}:${ss < 10 ? '0' : ''}${ss}`;
    const timeText = `${dayCfg.name} ${timeStr}`;
    const timeSize = Math.round(clamp(12 * scale, 10, 14));
    const timeRightX = shopBtn.x - 8;
    const timeApproxW = Math.round(timeText.length * timeSize * 0.62);

    // 空间够宽才在主 HUD 显示波次徽章（避免窄屏撞金币！）
    const availMidW = timeRightX - timeApproxW - coinEndX - 8;
    if (availMidW >= 54) {
      const waveW = Math.min(availMidW, Math.round(74 * scale));
      const waveH = Math.round(clamp(22 * scale, 18, 26));
      const waveX = Math.round(coinEndX + (availMidW - waveW) * 0.45);
      const wavePulse = wave.id === 'midnight_peak' ? 0.5 + 0.5 * Math.sin(state.timeSec * 6) : 0;
      drawPixelPanel(ctx, waveX, midY - waveH * 0.5, waveW, waveH, {
        bg: wave.badgeBg,
        border: wavePulse > 0.5 ? '#ffdf6b' : wave.badgeColor,
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, wave.name, waveX + waveW * 0.5, midY + 0.5, {
        size: Math.round(clamp(11 * scale, 9, 12.5)),
        color: wave.badgeColor,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }

    drawCrispText(ctx, timeText, timeRightX, midY + 1, {
      size: timeSize,
      align: 'right',
      color: remSec <= 15 ? PALETTE.coral : PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });

    // 超醒目暖金发光大按钮「扩店·招人」+ 红色脉冲动态角标（可扩店/可招人/可新菜/领奖!）
    const badge = getGrowthBadgeInfo(state);
    const glow = badge.show && Math.sin(state.timeSec * 5.5) > 0;
    drawPixelPanel(ctx, shopBtn.x, shopBtn.y, shopBtn.w, shopBtn.h, {
      bg: badge.show ? (glow ? '#d97b18' : '#b85f12') : '#8f4a14',
      border: glow ? '#fff6a8' : PALETTE.gold,
      highlight: '#ffe899',
      borderSize: 2,
      dropShadow: false,
    });
    const sbFont = Math.round(clamp(Math.min(13.5 * scale, shopBtn.w / 5.4), 10, 14.5));
    drawCrispText(ctx, '扩店·招人', shopBtn.x + shopBtn.w * 0.5, shopBtn.y + shopBtn.h * 0.5 + 1, {
      size: sbFont,
      color: '#fffbe0',
      stroke: PALETTE.outline,
      fontFamily,
    });
    if (badge.show && badge.tag) {
      drawRedPulseBadge(ctx, badge.tag, shopBtn.x + shopBtn.w, shopBtn.y, scale, state.timeSec, fontFamily);
    }

    // 顶栏右侧清晰「暂停」按钮（配 fx_pause 图标）
    drawPixelPanel(ctx, pauseBtn.x, pauseBtn.y, pauseBtn.w, pauseBtn.h, {
      bg: '#34243b',
      border: '#a88fc4',
      highlight: '#d6c4eb',
      borderSize: 2,
      dropShadow: false,
    });
    const pIconSz = Math.min(Math.round(pauseBtn.h * 0.56), Math.round(18 * scale));
    const pTextSz = Math.round(clamp(Math.min(12 * scale, (pauseBtn.w - pIconSz - 8) / 2.2), 9, 12.5));
    drawSprite(ctx, 'fx_pause', pauseBtn.x + 5, pauseBtn.y + (pauseBtn.h - pIconSz) * 0.5, pIconSz, pIconSz, assets);
    drawCrispText(ctx, '暂停', pauseBtn.x + pIconSz + (pauseBtn.w - pIconSz + 2) * 0.5, pauseBtn.y + pauseBtn.h * 0.5 + 0.5, {
      size: pTextSz,
      color: PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
  } else {
    // Feed / Card 简洁顶栏：[金币] [波次] [狂热 X/15 · 满堂红 Xs! · 冷却 Xs 能量条] [排队/客流]
    const waveFont = isCard ? 8.5 : Math.round(11.5 * scale);
    const waveW = isCard ? 46 : Math.round(74 * scale);
    const waveH = isCard ? 17 : Math.round(23 * scale);
    const waveX = Math.max(coinEndX + 2, Math.round(hudRect.x + hudRect.w * (isCard ? 0.21 : 0.24)));
    const wavePulse = wave.id === 'midnight_peak' ? 0.5 + 0.5 * Math.sin(state.timeSec * 6) : 0;
    drawPixelPanel(ctx, waveX, midY - waveH * 0.5, waveW, waveH, {
      bg: wave.badgeBg,
      border: wavePulse > 0.5 ? '#ffdf6b' : wave.badgeColor,
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, wave.name, waveX + waveW * 0.5, midY + 0.5, {
      size: waveFont,
      color: wave.badgeColor,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const qCount = state.queue.length;
    const qStr = qCount > 0 ? `排队 ${qCount}` : '客流中';
    const qFont = isCard ? 8.5 : Math.round(11.5 * scale);
    const qRight = hudRect.x + hudRect.w - (isCard ? 5 : 9);
    const qApproxW = Math.round(qStr.length * qFont * 0.92) + 4;
    drawCrispText(ctx, qStr, qRight, midY + 1, {
      size: qFont,
      align: 'right',
      color: qCount > 0 ? PALETTE.amber : PALETTE.mint,
      stroke: PALETTE.outline,
      fontFamily,
    });

    // 居中狂热能量状态胶囊（零每帧渐变，三态清晰：狂热 X/15 / 满堂红 Xs! / 冷却 Xs）
    const feverMax = FEVER_CONFIG.triggerEnergy || FEVER_CONFIG.triggerCombo || 15;
    const isCooldown = !isFever && (state.feverCooldownMs || 0) > 0;
    const feverLeft = waveX + waveW + (isCard ? 4 : 7);
    const feverRight = qRight - qApproxW - (isCard ? 4 : 7);
    const feverAvailW = Math.max(66, feverRight - feverLeft);
    const fPillW = Math.min(feverAvailW, isCard ? 116 : Math.round(168 * scale));
    const fPillH = isCard ? 20 : Math.round(clamp(hudRect.h - 10, 26, 36));
    const fPillX = Math.round(feverLeft + (feverAvailW - fPillW) * 0.5);
    const fPillY = Math.round(midY - fPillH * 0.5);
    const fPulse = isFever && Math.sin(state.timeSec * 12) > 0;
    const charge = clamp(state.feverCharge || 0, 0, feverMax);

    drawPixelPanel(ctx, fPillX, fPillY, fPillW, fPillH, {
      bg: isFever ? (fPulse ? '#9e211b' : '#7a1919') : isCooldown ? '#26212a' : '#291722',
      border: isFever ? '#ffdf6b' : isCooldown ? '#8c765a' : charge >= 12 ? PALETTE.gold : '#784852',
      highlight: isFever ? '#fff3a8' : null,
      borderSize: isFever ? 2 : 1,
      dropShadow: false,
    });
    const fIc = Math.min(fPillH - 4, isCard ? 13 : 18);
    drawSprite(ctx, 'fx_fever', fPillX + 3, fPillY + (fPillH - fIc) * 0.5, fIc, fIc, assets);
    const fInnerX = fPillX + fIc + 5;
    const fInnerW = Math.max(36, fPillW - fIc - 9);
    const fBarH = isCard ? 3 : 4;
    const fBarY = fPillY + fPillH - fBarH - 2;
    const fTextY = fPillY + Math.round((fBarY - fPillY) * 0.54);
    const fTextFs = Math.min(isCard ? 8.5 : Math.round(11 * scale), Math.max(8, Math.floor(fInnerW / 6.8)));

    let fLabel;
    let fColor;
    let fRatio;
    let fBarCol;
    if (isFever) {
      fLabel = `满堂红 ${Math.ceil(Math.max(0, state.feverRemainMs) / 1000)}s!`;
      fColor = '#fff6b8';
      fRatio = clamp((state.feverRemainMs || 0) / Math.max(1, FEVER_CONFIG.durationMs), 0, 1);
      fBarCol = PALETTE.gold;
    } else if (isCooldown) {
      fLabel = `冷却 ${Math.ceil(Math.max(0, state.feverCooldownMs) / 1000)}s`;
      fColor = '#d9c19c';
      fRatio = clamp((state.feverCooldownMs || 0) / Math.max(1, FEVER_CONFIG.cooldownMs || 12000), 0, 1);
      fBarCol = '#9e8564';
    } else {
      fLabel = `狂热 ${charge}/${feverMax}`;
      fColor = charge >= 12 ? PALETTE.gold : charge > 0 ? '#ffe0a8' : PALETTE.cream;
      fRatio = charge / feverMax;
      fBarCol = charge >= 12 ? PALETTE.gold : PALETTE.emberOrange;
    }

    drawCrispText(ctx, fLabel, fInnerX + fInnerW * 0.5, fTextY, {
      size: fTextFs,
      color: fColor,
      stroke: PALETTE.outline,
      fontFamily,
    });
    ctx.fillStyle = '#150d14';
    ctx.fillRect(fInnerX, fBarY, fInnerW, fBarH);
    const fFillW = fRatio > 0 ? Math.max(2, Math.round(fInnerW * fRatio)) : 0;
    if (fFillW > 0) {
      ctx.fillStyle = fBarCol;
      ctx.fillRect(fInnerX, fBarY, fFillW, fBarH);
      ctx.fillStyle = isFever ? '#fffbe0' : isCooldown ? '#c4aa84' : '#ffe899';
      ctx.fillRect(fInnerX, fBarY, fFillW, 1);
    }
  }

  // Full 模式紧凑状态副条：[夜市主题事件] | [满堂红狂热进度条] | [每日支线进度]
  if (isFull && subHudRect) {
    const ev = state.nightEvent || getNightEventForDay(state.day);
    const goal = state.dailyGoal;
    const gap = 5;
    const evW = Math.round(subHudRect.w * 0.34);
    const feverW = Math.round(subHudRect.w * 0.34);
    const goalW = Math.max(76, subHudRect.w - evW - feverW - gap * 2);
    const subFs = Math.round(clamp(subHudRect.h * 0.44, 9, 11.5));

    // 1) 当日夜市主题事件
    const evHighlight = (state.dayEventBannerSec || 0) > 0 && Math.sin(state.timeSec * 8) > 0;
    drawPixelPanel(ctx, subHudRect.x, subHudRect.y, evW, subHudRect.h, {
      bg: ev.bg || '#332028',
      border: evHighlight ? '#fff2a6' : ev.accent,
      borderSize: 1,
      dropShadow: false,
    });
    const evStr = `${ev.name}·${ev.shortTag}`;
    drawCrispText(ctx, evStr, subHudRect.x + evW * 0.5, subHudRect.y + subHudRect.h * 0.5 + 0.5, {
      size: Math.min(subFs, Math.max(8, Math.floor((evW - 8) / Math.max(6, evStr.length * 0.92)))),
      color: ev.accent,
      stroke: PALETTE.outline,
      fontFamily,
    });

    // 2) 满堂红狂热槽（配 fx_fever 图标 + 15 点像素能量条 / 满堂红 Xs! / 冷却 Xs）
    const fxX = subHudRect.x + evW + gap;
    const feverMax = FEVER_CONFIG.triggerEnergy || FEVER_CONFIG.triggerCombo || 15;
    const isCooldown = !isFever && (state.feverCooldownMs || 0) > 0;
    const charge = clamp(state.feverCharge || 0, 0, feverMax);
    const feverPulse = isFever && Math.sin(state.timeSec * 12) > 0;

    drawPixelPanel(ctx, fxX, subHudRect.y, feverW, subHudRect.h, {
      bg: isFever ? (feverPulse ? '#9e211b' : '#7a1919') : isCooldown ? '#26212a' : '#291722',
      border: isFever ? '#ffdf6b' : isCooldown ? '#8c765a' : charge >= 12 ? PALETTE.gold : '#784852',
      highlight: isFever ? '#fff3a8' : null,
      borderSize: isFever ? 2 : 1,
      dropShadow: false,
    });
    const fIc = Math.min(subHudRect.h - 4, 18);
    drawSprite(ctx, 'fx_fever', fxX + 3, subHudRect.y + (subHudRect.h - fIc) * 0.5, fIc, fIc, assets);

    const innerX = fxX + fIc + 5;
    const innerW = Math.max(44, feverW - fIc - 10);
    const barH = subHudRect.h >= 26 ? 5 : 4;
    const barY = subHudRect.y + subHudRect.h - barH - 2;
    const textAreaH = Math.max(10, barY - subHudRect.y);
    const textY = subHudRect.y + Math.round(textAreaH * 0.54);
    const fTextSize = Math.min(
      Math.round(clamp(textAreaH * 0.68, 8.5, 11.5)),
      Math.max(8, Math.floor(innerW / 7.0))
    );

    if (isFever) {
      const secLeft = Math.ceil(Math.max(0, state.feverRemainMs) / 1000);
      drawCrispText(ctx, `满堂红 ${secLeft}s!`, innerX + innerW * 0.5, textY, {
        size: fTextSize,
        color: '#fff6b8',
        stroke: PALETTE.outline,
        fontFamily,
      });
      const ratio = clamp((state.feverRemainMs || 0) / Math.max(1, FEVER_CONFIG.durationMs), 0, 1);
      ctx.fillStyle = '#381214';
      ctx.fillRect(innerX, barY, innerW, barH);
      const fw = ratio > 0 ? Math.max(2, Math.round(innerW * ratio)) : 0;
      if (fw > 0) {
        ctx.fillStyle = PALETTE.gold;
        ctx.fillRect(innerX, barY, fw, barH);
        ctx.fillStyle = '#fffbe0';
        ctx.fillRect(innerX, barY, fw, 1);
      }
    } else if (isCooldown) {
      const cdSec = Math.ceil(Math.max(0, state.feverCooldownMs) / 1000);
      drawCrispText(ctx, `冷却 ${cdSec}s`, innerX + innerW * 0.5, textY, {
        size: fTextSize,
        color: '#d9c19c',
        stroke: PALETTE.outline,
        fontFamily,
      });
      const cdRatio = clamp((state.feverCooldownMs || 0) / Math.max(1, FEVER_CONFIG.cooldownMs || 12000), 0, 1);
      ctx.fillStyle = '#18141c';
      ctx.fillRect(innerX, barY, innerW, barH);
      const fw = cdRatio > 0 ? Math.max(2, Math.round(innerW * cdRatio)) : 0;
      if (fw > 0) {
        ctx.fillStyle = '#9e8564';
        ctx.fillRect(innerX, barY, fw, barH);
        ctx.fillStyle = '#c4aa84';
        ctx.fillRect(innerX, barY, fw, 1);
      }
    } else {
      drawCrispText(ctx, `狂热 ${charge}/${feverMax}`, innerX + innerW * 0.5, textY, {
        size: fTextSize,
        color: charge >= 12 ? PALETTE.gold : charge > 0 ? '#ffe0a8' : PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
      ctx.fillStyle = '#181016';
      ctx.fillRect(innerX, barY, innerW, barH);
      const fw = charge > 0 ? Math.max(2, Math.round(innerW * (charge / feverMax))) : 0;
      if (fw > 0) {
        ctx.fillStyle = charge >= 12 ? PALETTE.gold : PALETTE.emberOrange;
        ctx.fillRect(innerX, barY, fw, barH);
        ctx.fillStyle = charge >= 12 ? '#fff8cc' : '#ffd38a';
        ctx.fillRect(innerX, barY, fw, 1);
      }
      // 3 段像素刻度线（5/15、10/15）清晰可视化 15 点蓄能节奏
      ctx.fillStyle = 'rgba(28, 16, 24, 0.72)';
      ctx.fillRect(innerX + Math.round(innerW / 3), barY, 1, barH);
      ctx.fillRect(innerX + Math.round((innerW * 2) / 3), barY, 1, barH);
    }

    // 3) 每日支线小目标紧凑进度
    const gX = fxX + feverW + gap;
    const goalDone = Boolean(goal && (goal.completed || (goal.type === 'zero_missed' && !goal.failed && state.dayServed >= goal.target)));
    const goalFail = Boolean(goal && goal.failed);
    drawPixelPanel(ctx, gX, subHudRect.y, goalW, subHudRect.h, {
      bg: goalDone ? '#1b452d' : goalFail ? '#3d1c22' : '#261b2e',
      border: goalDone ? PALETTE.mint : goalFail ? '#8c444d' : '#6c5482',
      borderSize: 1,
      dropShadow: false,
    });
    let goalStr = '支线就绪';
    if (goal) {
      if (goalDone) {
        goalStr = `支线达标+¥${goal.reward}`;
      } else if (goalFail) {
        goalStr = '支线未达成';
      } else {
        const curProg = goal.type === 'zero_missed' ? state.dayServed : (goal.progress || 0);
        goalStr = `${goal.shortTitle} ${Math.min(goal.target, curProg)}/${goal.target}`;
      }
    }
    drawCrispText(ctx, goalStr, gX + goalW * 0.5, subHudRect.y + subHudRect.h * 0.5 + 0.5, {
      size: Math.min(subFs, Math.max(8, Math.floor((goalW - 8) / Math.max(5, goalStr.length * 0.85)))),
      color: goalDone ? '#a6ffc4' : goalFail ? '#ff99a2' : PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }
}

// 像素汗珠动画（纯 fillRect，0 渐变）
function drawPixelSweatDrop(ctx, x, y, px, alpha) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const p = Math.max(1, Math.round(px));
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = PALETTE.outline;
  ctx.fillRect(rx + p, ry, p, p);
  ctx.fillRect(rx, ry + p, p * 3, p);
  ctx.fillRect(rx - p, ry + p * 2, p * 5, p * 2);
  ctx.fillRect(rx, ry + p * 4, p * 3, p);
  ctx.fillStyle = '#5bc9f5';
  ctx.fillRect(rx + p, ry + p, p, p);
  ctx.fillRect(rx, ry + p * 2, p * 3, p * 2);
  ctx.fillStyle = '#8ef0ff';
  ctx.fillRect(rx, ry + p * 2, p * 2, p);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rx, ry + p * 2, p, p);
  ctx.restore();
}

// 怒气像素蒸汽团（纯 fillRect，0 渐变）
function drawAngrySteamPuffs(ctx, charX, charY, charSz, timeSec, seedIdx, isCard) {
  const basePx = isCard ? 2 : Math.max(2, Math.round(charSz / 26));
  const sides = [-1, 1];
  ctx.save();
  for (let s = 0; s < sides.length; s++) {
    const side = sides[s];
    const originX = side < 0
      ? charX + Math.round(charSz * 0.14)
      : charX + Math.round(charSz * 0.86);
    const originY = charY + Math.round(charSz * 0.28);

    for (let k = 0; k < 2; k++) {
      const phase = (timeSec * 1.45 + seedIdx * 0.31 + k * 0.5 + (side > 0 ? 0.22 : 0)) % 1;
      const spreadX = Math.round(side * (basePx * 1.5 + phase * charSz * 0.18));
      const riseY = Math.round(-phase * charSz * 0.26);
      const wobble = Math.round(Math.sin(timeSec * 12 + k * 2.3 + side) * basePx * 0.4);
      const cx = originX + spreadX + wobble;
      const cy = originY + riseY;

      const puffAlpha = phase < 0.15 ? 0.72 + phase * 1.8 : clamp(1 - (phase - 0.15) * 0.82, 0.22, 0.96);
      const p = phase < 0.55 ? basePx : Math.max(1, basePx - 1);

      ctx.globalAlpha = puffAlpha;
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(cx - p * 2, cy + p, p * 4, p);
      ctx.fillStyle = '#ff9aa2';
      ctx.fillRect(cx - p * 2, cy - p, p * 4, p * 2);
      ctx.fillRect(cx - p, cy - p * 2, p * 2, p * 3);
      ctx.fillStyle = '#fff5f5';
      ctx.fillRect(cx - p, cy - p, p * 2, p * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - p, cy - p, p, p);
    }
  }
  ctx.restore();
}

// 门口红白暖帘排队区
function drawDoorwayQueue(ctx, state, layout, assets, fontFamily) {
  const { queueRect, isCard, scale } = layout;
  if (state.queue.length === 0) return;

  drawPixelPanel(ctx, queueRect.x, queueRect.y, queueRect.w, queueRect.h, {
    bg: 'rgba(22, 13, 24, 0.78)',
    border: PALETTE.gold,
    highlight: '#ffe899',
    borderSize: 2,
    dropShadow: false,
  });

  const sprSz = isCard ? Math.min(24, queueRect.h - 4) : Math.round(clamp(queueRect.h - 8, 30, 44));
  const pillW = isCard ? 48 : Math.round(62 * scale);
  const pillX = queueRect.x + 5;
  drawCrispText(
    ctx,
    `排队×${state.queue.length}`,
    pillX + pillW * 0.5,
    queueRect.y + queueRect.h * 0.5 + 1,
    {
      size: isCard ? 9 : Math.round(12 * scale),
      color: PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    }
  );

  const startX = pillX + pillW + 3;
  const stepX = Math.min(sprSz - 2, Math.floor((queueRect.w - pillW - 12) / Math.max(1, state.queue.length)));
  state.queue.forEach((guest, idx) => {
    const qWaitMs = guest.queueWaitMs || 0;
    const isQueueWorried = qWaitMs >= 7000;
    const bob = Math.round(Math.sin(state.timeSec * (isQueueWorried ? 6.2 : 4.5) + idx * 1.4) * (isQueueWorried ? 1.5 : 2));
    const sway = isQueueWorried ? Math.round(Math.sin(state.timeSec * 5.0 + idx * 1.9) * 1.2) : 0;
    const gx = startX + idx * stepX + sway;
    const gy = queueRect.y + Math.round((queueRect.h - sprSz) * 0.5) + bob;
    drawSprite(ctx, guest.customerId, gx, gy, sprSz, sprSz, assets, {
      mood: isQueueWorried ? 'worried' : null,
    });
    if (isQueueWorried) {
      const dropPhase = (state.timeSec * 0.85 + idx * 0.43) % 1;
      const dropY = gy + Math.round(sprSz * (0.14 + dropPhase * 0.18));
      drawPixelSweatDrop(ctx, gx + Math.round(sprSz * 0.78), dropY, isCard ? 1 : 1.5, 0.9);
    }
  });
}

// 绘制 3~4 席吧台顾客（自适应 4 席无重叠气泡！）
function drawSeatsAndCustomers(ctx, state, layout, assets, fontFamily, guideTarget) {
  const { seats, isCard, scale } = layout;
  const isFourSeats = seats.length >= 4;

  seats.forEach((seat, idx) => {
    const slot = state.seats[idx];
    const isGuided = guideTarget && guideTarget.hitboxId === seat.id;

    const hasReadyDishForSeat = Boolean(
      slot &&
      slot.guest &&
      slot.guest.status === 'waiting' &&
      state.stoves.some((st) => st.status === 'ready' && st.dishId === slot.guest.orderId)
    );

    if (hasReadyDishForSeat || isGuided) {
      const pulse = 0.5 + 0.5 * Math.sin(state.timeSec * 7.5);
      drawPixelPanel(ctx, seat.x + 2, seat.y + 2, seat.w - 4, seat.h - 4, {
        bg: `rgba(255, 214, 89, ${0.08 + pulse * 0.08})`,
        border: PALETTE.gold,
        borderSize: isCard ? 2 : 3,
        dropShadow: false,
      });
    }

    if (slot && slot.dirtyBowl) {
      const db = slot.dirtyBowl;
      const bowlSz = isCard ? (isFourSeats ? 32 : 36) : Math.round(clamp(seat.w * 0.44, 38, 52));
      const bx = seat.cx - bowlSz * 0.5;
      const by = seat.y + seat.h - bowlSz - (isCard ? 4 : 8);

      if (db.cleaning) {
        const pct = clamp(db.cleanProgress || 0, 0, 1);
        const scrubX = Math.round(Math.sin(state.timeSec * 36) * (isCard ? 3 : 5));
        const scrubY = Math.round(Math.cos(state.timeSec * 28) * 2);
        ctx.save();
        ctx.globalAlpha = clamp(1 - pct * 0.45, 0.45, 1);
        drawSprite(ctx, 'prop_bowl_dirty', bx + scrubX, by + scrubY, bowlSz, bowlSz, assets);
        ctx.restore();

        const starSz = isCard ? 12 : Math.round(16 * scale);
        const sweepX = bx + Math.round(bowlSz * pct) - starSz * 0.5;
        drawSprite(ctx, 'fx_star', sweepX, by + Math.round(bowlSz * 0.42) - Math.round(scrubY * 0.5), starSz, starSz, assets);

        const barW = Math.min(seat.w - 10, isCard ? 50 : Math.round(74 * scale));
        const barH = isCard ? 6 : Math.round(8 * scale);
        const barX = Math.round(seat.cx - barW * 0.5);
        // 若由员工亲自擦桌，进度条上移至员工头顶「擦桌中!」绿徽章正上方，绝不重叠也不重复文字！
        const staffLift = db.cleanerStaffId ? (isCard ? 16 : Math.round(24 * scale)) : 0;
        const barY = Math.max(seat.y + 8, by - barH - (isCard ? 4 : 6) - staffLift);
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
        ctx.fillStyle = '#182530';
        ctx.fillRect(barX, barY, barW, barH);
        const fw = Math.max(2, Math.round(barW * pct));
        ctx.fillStyle = db.cleanerStaffId ? PALETTE.mint : PALETTE.cyan;
        ctx.fillRect(barX, barY, fw, barH);
        ctx.fillStyle = '#eefcff';
        ctx.fillRect(barX, barY, fw, Math.max(1, Math.round(barH * 0.35)));

        if (!db.cleanerStaffId) {
          const wipeTextY = Math.max(seat.y + 8, barY - (isCard ? 12 : Math.round(16 * scale)));
          drawCrispText(ctx, '擦桌中!', seat.cx, wipeTextY, {
            size: isCard ? 9 : Math.round(11.5 * scale),
            color: '#bff4ff',
            stroke: PALETTE.outline,
            fontFamily,
          });
        }
        return;
      }

      const bob = Math.round(Math.sin(state.timeSec * 6) * 2);
      drawSprite(ctx, 'prop_bowl_dirty', bx, by + bob, bowlSz, bowlSz, assets);
      drawCrispText(ctx, `点收+¥${CLEAN_BOWL_TIP}`, seat.cx, by - 6, {
        size: isCard ? 9 : Math.round(12 * scale),
        color: PALETTE.cyan,
        stroke: PALETTE.outline,
        fontFamily,
      });
      return;
    }

    if (!slot || !slot.guest) return;

    const g = slot.guest;
    const custDef = CUSTOMER_MAP[g.customerId];
    const orderDef = ORDER_ITEM_MAP[g.orderId];
    const patienceRatio = clamp(g.patienceMs / Math.max(1, g.maxPatienceMs), 0, 1);

    const moodStage = getCustomerMood(g);
    const spriteMood = moodStage === 'normal' ? null : moodStage;

    const enterOffset = g.enterAnim > 0 ? Math.round(g.enterAnim * 22) : 0;
    const eatBounce = moodStage === 'happy'
      ? Math.round(Math.abs(Math.sin(state.timeSec * 9.5 + idx)) * (isCard ? -4 : -6))
      : 0;
    let bodyOffsetX = 0;
    let idleBob = 0;
    if (moodStage === 'normal') {
      idleBob = Math.round(Math.sin(state.timeSec * 2.4 + idx * 1.3) * 1.5);
    } else if (moodStage === 'worried') {
      bodyOffsetX = Math.round(Math.sin(state.timeSec * 5.2 + idx * 1.7) * (isCard ? 1.5 : 2.2));
      idleBob = Math.round(Math.sin(state.timeSec * 5.0 + idx) * 1);
    } else if (moodStage === 'angry') {
      bodyOffsetX = Math.round(Math.sin(state.timeSec * 30 + idx * 2.1) * 1.6);
      idleBob = Math.round(Math.abs(Math.sin(state.timeSec * 15 + idx)) * -1.5);
    }

    const charSz = isCard
      ? Math.min(seat.w - 6, isFourSeats ? 56 : 64)
      : Math.round(clamp(Math.min(seat.w * 0.84, seat.h * 0.58), 64, 120));
    const charX = Math.round(seat.cx - charSz * 0.5 + bodyOffsetX - enterOffset);
    const charY = Math.round(seat.y + seat.h - charSz - (isCard ? 0 : 4) + eatBounce + idleBob);

    ctx.fillStyle = 'rgba(20, 10, 16, 0.38)';
    ctx.fillRect(Math.round(charX + charSz * 0.14), Math.round(charY + charSz - 5), Math.round(charSz * 0.72), 5);

    drawSprite(ctx, g.customerId, charX, charY, charSz, charSz, assets, { mood: spriteMood });

    if (moodStage === 'worried') {
      const hasNativeWorriedSprite = Boolean(assets && assets.meta && assets.meta.sprites && assets.meta.sprites[`${g.customerId}_worried`]);
      const dropPhase = (state.timeSec * 0.82 + idx * 0.37) % 1;
      const dropSlide = dropPhase * charSz * 0.22;
      const dropAlpha = dropPhase > 0.86 ? clamp((1 - dropPhase) / 0.14, 0.35, 1) : 1;
      const dropPx = isCard ? 1.5 : Math.max(2, Math.round(charSz / 34));
      const dropAnchorX = hasNativeWorriedSprite ? 0.87 : 0.8;
      const dropStartY = hasNativeWorriedSprite ? 0.3 : 0.17;
      drawPixelSweatDrop(
        ctx,
        charX + Math.round(charSz * dropAnchorX),
        charY + Math.round(charSz * dropStartY + dropSlide),
        dropPx,
        dropAlpha
      );
    }

    if (moodStage === 'angry') {
      drawAngrySteamPuffs(ctx, charX, charY, charSz, state.timeSec, idx, isCard);
    }

    if (custDef && custDef.isVip) {
      const vipW = Math.min(seat.w - 4, isCard ? 46 : Math.round(58 * scale));
      const vipH = isCard ? 13 : Math.round(16 * scale);
      const vx = Math.round(seat.cx - vipW * 0.5);
      const vy = Math.round(charY + charSz - vipH);
      drawPixelPanel(ctx, vx, vy, vipW, vipH, {
        bg: '#a3222b',
        border: PALETTE.gold,
        borderSize: 1,
        dropShadow: false,
      });
      drawCrispText(ctx, `VIP×${custDef.tipMult}`, seat.cx, vy + vipH * 0.5 + 0.5, {
        size: isCard ? 8 : Math.round(9.5 * scale),
        color: PALETTE.gold,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }

    if (g.status === 'waiting' && orderDef) {
      const bubW = Math.min(seat.w - 2, isCard ? (isFourSeats ? 72 : 80) : Math.round((isFourSeats ? 92 : 104) * scale));
      const bubH = isCard ? (isFourSeats ? 34 : 38) : Math.round((isFourSeats ? 48 : 54) * scale);
      const bubShakeX = moodStage === 'angry' ? Math.round(Math.sin(state.timeSec * 26 + idx * 1.9) * 1) : 0;
      const bubX = Math.round(seat.cx - bubW * 0.5 + bubShakeX);
      const bubY = Math.max(layout.diningY + 2, charY - bubH - (isCard ? 2 : 4));

      const bubBg = hasReadyDishForSeat
        ? '#fff4c2'
        : moodStage === 'angry'
        ? '#ffe5e0'
        : moodStage === 'worried'
        ? '#fff1d6'
        : PALETTE.cream;
      const bubBorder = hasReadyDishForSeat
        ? PALETTE.gold
        : moodStage === 'angry'
        ? PALETTE.coral
        : moodStage === 'worried'
        ? PALETTE.amber
        : PALETTE.outlineWarm;

      drawPixelPanel(ctx, bubX, bubY, bubW, bubH, {
        bg: bubBg,
        border: bubBorder,
        highlight: moodStage === 'angry' ? '#ffc4bc' : '#ffffff',
        borderSize: 2,
      });

      ctx.fillStyle = bubBg;
      ctx.fillRect(Math.round(seat.cx - 3 + bubShakeX), bubY + bubH - 2, 6, 4);

      const itemSz = isCard ? (isFourSeats ? 20 : 22) : Math.round((isFourSeats ? 26 : 30) * scale);
      const itemX = bubX + (isCard ? 4 : 6);
      const itemY = bubY + Math.round((bubH - itemSz - 6) * 0.5);
      drawSprite(ctx, orderDef.spriteKey, itemX, itemY, itemSz, itemSz, assets);

      const bText = orderDef.bubbleName || orderDef.shortName;
      const textAreaW = Math.max(24, bubW - itemSz - (isCard ? 8 : 12));
      const baseBubFont = isCard ? (isFourSeats ? 9 : 10) : Math.round((isFourSeats ? 12 : 13.5) * scale);
      const fitBubFont = Math.min(baseBubFont, Math.max(8, Math.floor(textAreaW / Math.max(1, bText.length))));
      drawCrispText(ctx, bText, itemX + itemSz + textAreaW * 0.5, itemY + itemSz * 0.48, {
        size: fitBubFont,
        color: PALETTE.textDark,
        fontFamily,
      });

      const barX = bubX + 5;
      const barY = bubY + bubH - (isCard ? 6 : 8);
      const barW = bubW - 10;
      const barH = isCard ? 4 : 5;
      ctx.fillStyle = '#3b2421';
      ctx.fillRect(barX, barY, barW, barH);
      const fillCol = state.feverActive ? PALETTE.gold : moodStage === 'normal' ? PALETTE.mint : moodStage === 'worried' ? PALETTE.amber : PALETTE.coral;
      ctx.fillStyle = fillCol;
      ctx.fillRect(barX, barY, Math.max(2, Math.round(barW * patienceRatio)), barH);

      const hasNativeAngrySprite = Boolean(assets && assets.meta && assets.meta.sprites && assets.meta.sprites[`${g.customerId}_angry`]);
      if (moodStage === 'angry' && (!hasNativeAngrySprite || patienceRatio < CUSTOMER_MOOD_THRESHOLDS.furiousFx)) {
        const pulseStep = Math.sin(state.timeSec * 14 + idx) > 0 ? 1 : 0;
        const fxSz = (isCard ? 14 : Math.round(19 * scale)) + pulseStep * 2;
        const fxX = Math.min(layout.box.right - fxSz - 2, bubX + bubW - Math.round(fxSz * 0.46));
        const fxY = Math.max(layout.diningY, bubY - Math.round(fxSz * 0.54) - pulseStep);
        drawSprite(ctx, 'fx_angry', fxX, fxY, fxSz, fxSz, assets);
      } else if (hasReadyDishForSeat && !isGuided) {
        drawCrispText(ctx, '点上餐!', seat.cx, bubY - (isCard ? 6 : 8), {
          size: isCard ? 8 : Math.round(11 * scale),
          color: PALETTE.gold,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    } else if (g.status === 'eating') {
      const fxSz = isCard ? 16 : Math.round(22 * scale);
      const floatY = Math.round(Math.sin(state.timeSec * 6 + idx) * 3);
      drawSprite(ctx, 'fx_heart', seat.cx - fxSz * 0.5, charY - fxSz + 4 + floatY, fxSz, fxSz, assets);
      const starSz = isCard ? 10 : Math.round(14 * scale);
      const starFloat = Math.round(Math.cos(state.timeSec * 7.5 + idx) * 2.5);
      drawSprite(ctx, 'fx_star', seat.cx - fxSz * 1.15, charY - starSz + 6 - starFloat, starSz, starSz, assets);
      drawSprite(ctx, 'fx_star', seat.cx + fxSz * 0.55, charY - starSz + 6 + starFloat, starSz, starSz, assets);
      if (orderDef) {
        const dishSz = isCard ? 22 : Math.round(28 * scale);
        const vipLift = custDef && custDef.isVip ? (isCard ? 12 : Math.round(16 * scale)) : -4;
        drawSprite(ctx, orderDef.spriteKey, seat.cx - dishSz * 0.5, charY + charSz - dishSz - vipLift, dishSz, dishSz, assets);
      }
    }
  });
}

// 绘制实景干活的像素员工（全 8 岗姓名缩写+明确工作状态气泡，错开站位、防重叠、不遮顾客气泡与灶台！）
function drawStaffActors(ctx, state, layout, assets, fontFamily) {
  const actors = state.staffActors || [];
  if (actors.length === 0) return;

  const { seats, counterY, isCard, scale } = layout;
  const firstSeat = seats[0];
  const lastSeat = seats[seats.length - 1];
  const minX = firstSeat ? firstSeat.cx : layout.box.left + 44;
  const maxX = lastSeat ? lastSeat.cx : layout.box.right - 44;
  const sz = isCard ? 28 : Math.round(42 * scale);
  const placedTags = [];
  const minTagTopY = firstSeat ? Math.round(firstSeat.y + firstSeat.h * 0.36) : layout.diningY + 36;

  for (let i = 0; i < actors.length; i++) {
    const actor = actors[i];
    const def = STAFF_MAP[actor.id];
    const isWiping = actor.action === 'wiping';
    const isRefillingWork = actor.action === 'refilling_work';
    const isCooking = actor.action === 'cook';
    const isBrewing = actor.action === 'brew_drink';
    const isSoothing = actor.action === 'soothe' || actor.action === 'soothe_done';
    const workSway = isWiping
      ? Math.round(Math.sin(state.timeSec * 28 + i) * (isCard ? 2 : 3.5))
      : isCooking || isRefillingWork
      ? Math.round(Math.sin(state.timeSec * 20 + i) * (isCard ? 1.5 : 2.5))
      : 0;
    const ax = minX + (maxX - minX) * clamp(actor.xNorm, 0, 1) + workSway;
    const laneOffset = (i % 2) * (isCard ? 2 : 3);
    const bounce = isWiping || isRefillingWork
      ? Math.round(Math.abs(Math.cos(state.timeSec * 24 + i)) * -2.5)
      : isSoothing
      ? Math.round(Math.abs(Math.sin(state.timeSec * 12 + i)) * -3)
      : actor.moving
      ? Math.round(Math.abs(Math.sin(state.timeSec * 13 + i)) * -3)
      : Math.round(Math.sin(state.timeSec * 3.2 + i) * 1);
    const ay = Math.round(counterY - sz + (isCard ? 3 : 6) + laneOffset + bounce);

    ctx.fillStyle = 'rgba(20, 10, 16, 0.42)';
    ctx.fillRect(Math.round(ax - sz * 0.34), Math.round(ay + sz - 4), Math.round(sz * 0.68), 4);

    drawSprite(ctx, actor.id, ax - sz * 0.5, ay, sz, sz, assets, {
      flipX: actor.facing < 0,
    });

    if (actor.carryingOrderId) {
      const orderDef = ORDER_ITEM_MAP[actor.carryingOrderId];
      if (orderDef) {
        const traySz = isCard ? 18 : Math.round(24 * scale);
        drawSprite(ctx, orderDef.spriteKey, ax - traySz * 0.5, ay - traySz * 0.3, traySz, traySz, assets);
      }
    }

    // 头顶醒目像素姓名/工作状态标签（绝不遮挡顾客点单气泡与下方灶台，且彼此防重叠！）
    const shortName = (def && (def.shortName || def.name)) || '';
    const tagText = actor.actionTag || shortName;
    if (tagText) {
      const isBusy = Boolean(actor.actionTag);
      const tagFont = isCard ? 8 : Math.round((isBusy ? 10.5 : 9.5) * scale);
      let units = 0;
      for (let c = 0; c < tagText.length; c++) {
        units += tagText.charCodeAt(c) > 127 ? 1.02 : 0.56;
      }
      const tagW = Math.min(
        Math.round(layout.sw * 0.34),
        Math.max(isCard ? 26 : 36, Math.round(units * tagFont + (isCard ? 8 : 12)))
      );
      const tagH = isCard ? 13 : Math.round((isBusy ? 16 : 14) * scale);
      const tx = clamp(Math.round(ax - tagW * 0.5), layout.box.left + 2, layout.box.right - tagW - 2);
      let ty = Math.round(ay - tagH - (actor.carryingOrderId ? (isCard ? 10 : 14) : 2));

      for (let p = 0; p < placedTags.length; p++) {
        const prev = placedTags[p];
        const overlapX = tx < prev.x + prev.w + 2 && tx + tagW + 2 > prev.x;
        const overlapY = ty < prev.y + prev.h + 2 && ty + tagH + 2 > prev.y;
        if (overlapX && overlapY) {
          ty = Math.max(minTagTopY, prev.y - tagH - 2);
        }
      }
      ty = clamp(ty, minTagTopY, Math.round(counterY - tagH - 2));
      placedTags.push({ x: tx, y: ty, w: tagW, h: tagH });

      let pillBg = 'rgba(24, 14, 22, 0.80)';
      let pillBorder = def ? def.accent : '#6b5360';
      let pillHi = null;
      let pillTextCol = PALETTE.cream;
      if (isWiping) {
        pillBg = '#165232';
        pillBorder = '#69f095';
        pillHi = '#c4ffd8';
        pillTextCol = '#e8fff0';
      } else if (isRefillingWork) {
        pillBg = '#164552';
        pillBorder = '#6cd9ff';
        pillHi = '#ccf4ff';
        pillTextCol = '#e8fbff';
      } else if (isCooking) {
        pillBg = '#592516';
        pillBorder = '#ff8a30';
        pillHi = '#ffd38a';
        pillTextCol = '#fff4d6';
      } else if (isBrewing) {
        pillBg = '#1e4a38';
        pillBorder = '#77c956';
        pillHi = '#c8f5b0';
        pillTextCol = '#f0ffe8';
      } else if (isSoothing) {
        pillBg = '#5c203e';
        pillBorder = '#ff96b8';
        pillHi = '#ffd4e3';
        pillTextCol = '#fff0f5';
      } else if (isBusy) {
        pillBg = '#3b2816';
        pillBorder = def ? def.accent : PALETTE.gold;
        pillTextCol = '#fff6c2';
      }

      drawPixelPanel(ctx, tx, ty, tagW, tagH, {
        bg: pillBg,
        border: pillBorder,
        highlight: pillHi,
        borderSize: isBusy ? 2 : 1,
        dropShadow: false,
      });
      const fitFs = Math.min(tagFont, Math.max(8, Math.floor((tagW - 6) / Math.max(2, units))));
      drawCrispText(ctx, tagText, tx + tagW * 0.5, ty + tagH * 0.5 + 0.5, {
        size: fitFs,
        color: pillTextCol,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  }
}

// 绘制吧台前跑堂像素大厨
function drawChef(ctx, state, layout, assets) {
  const { seats, counterY, isCard, scale } = layout;
  const firstSeat = seats[0];
  const lastSeat = seats[seats.length - 1];
  const minX = firstSeat ? firstSeat.cx : layout.box.left + 60;
  const maxX = lastSeat ? lastSeat.cx : layout.box.right - 60;

  const chef = state.chef;
  const cx = minX + (maxX - minX) * clamp(chef.xNorm, 0, 1);
  const sz = isCard ? 36 : Math.round(54 * scale);
  const cy = Math.round(counterY - sz + (isCard ? 2 : 4));

  let spriteKey = 'chef_idle';
  if (chef.carryingOrderId) {
    spriteKey = 'chef_carry';
  } else if (chef.moving) {
    spriteKey = Math.floor(state.timeSec * 10) % 2 === 0 ? 'chef_walk1' : 'chef_walk2';
  }

  const bounce = chef.moving ? Math.round(Math.abs(Math.sin(state.timeSec * 14)) * -4) : 0;
  drawSprite(ctx, spriteKey, cx - sz * 0.5, cy + bounce, sz, sz, assets, {
    flipX: chef.facing < 0,
  });

  if (chef.carryingOrderId) {
    const orderDef = ORDER_ITEM_MAP[chef.carryingOrderId];
    if (orderDef) {
      const traySz = isCard ? 20 : Math.round(30 * scale);
      const tx = cx - traySz * 0.5;
      const ty = cy - traySz * 0.22 + bounce;
      drawSprite(ctx, orderDef.spriteKey, tx, ty, traySz, traySz, assets);
    }
  }
}

// 绘制中段木质吧台：3~4 个多灶台 + 右侧常驻垃圾桶 + 实时倒饮液面柱
function drawCounterAndStoves(ctx, state, layout, assets, fontFamily, guideTarget, bgReady) {
  const { box, sw, counterY, counterH, stoves, trashBtn, pourRect, isCard, scale } = layout;

  if (!bgReady) {
    drawPixelPanel(ctx, box.left + 2, counterY, sw - 4, counterH, {
      bg: '#4b2a1c',
      border: PALETTE.woodHi,
      highlight: '#bd7c4b',
      borderSize: 2,
    });
  } else {
    ctx.save();
    ctx.fillStyle = 'rgba(26, 13, 12, 0.34)';
    ctx.fillRect(box.left + 2, counterY + 2, sw - 4, counterH - 4);
    ctx.fillStyle = 'rgba(224, 166, 108, 0.55)';
    ctx.fillRect(box.left + 2, counterY, sw - 4, 2);
    ctx.restore();
  }

  const trashActive = Boolean(state.trashMode);
  const compactStove = stoves.length >= 4 || isCard;

  stoves.forEach((slotRect, idx) => {
    const stove = state.stoves[idx];
    if (!stove) return;
    const isGuided = guideTarget && guideTarget.hitboxId === slotRect.id;
    const discardTarget = trashActive && (stove.status === 'cooking' || stove.status === 'ready');
    const discardPulse = discardTarget ? 0.5 + 0.5 * Math.sin(state.timeSec * 12) : 0;

    if (stove.status === 'idle') {
      drawPixelPanel(ctx, slotRect.x, slotRect.y, slotRect.w, slotRect.h, {
        bg: 'rgba(34, 19, 20, 0.82)',
        border: '#6b4232',
        borderSize: 2,
        dropShadow: false,
      });
      const propSz = isCard ? (compactStove ? 22 : 26) : Math.round(clamp(slotRect.h * 0.44, 28, 38));
      drawSprite(
        ctx,
        idx === stoves.length - 1 ? 'prop_pot' : 'prop_grill',
        slotRect.x + (slotRect.w - propSz) * 0.5,
        slotRect.y + (isCard ? 4 : 8),
        propSz,
        propSz,
        assets
      );
      drawCrispText(ctx, '空灶位', slotRect.x + slotRect.w * 0.5, slotRect.y + slotRect.h - (isCard ? 9 : 14), {
        size: isCard ? 8 : Math.round((compactStove ? 11 : 12) * scale),
        color: '#b89a88',
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else if (stove.status === 'cooking') {
      const dish = ORDER_ITEM_MAP[stove.dishId];
      const pct = clamp(stove.progress, 0, 1);
      const emberGlow = 0.5 + 0.5 * Math.sin(state.timeSec * 12 + idx);
      drawPixelPanel(ctx, slotRect.x, slotRect.y, slotRect.w, slotRect.h, {
        bg: discardTarget ? '#5e1a22' : state.feverActive ? 'rgba(92, 34, 18, 0.94)' : 'rgba(63, 28, 22, 0.92)',
        border: discardTarget ? (discardPulse > 0.5 ? '#ff4757' : '#ffaa55') : state.feverActive ? PALETTE.gold : emberGlow > 0.5 ? PALETTE.emberOrange : PALETTE.emberRed,
        highlight: discardTarget ? '#ff8a8a' : PALETTE.emberGold,
        borderSize: discardTarget ? 3 : 2,
        dropShadow: false,
      });

      const sprSz = isCard ? 24 : Math.round(clamp(slotRect.h * 0.42, 28, 38));
      const wobble = Math.round(Math.sin(state.timeSec * 18 + idx) * 1);
      drawSprite(
        ctx,
        dish ? dish.spriteKey : 'prop_grill',
        slotRect.x + (slotRect.w - sprSz) * 0.5 + wobble,
        slotRect.y + (isCard ? 3 : 5),
        sprSz,
        sprSz,
        assets
      );

      drawCrispText(ctx, discardTarget ? '点丢弃' : '烹制中', slotRect.x + slotRect.w * 0.5, slotRect.y + slotRect.h - (isCard ? 14 : 20), {
        size: isCard ? 8 : Math.round((compactStove ? 10.5 : 12) * scale),
        color: discardTarget ? '#ffdede' : PALETTE.emberGold,
        stroke: PALETTE.outline,
        fontFamily,
      });

      const bx = slotRect.x + 6;
      const bw = slotRect.w - 12;
      const bh = isCard ? 5 : 7;
      const by = slotRect.y + slotRect.h - bh - (isCard ? 3 : 5);
      ctx.fillStyle = '#1c1018';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = discardTarget ? PALETTE.coral : state.feverActive ? PALETTE.gold : PALETTE.emberOrange;
      ctx.fillRect(bx + 1, by + 1, Math.max(2, Math.round((bw - 2) * pct)), bh - 2);
    } else if (stove.status === 'ready') {
      const dish = ORDER_ITEM_MAP[stove.dishId];
      const pulse = 0.5 + 0.5 * Math.sin(state.timeSec * 8 + idx);
      drawPixelPanel(ctx, slotRect.x, slotRect.y, slotRect.w, slotRect.h, {
        bg: discardTarget ? '#6b1922' : pulse > 0.5 ? '#5c3c18' : '#4a2e14',
        border: discardTarget ? (discardPulse > 0.5 ? '#ff4757' : '#ffaa55') : isGuided || pulse > 0.35 ? PALETTE.gold : PALETTE.amber,
        highlight: discardTarget ? '#ff99a2' : '#fff3a8',
        borderSize: discardTarget ? 3 : 2,
      });

      const sprSz = isCard ? 26 : Math.round(clamp(slotRect.h * 0.46, 30, 42));
      const bob = Math.round(Math.sin(state.timeSec * 6 + idx) * -2);
      drawSprite(
        ctx,
        dish ? dish.spriteKey : 'dish_skewer',
        slotRect.x + (slotRect.w - sprSz) * 0.5,
        slotRect.y + (isCard ? 3 : 5) + bob,
        sprSz,
        sprSz,
        assets
      );

      if (!discardTarget) {
        const starSz = isCard ? 12 : Math.round(16 * scale);
        drawSprite(ctx, 'fx_star', slotRect.x + slotRect.w - starSz - 2, slotRect.y + 2, starSz, starSz, assets);
      }

      const readyLabel = discardTarget
        ? '点丢弃'
        : dish
        ? compactStove
          ? dish.bubbleName || dish.shortName
          : `${dish.shortName}·点上`
        : '待上餐';
      drawCrispText(ctx, readyLabel, slotRect.x + slotRect.w * 0.5, slotRect.y + slotRect.h - (isCard ? 9 : 13), {
        size: isCard ? 9 : Math.round((compactStove ? 11 : 12.5) * scale),
        color: discardTarget ? '#ffe2e2' : '#fff6b8',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  });

  if (trashBtn) {
    const hintPulse = state.trashHintSec > 0 || state.btnFlashes.btn_trash > 0;
    const blink = (trashActive || hintPulse) ? 0.5 + 0.5 * Math.sin(state.timeSec * 12) : 0;
    const wiggle = hintPulse ? Math.round(Math.sin(state.timeSec * 36) * 2) : 0;

    drawPixelPanel(ctx, trashBtn.x + wiggle, trashBtn.y, trashBtn.w, trashBtn.h, {
      bg: trashActive ? '#6e1924' : hintPulse ? (blink > 0.5 ? '#5c2620' : '#3a1b1f') : 'rgba(36, 22, 28, 0.88)',
      border: trashActive ? (blink > 0.5 ? '#ff5964' : PALETTE.gold) : hintPulse ? PALETTE.amber : '#7c5d63',
      highlight: trashActive ? '#ff9ea6' : hintPulse ? '#ffd35c' : '#a8898f',
      borderSize: trashActive || hintPulse ? 3 : 2,
      dropShadow: false,
    });

    const trSz = isCard ? 24 : Math.round(clamp(Math.min(trashBtn.w * 0.56, trashBtn.h * 0.48), 28, 44));
    drawSprite(
      ctx,
      trashActive ? 'prop_trash_open' : 'prop_trash',
      trashBtn.x + wiggle + (trashBtn.w - trSz) * 0.5,
      trashBtn.y + (isCard ? 4 : 7),
      trSz,
      trSz,
      assets
    );

    drawCrispText(
      ctx,
      trashActive ? '点退出' : hintPulse ? '点丢弃' : '垃圾桶',
      trashBtn.x + wiggle + trashBtn.w * 0.5,
      trashBtn.y + trashBtn.h - (isCard ? 9 : 13),
      {
        size: isCard ? 8 : Math.round(11 * scale),
        color: trashActive ? '#ffdede' : hintPulse ? PALETTE.gold : PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      }
    );
  }

  if (state.pouring && state.pouring.active) {
    const p = state.pouring;
    const drink = ORDER_ITEM_MAP[p.drinkId];
    const inPerfect = p.level >= p.perfectMin && p.level <= p.perfectMax;

    drawPixelPanel(ctx, pourRect.x, pourRect.y, pourRect.w, pourRect.h, {
      bg: '#1c1424',
      border: inPerfect ? PALETTE.gold : PALETTE.cyan,
      highlight: inPerfect ? '#fff7b2' : '#a8ebff',
      borderSize: 3,
    });

    const iconSz = isCard ? 30 : Math.round(42 * scale);
    drawSprite(
      ctx,
      drink ? drink.spriteKey : 'drink_tea',
      pourRect.x + 8,
      pourRect.y + (pourRect.h - iconSz) * 0.5,
      iconSz,
      iconSz,
      assets
    );

    const barX = pourRect.x + iconSz + 14;
    const barW = pourRect.w - iconSz - 24;
    const barH = isCard ? 16 : Math.round(22 * scale);
    const barY = pourRect.y + Math.round(pourRect.h * 0.54);

    ctx.fillStyle = '#120b18';
    ctx.fillRect(barX, barY, barW, barH);

    const fillW = Math.max(2, Math.round(barW * clamp(p.level, 0, 1)));
    ctx.fillStyle = drink ? drink.liquidColor : PALETTE.mint;
    ctx.fillRect(barX + 2, barY + 2, Math.max(0, fillW - 4), barH - 4);
    ctx.fillStyle = drink ? drink.liquidHi : '#ffffff';
    ctx.fillRect(barX + 2, barY + 2, Math.max(0, fillW - 4), Math.max(2, Math.round(barH * 0.28)));
    ctx.fillStyle = drink ? drink.foamColor : '#ffffff';
    ctx.fillRect(barX + Math.max(2, fillW - 5), barY + 2, 4, barH - 4);

    const perfX = barX + Math.round(barW * p.perfectMin);
    const perfW = Math.max(8, Math.round(barW * (p.perfectMax - p.perfectMin)));
    ctx.fillStyle = inPerfect ? 'rgba(255, 224, 92, 0.45)' : 'rgba(255, 214, 89, 0.22)';
    ctx.fillRect(perfX, barY - 2, perfW, barH + 4);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(perfX, barY - 3, 2, barH + 6);
    ctx.fillRect(perfX + perfW - 2, barY - 3, 2, barH + 6);

    const topText = inPerfect ? '完美区间! 点此定格!' : `正在${drink ? drink.shortName : '倒饮'} · 到金线点定格`;
    drawCrispText(ctx, topText, barX + barW * 0.5, pourRect.y + Math.round(pourRect.h * 0.28), {
      size: isCard ? 9 : Math.round(12.5 * scale),
      color: inPerfect ? PALETTE.gold : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }
}

// 绘制下方厨房操作台（3 饮品 + 最多 6 道已上架菜品 3×1 / 3×2 + 3 补料站）
function drawKitchenDeck(ctx, state, layout, assets, fontFamily, guideTarget) {
  const { drinkBtns, dishBtns, refillBtns, isCard, dishRows, scale } = layout;
  const profile = MODE_PROFILES[state.mode] || MODE_PROFILES.full;
  const ev = state.nightEvent || getNightEventForDay(state.day);

  const kegTask = state.refills && state.refills.keg;
  const kegRefilling = Boolean(kegTask && kegTask.refilling);
  drinkBtns.forEach((btn) => {
    const drink = DRINK_MAP[btn.targetId];
    if (!drink) return;
    const isPouringThis = Boolean(state.pouring && state.pouring.active && state.pouring.drinkId === drink.id);
    const isGuided = guideTarget && guideTarget.hitboxId === btn.id;
    const isNeeded = state.seats.some((s) => s.guest && s.guest.status === 'waiting' && s.guest.orderId === drink.id);
    const noKeg = !profile.autoRefillKeg && (state.stock.keg || 0) <= 0;
    const shake = state.btnFlashes[btn.id] > 0 ? Math.round(Math.sin(state.timeSec * 45) * 3) : 0;

    drawPixelPanel(ctx, btn.x + shake, btn.y, btn.w, btn.h, {
      bg: isPouringThis ? '#2b5449' : noKeg ? (kegRefilling ? '#1b3145' : '#3b1e24') : isNeeded ? '#214045' : 'rgba(34, 26, 42, 0.92)',
      border: isPouringThis || isGuided ? PALETTE.gold : noKeg && kegRefilling ? MATERIAL_MAP.keg.progressBorder : isNeeded ? drink.accent : '#62506b',
      highlight: noKeg && kegRefilling ? MATERIAL_MAP.keg.progressHi : isNeeded ? drink.liquidHi : '#826d8c',
      borderSize: isGuided || isPouringThis ? 3 : 2,
    });

    const sprSz = isCard ? 26 : Math.round(clamp(btn.h * 0.48, 30, 44));
    drawSprite(
      ctx,
      drink.spriteKey,
      btn.x + shake + (isCard ? 4 : 8),
      btn.y + (btn.h - sprSz) * 0.5,
      sprSz,
      sprSz,
      assets
    );

    const textX = btn.x + shake + sprSz + (btn.w - sprSz) * 0.52;
    const tightGuideShift = isGuided && btn.w < 135 ? (isCard ? 3 : 5) : 0;
    drawCrispText(ctx, isPouringThis ? '点定格!' : drink.shortName, textX, btn.y + btn.h * 0.38 + tightGuideShift, {
      size: isCard ? 10 : Math.round(14 * scale),
      color: isPouringThis ? PALETTE.gold : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
    const effDrinkPrice = ev && ev.drinkBonus ? Math.round(drink.price * ev.priceMult) : drink.price;
    const subLabel = noKeg ? (kegRefilling ? MATERIAL_MAP.keg.processingLabel : '缺茶桶') : `¥${effDrinkPrice}`;
    const subColor = noKeg ? (kegRefilling ? MATERIAL_MAP.keg.progressHi : PALETTE.coral) : PALETTE.gold;
    drawCrispText(ctx, subLabel, textX, btn.y + btn.h * 0.72 + Math.round(tightGuideShift * 0.5), {
      size: isCard ? 9 : Math.round(11.5 * scale),
      color: subColor,
      stroke: PALETTE.outline,
      fontFamily,
    });
  });

  const compactDish = dishRows === 2;
  dishBtns.forEach((btn) => {
    const dish = DISH_MAP[btn.targetId];
    if (!dish) return;
    const isGuided = guideTarget && guideTarget.hitboxId === btn.id;
    const isNeeded = state.seats.some((s) => s.guest && s.guest.status === 'waiting' && s.guest.orderId === dish.id);
    const isHotEvent = Boolean(ev && ev.cuisineBonus && dish.cuisine === ev.cuisineBonus);
    const missingNotRefilling = dish.ingredients.find(
      (mId) => (state.stock[mId] || 0) <= 0 && !(state.refills && state.refills[mId] && state.refills[mId].refilling)
    );
    const missingMat = missingNotRefilling || dish.ingredients.find((mId) => (state.stock[mId] || 0) <= 0);
    const missingDef = missingMat ? MATERIAL_MAP[missingMat] : null;
    const missingRefilling = Boolean(missingMat && state.refills && state.refills[missingMat] && state.refills[missingMat].refilling);
    const shake = state.btnFlashes[btn.id] > 0 ? Math.round(Math.sin(state.timeSec * 45) * 3) : 0;

    drawPixelPanel(ctx, btn.x + shake, btn.y, btn.w, btn.h, {
      bg: missingMat ? (missingRefilling ? missingDef.progressBg : '#3d1c22') : isNeeded ? '#4d2a1e' : 'rgba(42, 26, 32, 0.92)',
      border: isGuided ? PALETTE.gold : missingMat ? (missingRefilling ? missingDef.progressBorder : PALETTE.coral) : isNeeded ? dish.accent : isHotEvent ? '#c98830' : '#734a40',
      highlight: missingMat ? (missingRefilling ? missingDef.progressHi : '#ff8a8a') : isNeeded ? '#ffc478' : '#8f6052',
      borderSize: isGuided ? 3 : 2,
    });

    const sprSz = isCard ? 26 : Math.round(clamp(btn.h * (compactDish ? 0.52 : 0.5), 28, 46));
    drawSprite(
      ctx,
      dish.spriteKey,
      btn.x + shake + (isCard ? 4 : 7),
      btn.y + (btn.h - sprSz) * 0.5,
      sprSz,
      sprSz,
      assets
    );

    const textX = btn.x + shake + sprSz + (btn.w - sprSz) * (isGuided ? 0.44 : 0.52);
    const dishTightShift = isGuided ? (isCard ? 4 : 6) : 0;
    const maxDishFs = Math.floor((btn.w - sprSz - 10) / Math.max(2, dish.shortName.length * 0.95));
    drawCrispText(ctx, dish.shortName, textX, btn.y + btn.h * 0.34 + dishTightShift, {
      size: Math.min(isCard ? 10 : Math.round((compactDish ? 13 : 15) * scale), Math.max(9, maxDishFs)),
      color: PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (missingMat && missingDef) {
      if (missingRefilling) {
        drawCrispText(ctx, missingDef.processingLabel, textX, btn.y + btn.h * 0.72 + Math.round(dishTightShift * 0.4), {
          size: isCard ? 8.5 : Math.round(11 * scale),
          color: missingDef.progressHi,
          stroke: PALETTE.outline,
          fontFamily,
        });
      } else {
        drawCrispText(ctx, missingDef.shortEmptyHint || missingDef.emptyHint, textX, btn.y + btn.h * 0.72 + Math.round(dishTightShift * 0.4), {
          size: isCard ? 9 : Math.round(11.5 * scale),
          color: PALETTE.coral,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    } else {
      const baseEff = getDishEffectivePrice(dish.id, (state.dishLevels && state.dishLevels[dish.id]) || 1);
      const effPrice = isHotEvent ? Math.round(baseEff * ev.priceMult) : baseEff;
      const miniSz = isCard ? 12 : Math.round(15 * scale);
      const iconsW = dish.ingredients.length * (miniSz + 2);
      const totalRowW = iconsW + (isCard ? 22 : Math.round(30 * scale));
      const startIx = Math.round(textX - totalRowW * 0.5);
      const iy = Math.round(btn.y + btn.h * 0.56 + Math.round(dishTightShift * 0.35));
      dish.ingredients.forEach((mId, mIdx) => {
        drawSprite(ctx, `mat_${mId}`, startIx + mIdx * (miniSz + 2), iy, miniSz, miniSz, assets);
      });
      drawCrispText(ctx, `¥${effPrice}`, startIx + iconsW + (isCard ? 12 : Math.round(16 * scale)), iy + miniSz * 0.52, {
        size: isCard ? 9 : Math.round(11 * scale),
        color: isHotEvent ? '#ffe885' : PALETTE.gold,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  });

  refillBtns.forEach((btn) => {
    const mat = MATERIAL_MAP[btn.targetId];
    if (!mat) return;
    const qty = state.stock[mat.id] || 0;
    const cap = state.stockCap[mat.id] || mat.baseCap;
    const task = state.refills && state.refills[mat.id];
    const isRefilling = Boolean(task && task.refilling);
    const doneFlash = Boolean(task && task.doneFlashSec > 0);
    const sprSz = isCard ? 24 : Math.round(clamp(btn.h * 0.46, 28, 44));

    if (isRefilling) {
      const pct = clamp(task.refillProgress || 0, 0, 1);
      const boostAge = state.timeSec - (task.lastTapSec || -10);
      const boostKick = boostAge >= 0 && boostAge < 0.16 ? 1 - boostAge / 0.16 : 0;

      let animX = 0;
      let animY = 0;
      if (mat.id === 'cilantro') {
        animX = Math.round(Math.sin(state.timeSec * 30) * 1.2);
        animY = Math.round(-Math.abs(Math.sin(state.timeSec * 22)) * (isCard ? 2 : 3) - boostKick * 3);
      } else if (mat.id === 'sauce') {
        animX = Math.round(Math.sin(state.timeSec * 18) * 1.5);
        animY = Math.round(Math.sin(state.timeSec * 13) * 1.5 - boostKick * 3);
      } else {
        animX = Math.round(Math.sin(state.timeSec * 14) * 2);
        animY = Math.round(-boostKick * 3);
      }

      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: mat.progressBg,
        border: boostKick > 0.2 ? PALETTE.gold : mat.progressBorder,
        highlight: mat.progressHi,
        borderSize: 3,
      });

      const washW = Math.max(4, Math.round((btn.w - 6) * pct));
      ctx.save();
      ctx.fillStyle =
        mat.id === 'cilantro'
          ? 'rgba(76, 217, 123, 0.16)'
          : mat.id === 'sauce'
          ? 'rgba(255, 112, 67, 0.18)'
          : 'rgba(89, 198, 255, 0.18)';
      ctx.fillRect(btn.x + 3, btn.y + 3, washW, btn.h - 6);
      ctx.restore();

      const sprX = btn.x + (isCard ? 4 : 7) + animX;
      const sprY = btn.y + (btn.h - sprSz) * 0.34 + animY;
      drawSprite(ctx, mat.spriteKey, sprX, sprY, sprSz, sprSz, assets);

      const textX = btn.x + sprSz + (btn.w - sprSz) * 0.52;
      drawCrispText(ctx, mat.processingLabel, textX, btn.y + btn.h * 0.27, {
        size: isCard ? 9 : Math.round(13 * scale),
        color: mat.progressHi,
        stroke: PALETTE.outline,
        fontFamily,
      });
      drawCrispText(ctx, `${Math.round(pct * 100)}% 点加速`, textX, btn.y + btn.h * 0.55, {
        size: isCard ? 8 : Math.round(10.5 * scale),
        color: '#ffe88a',
        stroke: PALETTE.outline,
        fontFamily,
      });

      const barX = btn.x + 6;
      const barW = btn.w - 12;
      const barH = isCard ? 7 : Math.round(10 * scale);
      const barY = btn.y + btn.h - barH - (isCard ? 4 : 6);
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = '#181016';
      ctx.fillRect(barX + 1, barY + 1, barW - 2, barH - 2);
      const innerW = Math.max(2, barW - 2);
      const fillW = Math.max(3, Math.round(innerW * pct));
      ctx.fillStyle = mat.progressColor;
      ctx.fillRect(barX + 1, barY + 1, fillW, barH - 2);
      ctx.fillStyle = mat.progressHi;
      ctx.fillRect(barX + 1, barY + 1, fillW, Math.max(2, Math.round((barH - 2) * 0.36)));
      ctx.fillStyle = '#fffce0';
      ctx.fillRect(barX + 1 + Math.max(0, fillW - 3), barY + 1, Math.min(3, fillW), barH - 2);

      ctx.fillStyle = 'rgba(28, 16, 24, 0.45)';
      for (let t = 1; t < cap; t++) {
        const tx = barX + 1 + Math.round((innerW * t) / cap);
        ctx.fillRect(tx, barY + 1, 1, barH - 2);
      }
      return;
    }

    const isEmpty = qty <= 0;
    const isLow = qty === 1;
    const isGuided = guideTarget && guideTarget.hitboxId === btn.id;
    const flash = state.btnFlashes[btn.id] > 0;
    const alarmPulse = isEmpty ? 0.5 + 0.5 * Math.sin(state.timeSec * 10) : isLow ? 0.5 + 0.5 * Math.sin(state.timeSec * 5) : 0;
    const shake = (flash || (isEmpty && alarmPulse > 0.65)) ? Math.round(Math.sin(state.timeSec * 32) * 2) : 0;

    drawPixelPanel(ctx, btn.x + shake, btn.y, btn.w, btn.h, {
      bg: doneFlash ? mat.progressBg : isEmpty ? (alarmPulse > 0.5 ? '#6e1b26' : '#4a151e') : isLow ? '#4a2e16' : 'rgba(32, 30, 42, 0.92)',
      border: doneFlash ? PALETTE.gold : isEmpty ? '#ff4f5e' : isGuided ? PALETTE.gold : isLow ? PALETTE.amber : mat.accent,
      highlight: doneFlash ? '#fff7b8' : isEmpty ? '#ff99a2' : mat.accent,
      borderSize: doneFlash || isEmpty || isGuided ? 3 : 2,
    });

    drawSprite(
      ctx,
      mat.spriteKey,
      btn.x + shake + (isCard ? 4 : 7),
      btn.y + (btn.h - sprSz) * 0.38,
      sprSz,
      sprSz,
      assets
    );

    const textX = btn.x + shake + sprSz + (btn.w - sprSz) * 0.52;
    const refTightShift = isGuided && btn.w < 155 ? (isCard ? 3 : 4) : 0;
    const label = isEmpty ? '点补!' : `${mat.shortName} ${qty}/${cap}`;
    drawCrispText(ctx, label, textX, btn.y + btn.h * 0.34 + refTightShift, {
      size: isCard ? 9.5 : Math.round(13.5 * scale),
      color: doneFlash ? '#fff6b8' : isEmpty ? '#fff08a' : isLow ? PALETTE.amber : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const barX = btn.x + shake + 6;
    const barW = btn.w - 12;
    const barH = isCard ? 6 : Math.round(9 * scale);
    const barY = btn.y + btn.h - barH - (isCard ? 4 : 7);
    const segGap = 2;
    const segW = Math.max(2, Math.floor((barW - segGap * (cap - 1)) / cap));
    for (let s = 0; s < cap; s++) {
      const sx = barX + s * (segW + segGap);
      ctx.fillStyle = s < qty ? (doneFlash ? mat.progressHi : isLow ? PALETTE.amber : mat.accent) : '#181016';
      ctx.fillRect(sx, barY, segW, barH);
    }
  });
}

// Feed 底部完整版暖金像素引导条（纯视觉指引，不可点击）
function drawFeedGuideStrip(ctx, state, layout, fontFamily) {
  const r = layout.feedGuideRect;
  if (!r) return;
  const canGrow = getGrowthBadgeInfo(state).show;
  const pulse = canGrow ? 0.5 + 0.5 * Math.sin(state.timeSec * 4.5) : 0;

  drawPixelPanel(ctx, r.x, r.y, r.w, r.h, {
    bg: canGrow ? 'rgba(66, 36, 16, 0.92)' : 'rgba(34, 20, 26, 0.88)',
    border: canGrow ? (pulse > 0.5 ? '#fff2a6' : PALETTE.gold) : PALETTE.amber,
    highlight: canGrow ? '#ffe88a' : '#c9823c',
    borderSize: 2,
    dropShadow: false,
  });

  drawCrispText(ctx, '▼ 点下方「进入详情」扩店 · 招人 · 4菜系12道菜', r.x + r.w * 0.5, r.y + r.h * 0.5 + 0.5, {
    size: Math.round(clamp(layout.sw * 0.031, 11.5, 15.5)),
    color: canGrow ? '#fff5b8' : PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
}

// 1 秒极简动态像素指引
function drawGuideArrow(ctx, state, layout, guideTarget, fontFamily) {
  if (!guideTarget || !guideTarget.rect) return;
  const { isCard, scale } = layout;
  const r = guideTarget.rect;
  const pulse = 0.5 + 0.5 * Math.sin(state.timeSec * 8);

  if (guideTarget.action === 'drink' || guideTarget.action === 'dish' || guideTarget.action === 'refill') {
    const arm = isCard ? 7 : Math.round(11 * scale);
    const thick = isCard ? 2 : 3;
    ctx.save();
    ctx.fillStyle = pulse > 0.4 ? '#fff6a8' : PALETTE.gold;
    ctx.fillRect(r.x + 2, r.y + 2, arm, thick);
    ctx.fillRect(r.x + 2, r.y + 2, thick, arm);
    ctx.fillRect(r.x + 2, r.y + r.h - 2 - thick, arm, thick);
    ctx.fillRect(r.x + 2, r.y + r.h - 2 - arm, thick, arm);
    ctx.fillRect(r.x + r.w - 2 - arm, r.y + r.h - 2 - thick, arm, thick);
    ctx.fillRect(r.x + r.w - 2 - thick, r.y + r.h - 2 - arm, thick, arm);
    ctx.restore();

    const tagW = isCard ? 26 : Math.round(38 * scale);
    const tagH = isCard ? 12 : Math.round(17 * scale);
    const tx = Math.round(r.x + r.w - tagW - 3);
    const ty = Math.round(r.y + 3);
    drawPixelPanel(ctx, tx, ty, tagW, tagH, {
      bg: pulse > 0.45 ? '#ffd659' : '#f0a629',
      border: PALETTE.outline,
      highlight: '#fff9cc',
      borderSize: 1,
      dropShadow: false,
    });
    drawCrispText(ctx, '点此', tx + tagW * 0.5, ty + tagH * 0.5 + 0.5, {
      size: isCard ? 8 : Math.round(10.5 * scale),
      color: PALETTE.outline,
      fontFamily,
    });
    return;
  }

  if (guideTarget.action !== 'serve') return;

  const bob = Math.round(Math.sin(state.timeSec * 8) * (isCard ? 2 : 4));
  const pillW = isCard ? 58 : Math.round(86 * scale);
  const pillH = isCard ? 15 : Math.round(22 * scale);
  const cx = clamp(r.x + r.w * 0.5, layout.box.left + pillW * 0.5 + 4, layout.box.right - pillW * 0.5 - 4);
  const py = Math.max(layout.diningY + 4, r.y - pillH - (isCard ? 4 : 8) + bob);

  drawPixelPanel(ctx, cx - pillW * 0.5, py, pillW, pillH, {
    bg: '#f5b82e',
    border: PALETTE.outline,
    highlight: '#fff5b8',
    borderSize: 2,
  });

  const ax = Math.round(cx);
  const ay = py + pillH;
  ctx.fillStyle = PALETTE.outline;
  ctx.fillRect(ax - 5, ay, 10, 3);
  ctx.fillRect(ax - 3, ay + 3, 6, 3);
  ctx.fillRect(ax - 1, ay + 6, 2, 2);
  ctx.fillStyle = '#f5b82e';
  ctx.fillRect(ax - 3, ay, 6, 3);
  ctx.fillRect(ax - 1, ay + 3, 2, 2);

  drawCrispText(ctx, guideTarget.label, cx, py + pillH * 0.5 + 0.5, {
    size: isCard ? 9.5 : Math.round(12.5 * scale),
    color: PALETTE.outline,
    fontFamily,
  });
}

// 粒子与漂浮金币/横幅战报字
function drawParticlesAndPopups(ctx, state, layout, assets, fontFamily) {
  const { isCard, scale } = layout;

  for (let i = 0; i < state.particles.length; i++) {
    const pt = state.particles[i];
    const alpha = clamp(pt.life / pt.maxLife, 0, 1);
    const sz = Math.max(2, Math.round(pt.size * (isCard ? 0.72 : scale)));
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pt.spriteKey) {
      drawSprite(ctx, pt.spriteKey, pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz, assets);
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - sz * 0.5), Math.round(pt.y - sz * 0.5), sz, sz);
    }
    ctx.restore();
  }

  for (let i = 0; i < state.popups.length; i++) {
    const pop = state.popups[i];
    const alpha = clamp(pop.life / Math.min(0.45, pop.maxLife), 0, 1);
    const fontSize = Math.round((pop.big ? (isCard ? 13 : 17) : (isCard ? 10 : 13.5)) * (isCard ? 1 : scale));
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pop.pill) {
      let units = 0;
      const str = String(pop.text);
      for (let c = 0; c < str.length; c++) {
        units += str.charCodeAt(c) > 127 ? 1.04 : 0.62;
      }
      const maxPillW = layout.sw - 12;
      const pillW = Math.min(maxPillW, Math.max(isCard ? 54 : 84, Math.round(units * fontSize + (isCard ? 12 : 20))));
      const pillH = Math.round(fontSize + (isCard ? 8 : 12));
      const px = clamp(Math.round(pop.x - pillW * 0.5), layout.box.left + 4, layout.box.right - pillW - 4);
      const py = Math.round(pop.y - pillH * 0.5);
      drawPixelPanel(ctx, px, py, pillW, pillH, {
        bg: 'rgba(22, 13, 24, 0.94)',
        border: pop.color || PALETTE.gold,
        borderSize: 2,
        dropShadow: false,
      });
      const fitFs = Math.min(fontSize, Math.max(9, Math.floor((pillW - 12) / Math.max(4, units))));
      drawCrispText(ctx, pop.text, px + pillW * 0.5, py + pillH * 0.5 + 0.5, {
        size: fitFs,
        color: pop.color || PALETTE.gold,
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else {
      drawCrispText(ctx, pop.text, pop.x, pop.y, {
        size: fontSize,
        color: pop.color || PALETTE.gold,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
    ctx.restore();
  }
}

// ==================== Full 模式专属：暂停面板 / 每日收支账本 / 5 标签「排档经营中心」 ====================

function drawPauseModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, scale } = layout;
  const cx = modalRect.x + modalRect.w * 0.5;
  const dayCfg = getDayConfig(state.day);
  const ev = state.nightEvent || getNightEventForDay(state.day);
  const badge = getGrowthBadgeInfo(state);

  const iconSz = Math.round(clamp(28 * scale, 22, 34));
  const titleY = modalRect.y + Math.round(clamp(32 * scale, 26, 40));
  drawSprite(ctx, 'fx_pause', cx - Math.round(78 * scale) - iconSz * 0.5, titleY - iconSz * 0.5, iconSz, iconSz, assets);
  drawCrispText(ctx, '营业已暂停', cx + 10, titleY + 1, {
    size: Math.round(clamp(20 * scale, 16, 22)),
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `${dayCfg.name} · ${ev.name} (${ev.shortTag})`, cx, titleY + Math.round(clamp(26 * scale, 22, 30)), {
    size: Math.round(clamp(12 * scale, 10.5, 13.5)),
    color: ev.accent,
    stroke: PALETTE.outline,
    fontFamily,
  });

  modalBtns.forEach((btn) => {
    let bg = '#3a2430';
    let border = '#8a6878';
    let highlight = null;
    let textColor = PALETTE.textLight;

    if (btn.id === 'pause_resume') {
      bg = '#246b42';
      border = PALETTE.mint;
      highlight = '#9ef5c0';
      textColor = '#f2fff7';
    } else if (btn.id === 'pause_open_shop') {
      bg = '#b86114';
      border = PALETTE.gold;
      highlight = '#ffe899';
      textColor = '#fffbe0';
    } else if (btn.id === 'pause_toggle_mute') {
      bg = state.muted ? '#4a2832' : '#1e5a6e';
      border = state.muted ? '#a87a86' : PALETTE.cyan;
      highlight = state.muted ? null : '#a8ebff';
      textColor = state.muted ? '#ffd0d8' : '#e8fbff';
    } else if (btn.id === 'pause_restart_day') {
      bg = '#523022';
      border = PALETTE.amber;
      textColor = '#ffe4b8';
    }

    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg,
      border,
      highlight,
      borderSize: 2,
    });
    drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.round(clamp(btn.h * 0.36, 12.5, 16)),
      color: textColor,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (btn.id === 'pause_open_shop' && badge.show && badge.tag) {
      drawRedPulseBadge(ctx, badge.tag, btn.x + btn.w - 4, btn.y + 2, scale, state.timeSec, fontFamily);
    }
  });
}

function drawDaySummaryModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, modalMeta, scale } = layout;
  const cx = modalRect.x + modalRect.w * 0.5;
  const dayCfg = getDayConfig(state.day);
  const stars = state.dayCoins >= dayCfg.targetCoins * 1.35 ? 3 : state.dayCoins >= dayCfg.targetCoins ? 2 : 1;
  const statusTag = stars === 3 ? '三星大卖!' : stars === 2 ? '达成目标!' : '继续加油';
  const compact = modalRect.h < 520;
  const badge = getGrowthBadgeInfo(state);

  drawCrispText(ctx, `${dayCfg.name} · 今日打烊账本`, cx, modalRect.y + Math.round((compact ? 22 : 28) * scale), {
    size: Math.round((compact ? 16 : 19) * scale),
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `${dayCfg.subtitle} · ${statusTag}`, cx, modalRect.y + Math.round((compact ? 42 : 50) * scale), {
    size: Math.round(12 * scale),
    color: stars >= 2 ? PALETTE.mint : PALETTE.textMuted,
    stroke: PALETTE.outline,
    fontFamily,
  });

  const starSz = Math.round((compact ? 22 : 28) * scale);
  const starY = modalRect.y + Math.round((compact ? 54 : 64) * scale);
  for (let i = 0; i < 3; i++) {
    const sx = cx + (i - 1) * (starSz + 8) - starSz * 0.5;
    ctx.save();
    ctx.globalAlpha = i < stars ? 1 : 0.24;
    drawSprite(ctx, 'fx_star', sx, starY, starSz, starSz, assets);
    ctx.restore();
  }

  const rows = [
    ['营业毛利', `¥${state.dayBaseRevenue}`, PALETTE.cream],
    ['小费收入', `+¥${Math.max(0, state.dayTips - (state.dayGoalBonus || 0))}`, PALETTE.cyan],
    ['每日支线', state.dayGoalBonus > 0 ? `+¥${state.dayGoalBonus} 达标` : '未达成', state.dayGoalBonus > 0 ? PALETTE.mint : PALETTE.textMuted],
    ['员工日薪', state.dayWagePaid > 0 ? `-¥${state.dayWagePaid}` : '¥0', state.dayWagePaid > 0 ? PALETTE.coral : PALETTE.textMuted],
    ['今日净赚', `¥${state.dayNetProfit} (目标 ¥${dayCfg.targetCoins})`, state.dayCoins >= dayCfg.targetCoins ? PALETTE.mint : PALETTE.amber],
    ['服务 / 完美 / 连击', `${state.dayServed}位 · ${state.dayPerfectDrinks}杯 · ×${state.dayMaxCombo}`, PALETTE.cream],
    ['店铺可用金币', `¥${state.coins}`, PALETTE.gold],
  ];

  const rowsTop = starY + starSz + (compact ? 6 : 10);
  const rowsBottom = modalMeta && modalMeta.selRect ? modalMeta.selRect.y - 8 : modalRect.y + modalRect.h - 90;
  const rowStep = Math.max(22, Math.floor((rowsBottom - rowsTop) / rows.length));
  const rowBoxH = Math.max(19, rowStep - 4);
  const fontSz = Math.round(clamp(rowBoxH * 0.5, 10.5, 13.5));

  rows.forEach(([label, val, valCol], i) => {
    const ry = rowsTop + i * rowStep;
    const isNet = i === 4;
    drawPixelPanel(ctx, modalRect.x + 16, ry, modalRect.w - 32, rowBoxH, {
      bg: isNet ? '#3b2626' : '#34202b',
      border: isNet ? PALETTE.gold : '#5e3c47',
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, label, modalRect.x + 26, ry + rowBoxH * 0.5 + 0.5, {
      size: fontSz,
      align: 'left',
      color: isNet ? PALETTE.gold : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, val, modalRect.x + modalRect.w - 26, ry + rowBoxH * 0.5 + 0.5, {
      size: fontSz,
      align: 'right',
      color: valCol,
      stroke: PALETTE.outline,
      fontFamily,
    });
  });

  if (modalMeta && modalMeta.selRect) {
    const sr = modalMeta.selRect;
    const targetDay = clamp(state.summaryTargetDay || state.day + 1, 1, Math.max(1, state.unlockedDay || 1));
    const tCfg = getDayConfig(targetDay);
    drawPixelPanel(ctx, sr.x, sr.y, sr.w, sr.h, {
      bg: '#2c1c28',
      border: '#6e4e62',
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, `选关: ${tCfg.name} · ${tCfg.subtitle}`, sr.x + sr.w * 0.5, sr.y + sr.h * 0.5 + 0.5, {
      size: Math.round(clamp(sr.h * 0.38, 10.5, 13)),
      color: PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  modalBtns.forEach((btn) => {
    const isStep = btn.kind === 'summary_day_step';
    const isPrimary = btn.kind === 'next_day';
    const isShop = btn.kind === 'open_shop';
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isStep ? '#4a3142' : isPrimary ? '#267044' : '#b86114',
      border: isStep ? PALETTE.amber : isPrimary ? PALETTE.mint : PALETTE.gold,
      highlight: isPrimary ? '#9ef5c0' : isShop ? '#ffe899' : null,
      borderSize: 2,
      dropShadow: !isStep,
    });
    const maxFs = Math.floor((btn.w - 10) / Math.max(4, btn.label.length * 0.92));
    drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.min(Math.round((isStep ? 11 : 14.5) * scale), Math.max(10, maxFs)),
      color: isShop ? '#fffbe0' : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
    if (isShop && badge.show && badge.tag) {
      drawRedPulseBadge(ctx, badge.tag, btn.x + btn.w - 2, btn.y, scale, state.timeSec, fontFamily);
    }
  });
}

function drawShopExpandTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const tier = state.shopTier || 0;
  const curTier = SHOP_TIERS[tier];
  const nextTier = SHOP_TIERS[tier + 1] || null;
  const expRect = modalMeta.expandRect;
  const expBtn = modalBtns.find((b) => b.id === 'btn_expand_shop');

  if (expRect && expBtn) {
    const canExpand = Boolean(nextTier && state.coins >= nextTier.cost);
    drawPixelPanel(ctx, expRect.x, expRect.y, expRect.w, expRect.h, {
      bg: '#382226',
      border: canExpand ? PALETTE.gold : '#7a5244',
      highlight: canExpand ? '#ffe899' : '#9c6e58',
      borderSize: 2,
      dropShadow: false,
    });

    const iconSz = Math.min(expRect.h - 14, Math.round(44 * scale));
    drawSprite(ctx, 'fx_expand', expRect.x + 8, expRect.y + (expRect.h - iconSz) * 0.5, iconSz, iconSz, assets);

    const textL = expRect.x + iconSz + 14;
    const availW = Math.max(80, expBtn.x - textL - 6);
    const titleStr = nextTier ? `扩建 Lv.${tier}→${nextTier.level} ${nextTier.name}` : `店铺扩建 Lv.3 ${curTier.name}`;
    const descStr = nextTier ? nextTier.desc : curTier.desc;
    drawCrispText(ctx, titleStr, textL, expRect.y + expRect.h * 0.34, {
      size: Math.min(Math.round(clamp(expRect.h * 0.19, 10.5, 14)), Math.max(9.5, Math.floor(availW / Math.max(8, titleStr.length * 0.85)))),
      align: 'left',
      color: PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, descStr, textL, expRect.y + expRect.h * 0.69, {
      size: Math.min(Math.round(clamp(expRect.h * 0.16, 9.5, 12.5)), Math.max(9, Math.floor(availW / Math.max(8, descStr.length * 0.8)))),
      align: 'left',
      color: PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });

    drawPixelPanel(ctx, expBtn.x, expBtn.y, expBtn.w, expBtn.h, {
      bg: !nextTier ? '#3b323d' : canExpand ? '#c96c18' : '#4a242b',
      border: !nextTier ? '#7d6c80' : canExpand ? PALETTE.gold : '#8c444d',
      borderSize: 2,
      dropShadow: false,
    });
    const expLabel = nextTier ? `扩建 ¥${nextTier.cost}` : '旗舰满级';
    drawCrispText(ctx, expLabel, expBtn.x + expBtn.w * 0.5, expBtn.y + expBtn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(expBtn.h * 0.28, 10, 13.5)), Math.max(9.5, Math.floor((expBtn.w - 8) / Math.max(4, expLabel.length * 0.72)))),
      color: !nextTier ? PALETTE.textMuted : canExpand ? '#fff9cc' : '#ff9ea6',
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  UPGRADES.forEach((upg) => {
    const btn = modalBtns.find((b) => b.id === `buy_${upg.id}`);
    if (!btn || !btn.rowRect) return;
    const rr = btn.rowRect;
    const lv = state.upgrades[upg.id] || 0;
    const isMax = lv >= upg.maxLevel;
    const cost = isMax ? 0 : upg.costs[lv];
    const canBuy = !isMax && state.coins >= cost;

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: '#311e28',
      border: canBuy ? PALETTE.mint : '#5e3d48',
      borderSize: 2,
      dropShadow: false,
    });

    const iconSz = Math.min(Math.round(rr.h * 0.44), Math.round(40 * scale));
    drawSprite(ctx, upg.spriteKey, rr.x + 8, rr.y + 8, iconSz, iconSz, assets);

    const tx = rr.x + iconSz + 13;
    drawCrispText(ctx, `${upg.name}`, tx, rr.y + Math.round(rr.h * 0.24), {
      size: Math.round(clamp(rr.h * 0.16, 10.5, 13.5)),
      align: 'left',
      color: PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, `Lv.${lv}/${upg.maxLevel}`, tx, rr.y + Math.round(rr.h * 0.46), {
      size: Math.round(clamp(rr.h * 0.14, 9.5, 12)),
      align: 'left',
      color: lv > 0 ? PALETTE.gold : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const descAvailW = Math.max(60, btn.x - rr.x - 12);
    drawCrispText(ctx, upg.desc, rr.x + 8, rr.y + rr.h - Math.round(btn.h * 0.5) - 6, {
      size: Math.min(Math.round(clamp(rr.h * 0.125, 8.5, 11)), Math.max(8, Math.floor(descAvailW / Math.max(6, upg.desc.length * 0.85)))),
      align: 'left',
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isMax ? '#3b323d' : canBuy ? '#2c7040' : '#4a242b',
      border: isMax ? '#7d6c80' : canBuy ? PALETTE.mint : '#8c444d',
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, isMax ? '已满级' : `¥${cost}`, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.round(clamp(btn.h * 0.42, 9.5, 12.5)),
      color: isMax ? PALETTE.textMuted : canBuy ? '#fff8cc' : '#ff99a2',
      stroke: PALETTE.outline,
      fontFamily,
    });
  });
}

function drawShopStaffTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const sm = modalMeta.staff;
  if (!sm) return;

  const tierCfg = SHOP_TIERS[clamp(state.shopTier || 0, 0, SHOP_TIERS.length - 1)];
  const assignedList = (state.hiredStaff || []).filter((h) => h.assigned);
  const dailyWage = assignedList.reduce((acc, h) => acc + ((STAFF_MAP[h.id] && STAFF_MAP[h.id].dailyWage) || 0), 0);
  const isSlotFull = assignedList.length >= tierCfg.staffSlots;

  // 1. 顶部：发广告招人 + 醒目在岗上限提示「在岗 X/Y · 扩店增岗位」
  drawCrispText(ctx, '发广告招人', modalMeta.contentX + 4, sm.adTitleY, {
    size: Math.round(clamp(12 * scale, 10, 13)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const slotHint = `在岗 ${assignedList.length}/${tierCfg.staffSlots} · 扩店增岗位 · 日薪¥${dailyWage}`;
  drawCrispText(ctx, slotHint, modalMeta.contentX + modalMeta.contentW - 4, sm.adTitleY, {
    size: Math.min(Math.round(clamp(11 * scale, 9, 12)), Math.max(8.5, Math.floor((modalMeta.contentW * 0.76) / Math.max(10, slotHint.length * 0.72)))),
    align: 'right',
    color: isSlotFull ? PALETTE.amber : PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });

  AD_CAMPAIGNS.forEach((ad) => {
    const btn = modalBtns.find((b) => b.id === `buy_${ad.id}`);
    if (!btn) return;
    const canBuy = state.coins >= ad.cost;
    const isActive = state.activeAdId === ad.id;
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isActive ? '#3b2e1a' : canBuy ? '#2b3347' : '#352028',
      border: isActive ? PALETTE.gold : canBuy ? ad.accent : '#6e454b',
      borderSize: 2,
      dropShadow: false,
    });

    const icSz = Math.min(20, Math.round(btn.h * 0.36));
    drawSprite(ctx, 'fx_ad', btn.x + 5, btn.y + 5, icSz, icSz, assets);
    drawCrispText(ctx, ad.name, btn.x + icSz + (btn.w - icSz) * 0.5, btn.y + btn.h * 0.28, {
      size: Math.round(clamp(btn.h * 0.21, 9.5, 12)),
      color: PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, `${ad.shortDesc}`, btn.x + btn.w * 0.5, btn.y + btn.h * 0.58, {
      size: Math.round(clamp(btn.h * 0.17, 8.5, 10.5)),
      color: ad.accent,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, `¥${ad.cost}`, btn.x + btn.w * 0.5, btn.y + btn.h * 0.84, {
      size: Math.round(clamp(btn.h * 0.19, 9.5, 11.5)),
      color: canBuy ? PALETTE.gold : '#ff99a2',
      stroke: PALETTE.outline,
      fontFamily,
    });
  });

  drawCrispText(ctx, `待招简历 (${(state.staffCandidates || []).length})`, modalMeta.contentX + 4, sm.candTitleY, {
    size: Math.round(clamp(11.5 * scale, 10, 12.5)),
    align: 'left',
    color: PALETTE.amber,
    stroke: PALETTE.outline,
    fontFamily,
  });

  if (sm.candCards.length === 0) {
    const ar = sm.candAreaRect;
    drawPixelPanel(ctx, ar.x, ar.y, ar.w, ar.h, {
      bg: '#2b1b24',
      border: '#573b46',
      borderSize: 2,
      dropShadow: false,
    });
    const allHired = (state.hiredStaff || []).length >= 8;
    drawCrispText(
      ctx,
      allHired ? '8位王牌员工已全部招齐!' : '暂无待招 · 点上方发广告刷新简历',
      ar.x + ar.w * 0.5,
      ar.y + ar.h * 0.5,
      {
        size: Math.round(clamp(12 * scale, 10.5, 13.5)),
        color: PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      }
    );
  } else {
    sm.candCards.forEach(({ id, rect }) => {
      const def = STAFF_MAP[id];
      const btn = modalBtns.find((b) => b.id === `hire_${id}`);
      if (!def || !btn) return;
      const canHire = state.coins >= def.hireCost;
      const stats = getStaffStats(id, 1);

      drawPixelPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
        bg: '#32202b',
        border: canHire ? def.accent : '#5e3d49',
        borderSize: 2,
        dropShadow: false,
      });

      const sprSz = Math.min(Math.round(rect.h * 0.32), Math.round(42 * scale));
      drawSprite(ctx, def.id, rect.x + 5, rect.y + 5, sprSz, sprSz, assets);

      const infoX = rect.x + sprSz + 8;
      drawCrispText(ctx, def.name, infoX, rect.y + Math.round(rect.h * 0.14), {
        size: Math.round(clamp(rect.h * 0.105, 10, 13)),
        align: 'left',
        color: def.accent,
        stroke: PALETTE.outline,
        fontFamily,
      });
      drawCrispText(ctx, `日薪¥${def.dailyWage}`, infoX, rect.y + Math.round(rect.h * 0.28), {
        size: Math.round(clamp(rect.h * 0.085, 8.5, 10.5)),
        align: 'left',
        color: PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      });

      drawCrispText(ctx, def.specialty, rect.x + rect.w * 0.5, rect.y + Math.round(rect.h * 0.46), {
        size: Math.min(Math.round(clamp(rect.h * 0.085, 8.5, 10.5)), Math.max(8, Math.floor((rect.w - 8) / Math.max(6, def.specialty.length)))),
        color: PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
      drawCrispText(
        ctx,
        `料${stats.cooking} 上${stats.serving} 备${stats.prep} 魅${stats.charm}`,
        rect.x + rect.w * 0.5,
        rect.y + Math.round(rect.h * 0.62),
        {
          size: Math.round(clamp(Math.min(rect.h * 0.082, rect.w * 0.082), 8, 10.5)),
          color: PALETTE.cyan,
          stroke: PALETTE.outline,
          fontFamily,
        }
      );

      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: canHire ? '#2c7040' : '#4a242b',
        border: canHire ? PALETTE.mint : '#8c444d',
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, `雇佣 ¥${def.hireCost}`, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
        size: Math.round(clamp(btn.h * 0.4, 9, 12)),
        color: canHire ? '#fff9cc' : '#ff99a2',
        stroke: PALETTE.outline,
        fontFamily,
      });
    });
  }

  // 3. 底部：已雇员工管理（清晰状态徽章 ●在岗 / ○休息 + 反义动作按钮 调休 / 点上岗，绝无反转陷阱！）
  drawCrispText(ctx, `已雇员工 (${(state.hiredStaff || []).length}) · 状态与培训`, modalMeta.contentX + 4, sm.hiredTitleY, {
    size: Math.round(clamp(11.5 * scale, 10, 12.5)),
    align: 'left',
    color: PALETTE.mint,
    stroke: PALETTE.outline,
    fontFamily,
  });

  if (sm.hiredRows.length === 0) {
    const hr = sm.hiredAreaRect;
    drawPixelPanel(ctx, hr.x, hr.y, hr.w, hr.h, {
      bg: '#2b1b24',
      border: '#573b46',
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, '点击上方雇佣首位帮手，员工会在店内自动干活!', hr.x + hr.w * 0.5, hr.y + hr.h * 0.5, {
      size: Math.round(clamp(11.5 * scale, 10, 13)),
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  } else {
    sm.hiredRows.forEach(({ entry, rect }) => {
      const def = STAFF_MAP[entry.id];
      const toggleBtn = modalBtns.find((b) => b.id === `toggle_${entry.id}`);
      const trainBtn = modalBtns.find((b) => b.id === `train_${entry.id}`);
      if (!def || !toggleBtn || !trainBtn) return;

      const stats = getStaffStats(entry.id, entry.level);
      const isMax = entry.level >= MAX_STAFF_LEVEL;
      const trainCost = getStaffTrainCost(entry.id, entry.level);
      const canTrain = !isMax && state.coins >= trainCost;

      drawPixelPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
        bg: entry.assigned ? '#253330' : '#2c1c25',
        border: entry.assigned ? PALETTE.mint : '#5a3d47',
        borderSize: 2,
        dropShadow: false,
      });

      const sprSz = Math.min(rect.h - 10, Math.round(42 * scale));
      drawSprite(ctx, def.id, rect.x + 6, rect.y + (rect.h - sprSz) * 0.5, sprSz, sprSz, assets);

      const lx = rect.x + sprSz + 10;
      const availInfoW = Math.max(80, toggleBtn.x - lx - 6);

      // 清晰醒目状态徽章 ●在岗 (亮绿) / ○休息 (暗灰) 放在标题最前面！
      const badgeW = Math.round(clamp(rect.h * 0.85, 42, 54));
      const badgeH = Math.round(clamp(rect.h * 0.3, 15, 20));
      const badgeY = rect.y + Math.round(rect.h * 0.28 - badgeH * 0.5);
      drawPixelPanel(ctx, lx, badgeY, badgeW, badgeH, {
        bg: entry.assigned ? '#195436' : '#3a2d36',
        border: entry.assigned ? '#5ee39a' : '#7a6875',
        borderSize: 1,
        dropShadow: false,
      });
      drawCrispText(ctx, entry.assigned ? '●在岗' : '○休息', lx + badgeW * 0.5, badgeY + badgeH * 0.5 + 0.5, {
        size: Math.round(clamp(badgeH * 0.56, 8.5, 11)),
        color: entry.assigned ? '#a6ffc4' : '#b8a4b0',
        stroke: PALETTE.outline,
        fontFamily,
      });

      const nameX = lx + badgeW + 5;
      const nameAvailW = Math.max(46, toggleBtn.x - nameX - 4);
      const titleStr = `${def.name} Lv.${entry.level}`;
      drawCrispText(ctx, titleStr, nameX, rect.y + Math.round(rect.h * 0.28), {
        size: Math.min(Math.round(clamp(rect.h * 0.2, 9.5, 13)), Math.max(8.5, Math.floor(nameAvailW / Math.max(5, titleStr.length * 0.78)))),
        align: 'left',
        color: entry.assigned ? PALETTE.gold : PALETTE.textLight,
        stroke: PALETTE.outline,
        fontFamily,
      });

      const statStr = `料${stats.cooking} 上${stats.serving} 备${stats.prep} 魅${stats.charm}·薪¥${def.dailyWage}`;
      const statMaxFs = Math.floor(availInfoW / Math.max(10, statStr.length * 0.66));
      drawCrispText(ctx, statStr, lx, rect.y + Math.round(rect.h * 0.72), {
        size: Math.round(clamp(Math.min(rect.h * 0.165, statMaxFs), 8, 11)),
        align: 'left',
        color: PALETTE.cyan,
        stroke: PALETTE.outline,
        fontFamily,
      });

      // 明确操作按钮：在岗 -> 「调休」(暗琥珀)，休息且有空位 -> 「立即上岗」(亮绿)，休息且满编 -> 「替换上岗」(醒目橙，绝不灰掉！)
      const isSwapAction = !entry.assigned && isSlotFull;
      const toggleLabel = entry.assigned ? '调休' : isSwapAction ? '替换上岗' : '立即上岗';
      drawPixelPanel(ctx, toggleBtn.x, toggleBtn.y, toggleBtn.w, toggleBtn.h, {
        bg: entry.assigned ? '#52342c' : isSwapAction ? '#b85c14' : '#226e44',
        border: entry.assigned ? '#d49a6a' : isSwapAction ? PALETTE.amber : PALETTE.mint,
        highlight: entry.assigned ? null : isSwapAction ? '#ffe0a3' : '#9ef5c0',
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, toggleLabel, toggleBtn.x + toggleBtn.w * 0.5, toggleBtn.y + toggleBtn.h * 0.5 + 0.5, {
        size: Math.round(clamp(Math.min(toggleBtn.h * 0.36, (toggleBtn.w - 6) / Math.max(2.5, toggleLabel.length * 1.04)), 8.5, 12)),
        color: entry.assigned ? '#ffe0c2' : isSwapAction ? '#fff8de' : '#e8fff2',
        stroke: PALETTE.outline,
        fontFamily,
      });

      // 培训升级按钮
      drawPixelPanel(ctx, trainBtn.x, trainBtn.y, trainBtn.w, trainBtn.h, {
        bg: isMax ? '#3b323d' : canTrain ? '#7d4c14' : '#4a242b',
        border: isMax ? '#7d6c80' : canTrain ? PALETTE.gold : '#8c444d',
        borderSize: 2,
        dropShadow: false,
      });
      if (!isMax) {
        const tiSz = Math.min(14, Math.round(trainBtn.h * 0.44));
        drawSprite(ctx, 'fx_train', trainBtn.x + 4, trainBtn.y + (trainBtn.h - tiSz) * 0.5, tiSz, tiSz, assets);
        const tLabel = `培训¥${trainCost}`;
        drawCrispText(ctx, tLabel, trainBtn.x + tiSz + 3 + (trainBtn.w - tiSz - 5) * 0.5, trainBtn.y + trainBtn.h * 0.5 + 0.5, {
          size: Math.round(clamp(Math.min(trainBtn.h * 0.32, (trainBtn.w - tiSz - 6) / Math.max(4.5, tLabel.length * 0.68)), 8, 11.5)),
          color: canTrain ? '#fff8cc' : '#ff99a2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      } else {
        drawCrispText(ctx, '已满级', trainBtn.x + trainBtn.w * 0.5, trainBtn.y + trainBtn.h * 0.5 + 0.5, {
          size: Math.round(clamp(trainBtn.h * 0.36, 9.5, 11.5)),
          color: PALETTE.textMuted,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    });

    if (sm.totalPages > 1) {
      drawCrispText(ctx, `第 ${sm.curPage + 1}/${sm.totalPages} 页`, modalMeta.contentX + modalMeta.contentW * 0.5, sm.pagerY, {
        size: 11,
        color: PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      });
      ['staff_page_prev', 'staff_page_next'].forEach((pid) => {
        const pb = modalBtns.find((b) => b.id === pid);
        if (!pb) return;
        drawPixelPanel(ctx, pb.x, pb.y, pb.w, pb.h, {
          bg: '#3f2a38',
          border: PALETTE.amber,
          borderSize: 2,
          dropShadow: false,
        });
        drawCrispText(ctx, pb.label, pb.x + pb.w * 0.5, pb.y + pb.h * 0.5 + 0.5, {
          size: 11,
          color: PALETTE.cream,
          stroke: PALETTE.outline,
          fontFamily,
        });
      });
    }
  }
}

function drawShopDishesTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const dm = modalMeta.dishes;
  if (!dm) return;

  const unlockedSet = new Set(state.unlockedDishes || DEFAULT_UNLOCKED_DISHES);
  const activeCount = (state.activeMenuDishes || DEFAULT_UNLOCKED_DISHES).length;
  const ev = state.nightEvent || getNightEventForDay(state.day);

  // 1. 顶部今日上架菜单提示条
  const ir = dm.infoRect;
  drawCrispText(ctx, `今日菜单已上架 ${activeCount}/${MAX_ACTIVE_MENU_DISHES} 道`, ir.x + 2, ir.y + ir.h * 0.5, {
    size: Math.round(clamp(12 * scale, 10, 13.5)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const hotHint = ev && ev.cuisineBonus && CUISINE_MAP[ev.cuisineBonus]
    ? `今日热销:${ev.shortTag}`
    : `${ev.name} · ${ev.shortTag}`;
  drawCrispText(ctx, hotHint, ir.x + ir.w - 2, ir.y + ir.h * 0.5, {
    size: Math.round(clamp(11 * scale, 9, 12.5)),
    align: 'right',
    color: ev.accent,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 2. 4 个菜系小筛选条（烧烤 / 主食 / 粉面 / 海鲜）
  CUISINES.forEach((c) => {
    const btn = modalBtns.find((b) => b.id === `filter_${c.id}`);
    if (!btn) return;
    const isSel = dm.selectedCuisine === c.id;
    const isHot = Boolean(ev && ev.cuisineBonus === c.id);
    const totalInCuisine = DISHES.filter((d) => d.cuisine === c.id).length;
    const unlockedInCuisine = DISHES.filter((d) => d.cuisine === c.id && unlockedSet.has(d.id)).length;
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isSel ? c.bg : '#2d1c26',
      border: isSel ? c.accent : isHot ? PALETTE.gold : '#5c404d',
      highlight: isSel ? '#ffe8b8' : null,
      borderSize: isSel ? 2 : 1,
      dropShadow: false,
    });
    drawCrispText(ctx, `${c.name}${unlockedInCuisine}/${totalInCuisine}`, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.round(clamp(btn.h * 0.36, 9.5, 12.5)),
      color: isSel ? '#fff9d6' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    if (isHot) {
      drawRedPulseBadge(ctx, '热', btn.x + btn.w - 2, btn.y, scale * 0.85, state.timeSec, fontFamily);
    }
  });

  // 3. 当前菜系 3 道菜宽敞大卡（清晰展示精灵、售价、原料、在售/未售徽章 + 上架/下架 & 强化/解锁按钮）
  dm.rows.forEach(({ dish, rect: rr, isUnlocked, isListed }) => {
    const lv = (state.dishLevels && state.dishLevels[dish.id]) || 1;
    const isMax = isUnlocked && lv >= MAX_DISH_LEVEL;
    const cost = !isUnlocked ? dish.unlockCost : isMax ? 0 : dish.upgradeCosts[lv - 1];
    const canAct = !isMax && state.coins >= cost;
    const effPrice = getDishEffectivePrice(dish.id, lv);

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: isListed ? '#2b332c' : isUnlocked ? '#332029' : '#251923',
      border: isListed ? PALETTE.mint : canAct ? PALETTE.gold : '#593c48',
      borderSize: 2,
      dropShadow: false,
    });

    const sprSz = Math.min(Math.round(rr.h * 0.68), Math.round(56 * scale));
    const sprX = rr.x + 8;
    const sprY = rr.y + Math.round((rr.h - sprSz) * 0.5);
    ctx.save();
    if (!isUnlocked) ctx.globalAlpha = 0.65;
    drawSprite(ctx, dish.spriteKey, sprX, sprY, sprSz, sprSz, assets);
    ctx.restore();
    if (!isUnlocked) {
      const lkSz = Math.round(sprSz * 0.45);
      drawSprite(ctx, 'fx_lock', sprX + sprSz - lkSz, sprY + sprSz - lkSz, lkSz, lkSz, assets);
    }

    const tx = sprX + sprSz + 10;
    const firstBtn = modalBtns.find((b) => b.id === (isUnlocked ? `menu_${dish.id}` : `unlock_${dish.id}`));
    const availInfoW = Math.max(70, (firstBtn ? firstBtn.x : rr.x + rr.w - 90) - tx - 6);

    // 状态小徽章（在售 / 未售 / 未解锁）+ 菜名
    const stText = isListed ? '在售' : isUnlocked ? '未售' : '未解锁';
    const stW = Math.round(clamp(stText.length * 10 + 10, 30, 44));
    const stH = Math.round(clamp(rr.h * 0.22, 15, 20));
    const stY = rr.y + Math.round(rr.h * 0.24 - stH * 0.5);
    drawPixelPanel(ctx, tx, stY, stW, stH, {
      bg: isListed ? '#195436' : isUnlocked ? '#3d3038' : '#4a212a',
      border: isListed ? '#5ee39a' : isUnlocked ? '#8a7280' : '#a84e5e',
      borderSize: 1,
      dropShadow: false,
    });
    drawCrispText(ctx, stText, tx + stW * 0.5, stY + stH * 0.5 + 0.5, {
      size: Math.round(clamp(stH * 0.56, 8.5, 10.5)),
      color: isListed ? '#a6ffc4' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const nameX = tx + stW + 5;
    drawCrispText(ctx, dish.name, nameX, rr.y + Math.round(rr.h * 0.24), {
      size: Math.min(Math.round(clamp(rr.h * 0.17, 11, 14.5)), Math.max(9.5, Math.floor((availInfoW - stW - 4) / Math.max(4, dish.name.length * 0.92)))),
      align: 'left',
      color: isUnlocked ? PALETTE.textLight : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    drawCrispText(
      ctx,
      isUnlocked ? `Lv.${lv}/${MAX_DISH_LEVEL} · 售价¥${effPrice}` : `售价¥${dish.price} · 需先解锁`,
      tx,
      rr.y + Math.round(rr.h * 0.52),
      {
        size: Math.round(clamp(rr.h * 0.14, 9.5, 12.5)),
        align: 'left',
        color: PALETTE.gold,
        stroke: PALETTE.outline,
        fontFamily,
      }
    );

    const miniSz = Math.min(18, Math.round(rr.h * 0.22));
    const matY = rr.y + Math.round(rr.h * 0.78 - miniSz * 0.5);
    dish.ingredients.forEach((mId, mIdx) => {
      drawSprite(ctx, `mat_${mId}`, tx + mIdx * (miniSz + 4), matY, miniSz, miniSz, assets);
    });
    const cookSec = (dish.cookMs / 1000).toFixed(1);
    drawCrispText(ctx, `${cookSec}s`, tx + dish.ingredients.length * (miniSz + 4) + 6, matY + miniSz * 0.5, {
      size: Math.round(clamp(rr.h * 0.125, 9, 11)),
      align: 'left',
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (!isUnlocked) {
      const unlockBtn = modalBtns.find((b) => b.id === `unlock_${dish.id}`);
      if (unlockBtn) {
        drawPixelPanel(ctx, unlockBtn.x, unlockBtn.y, unlockBtn.w, unlockBtn.h, {
          bg: canAct ? '#b86218' : '#4a242b',
          border: canAct ? PALETTE.gold : '#8c444d',
          borderSize: 2,
          dropShadow: false,
        });
        drawCrispText(ctx, `解锁 ¥${cost}`, unlockBtn.x + unlockBtn.w * 0.5, unlockBtn.y + unlockBtn.h * 0.5 + 0.5, {
          size: Math.round(clamp(unlockBtn.h * 0.36, 9.5, 13)),
          color: canAct ? '#fff9cc' : '#ff99a2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    } else {
      const menuBtn = modalBtns.find((b) => b.id === `menu_${dish.id}`);
      const upgBtn = modalBtns.find((b) => b.id === `upgrade_${dish.id}`);
      if (menuBtn) {
        drawPixelPanel(ctx, menuBtn.x, menuBtn.y, menuBtn.w, menuBtn.h, {
          bg: isListed ? '#52342c' : '#226e44',
          border: isListed ? '#d49a6a' : PALETTE.mint,
          borderSize: 2,
          dropShadow: false,
        });
        drawCrispText(ctx, isListed ? '下架' : '上架', menuBtn.x + menuBtn.w * 0.5, menuBtn.y + menuBtn.h * 0.5 + 0.5, {
          size: Math.round(clamp(menuBtn.h * 0.36, 9.5, 12.5)),
          color: isListed ? '#ffe0c2' : '#e8fff2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
      if (upgBtn) {
        drawPixelPanel(ctx, upgBtn.x, upgBtn.y, upgBtn.w, upgBtn.h, {
          bg: isMax ? '#3b323d' : canAct ? '#2c7040' : '#4a242b',
          border: isMax ? '#7d6c80' : canAct ? PALETTE.mint : '#8c444d',
          borderSize: 2,
          dropShadow: false,
        });
        const actText = isMax ? '已满级' : `强化¥${cost}`;
        drawCrispText(ctx, actText, upgBtn.x + upgBtn.w * 0.5, upgBtn.y + upgBtn.h * 0.5 + 0.5, {
          size: Math.min(Math.round(clamp(upgBtn.h * 0.35, 9, 12.5)), Math.max(8.5, Math.floor((upgBtn.w - 6) / Math.max(4, actText.length * 0.68)))),
          color: isMax ? PALETTE.textMuted : canAct ? '#fff9cc' : '#ff99a2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    }
  });
}

function drawShopDaysTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta } = layout;
  const unlockedDay = state.unlockedDay || 1;

  modalBtns.forEach((btn) => {
    if (btn.kind !== 'select_day' || btn.isEndlessBtn) return;
    const dCfg = btn.dayCfg;
    const isUnlocked = dCfg.day <= unlockedDay;
    const isCurrent = dCfg.day === state.day;
    const stars = (state.dayStars && state.dayStars[String(dCfg.day)]) || 0;

    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isCurrent ? '#4d321c' : isUnlocked ? '#33202b' : '#22161f',
      border: isCurrent ? PALETTE.gold : isUnlocked ? '#8a5d66' : '#47303c',
      borderSize: isCurrent ? 3 : 2,
      dropShadow: false,
    });

    if (!isUnlocked) {
      const lkSz = Math.min(20, Math.round(btn.h * 0.34));
      drawSprite(ctx, 'fx_lock', btn.x + btn.w - lkSz - 4, btn.y + 4, lkSz, lkSz, assets);
    }

    drawCrispText(ctx, dCfg.name, btn.x + btn.w * 0.5, btn.y + btn.h * 0.24, {
      size: Math.round(clamp(btn.h * 0.21, 10, 13)),
      color: isCurrent ? PALETTE.gold : isUnlocked ? PALETTE.textLight : '#8c7580',
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, dCfg.subtitle, btn.x + btn.w * 0.5, btn.y + btn.h * 0.52, {
      size: Math.round(clamp(btn.h * 0.165, 8.5, 11)),
      color: isUnlocked ? PALETTE.cream : '#6e5c66',
      stroke: PALETTE.outline,
      fontFamily,
    });
    const starStr = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : `目标¥${dCfg.targetCoins}`;
    drawCrispText(ctx, starStr, btn.x + btn.w * 0.5, btn.y + btn.h * 0.79, {
      size: Math.round(clamp(btn.h * 0.165, 8.5, 11)),
      color: stars > 0 ? PALETTE.gold : isUnlocked ? PALETTE.amber : '#5e4c56',
      stroke: PALETTE.outline,
      fontFamily,
    });
  });

  const er = modalMeta.endlessRect;
  if (er) {
    const endlessUnlocked = unlockedDay > DAYS.length;
    const endlessDay = Math.max(DAYS.length + 1, unlockedDay);
    const eCfg = getDayConfig(endlessDay);
    drawPixelPanel(ctx, er.x, er.y, er.w, er.h, {
      bg: endlessUnlocked ? '#3d244a' : '#251822',
      border: endlessUnlocked ? PALETTE.purple : '#523b4a',
      highlight: endlessUnlocked ? '#e0c4ff' : null,
      borderSize: 2,
      dropShadow: false,
    });

    if (!endlessUnlocked) {
      const lkSz = Math.min(24, Math.round(er.h * 0.45));
      drawSprite(ctx, 'fx_lock', er.x + 12, er.y + (er.h - lkSz) * 0.5, lkSz, lkSz, assets);
      drawCrispText(ctx, '通关第12天解锁无尽夜宵模式', er.x + er.w * 0.5 + 10, er.y + er.h * 0.5, {
        size: Math.round(clamp(er.h * 0.24, 11, 14)),
        color: PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else {
      drawCrispText(ctx, `${eCfg.subtitle} (目标¥${eCfg.targetCoins})`, er.x + 14, er.y + er.h * 0.5, {
        size: Math.round(clamp(er.h * 0.23, 10.5, 13.5)),
        align: 'left',
        color: PALETTE.gold,
        stroke: PALETTE.outline,
        fontFamily,
      });
      drawCrispText(ctx, `挑战无尽第${endlessDay}天`, er.x + er.w - 14, er.y + er.h * 0.5, {
        size: Math.round(clamp(er.h * 0.23, 10.5, 13.5)),
        align: 'right',
        color: PALETTE.mint,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  }
}

function drawShopDexTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const dm = modalMeta.dex;
  if (!dm) return;

  const seenSet = new Set(state.seenCustomers || []);
  const claimedDex = new Set(state.claimedDexMilestones || []);
  const claimedAch = new Set(state.claimedAchievements || []);

  // 1. 食客图鉴标题 + 3 档里程碑领奖按钮（10/20/30 人一键领奖）
  drawCrispText(ctx, `食客图鉴 ${seenSet.size}/${CUSTOMERS.length}`, modalMeta.contentX + 2, dm.dexTitleY, {
    size: Math.round(clamp(12 * scale, 10, 13.5)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });

  DEX_MILESTONES.forEach((m) => {
    const btn = modalBtns.find((b) => b.id === `claim_${m.id}`);
    if (!btn) return;
    const isClaimed = claimedDex.has(m.id);
    const isReady = seenSet.size >= m.count && !isClaimed;
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isClaimed ? '#29332d' : isReady ? '#b86214' : '#2e1e28',
      border: isClaimed ? '#567862' : isReady ? PALETTE.gold : '#5c3f4c',
      highlight: isReady ? '#ffe899' : null,
      borderSize: isReady ? 2 : 1,
      dropShadow: false,
    });
    const txt = isClaimed ? `${m.label}已领` : isReady ? `领¥${m.reward}` : `${m.label}¥${m.reward}`;
    drawCrispText(ctx, txt, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(btn.h * 0.38, 8.5, 11)), Math.max(8, Math.floor((btn.w - 4) / Math.max(4, txt.length * 0.68)))),
      color: isClaimed ? '#8ab59a' : isReady ? '#fffbe0' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  });

  // 2. 6×5 = 30 位食客造访像素网格
  const gr = dm.dexGridRect;
  drawPixelPanel(ctx, gr.x, gr.y, gr.w, gr.h, {
    bg: '#23141e',
    border: '#5c3f4d',
    borderSize: 2,
    dropShadow: false,
  });
  const cols = 6;
  const rows = 5;
  const pad = 4;
  const gap = 3;
  const cellW = Math.floor((gr.w - pad * 2 - gap * (cols - 1)) / cols);
  const cellH = Math.floor((gr.h - pad * 2 - gap * (rows - 1)) / rows);

  for (let i = 0; i < CUSTOMERS.length; i++) {
    const cust = CUSTOMERS[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = gr.x + pad + col * (cellW + gap);
    const cy = gr.y + pad + row * (cellH + gap);
    const seen = seenSet.has(cust.id);

    ctx.fillStyle = seen ? (cust.isVip ? '#4a2a1e' : '#33212c') : '#1a1017';
    ctx.fillRect(cx, cy, cellW, cellH);
    ctx.fillStyle = seen ? (cust.isVip ? PALETTE.gold : '#6b4d5a') : '#382532';
    ctx.fillRect(cx, cy, cellW, 1);
    ctx.fillRect(cx, cy + cellH - 1, cellW, 1);

    if (seen) {
      const sprSz = Math.min(cellW - 4, cellH - 2);
      drawSprite(ctx, cust.id, cx + (cellW - sprSz) * 0.5, cy + (cellH - sprSz) * 0.5, sprSz, sprSz, assets);
    } else {
      drawCrispText(ctx, '?', cx + cellW * 0.5, cy + cellH * 0.5 + 0.5, {
        size: Math.round(clamp(cellH * 0.48, 9, 13)),
        color: '#5c4654',
        fontFamily,
      });
    }
  }

  // 3. 下半区：10 项经营成就 + 一键领奖按钮
  const completedCount = ACHIEVEMENTS.filter((a) => isAchievementCompleted(a.id, state)).length;
  drawCrispText(ctx, `经营成就 ${completedCount}/${ACHIEVEMENTS.length}`, modalMeta.contentX + 2, dm.achTitleY, {
    size: Math.round(clamp(12 * scale, 10, 13.5)),
    align: 'left',
    color: PALETTE.mint,
    stroke: PALETTE.outline,
    fontFamily,
  });

  const claimAllBtn = modalBtns.find((b) => b.id === 'btn_claim_all_rewards');
  if (claimAllBtn) {
    drawPixelPanel(ctx, claimAllBtn.x, claimAllBtn.y, claimAllBtn.w, claimAllBtn.h, {
      bg: '#c96c18',
      border: PALETTE.gold,
      highlight: '#ffe899',
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, '一键领奖', claimAllBtn.x + claimAllBtn.w * 0.5, claimAllBtn.y + claimAllBtn.h * 0.5 + 0.5, {
      size: Math.round(clamp(claimAllBtn.h * 0.44, 9.5, 12)),
      color: '#fffbe0',
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  dm.achRows.forEach(({ ach, rect: rr }) => {
    const btn = modalBtns.find((b) => b.id === `claim_${ach.id}`);
    const isDone = isAchievementCompleted(ach.id, state);
    const isClaimed = claimedAch.has(ach.id);
    const isReady = isDone && !isClaimed;

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: isReady ? '#382c1c' : isClaimed ? '#242e28' : '#2d1c26',
      border: isReady ? PALETTE.gold : isClaimed ? '#4e735c' : '#573b46',
      borderSize: 2,
      dropShadow: false,
    });

    const icSz = Math.min(rr.h - 10, Math.round(30 * scale));
    ctx.save();
    if (!isDone) ctx.globalAlpha = 0.4;
    drawSprite(ctx, 'fx_trophy', rr.x + 6, rr.y + (rr.h - icSz) * 0.5, icSz, icSz, assets);
    ctx.restore();

    const tx = rr.x + icSz + 12;
    const availW = Math.max(80, (btn ? btn.x : rr.x + rr.w - 80) - tx - 6);
    drawCrispText(ctx, ach.name, tx, rr.y + Math.round(rr.h * 0.32), {
      size: Math.round(clamp(rr.h * 0.28, 10, 13)),
      align: 'left',
      color: isReady ? PALETTE.gold : isDone ? PALETTE.mint : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, ach.desc, tx, rr.y + Math.round(rr.h * 0.72), {
      size: Math.min(Math.round(clamp(rr.h * 0.22, 8.5, 11)), Math.max(8, Math.floor(availW / Math.max(8, ach.desc.length * 0.92)))),
      align: 'left',
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (btn) {
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: isClaimed ? '#293830' : isReady ? '#267044' : '#3a242e',
        border: isClaimed ? '#567862' : isReady ? PALETTE.mint : '#6b4956',
        borderSize: 2,
        dropShadow: false,
      });
      const bTxt = isClaimed ? '已领' : isReady ? `领¥${ach.reward}` : `¥${ach.reward}`;
      drawCrispText(ctx, bTxt, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
        size: Math.round(clamp(btn.h * 0.4, 9.5, 12)),
        color: isClaimed ? '#8ab59a' : isReady ? '#fffbe0' : PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  });

  if (dm.totalPages > 1) {
    drawCrispText(ctx, `第 ${dm.curPage + 1}/${dm.totalPages} 页`, modalMeta.contentX + modalMeta.contentW * 0.5, dm.pagerY, {
      size: 10.5,
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    ['ach_page_prev', 'ach_page_next'].forEach((pid) => {
      const pb = modalBtns.find((b) => b.id === pid);
      if (!pb) return;
      drawPixelPanel(ctx, pb.x, pb.y, pb.w, pb.h, {
        bg: '#3f2a38',
        border: PALETTE.amber,
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, pb.label, pb.x + pb.w * 0.5, pb.y + pb.h * 0.5 + 0.5, {
        size: 10.5,
        color: PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
    });
  }
}

function drawFullOverlay(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, modalMeta, scale } = layout;
  if (!modalRect) return;

  ctx.save();
  ctx.fillStyle = 'rgba(12, 8, 16, 0.76)';
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.restore();

  drawPixelPanel(ctx, modalRect.x, modalRect.y, modalRect.w, modalRect.h, {
    bg: '#261720',
    border: PALETTE.gold,
    highlight: '#ffe89c',
    borderSize: 3,
  });

  if (state.phase === 'paused') {
    drawPauseModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  if (state.phase === 'day_summary') {
    drawDaySummaryModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  if (state.phase === 'shop' && modalMeta) {
    const hy = modalRect.y + modalMeta.headerH * 0.5 + 2;
    drawCrispText(ctx, '排档经营中心', modalRect.x + 14, hy, {
      size: Math.round(clamp(17 * scale, 13.5, 19)),
      align: 'left',
      color: PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, `可用金币 ¥${state.coins}`, modalRect.x + modalRect.w - 14, hy, {
      size: Math.round(clamp(13 * scale, 11, 15)),
      align: 'right',
      color: PALETTE.mint,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const claimableCount = getClaimableRewardCount(state);
    modalBtns.forEach((btn) => {
      if (btn.kind !== 'shop_tab') return;
      const active = btn.targetId === modalMeta.activeTab;
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: active ? '#8f4718' : '#35222d',
        border: active ? PALETTE.gold : '#664552',
        highlight: active ? '#ffe28a' : null,
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
        size: Math.round(clamp(btn.h * 0.36, 10, 13.5)),
        color: active ? '#fff8cc' : PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      });
      if (btn.targetId === 'dex' && claimableCount > 0) {
        drawRedPulseBadge(ctx, `${claimableCount}`, btn.x + btn.w - 2, btn.y, scale * 0.85, state.timeSec, fontFamily);
      }
    });

    if (modalMeta.activeTab === 'expand') {
      drawShopExpandTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'staff') {
      drawShopStaffTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'dishes') {
      drawShopDishesTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'days') {
      drawShopDaysTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'dex') {
      drawShopDexTab(ctx, state, layout, assets, fontFamily);
    }

    const closeBtn = modalBtns.find((b) => b.kind === 'close_shop');
    if (closeBtn) {
      drawPixelPanel(ctx, closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, {
        bg: '#c4621c',
        border: PALETTE.gold,
        highlight: '#ffdf85',
        borderSize: 2,
      });
      drawCrispText(ctx, closeBtn.label, closeBtn.x + closeBtn.w * 0.5, closeBtn.y + closeBtn.h * 0.5 + 0.5, {
        size: Math.round(clamp(closeBtn.h * 0.36, 13, 16)),
        color: PALETTE.textLight,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  }
}

// 统一核心渲染主入口
export function renderGame(ctx, state, width, height, safeBox, assets, guideTarget) {
  if (!ctx || width <= 0 || height <= 0) return null;

  const layout = computeLayout(state.mode, width, height, safeBox, state);
  const fontFamily = (assets && assets.fontFamily) || state.fontFamily || 'sans-serif';

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;

  const bgReady = drawBackground(ctx, state, layout, assets);
  drawLanternLighting(ctx, state, layout, assets, bgReady);
  drawHud(ctx, state, layout, assets, fontFamily);
  drawDoorwayQueue(ctx, state, layout, assets, fontFamily);
  drawSeatsAndCustomers(ctx, state, layout, assets, fontFamily, guideTarget);
  drawStaffActors(ctx, state, layout, assets, fontFamily);
  drawChef(ctx, state, layout, assets);
  drawCounterAndStoves(ctx, state, layout, assets, fontFamily, guideTarget, bgReady);
  drawKitchenDeck(ctx, state, layout, assets, fontFamily, guideTarget);

  if (layout.isFeed && layout.feedGuideRect) {
    drawFeedGuideStrip(ctx, state, layout, fontFamily);
  }

  drawParticlesAndPopups(ctx, state, layout, assets, fontFamily);

  if (state.phase === 'playing' && guideTarget) {
    drawGuideArrow(ctx, state, layout, guideTarget, fontFamily);
  }

  if (layout.isFull && (state.phase === 'paused' || state.phase === 'day_summary' || state.phase === 'shop')) {
    drawFullOverlay(ctx, state, layout, assets, fontFamily);
  }

  ctx.restore();
  return layout;
}
