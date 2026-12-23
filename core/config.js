// 深夜像素排档：终极版 v4.0 — 统一核心配置（零平台耦合，纯 ESM）
// 全平台跨端独立旗舰版核心配置

import {
  MAX_DRINK_LEVEL,
  EQUIPPED_DRINK_SLOTS,
  DEFAULT_UNLOCKED_DRINKS,
  DEFAULT_EQUIPPED_DRINKS,
  DRINKS_V4,
  DRINK_V4_MAP,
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
  KEY_HINTS_MAP,
  CORE_UI_TEXT_SAMPLES_V4,
} from './v4-data.js';

export {
  MAX_DRINK_LEVEL,
  EQUIPPED_DRINK_SLOTS,
  DEFAULT_UNLOCKED_DRINKS,
  DEFAULT_EQUIPPED_DRINKS,
  DRINKS_V4,
  DRINK_V4_MAP,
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
  KEY_HINTS_MAP,
  CORE_UI_TEXT_SAMPLES_V4,
};

import {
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
  getGoldStarPriceMult,
  HIDDEN_PRIVATE_DISHES,
  BOND_THRESHOLDS,
  BOND_TITLES,
  DAILY_FEED_LIMIT,
  FEED_EXP_GAIN,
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
  PRESET_AVATAR_IDS,
} from './v3-data.js';

export {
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
  getGoldStarPriceMult,
  HIDDEN_PRIVATE_DISHES,
  BOND_THRESHOLDS,
  BOND_TITLES,
  DAILY_FEED_LIMIT,
  FEED_EXP_GAIN,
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
  PRESET_AVATAR_IDS,
};

export const GAME_TITLE = '深夜像素排档';
export const APP_VERSION = '4.0.0';

// 终极版高爽感瞬态特效上限（零 GC 复用池，180 槽稳 60fps）与定期轻量存档间隔
export const MAX_PARTICLES = 180;
export const MAX_POPUPS = 20;
export const CHECKPOINT_INTERVAL_MS = 15000;

// 工作台自定义布局默认值（纯点按选项，零文本输入）
export const DEFAULT_LAYOUT_SETTINGS = {
  deckDensity: 'spacious', // 'spacious' | 'balanced' | 'onehand'
  sectionOrder: 'drinks_first', // 'drinks_first' | 'dishes_first'
  trashSide: 'right', // 'right' | 'left'
};

export const LAYOUT_DENSITY_OPTIONS = [
  { id: 'spacious', label: '舒展大按钮', tag: '推荐', desc: '压缩空墙·大按钮' },
  { id: 'balanced', label: '经典均衡', tag: '', desc: '保留更多夜景窗' },
  { id: 'onehand', label: '单手下移', tag: '', desc: '贴近下沿拇指区' },
];

export const LAYOUT_ORDER_OPTIONS = [
  { id: 'drinks_first', label: '饮品在上', desc: '灶台→饮品→菜品→补料' },
  { id: 'dishes_first', label: '热菜优先', desc: '灶台→菜品→饮品→补料' },
];

export const LAYOUT_TRASH_OPTIONS = [
  { id: 'right', label: '右侧(右手)', desc: '灶台最右侧' },
  { id: 'left', label: '左侧(左手)', desc: '灶台最左侧' },
];

// 今日招牌菜 / 黄金火候出锅 / 宵夜套餐双需求客 / 美食探店官核心参数
export const SIGNATURE_DISH_PRICE_MULT = 1.2;

export const GOLDEN_COOK_CONFIG = {
  windowMs: 3500,
  tipBonusMult: 0.3,
  feverCharge: 2,
};

export const COMBO_ORDER_CONFIG = {
  minDay: 2,
  baseChance: 0.12,
  maxChance: 0.3,
  bonusMult: 0.4,
  feverCharge: 2,
  partialPatienceRestore: 0.25,
};

export const CRITIC_CONFIG = {
  tipMult: 2.5,
  minDay: 2,
  baseChance: 0.08,
  foodieNightChance: 0.16,
  patienceBonusMult: 1.06,
};

// 结构化更新公告（简洁玩家语言，零技术术语、零第三方 IP）
export const UPDATE_NOTES = [
  {
    version: '4.0.0',
    shortTag: 'v4.0',
    title: 'v4.0 终极版 · 光影天气·自创菜·美食大考',
    badge: '最新',
    items: [
      '升级动态光影天气（萤火、细雨、落樱、流星）与更丰富的声音！',
      '支持拖动上菜、按住倒酒、滑动擦桌和键盘操作，畅玩更顺手！',
      '新增深夜研发台自创私房菜，5款特调饮品自由搭配并可升级！',
      '新增四幕美食大考、第12天烟花庆典与每日全员同局挑战！',
      '新增自由起店名、保存高清纪念图与换设备备份存档功能！',
    ],
  },
  {
    version: '3.1.0',
    shortTag: 'v3.1',
    title: 'v3.1 夜景画质升级 · 游玩更流畅',
    badge: '上版',
    items: [
      '四座城市夜景重制：海港星月、霓虹雨巷、灯桥水乡与云端天台！',
      '全新木纹餐台与按键按压手感，画面立体清晰更有层次！',
      '吊灯、门头招牌与小摆件精细优化，炭火烟火气更足！',
      '手机端流畅度全面优化，久玩省电不卡顿！',
    ],
  },
  {
    version: '3.0.0',
    shortTag: 'v3.0',
    title: 'v3.0 旗舰夜市大更新 · 10大新玩法',
    badge: '上版',
    items: [
      '猛火颠勺（可在设置里自由开关）+ 关东煮、寿喜锅一锅三捞！',
      '加料爆香、老客续单、随时开启满堂红，还能在门口摇铃拉客！',
      '深夜突发趣味事件：拼酒局、外卖急单、蓝焰金灶、同好团单！',
      '午夜海港进货、菜品冲传说金星、30位食客故事手账与4道私房菜！',
      '店铺装潢、自由搭配招牌、拍店面纪念图、开分店收租与荣誉榜！',
    ],
  },
  {
    version: '2.7.0',
    shortTag: 'v2.7',
    title: 'v2.7 舒展大台面 · 关东煮上新',
    badge: '经典',
    items: [
      '操作台大改版：收紧上方空墙，按钮更大更好点！',
      '新增「工作台调整」：舒展/均衡/单手、热菜优先与左右手垃圾桶',
      '第5菜系「料理」上新：关东煮·玉子烧·天妇罗·寿喜锅',
      '新玩法：今日招牌+20%、黄金火候趁热出锅、套餐客与探店官',
      '新增省电模式与自动保存进度，换设备也不怕丢档！',
    ],
  },
  {
    version: '2.6.0',
    shortTag: 'v2.6',
    title: 'v2.6 全员上岗修复 · 狂热平衡',
    badge: '早期',
    items: [
      '全8名员工实景干活彻底修复，烤菜补料擦桌绝不发呆！',
      '满编支持一键「替换上岗」，扩店新空位自动上岗',
      '满堂红狂热调整为满15点触发9秒，结束后12秒冷却',
      '优化员工存档保护，排班与等级稳妥保留',
    ],
  },
  {
    version: '2.5.0',
    shortTag: 'v2.5',
    title: 'v2.5 四大菜系 · 无限无尽夜宵',
    badge: '初期',
    items: [
      '烧烤/主食/粉面/海鲜4大菜系12道热菜，自由选6道上架',
      '新增30位食客造访图鉴与10项经营成就一键领金币',
      '新增暂停面板、默认有声开关与每日支线赏金目标',
      '通关第12天开启无限无尽夜宵模式，打造传说大排档！',
    ],
  },
];

export const MODES = {
  FEED: 'feed',
  CARD: 'card',
  FULL: 'full',
};

export const DEFAULT_VIEWPORTS = {
  feed: { width: 720, height: 1560 },
  card: { width: 343, height: 436 },
  full: { width: 720, height: 1560 },
};

// Feed/Card 首次带入 Full 模式的启动金币上限（正常游玩 100% 同局直通，防止无限刷钱买爆商店）
export const TRIAL_CARRYOVER_COIN_CAP = 180;

// 今日上架菜品数量上限（保证竖屏底部操作台清爽不拥挤，永远 3×1 或 3×2 大按钮，Feed 热区 >= 88×88！）
export const MAX_ACTIVE_MENU_DISHES = 6;

// 内外同款核心规格：Feed / Card / Full 全部开放完整基础营业核心
// full 模式 dirtyBowlMs = 4400ms，让脏碗留存足够久、玩家清楚看到员工冲过来擦桌，同时仍保留超时自动清桌防死档！
export const MODE_PROFILES = {
  feed: {
    seatCount: 3,
    stoveCount: 3,
    drinkIds: ['drink_tea', 'drink_beer', 'drink_water'],
    dishIds: ['dish_skewer', 'dish_wrap', 'dish_ramen'],
    materialIds: ['cilantro', 'sauce', 'keg'],
    autoRefillKeg: false,
    dirtyBowlMs: 2200,
    minHitSize: 88,
  },
  card: {
    seatCount: 3,
    stoveCount: 3,
    drinkIds: ['drink_tea', 'drink_beer', 'drink_water'],
    dishIds: ['dish_skewer', 'dish_wrap', 'dish_ramen'],
    materialIds: ['cilantro', 'sauce', 'keg'],
    autoRefillKeg: false,
    dirtyBowlMs: 2200,
    minHitSize: 48,
  },
  full: {
    seatCount: 3,
    stoveCount: 3,
    drinkIds: ['drink_tea', 'drink_beer', 'drink_water'],
    dishIds: ['dish_skewer', 'dish_wrap', 'dish_ramen'],
    materialIds: ['cilantro', 'sauce', 'keg'],
    autoRefillKeg: false,
    dirtyBowlMs: 4400,
    minHitSize: 48,
  },
};

// 高精度伪像素配色板（深梅紫轮廓 + 暖琥珀灯火 + 深蓝星夜）
export const PALETTE = {
  outline: '#1c1018',
  outlineWarm: '#2c171c',
  skyTop: '#101528',
  skyMid: '#1d2445',
  skyBot: '#2f355e',
  woodDark: '#361d14',
  woodMid: '#5a3120',
  woodLight: '#824b2e',
  woodHi: '#a96b42',
  barTop: '#9c5f38',
  barEdge: '#66381f',
  lanternGlow: '#ffbe55',
  lanternCore: '#fff0b8',
  emberRed: '#e84a27',
  emberOrange: '#ff8a30',
  emberGold: '#ffd35c',
  cream: '#fff6e3',
  creamShadow: '#e1c79a',
  panelBg: '#25161e',
  panelInner: '#342029',
  panelBorder: '#6e4538',
  gold: '#ffd659',
  goldDeep: '#c8841c',
  mint: '#5ee39a',
  mintDeep: '#207a52',
  cyan: '#6cd9ff',
  cyanDeep: '#216991',
  coral: '#ff5d63',
  coralDeep: '#9e2130',
  amber: '#ffaa3b',
  amberDeep: '#9e5316',
  purple: '#b98cff',
  purpleDeep: '#4b2a78',
  textLight: '#fff7e6',
  textMuted: '#d4bca4',
  textDark: '#26141a',
};

