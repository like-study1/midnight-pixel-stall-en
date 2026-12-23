// 深夜像素排档：终极版 v4.0 — 统一共享核心引擎（零平台耦合，纯 ESM）
// 涵盖全部 v3.1 10 大系统 + v4.0 5 大终极升级（动态光影天气、全手势+键鼠、5饮品+100组合研发台、4幕BOSS+烟花庆典、今日种子极限挑战与高精海报）

import {
  APP_VERSION,
  UPDATE_NOTES,
  MAX_PARTICLES,
  MAX_POPUPS,
  CHECKPOINT_INTERVAL_MS,
  DEFAULT_LAYOUT_SETTINGS,
  SIGNATURE_DISH_PRICE_MULT,
  GOLDEN_COOK_CONFIG,
  COMBO_ORDER_CONFIG,
  CRITIC_CONFIG,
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
  DRINKS,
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
  NIGHT_EVENT_MAP,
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
  resolveDishDef,
  resolveOrderItemDef,
  getDisplayShopName,
  DEX_MILESTONES,
  DEX_MILESTONE_MAP,
  ACHIEVEMENTS,
  ACHIEVEMENT_MAP,
  isAchievementCompleted,
  getGrowthBadgeInfo,
  // v3.0 旗舰系统配置与工具
  WOK_FLIP_CONFIG,
  ODEN_POT_CONFIG,
  SOUL_SEASONING_CONFIG,
  CHAIN_ORDER_CONFIG,
  DOORWAY_ACTION_CONFIG,
  RUSH_EVENT_CONFIG,
  SOURCING_MIN_DAY,
  SOURCING_REFRESH_COSTS,
  SOURCING_CRATES,
  SOURCING_CRATE_MAP,
  SOURCING_BUFFS,
  SOURCING_BUFF_MAP,
  MAX_GOLD_STARS,
  GOLD_STAR_COSTS,
  HIDDEN_PRIVATE_DISHES,
  DAILY_FEED_LIMIT,
  FEED_EXP_GAIN,
  getBondLevel,
  getBondFeedCost,
  PET_VIP_IDS,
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
  PRESET_AVATAR_IDS,
  // v4.0 终极版系统配置与工具
  MAX_DRINK_LEVEL,
  EQUIPPED_DRINK_SLOTS,
  DEFAULT_UNLOCKED_DRINKS,
  DEFAULT_EQUIPPED_DRINKS,
  getDrinkEffectivePrice,
  MAX_CUSTOM_DISHES,
  LAB_CRAFT_COST,
  LAB_BASES,
  LAB_SAUCES,
  LAB_TOPPINGS,
  LAB_BASE_MAP,
  LAB_SAUCE_MAP,
  LAB_TOPPING_MAP,
  generateCoolLabName,
  evaluateLabRecipe,
  buildCustomDishDef,
  sanitizeCustomText,
  BOSS_EXAMS,
  BOSS_BY_DAY,
  getBossExamForDay,
  DAILY_CHALLENGE_CONFIG,
  hashDateKey,
  getTodayDateKey,
  getDailyChallengeSpec,
  getDailyRank,
  WEATHER_BY_DISTRICT,
} from './config.js';
import { computeLayout, clearLayoutCache, renderGame, renderHighResPoster } from './renderer.js';
import { clearCompiledSpriteCache } from './pixel-sprites.js';
import {
  createV4FxState,
  triggerScreenShake,
  spawnFlyingCoins,
  spawnFireworkBurst,
  clearTransientV4Fx,
  updateV4Fx,
  getNightClockInfo,
} from './v4-fx.js';

export { renderHighResPoster };

const ALL_MAT_IDS = ['cilantro', 'sauce', 'keg'];
const KITCHEN_MAT_IDS = ['cilantro', 'sauce'];
const KEG_MAT_IDS = ['keg'];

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

function createDefaultDrinkLevels() {
  const map = {};
  for (let i = 0; i < DRINKS.length; i++) {
    map[DRINKS[i].id] = 1;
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
  return {
    index,
    status: 'idle',
    dishId: null,
    progress: 0,
    elapsedMs: 0,
    durationMs: 2000,
    readyElapsedMs: 0,
    goldenRemainMs: 0,
    // v3.0 猛火颠勺 + 关东煮一锅三捞 + 蓝焰金灶
    flipReady: false,
    flipWindowMs: 0,
    wokFlipped: false,
    wokFlipMissed: false,
    hasWokHei: false,
    servingsLeft: 0,
    maxServings: 1,
    ladleCooldownMs: 0,
    flareActive: false,
    flareTaps: 0,
    flareRemainMs: 0,
    blueFlameMs: 0,
  };
}

function createDefaultLeaderboardState() {
  return {
    daily: { status: 'empty', entries: [], selfEntry: null, message: '' },
    alltime_rev: { status: 'empty', entries: [], selfEntry: null, message: '' },
    alltime_day: { status: 'empty', entries: [], selfEntry: null, message: '' },
  };
}

function phaseToModalName(phase) {
  switch (phase) {
    case 'paused':
      return 'pause';
    case 'settings':
      return 'settings';
    case 'update_notice':
      return 'notice';
    case 'photo':
      return 'photo';
    case 'leaderboard':
      return 'leaderboard';
    case 'journal':
      return 'journal';
    case 'shop':
      return 'shop';
    case 'layout_editor':
      return 'layout_editor';
    case 'day_summary':
      return 'day_summary';
    case 'victory_celebration':
      return 'victory_celebration';
    case 'daily_report':
      return 'daily_report';
    default:
      return null;
  }
}

function sanitizeLayoutSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : DEFAULT_LAYOUT_SETTINGS;
  return {
    deckDensity: src.deckDensity === 'balanced' || src.deckDensity === 'onehand' ? src.deckDensity : 'spacious',
    sectionOrder: src.sectionOrder === 'dishes_first' ? 'dishes_first' : 'drinks_first',
    trashSide: src.trashSide === 'left' ? 'left' : 'right',
  };
}

function getGuestPendingItems(guest) {
  if (!guest || guest.status !== 'waiting') return [];
  if (Array.isArray(guest.orders) && guest.orders.length > 0) {
    const out = [];
    for (let i = 0; i < guest.orders.length; i++) {
      if (guest.orders[i] && !guest.orders[i].satisfied && guest.orders[i].itemId) {
        out.push(guest.orders[i].itemId);
      }
    }
    return out;
  }
  return guest.orderId ? [guest.orderId] : [];
}

