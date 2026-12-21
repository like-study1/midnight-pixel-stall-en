// 深夜像素排档 2.5 — 统一核心配置（零平台耦合，纯 ESM）
// 供抖音小站（Feed / Detail）与抖音兴趣卡（卡面 / 落地页）唯一共享

export const GAME_TITLE = '深夜像素排档';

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

// 饮品线（克制单价：冰块水 ¥6 / 热绿茶 ¥8 / 冰扎啤 ¥11，完美线 +35% 小费，显式 bubbleName 绝不截断！）
export const DRINKS = [
  {
    id: 'drink_tea',
    kind: 'drink',
    name: '热绿茶',
    shortName: '倒热茶',
    bubbleName: '绿茶',
    guideTag: '点此倒茶',
    spriteKey: 'drink_tea',
    materialId: 'keg',
    price: 8,
    pourMs: 1100,
    liquidColor: '#77c956',
    liquidHi: '#b4ef89',
    foamColor: '#e7ffd4',
    accent: '#69c452',
    accentDark: '#266126',
  },
  {
    id: 'drink_beer',
    kind: 'drink',
    name: '冰扎啤',
    shortName: '打啤酒',
    bubbleName: '扎啤',
    guideTag: '点此打酒',
    spriteKey: 'drink_beer',
    materialId: 'keg',
    price: 11,
    pourMs: 1150,
    liquidColor: '#f2a92c',
    liquidHi: '#ffd966',
    foamColor: '#fff9ea',
    accent: '#f2a92c',
    accentDark: '#8a5110',
  },
  {
    id: 'drink_water',
    kind: 'drink',
    name: '冰块水',
    shortName: '倒冰水',
    bubbleName: '冰水',
    guideTag: '点此倒水',
    spriteKey: 'drink_water',
    materialId: 'keg',
    price: 6,
    pourMs: 1050,
    liquidColor: '#5bc9f5',
    liquidHi: '#aeeeff',
    foamColor: '#eefcff',
    accent: '#5bc9f5',
    accentDark: '#1e5b85',
  },
];

export const DRINK_MAP = Object.fromEntries(DRINKS.map((d) => [d.id, d]));

// 4 大中式夜市菜系 × 3 道菜 = 12 道热菜（每道均可解锁、研习强化 Lv.1→Lv.5、自由上下架至 6 道今日菜单！）
export const MAX_DISH_LEVEL = 5;

export const CUISINES = [
  { id: 'bbq', name: '烧烤', fullName: '炭火烧烤系', accent: '#ff7b3b', bg: '#4a2216' },
  { id: 'staple', name: '主食', fullName: '街头主食系', accent: '#f0b243', bg: '#473316' },
  { id: 'noodle', name: '粉面', fullName: '热汤粉面系', accent: '#ff5d63', bg: '#4a1b24' },
  { id: 'seafood', name: '海鲜', fullName: '海鲜铁板系', accent: '#6cd9ff', bg: '#18364a' },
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
    favorites: ['dish_skewer', 'dish_wings', 'dish_ramen', 'dish_oyster', 'dish_eel', 'dish_hotpot', 'dish_lobster', 'drink_tea'],
  },
  {
    id: 'cust_coder',
    name: '深夜码农',
    spriteKey: 'cust_coder',
    isVip: false,
    tipMult: 1.05,
    patienceSec: 28,
    favorites: ['drink_water', 'drink_tea', 'dish_wrap', 'dish_friedrice', 'dish_ramen', 'dish_noodle_spicy', 'dish_eel'],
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
    favorites: ['dish_oyster', 'dish_eel', 'dish_hotpot', 'dish_crayfish', 'dish_lobster', 'dish_dumpling', 'dish_skewer'],
  },
  {
    id: 'cust_salary',
    name: '微醺白领',
    spriteKey: 'cust_salary',
    isVip: false,
    tipMult: 1.06,
    patienceSec: 29,
    favorites: ['drink_beer', 'drink_water', 'dish_wrap', 'dish_dumpling', 'dish_eel', 'dish_ramen'],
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
    favorites: ['drink_beer', 'drink_tea', 'dish_wings', 'dish_oyster', 'dish_crayfish', 'dish_lobster', 'dish_hotpot'],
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
    favorites: ['drink_tea', 'dish_oyster', 'dish_eel', 'dish_dumpling', 'dish_hotpot', 'dish_ramen'],
  },
  {
    id: 'cust_panda',
    name: '胖团熊猫VIP',
    spriteKey: 'cust_panda',
    isVip: true,
    tipMult: 1.5,
    patienceSec: 33,
    favorites: ['drink_tea', 'drink_water', 'dish_friedrice', 'dish_dumpling', 'dish_ramen', 'dish_eel', 'dish_hotpot', 'dish_lobster'],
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
    shortTag: '粉面+30%',
    desc: '粉面系+30% · 客流缓大单多',
    cuisineBonus: 'noodle',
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

export function getDishEffectivePrice(dishId, dishLevel) {
  const dish = DISH_MAP[dishId];
  if (!dish) return 12;
  const lv = Math.max(1, Math.min(MAX_DISH_LEVEL, Math.floor(dishLevel || 1)));
  return Math.round(dish.price * (1 + (lv - 1) * 0.14));
}

// 30 位食客造访图鉴里程碑（10 / 20 / 30 人一键领奖金！）
export const DEX_MILESTONES = [
  { id: 'dex_10', count: 10, label: '10人', reward: 80 },
  { id: 'dex_20', count: 20, label: '20人', reward: 200 },
  { id: 'dex_30', count: 30, label: '30人', reward: 500 },
];

export const DEX_MILESTONE_MAP = Object.fromEntries(DEX_MILESTONES.map((m) => [m.id, m]));

// 10 项经营里程碑成就（达成后一键领金币并在顶栏「扩店·招人」亮「领奖!」红点！）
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
];