// 原材料补给站 & 擦桌 & 狂热核心常量
export const REFILL_BOOST_MS = 450;
export const CLEAN_BOWL_MS = 450;
export const STAFF_WIPE_MS = 450;
export const CLEAN_BOWL_TIP = 2;
export const PERFECT_DRINK_MULT = 1.35;

// 满堂红狂热时刻（攒满 15 点狂热能量触发 9 秒，结束后进入 12 秒冷却；顾客等怒离场清零能量）
export const FEVER_CONFIG = {
  triggerCombo: 15,
  triggerEnergy: 15,
  normalCharge: 1,
  perfectDrinkCharge: 2,
  durationMs: 9000,
  cooldownMs: 12000,
  cookSpeedMult: 1.4,
  tipBonusMult: 0.3,
};

export const MATERIALS = [
  {
    id: 'cilantro',
    name: '香菜罐',
    shortName: '香菜',
    refillHint: '补香菜',
    emptyHint: '缺香菜!点补',
    shortEmptyHint: '缺香菜',
    processingLabel: '切香菜中',
    donePopup: '香菜补满!',
    spriteKey: 'mat_cilantro',
    baseCap: 4,
    startQty: 1,
    refillMs: 1800,
    boostMs: REFILL_BOOST_MS,
    prepSfx: 'clean',
    accent: '#4cd97b',
    accentDark: '#1b6b3a',
    progressColor: '#4cd97b',
    progressHi: '#a6ffc4',
    progressBg: '#153b25',
    progressBorder: '#69f095',
    particleColor: '#69f095',
    particleAltColor: '#2fa857',
  },
  {
    id: 'sauce',
    name: '秘制酱',
    shortName: '辣酱',
    refillHint: '补辣酱',
    emptyHint: '缺辣酱!点补',
    shortEmptyHint: '缺辣酱',
    processingLabel: '熬辣酱中',
    donePopup: '辣酱熬好!',
    spriteKey: 'mat_sauce',
    baseCap: 4,
    startQty: 2,
    refillMs: 2000,
    boostMs: REFILL_BOOST_MS,
    prepSfx: 'sizzle',
    accent: '#ff5a43',
    accentDark: '#8c221b',
    progressColor: '#ff5a43',
    progressHi: '#ffd35c',
    progressBg: '#451a14',
    progressBorder: '#ffaa4c',
    particleColor: '#ff704d',
    particleAltColor: '#fff0cc',
  },
  {
    id: 'keg',
    name: '茶酒桶',
    shortName: '茶桶',
    refillHint: '换茶桶',
    emptyHint: '桶空了!点补',
    shortEmptyHint: '缺茶桶',
    processingLabel: '换茶桶中',
    donePopup: '茶桶满啦!',
    spriteKey: 'mat_keg',
    baseCap: 5,
    startQty: 3,
    refillMs: 2200,
    boostMs: REFILL_BOOST_MS,
    prepSfx: 'pour',
    accent: '#59c6ff',
    accentDark: '#1f5a87',
    progressColor: '#4fc3ff',
    progressHi: '#ffe380',
    progressBg: '#16354d',
    progressBorder: '#8ee3ff',
    particleColor: '#6cd9ff',
    particleAltColor: '#eefcff',
  },
];

export const MATERIAL_MAP = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));

// 5 款饮品线（默认解锁绿茶/扎啤/冰水，新增桂花酸梅汤与温热清酒壶；吧台装备 3 款，每款可升 Lv.1–5！）
export const DRINKS = DRINKS_V4;

export const DRINK_MAP = DRINK_V4_MAP;

// 5 大夜市菜系 = 16 道热菜（每道均可解锁、研习强化 Lv.1→Lv.5、自由上下架至 6 道今日菜单，另可选 1 道「今日招牌」+20% 售价！）
export const MAX_DISH_LEVEL = 5;

export const CUISINES = [
  { id: 'bbq', name: '烧烤', fullName: '炭火烧烤系', accent: '#ff7b3b', bg: '#4a2216' },
  { id: 'staple', name: '主食', fullName: '街头主食系', accent: '#f0b243', bg: '#473316' },
  { id: 'noodle', name: '粉面', fullName: '热汤粉面系', accent: '#ff5d63', bg: '#4a1b24' },
  { id: 'seafood', name: '海鲜', fullName: '海鲜铁板系', accent: '#6cd9ff', bg: '#18364a' },
  { id: 'cuisine_oden', name: '料理', fullName: '关东煮·深夜料理系', accent: '#ffba52', bg: '#4a3118' },
];

export const CUISINE_MAP = Object.fromEntries(CUISINES.map((c) => [c.id, c]));

export const DISHES = [
  // 1. 烧烤系 (bbq)
  {
    id: 'dish_skewer',
    kind: 'dish',
    cuisine: 'bbq',
    name: '炭火烤串',
    shortName: '烤串',
    bubbleName: '烤串',
    guideTag: '点此烤串',
    spriteKey: 'dish_skewer',
    appliance: 'prop_grill',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 2000,
    price: 14,
    tier: 1,
    defaultUnlocked: true,
    unlockCost: 0,
    upgradeCosts: [110, 230, 420, 700],
    accent: '#ff7b3b',
    accentDark: '#8c2f16',
  },
  {
    id: 'dish_wings',
    kind: 'dish',
    cuisine: 'bbq',
    name: '蜜汁烤鸡翅',
    shortName: '烤鸡翅',
    bubbleName: '烤鸡翅',
    guideTag: '点烤鸡翅',
    spriteKey: 'dish_wings',
    appliance: 'prop_grill',
    ingredients: ['sauce'],
    cookMs: 2200,
    price: 20,
    tier: 2,
    defaultUnlocked: false,
    unlockCost: 220,
    upgradeCosts: [150, 310, 560, 920],
    accent: '#ff8e3c',
    accentDark: '#8a3914',
  },
  {
    id: 'dish_oyster',
    kind: 'dish',
    cuisine: 'bbq',
    name: '蒜蓉烤生蚝',
    shortName: '烤生蚝',
    bubbleName: '烤生蚝',
    guideTag: '点烤生蚝',
    spriteKey: 'dish_oyster',
    appliance: 'prop_grill',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 2400,
    price: 26,
    tier: 2,
    defaultUnlocked: false,
    unlockCost: 380,
    upgradeCosts: [200, 410, 720, 1180],
    accent: '#f5c342',
    accentDark: '#8a6214',
  },

  // 2. 主食系 (staple)
  {
    id: 'dish_wrap',
    kind: 'dish',
    cuisine: 'staple',
    name: '秘制卷饼',
    shortName: '卷饼',
    bubbleName: '卷饼',
    guideTag: '点此卷饼',
    spriteKey: 'dish_wrap',
    appliance: 'prop_grill',
    ingredients: ['sauce'],
    cookMs: 1750,
    price: 12,
    tier: 1,
    defaultUnlocked: true,
    unlockCost: 0,
    upgradeCosts: [95, 200, 360, 600],
    accent: '#f0b243',
    accentDark: '#855312',
  },
  {
    id: 'dish_friedrice',
    kind: 'dish',
    cuisine: 'staple',
    name: '铁板炒饭',
    shortName: '炒饭',
    bubbleName: '炒饭',
    guideTag: '点此炒饭',
    spriteKey: 'dish_friedrice',
    appliance: 'prop_grill',
    ingredients: ['cilantro'],
    cookMs: 2250,
    price: 21,
    tier: 2,
    defaultUnlocked: false,
    unlockCost: 240,
    upgradeCosts: [160, 330, 590, 960],
    accent: '#f5c84c',
    accentDark: '#8a6614',
  },
  {
    id: 'dish_dumpling',
    kind: 'dish',
    cuisine: 'staple',
    name: '脆皮锅贴',
    shortName: '锅贴',
    bubbleName: '锅贴',
    guideTag: '点此锅贴',
    spriteKey: 'dish_dumpling',
    appliance: 'prop_grill',
    ingredients: ['sauce'],
    cookMs: 2450,
    price: 27,
    tier: 2,
    defaultUnlocked: false,
    unlockCost: 420,
    upgradeCosts: [210, 430, 760, 1240],
    accent: '#e8a23c',
    accentDark: '#7d4d12',
  },

  // 3. 粉面系 (noodle)
  {
    id: 'dish_ramen',
    kind: 'dish',
    cuisine: 'noodle',
    name: '深夜拉面',
    shortName: '拉面',
    bubbleName: '拉面',
    guideTag: '点此拉面',
    spriteKey: 'dish_ramen',
    appliance: 'prop_pot',
    ingredients: ['cilantro'],
    cookMs: 2150,
    price: 15,
    tier: 1,
    defaultUnlocked: true,
    unlockCost: 0,
    upgradeCosts: [120, 250, 450, 740],
    accent: '#ff5d63',
    accentDark: '#87202b',
  },
  {
    id: 'dish_noodle_spicy',
    kind: 'dish',
    cuisine: 'noodle',
    name: '酸辣肥肠粉',
    shortName: '酸辣粉',
    bubbleName: '酸辣粉',
    guideTag: '点酸辣粉',
    spriteKey: 'dish_noodle_spicy',
    appliance: 'prop_pot',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 2350,
    price: 24,
    tier: 2,
    defaultUnlocked: false,
    unlockCost: 320,
    upgradeCosts: [185, 380, 680, 1100],
    accent: '#ff4f5e',
    accentDark: '#851c28',
  },
  {
    id: 'dish_hotpot',
    kind: 'dish',
    cuisine: 'noodle',
    name: '招牌海鲜锅',
    shortName: '海鲜锅',
    bubbleName: '海鲜锅',
    guideTag: '点海鲜锅',
    spriteKey: 'dish_hotpot',
    appliance: 'prop_pot',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 2850,
    price: 36,
    tier: 3,
    defaultUnlocked: false,
    unlockCost: 780,
    upgradeCosts: [300, 600, 1020, 1650],
    accent: '#ff5268',
    accentDark: '#851a2e',
  },

  // 4. 海鲜铁板系 (seafood)
  {
    id: 'dish_eel',
    kind: 'dish',
    cuisine: 'seafood',
    name: '铁板鳗鱼饭',
    shortName: '鳗鱼饭',
    bubbleName: '鳗鱼饭',
    guideTag: '点鳗鱼饭',
    spriteKey: 'dish_eel',
    appliance: 'prop_grill',
    ingredients: ['sauce'],
    cookMs: 2600,
    price: 30,
    tier: 2,
    defaultUnlocked: false,
    unlockCost: 520,
    upgradeCosts: [240, 480, 840, 1360],
    accent: '#e87e3c',
    accentDark: '#7a3412',
  },
  {
    id: 'dish_crayfish',
    kind: 'dish',
    cuisine: 'seafood',
    name: '麻辣小龙虾',
    shortName: '小龙虾',
    bubbleName: '小龙虾',
    guideTag: '点小龙虾',
    spriteKey: 'dish_crayfish',
    appliance: 'prop_pot',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 3000,
    price: 42,
    tier: 3,
    defaultUnlocked: false,
    unlockCost: 960,
    upgradeCosts: [360, 720, 1220, 1950],
    accent: '#ff4747',
    accentDark: '#851818',
  },
  {
    id: 'dish_lobster',
    kind: 'dish',
    cuisine: 'seafood',
    name: '炭烤大龙虾',
    shortName: '大龙虾',
    bubbleName: '大龙虾',
    guideTag: '点大龙虾',
    spriteKey: 'dish_lobster',
    appliance: 'prop_grill',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 3300,
    price: 54,
    tier: 3,
    defaultUnlocked: false,
    unlockCost: 1480,
    upgradeCosts: [480, 960, 1600, 2500],
    accent: '#ff6633',
    accentDark: '#8a2310',
  },

  // 5. 关东煮·深夜料理系 (cuisine_oden)
  {
    id: 'dish_oden',
    kind: 'dish',
    cuisine: 'cuisine_oden',
    name: '暖锅关东煮',
    shortName: '关东煮',
    bubbleName: '关东煮',
    guideTag: '点关东煮',
    spriteKey: 'dish_oden',
    cookingSpriteKey: 'fx_oden_pot',
    appliance: 'fx_oden_pot',
    multiServings: ODEN_POT_CONFIG.servingsPerPot,
    ingredients: ['cilantro'],
    cookMs: 1950,
    price: 18,
    tier: 1,
    defaultUnlocked: false,
    unlockCost: 140,
    upgradeCosts: [115, 240, 440, 720],
    accent: '#f0b84c',
    accentDark: '#855814',
  },
  {
    id: 'dish_tamago',
    kind: 'dish',
    cuisine: 'cuisine_oden',
    name: '爆汁玉子烧',
    shortName: '玉子烧',
    bubbleName: '玉子烧',
    guideTag: '点玉子烧',
    spriteKey: 'dish_tamago',
    appliance: 'prop_grill',
    ingredients: ['sauce'],
    cookMs: 2200,
    price: 25,
    tier: 2,
    defaultUnlocked: false,
    unlockCost: 280,
    upgradeCosts: [175, 360, 640, 1040],
    accent: '#ffd052',
    accentDark: '#8f6214',
  },
  {
    id: 'dish_tempura',
    kind: 'dish',
    cuisine: 'cuisine_oden',
    name: '酥炸天妇罗',
    shortName: '天妇罗',
    bubbleName: '天妇罗',
    guideTag: '点天妇罗',
    spriteKey: 'dish_tempura',
    appliance: 'prop_grill',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 2500,
    price: 32,
    tier: 2,
    defaultUnlocked: false,
    unlockCost: 420,
    upgradeCosts: [220, 450, 790, 1280],
    accent: '#ff9d42',
    accentDark: '#854614',
  },
  {
    id: 'dish_sukiyaki',
    kind: 'dish',
    cuisine: 'cuisine_oden',
    name: '寿喜肥牛锅',
    shortName: '寿喜锅',
    bubbleName: '寿喜锅',
    guideTag: '点寿喜锅',
    spriteKey: 'dish_sukiyaki',
    cookingSpriteKey: 'fx_oden_pot',
    appliance: 'fx_oden_pot',
    multiServings: ODEN_POT_CONFIG.servingsPerPot,
    ingredients: ['cilantro', 'sauce'],
    cookMs: 2950,
    price: 48,
    tier: 3,
    defaultUnlocked: false,
    unlockCost: 780,
    upgradeCosts: [340, 680, 1160, 1850],
    accent: '#ff6e42',
    accentDark: '#872414',
  },

  // 6. 5 心羁绊隐藏私房菜（4 道，与 16 道常规菜合为 20 道热菜！）
  ...HIDDEN_PRIVATE_DISHES,
];