function guestNeedsItem(guest, itemId) {
  if (!guest || guest.status !== 'waiting' || !itemId) return false;
  if (Array.isArray(guest.orders) && guest.orders.length > 0) {
    for (let i = 0; i < guest.orders.length; i++) {
      if (guest.orders[i] && !guest.orders[i].satisfied && guest.orders[i].itemId === itemId) {
        return true;
      }
    }
    return false;
  }
  return guest.orderId === itemId;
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
  let hasBtnFlashes = false;
  let hasBtnPresses = false;
  const particlePool = [];
  const popupPool = [];

  const baseUpgrades = createEmptyUpgrades();
  const initialCaps = computeStockCaps(baseUpgrades);
  const initEvent = getNightEventForDay(1);

  const state = {
    mode,
    fontFamily: opts.fontFamily || 'sans-serif',
    phase: 'playing', // 'playing' | 'paused' | 'settings' | 'day_summary' | 'shop' | 'layout_editor' | 'update_notice' | 'photo' | 'leaderboard' | 'journal'
    modal: null, // 'pause' | 'settings' | 'notice' | 'photo' | 'leaderboard' | 'journal' | 'shop' | 'layout_editor' | 'day_summary' | null
    shopReturnPhase: 'playing',
    layoutReturnPhase: 'playing',
    noticeReturnPhase: 'playing',
    settingsReturnPhase: 'playing',
    photoReturnPhase: 'playing',
    leaderboardReturnPhase: 'playing',
    journalReturnPhase: 'shop',
    journalCustomerId: null,
    noticeTabIndex: 0,
    noticeAutoOpened: false,
    shopTab: 'expand', // 'expand' | 'staff' | 'dishes' | 'dex' | 'sourcing' | 'decor' | 'branches' | 'days'
    dishCuisineFilter: 'bbq', // 'bbq' | 'staple' | 'noodle' | 'seafood' | 'cuisine_oden'
    decorSlotFilter: 'lighting', // 'lighting' | 'counterMat' | 'ornament' | 'ambience' | 'plaque'
    branchSelectedId: null,
    leaderboardTab: 'daily', // 'daily' | 'alltime_rev' | 'alltime_day'
    leaderboardData: createDefaultLeaderboardState(),
    staffPage: 0,
    achPage: 0,
    summaryTargetDay: 2,
    hasFullSave: mode === 'full',
    muted: false, // 默认声音开启！
    lowPowerMode: false, // 默认 60 帧流畅，可切 30 帧省电
    manualWokFlip: true, // 默认开启猛火颠勺，可在独立「设置」面板随时关闭保持原样！
    settings: { lowPowerMode: false, manualWokFlip: true, showKeyHints: false },
    keyHintsLockedOff: false,
    wokFlipHintShown: false,
    // v4.0 终极版：自由店名与厨神名、5 饮品、深夜料理研发台、4 幕 BOSS、今日极限挑战、动态光影天气池、全手势状态与实时电报日志
    customShopName: '',
    chefName: '深夜掌柜',
    unlockedDrinks: [...DEFAULT_UNLOCKED_DRINKS],
    equippedDrinks: [...DEFAULT_EQUIPPED_DRINKS],
    drinkLevels: createDefaultDrinkLevels(),
    customDishes: [],
    customDishSeq: 1,
    labSelection: {
      baseId: LAB_BASES[0].id,
      sauceId: LAB_SAUCES[0].id,
      toppingId: LAB_TOPPINGS[0].id,
    },
    labCraftedTotal: 0,
    activeBoss: null,
    bossBanner: null,
    clearedBossDays: [],
    campaignVictoryUnlocked: false,
    lastBossResult: null,
    isDailyChallenge: false,
    dailyDateKey: null,
    dailySpec: null,
    dailyBestHistory: {},
    dailyLastResult: null,
    campaignBackup: null,
    v4Fx: createV4FxState(),
    gesture: {
      pointerDown: false,
      pointerId: null,
      drag: {
        pending: false,
        active: false,
        stoveIndex: -1,
        dishId: null,
        dishDef: null,
        startX: 0,
        startY: 0,
        x: 0,
        y: 0,
        hoveredSeat: -1,
        hoveredTrash: false,
        hoveredDoor: false,
      },
      holdDrink: {
        pending: false,
        drinkId: null,
        startX: 0,
        startY: 0,
        holdMs: 0,
        pouringStarted: false,
      },
      wipe: {
        pending: false,
        moved: false,
        startX: 0,
        startY: 0,
        x: 0,
        y: 0,
        wipedSeats: {},
        wipedCount: 0,
      },
    },
    recentLogs: [],
    lastWokFlipSec: -10,
    lastWokFlipStove: -1,
    layoutSettings: { ...DEFAULT_LAYOUT_SETTINGS },
    signatureDishId: null,
    signatureDishes: [],
    lastSeenVersion: null,
    checkpointTimerMs: 0,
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
    bestSingleDayRevenue: 0,
    servedCount: 0,
    servedTotal: 0,
    perfectDrinksTotal: 0,
    combo: 0,
    maxComboEver: 0,

    // 每日主题事件 / 满堂红狂热 / 每日支线小目标 / 门口拉客与试吃 / 深夜突发名场面
    nightEvent: initEvent,
    secondaryNightEvent: null,
    dayEventBannerSec: 4.0,
    dayCriticsSpawned: 0,
    dayCombosSpawned: 0,
    feverCharge: 0,
    feverReady: false,
    feverActive: false,
    feverRemainMs: 0,
    feverExtendedMs: 0,
    feverCooldownMs: 0,
    feverTriggeredTotal: 0,
    sampleCooldownMs: 0,
    bellCooldownMs: 0,
    rushEvent: null,
    rushEventTriggeredToday: false,
    rushEventTriggerSec: 54,
    dailyGoal: createDailyGoalState(1, initEvent),
    dayGoalBonus: 0,

    // 30 食客图鉴 & 5 心羁绊 & 16 经营成就
    seenCustomers: [],
    customerBonds: {},
    fedToday: { day: 1, count: 0, ids: [] },
    claimedDexMilestones: [],
    claimedAchievements: [],

    // 午夜进货盲盒 + 菜品传说金星 ★1→★3
    goldStars: {},
    chefPages: 0,
    sourcingBuff: null,
    sourcingBoughtDay: 0,
    sourcingDateKey: '',
    sourcingRefreshCount: 0,
    sourcingOffers: ['buff_truffle_broth', 'buff_wagyu', 'buff_tuna'],

    // 实景像素排档装潢 + 144 预设门头匾额 + 荣誉榜自选头像
    decorOwned: [...DEFAULT_DECOR_OWNED],
    decorEquipped: { ...DEFAULT_DECOR_EQUIPPED },
    plaquePrefix: PLAQUE_PREFIXES[0],
    plaqueSuffix: PLAQUE_SUFFIXES[0],
    plaqueFlashSec: 0,
    avatarId: 'chef_idle',
    ambienceParticleTimerMs: 0,

    // 四大城市夜市分店 + 老店派驻员工分红
    unlockedDistricts: ['harbor'],
    currentDistrict: 'harbor',
    stationedStaff: {},
    pendingBranchDividend: 0,
    lastDayBranchDividend: 0,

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
      cheersMode: false,
      cheersStage: 0,
      cheersTotal: 3,
      cheersPerfectCount: 0,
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
    btnPresses: {},
  };

  function setPhase(nextPhase) {
    const prevModal = state.modal;
    state.phase = nextPhase;
    state.modal = phaseToModalName(nextPhase);
    if (state.modal !== prevModal) {
      emitEvent('modal_change', {
        modal: state.modal,
        phase: state.phase,
        muffled: Boolean(state.modal),
      });
    }
  }

  function pushTelemetryLog(text) {
    if (!text) return;
    const clk = getNightClockInfo(state.dayElapsedSec || 0, 90);
    const entry = `[${clk.clockStr}] ${text}`;
    state.recentLogs.unshift(entry);
    if (state.recentLogs.length > 12) {
      state.recentLogs.length = 12;
    }
  }

  function getDishDef(dishId) {
    return resolveDishDef(dishId, state.customDishes);
  }

  function getOrderItemDef(itemId) {
    return resolveOrderItemDef(itemId, state.customDishes);
  }

  function getActiveDrinks() {
    const ids =
      Array.isArray(state.equippedDrinks) && state.equippedDrinks.length >= EQUIPPED_DRINK_SLOTS
        ? state.equippedDrinks.slice(0, EQUIPPED_DRINK_SLOTS)
        : DEFAULT_EQUIPPED_DRINKS;
    const list = [];
    for (let i = 0; i < ids.length; i++) {
      if (DRINK_MAP[ids[i]]) list.push(DRINK_MAP[ids[i]]);
    }
    if (list.length === 0) {
      return DEFAULT_EQUIPPED_DRINKS.map((id) => DRINK_MAP[id]).filter(Boolean);
    }
    return list;
  }

  function getShopTierCfg() {
    return SHOP_TIERS[clamp(state.shopTier || 0, 0, SHOP_TIERS.length - 1)];
  }

  function getCurrentDistrictCfg() {
    return DISTRICT_MAP[state.currentDistrict] || DISTRICTS[0];
  }

  function getActiveSourcingBuff() {
    if (!state.sourcingBuff || !state.sourcingBuff.id) return null;
    const def = SOURCING_BUFF_MAP[state.sourcingBuff.id];
    if (!def) return null;
    return def;
  }

  function isSignatureDish(dishId) {
    if (!dishId) return false;
    if (Array.isArray(state.signatureDishes) && state.signatureDishes.includes(dishId)) return true;
    return state.signatureDishId === dishId;
  }

  function countFiveHeartBonds() {
    let count = 0;
    const bonds = state.customerBonds || {};
    const keys = Object.keys(bonds);
    for (let i = 0; i < keys.length; i++) {
      if (getBondLevel(bonds[keys[i]]) >= 5) count += 1;
    }
    return count;
  }

  function getPetFiveHeartTipBonus() {
    let bonus = 0;
    const bonds = state.customerBonds || {};
    for (let i = 0; i < PET_VIP_IDS.length; i++) {
      if (getBondLevel(bonds[PET_VIP_IDS[i]]) >= 5) bonus += 0.02;
    }
    if (getBondLevel(bonds.cust_streamer) >= 5) bonus += 0.02;
    return bonus;
  }

  function isStaffStationed(staffId) {
    const map = state.stationedStaff || {};
    const keys = Object.keys(map);
    for (let i = 0; i < keys.length; i++) {
      const list = map[keys[i]];
      if (Array.isArray(list) && list.includes(staffId)) return keys[i];
    }
    return null;
  }

  function sanitizeStationedStaff() {
    const unlocked = new Set(state.unlockedDistricts || ['harbor']);
    const hiredResting = new Set(
      (state.hiredStaff || []).filter((h) => !h.assigned && STAFF_MAP[h.id]).map((h) => h.id)
    );
    const usedStaff = new Set();
    const cleaned = {};
    const map = state.stationedStaff && typeof state.stationedStaff === 'object' ? state.stationedStaff : {};
    for (let i = 0; i < DISTRICTS.length; i++) {
      const dId = DISTRICTS[i].id;
      if (!unlocked.has(dId) || dId === state.currentDistrict) continue;
      const raw = Array.isArray(map[dId]) ? map[dId] : [];
      const kept = [];
      for (let j = 0; j < raw.length; j++) {
        const sid = raw[j];
        if (hiredResting.has(sid) && !usedStaff.has(sid) && kept.length < MAX_STATIONED_PER_BRANCH) {
          usedStaff.add(sid);
          kept.push(sid);
        }
      }
      if (kept.length > 0) cleaned[dId] = kept;
    }
    state.stationedStaff = cleaned;
  }

  function sanitizeActiveMenuDishes() {
    const unlockedSet = new Set(state.unlockedDishes || DEFAULT_UNLOCKED_DISHES);
    for (let i = 0; i < (state.customDishes || []).length; i++) {
      const cd = state.customDishes[i];
      if (cd && cd.id) unlockedSet.add(cd.id);
    }
    const cleaned = [];
    const seen = new Set();
    const raw = Array.isArray(state.activeMenuDishes) ? state.activeMenuDishes : [];
    for (let i = 0; i < raw.length; i++) {
      const id = raw[i];
      if (getDishDef(id) && unlockedSet.has(id) && !seen.has(id)) {
        seen.add(id);
        cleaned.push(id);
        if (cleaned.length >= MAX_ACTIVE_MENU_DISHES) break;
      }
    }
    if (cleaned.length === 0) {
      const fallback = (state.unlockedDishes || DEFAULT_UNLOCKED_DISHES).slice(0, MAX_ACTIVE_MENU_DISHES);
      for (let i = 0; i < fallback.length; i++) {
        if (getDishDef(fallback[i])) cleaned.push(fallback[i]);
      }
    }
    // 保持按 DISHES 顺序 + 自研菜顺序排列，让按钮位置稳定直观
    const activeSet = new Set(cleaned);
    const ordered = DISHES.map((d) => d.id).filter((id) => activeSet.has(id));
    for (let i = 0; i < (state.customDishes || []).length; i++) {
      const cid = state.customDishes[i] && state.customDishes[i].id;
      if (cid && activeSet.has(cid) && !ordered.includes(cid)) ordered.push(cid);
    }
    state.activeMenuDishes = ordered.slice(0, MAX_ACTIVE_MENU_DISHES);
    const maxSig = getMaxSignatureSlots(state);
    const rawSigs = Array.isArray(state.signatureDishes) ? state.signatureDishes : [];
    const mergedSigs = [];
    if (rawSigs.length > 0) {
      for (let i = 0; i < rawSigs.length; i++) {
        if (activeSet.has(rawSigs[i]) && !mergedSigs.includes(rawSigs[i])) {
          mergedSigs.push(rawSigs[i]);
        }
      }
    } else if (state.signatureDishId && activeSet.has(state.signatureDishId)) {
      mergedSigs.push(state.signatureDishId);
    }
    state.signatureDishes = mergedSigs.slice(0, maxSig);
    state.signatureDishId = state.signatureDishes[0] || null;
  }

  function getActiveDishes() {
    const ids = state.activeMenuDishes && state.activeMenuDishes.length > 0
      ? state.activeMenuDishes
      : DEFAULT_UNLOCKED_DISHES;
    return ids.slice(0, MAX_ACTIVE_MENU_DISHES).map((id) => getDishDef(id)).filter(Boolean);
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
    const isTrashLeft = state.layoutSettings && state.layoutSettings.trashSide === 'left';
    if (n <= 1) return isTrashLeft ? 0.56 : 0.4;
    if (isTrashLeft) {
      return clamp(0.24 + (stoveIndex / (n - 1)) * 0.62, 0.22, 0.88);
    }
    return clamp(0.12 + (stoveIndex / (n - 1)) * 0.62, 0.1, 0.76);
  }

  function materialXNorm(materialId) {
    const matIdx = activeMaterials.findIndex((m) => m.id === materialId);
    return matIdx >= 0 ? clamp(0.18 + matIdx * 0.32, 0.15, 0.85) : 0.5;
  }

  function drinkXNorm(drinkId) {
    const drinksNow = getActiveDrinks();
    const drinkIdx = drinksNow.findIndex((d) => d.id === drinkId);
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

  function emitSfx(name, sfxOpts) {
    if (state.muted) return;
    if (onSfx) onSfx(name, sfxOpts);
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
    // 今日极限挑战期间绝不覆写创业模式主档：返回已备份主档并合并每日挑战最佳战绩与全局偏好！
    if (state.isDailyChallenge && state.campaignBackup) {
      return {
        ...state.campaignBackup,
        muted: Boolean(state.muted),
        lowPowerMode: Boolean(state.lowPowerMode),
        manualWokFlip: state.manualWokFlip !== false,
        showKeyHints: Boolean(state.settings && state.settings.showKeyHints),
        customShopName: state.customShopName || '',
        chefName: state.chefName || '深夜掌柜',
        dailyBestHistory: { ...(state.dailyBestHistory || {}) },
        updatedTick: state.tickCount,
      };
    }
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
    for (let i = 0; i < (state.customDishes || []).length; i++) {
      const cid = state.customDishes[i] && state.customDishes[i].id;
      if (cid) dishLevels[cid] = clamp(Math.floor(state.dishLevels[cid] || 1), 1, MAX_DISH_LEVEL);
    }
    const drinkLevels = {};
    for (let i = 0; i < DRINKS.length; i++) {
      const id = DRINKS[i].id;
      drinkLevels[id] = clamp(Math.floor((state.drinkLevels && state.drinkLevels[id]) || 1), 1, MAX_DRINK_LEVEL);
    }
    const goldStars = {};
    for (let i = 0; i < DISHES.length; i++) {
      const id = DISHES[i].id;
      const st = clamp(Math.floor((state.goldStars && state.goldStars[id]) || 0), 0, MAX_GOLD_STARS);
      if (st > 0) goldStars[id] = st;
    }
    for (let i = 0; i < (state.customDishes || []).length; i++) {
      const cid = state.customDishes[i] && state.customDishes[i].id;
      const st = cid ? clamp(Math.floor((state.goldStars && state.goldStars[cid]) || 0), 0, MAX_GOLD_STARS) : 0;
      if (cid && st > 0) goldStars[cid] = st;
    }
    const customerBonds = {};
    for (let i = 0; i < CUSTOMERS.length; i++) {
      const cid = CUSTOMERS[i].id;
      const exp = Math.max(0, Math.floor((state.customerBonds && state.customerBonds[cid]) || 0));
      if (exp > 0) customerBonds[cid] = exp;
    }
    const dayStars = {};
    const starKeys = Object.keys(state.dayStars || {});
    for (let i = 0; i < starKeys.length; i++) {
      const k = starKeys[i];
      const v = clamp(Math.floor(state.dayStars[k] || 0), 1, 3);
      if (v > 0) dayStars[k] = v;
    }
    sanitizeActiveMenuDishes();
    sanitizeStationedStaff();
    const stationedCopy = {};
    for (const [dId, list] of Object.entries(state.stationedStaff || {})) {
      if (Array.isArray(list) && list.length > 0) stationedCopy[dId] = [...list];
    }
    const customDishesCopy = (state.customDishes || []).slice(0, MAX_CUSTOM_DISHES).map((cd) => ({
      id: cd.id,
      baseId: cd.baseId,
      sauceId: cd.sauceId,
      toppingId: cd.toppingId,
      name: cd.name,
    }));
    return {
      version: 5,
      appVersion: APP_VERSION,
      hasFullSave: Boolean(state.hasFullSave || state.mode === 'full'),
      coins: Math.max(0, Math.floor(state.coins)),
      totalCoins: Math.max(0, Math.floor(state.totalCoins)),
      day: Math.max(1, Math.floor(state.day)),
      unlockedDay: Math.max(1, Math.floor(state.unlockedDay)),
      dayStars,
      bestScore: Math.max(0, Math.floor(state.bestScore)),
      bestSingleDayRevenue: Math.max(0, Math.floor(state.bestSingleDayRevenue || state.bestScore || 0)),
      servedTotal: Math.max(0, Math.floor(state.servedTotal)),
      perfectDrinksTotal: Math.max(0, Math.floor(state.perfectDrinksTotal)),
      maxComboEver: Math.max(0, Math.floor(state.maxComboEver)),
      feverTriggeredTotal: Math.max(0, Math.floor(state.feverTriggeredTotal)),
      muted: Boolean(state.muted),
      lowPowerMode: Boolean(state.lowPowerMode),
      manualWokFlip: state.manualWokFlip !== false,
      showKeyHints: Boolean(state.settings && state.settings.showKeyHints),
      settings: {
        lowPowerMode: Boolean(state.lowPowerMode),
        manualWokFlip: state.manualWokFlip !== false,
        showKeyHints: Boolean(state.settings && state.settings.showKeyHints),
      },
      layoutSettings: sanitizeLayoutSettings(state.layoutSettings),
      signatureDishId: state.signatureDishId || null,
      signatureDishes: [...(state.signatureDishes || [])],
      lastSeenVersion: state.lastSeenVersion || null,
      shopTier: clamp(Math.floor(state.shopTier || 0), 0, SHOP_TIERS.length - 1),
      upgrades: up,
      unlockedDrinks: [...(state.unlockedDrinks || DEFAULT_UNLOCKED_DRINKS)],
      equippedDrinks: [...(state.equippedDrinks || DEFAULT_EQUIPPED_DRINKS)],
      drinkLevels,
      customDishes: customDishesCopy,
      customDishSeq: Math.max(1, Math.floor(state.customDishSeq || 1)),
      labCraftedTotal: Math.max(0, Math.floor(state.labCraftedTotal || 0)),
      unlockedDishes: [...state.unlockedDishes],
      activeMenuDishes: [...state.activeMenuDishes],
      dishLevels,
      goldStars,
      chefPages: Math.max(0, Math.floor(state.chefPages || 0)),
      sourcingBuff: state.sourcingBuff ? { ...state.sourcingBuff } : null,
      sourcingBoughtDay: Math.max(0, Math.floor(state.sourcingBoughtDay || 0)),
      sourcingDateKey: state.sourcingDateKey || '',
      sourcingPurchased: Boolean(state.sourcingBoughtDay && state.sourcingBoughtDay >= state.day),
      sourcingRefreshCount: Math.max(0, Math.floor(state.sourcingRefreshCount || 0)),
      sourcingRefreshes: Math.max(0, Math.floor(state.sourcingRefreshCount || 0)),
      sourcingOffers: Array.isArray(state.sourcingOffers) ? [...state.sourcingOffers] : [],
      staffCandidates: [...state.staffCandidates],
      hiredStaff: state.hiredStaff.map((h) => ({
        id: h.id,
        level: clamp(Math.floor(h.level || 1), 1, MAX_STAFF_LEVEL),
        assigned: Boolean(h.assigned),
      })),
      seenCustomers: [...state.seenCustomers],
      customerBonds,
      fedToday: state.fedToday
        ? {
            day: Math.max(1, Math.floor(state.fedToday.day || state.day || 1)),
            count: Math.max(0, Math.floor(state.fedToday.count || 0)),
            ids: Array.isArray(state.fedToday.ids) ? [...state.fedToday.ids] : [],
          }
        : { day: state.day || 1, count: 0, ids: [] },
      decorOwned: [...(state.decorOwned || DEFAULT_DECOR_OWNED)],
      decorEquipped: { ...DEFAULT_DECOR_EQUIPPED, ...(state.decorEquipped || {}) },
      plaquePrefix: state.plaquePrefix || PLAQUE_PREFIXES[0],
      plaqueSuffix: state.plaqueSuffix || PLAQUE_SUFFIXES[0],
      customShopName: state.customShopName || '',
      shopName: getDisplayShopName(state),
      chefName: state.chefName || '深夜掌柜',
      avatarId: state.avatarId || 'chef_idle',
      rankAvatarId: state.avatarId || 'chef_idle',
      reputationStars: computeReputationStars(state),
      unlockedDistricts: [...(state.unlockedDistricts || ['harbor'])],
      currentDistrict: DISTRICT_MAP[state.currentDistrict] ? state.currentDistrict : 'harbor',
      stationedStaff: stationedCopy,
      pendingBranchDividend: Math.max(0, Math.floor(state.pendingBranchDividend || 0)),
      clearedBossDays: [...(state.clearedBossDays || [])],
      campaignVictoryUnlocked: Boolean(state.campaignVictoryUnlocked),
      dailyBestHistory: { ...(state.dailyBestHistory || {}) },
      claimedDexMilestones: [...state.claimedDexMilestones],
      claimedAchievements: [...state.claimedAchievements],
      lastMode: state.mode,
      updatedTick: state.tickCount,
    };
  }

  function persistProgress(checkpointOpts) {
    const snap = exportProgress();
    if (onSave) {
      onSave(snap);
    }
    if (checkpointOpts) {
      emitEvent('save_checkpoint', {
        critical: Boolean(checkpointOpts.critical),
        reason: checkpointOpts.reason || 'auto',
        snapshot: snap,
      });
    }
    return snap;
  }

  function trimTransientMemory() {
    state.particles.length = 0;
    state.popups.length = 0;
    particlePool.length = 0;
    popupPool.length = 0;
    clearTransientV4Fx(state.v4Fx);
    state.btnFlashes = {};
    state.btnPresses = {};
    hasBtnFlashes = false;
    hasBtnPresses = false;
    lastLayout = null;
    clearLayoutCache();
    clearCompiledSpriteCache();
    return true;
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
    if (typeof snapshot.bestSingleDayRevenue === 'number' && Number.isFinite(snapshot.bestSingleDayRevenue)) {
      state.bestSingleDayRevenue = Math.max(state.bestScore, Math.floor(snapshot.bestSingleDayRevenue));
    } else {
      state.bestSingleDayRevenue = Math.max(state.bestSingleDayRevenue || 0, state.bestScore || 0);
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
    const incomingLowPower =
      typeof snapshot.lowPowerMode === 'boolean'
        ? snapshot.lowPowerMode
        : snapshot.settings && typeof snapshot.settings.lowPowerMode === 'boolean'
        ? snapshot.settings.lowPowerMode
        : null;
    if (typeof incomingLowPower === 'boolean') {
      state.lowPowerMode = incomingLowPower;
      state.settings.lowPowerMode = incomingLowPower;
    }
    const incomingWokFlip =
      typeof snapshot.manualWokFlip === 'boolean'
        ? snapshot.manualWokFlip
        : snapshot.settings && typeof snapshot.settings.manualWokFlip === 'boolean'
        ? snapshot.settings.manualWokFlip
        : null;
    if (typeof incomingWokFlip === 'boolean') {
      state.manualWokFlip = incomingWokFlip;
      state.settings.manualWokFlip = incomingWokFlip;
    }
    if (snapshot.layoutSettings && typeof snapshot.layoutSettings === 'object') {
      state.layoutSettings = sanitizeLayoutSettings(snapshot.layoutSettings);
      lastLayout = null;
    }
    if (typeof snapshot.lastSeenVersion === 'string' && snapshot.lastSeenVersion.length > 0) {
      state.lastSeenVersion = snapshot.lastSeenVersion;
      if (state.phase === 'update_notice' && state.noticeAutoOpened && state.lastSeenVersion === APP_VERSION) {
        setPhase(state.noticeReturnPhase || 'playing');
        state.noticeAutoOpened = false;
      }
    }
    if (typeof snapshot.shopTier === 'number' && Number.isFinite(snapshot.shopTier)) {
      state.shopTier = clamp(Math.floor(snapshot.shopTier), 0, SHOP_TIERS.length - 1);
    }
    if (Array.isArray(snapshot.unlockedDistricts)) {
      const validDist = new Set(['harbor']);
      snapshot.unlockedDistricts.forEach((id) => {
        if (DISTRICT_MAP[id]) validDist.add(id);
      });
      state.unlockedDistricts = DISTRICTS.map((d) => d.id).filter((id) => validDist.has(id));
    }
    if (typeof snapshot.currentDistrict === 'string' && state.unlockedDistricts.includes(snapshot.currentDistrict)) {
      state.currentDistrict = snapshot.currentDistrict;
    } else if (!state.unlockedDistricts.includes(state.currentDistrict)) {
      state.currentDistrict = 'harbor';
    }
    if (snapshot.upgrades && typeof snapshot.upgrades === 'object') {
      for (let i = 0; i < UPGRADES.length; i++) {
        const u = UPGRADES[i];
        if (typeof snapshot.upgrades[u.id] === 'number' && Number.isFinite(snapshot.upgrades[u.id])) {
          state.upgrades[u.id] = clamp(Math.floor(snapshot.upgrades[u.id]), 0, u.maxLevel);
        }
      }
    }
    if (typeof snapshot.customShopName === 'string') {
      state.customShopName = sanitizeCustomText(snapshot.customShopName, 12);
    }
    if (typeof snapshot.chefName === 'string') {
      const cn = sanitizeCustomText(snapshot.chefName, 10);
      if (cn) state.chefName = cn;
    }
    const incomingKeyHints =
      typeof snapshot.showKeyHints === 'boolean'
        ? snapshot.showKeyHints
        : snapshot.settings && typeof snapshot.settings.showKeyHints === 'boolean'
        ? snapshot.settings.showKeyHints
        : null;
    if (typeof incomingKeyHints === 'boolean') {
      state.settings.showKeyHints = incomingKeyHints;
    }
    if (Array.isArray(snapshot.unlockedDrinks)) {
      const dSet = new Set(DEFAULT_UNLOCKED_DRINKS);
      snapshot.unlockedDrinks.forEach((id) => {
        if (DRINK_MAP[id]) dSet.add(id);
      });
      state.unlockedDrinks = DRINKS.map((d) => d.id).filter((id) => dSet.has(id));
    }
    if (Array.isArray(snapshot.equippedDrinks)) {
      const unlockedDSet = new Set(state.unlockedDrinks);
      const eq = [];
      for (let i = 0; i < snapshot.equippedDrinks.length; i++) {
        const id = snapshot.equippedDrinks[i];
        if (DRINK_MAP[id] && unlockedDSet.has(id) && !eq.includes(id)) eq.push(id);
        if (eq.length >= EQUIPPED_DRINK_SLOTS) break;
      }
      for (let i = 0; i < DEFAULT_EQUIPPED_DRINKS.length && eq.length < EQUIPPED_DRINK_SLOTS; i++) {
        if (!eq.includes(DEFAULT_EQUIPPED_DRINKS[i])) eq.push(DEFAULT_EQUIPPED_DRINKS[i]);
      }
      state.equippedDrinks = eq;
    }
    if (snapshot.drinkLevels && typeof snapshot.drinkLevels === 'object') {
      for (let i = 0; i < DRINKS.length; i++) {
        const id = DRINKS[i].id;
        const lv = snapshot.drinkLevels[id];
        if (typeof lv === 'number' && Number.isFinite(lv)) {
          state.drinkLevels[id] = clamp(Math.floor(lv), 1, MAX_DRINK_LEVEL);
        }
      }
    }
    if (Array.isArray(snapshot.customDishes)) {
      const rebuilt = [];
      const seenCustom = new Set();
      let maxSeq = 1;
      for (let i = 0; i < snapshot.customDishes.length && rebuilt.length < MAX_CUSTOM_DISHES; i++) {
        const rawCd = snapshot.customDishes[i];
        if (!rawCd || typeof rawCd !== 'object' || !rawCd.id || seenCustom.has(rawCd.id)) continue;
        seenCustom.add(rawCd.id);
        const m = String(rawCd.id).match(/(\d+)$/);
        if (m) maxSeq = Math.max(maxSeq, Number(m[1]) + 1);
        rebuilt.push(buildCustomDishDef(rawCd.id, rawCd.baseId, rawCd.sauceId, rawCd.toppingId, rawCd.name));
      }
      state.customDishes = rebuilt;
      state.customDishSeq = Math.max(maxSeq, Math.floor(snapshot.customDishSeq || 1));
    }
    if (typeof snapshot.labCraftedTotal === 'number' && Number.isFinite(snapshot.labCraftedTotal)) {
      state.labCraftedTotal = Math.max(0, Math.floor(snapshot.labCraftedTotal));
    }
    if (Array.isArray(snapshot.clearedBossDays)) {
      state.clearedBossDays = Array.from(
        new Set(snapshot.clearedBossDays.filter((d) => Boolean(BOSS_BY_DAY[d])))
      ).sort((a, b) => a - b);
    }
    if (typeof snapshot.campaignVictoryUnlocked === 'boolean') {
      state.campaignVictoryUnlocked = snapshot.campaignVictoryUnlocked;
    }
    if (snapshot.dailyBestHistory && typeof snapshot.dailyBestHistory === 'object') {
      const nextDaily = {};
      for (const [k, v] of Object.entries(snapshot.dailyBestHistory)) {
        if (v && typeof v === 'object' && typeof v.score === 'number') {
          nextDaily[String(k)] = {
            score: Math.max(0, Math.floor(v.score)),
            rank: typeof v.rank === 'string' ? v.rank : getDailyRank(v.score),
            served: Math.max(0, Math.floor(v.served || 0)),
            perfectDrinks: Math.max(0, Math.floor(v.perfectDrinks || 0)),
            maxCombo: Math.max(0, Math.floor(v.maxCombo || 0)),
          };
        }
      }
      state.dailyBestHistory = nextDaily;
    }
    if (Array.isArray(snapshot.unlockedDishes)) {
      const valid = new Set(DEFAULT_UNLOCKED_DISHES);
      snapshot.unlockedDishes.forEach((id) => {
        if (getDishDef(id)) valid.add(id);
      });
      state.customDishes.forEach((cd) => valid.add(cd.id));
      state.unlockedDishes = [
        ...DISHES.map((d) => d.id).filter((id) => valid.has(id)),
        ...state.customDishes.map((cd) => cd.id).filter((id) => valid.has(id)),
      ];
    }
    if (Array.isArray(snapshot.activeMenuDishes)) {
      state.activeMenuDishes = snapshot.activeMenuDishes.filter((id) => Boolean(getDishDef(id)));
    } else {
      // 向下兼容 v2/v3 旧档：自动取已解锁前 6 道菜作为今日上架菜单
      state.activeMenuDishes = state.unlockedDishes.slice(0, MAX_ACTIVE_MENU_DISHES);
    }
    if (Array.isArray(snapshot.signatureDishes)) {
      state.signatureDishes = snapshot.signatureDishes.filter((id) => typeof id === 'string');
    } else if (typeof snapshot.signatureDishId === 'string') {
      state.signatureDishes = [snapshot.signatureDishId];
    } else if (snapshot.signatureDishId === null) {
      state.signatureDishes = [];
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
      for (let i = 0; i < state.customDishes.length; i++) {
        const id = state.customDishes[i].id;
        const lv = snapshot.dishLevels[id];
        state.dishLevels[id] = typeof lv === 'number' && Number.isFinite(lv) ? clamp(Math.floor(lv), 1, MAX_DISH_LEVEL) : 1;
      }
    }
    if (snapshot.goldStars && typeof snapshot.goldStars === 'object') {
      const nextGs = {};
      for (let i = 0; i < DISHES.length; i++) {
        const id = DISHES[i].id;
        const val = snapshot.goldStars[id];
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          nextGs[id] = clamp(Math.floor(val), 0, MAX_GOLD_STARS);
        }
      }
      for (let i = 0; i < state.customDishes.length; i++) {
        const id = state.customDishes[i].id;
        const val = snapshot.goldStars[id];
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          nextGs[id] = clamp(Math.floor(val), 0, MAX_GOLD_STARS);
        }
      }
      state.goldStars = nextGs;
    }
    if (typeof snapshot.chefPages === 'number' && Number.isFinite(snapshot.chefPages)) {
      state.chefPages = Math.max(0, Math.floor(snapshot.chefPages));
    }
    if (snapshot.sourcingBuff && typeof snapshot.sourcingBuff === 'object' && SOURCING_BUFF_MAP[snapshot.sourcingBuff.id]) {
      state.sourcingBuff = {
        id: snapshot.sourcingBuff.id,
        name: SOURCING_BUFF_MAP[snapshot.sourcingBuff.id].name,
        day: Math.max(1, Math.floor(snapshot.sourcingBuff.day || state.day || 1)),
      };
    } else if (snapshot.sourcingBuff === null) {
      state.sourcingBuff = null;
    }
    if (typeof snapshot.sourcingBoughtDay === 'number' && Number.isFinite(snapshot.sourcingBoughtDay)) {
      state.sourcingBoughtDay = Math.max(0, Math.floor(snapshot.sourcingBoughtDay));
    }
    if (typeof snapshot.sourcingDateKey === 'string') {
      state.sourcingDateKey = snapshot.sourcingDateKey;
    }
    if (typeof snapshot.sourcingRefreshCount === 'number' && Number.isFinite(snapshot.sourcingRefreshCount)) {
      state.sourcingRefreshCount = Math.max(0, Math.floor(snapshot.sourcingRefreshCount));
    } else if (typeof snapshot.sourcingRefreshes === 'number' && Number.isFinite(snapshot.sourcingRefreshes)) {
      state.sourcingRefreshCount = Math.max(0, Math.floor(snapshot.sourcingRefreshes));
    }
    if (Array.isArray(snapshot.sourcingOffers) && snapshot.sourcingOffers.length === 3) {
      const validOffers = snapshot.sourcingOffers.filter((id) => Boolean(SOURCING_BUFF_MAP[id]));
      if (validOffers.length === 3) state.sourcingOffers = validOffers;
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
    if (snapshot.customerBonds && typeof snapshot.customerBonds === 'object') {
      const nextBonds = {};
      for (let i = 0; i < CUSTOMERS.length; i++) {
        const cid = CUSTOMERS[i].id;
        const rawV = snapshot.customerBonds[cid];
        const v = typeof rawV === 'number' ? rawV : rawV && typeof rawV === 'object' ? (rawV.exp ?? rawV.xp ?? rawV.points ?? 0) : 0;
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          nextBonds[cid] = Math.floor(v);
        }
      }
      state.customerBonds = nextBonds;
    }
    if (snapshot.fedToday && typeof snapshot.fedToday === 'object') {
      state.fedToday = {
        day: Math.max(1, Math.floor(snapshot.fedToday.day || state.day || 1)),
        count: Math.max(0, Math.floor(snapshot.fedToday.count || 0)),
        ids: Array.isArray(snapshot.fedToday.ids)
          ? snapshot.fedToday.ids.filter((id) => Boolean(CUSTOMER_MAP[id]))
          : [],
      };
    }
    if (Array.isArray(snapshot.decorOwned)) {
      const ownSet = new Set(DEFAULT_DECOR_OWNED);
      snapshot.decorOwned.forEach((id) => {
        if (DECOR_ITEM_MAP[id]) ownSet.add(id);
      });
      state.decorOwned = Array.from(ownSet);
    }
    if (snapshot.decorEquipped && typeof snapshot.decorEquipped === 'object') {
      const ownedSet = new Set(state.decorOwned);
      const nextEq = { ...DEFAULT_DECOR_EQUIPPED };
      ['lighting', 'counterMat', 'ornament', 'ambience'].forEach((slot) => {
        const val = snapshot.decorEquipped[slot];
        if (typeof val === 'string' && DECOR_ITEM_MAP[val] && DECOR_ITEM_MAP[val].slot === slot && ownedSet.has(val)) {
          nextEq[slot] = val;
        }
      });
      state.decorEquipped = nextEq;
    }
    if (typeof snapshot.plaquePrefix === 'string' && PLAQUE_PREFIXES.includes(snapshot.plaquePrefix)) {
      state.plaquePrefix = snapshot.plaquePrefix;
    } else if (typeof snapshot.plaquePrefix === 'number' && PLAQUE_PREFIXES[snapshot.plaquePrefix]) {
      state.plaquePrefix = PLAQUE_PREFIXES[snapshot.plaquePrefix];
    }
    if (typeof snapshot.plaqueSuffix === 'string' && PLAQUE_SUFFIXES.includes(snapshot.plaqueSuffix)) {
      state.plaqueSuffix = snapshot.plaqueSuffix;
    } else if (typeof snapshot.plaqueSuffix === 'number' && PLAQUE_SUFFIXES[snapshot.plaqueSuffix]) {
      state.plaqueSuffix = PLAQUE_SUFFIXES[snapshot.plaqueSuffix];
    }
    const incomingAvatar = typeof snapshot.avatarId === 'string' ? snapshot.avatarId : snapshot.rankAvatarId;
    if (typeof incomingAvatar === 'string' && PRESET_AVATAR_IDS.includes(incomingAvatar)) {
      state.avatarId = incomingAvatar;
    }
    if (snapshot.stationedStaff && typeof snapshot.stationedStaff === 'object') {
      state.stationedStaff = snapshot.stationedStaff;
    }
    if (typeof snapshot.pendingBranchDividend === 'number' && Number.isFinite(snapshot.pendingBranchDividend)) {
      state.pendingBranchDividend = Math.max(0, Math.floor(snapshot.pendingBranchDividend));
    }

    state.stockCap = computeStockCaps(state.upgrades);
    state.stock.cilantro = clamp(state.stock.cilantro, 0, state.stockCap.cilantro);
    state.stock.sauce = clamp(state.stock.sauce, 0, state.stockCap.sauce);
    state.stock.keg = clamp(state.stock.keg, 0, state.stockCap.keg);
    syncShopCapacity();
    sanitizeStationedStaff();
    return true;
  }

  function getLayout() {
    if (!lastLayout) {
      lastLayout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    }
    return lastLayout;
  }

  function recyclePopup(pop) {
    if (pop && popupPool.length < MAX_POPUPS) {
      popupPool.push(pop);
    }
  }

  function recycleParticle(pt) {
    if (pt && particlePool.length < MAX_PARTICLES) {
      particlePool.push(pt);
    }
  }

  function addPopup(text, x, y, color, big, opts) {
    const channel = (opts && opts.channel) || null;
    if (channel) {
      let writeIdx = 0;
      for (let i = 0; i < state.popups.length; i++) {
        const cur = state.popups[i];
        if (cur.channel === channel) {
          recyclePopup(cur);
        } else {
          state.popups[writeIdx++] = cur;
        }
      }
      state.popups.length = writeIdx;
    }
    const life = opts && typeof opts.life === 'number' ? opts.life : big ? 1.25 : 0.95;
    const vy = opts && typeof opts.vy === 'number' ? opts.vy : big ? -32 : -22;
    const pop = popupPool.length > 0 ? popupPool.pop() : {};
    pop.text = text;
    pop.x = x;
    pop.y = y;
    pop.vy = vy;
    pop.color = color || PALETTE.gold;
    pop.big = Boolean(big);
    pop.pill = Boolean(opts && opts.pill);
    pop.channel = channel;
    pop.life = life;
    pop.maxLife = life;
    state.popups.push(pop);
    if (state.popups.length > MAX_POPUPS) {
      const overflow = state.popups.length - MAX_POPUPS;
      for (let i = 0; i < overflow; i++) recyclePopup(state.popups[i]);
      for (let i = overflow; i < state.popups.length; i++) {
        state.popups[i - overflow] = state.popups[i];
      }
      state.popups.length = MAX_POPUPS;
    }
  }

  // 厨房全局横幅提示专用无遮挡锚点（严格避开顶栏 HUD、门口提示条、居中门头匾额与食客点餐气泡，绝不叠字！）
  function addKitchenBannerPopup(text, color, big, lifeOverride) {
    const layout = getLayout();
    const cx = layout.box.left + layout.sw * 0.5;
    const hasDoorBanner = Boolean(layout.doorwayBtn || state.queue.length > 0);
    const openTop = hasDoorBanner && layout.queueRect
      ? layout.queueRect.y + layout.queueRect.h + 4
      : layout.diningY + 4;
    const seatTop = layout.seats && layout.seats[0] ? layout.seats[0].y - 4 : layout.counterY - 120;
    const fontSize = Math.round((big ? (layout.isCard ? 13 : 17) : (layout.isCard ? 10 : 13.5)) * (layout.isCard ? 1 : layout.scale));
    const pillH = Math.round(fontSize + (layout.isCard ? 8 : 12));
    const halfPillH = Math.ceil(pillH * 0.5);

    let x = cx;
    let y;
    let vy = -6;
    let life = typeof lifeOverride === 'number' ? lifeOverride : big ? 1.2 : 0.95;

    const hasPlaque = Boolean(!layout.isCard && state.plaquePrefix && state.plaqueSuffix);
    if (hasPlaque) {
      // 与 renderer.js drawLanternLighting 门头匾额几何完全同步，确保整个飘字生命周期零重叠门头与顶栏！
      const pqH = Math.round(clamp(22 * layout.scale, 20, 28));
      const maxPlaqueBot = seatTop;
      const idealPqY = Math.round(layout.counterY * 0.535) - Math.round(pqH * 0.5);
      const pqY = clamp(idealPqY, openTop, Math.max(openTop, maxPlaqueBot - pqH));
      const pqBot = pqY + pqH;

      const belowTop = pqBot + 6;
      const belowBot = seatTop - 2;
      const belowH = belowBot - belowTop;
      const aboveTop = openTop + 2;
      const aboveBot = pqY - 6;
      const aboveH = aboveBot - aboveTop;

      if (belowH >= pillH + 2) {
        y = Math.round(belowBot - halfPillH - 1);
        const maxTravel = Math.max(0, belowH - pillH - 2);
        vy = -Math.min(8, Math.floor(maxTravel / Math.max(0.8, life)));
      } else if (aboveH >= pillH + 2) {
        y = Math.round(aboveBot - halfPillH - 1);
        const maxTravel = Math.max(0, aboveH - pillH - 2);
        vy = -Math.min(6, Math.floor(maxTravel / Math.max(0.8, life)));
      } else {
        // 极窄 3 席视口兜底：稳停在门头匾额正下方，绝不压门头与 HUD
        y = Math.round(pqBot + halfPillH + 5);
        vy = 0;
      }
    } else {
      const gapH = seatTop - openTop;
      if (gapH >= pillH + 4) {
        const preferred = gapH > 100
          ? Math.min(seatTop - 52, openTop + Math.round(gapH * 0.5))
          : openTop + Math.round(gapH * 0.52);
        y = Math.max(openTop + halfPillH + 2, preferred);
        const maxTravel = Math.max(0, y - halfPillH - (openTop + 2));
        vy = -Math.min(8, Math.floor(maxTravel / Math.max(0.8, life)));
      } else if (layout.isCard && hasDoorBanner && layout.queueRect) {
        x = Math.round(layout.box.left + Math.max(44, (layout.queueRect.x - layout.box.left) * 0.5));
        y = Math.round(layout.queueRect.y + layout.queueRect.h * 0.5);
        vy = -3;
        life = typeof lifeOverride === 'number' ? lifeOverride : 0.8;
      } else {
        y = Math.round(layout.diningY + halfPillH + 4);
        vy = -2;
        life = typeof lifeOverride === 'number' ? lifeOverride : 0.85;
      }
    }

    addPopup(text, x, y, color, Boolean(big), {
      channel: 'kitchen_banner',
      pill: true,
      vy,
      life,
    });
  }

  // 补料盒专属锚点飘字：精准落于对应补料卡正上方（香菜/辣酱/茶桶各自独立频道，绝不撞门头匾额与顶栏 HUD！）
  function addRefillCardPopup(materialId, text, color, lifeOverride) {
    const layout = getLayout();
    let btn = null;
    if (layout.refillBtns) {
      for (let i = 0; i < layout.refillBtns.length; i++) {
        if (layout.refillBtns[i].targetId === materialId) {
          btn = layout.refillBtns[i];
          break;
        }
      }
    }
    if (!btn) {
      addKitchenBannerPopup(text, color, false, lifeOverride);
      return;
    }
    const fontSize = Math.round((layout.isCard ? 10 : 13.5) * (layout.isCard ? 1 : layout.scale));
    const pillH = Math.round(fontSize + (layout.isCard ? 8 : 12));
    const halfPillH = Math.ceil(pillH * 0.5);
    const x = Math.round(btn.x + btn.w * 0.5);
    const y = Math.round(btn.y - halfPillH - (layout.isCard ? 3 : 5));
    addPopup(text, x, y, color, false, {
      channel: `refill_${materialId}`,
      pill: true,
      vy: layout.isCard ? -8 : -12,
      life: typeof lifeOverride === 'number' ? lifeOverride : 1.0,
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
    const effCount = state.lowPowerMode ? Math.max(1, Math.ceil(count * 0.5)) : count;

    for (let i = 0; i < effCount; i++) {
      const ang = nextRand(state) * Math.PI * 2;
      const spd = speed * (0.45 + nextRand(state) * 0.75);
      const pt = particlePool.length > 0 ? particlePool.pop() : {};
      pt.x = x + (nextRand(state) - 0.5) * 12;
      pt.y = y + (nextRand(state) - 0.5) * 10;
      pt.vx = Math.cos(ang) * spd;
      pt.vy = Math.sin(ang) * spd - (gravity > 0 ? 45 : 10);
      pt.gravity = gravity;
      pt.size = size * (0.8 + nextRand(state) * 0.45);
      pt.color = color;
      pt.spriteKey = spriteKey;
      pt.targetX = targetX;
      pt.targetY = targetY;
      pt.arcLift = opts && typeof opts.arcLift === 'number' ? opts.arcLift : 0;
      pt.life = life * (0.78 + nextRand(state) * 0.35);
      pt.maxLife = life;
      state.particles.push(pt);
    }
    if (state.particles.length > MAX_PARTICLES) {
      const overflow = state.particles.length - MAX_PARTICLES;
      for (let i = 0; i < overflow; i++) recycleParticle(state.particles[i]);
      for (let i = overflow; i < state.particles.length; i++) {
        state.particles[i - overflow] = state.particles[i];
      }
      state.particles.length = MAX_PARTICLES;
    }
  }

  function flashButton(btnId, sec) {
    state.btnFlashes[btnId] = sec || 0.45;
    hasBtnFlashes = true;
  }

  function getDayCfg() {
    return getDayConfig(state.day);
  }

  function getWavePhaseIndex(elapsedSec) {
    const cycleSec = elapsedSec % 90;
    for (let i = 0; i < WAVE_PHASES.length; i++) {
      if (cycleSec >= WAVE_PHASES[i].startSec && cycleSec < WAVE_PHASES[i].endSec) {
        return i;
      }
    }
    return WAVE_PHASES.length - 1;
  }

  function getWavePhase(elapsedSec) {
    const idx = getWavePhaseIndex(elapsedSec);
    return { index: idx, phase: WAVE_PHASES[idx] };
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

  function pickDishForGuest(cust, activeMenuList, ev, isCritic) {
    if (!activeMenuList || activeMenuList.length === 0) return DEFAULT_UNLOCKED_DISHES[0];
    const dist = getCurrentDistrictCfg();
    const sigList = (state.signatureDishes && state.signatureDishes.length > 0
      ? state.signatureDishes
      : state.signatureDishId ? [state.signatureDishId] : []
    ).filter((id) => activeMenuList.some((d) => d.id === id));

    if (isCritic) {
      if (sigList.length > 0 && nextRand(state) < 0.48) {
        return sigList[Math.floor(nextRand(state) * sigList.length)];
      }
      const odenDishes = activeMenuList.filter((d) => d.cuisine === 'cuisine_oden');
      if (odenDishes.length > 0 && nextRand(state) < 0.52) {
        return odenDishes[Math.floor(nextRand(state) * odenDishes.length)].id;
      }
      let maxTier = 1;
      for (let i = 0; i < activeMenuList.length; i++) {
        if ((activeMenuList[i].tier || 1) > maxTier) maxTier = activeMenuList[i].tier || 1;
      }
      const highTier = activeMenuList.filter((d) => (d.tier || 1) >= maxTier);
      if (highTier.length > 0) {
        return highTier[Math.floor(nextRand(state) * highTier.length)].id;
      }
    }
    if (sigList.length > 0 && nextRand(state) < 0.32) {
      return sigList[Math.floor(nextRand(state) * sigList.length)];
    }
    // 分店特色偏爱：灯桥水乡夜偏爱料理/粉面；霓虹不夜街偏爱烧烤
    if (dist.id === 'canal') {
      const canalPref = activeMenuList.filter((d) => d.cuisine === 'cuisine_oden' || d.cuisine === 'noodle');
      if (canalPref.length > 0 && nextRand(state) < 0.45) {
        return canalPref[Math.floor(nextRand(state) * canalPref.length)].id;
      }
    } else if (dist.id === 'neon') {
      const neonPref = activeMenuList.filter((d) => d.cuisine === 'bbq');
      if (neonPref.length > 0 && nextRand(state) < 0.4) {
        return neonPref[Math.floor(nextRand(state) * neonPref.length)].id;
      }
    }
    if (ev && (ev.cuisineBonus || ev.secondaryCuisineBonus)) {
      const hotDishes = activeMenuList.filter(
        (d) => d.cuisine === ev.cuisineBonus || (ev.secondaryCuisineBonus && d.cuisine === ev.secondaryCuisineBonus)
      );
      if (hotDishes.length > 0 && nextRand(state) < 0.5) {
        return hotDishes[Math.floor(nextRand(state) * hotDishes.length)].id;
      }
    }
    const favDishes = activeMenuList.filter((d) => cust.favorites.includes(d.id));
    const list = favDishes.length > 0 && nextRand(state) < 0.72 ? favDishes : activeMenuList;
    return list[Math.floor(nextRand(state) * list.length)].id;
  }

  function hasActiveCritic() {
    for (let i = 0; i < state.seats.length; i++) {
      if (state.seats[i] && state.seats[i].guest && state.seats[i].guest.isCritic) return true;
    }
    for (let i = 0; i < state.queue.length; i++) {
      if (state.queue[i] && state.queue[i].isCritic) return true;
    }
    return false;
  }

  function rollCustomToppingForOrder(orders, cust, isCritic, forcedTopping) {
    if (forcedTopping === 'cilantro' || forcedTopping === 'sauce') return forcedTopping;
    if (forcedTopping === null) return null;
    const hasDish = Array.isArray(orders) && orders.some((o) => o && getDishDef(o.itemId));
    if (!hasDish) return null;
    const chance = isCritic
      ? SOUL_SEASONING_CONFIG.criticChance
      : cust && cust.isVip
      ? SOUL_SEASONING_CONFIG.vipChance
      : SOUL_SEASONING_CONFIG.baseChance;
    if (nextRand(state) >= chance) return null;
    return nextRand(state) < 0.5 ? 'cilantro' : 'sauce';
  }

  function pickCustomerAndOrder(wavePhase, forcedCustomerId, forcedOrderId, spawnOpts) {
    const dayCfg = getDayCfg();
    const tierCfg = getShopTierCfg();
    const dist = getCurrentDistrictCfg();
    const srcBuff = getActiveSourcingBuff();
    const decorBonus = computeDecorBonuses(state.decorOwned);
    const ev = state.nightEvent || getNightEventForDay(state.day);
    const activeMenuList = getActiveDishes();
    const activeDrinksNow = getActiveDrinks();
    const boss = state.activeBoss || null;
    const sOpts = spawnOpts || {};

    // 判断是否为特邀「美食探店官」(2.5× 赏金，每日上限防经济失衡；BOSS评审夜大增！)
    let isCritic = Boolean(sOpts.isCritic);
    const maxCriticsToday = (state.day <= 3 ? 1 : state.day <= 7 ? 2 : 3) + (ev && ev.id === 'foodie_visit' ? 1 : 0) + (dist.criticBoost > 0 ? 1 : 0) + (boss && boss.criticChanceBonus ? 2 : 0);
    if (
      !isCritic &&
      !forcedCustomerId &&
      !forcedOrderId &&
      state.day >= CRITIC_CONFIG.minDay &&
      wavePhase.id !== 'warmup' &&
      (state.dayCriticsSpawned || 0) < maxCriticsToday &&
      !hasActiveCritic()
    ) {
      const baseCriticChance =
        (ev && ev.id === 'foodie_visit' ? CRITIC_CONFIG.foodieNightChance : CRITIC_CONFIG.baseChance) +
        (dist.criticBoost || 0) +
        (boss && boss.criticChanceBonus ? boss.criticChanceBonus : 0);
      const criticChance = baseCriticChance * (srcBuff && srcBuff.criticChanceMult ? srcBuff.criticChanceMult : 1);
      if (nextRand(state) < criticChance) {
        isCritic = true;
      }
    }
    if (isCritic) {
      state.dayCriticsSpawned = (state.dayCriticsSpawned || 0) + 1;
    }

    let cust;
    if (forcedCustomerId && CUSTOMER_MAP[forcedCustomerId]) {
      cust = CUSTOMER_MAP[forcedCustomerId];
    } else if (isCritic) {
      const activeIds = new Set();
      state.seats.forEach((s) => { if (s.guest) activeIds.add(s.guest.customerId); });
      state.queue.forEach((q) => { if (q) activeIds.add(q.customerId); });
      if (!activeIds.has('cust_streamer') && CUSTOMER_MAP.cust_streamer) {
        cust = CUSTOMER_MAP.cust_streamer;
      } else if (!activeIds.has('cust_foodie') && CUSTOMER_MAP.cust_foodie) {
        cust = CUSTOMER_MAP.cust_foodie;
      } else {
        cust = pickUniqueCustomer(true);
      }
    } else {
      const vipBoost = (state.upgrades.curtain || 0) * 0.02 + (state.dayVipBonus || 0) + (ev.vipBoost || 0) + (decorBonus.vipBonus || 0);
      const wantVip = nextRand(state) < dayCfg.vipChance + vipBoost;
      cust = pickUniqueCustomer(wantVip);
    }
    recordCustomerSpawned(cust.id);

    // 判断是否为「宵夜套餐双需求客」（第 2 天起概率登场：1 热菜 + 1 饮品）
    let isComboOrder = Boolean(sOpts.isComboOrder || Array.isArray(forcedOrderId));
    const maxCombosToday = (state.day <= 2 ? 2 : state.day <= 5 ? 4 : 8) + (boss && boss.comboChanceBonus ? 3 : 0);
    if (
      !isComboOrder &&
      !isCritic &&
      !forcedOrderId &&
      state.day >= COMBO_ORDER_CONFIG.minDay &&
      (state.dayCombosSpawned || 0) < maxCombosToday &&
      activeMenuList.length > 0 &&
      activeDrinksNow.length > 0
    ) {
      const comboChance = clamp(
        COMBO_ORDER_CONFIG.baseChance + (state.day - 2) * 0.028 + (dist.comboChanceBoost || 0) + (boss && boss.comboChanceBonus ? boss.comboChanceBonus : 0),
        COMBO_ORDER_CONFIG.baseChance,
        0.58
      );
      if (nextRand(state) < comboChance) {
        isComboOrder = true;
      }
    }
    if (isComboOrder) {
      state.dayCombosSpawned = (state.dayCombosSpawned || 0) + 1;
    }

    let orders;
    let orderId;
    if (Array.isArray(forcedOrderId) && forcedOrderId.length >= 2) {
      const validIds = forcedOrderId.filter((id) => Boolean(getOrderItemDef(id))).slice(0, 2);
      if (validIds.length >= 2) {
        isComboOrder = true;
        orders = validIds.map((id) => ({ itemId: id, satisfied: false }));
        orderId = validIds[0];
      }
    }

    if (!orders && isComboOrder) {
      const dishId = pickDishForGuest(cust, activeMenuList, ev, false);
      const favDrinks = activeDrinksNow.filter((d) => cust.favorites.includes(d.id));
      const drinkPool = favDrinks.length > 0 && nextRand(state) < 0.7 ? favDrinks : activeDrinksNow;
      const drinkId = drinkPool[Math.floor(nextRand(state) * drinkPool.length)].id;
      orders = [
        { itemId: dishId, satisfied: false },
        { itemId: drinkId, satisfied: false },
      ];
      orderId = dishId;
    }

    if (!orders) {
      orderId = typeof forcedOrderId === 'string' && getOrderItemDef(forcedOrderId) ? forcedOrderId : null;
      if (!orderId) {
        if (isCritic) {
          orderId = pickDishForGuest(cust, activeMenuList, ev, true);
        } else {
          const baseDrinkRatio = typeof dayCfg.drinkRatioBias === 'number'
            ? (wavePhase.drinkRatio + dayCfg.drinkRatioBias) * 0.5
            : wavePhase.drinkRatio;
          const effDrinkRatio = clamp(
            baseDrinkRatio + (ev.drinkRatioBoost || 0) + (dist.id === 'neon' ? 0.08 : 0) + (boss && boss.drinkRatioBoost ? boss.drinkRatioBoost : 0),
            0.18,
            0.78
          );
          const wantDrink = nextRand(state) < effDrinkRatio;
          if (wantDrink) {
            const favDrinks = activeDrinksNow.filter((item) => cust.favorites.includes(item.id));
            const list = favDrinks.length > 0 && nextRand(state) < 0.72 ? favDrinks : activeDrinksNow;
            orderId = list[Math.floor(nextRand(state) * list.length)].id;
          } else {
            orderId = pickDishForGuest(cust, activeMenuList, ev, false);
          }
        }
      }
      orders = [{ itemId: orderId, satisfied: false }];
      isComboOrder = false;
    }

    const stoolsBonus = 1 + (state.upgrades.stools || 0) * 0.12 + (decorBonus.patienceBonus || 0);
    const tierPatienceBonus = 1 + (tierCfg.patienceBonus || 0);
    const buffPatienceMult = srcBuff && srcBuff.patienceMult ? srcBuff.patienceMult : 1.0;
    const specialPatienceMult = isComboOrder ? 1.14 : isCritic ? CRITIC_CONFIG.patienceBonusMult : 1.0;
    const basePatience =
      cust.patienceSec *
      dayCfg.patienceScale *
      stoolsBonus *
      tierPatienceBonus *
      buffPatienceMult *
      specialPatienceMult *
      (state.mode === 'card' ? 1.06 : 1.0);

    const customTopping = rollCustomToppingForOrder(orders, cust, isCritic, sOpts.customTopping);

    return {
      uid: nextGuestUid++,
      customerId: cust.id,
      orderId,
      orders,
      isComboOrder,
      isCritic,
      customTopping,
      sampleTipBonus: 0,
      chainLevel: 0,
      chainMult: 1.0,
      chainOfferActive: false,
      chainOfferLevel: 0,
      chainOfferMult: 1.0,
      isGroupOrder: Boolean(sOpts.isGroupOrder),
      comboPartsEarned: 0,
      comboBaseTotal: 0,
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

  function spawnGuest(forcedCustomerId, forcedOrderId, preferredSeatIdx, spawnOpts) {
    const { phase } = getWavePhase(state.dayElapsedSec);
    const guest = pickCustomerAndOrder(phase, forcedCustomerId, forcedOrderId, spawnOpts);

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
      if (guest.isCritic) {
        addKitchenBannerPopup('美食探店官光临! 2.5×赏金', PALETTE.gold, true, 2.0);
      }
      emitEvent('guest_seated', {
        seatIndex: targetSeat.index,
        customerId: guest.customerId,
        orderId: guest.orderId,
        isComboOrder: guest.isComboOrder,
        isCritic: guest.isCritic,
      });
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

  function isSeatOrderItemBeingServed(seatIndex, itemId) {
    const deliveries = state.chef.deliveries;
    for (let i = 0; i < deliveries.length; i++) {
      const d = deliveries[i];
      if (d.seatIndex === seatIndex && (!itemId || d.orderId === itemId)) return true;
    }
    for (let i = 0; i < state.staffActors.length; i++) {
      const a = state.staffActors[i];
      if (
        (a.action === 'deliver' || a.action === 'brew_drink') &&
        a.targetSeat === seatIndex &&
        (!itemId || a.carryingOrderId === itemId)
      ) {
        return true;
      }
    }
    return false;
  }

  function isSeatBeingServed(seatIndex) {
    const seat = state.seats[seatIndex];
    if (!seat || !seat.guest) return false;
    const guest = seat.guest;
    if (guest.status !== 'waiting') return true;
    if (Array.isArray(guest.orders) && guest.orders.length > 0) {
      let hasPending = false;
      for (let i = 0; i < guest.orders.length; i++) {
        const o = guest.orders[i];
        if (o && !o.satisfied && o.itemId) {
          hasPending = true;
          if (!isSeatOrderItemBeingServed(seatIndex, o.itemId)) return false;
        }
      }
      return hasPending ? true : true;
    }
    if (!guest.orderId) return true;
    return isSeatOrderItemBeingServed(seatIndex, guest.orderId);
  }

  function dispatchChefServe(seatIndex, orderId, grade, extraOpts) {
    const seat = state.seats[seatIndex];
    if (!seat || !seat.guest || seat.guest.status !== 'waiting') return false;
    if (!guestNeedsItem(seat.guest, orderId)) return false;
    if (isSeatOrderItemBeingServed(seatIndex, orderId)) return false;

    const ex = extraOpts || {};
    state.chef.deliveries.push({
      seatIndex,
      orderId,
      grade: grade || 'good',
      wokHei: Boolean(ex.wokHei),
      seasoned: Boolean(ex.seasoned),
      seasoningMat: ex.seasoningMat || null,
      isOdenPot: Boolean(ex.isOdenPot),
    });
    return true;
  }

  function consumeStoveServing(stove) {
    if (!stove || stove.status !== 'ready' || !stove.dishId) return null;
    const dishId = stove.dishId;
    const dish = getDishDef(dishId);
    const isOdenPot = Boolean(dish && dish.multiServings > 1);
    const hadWokHei = Boolean(stove.hasWokHei);
    const grade = (stove.goldenRemainMs || 0) > 0 || hadWokHei || isOdenPot ? 'golden' : 'good';

    if (isOdenPot && (stove.servingsLeft || 1) > 1) {
      stove.servingsLeft -= 1;
      stove.ladleCooldownMs = ODEN_POT_CONFIG.ladleCooldownMs;
      stove.goldenRemainMs = ODEN_POT_CONFIG.goldenWindowMs;
      return { dishId, grade, hadWokHei, isOdenPot, servingsRemaining: stove.servingsLeft };
    }

    stove.status = 'idle';
    stove.dishId = null;
    stove.progress = 0;
    stove.elapsedMs = 0;
    stove.readyElapsedMs = 0;
    stove.goldenRemainMs = 0;
    stove.flipReady = false;
    stove.flipWindowMs = 0;
    stove.wokFlipped = false;
    stove.wokFlipMissed = false;
    stove.hasWokHei = false;
    stove.servingsLeft = 0;
    stove.maxServings = 1;
    stove.ladleCooldownMs = 0;
    return { dishId, grade, hadWokHei, isOdenPot, servingsRemaining: 0 };
  }

  function triggerFeverNow() {
    const srcBuff = getActiveSourcingBuff();
    const layout = getLayout();
    state.feverActive = true;
    state.feverReady = false;
    state.feverRemainMs = srcBuff && srcBuff.feverDurationMs ? srcBuff.feverDurationMs : FEVER_CONFIG.durationMs;
    state.feverExtendedMs = 0;
    state.feverCooldownMs = 0;
    state.feverTriggeredTotal += 1;

    // 引爆满堂红瞬间效果：全桌待餐顾客回耐 +30% + 全场脏碗瞬清！
    for (let i = 0; i < state.seats.length; i++) {
      const slot = state.seats[i];
      if (slot.guest && slot.guest.status === 'waiting') {
        slot.guest.patienceMs = Math.min(
          slot.guest.maxPatienceMs,
          slot.guest.patienceMs + slot.guest.maxPatienceMs * 0.3
        );
      }
      if (slot.dirtyBowl) {
        completeCleanBowl(i, 0, null);
      }
    }

    emitSfx('combo_fanfare', { combo: state.combo });
    emitSfx('perfect', { combo: state.combo });
    triggerScreenShake(state.v4Fx, 4.5, 160);
    pushTelemetryLog('满堂红引爆! 全桌回耐瞬清!');
    addKitchenBannerPopup('满堂红引爆! 回耐+30% 全桌瞬清!', '#ffdf6b', true, 2.2);
    addParticles(layout.box.left + layout.sw * 0.5, layout.diningY + 30, 8, {
      spriteKey: 'fx_fever',
      size: 20,
      speed: 140,
      gravity: 30,
      life: 0.9,
    });
    emitEvent('fever_start', { day: state.day, total: state.feverTriggeredTotal, manual: state.mode === 'full' });
    return true;
  }

  function addFeverCharge(amount) {
    const gain = Math.max(0, Math.floor(amount || 0));
    if (gain <= 0) return { triggered: false, ready: Boolean(state.feverReady), gained: 0 };
    if (state.feverActive || (state.feverCooldownMs || 0) > 0) {
      return { triggered: false, ready: false, gained: 0 };
    }
    const feverThreshold = FEVER_CONFIG.triggerEnergy || FEVER_CONFIG.triggerCombo || 15;
    state.feverCharge = Math.min(feverThreshold, (state.feverCharge || 0) + gain);
    if (state.feverCharge >= feverThreshold) {
      if (state.mode === 'full') {
        if (!state.feverReady) {
          state.feverReady = true;
          emitSfx('bell');
          addKitchenBannerPopup('满堂红就绪! 点顶栏引爆大招!', PALETTE.gold, true, 2.0);
          emitEvent('fever_ready', { day: state.day });
        }
        return { triggered: false, ready: true, gained: gain };
      }
      triggerFeverNow();
      return { triggered: true, ready: false, gained: gain };
    }
    return { triggered: false, ready: false, gained: gain };
  }

  function checkHiddenPrivateDishUnlocks() {
    const fiveCount = countFiveHeartBonds();
    const unlockedSet = new Set(state.unlockedDishes || DEFAULT_UNLOCKED_DISHES);
    const newlyUnlocked = [];
    for (let i = 0; i < HIDDEN_PRIVATE_DISHES.length; i++) {
      const hd = HIDDEN_PRIVATE_DISHES[i];
      if (!unlockedSet.has(hd.id) && fiveCount >= (hd.requiredFiveHeartCount || 1)) {
        unlockedSet.add(hd.id);
        state.dishLevels[hd.id] = state.dishLevels[hd.id] || 1;
        newlyUnlocked.push(hd);
      }
    }
    if (newlyUnlocked.length > 0) {
      state.unlockedDishes = DISHES.map((d) => d.id).filter((id) => unlockedSet.has(id));
      for (let i = 0; i < newlyUnlocked.length; i++) {
        const hd = newlyUnlocked[i];
        if (state.activeMenuDishes.length < MAX_ACTIVE_MENU_DISHES) {
          state.activeMenuDishes.push(hd.id);
          sanitizeActiveMenuDishes();
        }
        addKitchenBannerPopup(`解锁私房隐藏菜 ${hd.name}!`, PALETTE.gold, true, 2.4);
        emitEvent('hidden_dish_unlocked', { dishId: hd.id, fiveHeartCount: fiveCount });
      }
      persistProgress({ critical: true, reason: 'hidden_dish_unlocked' });
    }
    return newlyUnlocked;
  }

  function addCustomerBondExp(customerId, expGain) {
    if (!customerId || !CUSTOMER_MAP[customerId] || !expGain) return null;
    if (!state.customerBonds || typeof state.customerBonds !== 'object') {
      state.customerBonds = {};
    }
    const beforeExp = state.customerBonds[customerId] || 0;
    const beforeLv = getBondLevel(beforeExp);
    const afterExp = beforeExp + Math.max(1, Math.floor(expGain));
    state.customerBonds[customerId] = afterExp;
    const afterLv = getBondLevel(afterExp);
    if (afterLv > beforeLv) {
      const custDef = CUSTOMER_MAP[customerId];
      if (afterLv === 3) {
        addKitchenBannerPopup(`${custDef.name} 达3心! 解锁深夜手账卡!`, '#ff96b8', true, 2.0);
      } else if (afterLv === 5) {
        addKitchenBannerPopup(`${custDef.name} 满5心! 羁绊金章达成!`, PALETTE.gold, true, 2.2);
      }
      emitEvent('bond_level_up', { customerId, level: afterLv, exp: afterExp });
    }
    if (afterLv >= 5) {
      checkHiddenPrivateDishUnlocks();
    }
    return { beforeLv, afterLv, exp: afterExp };
  }

  function findSoulSeasoningMatch(materialId) {
    if (materialId !== 'cilantro' && materialId !== 'sauce') return null;
    if (!state.feverActive && (state.stock[materialId] || 0) <= 0) return null;
    let bestSeatIdx = -1;
    let bestStove = null;
    let bestDishId = null;
    let lowestP = Infinity;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (!g || g.status !== 'waiting' || g.customTopping !== materialId) continue;
      const pending = getGuestPendingItems(g);
      for (let pi = 0; pi < pending.length; pi++) {
        const dId = pending[pi];
        if (!getDishDef(dId) || isSeatOrderItemBeingServed(s, dId)) continue;
        let readyStove = null;
        for (let si = 0; si < state.stoves.length; si++) {
          const st = state.stoves[si];
          if (st.status === 'ready' && st.dishId === dId && (st.ladleCooldownMs || 0) <= 0) {
            if (!readyStove || (st.goldenRemainMs || 0) > (readyStove.goldenRemainMs || 0)) {
              readyStove = st;
            }
          }
        }
        if (readyStove && g.patienceMs < lowestP) {
          lowestP = g.patienceMs;
          bestSeatIdx = s;
          bestStove = readyStove;
          bestDishId = dId;
        }
      }
    }
    if (bestSeatIdx < 0 || !bestStove) return null;
    return { seatIndex: bestSeatIdx, stove: bestStove, dishId: bestDishId };
  }

  function acceptChainOrder(seatIndex) {
    const seat = state.seats[seatIndex];
    if (!seat || !seat.guest || seat.guest.status !== 'eating' || !seat.guest.chainOfferActive) {
      return { handled: false, action: null };
    }
    const g = seat.guest;
    const cust = CUSTOMER_MAP[g.customerId];
    const lastOrder = getOrderItemDef(g.orderId);
    const activeMenuList = getActiveDishes();
    const activeDrinksNow = getActiveDrinks();
    const ev = state.nightEvent || getNightEventForDay(state.day);

    const rawNextLv = clamp(g.chainOfferLevel || (g.chainLevel || 0) + 1, 1, CHAIN_ORDER_CONFIG.maxChainLevel);
    const nextLv = state.feverActive ? Math.max(2, rawNextLv) : rawNextLv;
    const nextMult = Math.max(g.chainOfferMult || 1.5, CHAIN_ORDER_CONFIG.multipliers[nextLv] || 1.5);

    let nextItemId = null;
    if (lastOrder && lastOrder.kind === 'dish') {
      // 热菜后按客群口癖续扎啤/清酒/酸梅汤或更高价菜
      const preferDrink = ['cust_biker', 'cust_dj', 'cust_rocker', 'cust_sailor'].includes(g.customerId) || nextRand(state) < 0.55;
      if (preferDrink && activeDrinksNow.length > 0) {
        const hasBeer = activeDrinksNow.some((d) => d.id === 'drink_beer');
        nextItemId = ['cust_biker', 'cust_dj', 'cust_rocker', 'cust_sailor'].includes(g.customerId) && hasBeer
          ? 'drink_beer'
          : activeDrinksNow[Math.floor(nextRand(state) * activeDrinksNow.length)].id;
      }
    }
    if (!nextItemId && activeMenuList.length > 0) {
      const sorted = [...activeMenuList].sort((a, b) => b.price - a.price);
      const topPool = sorted.slice(0, Math.min(3, sorted.length));
      nextItemId = topPool[Math.floor(nextRand(state) * topPool.length)].id;
    }
    if (!nextItemId) nextItemId = pickDishForGuest(cust || CUSTOMERS[0], activeMenuList, ev, false);

    g.chainLevel = nextLv;
    g.chainMult = nextMult;
    g.chainOfferActive = false;
    g.chainOfferLevel = 0;
    g.chainOfferMult = 1.0;
    g.orderId = nextItemId;
    g.orders = [{ itemId: nextItemId, satisfied: false }];
    g.isComboOrder = false;
    g.customTopping = rollCustomToppingForOrder(g.orders, cust, g.isCritic);
    g.status = 'waiting';
    g.patienceMs = g.maxPatienceMs * 0.96;
    g.eatMs = 0;

    addFeverCharge(CHAIN_ORDER_CONFIG.feverChargeOnAccept);
    emitSfx('perfect');
    const layout = getLayout();
    const sr = layout.seats[seatIndex];
    if (sr) {
      addParticles(sr.cx, sr.cy - 18, 6, { spriteKey: 'fx_star', size: 14, speed: 75, gravity: -20, life: 0.65 });
      addPopup(`续单 ×${nextMult}! +${CHAIN_ORDER_CONFIG.feverChargeOnAccept}狂热`, sr.cx, Math.max(layout.diningY + 16, sr.y - 4), PALETTE.gold, true, { vy: -20 });
    }
    emitEvent('chain_order_accepted', { seatIndex, customerId: g.customerId, chainLevel: nextLv, chainMult: nextMult, orderId: nextItemId });
    return { handled: true, action: 'chain_order_accepted', detail: { seatIndex, chainLevel: nextLv, chainMult: nextMult, orderId: nextItemId } };
  }

  function tryAutoServeReadyDrink(seatIndex) {
    if (!state.readyDrink) return false;
    const seat = state.seats[seatIndex];
    if (!seat || !seat.guest || seat.guest.status !== 'waiting') return false;
    if (!guestNeedsItem(seat.guest, state.readyDrink.drinkId)) return false;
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
        persistProgress({ critical: true, reason: 'daily_goal_complete' });
        emitEvent('daily_goal_complete', { goalId: goal.id, reward: goal.reward });
      }
    }
  }

  function completeDelivery(delivery) {
    const seat = state.seats[delivery.seatIndex];
    if (!seat || !seat.guest || seat.guest.status !== 'waiting') return;

    const guest = seat.guest;
    if (!guestNeedsItem(guest, delivery.orderId)) return;

    // 标记对应订单项已满足（兼容单需求与双需求套餐客）
    if (Array.isArray(guest.orders) && guest.orders.length > 0) {
      const matchEntry = guest.orders.find((o) => o && !o.satisfied && o.itemId === delivery.orderId);
      if (matchEntry) matchEntry.satisfied = true;
    }
    const remainingItems = getGuestPendingItems(guest);
    const isComboPartial = Boolean(guest.isComboOrder && remainingItems.length > 0);
    const isComboComplete = Boolean(guest.isComboOrder && remainingItems.length === 0);

    const custDef = CUSTOMER_MAP[guest.customerId];
    const orderDef = getOrderItemDef(delivery.orderId);
    const boss = state.activeBoss || null;
    const tierCfg = getShopTierCfg();
    const dist = getCurrentDistrictCfg();
    const srcBuff = getActiveSourcingBuff();
    const decorBonus = computeDecorBonuses(state.decorOwned);
    const ev = state.nightEvent || getNightEventForDay(state.day);
    const ev2 = state.secondaryNightEvent || null;
    const layout = getLayout();
    const seatRect = layout.seats[delivery.seatIndex];
    const fxX = seatRect ? seatRect.cx : viewportW * 0.5;
    const fxY = seatRect ? seatRect.cy : viewportH * 0.35;

    state.combo += 1;
    if (state.combo > state.dayMaxCombo) state.dayMaxCombo = state.combo;
    if (state.combo > state.maxComboEver) state.maxComboEver = state.combo;

    // 满堂红狂热充能：温热清酒完美出杯 +3；研发菜冰啤炙烤额外 +1；普通 +1；完美/黄金/灵魂 +2
    let feverJustTriggered = false;
    let feverGain = 0;
    if (!state.feverActive && (state.feverCooldownMs || 0) <= 0) {
      const sakePerfectCharge =
        delivery.grade === 'perfect' && orderDef && orderDef.perfectFeverCharge
          ? orderDef.perfectFeverCharge
          : FEVER_CONFIG.perfectDrinkCharge || 2;
      const baseCharge =
        delivery.seasoned
          ? (SOUL_SEASONING_CONFIG.feverCharge || 2)
          : delivery.grade === 'perfect'
          ? sakePerfectCharge
          : delivery.grade === 'golden'
          ? (GOLDEN_COOK_CONFIG.feverCharge || 2)
          : (FEVER_CONFIG.normalCharge || 1);
      const labFeverBonus = orderDef && orderDef.isCustomLab && orderDef.perk === 'fever' ? 1 : 0;
      const comboCharge = (isComboComplete
        ? (baseCharge === 1 ? (COMBO_ORDER_CONFIG.feverCharge || 2) : baseCharge + 1)
        : baseCharge) + labFeverBonus;
      const fRes = addFeverCharge(comboCharge);
      feverJustTriggered = Boolean(fRes.triggered);
      feverGain = fRes.gained;
    }

    // 桂花酸梅汤专属效果：上杯额外回顾客耐心 +25%！（套餐客直回本客，单品客优先润泽最急等餐邻座！）
    let plumRestored = false;
    if (orderDef && orderDef.kind === 'drink' && (orderDef.patienceRestorePct || 0) > 0) {
      const pct = orderDef.patienceRestorePct;
      if (isComboPartial) {
        guest.patienceMs = Math.min(guest.maxPatienceMs, guest.patienceMs + guest.maxPatienceMs * pct);
        plumRestored = true;
      } else {
        let urgentGuest = null;
        let minRatio = 1.01;
        for (let si = 0; si < state.seats.length; si++) {
          const og = state.seats[si] && state.seats[si].guest;
          if (!og || og === guest || og.status !== 'waiting') continue;
          const r = og.patienceMs / Math.max(1, og.maxPatienceMs);
          if (r < minRatio) {
            minRatio = r;
            urgentGuest = og;
          }
        }
        if (urgentGuest) {
          urgentGuest.patienceMs = Math.min(
            urgentGuest.maxPatienceMs,
            urgentGuest.patienceMs + urgentGuest.maxPatienceMs * pct
          );
          plumRestored = true;
        }
      }
      if (plumRestored) {
        addPopup('酸梅回耐+25%!', fxX, Math.max(layout.diningY + 20, fxY - 46), '#ff96a8', false);
      }
    }

    // 1. 真实菜价计算：支持 5 款饮品 Lv.1-5 升级价 + 常规20菜/自研菜 Lv.1-5 × 金星 × 招牌 × 暖帘 × 主题 × 分店 × 鲜货
    let baseUnitPrice = orderDef ? orderDef.price : 10;
    let dishGoldStars = 0;
    if (orderDef && orderDef.kind === 'drink') {
      baseUnitPrice = getDrinkEffectivePrice(orderDef, (state.drinkLevels && state.drinkLevels[orderDef.id]) || 1);
    } else if (orderDef && orderDef.kind === 'dish') {
      dishGoldStars = (state.goldStars && state.goldStars[orderDef.id]) || 0;
      baseUnitPrice = getDishEffectivePrice(orderDef, state.dishLevels[orderDef.id] || 1, dishGoldStars, state.customDishes);
      if (isSignatureDish(orderDef.id)) {
        baseUnitPrice = Math.round(baseUnitPrice * SIGNATURE_DISH_PRICE_MULT);
      }
    }
    const curtainMult = 1 + (state.upgrades.curtain || 0) * 0.1;
    let eventPriceMult = 1.0;
    const applyEvMult = (themeEv) => {
      if (!themeEv || !orderDef) return;
      if (orderDef.kind === 'drink' && themeEv.drinkBonus) {
        eventPriceMult *= themeEv.priceMult || 1.35;
      } else if (
        orderDef.kind === 'dish' &&
        ((themeEv.cuisineBonus && orderDef.cuisine === themeEv.cuisineBonus) ||
          (themeEv.secondaryCuisineBonus && orderDef.cuisine === themeEv.secondaryCuisineBonus))
      ) {
        eventPriceMult *= themeEv.priceMult || 1.25;
      }
    };
    applyEvMult(ev);
    if (ev2) applyEvMult(ev2);

    // 分店特色价格加成（霓虹不夜街烧烤/饮品+20%）
    if (
      dist.bbqDrinkBonus > 0 &&
      orderDef &&
      (orderDef.kind === 'drink' || orderDef.cuisine === 'bbq')
    ) {
      eventPriceMult *= 1 + dist.bbqDrinkBonus;
    }
    // 午夜鲜货 Buff 菜价加成
    if (srcBuff && orderDef) {
      if (orderDef.kind === 'dish') {
        if (srcBuff.seafoodBonusMult && orderDef.cuisine === 'seafood') {
          eventPriceMult *= srcBuff.seafoodBonusMult;
        } else if (srcBuff.dishPriceMult) {
          eventPriceMult *= srcBuff.dishPriceMult;
        }
      } else if (orderDef.kind === 'drink' && srcBuff.drinkPriceMult) {
        eventPriceMult *= srcBuff.drinkPriceMult;
      }
    }
    const baseRevenue = Math.round(baseUnitPrice * curtainMult * eventPriceMult);

    // 2. 小费加成：探店官/VIP/完美倒饮/黄金火候(含水乡×1.5)/锅气+35%/灵魂点料+45%/门口试吃+20%/满堂红/装潢/分店/萌宠5心/员工
    const guestExtraMult = guest.isCritic
      ? Math.max(0, CRITIC_CONFIG.tipMult - 1)
      : custDef
      ? Math.max(0, custDef.tipMult - 1)
      : 0;
    const rawPerfectExtra = delivery.grade === 'perfect' ? PERFECT_DRINK_MULT - 1 + (boss && boss.perfectBonus ? boss.perfectBonus : 0) : 0;
    const perfectExtraMult = srcBuff && srcBuff.perfectDrinkDoubleTip ? rawPerfectExtra * 2 : rawPerfectExtra;
    const baseGoldenMult = delivery.grade === 'golden'
      ? (GOLDEN_COOK_CONFIG.tipBonusMult + (srcBuff && srcBuff.goldenTipExtra ? srcBuff.goldenTipExtra : 0) + (boss && boss.goldenTipBonus ? boss.goldenTipBonus : 0)) * (dist.goldenMult || 1.0)
      : 0;
    const wokHeiExtraMult = delivery.wokHei ? WOK_FLIP_CONFIG.wokHeiTipBonusMult : 0;
    const seasonedExtraMult = delivery.seasoned ? SOUL_SEASONING_CONFIG.tipBonusMult : 0;
    const labTipExtraMult = orderDef && orderDef.isCustomLab && orderDef.perk === 'tip' ? 0.15 : 0;
    const sampleExtraMult = guest.sampleTipBonus || 0;
    const feverExtraMult = state.feverActive ? FEVER_CONFIG.tipBonusMult : 0;
    const tierTipMult = (tierCfg.tipBonus || 0) + (decorBonus.tipBonus || 0) + (dist.allTipBonus || 0) + getPetFiveHeartTipBonus() + (srcBuff && srcBuff.tipBonus ? srcBuff.tipBonus : 0) + labTipExtraMult;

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
    const rawTipAmount =
      Math.round(
        baseRevenue *
          (guestExtraMult +
            perfectExtraMult +
            baseGoldenMult +
            wokHeiExtraMult +
            seasonedExtraMult +
            sampleExtraMult +
            feverExtraMult +
            tierTipMult +
            staffTipMult)
      ) +
      Math.round(comboBase) +
      cookwareBonus;

    // 趁热续单链整体赏金倍率（×1.5 → ×2.0 → ×2.5）
    const chainMult = Math.max(1.0, guest.chainMult || 1.0);
    const chainBonus = chainMult > 1.0 ? Math.round((baseRevenue + rawTipAmount) * (chainMult - 1.0)) : 0;
    const tipAmount = rawTipAmount + chainBonus;

    const itemEarned = baseRevenue + tipAmount;
    let comboBonus = 0;
    if (isComboComplete) {
      const combinedBase = (guest.comboBaseTotal || guest.comboPartsEarned || 0) + baseRevenue;
      comboBonus = Math.max(4, Math.round(combinedBase * COMBO_ORDER_CONFIG.bonusMult));
    }
    // 同好包场团单彩头（+50%）
    let groupBonus = 0;
    if (
      state.rushEvent &&
      state.rushEvent.type === 'group_order' &&
      guest.isGroupOrder &&
      delivery.orderId === state.rushEvent.targetDishId
    ) {
      state.rushEvent.served = (state.rushEvent.served || 0) + 1;
      if (state.rushEvent.served >= (state.rushEvent.target || 2)) {
        groupBonus = Math.max(30, Math.round(baseRevenue * state.rushEvent.target * RUSH_EVENT_CONFIG.groupOrder.bonusMult));
        addFeverCharge(RUSH_EVENT_CONFIG.groupOrder.feverBonus);
        addKitchenBannerPopup(`同好团单达成! +¥${groupBonus}彩头!`, PALETTE.gold, true, 2.0);
        emitEvent('rush_event_complete', { type: 'group_order', bonus: groupBonus });
        state.rushEvent = null;
      }
    }

    const earned = itemEarned + comboBonus + groupBonus;

    state.coins += earned;
    state.totalCoins += earned;
    state.dayBaseRevenue += baseRevenue;
    state.dayTips += tipAmount + comboBonus + groupBonus;
    state.dayCoins += earned;
    if (state.dayCoins > state.bestScore) state.bestScore = state.dayCoins;
    if (state.dayCoins > (state.bestSingleDayRevenue || 0)) state.bestSingleDayRevenue = state.dayCoins;

    if (delivery.grade === 'perfect') {
      state.dayPerfectDrinks += 1;
      state.perfectDrinksTotal += 1;
    }

    // 清除客制点料标，累加食客 5 心羁绊经验
    if (delivery.seasoned) {
      guest.customTopping = null;
    }
    let bondGain = 6;
    if (custDef && custDef.favorites && custDef.favorites.includes(delivery.orderId)) bondGain += 6;
    if (delivery.grade === 'golden' || delivery.grade === 'perfect') bondGain += 4;
    if (delivery.seasoned) bondGain += SOUL_SEASONING_CONFIG.bondExpBonus;
    if ((guest.chainLevel || 0) > 0) bondGain += CHAIN_ORDER_CONFIG.bondExpBonus;
    addCustomerBondExp(guest.customerId, bondGain);

    if (isComboPartial) {
      // 套餐第 1 项完成：打绿勾并小幅回复耐心，同步 orderId 至剩余未满足项！
      guest.comboPartsEarned = (guest.comboPartsEarned || 0) + itemEarned;
      guest.comboBaseTotal = (guest.comboBaseTotal || 0) + baseRevenue;
      guest.orderId = remainingItems[0];
      guest.patienceMs = Math.min(
        guest.maxPatienceMs,
        guest.patienceMs + guest.maxPatienceMs * COMBO_ORDER_CONFIG.partialPatienceRestore
      );
      updateDailyGoalOnServe(orderDef, delivery.grade);
      emitSfx(delivery.grade === 'golden' || delivery.seasoned ? 'perfect' : 'serve');
      emitSfx('coin');
      addParticles(fxX, fxY - 16, 4, { spriteKey: dishGoldStars > 0 ? 'fx_trophy_gold' : 'fx_star', size: 13, speed: 60, gravity: -20, life: 0.55 });
      const partialTag = delivery.seasoned
        ? `灵魂加料! +¥${earned}`
        : delivery.wokHei
        ? `锅气★! +¥${earned}`
        : delivery.grade === 'golden'
        ? `绝味火候! +¥${earned}`
        : `套餐1/2 ✓ +¥${earned}`;
      const popFs = Math.round((layout.isCard ? 13 : 17) * (layout.isCard ? 1 : layout.scale));
      const popHalfH = Math.ceil(popFs * 0.55) + 2;
      let partialPopY = fxY - 34;
      if (seatRect) {
        const isFourSeats = layout.seats.length >= 4;
        const charSz = layout.isCard
          ? Math.min(seatRect.w - 6, isFourSeats ? 56 : 64)
          : Math.round(clamp(Math.min(seatRect.w * 0.84, seatRect.h * 0.58), 64, 120));
        const charBaseY = Math.round(seatRect.y + seatRect.h - charSz - (layout.isCard ? 0 : 4));
        const comboBubH = layout.isCard ? (isFourSeats ? 43 : 46) : Math.round((isFourSeats ? 64 : 74) * layout.scale);
        const comboBubTop = Math.max(layout.diningY + 6, charBaseY - comboBubH - (layout.isCard ? 2 : 3));
        partialPopY = Math.max(layout.diningY + popHalfH + 4, comboBubTop - popHalfH - (layout.isCard ? 4 : 6));
      }
      addPopup(partialTag, fxX, partialPopY, delivery.grade === 'golden' || delivery.seasoned ? PALETTE.gold : PALETTE.mint, true, { vy: layout.isCard ? -16 : -22 });
      emitEvent('served', {
        seatIndex: delivery.seatIndex,
        orderId: delivery.orderId,
        grade: delivery.grade,
        isGolden: delivery.grade === 'golden',
        wokHei: Boolean(delivery.wokHei),
        seasoned: Boolean(delivery.seasoned),
        chainMult,
        baseRevenue,
        tipAmount,
        comboBonus: 0,
        earned,
        combo: state.combo,
        comboStep: 1,
        comboComplete: false,
        isCritic: Boolean(guest.isCritic),
        isVip: Boolean(custDef && custDef.isVip),
        feverActive: state.feverActive,
        feverJustTriggered,
        feverGain,
        byStaff: delivery.staffId || null,
      });
      checkAndTriggerGrowthTip();
      persistProgress();
      return;
    }

    state.servedCount += 1;
    state.servedTotal += 1;
    state.dayServed += 1;
    updateDailyGoalOnServe(orderDef, delivery.grade);

    guest.status = 'eating';
    guest.eatMs = state.mode === 'card' ? 1800 : 2200;

    // 概率触发老客拍桌「趁热续单链」（×1.5 → ×2.0 → ×2.5，满堂红保底跳级×2.0，不点零惩罚！）
    guest.chainOfferActive = false;
    if ((guest.chainLevel || 0) < CHAIN_ORDER_CONFIG.maxChainLevel) {
      const baseChainChance = guest.isCritic
        ? CHAIN_ORDER_CONFIG.criticChance
        : custDef && custDef.isVip
        ? CHAIN_ORDER_CONFIG.vipChance
        : CHAIN_ORDER_CONFIG.baseChance;
      const qualBoost =
        delivery.grade === 'golden' || delivery.grade === 'perfect' || delivery.seasoned || delivery.wokHei
          ? CHAIN_ORDER_CONFIG.qualityBonusChance
          : 0;
      if (nextRand(state) < clamp(baseChainChance + qualBoost, 0, 0.95)) {
        const nextLv = state.feverActive
          ? Math.max(2, (guest.chainLevel || 0) + 1)
          : (guest.chainLevel || 0) + 1;
        const clampedLv = Math.min(CHAIN_ORDER_CONFIG.maxChainLevel, nextLv);
        guest.chainOfferLevel = clampedLv;
        guest.chainOfferMult = CHAIN_ORDER_CONFIG.multipliers[clampedLv] || 1.5;
        guest.chainOfferActive = true;
        guest.eatMs = CHAIN_ORDER_CONFIG.offerEatMs;
      }
    }

    emitSfx(guest.isCritic || isComboComplete || delivery.grade === 'golden' || delivery.seasoned || delivery.wokHei ? 'perfect' : 'serve', { combo: state.combo });
    emitSfx('coin', { combo: state.combo });
    if (isComboComplete) {
      emitSfx('combo_fanfare', { combo: state.combo });
      triggerScreenShake(state.v4Fx, 3.5, 145);
      pushTelemetryLog(`套餐满贯 +¥${earned} (×${state.combo})`);
    } else if (guest.isCritic) {
      triggerScreenShake(state.v4Fx, 3.0, 140);
      pushTelemetryLog(`探店官好评 +¥${earned}!`);
    } else if (state.combo >= 5 && state.combo % 5 === 0) {
      pushTelemetryLog(`${state.combo}连击爆单 +¥${earned}!`);
    }
    emitEvent('served', {
      seatIndex: delivery.seatIndex,
      orderId: delivery.orderId,
      grade: delivery.grade,
      isGolden: delivery.grade === 'golden',
      wokHei: Boolean(delivery.wokHei),
      seasoned: Boolean(delivery.seasoned),
      chainLevel: guest.chainLevel || 0,
      chainMult,
      chainOfferActive: guest.chainOfferActive,
      baseRevenue,
      tipAmount: tipAmount + comboBonus + groupBonus,
      comboBonus,
      earned,
      combo: state.combo,
      comboComplete: isComboComplete,
      isCritic: Boolean(guest.isCritic),
      isVip: Boolean(custDef && custDef.isVip),
      feverActive: state.feverActive,
      feverJustTriggered,
      feverGain,
      byStaff: delivery.staffId || null,
    });
    if (guest.isCritic) {
      emitEvent('critic_served', { seatIndex: delivery.seatIndex, orderId: delivery.orderId, earned, baseRevenue });
    }
    if (isComboComplete) {
      emitEvent('combo_order_complete', { seatIndex: delivery.seatIndex, comboBonus, earned });
    }

    const hudCoinX = layout.hudRect.x + 22;
    const hudCoinY = layout.hudRect.y + layout.hudRect.h * 0.5;
    // v4.0 物理飞币弧线池（抛物线精准飞入顶栏金币图标并触发闪烁跳动！）
    spawnFlyingCoins(
      state.v4Fx,
      fxX,
      fxY - 12,
      hudCoinX,
      hudCoinY,
      guest.isCritic || isComboComplete ? 6 : custDef && custDef.isVip ? 5 : 4
    );
    addParticles(fxX, fxY - 22, guest.isCritic || isComboComplete || delivery.grade === 'golden' || dishGoldStars > 0 ? 4 : 3, {
      spriteKey:
        dishGoldStars > 0
          ? 'fx_trophy_gold'
          : guest.isCritic
          ? 'fx_critic'
          : isComboComplete || delivery.grade === 'golden' || delivery.seasoned
          ? 'fx_star'
          : state.feverActive
          ? 'fx_fever'
          : 'fx_heart',
      size: 14,
      speed: 58,
      gravity: -35,
      life: 0.72,
    });

    const tag =
      chainMult > 1.0
        ? `续单×${chainMult}! +¥${earned}`
        : delivery.seasoned
        ? delivery.isOdenPot && delivery.seasoningMat === 'sauce'
          ? `麻辣暖锅! +¥${earned}`
          : `灵魂加料! +¥${earned}`
        : delivery.wokHei
        ? `锅气★ +¥${earned}`
        : guest.isCritic
        ? `探店好评! +¥${earned}`
        : isComboComplete
        ? `套餐满贯! +¥${earned}`
        : delivery.grade === 'golden'
        ? `绝味火候! +¥${earned}`
        : state.feverActive
        ? `狂热! +¥${earned}`
        : delivery.grade === 'perfect'
        ? `完美! +¥${earned}`
        : custDef && custDef.isVip
        ? `VIP小费 +¥${earned}`
        : state.combo >= 3
        ? `连击×${state.combo} +¥${earned}`
        : `+¥${earned}`;
    const highlightCol =
      chainMult > 1.0 ||
      delivery.seasoned ||
      delivery.wokHei ||
      guest.isCritic ||
      isComboComplete ||
      delivery.grade === 'golden' ||
      state.feverActive ||
      delivery.grade === 'perfect' ||
      (custDef && custDef.isVip)
        ? PALETTE.gold
        : PALETTE.mint;
    // 若食客触发常驻「续单×1.5?」牌，上餐飘字抬升至续单牌正上方并向上轻飘远离，绝不压字！
    let servePopY = fxY - 34;
    let servePopOpts;
    if (seatRect && guest.chainOfferActive) {
      const isFourSeats = layout.seats.length >= 4;
      const charSz = layout.isCard
        ? Math.min(seatRect.w - 6, isFourSeats ? 56 : 64)
        : Math.round(clamp(Math.min(seatRect.w * 0.84, seatRect.h * 0.58), 64, 120));
      const charBaseY = Math.round(seatRect.y + seatRect.h - charSz - (layout.isCard ? 0 : 4));
      const chH = layout.isCard ? 19 : Math.round(28 * layout.scale);
      const chainTopY = Math.max(layout.diningY + 2, charBaseY - chH - (layout.isCard ? 2 : 5) - 2);
      const popFs = Math.round((layout.isCard ? 13 : 17) * (layout.isCard ? 1 : layout.scale));
      const popHalfH = Math.ceil(popFs * 0.55) + 2;
      servePopY = Math.max(layout.diningY + popHalfH + 4, chainTopY - popHalfH - (layout.isCard ? 4 : 7));
      servePopOpts = { vy: layout.isCard ? -14 : -20, life: 1.15 };
    }
    addPopup(tag, fxX, servePopY, highlightCol, true, servePopOpts);

    checkAndTriggerGrowthTip();
    persistProgress();
  }

  function startCheersStage(stageIndex, prevPerfectCount) {
    const hasBarista = getAssignedStaffList().some((h) => h.id === 'staff_laozhou');
    const srcBuff = getActiveSourcingBuff();
    const dispLv = state.upgrades.dispenser || 0;
    let baseWidth = 0.18 + dispLv * 0.025 + (srcBuff && srcBuff.pourWidenBonus ? srcBuff.pourWidenBonus : 0);
    if (hasBarista) baseWidth *= RUSH_EVENT_CONFIG.cheersParty.baristaWidenMult;
    const halfW = clamp(baseWidth * 0.5, 0.09, 0.2);
    const center = 0.78;
    state.pouring = {
      active: true,
      drinkId: 'drink_beer',
      level: 0.08,
      speed: 0.92 + stageIndex * 0.06,
      perfectMin: clamp(center - halfW, 0.52, 0.76),
      perfectMax: clamp(center + halfW, 0.84, 0.96),
      boosted: false,
      cheersMode: true,
      cheersStage: stageIndex,
      cheersTotal: RUSH_EVENT_CONFIG.cheersParty.totalStages,
      cheersPerfectCount: prevPerfectCount || 0,
    };
    emitSfx('pour');
  }

  function finishPour(grade) {
    const p = state.pouring;
    if (!p.active) return;
    const isCheers = Boolean(p.cheersMode);
    const cheersStage = p.cheersStage || 0;
    const cheersTotal = p.cheersTotal || 3;
    const prevPerf = p.cheersPerfectCount || 0;
    const drinkId = p.drinkId;
    p.active = false;
    p.drinkId = null;
    p.level = 0;
    p.boosted = false;
    p.cheersMode = false;

    const layout = getLayout();
    const px = layout.pourRect.x + layout.pourRect.w * 0.5;
    const py = layout.pourRect.y + layout.pourRect.h * 0.35;

    if (isCheers) {
      const nextPerf = prevPerf + (grade === 'perfect' ? 1 : 0);
      if (grade === 'perfect') {
        emitSfx('perfect');
        addParticles(px, py, 8, { spriteKey: 'fx_star', size: 15, speed: 120, gravity: 60, life: 0.65 });
      } else {
        emitSfx('bell');
      }
      if (state.rushEvent && state.rushEvent.type === 'cheers_party') {
        state.rushEvent.stage = cheersStage + 1;
        state.rushEvent.perfectCount = nextPerf;
      }
      if (cheersStage + 1 < cheersTotal && state.rushEvent && state.rushEvent.type === 'cheers_party') {
        addPopup(`干杯 ${cheersStage + 1}/${cheersTotal} ${grade === 'perfect' ? '完美!' : '好杯!'}`, px, py - 12, PALETTE.gold, true);
        startCheersStage(cheersStage + 1, nextPerf);
        return;
      }
      // 3连段拼酒结算
      const seatsActive = Math.max(1, state.seats.filter((s) => s.guest).length);
      const basePool = Math.round((32 + state.day * 10) * seatsActive);
      const isTriplePerfect = nextPerf >= cheersTotal;
      const mult = isTriplePerfect ? RUSH_EVENT_CONFIG.cheersParty.perfectMult : 1.0 + nextPerf * 0.35;
      const bonus = Math.round(basePool * mult);
      state.coins += bonus;
      state.totalCoins += bonus;
      state.dayTips += bonus;
      state.dayCoins += bonus;
      if (state.dayCoins > state.bestScore) state.bestScore = state.dayCoins;
      if (state.dayCoins > (state.bestSingleDayRevenue || 0)) state.bestSingleDayRevenue = state.dayCoins;
      if (isTriplePerfect) {
        addFeverCharge(RUSH_EVENT_CONFIG.cheersParty.feverBonus);
        triggerScreenShake(state.v4Fx, 4.0, 155);
        emitSfx('combo_fanfare', { combo: state.combo });
        for (let i = 0; i < state.seats.length; i++) {
          const g = state.seats[i].guest;
          if (g && g.status === 'waiting') g.patienceMs = g.maxPatienceMs;
        }
        addKitchenBannerPopup(`三连干杯暴击×2.2! +¥${bonus} +6狂热!`, PALETTE.gold, true, 2.2);
      } else {
        addFeverCharge(Math.max(2, nextPerf * 2));
        addKitchenBannerPopup(`全桌干杯! 完美${nextPerf}/${cheersTotal} +¥${bonus}!`, PALETTE.mint, true, 1.9);
      }
      state.rushEvent = null;
      emitSfx('coin');
      emitEvent('rush_event_complete', { type: 'cheers_party', perfectCount: nextPerf, triplePerfect: isTriplePerfect, bonus });
      persistProgress();
      return;
    }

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
      if (g && g.status === 'waiting' && guestNeedsItem(g, drinkId) && !isSeatOrderItemBeingServed(i, drinkId)) {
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
        addRefillCardPopup('keg', msg, isKegRefilling ? MATERIAL_MAP.keg.progressHi : PALETTE.coral, 0.95);
        emitToast(msg, 'warn');
        return { handled: true, action: 'missing_material', detail: 'keg', refilling: isKegRefilling };
      }
      state.stock.keg -= 1;
    }

    const dispLv = state.upgrades.dispenser || 0;
    const srcBuff = getActiveSourcingBuff();
    const widen = dispLv * 0.025 + (srcBuff && srcBuff.pourWidenBonus ? srcBuff.pourWidenBonus : 0);
    const pourSpeedBoost = 1 + dispLv * 0.08;
    state.pouring = {
      active: true,
      drinkId,
      level: 0.06,
      speed: (1000 / drink.pourMs) * pourSpeedBoost,
      perfectMin: clamp(0.72 - widen * 0.6, 0.52, 0.72),
      perfectMax: clamp(0.9 + widen * 0.4, 0.9, 0.96),
      boosted: false,
      cheersMode: false,
      cheersStage: 0,
      cheersTotal: 3,
      cheersPerfectCount: 0,
    };

    emitSfx('pour');
    emitEvent('pour_start', { drinkId, kegLeft: state.stock.keg });
    if (!profile.autoRefillKeg && state.stock.keg === 0) {
      flashButton('btn_refill_keg', 0.6);
    }
    return { handled: true, action: 'pour_start', detail: drinkId };
  }

  function lockActivePour(forceStop) {
    const p = state.pouring;
    if (!p.active) return { handled: false, action: null };

    if (p.level >= p.perfectMin && p.level <= p.perfectMax) {
      finishPour('perfect');
      return { handled: true, action: 'pour_perfect' };
    }
    if (!forceStop && !p.holdMode && p.level < 0.42 && !p.boosted) {
      p.level = Math.min(p.perfectMin + 0.02, p.level + 0.34);
      p.boosted = true;
      emitSfx('pour');
      return { handled: true, action: 'pour_boost' };
    }
    finishPour('good');
    return { handled: true, action: 'pour_good' };
  }

  function startCookDish(dishId, staffBonusMult, preferredStoveIdx) {
    const dish = getDishDef(dishId);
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
        addRefillCardPopup(missing, msg, isMatRefilling ? mat.progressHi : PALETTE.coral, 0.95);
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
    const srcBuff = getActiveSourcingBuff();
    const buffCookMult = srcBuff && srcBuff.cookSpeedMult ? srcBuff.cookSpeedMult : 1;
    const extraMult = staffBonusMult || 1;
    stove.status = 'cooking';
    stove.dishId = dishId;
    stove.progress = 0;
    stove.elapsedMs = 0;
    stove.readyElapsedMs = 0;
    stove.goldenRemainMs = 0;
    stove.flipReady = false;
    stove.flipWindowMs = 0;
    stove.wokFlipped = false;
    stove.wokFlipMissed = false;
    stove.hasWokHei = false;
    stove.servingsLeft = 0;
    stove.maxServings = dish.multiServings > 1 ? dish.multiServings : 1;
    stove.ladleCooldownMs = 0;
    stove.durationMs = Math.max(550, Math.round(dish.cookMs / (stoveMult * dishLvSpeed * buffCookMult * extraMult)));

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
    const dish = getDishDef(dishId);
    stove.status = 'idle';
    stove.dishId = null;
    stove.progress = 0;
    stove.elapsedMs = 0;
    stove.readyElapsedMs = 0;
    stove.goldenRemainMs = 0;
    stove.flipReady = false;
    stove.flipWindowMs = 0;
    stove.wokFlipped = false;
    stove.wokFlipMissed = false;
    stove.hasWokHei = false;
    stove.servingsLeft = 0;
    stove.maxServings = 1;
    stove.ladleCooldownMs = 0;
    stove.flareActive = false;
    stove.flareTaps = 0;
    stove.flareRemainMs = 0;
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

  function packTakeoutFromStove(stove) {
    const ev = state.rushEvent;
    if (!ev || ev.type !== 'takeout_rush') return null;
    if (!stove || stove.status !== 'ready' || stove.dishId !== ev.targetDishId) return null;
    if ((stove.ladleCooldownMs || 0) > 0) return null;
    consumeStoveServing(stove);
    ev.packed = (ev.packed || 0) + 1;
    const layout = getLayout();
    const qRect = layout.queueRect;
    const tx = qRect ? qRect.x + qRect.w * 0.5 : viewportW * 0.5;
    const ty = qRect ? qRect.y + qRect.h * 0.5 : viewportH * 0.22;
    addParticles(tx, ty, 6, { spriteKey: 'fx_takeout', size: 16, speed: 80, gravity: -15, life: 0.6 });
    if (ev.packed >= ev.needed) {
      const reward = ev.reward || 150;
      state.coins += reward;
      state.totalCoins += reward;
      state.dayTips += reward;
      state.dayCoins += reward;
      if (state.dayCoins > state.bestScore) state.bestScore = state.dayCoins;
      if (state.dayCoins > (state.bestSingleDayRevenue || 0)) state.bestSingleDayRevenue = state.dayCoins;
      addFeverCharge(RUSH_EVENT_CONFIG.takeoutRush.feverBonus);
      emitSfx('perfect');
      emitSfx('coin');
      addKitchenBannerPopup(`外卖闪送完成! +¥${reward}红包!`, PALETTE.gold, true, 2.2);
      emitEvent('rush_event_complete', { type: 'takeout_rush', reward, dishId: ev.targetDishId });
      state.rushEvent = null;
      persistProgress();
      return { handled: true, action: 'takeout_complete', detail: { reward, packed: ev.packed } };
    }
    emitSfx('bell');
    addKitchenBannerPopup(`外卖装袋 ${ev.packed}/${ev.needed}! 再来1份!`, PALETTE.amber, false, 1.4);
    emitEvent('takeout_packed', { packed: ev.packed, needed: ev.needed, dishId: ev.targetDishId });
    return { handled: true, action: 'takeout_packed', detail: { packed: ev.packed, needed: ev.needed } };
  }

  function handleDoorwayTap() {
    // 1. 优先响应「外卖闪送急单」装袋
    if (state.rushEvent && state.rushEvent.type === 'takeout_rush') {
      const readyStove = state.stoves.find(
        (st) => st.status === 'ready' && st.dishId === state.rushEvent.targetDishId && (st.ladleCooldownMs || 0) <= 0
      );
      if (readyStove) {
        return packTakeoutFromStove(readyStove);
      }
      const d = getDishDef(state.rushEvent.targetDishId);
      addKitchenBannerPopup(`骑手等${d ? d.shortName : '急单'} (${state.rushEvent.packed}/${state.rushEvent.needed})`, PALETTE.amber, false, 1.2);
      return { handled: true, action: 'takeout_waiting_dish', detail: state.rushEvent.targetDishId };
    }

    const layout = getLayout();
    const qRect = layout.queueRect;
    const fxX = qRect ? qRect.x + qRect.w * 0.5 : viewportW * 0.5;
    const fxY = qRect ? qRect.y + qRect.h * 0.5 : viewportH * 0.2;

    // 2. 门口「递试吃」：排队客等 >= 6s 且冷却就绪，安抚全队并给首位入座 +20% 小费
    const hasWaitingQueue =
      state.queue.length > 0 &&
      state.queue.some((q) => (q.queueWaitMs || 0) >= DOORWAY_ACTION_CONFIG.sampleMinWaitMs);
    if (hasWaitingQueue && (state.sampleCooldownMs || 0) <= 0) {
      for (let i = 0; i < state.queue.length; i++) {
        state.queue[i].queueWaitMs = 0;
      }
      state.queue[0].sampleTipBonus = DOORWAY_ACTION_CONFIG.sampleTipBonus;
      state.sampleCooldownMs = DOORWAY_ACTION_CONFIG.sampleCooldownMs;
      emitSfx('perfect');
      addParticles(fxX, fxY, 6, { spriteKey: 'fx_heart', size: 15, speed: 75, gravity: -20, life: 0.65 });
      addKitchenBannerPopup('门口递试吃! 全队安抚 首位+20%小费!', PALETTE.mint, true, 1.8);
      emitEvent('doorway_sample', { queueLength: state.queue.length, tipBonus: DOORWAY_ACTION_CONFIG.sampleTipBonus });
      return { handled: true, action: 'doorway_sample', detail: { queueLength: state.queue.length } };
    }

    // 3. 门口「敲钟吆喝」：空席 >= 2 且无人排队且冷却就绪，立刻拉进 2~3 位夜宵团！
    const emptySeats = state.seats.filter((s) => !s.guest && !s.dirtyBowl).length;
    if (emptySeats >= DOORWAY_ACTION_CONFIG.bellMinEmptySeats && state.queue.length === 0 && (state.bellCooldownMs || 0) <= 0) {
      const pullCount = Math.min(
        emptySeats + 1,
        DOORWAY_ACTION_CONFIG.bellMinGuests + (nextRand(state) < 0.5 ? 1 : 0)
      );
      let spawned = 0;
      for (let i = 0; i < pullCount; i++) {
        if (spawnGuest()) spawned += 1;
      }
      state.bellCooldownMs = DOORWAY_ACTION_CONFIG.bellCooldownMs;
      emitSfx('bell');
      addParticles(fxX, fxY, 6, { spriteKey: 'fx_handbell', size: 16, speed: 85, gravity: -15, life: 0.7 });
      addKitchenBannerPopup(`敲钟吆喝! 拉进${spawned}位夜宵团!`, PALETTE.gold, true, 1.8);
      emitEvent('doorway_bell', { spawned });
      return { handled: true, action: 'doorway_bell', detail: { spawned } };
    }

    return { handled: false, action: null };
  }

  function triggerRushEvent(forcedType) {
    if (state.rushEvent) return null;
    const types = RUSH_EVENT_CONFIG.types;
    const evType = forcedType && types.includes(forcedType)
      ? forcedType
      : types[Math.floor(nextRand(state) * types.length)];
    state.rushEventTriggeredToday = true;

    if (evType === 'cheers_party') {
      state.rushEvent = {
        type: 'cheers_party',
        name: RUSH_EVENT_CONFIG.cheersParty.name,
        remainMs: RUSH_EVENT_CONFIG.cheersParty.durationMs,
        durationMs: RUSH_EVENT_CONFIG.cheersParty.durationMs,
        stage: 0,
        totalStages: RUSH_EVENT_CONFIG.cheersParty.totalStages,
        perfectCount: 0,
      };
      startCheersStage(0, 0);
      addKitchenBannerPopup('全桌拼酒局! 3连金线倒酒×2.2暴击!', PALETTE.gold, true, 2.2);
      emitEvent('rush_event_start', { type: 'cheers_party' });
      return state.rushEvent;
    }

    if (evType === 'takeout_rush') {
      const activeDishes = getActiveDishes();
      const targetDish = activeDishes[Math.floor(nextRand(state) * activeDishes.length)] || DISH_MAP.dish_skewer;
      const rawReward = Math.round(100 + state.day * 14 + targetDish.price * 1.4);
      const reward = clamp(rawReward, RUSH_EVENT_CONFIG.takeoutRush.minReward, RUSH_EVENT_CONFIG.takeoutRush.maxReward);
      state.rushEvent = {
        type: 'takeout_rush',
        name: RUSH_EVENT_CONFIG.takeoutRush.name,
        remainMs: RUSH_EVENT_CONFIG.takeoutRush.durationMs,
        durationMs: RUSH_EVENT_CONFIG.takeoutRush.durationMs,
        targetDishId: targetDish.id,
        needed: RUSH_EVENT_CONFIG.takeoutRush.neededCount,
        packed: 0,
        reward,
      };
      emitSfx('bell');
      addKitchenBannerPopup(`外卖闪送急单! 打包2份${targetDish.shortName}领+¥${reward}!`, PALETTE.amber, true, 2.3);
      emitEvent('rush_event_start', { type: 'takeout_rush', targetDishId: targetDish.id, reward });
      return state.rushEvent;
    }

    if (evType === 'blue_flame') {
      const targetStove = state.stoves.find((s) => s.status === 'cooking') || state.stoves[0];
      if (!targetStove) return null;
      targetStove.flareActive = true;
      targetStove.flareTaps = 0;
      targetStove.flareRemainMs = RUSH_EVENT_CONFIG.blueFlame.flareDurationMs;
      state.rushEvent = {
        type: 'blue_flame',
        name: RUSH_EVENT_CONFIG.blueFlame.name,
        remainMs: RUSH_EVENT_CONFIG.blueFlame.flareDurationMs,
        durationMs: RUSH_EVENT_CONFIG.blueFlame.flareDurationMs,
        stoveIndex: targetStove.index,
      };
      emitSfx('sizzle');
      addKitchenBannerPopup('烤炉窜火! 快点灶台3下压成10s蓝焰金灶!', PALETTE.coral, true, 2.2);
      emitEvent('rush_event_start', { type: 'blue_flame', stoveIndex: targetStove.index });
      return state.rushEvent;
    }

    // group_order — 同好包场团单
    const activeDishes = getActiveDishes();
    const targetDish =
      (state.signatureDishId && activeDishes.find((d) => d.id === state.signatureDishId)) ||
      activeDishes[Math.floor(nextRand(state) * activeDishes.length)] ||
      DISH_MAP.dish_skewer;
    let alignedCount = 0;
    for (let i = 0; i < state.seats.length && alignedCount < 3; i++) {
      const slot = state.seats[i];
      if (slot.guest && slot.guest.status === 'waiting') {
        slot.guest.orderId = targetDish.id;
        slot.guest.orders = [{ itemId: targetDish.id, satisfied: false }];
        slot.guest.isComboOrder = false;
        slot.guest.isGroupOrder = true;
        slot.guest.patienceMs = slot.guest.maxPatienceMs;
        alignedCount += 1;
      } else if (!slot.guest && !slot.dirtyBowl) {
        if (spawnGuest(null, targetDish.id, i, { isGroupOrder: true })) {
          alignedCount += 1;
        }
      }
    }
    const targetCount = Math.max(2, alignedCount);
    state.rushEvent = {
      type: 'group_order',
      name: RUSH_EVENT_CONFIG.groupOrder.name,
      remainMs: RUSH_EVENT_CONFIG.groupOrder.durationMs,
      durationMs: RUSH_EVENT_CONFIG.groupOrder.durationMs,
      targetDishId: targetDish.id,
      target: targetCount,
      served: 0,
    };
    emitSfx('bell');
    addKitchenBannerPopup(`同好包场团单! 齐点${targetDish.shortName} 连上+50%彩头!`, PALETTE.cyan, true, 2.2);
    emitEvent('rush_event_start', { type: 'group_order', targetDishId: targetDish.id, target: targetCount });
    return state.rushEvent;
  }

  function handleStoveTap(stoveIndex) {
    const stove = state.stoves[stoveIndex];
    if (!stove) return { handled: false, action: null };

    if (state.trashMode) {
      return discardStoveDish(stoveIndex);
    }

    const layout = getLayout();
    const stRect = layout.stoves[stoveIndex];
    const sx = stRect ? stRect.x + stRect.w * 0.5 : viewportW * 0.5;
    const sy = stRect ? stRect.y + stRect.h * 0.4 : viewportH * 0.55;

    // 1. 优先响应「烤炉窜火转蓝焰」快点 3 下压火！
    if (stove.flareActive) {
      stove.flareTaps = (stove.flareTaps || 0) + 1;
      emitSfx('sizzle');
      addParticles(sx, sy, 6, { color: PALETTE.cyan, size: 5, speed: 95, gravity: -40, life: 0.45 });
      if (stove.flareTaps >= RUSH_EVENT_CONFIG.blueFlame.requiredTaps) {
        stove.flareActive = false;
        stove.flareTaps = 0;
        stove.flareRemainMs = 0;
        stove.blueFlameMs = RUSH_EVENT_CONFIG.blueFlame.blueFlameDurationMs;
        if (state.rushEvent && state.rushEvent.type === 'blue_flame') {
          state.rushEvent = null;
        }
        addFeverCharge(RUSH_EVENT_CONFIG.blueFlame.feverBonus);
        emitSfx('perfect');
        addKitchenBannerPopup('压火成功! 10s蓝焰金灶 2倍速+必出黄金火候!', PALETTE.cyan, true, 2.2);
        emitEvent('rush_event_complete', { type: 'blue_flame', stoveIndex });
        return { handled: true, action: 'blue_flame_activated', detail: { stoveIndex } };
      }
      addPopup(`压火 ${stove.flareTaps}/${RUSH_EVENT_CONFIG.blueFlame.requiredTaps}!`, sx, sy - 16, PALETTE.cyan, false);
      return { handled: true, action: 'flare_tap', detail: { stoveIndex, taps: stove.flareTaps } };
    }

    // 2. 猛火颠勺（仅在 settings.manualWokFlip 开启且窗口高亮时生效！）
    if (stove.status === 'cooking' && stove.flipReady && state.manualWokFlip) {
      stove.wokFlipped = true;
      stove.flipReady = false;
      stove.flipWindowMs = 0;
      stove.hasWokHei = true;
      if (state.feverActive) {
        stove.elapsedMs = stove.durationMs;
      } else {
        stove.elapsedMs = Math.min(stove.durationMs, stove.elapsedMs + stove.durationMs * WOK_FLIP_CONFIG.progressJump);
      }
      stove.progress = clamp(stove.elapsedMs / Math.max(1, stove.durationMs), 0, 1);

      const isMultiFlip =
        state.timeSec - (state.lastWokFlipSec || -10) <= WOK_FLIP_CONFIG.chainWindowSec &&
        state.lastWokFlipStove !== stoveIndex;
      state.lastWokFlipSec = state.timeSec;
      state.lastWokFlipStove = stoveIndex;

      emitSfx('wok_flip', { combo: state.combo });
      emitSfx('perfect', { combo: state.combo });
      triggerScreenShake(state.v4Fx, isMultiFlip ? 4.0 : 2.8, 140);
      // Day 9 BOSS 暴雨停电夜：猛火颠勺回耐全桌 +18%！
      if (state.activeBoss && (state.activeBoss.wokHeiPatienceRestore || 0) > 0) {
        const restorePct = state.activeBoss.wokHeiPatienceRestore;
        for (let si = 0; si < state.seats.length; si++) {
          const wg = state.seats[si] && state.seats[si].guest;
          if (wg && wg.status === 'waiting') {
            wg.patienceMs = Math.min(wg.maxPatienceMs, wg.patienceMs + wg.maxPatienceMs * restorePct);
          }
        }
      }
      addParticles(sx, sy, 8, { color: PALETTE.emberGold, size: 5, speed: 100, gravity: -55, life: 0.55 });
      if (isMultiFlip) {
        addFeverCharge(WOK_FLIP_CONFIG.chainFeverBonus);
        addKitchenBannerPopup('多灶连颠! 锅气★ +3狂热!', PALETTE.gold, true, 1.5);
      } else {
        addPopup(state.feverActive ? '狂热秒熟·锅气★!' : '锅气★ +28%', sx, sy - 18, PALETTE.gold, true);
      }
      emitEvent('wok_flip', { stoveIndex, dishId: stove.dishId, multiFlip: isMultiFlip, instantReady: state.feverActive });
      return { handled: true, action: 'wok_flip', detail: { stoveIndex, dishId: stove.dishId, multiFlip: isMultiFlip } };
    }

    if (stove.status === 'ready') {
      if ((stove.ladleCooldownMs || 0) > 0) {
        return { handled: true, action: 'ladle_cooldown', detail: stoveIndex };
      }
      let bestSeatIdx = -1;
      let lowestPatience = Infinity;
      for (let i = 0; i < state.seats.length; i++) {
        const g = state.seats[i].guest;
        if (g && g.status === 'waiting' && guestNeedsItem(g, stove.dishId) && !isSeatOrderItemBeingServed(i, stove.dishId)) {
          if (g.patienceMs < lowestPatience) {
            lowestPatience = g.patienceMs;
            bestSeatIdx = i;
          }
        }
      }
      if (bestSeatIdx >= 0) {
        const consumed = consumeStoveServing(stove);
        dispatchChefServe(bestSeatIdx, consumed.dishId, consumed.grade, {
          wokHei: consumed.hadWokHei,
          isOdenPot: consumed.isOdenPot,
        });
        return {
          handled: true,
          action: 'serve_dispatched',
          detail: {
            seatIndex: bestSeatIdx,
            dishId: consumed.dishId,
            grade: consumed.grade,
            wokHei: consumed.hadWokHei,
            servingsRemaining: consumed.servingsRemaining,
          },
        };
      }
      // 无堂食匹配客时，若正好有「外卖闪送急单」需要此菜，直接装袋！
      if (state.rushEvent && state.rushEvent.type === 'takeout_rush' && state.rushEvent.targetDishId === stove.dishId) {
        return packTakeoutFromStove(stove);
      }

      emitSfx('warn');
      state.trashHintSec = 2.6;
      flashButton('btn_trash', 1.4);
      addKitchenBannerPopup('无人要此菜，点垃圾桶可丢弃', PALETTE.amber, false, 1.6);
      return { handled: true, action: 'no_matching_guest', detail: { stoveIndex, dishId: stove.dishId, suggestTrash: true } };
    }

    if (stove.status === 'cooking') {
      if (stRect) {
        addParticles(sx, sy, 4, {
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

    // 老客拍桌「趁热续单链」：进食中闪金色续单气泡时，轻点座位接下第 2/3 轮高赏单！
    if (seat.guest && seat.guest.status === 'eating' && seat.guest.chainOfferActive) {
      return acceptChainOrder(seatIndex);
    }

    if (!seat.guest || seat.guest.status !== 'waiting') {
      return { handled: false, action: null };
    }

    const pending = getGuestPendingItems(seat.guest);
    if (pending.length === 0) return { handled: false, action: null };

    // 优先端上匹配该顾客任意未满足项的现成熟菜（有黄金火候优先选，兼容暖锅三连捞！）
    for (let pIdx = 0; pIdx < pending.length; pIdx++) {
      const pId = pending[pIdx];
      if (!getDishDef(pId) || isSeatOrderItemBeingServed(seatIndex, pId)) continue;
      let bestReadyStove = null;
      for (let sIdx = 0; sIdx < state.stoves.length; sIdx++) {
        const st = state.stoves[sIdx];
        if (st.status === 'ready' && st.dishId === pId && (st.ladleCooldownMs || 0) <= 0) {
          if (!bestReadyStove || (st.goldenRemainMs || 0) > (bestReadyStove.goldenRemainMs || 0)) {
            bestReadyStove = st;
          }
        }
      }
      if (bestReadyStove) {
        const consumed = consumeStoveServing(bestReadyStove);
        dispatchChefServe(seatIndex, consumed.dishId, consumed.grade, {
          wokHei: consumed.hadWokHei,
          isOdenPot: consumed.isOdenPot,
        });
        return {
          handled: true,
          action: 'serve_dispatched',
          detail: {
            seatIndex,
            dishId: consumed.dishId,
            grade: consumed.grade,
            wokHei: consumed.hadWokHei,
            servingsRemaining: consumed.servingsRemaining,
          },
        };
      }
    }

    // 其次端上匹配该顾客任意未满足项的现成饮品
    for (let pIdx = 0; pIdx < pending.length; pIdx++) {
      const pId = pending[pIdx];
      if (!DRINK_MAP[pId] || isSeatOrderItemBeingServed(seatIndex, pId)) continue;
      if (state.readyDrink && state.readyDrink.drinkId === pId) {
        const rd = state.readyDrink;
        state.readyDrink = null;
        dispatchChefServe(seatIndex, rd.drinkId, rd.grade);
        return { handled: true, action: 'serve_dispatched', detail: { seatIndex, drinkId: pId } };
      }
    }

    // 轻提示引导首位待制作项
    const firstPending = pending[0];
    const orderDef = getOrderItemDef(firstPending);
    if (orderDef && orderDef.kind === 'dish') {
      const cookingStove = state.stoves.find((s) => s.status === 'cooking' && s.dishId === firstPending);
      if (cookingStove) {
        if (seatRect) addPopup('烹制中...', seatRect.cx, seatRect.y + 16, PALETTE.emberGold, false);
        return { handled: true, action: 'waiting_cook' };
      }
      flashButton(`btn_${firstPending}`, 0.55);
      if (seatRect) addPopup(`先点${orderDef.shortName}备餐`, seatRect.cx, seatRect.y + 16, PALETTE.amber, false);
      return { handled: true, action: 'nudge_dish', detail: firstPending };
    }
    if (orderDef && orderDef.kind === 'drink') {
      flashButton(`btn_${firstPending}`, 0.55);
      if (seatRect) addPopup(`点下方${orderDef.shortName}`, seatRect.cx, seatRect.y + 16, PALETTE.cyan, false);
      return { handled: true, action: 'nudge_drink', detail: firstPending };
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
    addRefillCardPopup(materialId, doneLabel, mat.progressHi || mat.accent, 1.05);
    emitEvent('refill', { materialId, qty: cap, cap, boosted: Boolean(boosted), byStaff: staffId || null });
  }

  function handleRefillTap(materialId, optsArg) {
    const mat = MATERIAL_MAP[materialId];
    const task = state.refills && state.refills[materialId];
    if (!mat || !task) return { handled: false, action: null };
    const byStaff = Boolean(optsArg && optsArg.byStaff);
    const customBoostMs = optsArg && optsArg.boostMs;

    // 灵魂点料 · 客制加码：玩家点击料盒且有匹配的客制熟菜与库存(或狂热0消耗)时，撒料爆香一步直出！
    if (!byStaff && !task.refilling) {
      const seasonMatch = findSoulSeasoningMatch(materialId);
      if (seasonMatch) {
        let feverExtended = 0;
        if (state.feverActive) {
          const maxExt = SOUL_SEASONING_CONFIG.feverMaxExtendMs;
          const usedExt = state.feverExtendedMs || 0;
          if (usedExt < maxExt) {
            feverExtended = Math.min(SOUL_SEASONING_CONFIG.feverExtendMs, maxExt - usedExt);
            state.feverRemainMs += feverExtended;
            state.feverExtendedMs = usedExt + feverExtended;
          }
        } else {
          state.stock[materialId] = Math.max(0, (state.stock[materialId] || 0) - 1);
          if (state.stock[materialId] === 0) {
            flashButton(`btn_refill_${materialId}`, 0.75);
          }
        }
        const consumed = consumeStoveServing(seasonMatch.stove);
        dispatchChefServe(seasonMatch.seatIndex, consumed.dishId, consumed.grade, {
          wokHei: consumed.hadWokHei,
          seasoned: true,
          seasoningMat: materialId,
          isOdenPot: consumed.isOdenPot,
        });
        const layout = getLayout();
        const rBtn = layout.refillBtns.find((b) => b.targetId === materialId);
        const sRect = layout.seats[seasonMatch.seatIndex];
        if (rBtn && sRect) {
          addParticles(rBtn.x + rBtn.w * 0.5, rBtn.y + rBtn.h * 0.3, 8, {
            color: mat.particleColor,
            size: 6,
            speed: 40,
            gravity: 0,
            life: 0.45,
            targetX: sRect.cx,
            targetY: sRect.cy - 10,
            arcLift: 64,
          });
        }
        const tCfg = SOUL_SEASONING_CONFIG.toppings[materialId];
        emitSfx('perfect');
        addKitchenBannerPopup(
          feverExtended > 0 ? `${tCfg ? tCfg.popup : '灵魂加料!'} 0耗+0.4s狂热!` : `${tCfg ? tCfg.popup : '灵魂加料!'} +45%小费!`,
          PALETTE.gold,
          true,
          1.4
        );
        emitEvent('soul_seasoning', {
          materialId,
          seatIndex: seasonMatch.seatIndex,
          dishId: consumed.dishId,
          feverFree: state.feverActive,
          feverExtended,
        });
        return {
          handled: true,
          action: 'soul_seasoning',
          detail: {
            materialId,
            seatIndex: seasonMatch.seatIndex,
            dishId: consumed.dishId,
            feverExtended,
          },
        };
      }
    }

    const cur = state.stock[materialId] || 0;
    const cap = state.stockCap[materialId] || mat.baseCap;

    if (!task.refilling && cur >= cap) {
      if (!byStaff) addRefillCardPopup(materialId, `${mat.shortName}已满`, PALETTE.textMuted, 0.85);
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
      if (!byStaff) addRefillCardPopup(materialId, '快手加速!', mat.progressHi || PALETTE.gold, 0.85);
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
    persistProgress({ critical: true, reason: 'shop_expanded' });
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
    persistProgress({ critical: true, reason: 'upgrade_bought' });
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
    persistProgress({ critical: true, reason: 'ad_bought' });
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
    persistProgress({ critical: true, reason: 'staff_hired' });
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
      persistProgress({ critical: true, reason: 'staff_toggled' });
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
      sanitizeStationedStaff();
      syncStaffActors();
      emitSfx('bell');
      const repDef = replacedEntry ? STAFF_MAP[replacedEntry.id] : null;
      const swapMsg = repDef
        ? `${def ? def.name : ''}已替换${repDef.name}上岗!`
        : `${def ? def.name : ''} 立即上岗!`;
      addPopup(swapMsg, viewportW * 0.5, viewportH * 0.38, PALETTE.amber, false, { pill: true });
      persistProgress({ critical: true, reason: 'staff_swapped' });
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
    sanitizeStationedStaff();
    syncStaffActors();
    emitSfx('bell');
    addPopup(`${def ? def.name : ''} 立即上岗!`, viewportW * 0.5, viewportH * 0.38, PALETTE.mint, false, { pill: true });
    persistProgress({ critical: true, reason: 'staff_toggled' });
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
    persistProgress({ critical: true, reason: 'staff_trained' });
    emitEvent('staff_trained', { staffId, level: entry.level, stats: getStaffStats(staffId, entry.level), coins: state.coins });
    return { handled: true, action: 'staff_trained', detail: { staffId, level: entry.level } };
  }

  function handleUnlockDish(dishId) {
    const dish = getDishDef(dishId);
    if (!dish) return { handled: false, action: null };
    if (state.unlockedDishes.includes(dishId)) {
      return { handled: true, action: 'dish_already_unlocked', detail: dishId };
    }
    if (dish.isHiddenPrivate) {
      emitSfx('warn');
      addPopup(dish.unlockHint || '满5心羁绊自动解锁', viewportW * 0.5, viewportH * 0.42, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'dish_hidden_locked', detail: dishId };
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
    persistProgress({ critical: true, reason: 'dish_unlocked' });
    emitEvent('dish_unlocked', { dishId, autoListed, activeMenuDishes: [...state.activeMenuDishes], coins: state.coins });
    return { handled: true, action: 'dish_unlocked', detail: { dishId, autoListed } };
  }

  function handleToggleMenuDish(dishId) {
    const dish = getDishDef(dishId);
    if (!dish || (!state.unlockedDishes.includes(dishId) && !dish.isCustomLab)) {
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
      persistProgress({ critical: true, reason: 'menu_updated' });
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
    persistProgress({ critical: true, reason: 'menu_updated' });
    emitEvent('menu_updated', { dishId, active: true, activeMenuDishes: [...state.activeMenuDishes] });
    return { handled: true, action: 'dish_listed', detail: { dishId, active: true } };
  }

  function handleSetSignatureDish(dishId) {
    const dish = getDishDef(dishId);
    if (!dish || !state.activeMenuDishes.includes(dishId)) {
      emitSfx('warn');
      addPopup('仅限已上架菜品设为招牌', viewportW * 0.5, viewportH * 0.38, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'signature_not_listed', detail: dishId };
    }
    const maxSlots = getMaxSignatureSlots(state);
    const sigs = Array.isArray(state.signatureDishes) ? [...state.signatureDishes] : state.signatureDishId ? [state.signatureDishId] : [];
    const existingIdx = sigs.indexOf(dishId);
    if (existingIdx >= 0) {
      sigs.splice(existingIdx, 1);
      state.signatureDishes = sigs;
      state.signatureDishId = sigs[0] || null;
      emitSfx('clean');
      addPopup(`${dish.shortName} 已取消今日招牌`, viewportW * 0.5, viewportH * 0.38, PALETTE.textMuted, false, { pill: true });
      persistProgress({ critical: true, reason: 'signature_dish' });
      emitEvent('signature_dish_changed', { dishId: state.signatureDishId, signatureDishes: [...sigs] });
      return { handled: true, action: 'signature_cleared', detail: { dishId: null, signatureDishes: [...sigs] } };
    }
    if (sigs.length >= maxSlots) {
      sigs.shift();
    }
    sigs.push(dishId);
    state.signatureDishes = sigs;
    state.signatureDishId = sigs[0] || null;
    emitSfx('perfect');
    const slotNote = maxSlots >= 2 ? `(${sigs.length}/${maxSlots})` : '';
    addPopup(`${dish.name} 设为今日招牌${slotNote}! 售价+20%`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true });
    persistProgress({ critical: true, reason: 'signature_dish' });
    emitEvent('signature_dish_changed', { dishId, signatureDishes: [...sigs] });
    return { handled: true, action: 'signature_set', detail: { dishId, signatureDishes: [...sigs] } };
  }

  function handleUpgradeDish(dishId) {
    const dish = getDishDef(dishId);
    if (!dish || (!state.unlockedDishes.includes(dishId) && !dish.isCustomLab)) return { handled: false, action: null };
    const lv = state.dishLevels[dishId] || 1;
    if (lv >= MAX_DISH_LEVEL) {
      return handleUpgradeGoldStar(dishId);
    }
    const cost = dish.upgradeCosts[lv - 1];
    if (state.coins < cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: dishId };
    }

    state.coins -= cost;
    state.dishLevels[dishId] = lv + 1;
    const newPrice = getDishEffectivePrice(dish, lv + 1, (state.goldStars && state.goldStars[dishId]) || 0, state.customDishes);
    emitSfx('perfect');
    addPopup(`${dish.shortName} Lv.${lv + 1} ¥${newPrice}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true);
    persistProgress({ critical: true, reason: 'dish_upgraded' });
    emitEvent('dish_upgraded', { dishId, level: lv + 1, price: newPrice, coins: state.coins });
    return { handled: true, action: 'dish_upgraded', detail: { dishId, level: lv + 1, price: newPrice } };
  }

  // ==================== v4.0 终极版：5 款饮品解锁/升级/装备 + 深夜料理研发台 + 自定义名称 ====================

  function handleUnlockDrink(drinkId) {
    const drink = DRINK_MAP[drinkId];
    if (!drink) return { handled: false, action: null };
    if (state.unlockedDrinks.includes(drinkId)) {
      return { handled: true, action: 'drink_already_unlocked', detail: drinkId };
    }
    if (state.coins < (drink.unlockCost || 0)) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: drinkId };
    }
    state.coins -= drink.unlockCost || 0;
    state.unlockedDrinks.push(drinkId);
    state.drinkLevels[drinkId] = state.drinkLevels[drinkId] || 1;
    // 自动装备到第 3 吧台槽位（方便立刻上桌体验！）
    if (!state.equippedDrinks.includes(drinkId)) {
      state.equippedDrinks[EQUIPPED_DRINK_SLOTS - 1] = drinkId;
    }
    lastLayout = null;
    clearLayoutCache();
    emitSfx('perfect');
    pushTelemetryLog(`解锁特调饮品 ${drink.name}!`);
    addPopup(`解锁并装备 ${drink.name}!`, viewportW * 0.5, viewportH * 0.34, drink.accent || PALETTE.gold, true, { pill: true, channel: 'kitchen_banner' });
    persistProgress({ critical: true, reason: 'drink_unlocked' });
    emitEvent('drink_unlocked', { drinkId, equippedDrinks: [...state.equippedDrinks], coins: state.coins });
    return { handled: true, action: 'drink_unlocked', detail: { drinkId, equippedDrinks: [...state.equippedDrinks] } };
  }

  function handleUpgradeDrink(drinkId) {
    const drink = DRINK_MAP[drinkId];
    if (!drink || !state.unlockedDrinks.includes(drinkId)) return { handled: false, action: null };
    const lv = (state.drinkLevels && state.drinkLevels[drinkId]) || 1;
    if (lv >= MAX_DRINK_LEVEL) {
      emitSfx('warn');
      return { handled: true, action: 'drink_maxed', detail: drinkId };
    }
    const cost = drink.upgradeCosts[lv - 1];
    if (state.coins < cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: drinkId };
    }
    state.coins -= cost;
    state.drinkLevels[drinkId] = lv + 1;
    const newPrice = getDrinkEffectivePrice(drink, lv + 1);
    emitSfx('perfect');
    addPopup(`${drink.name} Lv.${lv + 1} ¥${newPrice}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true, channel: 'kitchen_banner' });
    persistProgress({ critical: true, reason: 'drink_upgraded' });
    emitEvent('drink_upgraded', { drinkId, level: lv + 1, price: newPrice, coins: state.coins });
    return { handled: true, action: 'drink_upgraded', detail: { drinkId, level: lv + 1, price: newPrice } };
  }

  function handleEquipDrink(drinkId, slotIndex) {
    const drink = DRINK_MAP[drinkId];
    if (!drink || !state.unlockedDrinks.includes(drinkId)) return { handled: false, action: null };
    const existingIdx = state.equippedDrinks.indexOf(drinkId);
    if (existingIdx >= 0) {
      if (typeof slotIndex === 'number' && slotIndex >= 0 && slotIndex < EQUIPPED_DRINK_SLOTS && slotIndex !== existingIdx) {
        const tmp = state.equippedDrinks[slotIndex];
        state.equippedDrinks[slotIndex] = drinkId;
        state.equippedDrinks[existingIdx] = tmp;
      } else {
        return { handled: true, action: 'drink_already_equipped', detail: { drinkId, slotIndex: existingIdx } };
      }
    } else {
      const targetSlot =
        typeof slotIndex === 'number' && slotIndex >= 0 && slotIndex < EQUIPPED_DRINK_SLOTS
          ? slotIndex
          : EQUIPPED_DRINK_SLOTS - 1;
      state.equippedDrinks[targetSlot] = drinkId;
    }
    lastLayout = null;
    clearLayoutCache();
    emitSfx('bell');
    addPopup(`吧台已装备 ${drink.name}!`, viewportW * 0.5, viewportH * 0.36, drink.accent || PALETTE.mint, false, { pill: true, channel: 'kitchen_banner' });
    persistProgress({ critical: true, reason: 'drink_equipped' });
    emitEvent('drink_equipped', { drinkId, equippedDrinks: [...state.equippedDrinks] });
    return { handled: true, action: 'drink_equipped', detail: { drinkId, equippedDrinks: [...state.equippedDrinks] } };
  }

  function craftCustomDish(baseId, sauceId, toppingId, customName) {
    const bId = LAB_BASE_MAP[baseId] ? baseId : state.labSelection.baseId;
    const sId = LAB_SAUCE_MAP[sauceId] ? sauceId : state.labSelection.sauceId;
    const tId = LAB_TOPPING_MAP[toppingId] ? toppingId : state.labSelection.toppingId;
    if ((state.customDishes || []).length >= MAX_CUSTOM_DISHES) {
      emitSfx('warn');
      addPopup(`最多保留${MAX_CUSTOM_DISHES}道自研菜 · 先移除1道`, viewportW * 0.5, viewportH * 0.4, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'lab_slots_full', detail: MAX_CUSTOM_DISHES };
    }
    if (state.coins < LAB_CRAFT_COST) {
      emitSfx('warn');
      addPopup(`研发需¥${LAB_CRAFT_COST} · 金币不足`, viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false, { pill: true });
      return { handled: true, action: 'insufficient_coins', detail: 'lab_craft' };
    }

    state.coins -= LAB_CRAFT_COST;
    const id = `lab_dish_${state.customDishSeq++}`;
    const generatedName = sanitizeCustomText(customName, 8) || generateCoolLabName(bId, sId, tId, state.customDishSeq + state.tickCount);
    const dishDef = buildCustomDishDef(id, bId, sId, tId, generatedName);
    state.customDishes.push(dishDef);
    if (!state.unlockedDishes.includes(id)) {
      state.unlockedDishes.push(id);
    }
    state.dishLevels[id] = 1;
    state.labCraftedTotal = (state.labCraftedTotal || 0) + 1;

    let autoListed = false;
    if (state.activeMenuDishes.length < MAX_ACTIVE_MENU_DISHES) {
      state.activeMenuDishes.push(id);
      sanitizeActiveMenuDishes();
      autoListed = true;
    }
    lastLayout = null;
    clearLayoutCache();

    emitSfx('lab_create');
    emitSfx('perfect');
    triggerScreenShake(state.v4Fx, 3.0, 140);
    pushTelemetryLog(`研发${dishDef.rank}级私房菜「${dishDef.name}」¥${dishDef.price}!`);
    addPopup(`研发成功 [${dishDef.rank}级] ${dishDef.name} ¥${dishDef.price}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true, channel: 'kitchen_banner' });
    persistProgress({ critical: true, reason: 'lab_dish_created' });
    emitEvent('lab_dish_created', { dish: { ...dishDef }, autoListed, coins: state.coins });
    return { handled: true, action: 'lab_dish_created', detail: { dish: dishDef, autoListed } };
  }

  function setCustomDishName(dishId, rawName) {
    const target = (state.customDishes || []).find((d) => d.id === dishId);
    if (!target) return { handled: false, action: null };
    const clean = sanitizeCustomText(rawName, 8);
    if (!clean) return { handled: false, action: 'invalid_name' };
    target.name = clean;
    target.shortName = clean.slice(0, 4);
    target.bubbleName = clean.slice(0, 4);
    target.guideTag = `点${target.shortName}`;
    lastLayout = null;
    clearLayoutCache();
    emitSfx('bell');
    addPopup(`已更名为「${clean}」!`, viewportW * 0.5, viewportH * 0.36, PALETTE.mint, false, { pill: true });
    persistProgress({ critical: true, reason: 'lab_dish_renamed' });
    emitEvent('lab_dish_renamed', { dishId, name: clean });
    return { handled: true, action: 'lab_dish_renamed', detail: { dishId, name: clean } };
  }

  function deleteCustomDish(dishId) {
    const idx = (state.customDishes || []).findIndex((d) => d.id === dishId);
    if (idx < 0) return { handled: false, action: null };
    const removed = state.customDishes.splice(idx, 1)[0];
    state.unlockedDishes = state.unlockedDishes.filter((id) => id !== dishId);
    state.activeMenuDishes = state.activeMenuDishes.filter((id) => id !== dishId);
    state.signatureDishes = (state.signatureDishes || []).filter((id) => id !== dishId);
    if (state.signatureDishId === dishId) state.signatureDishId = state.signatureDishes[0] || null;
    sanitizeActiveMenuDishes();
    lastLayout = null;
    clearLayoutCache();
    emitSfx('trash');
    addPopup(`已移除自研菜「${removed.name}」`, viewportW * 0.5, viewportH * 0.38, PALETTE.amber, false, { pill: true });
    persistProgress({ critical: true, reason: 'lab_dish_deleted' });
    emitEvent('lab_dish_deleted', { dishId, name: removed.name });
    return { handled: true, action: 'lab_dish_deleted', detail: { dishId } };
  }

  function setCustomShopName(rawName) {
    const clean = sanitizeCustomText(rawName, 12);
    state.customShopName = clean;
    state.plaqueFlashSec = 1.5;
    lastLayout = null;
    clearLayoutCache();
    emitSfx('bell');
    const disp = getDisplayShopName(state);
    addPopup(`已换店名：${disp}`, viewportW * 0.5, viewportH * 0.22, PALETTE.gold, true, {
      pill: true,
      channel: 'shop_name',
      life: 1.9,
    });
    pushTelemetryLog(`已换店名：${disp}`);
    persistProgress({ critical: true, reason: 'shop_name_changed' });
    emitEvent('shop_name_changed', { customShopName: clean, displayShopName: disp });
    return { handled: true, action: 'shop_name_changed', detail: { customShopName: clean, displayShopName: disp } };
  }

  function randomizeShopName() {
    const currentDisplay = getDisplayShopName(state);
    let pickedPrefix = state.plaquePrefix || PLAQUE_PREFIXES[0];
    let pickedSuffix = state.plaqueSuffix || PLAQUE_SUFFIXES[0];
    let nextDisplay = currentDisplay;
    for (let attempt = 0; attempt < 24; attempt++) {
      const pIdx = Math.floor(nextRand(state) * PLAQUE_PREFIXES.length) % PLAQUE_PREFIXES.length;
      const sIdx = Math.floor(nextRand(state) * PLAQUE_SUFFIXES.length) % PLAQUE_SUFFIXES.length;
      const candP = PLAQUE_PREFIXES[pIdx];
      const candS = PLAQUE_SUFFIXES[sIdx];
      const candName = formatPlaqueName(candP, candS);
      if (candName !== currentDisplay && (candP !== state.plaquePrefix || candS !== state.plaqueSuffix)) {
        pickedPrefix = candP;
        pickedSuffix = candS;
        nextDisplay = candName;
        break;
      }
    }
    if (nextDisplay === currentDisplay) {
      const pIdx = (Math.max(0, PLAQUE_PREFIXES.indexOf(state.plaquePrefix)) + 1) % PLAQUE_PREFIXES.length;
      const sIdx = (Math.max(0, PLAQUE_SUFFIXES.indexOf(state.plaqueSuffix)) + 1) % PLAQUE_SUFFIXES.length;
      pickedPrefix = PLAQUE_PREFIXES[pIdx];
      pickedSuffix = PLAQUE_SUFFIXES[sIdx];
      nextDisplay = formatPlaqueName(pickedPrefix, pickedSuffix);
    }
    state.plaquePrefix = pickedPrefix;
    state.plaqueSuffix = pickedSuffix;
    state.customShopName = '';
    state.plaqueFlashSec = 1.6;
    lastLayout = null;
    clearLayoutCache();
    emitSfx('bell');
    addPopup(`已换店名：${nextDisplay}`, viewportW * 0.5, viewportH * 0.22, PALETTE.gold, true, {
      pill: true,
      channel: 'shop_name',
      life: 2.0,
    });
    pushTelemetryLog(`已换店名：${nextDisplay}`);
    persistProgress({ critical: true, reason: 'shop_name_randomized' });
    emitEvent('shop_name_changed', {
      customShopName: '',
      displayShopName: nextDisplay,
      plaquePrefix: pickedPrefix,
      plaqueSuffix: pickedSuffix,
      randomized: true,
    });
    return {
      handled: true,
      action: 'shop_name_randomized',
      detail: {
        customShopName: '',
        displayShopName: nextDisplay,
        shopName: nextDisplay,
        plaquePrefix: pickedPrefix,
        plaqueSuffix: pickedSuffix,
      },
    };
  }

  function setChefName(rawName) {
    const clean = sanitizeCustomText(rawName, 10) || '深夜掌柜';
    state.chefName = clean;
    emitSfx('bell');
    persistProgress({ critical: true, reason: 'chef_name_changed' });
    emitEvent('chef_name_changed', { chefName: clean });
    return { handled: true, action: 'chef_name_changed', detail: { chefName: clean } };
  }

  function setShowKeyHints(enabled) {
    const val = Boolean(enabled);
    state.settings.showKeyHints = val;
    state.keyHintsLockedOff = !val;
    lastLayout = null;
    clearLayoutCache();
    persistProgress({ critical: false, reason: 'show_key_hints' });
    emitEvent('key_hints_changed', { showKeyHints: val });
    return val;
  }

  function requestPosterDownload() {
    emitSfx('shutter');
    const payload = {
      shopName: getDisplayShopName(state),
      chefName: state.chefName || '深夜掌柜',
      day: state.day,
      reputationStars: computeReputationStars(state),
    };
    emitEvent('poster_download', payload);
    return { handled: true, action: 'poster_download', detail: payload };
  }

  function openVictoryCelebration() {
    setPhase('victory_celebration');
    spawnFireworkBurst(state.v4Fx, viewportW * 0.3, viewportH * 0.25);
    spawnFireworkBurst(state.v4Fx, viewportW * 0.7, viewportH * 0.22);
    emitSfx('combo_fanfare', { combo: 6 });
    return { handled: true, action: 'open_victory_celebration' };
  }

  // ==================== v3.0 五大长线局外系统处理函数 ====================

  function rollSourcingOffers() {
    const offers = [];
    const used = new Set();
    for (let i = 0; i < SOURCING_CRATES.length; i++) {
      const pool = SOURCING_CRATES[i].pool;
      const fresh = pool.filter((id) => !used.has(id));
      const pickPool = fresh.length > 0 ? fresh : pool;
      const picked = pickPool[Math.floor(nextRand(state) * pickPool.length)];
      used.add(picked);
      offers.push(picked);
    }
    state.sourcingOffers = offers;
    return offers;
  }

  function handleRefreshSourcing() {
    const used = state.sourcingRefreshCount || 0;
    const cost = SOURCING_REFRESH_COSTS[Math.min(used, SOURCING_REFRESH_COSTS.length - 1)];
    if (state.coins < cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: 'refresh_sourcing' };
    }
    state.coins -= cost;
    state.sourcingRefreshCount = used + 1;
    rollSourcingOffers();
    emitSfx('bell');
    addPopup('码头货单已刷新!', viewportW * 0.5, viewportH * 0.34, PALETTE.cyan, false, { pill: true });
    persistProgress({ critical: true, reason: 'sourcing_refresh' });
    emitEvent('sourcing_refreshed', { offers: [...state.sourcingOffers], cost, coins: state.coins });
    return { handled: true, action: 'sourcing_refreshed', detail: { offers: [...state.sourcingOffers], cost } };
  }

  function getSourcingTargetDay() {
    if (state.phase === 'day_summary' || (state.phase === 'shop' && state.shopReturnPhase === 'day_summary')) {
      return state.day + 1;
    }
    return state.day;
  }

  function handleBuySourcingCrate(crateId) {
    const crate = SOURCING_CRATE_MAP[crateId];
    if (!crate) return { handled: false, action: null };
    const targetDay = getSourcingTargetDay();
    if (targetDay < SOURCING_MIN_DAY && state.unlockedDay < SOURCING_MIN_DAY) {
      emitSfx('warn');
      addPopup('第2天开启午夜码头进货', viewportW * 0.5, viewportH * 0.4, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'sourcing_locked' };
    }
    const todayKey = `day_${targetDay}`;
    if (state.sourcingBoughtDay === targetDay || state.sourcingDateKey === todayKey) {
      emitSfx('warn');
      addPopup('本日已进货 · 明日再来!', viewportW * 0.5, viewportH * 0.4, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'sourcing_already_bought' };
    }
    if (state.coins < crate.cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: crateId };
    }

    state.coins -= crate.cost;
    const crateIdx = SOURCING_CRATES.findIndex((c) => c.id === crateId);
    const offerId =
      (Array.isArray(state.sourcingOffers) && state.sourcingOffers[crateIdx]) ||
      crate.pool[Math.floor(nextRand(state) * crate.pool.length)];
    const buff = SOURCING_BUFF_MAP[offerId] || SOURCING_BUFFS[0];
    const pagesGain =
      crate.pagesMin + Math.floor(nextRand(state) * (crate.pagesMax - crate.pagesMin + 1));

    state.chefPages = (state.chefPages || 0) + pagesGain;
    state.sourcingBuff = { id: buff.id, name: buff.name, day: targetDay };
    state.sourcingBoughtDay = targetDay;
    state.sourcingDateKey = todayKey;

    emitSfx('perfect');
    addPopup(`${buff.name}! +${pagesGain}秘传残页!`, viewportW * 0.5, viewportH * 0.34, buff.accent || PALETTE.gold, true, { pill: true });
    persistProgress({ critical: true, reason: 'sourcing_bought' });
    emitEvent('sourcing_bought', { crateId, buffId: buff.id, buffName: buff.name, pagesGain, chefPages: state.chefPages, coins: state.coins });
    return { handled: true, action: 'sourcing_bought', detail: { crateId, buffId: buff.id, pagesGain } };
  }

  function handleUpgradeGoldStar(dishId) {
    const dish = getDishDef(dishId);
    if (!dish || (!state.unlockedDishes.includes(dishId) && !dish.isCustomLab)) return { handled: false, action: null };
    const lv = state.dishLevels[dishId] || 1;
    if (lv < MAX_DISH_LEVEL) {
      emitSfx('warn');
      return { handled: true, action: 'dish_not_lv5', detail: dishId };
    }
    const curStar = (state.goldStars && state.goldStars[dishId]) || 0;
    if (curStar >= MAX_GOLD_STARS) {
      emitSfx('warn');
      return { handled: true, action: 'gold_star_maxed', detail: dishId };
    }
    const cfg = GOLD_STAR_COSTS[curStar];
    if (state.coins < cfg.coins) {
      emitSfx('warn');
      addPopup(`金币不足(需¥${cfg.coins})`, viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false, { pill: true });
      return { handled: true, action: 'insufficient_coins', detail: dishId };
    }
    if ((state.chefPages || 0) < cfg.pages) {
      emitSfx('warn');
      addPopup(`秘传残页不足(需${cfg.pages}页)`, viewportW * 0.5, viewportH * 0.42, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'insufficient_pages', detail: dishId };
    }

    state.coins -= cfg.coins;
    state.chefPages -= cfg.pages;
    if (!state.goldStars || typeof state.goldStars !== 'object') state.goldStars = {};
    state.goldStars[dishId] = curStar + 1;
    const newPrice = getDishEffectivePrice(dishId, lv, curStar + 1);
    emitSfx('perfect');
    addPopup(`${dish.shortName} 突破传说金星★${curStar + 1} ¥${newPrice}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true });
    persistProgress({ critical: true, reason: 'gold_star_upgraded' });
    emitEvent('gold_star_upgraded', { dishId, star: curStar + 1, price: newPrice, coins: state.coins, chefPages: state.chefPages });
    return { handled: true, action: 'gold_star_upgraded', detail: { dishId, star: curStar + 1, price: newPrice } };
  }

  function handleOpenJournal(customerId) {
    if (!CUSTOMER_MAP[customerId]) return { handled: false, action: null };
    if (!state.seenCustomers.includes(customerId)) {
      emitSfx('warn');
      addPopup('尚未造访 · 营业中会陆续遇见!', viewportW * 0.5, viewportH * 0.42, PALETTE.textMuted, false, { pill: true });
      return { handled: true, action: 'customer_unseen', detail: customerId };
    }
    state.journalReturnPhase = state.phase === 'shop' ? 'shop' : 'playing';
    state.journalCustomerId = customerId;
    setPhase('journal');
    emitSfx('bell');
    return { handled: true, action: 'open_journal', detail: customerId };
  }

  function handleFeedCustomer(customerId) {
    if (!CUSTOMER_MAP[customerId] || !state.seenCustomers.includes(customerId)) {
      return { handled: false, action: null };
    }
    if (!state.fedToday || state.fedToday.day !== state.day) {
      state.fedToday = { day: state.day, count: 0, ids: [] };
    }
    if (state.fedToday.count >= DAILY_FEED_LIMIT) {
      emitSfx('warn');
      addPopup(`今日留宵夜次数已满(${DAILY_FEED_LIMIT}/${DAILY_FEED_LIMIT})`, viewportW * 0.5, viewportH * 0.42, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'feed_limit_reached' };
    }
    const curExp = (state.customerBonds && state.customerBonds[customerId]) || 0;
    const cost = getBondFeedCost(curExp);
    if (state.coins < cost) {
      emitSfx('warn');
      addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
      return { handled: true, action: 'insufficient_coins', detail: customerId };
    }
    state.coins -= cost;
    state.fedToday.count += 1;
    if (!state.fedToday.ids.includes(customerId)) state.fedToday.ids.push(customerId);
    const res = addCustomerBondExp(customerId, FEED_EXP_GAIN);
    emitSfx('perfect');
    addPopup(`留一份宵夜! 好感+${FEED_EXP_GAIN}!`, viewportW * 0.5, viewportH * 0.34, '#ff96b8', true, { pill: true });
    persistProgress({ critical: true, reason: 'customer_fed' });
    emitEvent('customer_fed', { customerId, exp: res ? res.exp : curExp + FEED_EXP_GAIN, level: res ? res.afterLv : 0, fedCount: state.fedToday.count });
    return { handled: true, action: 'customer_fed', detail: { customerId, level: res ? res.afterLv : 0, fedCount: state.fedToday.count } };
  }

  function handleBuyOrEquipDecor(itemId) {
    const item = DECOR_ITEM_MAP[itemId];
    if (!item) return { handled: false, action: null };
    if (!Array.isArray(state.decorOwned)) state.decorOwned = [...DEFAULT_DECOR_OWNED];
    if (!state.decorEquipped || typeof state.decorEquipped !== 'object') state.decorEquipped = { ...DEFAULT_DECOR_EQUIPPED };

    const isOwned = state.decorOwned.includes(itemId);
    if (!isOwned) {
      if (state.coins < item.cost) {
        emitSfx('warn');
        addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
        return { handled: true, action: 'insufficient_coins', detail: itemId };
      }
      state.coins -= item.cost;
      state.decorOwned.push(itemId);
      state.decorEquipped[item.slot] = itemId;
      emitSfx('perfect');
      addPopup(`购入并装上 ${item.name}! 口碑+${item.stars}★`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true });
      persistProgress({ critical: true, reason: 'decor_bought' });
      emitEvent('decor_changed', { itemId, bought: true, slot: item.slot, reputationStars: computeReputationStars(state) });
      return { handled: true, action: 'decor_bought', detail: { itemId, slot: item.slot } };
    }

    state.decorEquipped[item.slot] = itemId;
    emitSfx('bell');
    addPopup(`已换上 ${item.name}!`, viewportW * 0.5, viewportH * 0.36, PALETTE.mint, false, { pill: true });
    persistProgress({ critical: true, reason: 'decor_equipped' });
    emitEvent('decor_changed', { itemId, bought: false, slot: item.slot, reputationStars: computeReputationStars(state) });
    return { handled: true, action: 'decor_equipped', detail: { itemId, slot: item.slot } };
  }

  function handleStepPlaque(part, delta) {
    const step = delta >= 0 ? 1 : -1;
    if (part === 'prefix') {
      const idx = Math.max(0, PLAQUE_PREFIXES.indexOf(state.plaquePrefix));
      state.plaquePrefix = PLAQUE_PREFIXES[(idx + step + PLAQUE_PREFIXES.length) % PLAQUE_PREFIXES.length];
    } else {
      const idx = Math.max(0, PLAQUE_SUFFIXES.indexOf(state.plaqueSuffix));
      state.plaqueSuffix = PLAQUE_SUFFIXES[(idx + step + PLAQUE_SUFFIXES.length) % PLAQUE_SUFFIXES.length];
    }
    state.customShopName = '';
    state.plaqueFlashSec = 1.3;
    lastLayout = null;
    clearLayoutCache();
    const name = formatPlaqueName(state.plaquePrefix, state.plaqueSuffix);
    emitSfx('clean');
    addPopup(`已换店名：${name}`, viewportW * 0.5, viewportH * 0.22, PALETTE.gold, true, {
      pill: true,
      channel: 'shop_name',
      life: 1.7,
    });
    pushTelemetryLog(`已换店名：${name}`);
    persistProgress({ critical: true, reason: 'plaque_changed' });
    emitEvent('plaque_changed', { plaquePrefix: state.plaquePrefix, plaqueSuffix: state.plaqueSuffix, plaqueName: name, displayShopName: name });
    return { handled: true, action: 'plaque_changed', detail: { plaqueName: name, displayShopName: name } };
  }

  function handleOpenPhoto() {
    state.photoReturnPhase = state.phase === 'day_summary' ? 'day_summary' : state.phase === 'shop' ? 'shop' : 'playing';
    setPhase('photo');
    state.trashMode = false;
    emitSfx('shutter');
    emitEvent('photo_mode', { active: true, plaqueName: getDisplayShopName(state) });
    return { handled: true, action: 'open_photo' };
  }

  function handleClosePhoto() {
    setPhase(state.photoReturnPhase || 'playing');
    emitSfx('clean');
    emitEvent('photo_mode', { active: false });
    return { handled: true, action: 'close_photo' };
  }

  function handleUnlockOrSwitchDistrict(districtId) {
    const dist = DISTRICT_MAP[districtId];
    if (!dist) return { handled: false, action: null };
    if (!Array.isArray(state.unlockedDistricts)) state.unlockedDistricts = ['harbor'];

    const isUnlocked = state.unlockedDistricts.includes(districtId);
    if (!isUnlocked) {
      if (state.coins < dist.cost) {
        emitSfx('warn');
        addPopup('金币不足', viewportW * 0.5, viewportH * 0.42, PALETTE.coral, false);
        return { handled: true, action: 'insufficient_coins', detail: districtId };
      }
      state.coins -= dist.cost;
      state.unlockedDistricts.push(districtId);
      state.currentDistrict = districtId;
      sanitizeStationedStaff();
      sanitizeActiveMenuDishes();
      if (dist.dualTheme) {
        state.secondaryNightEvent = NIGHT_EVENTS[(state.day + 1) % NIGHT_EVENTS.length];
      } else {
        state.secondaryNightEvent = null;
      }
      emitSfx('perfect');
      addPopup(`新分店 ${dist.name} 开张营业!`, viewportW * 0.5, viewportH * 0.34, dist.accent || PALETTE.gold, true, { pill: true });
      persistProgress({ critical: true, reason: 'district_unlocked' });
      emitEvent('district_change', { districtId, bgKey: dist.bgKey, unlocked: true });
      return { handled: true, action: 'district_unlocked', detail: { districtId, bgKey: dist.bgKey } };
    }

    if (state.currentDistrict === districtId) {
      return { handled: true, action: 'district_already_current', detail: districtId };
    }
    state.currentDistrict = districtId;
    sanitizeStationedStaff();
    sanitizeActiveMenuDishes();
    if (dist.dualTheme) {
      state.secondaryNightEvent = NIGHT_EVENTS[(state.day + 1) % NIGHT_EVENTS.length];
    } else {
      state.secondaryNightEvent = null;
    }
    emitSfx('bell');
    addPopup(`已切换至 ${dist.name} 营业!`, viewportW * 0.5, viewportH * 0.36, dist.accent || PALETTE.mint, true, { pill: true });
    persistProgress({ critical: true, reason: 'district_switched' });
    emitEvent('district_change', { districtId, bgKey: dist.bgKey, unlocked: false });
    return { handled: true, action: 'district_switched', detail: { districtId, bgKey: dist.bgKey } };
  }

  function handleStationStaff(districtId, staffId) {
    if (!DISTRICT_MAP[districtId] || !state.unlockedDistricts.includes(districtId)) return { handled: false, action: null };
    if (districtId === state.currentDistrict) {
      emitSfx('warn');
      addPopup('当前主店无需派驻 · 仅限老店收租', viewportW * 0.5, viewportH * 0.4, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'cannot_station_current' };
    }
    const entry = state.hiredStaff.find((h) => h.id === staffId);
    if (!entry || entry.assigned) {
      emitSfx('warn');
      addPopup('仅限派驻休息中员工', viewportW * 0.5, viewportH * 0.4, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'staff_not_resting', detail: staffId };
    }
    sanitizeStationedStaff();
    const list = Array.isArray(state.stationedStaff[districtId]) ? [...state.stationedStaff[districtId]] : [];
    if (list.includes(staffId)) {
      return handleUnstationStaff(districtId, staffId);
    }
    if (list.length >= MAX_STATIONED_PER_BRANCH) {
      emitSfx('warn');
      addPopup(`每老店最多派驻${MAX_STATIONED_PER_BRANCH}人`, viewportW * 0.5, viewportH * 0.4, PALETTE.amber, false, { pill: true });
      return { handled: true, action: 'branch_station_full', detail: districtId };
    }
    // 若该员工原派驻在其它老店，先撤回
    for (const [dKey, arr] of Object.entries(state.stationedStaff)) {
      if (Array.isArray(arr) && arr.includes(staffId)) {
        state.stationedStaff[dKey] = arr.filter((id) => id !== staffId);
      }
    }
    list.push(staffId);
    state.stationedStaff[districtId] = list;
    const def = STAFF_MAP[staffId];
    const dist = DISTRICT_MAP[districtId];
    emitSfx('bell');
    addPopup(`${def ? def.name : ''} 已派驻 ${dist.name} 收租!`, viewportW * 0.5, viewportH * 0.36, PALETTE.mint, false, { pill: true });
    persistProgress({ critical: true, reason: 'staff_stationed' });
    emitEvent('staff_stationed', { districtId, staffId, stationed: [...list] });
    return { handled: true, action: 'staff_stationed', detail: { districtId, staffId } };
  }

  function handleUnstationStaff(districtId, staffId) {
    const list = state.stationedStaff && state.stationedStaff[districtId];
    if (!Array.isArray(list) || !list.includes(staffId)) return { handled: false, action: null };
    state.stationedStaff[districtId] = list.filter((id) => id !== staffId);
    if (state.stationedStaff[districtId].length === 0) delete state.stationedStaff[districtId];
    const def = STAFF_MAP[staffId];
    emitSfx('clean');
    addPopup(`${def ? def.name : ''} 已撤回休息室`, viewportW * 0.5, viewportH * 0.38, PALETTE.textMuted, false, { pill: true });
    persistProgress({ critical: true, reason: 'staff_unstationed' });
    emitEvent('staff_unstationed', { districtId, staffId });
    return { handled: true, action: 'staff_unstationed', detail: { districtId, staffId } };
  }

  function handleClaimBranchDividend() {
    const amount = Math.max(0, Math.floor(state.pendingBranchDividend || 0));
    if (amount <= 0) {
      emitSfx('warn');
      return { handled: true, action: 'no_branch_dividend' };
    }
    state.pendingBranchDividend = 0;
    state.coins += amount;
    state.totalCoins += amount;
    emitSfx('perfect');
    emitSfx('coin');
    addPopup(`老店分红收租 +¥${amount}!`, viewportW * 0.5, viewportH * 0.34, PALETTE.gold, true, { pill: true });
    persistProgress({ critical: true, reason: 'branch_dividend_claimed' });
    emitEvent('branch_dividend_claimed', { amount, coins: state.coins });
    return { handled: true, action: 'branch_dividend_claimed', detail: { amount } };
  }

  function buildLeaderboardSubmitPayload() {
    return {
      singleDayRevenue: Math.max(0, Math.floor(state.dayCoins || 0)),
      bestSingleDayRevenue: Math.max(0, Math.floor(state.bestSingleDayRevenue || state.bestScore || 0)),
      maxDay: Math.max(1, Math.floor(state.unlockedDay || state.day || 1)),
      reputationStars: computeReputationStars(state),
      plaqueName: formatPlaqueName(state.plaquePrefix, state.plaqueSuffix),
      avatarId: state.avatarId || 'chef_idle',
    };
  }

  function handleOpenLeaderboard(boardKey) {
    state.leaderboardReturnPhase = state.phase === 'day_summary' ? 'day_summary' : state.phase === 'shop' ? 'shop' : 'playing';
    const validKey = LEADERBOARD_TABS.some((t) => t.id === boardKey) ? boardKey : (state.leaderboardTab || 'daily');
    state.leaderboardTab = validKey;
    setPhase('leaderboard');
    emitSfx('bell');
    emitEvent('leaderboard_open', { boardKey: validKey });
    return { handled: true, action: 'open_leaderboard', detail: { boardKey: validKey } };
  }

  function handleSwitchLeaderboardTab(boardKey) {
    if (!LEADERBOARD_TABS.some((t) => t.id === boardKey)) return { handled: false, action: null };
    state.leaderboardTab = boardKey;
    emitSfx('clean');
    emitEvent('leaderboard_open', { boardKey });
    return { handled: true, action: 'leaderboard_tab', detail: { boardKey } };
  }

  function handleCycleAvatar(delta) {
    const idx = Math.max(0, PRESET_AVATAR_IDS.indexOf(state.avatarId));
    const step = delta >= 0 ? 1 : -1;
    state.avatarId = PRESET_AVATAR_IDS[(idx + step + PRESET_AVATAR_IDS.length) % PRESET_AVATAR_IDS.length];
    emitSfx('clean');
    persistProgress({ critical: true, reason: 'avatar_changed' });
    return { handled: true, action: 'avatar_changed', detail: { avatarId: state.avatarId } };
  }

  function handleSubmitLeaderboard() {
    const payload = buildLeaderboardSubmitPayload();
    emitSfx('bell');
    addPopup('已同步最新战绩!', viewportW * 0.5, viewportH * 0.34, PALETTE.mint, false, { pill: true });
    emitEvent('leaderboard_submit', payload);
    emitEvent('leaderboard_open', { boardKey: state.leaderboardTab || 'daily' });
    return { handled: true, action: 'leaderboard_submit', detail: payload };
  }

  function setLeaderboardData(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const rawKey = typeof payload.tab === 'string' ? payload.tab : typeof payload.boardKey === 'string' ? payload.boardKey : '';
    const key = /^daily(?:_\d{8})?$/.test(rawKey)
      ? 'daily'
      : LEADERBOARD_TABS.some((t) => t.id === rawKey)
      ? rawKey
      : (state.leaderboardTab || 'daily');
    const rawEntries = Array.isArray(payload.entries) ? payload.entries : [];
    const cleanedEntries = rawEntries
      .filter((e) => e && typeof e === 'object')
      .slice(0, 50)
      .map((e, idx) => ({
        rank: typeof e.rank === 'number' && e.rank > 0 ? Math.floor(e.rank) : idx + 1,
        plaqueName: typeof e.plaqueName === 'string' && e.plaqueName.length > 0 ? e.plaqueName : '深夜·排档',
        avatarId: typeof e.avatarId === 'string' && e.avatarId.length > 0 ? e.avatarId : 'chef_idle',
        reputationStars: Math.max(1, Math.floor(Number(e.reputationStars) || 1)),
        bestScore: Math.max(0, Math.floor(Number(e.bestScore) || 0)),
        isSelf: Boolean(e.isSelf),
      }));
    const rawSelf = payload.selfEntry && typeof payload.selfEntry === 'object'
      ? payload.selfEntry
      : payload.myEntry && typeof payload.myEntry === 'object'
      ? payload.myEntry
      : null;
    let selfEntry = rawSelf ? { ...rawSelf } : null;
    if (typeof payload.myRank === 'number' && payload.myRank > 0) {
      if (selfEntry) {
        selfEntry.rank = Math.floor(payload.myRank);
      } else {
        selfEntry = { rank: Math.floor(payload.myRank) };
      }
    }
    state.leaderboardData[key] = {
      status: typeof payload.status === 'string' ? payload.status : cleanedEntries.length > 0 ? 'ready' : 'empty',
      entries: cleanedEntries,
      selfEntry,
      message: typeof payload.message === 'string' ? payload.message : '',
    };
    return true;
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
    persistProgress({ critical: true, reason: 'reward_claimed' });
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
    persistProgress({ critical: true, reason: 'reward_claimed' });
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
    persistProgress({ critical: true, reason: 'reward_claimed' });
    emitEvent('reward_claimed', { kind: 'all', count, reward: total, coins: state.coins });
    return { handled: true, action: 'reward_claimed', detail: { kind: 'all', count, reward: total } };
  }

  // ==================== 员工实景自动干活 AI（全 8 岗实干闭环：零发呆、零死锁、全菜品/持续补料/巡场安抚！）====================

  function findUnclaimedDirtySeat(excludeActor) {
    const seats = state.seats;
    const actors = state.staffActors;
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      if (!s.dirtyBowl || s.dirtyBowl.cleaning) continue;
      let claimed = false;
      for (let j = 0; j < actors.length; j++) {
        const other = actors[j];
        if (
          other !== excludeActor &&
          (other.action === 'clean' || other.action === 'wiping') &&
          other.targetSeat === s.index
        ) {
          claimed = true;
          break;
        }
      }
      if (!claimed) return s;
    }
    return null;
  }

  function isMaterialClaimed(materialId, excludeActor) {
    const actors = state.staffActors;
    for (let i = 0; i < actors.length; i++) {
      const other = actors[i];
      if (
        other !== excludeActor &&
        (other.action === 'refill' || other.action === 'refilling_work') &&
        other.targetMat === materialId
      ) {
        return true;
      }
    }
    return false;
  }

  function isStoveClaimedForCook(stoveIndex, excludeActor) {
    const actors = state.staffActors;
    for (let i = 0; i < actors.length; i++) {
      const other = actors[i];
      if (other !== excludeActor && other.action === 'cook_walk' && other.targetStove === stoveIndex) {
        return true;
      }
    }
    return false;
  }

  function isSeatBeingSoothed(seatIndex, excludeActor) {
    const actors = state.staffActors;
    for (let i = 0; i < actors.length; i++) {
      const other = actors[i];
      if (
        other !== excludeActor &&
        (other.action === 'soothe' || other.action === 'soothe_done') &&
        other.targetSeat === seatIndex
      ) {
        return true;
      }
    }
    return false;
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

  function isActiveMaterial(mId) {
    for (let i = 0; i < activeMaterials.length; i++) {
      if (activeMaterials[i].id === mId) return true;
    }
    return false;
  }

  function tryPickRefill(actor, shortName, matOrder, mode) {
    let targetMat = null;
    for (let i = 0; i < matOrder.length; i++) {
      const mId = matOrder[i];
      if (!isActiveMaterial(mId) || isMaterialClaimed(mId, actor)) continue;
      if ((state.stock[mId] || 0) === 0) {
        targetMat = mId;
        break;
      }
    }
    if (!targetMat && mode !== 'empty') {
      for (let i = 0; i < matOrder.length; i++) {
        const mId = matOrder[i];
        if (!isActiveMaterial(mId) || isMaterialClaimed(mId, actor)) continue;
        if (state.refills[mId] && state.refills[mId].refilling) {
          targetMat = mId;
          break;
        }
      }
    }
    if (!targetMat && mode === 'half') {
      for (let i = 0; i < matOrder.length; i++) {
        const mId = matOrder[i];
        if (!isActiveMaterial(mId) || isMaterialClaimed(mId, actor)) continue;
        const mat = MATERIAL_MAP[mId];
        const cap = state.stockCap[mId] || (mat ? mat.baseCap : 4);
        if ((state.stock[mId] || 0) <= Math.floor(cap / 2)) {
          targetMat = mId;
          break;
        }
      }
    } else if (!targetMat && mode === 'low1') {
      for (let i = 0; i < matOrder.length; i++) {
        const mId = matOrder[i];
        if (!isActiveMaterial(mId) || isMaterialClaimed(mId, actor)) continue;
        if ((state.stock[mId] || 0) <= 1) {
          targetMat = mId;
          break;
        }
      }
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
      if (!g || g.status !== 'waiting') continue;
      const pending = getGuestPendingItems(g);
      for (let pi = 0; pi < pending.length; pi++) {
        const itemId = pending[pi];
        if (!getDishDef(itemId) || isSeatOrderItemBeingServed(s, itemId)) continue;
        let readyStove = null;
        for (let stIdx = 0; stIdx < state.stoves.length; stIdx++) {
          const st = state.stoves[stIdx];
          if (st.status === 'ready' && st.dishId === itemId && (st.ladleCooldownMs || 0) <= 0) {
            if (!readyStove || (st.goldenRemainMs || 0) > (readyStove.goldenRemainMs || 0)) {
              readyStove = st;
            }
          }
        }
        if (readyStove && g.patienceMs < lowestP) {
          lowestP = g.patienceMs;
          bestSeat = s;
          bestStove = readyStove;
        }
      }
    }
    if (bestSeat < 0 || !bestStove) return false;

    // 兼容关东煮/寿喜锅一锅三捞：员工传菜只捞 1 份，保留剩余暖锅份数；黄金火候由玩家亲手抢，员工稳健出标准餐
    const consumed = consumeStoveServing(bestStove);
    actor.action = 'deliver';
    actor.targetSeat = bestSeat;
    actor.carryingOrderId = consumed.dishId;
    actor.carryingGrade = 'good';
    actor.actionTag = `${shortName} 传菜!`;
    return true;
  }

  function tryPickServeReadyDrink(actor, shortName) {
    if (!state.readyDrink) return false;
    const drinkId = state.readyDrink.drinkId;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (g && g.status === 'waiting' && guestNeedsItem(g, drinkId) && !isSeatOrderItemBeingServed(s, drinkId)) {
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
    let bestDrinkId = null;
    let lowestP = Infinity;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (!g || g.status !== 'waiting') continue;
      const pending = getGuestPendingItems(g);
      for (let pi = 0; pi < pending.length; pi++) {
        const itemId = pending[pi];
        const item = getOrderItemDef(itemId);
        if (!item || item.kind !== 'drink') continue;
        if (isSeatOrderItemBeingServed(s, itemId)) continue;
        if (!kegAvailable && itemId !== 'drink_water') continue;
        if (g.patienceMs < lowestP) {
          lowestP = g.patienceMs;
          bestIdx = s;
          bestDrinkId = itemId;
        }
      }
    }
    if (bestIdx < 0 || !bestDrinkId) return false;

    let spentKeg = false;
    if (!profile.autoRefillKeg && (state.stock.keg || 0) > 0) {
      state.stock.keg -= 1;
      spentKeg = true;
    }
    const drinkId = bestDrinkId;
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

  function countDishStoveSupply(dishId) {
    let supply = 0;
    for (let i = 0; i < state.stoves.length; i++) {
      const st = state.stoves[i];
      if (st.status !== 'idle' && st.dishId === dishId) {
        if (st.status === 'ready') {
          supply += Math.max(1, st.servingsLeft || 1);
        } else {
          const d = getDishDef(dishId);
          supply += d && d.multiServings > 1 ? d.multiServings : 1;
        }
      }
    }
    return supply;
  }

  function countWalkSupply(dishId, excludeActor) {
    let n = 0;
    const actors = state.staffActors;
    for (let i = 0; i < actors.length; i++) {
      const o = actors[i];
      if (o !== excludeActor && o.action === 'cook_walk' && o.targetDishId === dishId) n += 1;
    }
    return n;
  }

  function hasDishStock(dish) {
    const ing = dish.ingredients;
    for (let i = 0; i < ing.length; i++) {
      if ((state.stock[ing[i]] || 0) <= 0) return false;
    }
    return true;
  }

  function tryPickCookDish(actor, shortName, role) {
    let idleStove = null;
    for (let i = 0; i < state.stoves.length; i++) {
      const st = state.stoves[i];
      if (st.status === 'idle' && !isStoveClaimedForCook(st.index, actor)) {
        idleStove = st;
        break;
      }
    }
    if (!idleStove) return false;

    let bestDish = null;
    let lowestP = Infinity;
    for (let s = 0; s < state.seats.length; s++) {
      const g = state.seats[s].guest;
      if (!g || g.status !== 'waiting') continue;
      const orders = Array.isArray(g.orders) && g.orders.length > 0 ? g.orders : null;
      const itemCount = orders ? orders.length : g.orderId ? 1 : 0;
      for (let pi = 0; pi < itemCount; pi++) {
        const itemId = orders ? (orders[pi] && !orders[pi].satisfied ? orders[pi].itemId : null) : g.orderId;
        const dish = itemId ? getDishDef(itemId) : null;
        if (!dish || isSeatOrderItemBeingServed(s, dish.id)) continue;
        // 全部厨师（含 Lv.1 周铁柱 / 顾承豪 / 陈老爹）均可烹煮全部常规20菜 + 6道自研私房菜！
        let demandCount = 0;
        for (let ds = 0; ds < state.seats.length; ds++) {
          const sg = state.seats[ds].guest;
          if (sg && sg.status === 'waiting' && guestNeedsItem(sg, dish.id) && !isSeatOrderItemBeingServed(ds, dish.id)) {
            demandCount += 1;
          }
        }
        if (state.rushEvent && state.rushEvent.type === 'takeout_rush' && state.rushEvent.targetDishId === dish.id) {
          demandCount += Math.max(0, (state.rushEvent.needed || 2) - (state.rushEvent.packed || 0));
        }
        const stoveSupply = countDishStoveSupply(dish.id);
        const walkSupply = countWalkSupply(dish.id, actor);
        if (stoveSupply + walkSupply >= demandCount) continue;
        if (!hasDishStock(dish)) continue;
        if (g.patienceMs < lowestP) {
          lowestP = g.patienceMs;
          bestDish = dish;
        }
      }
    }
    // 兼顾门口「外卖闪送急单」缺菜：即使堂食没人点，帮厨也会主动下锅烤外卖菜！
    if (!bestDish && state.rushEvent && state.rushEvent.type === 'takeout_rush') {
      const tDish = getDishDef(state.rushEvent.targetDishId);
      const remainingNeed = Math.max(0, (state.rushEvent.needed || 2) - (state.rushEvent.packed || 0));
      if (tDish && remainingNeed > 0) {
        const supply = countDishStoveSupply(tDish.id) + countWalkSupply(tDish.id, actor);
        if (supply < remainingNeed && hasDishStock(tDish)) {
          bestDish = tDish;
        }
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

  const _actorStatsScratch = { cooking: 10, serving: 10, prep: 10, charm: 10 };

  function updateStaffActors(clampedMs, dtSec) {
    if (state.staffActors.length === 0) return;
    const layout = getLayout();
    const srcBuff = getActiveSourcingBuff();
    const sprintMult = (state.feverActive ? 1.35 : 1.0) * (srcBuff && srcBuff.moveSpeedMult ? srcBuff.moveSpeedMult : 1.0);
    const hired = state.hiredStaff;

    for (let i = 0; i < state.staffActors.length; i++) {
      const actor = state.staffActors[i];
      let entry = null;
      for (let hi = 0; hi < hired.length; hi++) {
        if (hired[hi].id === actor.id && hired[hi].assigned) {
          entry = hired[hi];
          break;
        }
      }
      const def = STAFF_MAP[actor.id];
      if (!entry || !def) continue;

      const lv = Math.max(1, Math.min(MAX_STAFF_LEVEL, Math.floor(entry.level || 1)));
      const lvBonus = lv - 1;
      _actorStatsScratch.cooking = def.baseStats.cooking + def.growth.cooking * lvBonus;
      _actorStatsScratch.serving = def.baseStats.serving + def.growth.serving * lvBonus;
      _actorStatsScratch.prep = def.baseStats.prep + def.growth.prep * lvBonus;
      _actorStatsScratch.charm = def.baseStats.charm + def.growth.charm * lvBonus;
      const stats = _actorStatsScratch;
      const role = def.role;
      const shortName = getStaffShortName(def);
      const moveSpeed = (1.65 + stats.serving * 0.016) * ((role === 'runner' || role === 'legend') && lv >= 3 ? 1.25 : 1.0) * sprintMult;
      const isCleanSpecialist = role === 'cleaner' || role === 'host' || role === 'legend';

      // 安抚冷却持续递减（苏糖糖 / 陈老爹）
      if ((role === 'host' || role === 'legend') && (actor.sootheTimerMs || 0) > 0) {
        actor.sootheTimerMs = Math.max(0, actor.sootheTimerMs - clampedMs);
      }

      // 1. 执行进行中的移动与动作
      if (actor.action === 'deliver') {
        const seat = state.seats[actor.targetSeat];
        if (!seat || !seat.guest || seat.guest.status !== 'waiting' || !guestNeedsItem(seat.guest, actor.carryingOrderId)) {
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
        if (!seat || !seat.guest || seat.guest.status !== 'waiting' || !guestNeedsItem(seat.guest, actor.carryingOrderId)) {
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

      // 厨师走向空灶位 -> 真正下锅烹制全 20 常规菜 + 6 自研私房菜 + 外卖急单！
      if (actor.action === 'cook_walk') {
        const dish = getDishDef(actor.targetDishId);
        const neededByTakeout = Boolean(
          dish &&
          state.rushEvent &&
          state.rushEvent.type === 'takeout_rush' &&
          state.rushEvent.targetDishId === dish.id &&
          (state.rushEvent.packed || 0) < (state.rushEvent.needed || 2)
        );
        const stillNeeded = Boolean(
          dish &&
          (neededByTakeout ||
            state.seats.some((s, idx) => s.guest && s.guest.status === 'waiting' && guestNeedsItem(s.guest, dish.id) && !isSeatOrderItemBeingServed(idx, dish.id)))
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
            addParticles(sr.cx, sr.cy - 18, 6, { spriteKey: 'fx_heart', size: 13, speed: 52, gravity: -32, life: 0.72 });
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
        let urgentPrep = false;
        if (role === 'prep') {
          for (let mi = 0; mi < ALL_MAT_IDS.length; mi++) {
            const mId = ALL_MAT_IDS[mi];
            if ((state.stock[mId] || 0) === 0 && !isMaterialClaimed(mId, actor)) {
              urgentPrep = true;
              break;
            }
          }
        }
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
          tryPickRefill(actor, shortName, ALL_MAT_IDS, 'empty') ||
          tryPickRefill(actor, shortName, ALL_MAT_IDS, 'half') ||
          tryPickClean(actor, shortName) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickServeReadyDrink(actor, shortName);
      } else if (role === 'cook') {
        // 周铁柱：缺厨房料先补 -> 从 Lv.1 烹煮全部激活菜单菜品(Tier 1/2/3全做!) -> 顺手传菜 -> 见底补料
        pickedTask =
          tryPickRefill(actor, shortName, KITCHEN_MAT_IDS, 'empty') ||
          tryPickCookDish(actor, shortName, role) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickRefill(actor, shortName, KITCHEN_MAT_IDS, 'low1');
      } else if (role === 'barista') {
        // 许清茶：茶桶空优先驻守补满 -> 端现成饮品 -> 高完美率冲泡全部3饮 -> 茶桶<=cap/2主动驻守补满 -> 顺手传菜/擦桌
        pickedTask =
          tryPickRefill(actor, shortName, KEG_MAT_IDS, 'empty') ||
          tryPickServeReadyDrink(actor, shortName) ||
          tryPickBrewDrink(actor, shortName, role, stats, false) ||
          tryPickRefill(actor, shortName, KEG_MAT_IDS, 'half') ||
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
          tryPickRefill(actor, shortName, KITCHEN_MAT_IDS, 'empty') ||
          tryPickCookDish(actor, shortName, role) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickRefill(actor, shortName, KITCHEN_MAT_IDS, 'half');
      } else if (role === 'legend') {
        // 陈老爹：全能防死锁队列（救急客 -> 清灶端菜 -> 抢补空料 -> 下锅全菜 -> 完美饮品 -> 擦桌 -> 巡场安抚 -> 补半料）
        pickedTask =
          tryPickSoothe(actor, shortName, 0.45) ||
          tryPickServeReadyDish(actor, shortName) ||
          tryPickServeReadyDrink(actor, shortName) ||
          tryPickRefill(actor, shortName, ALL_MAT_IDS, 'empty') ||
          tryPickCookDish(actor, shortName, role) ||
          tryPickBrewDrink(actor, shortName, role, stats, false) ||
          tryPickClean(actor, shortName) ||
          tryPickSoothe(actor, shortName, 0.85) ||
          tryPickRefill(actor, shortName, ALL_MAT_IDS, 'half');
      }

      if (!pickedTask) {
        actor.cooldownMs = isCleanSpecialist ? 180 : 240;
      }
    }
  }

  function startDay(dayNumber, preserveCoins, dayOpts) {
    const dOpts = dayOpts || {};
    const nextDay = Math.max(1, Math.floor(dayNumber || 1));
    state.day = nextDay;
    if (!state.isDailyChallenge && nextDay > state.unlockedDay) state.unlockedDay = nextDay;
    setPhase('playing');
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
    state.lastDayBranchDividend = 0;
    state.lastBossResult = null;
    state.combo = 0;
    state.feverCharge = 0;
    state.feverReady = false;
    state.feverActive = false;
    state.feverRemainMs = 0;
    state.feverExtendedMs = 0;
    state.feverCooldownMs = 0;
    state.sampleCooldownMs = 0;
    state.bellCooldownMs = 0;
    state.rushEvent = null;
    state.rushEventTriggeredToday = false;
    state.popups.length = 0;
    clearTransientV4Fx(state.v4Fx);

    // 今日极限挑战使用确定性 PRNG 种子，保证同日期全世界同波次同事件同鲜货！
    if (state.isDailyChallenge && state.dailySpec) {
      state.rng = state.dailySpec.seed;
      state.nightEvent = NIGHT_EVENT_MAP[state.dailySpec.nightEventId] || getNightEventForDay(nextDay);
      state.secondaryNightEvent = null;
      state.activeBoss = null;
      state.bossBanner = null;
      state.rushEventTriggerSec =
        RUSH_EVENT_CONFIG.triggerMinSec +
        Math.floor(nextRand(state) * (RUSH_EVENT_CONFIG.triggerMaxSec - RUSH_EVENT_CONFIG.triggerMinSec));
    } else {
      if (typeof dOpts.seed === 'number') state.rng = dOpts.seed >>> 0;
      state.rushEventTriggerSec =
        RUSH_EVENT_CONFIG.triggerMinSec +
        Math.floor(nextRand(state) * (RUSH_EVENT_CONFIG.triggerMaxSec - RUSH_EVENT_CONFIG.triggerMinSec));
      state.nightEvent = getNightEventForDay(nextDay);
      const dist = getCurrentDistrictCfg();
      state.secondaryNightEvent = dist.dualTheme ? NIGHT_EVENTS[(nextDay + 1) % NIGHT_EVENTS.length] : null;
      // 4 幕剧情 BOSS 考（Day 3 / 6 / 9 / 12）电影感 2.5 秒登场横幅！
      const bossCfg = state.mode === 'full' ? getBossExamForDay(nextDay) : null;
      state.activeBoss = bossCfg;
      if (bossCfg) {
        state.bossBanner = { boss: bossCfg, remainMs: 2500, totalMs: 2500 };
        emitSfx('boss_horn');
        triggerScreenShake(state.v4Fx, 3.5, 160);
        pushTelemetryLog(`美食大考：${bossCfg.name}开启!`);
        emitEvent('boss_intro', { day: nextDay, bossId: bossCfg.id, name: bossCfg.name });
      } else {
        state.bossBanner = null;
      }
    }
    state.dayEventBannerSec = 4.2;
    state.dayCriticsSpawned = 0;
    state.dayCombosSpawned = 0;
    state.dailyGoal = createDailyGoalState(nextDay, state.nightEvent);
    state.trashMode = false;
    state.trashHintSec = 0;
    state.activeAdId = null;
    state.dayFlowBonus = 0;
    state.dayVipBonus = 0;
    state.lastPlayerActionSec = state.timeSec;
    if (!state.fedToday || state.fedToday.day !== nextDay) {
      state.fedToday = { day: nextDay, count: 0, ids: [] };
    }
    if (!state.isDailyChallenge) {
      if (state.sourcingBoughtDay !== nextDay) {
        state.sourcingRefreshCount = 0;
        rollSourcingOffers();
      }
      // 昨日购买的鲜货 Buff 跨天过期（本日新买的保留生效！）
      if (state.sourcingBuff && state.sourcingBuff.day && state.sourcingBuff.day < nextDay) {
        state.sourcingBuff = null;
      }
    }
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
    if (state.isDailyChallenge) {
      spawnGuest(null, null, 0);
      spawnGuest(null, null, 1);
      state.scriptedStage = 3;
      state.spawnTimerMs = 1500;
    } else if (nextDay === 1) {
      const firstDrink = (state.equippedDrinks && state.equippedDrinks[0]) || 'drink_tea';
      spawnGuest('cust_diver', firstDrink, 0);
      state.scriptedStage = 1;
    } else {
      spawnGuest(null, null, 0);
      state.scriptedStage = 3;
      state.spawnTimerMs = 1500;
    }
    pushTelemetryLog(
      state.isDailyChallenge
        ? `每日挑战 [${state.dailyDateKey}] 开赛!`
        : `第${state.day}天营业开始 · ${state.nightEvent.name}`
    );
    emitEvent('day_start', {
      day: state.day,
      nightEvent: state.nightEvent.id,
      dailyGoal: state.dailyGoal.title,
      isDailyChallenge: state.isDailyChallenge,
      bossId: state.activeBoss ? state.activeBoss.id : null,
    });
  }

  function finishDailyChallenge() {
    const dateKey = state.dailyDateKey || getTodayDateKey();
    const score = Math.max(0, Math.floor(state.dayCoins || 0));
    const rank = getDailyRank(score);
    const prev = state.dailyBestHistory && state.dailyBestHistory[dateKey];
    const isNewBest = !prev || score > (prev.score || 0);
    const bestRec = isNewBest
      ? {
          score,
          rank,
          served: state.dayServed,
          perfectDrinks: state.dayPerfectDrinks,
          maxCombo: state.dayMaxCombo,
        }
      : prev;
    if (!state.dailyBestHistory || typeof state.dailyBestHistory !== 'object') {
      state.dailyBestHistory = {};
    }
    state.dailyBestHistory[dateKey] = bestRec;
    if (state.campaignBackup) {
      state.campaignBackup.dailyBestHistory = { ...state.dailyBestHistory };
    }
    state.dailyLastResult = {
      dateKey,
      score,
      rank,
      served: state.dayServed,
      perfectDrinks: state.dayPerfectDrinks,
      maxCombo: state.dayMaxCombo,
      isNewBest,
      bestScore: bestRec.score,
      districtId: state.currentDistrict,
      nightEventName: state.nightEvent ? state.nightEvent.name : '',
    };
    state.pouring.active = false;
    state.pouring.cheersMode = false;
    state.rushEvent = null;
    state.trashMode = false;
    state.feverReady = false;
    state.feverActive = false;
    state.feverRemainMs = 0;
    setPhase('daily_report');
    emitSfx('finish');
    emitSfx('combo_fanfare', { combo: 5 });
    pushTelemetryLog(`每日挑战结算 ¥${score} [${rank}级]!`);
    persistProgress({ critical: true, reason: 'daily_challenge_complete' });
    emitEvent('daily_challenge_complete', { ...state.dailyLastResult });
  }

  function startDailyChallenge(dateKey) {
    const key = String(dateKey || getTodayDateKey()).trim();
    if (!state.isDailyChallenge) {
      state.campaignBackup = exportProgress();
    }
    const spec = getDailyChallengeSpec(key);
    state.isDailyChallenge = true;
    state.dailyDateKey = spec.dateKey;
    state.dailySpec = spec;
    state.dailyLastResult = null;
    state.shopTier = 2; // 4席4灶3员工爽快满配
    state.upgrades = { stove: 2, jars: 2, dispenser: 2, curtain: 2, stools: 2, cookware: 2 };
    state.unlockedDrinks = DRINKS.map((d) => d.id);
    state.equippedDrinks = [...spec.equippedDrinks];
    state.drinkLevels = createDefaultDrinkLevels();
    for (let i = 0; i < DRINKS.length; i++) state.drinkLevels[DRINKS[i].id] = 2;
    state.unlockedDishes = Array.from(new Set([...DEFAULT_UNLOCKED_DISHES, ...spec.menuDishes]));
    state.activeMenuDishes = [...spec.menuDishes];
    state.signatureDishes = [spec.menuDishes[0]];
    state.signatureDishId = spec.menuDishes[0];
    state.currentDistrict = spec.districtId;
    if (!state.unlockedDistricts.includes(spec.districtId)) {
      state.unlockedDistricts = Array.from(new Set([...state.unlockedDistricts, spec.districtId]));
    }
    const buffDef = SOURCING_BUFF_MAP[spec.sourcingBuffId] || SOURCING_BUFFS[0];
    state.sourcingBuff = { id: buffDef.id, name: buffDef.name, day: spec.dayDifficulty };
    state.hiredStaff = [
      { id: 'staff_xiaomei', level: 3, assigned: true, assignedOrder: nextAssignSeq++ },
      { id: 'staff_aqiang', level: 3, assigned: true, assignedOrder: nextAssignSeq++ },
    ];
    state.coins = 0;
    syncShopCapacity();
    lastLayout = null;
    clearLayoutCache();
    startDay(spec.dayDifficulty, true);
    const dist = getCurrentDistrictCfg();
    emitEvent('district_change', { districtId: dist.id, bgKey: dist.bgKey, unlocked: false });
    emitEvent('daily_challenge_start', { dateKey: spec.dateKey, seed: spec.seed, spec: { ...spec } });
    return { handled: true, action: 'daily_challenge_start', detail: { dateKey: spec.dateKey, seed: spec.seed } };
  }

  function exitDailyChallenge() {
    if (!state.isDailyChallenge) return { handled: false, action: null };
    const latestHistory = { ...(state.dailyBestHistory || {}) };
    const keepShopName = state.customShopName;
    const keepChefName = state.chefName;
    const keepMuted = state.muted;
    const keepLowPower = state.lowPowerMode;
    const keepWok = state.manualWokFlip;
    const keepKeyHints = state.settings.showKeyHints;
    const backup = state.campaignBackup;

    state.isDailyChallenge = false;
    state.dailyDateKey = null;
    state.dailySpec = null;
    state.dailyLastResult = null;
    state.campaignBackup = null;

    if (backup) {
      importProgress(backup);
    }
    state.dailyBestHistory = latestHistory;
    state.customShopName = keepShopName;
    state.chefName = keepChefName;
    state.muted = keepMuted;
    state.lowPowerMode = keepLowPower;
    state.settings.lowPowerMode = keepLowPower;
    state.manualWokFlip = keepWok;
    state.settings.manualWokFlip = keepWok;
    state.settings.showKeyHints = keepKeyHints;

    lastLayout = null;
    clearLayoutCache();
    startDay(state.day, true);
    const dist = getCurrentDistrictCfg();
    emitEvent('district_change', { districtId: dist.id, bgKey: dist.bgKey, unlocked: false });
    emitEvent('daily_challenge_exit', { day: state.day });
    return { handled: true, action: 'daily_challenge_exit', detail: { day: state.day } };
  }

  function finishDayToSummary() {
    if (state.isDailyChallenge) {
      finishDailyChallenge();
      return;
    }
    const dayCfg = getDayCfg();
    setPhase('day_summary');
    state.pouring.active = false;
    state.pouring.cheersMode = false;
    state.rushEvent = null;
    state.trashMode = false;
    state.feverReady = false;
    state.feverActive = false;
    state.feverRemainMs = 0;
    state.feverCooldownMs = 0;
    state.bossBanner = null;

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

    // 1b. 4 幕剧情 BOSS 考判定与丰厚首通奖励（Day 3/6/9/12）
    const boss = state.activeBoss;
    let triggerVictory = false;
    if (boss) {
      const bossPassed = state.dayCoins >= dayCfg.targetCoins;
      const firstClear = bossPassed && !state.clearedBossDays.includes(boss.day);
      let bossReward = 0;
      if (bossPassed) {
        if (firstClear) {
          state.clearedBossDays.push(boss.day);
          state.clearedBossDays.sort((a, b) => a - b);
          bossReward = boss.firstClearReward || 0;
          state.coins += bossReward;
          state.totalCoins += bossReward;
          state.dayCoins += bossReward;
          state.dayTips += bossReward;
        }
        triggerScreenShake(state.v4Fx, 4.5, 170);
        emitSfx('combo_fanfare', { combo: 6 });
        pushTelemetryLog(`美食大考过关：${boss.name}${firstClear ? ` +¥${bossReward}!` : '!'}`);
        emitEvent('boss_cleared', { day: boss.day, bossId: boss.id, firstClear, reward: bossReward });
        if (boss.isFinale) {
          state.campaignVictoryUnlocked = true;
          triggerVictory = true;
        }
      } else {
        emitEvent('boss_failed', { day: boss.day, bossId: boss.id, dayCoins: state.dayCoins, targetCoins: dayCfg.targetCoins });
      }
      state.lastBossResult = { boss, cleared: bossPassed, firstClear, reward: bossReward };
    }

    // 2. 真实每日打烊收支账本：营业毛利 + 小费/支线奖 - 上岗员工日薪（保底不扣成负债）
    const wageDue = computeScheduledDailyWage();
    const maxSafeDeduct = Math.min(state.coins, state.dayCoins);
    const wagePaid = Math.min(wageDue, maxSafeDeduct);
    state.coins = Math.max(0, state.coins - wagePaid);
    state.dayWageDue = wageDue;
    state.dayWagePaid = wagePaid;
    state.dayNetProfit = Math.max(0, state.dayCoins - wagePaid);
    if (state.dayCoins > (state.bestSingleDayRevenue || 0)) {
      state.bestSingleDayRevenue = state.dayCoins;
    }

    // 2b. 老店派驻员工分红结算（累计至 pendingBranchDividend，支持在分店页/账本一键收租！）
    sanitizeStationedStaff();
    let branchDividend = 0;
    for (const [dId, staffIds] of Object.entries(state.stationedStaff || {})) {
      if (!Array.isArray(staffIds) || dId === state.currentDistrict) continue;
      for (let i = 0; i < staffIds.length; i++) {
        const h = state.hiredStaff.find((x) => x.id === staffIds[i]);
        const def = STAFF_MAP[staffIds[i]];
        if (h && def) {
          branchDividend += computeSingleStaffBranchDividend(def, h.level, dId);
        }
      }
    }
    state.lastDayBranchDividend = branchDividend;
    if (branchDividend > 0) {
      state.pendingBranchDividend = (state.pendingBranchDividend || 0) + branchDividend;
    }

    const stars = state.dayCoins >= dayCfg.targetCoins * 1.35 ? 3 : state.dayCoins >= dayCfg.targetCoins ? 2 : 1;
    const prevStars = state.dayStars[String(state.day)] || 0;
    if (stars > prevStars) state.dayStars[String(state.day)] = stars;
    // 三星大卖赠送 +1 秘传残页
    if (stars >= 3) {
      state.chefPages = (state.chefPages || 0) + 1;
    }

    // 3. 无限关卡解锁：打完任意一天自动解锁下一天（1→2→3→...→50+ 永不卡关！）
    if (state.day + 1 > state.unlockedDay) {
      state.unlockedDay = state.day + 1;
    }
    state.summaryTargetDay = state.day + 1;

    emitSfx('finish');
    persistProgress({ critical: true, reason: 'day_complete' });
    emitEvent('leaderboard_submit', buildLeaderboardSubmitPayload());
    emitEvent('day_complete', {
      day: state.day,
      dayCoins: state.dayCoins,
      dayBaseRevenue: state.dayBaseRevenue,
      dayTips: state.dayTips,
      dayGoalBonus: goalBonus,
      dayWageDue: wageDue,
      dayWagePaid: wagePaid,
      dayNetProfit: state.dayNetProfit,
      branchDividend,
      stars,
      unlockedDay: state.unlockedDay,
      dayServed: state.dayServed,
      dayPerfectDrinks: state.dayPerfectDrinks,
      dayMaxCombo: state.dayMaxCombo,
      bossResult: state.lastBossResult,
    });

    // 通关 Day 12 终幕大考：自动进入像素烟花「食神通关庆典」并开放大师无尽！
    if (triggerVictory) {
      openVictoryCelebration();
      emitEvent('campaign_victory', { day: state.day, bestSingleDayRevenue: state.bestSingleDayRevenue, clearedBossDays: [...state.clearedBossDays] });
    }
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
      if (g && g.status === 'waiting') {
        const pending = getGuestPendingItems(g);
        const ready = pending.find(
          (itemId) =>
            getDishDef(itemId) &&
            !isSeatOrderItemBeingServed(i, itemId) &&
            state.stoves.some((s) => s.status === 'ready' && s.dishId === itemId)
        );
        if (ready) {
          const r = findHitbox(`seat_${i}`);
          if (r) return { action: 'serve', hitboxId: r.id, label: '点客上餐', rect: r };
        }
      }
    }

    for (let i = 0; i < state.seats.length; i++) {
      const g = state.seats[i].guest;
      if (!g || g.status !== 'waiting') continue;
      const pending = getGuestPendingItems(g);
      for (let pi = 0; pi < pending.length; pi++) {
        const item = getOrderItemDef(pending[pi]);
        if (!item) continue;
        if (item.kind === 'drink' && !profile.autoRefillKeg && (state.stock.keg || 0) <= 0 && !isRefilling('keg')) {
          const r = findHitbox('btn_refill_keg');
          if (r) return { action: 'refill', hitboxId: r.id, label: '点换茶桶', rect: r };
        }
        if (item.kind === 'dish') {
          const alreadyStarted = state.stoves.some((s) => s.status !== 'idle' && s.dishId === item.id);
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
    }

    if (!state.pouring.active && (profile.autoRefillKeg || (state.stock.keg || 0) > 0)) {
      for (let i = 0; i < state.seats.length; i++) {
        const g = state.seats[i].guest;
        if (!g || g.status !== 'waiting') continue;
        const pending = getGuestPendingItems(g);
        for (let pi = 0; pi < pending.length; pi++) {
          const item = getOrderItemDef(pending[pi]);
          if (item && item.kind === 'drink' && !isSeatOrderItemBeingServed(i, item.id)) {
            const r = findHitbox(`btn_${item.id}`);
            if (r) return { action: 'drink', hitboxId: r.id, label: item.guideTag, rect: r };
          }
        }
      }
    }

    for (let i = 0; i < state.seats.length; i++) {
      const g = state.seats[i].guest;
      if (!g || g.status !== 'waiting') continue;
      const pending = getGuestPendingItems(g);
      for (let pi = 0; pi < pending.length; pi++) {
        const item = getOrderItemDef(pending[pi]);
        if (item && item.kind === 'dish') {
          const hasAllStock = item.ingredients.every((mId) => (state.stock[mId] || 0) > 0);
          const started = state.stoves.some((s) => s.status !== 'idle' && s.dishId === item.id);
          if (hasAllStock && !started && state.stoves.some((s) => s.status === 'idle')) {
            const r = findHitbox(`btn_${item.id}`);
            if (r) return { action: 'dish', hitboxId: r.id, label: item.guideTag, rect: r };
          }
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

    const dtSec = clampedMs / 1000;

    // 按钮按压回弹手感（轻度 UI 视觉回弹，不触碰任何游戏内计时器！）
    if (hasBtnPresses) {
      let anyPress = false;
      for (const k in state.btnPresses) {
        state.btnPresses[k] -= dtSec;
        if (state.btnPresses[k] <= 0) {
          delete state.btnPresses[k];
        } else {
          anyPress = true;
        }
      }
      hasBtnPresses = anyPress;
    }

    // 暂停 / 设置 / 公告 / 晒图 / 荣誉榜 / 手账 / 工作台调整状态：彻底冻结全部营业计时器、顾客耐心、烹制、补料、狂热与员工 AI！
    if (
      state.phase === 'paused' ||
      state.phase === 'settings' ||
      state.phase === 'update_notice' ||
      state.phase === 'leaderboard' ||
      state.phase === 'journal'
    ) {
      return;
    }
    if (state.phase === 'layout_editor' || state.phase === 'photo' || state.phase === 'victory_celebration' || state.phase === 'daily_report') {
      state.timeSec += dtSec;
      const fxLayout = getLayout();
      updateV4Fx(state.v4Fx, state, clampedMs, viewportW, fxLayout.diningY, fxLayout.counterY);
      return;
    }

    state.tickCount += 1;
    state.timeSec += dtSec;

    // v4.0 实时天气、物理飞币弧线、微震屏与 BOSS 横幅推进
    const curLayout = getLayout();
    updateV4Fx(state.v4Fx, state, clampedMs, viewportW, curLayout.diningY, curLayout.counterY);
    if (state.bossBanner) {
      state.bossBanner.remainMs -= clampedMs;
      if (state.bossBanner.remainMs <= 0) {
        state.bossBanner = null;
      }
    }

    // v4.0 按住倒酒（Hold-to-Pour >= 220ms 自动起倒，松手即停！）
    const hd = state.gesture && state.gesture.holdDrink;
    if (state.phase === 'playing' && hd && hd.pending && !hd.pouringStarted) {
      hd.holdMs += clampedMs;
      if (hd.holdMs >= 220) {
        hd.pouringStarted = true;
        if (!state.pouring.active && hd.drinkId) {
          const res = startDrinkPour(hd.drinkId);
          if (res && res.action === 'pour_start') {
            state.pouring.holdMode = true;
          } else {
            hd.pending = false;
            hd.pouringStarted = false;
          }
        }
      }
    }

    if (state.trashHintSec > 0) {
      state.trashHintSec = Math.max(0, state.trashHintSec - dtSec);
    }
    if (state.plaqueFlashSec > 0) {
      state.plaqueFlashSec = Math.max(0, state.plaqueFlashSec - dtSec);
    }

    if (hasBtnFlashes) {
      let anyFlash = false;
      for (const k in state.btnFlashes) {
        state.btnFlashes[k] -= dtSec;
        if (state.btnFlashes[k] <= 0) {
          delete state.btnFlashes[k];
        } else {
          anyFlash = true;
        }
      }
      hasBtnFlashes = anyFlash;
    }

    // 零 GC 粒子更新 + swap-remove 回收到对象池
    const particles = state.particles;
    let pIdx = 0;
    while (pIdx < particles.length) {
      const pt = particles[pIdx];
      pt.life -= dtSec;
      if (pt.life <= 0) {
        recycleParticle(pt);
        const last = particles.length - 1;
        if (pIdx < last) particles[pIdx] = particles[last];
        particles.length = last;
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
      pIdx += 1;
    }

    // 零 GC 漂浮提示更新 + 原地保序紧凑回收到对象池
    const popups = state.popups;
    let popWrite = 0;
    for (let i = 0; i < popups.length; i++) {
      const pop = popups[i];
      pop.life -= dtSec;
      pop.y += pop.vy * dtSec;
      if (pop.life <= 0) {
        recyclePopup(pop);
      } else {
        popups[popWrite++] = pop;
      }
    }
    popups.length = popWrite;

    if (state.phase !== 'playing') return;

    // 营业中每 15 秒触发一次轻量存档检查点（防异常闪退丢档！）
    state.checkpointTimerMs = (state.checkpointTimerMs || 0) + clampedMs;
    if (state.checkpointTimerMs >= CHECKPOINT_INTERVAL_MS) {
      state.checkpointTimerMs = 0;
      persistProgress({ critical: false, reason: 'periodic_15s' });
    }

    state.dayElapsedSec += dtSec;
    if (state.dayEventBannerSec > 0) {
      state.dayEventBannerSec = Math.max(0, state.dayEventBannerSec - dtSec);
    }
    const dayCfg = getDayCfg();
    const ev = state.nightEvent || getNightEventForDay(state.day);

    // 门口递试吃 / 敲钟拉客冷却递减
    if ((state.sampleCooldownMs || 0) > 0) {
      state.sampleCooldownMs = Math.max(0, state.sampleCooldownMs - clampedMs);
    }
    if ((state.bellCooldownMs || 0) > 0) {
      state.bellCooldownMs = Math.max(0, state.bellCooldownMs - clampedMs);
    }

    // 深夜 15 秒突发名场面（第 2 天起，48s~72s 内完整版每晚随机触发 1 场！）
    if (
      state.mode === 'full' &&
      state.day >= RUSH_EVENT_CONFIG.minDay &&
      !state.rushEventTriggeredToday &&
      !state.rushEvent &&
      state.dayElapsedSec >= (state.rushEventTriggerSec || 54) &&
      state.dayElapsedSec <= 72
    ) {
      triggerRushEvent();
    }
    if (state.rushEvent) {
      state.rushEvent.remainMs -= clampedMs;
      if (state.rushEvent.remainMs <= 0) {
        if (state.rushEvent.type === 'cheers_party' && state.pouring.active && state.pouring.cheersMode) {
          state.pouring.active = false;
          state.pouring.cheersMode = false;
        }
        emitEvent('rush_event_timeout', { type: state.rushEvent.type });
        state.rushEvent = null;
      }
    }

    // 夜景氛围粒子装潢（严守 MAX_PARTICLES <= 36 预算，仅在上方夜景区域轻柔飘动）
    const ambItem = state.decorEquipped && DECOR_ITEM_MAP[state.decorEquipped.ambience];
    if (ambItem && ambItem.particleColor && state.particles.length < MAX_PARTICLES - 10) {
      state.ambienceParticleTimerMs = (state.ambienceParticleTimerMs || 0) + clampedMs;
      const ambInterval = state.lowPowerMode ? 1100 : 520;
      if (state.ambienceParticleTimerMs >= ambInterval) {
        state.ambienceParticleTimerMs = 0;
        const aLayout = getLayout();
        const ax = aLayout.box.left + nextRand(state) * aLayout.sw;
        const ay = aLayout.diningY + nextRand(state) * Math.max(24, aLayout.counterY - aLayout.diningY - 36);
        addParticles(ax, ay, 1, {
          color: ambItem.particleColor,
          size: ambItem.id === 'amb_neon_rain' ? 3 : 4,
          speed: ambItem.id === 'amb_neon_rain' ? 45 : 14,
          gravity: ambItem.id === 'amb_neon_rain' ? 120 : ambItem.id === 'amb_firefly' ? -12 : 18,
          life: 1.4,
        });
      }
    }

    // 满堂红狂热倒计时 + 12 秒狂热冷却期（冷却期内不累计新狂热能量！）
    if (state.feverActive) {
      state.feverRemainMs -= clampedMs;
      if (state.feverRemainMs <= 0) {
        state.feverActive = false;
        state.feverReady = false;
        state.feverRemainMs = 0;
        state.feverExtendedMs = 0;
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

    const nextWaveIdx = getWavePhaseIndex(state.dayElapsedSec);
    const wavePhase = WAVE_PHASES[nextWaveIdx];
    if (nextWaveIdx !== state.waveIndex) {
      state.waveIndex = nextWaveIdx;
      addKitchenBannerPopup(
        wavePhase.id === 'midnight_peak' ? '深夜爆单潮来袭!' : wavePhase.id === 'lull' ? '客流波谷 · 趁空补料' : `${wavePhase.name}!`,
        wavePhase.badgeColor,
        true,
        1.5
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
      let occupiedCount = 0;
      for (let oi = 0; oi < state.seats.length; oi++) {
        if (state.seats[oi].guest) occupiedCount += 1;
      }
      const effPairChance = (wavePhase.pairChance || 0) * (typeof dayCfg.pairScale === 'number' ? dayCfg.pairScale : 1);
      if (state.spawnTimerMs <= 0) {
        const spawned = spawnGuest();
        if (spawned && effPairChance > 0 && nextRand(state) < effPairChance) {
          spawnGuest();
        }
        const flowScale = (1 + (state.dayFlowBonus || 0) + (state.shopTier >= 2 ? 0.12 : 0)) * (ev.flowScale || 1) * (state.activeBoss && state.activeBoss.speedScale ? state.activeBoss.speedScale : 1);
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

    // 4. 多灶台烹制推进（猛火颠勺可选 + 蓝焰金灶 2× 速 + 关东煮/寿喜锅一锅三捞 + 黄金火候，绝不糊锅！）
    state.ambientTimerMs += clampedMs;
    const ambientInterval = state.lowPowerMode ? 520 : 260;
    const emitAmbient = state.ambientTimerMs >= ambientInterval;
    if (emitAmbient) state.ambientTimerMs = 0;

    const layout = getLayout();
    const srcBuff = getActiveSourcingBuff();
    const feverCookMult = state.feverActive ? FEVER_CONFIG.cookSpeedMult : 1;
    for (let i = 0; i < state.stoves.length; i++) {
      const st = state.stoves[i];
      if (st.flareActive) {
        st.flareRemainMs = Math.max(0, (st.flareRemainMs || 0) - clampedMs);
        if (st.flareRemainMs <= 0) {
          st.flareActive = false;
          st.flareTaps = 0;
          if (state.rushEvent && state.rushEvent.type === 'blue_flame') {
            state.rushEvent = null;
          }
        }
      }
      if ((st.blueFlameMs || 0) > 0) {
        st.blueFlameMs = Math.max(0, st.blueFlameMs - clampedMs);
      }
      if ((st.ladleCooldownMs || 0) > 0) {
        st.ladleCooldownMs = Math.max(0, st.ladleCooldownMs - clampedMs);
      }

      if (st.status === 'cooking') {
        const blueMult = (st.blueFlameMs || 0) > 0 ? RUSH_EVENT_CONFIG.blueFlame.speedMult : 1;
        st.elapsedMs += clampedMs * feverCookMult * blueMult;
        st.progress = clamp(st.elapsedMs / st.durationMs, 0, 1);

        // 猛火颠勺窗口（严格尊重 settings.manualWokFlip：关闭时绝不触发翻面提示！）
        const cookDish = getDishDef(st.dishId);
        const canWokFlip = Boolean(
          state.manualWokFlip &&
          cookDish &&
          cookDish.appliance !== 'fx_oden_pot' &&
          !st.wokFlipped &&
          !st.wokFlipMissed
        );
        if (canWokFlip) {
          if (!st.flipReady && st.progress >= WOK_FLIP_CONFIG.minProgress && st.progress <= WOK_FLIP_CONFIG.maxProgress) {
            st.flipReady = true;
            st.flipWindowMs = state.feverActive ? WOK_FLIP_CONFIG.feverWindowMs : WOK_FLIP_CONFIG.windowMs;
            if (!state.wokFlipHintShown) {
              state.wokFlipHintShown = true;
              addKitchenBannerPopup('点灶翻面爆锅气! 可在设置关闭', PALETTE.gold, false, 2.2);
            }
          } else if (st.flipReady) {
            st.flipWindowMs = Math.max(0, (st.flipWindowMs || 0) - clampedMs);
            if (st.flipWindowMs <= 0 || st.progress >= 0.96) {
              st.flipReady = false;
              st.wokFlipMissed = true;
            }
          }
        } else {
          st.flipReady = false;
          st.flipWindowMs = 0;
        }

        if (emitAmbient && layout.stoves[i]) {
          const sr = layout.stoves[i];
          addParticles(sr.x + sr.w * 0.5, sr.y + sr.h * 0.35, 1, {
            color: (st.blueFlameMs || 0) > 0 ? PALETTE.cyan : state.feverActive ? PALETTE.gold : nextRand(state) > 0.4 ? '#fff4d6' : PALETTE.emberOrange,
            size: 4,
            speed: 24,
            gravity: -35,
            life: 0.6,
          });
        }
        if (st.elapsedMs >= st.durationMs) {
          st.status = 'ready';
          st.progress = 1;
          st.flipReady = false;
          st.flipWindowMs = 0;
          st.readyElapsedMs = 0;
          const isOdenPot = Boolean(cookDish && cookDish.multiServings > 1);
          st.servingsLeft = isOdenPot ? cookDish.multiServings : 1;
          st.maxServings = st.servingsLeft;
          st.ladleCooldownMs = 0;
          const wagyuGolden = Boolean(
            srcBuff &&
            Array.isArray(srcBuff.autoGoldenCuisines) &&
            cookDish &&
            srcBuff.autoGoldenCuisines.includes(cookDish.cuisine)
          );
          if (st.hasWokHei) {
            st.goldenRemainMs = WOK_FLIP_CONFIG.wokHeiGoldenWindowMs;
          } else if (isOdenPot) {
            st.goldenRemainMs = ODEN_POT_CONFIG.goldenWindowMs;
          } else if ((st.blueFlameMs || 0) > 0 || wagyuGolden) {
            st.goldenRemainMs = WOK_FLIP_CONFIG.wokHeiGoldenWindowMs;
          } else {
            st.goldenRemainMs = GOLDEN_COOK_CONFIG.windowMs + (cookDish && cookDish.isCustomLab && cookDish.perk === 'golden' ? 1500 : 0);
          }
          emitSfx('bell');
          if (layout.stoves[i]) {
            const sr = layout.stoves[i];
            addParticles(sr.x + sr.w * 0.5, sr.y + sr.h * 0.3, 5, {
              spriteKey: 'fx_star',
              size: 13,
              speed: 75,
              gravity: 30,
              life: 0.6,
            });
          }
          emitEvent('dish_ready', {
            stoveIndex: i,
            dishId: st.dishId,
            goldenWindowMs: st.goldenRemainMs,
            hasWokHei: st.hasWokHei,
            servingsLeft: st.servingsLeft,
          });
        }
      } else if (st.status === 'ready') {
        st.readyElapsedMs = (st.readyElapsedMs || 0) + clampedMs;
        if ((st.goldenRemainMs || 0) > 0) {
          st.goldenRemainMs = Math.max(0, st.goldenRemainMs - clampedMs);
        }
      }
    }

    // 5. 跑堂大厨移动与送餐结算（满堂红/锦鲤夜风期间疾跑提速！）
    const chef = state.chef;
    if (chef.deliveries.length > 0) {
      const task = chef.deliveries[0];
      chef.carryingOrderId = task.orderId;
      chef.targetXNorm = seatXNorm(task.seatIndex);
      const diff = chef.targetXNorm - chef.xNorm;
      const chefSprint = (state.feverActive ? 1.35 : 1.0) * (srcBuff && srcBuff.moveSpeedMult ? srcBuff.moveSpeedMult : 1.0);
      const runSpeed = 2.6 * chefSprint;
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

    // 计算魅力员工耐心减缓光环（零数组与零对象分配！）
    let charmDrainMult = 1.0;
    const hiredAll = state.hiredStaff;
    for (let i = 0; i < hiredAll.length; i++) {
      const h = hiredAll[i];
      if (!h.assigned) continue;
      const def = STAFF_MAP[h.id];
      if (!def) continue;
      const lv = Math.max(1, Math.min(MAX_STAFF_LEVEL, Math.floor(h.level || 1)));
      const charm = def.baseStats.charm + def.growth.charm * (lv - 1);
      if (charm >= 40) {
        charmDrainMult -= Math.min(0.14, (charm - 35) * 0.0022);
      }
    }
    charmDrainMult = clamp(charmDrainMult, 0.72, 1.0);

    // 5c. 门口排队区等待计时推进
    for (let i = 0; i < state.queue.length; i++) {
      state.queue[i].queueWaitMs = (state.queue[i].queueWaitMs || 0) + clampedMs;
    }

    // 6. 吧台顾客耐心推进（满堂红狂热期间耐心暂停下降！）、进食完成、留脏碗与排队入座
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
            state.feverReady = false;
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
          const servedDef = getOrderItemDef(g.orderId);
          const doubleChance = clamp((dayCfg.doubleOrderChance || 0) + (ev.doubleOrderBoost || 0), 0, 0.85);
          if (
            !g.hasOrderedSecond &&
            servedDef &&
            servedDef.kind === 'drink' &&
            doubleChance > 0 &&
            nextRand(state) < doubleChance
          ) {
            const activeMenuList = getActiveDishes();
            const dish = activeMenuList[Math.floor(nextRand(state) * activeMenuList.length)];
            g.orderId = dish.id;
            g.orders = [{ itemId: dish.id, satisfied: false }];
            g.isComboOrder = false;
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
    // BOSS 登场电影感横幅：轻点可立刻跳过（绝不卡死！）
    if (state.phase === 'playing' && state.bossBanner) {
      state.bossBanner = null;
      return { handled: true, action: 'boss_banner_skipped' };
    }
    const layout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    lastLayout = layout;

    // 晒图名片模式：优先判定「下载高清海报」按钮，其余轻点任意处返回！
    if (state.phase === 'photo') {
      const dlBtn = layout.modalBtns && layout.modalBtns.find((b) => b.kind === 'poster_download');
      if (dlBtn && inRect(x, y, dlBtn)) {
        return requestPosterDownload();
      }
      return handleClosePhoto();
    }

    for (let i = 0; i < layout.hitboxes.length; i++) {
      const hb = layout.hitboxes[i];
      if (!inRect(x, y, hb)) continue;

      // 触发按钮瞬时下沉手感（+2px 微沉 + 高光闪边，130ms 自动回弹！）
      state.btnPresses[hb.id] = 0.13;
      hasBtnPresses = true;

      // ========== 暂停 / 设置 / 公告 三分离独立入口与弹窗 ==========
      if (hb.kind === 'open_pause') {
        setPhase('paused');
        state.trashMode = false;
        emitSfx('clean');
        emitEvent('game_paused', { paused: true });
        return { handled: true, action: 'paused' };
      }
      if (hb.kind === 'pause_resume') {
        setPhase('playing');
        emitSfx('bell');
        emitEvent('game_paused', { paused: false });
        return { handled: true, action: 'resumed' };
      }
      if (hb.kind === 'open_settings') {
        state.settingsReturnPhase = state.phase === 'shop' ? 'shop' : state.phase === 'day_summary' ? 'day_summary' : 'playing';
        setPhase('settings');
        state.trashMode = false;
        emitSfx('clean');
        emitEvent('settings_opened', { open: true });
        return { handled: true, action: 'open_settings' };
      }
      if (hb.kind === 'close_settings') {
        setPhase(state.settingsReturnPhase || 'playing');
        emitSfx('bell');
        emitEvent('settings_opened', { open: false });
        return { handled: true, action: 'close_settings' };
      }
      if (hb.kind === 'pause_toggle_mute' || hb.kind === 'settings_toggle_mute') {
        state.muted = !state.muted;
        if (!state.muted) emitSfx('bell');
        persistProgress({ critical: true, reason: 'toggle_mute' });
        emitEvent('toggle_mute', { muted: state.muted });
        return { handled: true, action: 'toggle_mute', detail: { muted: state.muted } };
      }
      if (hb.kind === 'set_muted') {
        state.muted = Boolean(hb.targetId);
        if (!state.muted) emitSfx('bell');
        persistProgress({ critical: true, reason: 'toggle_mute' });
        emitEvent('toggle_mute', { muted: state.muted });
        return { handled: true, action: 'toggle_mute', detail: { muted: state.muted } };
      }
      if (hb.kind === 'pause_toggle_fps') {
        state.lowPowerMode = !state.lowPowerMode;
        state.settings.lowPowerMode = state.lowPowerMode;
        emitSfx('clean');
        addPopup(state.lowPowerMode ? '省电模式已开启' : '流畅画质已开启', viewportW * 0.5, viewportH * 0.24, PALETTE.cyan, false, { pill: true });
        persistProgress({ critical: true, reason: 'low_power_mode' });
        emitEvent('toggle_low_power', { lowPowerMode: state.lowPowerMode });
        return { handled: true, action: 'toggle_low_power', detail: { lowPowerMode: state.lowPowerMode } };
      }
      if (hb.kind === 'set_low_power') {
        const nextVal = Boolean(hb.targetId);
        state.lowPowerMode = nextVal;
        state.settings.lowPowerMode = nextVal;
        emitSfx('clean');
        persistProgress({ critical: true, reason: 'low_power_mode' });
        emitEvent('toggle_low_power', { lowPowerMode: state.lowPowerMode });
        return { handled: true, action: 'toggle_low_power', detail: { lowPowerMode: state.lowPowerMode } };
      }
      if (hb.kind === 'set_manual_wok_flip') {
        const nextVal = Boolean(hb.targetId);
        state.manualWokFlip = nextVal;
        state.settings.manualWokFlip = nextVal;
        if (!nextVal) {
          for (let si = 0; si < state.stoves.length; si++) {
            state.stoves[si].flipReady = false;
            state.stoves[si].flipWindowMs = 0;
          }
        }
        emitSfx('clean');
        addPopup(nextVal ? '猛火颠勺：亲手掌火已开启' : '猛火颠勺：保持原样不变', viewportW * 0.5, viewportH * 0.24, PALETTE.gold, false, { pill: true });
        persistProgress({ critical: true, reason: 'manual_wok_flip' });
        emitEvent('toggle_wok_flip', { manualWokFlip: state.manualWokFlip });
        return { handled: true, action: 'toggle_wok_flip', detail: { manualWokFlip: state.manualWokFlip } };
      }
      if (hb.kind === 'open_layout') {
        state.layoutReturnPhase = state.phase === 'settings' ? 'settings' : state.phase === 'shop' ? 'shop' : 'playing';
        setPhase('layout_editor');
        state.trashMode = false;
        emitSfx('bell');
        return { handled: true, action: 'open_layout' };
      }
      if (hb.kind === 'close_layout') {
        setPhase(state.layoutReturnPhase === 'settings' ? 'settings' : state.layoutReturnPhase === 'shop' ? 'shop' : 'playing');
        lastLayout = null;
        emitSfx('bell');
        return { handled: true, action: 'close_layout' };
      }
      if (hb.kind === 'set_layout_density') {
        if (['spacious', 'balanced', 'onehand'].includes(hb.targetId)) {
          state.layoutSettings = { ...sanitizeLayoutSettings(state.layoutSettings), deckDensity: hb.targetId };
          lastLayout = null;
          emitSfx('clean');
          persistProgress({ critical: true, reason: 'layout_settings' });
          emitEvent('layout_changed', { layoutSettings: { ...state.layoutSettings } });
          return { handled: true, action: 'layout_changed', detail: { ...state.layoutSettings } };
        }
      }
      if (hb.kind === 'set_layout_order') {
        if (['drinks_first', 'dishes_first'].includes(hb.targetId)) {
          state.layoutSettings = { ...sanitizeLayoutSettings(state.layoutSettings), sectionOrder: hb.targetId };
          lastLayout = null;
          emitSfx('clean');
          persistProgress({ critical: true, reason: 'layout_settings' });
          emitEvent('layout_changed', { layoutSettings: { ...state.layoutSettings } });
          return { handled: true, action: 'layout_changed', detail: { ...state.layoutSettings } };
        }
      }
      if (hb.kind === 'set_layout_trash') {
        if (['right', 'left'].includes(hb.targetId)) {
          state.layoutSettings = { ...sanitizeLayoutSettings(state.layoutSettings), trashSide: hb.targetId };
          lastLayout = null;
          emitSfx('clean');
          persistProgress({ critical: true, reason: 'layout_settings' });
          emitEvent('layout_changed', { layoutSettings: { ...state.layoutSettings } });
          return { handled: true, action: 'layout_changed', detail: { ...state.layoutSettings } };
        }
      }
      if (hb.kind === 'reset_layout') {
        state.layoutSettings = { ...DEFAULT_LAYOUT_SETTINGS };
        lastLayout = null;
        emitSfx('bell');
        addPopup('已恢复默认布局', viewportW * 0.5, viewportH * 0.44, PALETTE.mint, false, { pill: true });
        persistProgress({ critical: true, reason: 'layout_settings' });
        emitEvent('layout_changed', { layoutSettings: { ...state.layoutSettings } });
        return { handled: true, action: 'layout_reset', detail: { ...state.layoutSettings } };
      }
      if (hb.kind === 'open_notice') {
        state.noticeReturnPhase = state.phase === 'shop' ? 'shop' : state.phase === 'day_summary' ? 'day_summary' : 'playing';
        state.noticeTabIndex = 0;
        state.noticeAutoOpened = false;
        setPhase('update_notice');
        emitSfx('bell');
        return { handled: true, action: 'open_notice' };
      }
      if (hb.kind === 'notice_tab') {
        state.noticeTabIndex = clamp(Math.floor(hb.targetId || 0), 0, UPDATE_NOTES.length - 1);
        emitSfx('clean');
        return { handled: true, action: 'notice_tab', detail: state.noticeTabIndex };
      }
      if (hb.kind === 'confirm_notice') {
        const versionChanged = state.lastSeenVersion !== APP_VERSION;
        state.lastSeenVersion = APP_VERSION;
        state.noticeAutoOpened = false;
        setPhase(state.noticeReturnPhase || 'playing');
        emitSfx('bell');
        persistProgress({ critical: true, reason: 'notice_seen' });
        emitEvent('notice_confirmed', { version: APP_VERSION, firstSeen: versionChanged });
        return { handled: true, action: 'notice_confirmed', detail: { version: APP_VERSION } };
      }
      if (hb.kind === 'pause_restart_day') {
        startDay(state.day, true);
        emitSfx('bell');
        return { handled: true, action: 'restart_day', detail: state.day };
      }

      // ========== 局内自控满堂红大招 + 门口互动 ==========
      if (hb.kind === 'trigger_fever') {
        if (state.feverReady && !state.feverActive) {
          triggerFeverNow();
          return { handled: true, action: 'fever_triggered' };
        }
        return { handled: false, action: null };
      }
      if (hb.kind === 'doorway_action') {
        return handleDoorwayTap();
      }

      // ========== 晒图名片 / 荣誉榜 / 食客手账卡 ==========
      if (hb.kind === 'open_photo') {
        return handleOpenPhoto();
      }
      if (hb.kind === 'close_photo') {
        return handleClosePhoto();
      }
      if (hb.kind === 'open_leaderboard') {
        return handleOpenLeaderboard(hb.targetId);
      }
      if (hb.kind === 'close_leaderboard') {
        setPhase(state.leaderboardReturnPhase || 'playing');
        emitSfx('clean');
        return { handled: true, action: 'close_leaderboard' };
      }
      if (hb.kind === 'leaderboard_tab') {
        return handleSwitchLeaderboardTab(hb.targetId);
      }
      if (hb.kind === 'cycle_avatar') {
        return handleCycleAvatar(hb.targetId || 1);
      }
      if (hb.kind === 'submit_leaderboard') {
        return handleSubmitLeaderboard();
      }
      if (hb.kind === 'open_journal') {
        return handleOpenJournal(hb.targetId);
      }
      if (hb.kind === 'close_journal') {
        setPhase(state.journalReturnPhase || 'shop');
        emitSfx('clean');
        return { handled: true, action: 'close_journal' };
      }
      if (hb.kind === 'feed_customer') {
        return handleFeedCustomer(hb.targetId);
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
        setPhase('shop');
        state.trashMode = false;
        const badge = getGrowthBadgeInfo(state);
        const validTabs = ['expand', 'staff', 'dishes', 'drinks', 'lab', 'dex', 'sourcing', 'decor', 'branches', 'days'];
        if (hb.targetId && validTabs.includes(hb.targetId)) {
          state.shopTab = hb.targetId;
        } else if (badge.show && validTabs.includes(badge.tab)) {
          state.shopTab = badge.tab;
        }
        emitSfx('bell');
        return { handled: true, action: 'open_shop', detail: state.shopTab };
      }
      if (hb.kind === 'close_shop') {
        setPhase(state.shopReturnPhase || 'playing');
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
      if (hb.kind === 'decor_slot') {
        if (DECOR_SLOTS.some((s) => s.id === hb.targetId)) {
          state.decorSlotFilter = hb.targetId;
          emitSfx('clean');
          return { handled: true, action: 'decor_slot', detail: state.decorSlotFilter };
        }
      }
      if (hb.kind === 'buy_equip_decor') {
        return handleBuyOrEquipDecor(hb.targetId);
      }
      if (hb.kind === 'step_plaque') {
        const p = hb.targetId || {};
        return handleStepPlaque(p.part, p.delta);
      }
      if (hb.kind === 'buy_sourcing') {
        return handleBuySourcingCrate(hb.targetId);
      }
      if (hb.kind === 'refresh_sourcing') {
        return handleRefreshSourcing();
      }
      if (hb.kind === 'upgrade_gold_star') {
        return handleUpgradeGoldStar(hb.targetId);
      }
      if (hb.kind === 'select_district') {
        return handleUnlockOrSwitchDistrict(hb.targetId);
      }
      if (hb.kind === 'branch_pick_focus') {
        state.branchSelectedId = hb.targetId;
        emitSfx('clean');
        return { handled: true, action: 'branch_focus', detail: hb.targetId };
      }
      if (hb.kind === 'station_staff') {
        const p = hb.targetId || {};
        return handleStationStaff(p.districtId, p.staffId);
      }
      if (hb.kind === 'unstation_staff') {
        const p = hb.targetId || {};
        return handleUnstationStaff(p.districtId, p.staffId);
      }
      if (hb.kind === 'claim_branch_dividend') {
        return handleClaimBranchDividend();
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
      if (hb.kind === 'set_signature_dish') {
        return handleSetSignatureDish(hb.targetId);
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
      // ========== v4.0 5 饮品 / 研发台 / 自定义命名 / 通关庆典 / 今日挑战 / 海报下载 ==========
      if (hb.kind === 'unlock_drink') {
        return handleUnlockDrink(hb.targetId);
      }
      if (hb.kind === 'upgrade_drink') {
        return handleUpgradeDrink(hb.targetId);
      }
      if (hb.kind === 'equip_drink') {
        const p = hb.targetId;
        if (p && typeof p === 'object') return handleEquipDrink(p.drinkId, p.slotIndex);
        return handleEquipDrink(p);
      }
      if (hb.kind === 'lab_select_base') {
        if (LAB_BASE_MAP[hb.targetId]) {
          state.labSelection.baseId = hb.targetId;
          emitSfx('clean');
          return { handled: true, action: 'lab_select_base', detail: hb.targetId };
        }
      }
      if (hb.kind === 'lab_select_sauce') {
        if (LAB_SAUCE_MAP[hb.targetId]) {
          state.labSelection.sauceId = hb.targetId;
          emitSfx('clean');
          return { handled: true, action: 'lab_select_sauce', detail: hb.targetId };
        }
      }
      if (hb.kind === 'lab_select_topping') {
        if (LAB_TOPPING_MAP[hb.targetId]) {
          state.labSelection.toppingId = hb.targetId;
          emitSfx('clean');
          return { handled: true, action: 'lab_select_topping', detail: hb.targetId };
        }
      }
      if (hb.kind === 'lab_craft') {
        return craftCustomDish(state.labSelection.baseId, state.labSelection.sauceId, state.labSelection.toppingId);
      }
      if (hb.kind === 'lab_rename_dish') {
        const targetDish = (state.customDishes || []).find((d) => d.id === hb.targetId);
        if (targetDish) {
          emitSfx('clean');
          emitEvent('request_text_input', {
            target: 'custom_dish',
            dishId: targetDish.id,
            title: '为自研私房菜命名',
            placeholder: '输入菜名(最多8字)',
            currentValue: targetDish.name,
            maxLength: 8,
          });
          return { handled: true, action: 'request_dish_rename', detail: { dishId: targetDish.id } };
        }
      }
      if (hb.kind === 'lab_delete_dish') {
        return deleteCustomDish(hb.targetId);
      }
      if (hb.kind === 'randomize_shop_name') {
        return randomizeShopName();
      }
      if (hb.kind === 'request_rename_shop') {
        emitSfx('clean');
        emitEvent('request_text_input', {
          target: 'shop_name',
          title: '修改店名',
          placeholder: '留空恢复搭配招牌',
          currentValue: state.customShopName || '',
          maxLength: 12,
        });
        return { handled: true, action: 'request_rename_shop' };
      }
      if (hb.kind === 'poster_download') {
        return requestPosterDownload();
      }
      if (hb.kind === 'victory_start_endless') {
        const nextEndless = Math.max(DAYS.length + 1, state.unlockedDay || DAYS.length + 1);
        startDay(nextEndless, true);
        emitSfx('bell');
        return { handled: true, action: 'victory_start_endless', detail: nextEndless };
      }
      if (hb.kind === 'victory_close') {
        setPhase('day_summary');
        emitSfx('clean');
        return { handled: true, action: 'victory_close' };
      }
      if (hb.kind === 'daily_retry') {
        return startDailyChallenge(state.dailyDateKey || getTodayDateKey());
      }
      if (hb.kind === 'daily_exit') {
        return exitDailyChallenge();
      }
      if (hb.kind === 'start_daily_challenge') {
        return startDailyChallenge(hb.targetId || getTodayDateKey());
      }
      if (hb.kind === 'set_key_hints') {
        setShowKeyHints(Boolean(hb.targetId));
        emitSfx('clean');
        return { handled: true, action: 'key_hints_changed', detail: state.settings.showKeyHints };
      }
    }

    if (state.trashMode && state.phase === 'playing') {
      state.trashMode = false;
      addKitchenBannerPopup('已退出丢弃模式', PALETTE.textMuted, false, 0.85);
      return { handled: true, action: 'trash_cancel' };
    }

    return { handled: false, action: null };
  }

  // ==================== v4.0 全手势系统（真拖拽上餐 + 按住倒酒 + 滑动擦桌，100% 兼容原单击！）====================

  function resetGestureState() {
    const g = state.gesture;
    g.pointerDown = false;
    g.pointerId = null;
    g.drag.pending = false;
    g.drag.active = false;
    g.drag.stoveIndex = -1;
    g.drag.dishId = null;
    g.drag.dishDef = null;
    g.drag.hoveredSeat = -1;
    g.drag.hoveredTrash = false;
    g.drag.hoveredDoor = false;
    g.holdDrink.pending = false;
    g.holdDrink.drinkId = null;
    g.holdDrink.holdMs = 0;
    g.holdDrink.pouringStarted = false;
    g.wipe.pending = false;
    g.wipe.moved = false;
    g.wipe.wipedSeats = {};
    g.wipe.wipedCount = 0;
  }

  function trySwipeWipeAt(x, y, layout) {
    const wipe = state.gesture.wipe;
    let wipedNow = false;
    for (let i = 0; i < layout.seats.length; i++) {
      const sr = layout.seats[i];
      if (!sr || wipe.wipedSeats[i]) continue;
      // 略微放宽擦桌扫过命中带，让连环滑动丝滑爽快！
      if (x >= sr.x - 6 && x <= sr.x + sr.w + 6 && y >= sr.y - 6 && y <= sr.y + sr.h + 12) {
        const slot = state.seats[i];
        if (slot && slot.dirtyBowl) {
          wipe.wipedSeats[i] = true;
          wipe.wipedCount += 1;
          completeCleanBowl(i, 0, null);
          emitSfx('clean');
          wipedNow = true;
        }
      }
    }
    if (wipedNow && wipe.wipedCount >= 2) {
      addKitchenBannerPopup(`滑动连擦 ×${wipe.wipedCount}! 清爽收小费!`, PALETTE.cyan, false, 1.1);
      emitEvent('swipe_wipe', { count: wipe.wipedCount });
    }
    return wipedNow;
  }

  function onPointer(type, x, y, pointerId) {
    state.lastPlayerActionSec = state.timeSec;
    const layout = computeLayout(state.mode, viewportW, viewportH, viewportSafeBox, state);
    lastLayout = layout;
    const g = state.gesture;

    // 弹窗或非营业态：统一在 pointerdown 立即响应（或 pointerup），干脆利落！
    if (state.phase !== 'playing' || state.bossBanner) {
      if (type === 'pointerdown') {
        resetGestureState();
        return handleTap(x, y);
      }
      if (type === 'pointerup' || type === 'pointercancel') {
        resetGestureState();
      }
      return { handled: false, action: null };
    }

    if (type === 'pointerdown') {
      resetGestureState();
      g.pointerDown = true;
      g.pointerId = pointerId ?? 0;

      // 1. 若落点在已出锅灶台且非丢弃模式 -> 准备「真拖拽上餐」候选（移动 >= 18px 激活，短按 < 18px 仍单击秒送！）
      if (!state.trashMode && !state.pouring.active) {
        for (let i = 0; i < layout.stoves.length; i++) {
          const stRect = layout.stoves[i];
          const stove = state.stoves[i];
          if (stove && stove.status === 'ready' && (stove.ladleCooldownMs || 0) <= 0 && inRect(x, y, stRect)) {
            g.drag.pending = true;
            g.drag.active = false;
            g.drag.stoveIndex = i;
            g.drag.dishId = stove.dishId;
            g.drag.dishDef = getDishDef(stove.dishId);
            g.drag.startX = x;
            g.drag.startY = y;
            g.drag.x = x;
            g.drag.y = y;
            return { handled: true, action: 'drag_candidate', detail: { stoveIndex: i, dishId: stove.dishId } };
          }
        }
      }

      // 2. 若落点在饮品按钮且未在倒酒 -> 准备「按住倒酒」候选（按住 >= 220ms 自动起倒，松手即停；短按 < 220ms 原模式兼容！）
      if (!state.trashMode && !state.pouring.active) {
        for (let i = 0; i < layout.drinkBtns.length; i++) {
          const dBtn = layout.drinkBtns[i];
          if (inRect(x, y, dBtn)) {
            g.holdDrink.pending = true;
            g.holdDrink.drinkId = dBtn.targetId;
            g.holdDrink.startX = x;
            g.holdDrink.startY = y;
            g.holdDrink.holdMs = 0;
            g.holdDrink.pouringStarted = false;
            return { handled: true, action: 'hold_drink_candidate', detail: dBtn.targetId };
          }
        }
      }

      // 3. 若落点在座位/吧台餐区 -> 准备「滑动擦桌」候选（拖动扫过脏碗连环擦净；不动则短按原逻辑！）
      if (!state.trashMode && !state.pouring.active) {
        const inDiningBand =
          layout.seats.length > 0 &&
          y >= layout.seats[0].y - 10 &&
          y <= layout.counterY + 8 &&
          x >= layout.box.left &&
          x <= layout.box.right;
        if (inDiningBand) {
          g.wipe.pending = true;
          g.wipe.moved = false;
          g.wipe.startX = x;
          g.wipe.startY = y;
          g.wipe.x = x;
          g.wipe.y = y;
          g.wipe.wipedSeats = {};
          g.wipe.wipedCount = 0;
          return { handled: true, action: 'wipe_candidate' };
        }
      }

      // 其余按钮（菜品/补料/顶栏/倒酒定格/灶台翻面/垃圾桶）：立即在 pointerdown 零延迟触发！
      g.pointerDown = false;
      return handleTap(x, y);
    }

    if (type === 'pointermove') {
      if (!g.pointerDown) return { handled: false, action: null };

      // 拖拽上餐推进
      if (g.drag.pending) {
        g.drag.x = x;
        g.drag.y = y;
        const dist = Math.hypot(x - g.drag.startX, y - g.drag.startY);
        if (!g.drag.active && dist >= 18) {
          g.drag.active = true;
          emitSfx('drag_pick');
        }
        if (g.drag.active) {
          g.drag.hoveredSeat = -1;
          for (let i = 0; i < layout.seats.length; i++) {
            const sr = layout.seats[i];
            const slot = state.seats[i];
            if (
              sr &&
              slot &&
              slot.guest &&
              slot.guest.status === 'waiting' &&
              guestNeedsItem(slot.guest, g.drag.dishId) &&
              !isSeatOrderItemBeingServed(i, g.drag.dishId) &&
              x >= sr.x - 10 &&
              x <= sr.x + sr.w + 10 &&
              y >= sr.y - 14 &&
              y <= sr.y + sr.h + 10
            ) {
              g.drag.hoveredSeat = i;
              break;
            }
          }
          g.drag.hoveredTrash = Boolean(layout.trashBtn && inRect(x, y, layout.trashBtn));
          g.drag.hoveredDoor = Boolean(
            state.rushEvent &&
              state.rushEvent.type === 'takeout_rush' &&
              state.rushEvent.targetDishId === g.drag.dishId &&
              layout.queueRect &&
              inRect(x, y, layout.queueRect)
          );
          return { handled: true, action: 'drag_move', detail: { hoveredSeat: g.drag.hoveredSeat } };
        }
        return { handled: true, action: 'drag_pending' };
      }

      // 滑动擦桌推进
      if (g.wipe.pending) {
        g.wipe.x = x;
        g.wipe.y = y;
        const dist = Math.hypot(x - g.wipe.startX, y - g.wipe.startY);
        if (!g.wipe.moved && dist >= 14) {
          g.wipe.moved = true;
          // 首次越过阈值时也补擦起点所在座位！
          trySwipeWipeAt(g.wipe.startX, g.wipe.startY, layout);
        }
        if (g.wipe.moved) {
          const wiped = trySwipeWipeAt(x, y, layout);
          return { handled: true, action: wiped ? 'swipe_wipe' : 'swipe_move', detail: { wipedCount: g.wipe.wipedCount } };
        }
        return { handled: true, action: 'wipe_pending' };
      }

      return { handled: false, action: null };
    }

    if (type === 'pointerup' || type === 'pointercancel') {
      if (!g.pointerDown) {
        resetGestureState();
        return { handled: false, action: null };
      }

      // 1. 拖拽上餐松手结算
      if (g.drag.pending) {
        const wasActive = g.drag.active;
        const stoveIdx = g.drag.stoveIndex;
        const dishId = g.drag.dishId;
        const hSeat = g.drag.hoveredSeat;
        const hTrash = g.drag.hoveredTrash;
        const hDoor = g.drag.hoveredDoor;
        const sx = g.drag.startX;
        const sy = g.drag.startY;
        resetGestureState();

        if (type === 'pointercancel') {
          return { handled: true, action: 'drag_cancelled' };
        }
        if (!wasActive) {
          // 短按 < 18px：100% 兼容原有轻松单击直接上餐！
          return handleTap(sx, sy);
        }
        const stove = state.stoves[stoveIdx];
        if (!stove || stove.status !== 'ready' || stove.dishId !== dishId) {
          return { handled: true, action: 'drag_cancelled' };
        }
        if (hSeat >= 0) {
          const slot = state.seats[hSeat];
          if (slot && slot.guest && slot.guest.status === 'waiting' && guestNeedsItem(slot.guest, dishId)) {
            const consumed = consumeStoveServing(stove);
            dispatchChefServe(hSeat, consumed.dishId, consumed.grade, {
              wokHei: consumed.hadWokHei,
              isOdenPot: consumed.isOdenPot,
            });
            emitEvent('drag_serve', { stoveIndex: stoveIdx, seatIndex: hSeat, dishId });
            return { handled: true, action: 'drag_served', detail: { stoveIndex: stoveIdx, seatIndex: hSeat, dishId } };
          }
        }
        if (hDoor && state.rushEvent && state.rushEvent.type === 'takeout_rush' && state.rushEvent.targetDishId === dishId) {
          return packTakeoutFromStove(stove);
        }
        if (hTrash) {
          return discardStoveDish(stoveIdx);
        }
        // 未拖到有效座位平滑取消
        emitSfx('clean');
        return { handled: true, action: 'drag_cancelled' };
      }

      // 2. 按住倒酒松手结算
      if (g.holdDrink.pending) {
        const started = g.holdDrink.pouringStarted;
        const sx = g.holdDrink.startX;
        const sy = g.holdDrink.startY;
        resetGestureState();
        if (type === 'pointercancel') {
          if (started && state.pouring.active) return lockActivePour();
          return { handled: true, action: 'hold_cancelled' };
        }
        if (started) {
          // 真按住倒酒松手即停（即使液面较浅也立即松手定格！）
          if (state.pouring.active) {
            state.pouring.holdMode = false;
            return lockActivePour(true);
          }
          return { handled: true, action: 'hold_pour_done' };
        }
        // 短按 < 220ms：无缝走传统「点一下开始、再点一下停」
        return handleTap(sx, sy);
      }

      // 3. 滑动擦桌松手结算
      if (g.wipe.pending) {
        const moved = g.wipe.moved;
        const wipedCount = g.wipe.wipedCount;
        const sx = g.wipe.startX;
        const sy = g.wipe.startY;
        resetGestureState();
        if (!moved && type !== 'pointercancel') {
          return handleTap(sx, sy);
        }
        return { handled: true, action: wipedCount > 0 ? 'swipe_wipe_done' : 'swipe_cancelled', detail: { wipedCount } };
      }

      resetGestureState();
      return { handled: false, action: null };
    }

    return { handled: false, action: null };
  }

  // ==================== v4.0 完整 PC 键盘快捷键（自动点亮键帽角标！）====================

  function handleKeyDown(rawKey) {
    if (!rawKey) return { handled: false, action: null };
    const k = String(rawKey).toLowerCase();
    state.lastPlayerActionSec = state.timeSec;

    // 首次合法键盘触发自动点亮键帽角标（手机纯触控默认隐藏不杂乱！）
    const isMappedKey =
      k === '1' || k === '2' || k === '3' ||
      k === 'q' || k === 'w' || k === 'e' || k === 'r' || k === 't' || k === 'y' ||
      k === 'a' || k === 's' || k === 'd' || k === 'f' ||
      k === 'z' || k === 'x' || k === 'c' ||
      k === ' ' || k === 'space' || k === 'spacebar' ||
      k === 'g' || k === 'escape' || k === 'esc' || k === 'p';
    if (!isMappedKey) return { handled: false, action: null };

    if (!state.settings.showKeyHints && !state.keyHintsLockedOff) {
      state.settings.showKeyHints = true;
      lastLayout = null;
      clearLayoutCache();
    }

    // Escape / P：暂停或关闭当前弹窗
    if (k === 'escape' || k === 'esc' || k === 'p') {
      if (state.phase === 'playing') {
        setPhase('paused');
        state.trashMode = false;
        emitSfx('clean');
        emitEvent('game_paused', { paused: true });
        return { handled: true, action: 'paused', via: 'keyboard' };
      }
      if (state.phase === 'paused') {
        setPhase('playing');
        emitSfx('bell');
        emitEvent('game_paused', { paused: false });
        return { handled: true, action: 'resumed', via: 'keyboard' };
      }
      if (state.phase === 'shop') {
        setPhase(state.shopReturnPhase || 'playing');
        emitSfx('bell');
        return { handled: true, action: 'close_shop', via: 'keyboard' };
      }
      if (state.phase === 'settings') {
        setPhase(state.settingsReturnPhase || 'playing');
        emitSfx('bell');
        return { handled: true, action: 'close_settings', via: 'keyboard' };
      }
      if (state.phase === 'update_notice') {
        state.lastSeenVersion = APP_VERSION;
        state.noticeAutoOpened = false;
        setPhase(state.noticeReturnPhase || 'playing');
        emitSfx('bell');
        persistProgress({ critical: true, reason: 'notice_seen' });
        return { handled: true, action: 'notice_confirmed', via: 'keyboard' };
      }
      if (state.phase === 'photo') return handleClosePhoto();
      if (state.phase === 'leaderboard') {
        setPhase(state.leaderboardReturnPhase || 'playing');
        return { handled: true, action: 'close_leaderboard', via: 'keyboard' };
      }
      if (state.phase === 'journal') {
        setPhase(state.journalReturnPhase || 'shop');
        return { handled: true, action: 'close_journal', via: 'keyboard' };
      }
      if (state.phase === 'layout_editor') {
        setPhase(state.layoutReturnPhase || 'playing');
        return { handled: true, action: 'close_layout', via: 'keyboard' };
      }
      return { handled: false, action: null };
    }

    if (state.phase !== 'playing') return { handled: false, action: null };

    // Space：停倒酒 / 引爆满堂红 / 跳过 BOSS 横幅
    if (k === ' ' || k === 'space' || k === 'spacebar') {
      if (state.bossBanner) {
        state.bossBanner = null;
        return { handled: true, action: 'boss_banner_skipped', via: 'keyboard' };
      }
      if (state.pouring.active) {
        return lockActivePour();
      }
      if (state.feverReady && !state.feverActive) {
        triggerFeverNow();
        return { handled: true, action: 'fever_triggered', via: 'keyboard' };
      }
      return { handled: false, action: null };
    }

    // 1/2/3：3 饮品
    if (k === '1' || k === '2' || k === '3') {
      const idx = Number(k) - 1;
      const drinksNow = getActiveDrinks();
      const target = drinksNow[idx];
      if (target) {
        state.btnPresses[`btn_${target.id}`] = 0.13;
        hasBtnPresses = true;
        return startDrinkPour(target.id);
      }
      return { handled: false, action: null };
    }

    // q/w/e/r/t/y：6 菜
    const dishKeys = 'qwerty';
    const dIdx = dishKeys.indexOf(k);
    if (dIdx >= 0) {
      const activeDishesNow = getActiveDishes();
      const target = activeDishesNow[dIdx];
      if (target) {
        state.btnPresses[`btn_${target.id}`] = 0.13;
        hasBtnPresses = true;
        return startCookDish(target.id);
      }
      return { handled: false, action: null };
    }

    // a/s/d/f：4 灶台
    const stoveKeys = 'asdf';
    const sIdx = stoveKeys.indexOf(k);
    if (sIdx >= 0 && state.stoves[sIdx]) {
      state.btnPresses[`stove_${sIdx}`] = 0.13;
      hasBtnPresses = true;
      return handleStoveTap(sIdx);
    }

    // z/x/c：3 补料
    const matKeys = 'zxc';
    const mIdx = matKeys.indexOf(k);
    if (mIdx >= 0 && activeMaterials[mIdx]) {
      const mId = activeMaterials[mIdx].id;
      state.btnPresses[`btn_refill_${mId}`] = 0.13;
      hasBtnPresses = true;
      return handleRefillTap(mId);
    }

    // g：门口摇铃 / 递试吃 / 外卖装袋
    if (k === 'g') {
      return handleDoorwayTap();
    }

    return { handled: false, action: null };
  }

  // ==================== v4.0 只读实时遥测接口（供 PC 宽屏双翼仪表板实时展示！）====================

  function getTelemetry() {
    const dist = getCurrentDistrictCfg();
    const weather = WEATHER_BY_DISTRICT[dist.id] || WEATHER_BY_DISTRICT.harbor;
    const clk = getNightClockInfo(state.dayElapsedSec || 0, 90);
    const srcBuff = getActiveSourcingBuff();
    let achCompleted = 0;
    for (let i = 0; i < ACHIEVEMENTS.length; i++) {
      if (isAchievementCompleted(ACHIEVEMENTS[i].id, state)) achCompleted += 1;
    }
    const goal = state.dailyGoal;
    return {
      version: APP_VERSION,
      mode: state.mode,
      phase: state.phase,
      modal: state.modal,
      isDailyChallenge: Boolean(state.isDailyChallenge),
      dailyDateKey: state.dailyDateKey || null,
      dailyBest: state.dailyDateKey && state.dailyBestHistory ? state.dailyBestHistory[state.dailyDateKey] || null : null,
      dailyBestHistoryCount: Object.keys(state.dailyBestHistory || {}).length,
      shopName: getDisplayShopName(state),
      customShopName: state.customShopName || '',
      chefName: state.chefName || '深夜掌柜',
      day: state.day,
      unlockedDay: state.unlockedDay,
      dayElapsedSec: Math.round((state.dayElapsedSec || 0) * 10) / 10,
      coins: state.coins,
      dayCoins: state.dayCoins,
      bestSingleDayRevenue: Math.max(state.bestSingleDayRevenue || 0, state.bestScore || 0, state.dayCoins || 0),
      reputationStars: computeReputationStars(state),
      districtId: dist.id,
      districtName: dist.name,
      weatherId: weather.id,
      weatherName: weather.name,
      weatherDesc: weather.desc,
      clockStr: clk.clockStr,
      nightStageIndex: clk.stageIndex,
      nightStageName: clk.stageName,
      nightEvent: state.nightEvent
        ? { id: state.nightEvent.id, name: state.nightEvent.name, shortTag: state.nightEvent.shortTag }
        : null,
      sourcingBuff: srcBuff ? { id: srcBuff.id, name: srcBuff.name, shortDesc: srcBuff.shortDesc } : null,
      activeBoss: state.activeBoss
        ? { id: state.activeBoss.id, name: state.activeBoss.name, subtitle: state.activeBoss.subtitle }
        : null,
      clearedBossDays: [...(state.clearedBossDays || [])],
      campaignVictoryUnlocked: Boolean(state.campaignVictoryUnlocked),
      combo: state.combo,
      dayMaxCombo: state.dayMaxCombo,
      maxComboEver: state.maxComboEver,
      feverCharge: state.feverCharge,
      feverActive: Boolean(state.feverActive),
      feverReady: Boolean(state.feverReady),
      dailyGoal: goal
        ? {
            title: goal.title,
            progress: goal.type === 'zero_missed' ? state.dayServed : goal.progress || 0,
            target: goal.target,
            completed: Boolean(goal.completed),
            failed: Boolean(goal.failed),
            reward: goal.reward,
          }
        : null,
      achCompleted,
      achTotal: ACHIEVEMENTS.length,
      seenCustomers: (state.seenCustomers || []).length,
      totalCustomers: CUSTOMERS.length,
      customDishesCount: (state.customDishes || []).length,
      equippedDrinks: [...(state.equippedDrinks || DEFAULT_EQUIPPED_DRINKS)],
      showKeyHints: Boolean(state.settings && state.settings.showKeyHints),
      muted: Boolean(state.muted),
      lowPowerMode: Boolean(state.lowPowerMode),
      manualWokFlip: state.manualWokFlip !== false,
      recentLogs: [...(state.recentLogs || [])],
    };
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
    return renderGame(ctx, state, viewportW, viewportH, viewportSafeBox, assets, guide, layout);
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

  // 完整版首次进入新版时自动弹出一次「更新公告」，Feed 与 Card 外场试玩绝不弹窗遮挡！
  if (state.mode === 'full' && state.lastSeenVersion !== APP_VERSION && !opts.suppressAutoNotice) {
    state.noticeReturnPhase = 'playing';
    state.noticeTabIndex = 0;
    state.noticeAutoOpened = true;
    setPhase('update_notice');
  }

  return {
    mode,
    state,
    update,
    render,
    handleTap,
    onPointer,
    handleKeyDown,
    setViewport,
    getHitboxes,
    getGuideTarget,
    exportProgress,
    importProgress,
    startDay,
    trimTransientMemory,
    setLeaderboardData,
    triggerRushEvent,
    // v4.0 终极版全新公开接口
    unlockDrink: handleUnlockDrink,
    upgradeDrink: handleUpgradeDrink,
    equipDrink: handleEquipDrink,
    craftCustomDish,
    setCustomDishName,
    deleteCustomDish,
    toggleMenuDish: handleToggleMenuDish,
    setCustomShopName,
    randomizeShopName,
    setChefName,
    setShowKeyHints,
    startDailyChallenge,
    exitDailyChallenge,
    openVictoryCelebration,
    requestPosterDownload,
    getTelemetry,
    restart: () => startDay(1, false),
  };
}
