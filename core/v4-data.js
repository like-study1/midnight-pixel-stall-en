// 深夜像素排档：终极版 v4.0 — 全新独占系统配置与数据（纯 ESM，零平台耦合，100% 原创无第三方 IP）
// 涵盖：5 款可装备升级饮品、深夜料理研发台（5×5×4=100 创意组合+自定义命名）、4 幕剧情 BOSS 考 + Day 12 通关庆典、
// 今日极限挑战（Daily Seeded Run 确定性种子）、4 城实时天气元数据、PC 键盘快捷键映射表

// ==================== 1. 5 款可装备升级饮品体系（吧台装备 3 款，每款可升 Lv.1–5）====================

export const MAX_DRINK_LEVEL = 5;
export const EQUIPPED_DRINK_SLOTS = 3;
export const DEFAULT_UNLOCKED_DRINKS = ['drink_tea', 'drink_beer', 'drink_water'];
export const DEFAULT_EQUIPPED_DRINKS = ['drink_tea', 'drink_beer', 'drink_water'];

export const DRINKS_V4 = [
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
    defaultUnlocked: true,
    unlockCost: 0,
    upgradeCosts: [90, 195, 360, 610],
    perkDesc: '经典回甘 · 稳定百搭',
    patienceRestorePct: 0,
    perfectFeverCharge: 2,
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
    defaultUnlocked: true,
    unlockCost: 0,
    upgradeCosts: [110, 235, 430, 720],
    perkDesc: '夜宵畅饮 · 拼酒绝配',
    patienceRestorePct: 0,
    perfectFeverCharge: 2,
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
    defaultUnlocked: true,
    unlockCost: 0,
    upgradeCosts: [75, 165, 310, 520],
    perkDesc: '清爽极速 · 快速出杯',
    patienceRestorePct: 0,
    perfectFeverCharge: 2,
    liquidColor: '#5bc9f5',
    liquidHi: '#aeeeff',
    foamColor: '#eefcff',
    accent: '#5bc9f5',
    accentDark: '#1e5b85',
  },
  {
    id: 'drink_plum',
    kind: 'drink',
    name: '桂花酸梅汤',
    shortName: '酸梅汤',
    bubbleName: '酸梅汤',
    guideTag: '点酸梅汤',
    spriteKey: 'drink_plum',
    materialId: 'keg',
    price: 15,
    pourMs: 1120,
    defaultUnlocked: false,
    unlockCost: 260,
    upgradeCosts: [130, 275, 500, 840],
    perkDesc: '上杯回顾客耐心+25%',
    patienceRestorePct: 0.25,
    perfectFeverCharge: 2,
    liquidColor: '#c9455d',
    liquidHi: '#ff96a8',
    foamColor: '#ffe8a6',
    accent: '#e85a72',
    accentDark: '#7a1c30',
  },
  {
    id: 'drink_sake',
    kind: 'drink',
    name: '温热清酒壶',
    shortName: '温清酒',
    bubbleName: '清酒',
    guideTag: '点温清酒',
    spriteKey: 'drink_sake',
    materialId: 'keg',
    price: 24,
    pourMs: 1180,
    defaultUnlocked: false,
    unlockCost: 520,
    upgradeCosts: [185, 390, 700, 1180],
    perkDesc: '高价¥24·完美狂热+3',
    patienceRestorePct: 0,
    perfectFeverCharge: 3,
    liquidColor: '#e6dfbf',
    liquidHi: '#fffcf0',
    foamColor: '#ffffff',
    accent: '#7ecce8',
    accentDark: '#265c73',
  },
];

export const DRINK_V4_MAP = Object.fromEntries(DRINKS_V4.map((d) => [d.id, d]));

export function getDrinkEffectivePrice(drinkId, level) {
  const drink = typeof drinkId === 'object' ? drinkId : DRINK_V4_MAP[drinkId];
  if (!drink) return 8;
  const lv = Math.max(1, Math.min(MAX_DRINK_LEVEL, Math.floor(level || 1)));
  return Math.round(drink.price * (1 + (lv - 1) * 0.16));
}