export const DISH_MAP = Object.fromEntries(DISHES.map((d) => [d.id, d]));

export const ORDER_ITEM_MAP = {
  ...DRINK_MAP,
  ...DISH_MAP,
};

export const DEFAULT_UNLOCKED_DISHES = ['dish_skewer', 'dish_wrap', 'dish_ramen'];

// 顾客等待神情 4 阶段阈值（>=0.65 常态正常；0.38~0.65 焦急流汗；<0.38 暴躁冒烟；<0.24 闪烁红怒标；eating 满足干饭）
export const CUSTOMER_MOOD_THRESHOLDS = {
  worried: 0.65,
  angry: 0.38,
  furiousFx: 0.24,
};

export function getCustomerMood(guest) {
  if (!guest) return 'normal';
  if (guest.status === 'eating') return 'happy';
  const maxP = Math.max(1, Number(guest.maxPatienceMs) || 1);
  const ratio = Math.max(0, Math.min(1, (Number(guest.patienceMs) || 0) / maxP));
  if (ratio < CUSTOMER_MOOD_THRESHOLDS.angry) return 'angry';
  if (ratio < CUSTOMER_MOOD_THRESHOLDS.worried) return 'worried';
  return 'normal';
}

// 30 位高辨识度 100% 原创中式夜市像素食客（5 位 VIP：大橘猫1.5× / 招财柴犬1.5× / 胖团熊猫1.5× / 墨镜柯基1.45× / 探店博主1.4×）
export const CUSTOMERS = [
  {
    id: 'cust_diver',
    name: '渔港老吴',
    spriteKey: 'cust_diver',
    isVip: false,
    tipMult: 1.0,
    patienceSec: 32,
    favorites: ['drink_tea', 'drink_beer', 'dish_skewer', 'dish_oyster', 'dish_hotpot', 'dish_crayfish', 'dish_lobster'],
  },
  {
    id: 'cust_cat',
    name: '大橘猫VIP',
    spriteKey: 'cust_cat',
    isVip: true,
    tipMult: 1.5,
    patienceSec: 30,
    favorites: ['dish_skewer', 'dish_wings', 'dish_ramen', 'dish_oyster', 'dish_eel', 'dish_hotpot', 'dish_lobster', 'dish_oden', 'dish_tamago', 'dish_sukiyaki', 'drink_tea'],
  },
  {
    id: 'cust_coder',
    name: '深夜码农',
    spriteKey: 'cust_coder',
    isVip: false,
    tipMult: 1.05,
    patienceSec: 28,
    favorites: ['drink_water', 'drink_tea', 'dish_wrap', 'dish_friedrice', 'dish_ramen', 'dish_noodle_spicy', 'dish_eel', 'dish_oden', 'dish_tempura'],
  },
  {
    id: 'cust_rocker',
    name: '摇滚酷妹',
    spriteKey: 'cust_rocker',
    isVip: false,
    tipMult: 1.08,
    patienceSec: 26,
    favorites: ['drink_beer', 'dish_skewer', 'dish_wings', 'dish_oyster', 'dish_crayfish', 'dish_wrap'],
  },
  {
    id: 'cust_foodie',
    name: '胡子老饕',
    spriteKey: 'cust_foodie',
    isVip: false,
    tipMult: 1.2,
    patienceSec: 26,
    favorites: ['dish_oyster', 'dish_eel', 'dish_hotpot', 'dish_crayfish', 'dish_lobster', 'dish_dumpling', 'dish_skewer', 'dish_oden', 'dish_tempura', 'dish_sukiyaki'],
  },
  {
    id: 'cust_salary',
    name: '微醺白领',
    spriteKey: 'cust_salary',
    isVip: false,
    tipMult: 1.06,
    patienceSec: 29,
    favorites: ['drink_beer', 'drink_water', 'dish_wrap', 'dish_dumpling', 'dish_eel', 'dish_ramen', 'dish_oden', 'dish_tamago'],
  },
  {
    id: 'cust_rider',
    name: '外卖小哥',
    spriteKey: 'cust_rider',
    isVip: false,
    tipMult: 1.1,
    patienceSec: 23,
    favorites: ['drink_water', 'drink_tea', 'dish_wrap', 'dish_friedrice', 'dish_skewer', 'dish_ramen'],
  },
  {
    id: 'cust_auntie',
    name: '广场舞姨',
    spriteKey: 'cust_auntie',
    isVip: false,
    tipMult: 1.05,
    patienceSec: 31,
    favorites: ['drink_tea', 'drink_water', 'dish_skewer', 'dish_dumpling', 'dish_noodle_spicy', 'dish_hotpot'],
  },
  {
    id: 'cust_biker',
    name: '机车硬汉',
    spriteKey: 'cust_biker',
    isVip: false,
    tipMult: 1.2,
    patienceSec: 25,
    favorites: ['drink_beer', 'dish_skewer', 'dish_wings', 'dish_oyster', 'dish_crayfish', 'dish_lobster'],
  },
  {
    id: 'cust_student',
    name: '通宵学妹',
    spriteKey: 'cust_student',
    isVip: false,
    tipMult: 1.0,
    patienceSec: 30,
    favorites: ['drink_tea', 'drink_water', 'dish_wrap', 'dish_friedrice', 'dish_noodle_spicy', 'dish_ramen'],
  },
  {
    id: 'cust_shiba',
    name: '招财柴犬VIP',
    spriteKey: 'cust_shiba',
    isVip: true,
    tipMult: 1.5,
    patienceSec: 29,
    favorites: ['drink_tea', 'drink_water', 'dish_skewer', 'dish_wings', 'dish_ramen', 'dish_eel', 'dish_hotpot', 'dish_lobster'],
  },
  {
    id: 'cust_uncle',
    name: '摇扇大爷',
    spriteKey: 'cust_uncle',
    isVip: false,
    tipMult: 1.0,
    patienceSec: 36,
    favorites: ['drink_tea', 'drink_beer', 'dish_skewer', 'dish_dumpling', 'dish_ramen', 'dish_oyster', 'dish_hotpot'],
  },
  {
    id: 'cust_artist',
    name: '画家姐姐',
    spriteKey: 'cust_artist',
    isVip: false,
    tipMult: 1.15,
    patienceSec: 28,
    favorites: ['drink_tea', 'drink_beer', 'dish_wrap', 'dish_oyster', 'dish_eel', 'dish_dumpling'],
  },
  {
    id: 'cust_streamer',
    name: '探店博主',
    spriteKey: 'cust_streamer',
    isVip: true,
    tipMult: 1.4,
    patienceSec: 25,
    favorites: ['drink_beer', 'drink_tea', 'dish_wings', 'dish_oyster', 'dish_crayfish', 'dish_lobster', 'dish_hotpot', 'dish_oden', 'dish_tamago', 'dish_tempura', 'dish_sukiyaki'],
  },
  {
    id: 'cust_nurse',
    name: '夜班护士',
    spriteKey: 'cust_nurse',
    isVip: false,
    tipMult: 1.1,
    patienceSec: 27,
    favorites: ['drink_tea', 'drink_water', 'dish_ramen', 'dish_noodle_spicy', 'dish_friedrice', 'dish_hotpot'],
  },
  {
    id: 'cust_boxer',
    name: '健身猛男',
    spriteKey: 'cust_boxer',
    isVip: false,
    tipMult: 1.12,
    patienceSec: 24,
    favorites: ['drink_water', 'dish_skewer', 'dish_wings', 'dish_oyster', 'dish_eel', 'dish_lobster'],
  },
  {
    id: 'cust_granny',
    name: '慈祥阿婆',
    spriteKey: 'cust_granny',
    isVip: false,
    tipMult: 1.05,
    patienceSec: 37,
    favorites: ['drink_tea', 'dish_ramen', 'dish_dumpling', 'dish_wrap', 'dish_eel', 'dish_hotpot'],
  },
  {
    id: 'cust_skater',
    name: '滑板少年',
    spriteKey: 'cust_skater',
    isVip: false,
    tipMult: 1.08,
    patienceSec: 24,
    favorites: ['drink_water', 'drink_beer', 'dish_skewer', 'dish_wings', 'dish_friedrice', 'dish_crayfish'],
  },
  {
    id: 'cust_hanfu',
    name: '汉服姑娘',
    spriteKey: 'cust_hanfu',
    isVip: false,
    tipMult: 1.18,
    patienceSec: 31,
    favorites: ['drink_tea', 'dish_oyster', 'dish_eel', 'dish_dumpling', 'dish_hotpot', 'dish_ramen', 'dish_oden', 'dish_tamago', 'dish_tempura'],
  },
  {
    id: 'cust_panda',
    name: '胖团熊猫VIP',
    spriteKey: 'cust_panda',
    isVip: true,
    tipMult: 1.5,
    patienceSec: 33,
    favorites: ['drink_tea', 'drink_water', 'dish_friedrice', 'dish_dumpling', 'dish_ramen', 'dish_eel', 'dish_hotpot', 'dish_lobster', 'dish_oden', 'dish_sukiyaki'],
  },
  {
    id: 'cust_doctor',
    name: '儒雅医生',
    spriteKey: 'cust_doctor',
    isVip: false,
    tipMult: 1.15,
    patienceSec: 29,
    favorites: ['drink_tea', 'drink_water', 'dish_ramen', 'dish_dumpling', 'dish_eel', 'dish_hotpot'],
  },
  {
    id: 'cust_sailor',
    name: '远洋水手',
    spriteKey: 'cust_sailor',
    isVip: false,
    tipMult: 1.14,
    patienceSec: 28,
    favorites: ['drink_beer', 'dish_oyster', 'dish_crayfish', 'dish_lobster', 'dish_hotpot', 'dish_skewer'],
  },
  {
    id: 'cust_musician',
    name: '民谣歌手',
    spriteKey: 'cust_musician',
    isVip: false,
    tipMult: 1.12,
    patienceSec: 32,
    favorites: ['drink_beer', 'drink_tea', 'dish_skewer', 'dish_wings', 'dish_noodle_spicy', 'dish_ramen'],
  },
  {
    id: 'cust_barista',
    name: '咖啡师兄',
    spriteKey: 'cust_barista',
    isVip: false,
    tipMult: 1.1,
    patienceSec: 30,
    favorites: ['drink_tea', 'drink_water', 'dish_wrap', 'dish_friedrice', 'dish_eel', 'dish_oyster'],
  },
  {
    id: 'cust_dj',
    name: '霓虹DJ',
    spriteKey: 'cust_dj',
    isVip: false,
    tipMult: 1.22,
    patienceSec: 23,
    favorites: ['drink_beer', 'dish_wings', 'dish_crayfish', 'dish_lobster', 'dish_noodle_spicy'],
  },
  {
    id: 'cust_chef_guest',
    name: '隔壁厨师',
    spriteKey: 'cust_chef_guest',
    isVip: false,
    tipMult: 1.25,
    patienceSec: 27,
    favorites: ['drink_beer', 'dish_friedrice', 'dish_noodle_spicy', 'dish_eel', 'dish_crayfish', 'dish_lobster'],
  },
  {
    id: 'cust_tourist',
    name: '背包驴友',
    spriteKey: 'cust_tourist',
    isVip: false,
    tipMult: 1.16,
    patienceSec: 31,
    favorites: ['drink_water', 'drink_beer', 'dish_skewer', 'dish_dumpling', 'dish_noodle_spicy', 'dish_crayfish'],
  },
  {
    id: 'cust_ol',
    name: '干练白领',
    spriteKey: 'cust_ol',
    isVip: false,
    tipMult: 1.18,
    patienceSec: 26,
    favorites: ['drink_tea', 'drink_beer', 'dish_oyster', 'dish_eel', 'dish_noodle_spicy', 'dish_ramen'],
  },
  {
    id: 'cust_corgi',
    name: '墨镜柯基VIP',
    spriteKey: 'cust_corgi',
    isVip: true,
    tipMult: 1.45,
    patienceSec: 28,
    favorites: ['drink_water', 'drink_tea', 'dish_wings', 'dish_friedrice', 'dish_crayfish', 'dish_lobster', 'dish_hotpot'],
  },
  {
    id: 'cust_opera',
    name: '戏迷票友',
    spriteKey: 'cust_opera',
    isVip: false,
    tipMult: 1.2,
    patienceSec: 34,
    favorites: ['drink_tea', 'dish_ramen', 'dish_dumpling', 'dish_eel', 'dish_hotpot', 'dish_lobster'],
  },
];