export const ACHIEVEMENT_MAP = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

export function isAchievementCompleted(achId, state) {
  if (!state) return false;
  const unlockedDishes = state.unlockedDishes || DEFAULT_UNLOCKED_DISHES;
  switch (achId) {
    case 'ach_first_staff':
      return (state.hiredStaff || []).length >= 1;
    case 'ach_expand_1':
      return (state.shopTier || 0) >= 1;
    case 'ach_expand_3':
      return (state.shopTier || 0) >= 3;
    case 'ach_4_cuisines': {
      const cuisines = new Set();
      for (let i = 0; i < unlockedDishes.length; i++) {
        const d = DISH_MAP[unlockedDishes[i]];
        if (d && d.cuisine) cuisines.add(d.cuisine);
      }
      return cuisines.size >= CUISINES.length;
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
    default:
      return false;
  }
}

export function getClaimableRewardCount(state) {
  if (!state) return 0;
  let count = 0;
  const seenCount = (state.seenCustomers || []).length;
  const claimedDex = state.claimedDexMilestones || [];
  for (let i = 0; i < DEX_MILESTONES.length; i++) {
    const m = DEX_MILESTONES[i];
    if (seenCount >= m.count && !claimedDex.includes(m.id)) count += 1;
  }
  const claimedAch = state.claimedAchievements || [];
  for (let i = 0; i < ACHIEVEMENTS.length; i++) {
    const a = ACHIEVEMENTS[i];
    if (isAchievementCompleted(a.id, state) && !claimedAch.includes(a.id)) count += 1;
  }
  return count;
}

// 统一评估顶栏「扩店·招人」红点角标（优先级：领奖! > 可扩店 > 可招人 > 可新菜 > 可升级）
export function getGrowthBadgeInfo(state) {
  if (!state) return { show: false, tag: '', tab: 'expand' };
  if (getClaimableRewardCount(state) > 0) {
    return { show: true, tag: '领奖!', tab: 'dex' };
  }
  const c = state.coins || 0;
  const nextTier = SHOP_TIERS[(state.shopTier || 0) + 1];
  if (nextTier && c >= nextTier.cost) {
    return { show: true, tag: '可扩店', tab: 'expand' };
  }
  const cands = state.staffCandidates || [];
  for (let i = 0; i < cands.length; i++) {
    const def = STAFF_MAP[cands[i]];
    if (def && c >= def.hireCost) {
      return { show: true, tag: '可招人', tab: 'staff' };
    }
  }
  const unlocked = state.unlockedDishes || DEFAULT_UNLOCKED_DISHES;
  for (let i = 0; i < DISHES.length; i++) {
    const d = DISHES[i];
    if (!unlocked.includes(d.id) && c >= d.unlockCost) {
      return { show: true, tag: '可新菜', tab: 'dishes' };
    }
  }
  for (let i = 0; i < UPGRADES.length; i++) {
    const u = UPGRADES[i];
    const lv = (state.upgrades && state.upgrades[u.id]) || 0;
    if (lv < u.maxLevel && c >= u.costs[lv]) {
      return { show: true, tag: '可升级', tab: 'expand' };
    }
  }
  const hired = state.hiredStaff || [];
  for (let i = 0; i < hired.length; i++) {
    const h = hired[i];
    if (h.level < MAX_STAFF_LEVEL && c >= getStaffTrainCost(h.id, h.level)) {
      return { show: true, tag: '可培训', tab: 'staff' };
    }
  }
  for (let i = 0; i < DISHES.length; i++) {
    const d = DISHES[i];
    if (unlocked.includes(d.id)) {
      const dlv = (state.dishLevels && state.dishLevels[d.id]) || 1;
      if (dlv < MAX_DISH_LEVEL && c >= d.upgradeCosts[dlv - 1]) {
        return { show: true, tag: '可强化', tab: 'dishes' };
      }
    }
  }
  return { show: false, tag: '', tab: 'expand' };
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
  '细雨暖胃夜海港啤酒节炭火撸串夜海鲜排档祭美食探店夜烧烤主食粉面海鲜炭火烧烤系街头主食系热汤粉面系海鲜铁板系今日热销热卖售价客流缓大单多饮品需求大增连击小费加倍热',
  '满堂红狂热狂热时刻烹制小费满堂红耐心暂停能量冷却结束',
  '支线每日支线支线奖励支线达标打烊领卖出道热销菜完美倒饮杯连击达次零客气走招牌热菜热销菜完美杯零气走未达成已达成今日售出金线完美出杯次单日最高连击达次服务满位且零客气走',
  // 饮品与 4 大菜系 12 道菜品
  '倒热茶打啤酒倒冰水热绿茶冰扎啤冰块水绿茶扎啤冰水',
  '炭火烤串蜜汁烤鸡翅蒜蓉烤生蚝秘制卷饼铁板炒饭脆皮锅贴深夜拉面酸辣肥肠粉招牌海鲜锅铁板鳗鱼饭麻辣小龙虾炭烤大龙虾',
  '烤串烤鸡翅烤生蚝卷饼炒饭锅贴拉面酸辣粉海鲜锅鳗鱼饭小龙虾大龙虾',
  '点此烤串点烤鸡翅点烤生蚝点此卷饼点此炒饭点此锅贴点此拉面点酸辣粉点海鲜锅点鳗鱼饭点小龙虾点大龙虾',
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
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  '¥+-×/:.!%()[]·—★☆▼「」，：●○? 、！',
];

export const CORE_UI_CHARS = Array.from(new Set(CORE_UI_TEXT_SAMPLES.join('').split(''))).join('');