// ==================== 2. 深夜料理研发台（5 主料 × 5 灵魂汤酱 × 4 点睛配料 = 100 创意组合）====================

export const MAX_CUSTOM_DISHES = 6;
export const LAB_CRAFT_COST = 180;

export const LAB_BASES = [
  {
    id: 'base_skewer',
    name: '炭烤串',
    shortName: '烤串',
    cuisine: 'bbq',
    spriteKey: 'dish_skewer',
    appliance: 'prop_grill',
    ingredients: ['sauce'],
    basePrice: 18,
    baseCookMs: 2050,
    tags: ['spicy', 'smoky', 'savory'],
    accent: '#ff7b3b',
    accentDark: '#8c2f16',
  },
  {
    id: 'base_ramen',
    name: '豚骨面',
    shortName: '拉面',
    cuisine: 'noodle',
    spriteKey: 'dish_ramen',
    appliance: 'prop_pot',
    ingredients: ['cilantro'],
    basePrice: 20,
    baseCookMs: 2200,
    tags: ['rich', 'broth', 'spicy'],
    accent: '#ff5d63',
    accentDark: '#87202b',
  },
  {
    id: 'base_oden',
    name: '关东煮',
    shortName: '暖锅',
    cuisine: 'cuisine_oden',
    spriteKey: 'dish_oden',
    cookingSpriteKey: 'fx_oden_pot',
    appliance: 'fx_oden_pot',
    ingredients: ['cilantro'],
    basePrice: 19,
    baseCookMs: 2000,
    tags: ['broth', 'savory', 'rich'],
    accent: '#f0b84c',
    accentDark: '#855814',
  },
  {
    id: 'base_seafood',
    name: '鲜海味',
    shortName: '海味',
    cuisine: 'seafood',
    spriteKey: 'dish_oyster',
    appliance: 'prop_grill',
    ingredients: ['cilantro', 'sauce'],
    basePrice: 25,
    baseCookMs: 2450,
    tags: ['savory', 'spicy', 'rich'],
    accent: '#6cd9ff',
    accentDark: '#1b5a78',
  },
  {
    id: 'base_rice',
    name: '铁板饭',
    shortName: '铁饭',
    cuisine: 'staple',
    spriteKey: 'dish_friedrice',
    appliance: 'prop_grill',
    ingredients: ['sauce'],
    basePrice: 21,
    baseCookMs: 2250,
    tags: ['smoky', 'rich', 'savory'],
    accent: '#f5c84c',
    accentDark: '#8a6614',
  },
];

export const LAB_SAUCES = [
  {
    id: 'sauce_oil_red',
    name: '秘制红油',
    shortName: '红油',
    overlayKey: 'lab_oil_red',
    priceAdd: 10,
    cookDelta: -60,
    tag: 'spicy',
    perk: 'tip',
    perkDesc: '出餐小费+15%',
    accent: '#ff4f42',
  },
  {
    id: 'sauce_truffle',
    name: '黑松露白汤',
    shortName: '黑松露',
    overlayKey: 'lab_truffle',
    priceAdd: 16,
    cookDelta: 120,
    tag: 'rich',
    perk: 'prestige',
    perkDesc: '奢华珍味高售价',
    accent: '#ffd659',
  },
  {
    id: 'sauce_bonito',
    name: '柴鱼高汤',
    shortName: '柴鱼',
    overlayKey: null,
    priceAdd: 8,
    cookDelta: -180,
    tag: 'broth',
    perk: 'fast',
    perkDesc: '快手极速烹制',
    accent: '#7ed459',
  },
  {
    id: 'sauce_garlic',
    name: '蒜蓉焦糖',
    shortName: '焦蒜',
    overlayKey: 'lab_garlic',
    priceAdd: 11,
    cookDelta: 0,
    tag: 'savory',
    perk: 'golden',
    perkDesc: '黄金火候更持久',
    accent: '#ffaa3b',
  },
  {
    id: 'sauce_beer',
    name: '冰啤炙烤',
    shortName: '冰啤',
    overlayKey: 'lab_oil_red',
    priceAdd: 13,
    cookDelta: 40,
    tag: 'smoky',
    perk: 'fever',
    perkDesc: '上菜额外+1狂热',
    accent: '#6cd9ff',
  },
];