export const CUSTOMER_MAP = Object.fromEntries(CUSTOMERS.map((c) => [c.id, c]));

// 5 种每日夜市主题事件轮替（驱动玩家搭配 4 大菜系 6 道今日菜单！）
export const NIGHT_EVENTS = [
  {
    id: 'bbq_night',
    name: '炭火撸串夜',
    shortTag: '烧烤+25%',
    desc: '烧烤系热卖 · 售价+25%',
    cuisineBonus: 'bbq',
    drinkBonus: false,
    priceMult: 1.25,
    cuisineWeightBoost: 1.6,
    drinkRatioBoost: 0,
    flowScale: 1.0,
    doubleOrderBoost: 0,
    vipBoost: 0,
    comboTipMult: 1.0,
    accent: '#ff7b3b',
    bg: '#4a2116',
  },
  {
    id: 'beer_fest',
    name: '海港啤酒节',
    shortTag: '饮品+35%',
    desc: '饮品需求大增 · 饮品+35%',
    cuisineBonus: null,
    drinkBonus: true,
    priceMult: 1.35,
    cuisineWeightBoost: 1.0,
    drinkRatioBoost: 0.16,
    flowScale: 1.04,
    doubleOrderBoost: 0,
    vipBoost: 0,
    comboTipMult: 1.0,
    accent: '#ffd659',
    bg: '#473314',
  },
  {
    id: 'rain_noodle',
    name: '细雨暖胃夜',
    shortTag: '粉面料理+30%',
    desc: '粉面·料理+30% · 客流缓大单多',
    cuisineBonus: 'noodle',
    secondaryCuisineBonus: 'cuisine_oden',
    drinkBonus: false,
    priceMult: 1.3,
    cuisineWeightBoost: 1.55,
    drinkRatioBoost: -0.06,
    flowScale: 0.94,
    doubleOrderBoost: 0.12,
    vipBoost: 0,
    comboTipMult: 1.0,
    accent: '#6cd9ff',
    bg: '#19354a',
  },
  {
    id: 'foodie_visit',
    name: '美食探店夜',
    shortTag: 'VIP·连击×2',
    desc: 'VIP大增 · 连击小费加倍',
    cuisineBonus: null,
    drinkBonus: false,
    priceMult: 1.0,
    cuisineWeightBoost: 1.0,
    drinkRatioBoost: 0,
    flowScale: 1.05,
    doubleOrderBoost: 0.04,
    vipBoost: 0.16,
    comboTipMult: 2.0,
    accent: '#ff96b8',
    bg: '#4a1e35',
  },
  {
    id: 'seafood_fest',
    name: '海鲜排档祭',
    shortTag: '海鲜+30%',
    desc: '海鲜铁板系热卖 · 售价+30%',
    cuisineBonus: 'seafood',
    drinkBonus: false,
    priceMult: 1.3,
    cuisineWeightBoost: 1.65,
    drinkRatioBoost: -0.04,
    flowScale: 1.02,
    doubleOrderBoost: 0.06,
    vipBoost: 0.04,
    comboTipMult: 1.0,
    accent: '#5ee39a',
    bg: '#163d2d',
  },
];

export const NIGHT_EVENT_MAP = Object.fromEntries(NIGHT_EVENTS.map((e) => [e.id, e]));

export function getNightEventForDay(dayNumber) {
  const n = Math.max(1, Math.floor(Number(dayNumber) || 1));
  return NIGHT_EVENTS[(n - 1) % NIGHT_EVENTS.length];
}

// 每日支线小目标生成器（打烊达标额外奖励 ¥60~¥180）
export function getDailyGoalForDay(dayNumber, nightEvent) {
  const n = Math.max(1, Math.floor(Number(dayNumber) || 1));
  const reward = Math.min(180, 60 + Math.floor((n - 1) * 10));
  const ev = nightEvent || getNightEventForDay(n);
  const slot = (n - 1) % 4;
  if (slot === 0) {
    const target = Math.min(6, 4 + Math.floor(n / 5));
    const hotName = ev && ev.cuisineBonus && CUISINE_MAP[ev.cuisineBonus]
      ? `${CUISINE_MAP[ev.cuisineBonus].name}菜`
      : '招牌热菜';
    return {
      id: `goal_hot_${n}`,
      type: 'hot_sales',
      title: `卖出${target}道热销菜`,
      shortTitle: `热销菜`,
      targetCuisine: ev && ev.cuisineBonus ? ev.cuisineBonus : null,
      target,
      reward,
      desc: `今日售出${target}道${hotName}`,
    };
  }
  if (slot === 1) {
    const target = Math.min(5, 3 + Math.floor(n / 6));
    return {
      id: `goal_perfect_${n}`,
      type: 'perfect_drinks',
      title: `完美倒饮${target}杯`,
      shortTitle: '完美杯',
      targetCuisine: null,
      target,
      reward,
      desc: `金线完美出杯${target}次`,
    };
  }
  if (slot === 2) {
    const target = Math.min(8, 5 + Math.floor(n / 5));
    return {
      id: `goal_combo_${n}`,
      type: 'max_combo',
      title: `连击达${target}次`,
      shortTitle: '连击',
      targetCuisine: null,
      target,
      reward,
      desc: `单日最高连击达${target}次`,
    };
  }
  const minServed = Math.min(10, 6 + Math.floor(n / 4));
  return {
    id: `goal_zero_miss_${n}`,
    type: 'zero_missed',
    title: '零客气走',
    shortTitle: '零气走',
    targetCuisine: null,
    target: minServed,
    reward,
    desc: `服务满${minServed}位且零客气走`,
  };
}

