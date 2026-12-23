// 深夜像素排档：终极版 v4.0 — 高精度伪像素统一渲染器、动态光影天气与 1080×1920 高清海报渲染器（零平台耦合）
// 60fps 零逐帧 createLinearGradient / createRadialGradient / shadowBlur；预烘 64×64 径向柔光印章 + 整数像素防糊边

import {
  APP_VERSION,
  UPDATE_NOTES,
  DEFAULT_LAYOUT_SETTINGS,
  LAYOUT_DENSITY_OPTIONS,
  LAYOUT_ORDER_OPTIONS,
  LAYOUT_TRASH_OPTIONS,
  SIGNATURE_DISH_PRICE_MULT,
  GOLDEN_COOK_CONFIG,
  CRITIC_CONFIG,
  PALETTE,
  MODE_PROFILES,
  MAX_ACTIVE_MENU_DISHES,
  CLEAN_BOWL_TIP,
  FEVER_CONFIG,
  MATERIAL_MAP,
  DRINKS,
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
  resolveDishDef,
  resolveOrderItemDef,
  getDisplayShopName,
  DEX_MILESTONES,
  ACHIEVEMENTS,
  isAchievementCompleted,
  getClaimableRewardCount,
  getGrowthBadgeInfo,
  // v3.0 旗舰系统数据与辅助
  SOUL_SEASONING_CONFIG,
  DOORWAY_ACTION_CONFIG,
  RUSH_EVENT_CONFIG,
  SOURCING_MIN_DAY,
  SOURCING_REFRESH_COSTS,
  SOURCING_CRATES,
  SOURCING_BUFF_MAP,
  MAX_GOLD_STARS,
  GOLD_STAR_COSTS,
  BOND_THRESHOLDS,
  BOND_TITLES,
  DAILY_FEED_LIMIT,
  getBondLevel,
  getBondFeedCost,
  PET_VIP_IDS,
  CUSTOMER_JOURNAL_STORIES,
  DECOR_SLOTS,
  DECOR_ITEMS,
  DECOR_ITEM_MAP,
  DEFAULT_DECOR_OWNED,
  DEFAULT_DECOR_EQUIPPED,
  PLAQUE_PREFIXES,
  PLAQUE_SUFFIXES,
  formatPlaqueName,
  computeDecorBonuses,
  computeReputationStars,
  MAX_STATIONED_PER_BRANCH,
  DISTRICTS,
  DISTRICT_MAP,
  getMaxSignatureSlots,
  computeSingleStaffBranchDividend,
  LEADERBOARD_TABS,
  // v4.0 终极版数据与工具
  MAX_DRINK_LEVEL,
  DEFAULT_UNLOCKED_DRINKS,
  DEFAULT_EQUIPPED_DRINKS,
  getDrinkEffectivePrice,
  MAX_CUSTOM_DISHES,
  LAB_CRAFT_COST,
  LAB_BASES,
  LAB_SAUCES,
  LAB_TOPPINGS,
  evaluateLabRecipe,
  BOSS_EXAMS,
  WEATHER_BY_DISTRICT,
  KEY_HINTS_MAP,
} from './config.js';
import {
  drawSprite,
  drawCompositeDish,
  drawPixelPanel,
  drawContactShadow,
  drawFallbackTavernBg,
  clearCompiledSpriteCache,
  getCompiledSpriteCacheSize,
  resetCtxGuard,
  invalidateCtxGuard,
  syncFillStyle,
  syncStrokeStyle,
  syncGlobalAlpha,
  syncFont,
  syncTextAlign,
  syncTextBaseline,
  syncLineStyle,
} from './pixel-sprites.js';
import {
  drawGlowStamp,
  drawNightCycleAtmosphere,
  drawWeatherFx,
  drawLiveStoveFlames,
  drawFlyingCoins,
  drawVictoryFireworks,
  getBreathOffset,
  getNightClockInfo,
} from './v4-fx.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function guestNeedsItemForRender(guest, itemId) {
  if (!guest || guest.status !== 'waiting' || !itemId) return false;
  if (Array.isArray(guest.orders) && guest.orders.length > 0) {
    for (let i = 0; i < guest.orders.length; i++) {
      if (!guest.orders[i].satisfied && guest.orders[i].itemId === itemId) return true;
    }
    return false;
  }
  return guest.orderId === itemId;
}

function isSignatureDishRender(state, dishId) {
  if (!state || !dishId) return false;
  if (Array.isArray(state.signatureDishes) && state.signatureDishes.includes(dishId)) return true;
  return state.signatureDishId === dishId;
}

function hasSoulSeasoningReadyForRender(state, materialId) {
  if (!state || (materialId !== 'cilantro' && materialId !== 'sauce')) return false;
  if (!state.feverActive && ((state.stock && state.stock[materialId]) || 0) <= 0) return false;
  const seats = state.seats || [];
  const stoves = state.stoves || [];
  for (let i = 0; i < seats.length; i++) {
    const g = seats[i] && seats[i].guest;
    if (!g || g.status !== 'waiting' || g.customTopping !== materialId) continue;
    for (let s = 0; s < stoves.length; s++) {
      const st = stoves[s];
      if (st && st.status === 'ready' && guestNeedsItemForRender(g, st.dishId)) {
        return true;
      }
    }
  }
  return false;
}

function isBtnPressed(state, btnId) {
  return Boolean(state && state.btnPresses && btnId && state.btnPresses[btnId] > 0);
}

// 复用型门头互动判定（零闭包、零 .some/.filter 临时数组分配）
function getDoorwayPromptState(state) {
  if (!state) return { active: false, kind: null };
  if (state.rushEvent && state.rushEvent.type === 'takeout_rush') {
    return { active: true, kind: 'takeout', event: state.rushEvent };
  }
  const queue = state.queue;
  const qLen = queue ? queue.length : 0;
  let hasLongWait = false;
  for (let i = 0; i < qLen; i++) {
    if ((queue[i].queueWaitMs || 0) >= DOORWAY_ACTION_CONFIG.sampleMinWaitMs) {
      hasLongWait = true;
      break;
    }
  }
  if (hasLongWait && (state.sampleCooldownMs || 0) <= 0) {
    return { active: true, kind: 'sample' };
  }
  const seats = state.seats;
  let emptySeats = 0;
  if (seats) {
    for (let i = 0; i < seats.length; i++) {
      if (!seats[i].guest && !seats[i].dirtyBowl) emptySeats += 1;
    }
  }
  if (
    state.mode === 'full' &&
    emptySeats >= DOORWAY_ACTION_CONFIG.bellMinEmptySeats &&
    qLen === 0 &&
    (state.bellCooldownMs || 0) <= 0
  ) {
    return { active: true, kind: 'bell' };
  }
  return { active: false, kind: null };
}

function getLayoutSettingsNormalized(state) {
  const raw = (state && state.layoutSettings) || DEFAULT_LAYOUT_SETTINGS;
  return {
    deckDensity: raw.deckDensity === 'balanced' || raw.deckDensity === 'onehand' ? raw.deckDensity : 'spacious',
    sectionOrder: raw.sectionOrder === 'dishes_first' ? 'dishes_first' : 'drinks_first',
    trashSide: raw.trashSide === 'left' ? 'left' : 'right',
  };
}

// 绘制锐利像素绿勾（纯 fillRect，0 字体缺失风险）
function drawPixelCheckmark(ctx, x, y, size) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const s = Math.max(8, Math.round(size));
  const p = Math.max(1, Math.floor(s / 6));
  syncFillStyle(ctx, '#155930');
  ctx.fillRect(rx, ry, s, s);
  syncFillStyle(ctx, '#69f095');
  ctx.fillRect(rx, ry, s, 1);
  ctx.fillRect(rx, ry + s - 1, s, 1);
  ctx.fillRect(rx, ry, 1, s);
  ctx.fillRect(rx + s - 1, ry, 1, s);
  syncFillStyle(ctx, '#e8fff0');
  // 勾的左下段
  ctx.fillRect(rx + p, ry + p * 3, p, p);
  ctx.fillRect(rx + p * 2, ry + p * 4, p, p);
  // 勾的右上段
  ctx.fillRect(rx + p * 3, ry + p * 3, p, p);
  ctx.fillRect(rx + p * 4, ry + p * 2, p, p);
  ctx.fillRect(rx + p * 4, ry + p, p, p);
}

// 简洁中英文字符折行工具（带 64 条轻量缓存，避免公告/手账弹窗每帧重算断行！）
const _wrapLinesCache = new Map();
const MAX_WRAP_LINES_CACHE = 64;

const NO_LINE_START_PUNCT = '!！。，、：；）)」》.?？';

function wrapCrispLines(text, maxUnits) {
  const str = String(text || '');
  if (!str) return [''];
  const key = `${maxUnits}|${str}`;
  const cached = _wrapLinesCache.get(key);
  if (cached) return cached;
  const lines = [];
  let cur = '';
  let units = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const u = ch.charCodeAt(0) > 127 ? 1.0 : 0.56;
    if (cur.length > 0 && units + u > maxUnits && NO_LINE_START_PUNCT.indexOf(ch) === -1) {
      lines.push(cur);
      cur = ch;
      units = u;
    } else {
      cur += ch;
      units += u;
    }
  }
  if (cur) lines.push(cur);
  // 防止末行只孤零零剩 1 个标点或 1 个汉字 + 标点（如 "帧!"）
  if (lines.length >= 2) {
    const last = lines[lines.length - 1];
    if (last.length <= 2) {
      let lastUnits = 0;
      for (let j = 0; j < last.length; j++) lastUnits += last.charCodeAt(j) > 127 ? 1.0 : 0.56;
      if (lastUnits <= 1.6) {
        lines[lines.length - 2] += last;
        lines.pop();
      }
    }
  }
  if (_wrapLinesCache.size >= MAX_WRAP_LINES_CACHE) {
    _wrapLinesCache.clear();
  }
  _wrapLinesCache.set(key, lines);
  return lines;
}

// 规则 10：每次 fillText/strokeText 前显式保证不透明 fillStyle/strokeStyle 与 globalAlpha=1
// 帧内通过 CTX_GUARD 状态去重，零 ctx.save/restore 栈开销与零冗余 ctx.font 解析！
function drawCrispText(ctx, text, x, y, opts) {
  const size = Math.max(8, Math.round((opts && opts.size) || 14));
  const weight = (opts && opts.weight) || 'bold';
  const family = (opts && opts.fontFamily) || 'sans-serif';
  const align = (opts && opts.align) || 'center';
  const baseline = (opts && opts.baseline) || 'middle';
  const color = (opts && opts.color) || PALETTE.textLight;
  const stroke = opts && opts.stroke;
  const strokeWidth = (opts && opts.strokeWidth) || Math.max(2, Math.round(size * 0.18));

  syncGlobalAlpha(ctx, 1);
  syncFont(ctx, weight, size, family);
  syncTextAlign(ctx, align);
  syncTextBaseline(ctx, baseline);
  const rx = Math.round(x);
  const ry = Math.round(y);
  const str = String(text);
  if (stroke) {
    syncStrokeStyle(ctx, stroke);
    syncLineStyle(ctx, strokeWidth, 'round');
    ctx.strokeText(str, rx, ry);
  }
  syncFillStyle(ctx, color);
  ctx.fillText(str, rx, ry);
}

function getActiveDrinksForLayout(state, profile) {
  const ids =
    state && Array.isArray(state.equippedDrinks) && state.equippedDrinks.length >= 3
      ? state.equippedDrinks.slice(0, 3)
      : profile.drinkIds;
  const list = ids.map((id) => DRINK_MAP[id]).filter(Boolean);
  return list.length > 0 ? list : DEFAULT_EQUIPPED_DRINKS.map((id) => DRINK_MAP[id]).filter(Boolean);
}

function getActiveDishesForLayout(state, profile) {
  const customDishes = state && state.customDishes;
  if (state && Array.isArray(state.activeMenuDishes) && state.activeMenuDishes.length > 0) {
    const list = state.activeMenuDishes
      .slice(0, MAX_ACTIVE_MENU_DISHES)
      .map((id) => resolveDishDef(id, customDishes))
      .filter(Boolean);
    if (list.length > 0) return list;
  }
  if (state && Array.isArray(state.unlockedDishes) && state.unlockedDishes.length > 0) {
    return state.unlockedDishes
      .slice(0, MAX_ACTIVE_MENU_DISHES)
      .map((id) => resolveDishDef(id, customDishes))
      .filter(Boolean);
  }
  return profile.dishIds.map((id) => DISH_MAP[id]).filter(Boolean);
}

function arrHas(arr, val) {
  if (!arr) return false;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === val) return true;
  }
  return false;
}

function getSortedAchievements(state) {
  const claimed = (state && state.claimedAchievements) || null;
  const n = ACHIEVEMENTS.length;
  const bucket0 = [];
  const bucket1 = [];
  const bucket2 = [];
  for (let i = 0; i < n; i++) {
    const a = ACHIEVEMENTS[i];
    const isCl = arrHas(claimed, a.id);
    if (isCl) {
      bucket2.push(a);
    } else if (isAchievementCompleted(a.id, state)) {
      bucket0.push(a);
    } else {
      bucket1.push(a);
    }
  }
  const out = new Array(n);
  let k = 0;
  for (let i = 0; i < bucket0.length; i++) out[k++] = bucket0[i];
  for (let i = 0; i < bucket1.length; i++) out[k++] = bucket1[i];
  for (let i = 0; i < bucket2.length; i++) out[k++] = bucket2[i];
  return out;
}

// 60Hz 布局几何全缓存（尺寸/配置/状态未变时直接零分配复用同一份布局对象引用！）
let _layoutCacheKey = '';
let _layoutCacheValue = null;

export function clearLayoutCache() {
  _layoutCacheKey = '';
  _layoutCacheValue = null;
  _wrapLinesCache.clear();
}

function buildLayoutCacheKey(mode, width, height, safeBox, state) {
  const sbKey = safeBox
    ? `${Math.round(safeBox.left)},${Math.round(safeBox.top)},${Math.round(safeBox.right)},${Math.round(safeBox.bottom)}`
    : 'n';
  const rawLs = (state && state.layoutSettings) || DEFAULT_LAYOUT_SETTINGS;
  const lsKey = `${rawLs.deckDensity === 'balanced' || rawLs.deckDensity === 'onehand' ? rawLs.deckDensity : 'spacious'}|${rawLs.sectionOrder === 'dishes_first' ? 'd' : 'k'}|${rawLs.trashSide === 'left' ? 'l' : 'r'}`;
  const shopTier = state ? state.shopTier || 0 : 0;
  const seatCount = state && state.seats ? state.seats.length : -1;
  const stoveCount = state && state.stoves ? state.stoves.length : -1;

  let menuKey = '';
  if (state && Array.isArray(state.activeMenuDishes) && state.activeMenuDishes.length > 0) {
    const n = Math.min(MAX_ACTIVE_MENU_DISHES, state.activeMenuDishes.length);
    for (let i = 0; i < n; i++) {
      menuKey += (i > 0 ? ',' : '') + state.activeMenuDishes[i];
    }
  } else if (state && Array.isArray(state.unlockedDishes) && state.unlockedDishes.length > 0) {
    const n = Math.min(MAX_ACTIVE_MENU_DISHES, state.unlockedDishes.length);
    for (let i = 0; i < n; i++) {
      menuKey += (i > 0 ? ',' : '') + state.unlockedDishes[i];
    }
  }

  const pouringActive = state && state.pouring && state.pouring.active ? 1 : 0;
  const feverReadyActive = state && state.feverReady && !state.feverActive ? 1 : 0;
  const doorKind = mode === 'full' && state ? getDoorwayPromptState(state).kind || '' : '';
  const phase = state ? state.phase || 'playing' : 'playing';
  const eqDrinksKey = state && Array.isArray(state.equippedDrinks) ? state.equippedDrinks.join(',') : '';
  const customLen = state && Array.isArray(state.customDishes) ? state.customDishes.length : 0;
  const keyHintsFlag = state && state.settings && state.settings.showKeyHints ? 1 : 0;

  let key = `${mode}|${width}|${height}|${sbKey}|${lsKey}|${shopTier}|${seatCount}|${stoveCount}|${menuKey}|${eqDrinksKey}|${customLen}|${keyHintsFlag}|${pouringActive}|${feverReadyActive}|${doorKind}|${phase}`;

  if (mode === 'full' && state && phase !== 'playing') {
    if (phase === 'layout_editor') {
      key += `|${state.layoutReturnPhase || ''}`;
    } else if (phase === 'update_notice') {
      key += `|${state.noticeReturnPhase || ''}`;
    } else if (phase === 'journal') {
      key += `|${state.journalCustomerId || ''}`;
    } else if (phase === 'leaderboard') {
      const lbKey = state.leaderboardTab || 'daily';
      const lbBoard = state.leaderboardData && state.leaderboardData[lbKey];
      key += `|${lbKey}|${(lbBoard && lbBoard.status) || ''}`;
    } else if (phase === 'day_summary') {
      key += `|${state.day || 1}|${state.unlockedDay || 1}|${state.summaryTargetDay || 0}`;
    } else if (phase === 'shop') {
      const tab = state.shopTab || 'expand';
      key += `|${tab}|${state.shopReturnPhase || ''}`;
      if (tab === 'staff') {
        const cands = state.staffCandidates || [];
        let cStr = '';
        for (let i = 0; i < cands.length; i++) cStr += (i > 0 ? ',' : '') + cands[i];
        const hired = state.hiredStaff || [];
        let hStr = '';
        for (let i = 0; i < hired.length; i++) hStr += (i > 0 ? ',' : '') + hired[i].id + ':' + (hired[i].assigned ? 1 : 0);
        key += `|${cStr}|${hStr}|${state.staffPage || 0}`;
      } else if (tab === 'dishes') {
        const ul = state.unlockedDishes || [];
        const sigs = state.signatureDishes || [];
        let lvMask = 0;
        const lvMap = state.dishLevels || {};
        for (let i = 0; i < DISHES.length; i++) {
          if ((lvMap[DISHES[i].id] || 1) >= MAX_DISH_LEVEL) lvMask |= 1 << (i % 30);
        }
        key += `|${state.dishCuisineFilter || 'bbq'}|${ul.length}|${state.signatureDishId || ''}|${sigs.join(',')}|${lvMask}`;
      } else if (tab === 'dex') {
        key += `|${(state.seenCustomers || []).length}|${(state.claimedDexMilestones || []).length}|${(state.claimedAchievements || []).length}|${state.achPage || 0}|${getClaimableRewardCount(state)}`;
      } else if (tab === 'decor') {
        key += `|${state.decorSlotFilter || 'lighting'}`;
      } else if (tab === 'branches') {
        const uDist = state.unlockedDistricts || ['harbor'];
        const hired = state.hiredStaff || [];
        let restStr = '';
        for (let i = 0; i < hired.length; i++) {
          if (!hired[i].assigned) restStr += hired[i].id + ',';
        }
        const stMap = state.stationedStaff || {};
        let stStr = '';
        for (let i = 0; i < DISTRICTS.length; i++) {
          const dId = DISTRICTS[i].id;
          const arr = stMap[dId];
          if (arr && arr.length > 0) stStr += dId + ':' + arr.join(',') + ';';
        }
        key += `|${state.currentDistrict || 'harbor'}|${uDist.join(',')}|${state.branchSelectedId || ''}|${restStr}|${stStr}`;
      } else if (tab === 'drinks') {
        const uDr = (state.unlockedDrinks || DEFAULT_UNLOCKED_DRINKS).join(',');
        key += `|${uDr}|${eqDrinksKey}`;
      } else if (tab === 'lab') {
        const ls = state.labSelection || {};
        const cIds = (state.customDishes || []).map((d) => `${d.id}:${d.name}`).join(',');
        key += `|${ls.baseId || ''},${ls.sauceId || ''},${ls.toppingId || ''}|${cIds}`;
      } else if (tab === 'days') {
        key += `|${state.unlockedDay || 1}`;
      }
    }
  }
  return key;
}

// 统一响应式布局与热区计算（引擎 handleTap 与渲染器共用同一份几何坐标）
export function computeLayout(mode, width, height, safeBox, state) {
  const cacheKey = buildLayoutCacheKey(mode, width, height, safeBox, state);
  if (cacheKey === _layoutCacheKey && _layoutCacheValue) {
    return _layoutCacheValue;
  }

  const isFeed = mode === 'feed';
  const isCard = mode === 'card';
  const isFull = mode === 'full';
  const profile = MODE_PROFILES[mode] || MODE_PROFILES.full;

  // 外场卡片 343×436 无 safeBox 时，右侧预留抖音头像/点赞列安全避让边距（背景仍全宽铺满，交互热区 100% 零遮挡且 >= 48×48！）
  const cardRightReserve = isCard && width >= 310 ? Math.round(clamp(width * 0.105, 32, 40)) : 4;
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
        right: isCard ? width - cardRightReserve : Math.round(width * 0.97),
        bottom: isCard ? height - 4 : Math.round(height * 0.978),
      };

  const sw = Math.max(200, box.right - box.left);
  const sh = Math.max(260, box.bottom - box.top);
  const scale = isCard ? clamp(sw / 320, 0.85, 1.2) : clamp(Math.min(sw / 460, sh / 860), 0.72, 1.45);
  const layoutSettings = getLayoutSettingsNormalized(state);
  const density = layoutSettings.deckDensity;
  const sectionOrder = layoutSettings.sectionOrder;
  const trashSide = layoutSettings.trashSide;

  const padX = isCard ? 3 : isFeed ? 6 : Math.max(6, Math.round(8 * scale));
  const innerW = sw - padX * 2;
  const gapX = isCard ? 3 : isFeed ? 6 : Math.max(6, Math.round(8 * scale));
  const gapY = isCard
    ? 3
    : density === 'onehand'
    ? Math.max(4, Math.round(5 * scale))
    : isFeed
    ? 6
    : Math.max(6, Math.round(8 * scale));

  // 当前已装备 3 饮品与已上架菜品（严格上限 6 道：3 菜为 1 行，4~6 菜自适应 3 列 × 2 行，绝不挤成蚂蚁！）
  const activeDrinks = getActiveDrinksForLayout(state, profile);
  const activeDishes = getActiveDishesForLayout(state, profile);
  const activeMaterials = profile.materialIds.map((id) => MATERIAL_MAP[id]).filter(Boolean);
  const dishRows = activeDishes.length > 3 ? 2 : 1;

  // 1. 顶部 HUD + Full 专属事件/狂热/支线紧凑副条
  const hudH = isCard ? 26 : Math.round(clamp(sh * 0.056, 44, 58));
  const hudRect = { x: box.left + padX, y: box.top + (isCard ? 2 : 4), w: innerW, h: hudH };

  let subHudRect = null;
  if (isFull) {
    const subH = Math.round(clamp(sh * 0.032, 26, 34));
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
    const guideH = Math.round(clamp(sh * 0.028, 24, 30));
    feedGuideRect = {
      x: box.left + padX,
      y: box.bottom - guideH,
      w: innerW,
      h: guideH,
    };
    contentBottom = feedGuideRect.y - 4;
  }

  const diningY = (subHudRect ? subHudRect.y + subHudRect.h : hudRect.y + hudRect.h) + (isCard ? 3 : 4);
  const usableH = Math.max(200, contentBottom - diningY);

  // 2 & 3. v2.7 操作台人性化重构：收紧上方空木墙，下半屏 48%~54% 留给宽敞操作台（支持 3 档舒展度 + 2 档顺序 + 左右手垃圾桶！）
  const isDesign720 = !isCard && sw >= 460 && sh >= 840;
  const minHitH = isCard ? 48 : isFeed || isDesign720 ? 88 : dishRows === 2 ? 48 : 54;
  const counterGap = isCard ? 3 : density === 'onehand' ? 4 : 6;
  const deckTopPad = isCard ? 2 : density === 'onehand' ? 3 : 5;
  const deckBotPad = isCard ? 2 : density === 'onehand' ? 2 : 5;

  let counterH;
  let drinkRowH;
  let dishSubH;
  let refillRowH;

  if (isCard) {
    counterH = dishRows === 2 ? 52 : density === 'spacious' ? 56 : 54;
    drinkRowH = dishRows === 2 ? 48 : density === 'spacious' ? 50 : 48;
    dishSubH = dishRows === 2 ? 48 : density === 'spacious' ? 52 : 48;
    refillRowH = dishRows === 2 ? 48 : density === 'spacious' ? 50 : 48;
  } else {
    let workspaceRatio;
    if (isFeed) {
      workspaceRatio =
        density === 'balanced'
          ? dishRows === 2 ? 0.505 : 0.455
          : density === 'onehand'
          ? dishRows === 2 ? 0.525 : 0.485
          : dishRows === 2 ? 0.545 : 0.515;
    } else {
      workspaceRatio =
        density === 'balanced'
          ? dishRows === 2 ? 0.455 : 0.42
          : density === 'onehand'
          ? dishRows === 2 ? 0.495 : 0.46
          : dishRows === 2 ? 0.535 : 0.505;
    }

    const numRows = dishRows === 2 ? 5 : 4;
    const overhead = counterGap + deckTopPad + deckBotPad + gapY * (numRows - 2);
    const minDiningH = isFeed
      ? Math.round(clamp(sh * 0.275, 200, 320))
      : Math.round(clamp(sh * 0.265, 168, 340));
    const minWorkspaceH = (minHitH + 6) + minHitH * (numRows - 1) + overhead;
    const maxWorkspaceH = Math.max(minWorkspaceH, usableH - minDiningH);
    const targetWorkspaceH = clamp(Math.round(sh * workspaceRatio), minWorkspaceH, maxWorkspaceH);
    const rowsAvail = Math.max(minHitH * numRows + 6, targetWorkspaceH - overhead);

    if (dishRows === 1) {
      counterH = Math.max(minHitH + 6, Math.round(rowsAvail * 0.262));
      drinkRowH = Math.max(minHitH, Math.round(rowsAvail * 0.242));
      dishSubH = Math.max(minHitH, Math.round(rowsAvail * 0.266));
      refillRowH = Math.max(minHitH, rowsAvail - counterH - drinkRowH - dishSubH);
    } else {
      counterH = Math.max(minHitH + 6, Math.round(rowsAvail * 0.212));
      drinkRowH = Math.max(minHitH, Math.round(rowsAvail * 0.194));
      dishSubH = Math.max(minHitH, Math.round(rowsAvail * 0.204));
      refillRowH = Math.max(minHitH, rowsAvail - counterH - drinkRowH - dishSubH * 2);
    }
  }

  const dishBlockH = dishRows === 2 ? dishSubH * 2 + gapY : dishSubH;
  const deckH = drinkRowH + dishBlockH + refillRowH + gapY * 2 + deckTopPad + deckBotPad;
  const deckY = contentBottom - deckH;
  const counterY = deckY - counterH - counterGap;

  // 4. 吧台 3~4 座位（扩店 Lv.2 解锁 4 席）+ 门口居中红白暖帘排队区
  const diningH = Math.max(isCard ? 120 : 140, counterY - diningY);
  const porchH = isCard ? (dishRows === 2 ? 24 : 30) : Math.round(clamp(diningH * 0.175, 36, 58));
  const porchW = Math.round(innerW * (isCard ? 0.62 : 0.54));

  const seatCount = state && state.seats ? state.seats.length : profile.seatCount;
  const seatGap = isCard ? (seatCount >= 4 ? 3 : 5) : isFeed ? (seatCount >= 4 ? 4 : 6) : Math.max(4, Math.round(6 * scale));
  const seatW = Math.floor((innerW - seatGap * (seatCount - 1)) / seatCount);
  const maxSeatCap = density === 'onehand' ? 218 : 268;
  const seatAspect = density === 'onehand' ? 1.28 : 1.44;
  const idealSeatH = isCard
    ? Math.max(92, counterY - (diningY + (dishRows === 2 ? 18 : 22)) - 2)
    : Math.round(clamp(seatW * seatAspect, 136, Math.min(maxSeatCap, diningH - porchH - 4)));
  const seatRowH = Math.min(idealSeatH, Math.max(92, counterY - (diningY + porchH) - 2));
  const seatRowY = counterY - seatRowH - 2;

  const queueY = !isCard && density === 'onehand'
    ? Math.max(diningY + 2, seatRowY - porchH - 8)
    : diningY + (isCard ? 1 : 2);
  const queueRect = {
    x: Math.round(box.left + (sw - porchW) * 0.5),
    y: queueY,
    w: porchW,
    h: porchH,
  };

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

  // 5. 灶台（3~4 灶）+ 垃圾桶（支持右手右侧 / 左手左侧自定义！Feed 与 720 完整版严格 >= 88×88！）
  const stoveCount = state && state.stoves ? state.stoves.length : profile.stoveCount;
  const stoveGap = isCard ? 4 : isFeed ? (stoveCount >= 4 ? 4 : 6) : Math.max(5, Math.round(6 * scale));
  const slotH = isFeed || isDesign720
    ? Math.max(88, counterH - 6)
    : isCard
    ? Math.max(48, counterH - 4)
    : Math.max(52, counterH - 6);
  const slotY = counterY + Math.round((counterH - slotH) * 0.5);

  let trashW;
  if (isFeed || isDesign720) {
    const maxTrashW = Math.max(88, innerW - stoveGap * stoveCount - stoveCount * 88);
    trashW = clamp(
      Math.round(innerW * (stoveCount >= 4 ? 0.185 : 0.2)),
      88,
      Math.min(118, maxTrashW)
    );
  } else if (isCard) {
    trashW = Math.max(48, Math.round(innerW * (stoveCount >= 4 ? 0.148 : 0.155)));
  } else {
    trashW = Math.round(clamp(innerW * (stoveCount >= 4 ? 0.155 : 0.17), 56, 96));
  }

  const stovesAvailW = innerW - trashW - stoveGap * stoveCount;
  const stoveW = Math.floor(stovesAvailW / stoveCount);
  const stoves = [];
  let trashBtn;
  if (trashSide === 'left') {
    const trashX = box.left + padX;
    trashBtn = {
      id: 'btn_trash',
      kind: 'trash_toggle',
      targetId: 'trash',
      x: trashX,
      y: slotY,
      w: trashW,
      h: slotH,
      label: '垃圾桶',
    };
    const stovesStartX = trashX + trashW + stoveGap;
    for (let i = 0; i < stoveCount; i++) {
      const sx = stovesStartX + i * (stoveW + stoveGap);
      const isLast = i === stoveCount - 1;
      const wThis = isLast ? Math.max(stoveW, box.left + padX + innerW - sx) : stoveW;
      stoves.push({
        id: `stove_${i}`,
        kind: 'stove',
        targetId: i,
        x: sx,
        y: slotY,
        w: wThis,
        h: slotH,
        label: `出餐位${i + 1}`,
      });
    }
  } else {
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
    trashBtn = {
      id: 'btn_trash',
      kind: 'trash_toggle',
      targetId: 'trash',
      x: trashX,
      y: slotY,
      w: Math.max(trashW, box.left + padX + innerW - trashX),
      h: slotH,
      label: '垃圾桶',
    };
  }

  // 原位轻量倒饮液面交互框（Feed / 720 Full >= 88px 高）
  const pourW = Math.round(clamp(innerW * (isCard ? 0.78 : 0.74), isFeed ? 260 : 220, 440));
  const pourH = isFeed || isDesign720 ? Math.max(88, counterH - 4) : Math.max(48, counterH - 4);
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

  // 6. 厨房按键（支持「饮品在上」vs「热菜优先」分区顺序自定义！）
  const firstRowY = deckY + deckTopPad;
  const drinkY = sectionOrder === 'dishes_first' ? firstRowY + dishBlockH + gapY : firstRowY;
  const dishY = sectionOrder === 'dishes_first' ? firstRowY : firstRowY + drinkRowH + gapY;
  const refillY =
    sectionOrder === 'dishes_first'
      ? drinkY + drinkRowH + gapY
      : dishY + dishBlockH + gapY;

  const drinkBtnW = Math.floor((innerW - gapX * (activeDrinks.length - 1)) / activeDrinks.length);
  const drinkBtns = activeDrinks.map((drink, i) => ({
    id: `btn_${drink.id}`,
    kind: 'drink',
    targetId: drink.id,
    x: box.left + padX + i * (drinkBtnW + gapX),
    y: drinkY,
    w: i === activeDrinks.length - 1 ? Math.max(drinkBtnW, box.left + padX + innerW - (box.left + padX + i * (drinkBtnW + gapX))) : drinkBtnW,
    h: drinkRowH,
    label: drink.shortName,
  }));

  const dishCols = 3;
  const dishBtnW = Math.floor((innerW - gapX * (dishCols - 1)) / dishCols);
  const dishBtns = activeDishes.map((dish, i) => {
    const col = i % dishCols;
    const row = Math.floor(i / dishCols);
    const dx = box.left + padX + col * (dishBtnW + gapX);
    return {
      id: `btn_${dish.id}`,
      kind: 'dish',
      targetId: dish.id,
      x: dx,
      y: dishY + row * (dishSubH + gapY),
      w: col === dishCols - 1 ? Math.max(dishBtnW, box.left + padX + innerW - dx) : dishBtnW,
      h: dishSubH,
      label: dish.shortName,
    };
  });

  // 菜品区空余槽位（激活菜品不足 3 或 6 道时用于绘制凹陷木托盘空槽，不加入 hitboxes）
  const totalDishSlots = dishRows * dishCols;
  const emptyDishSlots = [];
  for (let i = activeDishes.length; i < totalDishSlots; i++) {
    const col = i % dishCols;
    const row = Math.floor(i / dishCols);
    const dx = box.left + padX + col * (dishBtnW + gapX);
    emptyDishSlots.push({
      x: dx,
      y: dishY + row * (dishSubH + gapY),
      w: col === dishCols - 1 ? Math.max(dishBtnW, box.left + padX + innerW - dx) : dishBtnW,
      h: dishSubH,
    });
  }

  const refillBtnW = Math.floor((innerW - gapX * (activeMaterials.length - 1)) / activeMaterials.length);
  const refillBtns = activeMaterials.map((mat, i) => {
    const rx = box.left + padX + i * (refillBtnW + gapX);
    return {
      id: `btn_refill_${mat.id}`,
      kind: 'refill',
      targetId: mat.id,
      x: rx,
      y: refillY,
      w: i === activeMaterials.length - 1 ? Math.max(refillBtnW, box.left + padX + innerW - rx) : refillBtnW,
      h: refillRowH,
      label: mat.refillHint,
    };
  });

  // 7. Full 模式顶栏高对比暖金「扩店·招人」大按钮 + 三分离独立快捷按钮：「公告」「设置」「暂停」
  let shopBtn = null;
  let noticeBtn = null;
  let settingsBtn = null;
  let pauseBtn = null;
  let feverBtn = null;
  let doorwayBtn = null;

  if (isFull) {
    const isNarrowHud = innerW < 480;
    const btnGap = isNarrowHud ? 3 : 4;
    const qW = isNarrowHud
      ? Math.round(clamp(innerW * 0.112, 38, 46))
      : Math.round(clamp(innerW * 0.09, 54, 66));
    const qH = Math.max(30, hudH - 8);
    const qY = hudRect.y + Math.round((hudH - qH) * 0.5);

    pauseBtn = {
      id: 'btn_pause',
      kind: 'open_pause',
      targetId: 'pause',
      x: hudRect.x + hudRect.w - qW - 4,
      y: qY,
      w: qW,
      h: qH,
      label: '暂停',
    };
    settingsBtn = {
      id: 'btn_settings',
      kind: 'open_settings',
      targetId: 'settings',
      x: pauseBtn.x - qW - btnGap,
      y: qY,
      w: qW,
      h: qH,
      label: '设置',
    };
    noticeBtn = {
      id: 'btn_notice',
      kind: 'open_notice',
      targetId: 'notice',
      x: settingsBtn.x - qW - btnGap,
      y: qY,
      w: qW,
      h: qH,
      label: '公告',
    };
    const sbW = isNarrowHud
      ? Math.round(clamp(innerW * 0.195, 68, 86))
      : Math.round(clamp(innerW * 0.168, 96, 120));
    const sbH = Math.max(32, hudH - 6);
    shopBtn = {
      id: 'btn_open_shop',
      kind: 'open_shop',
      targetId: 'expand',
      x: noticeBtn.x - sbW - btnGap - 1,
      y: hudRect.y + Math.round((hudH - sbH) * 0.5),
      w: sbW,
      h: sbH,
      label: '扩店·招人',
    };

    if (subHudRect) {
      const sGap = 5;
      const evW = Math.round(subHudRect.w * 0.33);
      const fvW = Math.round(subHudRect.w * 0.35);
      feverBtn = {
        id: 'btn_fever_trigger',
        kind: 'trigger_fever',
        targetId: 'fever',
        x: subHudRect.x + evW + sGap,
        y: subHudRect.y,
        w: fvW,
        h: subHudRect.h,
        label: '点开满堂红!',
      };
    }

    const doorPrompt = getDoorwayPromptState(state);
    if (doorPrompt.active && queueRect) {
      doorwayBtn = {
        id: 'btn_doorway',
        kind: 'doorway_action',
        targetId: doorPrompt.kind,
        x: queueRect.x,
        y: queueRect.y,
        w: queueRect.w,
        h: queueRect.h,
        label: doorPrompt.kind === 'takeout' ? '装袋外卖' : doorPrompt.kind === 'sample' ? '点递试吃' : '敲钟吆喝',
      };
    }
  }

  const modalBtns = [];
  let modalRect = null;
  let modalMeta = null;

  const isModalPhase = Boolean(
    isFull &&
    state &&
    (state.phase === 'paused' ||
      state.phase === 'settings' ||
      state.phase === 'day_summary' ||
      state.phase === 'shop' ||
      state.phase === 'layout_editor' ||
      state.phase === 'update_notice' ||
      state.phase === 'photo' ||
      state.phase === 'leaderboard' ||
      state.phase === 'journal' ||
      state.phase === 'victory_celebration' ||
      state.phase === 'daily_report')
  );

  if (isModalPhase) {
    if (state.phase === 'photo') {
      // 全屏晒图名片模式：隐藏全部操作台与 HUD，下方内嵌「下载 1080×1920 高清海报」按钮，其余轻点任意处返回！
      modalRect = { x: 0, y: 0, w: width, h: height };
      const dlW = Math.round(clamp(sw * 0.54, 170, 290));
      const dlH = Math.round(clamp(36 * scale, 30, 44));
      modalBtns.push({
        id: 'photo_download_poster',
        kind: 'poster_download',
        targetId: 'poster',
        x: Math.round(box.left + (sw - dlW) * 0.5),
        y: Math.round(box.bottom - dlH - 8),
        w: dlW,
        h: dlH,
        label: '保存高清纪念图',
      });
      modalBtns.push({
        id: 'photo_close',
        kind: 'close_photo',
        targetId: 'close',
        x: 0,
        y: 0,
        w: width,
        h: height,
        label: '轻点任意处返回',
      });
    } else if (state.phase === 'victory_celebration') {
      const mw = Math.round(clamp(sw * 0.94, 316, 610));
      const mh = Math.round(clamp(sh * 0.74, 468, 760));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const pad = 16;
      const cw = mw - pad * 2;
      const btnH = Math.max(42, Math.round(50 * scale));
      const botY = modalRect.y + mh - btnH - 14;
      const topBtnY = botY - btnH - 10;
      const halfW = Math.floor((cw - 10) / 2);
      modalBtns.push({
        id: 'victory_download_poster',
        kind: 'poster_download',
        targetId: 'victory_poster',
        x: modalRect.x + pad,
        y: topBtnY,
        w: cw,
        h: btnH,
        label: '保存通关纪念图',
      });
      modalBtns.push({
        id: 'victory_close',
        kind: 'victory_close',
        targetId: 'summary',
        x: modalRect.x + pad,
        y: botY,
        w: halfW,
        h: btnH,
        label: '查看打烊账本',
      });
      modalBtns.push({
        id: 'victory_start_endless',
        kind: 'victory_start_endless',
        targetId: 'endless',
        x: modalRect.x + pad + halfW + 10,
        y: botY,
        w: cw - halfW - 10,
        h: btnH,
        label: '开启大师无尽第13天',
      });
      modalMeta = { pad, cw, topBtnY };
    } else if (state.phase === 'daily_report') {
      const mw = Math.round(clamp(sw * 0.92, 312, 580));
      const mh = Math.round(clamp(sh * 0.68, 420, 680));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const pad = 16;
      const cw = mw - pad * 2;
      const btnH = Math.max(40, Math.round(48 * scale));
      const botY = modalRect.y + mh - btnH - 14;
      const midBtnY = botY - btnH - 10;
      const halfW = Math.floor((cw - 10) / 2);
      modalBtns.push({
        id: 'daily_download_poster',
        kind: 'poster_download',
        targetId: 'daily_poster',
        x: modalRect.x + pad,
        y: midBtnY,
        w: cw,
        h: btnH,
        label: '保存挑战纪念图',
      });
      modalBtns.push({
        id: 'daily_retry',
        kind: 'daily_retry',
        targetId: 'retry',
        x: modalRect.x + pad,
        y: botY,
        w: halfW,
        h: btnH,
        label: '再冲一次',
      });
      modalBtns.push({
        id: 'daily_exit',
        kind: 'daily_exit',
        targetId: 'exit',
        x: modalRect.x + pad + halfW + 10,
        y: botY,
        w: cw - halfW - 10,
        h: btnH,
        label: '返回创业模式',
      });
      modalMeta = { pad, cw, midBtnY };
    } else if (state.phase === 'paused') {
      // 独立【暂停】弹窗：纯粹对局控制（当前状态 + 继续营业 / 重开本日 / 进入经营中心，绝不混入设置与公告！）
      const mw = Math.round(clamp(sw * 0.86, 296, 468));
      const mh = Math.round(clamp(sh * 0.42, 290, 420));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const btnPad = 18;
      const btnW = mw - btnPad * 2;
      const topArea = Math.round(clamp(mh * 0.34, 98, 138));
      const btnGap = Math.round(clamp(mh * 0.032, 10, 14));
      const pauseDefs = [
        { id: 'pause_resume', kind: 'pause_resume', targetId: 'resume', label: '继续营业' },
        { id: 'pause_restart_day', kind: 'pause_restart_day', targetId: 'restart', label: '重开本日' },
        { id: 'pause_open_shop', kind: 'open_shop', targetId: 'expand', label: '进入经营中心' },
      ];
      const availBtnH = mh - topArea - 18 - btnGap * (pauseDefs.length - 1);
      const btnH = Math.max(40, Math.floor(availBtnH / pauseDefs.length));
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
    } else if (state.phase === 'settings') {
      // 独立【设置】弹窗：声音开关 / 画质帧率 / 猛火颠勺模式 / 工作台调整 / 云端+本地双槽存档态
      const mw = Math.round(clamp(sw * 0.9, 306, 540));
      const mh = Math.round(clamp(sh * 0.62, 420, 620));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const mPad = 16;
      const contentW = mw - mPad * 2;
      const headerH = Math.round(clamp(mh * 0.105, 40, 56));
      const footerH = Math.round(clamp(mh * 0.11, 42, 56));
      const footerY = modalRect.y + mh - footerH - 14;
      const bodyY = modalRect.y + headerH + 6;
      const bodyH = Math.max(240, footerY - bodyY - 12);
      const secGap = Math.round(clamp(bodyH * 0.032, 8, 13));
      const statusH = Math.round(clamp(bodyH * 0.125, 34, 48));
      const rowsAvail = bodyH - statusH - secGap * 4;
      const rowH = Math.floor(rowsAvail / 4);
      const labelH = Math.round(clamp(rowH * 0.32, 16, 22));
      const optH = Math.max(28, rowH - labelH - 3);
      const oGap = 8;
      const halfW = Math.floor((contentW - oGap) / 2);

      const sections = [];
      // 1) 声音开关
      const r0Y = bodyY;
      sections.push({ title: '声音开关', labelY: r0Y + labelH * 0.5 });
      modalBtns.push({
        id: 'settings_mute_off',
        kind: 'set_muted',
        targetId: false,
        x: modalRect.x + mPad,
        y: r0Y + labelH + 3,
        w: halfW,
        h: optH,
        label: '声音：开启',
      });
      modalBtns.push({
        id: 'settings_mute_on',
        kind: 'set_muted',
        targetId: true,
        x: modalRect.x + mPad + halfW + oGap,
        y: r0Y + labelH + 3,
        w: contentW - halfW - oGap,
        h: optH,
        label: '声音：静音',
      });

      // 2) 画面设置
      const r1Y = r0Y + rowH + secGap;
      sections.push({ title: '画面设置', labelY: r1Y + labelH * 0.5 });
      modalBtns.push({
        id: 'settings_fps_60',
        kind: 'set_low_power',
        targetId: false,
        x: modalRect.x + mPad,
        y: r1Y + labelH + 3,
        w: halfW,
        h: optH,
        label: '流畅画质（默认）',
      });
      modalBtns.push({
        id: 'settings_fps_30',
        kind: 'set_low_power',
        targetId: true,
        x: modalRect.x + mPad + halfW + oGap,
        y: r1Y + labelH + 3,
        w: contentW - halfW - oGap,
        h: optH,
        label: '省电模式',
      });

      // 3) 猛火颠勺模式（玩家自由选择：亲手掌火 vs 保持原样！）
      const r2Y = r1Y + rowH + secGap;
      sections.push({ title: '猛火颠勺模式（灶台翻面爆锅气）', labelY: r2Y + labelH * 0.5 });
      modalBtns.push({
        id: 'settings_wok_on',
        kind: 'set_manual_wok_flip',
        targetId: true,
        x: modalRect.x + mPad,
        y: r2Y + labelH + 3,
        w: halfW,
        h: optH,
        label: '亲手掌火 (开启)',
      });
      modalBtns.push({
        id: 'settings_wok_off',
        kind: 'set_manual_wok_flip',
        targetId: false,
        x: modalRect.x + mPad + halfW + oGap,
        y: r2Y + labelH + 3,
        w: contentW - halfW - oGap,
        h: optH,
        label: '保持原样 (关闭)',
      });

      // 4) 工作台调整一键进入半透实景预览面板
      const r3Y = r2Y + rowH + secGap;
      sections.push({ title: '工作台布局自定义', labelY: r3Y + labelH * 0.5 });
      modalBtns.push({
        id: 'settings_open_layout',
        kind: 'open_layout',
        targetId: 'settings',
        x: modalRect.x + mPad,
        y: r3Y + labelH + 3,
        w: contentW,
        h: optH,
        label: '工作台调整 · 舒展度 / 顺序 / 左右手',
      });

      // 5) 安全存档状态栏
      const statusRect = {
        x: modalRect.x + mPad,
        y: r3Y + rowH + secGap,
        w: contentW,
        h: statusH,
      };

      modalBtns.push({
        id: 'settings_close',
        kind: 'close_settings',
        targetId: 'close',
        x: modalRect.x + mPad,
        y: footerY,
        w: contentW,
        h: footerH,
        label: '完成 · 返回',
      });

      modalMeta = {
        headerH,
        contentX: modalRect.x + mPad,
        contentW,
        sections,
        statusRect,
      };
    } else if (state.phase === 'layout_editor') {
      // 上半屏半透实景调整面板：直接露出一整个下方工作台，切换选项即时看效果！
      const mw = Math.round(clamp(sw * 0.94, 316, 616));
      const maxAboveCounter = counterY - box.top - 10;
      const mh = Math.round(clamp(Math.min(Math.max(256, maxAboveCounter), sh * 0.4), 252, 410));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: box.top + 6,
        w: mw,
        h: mh,
      };
      const mPad = 12;
      const contentW = mw - mPad * 2;
      const headerH = Math.round(clamp(mh * 0.125, 32, 46));
      const footerH = Math.round(clamp(mh * 0.145, 36, 48));
      const footerY = modalRect.y + mh - footerH - 10;
      const bodyY = modalRect.y + headerH + 4;
      const bodyH = Math.max(146, footerY - bodyY - 8);
      const secGap = Math.round(clamp(bodyH * 0.036, 6, 10));
      const secH = Math.floor((bodyH - secGap * 2) / 3);
      const labelH = Math.round(clamp(secH * 0.34, 14, 20));
      const optH = Math.max(26, secH - labelH - 2);
      const oGap = 6;

      const sections = [];
      const s0Y = bodyY;
      const dW = Math.floor((contentW - oGap * 2) / 3);
      sections.push({ title: '台面舒展度', labelY: s0Y + labelH * 0.5 });
      LAYOUT_DENSITY_OPTIONS.forEach((opt, idx) => {
        modalBtns.push({
          id: `layout_density_${opt.id}`,
          kind: 'set_layout_density',
          targetId: opt.id,
          x: modalRect.x + mPad + idx * (dW + oGap),
          y: s0Y + labelH + 2,
          w: idx === 2 ? contentW - (dW + oGap) * 2 : dW,
          h: optH,
          label: opt.label,
          optTag: opt.tag,
        });
      });

      const s1Y = s0Y + secH + secGap;
      const hW = Math.floor((contentW - oGap) / 2);
      sections.push({ title: '分区顺序', labelY: s1Y + labelH * 0.5 });
      LAYOUT_ORDER_OPTIONS.forEach((opt, idx) => {
        modalBtns.push({
          id: `layout_order_${opt.id}`,
          kind: 'set_layout_order',
          targetId: opt.id,
          x: modalRect.x + mPad + idx * (hW + oGap),
          y: s1Y + labelH + 2,
          w: idx === 1 ? contentW - hW - oGap : hW,
          h: optH,
          label: opt.label,
          optDesc: opt.desc,
        });
      });

      const s2Y = s1Y + secH + secGap;
      sections.push({ title: '垃圾桶方位', labelY: s2Y + labelH * 0.5 });
      LAYOUT_TRASH_OPTIONS.forEach((opt, idx) => {
        modalBtns.push({
          id: `layout_trash_${opt.id}`,
          kind: 'set_layout_trash',
          targetId: opt.id,
          x: modalRect.x + mPad + idx * (hW + oGap),
          y: s2Y + labelH + 2,
          w: idx === 1 ? contentW - hW - oGap : hW,
          h: optH,
          label: opt.label,
        });
      });

      const resetW = Math.round(contentW * 0.34);
      modalBtns.push({
        id: 'layout_reset_default',
        kind: 'reset_layout',
        targetId: 'reset',
        x: modalRect.x + mPad,
        y: footerY,
        w: resetW,
        h: footerH,
        label: '恢复默认',
      });
      modalBtns.push({
        id: 'layout_close',
        kind: 'close_layout',
        targetId: 'done',
        x: modalRect.x + mPad + resetW + 8,
        y: footerY,
        w: contentW - resetW - 8,
        h: footerH,
        label: state.layoutReturnPhase === 'settings' ? '完成 · 返回设置' : '完成 · 返回营业',
      });

      modalMeta = {
        headerH,
        contentX: modalRect.x + mPad,
        contentW,
        sections,
      };
    } else if (state.phase === 'update_notice') {
      const mw = Math.round(clamp(sw * 0.9, 304, 560));
      const mh = Math.round(clamp(sh * 0.52, 370, 540));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const mPad = 14;
      const contentW = mw - mPad * 2;
      const headerH = Math.round(clamp(mh * 0.105, 38, 52));
      const tabH = Math.round(clamp(mh * 0.082, 30, 40));
      const tabY = modalRect.y + headerH + 6;
      const tabGap = 5;
      const tabW = Math.floor((contentW - tabGap * (UPDATE_NOTES.length - 1)) / UPDATE_NOTES.length);
      UPDATE_NOTES.forEach((note, idx) => {
        modalBtns.push({
          id: `notice_tab_${idx}`,
          kind: 'notice_tab',
          targetId: idx,
          x: modalRect.x + mPad + idx * (tabW + tabGap),
          y: tabY,
          w: idx === UPDATE_NOTES.length - 1 ? contentW - (tabW + tabGap) * idx : tabW,
          h: tabH,
          label: idx === 0 ? `${note.shortTag} 最新` : note.shortTag,
        });
      });

      const footerH = Math.round(clamp(mh * 0.11, 42, 54));
      const footerY = modalRect.y + mh - footerH - 12;
      const bodyY = tabY + tabH + 10;
      const bodyH = Math.max(170, footerY - bodyY - 10);

      modalBtns.push({
        id: 'notice_confirm',
        kind: 'confirm_notice',
        targetId: 'ok',
        x: modalRect.x + mPad,
        y: footerY,
        w: contentW,
        h: footerH,
        label: state.noticeReturnPhase === 'playing' ? '我知道了 · 开始营业' : '我知道了 · 返回',
      });

      modalMeta = {
        headerH,
        bodyRect: { x: modalRect.x + mPad, y: bodyY, w: contentW, h: bodyH },
      };
    } else if (state.phase === 'journal') {
      // 深夜治愈手账卡（满 3 心解锁暖心故事 + 每日 3 次留一份宵夜加速羁绊！）
      const mw = Math.round(clamp(sw * 0.9, 304, 540));
      const mh = Math.round(clamp(sh * 0.62, 400, 620));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const mPad = 16;
      const contentW = mw - mPad * 2;
      const footerH = Math.round(clamp(mh * 0.11, 40, 52));
      const footerY = modalRect.y + mh - footerH - 14;
      const feedBtnH = Math.round(clamp(mh * 0.11, 40, 52));
      const feedBtnY = footerY - feedBtnH - 10;

      modalBtns.push({
        id: 'journal_feed_btn',
        kind: 'feed_customer',
        targetId: state.journalCustomerId,
        x: modalRect.x + mPad,
        y: feedBtnY,
        w: contentW,
        h: feedBtnH,
        label: '留一份宵夜',
      });
      modalBtns.push({
        id: 'journal_close_btn',
        kind: 'close_journal',
        targetId: 'close',
        x: modalRect.x + mPad,
        y: footerY,
        w: contentW,
        h: footerH,
        label: '返回食客图鉴',
      });
      modalMeta = {
        contentX: modalRect.x + mPad,
        contentW,
        feedBtnY,
      };
    } else if (state.phase === 'leaderboard') {
      // 全服夜市荣誉榜（兴趣卡云端）/ 排档个人最佳战绩（抖音小站 local-only，绝不造假人行！）
      const lbKey = state.leaderboardTab || 'daily';
      const lbBoard = state.leaderboardData && state.leaderboardData[lbKey];
      const isLocalOnly = Boolean(lbBoard && lbBoard.status === 'local-only');
      const mw = Math.round(clamp(sw * 0.94, 316, 608));
      const mh = Math.round(clamp(sh * 0.82, 460, 820));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const mPad = 14;
      const contentW = mw - mPad * 2;
      const headerH = Math.round(clamp(mh * 0.082, 36, 50));
      let selfCardY;
      if (!isLocalOnly) {
        const tabH = Math.round(clamp(mh * 0.068, 30, 40));
        const tabY = modalRect.y + headerH + 6;
        const tGap = 5;
        const tW = Math.floor((contentW - tGap * (LEADERBOARD_TABS.length - 1)) / LEADERBOARD_TABS.length);
        LEADERBOARD_TABS.forEach((lt, idx) => {
          modalBtns.push({
            id: `lb_tab_${lt.id}`,
            kind: 'leaderboard_tab',
            targetId: lt.id,
            x: modalRect.x + mPad + idx * (tW + tGap),
            y: tabY,
            w: idx === LEADERBOARD_TABS.length - 1 ? contentW - (tW + tGap) * idx : tW,
            h: tabH,
            label: lt.label,
          });
        });
        selfCardY = tabY + tabH + 8;
      } else {
        selfCardY = modalRect.y + headerH + 6;
      }

      const selfCardH = Math.round(clamp(mh * (isLocalOnly ? 0.13 : 0.125), 58, 86));
      const selfCardRect = { x: modalRect.x + mPad, y: selfCardY, w: contentW, h: selfCardH };
      const avBtnW = Math.round(clamp(contentW * (isLocalOnly ? 0.2 : 0.16), 54, 86));
      const avBtnH = Math.max(26, Math.round(selfCardH * 0.44));
      if (isLocalOnly) {
        modalBtns.push({
          id: 'lb_cycle_avatar',
          kind: 'cycle_avatar',
          targetId: 1,
          x: selfCardRect.x + selfCardRect.w - avBtnW - 10,
          y: selfCardRect.y + Math.round((selfCardH - avBtnH) * 0.5),
          w: avBtnW,
          h: avBtnH,
          label: '换头像',
        });
      } else {
        const syncBtnW = Math.round(clamp(contentW * 0.22, 68, 108));
        modalBtns.push({
          id: 'lb_cycle_avatar',
          kind: 'cycle_avatar',
          targetId: 1,
          x: selfCardRect.x + selfCardRect.w - syncBtnW - avBtnW - 14,
          y: selfCardRect.y + Math.round((selfCardH - avBtnH) * 0.5),
          w: avBtnW,
          h: avBtnH,
          label: '换头像',
        });
        modalBtns.push({
          id: 'lb_submit_btn',
          kind: 'submit_leaderboard',
          targetId: 'submit',
          x: selfCardRect.x + selfCardRect.w - syncBtnW - 8,
          y: selfCardRect.y + Math.round((selfCardH - avBtnH) * 0.5),
          w: syncBtnW,
          h: avBtnH,
          label: '同步战绩',
        });
      }

      const footerH = Math.round(clamp(mh * 0.085, 38, 52));
      const footerY = modalRect.y + mh - footerH - 12;
      const listY = selfCardY + selfCardH + 8;
      const listH = Math.max(150, footerY - listY - 10);

      modalBtns.push({
        id: 'lb_close',
        kind: 'close_leaderboard',
        targetId: 'close',
        x: modalRect.x + mPad,
        y: footerY,
        w: contentW,
        h: footerH,
        label: '返回',
      });

      modalMeta = {
        headerH,
        isLocalOnly,
        selfCardRect,
        listRect: { x: modalRect.x + mPad, y: listY, w: contentW, h: listH },
      };
    } else if (state.phase === 'day_summary') {
      const mw = Math.round(clamp(sw * 0.94, 316, 608));
      const mh = Math.round(clamp(sh * 0.8, 460, 920));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const actionW = Math.floor((mw - 42) / 2);
      const actionH = Math.max(44, Math.round(52 * scale));
      const actionY = modalRect.y + mh - actionH - 14;

      const quickH = Math.max(30, Math.round(36 * scale));
      const quickY = actionY - quickH - 8;
      const qGap = 6;
      const qW3 = Math.floor((mw - 32 - qGap * 2) / 3);
      modalBtns.push({
        id: 'summary_open_sourcing',
        kind: 'open_shop',
        targetId: 'sourcing',
        x: modalRect.x + 16,
        y: quickY,
        w: qW3,
        h: quickH,
        label: '午夜进货',
      });
      modalBtns.push({
        id: 'summary_open_photo',
        kind: 'open_photo',
        targetId: 'photo',
        x: modalRect.x + 16 + qW3 + qGap,
        y: quickY,
        w: qW3,
        h: quickH,
        label: '拍店面',
      });
      modalBtns.push({
        id: 'summary_open_leaderboard',
        kind: 'open_leaderboard',
        targetId: 'daily',
        x: modalRect.x + 16 + (qW3 + qGap) * 2,
        y: quickY,
        w: mw - 32 - (qW3 + qGap) * 2,
        h: quickH,
        label: '荣誉榜',
      });

      const selH = Math.max(28, Math.round(34 * scale));
      const selY = quickY - selH - 8;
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
      const mh = Math.round(clamp(sh * 0.89, 490, 920));
      modalRect = {
        x: Math.round(box.left + (sw - mw) * 0.5),
        y: Math.round(box.top + (sh - mh) * 0.5),
        w: mw,
        h: mh,
      };
      const mPad = 12;
      const headerH = Math.round(clamp(mh * 0.068, 32, 46));
      // 2 行 × 5 列宽敞标签栏（10 大终极经营系统一键直达，含 5 饮品与深夜料理研发台，零拥挤！）
      const tabRowH = Math.round(clamp(mh * 0.048, 26, 36));
      const tabRowGap = 4;
      const tabY = modalRect.y + headerH + 4;
      const tabGap = 4;
      const tabDefs = [
        { id: 'expand', label: '扩店' },
        { id: 'staff', label: '招人' },
        { id: 'dishes', label: '菜系' },
        { id: 'drinks', label: '饮品' },
        { id: 'lab', label: '研发' },
        { id: 'dex', label: '图鉴' },
        { id: 'sourcing', label: '进货' },
        { id: 'decor', label: '装潢' },
        { id: 'branches', label: '分店' },
        { id: 'days', label: '选关' },
      ];
      const tabCols = 5;
      const tabW = Math.floor((mw - mPad * 2 - tabGap * (tabCols - 1)) / tabCols);
      tabDefs.forEach((td, idx) => {
        const col = idx % tabCols;
        const row = Math.floor(idx / tabCols);
        modalBtns.push({
          id: `tab_${td.id}`,
          kind: 'shop_tab',
          targetId: td.id,
          x: modalRect.x + mPad + col * (tabW + tabGap),
          y: tabY + row * (tabRowH + tabRowGap),
          w: col === tabCols - 1 ? mw - mPad * 2 - (tabW + tabGap) * col : tabW,
          h: tabRowH,
          label: td.label,
        });
      });

      const tabTotalH = tabRowH * 2 + tabRowGap;
      const footerH = Math.round(clamp(mh * 0.075, 36, 48));
      const footerY = modalRect.y + mh - footerH - 10;
      const contentY = tabY + tabTotalH + 8;
      const contentH = Math.max(200, footerY - contentY - 8);
      const contentW = mw - mPad * 2;
      const activeTab = state.shopTab || 'expand';

      modalMeta = {
        headerH,
        tabY,
        tabH: tabTotalH,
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
        // 顶部状态条 + 5 菜系筛选条（烧烤/主食/粉面/海鲜/料理）+ 当前菜系 3~4 道菜宽敞大卡 + 设今日招牌按钮
        const infoH = Math.round(clamp(contentH * 0.064, 20, 28));
        const filterH = Math.round(clamp(contentH * 0.09, 28, 38));
        const filterY = contentY + infoH + 4;
        const fGap = 4;
        const fW = Math.floor((contentW - fGap * (CUISINES.length - 1)) / CUISINES.length);
        const selectedCuisine = CUISINE_MAP[state.dishCuisineFilter] ? state.dishCuisineFilter : 'bbq';

        CUISINES.forEach((c, idx) => {
          modalBtns.push({
            id: `filter_${c.id}`,
            kind: 'cuisine_filter',
            targetId: c.id,
            x: modalRect.x + mPad + idx * (fW + fGap),
            y: filterY,
            w: idx === CUISINES.length - 1 ? contentW - (fW + fGap) * idx : fW,
            h: filterH,
            label: c.name,
          });
        });

        const listY = filterY + filterH + 6;
        const listH = Math.max(150, contentY + contentH - listY);
        const cuisineDishes = DISHES.filter((d) => d.cuisine === selectedCuisine);
        const rGap = cuisineDishes.length >= 5 ? 4 : cuisineDishes.length >= 4 ? 5 : 8;
        const cardH = Math.floor((listH - rGap * Math.max(0, cuisineDishes.length - 1)) / Math.max(1, cuisineDishes.length));
        const unlockedSet = new Set(state.unlockedDishes || DEFAULT_UNLOCKED_DISHES);
        const activeMenuSet = new Set(state.activeMenuDishes || DEFAULT_UNLOCKED_DISHES);
        const dishRowsMeta = [];

        cuisineDishes.forEach((dish, idx) => {
          const cy = listY + idx * (cardH + rGap);
          const rr = { x: modalRect.x + mPad, y: cy, w: contentW, h: cardH };
          const isUnlocked = unlockedSet.has(dish.id);
          const isListed = activeMenuSet.has(dish.id);
          const isSig = isListed && isSignatureDishRender(state, dish.id);
          dishRowsMeta.push({ dish, rect: rr, isUnlocked, isListed, isSig });

          const rightColW = Math.round(clamp(contentW * 0.36, 114, 206));
          const rightX = rr.x + rr.w - rightColW - 6;

          if (!isUnlocked) {
            const btnH = Math.max(24, Math.min(40, Math.round(cardH * 0.52)));
            const btnY = cy + Math.round((cardH - btnH) * 0.5);
            modalBtns.push({
              id: `unlock_${dish.id}`,
              kind: 'unlock_dish',
              targetId: dish.id,
              x: rightX,
              y: btnY,
              w: rightColW,
              h: btnH,
              label: dish.isHiddenPrivate ? '私房菜' : '解锁',
              rowRect: rr,
            });
          } else {
            const bGap = 3;
            const rowBtnH = Math.max(20, Math.min(36, Math.floor((cardH - 8 - bGap) / 2)));
            const topY = cy + Math.round((cardH - (rowBtnH * 2 + bGap)) * 0.5);
            const botY = topY + rowBtnH + bGap;

            if (isListed) {
              const sigW = Math.floor((rightColW - bGap) * 0.56);
              const menuW = rightColW - bGap - sigW;
              modalBtns.push({
                id: `sig_${dish.id}`,
                kind: 'set_signature_dish',
                targetId: dish.id,
                x: rightX,
                y: topY,
                w: sigW,
                h: rowBtnH,
                label: isSig ? '招牌中' : '设招牌',
                rowRect: rr,
              });
              modalBtns.push({
                id: `menu_${dish.id}`,
                kind: 'toggle_menu_dish',
                targetId: dish.id,
                x: rightX + sigW + bGap,
                y: topY,
                w: menuW,
                h: rowBtnH,
                label: '下架',
                rowRect: rr,
              });
            } else {
              modalBtns.push({
                id: `menu_${dish.id}`,
                kind: 'toggle_menu_dish',
                targetId: dish.id,
                x: rightX,
                y: topY,
                w: rightColW,
                h: rowBtnH,
                label: '上架',
                rowRect: rr,
              });
            }

            const lv = (state.dishLevels && state.dishLevels[dish.id]) || 1;
            modalBtns.push({
              id: `upgrade_${dish.id}`,
              kind: lv >= MAX_DISH_LEVEL ? 'upgrade_gold_star' : 'upgrade_dish',
              targetId: dish.id,
              x: rightX,
              y: botY,
              w: rightColW,
              h: rowBtnH,
              label: lv >= MAX_DISH_LEVEL ? '金星突破' : '强化',
              rowRect: rr,
            });
          }
        });

        modalMeta.dishes = {
          infoRect: { x: modalRect.x + mPad, y: contentY, w: contentW, h: infoH },
          selectedCuisine,
          rows: dishRowsMeta,
        };
      } else if (activeTab === 'drinks') {
        // v4.0 5 款饮品装备与 Lv.1–5 升级页
        const infoH = Math.round(clamp(contentH * 0.072, 22, 30));
        const listY = contentY + infoH + 6;
        const listH = Math.max(160, contentY + contentH - listY);
        const rGap = 6;
        const cardH = Math.floor((listH - rGap * (DRINKS.length - 1)) / DRINKS.length);
        const unlockedD = state.unlockedDrinks || DEFAULT_UNLOCKED_DRINKS;
        const equippedD = state.equippedDrinks || DEFAULT_EQUIPPED_DRINKS;
        const drinkRowsMeta = [];

        DRINKS.forEach((drink, idx) => {
          const cy = listY + idx * (cardH + rGap);
          const rr = { x: modalRect.x + mPad, y: cy, w: contentW, h: cardH };
          const isUnlocked = arrHas(unlockedD, drink.id);
          const eqSlot = equippedD.indexOf(drink.id);
          drinkRowsMeta.push({ drink, rect: rr, isUnlocked, eqSlot });

          const rightColW = Math.round(clamp(contentW * 0.36, 114, 200));
          const rightX = rr.x + rr.w - rightColW - 6;

          if (!isUnlocked) {
            const btnH = Math.max(26, Math.min(40, Math.round(cardH * 0.56)));
            modalBtns.push({
              id: `unlock_drink_${drink.id}`,
              kind: 'unlock_drink',
              targetId: drink.id,
              x: rightX,
              y: cy + Math.round((cardH - btnH) * 0.5),
              w: rightColW,
              h: btnH,
              label: `解锁 ¥${drink.unlockCost}`,
              rowRect: rr,
            });
          } else {
            const bGap = 4;
            const rowBtnH = Math.max(20, Math.min(34, Math.floor((cardH - 8 - bGap) / 2)));
            const topY = cy + Math.round((cardH - (rowBtnH * 2 + bGap)) * 0.5);
            const botY = topY + rowBtnH + bGap;

            modalBtns.push({
              id: `equip_drink_${drink.id}`,
              kind: 'equip_drink',
              targetId: drink.id,
              x: rightX,
              y: topY,
              w: rightColW,
              h: rowBtnH,
              label: eqSlot >= 0 ? `已上吧台(${eqSlot + 1})` : '装备至吧台',
              rowRect: rr,
            });
            modalBtns.push({
              id: `upgrade_drink_${drink.id}`,
              kind: 'upgrade_drink',
              targetId: drink.id,
              x: rightX,
              y: botY,
              w: rightColW,
              h: rowBtnH,
              label: '升级',
              rowRect: rr,
            });
          }
        });
        modalMeta.drinks = {
          infoRect: { x: modalRect.x + mPad, y: contentY, w: contentW, h: infoH },
          rows: drinkRowsMeta,
        };
      } else if (activeTab === 'lab') {
        // v4.0 深夜料理研发台（5 主料 × 5 灵魂汤酱 × 4 点睛配料 = 100 创意组合 + 最多 6 道私房自研菜）
        const topPreviewH = Math.round(clamp(contentH * 0.165, 58, 92));
        const previewRect = { x: modalRect.x + mPad, y: contentY, w: contentW, h: topPreviewH };
        const craftW = Math.round(clamp(contentW * 0.32, 96, 158));
        const craftH = Math.max(32, topPreviewH - 14);
        modalBtns.push({
          id: 'btn_lab_craft',
          kind: 'lab_craft',
          targetId: 'craft',
          x: previewRect.x + previewRect.w - craftW - 6,
          y: previewRect.y + Math.round((topPreviewH - craftH) * 0.5),
          w: craftW,
          h: craftH,
          label: `研发 ¥${LAB_CRAFT_COST}`,
        });

        const selStartY = contentY + topPreviewH + 5;
        const selRowH = Math.round(clamp(contentH * 0.088, 28, 40));
        const selGap = 4;
        const bGap = 4;

        // 行 1: 5 主料
        const baseW = Math.floor((contentW - bGap * (LAB_BASES.length - 1)) / LAB_BASES.length);
        LAB_BASES.forEach((b, idx) => {
          modalBtns.push({
            id: `lab_base_${b.id}`,
            kind: 'lab_select_base',
            targetId: b.id,
            x: modalRect.x + mPad + idx * (baseW + bGap),
            y: selStartY,
            w: idx === LAB_BASES.length - 1 ? contentW - (baseW + bGap) * idx : baseW,
            h: selRowH,
            label: b.shortName,
          });
        });

        // 行 2: 5 灵魂汤酱
        const sauceY = selStartY + selRowH + selGap;
        const sauceW = Math.floor((contentW - bGap * (LAB_SAUCES.length - 1)) / LAB_SAUCES.length);
        LAB_SAUCES.forEach((s, idx) => {
          modalBtns.push({
            id: `lab_sauce_${s.id}`,
            kind: 'lab_select_sauce',
            targetId: s.id,
            x: modalRect.x + mPad + idx * (sauceW + bGap),
            y: sauceY,
            w: idx === LAB_SAUCES.length - 1 ? contentW - (sauceW + bGap) * idx : sauceW,
            h: selRowH,
            label: s.shortName,
          });
        });

        // 行 3: 4 点睛配料
        const topY = sauceY + selRowH + selGap;
        const topW = Math.floor((contentW - bGap * (LAB_TOPPINGS.length - 1)) / LAB_TOPPINGS.length);
        LAB_TOPPINGS.forEach((t, idx) => {
          modalBtns.push({
            id: `lab_top_${t.id}`,
            kind: 'lab_select_topping',
            targetId: t.id,
            x: modalRect.x + mPad + idx * (topW + bGap),
            y: topY,
            w: idx === LAB_TOPPINGS.length - 1 ? contentW - (topW + bGap) * idx : topW,
            h: selRowH,
            label: t.shortName,
          });
        });

        // 下半区：已研发私房菜列表（最多 6 道，2 列 × 3 行整洁网格，带上架/下架、改名、删除）
        const listTitleY = topY + selRowH + 8;
        const listTitleH = Math.round(clamp(contentH * 0.055, 16, 22));
        const gridY = listTitleY + listTitleH + 3;
        const gridH = Math.max(96, contentY + contentH - gridY);
        const cGap = 6;
        const rGap = 5;
        const cellW = Math.floor((contentW - cGap) / 2);
        const cellH = Math.floor((gridH - rGap * 2) / 3);
        const customList = state.customDishes || [];
        const activeMenuSet = new Set(state.activeMenuDishes || []);
        const labCards = [];

        for (let i = 0; i < Math.min(MAX_CUSTOM_DISHES, customList.length); i++) {
          const cd = customList[i];
          const col = i % 2;
          const row = Math.floor(i / 2);
          const cx = modalRect.x + mPad + col * (cellW + cGap);
          const cy = gridY + row * (cellH + rGap);
          const rr = { x: cx, y: cy, w: col === 1 ? contentW - cellW - cGap : cellW, h: cellH };
          const isListed = activeMenuSet.has(cd.id);
          labCards.push({ dish: cd, rect: rr, isListed });

          const actH = Math.max(18, Math.min(24, Math.round(cellH * 0.34)));
          const actY = cy + cellH - actH - 4;
          const actGap = 3;
          const innerW2 = rr.w - 8;
          const menuW = Math.round(innerW2 * 0.38);
          const renW = Math.round(innerW2 * 0.34);
          const delW = Math.max(24, innerW2 - menuW - renW - actGap * 2);

          modalBtns.push({
            id: `lab_menu_${cd.id}`,
            kind: 'toggle_menu_dish',
            targetId: cd.id,
            x: cx + 4,
            y: actY,
            w: menuW,
            h: actH,
            label: isListed ? '下架' : '上架',
          });
          modalBtns.push({
            id: `lab_ren_${cd.id}`,
            kind: 'lab_rename_dish',
            targetId: cd.id,
            x: cx + 4 + menuW + actGap,
            y: actY,
            w: renW,
            h: actH,
            label: '改名',
          });
          modalBtns.push({
            id: `lab_del_${cd.id}`,
            kind: 'lab_delete_dish',
            targetId: cd.id,
            x: cx + 4 + menuW + renW + actGap * 2,
            y: actY,
            w: delW,
            h: actH,
            label: '删',
          });
        }

        modalMeta.lab = {
          previewRect,
          listTitleY: listTitleY + listTitleH * 0.5,
          gridRect: { x: modalRect.x + mPad, y: gridY, w: contentW, h: gridH },
          cards: labCards,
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

        // 6×5 食客网格每个格均可轻点打开「深夜治愈手账卡」！
        const dCols = 6;
        const dRows = 5;
        const dPad = 4;
        const dGap = 3;
        const dCellW = Math.floor((contentW - dPad * 2 - dGap * (dCols - 1)) / dCols);
        const dCellH = Math.floor((dexGridH - dPad * 2 - dGap * (dRows - 1)) / dRows);
        for (let ci = 0; ci < CUSTOMERS.length; ci++) {
          const cust = CUSTOMERS[ci];
          const col = ci % dCols;
          const row = Math.floor(ci / dCols);
          modalBtns.push({
            id: `journal_${cust.id}`,
            kind: 'open_journal',
            targetId: cust.id,
            x: modalRect.x + mPad + dPad + col * (dCellW + dGap),
            y: dexGridY + dPad + row * (dCellH + dGap),
            w: dCellW,
            h: dCellH,
            label: cust.name,
            isDexCell: true,
          });
        }
      } else if (activeTab === 'sourcing') {
        // 午夜海港进货盲盒 + 秘传残页与鲜货 Buff 状态
        const topBarH = Math.round(clamp(contentH * 0.145, 50, 74));
        const topBarRect = { x: modalRect.x + mPad, y: contentY, w: contentW, h: topBarH };
        const refBtnW = Math.round(clamp(contentW * 0.3, 88, 146));
        const refBtnH = Math.max(28, topBarH - 16);
        modalBtns.push({
          id: 'btn_refresh_sourcing',
          kind: 'refresh_sourcing',
          targetId: 'refresh',
          x: topBarRect.x + topBarRect.w - refBtnW - 6,
          y: topBarRect.y + Math.round((topBarH - refBtnH) * 0.5),
          w: refBtnW,
          h: refBtnH,
          label: '刷新货单',
        });

        const listY = contentY + topBarH + 8;
        const listH = Math.max(150, contentY + contentH - listY);
        const cGap = 8;
        const cardH = Math.floor((listH - cGap * 2) / 3);
        const crateRows = [];
        SOURCING_CRATES.forEach((crate, idx) => {
          const cy = listY + idx * (cardH + cGap);
          const rr = { x: modalRect.x + mPad, y: cy, w: contentW, h: cardH };
          crateRows.push({ crate, idx, rect: rr });
          const buyW = Math.round(clamp(contentW * 0.3, 88, 146));
          const buyH = Math.max(32, Math.min(46, Math.round(cardH * 0.56)));
          modalBtns.push({
            id: `buy_${crate.id}`,
            kind: 'buy_sourcing',
            targetId: crate.id,
            x: rr.x + rr.w - buyW - 8,
            y: cy + Math.round((cardH - buyH) * 0.5),
            w: buyW,
            h: buyH,
            label: `进货 ¥${crate.cost}`,
            rowRect: rr,
          });
        });

        modalMeta.sourcing = {
          topBarRect,
          crateRows,
        };
      } else if (activeTab === 'decor') {
        // 实景像素排档装潢 + 144 种预设门头匾额
        const infoH = Math.round(clamp(contentH * 0.08, 26, 36));
        const slotH = Math.round(clamp(contentH * 0.085, 28, 38));
        const slotY = contentY + infoH + 4;
        const sGap = 4;
        const sW = Math.floor((contentW - sGap * (DECOR_SLOTS.length - 1)) / DECOR_SLOTS.length);
        const curSlot = DECOR_SLOTS.some((s) => s.id === state.decorSlotFilter) ? state.decorSlotFilter : 'lighting';

        DECOR_SLOTS.forEach((sl, idx) => {
          modalBtns.push({
            id: `decor_slot_${sl.id}`,
            kind: 'decor_slot',
            targetId: sl.id,
            x: modalRect.x + mPad + idx * (sW + sGap),
            y: slotY,
            w: idx === DECOR_SLOTS.length - 1 ? contentW - (sW + sGap) * idx : sW,
            h: slotH,
            label: sl.name,
          });
        });

        const bodyY = slotY + slotH + 8;
        const bodyH = Math.max(150, contentY + contentH - bodyY);
        const decorRows = [];

        if (curSlot === 'plaque') {
          const previewH = Math.round(clamp(bodyH * 0.3, 66, 118));
          const ctrlY = bodyY + previewH + 10;
          const rowH = Math.round(clamp(bodyH * 0.2, 42, 64));
          const stepW = Math.round(clamp(contentW * 0.22, 60, 108));

          // 前缀 12 选
          modalBtns.push({
            id: 'plaque_prefix_prev',
            kind: 'step_plaque',
            targetId: { part: 'prefix', delta: -1 },
            x: modalRect.x + mPad,
            y: ctrlY,
            w: stepW,
            h: rowH,
            label: '◀ 前缀',
          });
          modalBtns.push({
            id: 'plaque_prefix_next',
            kind: 'step_plaque',
            targetId: { part: 'prefix', delta: 1 },
            x: modalRect.x + mPad + contentW - stepW,
            y: ctrlY,
            w: stepW,
            h: rowH,
            label: '前缀 ▶',
          });
          // 后缀 12 选
          const row2Y = ctrlY + rowH + 10;
          modalBtns.push({
            id: 'plaque_suffix_prev',
            kind: 'step_plaque',
            targetId: { part: 'suffix', delta: -1 },
            x: modalRect.x + mPad,
            y: row2Y,
            w: stepW,
            h: rowH,
            label: '◀ 后缀',
          });
          modalBtns.push({
            id: 'plaque_suffix_next',
            kind: 'step_plaque',
            targetId: { part: 'suffix', delta: 1 },
            x: modalRect.x + mPad + contentW - stepW,
            y: row2Y,
            w: stepW,
            h: rowH,
            label: '后缀 ▶',
          });

          const photoBtnY = row2Y + rowH + 12;
          const photoBtnH = Math.max(36, Math.min(54, bodyY + bodyH - photoBtnY));
          const bGap2 = 8;
          const randW = Math.floor((contentW - bGap2) * 0.48);
          modalBtns.push({
            id: 'decor_random_shop_name',
            kind: 'randomize_shop_name',
            targetId: 'random',
            x: modalRect.x + mPad,
            y: photoBtnY,
            w: randW,
            h: photoBtnH,
            label: '随机店名',
          });
          modalBtns.push({
            id: 'decor_rename_shop',
            kind: 'request_rename_shop',
            targetId: 'shop_name',
            x: modalRect.x + mPad + randW + bGap2,
            y: photoBtnY,
            w: contentW - randW - bGap2,
            h: photoBtnH,
            label: '自定义店名',
          });

          modalMeta.decor = {
            infoRect: { x: modalRect.x + mPad, y: contentY, w: contentW, h: infoH },
            curSlot,
            plaquePreviewRect: { x: modalRect.x + mPad, y: bodyY, w: contentW, h: previewH },
            prefixRowY: ctrlY + rowH * 0.5,
            suffixRowY: row2Y + rowH * 0.5,
          };
        } else {
          const items = DECOR_ITEMS.filter((d) => d.slot === curSlot);
          const rGap = items.length >= 6 ? 4 : 6;
          const cardH = Math.floor((bodyH - rGap * Math.max(0, items.length - 1)) / Math.max(1, items.length));
          items.forEach((item, idx) => {
            const cy = bodyY + idx * (cardH + rGap);
            const rr = { x: modalRect.x + mPad, y: cy, w: contentW, h: cardH };
            decorRows.push({ item, rect: rr });
            const actW = Math.round(clamp(contentW * 0.28, 78, 132));
            const actH = Math.max(24, Math.min(38, cardH - 10));
            modalBtns.push({
              id: `decor_item_${item.id}`,
              kind: 'buy_equip_decor',
              targetId: item.id,
              x: rr.x + rr.w - actW - 6,
              y: cy + Math.round((cardH - actH) * 0.5),
              w: actW,
              h: actH,
              label: item.name,
              rowRect: rr,
            });
          });
          modalMeta.decor = {
            infoRect: { x: modalRect.x + mPad, y: contentY, w: contentW, h: infoH },
            curSlot,
            rows: decorRows,
          };
        }
      } else if (activeTab === 'branches') {
        // 四大城市夜市分店换景 + 老店派驻休息室员工收租分红
        const divBarH = Math.round(clamp(contentH * 0.11, 38, 54));
        const divBarRect = { x: modalRect.x + mPad, y: contentY, w: contentW, h: divBarH };
        const claimW = Math.round(clamp(contentW * 0.3, 86, 144));
        const claimH = Math.max(26, divBarH - 12);
        modalBtns.push({
          id: 'btn_claim_branch_dividend',
          kind: 'claim_branch_dividend',
          targetId: 'claim',
          x: divBarRect.x + divBarRect.w - claimW - 6,
          y: divBarRect.y + Math.round((divBarH - claimH) * 0.5),
          w: claimW,
          h: claimH,
          label: '一键收租',
        });

        const stationPanelH = Math.round(clamp(contentH * 0.24, 88, 148));
        const distListY = contentY + divBarH + 6;
        const distListH = Math.max(140, contentY + contentH - distListY - stationPanelH - 8);
        const dGap = 5;
        const dRowH = Math.floor((distListH - dGap * (DISTRICTS.length - 1)) / DISTRICTS.length);
        const unlockedSet = new Set(state.unlockedDistricts || ['harbor']);
        const distRows = [];

        // 默认选中一个已解锁非当前的老店用于派驻展示
        let focusBranch = state.branchSelectedId;
        if (!focusBranch || !unlockedSet.has(focusBranch) || focusBranch === state.currentDistrict) {
          focusBranch = (state.unlockedDistricts || ['harbor']).find((id) => id !== state.currentDistrict) || null;
        }

        DISTRICTS.forEach((dist, idx) => {
          const cy = distListY + idx * (dRowH + dGap);
          const rr = { x: modalRect.x + mPad, y: cy, w: contentW, h: dRowH };
          const isUnlocked = unlockedSet.has(dist.id);
          const isCurrent = state.currentDistrict === dist.id;
          distRows.push({ dist, rect: rr, isUnlocked, isCurrent, isFocus: focusBranch === dist.id });

          const actW = Math.round(clamp(contentW * 0.27, 78, 128));
          const actH = Math.max(24, Math.min(36, dRowH - 10));
          modalBtns.push({
            id: `district_${dist.id}`,
            kind: 'select_district',
            targetId: dist.id,
            x: rr.x + rr.w - actW - 6,
            y: cy + Math.round((dRowH - actH) * 0.5),
            w: actW,
            h: actH,
            label: isCurrent ? '营业中' : isUnlocked ? '切换营业' : `¥${dist.cost}`,
            rowRect: rr,
          });
          if (isUnlocked && !isCurrent) {
            const pickW = Math.round(clamp(contentW * 0.18, 52, 82));
            modalBtns.push({
              id: `branch_focus_${dist.id}`,
              kind: 'branch_pick_focus',
              targetId: dist.id,
              x: rr.x + rr.w - actW - pickW - 10,
              y: cy + Math.round((dRowH - actH) * 0.5),
              w: pickW,
              h: actH,
              label: '派驻',
            });
          }
        });

        const stPanelY = distListY + distListH + 8;
        const stPanelRect = { x: modalRect.x + mPad, y: stPanelY, w: contentW, h: stationPanelH };
        const restingStaff = (state.hiredStaff || []).filter((h) => !h.assigned && STAFF_MAP[h.id]);
        const stationedAtFocus = (focusBranch && state.stationedStaff && state.stationedStaff[focusBranch]) || [];
        const staffPillBtns = [];
        if (focusBranch && restingStaff.length > 0) {
          const cols = Math.min(4, restingStaff.length);
          const pGap = 5;
          const pW = Math.floor((contentW - 14 - pGap * (cols - 1)) / cols);
          const pH = Math.max(28, Math.min(44, Math.round(stationPanelH * 0.44)));
          const pY = stPanelY + stationPanelH - pH - 8;
          restingStaff.slice(0, 4).forEach((entry, idx) => {
            const isHere = stationedAtFocus.includes(entry.id);
            const btn = {
              id: `station_${focusBranch}_${entry.id}`,
              kind: isHere ? 'unstation_staff' : 'station_staff',
              targetId: { districtId: focusBranch, staffId: entry.id },
              x: stPanelRect.x + 7 + idx * (pW + pGap),
              y: pY,
              w: pW,
              h: pH,
              label: STAFF_MAP[entry.id].shortName || STAFF_MAP[entry.id].name,
              staffEntry: entry,
              isHere,
            };
            staffPillBtns.push(btn);
            modalBtns.push(btn);
          });
        }

        modalMeta.branches = {
          divBarRect,
          distRows,
          stPanelRect,
          focusBranch,
          restingCount: restingStaff.length,
          staffPillBtns,
        };
      }

      // 经营中心底栏：拍店面 | 荣誉榜 | 继续营业/返回账本（设置与公告已独立拆分到顶部 HUD！）
      const fGap = 6;
      const photoBtnW = Math.round(clamp(contentW * 0.24, 72, 134));
      const rankBtnW = Math.round(clamp(contentW * 0.24, 72, 134));
      const closeBtnW = contentW - photoBtnW - rankBtnW - fGap * 2;
      modalBtns.push({
        id: 'shop_open_photo',
        kind: 'open_photo',
        targetId: 'photo',
        x: modalRect.x + mPad,
        y: footerY,
        w: photoBtnW,
        h: footerH,
        label: '拍店面',
      });
      modalBtns.push({
        id: 'shop_open_leaderboard',
        kind: 'open_leaderboard',
        targetId: 'daily',
        x: modalRect.x + mPad + photoBtnW + fGap,
        y: footerY,
        w: rankBtnW,
        h: footerH,
        label: '荣誉榜',
      });
      modalBtns.push({
        id: 'modal_close_shop',
        kind: 'close_shop',
        targetId: 'resume',
        x: modalRect.x + mPad + photoBtnW + rankBtnW + fGap * 2,
        y: footerY,
        w: closeBtnW,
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
    if (noticeBtn) hitboxes.push(noticeBtn);
    if (settingsBtn) hitboxes.push(settingsBtn);
    if (pauseBtn) hitboxes.push(pauseBtn);
    if (feverBtn && state && state.feverReady && !state.feverActive) {
      hitboxes.push(feverBtn);
    }
    if (doorwayBtn) {
      hitboxes.push(doorwayBtn);
    }
    hitboxes.push(trashBtn);
    seats.forEach((s) => hitboxes.push(s));
    stoves.forEach((s) => hitboxes.push(s));
    drinkBtns.forEach((b) => hitboxes.push(b));
    dishBtns.forEach((b) => hitboxes.push(b));
    refillBtns.forEach((b) => hitboxes.push(b));
  }

  const layoutResult = {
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
    layoutSettings,
    workspaceRatioActual: (contentBottom - counterY) / sh,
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
    emptyDishSlots,
    refillBtns,
    shopBtn,
    noticeBtn,
    settingsBtn,
    pauseBtn,
    feverBtn,
    doorwayBtn,
    modalRect,
    modalBtns,
    modalMeta,
    hitboxes,
  };
  _layoutCacheKey = cacheKey;
  _layoutCacheValue = layoutResult;
  return layoutResult;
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

// 绘制背景图（精准分区映射 360×780 / 180×390 分店夜景 + 像素厨台木框与黄铜台沿 + 扩店 Lv.3 金檐装饰）
function drawBackground(ctx, state, layout, assets) {
  const { width, height, box, sw, counterY, deckY, isCard } = layout;
  const bg = assets && assets.bg;
  const bgReady = Boolean(bg && (bg.width > 0 || bg.naturalWidth > 0) && bg.complete !== false);
  const tier = state.shopTier || 0;

  if (bgReady) {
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

    // 下半屏温润像素厨台木框与暗漆木底板（让上实景排档与下操作台浑然一体！）
    const deckStart = Math.round(deckY) - (isCard ? 3 : 5);
    const deckSpanH = Math.max(1, height - deckStart);
    syncFillStyle(ctx, 'rgba(24, 13, 19, 0.72)');
    ctx.fillRect(0, deckStart, width, deckSpanH);
    // 微妙纵木纹暗条（纯 fillRect 零开销）
    const slatStep = isCard ? 28 : 44;
    syncFillStyle(ctx, 'rgba(12, 6, 11, 0.28)');
    for (let sx = slatStep; sx < width; sx += slatStep) {
      ctx.fillRect(sx, deckStart + 6, 2, Math.max(0, deckSpanH - 6));
    }
    // 厨台左右深漆木立柱边饰
    const railW = isCard ? 3 : 5;
    syncFillStyle(ctx, '#3b2017');
    ctx.fillRect(0, deckStart, railW, deckSpanH);
    ctx.fillRect(width - railW, deckStart, railW, deckSpanH);
    syncFillStyle(ctx, '#6e3d26');
    ctx.fillRect(railW, deckStart + 4, 1, Math.max(0, deckSpanH - 4));
    ctx.fillRect(width - railW - 1, deckStart + 4, 1, Math.max(0, deckSpanH - 4));

    // 厨台顶沿黄铜/暖木台沿高光横梁（衔接中段灶台吧台与下方操作区！）
    const railY = Math.round(deckY) - (isCard ? 3 : 5);
    syncFillStyle(ctx, PALETTE.outline);
    ctx.fillRect(0, railY - 1, width, 1);
    syncFillStyle(ctx, tier >= 3 ? PALETTE.gold : '#dca058');
    ctx.fillRect(0, railY, width, isCard ? 1 : 2);
    syncFillStyle(ctx, '#6b3a22');
    ctx.fillRect(0, railY + (isCard ? 1 : 2), width, isCard ? 2 : 3);
    syncFillStyle(ctx, PALETTE.outline);
    ctx.fillRect(0, railY + (isCard ? 3 : 5), width, 1);
    // 均匀黄铜像素小铆钉沿台沿点缀
    const studStep = isCard ? 38 : 64;
    syncFillStyle(ctx, tier >= 3 ? '#fff3a8' : '#f2c272');
    for (let sx = Math.round(box.left + 14); sx < box.right - 10; sx += studStep) {
      ctx.fillRect(sx, railY + (isCard ? 1 : 2), 2, 2);
    }

    const topEnd = (layout.subHudRect ? layout.subHudRect.y + layout.subHudRect.h : layout.hudRect.y + layout.hudRect.h) + 6;
    const tStep = Math.ceil(topEnd / 2);
    syncFillStyle(ctx, 'rgba(14, 10, 20, 0.50)');
    ctx.fillRect(0, 0, width, tStep);
    syncFillStyle(ctx, 'rgba(14, 10, 20, 0.22)');
    ctx.fillRect(0, tStep, width, Math.max(0, topEnd - tStep));

    // 实景装潢 · 吧台材质饰条（精准贴合 counterY 吧台台沿！）
    const eqBarId = state.decorEquipped && state.decorEquipped.counterMat;
    const barDecor = eqBarId && eqBarId !== 'bar_pine' ? DECOR_ITEM_MAP[eqBarId] : null;
    if (barDecor && barDecor.topColor) {
      syncFillStyle(ctx, barDecor.topColor);
      ctx.fillRect(0, Math.round(counterY - 6), width, 6);
      syncFillStyle(ctx, barDecor.hiColor || PALETTE.gold);
      ctx.fillRect(0, Math.round(counterY - 6), width, 2);
      syncFillStyle(ctx, barDecor.edgeColor || PALETTE.outline);
      ctx.fillRect(0, Math.round(counterY - 1), width, 2);
    } else {
      // 经典原木吧台精修台沿暖木高光线
      syncFillStyle(ctx, 'rgba(235, 182, 118, 0.62)');
      ctx.fillRect(0, Math.round(counterY - 2), width, 2);
      syncFillStyle(ctx, PALETTE.outline);
      ctx.fillRect(0, Math.round(counterY), width, 1);
    }
    return true;
  }

  drawFallbackTavernBg(ctx, width, height, state.timeSec, layout, state.currentDistrict || 'harbor');
  // 兜底背景同样铺设暖木黄铜厨台沿与吧台材质饰条
  const railY = Math.round(deckY) - (isCard ? 3 : 4);
  syncFillStyle(ctx, tier >= 3 ? PALETTE.gold : '#dca058');
  ctx.fillRect(0, railY, width, 2);
  syncFillStyle(ctx, PALETTE.outline);
  ctx.fillRect(0, railY + 2, width, 1);

  const eqBarId = state.decorEquipped && state.decorEquipped.counterMat;
  const barDecor = eqBarId && eqBarId !== 'bar_pine' ? DECOR_ITEM_MAP[eqBarId] : null;
  if (barDecor && barDecor.topColor) {
    syncFillStyle(ctx, barDecor.topColor);
    ctx.fillRect(0, Math.round(counterY - 6), width, 6);
    syncFillStyle(ctx, barDecor.hiColor || PALETTE.gold);
    ctx.fillRect(0, Math.round(counterY - 6), width, 2);
  }
  return false;
}

// 绘制摇曳吊灯 + 实景像素排档装潢（檐下吊灯精准挂檐 / 居中门楣漆木匾额 / 吧台接地摆件 / 5心萌宠暖垫）
function drawLanternLighting(ctx, state, layout, assets, bgReady, fontFamily, modalOccluded) {
  const { width, box, sw, counterY, isCard, scale } = layout;
  const tier = state.shopTier || 0;
  const isFever = Boolean(state.feverActive);
  const isPhoto = state.phase === 'photo';
  const eqLightId = (state.decorEquipped && state.decorEquipped.lighting) || 'light_classic';
  const lightDecor = DECOR_ITEM_MAP[eqLightId] || null;
  const lightSpriteKey = lightDecor ? lightDecor.spriteKey : 'prop_lantern';
  const hasCustomLight = eqLightId !== 'light_classic';
  const doorPrompt = !isPhoto ? getDoorwayPromptState(state) : { active: false, kind: null };
  const hasDoorBanner = Boolean(!isPhoto && (doorPrompt.active || (state.queue && state.queue.length > 0)));

  // 1. 檐下 4 盏吊灯精准锚点（挂在顶部木檐横梁正下方 + 2px 吊绳连接，绝不悬空挡在窗户正中！）
  let xs;
  let anchorLeft;
  let anchorSpan;
  let eaveY;
  let ly;
  let size;
  let drawCustomSprites;

  if (isPhoto) {
    // 晒图名片全屏无 HUD：背景自带 4 盏灯在 x=0.122/0.344/0.656/0.878，自定义吊灯精准错开挂于窗间空位，绝不叠在背景灯罩上！
    xs = hasCustomLight && bgReady ? [0.233, 0.436, 0.564, 0.767] : [0.122, 0.344, 0.656, 0.878];
    anchorLeft = 0;
    anchorSpan = width;
    eaveY = Math.round(counterY * 0.080);
    ly = eaveY + 1;
    size = Math.round(clamp(32 * scale, 24, 42));
    drawCustomSprites = !bgReady || hasCustomLight;
  } else if (isCard) {
    // 外场卡片 343×436：紧贴顶栏下方木檐悬挂，避开右侧抖音头像列
    xs = hasDoorBanner ? [0.10, 0.90] : [0.13, 0.36, 0.64, 0.87];
    anchorLeft = box.left;
    anchorSpan = sw;
    eaveY = Math.round(layout.diningY) - 1;
    ly = eaveY + 4;
    size = 18;
    drawCustomSprites = !bgReady || hasCustomLight;
  } else {
    // Full / Feed 实景营业：默认经典灯笼由高精背景自然呈现；
    // 装备自定义吊灯（港风霓虹/和风樱提灯/星月灯/红金铃）时，在顶栏下方铺设厚实雕花漆木黄铜檐梁与木托斗拱，遇门口提示条自动分列窗檐两侧！
    anchorLeft = box.left;
    anchorSpan = sw;
    if (bgReady && !hasCustomLight) {
      xs = [0.122, 0.344, 0.656, 0.878];
      anchorLeft = 0;
      anchorSpan = width;
      eaveY = Math.round(counterY * 0.082);
      ly = eaveY + 2;
      size = Math.round(clamp(28 * scale, 22, 34));
      drawCustomSprites = false;
    } else {
      xs = hasDoorBanner ? [0.08, 0.19, 0.81, 0.92] : [0.122, 0.344, 0.656, 0.878];
      eaveY = Math.round(layout.diningY) - 3;
      ly = eaveY + 11;
      size = Math.round(clamp(28 * scale, 22, 34));
      drawCustomSprites = true;
    }
  }

  // 自定义吊灯在 Full/Feed/Card 顶檐加绘一道厚实 10px 雕花深木黄铜檐梁 + 铆钉，告别细电线感！
  if (drawCustomSprites && !isPhoto) {
    const beamH = isCard ? 6 : 10;
    syncFillStyle(ctx, PALETTE.outline);
    ctx.fillRect(0, eaveY, width, beamH);
    syncFillStyle(ctx, tier >= 3 ? '#e8b85a' : '#b37140');
    ctx.fillRect(0, eaveY + 1, width, isCard ? 1 : 2);
    syncFillStyle(ctx, '#4d2618');
    ctx.fillRect(0, eaveY + (isCard ? 2 : 3), width, isCard ? 2 : 4);
    syncFillStyle(ctx, '#2b130e');
    ctx.fillRect(0, eaveY + beamH - 2, width, 1);
    // 均布木梁接缝与黄铜小铆钉，强化真实实木横梁质感
    const studStep = isCard ? 36 : 56;
    for (let sx = Math.round(box.left + 12); sx < box.right - 8; sx += studStep) {
      syncFillStyle(ctx, '#2b130e');
      ctx.fillRect(sx - 1, eaveY + (isCard ? 2 : 3), 1, isCard ? 2 : 4);
      syncFillStyle(ctx, tier >= 3 ? '#fff2a6' : '#e6b873');
      ctx.fillRect(sx + 4, eaveY + (isCard ? 2 : 4), 2, 2);
    }
  }

  const boost = isFever ? 1.24 : tier >= 3 ? 1.08 : 1.0;
  // 紧致温润光晕（避免大方块盖住 360×780 高精背景自带的像素光锥！）
  const outerColor = isFever
    ? 'rgba(255, 78, 52, 0.14)'
    : eqLightId === 'light_neon'
    ? 'rgba(108, 217, 255, 0.09)'
    : eqLightId === 'light_sakura'
    ? 'rgba(255, 146, 186, 0.09)'
    : eqLightId === 'light_star'
    ? 'rgba(138, 176, 255, 0.09)'
    : bgReady
    ? 'rgba(255, 184, 72, 0.06)'
    : 'rgba(255, 138, 48, 0.10)';
  const midColor = isFever
    ? 'rgba(255, 198, 66, 0.16)'
    : bgReady
    ? 'rgba(255, 210, 110, 0.08)'
    : 'rgba(255, 186, 78, 0.12)';

  for (let i = 0; i < xs.length; i++) {
    // 严格整数像素轻摆（0 糊边！）
    const sway = modalOccluded ? 0 : Math.round(Math.sin(state.timeSec * 1.5 + i * 1.7) * (isCard ? 1 : 1.5));
    const baseLx = Math.round(anchorLeft + anchorSpan * xs[i]);
    const lx = baseLx + sway;
    const cy = Math.round(ly + size * 0.5);

    if (!modalOccluded) {
      const pulse = (0.9 + 0.1 * Math.sin(state.timeSec * (isFever ? 8.5 : 2.8) + i * 1.5)) * boost;
      const glowKey = isFever
        ? 'gold'
        : eqLightId === 'light_neon'
        ? 'cyan'
        : eqLightId === 'light_sakura'
        ? 'pink'
        : eqLightId === 'light_star'
        ? 'cyan'
        : state.currentDistrict === 'neon'
        ? (i % 2 === 0 ? 'pink' : 'cyan')
        : 'amber';
      const glowR = Math.round(size * (isCard ? 1.15 : isFever ? 1.85 : 1.5) * pulse);
      const glowA = isFever ? 0.42 : hasCustomLight || !bgReady ? 0.34 : 0.24;
      drawGlowStamp(ctx, glowKey, lx, cy, glowR, glowA);
    }

    if (drawCustomSprites) {
      // 檐下木托斗拱挂座 + 铸铁短吊环（与精灵顶部挂钩严丝合缝衔接！）
      if (!isPhoto) {
        const bw = isCard ? 8 : 12;
        const bh = isCard ? 3 : 5;
        const by = eaveY + (isCard ? 5 : 8);
        syncFillStyle(ctx, PALETTE.outline);
        ctx.fillRect(baseLx - Math.floor(bw * 0.5), by, bw, bh);
        syncFillStyle(ctx, '#6e3a22');
        ctx.fillRect(baseLx - Math.floor(bw * 0.5) + 1, by + 1, bw - 2, Math.max(1, bh - 2));
        syncFillStyle(ctx, tier >= 3 ? PALETTE.gold : '#dca058');
        ctx.fillRect(baseLx - 1, by + 1, 2, 2);
      } else {
        const cordTop = Math.max(0, eaveY - 2);
        const cordH = Math.max(2, ly + 3 - cordTop);
        syncFillStyle(ctx, PALETTE.outline);
        ctx.fillRect(baseLx - 1, cordTop, 2, cordH);
        syncFillStyle(ctx, '#b89468');
        ctx.fillRect(baseLx, cordTop, 1, Math.max(1, cordH - 1));
      }
      drawSprite(ctx, lightSpriteKey, lx - Math.round(size * 0.5), ly, size, size, assets);
    }
  }

  // 2. 镇店摆件精准落座于吧台木台面（配 3 层像素接触阴影，彻底消除悬浮感！）
  const eqOrnId = state.decorEquipped && state.decorEquipped.ornament;
  const ornDecor = eqOrnId && eqOrnId !== 'orn_none' ? DECOR_ITEM_MAP[eqOrnId] : null;
  if (ornDecor && ornDecor.spriteKey) {
    const oSz = isCard ? 22 : Math.round(clamp(36 * scale, 28, 44));
    const ox = box.left + (isCard ? 3 : 6);
    const oy = Math.max(layout.diningY + 6, Math.round(counterY - oSz + (isCard ? 1 : 2)));
    drawContactShadow(ctx, ox + oSz * 0.5, oy + oSz - 2, oSz * 0.82, isCard ? 4 : 5);
    drawSprite(ctx, ornDecor.spriteKey, ox, oy, oSz, oSz, assets);
  }

  // 3. 5 心萌宠 VIP 常驻招财暖垫（落座右侧吧台木面，配接触阴影！）
  let fiveHeartPet = null;
  if (state.customerBonds) {
    for (let i = 0; i < PET_VIP_IDS.length; i++) {
      if (getBondLevel(state.customerBonds[PET_VIP_IDS[i]]) >= 5) {
        fiveHeartPet = PET_VIP_IDS[i];
        break;
      }
    }
  }
  if (fiveHeartPet) {
    const pSz = isCard ? 20 : Math.round(clamp(32 * scale, 26, 38));
    const px = box.right - pSz - (isCard ? 3 : 6);
    const py = Math.max(layout.diningY + 6, Math.round(counterY - pSz + (isCard ? 1 : 2)));
    drawContactShadow(ctx, px + pSz * 0.5, py + pSz - 2, pSz * 0.86, isCard ? 4 : 5);
    drawSprite(ctx, 'decor_pet_bed', px, py + Math.round(pSz * 0.24), pSz, Math.round(pSz * 0.76), assets);
    const bob = modalOccluded ? 0 : Math.round(Math.sin(state.timeSec * 2.5) * 1);
    drawSprite(ctx, fiveHeartPet, px + 2, py - 4 + bob, pSz - 4, pSz - 4, assets, { mood: 'happy' });
  }

  // 4. 像素门头匾额（支持自由自定义店名覆盖，留空回落 144 预设门头；配预烘柔光微微泛金！）
  if (!isCard && !isPhoto && (state.customShopName || (state.plaquePrefix && state.plaqueSuffix))) {
    const pName = getDisplayShopName(state);
    const pqW = Math.round(clamp(pName.length * 11.5 * scale + 28, 96, 186));
    const pqH = Math.round(clamp(22 * scale, 20, 28));
    const pqX = Math.round(box.left + (sw - pqW) * 0.5);
    // 精准对准背景中段木横梁门楣位（counterY * 0.535），严格防与门口提示条/顾客气泡重叠
    const minTopY = hasDoorBanner && layout.queueRect
      ? layout.queueRect.y + layout.queueRect.h + 4
      : layout.diningY + 4;
    const maxBotY = layout.seats && layout.seats[0] ? layout.seats[0].y - 4 : Math.round(counterY * 0.65);
    const idealY = Math.round(counterY * 0.535) - Math.round(pqH * 0.5);
    const pqY = clamp(idealY, minTopY, Math.max(minTopY, maxBotY - pqH));

    if (pqY + pqH <= maxBotY + 2) {
      const flashLeft = state.plaqueFlashSec || 0;
      const flashing = flashLeft > 0;
      if (flashing) {
        drawGlowStamp(ctx, 'gold', pqX + pqW * 0.5, pqY + pqH * 0.5, pqW * 0.55, Math.min(0.65, 0.25 + flashLeft * 0.25));
      }
      drawPixelPanel(ctx, pqX, pqY, pqW, pqH, {
        bg: flashing ? '#4d2614' : '#2d1514',
        border: flashing ? '#fff9b8' : PALETTE.gold,
        highlight: flashing ? '#ffffff' : '#fff0a8',
        borderSize: 2,
        compact: true,
        dropShadow: true,
      });
      // 双金像素铜钉（左右上角各 1 枚 2×2 铆钉）
      syncFillStyle(ctx, '#fff6b8');
      ctx.fillRect(pqX + 4, pqY + 4, 2, 2);
      ctx.fillRect(pqX + pqW - 6, pqY + 4, 2, 2);
      syncFillStyle(ctx, '#8f5818');
      ctx.fillRect(pqX + 4, pqY + pqH - 6, 2, 2);
      ctx.fillRect(pqX + pqW - 6, pqY + pqH - 6, 2, 2);

      drawCrispText(ctx, pName, pqX + pqW * 0.5, pqY + pqH * 0.5 + 0.5, {
        size: Math.round(clamp(11 * scale, 9.5, 13)),
        color: '#fff6c2',
        stroke: PALETTE.outline,
        fontFamily: fontFamily || 'sans-serif',
      });
    }
  }
}

// 顶部像素 HUD + 金色「扩店·招人」+ 独立三按钮「公告」「设置」「暂停」+ Full 主题/自控狂热/支线副条
function drawHud(ctx, state, layout, assets, fontFamily) {
  const { hudRect, subHudRect, isCard, isFull, scale, shopBtn, noticeBtn, settingsBtn, pauseBtn } = layout;
  const wave = WAVE_PHASES[state.waveIndex] || WAVE_PHASES[0];
  const isFever = Boolean(state.feverActive);

  drawPixelPanel(ctx, hudRect.x, hudRect.y, hudRect.w, hudRect.h, {
    bg: isFever ? 'rgba(68, 20, 22, 0.92)' : 'rgba(24, 14, 22, 0.90)',
    border: isFever ? '#ffdf6b' : (state.shopTier || 0) >= 3 ? PALETTE.gold : PALETTE.woodLight,
    highlight: isFever ? '#ff9966' : (state.shopTier || 0) >= 3 ? '#ffe899' : '#b87646',
    borderSize: 2,
  });

  const midY = hudRect.y + hudRect.h * 0.5;
  const iconSz = isCard ? 16 : Math.round(clamp(19 * scale, 15, 22));
  let curX = hudRect.x + (isCard ? 5 : 6);
  const coinPulse = state.v4Fx ? state.v4Fx.coinHudPulse || 0 : 0;
  const coinBounceY = coinPulse > 0 ? Math.round(-coinPulse * 3) : 0;

  if (coinPulse > 0.08) {
    drawGlowStamp(ctx, 'gold', curX + iconSz * 0.5, midY + coinBounceY, iconSz * 1.2, coinPulse * 0.52);
  }
  drawSprite(ctx, 'fx_coin', curX, midY - iconSz * 0.5 + coinBounceY, iconSz, iconSz, assets);
  curX += iconSz + (isCard ? 2 : 3);
  const coinText = `¥${state.coins}`;
  const coinSize = isCard ? 12 : Math.round(clamp(15 * scale, 11, 17));
  drawCrispText(ctx, coinText, curX, midY + 1 + Math.round(coinBounceY * 0.5), {
    size: coinSize,
    align: 'left',
    color: coinPulse > 0.35 ? '#fffbe0' : PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const coinEndX = curX + Math.round(coinText.length * coinSize * 0.62) + 5;

  if (isFull && shopBtn && pauseBtn && settingsBtn && noticeBtn) {
    const dayCfg = getDayConfig(state.day);
    const remSec = Math.max(0, Math.ceil(dayCfg.durationSec - state.dayElapsedSec));
    const mm = Math.floor(remSec / 60);
    const ss = remSec % 60;
    const timeStr = `${mm}:${ss < 10 ? '0' : ''}${ss}`;
    const isNarrowHud = hudRect.w < 480;
    const timeText = isNarrowHud ? `D${state.day} ${timeStr}` : `${dayCfg.name} ${timeStr}`;
    const timeSize = Math.round(clamp(isNarrowHud ? 10 : 12 * scale, 9.5, 13.5));
    const timeRightX = shopBtn.x - 5;
    const timeApproxW = Math.round(timeText.length * timeSize * 0.62);

    const availMidW = timeRightX - timeApproxW - coinEndX - 6;
    if (availMidW >= 54) {
      const waveW = Math.min(availMidW, Math.round(70 * scale));
      const waveH = Math.round(clamp(22 * scale, 18, 25));
      const waveX = Math.round(coinEndX + (availMidW - waveW) * 0.45);
      const wavePulse = wave.id === 'midnight_peak' ? 0.5 + 0.5 * Math.sin(state.timeSec * 6) : 0;
      drawPixelPanel(ctx, waveX, midY - waveH * 0.5, waveW, waveH, {
        bg: wave.badgeBg,
        border: wavePulse > 0.5 ? '#ffdf6b' : wave.badgeColor,
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, wave.name, waveX + waveW * 0.5, midY + 0.5, {
        size: Math.round(clamp(10.5 * scale, 8.5, 12)),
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

    // 1) 超醒目暖金发光大按钮「扩店·招人」+ 红色脉冲角标 + 按压下沉反馈
    const badge = getGrowthBadgeInfo(state);
    const glow = badge.show && Math.sin(state.timeSec * 5.5) > 0;
    const shopPressed = isBtnPressed(state, shopBtn.id);
    const shopShift = shopPressed ? 2 : 0;
    drawPixelPanel(ctx, shopBtn.x, shopBtn.y, shopBtn.w, shopBtn.h, {
      bg: badge.show ? (glow ? '#d97b18' : '#b85f12') : '#8f4a14',
      border: glow ? '#fff6a8' : PALETTE.gold,
      highlight: '#ffe899',
      borderSize: 2,
      dropShadow: true,
      pressed: shopPressed,
      rivets: false,
    });
    const sbFont = Math.round(clamp(Math.min(13 * scale, (shopBtn.w - 6) / 4.8), 9.5, 14));
    drawCrispText(ctx, '扩店·招人', shopBtn.x + shopBtn.w * 0.5, shopBtn.y + shopBtn.h * 0.5 + 1 + shopShift, {
      size: sbFont,
      color: '#fffbe0',
      stroke: PALETTE.outline,
      fontFamily,
    });
    if (badge.show && badge.tag) {
      drawRedPulseBadge(ctx, badge.tag, shopBtn.x + shopBtn.w, shopBtn.y + shopShift, scale * 0.9, state.timeSec, fontFamily);
    }

    // 2) 独立快捷按钮绘制辅助（公告 / 设置 / 暂停 — 浮雕立体按压手感！）
    const drawQuickBtn = (btn, spriteKey, bg, border, hi, hasUnreadDot) => {
      const pressed = isBtnPressed(state, btn.id);
      const pShift = pressed ? 2 : 0;
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg,
        border,
        highlight: hi,
        borderSize: 2,
        dropShadow: true,
        pressed,
        rivets: false,
      });
      const compactBtn = btn.w < 50;
      if (compactBtn) {
        const ic = Math.min(15, Math.round(btn.h * 0.44));
        drawSprite(ctx, spriteKey, btn.x + (btn.w - ic) * 0.5, btn.y + 3 + pShift, ic, ic, assets);
        drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h - 7 + pShift, {
          size: 8.5,
          color: PALETTE.cream,
          stroke: PALETTE.outline,
          fontFamily,
        });
      } else {
        const ic = Math.min(Math.round(btn.h * 0.5), Math.round(17 * scale));
        drawSprite(ctx, spriteKey, btn.x + 4, btn.y + (btn.h - ic) * 0.5 + pShift, ic, ic, assets);
        const fs = Math.round(clamp(Math.min(11.5 * scale, (btn.w - ic - 6) / 2.1), 9, 12.5));
        drawCrispText(ctx, btn.label, btn.x + ic + (btn.w - ic + 1) * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
          size: fs,
          color: PALETTE.cream,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
      if (hasUnreadDot) {
        const dotR = 7;
        syncFillStyle(ctx, '#ff384c');
        ctx.fillRect(btn.x + btn.w - dotR - 1, btn.y - 2 + pShift, dotR, dotR);
        syncFillStyle(ctx, '#fff6a8');
        ctx.fillRect(btn.x + btn.w - dotR, btn.y - 1 + pShift, 2, 2);
      }
    };

    const noticeUnread = state.lastSeenVersion !== APP_VERSION;
    drawQuickBtn(noticeBtn, 'fx_notice', '#4d2b5c', '#c290e8', '#e8ccff', noticeUnread);
    drawQuickBtn(settingsBtn, 'fx_settings', '#25445e', '#75c4eb', '#bfeaff', false);
    drawQuickBtn(pauseBtn, 'fx_pause', '#3b2638', '#b08ec7', '#dec7f0', false);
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
    syncFillStyle(ctx, '#150d14');
    ctx.fillRect(fInnerX, fBarY, fInnerW, fBarH);
    const fFillW = fRatio > 0 ? Math.max(2, Math.round(fInnerW * fRatio)) : 0;
    if (fFillW > 0) {
      syncFillStyle(ctx, fBarCol);
      ctx.fillRect(fInnerX, fBarY, fFillW, fBarH);
      syncFillStyle(ctx, isFever ? '#fffbe0' : isCooldown ? '#c4aa84' : '#ffe899');
      ctx.fillRect(fInnerX, fBarY, fFillW, 1);
    }
  }

  // Full 模式紧凑状态副条：[夜市主题/分店/鲜货] | [老板自控满堂红大招槽] | [每日支线进度]
  if (isFull && subHudRect) {
    const ev = state.nightEvent || getNightEventForDay(state.day);
    const goal = state.dailyGoal;
    const gap = 5;
    const evW = Math.round(subHudRect.w * 0.33);
    const feverW = Math.round(subHudRect.w * 0.35);
    const goalW = Math.max(76, subHudRect.w - evW - feverW - gap * 2);
    const subFs = Math.round(clamp(subHudRect.h * 0.42, 9, 11.5));

    // 1) 当日夜市主题事件 / 突发名场面 / 鲜货 Buff 轮播提示
    const evHighlight = ((state.dayEventBannerSec || 0) > 0 || Boolean(state.rushEvent)) && Math.sin(state.timeSec * 8) > 0;
    drawPixelPanel(ctx, subHudRect.x, subHudRect.y, evW, subHudRect.h, {
      bg: state.rushEvent ? '#5c2020' : ev.bg || '#332028',
      border: state.rushEvent ? PALETTE.gold : evHighlight ? '#fff2a6' : ev.accent,
      borderSize: state.rushEvent ? 2 : 1,
      dropShadow: false,
    });
    const srcBuff = state.sourcingBuff && SOURCING_BUFF_MAP[state.sourcingBuff.id];
    const evStr = state.rushEvent
      ? `${state.rushEvent.name} ${Math.ceil(Math.max(0, state.rushEvent.remainMs) / 1000)}s`
      : state.isDailyChallenge
      ? `每日挑战·${state.dailyDateKey || ''}`
      : state.activeBoss
      ? `大考·${state.activeBoss.name}`
      : srcBuff && Math.floor(state.timeSec / 4) % 2 === 1
      ? `鲜货加成·${srcBuff.name}`
      : state.secondaryNightEvent
      ? `双主题·${ev.shortTag}`
      : `${ev.name}·${ev.shortTag}`;
    drawCrispText(ctx, evStr, subHudRect.x + evW * 0.5, subHudRect.y + subHudRect.h * 0.5 + 0.5, {
      size: Math.min(subFs, Math.max(8, Math.floor((evW - 8) / Math.max(6, evStr.length * 0.92)))),
      color: state.rushEvent ? '#fff6a8' : srcBuff && Math.floor(state.timeSec / 4) % 2 === 1 ? srcBuff.accent : ev.accent,
      stroke: PALETTE.outline,
      fontFamily,
    });

    // 2) 满堂红狂热槽（满 15/15 跳动高亮「点开满堂红!」可随时点击引爆大招！）
    const fxX = subHudRect.x + evW + gap;
    const feverMax = FEVER_CONFIG.triggerEnergy || FEVER_CONFIG.triggerCombo || 15;
    const isFeverReady = Boolean(state.feverReady && !isFever);
    const isCooldown = !isFever && !isFeverReady && (state.feverCooldownMs || 0) > 0;
    const charge = clamp(state.feverCharge || 0, 0, feverMax);
    const feverPulse = (isFever || isFeverReady) && Math.sin(state.timeSec * 12) > 0;

    drawPixelPanel(ctx, fxX, subHudRect.y, feverW, subHudRect.h, {
      bg: isFever
        ? feverPulse ? '#9e211b' : '#7a1919'
        : isFeverReady
        ? feverPulse ? '#d66f14' : '#a84e10'
        : isCooldown
        ? '#26212a'
        : '#291722',
      border: isFever || isFeverReady ? (feverPulse ? '#fff9b8' : PALETTE.gold) : isCooldown ? '#8c765a' : charge >= 12 ? PALETTE.gold : '#784852',
      highlight: isFever || isFeverReady ? '#fff3a8' : null,
      borderSize: isFever || isFeverReady ? 2 : 1,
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
      Math.max(8, Math.floor(innerW / 6.8))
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
      syncFillStyle(ctx, '#381214');
      ctx.fillRect(innerX, barY, innerW, barH);
      const fw = ratio > 0 ? Math.max(2, Math.round(innerW * ratio)) : 0;
      if (fw > 0) {
        syncFillStyle(ctx, PALETTE.gold);
        ctx.fillRect(innerX, barY, fw, barH);
        syncFillStyle(ctx, '#fffbe0');
        ctx.fillRect(innerX, barY, fw, 1);
      }
    } else if (isFeverReady) {
      drawCrispText(ctx, '点开满堂红!', innerX + innerW * 0.5, subHudRect.y + subHudRect.h * 0.5 + 0.5, {
        size: Math.min(Math.round(clamp(subHudRect.h * 0.48, 10, 13.5)), Math.max(8.5, Math.floor(innerW / 5.5))),
        color: '#fffbe0',
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else if (isCooldown) {
      const cdSec = Math.ceil(Math.max(0, state.feverCooldownMs) / 1000);
      drawCrispText(ctx, `冷却 ${cdSec}s`, innerX + innerW * 0.5, textY, {
        size: fTextSize,
        color: '#d9c19c',
        stroke: PALETTE.outline,
        fontFamily,
      });
      const cdRatio = clamp((state.feverCooldownMs || 0) / Math.max(1, FEVER_CONFIG.cooldownMs || 12000), 0, 1);
      syncFillStyle(ctx, '#18141c');
      ctx.fillRect(innerX, barY, innerW, barH);
      const fw = cdRatio > 0 ? Math.max(2, Math.round(innerW * cdRatio)) : 0;
      if (fw > 0) {
        syncFillStyle(ctx, '#9e8564');
        ctx.fillRect(innerX, barY, fw, barH);
        syncFillStyle(ctx, '#c4aa84');
        ctx.fillRect(innerX, barY, fw, 1);
      }
    } else {
      drawCrispText(ctx, `狂热 ${charge}/${feverMax}`, innerX + innerW * 0.5, textY, {
        size: fTextSize,
        color: charge >= 12 ? PALETTE.gold : charge > 0 ? '#ffe0a8' : PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
      syncFillStyle(ctx, '#181016');
      ctx.fillRect(innerX, barY, innerW, barH);
      const fw = charge > 0 ? Math.max(2, Math.round(innerW * (charge / feverMax))) : 0;
      if (fw > 0) {
        syncFillStyle(ctx, charge >= 12 ? PALETTE.gold : PALETTE.emberOrange);
        ctx.fillRect(innerX, barY, fw, barH);
        syncFillStyle(ctx, charge >= 12 ? '#fff8cc' : '#ffd38a');
        ctx.fillRect(innerX, barY, fw, 1);
      }
      // 3 段像素刻度线（5/15、10/15）清晰可视化 15 点蓄能节奏
      syncFillStyle(ctx, 'rgba(28, 16, 24, 0.72)');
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

// 像素汗珠动画（纯 fillRect，0 渐变，0 save/restore）
function drawPixelSweatDrop(ctx, x, y, px, alpha) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const p = Math.max(1, Math.round(px));
  syncGlobalAlpha(ctx, clamp(alpha, 0, 1));
  syncFillStyle(ctx, PALETTE.outline);
  ctx.fillRect(rx + p, ry, p, p);
  ctx.fillRect(rx, ry + p, p * 3, p);
  ctx.fillRect(rx - p, ry + p * 2, p * 5, p * 2);
  ctx.fillRect(rx, ry + p * 4, p * 3, p);
  syncFillStyle(ctx, '#5bc9f5');
  ctx.fillRect(rx + p, ry + p, p, p);
  ctx.fillRect(rx, ry + p * 2, p * 3, p * 2);
  syncFillStyle(ctx, '#8ef0ff');
  ctx.fillRect(rx, ry + p * 2, p * 2, p);
  syncFillStyle(ctx, '#ffffff');
  ctx.fillRect(rx, ry + p * 2, p, p);
  syncGlobalAlpha(ctx, 1);
}

// 怒气像素蒸汽团（纯 fillRect，0 渐变，0 save/restore）
function drawAngrySteamPuffs(ctx, charX, charY, charSz, timeSec, seedIdx, isCard) {
  const basePx = isCard ? 2 : Math.max(2, Math.round(charSz / 26));
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? -1 : 1;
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

      syncGlobalAlpha(ctx, puffAlpha);
      syncFillStyle(ctx, PALETTE.outline);
      ctx.fillRect(cx - p * 2, cy + p, p * 4, p);
      syncFillStyle(ctx, '#ff9aa2');
      ctx.fillRect(cx - p * 2, cy - p, p * 4, p * 2);
      ctx.fillRect(cx - p, cy - p * 2, p * 2, p * 3);
      syncFillStyle(ctx, '#fff5f5');
      ctx.fillRect(cx - p, cy - p, p * 2, p * 2);
      syncFillStyle(ctx, '#ffffff');
      ctx.fillRect(cx - p, cy - p, p, p);
    }
  }
  syncGlobalAlpha(ctx, 1);
}

// 门口红白暖帘排队区（融合：外卖闪送急单骑手 + 递试吃安抚 + 空席敲钟吆喝拉客！）
function drawDoorwayQueue(ctx, state, layout, assets, fontFamily) {
  const { queueRect, isCard, scale } = layout;
  const doorPrompt = getDoorwayPromptState(state);

  // 1. 优先绘制「外卖闪送急单」骑手驻守门口
  if (doorPrompt.kind === 'takeout' && doorPrompt.event) {
    const ev = doorPrompt.event;
    const dDef = resolveDishDef(ev.targetDishId, state.customDishes);
    const pulse = Math.sin(state.timeSec * 10) > 0;
    let hasReady = false;
    const stoves = state.stoves || [];
    for (let si = 0; si < stoves.length; si++) {
      if (stoves[si].status === 'ready' && stoves[si].dishId === ev.targetDishId) {
        hasReady = true;
        break;
      }
    }
    drawPixelPanel(ctx, queueRect.x, queueRect.y, queueRect.w, queueRect.h, {
      bg: hasReady ? (pulse ? '#7d4414' : '#5e3212') : '#382026',
      border: hasReady ? '#fff2a6' : PALETTE.amber,
      highlight: '#ffe08a',
      borderSize: 2,
      dropShadow: false,
    });
    const spSz = Math.min(queueRect.h - 6, Math.round(34 * scale));
    drawSprite(ctx, 'cust_rider', queueRect.x + 5, queueRect.y + (queueRect.h - spSz) * 0.5, spSz, spSz, assets);
    drawSprite(ctx, 'fx_takeout', queueRect.x + queueRect.w - spSz - 5, queueRect.y + (queueRect.h - spSz) * 0.5, spSz, spSz, assets);
    const secLeft = Math.ceil(Math.max(0, ev.remainMs) / 1000);
    const txt = hasReady
      ? `点装袋 ${dDef ? dDef.shortName : ''} ${ev.packed}/${ev.needed} (+¥${ev.reward})`
      : `闪送${dDef ? dDef.shortName : ''} ${ev.packed}/${ev.needed} · ${secLeft}s`;
    const maxFs = Math.floor((queueRect.w - spSz * 2 - 16) / Math.max(8, txt.length * 0.72));
    drawCrispText(ctx, txt, queueRect.x + queueRect.w * 0.5, queueRect.y + queueRect.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(12 * scale, 9.5, 13.5)), Math.max(8.5, maxFs)),
      color: hasReady ? '#fffbe0' : PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
    return;
  }

  // 2. 空席 >= 2 且无人排队时，闪「敲钟吆喝」拉客摇铃（fx_handbell）！
  if (state.queue.length === 0) {
    if (doorPrompt.kind === 'bell') {
      const pulse = Math.sin(state.timeSec * 8) > 0;
      drawPixelPanel(ctx, queueRect.x, queueRect.y, queueRect.w, queueRect.h, {
        bg: pulse ? '#5c3818' : '#3d2416',
        border: pulse ? '#fff2a6' : PALETTE.gold,
        highlight: '#ffe899',
        borderSize: 2,
        dropShadow: false,
      });
      const bSz = Math.min(queueRect.h - 8, Math.round(30 * scale));
      const sway = Math.round(Math.sin(state.timeSec * 12) * 2);
      drawSprite(ctx, 'fx_handbell', queueRect.x + 12 + sway, queueRect.y + (queueRect.h - bSz) * 0.5, bSz, bSz, assets);
      drawCrispText(ctx, '敲钟吆喝 · 拉客进店!', queueRect.x + bSz + 10 + (queueRect.w - bSz - 16) * 0.5, queueRect.y + queueRect.h * 0.5 + 0.5, {
        size: Math.round(clamp(12.5 * scale, 10, 14)),
        color: '#fff6b8',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
    return;
  }

  const canSample = doorPrompt.kind === 'sample';
  const samplePulse = canSample && Math.sin(state.timeSec * 10) > 0;
  drawPixelPanel(ctx, queueRect.x, queueRect.y, queueRect.w, queueRect.h, {
    bg: canSample ? (samplePulse ? 'rgba(66, 46, 20, 0.90)' : 'rgba(42, 26, 22, 0.86)') : 'rgba(22, 13, 24, 0.78)',
    border: canSample ? (samplePulse ? '#fff6a8' : PALETTE.mint) : PALETTE.gold,
    highlight: canSample ? '#a6ffc4' : '#ffe899',
    borderSize: 2,
    dropShadow: false,
  });

  const sprSz = isCard ? Math.min(24, queueRect.h - 4) : Math.round(clamp(queueRect.h - 8, 30, 44));
  const pillW = isCard ? 48 : Math.round((canSample ? 78 : 62) * scale);
  const pillX = queueRect.x + 5;
  drawCrispText(
    ctx,
    canSample ? '点递试吃!' : `排队×${state.queue.length}`,
    pillX + pillW * 0.5,
    queueRect.y + queueRect.h * 0.5 + 1,
    {
      size: isCard ? 9 : Math.round(12 * scale),
      color: canSample ? '#a6ffc4' : PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    }
  );

  const startX = pillX + pillW + 3;
  const stepX = Math.min(sprSz - 2, Math.floor((queueRect.w - pillW - 12) / Math.max(1, state.queue.length)));
  for (let idx = 0; idx < state.queue.length; idx++) {
    const guest = state.queue[idx];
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
  }
}

// 绘制 3~4 席吧台顾客（3层接地像素阴影 + 尖角点餐气泡 + 防重叠排版！）
function drawSeatsAndCustomers(ctx, state, layout, assets, fontFamily, guideTarget, modalOccluded) {
  const { seats, isCard, scale } = layout;
  const isFourSeats = seats.length >= 4;
  const stoves = state.stoves || [];

  for (let idx = 0; idx < seats.length; idx++) {
    const seat = seats[idx];
    const slot = state.seats[idx];
    const isGuided = guideTarget && guideTarget.hitboxId === seat.id;

    let hasReadyDishForSeat = false;
    if (slot && slot.guest && slot.guest.status === 'waiting') {
      for (let si = 0; si < stoves.length; si++) {
        if (stoves[si].status === 'ready' && guestNeedsItemForRender(slot.guest, stoves[si].dishId)) {
          hasReadyDishForSeat = true;
          break;
        }
      }
    }

    if (hasReadyDishForSeat || isGuided) {
      const pulse = 0.5 + 0.5 * Math.sin(state.timeSec * 7.5);
      drawPixelPanel(ctx, seat.x + 2, seat.y + 2, seat.w - 4, seat.h - 4, {
        bg: `rgba(255, 214, 89, ${0.08 + pulse * 0.08})`,
        border: PALETTE.gold,
        borderSize: isCard ? 2 : 3,
        dropShadow: false,
        rivets: false,
      });
    }

    if (slot && slot.dirtyBowl) {
      const db = slot.dirtyBowl;
      const bowlSz = isCard ? (isFourSeats ? 32 : 36) : Math.round(clamp(seat.w * 0.44, 38, 52));
      const bx = seat.cx - bowlSz * 0.5;
      const by = seat.y + seat.h - bowlSz - (isCard ? 4 : 8);
      drawContactShadow(ctx, seat.cx, by + bowlSz - 2, bowlSz * 0.72, isCard ? 4 : 5);

      if (db.cleaning) {
        const pct = clamp(db.cleanProgress || 0, 0, 1);
        const scrubX = Math.round(Math.sin(state.timeSec * 36) * (isCard ? 3 : 5));
        const scrubY = Math.round(Math.cos(state.timeSec * 28) * 2);
        syncGlobalAlpha(ctx, clamp(1 - pct * 0.45, 0.45, 1));
        drawSprite(ctx, 'prop_bowl_dirty', bx + scrubX, by + scrubY, bowlSz, bowlSz, assets);
        syncGlobalAlpha(ctx, 1);

        const starSz = isCard ? 12 : Math.round(16 * scale);
        const sweepX = bx + Math.round(bowlSz * pct) - starSz * 0.5;
        drawSprite(ctx, 'fx_star', sweepX, by + Math.round(bowlSz * 0.42) - Math.round(scrubY * 0.5), starSz, starSz, assets);

        const barW = Math.min(seat.w - 10, isCard ? 50 : Math.round(74 * scale));
        const barH = isCard ? 6 : Math.round(8 * scale);
        const barX = Math.round(seat.cx - barW * 0.5);
        // 若由员工亲自擦桌，进度条上移至员工头顶「擦桌中!」绿徽章正上方，绝不重叠也不重复文字！
        const staffLift = db.cleanerStaffId ? (isCard ? 16 : Math.round(24 * scale)) : 0;
        const barY = Math.max(seat.y + 8, by - barH - (isCard ? 4 : 6) - staffLift);
        syncFillStyle(ctx, PALETTE.outline);
        ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
        syncFillStyle(ctx, '#182530');
        ctx.fillRect(barX, barY, barW, barH);
        const fw = Math.max(2, Math.round(barW * pct));
        syncFillStyle(ctx, db.cleanerStaffId ? PALETTE.mint : PALETTE.cyan);
        ctx.fillRect(barX, barY, fw, barH);
        syncFillStyle(ctx, '#eefcff');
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
        continue;
      }

      const bob = modalOccluded ? 0 : Math.round(Math.sin(state.timeSec * 6) * 2);
      drawSprite(ctx, 'prop_bowl_dirty', bx, by + bob, bowlSz, bowlSz, assets);
      drawCrispText(ctx, `点收+¥${CLEAN_BOWL_TIP}`, seat.cx, by - 6, {
        size: isCard ? 9 : Math.round(12 * scale),
        color: PALETTE.cyan,
        stroke: PALETTE.outline,
        fontFamily,
      });
      continue;
    }

    if (!slot || !slot.guest) continue;

    const g = slot.guest;
    const custDef = CUSTOMER_MAP[g.customerId];
    const orderDef = resolveOrderItemDef(g.orderId, state.customDishes);
    const patienceRatio = clamp(g.patienceMs / Math.max(1, g.maxPatienceMs), 0, 1);

    const moodStage = getCustomerMood(g);
    const spriteMood = moodStage === 'normal' ? null : moodStage;

    const enterOffset = g.enterAnim > 0 ? Math.round(g.enterAnim * 22) : 0;
    const eatBounce = !modalOccluded && moodStage === 'happy'
      ? Math.round(Math.abs(Math.sin(state.timeSec * 9.5 + idx)) * (isCard ? -4 : -6))
      : 0;
    let bodyOffsetX = 0;
    let idleBob = 0;
    if (!modalOccluded) {
      if (moodStage === 'normal') {
        idleBob = Math.round(Math.sin(state.timeSec * 2.4 + idx * 1.3) * 1.5);
      } else if (moodStage === 'worried') {
        bodyOffsetX = Math.round(Math.sin(state.timeSec * 5.2 + idx * 1.7) * (isCard ? 1.5 : 2.2));
        idleBob = Math.round(Math.sin(state.timeSec * 5.0 + idx) * 1);
      } else if (moodStage === 'angry') {
        bodyOffsetX = Math.round(Math.sin(state.timeSec * 30 + idx * 2.1) * 1.6);
        idleBob = Math.round(Math.abs(Math.sin(state.timeSec * 15 + idx)) * -1.5);
      }
    }

    const charSz = isCard
      ? Math.min(seat.w - 6, isFourSeats ? 56 : 64)
      : Math.round(clamp(Math.min(seat.w * 0.84, seat.h * 0.58), 64, 120));
    const charBaseY = Math.round(seat.y + seat.h - charSz - (isCard ? 0 : 4));
    const charX = Math.round(seat.cx - charSz * 0.5 + bodyOffsetX - enterOffset);
    const charY = charBaseY + eatBounce + idleBob;

    // 真实落地像素椭圆接触阴影（固定在吧台台面高度，弹跳时轻微收窄，彻底告别悬浮贴片感！）
    const jumpLift = Math.max(0, -(eatBounce + idleBob));
    drawContactShadow(
      ctx,
      charX + charSz * 0.5,
      charBaseY + charSz - (isCard ? 2 : 3),
      charSz * clamp(0.76 - jumpLift * 0.02, 0.56, 0.78),
      isCard ? 4 : 6
    );

    drawSprite(ctx, g.customerId, charX, charY, charSz, charSz, assets, { mood: spriteMood });

    if (!modalOccluded && moodStage === 'worried') {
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

    if (!modalOccluded && moodStage === 'angry') {
      drawAngrySteamPuffs(ctx, charX, charY, charSz, state.timeSec, idx, isCard);
    }

    // 注：VIP 倍率牌与进食期探店官徽章移至 drawSeatForegroundBadges（绘于员工/掌柜层之上，绝不被遮挡！）

    const isCombo = Boolean(g.isComboOrder && Array.isArray(g.orders) && g.orders.length >= 2);
    if (g.status === 'waiting' && (isCombo || orderDef)) {
      const bubW = isCombo
        ? Math.min(seat.w - 2, isCard ? (isFourSeats ? 74 : 84) : Math.round((isFourSeats ? 102 : 122) * scale))
        : Math.min(seat.w - 2, isCard ? (isFourSeats ? 70 : 78) : Math.round((isFourSeats ? 92 : 108) * scale));
      const bubH = isCombo
        ? (isCard ? (isFourSeats ? 43 : 46) : Math.round((isFourSeats ? 64 : 74) * scale))
        : (isCard ? (isFourSeats ? 33 : 36) : Math.round((isFourSeats ? 46 : 52) * scale));
      const bubShakeX = !modalOccluded && moodStage === 'angry' ? Math.round(Math.sin(state.timeSec * 26 + idx * 1.9) * 1) : 0;
      const bubX = clamp(Math.round(seat.cx - bubW * 0.5 + bubShakeX), layout.box.left + 2, layout.box.right - bubW - 2);
      // 微调气泡顶部位置与内边距：略贴近食客头顶，套餐双行气泡绝不顶到上方酒瓶架！
      const bubY = Math.max(layout.diningY + (isCombo ? 6 : 3), charBaseY - bubH - (isCombo ? (isCard ? 2 : 3) : (isCard ? 3 : 5)));

      const bubBg = hasReadyDishForSeat
        ? '#fff4c2'
        : moodStage === 'angry'
        ? '#ffe5e0'
        : moodStage === 'worried'
        ? '#fff1d6'
        : g.isCritic
        ? '#fff6db'
        : PALETTE.cream;
      const bubBorder = g.isCritic
        ? PALETTE.gold
        : hasReadyDishForSeat
        ? PALETTE.gold
        : moodStage === 'angry'
        ? PALETTE.coral
        : moodStage === 'worried'
        ? PALETTE.amber
        : isCombo
        ? '#d9821e'
        : PALETTE.outlineWarm;

      drawPixelPanel(ctx, bubX, bubY, bubW, bubH, {
        bg: bubBg,
        border: bubBorder,
        highlight: moodStage === 'angry' ? '#ffc4bc' : '#ffffff',
        borderSize: 2,
        dropShadow: true,
        rivets: false,
      });

      // 指向顾客的精致 3 阶像素小尖角 + 像素底投影
      const tipCx = clamp(Math.round(seat.cx + bubShakeX), bubX + 12, bubX + bubW - 12);
      const tipY = bubY + bubH;
      syncFillStyle(ctx, 'rgba(14, 7, 13, 0.52)');
      ctx.fillRect(tipCx - 3, tipY + 4, 7, 2);
      ctx.fillRect(tipCx - 1, tipY + 6, 3, 2);
      syncFillStyle(ctx, PALETTE.outline);
      ctx.fillRect(tipCx - 5, tipY - 1, 10, 2);
      ctx.fillRect(tipCx - 3, tipY + 1, 6, 2);
      ctx.fillRect(tipCx - 1, tipY + 3, 2, 2);
      syncFillStyle(ctx, bubBg);
      ctx.fillRect(tipCx - 3, tipY - 2, 6, 3);
      ctx.fillRect(tipCx - 1, tipY + 1, 2, 2);

      let topBadgeRight = bubX;
      if (isCombo) {
        if (!g.isCritic) {
          // 顶部精致小标签「套餐」
          const tagW = isCard ? 28 : Math.round(38 * scale);
          const tagH = isCard ? 10 : Math.round(14 * scale);
          const tagX = bubX + Math.round((bubW - tagW) * 0.5);
          const tagY = Math.max(layout.diningY + 1, bubY - Math.round(tagH * 0.5));
          topBadgeRight = tagX + tagW;
          drawPixelPanel(ctx, tagX, tagY, tagW, tagH, {
            bg: '#b85c14',
            border: PALETTE.gold,
            borderSize: 1,
            compact: true,
            dropShadow: false,
          });
          drawCrispText(ctx, '套餐', tagX + tagW * 0.5, tagY + tagH * 0.5 + 0.5, {
            size: isCard ? 7.5 : Math.round(9 * scale),
            color: '#fff8d0',
            stroke: PALETTE.outline,
            fontFamily,
          });
        }

        const barReserve = isCard ? 8 : 11;
        const innerTop = bubY + (isCard ? 5 : 7);
        const innerH = Math.max(22, bubH - barReserve - (isCard ? 6 : 9));
        const subRowH = Math.floor(innerH / 2);
        const miniSz = isCard ? Math.min(14, subRowH - 1) : Math.min(Math.round(21 * scale), subRowH - 2);
        const chkSz = isCard ? 10 : Math.round(14 * scale);

        for (let oi = 0; oi < 2; oi++) {
          const entry = g.orders[oi];
          const itemDef = entry ? resolveOrderItemDef(entry.itemId, state.customDishes) : null;
          if (!itemDef) continue;
          const ry = innerTop + oi * subRowH;
          if (oi === 1) {
            syncFillStyle(ctx, 'rgba(92, 60, 48, 0.25)');
            ctx.fillRect(bubX + 6, ry, bubW - 12, 1);
          }
          const ix = bubX + (isCard ? 4 : 6);
          const iy = ry + Math.round((subRowH - miniSz) * 0.5);
          if (entry.satisfied) syncGlobalAlpha(ctx, 0.5);
          drawCompositeDish(ctx, itemDef, ix, iy, miniSz, miniSz, assets);
          if (entry.satisfied) syncGlobalAlpha(ctx, 1);

          const bText = itemDef.bubbleName || itemDef.shortName;
          const rightReserve = entry.satisfied ? chkSz + 6 : 5;
          const tLeft = ix + miniSz + 2;
          const tAvail = Math.max(20, bubX + bubW - rightReserve - tLeft);
          const baseFs = isCard ? 8.5 : Math.round((isFourSeats ? 10.5 : 12) * scale);
          const fitFs = Math.min(baseFs, Math.max(8, Math.floor(tAvail / Math.max(1, bText.length))));
          drawCrispText(ctx, bText, tLeft + tAvail * 0.5, ry + subRowH * 0.5 + 0.5, {
            size: fitFs,
            color: entry.satisfied ? '#5a7a64' : PALETTE.textDark,
            fontFamily,
          });
          if (entry.satisfied) {
            drawPixelCheckmark(ctx, bubX + bubW - chkSz - 5, ry + Math.round((subRowH - chkSz) * 0.5), chkSz);
          }
        }
      } else {
        const itemSz = isCard ? (isFourSeats ? 19 : 21) : Math.round((isFourSeats ? 25 : 29) * scale);
        const itemX = bubX + (isCard ? 5 : 7);
        const itemY = bubY + Math.round((bubH - itemSz - 6) * 0.5);
        drawCompositeDish(ctx, orderDef, itemX, itemY, itemSz, itemSz, assets);

        const bText = orderDef.bubbleName || orderDef.shortName;
        const textAreaW = Math.max(22, bubW - itemSz - (isCard ? 10 : 14));
        const baseBubFont = isCard ? (isFourSeats ? 9 : 10) : Math.round((isFourSeats ? 12 : 13.5) * scale);
        const fitBubFont = Math.min(baseBubFont, Math.max(8, Math.floor(textAreaW / Math.max(1, bText.length))));
        drawCrispText(ctx, bText, itemX + itemSz + textAreaW * 0.5, itemY + itemSz * 0.48, {
          size: fitBubFont,
          color: PALETTE.textDark,
          fontFamily,
        });
      }

      if (g.isCritic) {
        const badgeW = Math.min(bubW + 4, isCard ? 58 : Math.round(80 * scale));
        const badgeH = isCard ? 13 : Math.round(18 * scale);
        const vx = Math.round(seat.cx - badgeW * 0.5 + bubShakeX);
        const vy = Math.max(layout.diningY + 1, bubY - Math.round(badgeH * (isCombo ? 0.85 : 0.65)));
        topBadgeRight = Math.max(topBadgeRight, vx + badgeW);
        drawPixelPanel(ctx, vx, vy, badgeW, badgeH, {
          bg: '#5b227a',
          border: PALETTE.gold,
          highlight: '#fff2a6',
          borderSize: 1,
          compact: true,
          dropShadow: false,
        });
        const crSz = isCard ? 10 : Math.round(13 * scale);
        drawSprite(ctx, 'fx_critic', vx + 2, vy + Math.round((badgeH - crSz) * 0.5), crSz, crSz, assets);
        drawCrispText(ctx, `探店${CRITIC_CONFIG.tipMult}×`, vx + crSz + (badgeW - crSz) * 0.5, vy + badgeH * 0.5 + 0.5, {
          size: isCard ? 7.5 : Math.round(9.5 * scale),
          color: '#fff6b8',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }

      // 耐心条完整展示在气泡底沿内侧，绝不被 +香菜/+重辣 角标压住！
      const hasTopping = Boolean(g.customTopping && SOUL_SEASONING_CONFIG.toppings[g.customTopping]);
      const barX = bubX + 6;
      const barY = bubY + bubH - (isCard ? 7 : 9);
      const barW = Math.max(20, bubW - 12);
      const barH = isCard ? 4 : 5;
      syncFillStyle(ctx, '#3b2421');
      ctx.fillRect(barX, barY, barW, barH);
      const fillCol = state.feverActive ? PALETTE.gold : moodStage === 'normal' ? PALETTE.mint : moodStage === 'worried' ? PALETTE.amber : PALETTE.coral;
      syncFillStyle(ctx, fillCol);
      ctx.fillRect(barX, barY, Math.max(2, Math.round(barW * patienceRatio)), barH);

      // 灵魂点料 · 客制加码标（+香菜 / +重辣 整洁外挂于气泡右下角下方，绝不压耐心条与正文！）
      if (hasTopping) {
        const tCfg = SOUL_SEASONING_CONFIG.toppings[g.customTopping];
        const tagW = isCard ? 30 : Math.round(42 * scale);
        const tagH = isCard ? 11 : Math.round(15 * scale);
        const tx = Math.min(layout.box.right - tagW - 2, bubX + bubW - tagW + 1);
        const ty = bubY + bubH - 2;
        drawPixelPanel(ctx, tx, ty, tagW, tagH, {
          bg: g.customTopping === 'cilantro' ? '#175e32' : '#8f1f1f',
          border: PALETTE.gold,
          borderSize: 1,
          compact: true,
          dropShadow: true,
        });
        drawCrispText(ctx, tCfg.tag, tx + tagW * 0.5, ty + tagH * 0.5 + 0.5, {
          size: isCard ? 7 : Math.round(9 * scale),
          color: '#fff9cc',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }

      // 续单链倍率标 / 包场团单标（智能避开顶部「探店2.5×」「套餐」角标，冲突时落气泡左下角，零叠字！）
      const hasGroupOrChain = (g.chainMult || 1) > 1.0 || g.isGroupOrder;
      const topOccupiedByHeader = Boolean(g.isCritic || isCombo);
      if (hasGroupOrChain) {
        const cLabel = (g.chainMult || 1) > 1.0 ? `续×${g.chainMult}` : '团单+50%';
        const maxBottomLeftW = hasTopping ? Math.max(28, bubW - (isCard ? 32 : Math.round(45 * scale))) : bubW;
        const cW = Math.min(topOccupiedByHeader ? maxBottomLeftW : bubW, isCard ? 30 : Math.round(46 * scale));
        const cH = isCard ? 11 : Math.round(14 * scale);
        const cx = bubX - 2;
        const cy = topOccupiedByHeader
          ? bubY + bubH - 2
          : Math.max(layout.diningY + 1, bubY - Math.round(cH * 0.5));
        drawPixelPanel(ctx, cx, cy, cW, cH, {
          bg: (g.chainMult || 1) > 1.0 ? '#b85c12' : '#1b5a78',
          border: PALETTE.gold,
          borderSize: 1,
          compact: true,
          dropShadow: false,
        });
        drawCrispText(ctx, cLabel, cx + cW * 0.5, cy + cH * 0.5 + 0.5, {
          size: Math.min(isCard ? 7 : Math.round(8.5 * scale), Math.max(6.5, Math.floor((cW - 4) / 4.5))),
          color: '#fffbe0',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }

      const isDraggingNow = Boolean(state.gesture && state.gesture.drag && state.gesture.drag.active);
      const hasNativeAngrySprite = Boolean(assets && assets.meta && assets.meta.sprites && assets.meta.sprites[`${g.customerId}_angry`]);
      if (moodStage === 'angry' && (!hasNativeAngrySprite || patienceRatio < CUSTOMER_MOOD_THRESHOLDS.furiousFx)) {
        const pulseStep = !modalOccluded && Math.sin(state.timeSec * 14 + idx) > 0 ? 1 : 0;
        const fxSz = (isCard ? 13 : Math.round(18 * scale)) + pulseStep * 2;
        const fxMinX = Math.max(bubX + bubW - Math.round(fxSz * 0.55), topBadgeRight + 2);
        const fxX = Math.min(layout.box.right - fxSz - 1, fxMinX);
        const fxY = Math.max(layout.diningY + 1, bubY - Math.round(fxSz * 0.62) - pulseStep);
        drawSprite(ctx, 'fx_angry', fxX, fxY, fxSz, fxSz, assets);
      } else if (hasReadyDishForSeat && !isGuided && !isCombo && !g.isCritic && !hasGroupOrChain && !isDraggingNow) {
        drawCrispText(ctx, '点上餐!', seat.cx, bubY - (isCard ? 6 : 8), {
          size: isCard ? 8 : Math.round(11 * scale),
          color: PALETTE.gold,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    } else if (g.status === 'eating') {
      // 老客拍桌「趁热续单链」金色邀请气泡（轻点座位拍肩接单！）
      if (g.chainOfferActive) {
        const pulse = !modalOccluded && Math.sin(state.timeSec * 12 + idx) > 0;
        const chW = Math.min(seat.w - 2, isCard ? 62 : Math.round(88 * scale));
        const chH = isCard ? 19 : Math.round(28 * scale);
        const chX = Math.round(seat.cx - chW * 0.5);
        const chY = Math.max(layout.diningY + 2, charBaseY - chH - (isCard ? 2 : 5) + (pulse ? -2 : 0));
        drawPixelPanel(ctx, chX, chY, chW, chH, {
          bg: pulse ? '#d47412' : '#a85310',
          border: pulse ? '#fffbe0' : PALETTE.gold,
          highlight: '#fff2a6',
          borderSize: 2,
          rivets: false,
        });
        drawCrispText(ctx, `续单×${g.chainOfferMult || 1.5}?`, chX + chW * 0.5, chY + chH * 0.5 + 0.5, {
          size: isCard ? 8.5 : Math.round(12 * scale),
          color: '#fffbe0',
          stroke: PALETTE.outline,
          fontFamily,
        });
      } else {
        const fxSz = isCard ? 16 : Math.round(22 * scale);
        const floatY = modalOccluded ? 0 : Math.round(Math.sin(state.timeSec * 6 + idx) * 3);
        drawSprite(ctx, 'fx_heart', seat.cx - fxSz * 0.5, charY - fxSz + 4 + floatY, fxSz, fxSz, assets);
        const starSz = isCard ? 10 : Math.round(14 * scale);
        const starFloat = modalOccluded ? 0 : Math.round(Math.cos(state.timeSec * 7.5 + idx) * 2.5);
        drawSprite(ctx, 'fx_star', seat.cx - fxSz * 1.15, charY - starSz + 6 - starFloat, starSz, starSz, assets);
        drawSprite(ctx, 'fx_star', seat.cx + fxSz * 0.55, charY - starSz + 6 + starFloat, starSz, starSz, assets);
      }
      if (orderDef) {
        const dishSz = isCard ? 22 : Math.round(28 * scale);
        const vipLift = custDef && custDef.isVip ? (isCard ? 12 : Math.round(16 * scale)) : -4;
        const dishY = charBaseY + charSz - dishSz - vipLift;
        drawContactShadow(ctx, seat.cx, dishY + dishSz - 2, dishSz * 0.72, 3);
        drawCompositeDish(ctx, orderDef, seat.cx - dishSz * 0.5, dishY, dishSz, dishSz, assets);
      }
    }
  }
}

// 复用型员工前景吆喝队列与矩形避让缓存（零帧数组/对象分配！）
const _staffPlacedTags = [];
const _staffTagQueue = [];
const _actorBodyRects = [];
const _vipBadgeRects = [];

function rectOverlapArea(ax, ay, aw, ah, bx, by, bw, bh) {
  const ox = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
  if (ox <= 0) return 0;
  const oy = Math.min(ay + ah, by + bh) - Math.max(ay, by);
  return oy > 0 ? ox * oy : 0;
}

// 绘制实景干活的像素员工（100% 完整可见 + 接地接触阴影 + 侧托餐盘；仅在工作/吆喝时展示侧边防遮挡像素牌！）
function drawStaffActors(ctx, state, layout, assets, fontFamily, modalOccluded) {
  const actors = state.staffActors || [];
  _staffTagQueue.length = 0;
  _actorBodyRects.length = 0;
  if (actors.length === 0) return;

  const { seats, counterY, isCard, scale } = layout;
  const firstSeat = seats[0];
  const lastSeat = seats[seats.length - 1];
  const minX = firstSeat ? firstSeat.cx : layout.box.left + 44;
  const maxX = lastSeat ? lastSeat.cx : layout.box.right - 44;
  const sz = isCard ? 28 : Math.round(42 * scale);

  for (let i = 0; i < actors.length; i++) {
    const actor = actors[i];
    const def = STAFF_MAP[actor.id];
    const isWiping = actor.action === 'wiping';
    const isRefillingWork = actor.action === 'refilling_work';
    const isCooking = actor.action === 'cook';
    const isBrewing = actor.action === 'brew_drink';
    const isSoothing = actor.action === 'soothe' || actor.action === 'soothe_done';
    const workSway = modalOccluded
      ? 0
      : isWiping
      ? Math.round(Math.sin(state.timeSec * 28 + i) * (isCard ? 2 : 3.5))
      : isCooking || isRefillingWork
      ? Math.round(Math.sin(state.timeSec * 20 + i) * (isCard ? 1.5 : 2.5))
      : 0;
    const ax = minX + (maxX - minX) * clamp(actor.xNorm, 0, 1) + workSway;
    const laneOffset = (i % 2) * (isCard ? 2 : 3);
    const bounce = modalOccluded
      ? 0
      : isWiping || isRefillingWork
      ? Math.round(Math.abs(Math.cos(state.timeSec * 24 + i)) * -2.5)
      : isSoothing
      ? Math.round(Math.abs(Math.sin(state.timeSec * 12 + i)) * -3)
      : actor.moving
      ? Math.round(Math.abs(Math.sin(state.timeSec * 13 + i)) * -3)
      : Math.round(Math.sin(state.timeSec * 3.2 + i) * 1);
    const baseAy = Math.round(counterY - sz + (isCard ? 3 : 6) + laneOffset);
    const ay = baseAy + bounce;

    // 锚定在吧台台面的 3 层像素椭圆接触阴影（员工弹跳时脚下阴影不跟着飘！）
    drawContactShadow(ctx, ax, baseAy + sz - 2, sz * 0.72, isCard ? 4 : 5);

    const sx0 = Math.round(ax - sz * 0.5);
    drawSprite(ctx, actor.id, sx0, ay, sz, sz, assets, {
      flipX: actor.facing < 0,
    });
    _actorBodyRects.push({ x: sx0, y: ay, w: sz, h: sz });

    if (actor.carryingOrderId) {
      const orderDef = resolveOrderItemDef(actor.carryingOrderId, state.customDishes);
      if (orderDef) {
        const traySz = isCard ? 16 : Math.round(22 * scale);
        const sideShift = (actor.facing < 0 ? -1 : 1) * Math.round(sz * 0.34);
        drawCompositeDish(ctx, orderDef, ax + sideShift - traySz * 0.5, ay + Math.round(sz * 0.16), traySz, traySz, assets);
      }
    }

    // 仅在干活/吆喝时挂载侧边动作牌（闲置员工 100% 露出全身与脚下阴影，告别常驻遮身名牌！）
    if (actor.actionTag) {
      _staffTagQueue.push({
        ax,
        sx0,
        sy0: ay,
        sz,
        tagText: actor.actionTag,
        isBusy: true,
        isWiping,
        isRefillingWork,
        isCooking,
        isBrewing,
        isSoothing,
        accent: def ? def.accent : '#6b5360',
      });
    }
  }
}

// 前景层 1：VIP 倍率牌 & 进食期探店官徽章（绘于员工与掌柜精灵之上，锚定在食客下 30% 胸口区，绝不遮嘴且绝不被员工挡住！）
function drawSeatForegroundBadges(ctx, state, layout, assets, fontFamily) {
  _vipBadgeRects.length = 0;
  const { seats, isCard, scale } = layout;
  const isFourSeats = seats.length >= 4;
  for (let idx = 0; idx < seats.length; idx++) {
    const seat = seats[idx];
    const slot = state.seats[idx];
    if (!slot || !slot.guest) continue;
    const g = slot.guest;
    const custDef = CUSTOMER_MAP[g.customerId];
    const charSz = isCard
      ? Math.min(seat.w - 6, isFourSeats ? 56 : 64)
      : Math.round(clamp(Math.min(seat.w * 0.84, seat.h * 0.58), 64, 120));
    const charBaseY = Math.round(seat.y + seat.h - charSz - (isCard ? 0 : 4));

    if (g.isCritic && g.status !== 'waiting') {
      const badgeW = Math.min(seat.w - 2, isCard ? 54 : Math.round(74 * scale));
      const badgeH = isCard ? 13 : Math.round(clamp(15 * scale, 15, 19));
      const vx = Math.round(seat.cx - badgeW * 0.5);
      // 落于食客下 30% 胸口底沿，彻底避开口鼻！
      const vy = Math.round(charBaseY + charSz - badgeH - (isCard ? 1 : 2));
      _vipBadgeRects.push({ x: vx, y: vy, w: badgeW, h: badgeH });
      drawPixelPanel(ctx, vx, vy, badgeW, badgeH, {
        bg: '#5b227a',
        border: PALETTE.gold,
        highlight: '#fff2a6',
        borderSize: 1,
        compact: true,
        dropShadow: true,
      });
      const crSz = isCard ? 10 : Math.round(12 * scale);
      drawSprite(ctx, 'fx_critic', vx + 2, vy + Math.round((badgeH - crSz) * 0.5), crSz, crSz, assets);
      drawCrispText(ctx, `探店${CRITIC_CONFIG.tipMult}×`, vx + crSz + (badgeW - crSz) * 0.5, vy + badgeH * 0.5 + 0.5, {
        size: isCard ? 7.5 : Math.round(9.5 * scale),
        color: '#fff6b8',
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else if (!g.isCritic && custDef && custDef.isVip && !(g.status === 'eating' && g.chainOfferActive)) {
      const vipW = Math.min(seat.w - 4, isCard ? 46 : Math.round(58 * scale));
      const vipH = isCard ? 12 : Math.round(clamp(14.5 * scale, 15, 19));
      const vx = Math.round(seat.cx - vipW * 0.5);
      // 落于食客下 30% 胸口底沿，绝不遮盖嘴鼻与胡须！
      const vy = Math.round(charBaseY + charSz - vipH - (isCard ? 1 : 2));
      _vipBadgeRects.push({ x: vx, y: vy, w: vipW, h: vipH });
      drawPixelPanel(ctx, vx, vy, vipW, vipH, {
        bg: '#a3222b',
        border: PALETTE.gold,
        highlight: '#ffe899',
        borderSize: 1,
        compact: true,
        dropShadow: true,
      });
      drawCrispText(ctx, `VIP×${custDef.tipMult}`, seat.cx, vy + vipH * 0.5 + 0.5, {
        size: isCard ? 8 : Math.round(9.5 * scale),
        color: PALETTE.gold,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  }
}

// 前景层 2：员工工作侧边像素吆喝牌（仅在工作/吆喝时显示；避让员工本体≥80%可见、0遮食客脸、0遮VIP、0互叠、0压灶台、720下≥16px！）
function drawStaffNameplates(ctx, state, layout, fontFamily) {
  if (_staffTagQueue.length === 0) return;
  const { seats, counterY, isCard, scale } = layout;
  const isFourSeats = seats.length >= 4;

  // 计算全体入座食客精灵上 60%（面部）最低底边，数学保证吆喝牌顶部严格位于所有脸部下方！
  let maxFaceBottomY = 0;
  for (let idx = 0; idx < seats.length; idx++) {
    const slot = state.seats[idx];
    if (!slot || !slot.guest) continue;
    const seat = seats[idx];
    const charSz = isCard
      ? Math.min(seat.w - 6, isFourSeats ? 56 : 64)
      : Math.round(clamp(Math.min(seat.w * 0.84, seat.h * 0.58), 64, 120));
    const charBaseY = Math.round(seat.y + seat.h - charSz - (isCard ? 0 : 4));
    const faceBottom = charBaseY + Math.ceil(charSz * 0.62);
    if (faceBottom > maxFaceBottomY) maxFaceBottomY = faceBottom;
  }

  // 把大厨本体也加入避让表，防止员工吆喝牌盖住大厨
  const firstSeat = seats[0];
  const lastSeat = seats[seats.length - 1];
  const chefMinX = firstSeat ? firstSeat.cx : layout.box.left + 60;
  const chefMaxX = lastSeat ? lastSeat.cx : layout.box.right - 60;
  const chefCx = chefMinX + (chefMaxX - chefMinX) * clamp(state.chef.xNorm, 0, 1);
  const chefSz = isCard ? 36 : Math.round(54 * scale);
  const chefY = Math.round(counterY - chefSz + (isCard ? 2 : 4));
  const chefRect = { x: Math.round(chefCx - chefSz * 0.5), y: chefY, w: chefSz, h: chefSz };

  _staffPlacedTags.length = 0;
  _staffTagQueue.sort((a, b) => a.ax - b.ax);

  const stoveTopY = layout.stoves && layout.stoves[0] ? layout.stoves[0].y : counterY + 6;
  const isHiRes = !isCard && layout.width >= 600;
  const minBoundX = layout.box.left + 2;
  const maxBoundX = layout.box.right - 2;

  for (let i = 0; i < _staffTagQueue.length; i++) {
    const item = _staffTagQueue[i];
    const { ax, sx0, sz, tagText, isWiping, isRefillingWork, isCooking, isBrewing, isSoothing, accent } = item;
    // 严格保证 >= round(9.5*scale)，720 画布下 >= 16px！
    const tagFont = isCard
      ? 9.5
      : Math.max(Math.round(11.8 * scale), isHiRes ? 16 : 11);
    let units = 0;
    for (let c = 0; c < tagText.length; c++) {
      units += tagText.charCodeAt(c) > 127 ? 1.0 : 0.54;
    }
    const padW = isCard ? 6 : 10;
    const tagW = Math.min(
      Math.round(layout.sw * 0.34),
      Math.max(isCard ? 30 : 48, Math.round(units * tagFont + padW))
    );
    const tagH = isCard
      ? 14
      : Math.max(Math.round(16.2 * scale), isHiRes ? 23 : 16);

    // 两个严格无脸/无灶重叠的候选纵带：下带(吧台沿) & 上带(食客下40%躯干区)
    const yLower = Math.max(maxFaceBottomY + 2, Math.min(stoveTopY - tagH - 1, Math.round(counterY - tagH - 1)));
    const yUpper = Math.max(maxFaceBottomY + 2, Math.min(yLower - tagH - 3, maxFaceBottomY + 3));
    const rightX = clamp(sx0 + sz + 4, minBoundX, maxBoundX - tagW);
    const leftX = clamp(sx0 - tagW - 4, minBoundX, maxBoundX - tagW);

    // 评估 4 组侧边候选位（右-下 / 左-下 / 右-上 / 左-上），优先选 0 遮挡员工/大厨/VIP/已排标签的最佳空隙！
    let bestX = rightX;
    let bestY = yLower;
    let bestSide = 1; // 1 = tag 在员工右侧（小尖角朝左），-1 = tag 在员工左侧（小尖角朝右）
    let bestScore = Infinity;

    for (let ci = 0; ci < 4; ci++) {
      const cx = ci % 2 === 0 ? rightX : leftX;
      const cy = ci < 2 ? yLower : yUpper;
      const side = ci % 2 === 0 ? 1 : -1;
      let score = ci < 2 ? 0 : 12; // 同为 0 碰撞时轻微偏好更贴近员工的下带

      // 检查是否被边界挤回员工身上（惩罚覆盖员工/大厨本体）
      for (let bi = 0; bi < _actorBodyRects.length; bi++) {
        const b = _actorBodyRects[bi];
        score += rectOverlapArea(cx, cy, tagW, tagH, b.x, b.y, b.w, b.h) * 8;
      }
      score += rectOverlapArea(cx, cy, tagW, tagH, chefRect.x, chefRect.y, chefRect.w, chefRect.h) * 6;
      // 严禁覆盖 VIP 倍率牌与已有吆喝牌
      for (let vi = 0; vi < _vipBadgeRects.length; vi++) {
        const v = _vipBadgeRects[vi];
        score += rectOverlapArea(cx, cy, tagW, tagH, v.x, v.y, v.w, v.h) * 14;
      }
      for (let pi = 0; pi < _staffPlacedTags.length; pi++) {
        const p = _staffPlacedTags[pi];
        score += rectOverlapArea(cx - 2, cy - 2, tagW + 4, tagH + 4, p.x, p.y, p.w, p.h) * 16;
      }
      // 距离说话员工越近越好
      score += Math.abs(cx + tagW * 0.5 - ax) * 0.02;

      if (score < bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
        bestSide = side;
      }
    }

    _staffPlacedTags.push({ x: bestX, y: bestY, w: tagW, h: tagH });

    let pillBg = '#3b2816';
    let pillBorder = accent || PALETTE.gold;
    let pillHi = '#ffe899';
    let pillTextCol = '#fff6c2';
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
    }

    drawPixelPanel(ctx, bestX, bestY, tagW, tagH, {
      bg: pillBg,
      border: pillBorder,
      highlight: pillHi,
      borderSize: 2,
      compact: true,
      dropShadow: true,
    });
    // 指向说话员工的 3px 像素小尖角，一眼分清是谁在干活！
    const ptrY = Math.round(bestY + tagH * 0.5 - 2);
    if (bestSide === 1 && bestX >= sx0 + sz) {
      syncFillStyle(ctx, PALETTE.outline);
      ctx.fillRect(bestX - 3, ptrY - 1, 3, 7);
      syncFillStyle(ctx, pillBorder);
      ctx.fillRect(bestX - 2, ptrY, 3, 5);
      syncFillStyle(ctx, pillBg);
      ctx.fillRect(bestX - 1, ptrY + 1, 2, 3);
    } else if (bestSide === -1 && bestX + tagW <= sx0) {
      syncFillStyle(ctx, PALETTE.outline);
      ctx.fillRect(bestX + tagW, ptrY - 1, 3, 7);
      syncFillStyle(ctx, pillBorder);
      ctx.fillRect(bestX + tagW - 1, ptrY, 3, 5);
      syncFillStyle(ctx, pillBg);
      ctx.fillRect(bestX + tagW - 1, ptrY + 1, 2, 3);
    }

    const fitFs = Math.min(tagFont, Math.max(isCard ? 8.5 : isHiRes ? 16 : 10, Math.floor((tagW - 6) / Math.max(2, units))));
    drawCrispText(ctx, tagText, bestX + tagW * 0.5, bestY + tagH * 0.5 + 0.5, {
      size: fitFs,
      color: pillTextCol,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }
}

// 绘制吧台前跑堂像素大厨（补全 3 层像素椭圆接触阴影，彻底告别悬浮感！）
function drawChef(ctx, state, layout, assets, modalOccluded) {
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

  const bounce = !modalOccluded
    ? chef.moving
      ? Math.round(Math.abs(Math.sin(state.timeSec * 14)) * -4)
      : getBreathOffset(state.timeSec, 9)
    : 0;
  drawContactShadow(ctx, cx, cy + sz - 2, sz * clamp(0.74 - Math.abs(bounce) * 0.025, 0.56, 0.76), isCard ? 4 : 6);
  drawSprite(ctx, spriteKey, cx - sz * 0.5, cy + bounce, sz, sz, assets, {
    flipX: chef.facing < 0,
  });

  if (chef.carryingOrderId) {
    const orderDef = resolveOrderItemDef(chef.carryingOrderId, state.customDishes);
    if (orderDef) {
      const traySz = isCard ? 20 : Math.round(30 * scale);
      const tx = cx - traySz * 0.5;
      const ty = cy - traySz * 0.22 + bounce;
      drawCompositeDish(ctx, orderDef, tx, ty, traySz, traySz, assets);
    }
  }
}

// 活跃灶台零开销像素微动画辅助：炭火余烬 / 暖锅上升白汽 / 黄金火候四角星光脉冲（纯 fillRect，0 临时对象！）
function drawStoveMicroEmbers(ctx, cx, baseY, spreadW, timeSec, seed, isBlueFlame, isCard) {
  const px = isCard ? 2 : 3;
  for (let e = 0; e < 3; e++) {
    const phase = (timeSec * (1.8 + e * 0.35) + seed * 0.73 + e * 0.33) % 1;
    const ox = Math.round(Math.sin(timeSec * 4.5 + e * 2.1 + seed) * spreadW * (0.28 + e * 0.08));
    const oy = Math.round(-phase * (isCard ? 10 : 18));
    const col = isBlueFlame
      ? phase < 0.45 ? '#ffffff' : '#6cd9ff'
      : phase < 0.35 ? '#fff3a8' : phase < 0.7 ? '#ffaa3b' : '#ff5a26';
    syncFillStyle(ctx, col);
    ctx.fillRect(Math.round(cx + ox), Math.round(baseY + oy), px, px);
  }
}

function drawStoveMicroSteam(ctx, cx, topY, spreadW, timeSec, seed, isCard) {
  const px = isCard ? 2 : 3;
  for (let w = 0; w < 3; w++) {
    const phase = (timeSec * (0.95 + w * 0.18) + seed * 0.51 + w * 0.34) % 1;
    const ox = Math.round((w - 1) * spreadW * 0.24 + Math.sin(timeSec * 3.2 + w * 1.9 + seed) * (isCard ? 2 : 3));
    const oy = Math.round(-phase * (isCard ? 9 : 16));
    const alpha = phase < 0.2 ? phase * 2.4 : clamp((1 - phase) * 0.68, 0.1, 0.58);
    syncGlobalAlpha(ctx, alpha);
    syncFillStyle(ctx, '#fff8e8');
    ctx.fillRect(Math.round(cx + ox), Math.round(topY + oy), px, px + 1);
  }
  syncGlobalAlpha(ctx, 1);
}

function drawPixelFourPointStar(ctx, cx, cy, arm, color, coreColor) {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const a = Math.max(2, Math.round(arm));
  syncFillStyle(ctx, color);
  ctx.fillRect(rx - a, ry, a * 2 + 1, 1);
  ctx.fillRect(rx, ry - a, 1, a * 2 + 1);
  syncFillStyle(ctx, coreColor || '#ffffff');
  ctx.fillRect(rx - 1, ry - 1, 3, 3);
}

// 绘制中段木质吧台：3~4 个多灶台 + 常驻垃圾桶 + 实时倒饮液面柱（含接触阴影、按压下沉与微火候动画！）
function drawCounterAndStoves(ctx, state, layout, assets, fontFamily, guideTarget, bgReady, modalOccluded) {
  const { box, sw, counterY, counterH, stoves, trashBtn, pourRect, isCard, scale } = layout;

  if (!bgReady) {
    drawPixelPanel(ctx, box.left + 2, counterY, sw - 4, counterH, {
      bg: '#4b2a1c',
      border: PALETTE.woodHi,
      highlight: '#bd7c4b',
      borderSize: 2,
      rivets: false,
    });
  } else {
    syncFillStyle(ctx, 'rgba(26, 13, 12, 0.34)');
    ctx.fillRect(box.left + 2, counterY + 2, sw - 4, counterH - 4);
    syncFillStyle(ctx, 'rgba(224, 166, 108, 0.55)');
    ctx.fillRect(box.left + 2, counterY, sw - 4, 2);
  }

  const trashActive = Boolean(state.trashMode);
  const compactStove = stoves.length >= 4 || isCard;

  for (let idx = 0; idx < stoves.length; idx++) {
    const slotRect = stoves[idx];
    const stove = state.stoves[idx];
    if (!stove) continue;
    const isGuided = guideTarget && guideTarget.hitboxId === slotRect.id;
    const discardTarget = trashActive && (stove.status === 'cooking' || stove.status === 'ready');
    const discardPulse = discardTarget ? 0.5 + 0.5 * Math.sin(state.timeSec * 12) : 0;
    const pressed = isBtnPressed(state, slotRect.id);
    const pShift = pressed ? 2 : 0;

    if (stove.status === 'idle') {
      drawPixelPanel(ctx, slotRect.x, slotRect.y, slotRect.w, slotRect.h, {
        bg: 'rgba(34, 19, 20, 0.86)',
        border: '#6b4232',
        highlight: '#8f5d47',
        borderSize: 2,
        dropShadow: true,
        pressed,
      });
      const propSz = isCard ? (compactStove ? 22 : 26) : Math.round(clamp(Math.min(slotRect.h * 0.5, slotRect.w * 0.54), 28, 60));
      const propY = slotRect.y + Math.round((slotRect.h - propSz - (isCard ? 12 : 20)) * 0.5) + pShift;
      drawContactShadow(ctx, slotRect.x + slotRect.w * 0.5, propY + propSz - 2, propSz * 0.74, isCard ? 3 : 5);
      drawSprite(
        ctx,
        idx === stoves.length - 1 ? 'prop_pot' : 'prop_grill',
        slotRect.x + (slotRect.w - propSz) * 0.5,
        propY,
        propSz,
        propSz,
        assets
      );
      drawCrispText(ctx, '空灶位', slotRect.x + slotRect.w * 0.5, slotRect.y + slotRect.h - (isCard ? 9 : Math.round(clamp(slotRect.h * 0.14, 12, 20))) + pShift, {
        size: isCard ? 8 : Math.round(clamp(slotRect.h * 0.125, 11, 16)),
        color: '#b89a88',
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else if (stove.status === 'cooking') {
      const dish = resolveOrderItemDef(stove.dishId, state.customDishes);
      const pct = clamp(stove.progress, 0, 1);
      const isFlaring = Boolean(stove.flareActive);
      const isBlueFlame = (stove.blueFlameMs || 0) > 0;
      const showFlip = Boolean(!discardTarget && !isFlaring && state.manualWokFlip && stove.flipReady);
      const emberGlow = modalOccluded ? 0.5 : 0.5 + 0.5 * Math.sin(state.timeSec * (showFlip || isFlaring ? 18 : 12) + idx);
      drawPixelPanel(ctx, slotRect.x, slotRect.y, slotRect.w, slotRect.h, {
        bg: discardTarget
          ? '#5e1a22'
          : isFlaring
          ? emberGlow > 0.5 ? '#8f1f14' : '#5e1614'
          : isBlueFlame
          ? '#163d5c'
          : showFlip
          ? emberGlow > 0.5 ? '#7a4412' : '#5e3212'
          : state.feverActive
          ? 'rgba(92, 34, 18, 0.94)'
          : 'rgba(63, 28, 22, 0.92)',
        border: discardTarget
          ? discardPulse > 0.5 ? '#ff4757' : '#ffaa55'
          : isFlaring
          ? emberGlow > 0.5 ? '#ff5533' : PALETTE.gold
          : isBlueFlame
          ? PALETTE.cyan
          : showFlip
          ? emberGlow > 0.4 ? '#fff6a8' : PALETTE.gold
          : state.feverActive
          ? PALETTE.gold
          : emberGlow > 0.5
          ? PALETTE.emberOrange
          : PALETTE.emberRed,
        highlight: discardTarget ? '#ff8a8a' : isBlueFlame ? '#a8ebff' : showFlip ? '#fffbe0' : PALETTE.emberGold,
        borderSize: discardTarget || showFlip || isFlaring || isBlueFlame ? 3 : 2,
        dropShadow: true,
        pressed,
      });

      const sprSz = isCard ? 24 : Math.round(clamp(Math.min(slotRect.h * 0.48, slotRect.w * 0.54), 28, 58));
      const wobble = modalOccluded ? 0 : Math.round(Math.sin(state.timeSec * (showFlip ? 26 : 18) + idx) * (showFlip ? 2 : 1));
      const sprY = slotRect.y + (isCard ? 3 : 6) + pShift;
      drawContactShadow(ctx, slotRect.x + slotRect.w * 0.5, sprY + sprSz - 2, sprSz * 0.74, isCard ? 3 : 5);
      if (dish && dish.cookingSpriteKey) {
        drawSprite(ctx, dish.cookingSpriteKey, slotRect.x + (slotRect.w - sprSz) * 0.5 + wobble, sprY, sprSz, sprSz, assets);
      } else {
        drawCompositeDish(ctx, dish || 'prop_grill', slotRect.x + (slotRect.w - sprSz) * 0.5 + wobble, sprY, sprSz, sprSz, assets);
      }

      // 活跃灶台动态烟火气 + 动态火舌/暖锅翻滚气泡 + 预烘柔和光晕！
      if (!modalOccluded && !discardTarget) {
        const isPotCook = Boolean(dish && (dish.appliance === 'prop_pot' || dish.appliance === 'fx_oden_pot'));
        drawGlowStamp(
          ctx,
          isBlueFlame ? 'cyan' : showFlip || state.feverActive ? 'gold' : 'amber',
          slotRect.x + slotRect.w * 0.5,
          sprY + sprSz * 0.55,
          Math.round(sprSz * 0.92),
          0.22 + emberGlow * 0.14
        );
        drawLiveStoveFlames(ctx, slotRect.x, slotRect.y + pShift, slotRect.w, slotRect.h, state.timeSec, idx, isBlueFlame, isPotCook, isCard);
        if (isPotCook) {
          drawStoveMicroSteam(ctx, slotRect.x + slotRect.w * 0.5, sprY + Math.round(sprSz * 0.18), sprSz * 0.7, state.timeSec, idx, isCard);
        } else {
          drawStoveMicroEmbers(ctx, slotRect.x + slotRect.w * 0.5, sprY + sprSz - 4, sprSz * 0.7, state.timeSec, idx, isBlueFlame, isCard);
        }
      }

      if (showFlip || isFlaring) {
        const fSz = isCard ? 12 : Math.round(clamp(slotRect.h * 0.17, 14, 22));
        drawSprite(ctx, 'fx_fever', slotRect.x + slotRect.w - fSz - 3, slotRect.y + 3 + pShift, fSz, fSz, assets);
      }

      const bh = isCard ? 5 : Math.round(clamp(slotRect.h * 0.075, 7, 11));
      const by = slotRect.y + slotRect.h - bh - (isCard ? 4 : 7) + pShift;
      const cookLabel = discardTarget
        ? '点丢弃'
        : isFlaring
        ? `点按压火!${stove.flareTaps || 0}/3`
        : showFlip
        ? '翻面!'
        : stove.hasWokHei
        ? '锅气★烹制'
        : isBlueFlame
        ? '蓝焰2×'
        : '烹制中';
      drawCrispText(ctx, cookLabel, slotRect.x + slotRect.w * 0.5, by - (isCard ? 7 : Math.round(clamp(slotRect.h * 0.1, 10, 15))), {
        size: isCard ? 8 : Math.round(clamp(Math.min(slotRect.h * 0.12, (slotRect.w - 6) / Math.max(3, cookLabel.length * 0.88)), 9.5, 15.5)),
        color: discardTarget ? '#ffdede' : isFlaring ? '#fff08a' : showFlip ? '#fffbe0' : isBlueFlame ? '#a8ebff' : PALETTE.emberGold,
        stroke: PALETTE.outline,
        fontFamily,
      });

      const bx = slotRect.x + 6;
      const bw = slotRect.w - 12;
      syncFillStyle(ctx, '#1c1018');
      ctx.fillRect(bx, by, bw, bh);
      syncFillStyle(ctx, discardTarget ? PALETTE.coral : isBlueFlame ? PALETTE.cyan : showFlip || state.feverActive ? PALETTE.gold : PALETTE.emberOrange);
      ctx.fillRect(bx + 1, by + 1, Math.max(2, Math.round((bw - 2) * pct)), bh - 2);
    } else if (stove.status === 'ready') {
      const dish = resolveOrderItemDef(stove.dishId, state.customDishes);
      const isGolden = !discardTarget && (stove.goldenRemainMs || 0) > 0;
      const isOdenMulti = (stove.maxServings || 1) > 1 && (stove.servingsLeft || 0) > 0;
      const goldenRatio = isGolden ? clamp(stove.goldenRemainMs / Math.max(1, stove.hasWokHei ? 5000 : GOLDEN_COOK_CONFIG.windowMs), 0, 1) : 0;
      const pulse = modalOccluded ? 0.5 : 0.5 + 0.5 * Math.sin(state.timeSec * (isGolden ? 14 : 8) + idx);
      drawPixelPanel(ctx, slotRect.x, slotRect.y, slotRect.w, slotRect.h, {
        bg: discardTarget ? '#6b1922' : isGolden ? (pulse > 0.5 ? '#754e16' : '#5e3c14') : pulse > 0.5 ? '#5c3c18' : '#4a2e14',
        border: discardTarget ? (discardPulse > 0.5 ? '#ff4757' : '#ffaa55') : isGolden ? (pulse > 0.4 ? '#fff6a8' : PALETTE.gold) : isGuided || pulse > 0.35 ? PALETTE.gold : PALETTE.amber,
        highlight: discardTarget ? '#ff99a2' : isGolden ? '#fffbe0' : '#fff3a8',
        borderSize: discardTarget || isGolden ? 3 : 2,
        dropShadow: true,
        pressed,
      });

      const sprSz = isCard ? 26 : Math.round(clamp(Math.min(slotRect.h * 0.5, slotRect.w * 0.56), 30, 62));
      const bob = modalOccluded ? 0 : Math.round(Math.sin(state.timeSec * (isGolden ? 10 : 6) + idx) * -2);
      const sprBaseY = slotRect.y + (isCard ? 3 : 6) + pShift;
      const isDraggedOut = Boolean(state.gesture && state.gesture.drag && state.gesture.drag.active && state.gesture.drag.stoveIndex === idx);
      drawContactShadow(ctx, slotRect.x + slotRect.w * 0.5, sprBaseY + sprSz - 2, sprSz * 0.72, isCard ? 3 : 5);
      if (isDraggedOut) syncGlobalAlpha(ctx, 0.35);
      drawCompositeDish(
        ctx,
        dish || 'dish_skewer',
        slotRect.x + (slotRect.w - sprSz) * 0.5,
        sprBaseY + bob,
        sprSz,
        sprSz,
        assets
      );
      if (isDraggedOut) syncGlobalAlpha(ctx, 1);

      // 黄金火候出锅：精致像素四角星光脉冲 + 暖锅持续上升微白汽！
      if (!modalOccluded && !discardTarget) {
        if (isOdenMulti || (dish && dish.appliance === 'prop_pot')) {
          drawStoveMicroSteam(ctx, slotRect.x + slotRect.w * 0.5, sprBaseY + 2, sprSz * 0.62, state.timeSec, idx + 7, isCard);
        }
        if (isGolden) {
          const spA = 0.5 + 0.5 * Math.sin(state.timeSec * 9 + idx * 1.3);
          const spB = 0.5 + 0.5 * Math.cos(state.timeSec * 9 + idx * 1.3);
          if (spA > 0.35) {
            drawPixelFourPointStar(
              ctx,
              slotRect.x + Math.round(slotRect.w * 0.24),
              sprBaseY + Math.round(sprSz * 0.28),
              isCard ? 2 : Math.round(2 + spA * 3),
              PALETTE.gold,
              '#ffffff'
            );
          }
          if (spB > 0.35) {
            drawPixelFourPointStar(
              ctx,
              slotRect.x + Math.round(slotRect.w * 0.78),
              sprBaseY + Math.round(sprSz * 0.62),
              isCard ? 2 : Math.round(2 + spB * 3),
              '#fff6b8',
              '#ffffff'
            );
          }
        }
      }

      if (!discardTarget) {
        const starSz = isCard ? 12 : Math.round(clamp(slotRect.h * 0.16, 15, 22));
        drawSprite(ctx, stove.hasWokHei ? 'fx_trophy_gold' : 'fx_star', slotRect.x + slotRect.w - starSz - 4, slotRect.y + 4 + pShift, starSz, starSz, assets);
      }

      // 关东煮/寿喜锅一锅三捞份数角标（×3 / ×2 / ×1；键帽显示时自动右移避让，0 叠字！）
      if (isOdenMulti && !discardTarget) {
        const cntW = isCard ? 22 : Math.round(clamp(slotRect.w * 0.28, 28, 40));
        const cntH = isCard ? 12 : Math.round(clamp(slotRect.h * 0.18, 16, 22));
        const keyShiftX = !isCard && state.settings && state.settings.showKeyHints ? 21 : 0;
        drawPixelPanel(ctx, slotRect.x + 4 + keyShiftX, slotRect.y + 4 + pShift, cntW, cntH, {
          bg: '#b85c12',
          border: '#fff2a6',
          borderSize: 1,
          compact: true,
          dropShadow: false,
        });
        drawCrispText(ctx, `×${stove.servingsLeft}`, slotRect.x + 4 + keyShiftX + cntW * 0.5, slotRect.y + 4 + pShift + cntH * 0.5 + 0.5, {
          size: isCard ? 8.5 : Math.round(clamp(cntH * 0.62, 10, 14)),
          color: '#fffbe0',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }

      const readyLabel = discardTarget
        ? '点丢弃'
        : stove.hasWokHei
        ? '锅气★趁热!'
        : isOdenMulti
        ? `暖锅×${stove.servingsLeft}`
        : isGolden
        ? compactStove || slotRect.w < 126
          ? '趁热!'
          : `${dish ? dish.shortName : ''}·趁热!`
        : dish
        ? compactStove
          ? dish.bubbleName || dish.shortName
          : `${dish.shortName}·点上`
        : '待上餐';
      const labelY = (isGolden
        ? slotRect.y + slotRect.h - (isCard ? 13 : Math.round(clamp(slotRect.h * 0.19, 17, 26)))
        : slotRect.y + slotRect.h - (isCard ? 9 : Math.round(clamp(slotRect.h * 0.14, 13, 20)))) + pShift;
      drawCrispText(ctx, readyLabel, slotRect.x + slotRect.w * 0.5, labelY, {
        size: isCard ? 9 : Math.round(clamp(Math.min(slotRect.h * 0.13, (slotRect.w - 8) / Math.max(3, readyLabel.length * 0.92)), 10.5, 16)),
        color: discardTarget ? '#ffe2e2' : isGolden ? '#fff9b8' : '#fff6b8',
        stroke: PALETTE.outline,
        fontFamily,
      });

      if (isGolden) {
        const gbx = slotRect.x + 6;
        const gbw = slotRect.w - 12;
        const gbh = isCard ? 4 : 6;
        const gby = slotRect.y + slotRect.h - gbh - (isCard ? 4 : 6) + pShift;
        syncFillStyle(ctx, '#261414');
        ctx.fillRect(gbx, gby, gbw, gbh);
        syncFillStyle(ctx, PALETTE.gold);
        ctx.fillRect(gbx + 1, gby + 1, Math.max(2, Math.round((gbw - 2) * goldenRatio)), gbh - 2);
        syncFillStyle(ctx, '#fffbe0');
        ctx.fillRect(gbx + 1, gby + 1, Math.max(2, Math.round((gbw - 2) * goldenRatio)), Math.max(1, Math.floor((gbh - 2) * 0.4)));
      }
    }
  }

  if (trashBtn) {
    const hintPulse = state.trashHintSec > 0 || state.btnFlashes.btn_trash > 0;
    const blink = !modalOccluded && (trashActive || hintPulse) ? 0.5 + 0.5 * Math.sin(state.timeSec * 12) : 0;
    const wiggle = !modalOccluded && hintPulse ? Math.round(Math.sin(state.timeSec * 36) * 2) : 0;
    const trPressed = isBtnPressed(state, trashBtn.id);
    const trShift = trPressed ? 2 : 0;

    drawPixelPanel(ctx, trashBtn.x + wiggle, trashBtn.y, trashBtn.w, trashBtn.h, {
      bg: trashActive ? '#6e1924' : hintPulse ? (blink > 0.5 ? '#5c2620' : '#3a1b1f') : 'rgba(36, 22, 28, 0.90)',
      border: trashActive ? (blink > 0.5 ? '#ff5964' : PALETTE.gold) : hintPulse ? PALETTE.amber : '#7c5d63',
      highlight: trashActive ? '#ff9ea6' : hintPulse ? '#ffd35c' : '#a8898f',
      borderSize: trashActive || hintPulse ? 3 : 2,
      dropShadow: true,
      pressed: trPressed,
    });

    const trSz = isCard ? 24 : Math.round(clamp(Math.min(trashBtn.w * 0.58, trashBtn.h * 0.5), 28, 58));
    const trY = trashBtn.y + Math.round((trashBtn.h - trSz - (isCard ? 12 : 20)) * 0.5) + trShift;
    drawContactShadow(ctx, trashBtn.x + wiggle + trashBtn.w * 0.5, trY + trSz - 2, trSz * 0.72, isCard ? 3 : 5);
    drawSprite(
      ctx,
      trashActive ? 'prop_trash_open' : 'prop_trash',
      trashBtn.x + wiggle + (trashBtn.w - trSz) * 0.5,
      trY,
      trSz,
      trSz,
      assets
    );

    drawCrispText(
      ctx,
      trashActive ? '点退出' : hintPulse ? '点丢弃' : '垃圾桶',
      trashBtn.x + wiggle + trashBtn.w * 0.5,
      trashBtn.y + trashBtn.h - (isCard ? 9 : Math.round(clamp(trashBtn.h * 0.14, 13, 20))) + trShift,
      {
        size: isCard ? 8 : Math.round(clamp(trashBtn.h * 0.125, 11, 15.5)),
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
      pressed: isBtnPressed(state, pourRect.id),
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

    syncFillStyle(ctx, '#120b18');
    ctx.fillRect(barX, barY, barW, barH);

    const fillW = Math.max(2, Math.round(barW * clamp(p.level, 0, 1)));
    syncFillStyle(ctx, drink ? drink.liquidColor : PALETTE.mint);
    ctx.fillRect(barX + 2, barY + 2, Math.max(0, fillW - 4), barH - 4);
    syncFillStyle(ctx, drink ? drink.liquidHi : '#ffffff');
    ctx.fillRect(barX + 2, barY + 2, Math.max(0, fillW - 4), Math.max(2, Math.round(barH * 0.28)));
    syncFillStyle(ctx, drink ? drink.foamColor : '#ffffff');
    ctx.fillRect(barX + Math.max(2, fillW - 5), barY + 2, 4, barH - 4);

    const perfX = barX + Math.round(barW * p.perfectMin);
    const perfW = Math.max(8, Math.round(barW * (p.perfectMax - p.perfectMin)));
    syncFillStyle(ctx, inPerfect ? 'rgba(255, 224, 92, 0.45)' : 'rgba(255, 214, 89, 0.22)');
    ctx.fillRect(perfX, barY - 2, perfW, barH + 4);
    syncFillStyle(ctx, PALETTE.gold);
    ctx.fillRect(perfX, barY - 3, 2, barH + 6);
    ctx.fillRect(perfX + perfW - 2, barY - 3, 2, barH + 6);

    const topText = p.cheersMode
      ? inPerfect
        ? `拼酒局 第${(p.cheersStage || 0) + 1}/${p.cheersTotal || 3}杯 · 点定格!`
        : `全桌拼酒局 第${(p.cheersStage || 0) + 1}/${p.cheersTotal || 3}杯 · 金线×2.2`
      : p.holdMode
      ? inPerfect
        ? '完美区间! 松手即停!'
        : `按住倒${drink ? drink.bubbleName : '饮'} · 到金线松手!`
      : inPerfect
      ? '完美区间! 点此定格!'
      : `正在${drink ? drink.shortName : '倒饮'} · 到金线点定格`;
    drawCrispText(ctx, topText, barX + barW * 0.5, pourRect.y + Math.round(pourRect.h * 0.28), {
      size: isCard ? 9 : Math.round(12.5 * scale),
      color: inPerfect ? PALETTE.gold : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }
}

function anySeatNeedsItem(seats, itemId) {
  if (!seats) return false;
  for (let i = 0; i < seats.length; i++) {
    if (guestNeedsItemForRender(seats[i].guest, itemId)) return true;
  }
  return false;
}

// 绘制下方厨房操作台（3 饮品 + 最多 6 道已上架菜品 3×1 / 3×2 + 凹陷空菜位木托盘 + 3 补料站）
function drawKitchenDeck(ctx, state, layout, assets, fontFamily, guideTarget, modalOccluded) {
  const { drinkBtns, dishBtns, emptyDishSlots, refillBtns, isCard, dishRows } = layout;
  const profile = MODE_PROFILES[state.mode] || MODE_PROFILES.full;
  const ev = state.nightEvent || getNightEventForDay(state.day);
  const seats = state.seats;

  const kegTask = state.refills && state.refills.keg;
  const kegRefilling = Boolean(kegTask && kegTask.refilling);
  for (let di = 0; di < drinkBtns.length; di++) {
    const btn = drinkBtns[di];
    const drink = DRINK_MAP[btn.targetId];
    if (!drink) continue;
    const isPouringThis = Boolean(state.pouring && state.pouring.active && state.pouring.drinkId === drink.id);
    const isGuided = guideTarget && guideTarget.hitboxId === btn.id;
    const isNeeded = anySeatNeedsItem(seats, drink.id);
    const noKeg = !profile.autoRefillKeg && (state.stock.keg || 0) <= 0;
    const shake = !modalOccluded && state.btnFlashes[btn.id] > 0 ? Math.round(Math.sin(state.timeSec * 45) * 3) : 0;
    const pressed = isBtnPressed(state, btn.id);
    const pShift = pressed ? 2 : 0;

    drawPixelPanel(ctx, btn.x + shake, btn.y, btn.w, btn.h, {
      bg: isPouringThis ? '#2b5449' : noKeg ? (kegRefilling ? '#1b3145' : '#3b1e24') : isNeeded ? '#214045' : 'rgba(34, 26, 42, 0.94)',
      border: isPouringThis || isGuided ? PALETTE.gold : noKeg && kegRefilling ? MATERIAL_MAP.keg.progressBorder : isNeeded ? drink.accent : '#62506b',
      highlight: noKeg && kegRefilling ? MATERIAL_MAP.keg.progressHi : isNeeded ? drink.liquidHi : '#8c7699',
      borderSize: isGuided || isPouringThis ? 3 : 2,
      pressed,
    });

    const sprSz = isCard ? 24 : Math.round(clamp(Math.min(btn.h * 0.54, btn.w * 0.34), 30, 68));
    drawSprite(
      ctx,
      drink.spriteKey,
      btn.x + shake + (isCard ? 5 : Math.round(clamp(btn.w * 0.055, 7, 14))),
      btn.y + (btn.h - sprSz) * 0.5 + pShift,
      sprSz,
      sprSz,
      assets
    );

    const textX = btn.x + shake + sprSz + (btn.w - sprSz) * 0.52;
    const tightGuideShift = isGuided && btn.w < 135 ? (isCard ? 3 : 5) : 0;
    const titleFs = isCard ? 9.5 : Math.round(clamp(Math.min(btn.h * 0.18, (btn.w - sprSz - 12) / 3.2), 12.5, 22));
    drawCrispText(ctx, isPouringThis ? '点定格!' : drink.shortName, textX, btn.y + btn.h * 0.37 + tightGuideShift + pShift, {
      size: titleFs,
      color: isPouringThis ? PALETTE.gold : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
    const baseDrinkP = getDrinkEffectivePrice(drink, (state.drinkLevels && state.drinkLevels[drink.id]) || 1);
    const effDrinkPrice = ev && ev.drinkBonus ? Math.round(baseDrinkP * ev.priceMult) : baseDrinkP;
    const subLabel = noKeg ? (kegRefilling ? MATERIAL_MAP.keg.processingLabel : '缺茶桶') : `¥${effDrinkPrice}`;
    const subColor = noKeg ? (kegRefilling ? MATERIAL_MAP.keg.progressHi : PALETTE.coral) : PALETTE.gold;
    drawCrispText(ctx, subLabel, textX, btn.y + btn.h * 0.71 + Math.round(tightGuideShift * 0.5) + pShift, {
      size: isCard ? 8.5 : Math.round(clamp(btn.h * 0.145, 11, 18)),
      color: subColor,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  const compactDish = dishRows === 2;
  for (let di = 0; di < dishBtns.length; di++) {
    const btn = dishBtns[di];
    const dish = resolveDishDef(btn.targetId, state.customDishes);
    if (!dish) continue;
    const isGuided = guideTarget && guideTarget.hitboxId === btn.id;
    const isNeeded = anySeatNeedsItem(seats, dish.id);
    const isSig = isSignatureDishRender(state, dish.id);
    const goldStarLv = (state.goldStars && state.goldStars[dish.id]) || 0;
    const isHotEvent = Boolean(
      ev && ((ev.cuisineBonus && dish.cuisine === ev.cuisineBonus) || (ev.secondaryCuisineBonus && dish.cuisine === ev.secondaryCuisineBonus))
    );
    let missingNotRefilling = null;
    let missingAny = null;
    for (let mi = 0; mi < dish.ingredients.length; mi++) {
      const mId = dish.ingredients[mi];
      if ((state.stock[mId] || 0) <= 0) {
        if (!missingAny) missingAny = mId;
        if (!missingNotRefilling && !(state.refills && state.refills[mId] && state.refills[mId].refilling)) {
          missingNotRefilling = mId;
        }
      }
    }
    const missingMat = missingNotRefilling || missingAny;
    const missingDef = missingMat ? MATERIAL_MAP[missingMat] : null;
    const missingRefilling = Boolean(missingMat && state.refills && state.refills[missingMat] && state.refills[missingMat].refilling);
    const shake = !modalOccluded && state.btnFlashes[btn.id] > 0 ? Math.round(Math.sin(state.timeSec * 45) * 3) : 0;
    const pressed = isBtnPressed(state, btn.id);
    const pShift = pressed ? 2 : 0;

    drawPixelPanel(ctx, btn.x + shake, btn.y, btn.w, btn.h, {
      bg: missingMat ? (missingRefilling ? missingDef.progressBg : '#3d1c22') : isNeeded ? '#4d2a1e' : isSig ? '#3f2a1d' : 'rgba(42, 26, 32, 0.94)',
      border: isGuided || isSig ? PALETTE.gold : missingMat ? (missingRefilling ? missingDef.progressBorder : PALETTE.coral) : isNeeded ? dish.accent : isHotEvent ? '#c98830' : '#734a40',
      highlight: missingMat ? (missingRefilling ? missingDef.progressHi : '#ff8a8a') : isSig ? '#fff2a6' : isNeeded ? '#ffc478' : '#9c6b5b',
      borderSize: isGuided || isSig ? 3 : 2,
      pressed,
    });

    const sprSz = isCard ? 24 : Math.round(clamp(Math.min(btn.h * (compactDish ? 0.56 : 0.54), btn.w * 0.35), 28, 70));
    drawCompositeDish(
      ctx,
      dish,
      btn.x + shake + (isCard ? 5 : Math.round(clamp(btn.w * 0.05, 6, 14))),
      btn.y + (btn.h - sprSz) * 0.5 + pShift,
      sprSz,
      sprSz,
      assets
    );

    const textX = btn.x + shake + sprSz + (btn.w - sprSz) * (isGuided ? 0.44 : 0.52);
    const dishTightShift = isGuided ? (isCard ? 4 : 6) : 0;
    const maxDishFs = Math.floor((btn.w - sprSz - 12) / Math.max(2, dish.shortName.length * 0.95));
    const idealDishFs = isCard ? 9.5 : Math.round(clamp(btn.h * (compactDish ? 0.175 : 0.18), 12, 22));
    drawCrispText(ctx, dish.shortName, textX, btn.y + btn.h * 0.35 + dishTightShift + pShift, {
      size: Math.min(idealDishFs, Math.max(9, maxDishFs)),
      color: isSig ? '#fff6c2' : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (missingMat && missingDef) {
      if (missingRefilling) {
        drawCrispText(ctx, missingDef.processingLabel, textX, btn.y + btn.h * 0.72 + Math.round(dishTightShift * 0.4) + pShift, {
          size: isCard ? 8.5 : Math.round(clamp(btn.h * 0.13, 10.5, 16)),
          color: missingDef.progressHi,
          stroke: PALETTE.outline,
          fontFamily,
        });
      } else {
        drawCrispText(ctx, missingDef.shortEmptyHint || missingDef.emptyHint, textX, btn.y + btn.h * 0.72 + Math.round(dishTightShift * 0.4) + pShift, {
          size: isCard ? 8.5 : Math.round(clamp(btn.h * 0.135, 11, 16.5)),
          color: PALETTE.coral,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    } else {
      const baseEff = getDishEffectivePrice(dish, (state.dishLevels && state.dishLevels[dish.id]) || 1, goldStarLv, state.customDishes);
      const hotEff = isHotEvent ? Math.round(baseEff * ev.priceMult) : baseEff;
      const effPrice = isSig ? Math.round(hotEff * SIGNATURE_DISH_PRICE_MULT) : hotEff;
      const miniSz = isCard ? 11 : Math.round(clamp(btn.h * 0.17, 14, 24));
      const iconsW = dish.ingredients.length * (miniSz + 2);
      const priceFs = isCard ? 8.5 : Math.round(clamp(btn.h * 0.14, 11, 18));
      const totalRowW = iconsW + (isCard ? 20 : Math.round(priceFs * 2.5));
      const startIx = Math.round(textX - totalRowW * 0.5);
      const iy = Math.round(btn.y + btn.h * 0.56 + Math.round(dishTightShift * 0.35)) + pShift;
      for (let mIdx = 0; mIdx < dish.ingredients.length; mIdx++) {
        drawSprite(ctx, `mat_${dish.ingredients[mIdx]}`, startIx + mIdx * (miniSz + 2), iy, miniSz, miniSz, assets);
      }
      drawCrispText(ctx, `¥${effPrice}`, startIx + iconsW + (isCard ? 11 : Math.round(priceFs * 1.25)), iy + miniSz * 0.52, {
        size: priceFs,
        color: isSig || isHotEvent ? '#ffe885' : PALETTE.gold,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }

    // 金色「招牌」或传说金星角标
    if ((isSig || goldStarLv > 0) && !isGuided) {
      const badgeTxt = isSig ? '招牌' : '★'.repeat(goldStarLv);
      const swTag = isCard ? 24 : Math.round(clamp(btn.w * 0.24, 32, 46));
      const shTag = isCard ? 11 : Math.round(clamp(btn.h * 0.17, 15, 22));
      const sxTag = btn.x + shake + btn.w - swTag - 4;
      const syTag = btn.y + 4 + pShift;
      drawPixelPanel(ctx, sxTag, syTag, swTag, shTag, {
        bg: isSig ? '#b86214' : '#7a4a12',
        border: '#fff2a6',
        borderSize: 1,
        compact: true,
        dropShadow: false,
      });
      drawCrispText(ctx, badgeTxt, sxTag + swTag * 0.5, syTag + shTag * 0.5 + 0.5, {
        size: isCard ? 7.5 : Math.round(clamp(shTag * 0.58, 9, 13)),
        color: '#fffbe0',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  }

  // 空余菜品槽位：绘制温润低调的凹陷木托盘空槽，彻底告别黑洞洞的不对称空缺！
  if (emptyDishSlots && emptyDishSlots.length > 0) {
    for (let ei = 0; ei < emptyDishSlots.length; ei++) {
      const es = emptyDishSlots[ei];
      drawPixelPanel(ctx, es.x, es.y, es.w, es.h, {
        bg: 'rgba(28, 17, 22, 0.72)',
        border: '#4f332c',
        highlight: '#634339',
        borderSize: 2,
        recessed: true,
        dropShadow: false,
      });
      // 柔和木托盘浅刻纹装饰
      const trayW = Math.round(es.w * 0.42);
      const trayX = Math.round(es.x + (es.w - trayW) * 0.5);
      const trayY = Math.round(es.y + es.h * 0.32);
      syncFillStyle(ctx, 'rgba(116, 78, 66, 0.28)');
      ctx.fillRect(trayX + 4, trayY, Math.max(8, trayW - 8), 2);
      ctx.fillRect(trayX, trayY + 2, trayW, isCard ? 3 : 4);
      ctx.fillRect(trayX + 6, trayY + (isCard ? 5 : 6), Math.max(6, trayW - 12), 2);

      const emptyLabel = isCard ? '待上架' : '可于菜系上架';
      drawCrispText(ctx, emptyLabel, es.x + es.w * 0.5, es.y + es.h * 0.68, {
        size: isCard ? 8.5 : Math.round(clamp(Math.min(es.h * 0.135, (es.w - 16) / 6.5), 10, 14)),
        color: '#8f7268',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  }

  for (let ri = 0; ri < refillBtns.length; ri++) {
    const btn = refillBtns[ri];
    const mat = MATERIAL_MAP[btn.targetId];
    if (!mat) continue;
    const qty = state.stock[mat.id] || 0;
    const cap = state.stockCap[mat.id] || mat.baseCap;
    const task = state.refills && state.refills[mat.id];
    const isRefilling = Boolean(task && task.refilling);
    const doneFlash = Boolean(task && task.doneFlashSec > 0);
    const sprSz = isCard ? 22 : Math.round(clamp(Math.min(btn.h * 0.5, btn.w * 0.34), 28, 62));
    const pressed = isBtnPressed(state, btn.id);
    const pShift = pressed ? 2 : 0;

    if (isRefilling) {
      const pct = clamp(task.refillProgress || 0, 0, 1);
      const boostAge = state.timeSec - (task.lastTapSec || -10);
      const boostKick = boostAge >= 0 && boostAge < 0.16 ? 1 - boostAge / 0.16 : 0;

      let animX = 0;
      let animY = 0;
      if (!modalOccluded) {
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
      }

      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: mat.progressBg,
        border: boostKick > 0.2 ? PALETTE.gold : mat.progressBorder,
        highlight: mat.progressHi,
        borderSize: 3,
        pressed,
      });

      const washW = Math.max(4, Math.round((btn.w - 8) * pct));
      syncFillStyle(
        ctx,
        mat.id === 'cilantro'
          ? 'rgba(76, 217, 123, 0.16)'
          : mat.id === 'sauce'
          ? 'rgba(255, 112, 67, 0.18)'
          : 'rgba(89, 198, 255, 0.18)'
      );
      ctx.fillRect(btn.x + 4, btn.y + 4 + pShift, washW, Math.max(2, btn.h - 8));

      const sprX = btn.x + (isCard ? 5 : 7) + animX;
      const sprY = btn.y + (btn.h - sprSz) * 0.34 + animY + pShift;
      drawSprite(ctx, mat.spriteKey, sprX, sprY, sprSz, sprSz, assets);

      const textX = btn.x + sprSz + (btn.w - sprSz) * 0.52;
      drawCrispText(ctx, mat.processingLabel, textX, btn.y + btn.h * 0.27 + pShift, {
        size: isCard ? 8.5 : Math.round(clamp(btn.h * 0.155, 11.5, 19)),
        color: mat.progressHi,
        stroke: PALETTE.outline,
        fontFamily,
      });
      drawCrispText(ctx, `${Math.round(pct * 100)}% 点加速`, textX, btn.y + btn.h * 0.55 + pShift, {
        size: isCard ? 7.5 : Math.round(clamp(btn.h * 0.125, 10, 15.5)),
        color: '#ffe88a',
        stroke: PALETTE.outline,
        fontFamily,
      });

      const barX = btn.x + 6;
      const barW = btn.w - 12;
      const barH = isCard ? 6 : Math.round(clamp(btn.h * 0.11, 9, 15));
      const barY = btn.y + btn.h - barH - (isCard ? 4 : 7) + pShift;
      syncFillStyle(ctx, PALETTE.outline);
      ctx.fillRect(barX, barY, barW, barH);
      syncFillStyle(ctx, '#181016');
      ctx.fillRect(barX + 1, barY + 1, barW - 2, barH - 2);
      const innerW = Math.max(2, barW - 2);
      const fillW = Math.max(3, Math.round(innerW * pct));
      syncFillStyle(ctx, mat.progressColor);
      ctx.fillRect(barX + 1, barY + 1, fillW, barH - 2);
      syncFillStyle(ctx, mat.progressHi);
      ctx.fillRect(barX + 1, barY + 1, fillW, Math.max(2, Math.round((barH - 2) * 0.36)));
      syncFillStyle(ctx, '#fffce0');
      ctx.fillRect(barX + 1 + Math.max(0, fillW - 3), barY + 1, Math.min(3, fillW), barH - 2);

      syncFillStyle(ctx, 'rgba(28, 16, 24, 0.45)');
      for (let t = 1; t < cap; t++) {
        const tx = barX + 1 + Math.round((innerW * t) / cap);
        ctx.fillRect(tx, barY + 1, 1, barH - 2);
      }
      continue;
    }

    const isEmpty = qty <= 0;
    const isLow = qty === 1;
    const isSoulReady = hasSoulSeasoningReadyForRender(state, mat.id);
    const isGuided = guideTarget && guideTarget.hitboxId === btn.id;
    const flash = state.btnFlashes[btn.id] > 0;
    const alarmPulse = !modalOccluded && (isEmpty || isSoulReady) ? 0.5 + 0.5 * Math.sin(state.timeSec * 10) : !modalOccluded && isLow ? 0.5 + 0.5 * Math.sin(state.timeSec * 5) : 0;
    const shake = !modalOccluded && (flash || (isEmpty && !isSoulReady && alarmPulse > 0.65)) ? Math.round(Math.sin(state.timeSec * 32) * 2) : 0;

    drawPixelPanel(ctx, btn.x + shake, btn.y, btn.w, btn.h, {
      bg: isSoulReady
        ? alarmPulse > 0.5 ? '#8f5212' : '#6b3b12'
        : doneFlash
        ? mat.progressBg
        : isEmpty
        ? alarmPulse > 0.5 ? '#6e1b26' : '#4a151e'
        : isLow
        ? '#4a2e16'
        : 'rgba(32, 30, 42, 0.94)',
      border: isSoulReady ? (alarmPulse > 0.4 ? '#fff6a8' : PALETTE.gold) : doneFlash ? PALETTE.gold : isEmpty ? '#ff4f5e' : isGuided ? PALETTE.gold : isLow ? PALETTE.amber : mat.accent,
      highlight: isSoulReady ? '#fffbe0' : doneFlash ? '#fff7b8' : isEmpty ? '#ff99a2' : mat.accent,
      borderSize: isSoulReady || doneFlash || isEmpty || isGuided ? 3 : 2,
      pressed,
    });

    drawSprite(
      ctx,
      mat.spriteKey,
      btn.x + shake + (isCard ? 5 : 7),
      btn.y + (btn.h - sprSz) * 0.38 + pShift,
      sprSz,
      sprSz,
      assets
    );

    const textX = btn.x + shake + sprSz + (btn.w - sprSz) * 0.52;
    const refTightShift = isGuided && btn.w < 155 ? (isCard ? 3 : 4) : 0;
    const soulCfg = SOUL_SEASONING_CONFIG.toppings[mat.id];
    const label = isSoulReady && soulCfg ? soulCfg.actionLabel : isEmpty ? '点补!' : `${mat.shortName} ${qty}/${cap}`;
    drawCrispText(ctx, label, textX, btn.y + btn.h * 0.35 + refTightShift + pShift, {
      size: isCard ? 9 : Math.round(clamp(btn.h * 0.165, 12, 20)),
      color: isSoulReady ? '#fffbe0' : doneFlash ? '#fff6b8' : isEmpty ? '#fff08a' : isLow ? PALETTE.amber : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const barX = btn.x + shake + 6;
    const barW = btn.w - 12;
    const barH = isCard ? 6 : Math.round(clamp(btn.h * 0.105, 8, 15));
    const barY = btn.y + btn.h - barH - (isCard ? 4 : 7) + pShift;
    const segGap = 2;
    const segW = Math.max(2, Math.floor((barW - segGap * (cap - 1)) / cap));
    for (let s = 0; s < cap; s++) {
      const sx = barX + s * (segW + segGap);
      syncFillStyle(ctx, s < qty ? (doneFlash ? mat.progressHi : isLow ? PALETTE.amber : mat.accent) : '#181016');
      ctx.fillRect(sx, barY, segW, barH);
    }
  }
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

  drawCrispText(ctx, '▼ 点下方「进入详情」扩店 · 招人 · 5菜系20道菜', r.x + r.w * 0.5, r.y + r.h * 0.5 + 0.5, {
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
    syncFillStyle(ctx, pulse > 0.4 ? '#fff6a8' : PALETTE.gold);
    ctx.fillRect(r.x + 2, r.y + 2, arm, thick);
    ctx.fillRect(r.x + 2, r.y + 2, thick, arm);
    ctx.fillRect(r.x + 2, r.y + r.h - 2 - thick, arm, thick);
    ctx.fillRect(r.x + 2, r.y + r.h - 2 - arm, thick, arm);
    ctx.fillRect(r.x + r.w - 2 - arm, r.y + r.h - 2 - thick, arm, thick);
    ctx.fillRect(r.x + r.w - 2 - thick, r.y + r.h - 2 - arm, thick, arm);

    const tagW = isCard ? 26 : Math.round(38 * scale);
    const tagH = isCard ? 12 : Math.round(17 * scale);
    const tx = Math.round(r.x + r.w - tagW - 3);
    const ty = Math.round(r.y + 3);
    drawPixelPanel(ctx, tx, ty, tagW, tagH, {
      bg: pulse > 0.45 ? '#ffd659' : '#f0a629',
      border: PALETTE.outline,
      highlight: '#fff9cc',
      borderSize: 1,
      compact: true,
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
    compact: true,
  });

  const ax = Math.round(cx);
  const ay = py + pillH;
  syncFillStyle(ctx, PALETTE.outline);
  ctx.fillRect(ax - 5, ay, 10, 3);
  ctx.fillRect(ax - 3, ay + 3, 6, 3);
  ctx.fillRect(ax - 1, ay + 6, 2, 2);
  syncFillStyle(ctx, '#f5b82e');
  ctx.fillRect(ax - 3, ay, 6, 3);
  ctx.fillRect(ax - 1, ay + 3, 2, 2);

  drawCrispText(ctx, guideTarget.label, cx, py + pillH * 0.5 + 0.5, {
    size: isCard ? 9.5 : Math.round(12.5 * scale),
    color: PALETTE.outline,
    fontFamily,
  });
}

// 粒子与漂浮金币/横幅战报字（零 ctx.save/restore 栈开销，使用帧状态守卫！）
function drawParticlesAndPopups(ctx, state, layout, assets, fontFamily, popupsOnly) {
  const { isCard, scale } = layout;

  if (!popupsOnly) {
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      const sz = Math.max(2, Math.round(pt.size * (isCard ? 0.72 : scale)));
      syncGlobalAlpha(ctx, alpha);
      if (pt.spriteKey) {
        drawSprite(ctx, pt.spriteKey, pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz, assets);
      } else {
        syncFillStyle(ctx, pt.color);
        ctx.fillRect(Math.round(pt.x - sz * 0.5), Math.round(pt.y - sz * 0.5), sz, sz);
      }
    }
    syncGlobalAlpha(ctx, 1);
  }

  // 两遍防重叠飘字排布（Pass 1 锚定 pill 胶囊/波次横幅，Pass 2 非 pill 飘字自动纵向避让 >= 4px，绝不相交叠字！）
  const placedRects = [];
  const topSafeY = layout.hudRect ? layout.hudRect.y + layout.hudRect.h + 4 : layout.box.top + 8;
  const botSafeY = (layout.counterY || layout.box.bottom) - 6;

  function findOverlapRect(rx, ry, rw, rh) {
    for (let k = 0; k < placedRects.length; k++) {
      const o = placedRects[k];
      if (rx < o.x + o.w + 6 && rx + rw + 6 > o.x && ry < o.y + o.h + 4 && ry + rh + 4 > o.y) {
        return o;
      }
    }
    return null;
  }

  // Pass 1: 优先放置所有 pill 胶囊（波次横幅 / 系统横幅）
  for (let i = 0; i < state.popups.length; i++) {
    const pop = state.popups[i];
    if (!pop.pill) continue;
    const alpha = clamp(pop.life / Math.min(0.45, pop.maxLife), 0, 1);
    const fontSize = Math.round((pop.big ? (isCard ? 13 : 17) : (isCard ? 10 : 13.5)) * (isCard ? 1 : scale));
    let units = 0;
    const str = String(pop.text);
    for (let c = 0; c < str.length; c++) {
      units += str.charCodeAt(c) > 127 ? 1.04 : 0.62;
    }
    const maxPillW = layout.sw - 12;
    const pillW = Math.min(maxPillW, Math.max(isCard ? 54 : 84, Math.round(units * fontSize + (isCard ? 12 : 20))));
    const pillH = Math.round(fontSize + (isCard ? 8 : 12));
    const px = clamp(Math.round(pop.x - pillW * 0.5), layout.box.left + 4, layout.box.right - pillW - 4);
    let py = Math.round(pop.y - pillH * 0.5);
    for (let tries = 0; tries < 5; tries++) {
      const hit = findOverlapRect(px, py, pillW, pillH);
      if (!hit) break;
      const upY = hit.y - pillH - 4;
      py = upY >= topSafeY ? upY : hit.y + hit.h + 4;
    }
    placedRects.push({ x: px, y: py, w: pillW, h: pillH });
    syncGlobalAlpha(ctx, alpha);
    drawPixelPanel(ctx, px, py, pillW, pillH, {
      bg: 'rgba(22, 13, 24, 0.94)',
      border: pop.color || PALETTE.gold,
      borderSize: 2,
      compact: true,
      dropShadow: false,
    });
    const fitFs = Math.min(fontSize, Math.max(9, Math.floor((pillW - 12) / Math.max(4, units))));
    drawCrispText(ctx, pop.text, px + pillW * 0.5, py + pillH * 0.5 + 0.5, {
      size: fitFs,
      color: pop.color || PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // Pass 2: 放置非 pill 漂浮战报字，遇任何横幅或同屏飘字自动推离 >= 4px 纵向安全距！
  for (let i = 0; i < state.popups.length; i++) {
    const pop = state.popups[i];
    if (pop.pill) continue;
    const alpha = clamp(pop.life / Math.min(0.45, pop.maxLife), 0, 1);
    const fontSize = Math.round((pop.big ? (isCard ? 13 : 17) : (isCard ? 10 : 13.5)) * (isCard ? 1 : scale));
    let units = 0;
    const str = String(pop.text);
    for (let c = 0; c < str.length; c++) {
      units += str.charCodeAt(c) > 127 ? 1.02 : 0.6;
    }
    const halfTextW = Math.ceil(units * fontSize * 0.5) + 4;
    const boxW = halfTextW * 2;
    const boxH = Math.max(14, Math.round(fontSize * 1.18));
    const clampedX = clamp(
      Math.round(pop.x),
      layout.box.left + Math.min(halfTextW, Math.floor(layout.sw * 0.48)),
      layout.box.right - Math.min(halfTextW, Math.floor(layout.sw * 0.48))
    );
    let drawY = Math.round(pop.y);
    for (let tries = 0; tries < 6; tries++) {
      const ry = Math.round(drawY - boxH * 0.5);
      const hit = findOverlapRect(clampedX - halfTextW, ry, boxW, boxH);
      if (!hit) break;
      const upCenter = Math.round(hit.y - 4 - boxH * 0.5);
      const downCenter = Math.round(hit.y + hit.h + 4 + boxH * 0.5);
      if (upCenter - boxH * 0.5 >= topSafeY) {
        drawY = upCenter;
      } else if (downCenter + boxH * 0.5 <= botSafeY) {
        drawY = downCenter;
      } else {
        drawY = upCenter;
        break;
      }
    }
    placedRects.push({
      x: clampedX - halfTextW,
      y: Math.round(drawY - boxH * 0.5),
      w: boxW,
      h: boxH,
    });
    syncGlobalAlpha(ctx, alpha);
    drawCrispText(ctx, pop.text, clampedX, drawY, {
      size: fontSize,
      color: pop.color || PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }
  syncGlobalAlpha(ctx, 1);
}

// ==================== Full 模式专属：独立暂停 / 独立设置 / 独立公告 / 每日账本 / 8 标签经营中心 / 手账 / 晒图 / 荣誉榜 ====================

function drawPauseModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, scale } = layout;
  const cx = modalRect.x + modalRect.w * 0.5;
  const dayCfg = getDayConfig(state.day);
  const dist = DISTRICT_MAP[state.currentDistrict] || DISTRICTS[0];
  const ev = state.nightEvent || getNightEventForDay(state.day);
  const badge = getGrowthBadgeInfo(state);

  const iconSz = Math.round(clamp(28 * scale, 22, 34));
  const titleY = modalRect.y + Math.round(clamp(30 * scale, 24, 38));
  drawSprite(ctx, 'fx_pause', cx - Math.round(76 * scale) - iconSz * 0.5, titleY - iconSz * 0.5, iconSz, iconSz, assets);
  drawCrispText(ctx, '营业已暂停', cx + 10, titleY + 1, {
    size: Math.round(clamp(20 * scale, 16, 22)),
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 当前分店 / 天数 / 今日营收状态卡（纯对局信息，绝不混入设置或更新公告！）
  const infoY = titleY + Math.round(clamp(22 * scale, 18, 26));
  const infoH = Math.round(clamp(44 * scale, 38, 56));
  drawPixelPanel(ctx, modalRect.x + 18, infoY, modalRect.w - 36, infoH, {
    bg: '#1e121b',
    border: '#664552',
    borderSize: 2,
    dropShadow: false,
  });
  drawCrispText(ctx, `${dist.name} · ${dayCfg.name} · ${ev.name}`, cx, infoY + infoH * 0.34, {
    size: Math.round(clamp(12 * scale, 10, 13.5)),
    color: dist.accent || ev.accent,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `本日营收 ¥${state.dayCoins} · 已服务 ${state.dayServed}位 · 最高连击×${state.dayMaxCombo}`, cx, infoY + infoH * 0.72, {
    size: Math.round(clamp(11 * scale, 9.5, 12.5)),
    color: PALETTE.cream,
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
    } else if (btn.id === 'pause_restart_day') {
      bg = '#523022';
      border = PALETTE.amber;
      highlight = '#ffd38a';
      textColor = '#ffe4b8';
    } else if (btn.id === 'pause_open_shop') {
      bg = '#b86114';
      border = PALETTE.gold;
      highlight = '#ffe899';
      textColor = '#fffbe0';
    }

    const pressed = isBtnPressed(state, btn.id);
    const pShift = pressed ? 2 : 0;
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg,
      border,
      highlight,
      borderSize: 2,
      pressed,
    });
    drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
      size: Math.round(clamp(btn.h * 0.36, 12.5, 17)),
      color: textColor,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (btn.id === 'pause_open_shop' && badge.show && badge.tag) {
      drawRedPulseBadge(ctx, badge.tag, btn.x + btn.w - 4, btn.y + 2 + pShift, scale, state.timeSec, fontFamily);
    }
  });
}

// 独立【设置】弹窗（声音 / 帧率 / 猛火颠勺模式 / 工作台调整 / 云端+本地双槽存档态）
function drawSettingsModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, modalMeta, scale } = layout;
  const isLowPower = Boolean(state.lowPowerMode || (state.settings && state.settings.lowPowerMode));
  const isWokOn = state.manualWokFlip !== false;

  const hy = modalRect.y + modalMeta.headerH * 0.5 + 2;
  const icSz = Math.min(modalMeta.headerH - 8, Math.round(28 * scale));
  drawSprite(ctx, 'fx_settings', modalRect.x + 14, hy - icSz * 0.5, icSz, icSz, assets);
  drawCrispText(ctx, '游戏设置', modalRect.x + 14 + icSz + 8, hy, {
    size: Math.round(clamp(18 * scale, 14.5, 20)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `v${APP_VERSION}`, modalRect.x + modalRect.w - 14, hy, {
    size: Math.round(clamp(12 * scale, 10, 13.5)),
    align: 'right',
    color: PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });

  if (modalMeta && Array.isArray(modalMeta.sections)) {
    modalMeta.sections.forEach((sec) => {
      drawCrispText(ctx, sec.title, modalMeta.contentX + 2, sec.labelY, {
        size: Math.round(clamp(12 * scale, 10, 13.5)),
        align: 'left',
        color: PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
    });
  }

  modalBtns.forEach((btn) => {
    let selected = false;
    if (btn.kind === 'set_muted') selected = Boolean(state.muted) === Boolean(btn.targetId);
    else if (btn.kind === 'set_low_power') selected = isLowPower === Boolean(btn.targetId);
    else if (btn.kind === 'set_manual_wok_flip') selected = isWokOn === Boolean(btn.targetId);

    const isClose = btn.kind === 'close_settings';
    const isLayout = btn.kind === 'open_layout';
    const pressed = isBtnPressed(state, btn.id);
    const pShift = pressed ? 2 : 0;
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isClose ? '#267044' : isLayout ? '#254a6e' : selected ? '#b86214' : '#32202b',
      border: isClose ? PALETTE.mint : isLayout ? PALETTE.cyan : selected ? PALETTE.gold : '#634654',
      highlight: isClose ? '#9ef5c0' : isLayout ? '#b8eeff' : selected ? '#ffe899' : null,
      borderSize: selected || isClose || isLayout ? 2 : 1,
      dropShadow: isClose || selected || isLayout,
      pressed,
    });
    const maxFs = Math.floor((btn.w - 10) / Math.max(4, btn.label.length * 0.84));
    drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
      size: Math.min(Math.round(clamp(btn.h * 0.38, 10.5, 14.5)), Math.max(9.5, maxFs)),
      color: isClose ? '#f2fff7' : isLayout ? '#eefbff' : selected ? '#fffbe0' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  });

  if (modalMeta && modalMeta.statusRect) {
    const sr = modalMeta.statusRect;
    drawPixelPanel(ctx, sr.x, sr.y, sr.w, sr.h, {
      bg: '#1c2b26',
      border: '#4e8a6b',
      borderSize: 1,
      dropShadow: false,
    });
    drawCrispText(ctx, '自动保存进度，换设备也不怕丢', sr.x + sr.w * 0.5, sr.y + sr.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(sr.h * 0.34, 9.5, 12.5)), Math.max(8.5, Math.floor((sr.w - 12) / 16))),
      color: '#a6ffc4',
      stroke: PALETTE.outline,
      fontFamily,
    });
  }
}

// 工作台调整半透实景预览面板
function drawLayoutEditorModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, modalMeta, scale, layoutSettings } = layout;
  const isLowPower = Boolean(state.lowPowerMode || (state.settings && state.settings.lowPowerMode));

  const hy = modalRect.y + modalMeta.headerH * 0.5 + 2;
  drawCrispText(ctx, '工作台调整', modalRect.x + 14, hy, {
    size: Math.round(clamp(17 * scale, 13.5, 19)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, '下方面板实时预览生效', modalRect.x + modalRect.w - 14, hy, {
    size: Math.round(clamp(11.5 * scale, 9.5, 13)),
    align: 'right',
    color: PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });

  if (modalMeta && Array.isArray(modalMeta.sections)) {
    modalMeta.sections.forEach((sec) => {
      drawCrispText(ctx, sec.title, modalMeta.contentX + 2, sec.labelY, {
        size: Math.round(clamp(11.5 * scale, 9.5, 13)),
        align: 'left',
        color: PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
    });
  }

  modalBtns.forEach((btn) => {
    let selected = false;
    if (btn.kind === 'set_layout_density') selected = layoutSettings.deckDensity === btn.targetId;
    else if (btn.kind === 'set_layout_order') selected = layoutSettings.sectionOrder === btn.targetId;
    else if (btn.kind === 'set_layout_trash') selected = layoutSettings.trashSide === btn.targetId;
    else if (btn.kind === 'set_low_power') selected = isLowPower === Boolean(btn.targetId);

    const isClose = btn.kind === 'close_layout';
    const isReset = btn.kind === 'reset_layout';
    const pressed = isBtnPressed(state, btn.id);
    const pShift = pressed ? 2 : 0;

    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isClose ? '#267044' : isReset ? '#4f2c34' : selected ? '#b86214' : '#32202b',
      border: isClose ? PALETTE.mint : isReset ? '#b87a84' : selected ? PALETTE.gold : '#634654',
      highlight: isClose ? '#9ef5c0' : selected ? '#ffe899' : null,
      borderSize: selected || isClose ? 2 : 1,
      dropShadow: isClose,
      pressed,
    });
    const maxFs = Math.floor((btn.w - 8) / Math.max(3, btn.label.length * 0.94));
    drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
      size: Math.min(Math.round(clamp(btn.h * 0.4, 10, 14)), Math.max(9, maxFs)),
      color: isClose ? '#f2fff7' : selected ? '#fffbe0' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    if (btn.optTag) {
      drawRedPulseBadge(ctx, btn.optTag, btn.x + btn.w - 2, btn.y, scale * 0.82, state.timeSec, fontFamily);
    }
  });
}

// 更新公告面板（支持 v2.7 / v2.6 / v2.5 标签切换，纯点按零滚动）
function drawUpdateNoticeModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, modalMeta, scale } = layout;
  const activeIdx = clamp(state.noticeTabIndex || 0, 0, UPDATE_NOTES.length - 1);
  const note = UPDATE_NOTES[activeIdx] || UPDATE_NOTES[0];

  const hy = modalRect.y + modalMeta.headerH * 0.5 + 2;
  const nIcon = Math.min(modalMeta.headerH - 8, Math.round(28 * scale));
  drawSprite(ctx, 'fx_notice', modalRect.x + 14, hy - nIcon * 0.5, nIcon, nIcon, assets);
  drawCrispText(ctx, '更新公告', modalRect.x + 14 + nIcon + 8, hy, {
    size: Math.round(clamp(18 * scale, 14.5, 20)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `v${APP_VERSION}`, modalRect.x + modalRect.w - 14, hy, {
    size: Math.round(clamp(12 * scale, 10, 14)),
    align: 'right',
    color: PALETTE.mint,
    stroke: PALETTE.outline,
    fontFamily,
  });

  modalBtns.forEach((btn) => {
    const pressed = isBtnPressed(state, btn.id);
    const pShift = pressed ? 2 : 0;
    if (btn.kind === 'notice_tab') {
      const active = btn.targetId === activeIdx;
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: active ? '#8f4718' : '#35222d',
        border: active ? PALETTE.gold : '#664552',
        highlight: active ? '#ffe28a' : null,
        borderSize: 2,
        dropShadow: false,
        pressed,
        rivets: false,
      });
      let u = 0;
      for (let c = 0; c < btn.label.length; c++) u += btn.label.charCodeAt(c) > 127 ? 1.0 : 0.58;
      const fitTabFs = Math.min(Math.round(clamp(btn.h * 0.36, 9, 13)), Math.max(8, Math.floor((btn.w - 6) / Math.max(2.6, u))));
      drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
        size: fitTabFs,
        color: active ? '#fff8cc' : PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else if (btn.kind === 'confirm_notice') {
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: '#267044',
        border: PALETTE.mint,
        highlight: '#9ef5c0',
        borderSize: 2,
        pressed,
      });
      drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
        size: Math.round(clamp(btn.h * 0.36, 13, 16.5)),
        color: '#f2fff7',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  });

  const br = modalMeta.bodyRect;
  if (br) {
    drawPixelPanel(ctx, br.x, br.y, br.w, br.h, {
      bg: '#1e121b',
      border: '#5e3f4f',
      borderSize: 2,
      dropShadow: false,
    });

    const titleFs = Math.round(clamp(br.h * 0.082, 13, 18));
    const titleY = br.y + Math.round(clamp(br.h * 0.11, 18, 28));
    drawCrispText(ctx, note.title, br.x + br.w * 0.5, titleY, {
      size: Math.min(titleFs, Math.max(10.5, Math.floor((br.w - 18) / Math.max(8, note.title.length * 0.85)))),
      color: PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const itemsTop = titleY + Math.round(clamp(br.h * 0.095, 16, 26));
    const itemsAvailH = Math.max(96, br.y + br.h - itemsTop - 10);
    const items = note.items || [];
    const itemFs = Math.round(clamp(br.h * 0.066, 11, 15.5));
    const lineH = Math.round(itemFs * 1.44);
    const maxUnits = Math.max(12, Math.floor((br.w - 34) / itemFs));

    let curY = itemsTop;
    for (let i = 0; i < items.length; i++) {
      const wrapped = wrapCrispLines(items[i], maxUnits);
      if (curY + lineH > br.y + br.h - 4) break;
      // 暖金像素圆点
      syncFillStyle(ctx, PALETTE.gold);
      ctx.fillRect(br.x + 12, Math.round(curY + lineH * 0.5 - 3), 5, 5);
      for (let li = 0; li < wrapped.length; li++) {
        if (curY + lineH > br.y + br.h - 4) break;
        drawCrispText(ctx, wrapped[li], br.x + 23, Math.round(curY + lineH * 0.5), {
          size: itemFs,
          align: 'left',
          color: li === 0 ? PALETTE.cream : PALETTE.textMuted,
          stroke: PALETTE.outline,
          fontFamily,
        });
        curY += lineH;
      }
      curY += Math.max(5, Math.floor((itemsAvailH - items.length * lineH * 1.35) / Math.max(1, items.length * 1.6)));
    }
  }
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
    syncGlobalAlpha(ctx, i < stars ? 1 : 0.24);
    drawSprite(ctx, 'fx_star', sx, starY, starSz, starSz, assets);
  }
  syncGlobalAlpha(ctx, 1);

  const rows = [
    ['营业毛利', `¥${state.dayBaseRevenue}`, PALETTE.cream],
    ['小费收入', `+¥${Math.max(0, state.dayTips - (state.dayGoalBonus || 0))}`, PALETTE.cyan],
    ['每日支线', state.dayGoalBonus > 0 ? `+¥${state.dayGoalBonus} 达标` : '未达成', state.dayGoalBonus > 0 ? PALETTE.mint : PALETTE.textMuted],
    ['员工日薪', state.dayWagePaid > 0 ? `-¥${state.dayWagePaid}` : '¥0', state.dayWagePaid > 0 ? PALETTE.coral : PALETTE.textMuted],
    ['今日净赚', `¥${state.dayNetProfit} (目标 ¥${dayCfg.targetCoins})`, state.dayCoins >= dayCfg.targetCoins ? PALETTE.mint : PALETTE.amber],
    ['老店分红', (state.lastDayBranchDividend || 0) > 0 ? `+¥${state.lastDayBranchDividend} 待收租` : '派驻老店可收租', (state.lastDayBranchDividend || 0) > 0 ? PALETTE.gold : PALETTE.textMuted],
    ['服务 / 完美 / 连击', `${state.dayServed}位 · ${state.dayPerfectDrinks}杯 · ×${state.dayMaxCombo}`, PALETTE.cream],
    ['店铺可用金币', `¥${state.coins}${stars >= 3 ? ' · +1残页' : ''}`, PALETTE.gold],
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
    const isShop = btn.id === 'modal_open_shop';
    const isQuick = btn.id === 'summary_open_sourcing' || btn.id === 'summary_open_photo' || btn.id === 'summary_open_leaderboard';
    const pressed = isBtnPressed(state, btn.id);
    const pShift = pressed ? 2 : 0;
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isStep ? '#4a3142' : isPrimary ? '#267044' : isQuick ? '#382442' : '#b86114',
      border: isStep ? PALETTE.amber : isPrimary ? PALETTE.mint : isQuick ? PALETTE.cyan : PALETTE.gold,
      highlight: isPrimary ? '#9ef5c0' : isShop ? '#ffe899' : isQuick ? '#b8eeff' : null,
      borderSize: 2,
      dropShadow: !isStep && !isQuick,
      pressed,
    });
    if (isQuick) {
      const qIc = Math.min(18, Math.round(btn.h * 0.54));
      const qSprite = btn.id === 'summary_open_sourcing' ? 'crate_gold' : btn.id === 'summary_open_photo' ? 'fx_camera' : 'fx_rank';
      drawSprite(ctx, qSprite, btn.x + 6, btn.y + (btn.h - qIc) * 0.5 + pShift, qIc, qIc, assets);
      drawCrispText(ctx, btn.label, btn.x + qIc + 4 + (btn.w - qIc - 8) * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
        size: Math.round(clamp(btn.h * 0.36, 9.5, 13)),
        color: '#eefbff',
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else {
      const maxFs = Math.floor((btn.w - 10) / Math.max(4, btn.label.length * 0.92));
      drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
        size: Math.min(Math.round((isStep ? 11 : 14.5) * scale), Math.max(10, maxFs)),
        color: isShop ? '#fffbe0' : PALETTE.textLight,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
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
  const hired = state.hiredStaff || [];
  let assignedCount = 0;
  let dailyWage = 0;
  for (let i = 0; i < hired.length; i++) {
    if (hired[i].assigned) {
      assignedCount += 1;
      const def = STAFF_MAP[hired[i].id];
      if (def) dailyWage += def.dailyWage || 0;
    }
  }
  const isSlotFull = assignedCount >= tierCfg.staffSlots;

  // 1. 顶部：发广告招人 + 醒目在岗上限提示「在岗 X/Y · 扩店增岗位」
  drawCrispText(ctx, '发广告招人', modalMeta.contentX + 4, sm.adTitleY, {
    size: Math.round(clamp(12 * scale, 10, 13)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const slotHint = `在岗 ${assignedCount}/${tierCfg.staffSlots} · 扩店增岗位 · 日薪¥${dailyWage}`;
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

  const unlockedList = state.unlockedDishes || DEFAULT_UNLOCKED_DISHES;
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

  // 2. 5 个菜系小筛选条（烧烤 / 主食 / 粉面 / 海鲜 / 料理）
  CUISINES.forEach((c) => {
    const btn = modalBtns.find((b) => b.id === `filter_${c.id}`);
    if (!btn) return;
    const isSel = dm.selectedCuisine === c.id;
    const isHot = Boolean(ev && (ev.cuisineBonus === c.id || ev.secondaryCuisineBonus === c.id));
    let totalInCuisine = 0;
    let unlockedInCuisine = 0;
    for (let di = 0; di < DISHES.length; di++) {
      if (DISHES[di].cuisine === c.id) {
        totalInCuisine += 1;
        if (arrHas(unlockedList, DISHES[di].id)) unlockedInCuisine += 1;
      }
    }
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isSel ? c.bg : '#2d1c26',
      border: isSel ? c.accent : isHot ? PALETTE.gold : '#5c404d',
      highlight: isSel ? '#ffe8b8' : null,
      borderSize: isSel ? 2 : 1,
      dropShadow: false,
    });
    const tabTxt = `${c.name}${unlockedInCuisine}/${totalInCuisine}`;
    const maxTabFs = Math.floor((btn.w - 4) / Math.max(3.5, tabTxt.length * 0.78));
    drawCrispText(ctx, tabTxt, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(btn.h * 0.35, 9, 12)), Math.max(8, maxTabFs)),
      color: isSel ? '#fff9d6' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    if (isHot) {
      drawRedPulseBadge(ctx, '热', btn.x + btn.w - 2, btn.y, scale * 0.82, state.timeSec, fontFamily);
    }
  });

  // 3. 当前菜系 3~5 道菜宽敞大卡（支持 4 道隐藏私房菜、双招牌菜、Lv.5 突破传说金星 ★1→★3！）
  dm.rows.forEach(({ dish, rect: rr, isUnlocked, isListed, isSig }) => {
    const lv = (state.dishLevels && state.dishLevels[dish.id]) || 1;
    const goldStar = (state.goldStars && state.goldStars[dish.id]) || 0;
    const isLv5 = isUnlocked && lv >= MAX_DISH_LEVEL;
    const isStarMax = isLv5 && goldStar >= MAX_GOLD_STARS;
    const nextStarCfg = isLv5 && !isStarMax ? GOLD_STAR_COSTS[goldStar] : null;
    const cost = !isUnlocked ? dish.unlockCost : isLv5 ? (nextStarCfg ? nextStarCfg.coins : 0) : dish.upgradeCosts[lv - 1];
    const canAct = !isUnlocked
      ? !dish.isHiddenPrivate && state.coins >= cost
      : isLv5
      ? Boolean(nextStarCfg && state.coins >= nextStarCfg.coins && (state.chefPages || 0) >= nextStarCfg.pages)
      : state.coins >= cost;
    const baseEff = getDishEffectivePrice(dish.id, lv, goldStar);
    const effPrice = isSig ? Math.round(baseEff * SIGNATURE_DISH_PRICE_MULT) : baseEff;

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: goldStar > 0 ? '#422c16' : isSig ? '#3d2c1a' : isListed ? '#2b332c' : isUnlocked ? '#332029' : '#251923',
      border: goldStar > 0 ? '#fff2a6' : isSig ? PALETTE.gold : isListed ? PALETTE.mint : canAct ? PALETTE.gold : '#593c48',
      highlight: goldStar > 0 || isSig ? '#ffe899' : null,
      borderSize: 2,
      dropShadow: false,
    });

    const sprSz = Math.min(Math.round(rr.h * 0.68), Math.round(50 * scale));
    const sprX = rr.x + 7;
    const sprY = rr.y + Math.round((rr.h - sprSz) * 0.5);
    if (!isUnlocked) syncGlobalAlpha(ctx, 0.65);
    drawSprite(ctx, dish.spriteKey, sprX, sprY, sprSz, sprSz, assets);
    if (!isUnlocked) syncGlobalAlpha(ctx, 1);
    if (!isUnlocked) {
      const lkSz = Math.round(sprSz * 0.45);
      drawSprite(ctx, 'fx_lock', sprX + sprSz - lkSz, sprY + sprSz - lkSz, lkSz, lkSz, assets);
    } else if (goldStar > 0) {
      const gsSz = Math.round(sprSz * 0.42);
      drawSprite(ctx, 'fx_trophy_gold', sprX + sprSz - gsSz, sprY, gsSz, gsSz, assets);
    }

    const tx = sprX + sprSz + 8;
    const rightRefBtn = modalBtns.find((b) => b.id === (isUnlocked ? `upgrade_${dish.id}` : `unlock_${dish.id}`));
    const availInfoW = Math.max(70, (rightRefBtn ? rightRefBtn.x : rr.x + rr.w - 110) - tx - 6);

    const stText = isSig ? '招牌' : isListed ? '在售' : isUnlocked ? '未售' : dish.isHiddenPrivate ? '私房' : '未解锁';
    const stW = Math.round(clamp(stText.length * 10 + 10, 28, 44));
    const stH = Math.round(clamp(rr.h * 0.24, 13, 19));
    const stY = rr.y + Math.round(rr.h * 0.24 - stH * 0.5);
    drawPixelPanel(ctx, tx, stY, stW, stH, {
      bg: isSig ? '#b86214' : isListed ? '#195436' : isUnlocked ? '#3d3038' : dish.isHiddenPrivate ? '#592859' : '#4a212a',
      border: isSig ? '#fff2a6' : isListed ? '#5ee39a' : isUnlocked ? '#8a7280' : dish.isHiddenPrivate ? PALETTE.purple : '#a84e5e',
      borderSize: 1,
      dropShadow: false,
    });
    drawCrispText(ctx, stText, tx + stW * 0.5, stY + stH * 0.5 + 0.5, {
      size: Math.round(clamp(stH * 0.58, 8, 10.5)),
      color: isSig ? '#fffbe0' : isListed ? '#a6ffc4' : dish.isHiddenPrivate ? '#f0d6ff' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const nameX = tx + stW + 5;
    const nameStr = goldStar > 0 ? `${dish.name}${'★'.repeat(goldStar)}` : dish.name;
    drawCrispText(ctx, nameStr, nameX, rr.y + Math.round(rr.h * 0.24), {
      size: Math.min(Math.round(clamp(rr.h * 0.18, 10, 14)), Math.max(8.5, Math.floor((availInfoW - stW - 4) / Math.max(4, nameStr.length * 0.92)))),
      align: 'left',
      color: goldStar > 0 || isSig ? '#fff6b8' : isUnlocked ? PALETTE.textLight : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const priceLine = !isUnlocked
      ? dish.isHiddenPrivate
        ? `${dish.unlockHint} · ¥${dish.price}`
        : `售价¥${dish.price} · 需先解锁`
      : goldStar > 0
      ? `金星★${goldStar} · 售价¥${effPrice}${isSig ? '(+20%)' : ''}`
      : isSig
      ? `Lv.${lv} · 售价¥${effPrice}(+20%)`
      : `Lv.${lv}/${MAX_DISH_LEVEL} · 售价¥${effPrice}`;
    drawCrispText(ctx, priceLine, tx, rr.y + Math.round(rr.h * 0.54), {
      size: Math.min(Math.round(clamp(rr.h * 0.15, 8.5, 12)), Math.max(8, Math.floor(availInfoW / Math.max(8, priceLine.length * 0.66)))),
      align: 'left',
      color: goldStar > 0 || isSig ? '#ffe885' : PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const miniSz = Math.min(16, Math.round(rr.h * 0.22));
    const matY = rr.y + Math.round(rr.h * 0.81 - miniSz * 0.5);
    dish.ingredients.forEach((mId, mIdx) => {
      drawSprite(ctx, `mat_${mId}`, tx + mIdx * (miniSz + 3), matY, miniSz, miniSz, assets);
    });
    const cookSec = (dish.cookMs / 1000).toFixed(1);
    const potNote = dish.multiServings > 1 ? ` · 一锅×${dish.multiServings}` : '';
    drawCrispText(ctx, `${cookSec}s${potNote}`, tx + dish.ingredients.length * (miniSz + 3) + 5, matY + miniSz * 0.5, {
      size: Math.round(clamp(rr.h * 0.135, 8, 10.5)),
      align: 'left',
      color: dish.multiServings > 1 ? PALETTE.amber : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (!isUnlocked) {
      const unlockBtn = modalBtns.find((b) => b.id === `unlock_${dish.id}`);
      if (unlockBtn) {
        drawPixelPanel(ctx, unlockBtn.x, unlockBtn.y, unlockBtn.w, unlockBtn.h, {
          bg: dish.isHiddenPrivate ? '#3d2445' : canAct ? '#b86218' : '#4a242b',
          border: dish.isHiddenPrivate ? PALETTE.purple : canAct ? PALETTE.gold : '#8c444d',
          borderSize: 2,
          dropShadow: false,
        });
        const uLabel = dish.isHiddenPrivate ? `${dish.requiredFiveHeartCount}人满5心` : `解锁 ¥${cost}`;
        drawCrispText(ctx, uLabel, unlockBtn.x + unlockBtn.w * 0.5, unlockBtn.y + unlockBtn.h * 0.5 + 0.5, {
          size: Math.min(Math.round(clamp(unlockBtn.h * 0.36, 9, 12.5)), Math.max(8, Math.floor((unlockBtn.w - 6) / Math.max(4, uLabel.length * 0.72)))),
          color: dish.isHiddenPrivate ? '#e8ccff' : canAct ? '#fff9cc' : '#ff99a2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    } else {
      const sigBtn = modalBtns.find((b) => b.id === `sig_${dish.id}`);
      const menuBtn = modalBtns.find((b) => b.id === `menu_${dish.id}`);
      const upgBtn = modalBtns.find((b) => b.id === `upgrade_${dish.id}`);
      if (sigBtn) {
        drawPixelPanel(ctx, sigBtn.x, sigBtn.y, sigBtn.w, sigBtn.h, {
          bg: isSig ? '#c46c12' : '#4a3222',
          border: isSig ? '#fff2a6' : PALETTE.gold,
          highlight: isSig ? '#fff7c2' : null,
          borderSize: isSig ? 2 : 1,
          dropShadow: false,
        });
        drawCrispText(ctx, isSig ? '招牌中' : '设招牌', sigBtn.x + sigBtn.w * 0.5, sigBtn.y + sigBtn.h * 0.5 + 0.5, {
          size: Math.min(Math.round(clamp(sigBtn.h * 0.42, 8, 11)), Math.max(8, Math.floor((sigBtn.w - 4) / 3.1))),
          color: isSig ? '#fffbe0' : '#ffe0a3',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
      if (menuBtn) {
        drawPixelPanel(ctx, menuBtn.x, menuBtn.y, menuBtn.w, menuBtn.h, {
          bg: isListed ? '#52342c' : '#226e44',
          border: isListed ? '#d49a6a' : PALETTE.mint,
          borderSize: 1,
          dropShadow: false,
        });
        drawCrispText(ctx, isListed ? '下架' : '上架', menuBtn.x + menuBtn.w * 0.5, menuBtn.y + menuBtn.h * 0.5 + 0.5, {
          size: Math.round(clamp(menuBtn.h * 0.42, 8, 11.5)),
          color: isListed ? '#ffe0c2' : '#e8fff2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
      if (upgBtn) {
        drawPixelPanel(ctx, upgBtn.x, upgBtn.y, upgBtn.w, upgBtn.h, {
          bg: isStarMax ? '#4a3818' : isLv5 ? (canAct ? '#b86c12' : '#4a2b20') : canAct ? '#2c7040' : '#4a242b',
          border: isStarMax ? PALETTE.gold : isLv5 ? (canAct ? '#fff2a6' : '#8f5b38') : canAct ? PALETTE.mint : '#8c444d',
          borderSize: 2,
          dropShadow: false,
        });
        const actText = isStarMax
          ? '传说★3满'
          : nextStarCfg
          ? `突破★${nextStarCfg.star} ¥${nextStarCfg.coins}/${nextStarCfg.pages}页`
          : `强化¥${cost}`;
        drawCrispText(ctx, actText, upgBtn.x + upgBtn.w * 0.5, upgBtn.y + upgBtn.h * 0.5 + 0.5, {
          size: Math.min(Math.round(clamp(upgBtn.h * 0.42, 8, 11.5)), Math.max(8, Math.floor((upgBtn.w - 6) / Math.max(4, actText.length * 0.64)))),
          color: isStarMax ? PALETTE.gold : canAct ? '#fff9cc' : '#ff99a2',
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

  const seenList = state.seenCustomers || [];
  const claimedDexList = state.claimedDexMilestones || [];
  const claimedAchList = state.claimedAchievements || [];

  // 1. 食客图鉴标题 + 3 档里程碑领奖按钮（10/20/30 人一键领奖）
  drawCrispText(ctx, `食客图鉴 ${seenList.length}/${CUSTOMERS.length}`, modalMeta.contentX + 2, dm.dexTitleY, {
    size: Math.round(clamp(12 * scale, 10, 13.5)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });

  DEX_MILESTONES.forEach((m) => {
    const btn = modalBtns.find((b) => b.id === `claim_${m.id}`);
    if (!btn) return;
    const isClaimed = arrHas(claimedDexList, m.id);
    const isReady = seenList.length >= m.count && !isClaimed;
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
    const seen = arrHas(seenList, cust.id);

    syncFillStyle(ctx, seen ? (cust.isVip ? '#4a2a1e' : '#33212c') : '#1a1017');
    ctx.fillRect(cx, cy, cellW, cellH);
    syncFillStyle(ctx, seen ? (cust.isVip ? PALETTE.gold : '#6b4d5a') : '#382532');
    ctx.fillRect(cx, cy, cellW, 1);
    ctx.fillRect(cx, cy + cellH - 1, cellW, 1);

    if (seen) {
      const sprSz = Math.min(cellW - 4, cellH - 2);
      drawSprite(ctx, cust.id, cx + (cellW - sprSz) * 0.5, cy + (cellH - sprSz) * 0.5, sprSz, sprSz, assets);
      const bondLv = getBondLevel((state.customerBonds && state.customerBonds[cust.id]) || 0);
      if (bondLv > 0) {
        drawCrispText(ctx, `♥${bondLv}`, cx + cellW - 2, cy + cellH - 6, {
          size: Math.max(7.5, Math.min(10, Math.round(cellH * 0.28))),
          align: 'right',
          color: bondLv >= 5 ? PALETTE.gold : bondLv >= 3 ? '#ff96b8' : PALETTE.cream,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    } else {
      drawCrispText(ctx, '?', cx + cellW * 0.5, cy + cellH * 0.5 + 0.5, {
        size: Math.round(clamp(cellH * 0.48, 9, 13)),
        color: '#5c4654',
        fontFamily,
      });
    }
  }

  // 3. 下半区：10 项经营成就 + 一键领奖按钮
  let completedCount = 0;
  for (let ai = 0; ai < ACHIEVEMENTS.length; ai++) {
    if (isAchievementCompleted(ACHIEVEMENTS[ai].id, state)) completedCount += 1;
  }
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
    const isClaimed = arrHas(claimedAchList, ach.id);
    const isReady = isDone && !isClaimed;

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: isReady ? '#382c1c' : isClaimed ? '#242e28' : '#2d1c26',
      border: isReady ? PALETTE.gold : isClaimed ? '#4e735c' : '#573b46',
      borderSize: 2,
      dropShadow: false,
    });

    const icSz = Math.min(rr.h - 10, Math.round(30 * scale));
    if (!isDone) syncGlobalAlpha(ctx, 0.4);
    drawSprite(ctx, 'fx_trophy', rr.x + 6, rr.y + (rr.h - icSz) * 0.5, icSz, icSz, assets);
    if (!isDone) syncGlobalAlpha(ctx, 1);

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

// ==================== v3.0 经营中心新增标签：午夜进货 / 实景装潢与144门头 / 四城分店收租 ====================

function drawShopSourcingTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const sm = modalMeta.sourcing;
  if (!sm) return;

  const targetDay = state.shopReturnPhase === 'day_summary' ? state.day + 1 : state.day;
  const isLocked = targetDay < SOURCING_MIN_DAY && (state.unlockedDay || 1) < SOURCING_MIN_DAY;
  const alreadyBought = state.sourcingBoughtDay === targetDay || state.sourcingDateKey === `day_${targetDay}`;
  const activeBuff = state.sourcingBuff && SOURCING_BUFF_MAP[state.sourcingBuff.id];
  const refBtn = modalBtns.find((b) => b.id === 'btn_refresh_sourcing');
  const refUsed = state.sourcingRefreshCount || 0;
  const refCost = SOURCING_REFRESH_COSTS[Math.min(refUsed, SOURCING_REFRESH_COSTS.length - 1)];

  // 1. 顶部秘传残页 + 生效鲜货 + 刷新货单按钮
  const tb = sm.topBarRect;
  drawPixelPanel(ctx, tb.x, tb.y, tb.w, tb.h, {
    bg: '#2b1c29',
    border: activeBuff ? activeBuff.accent : '#6e4c5e',
    borderSize: 2,
    dropShadow: false,
  });
  const textMaxW = Math.max(100, (refBtn ? refBtn.x : tb.x + tb.w - 90) - tb.x - 16);
  drawCrispText(ctx, `秘传残页：${state.chefPages || 0}页 · 每日限购1箱(保底正收益)`, tb.x + 10, tb.y + tb.h * 0.32, {
    size: Math.min(Math.round(clamp(tb.h * 0.23, 9.5, 13)), Math.max(8.5, Math.floor(textMaxW / 18))),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const buffLine = activeBuff
    ? `已生效：${activeBuff.name} (${activeBuff.shortDesc})`
    : isLocked
    ? '第2天起解锁午夜码头进货盲盒'
    : '挑选1箱时令鲜货，当晚立刻生效并赠秘传残页!';
  drawCrispText(ctx, buffLine, tb.x + 10, tb.y + tb.h * 0.72, {
    size: Math.min(Math.round(clamp(tb.h * 0.2, 8.5, 11.5)), Math.max(8, Math.floor(textMaxW / Math.max(12, buffLine.length * 0.85)))),
    align: 'left',
    color: activeBuff ? activeBuff.accent : PALETTE.textMuted,
    stroke: PALETTE.outline,
    fontFamily,
  });

  if (refBtn) {
    const canRef = !isLocked && !alreadyBought && state.coins >= refCost;
    drawPixelPanel(ctx, refBtn.x, refBtn.y, refBtn.w, refBtn.h, {
      bg: canRef ? '#254a6e' : '#3a2430',
      border: canRef ? PALETTE.cyan : '#6e4a56',
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, `刷新货单 ¥${refCost}`, refBtn.x + refBtn.w * 0.5, refBtn.y + refBtn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(refBtn.h * 0.34, 9, 12.5)), Math.max(8.5, Math.floor((refBtn.w - 8) / 7))),
      color: canRef ? '#eefbff' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 2. 3 档午夜海港货箱卡片（普通渔船 ¥220 / 远洋冷链 ¥680 / 午夜珍品 ¥1,800）
  sm.crateRows.forEach(({ crate, idx, rect: rr }) => {
    const btn = modalBtns.find((b) => b.id === `buy_${crate.id}`);
    const offerId = (Array.isArray(state.sourcingOffers) && state.sourcingOffers[idx]) || crate.pool[0];
    const offerBuff = SOURCING_BUFF_MAP[offerId];
    const canBuy = !isLocked && !alreadyBought && state.coins >= crate.cost;

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: crate.bg || '#332029',
      border: canBuy ? crate.accent : '#5c3f4c',
      highlight: canBuy ? '#ffe899' : null,
      borderSize: 2,
      dropShadow: false,
    });

    const sprSz = Math.min(Math.round(rr.h * 0.64), Math.round(54 * scale));
    drawSprite(ctx, crate.spriteKey, rr.x + 10, rr.y + (rr.h - sprSz) * 0.5, sprSz, sprSz, assets);

    const tx = rr.x + sprSz + 18;
    const availW = Math.max(80, (btn ? btn.x : rr.x + rr.w - 110) - tx - 8);
    drawCrispText(ctx, `${crate.name} · 赠${crate.pagesMin}~${crate.pagesMax}秘传残页`, tx, rr.y + rr.h * 0.25, {
      size: Math.min(Math.round(clamp(rr.h * 0.16, 10, 14.5)), Math.max(9, Math.floor(availW / 12))),
      align: 'left',
      color: crate.accent,
      stroke: PALETTE.outline,
      fontFamily,
    });
    const prevName = offerBuff ? `本批鲜货：${offerBuff.name} [${offerBuff.rarity}]` : crate.desc;
    drawCrispText(ctx, prevName, tx, rr.y + rr.h * 0.54, {
      size: Math.min(Math.round(clamp(rr.h * 0.145, 9.5, 13)), Math.max(8.5, Math.floor(availW / Math.max(10, prevName.length * 0.85)))),
      align: 'left',
      color: PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
    const effDesc = offerBuff ? offerBuff.shortDesc : crate.desc;
    drawCrispText(ctx, effDesc, tx, rr.y + rr.h * 0.8, {
      size: Math.min(Math.round(clamp(rr.h * 0.13, 8.5, 11.5)), Math.max(8, Math.floor(availW / Math.max(10, effDesc.length * 0.85)))),
      align: 'left',
      color: PALETTE.mint,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (btn) {
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: alreadyBought ? '#2c3830' : isLocked ? '#332530' : canBuy ? '#b86214' : '#4a242b',
        border: alreadyBought ? '#5a8068' : isLocked ? '#6e5266' : canBuy ? PALETTE.gold : '#8c444d',
        borderSize: 2,
        dropShadow: false,
      });
      const bTxt = alreadyBought ? '本日已购' : isLocked ? '第2天解锁' : `进货 ¥${crate.cost}`;
      drawCrispText(ctx, bTxt, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
        size: Math.min(Math.round(clamp(btn.h * 0.36, 9.5, 13.5)), Math.max(8.5, Math.floor((btn.w - 8) / Math.max(4, bTxt.length * 0.72)))),
        color: alreadyBought ? '#94c4a4' : canBuy ? '#fffbe0' : '#ff99a2',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  });
}

function drawShopDecorTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const dm = modalMeta.decor;
  if (!dm) return;

  const bonus = computeDecorBonuses(state.decorOwned);
  const repStars = computeReputationStars(state);
  const ownedList = state.decorOwned || DEFAULT_DECOR_OWNED;
  const equipped = state.decorEquipped || DEFAULT_DECOR_EQUIPPED;

  const ir = dm.infoRect;
  drawCrispText(ctx, `排档口碑 ★${repStars} · 永久加成: 小费+${Math.round(bonus.tipBonus * 100)}% 耐心+${Math.round(bonus.patienceBonus * 100)}%`, ir.x + 2, ir.y + ir.h * 0.5, {
    size: Math.min(Math.round(clamp(12 * scale, 9.5, 13.5)), Math.max(8.5, Math.floor(ir.w / 24))),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 5 槽位筛选条
  DECOR_SLOTS.forEach((sl) => {
    const btn = modalBtns.find((b) => b.id === `decor_slot_${sl.id}`);
    if (!btn) return;
    const isSel = dm.curSlot === sl.id;
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isSel ? '#8f4718' : '#2d1c26',
      border: isSel ? PALETTE.gold : '#5c404d',
      highlight: isSel ? '#ffe28a' : null,
      borderSize: isSel ? 2 : 1,
      dropShadow: false,
    });
    drawCrispText(ctx, sl.name, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(btn.h * 0.36, 9, 12)), Math.max(8, Math.floor((btn.w - 4) / 4.2))),
      color: isSel ? '#fff9d6' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  });

  if (dm.curSlot === 'plaque' && dm.plaquePreviewRect) {
    // 支持自由自定义店名，也保留 12×12=144 种预设像素门头匾额灵感！
    const pr = dm.plaquePreviewRect;
    drawPixelPanel(ctx, pr.x, pr.y, pr.w, pr.h, {
      bg: '#381e18',
      border: PALETTE.gold,
      highlight: '#ffe899',
      borderSize: 3,
      dropShadow: false,
    });
    const pName = getDisplayShopName(state);
    drawCrispText(ctx, pName, pr.x + pr.w * 0.5, pr.y + pr.h * 0.44, {
      size: Math.min(Math.round(clamp(pr.h * 0.34, 16, 28)), Math.max(12, Math.floor((pr.w - 20) / Math.max(4, pName.length * 0.95)))),
      color: '#fff6b8',
      stroke: PALETTE.outline,
      fontFamily,
    });
    const subHint = state.customShopName
      ? '已使用自定义店名 · 留空恢复搭配招牌'
      : '搭配前后缀组合招牌，或点击下方随机店名';
    drawCrispText(ctx, subHint, pr.x + pr.w * 0.5, pr.y + pr.h * 0.8, {
      size: Math.round(clamp(pr.h * 0.13, 9, 12)),
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const cx = modalMeta.contentX + modalMeta.contentW * 0.5;
    drawCrispText(ctx, `前缀：${state.plaquePrefix || PLAQUE_PREFIXES[0]}`, cx, dm.prefixRowY, {
      size: Math.round(clamp(16 * scale, 13, 18)),
      color: PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, `后缀：${state.plaqueSuffix || PLAQUE_SUFFIXES[0]}`, cx, dm.suffixRowY, {
      size: Math.round(clamp(16 * scale, 13, 18)),
      color: PALETTE.cyan,
      stroke: PALETTE.outline,
      fontFamily,
    });

    ['plaque_prefix_prev', 'plaque_prefix_next', 'plaque_suffix_prev', 'plaque_suffix_next', 'decor_random_shop_name', 'decor_rename_shop'].forEach((bid) => {
      const btn = modalBtns.find((b) => b.id === bid);
      if (!btn) return;
      const isRandom = bid === 'decor_random_shop_name';
      const isRename = bid === 'decor_rename_shop';
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: isRandom ? '#b85c14' : isRename ? '#254a6e' : '#4a3142',
        border: isRename ? PALETTE.cyan : PALETTE.gold,
        highlight: isRename ? '#b8eeff' : '#ffe899',
        borderSize: 2,
        dropShadow: isRandom || isRename,
      });
      drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
        size: Math.min(Math.round(clamp(btn.h * 0.34, 10, 15)), Math.max(9, Math.floor((btn.w - 10) / Math.max(4, btn.label.length * 0.85)))),
        color: isRandom ? '#fffbe0' : isRename ? '#eefbff' : PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
    });
    return;
  }

  (dm.rows || []).forEach(({ item, rect: rr }) => {
    const btn = modalBtns.find((b) => b.id === `decor_item_${item.id}`);
    const isOwned = arrHas(ownedList, item.id);
    const isEquipped = equipped[item.slot] === item.id;
    const canBuy = !isOwned && state.coins >= item.cost;

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: isEquipped ? '#263a30' : isOwned ? '#31202b' : '#251822',
      border: isEquipped ? PALETTE.mint : canBuy ? PALETTE.gold : '#593c48',
      borderSize: 2,
      dropShadow: false,
    });

    const spSz = Math.min(Math.round(rr.h * 0.68), Math.round(42 * scale));
    if (item.slot === 'counterMat' && item.topColor) {
      syncFillStyle(ctx, item.topColor);
      ctx.fillRect(rr.x + 8, rr.y + Math.round((rr.h - spSz * 0.65) * 0.5), spSz, Math.round(spSz * 0.65));
      syncFillStyle(ctx, item.hiColor || PALETTE.gold);
      ctx.fillRect(rr.x + 8, rr.y + Math.round((rr.h - spSz * 0.65) * 0.5), spSz, 4);
    } else {
      drawSprite(ctx, item.spriteKey, rr.x + 8, rr.y + (rr.h - spSz) * 0.5, spSz, spSz, assets);
    }

    const tx = rr.x + spSz + 16;
    const availW = Math.max(70, (btn ? btn.x : rr.x + rr.w - 90) - tx - 6);
    drawCrispText(ctx, item.name, tx, rr.y + rr.h * 0.32, {
      size: Math.min(Math.round(clamp(rr.h * 0.24, 10, 14)), Math.max(9, Math.floor(availW / 8))),
      align: 'left',
      color: isEquipped ? '#a6ffc4' : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, item.desc, tx, rr.y + rr.h * 0.7, {
      size: Math.min(Math.round(clamp(rr.h * 0.2, 8.5, 11.5)), Math.max(8, Math.floor(availW / Math.max(8, item.desc.length * 0.85)))),
      align: 'left',
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (btn) {
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: isEquipped ? '#1d5438' : isOwned ? '#305478' : canBuy ? '#b86214' : '#4a242b',
        border: isEquipped ? PALETTE.mint : isOwned ? PALETTE.cyan : canBuy ? PALETTE.gold : '#8c444d',
        borderSize: 2,
        dropShadow: false,
      });
      const bTxt = isEquipped ? '已装备' : isOwned ? '装备' : `¥${item.cost}`;
      drawCrispText(ctx, bTxt, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
        size: Math.round(clamp(btn.h * 0.4, 9.5, 12.5)),
        color: isEquipped ? '#a6ffc4' : isOwned ? '#eefbff' : canBuy ? '#fffbe0' : '#ff99a2',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  });
}

function drawShopBranchesTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const bm = modalMeta.branches;
  if (!bm) return;

  // 1. 顶部老店分红收租栏
  const db = bm.divBarRect;
  const pending = Math.max(0, Math.floor(state.pendingBranchDividend || 0));
  drawPixelPanel(ctx, db.x, db.y, db.w, db.h, {
    bg: pending > 0 ? '#3b2b16' : '#2b1c26',
    border: pending > 0 ? PALETTE.gold : '#614252',
    borderSize: 2,
    dropShadow: false,
  });
  drawCrispText(ctx, `老店待领分红：¥${pending}`, db.x + 10, db.y + db.h * 0.5 + 0.5, {
    size: Math.round(clamp(db.h * 0.34, 11, 15)),
    align: 'left',
    color: pending > 0 ? PALETTE.gold : PALETTE.textMuted,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const claimBtn = modalBtns.find((b) => b.id === 'btn_claim_branch_dividend');
  if (claimBtn) {
    drawPixelPanel(ctx, claimBtn.x, claimBtn.y, claimBtn.w, claimBtn.h, {
      bg: pending > 0 ? '#267044' : '#3a2a33',
      border: pending > 0 ? PALETTE.mint : '#6b5260',
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, pending > 0 ? `一键收租 ¥${pending}` : '暂无分红', claimBtn.x + claimBtn.w * 0.5, claimBtn.y + claimBtn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(claimBtn.h * 0.38, 9.5, 13)), Math.max(8.5, Math.floor((claimBtn.w - 8) / 7))),
      color: pending > 0 ? '#f2fff7' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 2. 四大城市夜市分店卡片
  bm.distRows.forEach(({ dist, rect: rr, isUnlocked, isCurrent, isFocus }) => {
    const actBtn = modalBtns.find((b) => b.id === `district_${dist.id}`);
    const focusBtn = modalBtns.find((b) => b.id === `branch_focus_${dist.id}`);
    const stationedList = (state.stationedStaff && state.stationedStaff[dist.id]) || [];
    const canUnlock = !isUnlocked && state.coins >= dist.cost;

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: isCurrent ? '#293d33' : isFocus ? '#382942' : dist.bg || '#2b1c26',
      border: isCurrent ? PALETTE.mint : isFocus ? PALETTE.gold : canUnlock ? dist.accent : '#5c3f4d',
      borderSize: isCurrent || isFocus ? 2 : 1,
      dropShadow: false,
    });

    const rightEdge = focusBtn ? focusBtn.x : actBtn ? actBtn.x : rr.x + rr.w - 80;
    const availW = Math.max(80, rightEdge - rr.x - 16);
    const titleStr = isCurrent
      ? `${dist.name} [营业中]`
      : isUnlocked
      ? `${dist.name} (派驻${stationedList.length}/${MAX_STATIONED_PER_BRANCH})`
      : `${dist.name} [未解锁]`;
    drawCrispText(ctx, titleStr, rr.x + 10, rr.y + rr.h * 0.32, {
      size: Math.min(Math.round(clamp(rr.h * 0.22, 10, 14)), Math.max(8.5, Math.floor(availW / Math.max(8, titleStr.length * 0.85)))),
      align: 'left',
      color: isCurrent ? '#a6ffc4' : dist.accent || PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, dist.desc, rr.x + 10, rr.y + rr.h * 0.72, {
      size: Math.min(Math.round(clamp(rr.h * 0.18, 8.5, 11.5)), Math.max(8, Math.floor(availW / Math.max(8, dist.desc.length * 0.85)))),
      align: 'left',
      color: PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (focusBtn) {
      drawPixelPanel(ctx, focusBtn.x, focusBtn.y, focusBtn.w, focusBtn.h, {
        bg: isFocus ? '#6b4280' : '#3a2742',
        border: isFocus ? PALETTE.gold : '#8c69a6',
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, '派驻', focusBtn.x + focusBtn.w * 0.5, focusBtn.y + focusBtn.h * 0.5 + 0.5, {
        size: Math.round(clamp(focusBtn.h * 0.38, 9.5, 12.5)),
        color: isFocus ? '#fffbe0' : '#e8d4ff',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
    if (actBtn) {
      drawPixelPanel(ctx, actBtn.x, actBtn.y, actBtn.w, actBtn.h, {
        bg: isCurrent ? '#1d5438' : isUnlocked ? '#254a6e' : canUnlock ? '#b86214' : '#4a242b',
        border: isCurrent ? PALETTE.mint : isUnlocked ? PALETTE.cyan : canUnlock ? PALETTE.gold : '#8c444d',
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, actBtn.label, actBtn.x + actBtn.w * 0.5, actBtn.y + actBtn.h * 0.5 + 0.5, {
        size: Math.min(Math.round(clamp(actBtn.h * 0.38, 9.5, 12.5)), Math.max(8.5, Math.floor((actBtn.w - 6) / Math.max(4, actBtn.label.length * 0.75)))),
        color: isCurrent ? '#a6ffc4' : isUnlocked ? '#eefbff' : canUnlock ? '#fffbe0' : '#ff99a2',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  });

  // 3. 底部老店派驻休息室员工区
  const sp = bm.stPanelRect;
  drawPixelPanel(ctx, sp.x, sp.y, sp.w, sp.h, {
    bg: '#231624',
    border: '#664a6e',
    borderSize: 2,
    dropShadow: false,
  });
  const focusDist = bm.focusBranch ? DISTRICT_MAP[bm.focusBranch] : null;
  const headerTxt = !focusDist
    ? '解锁第2座城市分店后，可把老店交给休息室员工收租分红!'
    : bm.restingCount === 0
    ? `${focusDist.name} 派驻位：当前无休息中员工（可先在「招人」雇佣更多员工）`
    : `派驻休息室员工至「${focusDist.name}」每晚自动结算分红（点按派驻/撤回）：`;
  drawCrispText(ctx, headerTxt, sp.x + sp.w * 0.5, sp.y + (bm.staffPillBtns.length > 0 ? sp.h * 0.25 : sp.h * 0.5), {
    size: Math.min(Math.round(clamp(11.5 * scale, 9, 12.5)), Math.max(8, Math.floor((sp.w - 14) / Math.max(12, headerTxt.length * 0.85)))),
    color: focusDist ? PALETTE.gold : PALETTE.textMuted,
    stroke: PALETTE.outline,
    fontFamily,
  });

  bm.staffPillBtns.forEach((pb) => {
    const def = STAFF_MAP[pb.staffEntry.id];
    const div = computeSingleStaffBranchDividend(def, pb.staffEntry.level, bm.focusBranch);
    drawPixelPanel(ctx, pb.x, pb.y, pb.w, pb.h, {
      bg: pb.isHere ? '#245e3d' : '#382438',
      border: pb.isHere ? PALETTE.mint : '#8a688c',
      borderSize: 2,
      dropShadow: false,
    });
    const ic = Math.min(pb.h - 6, 24);
    drawSprite(ctx, pb.staffEntry.id, pb.x + 4, pb.y + (pb.h - ic) * 0.5, ic, ic, assets);
    drawCrispText(ctx, pb.label, pb.x + ic + (pb.w - ic) * 0.5, pb.y + pb.h * 0.34, {
      size: Math.round(clamp(pb.h * 0.28, 8.5, 11.5)),
      color: pb.isHere ? '#fffbe0' : PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, pb.isHere ? `¥${div}/晚✓` : `+¥${div}`, pb.x + ic + (pb.w - ic) * 0.5, pb.y + pb.h * 0.72, {
      size: Math.round(clamp(pb.h * 0.24, 8, 10.5)),
      color: pb.isHere ? '#a6ffc4' : PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
  });
}

// ==================== v3.0 独立全屏弹窗：深夜治愈手账卡 / 一键拍店面晒图名片 / 全服夜市荣誉榜 ====================

function drawJournalModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, modalMeta, scale } = layout;
  const cid = state.journalCustomerId;
  const cust = CUSTOMER_MAP[cid] || CUSTOMERS[0];
  const exp = (state.customerBonds && state.customerBonds[cust.id]) || 0;
  const bondLv = getBondLevel(exp);
  const nextNeed = BOND_THRESHOLDS[Math.min(bondLv + 1, BOND_THRESHOLDS.length - 1)];
  const storyInfo = CUSTOMER_JOURNAL_STORIES[cust.id] || {
    tag: '深夜食客',
    story: '灯火阑珊处，一碗热食最抚人心。',
    fiveHeartGift: '常客暖心回馈',
  };

  const cx = modalRect.x + modalRect.w * 0.5;
  drawCrispText(ctx, '深夜食客手账卡', cx, modalRect.y + Math.round(24 * scale), {
    size: Math.round(clamp(18 * scale, 14, 20)),
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 角色像素大立绘 + 5 心羁绊条
  const headY = modalRect.y + Math.round(44 * scale);
  const pSz = Math.round(clamp(76 * scale, 58, 92));
  const px = modalRect.x + 18;
  drawPixelPanel(ctx, px, headY, pSz + 8, pSz + 8, {
    bg: cust.isVip ? '#4a261c' : '#2f1c29',
    border: bondLv >= 5 ? PALETTE.gold : '#8c5c72',
    borderSize: 2,
    dropShadow: false,
  });
  drawSprite(ctx, cust.id, px + 4, headY + 4, pSz, pSz, assets, { mood: bondLv >= 3 ? 'happy' : null });

  const infoX = px + pSz + 18;
  const infoW = Math.max(100, modalRect.x + modalRect.w - infoX - 18);
  drawCrispText(ctx, `${cust.name} · ${storyInfo.tag}`, infoX, headY + 14, {
    size: Math.min(Math.round(clamp(15 * scale, 12, 17)), Math.max(10, Math.floor(infoW / 10))),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const heartsStr = '♥'.repeat(bondLv) + '♡'.repeat(Math.max(0, 5 - bondLv));
  drawCrispText(ctx, `${heartsStr}  ${BOND_TITLES[bondLv] || '初遇'}`, infoX, headY + 38, {
    size: Math.round(clamp(13.5 * scale, 11, 15.5)),
    align: 'left',
    color: bondLv >= 5 ? PALETTE.gold : '#ff96b8',
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, bondLv >= 5 ? `满心羁绊 (好感 ${exp})` : `羁绊好感 ${exp}/${nextNeed}`, infoX, headY + 60, {
    size: Math.round(clamp(11.5 * scale, 9.5, 13)),
    align: 'left',
    color: PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 深夜治愈手账正文区（满 3 心解锁！）
  const storyY = headY + pSz + 18;
  const storyH = Math.max(96, (modalMeta ? modalMeta.feedBtnY : modalRect.y + modalRect.h - 120) - storyY - 12);
  drawPixelPanel(ctx, modalRect.x + 16, storyY, modalRect.w - 32, storyH, {
    bg: '#1e121b',
    border: bondLv >= 3 ? PALETTE.gold : '#5e3f4f',
    borderSize: 2,
    dropShadow: false,
  });

  if (bondLv >= 3) {
    const fs = Math.round(clamp(13.5 * scale, 11, 15));
    const maxU = Math.max(12, Math.floor((modalRect.w - 58) / fs));
    const lines = wrapCrispLines(storyInfo.story, maxU);
    const lh = Math.round(fs * 1.48);
    let cy = storyY + 18;
    for (let i = 0; i < lines.length; i++) {
      drawCrispText(ctx, lines[i], modalRect.x + 28, cy, {
        size: fs,
        align: 'left',
        color: PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
      cy += lh;
    }
    drawCrispText(ctx, `5心回馈：${storyInfo.fiveHeartGift}`, modalRect.x + 28, storyY + storyH - 18, {
      size: Math.min(Math.round(clamp(11.5 * scale, 9.5, 13)), Math.max(9, Math.floor((modalRect.w - 58) / 18))),
      align: 'left',
      color: bondLv >= 5 ? PALETTE.gold : PALETTE.mint,
      stroke: PALETTE.outline,
      fontFamily,
    });
  } else {
    drawCrispText(ctx, '满3心解锁「深夜治愈手账故事」', cx, storyY + storyH * 0.38, {
      size: Math.round(clamp(14 * scale, 11.5, 16)),
      color: PALETTE.amber,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, '上最爱菜 / 灵魂点料 / 续单 / 留一份宵夜均可快速升温!', cx, storyY + storyH * 0.68, {
      size: Math.min(Math.round(clamp(11.5 * scale, 9.5, 13)), Math.max(9, Math.floor((modalRect.w - 48) / 22))),
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 底部按钮：留一份宵夜 + 返回
  const fedTodayCount = state.fedToday && state.fedToday.day === state.day ? (state.fedToday.count || 0) : 0;
  const remFeed = Math.max(0, DAILY_FEED_LIMIT - fedTodayCount);
  const feedCost = getBondFeedCost(exp);
  const canFeed = remFeed > 0 && state.coins >= feedCost;

  modalBtns.forEach((btn) => {
    const isFeed = btn.kind === 'feed_customer';
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isFeed ? (canFeed ? '#b85c14' : '#4a242b') : '#382436',
      border: isFeed ? (canFeed ? PALETTE.gold : '#8c444d') : PALETTE.cyan,
      highlight: isFeed && canFeed ? '#ffe899' : null,
      borderSize: 2,
    });
    const txt = isFeed ? `留一份宵夜 ¥${feedCost} (+35好感 · 今日余${remFeed}/${DAILY_FEED_LIMIT})` : btn.label;
    drawCrispText(ctx, txt, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(btn.h * 0.34, 10.5, 14.5)), Math.max(9, Math.floor((btn.w - 14) / Math.max(6, txt.length * 0.72)))),
      color: isFeed ? (canFeed ? '#fffbe0' : '#ff99a2') : PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
  });
}

// 一键拍店面（全屏晒图名片模式：隐藏全部操作按钮，高清展示自由店招 + 装潢 + 员工同框 + 排档荣誉 + 一键下载1080×1920海报！）
function drawPhotoModal(ctx, state, layout, assets, fontFamily) {
  const { width, height, box, sw, sh, scale } = layout;
  const dist = DISTRICT_MAP[state.currentDistrict] || DISTRICTS[0];
  const repStars = computeReputationStars(state);
  const plaqueName = getDisplayShopName(state);

  // 1. 重绘纯净满屏分店夜景 + 实时天气 + 装潢灯饰
  const fakeLayout = {
    ...layout,
    counterY: Math.round(height * 0.56),
    deckY: Math.round(height * 0.65),
    diningY: box.top + 8,
    queueRect: null,
  };
  const bgReady = drawBackground(ctx, state, fakeLayout, assets);
  drawNightCycleAtmosphere(ctx, state, fakeLayout);
  if (state.v4Fx) drawWeatherFx(ctx, state.v4Fx, state, fakeLayout, assets);
  drawLanternLighting(ctx, state, fakeLayout, assets, bgReady, fontFamily, false);

  // 2. 顶部华丽木金像素门头大匾额
  const pqW = Math.round(clamp(sw * 0.78, 236, 480));
  const pqH = Math.round(clamp(74 * scale, 58, 92));
  const pqX = Math.round(box.left + (sw - pqW) * 0.5);
  const pqY = Math.round(box.top + clamp(sh * 0.05, 18, 56));
  drawGlowStamp(ctx, 'gold', pqX + pqW * 0.5, pqY + pqH * 0.5, pqW * 0.42, 0.24);
  drawPixelPanel(ctx, pqX, pqY, pqW, pqH, {
    bg: '#381d16',
    border: PALETTE.gold,
    highlight: '#fff2a6',
    borderSize: 4,
  });
  drawCrispText(ctx, plaqueName, pqX + pqW * 0.5, pqY + pqH * 0.42, {
    size: Math.min(Math.round(clamp(28 * scale, 18, 34)), Math.max(14, Math.floor((pqW - 24) / Math.max(4, plaqueName.length * 0.95)))),
    color: '#fff6b8',
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `${dist.name} · 主理人:${state.chefName || '深夜掌柜'} · ★${repStars}`, pqX + pqW * 0.5, pqY + pqH * 0.79, {
    size: Math.min(Math.round(clamp(12 * scale, 9.5, 14.5)), Math.max(8.5, Math.floor((pqW - 16) / 18))),
    color: dist.accent || PALETTE.amber,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 3. 大厨与全部在岗员工并排同框合影
  const hired = state.hiredStaff || [];
  const cast = [{ key: 'chef_idle', name: state.chefName || '掌柜' }];
  for (let i = 0; i < hired.length; i++) {
    const h = hired[i];
    if (h.assigned && STAFF_MAP[h.id]) {
      cast.push({ key: h.id, name: STAFF_MAP[h.id].shortName || STAFF_MAP[h.id].name });
    }
  }
  const charSz = Math.round(clamp(Math.min(sw / (cast.length + 1.2), 92 * scale), 50, 94));
  const spacing = Math.min(charSz + 14, Math.floor((sw - 24) / Math.max(1, cast.length)));
  const totalW = spacing * (cast.length - 1) + charSz;
  const startX = Math.round(box.left + (sw - totalW) * 0.5);
  const standY = Math.round(fakeLayout.counterY - charSz + 6);

  for (let idx = 0; idx < cast.length; idx++) {
    const member = cast[idx];
    const mx = startX + idx * spacing;
    const bob = Math.round(Math.sin(state.timeSec * 3.5 + idx) * -2);
    drawContactShadow(ctx, mx + charSz * 0.5, standY + charSz - 2, charSz * 0.76, 6);
    drawSprite(ctx, member.key, mx, standY + bob, charSz, charSz, assets);
    drawCrispText(ctx, member.name, mx + charSz * 0.5, standY + charSz + 10, {
      size: Math.round(clamp(11.5 * scale, 9.5, 13.5)),
      color: idx === 0 ? PALETTE.gold : PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 4. 吧台前招牌热菜陈列架 + 排档荣誉名片 + 下载高清海报按钮
  const dlBtn = layout.modalBtns && layout.modalBtns.find((b) => b.kind === 'poster_download');
  const botLimit = dlBtn ? dlBtn.y - 8 : box.bottom - 10;
  const lowerTop = fakeLayout.deckY + 12;
  const lowerAvailH = Math.max(190, botLimit - lowerTop);
  const cardW = Math.round(clamp(sw * 0.94, 300, 590));
  const cardX = Math.round(box.left + (sw - cardW) * 0.5);

  syncFillStyle(ctx, 'rgba(92, 50, 32, 0.24)');
  ctx.fillRect(cardX - 6, lowerTop - 4, cardW + 12, lowerAvailH + 8);

  const showcaseH = Math.round(clamp(lowerAvailH * 0.44, 92, 132));
  const showcaseY = lowerTop + 2;
  drawPixelPanel(ctx, cardX, showcaseY, cardW, showcaseH, {
    bg: '#2b1922',
    border: '#a87448',
    highlight: '#ffd896',
    borderSize: 2,
  });
  drawCrispText(ctx, '今日招牌 · 私房菜陈列', cardX + cardW * 0.5, showcaseY + Math.round(15 * scale), {
    size: Math.round(clamp(12 * scale, 10, 14)),
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });

  const menuIds = (state.activeMenuDishes && state.activeMenuDishes.length > 0 ? state.activeMenuDishes : DEFAULT_UNLOCKED_DISHES);
  const sigIds = state.signatureDishes && state.signatureDishes.length > 0 ? state.signatureDishes : state.signatureDishId ? [state.signatureDishId] : [];
  const featured = [];
  for (let i = 0; i < sigIds.length && featured.length < 4; i++) {
    const sd = resolveDishDef(sigIds[i], state.customDishes);
    if (sd) featured.push(sd);
  }
  for (let i = 0; i < menuIds.length && featured.length < 4; i++) {
    const d = resolveDishDef(menuIds[i], state.customDishes);
    if (d && featured.indexOf(d) === -1) featured.push(d);
  }
  const slotPad = 10;
  const slotGap = 8;
  const slotCount = Math.max(1, featured.length);
  const slotW = Math.floor((cardW - slotPad * 2 - slotGap * (slotCount - 1)) / slotCount);
  const slotY = showcaseY + Math.round(26 * scale);
  const slotH = Math.max(50, showcaseH - Math.round(33 * scale));
  for (let i = 0; i < featured.length; i++) {
    const d = featured[i];
    const sx = cardX + slotPad + i * (slotW + slotGap);
    const isSig = isSignatureDishRender(state, d.id);
    const gStar = (state.goldStars && state.goldStars[d.id]) || 0;
    drawPixelPanel(ctx, sx, slotY, slotW, slotH, {
      bg: isSig ? '#422c18' : d.isCustomLab ? '#362240' : '#352029',
      border: isSig ? PALETTE.gold : d.isCustomLab ? PALETTE.purple : '#6e4c56',
      highlight: isSig ? '#fff2a6' : null,
      borderSize: isSig || d.isCustomLab ? 2 : 1,
      dropShadow: false,
      rivets: false,
    });
    const dSz = Math.min(Math.round(slotH * 0.56), Math.round(slotW * 0.56), 46);
    const dishX = sx + Math.round((slotW - dSz) * 0.5);
    const dishY = slotY + 4;
    drawContactShadow(ctx, sx + slotW * 0.5, dishY + dSz - 2, dSz * 0.72, 4);
    drawCompositeDish(ctx, d, dishX, dishY, dSz, dSz, assets);
    const labelStr = gStar > 0 ? `${d.shortName}★${gStar}` : d.shortName;
    drawCrispText(ctx, labelStr, sx + slotW * 0.5, slotY + slotH - Math.round(10 * scale), {
      size: Math.min(Math.round(clamp(10.5 * scale, 9, 12.5)), Math.max(8.5, Math.floor((slotW - 6) / Math.max(3, labelStr.length)))),
      color: isSig ? '#fff6b8' : PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  const cardY = showcaseY + showcaseH + 10;
  const cardH = Math.max(106, Math.min(168, botLimit - cardY));
  drawPixelPanel(ctx, cardX, cardY, cardW, cardH, {
    bg: 'rgba(26, 15, 24, 0.96)',
    border: PALETTE.gold,
    highlight: '#ffe899',
    borderSize: 3,
  });
  drawCrispText(ctx, `《深夜像素排档 · 终极版》排档名片`, cardX + cardW * 0.5, cardY + Math.round(cardH * 0.17), {
    size: Math.round(clamp(15 * scale, 12, 18)),
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });

  const bestRev = Math.max(state.bestSingleDayRevenue || 0, state.bestScore || 0, state.dayCoins || 0);
  const pillGap = 8;
  const pillPad = 12;
  const pillW = Math.floor((cardW - pillPad * 2 - pillGap * 2) / 3);
  const pillH = Math.round(clamp(cardH * 0.36, 38, 54));
  const pillY = cardY + Math.round(cardH * 0.31);
  const statPills = [
    { title: '最高单晚', val: `¥${bestRev}`, col: PALETTE.gold, border: PALETTE.gold },
    { title: '营业天数', val: `第${state.unlockedDay || state.day}天`, col: PALETTE.mint, border: '#54a878' },
    { title: '美食大考 · 图鉴', val: `${(state.clearedBossDays || []).length}/4 · ${(state.seenCustomers || []).length}/${CUSTOMERS.length}`, col: PALETTE.cyan, border: '#528cb8' },
  ];
  for (let i = 0; i < statPills.length; i++) {
    const sp = statPills[i];
    const px = cardX + pillPad + i * (pillW + pillGap);
    drawPixelPanel(ctx, px, pillY, pillW, pillH, {
      bg: '#21131d',
      border: sp.border,
      borderSize: 1,
      dropShadow: false,
      rivets: false,
    });
    drawCrispText(ctx, sp.title, px + pillW * 0.5, pillY + Math.round(pillH * 0.31), {
      size: Math.round(clamp(10 * scale, 8.5, 11.5)),
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, sp.val, px + pillW * 0.5, pillY + Math.round(pillH * 0.72), {
      size: Math.min(Math.round(clamp(12.5 * scale, 9.5, 14.5)), Math.max(8.5, Math.floor((pillW - 8) / Math.max(4, sp.val.length * 0.72)))),
      color: sp.col,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  drawCrispText(
    ctx,
    `排档口碑 ★${repStars} · ${dist.name} · 轻点空白处返回`,
    cardX + cardW * 0.5,
    cardY + Math.round(cardH * 0.85),
    {
      size: Math.min(Math.round(clamp(11 * scale, 9, 13)), Math.max(8.5, Math.floor((cardW - 24) / 24))),
      color: PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    }
  );

  if (dlBtn) {
    drawPixelPanel(ctx, dlBtn.x, dlBtn.y, dlBtn.w, dlBtn.h, {
      bg: '#c4621c',
      border: PALETTE.gold,
      highlight: '#fff2a6',
      borderSize: 2,
    });
    drawCrispText(ctx, dlBtn.label, dlBtn.x + dlBtn.w * 0.5, dlBtn.y + dlBtn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(dlBtn.h * 0.36, 10, 14)), Math.max(9, Math.floor((dlBtn.w - 12) / 11))),
      color: '#fffbe0',
      stroke: PALETTE.outline,
      fontFamily,
    });
  }
}

// 全服夜市荣誉榜（兴趣卡云端）/ 排档个人最佳战绩（抖音小站 local-only，绝不造假人行！）
function drawLeaderboardModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, modalMeta, scale } = layout;
  const activeKey = state.leaderboardTab || 'daily';
  const tabDef = LEADERBOARD_TABS.find((t) => t.id === activeKey) || LEADERBOARD_TABS[0];
  const board = (state.leaderboardData && state.leaderboardData[activeKey]) || {
    status: 'empty',
    entries: [],
    selfEntry: null,
    message: '',
  };
  const isLocalOnly = Boolean(board && board.status === 'local-only');

  const hy = modalRect.y + modalMeta.headerH * 0.5 + 2;
  const icSz = Math.min(modalMeta.headerH - 8, Math.round(28 * scale));
  drawSprite(ctx, 'fx_rank', modalRect.x + 14, hy - icSz * 0.5, icSz, icSz, assets);
  drawCrispText(ctx, isLocalOnly ? '排档个人最佳战绩' : '全服夜市荣誉榜', modalRect.x + 14 + icSz + 8, hy, {
    size: Math.round(clamp(18 * scale, 14, 20)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, isLocalOnly ? '个人历史记录' : tabDef.desc, modalRect.x + modalRect.w - 14, hy, {
    size: Math.round(clamp(11 * scale, 9, 13)),
    align: 'right',
    color: PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 3 榜单切换标签（仅云端全服榜显示）
  if (!isLocalOnly) {
    modalBtns.forEach((btn) => {
      if (btn.kind === 'leaderboard_tab') {
        const active = btn.targetId === activeKey;
        drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
          bg: active ? '#8f4718' : '#35222d',
          border: active ? PALETTE.gold : '#664552',
          highlight: active ? '#ffe28a' : null,
          borderSize: 2,
          dropShadow: false,
        });
        drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
          size: Math.round(clamp(btn.h * 0.38, 10, 13.5)),
          color: active ? '#fff8cc' : PALETTE.textMuted,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    });
  }

  // 我的排档名片（自选像素头像 + 自定义/预设门头店名 + 口碑星级 + 换头像）
  const sc = modalMeta.selfCardRect;
  const repStars = computeReputationStars(state);
  const pName = getDisplayShopName(state);
  const tierCfg = SHOP_TIERS[Math.min(SHOP_TIERS.length - 1, state.shopTier || 0)] || SHOP_TIERS[0];
  const distCfg = DISTRICT_MAP[state.currentDistrict || 'harbor'] || DISTRICTS[0];
  const bestRev = Math.max(state.bestSingleDayRevenue || 0, state.bestScore || 0, state.dayCoins || 0);
  const maxDay = Math.max(1, state.unlockedDay || state.day || 1);

  if (sc) {
    drawPixelPanel(ctx, sc.x, sc.y, sc.w, sc.h, {
      bg: '#2b3830',
      border: PALETTE.mint,
      highlight: '#9effc4',
      borderSize: 2,
      dropShadow: false,
    });
    const avSz = Math.min(sc.h - 10, Math.round(48 * scale));
    drawSprite(ctx, state.avatarId || 'chef_idle', sc.x + 8, sc.y + (sc.h - avSz) * 0.5, avSz, avSz, assets);
    const tx = sc.x + avSz + 14;
    drawCrispText(ctx, `${pName} (★${repStars})`, tx, sc.y + sc.h * 0.34, {
      size: Math.round(clamp(sc.h * 0.22, 10.5, 14)),
      align: 'left',
      color: PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
    if (isLocalOnly) {
      drawCrispText(ctx, `${distCfg.name} · ${tierCfg.name}`, tx, sc.y + sc.h * 0.7, {
        size: Math.round(clamp(sc.h * 0.19, 9.5, 12.5)),
        align: 'left',
        color: '#a6ffc4',
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else {
      const selfVal = activeKey === 'alltime_day' ? `${maxDay}天` : `¥${bestRev}`;
      const selfRankStr = board.selfEntry && board.selfEntry.rank ? `第${board.selfEntry.rank}名 · ` : '';
      drawCrispText(ctx, `我: ${selfRankStr}${selfVal}`, tx, sc.y + sc.h * 0.7, {
        size: Math.round(clamp(sc.h * 0.19, 9.5, 12.5)),
        align: 'left',
        color: '#a6ffc4',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }

    ['lb_cycle_avatar', 'lb_submit_btn'].forEach((bid) => {
      const b = modalBtns.find((x) => x.id === bid);
      if (!b) return;
      const isSync = bid === 'lb_submit_btn';
      drawPixelPanel(ctx, b.x, b.y, b.w, b.h, {
        bg: isSync ? '#267044' : '#3d2a4a',
        border: isSync ? PALETTE.mint : PALETTE.purple,
        highlight: isSync ? '#9effc4' : '#d8b4ff',
        borderSize: 2,
        dropShadow: false,
      });
      drawCrispText(ctx, b.label, b.x + b.w * 0.5, b.y + b.h * 0.5 + 0.5, {
        size: Math.round(clamp(b.h * 0.38, 9, 12)),
        color: isSync ? '#f2fff7' : '#f0e0ff',
        stroke: PALETTE.outline,
        fontFamily,
      });
    });
  }

  // 主体区域：local-only 渲染 2×4 精雕像素浮雕实绩卡片；云端模式渲染真实榜单行（0 假人行）
  const lr = modalMeta.listRect;
  if (lr) {
    drawPixelPanel(ctx, lr.x, lr.y, lr.w, lr.h, {
      bg: '#1c121a',
      border: '#5e3f4f',
      borderSize: 2,
      dropShadow: false,
    });
    if (isLocalOnly) {
      let goldStarCount = 0;
      const gStars = state.goldStars;
      if (gStars) {
        for (const k in gStars) {
          if (gStars[k] > 0) goldStarCount += gStars[k];
        }
      }
      let fiveHeartCount = 0;
      const bonds = state.customerBonds;
      if (bonds) {
        for (const cid in bonds) {
          if (getBondLevel(bonds[cid]) >= 5) fiveHeartCount += 1;
        }
      }
      let assignedStaffCount = 0;
      const hired = state.hiredStaff || [];
      for (let i = 0; i < hired.length; i++) {
        if (hired[i] && hired[i].assigned) assignedStaffCount += 1;
      }
      const unlockedDistCount = Array.isArray(state.unlockedDistricts) && state.unlockedDistricts.length > 0
        ? state.unlockedDistricts.length
        : 1;
      const unlockedDishCount = Array.isArray(state.unlockedDishes) ? state.unlockedDishes.length : 0;
      const seenCount = Array.isArray(state.seenCustomers) ? state.seenCustomers.length : 0;
      const seatsCount = Array.isArray(state.seats) ? state.seats.length : 3;
      const stovesCount = Array.isArray(state.stoves) ? state.stoves.length : 3;

      const statCards = [
        {
          icon: 'fx_coin',
          title: '单晚最高营收',
          val: `¥${bestRev}`,
          sub: `历史累计 ¥${state.totalCoins || 0}`,
          border: PALETTE.gold,
          hi: '#fff0a6',
          valCol: '#ffe680',
        },
        {
          icon: 'fx_trophy_gold',
          title: '最长营业天数',
          val: `第${maxDay}天`,
          sub: `当前第${state.day || 1}晚营业`,
          border: '#e59a3c',
          hi: '#ffdca0',
          valCol: '#ffd88a',
        },
        {
          icon: 'fx_star',
          title: '排档口碑星级',
          val: `★${repStars}`,
          sub: `${tierCfg.name} · ${seatsCount}席${stovesCount}灶`,
          border: '#d6a842',
          hi: '#ffefad',
          valCol: '#fff0a8',
        },
        {
          icon: 'fx_rank',
          title: '已解锁分店',
          val: `${unlockedDistCount}/${DISTRICTS.length}城`,
          sub: `当前：${distCfg.shortName || distCfg.name}`,
          border: PALETTE.cyan,
          hi: '#c4f4ff',
          valCol: '#9eeeff',
        },
        {
          icon: 'dish_skewer',
          title: '已解锁菜品',
          val: `${unlockedDishCount}/${DISHES.length}道`,
          sub: `传说金星 ★${goldStarCount}`,
          border: '#df7b42',
          hi: '#ffc69c',
          valCol: '#ffbe82',
        },
        {
          icon: 'fx_heart',
          title: '食客图鉴',
          val: `${seenCount}/${CUSTOMERS.length}位`,
          sub: `5心羁绊 ${fiveHeartCount}位`,
          border: '#d96e9a',
          hi: '#ffc4dc',
          valCol: '#ffafd0',
        },
        {
          icon: 'chef_idle',
          title: '累计服务客次',
          val: `${state.servedTotal || 0}位`,
          sub: `完美出杯 ${state.perfectDrinksTotal || 0}次`,
          border: PALETTE.mint,
          hi: '#b8ffd2',
          valCol: '#9affbe',
        },
        {
          icon: 'fx_fever',
          title: '历史最高连击',
          val: `${state.maxComboEver || 0}连击`,
          sub: `在岗员工 ${assignedStaffCount}/${tierCfg.staffSlots}人`,
          border: '#e06253',
          hi: '#ffb8ae',
          valCol: '#ff9e8f',
        },
      ];

      const padX = Math.round(clamp(lr.w * 0.03, 8, 12));
      const padTop = Math.round(clamp(lr.h * 0.03, 8, 12));
      const noteH = Math.round(clamp(lr.h * 0.075, 20, 28));
      const gapX = Math.round(clamp(lr.w * 0.025, 6, 10));
      const gapY = Math.round(clamp(lr.h * 0.024, 6, 10));
      const cols = 2;
      const rows = 4;
      const cardW = Math.floor((lr.w - padX * 2 - gapX) / cols);
      const gridH = lr.h - padTop - noteH - 6;
      const cardH = Math.max(46, Math.floor((gridH - gapY * (rows - 1)) / rows));

      for (let i = 0; i < statCards.length; i++) {
        const item = statCards[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = lr.x + padX + col * (cardW + gapX);
        const cw = col === cols - 1 ? lr.w - padX * 2 - cardW - gapX : cardW;
        const cy = lr.y + padTop + row * (cardH + gapY);

        drawPixelPanel(ctx, cx, cy, cw, cardH, {
          bg: '#2b1c26',
          border: item.border,
          highlight: item.hi,
          borderSize: 2,
          dropShadow: true,
        });

        const icoSz = Math.round(clamp(Math.min(cardH * 0.5, cw * 0.24), 22, 42));
        const icoX = cx + Math.round(clamp(cw * 0.055, 6, 12));
        const icoY = cy + Math.round((cardH - icoSz) * 0.5);
        drawSprite(ctx, item.icon, icoX, icoY, icoSz, icoSz, assets);

        const textLeft = icoX + icoSz + Math.round(clamp(cw * 0.045, 5, 10));
        const availW = Math.max(48, cx + cw - textLeft - 6);
        const titleFs = Math.min(Math.round(clamp(cardH * 0.19, 9.5, 13)), Math.max(9, Math.floor(availW / Math.max(4, item.title.length * 0.98))));
        const valFs = Math.min(Math.round(clamp(cardH * 0.28, 12.5, 19)), Math.max(11, Math.floor(availW / Math.max(3.5, item.val.length * 0.72))));
        const subFs = Math.min(Math.round(clamp(cardH * 0.165, 8.5, 11.5)), Math.max(8, Math.floor(availW / Math.max(5, item.sub.length * 0.85))));

        drawCrispText(ctx, item.title, textLeft, cy + Math.round(cardH * 0.23), {
          size: titleFs,
          align: 'left',
          color: '#e8d8cc',
          stroke: PALETTE.outline,
          fontFamily,
        });
        drawCrispText(ctx, item.val, textLeft, cy + Math.round(cardH * 0.54), {
          size: valFs,
          align: 'left',
          color: item.valCol,
          stroke: PALETTE.outline,
          fontFamily,
        });
        drawCrispText(ctx, item.sub, textLeft, cy + Math.round(cardH * 0.82), {
          size: subFs,
          align: 'left',
          color: PALETTE.textMuted,
          stroke: PALETTE.outline,
          fontFamily,
        });
      }

      const footText = '本地个人战绩 · 实时保存至云档';
      drawCrispText(ctx, footText, lr.x + lr.w * 0.5, lr.y + lr.h - Math.round(noteH * 0.5) - 2, {
        size: Math.min(Math.round(clamp(11 * scale, 9, 12.5)), Math.max(8.5, Math.floor((lr.w - 20) / Math.max(10, footText.length * 0.95)))),
        color: PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      });
    } else {
      const entries = Array.isArray(board.entries) ? board.entries : [];
      if (entries.length === 0) {
        const msg =
          board.message ||
          (board.status === 'loading'
            ? '正在连接全服夜市荣誉榜...'
            : board.status === 'waiting-login'
            ? '登录抖音后可查看全服夜市荣誉榜'
            : board.status === 'offline'
            ? '当前离线预览 · 登录后可查看全服荣誉榜'
            : board.status === 'error'
            ? '榜单暂不可用 · 请稍后再试'
            : '暂未上榜 · 打完一晚即可冲榜!');
        drawCrispText(ctx, msg, lr.x + lr.w * 0.5, lr.y + lr.h * 0.46, {
          size: Math.min(Math.round(clamp(13.5 * scale, 11, 15.5)), Math.max(9.5, Math.floor((lr.w - 24) / Math.max(10, msg.length * 0.9)))),
          color: PALETTE.textMuted,
          stroke: PALETTE.outline,
          fontFamily,
        });
      } else {
        const maxRows = Math.min(8, entries.length);
        const rGap = 5;
        const rPad = 8;
        const rowH = Math.min(54, Math.floor((lr.h - rPad * 2 - rGap * (maxRows - 1)) / maxRows));
        for (let i = 0; i < maxRows; i++) {
          const e = entries[i];
          const ry = lr.y + rPad + i * (rowH + rGap);
          drawPixelPanel(ctx, lr.x + rPad, ry, lr.w - rPad * 2, rowH, {
            bg: e.isSelf ? '#2a3d32' : i === 0 ? '#4a3418' : i === 1 ? '#382f3b' : i === 2 ? '#3d2820' : '#2a1b24',
            border: e.isSelf ? PALETTE.mint : i === 0 ? PALETTE.gold : i === 1 ? '#d4d4e0' : i === 2 ? '#d48c54' : '#573d4a',
            borderSize: i < 3 || e.isSelf ? 2 : 1,
            dropShadow: false,
          });
          const rankX = lr.x + rPad + 22;
          drawCrispText(ctx, `#${e.rank}`, rankX, ry + rowH * 0.5 + 0.5, {
            size: Math.round(clamp(rowH * 0.38, 11, 15)),
            color: i === 0 ? PALETTE.gold : i === 1 ? '#eef2ff' : i === 2 ? '#ffba7a' : PALETTE.textMuted,
            stroke: PALETTE.outline,
            fontFamily,
          });
          const avSz = Math.min(rowH - 8, 32);
          drawSprite(ctx, e.avatarId || 'chef_idle', rankX + 18, ry + (rowH - avSz) * 0.5, avSz, avSz, assets);
          drawCrispText(ctx, `${e.plaqueName}  ★${e.reputationStars}`, rankX + 24 + avSz, ry + rowH * 0.5 + 0.5, {
            size: Math.round(clamp(rowH * 0.34, 10, 14)),
            align: 'left',
            color: e.isSelf ? '#a6ffc4' : PALETTE.cream,
            stroke: PALETTE.outline,
            fontFamily,
          });
          const scoreStr = tabDef.unit === '天' ? `${e.bestScore}天` : `¥${e.bestScore}`;
          drawCrispText(ctx, scoreStr, lr.x + lr.w - rPad - 12, ry + rowH * 0.5 + 0.5, {
            size: Math.round(clamp(rowH * 0.38, 11, 15)),
            align: 'right',
            color: PALETTE.gold,
            stroke: PALETTE.outline,
            fontFamily,
          });
        }
      }
    }
  }

  const closeBtn = modalBtns.find((b) => b.kind === 'close_leaderboard');
  if (closeBtn) {
    drawPixelPanel(ctx, closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, {
      bg: '#c4621c',
      border: PALETTE.gold,
      highlight: '#ffdf85',
      borderSize: 2,
    });
    drawCrispText(ctx, closeBtn.label, closeBtn.x + closeBtn.w * 0.5, closeBtn.y + closeBtn.h * 0.5 + 0.5, {
      size: Math.round(clamp(closeBtn.h * 0.36, 12.5, 16)),
      color: PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }
}

// ==================== v4.0 终极版新视图：5 饮品装备升级 / 深夜料理研发台 / BOSS横幅 / 通关烟花庆典 / 今日挑战战报 / 键帽与手势覆层 ====================

function drawShopDrinksTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const dm = modalMeta.drinks;
  if (!dm) return;

  const ir = dm.infoRect;
  const eqCount = (state.equippedDrinks || DEFAULT_EQUIPPED_DRINKS).length;
  drawCrispText(ctx, `5款特调饮品 · 吧台装备 ${eqCount}/3 款 (每款可升Lv.5)`, ir.x + 2, ir.y + ir.h * 0.5, {
    size: Math.min(Math.round(clamp(12 * scale, 9.5, 13.5)), Math.max(8.5, Math.floor(ir.w / 22))),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });

  dm.rows.forEach(({ drink, rect: rr, isUnlocked, eqSlot }) => {
    const lv = (state.drinkLevels && state.drinkLevels[drink.id]) || 1;
    const isMax = lv >= MAX_DRINK_LEVEL;
    const cost = !isUnlocked ? drink.unlockCost : isMax ? 0 : drink.upgradeCosts[lv - 1];
    const canAct = !isMax && state.coins >= cost;
    const effPrice = getDrinkEffectivePrice(drink, lv);

    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: eqSlot >= 0 ? '#233b38' : isUnlocked ? '#31202c' : '#251822',
      border: eqSlot >= 0 ? drink.accent : canAct ? PALETTE.gold : '#593c48',
      highlight: eqSlot >= 0 ? drink.liquidHi : null,
      borderSize: 2,
      dropShadow: false,
    });

    const sprSz = Math.min(Math.round(rr.h * 0.72), Math.round(50 * scale));
    const sprX = rr.x + 8;
    const sprY = rr.y + Math.round((rr.h - sprSz) * 0.5);
    if (!isUnlocked) syncGlobalAlpha(ctx, 0.6);
    drawSprite(ctx, drink.spriteKey, sprX, sprY, sprSz, sprSz, assets);
    if (!isUnlocked) syncGlobalAlpha(ctx, 1);

    const tx = sprX + sprSz + 10;
    const refBtn = modalBtns.find((b) => b.id === (isUnlocked ? `upgrade_drink_${drink.id}` : `unlock_drink_${drink.id}`));
    const availW = Math.max(76, (refBtn ? refBtn.x : rr.x + rr.w - 115) - tx - 6);

    const titleStr = eqSlot >= 0 ? `${drink.name} [吧台${eqSlot + 1}]` : drink.name;
    drawCrispText(ctx, titleStr, tx, rr.y + rr.h * 0.24, {
      size: Math.min(Math.round(clamp(rr.h * 0.19, 10, 14.5)), Math.max(9, Math.floor(availW / Math.max(6, titleStr.length * 0.9)))),
      align: 'left',
      color: eqSlot >= 0 ? '#fff6c2' : PALETTE.textLight,
      stroke: PALETTE.outline,
      fontFamily,
    });
    const priceStr = isUnlocked ? `Lv.${lv}/${MAX_DRINK_LEVEL} · 单杯¥${effPrice}` : `基础价¥${drink.price} · 未解锁`;
    drawCrispText(ctx, priceStr, tx, rr.y + rr.h * 0.54, {
      size: Math.round(clamp(rr.h * 0.16, 9, 12.5)),
      align: 'left',
      color: PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, drink.perkDesc || '', tx, rr.y + rr.h * 0.81, {
      size: Math.min(Math.round(clamp(rr.h * 0.145, 8.5, 11.5)), Math.max(8, Math.floor(availW / Math.max(8, (drink.perkDesc || '').length * 0.9)))),
      align: 'left',
      color: drink.id === 'drink_plum' ? '#ff96a8' : drink.id === 'drink_sake' ? PALETTE.cyan : PALETTE.mint,
      stroke: PALETTE.outline,
      fontFamily,
    });

    if (!isUnlocked) {
      const ub = modalBtns.find((b) => b.id === `unlock_drink_${drink.id}`);
      if (ub) {
        drawPixelPanel(ctx, ub.x, ub.y, ub.w, ub.h, {
          bg: canAct ? '#b86218' : '#4a242b',
          border: canAct ? PALETTE.gold : '#8c444d',
          borderSize: 2,
          dropShadow: false,
        });
        drawCrispText(ctx, `解锁 ¥${cost}`, ub.x + ub.w * 0.5, ub.y + ub.h * 0.5 + 0.5, {
          size: Math.round(clamp(ub.h * 0.38, 9.5, 13)),
          color: canAct ? '#fff9cc' : '#ff99a2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    } else {
      const eb = modalBtns.find((b) => b.id === `equip_drink_${drink.id}`);
      const upb = modalBtns.find((b) => b.id === `upgrade_drink_${drink.id}`);
      if (eb) {
        drawPixelPanel(ctx, eb.x, eb.y, eb.w, eb.h, {
          bg: eqSlot >= 0 ? '#1d5438' : '#264d6e',
          border: eqSlot >= 0 ? PALETTE.mint : PALETTE.cyan,
          borderSize: 1,
          dropShadow: false,
        });
        drawCrispText(ctx, eqSlot >= 0 ? `已上吧台(${eqSlot + 1})` : '装备至吧台', eb.x + eb.w * 0.5, eb.y + eb.h * 0.5 + 0.5, {
          size: Math.round(clamp(eb.h * 0.42, 8.5, 11.5)),
          color: eqSlot >= 0 ? '#a6ffc4' : '#eefbff',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
      if (upb) {
        drawPixelPanel(ctx, upb.x, upb.y, upb.w, upb.h, {
          bg: isMax ? '#3b323d' : canAct ? '#2c7040' : '#4a242b',
          border: isMax ? '#7d6c80' : canAct ? PALETTE.gold : '#8c444d',
          borderSize: 2,
          dropShadow: false,
        });
        const uStr = isMax ? '已满级 Lv.5' : `升级Lv.${lv + 1} ¥${cost}`;
        drawCrispText(ctx, uStr, upb.x + upb.w * 0.5, upb.y + upb.h * 0.5 + 0.5, {
          size: Math.min(Math.round(clamp(upb.h * 0.42, 8.5, 11.5)), Math.max(8, Math.floor((upb.w - 6) / Math.max(5, uStr.length * 0.68)))),
          color: isMax ? PALETTE.textMuted : canAct ? '#fff9cc' : '#ff99a2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    }
  });
}

function drawShopLabTab(ctx, state, layout, assets, fontFamily) {
  const { modalBtns, modalMeta, scale } = layout;
  const lm = modalMeta.lab;
  if (!lm) return;

  const sel = state.labSelection || { baseId: LAB_BASES[0].id, sauceId: LAB_SAUCES[0].id, toppingId: LAB_TOPPINGS[0].id };
  const preview = evaluateLabRecipe(sel.baseId, sel.sauceId, sel.toppingId);
  const customCount = (state.customDishes || []).length;
  const canCraft = customCount < MAX_CUSTOM_DISHES && state.coins >= LAB_CRAFT_COST;

  // 1. 顶部实时配方合成预览（主菜 + lab_* 像素叠图 + S/A/B 风味相性评估）
  const pr = lm.previewRect;
  drawPixelPanel(ctx, pr.x, pr.y, pr.w, pr.h, {
    bg: preview.rank === 'S' ? '#422c18' : '#2d1c2e',
    border: preview.rank === 'S' ? PALETTE.gold : preview.rank === 'A' ? PALETTE.cyan : '#8c6b82',
    highlight: preview.rank === 'S' ? '#fff2a6' : null,
    borderSize: 2,
    dropShadow: false,
  });

  const pSz = Math.min(pr.h - 10, Math.round(52 * scale));
  const pX = pr.x + 8;
  const pY = pr.y + Math.round((pr.h - pSz) * 0.5);
  drawGlowStamp(ctx, preview.rank === 'S' ? 'gold' : 'amber', pX + pSz * 0.5, pY + pSz * 0.5, pSz * 0.72, 0.28);
  drawCompositeDish(ctx, preview, pX, pY, pSz, pSz, assets);

  const craftBtn = modalBtns.find((b) => b.id === 'btn_lab_craft');
  const tx = pX + pSz + 10;
  const availW = Math.max(80, (craftBtn ? craftBtn.x : pr.x + pr.w - 110) - tx - 6);
  const rankCol = preview.rank === 'S' ? PALETTE.gold : preview.rank === 'A' ? PALETTE.cyan : PALETTE.mint;
  drawCrispText(ctx, `[${preview.rank}级] ${preview.defaultName}`, tx, pr.y + pr.h * 0.26, {
    size: Math.min(Math.round(clamp(pr.h * 0.2, 10, 14)), Math.max(9, Math.floor(availW / Math.max(7, preview.defaultName.length + 3)))),
    align: 'left',
    color: rankCol,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `预估¥${preview.price} · ${(preview.cookMs / 1000).toFixed(1)}s`, tx, pr.y + pr.h * 0.56, {
    size: Math.round(clamp(pr.h * 0.16, 8.5, 12)),
    align: 'left',
    color: PALETTE.cream,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, preview.perkDesc, tx, pr.y + pr.h * 0.82, {
    size: Math.min(Math.round(clamp(pr.h * 0.145, 8, 11)), Math.max(8, Math.floor(availW / Math.max(8, preview.perkDesc.length * 0.9)))),
    align: 'left',
    color: PALETTE.mint,
    stroke: PALETTE.outline,
    fontFamily,
  });

  if (craftBtn) {
    drawPixelPanel(ctx, craftBtn.x, craftBtn.y, craftBtn.w, craftBtn.h, {
      bg: customCount >= MAX_CUSTOM_DISHES ? '#3b323d' : canCraft ? '#b86214' : '#4a242b',
      border: customCount >= MAX_CUSTOM_DISHES ? '#7d6c80' : canCraft ? PALETTE.gold : '#8c444d',
      highlight: canCraft ? '#ffe899' : null,
      borderSize: 2,
      dropShadow: false,
    });
    const cTxt = customCount >= MAX_CUSTOM_DISHES ? `已满${MAX_CUSTOM_DISHES}道` : `研发 ¥${LAB_CRAFT_COST}`;
    drawCrispText(ctx, cTxt, craftBtn.x + craftBtn.w * 0.5, craftBtn.y + craftBtn.h * 0.5 + 0.5, {
      size: Math.round(clamp(craftBtn.h * 0.34, 10, 13.5)),
      color: customCount >= MAX_CUSTOM_DISHES ? PALETTE.textMuted : canCraft ? '#fffbe0' : '#ff99a2',
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 2. 三排选择器（5 主料 × 5 灵魂汤酱 × 4 点睛配料 = 100 创意组合！）
  modalBtns.forEach((btn) => {
    if (btn.kind === 'lab_select_base' || btn.kind === 'lab_select_sauce' || btn.kind === 'lab_select_topping') {
      const isSel =
        (btn.kind === 'lab_select_base' && sel.baseId === btn.targetId) ||
        (btn.kind === 'lab_select_sauce' && sel.sauceId === btn.targetId) ||
        (btn.kind === 'lab_select_topping' && sel.toppingId === btn.targetId);
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: isSel ? '#8f4718' : '#2e1d29',
        border: isSel ? PALETTE.gold : '#5c404f',
        highlight: isSel ? '#ffe899' : null,
        borderSize: isSel ? 2 : 1,
        dropShadow: false,
        rivets: false,
      });
      drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
        size: Math.min(Math.round(clamp(btn.h * 0.36, 9, 12)), Math.max(8, Math.floor((btn.w - 4) / Math.max(2.5, btn.label.length * 0.95)))),
        color: isSel ? '#fffbe0' : PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  });

  // 3. 我的自研私房菜（最多 6 道，可直接上架营业，全 8 员工兼容！）
  drawCrispText(
    ctx,
    `我的自研私房菜 (${customCount}/${MAX_CUSTOM_DISHES}) · 100种创意组合`,
    modalMeta.contentX + 2,
    lm.listTitleY,
    {
      size: Math.round(clamp(11.5 * scale, 9.5, 13)),
      align: 'left',
      color: PALETTE.gold,
      stroke: PALETTE.outline,
      fontFamily,
    }
  );

  if (lm.cards.length === 0) {
    const gr = lm.gridRect;
    drawPixelPanel(ctx, gr.x, gr.y, gr.w, gr.h, {
      bg: '#231622',
      border: '#573b4a',
      borderSize: 2,
      dropShadow: false,
    });
    drawCrispText(ctx, '选择主料+汤酱+配料，点击上方「研发」创造专属私房菜!', gr.x + gr.w * 0.5, gr.y + gr.h * 0.5, {
      size: Math.min(Math.round(clamp(12 * scale, 10, 13.5)), Math.max(9, Math.floor((gr.w - 16) / 24))),
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    return;
  }

  lm.cards.forEach(({ dish, rect: rr, isListed }) => {
    drawPixelPanel(ctx, rr.x, rr.y, rr.w, rr.h, {
      bg: isListed ? '#263830' : '#2e1c2a',
      border: isListed ? PALETTE.mint : dish.rank === 'S' ? PALETTE.gold : '#66455a',
      borderSize: 2,
      dropShadow: false,
      rivets: false,
    });
    const dSz = Math.min(Math.round(rr.h * 0.52), 34);
    drawCompositeDish(ctx, dish, rr.x + 5, rr.y + 4, dSz, dSz, assets);
    const tx2 = rr.x + dSz + 8;
    const avail2 = Math.max(40, rr.x + rr.w - tx2 - 4);
    drawCrispText(ctx, `${dish.name}`, tx2, rr.y + Math.round(rr.h * 0.2), {
      size: Math.min(Math.round(clamp(rr.h * 0.18, 9, 12.5)), Math.max(8, Math.floor(avail2 / Math.max(4, dish.name.length * 0.95)))),
      align: 'left',
      color: isListed ? '#a6ffc4' : PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, `${dish.rank}级 · ¥${dish.price}${isListed ? ' 在售' : ''}`, tx2, rr.y + Math.round(rr.h * 0.46), {
      size: Math.round(clamp(rr.h * 0.15, 8, 10.5)),
      align: 'left',
      color: dish.rank === 'S' ? PALETTE.gold : PALETTE.cyan,
      stroke: PALETTE.outline,
      fontFamily,
    });

    const mBtn = modalBtns.find((b) => b.id === `lab_menu_${dish.id}`);
    const rBtn = modalBtns.find((b) => b.id === `lab_ren_${dish.id}`);
    const dBtn = modalBtns.find((b) => b.id === `lab_del_${dish.id}`);
    [
      [mBtn, isListed ? '#52342c' : '#226e44', isListed ? '#d49a6a' : PALETTE.mint],
      [rBtn, '#382a54', PALETTE.cyan],
      [dBtn, '#5c1f29', PALETTE.coral],
    ].forEach(([b, bg, bd]) => {
      if (!b) return;
      drawPixelPanel(ctx, b.x, b.y, b.w, b.h, { bg, border: bd, borderSize: 1, compact: true, dropShadow: false });
      drawCrispText(ctx, b.label, b.x + b.w * 0.5, b.y + b.h * 0.5 + 0.5, {
        size: Math.round(clamp(b.h * 0.48, 8, 11)),
        color: PALETTE.cream,
        stroke: PALETTE.outline,
        fontFamily,
      });
    });
  });
}

function drawBossBanner(ctx, state, layout, assets, fontFamily) {
  const banner = state.bossBanner;
  if (!banner || !banner.boss) return;
  const boss = banner.boss;
  const { width, height, box, sw, scale } = layout;
  const t = clamp(banner.remainMs / Math.max(1, banner.totalMs), 0, 1);
  const alpha = t < 0.14 ? t / 0.14 : t > 0.9 ? (1 - t) / 0.1 : 1;

  const bh = Math.round(clamp(108 * scale, 84, 134));
  const by = Math.round(height * 0.34 - bh * 0.5);
  syncGlobalAlpha(ctx, clamp(alpha, 0, 1));
  syncFillStyle(ctx, 'rgba(14, 7, 16, 0.74)');
  ctx.fillRect(0, by - 6, width, bh + 12);

  drawPixelPanel(ctx, box.left + 8, by, sw - 16, bh, {
    bg: boss.bg || '#3d1c22',
    border: boss.accent || PALETTE.gold,
    highlight: '#fff6b8',
    borderSize: 3,
  });

  const mSz = Math.min(bh - 18, Math.round(64 * scale));
  const mx = box.left + 20;
  const my = by + Math.round((bh - mSz) * 0.5);
  drawGlowStamp(ctx, 'gold', mx + mSz * 0.5, my + mSz * 0.5, mSz * 0.9, 0.42 * alpha);
  drawSprite(ctx, boss.spriteKey, mx, my, mSz, mSz, assets);

  const tx = mx + mSz + 14;
  const availW = Math.max(120, box.right - 20 - tx);
  drawCrispText(ctx, boss.subtitle, tx, by + bh * 0.25, {
    size: Math.min(Math.round(clamp(12 * scale, 9.5, 14)), Math.max(8.5, Math.floor(availW / 16))),
    align: 'left',
    color: boss.accent || PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, boss.name, tx, by + bh * 0.54, {
    size: Math.min(Math.round(clamp(20 * scale, 15, 24)), Math.max(12, Math.floor(availW / Math.max(6, boss.name.length * 0.98)))),
    align: 'left',
    color: '#fffbe0',
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `${boss.bannerDesc}  [轻点跳过]`, tx, by + bh * 0.82, {
    size: Math.min(Math.round(clamp(10.5 * scale, 8.5, 12.5)), Math.max(8, Math.floor(availW / 24))),
    align: 'left',
    color: PALETTE.cream,
    stroke: PALETTE.outline,
    fontFamily,
  });
  syncGlobalAlpha(ctx, 1);
}

function drawPixelStarburst(ctx, cx, cy, radius, colorA, colorB, glowKind, phase, assets) {
  const pulse = 0.65 + 0.35 * Math.sin(phase);
  const r = Math.round(radius * (0.86 + 0.16 * pulse));
  drawGlowStamp(ctx, glowKind, cx, cy, r * 1.45, 0.38 * pulse);
  // 8 向像素礼花绽放射线（纯整数 fillRect，0 路径开销！）
  for (let d = 0; d < 8; d++) {
    const ang = (d / 8) * Math.PI * 2 + phase * 0.08;
    const c = d % 2 === 0 ? colorA : colorB;
    for (let step = 1; step <= 3; step++) {
      const dist = r * (step / 3);
      const px = Math.round(cx + Math.cos(ang) * dist);
      const py = Math.round(cy + Math.sin(ang) * dist);
      const sz = step === 3 ? 4 : step === 2 ? 3 : 2;
      syncGlobalAlpha(ctx, clamp(pulse * (0.45 + step * 0.18), 0, 1));
      syncFillStyle(ctx, step === 3 ? '#ffffff' : c);
      ctx.fillRect(px - Math.floor(sz * 0.5), py - Math.floor(sz * 0.5), sz, sz);
    }
  }
  syncGlobalAlpha(ctx, 1);
  drawSprite(ctx, 'fx_sparkle', Math.round(cx - 8), Math.round(cy - 8), 16, 16, assets);
}

function drawVictoryCelebrationModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, scale } = layout;
  const cx = modalRect.x + modalRect.w * 0.5;
  const t = state.timeSec || 0;
  const pad = 14;

  // 1. 顶部专属「礼花天幕」画幅：双侧缤纷像素烟花 + 柔光光晕 + 动态粒子礼花，绝不挡正文！
  const canopyX = modalRect.x + pad;
  const canopyY = modalRect.y + 12;
  const canopyW = modalRect.w - pad * 2;
  const canopyH = Math.round(clamp(108 * scale, 88, 134));
  drawPixelPanel(ctx, canopyX, canopyY, canopyW, canopyH, {
    bg: '#130b24',
    border: PALETTE.gold,
    highlight: '#fff2a6',
    borderSize: 2,
    dropShadow: false,
    rivets: false,
  });
  // 天幕星点与 4 朵缤纷像素烟花绽放（避开正中标题文字区）
  for (let s = 0; s < 14; s++) {
    const sx = canopyX + 10 + ((s * 67) % Math.max(20, canopyW - 20));
    const sy = canopyY + 8 + ((s * 31) % Math.max(20, canopyH - 16));
    syncGlobalAlpha(ctx, 0.35 + 0.55 * Math.abs(Math.sin(t * 2.5 + s)));
    syncFillStyle(ctx, s % 2 === 0 ? '#fff6c2' : '#9eeeff');
    ctx.fillRect(sx, sy, 2, 2);
  }
  syncGlobalAlpha(ctx, 1);
  const fwR = Math.round(clamp(26 * scale, 20, 34));
  drawPixelStarburst(ctx, canopyX + Math.round(canopyW * 0.11), canopyY + Math.round(canopyH * 0.30), fwR, '#ffd659', '#ff6ec7', 'gold', t * 3.1, assets);
  drawPixelStarburst(ctx, canopyX + Math.round(canopyW * 0.89), canopyY + Math.round(canopyH * 0.30), fwR, '#6cd9ff', '#5ee39a', 'cyan', t * 2.7 + 1.4, assets);
  drawPixelStarburst(ctx, canopyX + Math.round(canopyW * 0.08), canopyY + Math.round(canopyH * 0.76), Math.round(fwR * 0.68), '#ff6ec7', '#fff6b8', 'pink', t * 3.6 + 2.5, assets);
  drawPixelStarburst(ctx, canopyX + Math.round(canopyW * 0.92), canopyY + Math.round(canopyH * 0.76), Math.round(fwR * 0.68), '#5ee39a', '#ffd659', 'amber', t * 3.3 + 0.8, assets);
  if (state.v4Fx) {
    drawVictoryFireworks(ctx, state.v4Fx, { x: canopyX + 4, y: canopyY + 4, w: canopyW - 8, h: canopyH - 8 });
  }
  drawGlowStamp(ctx, 'gold', cx, canopyY + canopyH * 0.44, canopyW * 0.34, 0.28);

  drawCrispText(ctx, '★ 食神通关庆典 ★', cx, canopyY + Math.round(canopyH * 0.36), {
    size: Math.round(clamp(23 * scale, 18, 28)),
    color: '#fff6b8',
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `恭喜「${getDisplayShopName(state)}」制霸 12 夜巅峰大考!`, cx, canopyY + Math.round(canopyH * 0.72), {
    size: Math.min(Math.round(clamp(12.5 * scale, 10, 15)), Math.max(9.5, Math.floor((canopyW - 28) / 22))),
    color: PALETTE.mint,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 2. 4 枚 BOSS 美食大考金章陈列
  const medalY = canopyY + canopyH + 10;
  const mGap = 8;
  const mW = Math.floor((canopyW - mGap * 3) / 4);
  const mH = Math.round(clamp(88 * scale, 70, 106));
  const clearedSet = new Set(state.clearedBossDays || []);
  for (let i = 0; i < BOSS_EXAMS.length; i++) {
    const b = BOSS_EXAMS[i];
    const cleared = clearedSet.has(b.day);
    const mx = canopyX + i * (mW + mGap);
    drawPixelPanel(ctx, mx, medalY, mW, mH, {
      bg: cleared ? '#422c18' : '#241822',
      border: cleared ? PALETTE.gold : '#543c4a',
      highlight: cleared ? '#fff2a6' : null,
      borderSize: cleared ? 2 : 1,
      dropShadow: false,
      rivets: false,
    });
    const ic = Math.min(mW - 14, Math.round(mH * 0.52));
    if (cleared) drawGlowStamp(ctx, 'amber', mx + mW * 0.5, medalY + 8 + ic * 0.5, ic * 0.75, 0.22);
    if (!cleared) syncGlobalAlpha(ctx, 0.32);
    drawSprite(ctx, b.spriteKey, mx + (mW - ic) * 0.5, medalY + 8, ic, ic, assets);
    syncGlobalAlpha(ctx, 1);
    drawCrispText(ctx, b.badgeTitle, mx + mW * 0.5, medalY + mH - Math.round(13 * scale), {
      size: Math.min(Math.round(clamp(10 * scale, 8, 12)), Math.max(8, Math.floor((mW - 6) / 5.5))),
      color: cleared ? '#fff6b8' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 3. 紧凑高密 2×2 食神生涯战绩像素卡 + 无尽解锁金带（零大黑框留白！）
  const topBtnY = layout.modalMeta ? layout.modalMeta.topBtnY : modalRect.y + modalRect.h - 126;
  const ribbonH = Math.round(clamp(28 * scale, 24, 34));
  const ribbonY = topBtnY - ribbonH - 10;
  const gridY = medalY + mH + 10;
  const gridH = Math.max(96, ribbonY - gridY - 8);
  const gGap = 8;
  const cW = Math.floor((canopyW - gGap) / 2);
  const cH = Math.floor((gridH - gGap) / 2);

  const bestRev = Math.max(state.bestSingleDayRevenue || 0, state.bestScore || 0, state.dayCoins || 0);
  const repStars = computeReputationStars(state);
  const seenCnt = (state.seenCustomers || []).length;
  const branchCnt = (state.unlockedDistricts || ['harbor']).length;
  const victoryCards = [
    { icon: 'fx_trophy_gold', title: '主理人 · 口碑', val: `${state.chefName || '深夜掌柜'} ★${repStars}`, col: PALETTE.gold },
    { icon: 'fx_coin', title: '巅峰单晚营收', val: `¥${bestRev}`, col: PALETTE.mint },
    { icon: 'fx_heart', title: '累计客次 · 图鉴', val: `${state.servedTotal || 0}位 · ${seenCnt}/${CUSTOMERS.length}`, col: '#ff96b8' },
    { icon: 'fx_fever', title: '最高连击 · 分店', val: `×${state.maxComboEver || 0} · ${branchCnt}/4城`, col: PALETTE.cyan },
  ];
  for (let i = 0; i < victoryCards.length; i++) {
    const vc = victoryCards[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const vx = canopyX + col * (cW + gGap);
    const vy = gridY + row * (cH + gGap);
    drawPixelPanel(ctx, vx, vy, cW, cH, {
      bg: '#211321',
      border: vc.col,
      borderSize: 2,
      dropShadow: false,
      rivets: false,
    });
    const icSz = Math.min(Math.round(cH * 0.56), Math.round(30 * scale));
    const icX = vx + 8;
    drawSprite(ctx, vc.icon, icX, vy + Math.round((cH - icSz) * 0.5), icSz, icSz, assets);
    const txtX = icX + icSz + 8;
    const txtMaxW = Math.max(40, cW - (icSz + 22));
    drawCrispText(ctx, vc.title, txtX, vy + Math.round(cH * 0.31), {
      size: Math.min(Math.round(clamp(10.5 * scale, 8.5, 12.5)), Math.max(8, Math.floor(txtMaxW / 8))),
      align: 'left',
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, vc.val, txtX, vy + Math.round(cH * 0.69), {
      size: Math.min(Math.round(clamp(13.5 * scale, 10.5, 16)), Math.max(9, Math.floor(txtMaxW / Math.max(5, vc.val.length * 0.72)))),
      align: 'left',
      color: vc.col,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 无尽解锁金色荣耀条
  drawPixelPanel(ctx, canopyX, ribbonY, canopyW, ribbonH, {
    bg: '#1c2b3a',
    border: PALETTE.cyan,
    borderSize: 2,
    compact: true,
    dropShadow: false,
    rivets: false,
  });
  drawCrispText(ctx, '★ 已解锁大师无尽第 13 天+ · 欢迎冲击全服极限传奇! ★', cx, ribbonY + ribbonH * 0.5 + 0.5, {
    size: Math.min(Math.round(clamp(11.5 * scale, 9.5, 13.5)), Math.max(9, Math.floor((canopyW - 18) / 26))),
    color: '#c4f4ff',
    stroke: PALETTE.outline,
    fontFamily,
  });

  modalBtns.forEach((btn) => {
    const isPoster = btn.kind === 'poster_download';
    const isEndless = btn.kind === 'victory_start_endless';
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isPoster ? '#c4621c' : isEndless ? '#246b42' : '#4a3142',
      border: isPoster ? PALETTE.gold : isEndless ? PALETTE.mint : PALETTE.amber,
      highlight: isPoster ? '#fff2a6' : isEndless ? '#9ef5c0' : null,
      borderSize: 2,
    });
    drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.min(Math.round(clamp(btn.h * 0.34, 10.5, 15)), Math.max(9, Math.floor((btn.w - 14) / Math.max(6, btn.label.length * 0.85)))),
      color: '#fffbe0',
      stroke: PALETTE.outline,
      fontFamily,
    });
  });
}

function drawDailyReportModal(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, scale } = layout;
  const cx = modalRect.x + modalRect.w * 0.5;
  const res = state.dailyLastResult || {
    dateKey: state.dailyDateKey || '',
    score: state.dayCoins || 0,
    rank: 'B',
    served: state.dayServed || 0,
    perfectDrinks: state.dayPerfectDrinks || 0,
    maxCombo: state.dayMaxCombo || 0,
    isNewBest: false,
    bestScore: state.dayCoins || 0,
  };

  drawCrispText(ctx, '每日挑战战报', cx, modalRect.y + Math.round(30 * scale), {
    size: Math.round(clamp(20 * scale, 16, 24)),
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `全员同局挑战 · 日期 ${res.dateKey}`, cx, modalRect.y + Math.round(56 * scale), {
    size: Math.round(clamp(12 * scale, 9.5, 14)),
    color: PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 评级大徽章 + 2×2 详细战报卡片 + 评级进度条（视觉饱满零空洞！）
  const rankY = modalRect.y + Math.round(74 * scale);
  const rankH = Math.round(clamp(90 * scale, 72, 108));
  drawPixelPanel(ctx, modalRect.x + 16, rankY, modalRect.w - 32, rankH, {
    bg: res.rank === 'S' ? '#4a3116' : '#2b1c2c',
    border: res.rank === 'S' ? PALETTE.gold : res.rank === 'A' ? PALETTE.mint : PALETTE.cyan,
    highlight: '#fff2a6',
    borderSize: 3,
    dropShadow: false,
  });
  drawGlowStamp(ctx, res.rank === 'S' ? 'gold' : 'cyan', modalRect.x + 68, rankY + rankH * 0.5, 48, 0.32);
  drawCrispText(ctx, `${res.rank} 级`, modalRect.x + 68, rankY + rankH * 0.5, {
    size: Math.round(clamp(34 * scale, 26, 42)),
    color: res.rank === 'S' ? '#fff6a8' : res.rank === 'A' ? PALETTE.mint : PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `本局营收 ¥${res.score}${res.isNewBest ? '  ★新纪录!' : ''}`, modalRect.x + 124, rankY + rankH * 0.34, {
    size: Math.round(clamp(16 * scale, 12.5, 18)),
    align: 'left',
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `今日最高 ¥${res.bestScore} · 90秒全员同局挑战`, modalRect.x + 124, rankY + rankH * 0.72, {
    size: Math.min(Math.round(clamp(11.5 * scale, 9, 13)), Math.max(8.5, Math.floor((modalRect.w - 150) / 20))),
    align: 'left',
    color: PALETTE.cream,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 中间 2×2 挑战详情卡 + S/A/B 评级里程碑条
  const midTop = rankY + rankH + 12;
  const midBot = (layout.modalMeta ? layout.modalMeta.midBtnY : modalRect.y + modalRect.h - 130) - 12;
  const midH = Math.max(120, midBot - midTop);
  const barCardH = Math.round(clamp(midH * 0.25, 36, 52));
  const gridH = Math.max(80, midH - barCardH - 10);
  const gGap = 8;
  const gW = Math.floor((modalRect.w - 32 - gGap) / 2);
  const gH = Math.floor((gridH - gGap) / 2);
  const distCfg = DISTRICT_MAP[res.districtId || state.currentDistrict] || DISTRICTS[0];
  const weatherCfg = WEATHER_BY_DISTRICT[distCfg.id] || WEATHER_BY_DISTRICT.harbor;
  const detailCards = [
    { icon: 'fx_rank', title: '今日分店 · 天气', val: `${distCfg.shortName} · ${weatherCfg.name}`, col: distCfg.accent || PALETTE.cyan },
    { icon: 'fx_fever', title: '今日主题 · 鲜货', val: `${res.nightEventName || (state.nightEvent && state.nightEvent.name) || '炭火夜'}`, col: PALETTE.amber },
    { icon: 'chef_idle', title: '服务客次 · 完美杯', val: `${res.served}位 · ${res.perfectDrinks}杯`, col: PALETTE.mint },
    { icon: 'fx_trophy_gold', title: '最高连击 · 挑战日', val: `×${res.maxCombo} · ${res.dateKey || ''}`, col: PALETTE.gold },
  ];
  for (let i = 0; i < detailCards.length; i++) {
    const dc = detailCards[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx2 = modalRect.x + 16 + col * (gW + gGap);
    const cw2 = col === 1 ? modalRect.w - 32 - gW - gGap : gW;
    const cy2 = midTop + row * (gH + gGap);
    drawPixelPanel(ctx, cx2, cy2, cw2, gH, {
      bg: '#231624',
      border: dc.col,
      borderSize: 2,
      dropShadow: false,
      rivets: false,
    });
    const ic = Math.min(gH - 16, Math.round(32 * scale));
    drawSprite(ctx, dc.icon, cx2 + 10, cy2 + Math.round((gH - ic) * 0.5), ic, ic, assets);
    const tx = cx2 + ic + 18;
    const availW = Math.max(60, cx2 + cw2 - tx - 8);
    drawCrispText(ctx, dc.title, tx, cy2 + gH * 0.32, {
      size: Math.round(clamp(gH * 0.19, 9.5, 12.5)),
      align: 'left',
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, dc.val, tx, cy2 + gH * 0.68, {
      size: Math.min(Math.round(clamp(gH * 0.24, 11, 15.5)), Math.max(9.5, Math.floor(availW / Math.max(5, dc.val.length * 0.78)))),
      align: 'left',
      color: dc.col,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // S / A / B 评级进度条
  const barY = midTop + gridH + 10;
  drawPixelPanel(ctx, modalRect.x + 16, barY, modalRect.w - 32, barCardH, {
    bg: '#1c111e',
    border: '#664a6e',
    borderSize: 2,
    dropShadow: false,
    rivets: false,
  });
  const ratio = clamp((res.score || 0) / 1450, 0, 1);
  const bx = modalRect.x + 28;
  const bw = modalRect.w - 56;
  const bh = 8;
  const by = barY + barCardH - bh - 8;
  drawCrispText(ctx, `评级门槛：B ¥650  ·  A ¥1000  ·  S ¥1450`, cx, barY + Math.round((by - barY) * 0.54), {
    size: Math.round(clamp(11 * scale, 9, 13)),
    color: PALETTE.cream,
    stroke: PALETTE.outline,
    fontFamily,
  });
  syncFillStyle(ctx, '#120a14');
  ctx.fillRect(bx, by, bw, bh);
  syncFillStyle(ctx, res.rank === 'S' ? PALETTE.gold : res.rank === 'A' ? PALETTE.mint : PALETTE.cyan);
  ctx.fillRect(bx, by, Math.max(4, Math.round(bw * ratio)), bh);

  modalBtns.forEach((btn) => {
    const isPoster = btn.kind === 'poster_download';
    const isRetry = btn.kind === 'daily_retry';
    drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
      bg: isPoster ? '#b86214' : isRetry ? '#246b42' : '#4a3142',
      border: isPoster ? PALETTE.gold : isRetry ? PALETTE.mint : PALETTE.cyan,
      borderSize: 2,
    });
    drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5, {
      size: Math.round(clamp(btn.h * 0.36, 11, 15)),
      color: '#fffbe0',
      stroke: PALETTE.outline,
      fontFamily,
    });
  });
}

// PC 键盘快捷键可选键帽角标（键盘触发自动点亮，手机纯触控默认隐藏！）
function drawKeyBadge(ctx, label, x, y, fontFamily) {
  const w = label.length > 2 ? 36 : 18;
  const h = 15;
  drawPixelPanel(ctx, x, y, w, h, {
    bg: 'rgba(18, 12, 24, 0.90)',
    border: PALETTE.gold,
    borderSize: 1,
    compact: true,
    dropShadow: false,
  });
  drawCrispText(ctx, label, x + w * 0.5, y + h * 0.5 + 0.5, {
    size: label.length > 2 ? 8 : 9.5,
    color: '#fff6b8',
    stroke: PALETTE.outline,
    fontFamily,
  });
}

function drawKeyHintOverlays(ctx, state, layout, fontFamily) {
  if (!state || !state.settings || !state.settings.showKeyHints || layout.isCard) return;
  if (state.phase !== 'playing') return;
  for (let i = 0; i < layout.drinkBtns.length && i < KEY_HINTS_MAP.drinks.length; i++) {
    const b = layout.drinkBtns[i];
    drawKeyBadge(ctx, KEY_HINTS_MAP.drinks[i], b.x + 3, b.y + 3, fontFamily);
  }
  for (let i = 0; i < layout.dishBtns.length && i < KEY_HINTS_MAP.dishes.length; i++) {
    const b = layout.dishBtns[i];
    drawKeyBadge(ctx, KEY_HINTS_MAP.dishes[i], b.x + 3, b.y + 3, fontFamily);
  }
  for (let i = 0; i < layout.stoves.length && i < KEY_HINTS_MAP.stoves.length; i++) {
    const b = layout.stoves[i];
    drawKeyBadge(ctx, KEY_HINTS_MAP.stoves[i], b.x + 3, b.y + 3, fontFamily);
  }
  for (let i = 0; i < layout.refillBtns.length && i < KEY_HINTS_MAP.refills.length; i++) {
    const b = layout.refillBtns[i];
    drawKeyBadge(ctx, KEY_HINTS_MAP.refills[i], b.x + 3, b.y + 3, fontFamily);
  }
  if (layout.doorwayBtn) {
    drawKeyBadge(ctx, KEY_HINTS_MAP.doorway, layout.doorwayBtn.x + 3, layout.doorwayBtn.y + 3, fontFamily);
  }
  if (layout.feverBtn && state.feverReady && !state.feverActive) {
    drawKeyBadge(ctx, KEY_HINTS_MAP.fever, layout.feverBtn.x + layout.feverBtn.w - 39, layout.feverBtn.y + 4, fontFamily);
  }
}

// 真拖拽上餐与滑动擦桌实时视觉反馈
function drawGestureOverlays(ctx, state, layout, assets, fontFamily) {
  const g = state && state.gesture;
  if (!g || state.phase !== 'playing') return;

  // 1. 拖拽上餐：匹配座位亮金框 + 像素指引虚线 + 指针处半透明热菜精灵！
  if (g.drag && g.drag.active && g.drag.dishDef) {
    const dx = Math.round(g.drag.x);
    const dy = Math.round(g.drag.y);
    const pulse = 0.5 + 0.5 * Math.sin((state.timeSec || 0) * 14);

    for (let i = 0; i < layout.seats.length; i++) {
      const sr = layout.seats[i];
      const slot = state.seats[i];
      if (!slot || !slot.guest || slot.guest.status !== 'waiting') continue;
      if (!guestNeedsItemForRender(slot.guest, g.drag.dishId)) continue;
      const isHovered = g.drag.hoveredSeat === i;
      drawPixelPanel(ctx, sr.x, sr.y, sr.w, sr.h, {
        bg: isHovered ? 'rgba(94, 227, 154, 0.22)' : `rgba(255, 214, 89, ${0.10 + pulse * 0.12})`,
        border: isHovered ? PALETTE.mint : '#fff2a6',
        borderSize: isHovered ? 4 : 3,
        dropShadow: false,
        rivets: false,
      });
      // 像素指引虚线点（纯 fillRect，0 path 开销！）
      const steps = 8;
      for (let s = 1; s < steps; s++) {
        const px = Math.round(dx + ((sr.cx - dx) * s) / steps);
        const py = Math.round(dy + ((sr.cy - dy) * s) / steps);
        syncFillStyle(ctx, isHovered ? PALETTE.mint : PALETTE.gold);
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
      if (isHovered) {
        const pillW = Math.round(clamp(sr.w * 0.88, 66, 98));
        const pillH = Math.round(clamp(20 * layout.scale, 17, 24));
        const pillX = Math.round(sr.cx - pillW * 0.5);
        const hudBot = layout.hudRect ? layout.hudRect.y + layout.hudRect.h + 6 : layout.box.top + 38;
        const pillY = Math.max(hudBot, sr.y - pillH - 6);
        drawPixelPanel(ctx, pillX, pillY, pillW, pillH, {
          bg: 'rgba(18, 56, 36, 0.94)',
          border: PALETTE.mint,
          borderSize: 2,
          compact: true,
          dropShadow: false,
          rivets: false,
        });
        drawCrispText(ctx, '松手上菜!', sr.cx, pillY + pillH * 0.5 + 0.5, {
          size: Math.round(clamp(12 * layout.scale, 10, 14)),
          color: '#b8ffd2',
          stroke: PALETTE.outline,
          fontFamily,
        });
      }
    }

    if (g.drag.hoveredTrash && layout.trashBtn) {
      const tb = layout.trashBtn;
      drawPixelPanel(ctx, tb.x, tb.y, tb.w, tb.h, {
        bg: 'rgba(255, 75, 95, 0.26)',
        border: PALETTE.coral,
        borderSize: 3,
        dropShadow: false,
        rivets: false,
      });
    }

    const sz = Math.round(clamp(54 * layout.scale, 40, 68));
    drawGlowStamp(ctx, 'gold', dx, dy, sz * 0.72, 0.32);
    syncGlobalAlpha(ctx, 0.88);
    drawCompositeDish(ctx, g.drag.dishDef, dx - sz * 0.5, dy - sz * 0.5, sz, sz, assets);
    syncGlobalAlpha(ctx, 1);
  }

  // 2. 滑动擦桌水光星轨
  if (g.wipe && g.wipe.moved) {
    const wx = Math.round(g.wipe.x);
    const wy = Math.round(g.wipe.y);
    drawGlowStamp(ctx, 'cyan', wx, wy, 26, 0.35);
    drawSprite(ctx, 'fx_sparkle', wx - 10, wy - 10, 20, 20, assets);
  }
}

function drawFullOverlay(ctx, state, layout, assets, fontFamily) {
  const { modalRect, modalBtns, modalMeta, scale } = layout;
  if (!modalRect) return;

  // 一键拍店面全屏名片模式（完全替换画布，隐藏一切操作按键！）
  if (state.phase === 'photo') {
    drawPhotoModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  // 工作台调整模式：仅轻度压暗上方区域，下半屏工作台 100% 透亮实时预览！
  if (state.phase === 'layout_editor') {
    syncGlobalAlpha(ctx, 1);
    syncFillStyle(ctx, 'rgba(12, 8, 16, 0.38)');
    ctx.fillRect(0, 0, layout.width, Math.max(0, layout.counterY - 4));

    // 下方实时预览金边指示框
    const previewH = Math.max(40, layout.box.bottom - layout.counterY + 2);
    drawPixelPanel(ctx, layout.box.left + 2, layout.counterY - 2, layout.sw - 4, previewH, {
      bg: 'transparent',
      border: PALETTE.cyan,
      borderSize: 2,
      dropShadow: false,
    });

    drawPixelPanel(ctx, modalRect.x, modalRect.y, modalRect.w, modalRect.h, {
      bg: 'rgba(34, 21, 30, 0.94)',
      border: PALETTE.cyan,
      highlight: '#b8eeff',
      borderSize: 3,
    });
    drawLayoutEditorModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  syncGlobalAlpha(ctx, 1);
  syncFillStyle(ctx, 'rgba(12, 8, 16, 0.76)');
  ctx.fillRect(0, 0, layout.width, layout.height);

  // 食神通关庆典外围夜空背景也同时绽放礼花与光晕，拉满节庆氛围！
  if (state.phase === 'victory_celebration') {
    const t = state.timeSec || 0;
    const outerTopY = Math.max(36, Math.round(modalRect.y * 0.54));
    drawPixelStarburst(ctx, Math.round(layout.width * 0.16), outerTopY, Math.round(28 * scale), '#ffd659', '#ff6ec7', 'gold', t * 2.9 + 0.5, assets);
    drawPixelStarburst(ctx, Math.round(layout.width * 0.50), Math.max(28, outerTopY - 10), Math.round(24 * scale), '#6cd9ff', '#fff6b8', 'cyan', t * 3.4 + 1.9, assets);
    drawPixelStarburst(ctx, Math.round(layout.width * 0.84), outerTopY, Math.round(28 * scale), '#5ee39a', '#ffd659', 'pink', t * 2.6 + 2.7, assets);
    if (state.v4Fx) {
      drawVictoryFireworks(ctx, state.v4Fx);
    }
  }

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

  if (state.phase === 'settings') {
    drawSettingsModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  if (state.phase === 'update_notice') {
    drawUpdateNoticeModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  if (state.phase === 'journal') {
    drawJournalModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  if (state.phase === 'leaderboard') {
    drawLeaderboardModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  if (state.phase === 'victory_celebration') {
    drawVictoryCelebrationModal(ctx, state, layout, assets, fontFamily);
    return;
  }

  if (state.phase === 'daily_report') {
    drawDailyReportModal(ctx, state, layout, assets, fontFamily);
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
    const pendingDiv = state.pendingBranchDividend || 0;
    for (let bi = 0; bi < modalBtns.length; bi++) {
      const btn = modalBtns[bi];
      if (btn.kind !== 'shop_tab') continue;
      const active = btn.targetId === modalMeta.activeTab;
      const pressed = isBtnPressed(state, btn.id);
      const pShift = pressed ? 2 : 0;
      drawPixelPanel(ctx, btn.x, btn.y, btn.w, btn.h, {
        bg: active ? '#8f4718' : '#35222d',
        border: active ? PALETTE.gold : '#664552',
        highlight: active ? '#ffe28a' : null,
        borderSize: 2,
        dropShadow: false,
        pressed,
        rivets: false,
      });
      drawCrispText(ctx, btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 0.5 + pShift, {
        size: Math.round(clamp(btn.h * 0.4, 10, 13.5)),
        color: active ? '#fff8cc' : PALETTE.textMuted,
        stroke: PALETTE.outline,
        fontFamily,
      });
      if (btn.targetId === 'dex' && claimableCount > 0) {
        drawRedPulseBadge(ctx, `${claimableCount}`, btn.x + btn.w - 2, btn.y, scale * 0.8, state.timeSec, fontFamily);
      } else if (btn.targetId === 'branches' && pendingDiv > 0) {
        drawRedPulseBadge(ctx, '收租', btn.x + btn.w - 2, btn.y, scale * 0.78, state.timeSec, fontFamily);
      }
    }

    if (modalMeta.activeTab === 'expand') {
      drawShopExpandTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'staff') {
      drawShopStaffTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'dishes') {
      drawShopDishesTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'drinks') {
      drawShopDrinksTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'lab') {
      drawShopLabTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'dex') {
      drawShopDexTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'sourcing') {
      drawShopSourcingTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'decor') {
      drawShopDecorTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'branches') {
      drawShopBranchesTab(ctx, state, layout, assets, fontFamily);
    } else if (modalMeta.activeTab === 'days') {
      drawShopDaysTab(ctx, state, layout, assets, fontFamily);
    }

    const photoBtn = modalBtns.find((b) => b.id === 'shop_open_photo');
    if (photoBtn) {
      const pPress = isBtnPressed(state, photoBtn.id);
      const pShift = pPress ? 2 : 0;
      drawPixelPanel(ctx, photoBtn.x, photoBtn.y, photoBtn.w, photoBtn.h, {
        bg: '#284a6b',
        border: PALETTE.cyan,
        highlight: '#b8eeff',
        borderSize: 2,
        dropShadow: false,
        pressed: pPress,
      });
      const cSz = Math.min(18, Math.round(photoBtn.h * 0.48));
      drawSprite(ctx, 'fx_camera', photoBtn.x + 5, photoBtn.y + (photoBtn.h - cSz) * 0.5 + pShift, cSz, cSz, assets);
      drawCrispText(ctx, photoBtn.label, photoBtn.x + cSz + 3 + (photoBtn.w - cSz - 5) * 0.5, photoBtn.y + photoBtn.h * 0.5 + 0.5 + pShift, {
        size: Math.round(clamp(photoBtn.h * 0.34, 10, 14)),
        color: '#eefbff',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }

    const rankBtn = modalBtns.find((b) => b.id === 'shop_open_leaderboard');
    if (rankBtn) {
      const rPress = isBtnPressed(state, rankBtn.id);
      const rShift = rPress ? 2 : 0;
      drawPixelPanel(ctx, rankBtn.x, rankBtn.y, rankBtn.w, rankBtn.h, {
        bg: '#553063',
        border: PALETTE.purple,
        highlight: '#e3ccff',
        borderSize: 2,
        dropShadow: false,
        pressed: rPress,
      });
      const rSz = Math.min(18, Math.round(rankBtn.h * 0.48));
      drawSprite(ctx, 'fx_rank', rankBtn.x + 5, rankBtn.y + (rankBtn.h - rSz) * 0.5 + rShift, rSz, rSz, assets);
      drawCrispText(ctx, rankBtn.label, rankBtn.x + rSz + 3 + (rankBtn.w - rSz - 5) * 0.5, rankBtn.y + rankBtn.h * 0.5 + 0.5 + rShift, {
        size: Math.round(clamp(rankBtn.h * 0.34, 10, 14)),
        color: '#f8f0ff',
        stroke: PALETTE.outline,
        fontFamily,
      });
    }

    const closeBtn = modalBtns.find((b) => b.kind === 'close_shop');
    if (closeBtn) {
      const cPress = isBtnPressed(state, closeBtn.id);
      const cShift = cPress ? 2 : 0;
      drawPixelPanel(ctx, closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, {
        bg: '#c4621c',
        border: PALETTE.gold,
        highlight: '#ffdf85',
        borderSize: 2,
        pressed: cPress,
      });
      drawCrispText(ctx, closeBtn.label, closeBtn.x + closeBtn.w * 0.5, closeBtn.y + closeBtn.h * 0.5 + 0.5 + cShift, {
        size: Math.round(clamp(closeBtn.h * 0.36, 12.5, 16)),
        color: PALETTE.textLight,
        stroke: PALETTE.outline,
        fontFamily,
      });
    }
  }
}

// 统一核心渲染主入口（支持 precomputedLayout 零冗余复算 + CTX_GUARD 帧级状态去重 + 弹窗遮挡降载！）
export function renderGame(ctx, state, width, height, safeBox, assets, guideTarget, precomputedLayout) {
  if (!ctx || width <= 0 || height <= 0) return null;

  // 图集就绪后自动释放程序化精灵编译缓存，立省常驻堆内存
  if (
    assets &&
    assets.atlas &&
    assets.meta &&
    assets.meta.sprites &&
    (assets.atlas.width > 0 || assets.atlas.naturalWidth > 0) &&
    assets.atlas.complete !== false &&
    getCompiledSpriteCacheSize() > 0
  ) {
    clearCompiledSpriteCache();
  }

  const layout = precomputedLayout || computeLayout(state.mode, width, height, safeBox, state);
  const fontFamily = (assets && assets.fontFamily) || state.fontFamily || 'sans-serif';

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  resetCtxGuard(ctx);

  if (layout.isFull && state.phase === 'photo') {
    drawPhotoModal(ctx, state, layout, assets, fontFamily);
    ctx.restore();
    invalidateCtxGuard();
    return layout;
  }

  const modalOccluded = Boolean(
    layout.isFull &&
    (state.phase === 'paused' ||
      state.phase === 'settings' ||
      state.phase === 'day_summary' ||
      state.phase === 'shop' ||
      state.phase === 'update_notice' ||
      state.phase === 'leaderboard' ||
      state.phase === 'journal' ||
      state.phase === 'victory_celebration' ||
      state.phase === 'daily_report')
  );

  // 柔和整数像素微震屏（颠勺暴击 / 套餐满贯 / BOSS过关 / 满堂红引爆！）
  const shakeX = !modalOccluded && state.v4Fx ? Math.round(state.v4Fx.shakeX || 0) : 0;
  const shakeY = !modalOccluded && state.v4Fx ? Math.round(state.v4Fx.shakeY || 0) : 0;
  const hasShake = (shakeX !== 0 || shakeY !== 0) && typeof ctx.translate === 'function';
  if (hasShake) ctx.translate(shakeX, shakeY);

  const bgReady = drawBackground(ctx, state, layout, assets);
  if (!modalOccluded) {
    drawNightCycleAtmosphere(ctx, state, layout);
    if (state.v4Fx) drawWeatherFx(ctx, state.v4Fx, state, layout, assets);
  }
  drawLanternLighting(ctx, state, layout, assets, bgReady, fontFamily, modalOccluded);
  drawHud(ctx, state, layout, assets, fontFamily);
  drawDoorwayQueue(ctx, state, layout, assets, fontFamily);
  drawSeatsAndCustomers(ctx, state, layout, assets, fontFamily, guideTarget, modalOccluded);
  drawStaffActors(ctx, state, layout, assets, fontFamily, modalOccluded);
  drawChef(ctx, state, layout, assets, modalOccluded);
  drawSeatForegroundBadges(ctx, state, layout, assets, fontFamily);
  drawStaffNameplates(ctx, state, layout, fontFamily);
  drawCounterAndStoves(ctx, state, layout, assets, fontFamily, guideTarget, bgReady, modalOccluded);
  drawKitchenDeck(ctx, state, layout, assets, fontFamily, guideTarget, modalOccluded);

  if (layout.isFeed && layout.feedGuideRect) {
    drawFeedGuideStrip(ctx, state, layout, fontFamily);
  }

  if (!modalOccluded) {
    if (!state.bossBanner) {
      drawParticlesAndPopups(ctx, state, layout, assets, fontFamily);
    }
    if (state.v4Fx) drawFlyingCoins(ctx, state.v4Fx, assets, layout.isCard ? 0.72 : layout.scale);
    drawKeyHintOverlays(ctx, state, layout, fontFamily);
    drawGestureOverlays(ctx, state, layout, assets, fontFamily);
    drawBossBanner(ctx, state, layout, assets, fontFamily);
  }

  const isDraggingDish = Boolean(state.gesture && state.gesture.drag && state.gesture.drag.active);
  if (state.phase === 'playing' && guideTarget && !state.bossBanner && !isDraggingDish) {
    drawGuideArrow(ctx, state, layout, guideTarget, fontFamily);
  }

  if (hasShake) ctx.translate(-shakeX, -shakeY);

  if (
    layout.isFull &&
    (modalOccluded || state.phase === 'layout_editor')
  ) {
    drawFullOverlay(ctx, state, layout, assets, fontFamily);
    if (modalOccluded && state.phase !== 'photo' && state.popups.length > 0) {
      drawParticlesAndPopups(ctx, state, layout, assets, fontFamily, true);
    }
  }

  ctx.restore();
  invalidateCtxGuard();
  return layout;
}

// ==================== v4.0 独立 1080×1920 高清实体排档纪念海报渲染器（供一键下载 PNG！）====================

export function renderHighResPoster(targetCanvas, state, assets) {
  if (!targetCanvas) return null;
  const W = 1080;
  const H = 1920;
  let ctx = null;
  if (typeof targetCanvas.getContext === 'function') {
    if (targetCanvas.width !== W) targetCanvas.width = W;
    if (targetCanvas.height !== H) targetCanvas.height = H;
    ctx = targetCanvas.getContext('2d');
  } else if (typeof targetCanvas.fillRect === 'function') {
    ctx = targetCanvas;
  }
  if (!ctx) return null;

  const st = state || {};
  const fontFamily = (assets && assets.fontFamily) || st.fontFamily || 'sans-serif';
  const dist = DISTRICT_MAP[st.currentDistrict || 'harbor'] || DISTRICTS[0];
  const weather = WEATHER_BY_DISTRICT[dist.id] || WEATHER_BY_DISTRICT.harbor;
  const repStars = computeReputationStars(st);
  const shopName = getDisplayShopName(st);
  const chefName = st.chefName || '深夜掌柜';
  const bestRev = Math.max(st.bestSingleDayRevenue || 0, st.bestScore || 0, st.dayCoins || 0);
  const maxDay = Math.max(1, st.unlockedDay || st.day || 1);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  resetCtxGuard(ctx);

  // 1. 深邃星夜外框底色 + 华丽像素雕花漆金双层画框
  syncFillStyle(ctx, '#120b18');
  ctx.fillRect(0, 0, W, H);
  drawPixelPanel(ctx, 24, 24, W - 48, H - 48, {
    bg: '#1c1122',
    border: PALETTE.gold,
    highlight: '#fff2a6',
    borderSize: 6,
    dropShadow: false,
  });

  // 2. 顶部英雄舞台（当前分店 360×780 夜景 + 夜色 + 预烘暖灯柔光 + 挂灯 + 掌柜与全员合影）
  const stageX = 56;
  const stageY = 232;
  const stageW = W - 112;
  const stageH = 740;
  const posterLayout = {
    mode: 'full',
    width: W,
    height: H,
    box: { left: stageX, top: stageY, right: stageX + stageW, bottom: stageY + stageH },
    sw: stageW,
    sh: stageH,
    scale: 1.5,
    isCard: false,
    isFeed: false,
    isFull: true,
    diningY: stageY,
    counterY: stageY + Math.round(stageH * 0.78),
    deckY: stageY + stageH,
    hudRect: { x: stageX, y: stageY, w: stageW, h: 48 },
    queueRect: null,
  };

  // 绘制顶部标志与自定义大门头匾额
  drawCrispText(ctx, '《深夜像素排档 · 终极版 v4.0》排档纪念图', W * 0.5, 68, {
    size: 26,
    color: PALETTE.amber,
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawGlowStamp(ctx, 'gold', W * 0.5, 150, 260, 0.25);
  drawPixelPanel(ctx, 130, 96, W - 260, 114, {
    bg: '#381d16',
    border: PALETTE.gold,
    highlight: '#fff6b8',
    borderSize: 5,
  });
  drawCrispText(ctx, shopName, W * 0.5, 140, {
    size: Math.min(48, Math.max(28, Math.floor(720 / Math.max(4, shopName.length)))),
    color: '#fff6b8',
    stroke: PALETTE.outline,
    fontFamily,
  });
  drawCrispText(ctx, `主理人：${chefName}  ·  ${dist.name} (${weather.name})  ·  口碑 ★${repStars}`, W * 0.5, 188, {
    size: 21,
    color: dist.accent || PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });

  // 舞台背景（实景夜景裁切装框）
  drawPixelPanel(ctx, stageX - 6, stageY - 6, stageW + 12, stageH + 12, {
    bg: '#160e1c',
    border: '#a87448',
    highlight: '#ffd896',
    borderSize: 4,
    dropShadow: false,
  });
  const bg = assets && assets.bg;
  const bgReady = Boolean(bg && (bg.width > 0 || bg.naturalWidth > 0) && bg.complete !== false);
  if (bgReady) {
    const iw = bg.naturalWidth || bg.width;
    const ih = bg.naturalHeight || bg.height;
    ctx.drawImage(bg, 0, 0, iw, Math.round(ih * 0.62), stageX, stageY, stageW, stageH);
  } else {
    syncFillStyle(ctx, '#1c2142');
    ctx.fillRect(stageX, stageY, stageW, Math.round(stageH * 0.72));
    syncFillStyle(ctx, '#6b3e24');
    ctx.fillRect(stageX, stageY + Math.round(stageH * 0.72), stageW, Math.round(stageH * 0.28));
  }

  // 4 盏预烘柔光灯笼（经典灯笼复用背景原画只打柔光，自定义灯饰错位悬于窗间空位，绝不双重叠灯！）
  const eqLightId = (st.decorEquipped && st.decorEquipped.lighting) || 'light_classic';
  const hasCustomLight = eqLightId !== 'light_classic';
  const lightItem = DECOR_ITEM_MAP[eqLightId];
  const lightKey = lightItem ? lightItem.spriteKey : 'prop_lantern';
  const lxFracs = hasCustomLight && bgReady ? [0.233, 0.436, 0.564, 0.767] : [0.122, 0.344, 0.656, 0.878];
  for (let i = 0; i < lxFracs.length; i++) {
    const lx = Math.round(stageX + stageW * lxFracs[i]);
    const ly = stageY + 28;
    drawGlowStamp(ctx, dist.id === 'neon' ? (i % 2 === 0 ? 'pink' : 'cyan') : hasCustomLight && eqLightId === 'light_sakura' ? 'pink' : 'amber', lx, ly + 36, 118, 0.36);
    if (hasCustomLight || !bgReady) {
      drawSprite(ctx, lightKey, lx - 32, ly, 64, 64, assets);
    }
  }
  // 氛围星尘/萤火/落樱点缀
  const decoFxKey = dist.id === 'canal' ? 'fx_petal' : dist.id === 'harbor' ? 'fx_firefly' : 'fx_sparkle';
  for (let i = 0; i < 10; i++) {
    const fx = stageX + 60 + ((i * 97) % (stageW - 120));
    const fy = stageY + 120 + ((i * 67) % 240);
    drawSprite(ctx, decoFxKey, fx, fy, 20, 20, assets);
  }

  // 掌柜与全部在岗员工并排同框合影
  const cast = [{ key: 'chef_idle', name: chefName }];
  const hired = st.hiredStaff || [];
  for (let i = 0; i < hired.length; i++) {
    if (hired[i] && hired[i].assigned && STAFF_MAP[hired[i].id]) {
      cast.push({ key: hired[i].id, name: STAFF_MAP[hired[i].id].shortName || STAFF_MAP[hired[i].id].name });
    }
  }
  const cSz = Math.min(156, Math.floor((stageW - 100) / Math.max(1, cast.length) - 12));
  const cStep = Math.min(cSz + 26, Math.floor((stageW - 80) / Math.max(1, cast.length)));
  const cStart = Math.round(stageX + (stageW - (cStep * (cast.length - 1) + cSz)) * 0.5);
  const cStandY = stageY + stageH - cSz - 74;
  for (let i = 0; i < cast.length; i++) {
    const mx = cStart + i * cStep;
    drawContactShadow(ctx, mx + cSz * 0.5, cStandY + cSz - 4, cSz * 0.78, 12);
    drawSprite(ctx, cast[i].key, mx, cStandY, cSz, cSz, assets);
    const labelStr = String(cast[i].name || '');
    const pillW = Math.min(cStep + 14, Math.max(82, labelStr.length * 26 + 24));
    const pillH = 34;
    const pillX = Math.round(mx + cSz * 0.5 - pillW * 0.5);
    const pillY = cStandY + cSz + 8;
    drawPixelPanel(ctx, pillX, pillY, pillW, pillH, {
      bg: 'rgba(18, 10, 22, 0.90)',
      border: i === 0 ? PALETTE.gold : '#b08268',
      borderSize: 2,
      compact: true,
      dropShadow: false,
      rivets: false,
    });
    drawCrispText(ctx, labelStr, mx + cSz * 0.5, pillY + pillH * 0.5 + 0.5, {
      size: 22,
      color: i === 0 ? PALETTE.gold : PALETTE.cream,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 3. 中部：4 道招牌 / 自研私房菜金框陈列
  const dishSecY = stageY + stageH + 30;
  const dishSecH = 290;
  drawPixelPanel(ctx, stageX, dishSecY, stageW, dishSecH, {
    bg: '#261724',
    border: '#b87d48',
    highlight: '#ffe0a8',
    borderSize: 4,
  });
  drawCrispText(ctx, '镇店招牌 · 自研私房名菜', W * 0.5, dishSecY + 34, {
    size: 28,
    color: PALETTE.gold,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const menuIds = (st.activeMenuDishes && st.activeMenuDishes.length > 0 ? st.activeMenuDishes : DEFAULT_UNLOCKED_DISHES);
  const customList = st.customDishes || [];
  const showcaseDishes = [];
  for (let i = 0; i < customList.length && showcaseDishes.length < 4; i++) {
    showcaseDishes.push(customList[i]);
  }
  for (let i = 0; i < menuIds.length && showcaseDishes.length < 4; i++) {
    const d = resolveDishDef(menuIds[i], customList);
    if (d && showcaseDishes.indexOf(d) === -1) showcaseDishes.push(d);
  }
  const dGap = 18;
  const dPad = 24;
  const dCount = Math.max(1, showcaseDishes.length);
  const dW = Math.floor((stageW - dPad * 2 - dGap * (dCount - 1)) / dCount);
  const dY = dishSecY + 62;
  const dH = dishSecH - 82;
  for (let i = 0; i < showcaseDishes.length; i++) {
    const d = showcaseDishes[i];
    const dx = stageX + dPad + i * (dW + dGap);
    const gStar = (st.goldStars && st.goldStars[d.id]) || 0;
    const price = getDishEffectivePrice(d, (st.dishLevels && st.dishLevels[d.id]) || 1, gStar, customList);
    drawPixelPanel(ctx, dx, dY, dW, dH, {
      bg: d.isCustomLab ? '#362142' : '#332028',
      border: d.isCustomLab ? PALETTE.purple : PALETTE.gold,
      borderSize: 3,
      dropShadow: false,
    });
    const iconS = Math.min(110, dW - 36);
    const ix = dx + Math.round((dW - iconS) * 0.5);
    const iy = dY + 14;
    drawContactShadow(ctx, dx + dW * 0.5, iy + iconS - 4, iconS * 0.72, 8);
    drawCompositeDish(ctx, d, ix, iy, iconS, iconS, assets);
    drawCrispText(ctx, d.name, dx + dW * 0.5, dY + dH - 48, {
      size: Math.min(22, Math.floor((dW - 16) / Math.max(4, d.name.length))),
      color: '#fff6c2',
      stroke: PALETTE.outline,
      fontFamily,
    });
    const subTag = d.isCustomLab ? `私房${d.rank}级 · ¥${price}` : gStar > 0 ? `传说★${gStar} · ¥${price}` : `招牌 · ¥${price}`;
    drawCrispText(ctx, subTag, dx + dW * 0.5, dY + dH - 18, {
      size: 18,
      color: PALETTE.mint,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 4. 下中段：4 幕 BOSS 美食大考勋章陈列
  const bossSecY = dishSecY + dishSecH + 24;
  const bossSecH = 228;
  drawPixelPanel(ctx, stageX, bossSecY, stageW, bossSecH, {
    bg: '#231524',
    border: '#7d5678',
    borderSize: 3,
  });
  const clearedSet = new Set(st.clearedBossDays || []);
  const bossHead = st.campaignVictoryUnlocked
    ? '★ 四幕美食大考全制霸 · 食神殿堂勋章 ★'
    : `四幕美食大考荣誉勋章 (${clearedSet.size}/4)`;
  drawCrispText(ctx, bossHead, W * 0.5, bossSecY + 32, {
    size: 25,
    color: st.campaignVictoryUnlocked ? '#fff6a8' : PALETTE.cyan,
    stroke: PALETTE.outline,
    fontFamily,
  });
  const bGap = 18;
  const bPad = 24;
  const bW = Math.floor((stageW - bPad * 2 - bGap * 3) / 4);
  const bY = bossSecY + 58;
  const bH = bossSecH - 76;
  for (let i = 0; i < BOSS_EXAMS.length; i++) {
    const b = BOSS_EXAMS[i];
    const ok = clearedSet.has(b.day);
    const bx = stageX + bPad + i * (bW + bGap);
    drawPixelPanel(ctx, bx, bY, bW, bH, {
      bg: ok ? '#422c16' : '#1b111c',
      border: ok ? PALETTE.gold : '#4a3544',
      borderSize: 2,
      dropShadow: false,
    });
    if (!ok) syncGlobalAlpha(ctx, 0.28);
    drawSprite(ctx, b.spriteKey, bx + Math.round((bW - 84) * 0.5), bY + 12, 84, 84, assets);
    syncGlobalAlpha(ctx, 1);
    drawCrispText(ctx, b.badgeTitle, bx + bW * 0.5, bY + bH - 24, {
      size: 20,
      color: ok ? '#fff6b8' : PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 5. 底部经营数据总览（4 枚高对比像素大卡 + 底部落款）
  const statSecY = bossSecY + bossSecH + 24;
  const statSecH = 248;
  const stGap = 18;
  const stW = Math.floor((stageW - stGap) / 2);
  const stH = Math.floor((statSecH - stGap) / 2);
  const posterStats = [
    { icon: 'fx_coin', title: '最高单晚营收', val: `¥${bestRev}`, col: PALETTE.gold },
    { icon: 'fx_trophy_gold', title: '不眠营业天数', val: `第 ${maxDay} 天`, col: PALETTE.mint },
    { icon: 'fx_heart', title: '食客图鉴 · 累计客次', val: `${(st.seenCustomers || []).length}/${CUSTOMERS.length} · ${st.servedTotal || 0}位`, col: '#ff96b8' },
    { icon: 'fx_fever', title: '最高连击 · 口碑星级', val: `×${st.maxComboEver || 0} · ★${repStars}`, col: PALETTE.cyan },
  ];
  for (let i = 0; i < posterStats.length; i++) {
    const ps = posterStats[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const sx = stageX + col * (stW + stGap);
    const sy = statSecY + row * (stH + stGap);
    drawPixelPanel(ctx, sx, sy, stW, stH, {
      bg: '#2a1a28',
      border: ps.col,
      borderSize: 3,
      dropShadow: false,
    });
    drawSprite(ctx, ps.icon, sx + 22, sy + Math.round((stH - 58) * 0.5), 58, 58, assets);
    drawCrispText(ctx, ps.title, sx + 98, sy + Math.round(stH * 0.32), {
      size: 20,
      align: 'left',
      color: PALETTE.textMuted,
      stroke: PALETTE.outline,
      fontFamily,
    });
    drawCrispText(ctx, ps.val, sx + 98, sy + Math.round(stH * 0.68), {
      size: 28,
      align: 'left',
      color: ps.col,
      stroke: PALETTE.outline,
      fontFamily,
    });
  }

  // 底部典藏落款
  drawCrispText(ctx, '深夜灯火常亮 · 烟火永不打烊 · 深夜像素排档 终极版 v4.0', W * 0.5, H - 72, {
    size: 22,
    color: PALETTE.textMuted,
    stroke: PALETTE.outline,
    fontFamily,
  });

  ctx.restore();
  invalidateCtxGuard();
  return targetCanvas;
}