export const LAB_TOPPINGS = [
  {
    id: 'top_cilantro',
    name: '爆香香菜',
    shortName: '香菜',
    overlayKey: 'lab_garlic',
    priceAdd: 5,
    tag: 'savory',
    extraIngredient: 'cilantro',
    accent: '#5ee39a',
  },
  {
    id: 'top_egg',
    name: '溏心温泉蛋',
    shortName: '溏心',
    overlayKey: 'lab_egg',
    priceAdd: 8,
    tag: 'broth',
    extraIngredient: null,
    accent: '#ffba42',
  },
  {
    id: 'top_garlic',
    name: '金黄蒜酥',
    shortName: '金蒜',
    overlayKey: 'lab_garlic',
    priceAdd: 7,
    tag: 'smoky',
    extraIngredient: null,
    accent: '#ffd659',
  },
  {
    id: 'top_cheese',
    name: '熔岩芝士',
    shortName: '芝士',
    overlayKey: 'lab_cheese',
    priceAdd: 10,
    tag: 'rich',
    extraIngredient: null,
    accent: '#ffe078',
  },
];

export const LAB_BASE_MAP = Object.fromEntries(LAB_BASES.map((b) => [b.id, b]));
export const LAB_SAUCE_MAP = Object.fromEntries(LAB_SAUCES.map((s) => [s.id, s]));
export const LAB_TOPPING_MAP = Object.fromEntries(LAB_TOPPINGS.map((t) => [t.id, t]));

// 黄金风味相性加分表（确定性评定 S / A / B 级，100 组合全有意义！）
const LAB_SYNERGY_PAIRS = {
  'base_skewer|sauce_oil_red': 2,
  'base_skewer|sauce_beer': 2,
  'base_skewer|sauce_garlic': 1,
  'base_ramen|sauce_truffle': 2,
  'base_ramen|sauce_bonito': 2,
  'base_ramen|sauce_oil_red': 1,
  'base_oden|sauce_bonito': 2,
  'base_oden|sauce_oil_red': 1,
  'base_oden|sauce_truffle': 1,
  'base_seafood|sauce_garlic': 2,
  'base_seafood|sauce_truffle': 2,
  'base_seafood|sauce_beer': 1,
  'base_rice|sauce_truffle': 2,
  'base_rice|sauce_beer': 2,
  'base_rice|sauce_garlic': 1,
};

const LAB_TOPPING_SYNERGY = {
  'sauce_oil_red|top_cilantro': 2,
  'sauce_oil_red|top_garlic': 1,
  'sauce_truffle|top_egg': 2,
  'sauce_truffle|top_cheese': 2,
  'sauce_bonito|top_egg': 2,
  'sauce_bonito|top_cilantro': 1,
  'sauce_garlic|top_garlic': 2,
  'sauce_garlic|top_cheese': 1,
  'sauce_beer|top_cheese': 2,
  'sauce_beer|top_garlic': 1,
};

const LAB_COOL_ADJECTIVES = ['深夜', '极品', '燃魂', '招牌', '秘传', '星夜', '爆香', '金奖'];

export function generateCoolLabName(baseId, sauceId, toppingId, seedInt) {
  const base = LAB_BASE_MAP[baseId] || LAB_BASES[0];
  const sauce = LAB_SAUCE_MAP[sauceId] || LAB_SAUCES[0];
  const topping = LAB_TOPPING_MAP[toppingId] || LAB_TOPPINGS[0];
  const idx = Math.abs(Math.floor(seedInt || 0)) % LAB_COOL_ADJECTIVES.length;
  if (idx % 2 === 0) {
    return `${sauce.shortName}${topping.shortName}${base.shortName}`.slice(0, 8);
  }
  return `${LAB_COOL_ADJECTIVES[idx]}${sauce.shortName}${base.shortName}`.slice(0, 8);
}