// 真实波峰波谷客流时段定义（覆盖 90 秒营业周期）
export const WAVE_PHASES = [
  {
    id: 'warmup',
    name: '开店热身',
    startSec: 0,
    endSec: 12,
    intervalMs: 4800,
    pairChance: 0,
    drinkRatio: 0.45,
    badgeColor: '#5ee39a',
    badgeBg: '#193d2d',
  },
  {
    id: 'evening_rush',
    name: '晚市热潮',
    startSec: 12,
    endSec: 35,
    intervalMs: 4900,
    pairChance: 0.36,
    drinkRatio: 0.42,
    badgeColor: '#ffba42',
    badgeBg: '#4d2b14',
  },
  {
    id: 'lull',
    name: '客流波谷',
    startSec: 35,
    endSec: 46,
    intervalMs: 9600,
    pairChance: 0,
    drinkRatio: 0.5,
    badgeColor: '#6cd9ff',
    badgeBg: '#18344a',
  },
  {
    id: 'midnight_peak',
    name: '深夜爆单',
    startSec: 46,
    endSec: 90,
    intervalMs: 3900,
    pairChance: 0.5,
    drinkRatio: 0.38,
    badgeColor: '#ff6666',
    badgeBg: '#521822',
  },
];

// 12 个特色营业日关卡 + 通关第 12 天后无限动态生成第 13 天+ 无尽夜宵模式（绝无 3 关上限！）
export const DAYS = [
  {
    day: 1,
    name: '第1天',
    subtitle: '巷口试营业',
    durationSec: 90,
    targetCoins: 105,
    speedMult: 0.62,
    pairScale: 0.0,
    vipChance: 0.14,
    doubleOrderChance: 0.0,
    drinkRatioBias: 0.46,
    patienceScale: 1.12,
  },
  {
    day: 2,
    name: '第2天',
    subtitle: '下班第一杯',
    durationSec: 90,
    targetCoins: 155,
    speedMult: 0.74,
    pairScale: 0.15,
    vipChance: 0.16,
    doubleOrderChance: 0.1,
    drinkRatioBias: 0.52,
    patienceScale: 1.06,
  },
  {
    day: 3,
    name: '第3天',
    subtitle: '海港晚高峰',
    durationSec: 90,
    targetCoins: 220,
    speedMult: 0.88,
    pairScale: 0.4,
    vipChance: 0.2,
    doubleOrderChance: 0.16,
    drinkRatioBias: 0.4,
    patienceScale: 1.02,
  },
  {
    day: 4,
    name: '第4天',
    subtitle: '撸串夜宵档',
    durationSec: 90,
    targetCoins: 295,
    speedMult: 1.0,
    pairScale: 0.65,
    vipChance: 0.22,
    doubleOrderChance: 0.2,
    drinkRatioBias: 0.34,
    patienceScale: 0.99,
  },
  {
    day: 5,
    name: '第5天',
    subtitle: '生蚝夜市节',
    durationSec: 90,
    targetCoins: 375,
    speedMult: 1.12,
    pairScale: 0.82,
    vipChance: 0.25,
    doubleOrderChance: 0.24,
    drinkRatioBias: 0.36,
    patienceScale: 0.96,
  },
  {
    day: 6,
    name: '第6天',
    subtitle: '老饕寻味夜',
    durationSec: 90,
    targetCoins: 460,
    speedMult: 1.24,
    pairScale: 0.95,
    vipChance: 0.28,
    doubleOrderChance: 0.28,
    drinkRatioBias: 0.35,
    patienceScale: 0.94,
  },
  {
    day: 7,
    name: '第7天',
    subtitle: '周末啤酒节',
    durationSec: 90,
    targetCoins: 565,
    speedMult: 1.36,
    pairScale: 1.0,
    vipChance: 0.28,
    doubleOrderChance: 0.33,
    drinkRatioBias: 0.54,
    patienceScale: 0.92,
  },
  {
    day: 8,
    name: '第8天',
    subtitle: '雨夜暖心面',
    durationSec: 90,
    targetCoins: 685,
    speedMult: 1.48,
    pairScale: 1.0,
    vipChance: 0.3,
    doubleOrderChance: 0.37,
    drinkRatioBias: 0.35,
    patienceScale: 0.9,
  },
  {
    day: 9,
    name: '第9天',
    subtitle: '深夜加班潮',
    durationSec: 90,
    targetCoins: 820,
    speedMult: 1.6,
    pairScale: 1.0,
    vipChance: 0.32,
    doubleOrderChance: 0.41,
    drinkRatioBias: 0.4,
    patienceScale: 0.88,
  },
  {
    day: 10,
    name: '第10天',
    subtitle: '鳗鱼祭典夜',
    durationSec: 90,
    targetCoins: 1000,
    speedMult: 1.72,
    pairScale: 1.0,
    vipChance: 0.35,
    doubleOrderChance: 0.45,
    drinkRatioBias: 0.35,
    patienceScale: 0.87,
  },
  {
    day: 11,
    name: '第11天',
    subtitle: '海鲜狂欢宴',
    durationSec: 90,
    targetCoins: 1230,
    speedMult: 1.84,
    pairScale: 1.0,
    vipChance: 0.38,
    doubleOrderChance: 0.49,
    drinkRatioBias: 0.34,
    patienceScale: 0.85,
  },
  {
    day: 12,
    name: '第12天',
    subtitle: '传说深夜食堂',
    durationSec: 90,
    targetCoins: 1500,
    speedMult: 1.96,
    pairScale: 1.0,
    vipChance: 0.42,
    doubleOrderChance: 0.54,
    drinkRatioBias: 0.36,
    patienceScale: 0.84,
  },
];

export function getDayConfig(dayNumber) {
  const n = Math.max(1, Math.floor(Number(dayNumber) || 1));
  if (n <= DAYS.length) {
    return DAYS[n - 1];
  }
  const extra = n - DAYS.length;
  return {
    day: n,
    name: `第${n}天`,
    subtitle: `无尽夜宵·第${n}天`,
    isEndless: true,
    durationSec: 90,
    targetCoins: 1500 + extra * 230,
    speedMult: Math.min(2.85, 1.98 + extra * 0.09),
    pairScale: 1.0,
    vipChance: Math.min(0.56, 0.42 + extra * 0.02),
    doubleOrderChance: Math.min(0.76, 0.55 + extra * 0.03),
    drinkRatioBias: 0.38,
    patienceScale: Math.max(0.72, 0.84 - extra * 0.015),
  };
}

// 店铺扩建梯次（Lv.0 → Lv.3 重平衡：¥380 / ¥860 / ¥1680，防前两天秒满！）
export const SHOP_TIERS = [
  {
    level: 0,
    name: '街边小排档',
    cost: 0,
    seats: 3,
    stoves: 3,
    maxQueue: 3,
    staffSlots: 1,
    tipBonus: 0,
    patienceBonus: 0,
    desc: '3席 · 3灶 · 员工上限1人',
  },
  {
    level: 1,
    name: '扩建后厨',
    cost: 380,
    seats: 3,
    stoves: 4,
    maxQueue: 4,
    staffSlots: 2,
    tipBonus: 0,
    patienceBonus: 0,
    desc: '解锁4灶位 · 排队4 · 员工2人',
  },
  {
    level: 2,
    name: '拓展四席吧台',
    cost: 860,
    seats: 4,
    stoves: 4,
    maxQueue: 5,
    staffSlots: 3,
    tipBonus: 0,
    patienceBonus: 0,
    desc: '扩建4吧台席 · 排队5 · 员工3人',
  },
  {
    level: 3,
    name: '深夜旗舰店',
    cost: 1680,
    seats: 4,
    stoves: 4,
    maxQueue: 5,
    staffSlots: 4,
    tipBonus: 0.25,
    patienceBonus: 0.15,
    desc: '小费+25% · 耐心+15% · 员工4人',
  },
];

// 6 项深度设备升级（Lv.0 → Lv.5 重平衡：110~1550 阶梯拉开！）
export const UPGRADES = [
  {
    id: 'stove',
    name: '极速炭炉',
    desc: '烹制提速+12%/级',
    spriteKey: 'prop_grill',
    maxLevel: 5,
    costs: [130, 280, 520, 880, 1420],
  },
  {
    id: 'jars',
    name: '大号料坛',
    desc: '料容+1格·切熬+12%',
    spriteKey: 'mat_cilantro',
    maxLevel: 5,
    costs: [110, 240, 450, 760, 1220],
  },
  {
    id: 'dispenser',
    name: '自动茶酒机',
    desc: '桶容+1·完美线加宽',
    spriteKey: 'mat_keg',
    maxLevel: 5,
    costs: [120, 260, 480, 810, 1300],
  },
  {
    id: 'curtain',
    name: '招财暖帘',
    desc: '菜价与小费+10%/级',
    spriteKey: 'prop_lantern',
    maxLevel: 5,
    costs: [145, 310, 580, 960, 1550],
  },
  {
    id: 'stools',
    name: '舒适软凳',
    desc: '顾客耐心+12%/级',
    spriteKey: 'fx_heart',
    maxLevel: 5,
    costs: [115, 250, 460, 780, 1260],
  },
  {
    id: 'cookware',
    name: '精工厨具',
    desc: '降切熬·连击加奖',
    spriteKey: 'prop_pot',
    maxLevel: 5,
    costs: [135, 290, 540, 900, 1460],
  },
];

export const UPGRADE_MAP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

// 3 档每日广告招人 & 揽客
export const AD_CAMPAIGNS = [
  {
    id: 'ad_flyer',
    name: '街巷传单',
    shortDesc: '刷2位简历',
    cost: 65,
    candidateCount: 2,
    flowBonus: 0,
    vipBonus: 0,
    minTier: 1,
    guaranteeElite: false,
    accent: '#5ee39a',
  },
  {
    id: 'ad_radio',
    name: '海港广播',
    shortDesc: '3简历+15%客',
    cost: 165,
    candidateCount: 3,
    flowBonus: 0.15,
    vipBonus: 0.03,
    minTier: 1,
    guaranteeElite: false,
    accent: '#6cd9ff',
  },
  {
    id: 'ad_influencer',
    name: '网红探店',
    shortDesc: '王牌+25%客',
    cost: 340,
    candidateCount: 3,
    flowBonus: 0.25,
    vipBonus: 0.1,
    minTier: 2,
    guaranteeElite: true,
    accent: '#ffd659',
  },
];

