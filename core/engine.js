// 深夜像素排档 2.5 — 双端唯一共享核心引擎（零平台耦合，纯 ESM）
// 完整深度模拟：内外同款核心(3饮+4菜系12菜自选6道上架+3补料+3~4灶+垃圾桶) + 12天特色关+无限无尽夜宵
// + 深度重平衡经济与每日日薪净利账本 + 每日5种夜市事件 + 满堂红狂热 + 每日支线目标
// + 暂停面板与默认有声开关 + 扩店(Lv.0→3) + 6设备(Lv.1→5) + 广告招人/8员工实景干活(含0.45s可见擦桌)/Lv.1→7陡峭培训
// + 30食客图鉴与10成就一键领奖 + v4全量云存档(兼容v2/v3)

import {
  DEFAULT_VIEWPORTS,
  TRIAL_CARRYOVER_COIN_CAP,
  MAX_ACTIVE_MENU_DISHES,
  MODE_PROFILES,
  PALETTE,
  REFILL_BOOST_MS,
  CLEAN_BOWL_MS,
  STAFF_WIPE_MS,
  CLEAN_BOWL_TIP,
  PERFECT_DRINK_MULT,
  FEVER_CONFIG,
  MATERIALS,
  MATERIAL_MAP,
  DRINK_MAP,
  CUISINES,
  DISHES,
  DISH_MAP,
  DEFAULT_UNLOCKED_DISHES,
  MAX_DISH_LEVEL,
  ORDER_ITEM_MAP,
  CUSTOMERS,
  CUSTOMER_MAP,
  NIGHT_EVENTS,
  getNightEventForDay,
  getDailyGoalForDay,
  WAVE_PHASES,
  DAYS,
  getDayConfig,
  SHOP_TIERS,
  UPGRADES,
  UPGRADE_MAP,
  AD_CAMPAIGNS,
  AD_CAMPAIGN_MAP,
  STAFF_POOL,
  STAFF_MAP,
  MAX_STAFF_LEVEL,
  getStaffStats,
  getStaffTrainCost,
  getDishEffectivePrice,
  DEX_MILESTONES,
  DEX_MILESTONE_MAP,
  ACHIEVEMENTS,
  ACHIEVEMENT_MAP,
  isAchievementCompleted,
  getGrowthBadgeInfo,
} from './config.js';
import { computeLayout, renderGame } from './renderer.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function inRect(x, y, r) {
  return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

// 确定性轻量 PRNG（无外部依赖，利于稳定测试与跨端一致手感）
function nextRand(state) {
  state.rng = (state.rng * 1664525 + 1013904223) >>> 0;
  return state.rng / 4294967296;
}

function createEmptyUpgrades() {
  return { stove: 0, jars: 0, dispenser: 0, curtain: 0, stools: 0, cookware: 0 };
}

function createDefaultDishLevels() {
  const map = {};
  for (let i = 0; i < DISHES.length; i++) {
    map[DISHES[i].id] = 1;
  }
  return map;
}

function computeStockCaps(upgrades) {
  const jarLv = (upgrades && upgrades.jars) || 0;
  const dispLv = (upgrades && upgrades.dispenser) || 0;
  return {
    cilantro: MATERIAL_MAP.cilantro.baseCap + jarLv,
    sauce: MATERIAL_MAP.sauce.baseCap + jarLv,
    keg: MATERIAL_MAP.keg.baseCap + dispLv,
  };
}

function createSeatSlot(index) {
  return { index, guest: null, dirtyBowl: null };
}

function createStoveSlot(index) {
  return { index, status: 'idle', dishId: null, progress: 0, elapsedMs: 0, durationMs: 2000 };
}

function createInitialRefills() {
  return {
    cilantro: {
      refilling: false,
      elapsedMs: 0,
      durationMs: MATERIAL_MAP.cilantro.refillMs,
      refillProgress: 0,
      boostCount: 0,
      particleTimerMs: 0,
      lastTapSec: -10,
      doneFlashSec: 0,
    },
    sauce: {
      refilling: false,
      elapsedMs: 0,
      durationMs: MATERIAL_MAP.sauce.refillMs,
      refillProgress: 0,
      boostCount: 0,
      particleTimerMs: 0,
      lastTapSec: -10,
      doneFlashSec: 0,
    },
    keg: {
      refilling: false,
      elapsedMs: 0,
      durationMs: MATERIAL_MAP.keg.refillMs,
      refillProgress: 0,
      boostCount: 0,
      particleTimerMs: 0,
      lastTapSec: -10,
      doneFlashSec: 0,
    },
  };
}

function createDailyGoalState(dayNumber, nightEvent) {
  const cfg = getDailyGoalForDay(dayNumber, nightEvent);
  return {
    ...cfg,
    progress: 0,
    completed: false,
    failed: false,
    notified: false,
  };
}

export function canAffordAnyGrowth(state) {
  return getGrowthBadgeInfo(state).show;
}