export function evaluateLabRecipe(baseId, sauceId, toppingId) {
  const base = LAB_BASE_MAP[baseId] || LAB_BASES[0];
  const sauce = LAB_SAUCE_MAP[sauceId] || LAB_SAUCES[0];
  const topping = LAB_TOPPING_MAP[toppingId] || LAB_TOPPINGS[0];

  let score = 0;
  score += LAB_SYNERGY_PAIRS[`${base.id}|${sauce.id}`] || 0;
  score += LAB_TOPPING_SYNERGY[`${sauce.id}|${topping.id}`] || 0;
  if (base.tags.includes(sauce.tag)) score += 1;
  if (base.tags.includes(topping.tag)) score += 1;

  const rank = score >= 5 ? 'S' : score >= 3 ? 'A' : 'B';
  const rankMult = rank === 'S' ? 1.32 : rank === 'A' ? 1.15 : 1.0;
  const rawPrice = base.basePrice + sauce.priceAdd + topping.priceAdd;
  const price = Math.round(rawPrice * rankMult);
  const cookMs = Math.max(1650, Math.min(2950, base.baseCookMs + sauce.cookDelta - (rank === 'S' ? 120 : 0)));

  const ingSet = new Set(base.ingredients);
  if (topping.extraIngredient) ingSet.add(topping.extraIngredient);
  const ingredients = Array.from(ingSet);

  const overlayKeys = [];
  if (sauce.overlayKey) overlayKeys.push(sauce.overlayKey);
  if (topping.overlayKey && !overlayKeys.includes(topping.overlayKey)) {
    overlayKeys.push(topping.overlayKey);
  }

  const defaultName = `${sauce.shortName}${topping.shortName}${base.shortName}`.slice(0, 8);
  const shortName = `${sauce.shortName}${base.shortName}`.slice(0, 4);
  const bubbleName = shortName.slice(0, 4);

  return {
    comboKey: `${base.id}|${sauce.id}|${topping.id}`,
    baseId: base.id,
    sauceId: sauce.id,
    toppingId: topping.id,
    rank,
    score,
    cuisine: base.cuisine,
    price,
    cookMs,
    ingredients,
    appliance: base.appliance,
    spriteKey: base.spriteKey,
    cookingSpriteKey: base.cookingSpriteKey || null,
    overlayKeys,
    overlaySpriteKey: overlayKeys[0] || null,
    perk: sauce.perk,
    perkDesc: rank === 'S' ? `${sauce.perkDesc}·天作之合` : sauce.perkDesc,
    defaultName,
    shortName,
    bubbleName,
    accent: rank === 'S' ? '#ffd659' : base.accent,
    accentDark: base.accentDark,
  };
}

export function buildCustomDishDef(id, baseId, sauceId, toppingId, customName) {
  const evalRes = evaluateLabRecipe(baseId, sauceId, toppingId);
  const cleanName = sanitizeCustomText(customName, 8) || evalRes.defaultName;
  const shortLabel = cleanName.slice(0, 4);
  return {
    id,
    kind: 'dish',
    isCustomLab: true,
    cuisine: evalRes.cuisine,
    baseId: evalRes.baseId,
    sauceId: evalRes.sauceId,
    toppingId: evalRes.toppingId,
    comboKey: evalRes.comboKey,
    rank: evalRes.rank,
    name: cleanName,
    shortName: shortLabel,
    bubbleName: shortLabel,
    guideTag: `点${shortLabel}`,
    spriteKey: evalRes.spriteKey,
    cookingSpriteKey: evalRes.cookingSpriteKey,
    overlayKeys: evalRes.overlayKeys,
    overlaySpriteKey: evalRes.overlaySpriteKey,
    appliance: evalRes.appliance,
    ingredients: evalRes.ingredients,
    cookMs: evalRes.cookMs,
    price: evalRes.price,
    tier: evalRes.rank === 'S' ? 3 : 2,
    defaultUnlocked: true,
    unlockCost: 0,
    upgradeCosts: [220, 460, 820, 1340],
    perk: evalRes.perk,
    perkDesc: evalRes.perkDesc,
    accent: evalRes.accent,
    accentDark: evalRes.accentDark,
  };
}