export const AD_CAMPAIGN_MAP = Object.fromEntries(AD_CAMPAIGNS.map((a) => [a.id, a]));

// 8 位 100% 原创中式夜市像素员工池（重平衡身价 ¥240~¥2100 + 陡峭培训费曲线 Lv.1→Lv.7！）
export const MAX_STAFF_LEVEL = 7;
export const STAFF_TRAIN_MULTS = [1, 1.8, 3.1, 5.0, 7.6, 11.2];

export const STAFF_POOL = [
  {
    id: 'staff_xiaomei',
    name: '林小满',
    shortName: '小满',
    title: '擦桌实习生',
    role: 'cleaner',
    tier: 1,
    hireCost: 240,
    dailyWage: 18,
    trainBaseCost: 85,
    specialty: '擦桌收碗·协助端饮',
    baseStats: { cooking: 15, serving: 36, prep: 28, charm: 35 },
    growth: { cooking: 4, serving: 10, prep: 8, charm: 9 },
    skillLv3: 'Lv.3连擦带端茶',
    skillLv5: 'Lv.5闪亮擦桌+¥3',
    accent: '#ffaa3b',
  },
  {
    id: 'staff_aqiang',
    name: '赵大奔',
    shortName: '大奔',
    title: '飞毛腿跑堂',
    role: 'runner',
    tier: 1,
    hireCost: 420,
    dailyWage: 30,
    trainBaseCost: 110,
    specialty: '跑堂上菜·自动倒饮',
    baseStats: { cooking: 22, serving: 52, prep: 24, charm: 30 },
    growth: { cooking: 5, serving: 12, prep: 6, charm: 7 },
    skillLv3: 'Lv.3疾风跑堂',
    skillLv5: 'Lv.5完美连上',
    accent: '#ff5d63',
  },
  {
    id: 'staff_cuihua',
    name: '王翠花',
    shortName: '翠花',
    title: '备料巧手',
    role: 'prep',
    tier: 1,
    hireCost: 520,
    dailyWage: 36,
    trainBaseCost: 125,
    specialty: '自动补菜酱茶桶',
    baseStats: { cooking: 28, serving: 26, prep: 58, charm: 32 },
    growth: { cooking: 6, serving: 6, prep: 13, charm: 7 },
    skillLv3: 'Lv.3双罐速补',
    skillLv5: 'Lv.5满料神手',
    accent: '#5ee39a',
  },
  {
    id: 'staff_tiezhu',
    name: '周铁柱',
    shortName: '铁柱',
    title: '炭火烧烤汉',
    role: 'cook',
    tier: 2,
    hireCost: 680,
    dailyWage: 45,
    trainBaseCost: 150,
    specialty: '后厨自动备餐烤菜',
    baseStats: { cooking: 58, serving: 28, prep: 36, charm: 24 },
    growth: { cooking: 13, serving: 7, prep: 8, charm: 5 },
    skillLv3: 'Lv.3猛火快烤',
    skillLv5: 'Lv.5硬菜主烤',
    accent: '#ff7b3b',
  },
  {
    id: 'staff_laozhou',
    name: '许清茶',
    shortName: '清茶',
    title: '茶饮老师傅',
    role: 'barista',
    tier: 2,
    hireCost: 820,
    dailyWage: 52,
    trainBaseCost: 170,
    specialty: '自动倒出完美饮品',
    baseStats: { cooking: 24, serving: 56, prep: 46, charm: 48 },
    growth: { cooking: 5, serving: 12, prep: 10, charm: 11 },
    skillLv3: 'Lv.3换桶泡茶',
    skillLv5: 'Lv.5完美率90%',
    accent: '#6cd9ff',
  },
  {
    id: 'staff_catgirl',
    name: '苏糖糖',
    shortName: '糖糖',
    title: '元气迎宾',
    role: 'host',
    tier: 2,
    hireCost: 960,
    dailyWage: 60,
    trainBaseCost: 190,
    specialty: '擦桌迎宾·安抚耐心',
    baseStats: { cooking: 20, serving: 48, prep: 34, charm: 68 },
    growth: { cooking: 5, serving: 10, prep: 7, charm: 14 },
    skillLv3: 'Lv.3微笑回耐',
    skillLv5: 'Lv.5招财猫铃',
    accent: '#ff96b8',
  },
  {
    id: 'staff_ahao',
    name: '顾承豪',
    shortName: '承豪',
    title: '铁板王牌大厨',
    role: 'chef',
    tier: 3,
    hireCost: 1380,
    dailyWage: 82,
    trainBaseCost: 225,
    specialty: '快烹全菜含高级菜',
    baseStats: { cooking: 76, serving: 45, prep: 48, charm: 42 },
    growth: { cooking: 15, serving: 9, prep: 10, charm: 8 },
    skillLv3: 'Lv.3双灶连烹',
    skillLv5: 'Lv.5名厨加价',
    accent: '#ffd659',
  },
  {
    id: 'staff_laodie',
    name: '陈老爹',
    shortName: '老爹',
    title: '夜市传奇老掌柜',
    role: 'legend',
    tier: 3,
    hireCost: 2100,
    dailyWage: 115,
    trainBaseCost: 280,
    specialty: '全店自动全能救场',
    baseStats: { cooking: 82, serving: 82, prep: 78, charm: 76 },
    growth: { cooking: 15, serving: 15, prep: 14, charm: 14 },
    skillLv3: 'Lv.3掌勺极速',
    skillLv5: 'Lv.5传奇全满',
    accent: '#b98cff',
  },
];

export const STAFF_MAP = Object.fromEntries(STAFF_POOL.map((s) => [s.id, s]));

export function getStaffStats(staffId, level) {
  const def = STAFF_MAP[staffId];
  if (!def) return { cooking: 10, serving: 10, prep: 10, charm: 10 };
  const lv = Math.max(1, Math.min(MAX_STAFF_LEVEL, Math.floor(level || 1)));
  const bonus = lv - 1;
  return {
    cooking: def.baseStats.cooking + def.growth.cooking * bonus,
    serving: def.baseStats.serving + def.growth.serving * bonus,
    prep: def.baseStats.prep + def.growth.prep * bonus,
    charm: def.baseStats.charm + def.growth.charm * bonus,
  };
}

export function getStaffTrainCost(staffId, currentLevel) {
  const def = STAFF_MAP[staffId];
  const lv = Math.max(1, Math.floor(currentLevel || 1));
  if (!def || lv >= MAX_STAFF_LEVEL) return 0;
  const mult = STAFF_TRAIN_MULTS[lv - 1] || STAFF_TRAIN_MULTS[STAFF_TRAIN_MULTS.length - 1];
  return Math.round(def.trainBaseCost * mult);
}

export function resolveDishDef(dishId, customDishes) {
  if (!dishId) return null;
  if (typeof dishId === 'object') return dishId;
  if (DISH_MAP[dishId]) return DISH_MAP[dishId];
  if (Array.isArray(customDishes)) {
    for (let i = 0; i < customDishes.length; i++) {
      if (customDishes[i] && customDishes[i].id === dishId) return customDishes[i];
    }
  }
  return null;
}

export function resolveOrderItemDef(itemId, customDishes) {
  if (!itemId) return null;
  if (typeof itemId === 'object') return itemId;
  if (ORDER_ITEM_MAP[itemId]) return ORDER_ITEM_MAP[itemId];
  return resolveDishDef(itemId, customDishes);
}

export function getDisplayShopName(state) {
  if (state && typeof state.customShopName === 'string') {
    const trimmed = state.customShopName.trim();
    if (trimmed.length > 0) return trimmed;
  }
  return formatPlaqueName(state && state.plaquePrefix, state && state.plaqueSuffix);
}

export function getDishEffectivePrice(dishId, dishLevel, goldStarLevel, customDishes) {
  const dish = resolveDishDef(dishId, customDishes);
  if (!dish) return 12;
  const lv = Math.max(1, Math.min(MAX_DISH_LEVEL, Math.floor(dishLevel || 1)));
  const starMult = getGoldStarPriceMult(goldStarLevel || 0);
  return Math.round(dish.price * (1 + (lv - 1) * 0.14) * starMult);
}

// 30 位食客造访图鉴里程碑（10 / 20 / 30 人一键领奖金！）
export const DEX_MILESTONES = [
  { id: 'dex_10', count: 10, label: '10人', reward: 80 },
  { id: 'dex_20', count: 20, label: '20人', reward: 200 },
  { id: 'dex_30', count: 30, label: '30人', reward: 500 },
];

export const DEX_MILESTONE_MAP = Object.fromEntries(DEX_MILESTONES.map((m) => [m.id, m]));

// 16 项经营里程碑成就（涵盖初阶至第 50 天传奇目标，达成后一键领金币！）
export const ACHIEVEMENTS = [
  { id: 'ach_first_staff', name: '首位帮手', desc: '雇佣至少1名夜市员工', reward: 60 },
  { id: 'ach_expand_1', name: '后厨升级', desc: '扩建至Lv.1扩建后厨', reward: 90 },
  { id: 'ach_expand_3', name: '深夜旗舰', desc: '扩建至Lv.3深夜旗舰店', reward: 320 },
  { id: 'ach_4_cuisines', name: '四大菜系', desc: '4大菜系各解锁至少1道菜', reward: 180 },
  { id: 'ach_6_dishes', name: '招牌满席', desc: '累计解锁至少6道热菜', reward: 160 },
  { id: 'ach_fever_1', name: '满堂红初燃', desc: '触发1次满堂红狂热时刻', reward: 70 },
  { id: 'ach_perfect_15', name: '金线茶师', desc: '累计完美出杯达15次', reward: 140 },
  { id: 'ach_served_80', name: '烟火人气王', desc: '累计服务食客达80位', reward: 200 },
  { id: 'ach_day_12', name: '传说掌柜', desc: '推进至第12天传说食堂', reward: 380 },
  { id: 'ach_endless_15', name: '不眠传奇', desc: '挑战抵达无尽第15天', reward: 650 },
  { id: 'ach_gold_star_1', name: '传说金星', desc: '任意菜品突破传说金星★1', reward: 480 },
  { id: 'ach_bond_5_1', name: '深夜知己', desc: '任意食客羁绊达到满5心', reward: 360 },
  { id: 'ach_branch_2', name: '连锁启航', desc: '解锁第2座城市夜市分店', reward: 520 },
  { id: 'ach_decor_5', name: '烟火名店', desc: '收集至少5款实景装潢件', reward: 420 },
  { id: 'ach_day_30', name: '三十夜传奇', desc: '挑战抵达无尽第30天', reward: 1200 },
  { id: 'ach_day_50', name: '夜市食神', desc: '挑战抵达无尽第50天', reward: 2800 },
];