export function createRestaurantGame(options) {
  const opts = options || {};
  const mode = opts.mode === 'feed' || opts.mode === 'card' || opts.mode === 'full' ? opts.mode : 'full';
  const profile = MODE_PROFILES[mode] || MODE_PROFILES.full;
  const activeDrinks = profile.drinkIds.map((id) => DRINK_MAP[id]).filter(Boolean);
  const activeMaterials = profile.materialIds.map((id) => MATERIAL_MAP[id]).filter(Boolean);
  const onSfx = typeof opts.onSfx === 'function' ? opts.onSfx : null;
  const onToast = typeof opts.onToast === 'function' ? opts.onToast : null;
  const onSave = typeof opts.onSave === 'function' ? opts.onSave : null;
  const onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : null;

  const defaultVp = DEFAULT_VIEWPORTS[mode] || DEFAULT_VIEWPORTS.full;
  let viewportW = defaultVp.width;
  let viewportH = defaultVp.height;
  let viewportSafeBox = null;
  let lastLayout = null;
  let nextGuestUid = 1;
  let nextAssignSeq = 1;

  const baseUpgrades = createEmptyUpgrades();
  const initialCaps = computeStockCaps(baseUpgrades);
  const initEvent = getNightEventForDay(1);

  const state = {
    mode,
    fontFamily: opts.fontFamily || 'sans-serif',
    phase: 'playing', // 'playing' | 'paused' | 'day_summary' | 'shop'
    shopReturnPhase: 'playing',
    shopTab: 'expand', // 'expand' | 'staff' | 'dishes' | 'days' | 'dex'
    dishCuisineFilter: 'bbq', // 'bbq' | 'staple' | 'noodle' | 'seafood'
    staffPage: 0,
    achPage: 0,
    summaryTargetDay: 2,
    hasFullSave: mode === 'full',
    muted: false, // 默认声音开启！
    growthTipShown: false,
    rng: mode === 'card' ? 20261221 : mode === 'feed' ? 20261220 : 20261222,
    tickCount: 0,
    timeSec: 0,
    day: 1,
    unlockedDay: 1,
    dayStars: {},
    dayElapsedSec: 0,
    waveIndex: 0,
    lastPlayerActionSec: 0,

    // 经济与进度
    coins: 0,
    totalCoins: 0,
    bestScore: 0,
    servedCount: 0,
    servedTotal: 0,
    perfectDrinksTotal: 0,
    combo: 0,
    maxComboEver: 0,

    // 每日主题事件 / 满堂红狂热 / 每日支线小目标
    nightEvent: initEvent,
    dayEventBannerSec: 4.0,
    feverCharge: 0,
    feverActive: false,
    feverRemainMs: 0,
    feverCooldownMs: 0,
    feverTriggeredTotal: 0,
    dailyGoal: createDailyGoalState(1, initEvent),
    dayGoalBonus: 0,

    // 30 食客图鉴 & 10 经营成就
    seenCustomers: [],
    claimedDexMilestones: [],
    claimedAchievements: [],

    // 真实每日收支账本
    dayCoins: 0,
    dayBaseRevenue: 0,
    dayTips: 0,
    dayWageDue: 0,
    dayWagePaid: 0,
    dayNetProfit: 0,
    dayServed: 0,
    dayPerfectDrinks: 0,
    dayMaxCombo: 0,
    dayMissed: 0,

    // 店铺扩建 (Lv.0..3) 与 6 项深度设备升级 (Lv.0..5)
    shopTier: 0,
    upgrades: { ...baseUpgrades },

    // 4 大菜系 12 道菜解锁、研习强化 (Lv.1..5) 与今日上架菜单（上限 6 道）
    unlockedDishes: [...DEFAULT_UNLOCKED_DISHES],
    activeMenuDishes: [...DEFAULT_UNLOCKED_DISHES],
    dishLevels: createDefaultDishLevels(),

    // 广告招人 + 员工分工 + 培训
    activeAdId: null,
    dayFlowBonus: 0,
    dayVipBonus: 0,
    staffCandidates: ['staff_xiaomei', 'staff_aqiang'],
    hiredStaff: [], // [{ id, level, assigned }]
    staffActors: [], // 运行时在店里实景移动干活的员工角色

    // 垃圾桶丢弃模式
    trashMode: false,
    trashHintSec: 0,

    // 原材料库存（开局香菜故意 1/4，辣酱 2/4，茶桶 3/5）
    stockCap: { ...initialCaps },
    stock: {
      cilantro: MATERIAL_MAP.cilantro.startQty,
      sauce: MATERIAL_MAP.sauce.startQty,
      keg: MATERIAL_MAP.keg.startQty,
    },
    refills: createInitialRefills(),
    autoKegTimerMs: 0,

    // 座位、门口排队区、灶台、倒饮台、跑堂大厨
    seats: [createSeatSlot(0), createSeatSlot(1), createSeatSlot(2)],
    queue: [],
    maxQueue: SHOP_TIERS[0].maxQueue,
    stoves: [createStoveSlot(0), createStoveSlot(1), createStoveSlot(2)],
    pouring: {
      active: false,
      drinkId: null,
      level: 0,
      speed: 0.7,
      perfectMin: 0.72,
      perfectMax: 0.9,
      boosted: false,
    },
    readyDrink: null,

    chef: {
      xNorm: 0.75,
      targetXNorm: 0.75,
      facing: -1,
      moving: false,
      carryingOrderId: null,
      deliveries: [],
    },

    // 波次刷客控制 + 防撞脸新面孔轮换历史池（支持 30 位食客持续轮番亮相）
    scriptedStage: 0,
    spawnTimerMs: 1800,
    ambientTimerMs: 0,
    recentLeftCustomerIds: [],
    recentCustomerHistory: [],

    // 视觉特效池
    particles: [],
    popups: [],
    btnFlashes: {},
  };

  function getShopTierCfg() {
    return SHOP_TIERS[clamp(state.shopTier || 0, 0, SHOP_TIERS.length - 1)];
  }

  function sanitizeActiveMenuDishes() {
    const unlockedSet = new Set(state.unlockedDishes || DEFAULT_UNLOCKED_DISHES);
    const cleaned = [];
    const seen = new Set();
    const raw = Array.isArray(state.activeMenuDishes) ? state.activeMenuDishes : [];
    for (let i = 0; i < raw.length; i++) {
      const id = raw[i];
      if (DISH_MAP[id] && unlockedSet.has(id) && !seen.has(id)) {
        seen.add(id);
        cleaned.push(id);
        if (cleaned.length >= MAX_ACTIVE_MENU_DISHES) break;
      }
    }
    if (cleaned.length === 0) {
      const fallback = (state.unlockedDishes || DEFAULT_UNLOCKED_DISHES).slice(0, MAX_ACTIVE_MENU_DISHES);
      for (let i = 0; i < fallback.length; i++) {
        if (DISH_MAP[fallback[i]]) cleaned.push(fallback[i]);
      }
    }
    // 保持按 DISHES 顺序排列，让按钮位置稳定直观
    const activeSet = new Set(cleaned);
    state.activeMenuDishes = DISHES.map((d) => d.id).filter((id) => activeSet.has(id));
  }

  function getActiveDishes() {
    const ids = state.activeMenuDishes && state.activeMenuDishes.length > 0
      ? state.activeMenuDishes
      : DEFAULT_UNLOCKED_DISHES;
    return ids.slice(0, MAX_ACTIVE_MENU_DISHES).map((id) => DISH_MAP[id]).filter(Boolean);
  }

  function getAssignedStaffList() {
    return state.hiredStaff.filter((h) => h.assigned && STAFF_MAP[h.id]);
  }

  function computeScheduledDailyWage() {
    let total = 0;
    const assigned = getAssignedStaffList();
    for (let i = 0; i < assigned.length; i++) {
      const def = STAFF_MAP[assigned[i].id];
      if (def) total += def.dailyWage;
    }
    return total;
  }

  function syncShopCapacity() {
    const tierCfg = getShopTierCfg();
    state.maxQueue = tierCfg.maxQueue;

    // 同步座位数（3 -> 4，扩店立即生效且保留现有在座顾客）
    while (state.seats.length < tierCfg.seats) {
      state.seats.push(createSeatSlot(state.seats.length));
    }
    if (state.seats.length > tierCfg.seats) {
      state.seats.length = tierCfg.seats;
    }

    // 同步灶位数（3 -> 4，扩店立即生效且保留现有烹制灶位）
    while (state.stoves.length < tierCfg.stoves) {
      state.stoves.push(createStoveSlot(state.stoves.length));
    }
    if (state.stoves.length > tierCfg.stoves) {
      state.stoves.length = tierCfg.stoves;
    }

    // 确保上岗人数不超出当前店铺员工上限（绝不误清空合法 assigned: true！）
    let activeCount = 0;
    for (let i = 0; i < state.hiredStaff.length; i++) {
      if (state.hiredStaff[i].assigned) {
        activeCount += 1;
        if (activeCount > tierCfg.staffSlots) {
          state.hiredStaff[i].assigned = false;
        }
      }
    }
    syncStaffActors();
  }

  function getStaffShortName(def) {
    return (def && (def.shortName || def.name)) || '';
  }

  function getStaffRefillWorkTag(shortName, materialId) {
    if (materialId === 'cilantro') return `${shortName} 切香菜!`;
    if (materialId === 'sauce') return `${shortName} 熬辣酱!`;
    return `${shortName} 换茶桶!`;
  }

  function getStaffHomeX(index, total) {
    if (total <= 1) return 0.28;
    if (total === 2) return index === 0 ? 0.18 : 0.5;
    if (total === 3) return [0.12, 0.42, 0.7][index] || 0.42;
    return [0.08, 0.3, 0.52, 0.74][index] || clamp(0.1 + (index / Math.max(1, total - 1)) * 0.68, 0.08, 0.86);
  }

  function stoveXNorm(stoveIndex) {
    const n = state.stoves.length;
    if (n <= 1) return 0.4;
    return clamp(0.12 + (stoveIndex / (n - 1)) * 0.62, 0.1, 0.76);
  }

  function materialXNorm(materialId) {
    const matIdx = activeMaterials.findIndex((m) => m.id === materialId);
    return matIdx >= 0 ? clamp(0.18 + matIdx * 0.32, 0.15, 0.85) : 0.5;
  }

  function drinkXNorm(drinkId) {
    const drinkIdx = activeDrinks.findIndex((d) => d.id === drinkId);
    return drinkIdx >= 0 ? clamp(0.18 + drinkIdx * 0.32, 0.15, 0.85) : 0.5;
  }

  function syncStaffActors() {
    const assigned = getAssignedStaffList();
    const existingById = new Map(state.staffActors.map((a) => [a.id, a]));
    const nextActors = [];
    for (let i = 0; i < assigned.length; i++) {
      const h = assigned[i];
      const homeX = getStaffHomeX(i, assigned.length);
      const prev = existingById.get(h.id);
      if (prev) {
        prev.homeXNorm = homeX;
        prev.slotIndex = i;
        nextActors.push(prev);
      } else {
        nextActors.push({
          id: h.id,
          slotIndex: i,
          xNorm: homeX,
          targetXNorm: homeX,
          homeXNorm: homeX,
          facing: i % 2 === 0 ? 1 : -1,
          moving: false,
          action: 'idle', // 'idle' | 'clean' | 'wiping' | 'refill' | 'refilling_work' | 'brew_drink' | 'deliver' | 'cook_walk' | 'cook' | 'soothe' | 'soothe_done'
          actionTag: '',
          actionTimerMs: 0,
          wipeParticleMs: 0,
          prepParticleMs: 0,
          cooldownMs: 40 + i * 35,
          sootheTimerMs: 180 + i * 120,
          targetSeat: -1,
          targetMat: null,
          targetStove: -1,
          targetDishId: null,
          carryingOrderId: null,
          carryingGrade: 'good',
          spentKeg: false,
          brewArrived: false,
        });
      }
    }
    state.staffActors = nextActors;
  }

  function emitSfx(name) {
    if (state.muted) return;
    if (onSfx) onSfx(name);
  }

  function emitEvent(type, payload) {
    if (onEvent) onEvent(type, payload);
  }

  function emitToast(text, tone) {
    if (onToast && mode !== 'feed') {
      onToast(text, tone || 'info');
    }
  }

  function exportProgress() {
    const up = {};
    for (let i = 0; i < UPGRADES.length; i++) {
      const u = UPGRADES[i];
      up[u.id] = clamp(Math.floor(state.upgrades[u.id] || 0), 0, u.maxLevel);
    }
    const dishLevels = {};
    for (let i = 0; i < DISHES.length; i++) {
      const id = DISHES[i].id;
      dishLevels[id] = clamp(Math.floor(state.dishLevels[id] || 1), 1, MAX_DISH_LEVEL);
    }
    const dayStars = {};
    const starKeys = Object.keys(state.dayStars || {});
    for (let i = 0; i < starKeys.length; i++) {
      const k = starKeys[i];
      const v = clamp(Math.floor(state.dayStars[k] || 0), 1, 3);
      if (v > 0) dayStars[k] = v;
    }
    sanitizeActiveMenuDishes();
    return {
      version: 4,
      hasFullSave: Boolean(state.hasFullSave || state.mode === 'full'),
      coins: Math.max(0, Math.floor(state.coins)),
      totalCoins: Math.max(0, Math.floor(state.totalCoins)),
      day: Math.max(1, Math.floor(state.day)),
      unlockedDay: Math.max(1, Math.floor(state.unlockedDay)),
      dayStars,
      bestScore: Math.max(0, Math.floor(state.bestScore)),
      servedTotal: Math.max(0, Math.floor(state.servedTotal)),
      perfectDrinksTotal: Math.max(0, Math.floor(state.perfectDrinksTotal)),
      maxComboEver: Math.max(0, Math.floor(state.maxComboEver)),
      feverTriggeredTotal: Math.max(0, Math.floor(state.feverTriggeredTotal)),
      muted: Boolean(state.muted),
      shopTier: clamp(Math.floor(state.shopTier || 0), 0, SHOP_TIERS.length - 1),
      upgrades: up,
      unlockedDishes: [...state.unlockedDishes],
      activeMenuDishes: [...state.activeMenuDishes],
      dishLevels,
      staffCandidates: [...state.staffCandidates],
      hiredStaff: state.hiredStaff.map((h) => ({
        id: h.id,
        level: clamp(Math.floor(h.level || 1), 1, MAX_STAFF_LEVEL),
        assigned: Boolean(h.assigned),
      })),
      seenCustomers: [...state.seenCustomers],
      claimedDexMilestones: [...state.claimedDexMilestones],
      claimedAchievements: [...state.claimedAchievements],
      lastMode: state.mode,
      updatedTick: state.tickCount,
    };
  }

  function persistProgress() {
    if (onSave) {
      onSave(exportProgress());
    }
  }

  function importProgress(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;

    const incomingHasFull = Boolean(snapshot.hasFullSave || snapshot.lastMode === 'full');
    if (incomingHasFull) {
      state.hasFullSave = true;
    }

    if (typeof snapshot.coins === 'number' && Number.isFinite(snapshot.coins)) {
      let incomingCoins = Math.max(0, Math.floor(snapshot.coins));
      if (
        state.mode === 'full' &&
        !incomingHasFull &&
        (snapshot.lastMode === 'feed' || snapshot.lastMode === 'card')
      ) {
        incomingCoins = Math.min(incomingCoins, TRIAL_CARRYOVER_COIN_CAP);
      }
      state.coins = incomingCoins;
    }
    if (typeof snapshot.totalCoins === 'number' && Number.isFinite(snapshot.totalCoins)) {
      state.totalCoins = Math.max(state.coins, Math.floor(snapshot.totalCoins));
    }
    if (typeof snapshot.unlockedDay === 'number' && Number.isFinite(snapshot.unlockedDay)) {
      state.unlockedDay = Math.max(1, Math.min(999, Math.floor(snapshot.unlockedDay)));
    }
    if (typeof snapshot.day === 'number' && Number.isFinite(snapshot.day)) {
      state.day = Math.max(1, Math.min(state.unlockedDay, Math.floor(snapshot.day)));
    }
    if (snapshot.dayStars && typeof snapshot.dayStars === 'object') {
      const nextStars = {};
      for (const [k, v] of Object.entries(snapshot.dayStars)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
          nextStars[String(k)] = clamp(Math.floor(v), 1, 3);
        }
      }
      state.dayStars = nextStars;
    }
    if (typeof snapshot.bestScore === 'number' && Number.isFinite(snapshot.bestScore)) {
      state.bestScore = Math.max(0, Math.floor(snapshot.bestScore));
    }
    if (typeof snapshot.servedTotal === 'number' && Number.isFinite(snapshot.servedTotal)) {
      state.servedTotal = Math.max(0, Math.floor(snapshot.servedTotal));
    }
    if (typeof snapshot.perfectDrinksTotal === 'number' && Number.isFinite(snapshot.perfectDrinksTotal)) {
      state.perfectDrinksTotal = Math.max(0, Math.floor(snapshot.perfectDrinksTotal));
    }
    if (typeof snapshot.maxComboEver === 'number' && Number.isFinite(snapshot.maxComboEver)) {
      state.maxComboEver = Math.max(0, Math.floor(snapshot.maxComboEver));
    }
    if (typeof snapshot.feverTriggeredTotal === 'number' && Number.isFinite(snapshot.feverTriggeredTotal)) {
      state.feverTriggeredTotal = Math.max(0, Math.floor(snapshot.feverTriggeredTotal));
    }
    if (typeof snapshot.muted === 'boolean') {
      state.muted = snapshot.muted;
    }
    if (typeof snapshot.shopTier === 'number' && Number.isFinite(snapshot.shopTier)) {
      state.shopTier = clamp(Math.floor(snapshot.shopTier), 0, SHOP_TIERS.length - 1);
    }
    if (snapshot.upgrades && typeof snapshot.upgrades === 'object') {
      for (let i = 0; i < UPGRADES.length; i++) {
        const u = UPGRADES[i];
        if (typeof snapshot.upgrades[u.id] === 'number' && Number.isFinite(snapshot.upgrades[u.id])) {
          state.upgrades[u.id] = clamp(Math.floor(snapshot.upgrades[u.id]), 0, u.maxLevel);
        }
      }
    }
    if (Array.isArray(snapshot.unlockedDishes)) {
      const valid = new Set(DEFAULT_UNLOCKED_DISHES);
      snapshot.unlockedDishes.forEach((id) => {
        if (DISH_MAP[id]) valid.add(id);
      });
      state.unlockedDishes = DISHES.map((d) => d.id).filter((id) => valid.has(id));
    }
    if (Array.isArray(snapshot.activeMenuDishes)) {
      state.activeMenuDishes = snapshot.activeMenuDishes.filter((id) => Boolean(DISH_MAP[id]));
    } else {
      // 向下兼容 v2/v3 旧档：自动取已解锁前 6 道菜作为今日上架菜单
      state.activeMenuDishes = state.unlockedDishes.slice(0, MAX_ACTIVE_MENU_DISHES);
    }
    sanitizeActiveMenuDishes();

    if (snapshot.dishLevels && typeof snapshot.dishLevels === 'object') {
      for (let i = 0; i < DISHES.length; i++) {
        const id = DISHES[i].id;
        const lv = snapshot.dishLevels[id];
        if (typeof lv === 'number' && Number.isFinite(lv)) {
          state.dishLevels[id] = clamp(Math.floor(lv), 1, MAX_DISH_LEVEL);
        }
      }
    }
    if (Array.isArray(snapshot.hiredStaff)) {
      // 确保已先恢复 shopTier，再按当前扩店岗位上限还原在岗状态（绝不误截断！）
      const maxSlots = getShopTierCfg().staffSlots;
      const seen = new Set();
      const cleaned = [];
      let assignedSoFar = 0;
      for (let i = 0; i < snapshot.hiredStaff.length; i++) {
        const item = snapshot.hiredStaff[i];
        if (item && STAFF_MAP[item.id] && !seen.has(item.id)) {
          seen.add(item.id);
          const wantAssigned = typeof item.assigned === 'boolean'
            ? item.assigned
            : assignedSoFar < maxSlots;
          const finalAssigned = wantAssigned && assignedSoFar < maxSlots;
          if (finalAssigned) assignedSoFar += 1;
          cleaned.push({
            id: item.id,
            level: clamp(Math.floor(item.level || 1), 1, MAX_STAFF_LEVEL),
            assigned: finalAssigned,
            assignedOrder: finalAssigned ? nextAssignSeq++ : 0,
          });
        }
      }
      state.hiredStaff = cleaned;
    }
    if (Array.isArray(snapshot.staffCandidates)) {
      const hiredIds = new Set(state.hiredStaff.map((h) => h.id));
      const cands = [];
      for (let i = 0; i < snapshot.staffCandidates.length; i++) {
        const id = snapshot.staffCandidates[i];
        if (STAFF_MAP[id] && !hiredIds.has(id) && !cands.includes(id)) {
          cands.push(id);
        }
      }
      state.staffCandidates = cands;
    }
    if (Array.isArray(snapshot.seenCustomers)) {
      const seen = new Set();
      const list = [];
      for (let i = 0; i < snapshot.seenCustomers.length; i++) {
        const cid = snapshot.seenCustomers[i];
        if (CUSTOMER_MAP[cid] && !seen.has(cid)) {
          seen.add(cid);
          list.push(cid);
        }
      }
      state.seenCustomers = list;
    }
    if (Array.isArray(snapshot.claimedDexMilestones)) {
      state.claimedDexMilestones = Array.from(
        new Set(snapshot.claimedDexMilestones.filter((id) => Boolean(DEX_MILESTONE_MAP[id])))
      );
    }
    if (Array.isArray(snapshot.claimedAchievements)) {
      state.claimedAchievements = Array.from(
        new Set(snapshot.claimedAchievements.filter((id) => Boolean(ACHIEVEMENT_MAP[id])))
      );
    }

    state.stockCap = computeStockCaps(state.upgrades);
    state.stock.cilantro = clamp(state.stock.cilantro, 0, state.stockCap.cilantro);
    state.stock.sauce = clamp(state.stock.sauce, 0, state.stockCap.sauce);
    state.stock.keg = clamp(state.stock.keg, 0, state.stockCap.keg);
    syncShopCapacity();
    return true;
  }

  function getLayout() {
    if (!lastLayout) {
      lastLayout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    }
    return lastLayout;
  }

  function addPopup(text, x, y, color, big, opts) {
    const channel = (opts && opts.channel) || null;
    if (channel) {
      for (let i = state.popups.length - 1; i >= 0; i--) {
        if (state.popups[i].channel === channel) {
          state.popups.splice(i, 1);
        }
      }
    }
    const life = opts && typeof opts.life === 'number' ? opts.life : big ? 1.25 : 0.95;
    const vy = opts && typeof opts.vy === 'number' ? opts.vy : big ? -32 : -22;
    state.popups.push({
      text,
      x,
      y,
      vy,
      color: color || PALETTE.gold,
      big: Boolean(big),
      pill: Boolean(opts && opts.pill),
      channel,
      life,
      maxLife: life,
    });
    if (state.popups.length > 26) state.popups.shift();
  }

  // 厨房/补料/垃圾桶提示专用无遮挡锚点（落在上方留白木墙区，同频道互斥替换，绝不叠字！）
  function addKitchenBannerPopup(text, color, big, lifeOverride) {
    const layout = getLayout();
    const cx = layout.box.left + layout.sw * 0.5;
    const openTop = state.queue.length > 0
      ? layout.queueRect.y + layout.queueRect.h + 4
      : layout.diningY + 4;
    const seatTop = layout.seats && layout.seats[0] ? layout.seats[0].y - 4 : layout.counterY - 120;
    const gapH = seatTop - openTop;

    let x = cx;
    let y;
    let vy = -10;
    let life = typeof lifeOverride === 'number' ? lifeOverride : big ? 1.2 : 0.95;
    if (gapH >= 24) {
      const preferred = gapH > 100
        ? Math.min(seatTop - 52, openTop + Math.round(gapH * 0.5))
        : openTop + Math.round(gapH * 0.48);
      y = Math.max(openTop + 12, preferred);
    } else if (layout.isCard && state.queue.length > 0) {
      x = Math.round(layout.box.left + Math.max(44, (layout.queueRect.x - layout.box.left) * 0.5));
      y = Math.round(layout.queueRect.y + layout.queueRect.h * 0.5);
      vy = -6;
      life = typeof lifeOverride === 'number' ? lifeOverride : 0.8;
    } else {
      y = Math.round(layout.diningY + 14);
      vy = -8;
      life = typeof lifeOverride === 'number' ? lifeOverride : 0.85;
    }

    addPopup(text, x, y, color, Boolean(big), {
      channel: 'kitchen_banner',
      pill: true,
      vy,
      life,
    });
  }

  function addParticles(x, y, count, opts) {
    const color = (opts && opts.color) || PALETTE.gold;
    const speed = (opts && opts.speed) || 95;
    const size = (opts && opts.size) || 5;
    const gravity = opts && typeof opts.gravity === 'number' ? opts.gravity : 140;
    const life = (opts && opts.life) || 0.75;
    const spriteKey = (opts && opts.spriteKey) || null;
    const targetX = opts && typeof opts.targetX === 'number' ? opts.targetX : null;
    const targetY = opts && typeof opts.targetY === 'number' ? opts.targetY : null;

    for (let i = 0; i < count; i++) {
      const ang = nextRand(state) * Math.PI * 2;
      const spd = speed * (0.45 + nextRand(state) * 0.75);
      state.particles.push({
        x: x + (nextRand(state) - 0.5) * 12,
        y: y + (nextRand(state) - 0.5) * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (gravity > 0 ? 45 : 10),
        gravity,
        size: size * (0.8 + nextRand(state) * 0.45),
        color,
        spriteKey,
        targetX,
        targetY,
        arcLift: opts && typeof opts.arcLift === 'number' ? opts.arcLift : 0,
        life: life * (0.78 + nextRand(state) * 0.35),
        maxLife: life,
      });
    }
    if (state.particles.length > 150) {
      state.particles.splice(0, state.particles.length - 150);
    }
  }

  function flashButton(btnId, sec) {
    state.btnFlashes[btnId] = sec || 0.45;
  }

  function getDayCfg() {
    return getDayConfig(state.day);
  }

  function getWavePhase(elapsedSec) {
    const cycleSec = elapsedSec % 90;
    for (let i = 0; i < WAVE_PHASES.length; i++) {
      if (cycleSec >= WAVE_PHASES[i].startSec && cycleSec < WAVE_PHASES[i].endSec) {
        return { index: i, phase: WAVE_PHASES[i] };
      }
    }
    return { index: WAVE_PHASES.length - 1, phase: WAVE_PHASES[WAVE_PHASES.length - 1] };
  }

  function recordCustomerSpawned(customerId) {
    if (!customerId) return;
    if (!Array.isArray(state.recentCustomerHistory)) {
      state.recentCustomerHistory = [];
    }
    const idx = state.recentCustomerHistory.indexOf(customerId);
    if (idx >= 0) state.recentCustomerHistory.splice(idx, 1);
    state.recentCustomerHistory.push(customerId);
    while (state.recentCustomerHistory.length > 26) {
      state.recentCustomerHistory.shift();
    }
    // 自动收录至 30 位食客造访图鉴！
    if (CUSTOMER_MAP[customerId] && !state.seenCustomers.includes(customerId)) {
      state.seenCustomers.push(customerId);
      emitEvent('customer_discovered', { customerId, totalSeen: state.seenCustomers.length });
    }
  }

  function recordCustomerLeft(customerId) {
    if (!customerId) return;
    if (!Array.isArray(state.recentLeftCustomerIds)) {
      state.recentLeftCustomerIds = [];
    }
    const idx = state.recentLeftCustomerIds.indexOf(customerId);
    if (idx >= 0) state.recentLeftCustomerIds.splice(idx, 1);
    state.recentLeftCustomerIds.push(customerId);
    while (state.recentLeftCustomerIds.length > 6) {
      state.recentLeftCustomerIds.shift();
    }
  }

  // 防撞脸新面孔轮换选客（30 位全池）
  function pickUniqueCustomer(wantVip) {
    const activeIds = new Set();
    for (let i = 0; i < state.seats.length; i++) {
      if (state.seats[i] && state.seats[i].guest) {
        activeIds.add(state.seats[i].guest.customerId);
      }
    }
    for (let i = 0; i < state.queue.length; i++) {
      if (state.queue[i]) {
        activeIds.add(state.queue[i].customerId);
      }
    }
    const history = state.recentCustomerHistory || [];
    const recentLeftIds = new Set(state.recentLeftCustomerIds || []);
    const preferredPool = wantVip
      ? CUSTOMERS.filter((c) => c.isVip)
      : CUSTOMERS.filter((c) => !c.isVip);

    const preferredSet = new Set(preferredPool.map((c) => c.id));
    const prefHistory = history.filter((id) => preferredSet.has(id));
    const recentWindow = wantVip
      ? Math.max(1, preferredPool.length - 2)
      : Math.max(8, Math.min(18, preferredPool.length - 6));
    const recentPreferredIds = new Set(prefHistory.slice(-recentWindow));
    const recentAllIds = new Set(history.slice(-18));

    const tiers = [
      preferredPool.filter((c) => !activeIds.has(c.id) && !recentPreferredIds.has(c.id) && !recentLeftIds.has(c.id)),
      preferredPool.filter((c) => !activeIds.has(c.id) && !recentLeftIds.has(c.id)),
      preferredPool.filter((c) => !activeIds.has(c.id)),
      CUSTOMERS.filter((c) => !activeIds.has(c.id) && !recentAllIds.has(c.id)),
      CUSTOMERS.filter((c) => !activeIds.has(c.id)),
      CUSTOMERS,
    ];
    const pool = tiers.find((t) => t.length > 0) || CUSTOMERS;
    return pool[Math.floor(nextRand(state) * pool.length)];
  }

  function pickCustomerAndOrder(wavePhase, forcedCustomerId, forcedOrderId) {
    const dayCfg = getDayCfg();
    const tierCfg = getShopTierCfg();
    const ev = state.nightEvent || getNightEventForDay(state.day);
    const activeMenuList = getActiveDishes();

    let cust;
    if (forcedCustomerId && CUSTOMER_MAP[forcedCustomerId]) {
      cust = CUSTOMER_MAP[forcedCustomerId];
    } else {
      const vipBoost = (state.upgrades.curtain || 0) * 0.02 + (state.dayVipBonus || 0) + (ev.vipBoost || 0);
      const wantVip = nextRand(state) < dayCfg.vipChance + vipBoost;
      cust = pickUniqueCustomer(wantVip);
    }
    recordCustomerSpawned(cust.id);

    let orderId = forcedOrderId;
    if (!orderId || !ORDER_ITEM_MAP[orderId]) {
      const baseDrinkRatio = typeof dayCfg.drinkRatioBias === 'number'
        ? (wavePhase.drinkRatio + dayCfg.drinkRatioBias) * 0.5
        : wavePhase.drinkRatio;
      const effDrinkRatio = clamp(baseDrinkRatio + (ev.drinkRatioBoost || 0), 0.18, 0.72);
      const wantDrink = nextRand(state) < effDrinkRatio;
      const candidates = wantDrink ? activeDrinks : activeMenuList;

      if (!wantDrink && ev.cuisineBonus) {
        const hotDishes = candidates.filter((d) => d.cuisine === ev.cuisineBonus);
        if (hotDishes.length > 0 && nextRand(state) < 0.52) {
          orderId = hotDishes[Math.floor(nextRand(state) * hotDishes.length)].id;
        }
      }
      if (!orderId) {
        const favCandidates = candidates.filter((item) => cust.favorites.includes(item.id));
        const list = favCandidates.length > 0 && nextRand(state) < 0.72 ? favCandidates : candidates;
        orderId = list[Math.floor(nextRand(state) * list.length)].id;
      }
    }

    const stoolsBonus = 1 + (state.upgrades.stools || 0) * 0.12;
    const tierPatienceBonus = 1 + (tierCfg.patienceBonus || 0);
    const basePatience =
      cust.patienceSec *
      dayCfg.patienceScale *
      stoolsBonus *
      tierPatienceBonus *
      (state.mode === 'card' ? 1.06 : 1.0);

    return {
      uid: nextGuestUid++,
      customerId: cust.id,
      orderId,
      status: 'waiting',
      patienceMs: basePatience * 1000,
      maxPatienceMs: basePatience * 1000,
      queueWaitMs: 0,
      eatMs: 0,
      enterAnim: 1.0,
      hasOrderedSecond: false,
    };
  }

  function seatFromQueue() {
    if (state.queue.length === 0) return false;
    const emptySeat = state.seats.find((s) => !s.guest && !s.dirtyBowl);
    if (!emptySeat) return false;
    const guest = state.queue.shift();
    guest.enterAnim = 1.0;
    guest.queueWaitMs = 0;
    emptySeat.guest = guest;
    tryAutoServeReadyDrink(emptySeat.index);
    return true;
  }

  function spawnGuest(forcedCustomerId, forcedOrderId, preferredSeatIdx) {
    const { phase } = getWavePhase(state.dayElapsedSec);
    const guest = pickCustomerAndOrder(phase, forcedCustomerId, forcedOrderId);

    let targetSeat = null;
    if (
      typeof preferredSeatIdx === 'number' &&
      state.seats[preferredSeatIdx] &&
      !state.seats[preferredSeatIdx].guest &&
      !state.seats[preferredSeatIdx].dirtyBowl
    ) {
      targetSeat = state.seats[preferredSeatIdx];
    } else {
      targetSeat = state.seats.find((s) => !s.guest && !s.dirtyBowl);
    }

    if (targetSeat) {
      targetSeat.guest = guest;
      tryAutoServeReadyDrink(targetSeat.index);
      emitEvent('guest_seated', { seatIndex: targetSeat.index, customerId: guest.customerId, orderId: guest.orderId });
      return true;
    }

    if (state.queue.length < state.maxQueue) {
      state.queue.push(guest);
      emitEvent('guest_queued', { queueLength: state.queue.length, customerId: guest.customerId });
      return true;
    }
    return false;
  }

  function seatXNorm(seatIndex) {
    const n = state.seats.length;
    if (n <= 1) return 0.5;
    return clamp(seatIndex / (n - 1), 0, 1);
  }

  function isSeatBeingServed(seatIndex) {
    if (state.chef.deliveries.some((d) => d.seatIndex === seatIndex)) return true;
    for (let i = 0; i < state.staffActors.length; i++) {
      const a = state.staffActors[i];
      if ((a.action === 'deliver' || a.action === 'brew_drink') && a.targetSeat === seatIndex) {
        return true;
      }
    }
    return false;
  }

  function dispatchChefServe(seatIndex, orderId, grade) {
    const seat = state.seats[seatIndex];
    if (!seat || !seat.guest || seat.guest.status !== 'waiting') return false;
    if (isSeatBeingServed(seatIndex)) return false;

    state.chef.deliveries.push({
      seatIndex,
      orderId,
      grade: grade || 'good',
    });
    return true;
  }

  function tryAutoServeReadyDrink(seatIndex) {
    if (!state.readyDrink) return false;
    const seat = state.seats[seatIndex];
    if (!seat || !seat.guest || seat.guest.status !== 'waiting') return false;
    if (seat.guest.orderId !== state.readyDrink.drinkId) return false;
    const rd = state.readyDrink;
    state.readyDrink = null;
    return dispatchChefServe(seatIndex, rd.drinkId, rd.grade);
  }

  function checkAndTriggerGrowthTip() {
    if (state.growthTipShown || state.mode !== 'full' || state.day > 2) return;
    if (state.phase !== 'playing') return;
    const badge = getGrowthBadgeInfo(state);
    if (badge.show) {
      state.growthTipShown = true;
      addKitchenBannerPopup('金币够啦! 点右上「扩店·招人」变强!', PALETTE.gold, true, 2.6);
      emitToast('金币够啦! 点右上「扩店·招人」变强!', 'info');
    }
  }

  function updateDailyGoalOnServe(orderDef, grade) {
    const goal = state.dailyGoal;
    if (!goal || goal.completed || goal.failed) return;
    if (goal.type === 'perfect_drinks' && grade === 'perfect') {
      goal.progress += 1;
    } else if (goal.type === 'hot_sales' && orderDef && orderDef.kind === 'dish') {
      const hasMatchingCuisine = goal.targetCuisine && getActiveDishes().some((d) => d.cuisine === goal.targetCuisine);
      if (!hasMatchingCuisine || orderDef.cuisine === goal.targetCuisine) {
        goal.progress += 1;
      }
    } else if (goal.type === 'max_combo') {
      goal.progress = Math.max(goal.progress, state.combo);
    } else if (goal.type === 'zero_missed') {
      goal.progress = state.dayServed;
    }

    if (goal.type !== 'zero_missed' && goal.progress >= goal.target) {
      goal.completed = true;
      if (!goal.notified) {
        goal.notified = true;
        addKitchenBannerPopup(`支线达标! 打烊领+¥${goal.reward}`, PALETTE.mint, true, 1.9);
        emitEvent('daily_goal_complete', { goalId: goal.id, reward: goal.reward });
      }
    }
  }

  function completeDelivery(delivery) {
    const seat = state.seats[delivery.seatIndex];
    if (!seat || !seat.guest || seat.guest.status !== 'waiting') return;

    const guest = seat.guest;
    const custDef = CUSTOMER_MAP[guest.customerId];
    const orderDef = ORDER_ITEM_MAP[delivery.orderId];
    const tierCfg = getShopTierCfg();
    const ev = state.nightEvent || getNightEventForDay(state.day);
    const layout = getLayout();
    const seatRect = layout.seats[delivery.seatIndex];
    const fxX = seatRect ? seatRect.cx : viewportW * 0.5;
    const fxY = seatRect ? seatRect.cy : viewportH * 0.35;

    state.combo += 1;
    if (state.combo > state.dayMaxCombo) state.dayMaxCombo = state.combo;
    if (state.combo > state.maxComboEver) state.maxComboEver = state.combo;

    // 满堂红狂热充能：普通上菜/出饮 +1，PERFECT 完美饮品 +2；满 15 点触发 9 秒狂热，冷却期内不蓄能！
    const feverThreshold = FEVER_CONFIG.triggerEnergy || FEVER_CONFIG.triggerCombo || 15;
    let feverJustTriggered = false;
    if (!state.feverActive && (state.feverCooldownMs || 0) <= 0) {
      const chargeGain = delivery.grade === 'perfect'
        ? (FEVER_CONFIG.perfectDrinkCharge || 2)
        : (FEVER_CONFIG.normalCharge || 1);
      state.feverCharge = Math.min(feverThreshold, (state.feverCharge || 0) + chargeGain);
      if (state.feverCharge >= feverThreshold) {
        state.feverActive = true;
        state.feverRemainMs = FEVER_CONFIG.durationMs;
        state.feverCooldownMs = 0;
        state.feverTriggeredTotal += 1;
        feverJustTriggered = true;
        emitSfx('perfect');
        addKitchenBannerPopup('满堂红狂热! 烹制+40% 小费+30%', '#ffdf6b', true, 2.2);
        addParticles(layout.box.left + layout.sw * 0.5, layout.diningY + 30, 12, {
          spriteKey: 'fx_fever',
          size: 20,
          speed: 140,
          gravity: 30,
          life: 0.9,
        });
        emitEvent('fever_start', { day: state.day, total: state.feverTriggeredTotal });
      }
    }

    // 1. 真实菜价计算：基础价 × 菜品研习Lv (+14%/级) × 招财暖帘 × 当日夜市主题事件溢价
    let baseUnitPrice = orderDef ? orderDef.price : 10;
    if (orderDef && orderDef.kind === 'dish') {
      baseUnitPrice = getDishEffectivePrice(orderDef.id, state.dishLevels[orderDef.id] || 1);
    }
    const curtainMult = 1 + (state.upgrades.curtain || 0) * 0.1;
    let eventPriceMult = 1.0;
    if (orderDef && orderDef.kind === 'drink' && ev.drinkBonus) {
      eventPriceMult = ev.priceMult || 1.35;
    } else if (orderDef && orderDef.kind === 'dish' && ev.cuisineBonus && orderDef.cuisine === ev.cuisineBonus) {
      eventPriceMult = ev.priceMult || 1.25;
    }
    const baseRevenue = Math.round(baseUnitPrice * curtainMult * eventPriceMult);

    // 2. 小费加成：VIP、完美倒饮 +35%、满堂红狂热 +30%、扩店 Lv.3 +25%、连击奖(探店夜×2)、名厨/迎宾 Lv.5 专精
    const vipExtraMult = custDef ? Math.max(0, custDef.tipMult - 1) : 0;
    const perfectExtraMult = delivery.grade === 'perfect' ? PERFECT_DRINK_MULT - 1 : 0;
    const feverExtraMult = state.feverActive ? FEVER_CONFIG.tipBonusMult : 0;
    const tierTipMult = tierCfg.tipBonus || 0;

    let staffTipMult = 0;
    const assigned = getAssignedStaffList();
    for (let i = 0; i < assigned.length; i++) {
      const stEntry = assigned[i];
      const slv = stEntry.level || 1;
      if (stEntry.id === 'staff_catgirl') {
        staffTipMult += slv >= 5 ? 0.14 : slv >= 3 ? 0.1 : 0.06;
      }
      if (stEntry.id === 'staff_ahao' && orderDef && orderDef.kind === 'dish') {
        staffTipMult += slv >= 5 ? 0.16 : slv >= 3 ? 0.12 : 0.08;
      }
      if (stEntry.id === 'staff_laozhou' && orderDef && orderDef.kind === 'drink') {
        staffTipMult += slv >= 5 ? 0.14 : slv >= 3 ? 0.1 : 0.06;
      }
      if (stEntry.id === 'staff_laodie') {
        staffTipMult += slv >= 5 ? 0.12 : slv >= 3 ? 0.08 : 0.05;
      }
    }

    const comboBase = Math.min(5, Math.max(0, state.combo - 1)) * (ev.comboTipMult || 1);
    const cookwareBonus = state.combo >= 2 ? (state.upgrades.cookware || 0) : 0;
    const tipAmount =
      Math.round(baseRevenue * (vipExtraMult + perfectExtraMult + feverExtraMult + tierTipMult + staffTipMult)) +
      Math.round(comboBase) +
      cookwareBonus;

    const earned = baseRevenue + tipAmount;

    state.coins += earned;
    state.totalCoins += earned;
    state.dayBaseRevenue += baseRevenue;
    state.dayTips += tipAmount;
    state.dayCoins += earned;
    if (state.dayCoins > state.bestScore) state.bestScore = state.dayCoins;

    state.servedCount += 1;
    state.servedTotal += 1;
    state.dayServed += 1;
    if (delivery.grade === 'perfect') {
      state.dayPerfectDrinks += 1;
      state.perfectDrinksTotal += 1;
    }

    updateDailyGoalOnServe(orderDef, delivery.grade);

    guest.status = 'eating';
    guest.eatMs = state.mode === 'card' ? 1800 : 2200;

    emitSfx('serve');
    emitSfx('coin');
    emitEvent('served', {
      seatIndex: delivery.seatIndex,
      orderId: delivery.orderId,
      grade: delivery.grade,
      baseRevenue,
      tipAmount,
      earned,
      combo: state.combo,
      isVip: Boolean(custDef && custDef.isVip),
      feverActive: state.feverActive,
      feverJustTriggered,
      byStaff: delivery.staffId || null,
    });

    const hudCoinX = layout.hudRect.x + 22;
    const hudCoinY = layout.hudRect.y + layout.hudRect.h * 0.5;
    addParticles(fxX, fxY - 12, custDef && custDef.isVip ? 6 : 4, {
      spriteKey: 'fx_coin',
      size: 16,
      speed: 85,
      gravity: 0,
      life: 0.72,
      targetX: hudCoinX,
      targetY: hudCoinY,
    });
    addParticles(fxX, fxY - 22, 3, {
      spriteKey: state.feverActive ? 'fx_fever' : 'fx_heart',
      size: 13,
      speed: 55,
      gravity: -35,
      life: 0.72,
    });

    const tag = state.feverActive
      ? `狂热! +¥${earned}`
      : delivery.grade === 'perfect'
      ? `完美! +¥${earned}`
      : custDef && custDef.isVip
      ? `VIP小费 +¥${earned}`
      : state.combo >= 3
      ? `连击×${state.combo} +¥${earned}`
      : `+¥${earned}`;
    addPopup(tag, fxX, fxY - 34, state.feverActive || delivery.grade === 'perfect' || (custDef && custDef.isVip) ? PALETTE.gold : PALETTE.mint, true);

    checkAndTriggerGrowthTip();
    persistProgress();
  }

  function finishPour(grade) {
    const p = state.pouring;
    if (!p.active) return;
    const drinkId = p.drinkId;
    p.active = false;
    p.drinkId = null;
    p.level = 0;
    p.boosted = false;

    const layout = getLayout();
    const px = layout.pourRect.x + layout.pourRect.w * 0.5;
    const py = layout.pourRect.y + layout.pourRect.h * 0.35;

    if (grade === 'perfect') {
      emitSfx('perfect');
      addParticles(px, py, 10, { spriteKey: 'fx_star', size: 15, speed: 120, gravity: 60, life: 0.7 });
      addPopup('完美出杯! +35%小费', px, py - 12, PALETTE.gold, true);
    } else {
      emitSfx('bell');
      addParticles(px, py, 6, { color: PALETTE.cyan, size: 5, speed: 80, gravity: 90, life: 0.55 });
      addPopup('好喝出杯!', px, py - 10, PALETTE.mint, false);
    }

    let bestSeatIdx = -1;
    let lowestPatience = Infinity;
    for (let i = 0; i < state.seats.length; i++) {
      const g = state.seats[i].guest;
      if (g && g.status === 'waiting' && g.orderId === drinkId && !isSeatBeingServed(i)) {
        if (g.patienceMs < lowestPatience) {
          lowestPatience = g.patienceMs;
          bestSeatIdx = i;
        }
      }
    }

    if (bestSeatIdx >= 0) {
      dispatchChefServe(bestSeatIdx, drinkId, grade);
    } else {
      state.readyDrink = { drinkId, grade, ttlMs: 8500 };
    }
    emitEvent('pour_finish', { drinkId, grade, autoDispatched: bestSeatIdx >= 0 });
  }

  function startDrinkPour(drinkId) {
    const drink = DRINK_MAP[drinkId];
    if (!drink) return { handled: false, action: null };

    if (state.pouring.active) {
      return lockActivePour();
    }

    const layout = getLayout();
    const btn = layout.drinkBtns.find((b) => b.targetId === drinkId);

    if (!profile.autoRefillKeg) {
      if ((state.stock.keg || 0) <= 0) {
        const kegTask = state.refills && state.refills.keg;
        const isKegRefilling = Boolean(kegTask && kegTask.refilling);
        emitSfx('warn');
        flashButton('btn_refill_keg', isKegRefilling ? 0.35 : 0.65);
        if (btn) flashButton(btn.id, 0.45);
        const msg = isKegRefilling ? MATERIAL_MAP.keg.processingLabel : MATERIAL_MAP.keg.emptyHint;
        addKitchenBannerPopup(msg, isKegRefilling ? MATERIAL_MAP.keg.progressHi : PALETTE.coral, false);
        emitToast(msg, 'warn');
        return { handled: true, action: 'missing_material', detail: 'keg', refilling: isKegRefilling };
      }
      state.stock.keg -= 1;
    }

    const dispLv = state.upgrades.dispenser || 0;
    const widen = dispLv * 0.025;
    const pourSpeedBoost = 1 + dispLv * 0.08;
    state.pouring = {
      active: true,
      drinkId,
      level: 0.06,
      speed: (1000 / drink.pourMs) * pourSpeedBoost,
      perfectMin: clamp(0.72 - widen * 0.6, 0.56, 0.72),
      perfectMax: clamp(0.9 + widen * 0.4, 0.9, 0.96),
      boosted: false,
    };

    emitSfx('pour');
    emitEvent('pour_start', { drinkId, kegLeft: state.stock.keg });
    if (!profile.autoRefillKeg && state.stock.keg === 0) {
      flashButton('btn_refill_keg', 0.6);
    }
    return { handled: true, action: 'pour_start', detail: drinkId };
  }

  function lockActivePour() {
    const p = state.pouring;
    if (!p.active) return { handled: false, action: null };

    if (p.level >= p.perfectMin && p.level <= p.perfectMax) {
      finishPour('perfect');
      return { handled: true, action: 'pour_perfect' };
    }
    if (p.level < 0.42 && !p.boosted) {
      p.level = Math.min(p.perfectMin + 0.02, p.level + 0.34);
      p.boosted = true;
      emitSfx('pour');
      return { handled: true, action: 'pour_boost' };
    }
    finishPour('good');
    return { handled: true, action: 'pour_good' };
  }

  function startCookDish(dishId, staffBonusMult, preferredStoveIdx) {
    const dish = DISH_MAP[dishId];
    if (!dish) return { handled: false, action: null };
    const layout = getLayout();
    const dishBtn = layout.dishBtns.find((b) => b.targetId === dishId);

    const missingNotRefilling = dish.ingredients.find(
      (mId) => (state.stock[mId] || 0) <= 0 && !(state.refills[mId] && state.refills[mId].refilling)
    );
    const missing = missingNotRefilling || dish.ingredients.find((mId) => (state.stock[mId] || 0) <= 0);
    if (missing) {
      if (!staffBonusMult) {
        const mat = MATERIAL_MAP[missing];
        const matTask = state.refills && state.refills[missing];
        const isMatRefilling = Boolean(matTask && matTask.refilling);
        emitSfx('warn');
        flashButton(`btn_refill_${missing}`, isMatRefilling ? 0.35 : 0.75);
        if (dishBtn) flashButton(dishBtn.id, 0.45);
        const msg = isMatRefilling ? mat.processingLabel : mat.emptyHint;
        addKitchenBannerPopup(msg, isMatRefilling ? mat.progressHi : PALETTE.coral, false);
        emitToast(msg, 'warn');
      }
      return {
        handled: true,
        action: 'missing_material',
        detail: missing,
        refilling: Boolean(state.refills[missing] && state.refills[missing].refilling),
      };
    }

    const stove =
      typeof preferredStoveIdx === 'number' &&
      state.stoves[preferredStoveIdx] &&
      state.stoves[preferredStoveIdx].status === 'idle'
        ? state.stoves[preferredStoveIdx]
        : state.stoves.find((s) => s.status === 'idle');
    if (!stove) {
      if (!staffBonusMult) {
        emitSfx('warn');
        if (dishBtn) flashButton(dishBtn.id, 0.45);
        addKitchenBannerPopup('出餐口满!点客上菜', PALETTE.amber, false);
      }
      return { handled: true, action: 'stoves_full' };
    }

    dish.ingredients.forEach((mId) => {
      state.stock[mId] = Math.max(0, (state.stock[mId] || 0) - 1);
      if (state.stock[mId] === 0) {
        flashButton(`btn_refill_${mId}`, 0.85);
      }
    });

    const stoveMult = 1 + (state.upgrades.stove || 0) * 0.12;
    const dishLv = state.dishLevels[dishId] || 1;
    const dishLvSpeed = 1 + (dishLv - 1) * 0.06;
    const extraMult = staffBonusMult || 1;
    stove.status = 'cooking';
    stove.dishId = dishId;
    stove.progress = 0;
    stove.elapsedMs = 0;
    stove.durationMs = Math.max(600, Math.round(dish.cookMs / (stoveMult * dishLvSpeed * extraMult)));

    emitSfx('sizzle');
    const stRect = layout.stoves[stove.index];
    if (stRect) {
      addParticles(stRect.x + stRect.w * 0.5, stRect.y + stRect.h * 0.5, 7, {
        color: PALETTE.emberOrange,
        size: 5,
        speed: 70,
        gravity: -40,
        life: 0.52,
      });
    }
    emitEvent('cook_start', { stoveIndex: stove.index, dishId, stock: { ...state.stock }, byStaff: Boolean(staffBonusMult) });
    return { handled: true, action: 'cook_start', detail: { stoveIndex: stove.index, dishId } };
  }

  // 垃圾桶开关（防误触两步丢弃模式）
  function toggleTrashMode() {
    state.trashMode = !state.trashMode;
    state.trashHintSec = 0;
    if (state.trashMode) {
      emitSfx('clean');
      addKitchenBannerPopup('丢弃模式：点多余菜丢掉', PALETTE.coral, false, 2.2);
      emitEvent('trash_mode', { active: true });
      return { handled: true, action: 'trash_mode_on' };
    }
    emitSfx('clean');
    addKitchenBannerPopup('已退出丢弃模式', PALETTE.textMuted, false, 0.85);
    emitEvent('trash_mode', { active: false });
    return { handled: true, action: 'trash_mode_off' };
  }

  function discardStoveDish(stoveIndex) {
    const stove = state.stoves[stoveIndex];
    if (!stove) return { handled: false, action: null };
    if (stove.status !== 'ready' && stove.status !== 'cooking') {
      state.trashMode = false;
      addKitchenBannerPopup('已退出丢弃模式', PALETTE.textMuted, false, 0.85);
      return { handled: true, action: 'trash_cancel' };
    }

    const dishId = stove.dishId;
    const dish = DISH_MAP[dishId];
    stove.status = 'idle';
    stove.dishId = null;
    stove.progress = 0;
    stove.elapsedMs = 0;
    state.trashMode = false;
    state.trashHintSec = 0;

    emitSfx('trash');
    const layout = getLayout();
    const stRect = layout.stoves[stoveIndex];
    const trRect = layout.trashBtn;
    const fromX = stRect ? stRect.x + stRect.w * 0.5 : viewportW * 0.4;
    const fromY = stRect ? stRect.y + stRect.h * 0.4 : viewportH * 0.55;
    const toX = trRect ? trRect.x + trRect.w * 0.5 : viewportW * 0.86;
    const toY = trRect ? trRect.y + trRect.h * 0.35 : viewportH * 0.55;

    if (dish) {
      addParticles(fromX, fromY, 1, {
        spriteKey: dish.spriteKey,
        size: 28,
        speed: 10,
        gravity: 0,
        life: 0.42,
        targetX: toX,
        targetY: toY,
        arcLift: 46,
      });
    }
    addParticles(toX, toY, 9, {
      color: '#c9b8b0',
      size: 6,
      speed: 78,
      gravity: -28,
      life: 0.55,
    });
    addParticles(toX, toY, 5, {
      color: PALETTE.coral,
      size: 4,
      speed: 60,
      gravity: 60,
      life: 0.45,
    });
    addKitchenBannerPopup('已丢弃多余菜品', PALETTE.amber, false, 1.0);
    emitEvent('dish_trashed', { stoveIndex, dishId });
    return { handled: true, action: 'dish_trashed', detail: { stoveIndex, dishId } };
  }

  function handleStoveTap(stoveIndex) {
    const stove = state.stoves[stoveIndex];
    if (!stove) return { handled: false, action: null };

    if (state.trashMode) {
      return discardStoveDish(stoveIndex);
    }

    const layout = getLayout();
    const stRect = layout.stoves[stoveIndex];

    if (stove.status === 'ready') {
      let bestSeatIdx = -1;
      let lowestPatience = Infinity;
      for (let i = 0; i < state.seats.length; i++) {
        const g = state.seats[i].guest;
        if (g && g.status === 'waiting' && g.orderId === stove.dishId && !isSeatBeingServed(i)) {
          if (g.patienceMs < lowestPatience) {
            lowestPatience = g.patienceMs;
            bestSeatIdx = i;
          }
        }
      }
      if (bestSeatIdx >= 0) {
        const dishId = stove.dishId;
        stove.status = 'idle';
        stove.dishId = null;
        stove.progress = 0;
        dispatchChefServe(bestSeatIdx, dishId, 'good');
        return { handled: true, action: 'serve_dispatched', detail: { seatIndex: bestSeatIdx, dishId } };
      }
      emitSfx('warn');
      state.trashHintSec = 2.6;
      flashButton('btn_trash', 1.4);
      addKitchenBannerPopup('无人要此菜，点垃圾桶可丢弃', PALETTE.amber, false, 1.6);
      return { handled: true, action: 'no_matching_guest', detail: { stoveIndex, dishId: stove.dishId, suggestTrash: true } };
    }

    if (stove.status === 'cooking') {
      if (stRect) {
        addParticles(stRect.x + stRect.w * 0.5, stRect.y + stRect.h * 0.4, 4, {
          color: PALETTE.emberGold,
          size: 4,
          speed: 55,
          gravity: -50,
          life: 0.4,
        });
      }
      return { handled: true, action: 'cooking_in_progress' };
    }
    return { handled: false, action: null };
  }

  function completeCleanBowl(seatIndex, extraTip, cleanerStaffId) {
    const seat = state.seats[seatIndex];
    if (!seat || !seat.dirtyBowl) return;
    const staffId = cleanerStaffId || seat.dirtyBowl.cleanerStaffId || null;
    const staffDef = staffId ? STAFF_MAP[staffId] : null;
    const layout = getLayout();
    const seatRect = layout.seats[seatIndex];
    seat.dirtyBowl = null;
    const tip = CLEAN_BOWL_TIP + (extraTip || 0);
    state.coins += tip;
    state.totalCoins += tip;
    state.dayTips += tip;
    state.dayCoins += tip;
    emitSfx('coin');
    if (seatRect) {
      addParticles(seatRect.cx, seatRect.cy, 8, { color: PALETTE.cyan, size: 5, speed: 90, gravity: -20, life: 0.55 });
      addParticles(seatRect.cx, seatRect.cy - 6, 4, { spriteKey: 'fx_star', size: 12, speed: 65, gravity: -15, life: 0.5 });
      const popupText = staffDef ? `${getStaffShortName(staffDef)} 擦桌 +¥${tip}!` : `+¥${tip} 擦桌费`;
      addPopup(popupText, seatRect.cx, seatRect.cy - 22, staffDef ? PALETTE.mint : PALETTE.cyan, Boolean(staffDef));
    }
    seatFromQueue();
    checkAndTriggerGrowthTip();
    persistProgress();
    emitEvent('bowl_cleaned', { seatIndex, tip, byStaff: staffId });
    if (staffId) {
      emitEvent('staff_clean', { staffId, seatIndex, tip });
    }
  }

  function startCleanBowl(seatIndex, durationOverride, extraTip, cleanerStaffId) {
    const seat = state.seats[seatIndex];
    if (!seat || !seat.dirtyBowl) return false;
    const db = seat.dirtyBowl;
    if (db.cleaning) return false;
    db.cleaning = true;
    db.cleanDurationMs = durationOverride || CLEAN_BOWL_MS;
    db.cleanElapsedMs = 20;
    db.cleanProgress = clamp(db.cleanElapsedMs / db.cleanDurationMs, 0, 1);
    db.particleTimerMs = 0;
    db.extraTip = extraTip || 0;
    db.cleanerStaffId = cleanerStaffId || null;
    emitSfx('clean');
    const layout = getLayout();
    const seatRect = layout.seats[seatIndex];
    if (seatRect) {
      const bowlY = seatRect.y + seatRect.h * 0.78;
      addParticles(seatRect.cx, bowlY, 5, { color: '#eefcff', size: 4, speed: 55, gravity: 35, life: 0.38 });
      addParticles(seatRect.cx, bowlY, 4, { color: PALETTE.cyan, size: 5, speed: 50, gravity: 40, life: 0.38 });
    }
    emitEvent('clean_start', { seatIndex, byStaff: cleanerStaffId || null });
    return true;
  }

  function handleSeatTap(seatIndex) {
    const seat = state.seats[seatIndex];
    if (!seat) return { handled: false, action: null };
    const layout = getLayout();
    const seatRect = layout.seats[seatIndex];

    if (seat.dirtyBowl) {
      const db = seat.dirtyBowl;
      if (!db.cleaning) {
        startCleanBowl(seatIndex);
        return { handled: true, action: 'clean_start', detail: seatIndex };
      }
      db.cleanElapsedMs += 180;
      db.cleanProgress = clamp(db.cleanElapsedMs / db.cleanDurationMs, 0, 1);
      if (seatRect) {
        const bowlY = seatRect.y + seatRect.h * 0.78;
        addParticles(seatRect.cx, bowlY, 4, { color: '#eefcff', size: 4, speed: 55, gravity: 35, life: 0.35 });
      }
      if (db.cleanElapsedMs >= db.cleanDurationMs) {
        completeCleanBowl(seatIndex, db.extraTip || 0, db.cleanerStaffId || null);
        return { handled: true, action: 'clean_bowl', detail: seatIndex };
      }
      return { handled: true, action: 'cleaning_in_progress', detail: seatIndex };
    }

    if (!seat.guest || seat.guest.status !== 'waiting') {
      return { handled: false, action: null };
    }

    const orderId = seat.guest.orderId;
    const orderDef = ORDER_ITEM_MAP[orderId];

    if (orderDef && orderDef.kind === 'dish') {
      const readyStove = state.stoves.find((s) => s.status === 'ready' && s.dishId === orderId);
      if (readyStove) {
        readyStove.status = 'idle';
        readyStove.dishId = null;
        readyStove.progress = 0;
        dispatchChefServe(seatIndex, orderId, 'good');
        return { handled: true, action: 'serve_dispatched', detail: { seatIndex, dishId: orderId } };
      }
      const cookingStove = state.stoves.find((s) => s.status === 'cooking' && s.dishId === orderId);
      if (cookingStove) {
        if (seatRect) addPopup('烹制中...', seatRect.cx, seatRect.y + 16, PALETTE.emberGold, false);
        return { handled: true, action: 'waiting_cook' };
      }
      flashButton(`btn_${orderId}`, 0.55);
      if (seatRect) addPopup(`先点${orderDef.shortName}备餐`, seatRect.cx, seatRect.y + 16, PALETTE.amber, false);
      return { handled: true, action: 'nudge_dish', detail: orderId };
    }

    if (orderDef && orderDef.kind === 'drink') {
      if (state.readyDrink && state.readyDrink.drinkId === orderId) {
        const rd = state.readyDrink;
        state.readyDrink = null;
        dispatchChefServe(seatIndex, rd.drinkId, rd.grade);
        return { handled: true, action: 'serve_dispatched', detail: { seatIndex, drinkId: orderId } };
      }
      flashButton(`btn_${orderId}`, 0.55);
      if (seatRect) addPopup(`点下方${orderDef.shortName}`, seatRect.cx, seatRect.y + 16, PALETTE.cyan, false);
      return { handled: true, action: 'nudge_drink', detail: orderId };
    }

    return { handled: false, action: null };
  }

  function computeRefillDurationMs(materialId) {
    const mat = MATERIAL_MAP[materialId];
    const base = (mat && mat.refillMs) || 2000;
    const lv = materialId === 'keg' ? (state.upgrades.dispenser || 0) : (state.upgrades.jars || 0);
    const cookwareLv = materialId === 'keg' ? 0 : (state.upgrades.cookware || 0);
    const speedFactor = 1 + lv * 0.12 + cookwareLv * 0.06;
    return Math.max(650, Math.round(base / speedFactor));
  }

  function emitMaterialPrepParticles(materialId, burst) {
    const mat = MATERIAL_MAP[materialId];
    if (!mat) return;
    const layout = getLayout();
    const btn = layout.refillBtns.find((b) => b.targetId === materialId);
    const fxX = btn ? btn.x + Math.min(36, Math.round(btn.w * 0.22)) : viewportW * 0.5;
    const fxY = btn ? btn.y + Math.round(btn.h * 0.34) : viewportH * 0.88;

    if (materialId === 'cilantro') {
      addParticles(fxX, fxY, burst ? 7 : 3, {
        color: mat.particleColor,
        size: burst ? 5 : 4,
        speed: burst ? 85 : 52,
        gravity: 210,
        life: 0.44,
      });
      addParticles(fxX, fxY, burst ? 4 : 2, {
        color: mat.particleAltColor,
        size: 4,
        speed: burst ? 70 : 44,
        gravity: 220,
        life: 0.38,
      });
    } else if (materialId === 'sauce') {
      addParticles(fxX, fxY, burst ? 6 : 2, {
        color: mat.particleColor,
        size: burst ? 5 : 4,
        speed: burst ? 62 : 36,
        gravity: 110,
        life: 0.46,
      });
      addParticles(fxX, fxY - 4, burst ? 4 : 2, {
        color: mat.particleAltColor,
        size: 4,
        speed: 22,
        gravity: -48,
        life: 0.55,
      });
    } else {
      addParticles(fxX, fxY, burst ? 6 : 2, {
        color: mat.particleColor,
        size: burst ? 5 : 4,
        speed: burst ? 76 : 46,
        gravity: 145,
        life: 0.44,
      });
      addParticles(fxX, fxY - 3, burst ? 5 : 2, {
        color: mat.particleAltColor,
        size: 4,
        speed: burst ? 52 : 32,
        gravity: -36,
        life: 0.5,
      });
    }
  }

  function completeMaterialRefill(materialId, boosted, staffId) {
    const mat = MATERIAL_MAP[materialId];
    const task = state.refills && state.refills[materialId];
    if (!mat || !task) return;
    const cap = state.stockCap[materialId] || mat.baseCap;
    const layout = getLayout();
    const btn = layout.refillBtns.find((b) => b.targetId === materialId);
    const fxX = btn ? btn.x + Math.min(40, Math.round(btn.w * 0.25)) : viewportW * 0.5;
    const fxY = btn ? btn.y + Math.round(btn.h * 0.32) : viewportH * 0.88;

    state.stock[materialId] = cap;
    task.refilling = false;
    task.elapsedMs = 0;
    task.refillProgress = 0;
    task.boostCount = 0;
    task.particleTimerMs = 0;
    task.doneFlashSec = 0.55;
    task.staffId = null;

    emitSfx('refill');
    addParticles(fxX, fxY, 10, {
      color: mat.particleColor,
      size: 6,
      speed: 95,
      gravity: 150,
      life: 0.6,
    });
    addParticles(fxX, fxY - 4, 4, {
      spriteKey: 'fx_star',
      size: 13,
      speed: 65,
      gravity: 25,
      life: 0.55,
    });
    const staffDef = staffId ? STAFF_MAP[staffId] : null;
    const doneLabel = staffDef
      ? `${getStaffShortName(staffDef)} ${mat.donePopup || `${mat.shortName}补满!`}`
      : mat.donePopup || `${mat.shortName}补满!`;
    addKitchenBannerPopup(doneLabel, mat.progressHi || mat.accent, false);
    emitEvent('refill', { materialId, qty: cap, cap, boosted: Boolean(boosted), byStaff: staffId || null });
  }

  function handleRefillTap(materialId, optsArg) {
    const mat = MATERIAL_MAP[materialId];
    const task = state.refills && state.refills[materialId];
    if (!mat || !task) return { handled: false, action: null };
    const byStaff = Boolean(optsArg && optsArg.byStaff);
    const customBoostMs = optsArg && optsArg.boostMs;

    const cur = state.stock[materialId] || 0;
    const cap = state.stockCap[materialId] || mat.baseCap;

    if (!task.refilling && cur >= cap) {
      if (!byStaff) addKitchenBannerPopup(`${mat.shortName}已满`, PALETTE.textMuted, false);
      return { handled: true, action: 'refill_full', detail: materialId };
    }

    if (task.refilling) {
      const boostMs = customBoostMs || mat.boostMs || REFILL_BOOST_MS;
      task.elapsedMs += boostMs;
      task.boostCount += 1;
      task.lastTapSec = state.timeSec;
      task.refillProgress = clamp(task.elapsedMs / task.durationMs, 0, 1);

      if (task.elapsedMs >= task.durationMs) {
        completeMaterialRefill(materialId, true);
        return {
          handled: true,
          action: 'refill_boost',
          detail: { materialId, completed: true, refillProgress: 1, remainingMs: 0, qty: cap, cap },
        };
      }

      emitSfx(mat.prepSfx || 'clean');
      emitMaterialPrepParticles(materialId, true);
      if (!byStaff) addKitchenBannerPopup('快手加速!', mat.progressHi || PALETTE.gold, false);
      const remainingMs = Math.max(0, task.durationMs - task.elapsedMs);
      emitEvent('refill_boost', { materialId, refillProgress: task.refillProgress, boostCount: task.boostCount, remainingMs, byStaff });
      return {
        handled: true,
        action: 'refill_boost',
        detail: { materialId, completed: false, refillProgress: task.refillProgress, remainingMs },
      };
    }

    const durationMs = computeRefillDurationMs(materialId);
    const initElapsed = Math.max(40, Math.round(durationMs * 0.05));
    task.refilling = true;
    task.durationMs = durationMs;
    task.elapsedMs = initElapsed;
    task.refillProgress = clamp(initElapsed / durationMs, 0, 1);
    task.boostCount = 0;
    task.particleTimerMs = 0;
    task.lastTapSec = state.timeSec;

    emitSfx(mat.prepSfx || 'clean');
    emitMaterialPrepParticles(materialId, true);
    emitEvent('refill_start', { materialId, durationMs, refillProgress: task.refillProgress, byStaff });
    return {
      handled: true,
      action: 'refill_start',
      detail: { materialId, durationMs, refillProgress: task.refillProgress },
    };
  }

  // ==================== 排档经营中心：扩店 / 6设备 / 广告招人 / 员工上岗与培训 / 4菜系12菜+自选6菜 / 选关 / 图鉴成就 ====================

  function handleExpandShop() {
    const nextLv = (state.shopTier || 0) + 1;
    const nextCfg = SHOP_TIERS[nextLv];
    if (!nextCfg) {
      emitSfx('warn');
      return { handled: true, action: 'shop_tier_maxed' };
    }
    if (state.coins < nextCfg.cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: 'expand_shop' };
    }
    state.coins -= nextCfg.cost;
    state.shopTier = nextLv;

    // 扩店增加岗位后，立刻自动把处于休息态的已雇员工按顺序上岗填满新空位！
    let assignedCount = getAssignedStaffList().length;
    const autoAssignedIds = [];
    const autoAssignedNames = [];
    for (let i = 0; i < state.hiredStaff.length && assignedCount < nextCfg.staffSlots; i++) {
      const h = state.hiredStaff[i];
      if (!h.assigned && STAFF_MAP[h.id]) {
        h.assigned = true;
        h.assignedOrder = nextAssignSeq++;
        assignedCount += 1;
        autoAssignedIds.push(h.id);
        autoAssignedNames.push(STAFF_MAP[h.id].name);
      }
    }

    syncShopCapacity();
    emitSfx('perfect');
    const expandMsg = autoAssignedNames.length > 0
      ? `扩店成功! ${autoAssignedNames.join('·')}已上岗!`
      : `${nextCfg.name} 扩建成功!`;
    addPopup(expandMsg, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true });
    persistProgress();
    emitEvent('shop_expanded', {
      shopTier: state.shopTier,
      staffSlots: nextCfg.staffSlots,
      autoAssigned: autoAssignedIds,
      coins: state.coins,
    });
    return {
      handled: true,
      action: 'shop_expanded',
      detail: {
        shopTier: state.shopTier,
        staffSlots: nextCfg.staffSlots,
        autoAssigned: autoAssignedIds,
      },
    };
  }

  function handleBuyUpgrade(upgradeId) {
    const upg = UPGRADE_MAP[upgradeId];
    if (!upg) return { handled: false, action: null };
    const lv = state.upgrades[upgradeId] || 0;
    if (lv >= upg.maxLevel) {
      emitSfx('warn');
      return { handled: true, action: 'upgrade_maxed', detail: upgradeId };
    }
    const cost = upg.costs[lv];
    if (state.coins < cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'upgrade_insufficient', detail: upgradeId };
    }

    state.coins -= cost;
    state.upgrades[upgradeId] = lv + 1;
    state.stockCap = computeStockCaps(state.upgrades);
    if (upgradeId === 'jars') {
      state.stock.cilantro = state.stockCap.cilantro;
      state.stock.sauce = state.stockCap.sauce;
      ['cilantro', 'sauce'].forEach((mId) => {
        if (state.refills && state.refills[mId]) {
          state.refills[mId].refilling = false;
          state.refills[mId].elapsedMs = 0;
          state.refills[mId].refillProgress = 0;
        }
      });
    } else if (upgradeId === 'dispenser') {
      state.stock.keg = state.stockCap.keg;
      if (state.refills && state.refills.keg) {
        state.refills.keg.refilling = false;
        state.refills.keg.elapsedMs = 0;
        state.refills.keg.refillProgress = 0;
      }
    }

    emitSfx('perfect');
    addPopup(`${upg.name} Lv.${lv + 1}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true);
    persistProgress();
    emitEvent('upgrade_bought', { upgradeId, level: lv + 1, coins: state.coins });
    return { handled: true, action: 'upgrade_bought', detail: { upgradeId, level: lv + 1 } };
  }

  function rollCandidatesForAd(adDef) {
    const hiredIds = new Set(state.hiredStaff.map((h) => h.id));
    const available = STAFF_POOL.filter((s) => !hiredIds.has(s.id));
    if (available.length === 0) return [];

    const picked = [];
    const pickWeighted = (pool) => {
      if (pool.length === 0) return null;
      let totalW = 0;
      const weights = pool.map((s) => {
        let w = 1;
        if (adDef.id === 'ad_flyer') {
          w = s.tier === 1 ? 6 : s.tier === 2 ? 2 : 0.4;
        } else if (adDef.id === 'ad_radio') {
          w = s.tier === 1 ? 2 : s.tier === 2 ? 6 : 2.5;
        } else {
          w = s.tier === 1 ? 1 : s.tier === 2 ? 4 : 8;
        }
        totalW += w;
        return w;
      });
      let r = nextRand(state) * totalW;
      for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) return pool[i];
      }
      return pool[pool.length - 1];
    };

    const remaining = [...available];
    if (adDef.guaranteeElite) {
      const topPool = remaining.filter((s) => s.tier >= 3);
      const elitePool = topPool.length > 0 ? topPool : remaining.filter((s) => s.tier >= 2);
      if (elitePool.length > 0) {
        const chosen = elitePool[Math.floor(nextRand(state) * elitePool.length)];
        picked.push(chosen.id);
        const idx = remaining.findIndex((s) => s.id === chosen.id);
        if (idx >= 0) remaining.splice(idx, 1);
      }
    }

    while (picked.length < adDef.candidateCount && remaining.length > 0) {
      const chosen = pickWeighted(remaining);
      if (!chosen) break;
      picked.push(chosen.id);
      const idx = remaining.findIndex((s) => s.id === chosen.id);
      if (idx >= 0) remaining.splice(idx, 1);
    }
    return picked;
  }

  function handleBuyAd(adId) {
    const ad = AD_CAMPAIGN_MAP[adId];
    if (!ad) return { handled: false, action: null };
    if (state.coins < ad.cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: adId };
    }

    state.coins -= ad.cost;
    state.staffCandidates = rollCandidatesForAd(ad);
    if (ad.flowBonus >= (state.dayFlowBonus || 0)) {
      state.activeAdId = ad.id;
      state.dayFlowBonus = ad.flowBonus;
      state.dayVipBonus = Math.max(state.dayVipBonus || 0, ad.vipBonus);
    }

    emitSfx('perfect');
    addPopup(`${ad.name} 刷出${state.staffCandidates.length}位简历!`, viewportW * 0.5, viewportH * 0.34, ad.accent, true);
    persistProgress();
    emitEvent('ad_bought', { adId, candidates: [...state.staffCandidates], coins: state.coins });
    return { handled: true, action: 'ad_bought', detail: { adId, candidates: [...state.staffCandidates] } };
  }

  function handleHireStaff(staffId) {
    const def = STAFF_MAP[staffId];
    if (!def) return { handled: false, action: null };
    if (state.hiredStaff.some((h) => h.id === staffId)) {
      emitSfx('warn');
      return { handled: true, action: 'staff_already_hired', detail: staffId };
    }
    if (state.coins < def.hireCost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: staffId };
    }

    state.coins -= def.hireCost;
    const tierCfg = getShopTierCfg();
    const assignedCount = getAssignedStaffList().length;
    const autoAssign = assignedCount < tierCfg.staffSlots;

    state.hiredStaff.push({
      id: staffId,
      level: 1,
      assigned: autoAssign,
      assignedOrder: autoAssign ? nextAssignSeq++ : 0,
    });
    state.staffCandidates = state.staffCandidates.filter((id) => id !== staffId);
    syncStaffActors();

    emitSfx('perfect');
    // 明确化雇佣反馈：有空岗立即上岗干活 vs 满编提示可一键「替换上岗」或扩店！
    if (autoAssign) {
      addPopup(`${def.name} 已自动上岗!`, viewportW * 0.5, viewportH * 0.34, PALETTE.mint, true, { pill: true });
    } else {
      addPopup(
        `岗位已满(${assignedCount}/${tierCfg.staffSlots})!可点「替换上岗」或先扩店`,
        viewportW * 0.5,
        viewportH * 0.34,
        PALETTE.amber,
        true,
        { pill: true }
      );
    }
    persistProgress();
    emitEvent('staff_hired', { staffId, assigned: autoAssign, coins: state.coins });
    return { handled: true, action: 'staff_hired', detail: { staffId, assigned: autoAssign } };
  }

  function handleToggleStaff(staffId) {
    const entry = state.hiredStaff.find((h) => h.id === staffId);
    if (!entry) return { handled: false, action: null };
    const def = STAFF_MAP[staffId];

    if (entry.assigned) {
      entry.assigned = false;
      entry.assignedOrder = 0;
      syncStaffActors();
      emitSfx('clean');
      addPopup(`${def ? def.name : ''} 已休息`, viewportW * 0.5, viewportH * 0.38, PALETTE.textMuted, false, { pill: true });
      persistProgress();
      emitEvent('staff_toggled', { staffId, assigned: false, swapped: false, replacedId: null });
      return { handled: true, action: 'staff_toggled', detail: { staffId, assigned: false, swapped: false, replacedId: null } };
    }

    const tierCfg = getShopTierCfg();
    const assignedList = getAssignedStaffList();
    if (assignedList.length >= tierCfg.staffSlots) {
      // 满编时一键「替换上岗」：将最早在岗的另一位换下休息，让当前员工当场进店干活！
      const candidates = assignedList.filter((h) => h.id !== staffId);
      candidates.sort((a, b) => (a.assignedOrder || 0) - (b.assignedOrder || 0));
      const replacedEntry = candidates[0] || null;
      if (replacedEntry) {
        replacedEntry.assigned = false;
        replacedEntry.assignedOrder = 0;
      }
      entry.assigned = true;
      entry.assignedOrder = nextAssignSeq++;
      syncStaffActors();
      emitSfx('bell');
      const repDef = replacedEntry ? STAFF_MAP[replacedEntry.id] : null;
      const swapMsg = repDef
        ? `${def ? def.name : ''}已替换${repDef.name}上岗!`
        : `${def ? def.name : ''} 立即上岗!`;
      addPopup(swapMsg, viewportW * 0.5, viewportH * 0.38, PALETTE.amber, false, { pill: true });
      persistProgress();
      emitEvent('staff_toggled', {
        staffId,
        assigned: true,
        swapped: Boolean(replacedEntry),
        replacedId: replacedEntry ? replacedEntry.id : null,
      });
      return {
        handled: true,
        action: 'staff_toggled',
        detail: {
          staffId,
          assigned: true,
          swapped: Boolean(replacedEntry),
          replacedId: replacedEntry ? replacedEntry.id : null,
        },
      };
    }

    entry.assigned = true;
    entry.assignedOrder = nextAssignSeq++;
    syncStaffActors();
    emitSfx('bell');
    addPopup(`${def ? def.name : ''} 立即上岗!`, viewportW * 0.5, viewportH * 0.38, PALETTE.mint, false, { pill: true });
    persistProgress();
    emitEvent('staff_toggled', { staffId, assigned: true, swapped: false, replacedId: null });
    return { handled: true, action: 'staff_toggled', detail: { staffId, assigned: true, swapped: false, replacedId: null } };
  }

  function handleTrainStaff(staffId) {
    const entry = state.hiredStaff.find((h) => h.id === staffId);
    const def = STAFF_MAP[staffId];
    if (!entry || !def) return { handled: false, action: null };
    if (entry.level >= MAX_STAFF_LEVEL) {
      emitSfx('warn');
      return { handled: true, action: 'staff_maxed', detail: staffId };
    }
    const cost = getStaffTrainCost(staffId, entry.level);
    if (state.coins < cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: staffId };
    }

    state.coins -= cost;
    entry.level += 1;
    emitSfx('perfect');
    const skillNote = entry.level === 3 ? ` · ${def.skillLv3}` : entry.level === 5 ? ` · ${def.skillLv5}` : '';
    addPopup(`${def.name} Lv.${entry.level}${skillNote}`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true);
    persistProgress();
    emitEvent('staff_trained', { staffId, level: entry.level, stats: getStaffStats(staffId, entry.level), coins: state.coins });
    return { handled: true, action: 'staff_trained', detail: { staffId, level: entry.level } };
  }

  function handleUnlockDish(dishId) {
    const dish = DISH_MAP[dishId];
    if (!dish) return { handled: false, action: null };
    if (state.unlockedDishes.includes(dishId)) {
      return { handled: true, action: 'dish_already_unlocked', detail: dishId };
    }
    if (state.coins < dish.unlockCost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: dishId };
    }

    state.coins -= dish.unlockCost;
    const set = new Set(state.unlockedDishes);
    set.add(dishId);
    state.unlockedDishes = DISHES.map((d) => d.id).filter((id) => set.has(id));
    state.dishLevels[dishId] = 1;

    // 解锁前 6 道时自动上架；满 6 道时提示自由替换上架！
    let autoListed = false;
    if (state.activeMenuDishes.length < MAX_ACTIVE_MENU_DISHES) {
      state.activeMenuDishes.push(dishId);
      sanitizeActiveMenuDishes();
      autoListed = true;
    }

    emitSfx('perfect');
    addPopup(
      autoListed ? `解锁并上架 ${dish.name}!` : `解锁新菜 ${dish.name} · 点上架替换菜单`,
      viewportW * 0.5,
      viewportH * 0.34,
      PALETTE.gold,
      true,
      { pill: true }
    );
    persistProgress();
    emitEvent('dish_unlocked', { dishId, autoListed, activeMenuDishes: [...state.activeMenuDishes], coins: state.coins });
    return { handled: true, action: 'dish_unlocked', detail: { dishId, autoListed } };
  }

  function handleToggleMenuDish(dishId) {
    const dish = DISH_MAP[dishId];
    if (!dish || !state.unlockedDishes.includes(dishId)) {
      return { handled: false, action: null };
    }
    const idx = state.activeMenuDishes.indexOf(dishId);
    if (idx >= 0) {
      if (state.activeMenuDishes.length <= 1) {
        emitSfx('warn');
        addPopup('至少保留1道上架菜', viewportW * 0.5, viewportH * 0.38, PALETTE.amber, false, { pill: true });
        return { handled: true, action: 'menu_min_limit', detail: dishId };
      }
      state.activeMenuDishes.splice(idx, 1);
      sanitizeActiveMenuDishes();
      emitSfx('clean');
      addPopup(`${dish.shortName} 已下架`, viewportW * 0.5, viewportH * 0.38, PALETTE.textMuted, false, { pill: true });
      persistProgress();
      emitEvent('menu_updated', { dishId, active: false, activeMenuDishes: [...state.activeMenuDishes] });
      return { handled: true, action: 'dish_unlisted', detail: { dishId, active: false } };
    }

    if (state.activeMenuDishes.length >= MAX_ACTIVE_MENU_DISHES) {
      emitSfx('warn');
      addPopup('今日菜单已满6道·先下架1道', viewportW * 0.5, viewportH * 0.38, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'menu_full', detail: MAX_ACTIVE_MENU_DISHES };
    }

    state.activeMenuDishes.push(dishId);
    sanitizeActiveMenuDishes();
    emitSfx('bell');
    addPopup(`${dish.shortName} 已上架!`, viewportW * 0.5, viewportH * 0.38, PALETTE.mint, false, { pill: true });
    persistProgress();
    emitEvent('menu_updated', { dishId, active: true, activeMenuDishes: [...state.activeMenuDishes] });
    return { handled: true, action: 'dish_listed', detail: { dishId, active: true } };
  }

  function handleUpgradeDish(dishId) {
    const dish = DISH_MAP[dishId];
    if (!dish || !state.unlockedDishes.includes(dishId)) return { handled: false, action: null };
    const lv = state.dishLevels[dishId] || 1;
    if (lv >= MAX_DISH_LEVEL) {
      emitSfx('warn');
      return { handled: true, action: 'dish_maxed', detail: dishId };
    }
    const cost = dish.upgradeCosts[lv - 1];
    if (state.coins < cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: dishId };
    }

    state.coins -= cost;
    state.dishLevels[dishId] = lv + 1;
    const newPrice = getDishEffectivePrice(dishId, lv + 1);
    emitSfx('perfect');
    addPopup(`${dish.shortName} Lv.${lv + 1} ¥${newPrice}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true);
    persistProgress();
    emitEvent('dish_upgraded', { dishId, level: lv + 1, price: newPrice, coins: state.coins });
    return { handled: true, action: 'dish_upgraded', detail: { dishId, level: lv + 1, price: newPrice } };
  }

  function handleClaimDexMilestone(milestoneId) {
    const m = DEX_MILESTONE_MAP[milestoneId];
    if (!m) return { handled: false, action: null };
    if (state.claimedDexMilestones.includes(milestoneId)) {
      return { handled: true, action: 'reward_already_claimed', detail: milestoneId };
    }
    if (state.seenCustomers.length < m.count) {
      emitSfx('warn');
      return { handled: true, action: 'reward_not_ready', detail: milestoneId };
    }
    state.claimedDexMilestones.push(milestoneId);
    state.coins += m.reward;
    state.totalCoins += m.reward;
    emitSfx('perfect');
    addPopup(`食客图鉴${m.label}奖 +¥${m.reward}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true });
    persistProgress();
    emitEvent('reward_claimed', { kind: 'dex', id: milestoneId, reward: m.reward, coins: state.coins });
    return { handled: true, action: 'reward_claimed', detail: { kind: 'dex', id: milestoneId, reward: m.reward } };
  }

  function handleClaimAchievement(achId) {
    const ach = ACHIEVEMENT_MAP[achId];
    if (!ach) return { handled: false, action: null };
    if (state.claimedAchievements.includes(achId)) {
      return { handled: true, action: 'reward_already_claimed', detail: achId };
    }
    if (!isAchievementCompleted(achId, state)) {
      emitSfx('warn');
      return { handled: true, action: 'reward_not_ready', detail: achId };
    }
    state.claimedAchievements.push(achId);
    state.coins += ach.reward;
    state.totalCoins += ach.reward;
    emitSfx('perfect');
    addPopup(`${ach.name} +¥${ach.reward}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true });
    persistProgress();
    emitEvent('reward_claimed', { kind: 'achievement', id: achId, reward: ach.reward, coins: state.coins });
    return { handled: true, action: 'reward_claimed', detail: { kind: 'achievement', id: achId, reward: ach.reward } };
  }

  function handleClaimAllRewards() {
    let total = 0;
    let count = 0;
    for (let i = 0; i < DEX_MILESTONES.length; i++) {
      const m = DEX_MILESTONES[i];
      if (state.seenCustomers.length >= m.count && !state.claimedDexMilestones.includes(m.id)) {
        state.claimedDexMilestones.push(m.id);
        total += m.reward;
        count += 1;
      }
    }
    for (let i = 0; i < ACHIEVEMENTS.length; i++) {
      const a = ACHIEVEMENTS[i];
      if (isAchievementCompleted(a.id, state) && !state.claimedAchievements.includes(a.id)) {
        state.claimedAchievements.push(a.id);
        total += a.reward;
        count += 1;
      }
    }
    if (count === 0) {
      emitSfx('warn');
      return { handled: true, action: 'no_claimable_rewards' };
    }
    state.coins += total;
    state.totalCoins += total;
    emitSfx('perfect');
    addPopup(`一键领奖 +¥${total}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true });
    persistProgress();
    emitEvent('reward_claimed', { kind: 'all', count, reward: total, coins: state.coins });
    return { handled: true, action: 'reward_claimed', detail: { kind: 'all', count, reward: total } };
  }

  // ==================== 员工实景自动干活 AI（全 8 岗实干闭环：零发呆、零死锁、全菜品/持续补料/巡场安抚！）====================

  function findUnclaimedDirtySeat(excludeActor) {
    return state.seats.find(
      (s) =>
        s.dirtyBowl &&
        !s.dirtyBowl.cleaning &&
        !state.staffActors.some(
          (other) =>
            other !== excludeActor &&
            (other.action === 'clean' || other.action === 'wiping') &&
            other.targetSeat === s.index
        )
    );
  }

  function isMaterialClaimed(materialId, excludeActor) {
    return state.staffActors.some(
      (other) =>
        other !== excludeActor &&
        (other.action === 'refill' || other.action === 'refilling_work') &&
        other.targetMat === materialId
    );
  }

  function isStoveClaimedForCook(stoveIndex, excludeActor) {
    return state.staffActors.some(
      (other) => other !== excludeActor && other.action === 'cook_walk' && other.targetStove === stoveIndex
    );
  }

  function isSeatBeingSoothed(seatIndex, excludeActor) {
    return state.staffActors.some(
      (other) =>
        other !== excludeActor &&
        (other.action === 'soothe' || other.action === 'soothe_done') &&
        other.targetSeat === seatIndex
    );
  }

  function findNeediestSootheSeat(maxRatio, excludeActor) {
    let bestIdx = -1;
    let lowestRatio = maxRatio;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (!g || g.status !== 'waiting') continue;
      if (isSeatBeingSoothed(s, excludeActor)) continue;
      const ratio = g.patienceMs / Math.max(1, g.maxPatienceMs);
      if (ratio < lowestRatio) {
        lowestRatio = ratio;
        bestIdx = s;
      }
    }
    return bestIdx;
  }

  function tryPickClean(actor, shortName) {
    const dirtySeat = findUnclaimedDirtySeat(actor);
    if (!dirtySeat) return false;
    actor.action = 'clean';
    actor.targetSeat = dirtySeat.index;
    actor.actionTag = `${shortName} 擦桌!`;
    return true;
  }

  function tryPickRefill(actor, shortName, matOrder, mode) {
    const validMats = matOrder.filter(
      (mId) => activeMaterials.some((m) => m.id === mId) && !isMaterialClaimed(mId, actor)
    );
    if (validMats.length === 0) return false;

    let targetMat = validMats.find((mId) => (state.stock[mId] || 0) === 0) || null;
    if (!targetMat && mode !== 'empty') {
      targetMat = validMats.find((mId) => state.refills[mId] && state.refills[mId].refilling) || null;
    }
    if (!targetMat && mode === 'half') {
      targetMat = validMats.find((mId) => {
        const mat = MATERIAL_MAP[mId];
        const cap = state.stockCap[mId] || (mat ? mat.baseCap : 4);
        return (state.stock[mId] || 0) <= Math.floor(cap / 2);
      }) || null;
    } else if (!targetMat && mode === 'low1') {
      targetMat = validMats.find((mId) => (state.stock[mId] || 0) <= 1) || null;
    }
    if (!targetMat) return false;

    const matDef = MATERIAL_MAP[targetMat];
    actor.action = 'refill';
    actor.targetMat = targetMat;
    actor.actionTag = `${shortName} ${matDef ? matDef.refillHint : '补料'}`;
    return true;
  }

  function tryPickServeReadyDish(actor, shortName) {
    let bestSeat = -1;
    let bestStove = null;
    let lowestP = Infinity;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (!g || g.status !== 'waiting' || isSeatBeingServed(s)) continue;
      const readyStove = state.stoves.find((st) => st.status === 'ready' && st.dishId === g.orderId);
      if (readyStove && g.patienceMs < lowestP) {
        lowestP = g.patienceMs;
        bestSeat = s;
        bestStove = readyStove;
      }
    }
    if (bestSeat < 0 || !bestStove) return false;

    const orderId = bestStove.dishId;
    bestStove.status = 'idle';
    bestStove.dishId = null;
    bestStove.progress = 0;
    actor.action = 'deliver';
    actor.targetSeat = bestSeat;
    actor.carryingOrderId = orderId;
    actor.carryingGrade = 'good';
    actor.actionTag = `${shortName} 传菜!`;
    return true;
  }

  function tryPickServeReadyDrink(actor, shortName) {
    if (!state.readyDrink) return false;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (g && g.status === 'waiting' && g.orderId === state.readyDrink.drinkId && !isSeatBeingServed(s)) {
        const rd = state.readyDrink;
        state.readyDrink = null;
        actor.action = 'deliver';
        actor.targetSeat = s;
        actor.carryingOrderId = rd.drinkId;
        actor.carryingGrade = rd.grade;
        actor.actionTag = `${shortName} 传菜!`;
        return true;
      }
    }
    return false;
  }

  function tryPickBrewDrink(actor, shortName, role, stats, allowWaterWhenKegEmpty) {
    const kegAvailable = profile.autoRefillKeg || (state.stock.keg || 0) > 0;
    if (!kegAvailable && !allowWaterWhenKegEmpty) return false;

    let bestIdx = -1;
    let lowestP = Infinity;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (!g || g.status !== 'waiting' || isSeatBeingServed(s)) continue;
      const item = ORDER_ITEM_MAP[g.orderId];
      if (!item || item.kind !== 'drink') continue;
      if (!kegAvailable && g.orderId !== 'drink_water') continue;
      if (g.patienceMs < lowestP) {
        lowestP = g.patienceMs;
        bestIdx = s;
      }
    }
    if (bestIdx < 0) return false;

    let spentKeg = false;
    if (!profile.autoRefillKeg && (state.stock.keg || 0) > 0) {
      state.stock.keg -= 1;
      spentKeg = true;
    }
    const drinkId = state.seats[bestIdx].guest.orderId;
    const drinkDef = DRINK_MAP[drinkId];
    actor.action = 'brew_drink';
    actor.targetSeat = bestIdx;
    actor.carryingOrderId = drinkId;
    actor.spentKeg = spentKeg;
    actor.brewArrived = false;
    actor.actionTag = role === 'barista' || role === 'legend'
      ? `${shortName} 冲泡中!`
      : `${shortName} ${drinkDef ? drinkDef.shortName : '倒饮'}!`;
    actor.actionTimerMs = Math.max(360, Math.round(880 - stats.serving * 4.5));
    emitEvent('staff_pour', { staffId: actor.id, seatIndex: bestIdx, drinkId });
    return true;
  }

  function tryPickCookDish(actor, shortName, role) {
    const idleStove = state.stoves.find((st) => st.status === 'idle' && !isStoveClaimedForCook(st.index, actor));
    if (!idleStove) return false;

    let bestDish = null;
    let lowestP = Infinity;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (!g || g.status !== 'waiting' || isSeatBeingServed(s)) continue;
      const dish = DISH_MAP[g.orderId];
      if (!dish) continue;
      // 全部厨师（含 Lv.1 周铁柱 / 顾承豪 / 陈老爹）均可烹煮任意 Tier 1/2/3 菜品，绝不罢工！
      const demandCount = state.seats.filter(
        (seatObj, idx) =>
          seatObj.guest &&
          seatObj.guest.status === 'waiting' &&
          seatObj.guest.orderId === dish.id &&
          !isSeatBeingServed(idx)
      ).length;
      const stoveSupply = state.stoves.filter((st) => st.status !== 'idle' && st.dishId === dish.id).length;
      const walkSupply = state.staffActors.filter(
        (other) => other !== actor && other.action === 'cook_walk' && other.targetDishId === dish.id
      ).length;
      if (stoveSupply + walkSupply >= demandCount) continue;
      const hasStock = dish.ingredients.every((mId) => (state.stock[mId] || 0) > 0);
      if (!hasStock) continue;
      if (g.patienceMs < lowestP) {
        lowestP = g.patienceMs;
        bestDish = dish;
      }
    }
    if (!bestDish) return false;

    actor.action = 'cook_walk';
    actor.targetStove = idleStove.index;
    actor.targetDishId = bestDish.id;
    actor.actionTag = role === 'cook' ? `${shortName} 去烤菜` : `${shortName} 去掌勺`;
    return true;
  }

  function tryPickSoothe(actor, shortName, maxRatio) {
    if ((actor.sootheTimerMs || 0) > 0) return false;
    const needIdx = findNeediestSootheSeat(maxRatio, actor);
    if (needIdx < 0) return false;
    actor.action = 'soothe';
    actor.targetSeat = needIdx;
    actor.actionTag = `${shortName} 安抚中!`;
    return true;
  }

  function updateStaffActors(clampedMs, dtSec) {
    if (state.staffActors.length === 0) return;
    const layout = getLayout();

    for (let i = 0; i < state.staffActors.length; i++) {
      const actor = state.staffActors[i];
      const entry = state.hiredStaff.find((h) => h.id === actor.id && h.assigned);
      const def = STAFF_MAP[actor.id];
      if (!entry || !def) continue;

      const lv = entry.level || 1;
      const stats = getStaffStats(actor.id, lv);
      const role = def.role;
      const shortName = getStaffShortName(def);
      const moveSpeed = (1.65 + stats.serving * 0.016) * ((role === 'runner' || role === 'legend') && lv >= 3 ? 1.25 : 1.0);
      const isCleanSpecialist = role === 'cleaner' || role === 'host' || role === 'legend';

      // 安抚冷却持续递减（苏糖糖 / 陈老爹）
      if ((role === 'host' || role === 'legend') && (actor.sootheTimerMs || 0) > 0) {
        actor.sootheTimerMs = Math.max(0, actor.sootheTimerMs - clampedMs);
      }

      // 1. 执行进行中的移动与动作
      if (actor.action === 'deliver') {
        const seat = state.seats[actor.targetSeat];
        if (!seat || !seat.guest || seat.guest.status !== 'waiting') {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.carryingOrderId = null;
          actor.targetSeat = -1;
          actor.cooldownMs = 180;
          continue;
        }
        actor.targetXNorm = seatXNorm(actor.targetSeat);
        const diff = actor.targetXNorm - actor.xNorm;
        if (Math.abs(diff) <= moveSpeed * dtSec) {
          actor.xNorm = actor.targetXNorm;
          actor.moving = false;
          const orderId = actor.carryingOrderId;
          const grade = actor.carryingGrade || 'good';
          const seatIdx = actor.targetSeat;
          actor.carryingOrderId = null;
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetSeat = -1;
          actor.cooldownMs = Math.max(240, Math.round(920 - stats.serving * 6));
          completeDelivery({ seatIndex: seatIdx, orderId, grade, staffId: actor.id });
        } else {
          actor.facing = diff >= 0 ? 1 : -1;
          actor.xNorm += Math.sign(diff) * moveSpeed * dtSec;
          actor.moving = true;
        }
        continue;
      }

      if (actor.action === 'brew_drink') {
        const seat = state.seats[actor.targetSeat];
        if (!seat || !seat.guest || seat.guest.status !== 'waiting' || seat.guest.orderId !== actor.carryingOrderId) {
          if (actor.spentKeg && !profile.autoRefillKeg) {
            state.stock.keg = Math.min(state.stockCap.keg, (state.stock.keg || 0) + 1);
          }
          actor.spentKeg = false;
          actor.brewArrived = false;
          actor.action = 'idle';
          actor.actionTag = '';
          actor.carryingOrderId = null;
          actor.targetSeat = -1;
          actor.cooldownMs = 160;
          continue;
        }
        if (!actor.brewArrived) {
          actor.targetXNorm = drinkXNorm(actor.carryingOrderId);
          const diff = actor.targetXNorm - actor.xNorm;
          if (Math.abs(diff) <= moveSpeed * dtSec) {
            actor.xNorm = actor.targetXNorm;
            actor.moving = false;
            actor.brewArrived = true;
            emitSfx('pour');
          } else {
            actor.facing = diff >= 0 ? 1 : -1;
            actor.xNorm += Math.sign(diff) * moveSpeed * dtSec;
            actor.moving = true;
          }
          continue;
        }

        actor.moving = false;
        actor.actionTimerMs -= clampedMs;
        if (actor.actionTimerMs <= 0) {
          let perfProb = 0.35;
          if (role === 'barista') perfProb = lv >= 5 ? 1.0 : lv >= 3 ? 0.92 : 0.85;
          else if (role === 'legend') perfProb = lv >= 5 ? 0.95 : 0.82;
          else if (role === 'runner') perfProb = lv >= 5 ? 0.68 : 0.45;
          actor.carryingGrade = nextRand(state) < perfProb ? 'perfect' : 'good';
          actor.spentKeg = false;
          actor.brewArrived = false;
          actor.action = 'deliver';
          actor.actionTag = `${shortName} 传菜!`;
        }
        continue;
      }

      // 冲向脏碗 -> 抵达后原地停留做 0.45s wiping 动作（肉眼清晰可见擦桌！）
      if (actor.action === 'clean') {
        const seat = state.seats[actor.targetSeat];
        if (!seat || !seat.dirtyBowl) {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetSeat = -1;
          actor.cooldownMs = 140;
          continue;
        }
        actor.targetXNorm = seatXNorm(actor.targetSeat);
        const diff = actor.targetXNorm - actor.xNorm;
        const rushSpeed = isCleanSpecialist ? moveSpeed * 1.2 : moveSpeed;
        if (Math.abs(diff) <= rushSpeed * dtSec) {
          actor.xNorm = actor.targetXNorm;
          actor.moving = false;
          const wipeDuration = STAFF_WIPE_MS; // 固定 0.45s 清晰可见擦桌过程
          const extraTip = role === 'cleaner' && lv >= 5 ? 1 : 0;
          if (!seat.dirtyBowl.cleaning) {
            startCleanBowl(actor.targetSeat, wipeDuration, extraTip, actor.id);
          } else {
            seat.dirtyBowl.cleanerStaffId = seat.dirtyBowl.cleanerStaffId || actor.id;
          }
          actor.action = 'wiping';
          actor.actionTag = `${shortName} 擦桌中!`;
          actor.actionTimerMs = wipeDuration;
          actor.wipeParticleMs = 0;
        } else {
          actor.facing = diff >= 0 ? 1 : -1;
          actor.xNorm += Math.sign(diff) * rushSpeed * dtSec;
          actor.moving = true;
        }
        continue;
      }

      // 原地擦桌 0.45s 过程（绿色徽章「小满 擦桌中!」+ 持续像素水光粒子 + 完成后入账！）
      if (actor.action === 'wiping') {
        actor.moving = false;
        actor.actionTag = `${shortName} 擦桌中!`;
        const seat = state.seats[actor.targetSeat];
        actor.actionTimerMs -= clampedMs;
        actor.wipeParticleMs = (actor.wipeParticleMs || 0) + clampedMs;
        if (actor.wipeParticleMs >= 110) {
          actor.wipeParticleMs = 0;
          const sr = layout.seats[actor.targetSeat];
          if (sr) {
            addParticles(sr.cx, sr.y + sr.h * 0.72, 3, {
              color: nextRand(state) > 0.4 ? '#aef6ff' : PALETTE.mint,
              size: 5,
              speed: 58,
              gravity: 25,
              life: 0.36,
            });
          }
        }
        if (!seat || !seat.dirtyBowl || actor.actionTimerMs <= 0) {
          if (seat && seat.dirtyBowl) {
            completeCleanBowl(actor.targetSeat, seat.dirtyBowl.extraTip || (role === 'cleaner' && lv >= 5 ? 1 : 0), actor.id);
          }
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetSeat = -1;
          actor.cooldownMs = Math.max(220, Math.round(720 - stats.serving * 4));
        }
        continue;
      }

      // 前往料盒补料 -> 抵达后进入持续 refilling_work 直到补满！
      if (actor.action === 'refill') {
        const mId = actor.targetMat;
        const mat = MATERIAL_MAP[mId];
        const task = state.refills && state.refills[mId];
        const cap = state.stockCap[mId] || (mat ? mat.baseCap : 4);
        if (!mat || !task || (!task.refilling && (state.stock[mId] || 0) >= cap)) {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetMat = null;
          actor.cooldownMs = 160;
          continue;
        }
        actor.targetXNorm = materialXNorm(mId);
        const diff = actor.targetXNorm - actor.xNorm;
        if (Math.abs(diff) <= moveSpeed * dtSec) {
          actor.xNorm = actor.targetXNorm;
          actor.moving = false;
          if (!task.refilling && (state.stock[mId] || 0) < cap) {
            handleRefillTap(mId, { byStaff: true });
          }
          task.staffId = actor.id;
          actor.action = 'refilling_work';
          actor.actionTag = getStaffRefillWorkTag(shortName, mId);
          actor.prepParticleMs = 0;
        } else {
          actor.facing = diff >= 0 ? 1 : -1;
          actor.xNorm += Math.sign(diff) * moveSpeed * dtSec;
          actor.moving = true;
        }
        continue;
      }

      // 驻守料盒持续补料，绝不点一下就走开发呆！直到补满为止！
      if (actor.action === 'refilling_work') {
        actor.moving = false;
        const mId = actor.targetMat;
        const mat = MATERIAL_MAP[mId];
        const task = state.refills && state.refills[mId];
        const cap = state.stockCap[mId] || (mat ? mat.baseCap : 4);
        if (!mat || !task) {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetMat = null;
          actor.cooldownMs = 180;
          continue;
        }

        actor.actionTag = getStaffRefillWorkTag(shortName, mId);
        if (!task.refilling && (state.stock[mId] || 0) >= cap) {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetMat = null;
          actor.cooldownMs = Math.max(220, Math.round(760 - stats.prep * 5));
          emitEvent('staff_refill', { staffId: actor.id, materialId: mId, qty: state.stock[mId], cap });
          continue;
        }

        if (!task.refilling && (state.stock[mId] || 0) < cap) {
          handleRefillTap(mId, { byStaff: true });
        }

        if (task.refilling) {
          task.staffId = actor.id;
          const prepSpeedBonus = 0.55 + stats.prep * 0.008 + (role === 'prep' && lv >= 3 ? 0.25 : 0) + (role === 'prep' && lv >= 5 ? 0.3 : 0);
          task.elapsedMs += clampedMs * prepSpeedBonus;
          task.refillProgress = clamp(task.elapsedMs / task.durationMs, 0, 1);
          actor.prepParticleMs = (actor.prepParticleMs || 0) + clampedMs;
          if (actor.prepParticleMs >= 220) {
            actor.prepParticleMs = 0;
            emitMaterialPrepParticles(mId, false);
          }
          if (task.elapsedMs >= task.durationMs) {
            completeMaterialRefill(mId, true, actor.id);
            actor.action = 'idle';
            actor.actionTag = '';
            actor.targetMat = null;
            actor.cooldownMs = Math.max(220, Math.round(760 - stats.prep * 5));
            emitEvent('staff_refill', { staffId: actor.id, materialId: mId, qty: state.stock[mId], cap });
          }
        }
        continue;
      }

      // 厨师走向空灶位 -> 真正下锅烹制全菜系（Tier 1/2/3）！
      if (actor.action === 'cook_walk') {
        const dish = DISH_MAP[actor.targetDishId];
        const stillNeeded = Boolean(
          dish &&
          state.seats.some((s, idx) => s.guest && s.guest.status === 'waiting' && s.guest.orderId === dish.id && !isSeatBeingServed(idx))
        );
        if (!dish || !stillNeeded) {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetStove = -1;
          actor.targetDishId = null;
          actor.cooldownMs = 140;
          continue;
        }
        let stove = state.stoves[actor.targetStove];
        if (!stove || stove.status !== 'idle') {
          stove = state.stoves.find((st) => st.status === 'idle' && !isStoveClaimedForCook(st.index, actor));
          if (!stove) {
            actor.action = 'idle';
            actor.actionTag = '';
            actor.targetStove = -1;
            actor.targetDishId = null;
            actor.cooldownMs = 180;
            continue;
          }
          actor.targetStove = stove.index;
        }
        actor.targetXNorm = stoveXNorm(actor.targetStove);
        const diff = actor.targetXNorm - actor.xNorm;
        if (Math.abs(diff) <= moveSpeed * dtSec) {
          actor.xNorm = actor.targetXNorm;
          actor.moving = false;
          const baseRoleMult = role === 'legend' ? 1.25 : role === 'chef' ? 1.22 : 1.0;
          const cookSpeedMult = baseRoleMult + stats.cooking * 0.005 + (lv >= 3 ? 0.14 : 0) + (lv >= 5 ? 0.14 : 0);
          const cookRes = startCookDish(dish.id, cookSpeedMult, actor.targetStove);
          if (cookRes.action === 'cook_start') {
            actor.action = 'cook';
            actor.actionTag = role === 'cook' ? `${shortName} 烤菜中!` : `${shortName} 掌勺!`;
            actor.actionTimerMs = 620;
            actor.targetDishId = null;
            emitEvent('staff_cook', { staffId: actor.id, dishId: dish.id, stoveIndex: cookRes.detail.stoveIndex });
          } else {
            actor.action = 'idle';
            actor.actionTag = '';
            actor.targetStove = -1;
            actor.targetDishId = null;
            actor.cooldownMs = 160;
          }
        } else {
          actor.facing = diff >= 0 ? 1 : -1;
          actor.xNorm += Math.sign(diff) * moveSpeed * dtSec;
          actor.moving = true;
        }
        continue;
      }

      if (actor.action === 'cook') {
        actor.moving = false;
        actor.actionTimerMs -= clampedMs;
        if (actor.actionTimerMs <= 0) {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetStove = -1;
          actor.cooldownMs = Math.max(260, Math.round(960 - stats.cooking * 6));
        }
        continue;
      }

      // 主动巡场走到座位旁安抚耐心 < 85% 的等待顾客（苏糖糖 / 陈老爹）
      if (actor.action === 'soothe') {
        const seat = state.seats[actor.targetSeat];
        if (!seat || !seat.guest || seat.guest.status !== 'waiting') {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetSeat = -1;
          actor.cooldownMs = 140;
          continue;
        }
        actor.targetXNorm = seatXNorm(actor.targetSeat);
        const diff = actor.targetXNorm - actor.xNorm;
        if (Math.abs(diff) <= moveSpeed * dtSec) {
          actor.xNorm = actor.targetXNorm;
          actor.moving = false;
          const guest = seat.guest;
          const restorePct = lv >= 5 ? 0.22 : lv >= 3 ? 0.18 : 0.14;
          const beforeMs = guest.patienceMs;
          guest.patienceMs = Math.min(guest.maxPatienceMs, guest.patienceMs + guest.maxPatienceMs * restorePct);
          const restoredMs = Math.round(guest.patienceMs - beforeMs);
          const sr = layout.seats[actor.targetSeat];
          if (sr) {
            addParticles(sr.cx, sr.cy - 18, 5, { spriteKey: 'fx_heart', size: 13, speed: 52, gravity: -32, life: 0.72 });
            addPopup(`${shortName} 笑迎安抚!`, sr.cx, sr.cy - 28, '#ff96b8', false);
          }
          actor.action = 'soothe_done';
          actor.actionTag = `${shortName} 笑迎安抚!`;
          actor.actionTimerMs = 520;
          actor.sootheTimerMs = Math.max(1800, 3600 - stats.charm * 18);
          emitEvent('staff_soothe', { staffId: actor.id, seatIndex: actor.targetSeat, restoredMs });
        } else {
          actor.facing = diff >= 0 ? 1 : -1;
          actor.xNorm += Math.sign(diff) * moveSpeed * dtSec;
          actor.moving = true;
        }
        continue;
      }

      if (actor.action === 'soothe_done') {
        actor.moving = false;
        actor.actionTimerMs -= clampedMs;
        if (actor.actionTimerMs <= 0) {
          actor.action = 'idle';
          actor.actionTag = '';
          actor.targetSeat = -1;
          actor.cooldownMs = 180;
        }
        continue;
      }

      // 空闲时的短暂气泡清除与回位
      if (actor.actionTimerMs > 0) {
        actor.actionTimerMs -= clampedMs;
        if (actor.actionTimerMs <= 0) actor.actionTag = '';
      }

      // 关键零延迟抢单：脏碗 / 断货出现时，对应专精员工立刻清零冷却出发！
      if (actor.cooldownMs > 0) {
        const urgentClean = isCleanSpecialist && Boolean(findUnclaimedDirtySeat(actor));
        const urgentPrep = role === 'prep' && ['cilantro', 'sauce', 'keg'].some((mId) => (state.stock[mId] || 0) === 0 && !isMaterialClaimed(mId, actor));
        const urgentBaristaKeg = role === 'barista' && (state.stock.keg || 0) === 0 && !isMaterialClaimed('keg', actor);
        if (urgentClean || urgentPrep || urgentBaristaKeg) {
          actor.cooldownMs = 0;
        } else {
          actor.cooldownMs -= clampedMs;
          const homeDiff = actor.homeXNorm - actor.xNorm;
          if (Math.abs(homeDiff) > 0.03) {
            actor.facing = homeDiff >= 0 ? 1 : -1;
            actor.xNorm += Math.sign(homeDiff) * 0.85 * dtSec;
            actor.moving = true;
          } else {
            actor.moving = false;
          }
          continue;
        }
      }

      // 2. 依据全部 8 名员工清晰分工挑选下一项真实任务（绝无死锁、绝不罢工！）
      let pickedTask = false;

      if (role === 'cleaner') {
        // 林小满：零延迟抢擦脏桌 -> 顺手端出锅菜/饮品 -> Lv.3+ 辅助倒饮
        pickedTask =
          tryPickClean(actor, shortName) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickServeReadyDrink(actor, shortName) ||
          (lv >= 3 && tryPickBrewDrink(actor, shortName, role, stats, false));
      } else if (role === 'runner') {
        // 赵大奔：优先端出锅菜/饮品 -> 帮倒三饮（茶桶空时不卡死，立刻切冰水/擦桌！）-> 擦桌
        pickedTask =
          tryPickServeReadyDish(actor, shortName) ||
          tryPickServeReadyDrink(actor, shortName) ||
          tryPickBrewDrink(actor, shortName, role, stats, true) ||
          tryPickClean(actor, shortName);
      } else if (role === 'prep') {
        // 王翠花：断货最高优先 -> 库存<=cap/2持续驻守补满三料盒 -> 空闲顺手清桌/传菜
        pickedTask =
          tryPickRefill(actor, shortName, ['cilantro', 'sauce', 'keg'], 'empty') ||
          tryPickRefill(actor, shortName, ['cilantro', 'sauce', 'keg'], 'half') ||
          tryPickClean(actor, shortName) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickServeReadyDrink(actor, shortName);
      } else if (role === 'cook') {
        // 周铁柱：缺厨房料先补 -> 从 Lv.1 烹煮全部激活菜单菜品(Tier 1/2/3全做!) -> 顺手传菜 -> 见底补料
        pickedTask =
          tryPickRefill(actor, shortName, ['cilantro', 'sauce'], 'empty') ||
          tryPickCookDish(actor, shortName, role) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickRefill(actor, shortName, ['cilantro', 'sauce'], 'low1');
      } else if (role === 'barista') {
        // 许清茶：茶桶空优先驻守补满 -> 端现成饮品 -> 高完美率冲泡全部3饮 -> 茶桶<=cap/2主动驻守补满 -> 顺手传菜/擦桌
        pickedTask =
          tryPickRefill(actor, shortName, ['keg'], 'empty') ||
          tryPickServeReadyDrink(actor, shortName) ||
          tryPickBrewDrink(actor, shortName, role, stats, false) ||
          tryPickRefill(actor, shortName, ['keg'], 'half') ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickClean(actor, shortName);
      } else if (role === 'host') {
        // 苏糖糖：急客(<55%)优先安抚 -> 擦脏桌 -> 主动巡场安抚(<85%) -> 顺手端菜/饮品，绝不站桩！
        pickedTask =
          tryPickSoothe(actor, shortName, 0.55) ||
          tryPickClean(actor, shortName) ||
          tryPickSoothe(actor, shortName, 0.85) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickServeReadyDrink(actor, shortName);
      } else if (role === 'chef') {
        // 顾承豪：食材/辣酱见底先补 -> 高速掌勺全部12道菜 -> 出锅传菜 -> 库存<=cap/2补料
        pickedTask =
          tryPickRefill(actor, shortName, ['cilantro', 'sauce'], 'empty') ||
          tryPickCookDish(actor, shortName, role) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickRefill(actor, shortName, ['cilantro', 'sauce'], 'half');
      } else if (role === 'legend') {
        // 陈老爹：全能防死锁队列（救急客 -> 清灶端菜 -> 抢补空料 -> 下锅全菜 -> 完美饮品 -> 擦桌 -> 巡场安抚 -> 补半料）
        pickedTask =
          tryPickSoothe(actor, shortName, 0.45) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickServeReadyDrink(actor, shortName) ||
          tryPickRefill(actor, shortName, ['cilantro', 'sauce', 'keg'], 'empty') ||
          tryPickCookDish(actor, shortName, role) ||
          tryPickBrewDrink(actor, shortName, role, stats, false) ||
          tryPickClean(actor, shortName) ||
          tryPickSoothe(actor, shortName, 0.85) ||
          tryPickRefill(actor, shortName, ['cilantro', 'sauce', 'keg'], 'half');
      }

      if (!pickedTask) {
        actor.cooldownMs = isCleanSpecialist ? 180 : 240;
      }
    }
  }

  function startDay(dayNumber, preserveCoins) {
    const nextDay = Math.max(1, Math.floor(dayNumber || 1));
    state.day = nextDay;
    if (nextDay > state.unlockedDay) state.unlockedDay = nextDay;
    state.phase = 'playing';
    state.dayElapsedSec = 0;
    state.waveIndex = 0;
    state.dayCoins = 0;
    state.dayBaseRevenue = 0;
    state.dayTips = 0;
    state.dayWageDue = 0;
    state.dayWagePaid = 0;
    state.dayNetProfit = 0;
    state.dayServed = 0;
    state.dayPerfectDrinks = 0;
    state.dayMaxCombo = 0;
    state.dayMissed = 0;
    state.dayGoalBonus = 0;
    state.combo = 0;
    state.feverCharge = 0;
    state.feverActive = false;
    state.feverRemainMs = 0;
    state.feverCooldownMs = 0;
    state.nightEvent = getNightEventForDay(nextDay);
    state.dayEventBannerSec = 4.2;
    state.dailyGoal = createDailyGoalState(nextDay, state.nightEvent);
    state.trashMode = false;
    state.trashHintSec = 0;
    state.activeAdId = null;
    state.dayFlowBonus = 0;
    state.dayVipBonus = 0;
    state.lastPlayerActionSec = state.timeSec;
    if (preserveCoins === false) {
      state.coins = 0;
    }

    sanitizeActiveMenuDishes();
    state.stockCap = computeStockCaps(state.upgrades);
    state.stock = {
      cilantro: Math.min(state.stockCap.cilantro, nextDay === 1 ? MATERIAL_MAP.cilantro.startQty : 2),
      sauce: Math.min(state.stockCap.sauce, MATERIAL_MAP.sauce.startQty),
      keg: Math.min(state.stockCap.keg, MATERIAL_MAP.keg.startQty + (nextDay > 1 ? 1 : 0)),
    };
    state.refills = createInitialRefills();

    const tierCfg = getShopTierCfg();
    state.seats = [];
    for (let i = 0; i < tierCfg.seats; i++) state.seats.push(createSeatSlot(i));
    state.queue = [];
    state.maxQueue = tierCfg.maxQueue;
    state.stoves = [];
    for (let i = 0; i < tierCfg.stoves; i++) state.stoves.push(createStoveSlot(i));

    state.pouring.active = false;
    state.pouring.drinkId = null;
    state.readyDrink = null;
    state.staffActors = [];
    syncStaffActors();
    const chefStartX = state.staffActors.length >= 3 ? 0.92 : 0.78;
    state.chef = {
      xNorm: chefStartX,
      targetXNorm: chefStartX,
      facing: -1,
      moving: false,
      carryingOrderId: null,
      deliveries: [],
    };

    state.recentLeftCustomerIds = [];
    if (preserveCoins === false) {
      state.recentCustomerHistory = [];
    }
    state.scriptedStage = 0;
    state.spawnTimerMs = 2200;

    // 立即安排首位食客进店，保证首帧画面鲜活不空场！
    if (nextDay === 1) {
      spawnGuest('cust_diver', 'drink_tea', 0);
      state.scriptedStage = 1;
    } else {
      spawnGuest(null, null, 0);
      state.scriptedStage = 3;
      state.spawnTimerMs = 1500;
    }
    emitEvent('day_start', { day: state.day, nightEvent: state.nightEvent.id, dailyGoal: state.dailyGoal.title });
  }

  function finishDayToSummary() {
    const dayCfg = getDayCfg();
    state.phase = 'day_summary';
    state.pouring.active = false;
    state.trashMode = false;
    state.feverActive = false;
    state.feverRemainMs = 0;
    state.feverCooldownMs = 0;

    // 1. 结算每日支线小目标额外奖励（¥60~¥180）
    const goal = state.dailyGoal;
    let goalBonus = 0;
    if (goal) {
      if (goal.type === 'zero_missed' && !goal.failed && state.dayMissed === 0 && state.dayServed >= goal.target) {
        goal.completed = true;
      }
      if (goal.completed) {
        goalBonus = goal.reward || 0;
        state.coins += goalBonus;
        state.totalCoins += goalBonus;
        state.dayCoins += goalBonus;
        state.dayTips += goalBonus;
        if (state.dayCoins > state.bestScore) state.bestScore = state.dayCoins;
      }
    }
    state.dayGoalBonus = goalBonus;

    // 2. 真实每日打烊收支账本：营业毛利 + 小费/支线奖 - 上岗员工日薪（保底不扣成负债）
    const wageDue = computeScheduledDailyWage();
    const maxSafeDeduct = Math.min(state.coins, state.dayCoins);
    const wagePaid = Math.min(wageDue, maxSafeDeduct);
    state.coins = Math.max(0, state.coins - wagePaid);
    state.dayWageDue = wageDue;
    state.dayWagePaid = wagePaid;
    state.dayNetProfit = Math.max(0, state.dayCoins - wagePaid);

    const stars = state.dayCoins >= dayCfg.targetCoins * 1.35 ? 3 : state.dayCoins >= dayCfg.targetCoins ? 2 : 1;
    const prevStars = state.dayStars[String(state.day)] || 0;
    if (stars > prevStars) state.dayStars[String(state.day)] = stars;

    // 3. 无限关卡解锁：打完任意一天自动解锁下一天（1→2→3→...→12→13→14→15...永不卡第3关！）
    if (state.day + 1 > state.unlockedDay) {
      state.unlockedDay = state.day + 1;
    }
    state.summaryTargetDay = state.day + 1;

    emitSfx('finish');
    persistProgress();
    emitEvent('day_complete', {
      day: state.day,
      dayCoins: state.dayCoins,
      dayBaseRevenue: state.dayBaseRevenue,
      dayTips: state.dayTips,
      dayGoalBonus: goalBonus,
      dayWageDue: wageDue,
      dayWagePaid: wagePaid,
      dayNetProfit: state.dayNetProfit,
      stars,
      unlockedDay: state.unlockedDay,
      dayServed: state.dayServed,
      dayPerfectDrinks: state.dayPerfectDrinks,
      dayMaxCombo: state.dayMaxCombo,
    });
  }

  // 智能 1 秒动态像素引导评估
  function computeGuideTarget(layout) {
    if (state.phase !== 'playing' || state.trashMode) return null;
    const idleSec = state.timeSec - state.lastPlayerActionSec;
    const activeGuide = state.servedCount < 3 || idleSec > 3.5;
    if (!activeGuide) return null;

    const findHitbox = (id) => layout.hitboxes.find((h) => h.id === id) || null;
    const isRefilling = (mId) => Boolean(state.refills && state.refills[mId] && state.refills[mId].refilling);

    if (state.pouring.active) {
      return null;
    }

    for (let i = 0; i < state.seats.length; i++) {
      const g = state.seats[i].guest;
      if (g && g.status === 'waiting' && !isSeatBeingServed(i)) {
        const ready = state.stoves.find((s) => s.status === 'ready' && s.dishId === g.orderId);
        if (ready) {
          const r = findHitbox(`seat_${i}`);
          if (r) return { action: 'serve', hitboxId: r.id, label: '点客上餐', rect: r };
        }
      }
    }

    for (let i = 0; i < state.seats.length; i++) {
      const g = state.seats[i].guest;
      if (!g || g.status !== 'waiting') continue;
      const item = ORDER_ITEM_MAP[g.orderId];
      if (!item) continue;
      if (item.kind === 'drink' && !profile.autoRefillKeg && (state.stock.keg || 0) <= 0 && !isRefilling('keg')) {
        const r = findHitbox('btn_refill_keg');
        if (r) return { action: 'refill', hitboxId: r.id, label: '点换茶桶', rect: r };
      }
      if (item.kind === 'dish') {
        const alreadyStarted = state.stoves.some((s) => s.status !== 'idle' && s.dishId === g.orderId);
        if (!alreadyStarted) {
          const missing = item.ingredients.find((mId) => (state.stock[mId] || 0) <= 0 && !isRefilling(mId));
          if (missing) {
            const r = findHitbox(`btn_refill_${missing}`);
            if (r) {
              return {
                action: 'refill',
                hitboxId: r.id,
                label: missing === 'cilantro' ? '点补香菜' : '点补辣酱',
                rect: r,
              };
            }
          }
        }
      }
    }

    if (!state.pouring.active && (profile.autoRefillKeg || (state.stock.keg || 0) > 0)) {
      for (let i = 0; i < state.seats.length; i++) {
        const g = state.seats[i].guest;
        if (!g || g.status !== 'waiting') continue;
        const item = ORDER_ITEM_MAP[g.orderId];
        if (item && item.kind === 'drink' && !isSeatBeingServed(i)) {
          const r = findHitbox(`btn_${item.id}`);
          if (r) return { action: 'drink', hitboxId: r.id, label: item.guideTag, rect: r };
        }
      }
    }

    for (let i = 0; i < state.seats.length; i++) {
      const g = state.seats[i].guest;
      if (!g || g.status !== 'waiting') continue;
      const item = ORDER_ITEM_MAP[g.orderId];
      if (item && item.kind === 'dish') {
        const hasAllStock = item.ingredients.every((mId) => (state.stock[mId] || 0) > 0);
        const started = state.stoves.some((s) => s.status !== 'idle' && s.dishId === item.id);
        if (hasAllStock && !started && state.stoves.some((s) => s.status === 'idle')) {
          const r = findHitbox(`btn_${item.id}`);
          if (r) return { action: 'dish', hitboxId: r.id, label: item.guideTag, rect: r };
        }
      }
    }

    if (state.queue.length > 0) {
      const dirtySeat = state.seats.find((s) => s.dirtyBowl && !s.dirtyBowl.cleaning);
      if (dirtySeat) {
        const r = findHitbox(`seat_${dirtySeat.index}`);
        if (r) return { action: 'clean', hitboxId: r.id, label: '点收空碗', rect: r };
      }
    }

    const emptyMat = activeMaterials.find((m) => (state.stock[m.id] || 0) <= 0 && !isRefilling(m.id));
    if (emptyMat) {
      const r = findHitbox(`btn_refill_${emptyMat.id}`);
      if (r) return { action: 'refill', hitboxId: r.id, label: `点${emptyMat.refillHint}`, rect: r };
    }
    const wave = WAVE_PHASES[state.waveIndex];
    if (wave && wave.id === 'lull') {
      const lowMat = activeMaterials.find((m) => (state.stock[m.id] || 0) <= 1 && !isRefilling(m.id));
      if (lowMat) {
        const r = findHitbox(`btn_refill_${lowMat.id}`);
        if (r) return { action: 'refill', hitboxId: r.id, label: '趁空补料', rect: r };
      }
    }

    return null;
  }

  function update(dtMs) {
    const clampedMs = clamp(Number(dtMs) || 0, 0, 100);
    if (clampedMs <= 0) return;

    // 暂停状态：彻底冻结全部计时器、顾客耐心、烹制、补料、狂热与员工 AI！
    if (state.phase === 'paused') return;

    const dtSec = clampedMs / 1000;
    state.tickCount += 1;
    state.timeSec += dtSec;

    if (state.trashHintSec > 0) {
      state.trashHintSec = Math.max(0, state.trashHintSec - dtSec);
    }

    const flashKeys = Object.keys(state.btnFlashes);
    for (let i = 0; i < flashKeys.length; i++) {
      const k = flashKeys[i];
      state.btnFlashes[k] -= dtSec;
      if (state.btnFlashes[k] <= 0) delete state.btnFlashes[k];
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dtSec;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      if (pt.targetX !== null && pt.targetY !== null) {
        pt.x += (pt.targetX - pt.x) * Math.min(1, dtSec * 7.2);
        pt.y += (pt.targetY - pt.y) * Math.min(1, dtSec * 7.2);
        if (pt.arcLift) {
          const t = 1 - pt.life / pt.maxLife;
          pt.y -= Math.sin(t * Math.PI) * pt.arcLift * dtSec * 3.2;
        }
      } else {
        pt.vy += pt.gravity * dtSec;
        pt.x += pt.vx * dtSec;
        pt.y += pt.vy * dtSec;
      }
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= dtSec;
      pop.y += pop.vy * dtSec;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }

    if (state.phase !== 'playing') return;

    state.dayElapsedSec += dtSec;
    if (state.dayEventBannerSec > 0) {
      state.dayEventBannerSec = Math.max(0, state.dayEventBannerSec - dtSec);
    }
    const dayCfg = getDayCfg();
    const ev = state.nightEvent || getNightEventForDay(state.day);

    // 满堂红狂热倒计时 + 12 秒狂热冷却期（冷却期内不累计新狂热能量！）
    if (state.feverActive) {
      state.feverRemainMs -= clampedMs;
      if (state.feverRemainMs <= 0) {
        state.feverActive = false;
        state.feverRemainMs = 0;
        state.feverCharge = 0;
        state.feverCooldownMs = FEVER_CONFIG.cooldownMs || 12000;
        emitEvent('fever_end', { day: state.day, cooldownMs: state.feverCooldownMs });
      }
    } else if ((state.feverCooldownMs || 0) > 0) {
      state.feverCooldownMs = Math.max(0, state.feverCooldownMs - clampedMs);
      if (state.feverCooldownMs === 0) {
        emitEvent('fever_cooldown_end', { day: state.day });
      }
    }

    if (state.mode === 'full' && state.dayElapsedSec >= dayCfg.durationSec) {
      finishDayToSummary();
      return;
    }

    const { index: nextWaveIdx, phase: wavePhase } = getWavePhase(state.dayElapsedSec);
    if (nextWaveIdx !== state.waveIndex) {
      state.waveIndex = nextWaveIdx;
      const layout = getLayout();
      addPopup(
        wavePhase.id === 'midnight_peak' ? '深夜爆单潮来袭!' : wavePhase.id === 'lull' ? '客流波谷 · 趁空补料' : `${wavePhase.name}!`,
        layout.box.left + layout.sw * 0.5,
        layout.diningY + 24,
        wavePhase.badgeColor,
        true
      );
      emitEvent('wave_change', { waveId: wavePhase.id, waveName: wavePhase.name });
    }

    // 1. 脚本化开场 + 动态波峰波谷刷客
    if (state.scriptedStage === 1 && state.dayElapsedSec >= 2.0) {
      const activeDishes = getActiveDishes();
      const secondDish = activeDishes.some((d) => d.id === 'dish_skewer') ? 'dish_skewer' : activeDishes[0].id;
      spawnGuest('cust_cat', secondDish, 1);
      state.scriptedStage = 2;
    } else if (state.scriptedStage === 2 && state.dayElapsedSec >= 5.6) {
      const activeDishes = getActiveDishes();
      const thirdDish = activeDishes.some((d) => d.id === 'dish_wrap') ? 'dish_wrap' : activeDishes[0].id;
      spawnGuest('cust_rider', thirdDish, 2);
      state.scriptedStage = 3;
      state.spawnTimerMs = state.seats.length >= 4 ? 1400 : 3200;
    } else if (state.scriptedStage >= 3) {
      state.spawnTimerMs -= clampedMs;
      const occupiedCount = state.seats.filter((s) => s.guest).length;
      const effPairChance = (wavePhase.pairChance || 0) * (typeof dayCfg.pairScale === 'number' ? dayCfg.pairScale : 1);
      if (state.spawnTimerMs <= 0) {
        const spawned = spawnGuest();
        if (spawned && effPairChance > 0 && nextRand(state) < effPairChance) {
          spawnGuest();
        }
        const flowScale = (1 + (state.dayFlowBonus || 0) + (state.shopTier >= 2 ? 0.12 : 0)) * (ev.flowScale || 1);
        const jitter = 0.85 + nextRand(state) * 0.3;
        state.spawnTimerMs = Math.round((wavePhase.intervalMs / (dayCfg.speedMult * flowScale)) * jitter);
      } else if (occupiedCount === 0 && state.queue.length === 0 && wavePhase.id !== 'lull') {
        const emptyCap = Math.max(1200, Math.round(3300 / Math.max(0.58, dayCfg.speedMult)));
        if (state.spawnTimerMs > emptyCap) {
          state.spawnTimerMs = emptyCap;
        }
      }
    }

    // 2. 自动茶酒机升级缓慢回补茶桶
    if (state.upgrades.dispenser > 0 && state.stock.keg < state.stockCap.keg && !(state.refills.keg && state.refills.keg.refilling)) {
      state.autoKegTimerMs += clampedMs;
      const interval = Math.max(4200, 14500 - state.upgrades.dispenser * 2100);
      if (state.autoKegTimerMs >= interval) {
        state.autoKegTimerMs = 0;
        state.stock.keg = Math.min(state.stockCap.keg, state.stock.keg + 1);
      }
    }

    // 2b. 原材料补给站真实处理进度推进
    for (let i = 0; i < MATERIALS.length; i++) {
      const mId = MATERIALS[i].id;
      const task = state.refills && state.refills[mId];
      if (!task) continue;
      if (task.doneFlashSec > 0) {
        task.doneFlashSec = Math.max(0, task.doneFlashSec - dtSec);
      }
      if (!task.refilling) continue;

      task.elapsedMs += clampedMs;
      task.refillProgress = clamp(task.elapsedMs / task.durationMs, 0, 1);
      task.particleTimerMs += clampedMs;
      if (task.particleTimerMs >= 210) {
        task.particleTimerMs = 0;
        emitMaterialPrepParticles(mId, false);
      }
      if (task.elapsedMs >= task.durationMs) {
        const helperId = task.staffId || null;
        task.staffId = null;
        completeMaterialRefill(mId, false, helperId);
      }
    }

    // 3. 倒饮液面实时上升
    if (state.pouring.active) {
      state.pouring.level += state.pouring.speed * dtSec;
      if (state.pouring.level >= 0.96) {
        finishPour('good');
      }
    }

    if (state.readyDrink) {
      state.readyDrink.ttlMs -= clampedMs;
      if (state.readyDrink.ttlMs <= 0) {
        state.readyDrink = null;
      }
    }

    // 4. 多灶台烹制推进（满堂红狂热期间灶台烹制速度实时 +40%！）
    state.ambientTimerMs += clampedMs;
    const emitAmbient = state.ambientTimerMs >= 260;
    if (emitAmbient) state.ambientTimerMs = 0;

    const layout = getLayout();
    const feverCookMult = state.feverActive ? FEVER_CONFIG.cookSpeedMult : 1;
    for (let i = 0; i < state.stoves.length; i++) {
      const st = state.stoves[i];
      if (st.status === 'cooking') {
        st.elapsedMs += clampedMs * feverCookMult;
        st.progress = clamp(st.elapsedMs / st.durationMs, 0, 1);
        if (emitAmbient && layout.stoves[i]) {
          const sr = layout.stoves[i];
          addParticles(sr.x + sr.w * 0.5, sr.y + sr.h * 0.35, 1, {
            color: state.feverActive ? PALETTE.gold : nextRand(state) > 0.4 ? '#fff4d6' : PALETTE.emberOrange,
            size: 4,
            speed: 24,
            gravity: -35,
            life: 0.6,
          });
        }
        if (st.elapsedMs >= st.durationMs) {
          st.status = 'ready';
          st.progress = 1;
          emitSfx('bell');
          if (layout.stoves[i]) {
            const sr = layout.stoves[i];
            addParticles(sr.x + sr.w * 0.5, sr.y + sr.h * 0.3, 6, {
              spriteKey: 'fx_star',
              size: 13,
              speed: 75,
              gravity: 30,
              life: 0.6,
            });
          }
          emitEvent('dish_ready', { stoveIndex: i, dishId: st.dishId });
        }
      }
    }

    // 5. 跑堂大厨移动与送餐结算
    const chef = state.chef;
    if (chef.deliveries.length > 0) {
      const task = chef.deliveries[0];
      chef.carryingOrderId = task.orderId;
      chef.targetXNorm = seatXNorm(task.seatIndex);
      const diff = chef.targetXNorm - chef.xNorm;
      const runSpeed = 2.6;
      if (Math.abs(diff) <= runSpeed * dtSec) {
        chef.xNorm = chef.targetXNorm;
        chef.moving = false;
        chef.carryingOrderId = null;
        chef.deliveries.shift();
        completeDelivery(task);
      } else {
        chef.facing = diff >= 0 ? 1 : -1;
        chef.xNorm += Math.sign(diff) * runSpeed * dtSec;
        chef.moving = true;
      }
    } else {
      chef.carryingOrderId = null;
      const idleX = state.staffActors.length >= 3 ? 0.92 : 0.78;
      const idleDiff = idleX - chef.xNorm;
      if (Math.abs(idleDiff) > 0.03) {
        chef.facing = idleDiff >= 0 ? 1 : -1;
        chef.xNorm += Math.sign(idleDiff) * 0.9 * dtSec;
        chef.moving = true;
      } else {
        chef.facing = -1;
        chef.moving = false;
      }
    }

    // 5b. 上岗像素员工实景移动与自动干活！
    updateStaffActors(clampedMs, dtSec);

    // 计算魅力员工耐心减缓光环
    let charmDrainMult = 1.0;
    const assigned = getAssignedStaffList();
    for (let i = 0; i < assigned.length; i++) {
      const st = getStaffStats(assigned[i].id, assigned[i].level);
      if (st.charm >= 40) {
        charmDrainMult -= Math.min(0.14, (st.charm - 35) * 0.0022);
      }
    }
    charmDrainMult = clamp(charmDrainMult, 0.72, 1.0);

    // 5c. 门口排队区等待计时推进
    for (let i = 0; i < state.queue.length; i++) {
      state.queue[i].queueWaitMs = (state.queue[i].queueWaitMs || 0) + clampedMs;
    }

    // 6. 吧台顾客耐心推进（满堂红狂热期间耐心暂停下降！）、进食完成、留脏碗与排队入座
    const activeMenuList = getActiveDishes();
    for (let i = 0; i < state.seats.length; i++) {
      const slot = state.seats[i];

      if (slot.dirtyBowl) {
        const db = slot.dirtyBowl;
        if (db.cleaning) {
          db.cleanElapsedMs += clampedMs;
          db.cleanProgress = clamp(db.cleanElapsedMs / db.cleanDurationMs, 0, 1);
          db.particleTimerMs += clampedMs;
          if (db.particleTimerMs >= 120) {
            db.particleTimerMs = 0;
            const sr = layout.seats[i];
            if (sr) {
              const bowlY = sr.y + sr.h * 0.78;
              addParticles(sr.cx, bowlY, 2, {
                color: nextRand(state) > 0.45 ? '#eefcff' : PALETTE.cyan,
                size: 4,
                speed: 45,
                gravity: 35,
                life: 0.34,
              });
            }
          }
          if (db.cleanElapsedMs >= db.cleanDurationMs) {
            completeCleanBowl(i, db.extraTip || 0, db.cleanerStaffId || null);
          }
          continue;
        }
        db.ttlMs -= clampedMs;
        if (db.ttlMs <= 0) {
          slot.dirtyBowl = null;
          seatFromQueue();
        }
        continue;
      }

      const g = slot.guest;
      if (!g) continue;

      if (g.enterAnim > 0) {
        g.enterAnim = Math.max(0, g.enterAnim - dtSec * 3.5);
      }

      if (g.status === 'waiting') {
        if (!isSeatBeingServed(i) && !state.feverActive) {
          g.patienceMs -= clampedMs * charmDrainMult;
          if (g.patienceMs <= 0) {
            recordCustomerLeft(g.customerId);
            slot.guest = null;
            state.combo = 0;
            state.feverCharge = 0;
            state.dayMissed += 1;
            if (state.dailyGoal && state.dailyGoal.type === 'zero_missed') {
              state.dailyGoal.failed = true;
            }
            emitSfx('warn');
            const sr = layout.seats[i];
            if (sr) addPopup('顾客离开', sr.cx, sr.cy - 20, PALETTE.coral, false);
            emitEvent('guest_left', { seatIndex: i, customerId: g.customerId });
            seatFromQueue();
          }
        }
      } else if (g.status === 'eating') {
        g.eatMs -= clampedMs;
        if (g.eatMs <= 0) {
          const servedDef = ORDER_ITEM_MAP[g.orderId];
          const doubleChance = clamp((dayCfg.doubleOrderChance || 0) + (ev.doubleOrderBoost || 0), 0, 0.85);
          if (
            !g.hasOrderedSecond &&
            servedDef &&
            servedDef.kind === 'drink' &&
            doubleChance > 0 &&
            nextRand(state) < doubleChance
          ) {
            const dish = activeMenuList[Math.floor(nextRand(state) * activeMenuList.length)];
            g.orderId = dish.id;
            g.status = 'waiting';
            g.hasOrderedSecond = true;
            g.patienceMs = g.maxPatienceMs * 0.92;
            const sr = layout.seats[i];
            if (sr) addPopup('加点热菜!', sr.cx, sr.y + 18, PALETTE.gold, false);
          } else {
            recordCustomerLeft(g.customerId);
            slot.guest = null;
            slot.dirtyBowl = {
              ttlMs: profile.dirtyBowlMs,
              cleaning: false,
              cleanElapsedMs: 0,
              cleanDurationMs: CLEAN_BOWL_MS,
              cleanProgress: 0,
              particleTimerMs: 0,
              extraTip: 0,
              cleanerStaffId: null,
            };
          }
        }
      }
    }
  }

  function handleTap(x, y) {
    state.lastPlayerActionSec = state.timeSec;
    const layout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    lastLayout = layout;

    for (let i = 0; i < layout.hitboxes.length; i++) {
      const hb = layout.hitboxes[i];
      if (!inRect(x, y, hb)) continue;

      // 暂停面板与顶栏暂停按钮
      if (hb.kind === 'open_pause') {
        state.phase = 'paused';
        state.trashMode = false;
        emitSfx('clean');
        emitEvent('game_paused', { paused: true });
        return { handled: true, action: 'paused' };
      }
      if (hb.kind === 'pause_resume') {
        state.phase = 'playing';
        emitSfx('bell');
        emitEvent('game_paused', { paused: false });
        return { handled: true, action: 'resumed' };
      }
      if (hb.kind === 'pause_toggle_mute') {
        state.muted = !state.muted;
        if (!state.muted) emitSfx('bell');
        persistProgress();
        emitEvent('toggle_mute', { muted: state.muted });
        return { handled: true, action: 'toggle_mute', detail: { muted: state.muted } };
      }
      if (hb.kind === 'pause_restart_day') {
        startDay(state.day, true);
        emitSfx('bell');
        return { handled: true, action: 'restart_day', detail: state.day };
      }

      if (hb.kind === 'trash_toggle') {
        return toggleTrashMode();
      }
      if (hb.kind === 'stove') {
        return handleStoveTap(hb.targetId);
      }

      if (state.trashMode && state.phase === 'playing') {
        state.trashMode = false;
        addKitchenBannerPopup('已退出丢弃模式', PALETTE.textMuted, false, 0.85);
        return { handled: true, action: 'trash_cancel' };
      }

      if (hb.kind === 'pour_lock') {
        return lockActivePour();
      }
      if (hb.kind === 'drink') {
        return startDrinkPour(hb.targetId);
      }
      if (hb.kind === 'dish') {
        return startCookDish(hb.targetId);
      }
      if (hb.kind === 'refill') {
        return handleRefillTap(hb.targetId);
      }
      if (hb.kind === 'seat') {
        return handleSeatTap(hb.targetId);
      }
      if (hb.kind === 'open_shop') {
        state.shopReturnPhase = state.phase === 'day_summary' ? 'day_summary' : 'playing';
        state.phase = 'shop';
        state.trashMode = false;
        const badge = getGrowthBadgeInfo(state);
        if (hb.targetId && ['expand', 'staff', 'dishes', 'days', 'dex'].includes(hb.targetId)) {
          state.shopTab = hb.targetId;
        } else if (badge.show && badge.tab === 'dex') {
          state.shopTab = 'dex';
        }
        emitSfx('bell');
        return { handled: true, action: 'open_shop', detail: state.shopTab };
      }
      if (hb.kind === 'close_shop') {
        state.phase = state.shopReturnPhase || 'playing';
        emitSfx('bell');
        return { handled: true, action: 'close_shop' };
      }
      if (hb.kind === 'shop_tab') {
        state.shopTab = hb.targetId;
        state.staffPage = 0;
        state.achPage = 0;
        if (state.shopTab === 'dishes' && state.nightEvent && state.nightEvent.cuisineBonus) {
          state.dishCuisineFilter = state.nightEvent.cuisineBonus;
        }
        emitSfx('clean');
        return { handled: true, action: 'shop_tab', detail: state.shopTab };
      }
      if (hb.kind === 'cuisine_filter') {
        if (CUISINES.some((c) => c.id === hb.targetId)) {
          state.dishCuisineFilter = hb.targetId;
          emitSfx('clean');
          return { handled: true, action: 'cuisine_filter', detail: state.dishCuisineFilter };
        }
      }
      if (hb.kind === 'expand_shop') {
        return handleExpandShop();
      }
      if (hb.kind === 'buy_upgrade') {
        return handleBuyUpgrade(hb.targetId);
      }
      if (hb.kind === 'buy_ad') {
        return handleBuyAd(hb.targetId);
      }
      if (hb.kind === 'hire_staff') {
        return handleHireStaff(hb.targetId);
      }
      if (hb.kind === 'toggle_staff') {
        return handleToggleStaff(hb.targetId);
      }
      if (hb.kind === 'train_staff') {
        return handleTrainStaff(hb.targetId);
      }
      if (hb.kind === 'staff_page') {
        state.staffPage = Math.max(0, state.staffPage + (hb.targetId || 0));
        emitSfx('clean');
        return { handled: true, action: 'staff_page', detail: state.staffPage };
      }
      if (hb.kind === 'unlock_dish') {
        return handleUnlockDish(hb.targetId);
      }
      if (hb.kind === 'upgrade_dish') {
        return handleUpgradeDish(hb.targetId);
      }
      if (hb.kind === 'toggle_menu_dish') {
        return handleToggleMenuDish(hb.targetId);
      }
      if (hb.kind === 'claim_dex_milestone') {
        return handleClaimDexMilestone(hb.targetId);
      }
      if (hb.kind === 'claim_achievement') {
        return handleClaimAchievement(hb.targetId);
      }
      if (hb.kind === 'claim_all_rewards') {
        return handleClaimAllRewards();
      }
      if (hb.kind === 'ach_page') {
        state.achPage = Math.max(0, state.achPage + (hb.targetId || 0));
        emitSfx('clean');
        return { handled: true, action: 'ach_page', detail: state.achPage };
      }
      if (hb.kind === 'select_day') {
        const targetDay = Math.max(1, Math.floor(hb.targetId || 1));
        if (targetDay > state.unlockedDay) {
          emitSfx('warn');
          return { handled: true, action: 'day_locked', detail: targetDay };
        }
        startDay(targetDay, true);
        emitSfx('bell');
        return { handled: true, action: 'select_day', detail: state.day };
      }
      if (hb.kind === 'summary_day_step') {
        const nextSel = clamp((state.summaryTargetDay || state.day) + (hb.targetId || 0), 1, state.unlockedDay);
        state.summaryTargetDay = nextSel;
        emitSfx('clean');
        return { handled: true, action: 'summary_day_step', detail: nextSel };
      }
      if (hb.kind === 'next_day') {
        const target = Math.max(1, Math.min(state.unlockedDay, Math.floor(hb.targetId || state.summaryTargetDay || state.day + 1)));
        startDay(target, true);
        emitSfx('bell');
        return { handled: true, action: 'next_day', detail: state.day };
      }
    }

    if (state.trashMode && state.phase === 'playing') {
      state.trashMode = false;
      addKitchenBannerPopup('已退出丢弃模式', PALETTE.textMuted, false, 0.85);
      return { handled: true, action: 'trash_cancel' };
    }

    return { handled: false, action: null };
  }

  function setViewport(width, height, safeBox) {
    if (width > 0 && height > 0) {
      viewportW = width;
      viewportH = height;
    }
    viewportSafeBox = safeBox || null;
    lastLayout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    return lastLayout;
  }

  function render(ctx, width, height, safeBox, assets) {
    if (width > 0 && height > 0) {
      viewportW = width;
      viewportH = height;
    }
    viewportSafeBox = safeBox || null;
    const layout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    lastLayout = layout;
    const guide = computeGuideTarget(layout);
    return renderGame(ctx, state, viewportW, viewportH, viewportSafeBox, assets, guide);
  }

  function getHitboxes() {
    const layout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    lastLayout = layout;
    return layout.hitboxes.map((h) => ({ ...h }));
  }

  function getGuideTarget() {
    const layout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    lastLayout = layout;
    return computeGuideTarget(layout);
  }

  if (opts.initialSave) {
    importProgress(opts.initialSave);
  }
  startDay(state.day, true);

  return {
    mode,
    state,
    update,
    render,
    handleTap,
    setViewport,
    getHitboxes,
    getGuideTarget,
    exportProgress,
    importProgress,
    startDay,
    restart: () => startDay(1, false),
  };
}