export function sanitizeCustomText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\r\n\t<>]/g, '').trim();
  if (!cleaned) return '';
  const limit = Math.max(1, maxLen || 12);
  return Array.from(cleaned).slice(0, limit).join('');
}

// ==================== 3. 4 幕剧情章节 × 史诗 BOSS 美食大考 + Day 12 通关庆典 ====================

export const BOSS_EXAMS = [
  {
    day: 3,
    act: 1,
    id: 'boss_god',
    spriteKey: 'boss_god',
    name: '海港食神评审夜',
    subtitle: '第一幕大考 · 海港食神突袭评审',
    bannerDesc: '探店官高频巡查 · 黄金火候小费+40% · 首通赏 ¥420',
    badgeTitle: '海港食神印',
    districtHint: 'harbor',
    firstClearReward: 420,
    criticChanceBonus: 0.2,
    goldenTipBonus: 0.4,
    drinkRatioBoost: 0,
    perfectBonus: 0,
    comboChanceBonus: 0,
    stormMode: false,
    wokHeiPatienceRestore: 0,
    speedScale: 1.08,
    accent: '#ffd659',
    bg: '#4a2c14',
    isFinale: false,
  },
  {
    day: 6,
    act: 2,
    id: 'boss_fest',
    spriteKey: 'boss_fest',
    name: '霓虹百人啤酒节',
    subtitle: '第二幕大考 · 霓虹百人酒潮大考',
    bannerDesc: '饮品点单暴涨 · 完美出杯小费+40% · 首通赏 ¥760',
    badgeTitle: '啤酒节金旗',
    districtHint: 'neon',
    firstClearReward: 760,
    criticChanceBonus: 0.05,
    goldenTipBonus: 0,
    drinkRatioBoost: 0.24,
    perfectBonus: 0.4,
    comboChanceBonus: 0.08,
    stormMode: false,
    wokHeiPatienceRestore: 0,
    speedScale: 1.12,
    accent: '#ff6ec7',
    bg: '#42193b',
    isFinale: false,
  },
  {
    day: 9,
    act: 3,
    id: 'boss_storm',
    spriteKey: 'boss_storm',
    name: '水乡暴雨停电极限夜',
    subtitle: '第三幕大考 · 暴雨炉火极限夜',
    bannerDesc: '暴雨急客涌入 · 猛火颠勺全桌回耐+18% · 首通赏 ¥1280',
    badgeTitle: '风雨雷灯章',
    districtHint: 'canal',
    firstClearReward: 1280,
    criticChanceBonus: 0.08,
    goldenTipBonus: 0.2,
    drinkRatioBoost: 0,
    perfectBonus: 0,
    comboChanceBonus: 0.1,
    stormMode: true,
    wokHeiPatienceRestore: 0.18,
    speedScale: 1.16,
    accent: '#6cd9ff',
    bg: '#163447',
    isFinale: false,
  },
  {
    day: 12,
    act: 4,
    id: 'boss_star',
    spriteKey: 'boss_star',
    name: '云端天台巅峰食神大考',
    subtitle: '终幕大考 · 云端巅峰食神大考',
    bannerDesc: '全员套餐+探店官巅峰齐聚 · 通关解锁烟花庆典与大师无尽!',
    badgeTitle: '巅峰三星金章',
    districtHint: 'skyline',
    firstClearReward: 2200,
    criticChanceBonus: 0.22,
    goldenTipBonus: 0.3,
    drinkRatioBoost: 0,
    perfectBonus: 0.25,
    comboChanceBonus: 0.22,
    stormMode: false,
    wokHeiPatienceRestore: 0.1,
    speedScale: 1.2,
    accent: '#fff0a8',
    bg: '#2c204a',
    isFinale: true,
  },
];

export const BOSS_BY_DAY = Object.fromEntries(BOSS_EXAMS.map((b) => [b.day, b]));

export function getBossExamForDay(dayNumber) {
  return BOSS_BY_DAY[Math.floor(Number(dayNumber) || 0)] || null;
}