export const ACHIEVEMENT_MAP = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

// 菜系位掩码（零 Set 分配成就校验）
const CUISINE_BIT_MAP = {
  bbq: 1,
  staple: 2,
  noodle: 4,
  seafood: 8,
  cuisine_oden: 16,
};

const DEFAULT_DECOR_OWNED_MAP = Object.fromEntries(DEFAULT_DECOR_OWNED.map((id) => [id, true]));

export function isAchievementCompleted(achId, state) {
  if (!state) return false;
  const unlockedDishes = state.unlockedDishes || DEFAULT_UNLOCKED_DISHES;
  switch (achId) {
    case 'ach_first_staff':
      return Boolean(state.hiredStaff && state.hiredStaff.length >= 1);
    case 'ach_expand_1':
      return (state.shopTier || 0) >= 1;
    case 'ach_expand_3':
      return (state.shopTier || 0) >= 3;
    case 'ach_4_cuisines': {
      let mask = 0;
      let count = 0;
      for (let i = 0; i < unlockedDishes.length; i++) {
        const d = DISH_MAP[unlockedDishes[i]];
        const bit = d && d.cuisine ? CUISINE_BIT_MAP[d.cuisine] || 0 : 0;
        if (bit && (mask & bit) === 0) {
          mask |= bit;
          count += 1;
          if (count >= 4) return true;
        }
      }
      return count >= 4;
    }
    case 'ach_6_dishes':
      return unlockedDishes.length >= 6;
    case 'ach_fever_1':
      return (state.feverTriggeredTotal || 0) >= 1;
    case 'ach_perfect_15':
      return (state.perfectDrinksTotal || 0) >= 15;
    case 'ach_served_80':
      return (state.servedTotal || 0) >= 80;
    case 'ach_day_12':
      return (state.unlockedDay || 1) >= 12 || (state.day || 1) >= 12;
    case 'ach_endless_15':
      return (state.unlockedDay || 1) >= 15 || (state.day || 1) >= 15;
    case 'ach_gold_star_1': {
      const gs = state.goldStars;
      if (!gs) return false;
      for (const k in gs) {
        if ((gs[k] || 0) >= 1) return true;
      }
      return false;
    }
    case 'ach_bond_5_1': {
      const bonds = state.customerBonds;
      if (!bonds) return false;
      for (const k in bonds) {
        if (getBondLevel(bonds[k]) >= 5) return true;
      }
      return false;
    }
    case 'ach_branch_2':
      return Boolean(state.unlockedDistricts && state.unlockedDistricts.length >= 2);
    case 'ach_decor_5': {
      const owned = state.decorOwned;
      if (!owned || owned.length < 5) return false;
      let paid = 0;
      for (let i = 0; i < owned.length; i++) {
        if (!DEFAULT_DECOR_OWNED_MAP[owned[i]]) {
          paid += 1;
          if (paid >= 5) return true;
        }
      }
      return false;
    }
    case 'ach_day_30':
      return (state.unlockedDay || 1) >= 30 || (state.day || 1) >= 30;
    case 'ach_day_50':
      return (state.unlockedDay || 1) >= 50 || (state.day || 1) >= 50;
    default:
      return false;
  }
}

export function getClaimableRewardCount(state) {
  if (!state) return 0;
  let count = 0;
  const seenCount = state.seenCustomers ? state.seenCustomers.length : 0;
  const claimedDex = state.claimedDexMilestones;
  for (let i = 0; i < DEX_MILESTONES.length; i++) {
    const m = DEX_MILESTONES[i];
    if (seenCount >= m.count && (!claimedDex || claimedDex.indexOf(m.id) === -1)) count += 1;
  }
  const claimedAch = state.claimedAchievements;
  for (let i = 0; i < ACHIEVEMENTS.length; i++) {
    const a = ACHIEVEMENTS[i];
    if ((!claimedAch || claimedAch.indexOf(a.id) === -1) && isAchievementCompleted(a.id, state)) count += 1;
  }
  return count;
}

const BADGE_NONE = Object.freeze({ show: false, tag: '', tab: 'expand' });
const BADGE_CLAIM = Object.freeze({ show: true, tag: '领奖!', tab: 'dex' });
const BADGE_RENT = Object.freeze({ show: true, tag: '收租!', tab: 'branches' });
const BADGE_EXPAND = Object.freeze({ show: true, tag: '可扩店', tab: 'expand' });
const BADGE_STAFF = Object.freeze({ show: true, tag: '可招人', tab: 'staff' });
const BADGE_DISH = Object.freeze({ show: true, tag: '可新菜', tab: 'dishes' });
const BADGE_UPG = Object.freeze({ show: true, tag: '可升级', tab: 'expand' });
const BADGE_TRAIN = Object.freeze({ show: true, tag: '可培训', tab: 'staff' });
const BADGE_ENHANCE = Object.freeze({ show: true, tag: '可强化', tab: 'dishes' });

// 统一评估顶栏「扩店·招人」红点角标（优先级：领奖! > 收租! > 可扩店 > 可招人 > 可新菜 > 可升级，零帧对象分配！）
export function getGrowthBadgeInfo(state) {
  if (!state) return BADGE_NONE;
  if (getClaimableRewardCount(state) > 0) {
    return BADGE_CLAIM;
  }
  if ((state.pendingBranchDividend || 0) > 0) {
    return BADGE_RENT;
  }
  const c = state.coins || 0;
  const nextTier = SHOP_TIERS[(state.shopTier || 0) + 1];
  if (nextTier && c >= nextTier.cost) {
    return BADGE_EXPAND;
  }
  const cands = state.staffCandidates;
  if (cands) {
    for (let i = 0; i < cands.length; i++) {
      const def = STAFF_MAP[cands[i]];
      if (def && c >= def.hireCost) {
        return BADGE_STAFF;
      }
    }
  }
  const unlocked = state.unlockedDishes || DEFAULT_UNLOCKED_DISHES;
  for (let i = 0; i < DISHES.length; i++) {
    const d = DISHES[i];
    if (!d.isHiddenPrivate && unlocked.indexOf(d.id) === -1 && c >= d.unlockCost) {
      return BADGE_DISH;
    }
  }
  const upgs = state.upgrades;
  for (let i = 0; i < UPGRADES.length; i++) {
    const u = UPGRADES[i];
    const lv = (upgs && upgs[u.id]) || 0;
    if (lv < u.maxLevel && c >= u.costs[lv]) {
      return BADGE_UPG;
    }
  }
  const hired = state.hiredStaff;
  if (hired) {
    for (let i = 0; i < hired.length; i++) {
      const h = hired[i];
      if (h.level < MAX_STAFF_LEVEL && c >= getStaffTrainCost(h.id, h.level)) {
        return BADGE_TRAIN;
      }
    }
  }
  const dlvs = state.dishLevels;
  for (let i = 0; i < unlocked.length; i++) {
    const d = DISH_MAP[unlocked[i]];
    if (d) {
      const dlv = (dlvs && dlvs[d.id]) || 1;
      if (dlv < MAX_DISH_LEVEL && c >= d.upgradeCosts[dlv - 1]) {
        return BADGE_ENHANCE;
      }
    }
  }
  return BADGE_NONE;
}