// ==================== 4. 今日极限挑战（Daily Seeded Run · 确定性 PRNG 种子）====================

export const DAILY_CHALLENGE_CONFIG = {
  durationSec: 90,
  rankThresholds: { S: 1450, A: 1000, B: 650 },
};

export function hashDateKey(dateKey) {
  const str = String(dateKey || '2026-12-23').trim();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h || 20261223) >>> 0;
}

export function getTodayDateKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${y}-${m < 10 ? '0' : ''}${m}-${day < 10 ? '0' : ''}${day}`;
}

const DAILY_DISTRICT_IDS = ['harbor', 'neon', 'canal', 'skyline'];
const DAILY_EVENT_IDS = ['bbq_night', 'beer_fest', 'rain_noodle', 'foodie_visit', 'seafood_fest'];
const DAILY_BUFF_IDS = ['buff_tuna', 'buff_wagyu', 'buff_craft_beer', 'buff_koi_wind', 'buff_truffle_broth', 'buff_gold_charcoal'];
const DAILY_MENU_POOLS = [
  ['dish_skewer', 'dish_wrap', 'dish_ramen', 'dish_oden', 'dish_oyster', 'dish_crayfish'],
  ['dish_wings', 'dish_friedrice', 'dish_noodle_spicy', 'dish_tamago', 'dish_eel', 'dish_lobster'],
  ['dish_skewer', 'dish_dumpling', 'dish_hotpot', 'dish_tempura', 'dish_sukiyaki', 'dish_oyster'],
  ['dish_wings', 'dish_wrap', 'dish_ramen', 'dish_oden', 'dish_eel', 'dish_crayfish'],
];
const DAILY_DRINK_POOLS = [
  ['drink_tea', 'drink_beer', 'drink_plum'],
  ['drink_beer', 'drink_plum', 'drink_sake'],
  ['drink_tea', 'drink_water', 'drink_sake'],
  ['drink_water', 'drink_plum', 'drink_sake'],
];

export function getDailyChallengeSpec(dateKey) {
  const key = String(dateKey || getTodayDateKey()).trim();
  const seed = hashDateKey(key);
  return {
    dateKey: key,
    seed,
    durationSec: DAILY_CHALLENGE_CONFIG.durationSec,
    districtId: DAILY_DISTRICT_IDS[seed % DAILY_DISTRICT_IDS.length],
    nightEventId: DAILY_EVENT_IDS[(seed >>> 3) % DAILY_EVENT_IDS.length],
    sourcingBuffId: DAILY_BUFF_IDS[(seed >>> 6) % DAILY_BUFF_IDS.length],
    menuDishes: [...DAILY_MENU_POOLS[(seed >>> 9) % DAILY_MENU_POOLS.length]],
    equippedDrinks: [...DAILY_DRINK_POOLS[(seed >>> 11) % DAILY_DRINK_POOLS.length]],
    dayDifficulty: 6,
  };
}

export function getDailyRank(score) {
  const s = Math.max(0, Math.floor(score || 0));
  if (s >= DAILY_CHALLENGE_CONFIG.rankThresholds.S) return 'S';
  if (s >= DAILY_CHALLENGE_CONFIG.rankThresholds.A) return 'A';
  if (s >= DAILY_CHALLENGE_CONFIG.rankThresholds.B) return 'B';
  return 'C';
}

// ==================== 5. 4 城实时天气元数据 & PC 键帽映射表 ====================

export const WEATHER_BY_DISTRICT = {
  harbor: { id: 'firefly_breeze', name: '海风萤火', desc: '远海微光 · 暖金萤火' },
  neon: { id: 'cyber_rain', name: '霓虹细雨', desc: '斜飞细雨 · 霓虹微光' },
  canal: { id: 'night_sakura', name: '夜樱飞瓣', desc: '粉白樱瓣 · 河灯微闪' },
  skyline: { id: 'meteor_stars', name: '星夜流星', desc: '天际流星 · 摩天星尘' },
};

export const KEY_HINTS_MAP = {
  drinks: ['1', '2', '3'],
  dishes: ['Q', 'W', 'E', 'R', 'T', 'Y'],
  stoves: ['A', 'S', 'D', 'F'],
  refills: ['Z', 'X', 'C'],
  fever: 'SPACE',
  doorway: 'G',
  pause: 'ESC',
};

// 供终极版全字库打包脚本扫描的全部 v4.0 新增字符（0 缺字 0 方框！）
export const CORE_UI_TEXT_SAMPLES_V4 = [
  '终极版4.0饮品研发台研发深夜料理研发台桂花酸梅汤酸梅汤温热清酒壶温清酒清酒',
  '装备已装备切换装备吧台饮品已上吧台位置上杯回顾客耐心高价完美狂热经典回甘稳定百搭夜宵畅饮拼酒绝配清爽极速快速出杯',
  '主料灵魂汤酱点睛配料炭烤串豚骨面关东煮鲜海味铁板饭秘制红油黑松露白汤柴鱼高汤蒜蓉焦糖冰啤炙烤',
  '爆香香菜溏心温泉蛋金黄蒜酥熔岩芝士创意组合风味相性天作之合奢华珍味高售价快手极速烹制黄金火候更持久上菜额外狂热出餐小费',
  '研发新菜私房自研私房菜改名移除删菜随机酷名最多保留道自研菜研发成功已更名已移除',
  '拖拽上餐松手上菜拖动上菜按住倒酒松手即停滑动擦桌连环擦净连擦键盘操作按键提示',
  '第一幕第二幕第三幕终幕美食大考海港食神评审夜霓虹百人啤酒节水乡暴雨停电极限夜云端天台巅峰食神大考',
  '海港食神突袭评审霓虹百人酒潮大考暴雨炉火极限夜云端巅峰食神大考探店官高频巡查饮品点单暴涨暴雨急客涌入猛火颠勺全桌回耐全员套餐巅峰齐聚首通赏',
  '海港食神印啤酒节金旗风雨雷灯章巅峰三星金章食神通关庆典通关庆典像素烟花开启大师无尽保存通关纪念图保存高清纪念图保存挑战纪念图保存纪念图高清纪念图排档纪念图轻点跳过大考过关首通奖金',
  '每日挑战每日挑战战报全员同局挑战今日最高历史最佳评级再冲一次返回创业模式退出挑战日期挑战日开赛完赛',
  '黄昏暮色繁星深夜午夜极深破晓微光海风萤火霓虹细雨夜樱飞瓣星夜流星远海微光暖金萤火斜飞细雨霓虹微光粉白樱瓣河灯微闪天际流星摩天星尘',
  '主理人深夜掌柜深夜灯火常亮烟火永不打烊已换店名随机店名搭配招牌修改店名自定义店名厨神昵称留空恢复已使用前缀后缀组合',
  '命名输入基础预估选择专属私房恭喜制霸食神殿堂勋章荣誉全制霸纪念图今日加成鲜货加成',
  '评级门槛冲分本局分店新纪录自动保存进度换设备也不怕丢流畅画质省电模式画面设置好感',
  '总音量背景音乐游戏音效环境声备份与恢复存档复制存档码发给新手机或电脑粘贴存档码恢复保存到本地文件从本地文件读取换设备转移全屏游玩退出全屏今日营业动态今日任务与成就',
  ...DRINKS_V4.map((d) => `${d.name}${d.shortName}${d.bubbleName}${d.guideTag}${d.perkDesc}`),
  ...LAB_BASES.map((b) => `${b.name}${b.shortName}`),
  ...LAB_SAUCES.map((s) => `${s.name}${s.shortName}${s.perkDesc}`),
  ...LAB_TOPPINGS.map((t) => `${t.name}${t.shortName}`),
  ...BOSS_EXAMS.map((b) => `${b.name}${b.subtitle}${b.bannerDesc}${b.badgeTitle}`),
  ...Object.values(WEATHER_BY_DISTRICT).map((w) => `${w.name}${w.desc}`),
  ...LAB_COOL_ADJECTIVES,
];