// 供抖音小站字体子集构建脚本自动扫描的全部界面中文/符号字符表（100% 零漏字守卫！）
export const CORE_UI_TEXT_SAMPLES = [
  GAME_TITLE,
  // 12 关与无尽模式
  '巷口试营业下班第一杯海港晚高峰撸串夜宵档生蚝夜市节老饕寻味夜周末啤酒节雨夜暖心面深夜加班潮鳗鱼祭典夜海鲜狂欢宴传说深夜食堂无尽夜宵第天夜挑战无尽开始第天重玩第天进入第天通关第12天解锁无尽夜宵模式',
  // 波次与运营提示 + 暂停菜单 + 声音开关
  '开店热身晚市热潮客流波谷深夜爆单喘息补料深夜爆单潮来袭客流中排队等位门口暖帘随时进客',
  '暂停营业已暂停继续营业扩店招人菜系管理声音已开启已静音重开本日静音切换',
  '金币够啦点右上扩店招人变强领奖可扩店可招人可新菜可升级可培训可强化',
  // 5 夜市主题事件 + 满堂红狂热 + 每日支线小目标
  '细雨暖胃夜海港啤酒节炭火撸串夜海鲜排档祭美食探店夜烧烤主食粉面海鲜料理炭火烧烤系街头主食系热汤粉面系海鲜铁板系关东煮深夜料理系今日热销热卖售价客流缓大单多饮品需求大增连击小费加倍热',
  '满堂红狂热狂热时刻烹制小费满堂红耐心暂停能量冷却结束',
  '支线每日支线支线奖励支线达标打烊领卖出道热销菜完美倒饮杯连击达次零客气走招牌热菜热销菜完美杯零气走未达成已达成今日售出金线完美出杯次单日最高连击达次服务满位且零客气走',
  // 饮品与 5 大菜系 16 道菜品
  '倒热茶打啤酒倒冰水热绿茶冰扎啤冰块水绿茶扎啤冰水',
  '炭火烤串蜜汁烤鸡翅蒜蓉烤生蚝秘制卷饼铁板炒饭脆皮锅贴深夜拉面酸辣肥肠粉招牌海鲜锅铁板鳗鱼饭麻辣小龙虾炭烤大龙虾暖锅关东煮爆汁玉子烧酥炸天妇罗寿喜肥牛锅',
  '烤串烤鸡翅烤生蚝卷饼炒饭锅贴拉面酸辣粉海鲜锅鳗鱼饭小龙虾大龙虾关东煮玉子烧天妇罗寿喜锅',
  '点此烤串点烤鸡翅点烤生蚝点此卷饼点此炒饭点此锅贴点此拉面点酸辣粉点海鲜锅点鳗鱼饭点小龙虾点大龙虾点关东煮点玉子烧点天妇罗点寿喜锅',
  // v2.7 新玩法：今日招牌 / 黄金火候 / 宵夜套餐双需求客 / 美食探店官 / 工作台调整 / 画质帧率 / 更新公告
  '今日招牌设招牌招牌中已设为今日招牌售价已取消今日招牌仅限已上架菜品设为招牌',
  '黄金火候黄金赏味期趁热绝味火候火候趁热上',
  '套餐宵夜套餐双需求套餐满贯奖金美食探店官探店官探店好评赏金特邀试吃光临',
  '工作台工作台调整台面舒展度舒展大按钮经典均衡单手下移推荐压缩空墙大按钮保留更多夜景窗贴近下沿拇指区分区顺序饮品在上热菜优先灶台饮品菜品补料垃圾桶方位右侧右手左侧左手灶台最右侧灶台最左侧实时预览下方面板生效恢复默认已完成完成返回布局已更新已恢复默认布局',
  '画面设置流畅画质省电模式已开启已关闭默认自动保存进度换设备也不怕丢',
  '更新公告公告版本日志我知道了开始营业返回最新上版经典操作台大改版收紧上方空墙按钮更大更好点新增舒展均衡单手左右手第菜系上新新玩法省电模式全员上岗修复狂热平衡实景干活彻底修复烤菜补料擦桌绝不发呆满编一键扩店新空位自动上岗调整为秒触发结束后优化员工存档保护排班与等级稳妥保留上线招牌热菜自由选道上架造访图鉴项经营成就一键领金币面板默认有声开关每日支线赏金目标通关开启无限无尽夜宵模式打造传说大排档',
  // Feed 底部完整版引导条（非按钮纯视觉指引）
  '点下方进入详情扩店招人关新菜料理菜系道菜',
  '点此倒茶点此打酒点此倒水点此点上点客上餐点此定格点收空碗趁空补料',
  // 原料与处理等待
  '香菜罐秘制酱茶酒桶香菜辣酱茶桶补香菜补辣酱换茶桶缺香菜缺辣酱缺茶桶桶空了点补切香菜中熬辣酱中换茶桶中快手加速点加速等待补料香菜补满辣酱熬好茶桶满啦擦桌中点收擦桌费已满',
  // 垃圾桶丢弃机制
  '垃圾桶丢弃丢弃模式点多余菜丢掉点丢弃点退出取消丢弃已丢弃多余菜品已退出丢弃模式无人要此菜点垃圾桶可丢弃暂无客人点此菜',
  // 倒饮与灶台状态
  '完美出杯小费翻倍精准出杯好喝出杯满杯出品出餐口满点客上菜烹制中待上餐空灶位完美区间正在倒饮到金线点定格点定格先点备餐点下方加点热菜',
  // 食客与情绪（30 位 100% 原创中式夜市角色）
  '渔港老吴大橘猫深夜码农摇滚酷妹胡子老饕微醺白领外卖小哥广场舞姨机车硬汉通宵学妹招财柴犬摇扇大爷画家姐姐探店博主',
  '夜班护士健身猛男慈祥阿婆滑板少年汉服姑娘胖团熊猫儒雅医生远洋水手民谣歌手咖啡师兄霓虹隔壁厨师背包驴友干练白领墨镜柯基戏迷票友顾客离开耐心耗尽小费连击双倍',
  // 经营中心 5 精炼标签 + 上下架今日菜单 + 图鉴成就
  '排档经营中心扩店招人菜系选关图鉴返回账本继续营业',
  '今日菜单已上架道上架下架在售未售未解锁已解锁解锁强化解锁并上架解锁新菜点上架替换菜单至少保留道上架菜今日菜单已满道先下架道已上架已下架',
  '食客图鉴经营成就一键领奖人领已领进行中全部领完获得奖金币',
  '首位帮手后厨升级深夜旗舰四大菜系招牌满席满堂红初燃金线茶师烟火人气王传说掌柜不眠传奇雇佣至少名夜市员工扩建至各解锁累计解锁触发次满堂红狂热时刻累计完美出杯达累计服务食客达推进至传说食堂挑战抵达无尽',
  // 店铺扩建与 6 大深度设备
  '店铺扩建街边小排档扩建后厨拓展四席吧台深夜旗舰店解锁灶位吧台席员工上限人小费耐心暖灯金帘扩建成功旗舰满级',
  '极速炭炉大号料坛自动茶酒机招财暖帘舒适软凳精工厨具烹制提速级料容格切熬桶容完美线加宽菜价与小费顾客耐心降切熬连击加奖已满级满级购买金币不足',
  // 广告招人 + 8 原创员工 + 按钮防反转文案 + 干活标签
  '街巷传单海港广播网红探店刷位简历客王牌发广告招人广告已生效待招简历候选员工雇佣已雇员工员工管理状态与培训在岗休息调休点上岗立即上岗替换上岗扩店增岗位扩店成功已自动上岗岗位已满可点或先扩店已替换已上岗已入休息室扩店或调休上岗上岗干活已休息培训日薪能力料理上菜备料魅力料上备魅上岗已满先让他人休息暂无待招点上方发广告刷新已全部招齐点击上方雇佣首位帮手员工会在店内自动干活',
  '林小满赵大奔王翠花周铁柱许清茶苏糖糖顾承豪陈老爹小满大奔翠花铁柱清茶糖糖承豪老爹擦桌实习生飞毛腿跑堂备料巧手炭火烧烤汉茶饮老师傅元气迎宾铁板王牌大厨夜市传奇老掌柜',
  '擦桌收碗协助端饮跑堂上菜自动倒饮自动补菜酱茶桶后厨自动备餐烤菜自动倒出完美饮品擦桌迎宾安抚耐心快烹全菜含高级菜全店自动全能救场',
  '连擦带端茶闪亮擦桌疾风跑堂完美连上双罐速补满料神手猛火快烤硬菜主烤换桶泡茶完美率微笑回耐招财猫铃双灶连烹名厨加价掌勺极速传奇全满',
  '擦桌擦桌中传菜倒饮倒热茶打啤酒倒冰水切香菜熬辣酱换茶桶去烤菜烤菜中去掌勺掌勺冲泡中安抚中笑迎安抚备餐上菜安抚上页下页页等',
  // 真实每日收支账本
  '今日打烊账本营业毛利小费收入员工日薪今日净赚目标达成目标三星大卖继续加油服务顾客数完美出杯数最高爆单连击店铺可用金币店铺总金币可用金币位杯星级评价已服务当前选关上关下关',
  // Feed 底部完整版引导条（非按钮纯视觉指引）
  '点下方进入详情扩店招人关新菜',
  '座位出餐位饮品台烹制灶补料台出餐口吧台已就绪即将开张',
  // v3.0 旗舰升级全部中文字符覆盖（自动扫描拼接 v3-data 与新增界面文案）
  '设置暂停公告游戏设置偏好设置声音开关开启静音画面设置猛火颠勺模式亲手掌火保持原样关闭自动保存进度换设备也不怕丢进入经营中心继续营业重开本日初期历史',
  '翻面点灶翻面爆锅气可在设置关闭锅气多灶连颠狂热暖锅满签份秒捞一锅三捞',
  '撒香菜泼辣油重辣客制加码灵魂加料灵魂点料麻辣暖锅爆香',
  '续单趁热续单链老客拍桌接单翻倍连吃',
  '点开满堂红满堂红引爆回耐全桌瞬清全员疾跑点递试吃递试吃全队安抚敲钟吆喝摇铃拉客夜宵团进店',
  '全桌拼酒局连金线倒酒干杯暴击全场干杯外卖闪送急单打包份领红包闪送红包装袋烤炉窜火转蓝焰点按压火蓝焰金灶同好包场团单齐席连上团单彩头',
  '午夜海港进货午夜进货普通渔船远洋冷链午夜珍品刷新货单秘传残页残页鲜货蓝鳍金枪鱼雪花和牛精酿原浆锦鲤夜风松露高汤黄金炭火珍稀优良传说当晚生效明日生效已购明日再来每日限购箱',
  '传说金星突破金星已达巅峰星级',
  '鲜肉小馄饨小馄饨焦糖鳗鱼卷鳗鱼卷避风塘炒蟹炒蟹黑松露豚骨面松露面私房隐藏菜位食客满心解锁私房菜',
  '初遇熟面孔夜宵常客深夜挚友暖心铁粉镇店知己羁绊留一份宵夜今日剩余次深夜治愈手账卡深夜食客手账卡满心解锁深夜治愈手账故事心满羁绊金章最爱菜品投喂成功好感大涨',
  '檐下灯饰吧台材质镇店摆件夜景氛围门头匾额暖黄灯笼港风霓虹管和风樱提灯靛金星月灯招财红金铃原木吧台深胡桃木台曜黑金纹石清雅青竹台鎏金黑漆台清爽留白举爪招财猫复古收音机像素锦鲤缸烤串小灯箱橘猫暖绒垫静谧星夜暖金萤火落樱微风霓虹细雨锦绣烟火',
  '海港深夜霓虹老巷星夜橘猫炭火烟火江畔水乡月色金铃排档食堂小馆夜摊酒场烤屋暖灶茶寮鲜铺茶楼夜轩居前缀后缀装潢口碑购买装备已装备一键拍店面拍店面晒图名片轻点任意处返回排档名片最高单晚已收录',
  '分店城市分店海港老巷霓虹不夜街灯桥水乡夜云端江景天台海港霓虹街水乡夜景台切换营业当前营业双招牌菜双主题终极挑战老店派驻板凳员工派驻撤回一键收租收租分红结算待领分红每晚分红暂未解锁仅限老店派驻休息中员工',
  '全服夜市荣誉榜荣誉榜今日营收历史营收传奇天数名次店名口碑单晚最高营收历史单晚巅峰营收不眠夜宵最高天数暂未上榜打完一晚即可冲榜当前离线预览登录后可查看全服荣誉榜切换头像刷新上传战绩我未上榜',
  '连锁启航烟火名店三十夜传奇夜市食神任意菜品突破任意食客羁绊达到满解锁座城市夜市分店收集至少款实景装潢件挑战抵达无尽',
  '进货装潢分店工作台布局自定义保底正收益进货盲盒时令鲜货本批种灯火阑珊回馈抖音请稍后再试顶栏尚未造访陆续遇见',
  // v3.1 新增凹陷空菜位提示、拍店面陈列与小站个人最佳战绩字符
  '可于菜系上架待上架空菜位早期今日招牌热菜陈列营业天数排档个人最佳战绩个人历史记录累计服务客次历史最高连击',
  // 动态汇入 30 位食客手账故事与装潢/分店/鲜货文案，保证 100% 零漏字！
  ...Object.values(CUSTOMER_JOURNAL_STORIES).map((s) => `${s.tag}${s.story}${s.fiveHeartGift}`),
  ...DECOR_ITEMS.map((d) => `${d.name}${d.desc}`),
  ...DISTRICTS.map((d) => `${d.name}${d.shortName}${d.desc}${d.shortBonus}`),
  ...SOURCING_CRATES.map((c) => `${c.name}${c.desc}`),
  ...SOURCING_BUFFS.map((b) => `${b.name}${b.rarity}${b.shortDesc}`),
  ...UPDATE_NOTES.map((n) => `${n.title}${n.badge}${(n.items || []).join('')}`),
  ...CORE_UI_TEXT_SAMPLES_V4,
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  '¥+-×/:.!%()[]·—★☆▼「」，：●○? 、！→✓♥♡#◀▶（）',
];

export const CORE_UI_CHARS = Array.from(new Set(CORE_UI_TEXT_SAMPLES.join('').split(''))).join('');
