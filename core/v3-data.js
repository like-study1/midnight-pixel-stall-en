// 深夜像素排档 v3.0 — 全量扩展玩法与长线系统配置数据（零平台耦合，纯 ESM）
// 涵盖：猛火颠勺/暖锅三捞/灵魂点料/续单链/突发名场面/午夜进货与传说金星/30食客5心手账与4私房菜/
// 实景像素装潢与144预设门头/4城夜市分店与派驻分红/全服夜市荣誉榜

// ==================== 1. 局内 5 大玩法参数 ====================

export const WOK_FLIP_CONFIG = {
  minProgress: 0.55,
  maxProgress: 0.78,
  windowMs: 1000,
  feverWindowMs: 1500,
  progressJump: 0.28,
  wokHeiGoldenWindowMs: 5000,
  wokHeiTipBonusMult: 0.35,
  chainWindowSec: 1.5,
  chainFeverBonus: 3,
};

export const ODEN_POT_CONFIG = {
  servingsPerPot: 3,
  ladleCooldownMs: 200,
  goldenWindowMs: 4200,
};

export const SOUL_SEASONING_CONFIG = {
  baseChance: 0.34,
  vipChance: 0.52,
  criticChance: 0.65,
  tipBonusMult: 0.45,
  feverCharge: 2,
  feverExtendMs: 400,
  feverMaxExtendMs: 2000,
  bondExpBonus: 5,
  toppings: {
    cilantro: { id: 'cilantro', tag: '+香菜', actionLabel: '撒香菜!', popup: '撒香菜爆香!' },
    sauce: { id: 'sauce', tag: '+重辣', actionLabel: '泼辣油!', popup: '泼辣油爆香!' },
  },
};

export const CHAIN_ORDER_CONFIG = {
  multipliers: [1.0, 1.5, 2.0, 2.5],
  maxChainLevel: 3,
  baseChance: 0.4,
  vipChance: 0.75,
  criticChance: 0.85,
  qualityBonusChance: 0.16,
  feverChargeOnAccept: 3,
  offerEatMs: 2600,
  bondExpBonus: 8,
};

export const DOORWAY_ACTION_CONFIG = {
  sampleMinWaitMs: 6000,
  sampleCooldownMs: 8000,
  sampleTipBonus: 0.2,
  bellMinEmptySeats: 2,
  bellCooldownMs: 10000,
  bellMinGuests: 2,
  bellMaxGuests: 3,
};

export const RUSH_EVENT_CONFIG = {
  minDay: 2,
  triggerMinSec: 48,
  triggerMaxSec: 68,
  types: ['cheers_party', 'takeout_rush', 'blue_flame', 'group_order'],
  cheersParty: {
    id: 'cheers_party',
    name: '全桌拼酒局',
    shortDesc: '3连金线倒酒×2.2暴击',
    durationMs: 15000,
    totalStages: 3,
    perfectMult: 2.2,
    feverBonus: 6,
    baristaWidenMult: 1.3,
  },
  takeoutRush: {
    id: 'takeout_rush',
    name: '外卖闪送急单',
    shortDesc: '门口打包2份领红包',
    durationMs: 18000,
    neededCount: 2,
    minReward: 100,
    maxReward: 260,
    feverBonus: 4,
  },
  blueFlame: {
    id: 'blue_flame',
    name: '烤炉窜火转蓝焰',
    shortDesc: '点按3下压成10s蓝焰灶',
    flareDurationMs: 4000,
    requiredTaps: 3,
    blueFlameDurationMs: 10000,
    speedMult: 2.0,
    feverBonus: 3,
  },
  groupOrder: {
    id: 'group_order',
    name: '同好包场团单',
    shortDesc: '齐席连上同菜+50%彩头',
    durationMs: 15000,
    bonusMult: 0.5,
    feverBonus: 4,
  },
};

// ==================== 2. 午夜海港进货盲盒 + 菜品传说金星 ★1→★3 ====================

export const SOURCING_MIN_DAY = 2;
export const SOURCING_REFRESH_COSTS = [150, 300, 600];

export const SOURCING_CRATES = [
  {
    id: 'crate_wood',
    name: '普通渔船',
    spriteKey: 'crate_wood',
    cost: 220,
    pagesMin: 1,
    pagesMax: 2,
    tier: 1,
    accent: '#f0b243',
    bg: '#3b281c',
    desc: '稳赚鲜货+1~2残页',
    pool: ['buff_truffle_broth', 'buff_gold_charcoal', 'buff_craft_beer'],
  },
  {
    id: 'crate_cold',
    name: '远洋冷链',
    spriteKey: 'crate_cold',
    cost: 680,
    pagesMin: 2,
    pagesMax: 4,
    tier: 2,
    accent: '#6cd9ff',
    bg: '#1b3447',
    desc: '高阶鲜货+2~4残页',
    pool: ['buff_wagyu', 'buff_craft_beer', 'buff_koi_wind', 'buff_truffle_broth'],
  },
  {
    id: 'crate_gold',
    name: '午夜珍品',
    spriteKey: 'crate_gold',
    cost: 1800,
    pagesMin: 4,
    pagesMax: 7,
    tier: 3,
    accent: '#ffd659',
    bg: '#4a3016',
    desc: '传说鲜货+4~7残页',
    pool: ['buff_tuna', 'buff_wagyu', 'buff_koi_wind', 'buff_gold_charcoal'],
  },
];

export const SOURCING_CRATE_MAP = Object.fromEntries(SOURCING_CRATES.map((c) => [c.id, c]));

// 保底 100% 正收益时令鲜货 Buff（纯游戏内免费金币，零赌博/空箱）
export const SOURCING_BUFFS = [
  {
    id: 'buff_tuna',
    name: '蓝鳍金枪鱼',
    rarity: '传说',
    shortDesc: '海鲜/全菜+45%·探店官翻倍',
    accent: '#ffd659',
    dishPriceMult: 1.45,
    seafoodBonusMult: 1.6,
    criticChanceMult: 2.0,
  },
  {
    id: 'buff_wagyu',
    name: '雪花和牛',
    rarity: '珍稀',
    shortDesc: '料理/烧烤必出黄金火候·小费+25%',
    accent: '#ff8a5c',
    autoGoldenCuisines: ['cuisine_oden', 'bbq'],
    tipBonus: 0.25,
  },
  {
    id: 'buff_craft_beer',
    name: '精酿原浆',
    rarity: '珍稀',
    shortDesc: '饮品金线+40%·完美小费翻倍',
    accent: '#6cd9ff',
    pourWidenBonus: 0.08,
    perfectDrinkDoubleTip: true,
    drinkPriceMult: 1.25,
  },
  {
    id: 'buff_koi_wind',
    name: '锦鲤夜风',
    rarity: '传说',
    shortDesc: '全员移速+25%·满堂红延至13s',
    accent: '#ff96b8',
    moveSpeedMult: 1.25,
    feverDurationMs: 13000,
    tipBonus: 0.15,
  },
  {
    id: 'buff_truffle_broth',
    name: '松露高汤',
    rarity: '优良',
    shortDesc: '全菜售价+25%·顾客耐心+20%',
    accent: '#5ee39a',
    dishPriceMult: 1.25,
    patienceMult: 1.2,
  },
  {
    id: 'buff_gold_charcoal',
    name: '黄金炭火',
    rarity: '优良',
    shortDesc: '烹制提速+35%·火候小费+30%',
    accent: '#ffaa3b',
    cookSpeedMult: 1.35,
    goldenTipExtra: 0.3,
  },
];

export const SOURCING_BUFF_MAP = Object.fromEntries(SOURCING_BUFFS.map((b) => [b.id, b]));

export const MAX_GOLD_STARS = 3;
export const GOLD_STAR_COSTS = [
  { star: 1, coins: 2400, pages: 3, priceMult: 1.22, label: '传说金星★1' },
  { star: 2, coins: 5200, pages: 6, priceMult: 1.48, label: '传说金星★2' },
  { star: 3, coins: 10000, pages: 10, priceMult: 1.8, label: '传说金星★3' },
];

export function getGoldStarPriceMult(starCount) {
  const s = Math.max(0, Math.min(MAX_GOLD_STARS, Math.floor(starCount || 0)));
  if (s <= 0) return 1.0;
  return GOLD_STAR_COSTS[s - 1].priceMult;
}

// ==================== 3. 4 道 5 心羁绊隐藏私房菜（与原有 16 道合为 20 道！）====================

export const HIDDEN_PRIVATE_DISHES = [
  {
    id: 'dish_wonton',
    kind: 'dish',
    cuisine: 'staple',
    name: '鲜肉小馄饨',
    shortName: '小馄饨',
    bubbleName: '小馄饨',
    guideTag: '点小馄饨',
    spriteKey: 'dish_wonton',
    appliance: 'prop_pot',
    ingredients: ['cilantro'],
    cookMs: 2100,
    price: 38,
    tier: 3,
    defaultUnlocked: false,
    isHiddenPrivate: true,
    requiredFiveHeartCount: 1,
    unlockHint: '1位食客满5心解锁',
    unlockCost: 0,
    upgradeCosts: [300, 620, 1080, 1750],
    accent: '#5ee39a',
    accentDark: '#1b6b42',
  },
  {
    id: 'dish_eel_roll',
    kind: 'dish',
    cuisine: 'cuisine_oden',
    name: '焦糖鳗鱼卷',
    shortName: '鳗鱼卷',
    bubbleName: '鳗鱼卷',
    guideTag: '点鳗鱼卷',
    spriteKey: 'dish_eel_roll',
    appliance: 'prop_grill',
    ingredients: ['sauce'],
    cookMs: 2550,
    price: 54,
    tier: 3,
    defaultUnlocked: false,
    isHiddenPrivate: true,
    requiredFiveHeartCount: 2,
    unlockHint: '2位食客满5心解锁',
    unlockCost: 0,
    upgradeCosts: [420, 860, 1480, 2360],
    accent: '#ffaa3b',
    accentDark: '#874814',
  },
  {
    id: 'dish_crab',
    kind: 'dish',
    cuisine: 'seafood',
    name: '避风塘炒蟹',
    shortName: '炒蟹',
    bubbleName: '炒蟹',
    guideTag: '点此炒蟹',
    spriteKey: 'dish_crab',
    appliance: 'prop_grill',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 3000,
    price: 64,
    tier: 3,
    defaultUnlocked: false,
    isHiddenPrivate: true,
    requiredFiveHeartCount: 4,
    unlockHint: '4位食客满5心解锁',
    unlockCost: 0,
    upgradeCosts: [520, 1040, 1760, 2780],
    accent: '#ff6e3b',
    accentDark: '#8a2612',
  },
  {
    id: 'dish_truffle_ramen',
    kind: 'dish',
    cuisine: 'noodle',
    name: '黑松露豚骨面',
    shortName: '松露面',
    bubbleName: '松露面',
    guideTag: '点松露面',
    spriteKey: 'dish_truffle_ramen',
    appliance: 'prop_pot',
    ingredients: ['cilantro', 'sauce'],
    cookMs: 2850,
    price: 68,
    tier: 3,
    defaultUnlocked: false,
    isHiddenPrivate: true,
    requiredFiveHeartCount: 6,
    unlockHint: '6位食客满5心解锁',
    unlockCost: 0,
    upgradeCosts: [560, 1120, 1880, 2960],
    accent: '#ffd659',
    accentDark: '#855814',
  },
];

// ==================== 4. 30 位食客「5 心常客羁绊」+ 深夜治愈手账故事 ====================

export const BOND_THRESHOLDS = [0, 10, 30, 65, 115, 180]; // 0..5 心
export const BOND_TITLES = ['初遇', '熟面孔', '夜宵常客', '深夜挚友', '暖心铁粉', '镇店知己'];
export const DAILY_FEED_LIMIT = 3;
export const FEED_EXP_GAIN = 35;

export function getBondLevel(exp) {
  const e = Math.max(0, Math.floor(Number(exp) || 0));
  let lv = 0;
  for (let i = BOND_THRESHOLDS.length - 1; i >= 0; i--) {
    if (e >= BOND_THRESHOLDS[i]) {
      lv = i;
      break;
    }
  }
  return lv;
}

export function getBondFeedCost(currentExp) {
  const lv = getBondLevel(currentExp);
  const costs = [260, 360, 520, 780, 1180, 1500];
  return costs[Math.min(lv, costs.length - 1)];
}

export const PET_VIP_IDS = ['cust_cat', 'cust_shiba', 'cust_panda', 'cust_corgi'];

// 30 位食客专属「深夜治愈手账卡」故事（满 3 心解锁，100% 原创正向烟火气短句）
export const CUSTOMER_JOURNAL_STORIES = {
  cust_diver: {
    tag: '老港守灯人',
    story: '收网靠岸已是凌晨两点，一碗热汤配烤串，海风再凉也暖回心口。老吴总说：灯亮着，港口就踏实。',
    fiveHeartGift: '传授海港火候秘诀 · 常客小费常驻加成',
  },
  cust_cat: {
    tag: '吧台招财橘',
    story: '从不白吃宵夜的大橘，每次吃完都会悄悄在木台边留一枚亮晶晶的铜铃。拍拍它圆鼓鼓的肚皮，今晚准爆单！',
    fiveHeartGift: '解锁吧台角落大橘打盹彩蛋 · 永久小费+2%',
  },
  cust_coder: {
    tag: '凌晨发版人',
    story: '终于合完最后一个补丁，走出写字楼整条街只剩你这盏暖黄灯笼。嗦一口热拉面，明天又是零报错的好日子！',
    fiveHeartGift: '深夜加班族口碑相传 · 常客点单更爽快',
  },
  cust_rocker: {
    tag: '巷尾吉他手',
    story: '排练完嗓子冒烟，先灌半杯冰扎啤再撸两串碳烤肉。她说你家铁板滋滋作响的节奏，比鼓点还让人上头！',
    fiveHeartGift: '乐队常驻夜宵据点 · 拼酒局人气更旺',
  },
  cust_foodie: {
    tag: '夜市活地图',
    story: '吃遍全城三十六条夜市街，唯独对你家刚出锅的锅气念念不忘。老饕点头竖起大拇指：这手艺能传三代！',
    fiveHeartGift: '夜市美食圈口口相传 · 高阶菜更受追捧',
  },
  cust_salary: {
    tag: '末班车归人',
    story: '赶完末班车走进暖帘，脱掉外套先喝一口温热绿茶。不需要多说什么，热腾腾的卷饼就是最好的安慰。',
    fiveHeartGift: '写字楼夜宵常客 · 稳稳回购暖场',
  },
  cust_rider: {
    tag: '城市追风侠',
    story: '跑完今晚最后一单顺路来歇脚，每次都笑呵呵地帮你顺手扶正门口小板凳。他说送遍全城饭，最香还是你这摊。',
    fiveHeartGift: '闪送骑手圈铁哥们 · 外卖急单更顺手',
  },
  cust_auntie: {
    tag: '广场舞领队',
    story: '跳完舞带姐妹们来吃热乎锅贴，笑声能掀翻屋檐！阿姨逢人就夸你手脚麻利又实诚，街坊邻居全被安利来啦。',
    fiveHeartGift: '热心街坊团长 · 口碑人气节节高',
  },
  cust_biker: {
    tag: '夜风铁骑手',
    story: '引擎熄火在巷口，摘下墨镜却是个爱加双倍香菜的暖心大叔。他说夜路骑累了，最惦记这口烟火热辣味。',
    fiveHeartGift: '机车俱乐部打卡点 · 硬菜豪爽给赏',
  },
  cust_student: {
    tag: '画图通宵生',
    story: '抱着速写本边吃炒饭边偷偷画下你颠勺的模样，还把成稿贴在了吧台墙上。青春里的深夜宵夜，永远闪闪发光。',
    fiveHeartGift: '校园夜宵群强推 · 青春活力常驻',
  },
  cust_shiba: {
    tag: '草帽招财柴',
    story: '戴着迷你草帽的小柴犬每次进门都摇着卷尾巴坐姿端正，最爱闻着关东煮香气眯眼笑，全桌食客都被它萌化了！',
    fiveHeartGift: '解锁吧台招财柴犬彩蛋 · 永久小费+2%',
  },
  cust_uncle: {
    tag: '摇扇老街坊',
    story: '摇着竹扇从巷头溜达到巷尾，看着你的小排档从三张凳子开成大旗舰。大爷笑眯眯说：这烟火气，越夜越旺！',
    fiveHeartGift: '老巷活招牌见证人 · 耐心宽容好脾气',
  },
  cust_artist: {
    tag: '星空插画师',
    story: '她把你的红白暖帘、琥珀灯笼和滋滋炭火全都画进了绘本里。她说城市里最治愈的色彩，就是凌晨一点的排档暖光。',
    fiveHeartGift: '手绘海报免费赠店 · 排档格调大升',
  },
  cust_streamer: {
    tag: '百万探店官',
    story: '镜头扫过翻飞的锅气和冒着热气的铜格暖锅，弹幕瞬间刷满「隔着屏幕闻到香味」。你的小店彻底火出圈啦！',
    fiveHeartGift: '全网热榜常客推荐 · 永久小费+2%',
  },
  cust_nurse: {
    tag: '夜班白衣天使',
    story: '下夜班拖着疲惫步伐走进店里，一碗清甜热汤下肚瞬间恢复元气。她轻轻道谢：谢谢你每晚都为我们留着热灶。',
    fiveHeartGift: '医院夜班暖心食堂 · 温情回头客',
  },
  cust_boxer: {
    tag: '拳馆铁血哥',
    story: '刚结束高强度加练，胃口大得能连吃三份烤串加龙虾！他拍着胸脯保证：只要老板开着门，天天来冲业绩！',
    fiveHeartGift: '拳馆团建定点摊 · 续单豪爽连吃',
  },
  cust_granny: {
    tag: '巷口慈祥阿婆',
    story: '总夸你做的汤面和馄饨清淡鲜美不油腻，临走还要往你手里塞两颗自家晒的甜桂圆。暖胃更暖心的忘年交！',
    fiveHeartGift: '传授家常鲜汤秘方 · 暖心治愈满格',
  },
  cust_skater: {
    tag: '追风滑板仔',
    story: '踩着滑板帅气停在暖帘前，嘴上喊着要最辣的酸辣粉，辣得直哈气却还竖起大拇指。年轻人的深夜快乐就是这么简单！',
    fiveHeartGift: '街头潮人打卡据点 · 夜间客流更活',
  },
  cust_hanfu: {
    tag: '提灯汉服妹',
    story: '刚拍完夜市古风夜景照，提着小裙摆来吃玉子烧和暖锅关东煮。灯笼映在她的发簪上，整家排档都像画中仙境。',
    fiveHeartGift: '国风夜景打卡名片 · 晒图回头率飙升',
  },
  cust_panda: {
    tag: '竹帽胖团VIP',
    story: '圆滚滚的胖团最喜欢坐在最显眼的吧台席，端起热茶两只小爪捧得稳稳当当。全店食客看它干饭，心情都变甜啦！',
    fiveHeartGift: '解锁吧台胖团熊猫彩蛋 · 永久小费+2%',
  },
  cust_doctor: {
    tag: '值班儒雅医',
    story: '做完通宵手术最爱来你这儿喝口热绿茶歇口气。他推推眼镜微笑道：规律吃饭、吃口热的，比什么补品都管用。',
    fiveHeartGift: '深夜静谧知音 · 舒心高礼遇常客',
  },
  cust_sailor: {
    tag: '远洋老水手',
    story: '跑完三个月远洋航线，下船第一件事就是直奔你家点海鲜锅和冰扎啤。他说走过七大洋，最念的还是故乡夜市味！',
    fiveHeartGift: '码头水手熟客圈 · 海鲜大单常客',
  },
  cust_musician: {
    tag: '民谣弹唱客',
    story: '刚结束路边小演出的他，把排档里的碗筷声、笑声和炭火声写进了一首轻快小调。今晚的晚风，都带着旋律呢。',
    fiveHeartGift: '夜市驻唱氛围官 · 暖心治愈加成',
  },
  cust_barista: {
    tag: '手冲咖啡兄',
    story: '白天给人冲了一天拿铁，深夜就想来你这儿讨一杯纯正热绿茶和铁板炒饭。同行相惜，聊起控温火候滔滔不绝！',
    fiveHeartGift: '饮品控温切磋友 · 倒饮体验默契',
  },
  cust_dj: {
    tag: '霓虹打碟师',
    story: '演出散场摘掉耳机，跟着你翻面颠勺的叮当声打节拍。他大笑说：老板你的手速，不去打碟真是可惜啦！',
    fiveHeartGift: '深夜潮玩领路人 · 爆单气氛组长',
  },
  cust_chef_guest: {
    tag: '隔壁好同行',
    story: '隔壁馆子打烊后总爱溜来偷师，尝完你的招牌菜心服口服，直接把自己的拿手调料配方也大方分享给了你！',
    fiveHeartGift: '同行大厨互助礼 · 厨艺精进共鸣',
  },
  cust_tourist: {
    tag: '环游背包客',
    story: '背着贴满贴纸的相机包走南闯北，却为了你这口深夜热食多留了三天。他在游记扉页写下：此城最暖，在深夜排档。',
    fiveHeartGift: '攻略游记置顶推荐 · 八方来客打卡',
  },
  cust_ol: {
    tag: '干练项目姐',
    story: '谈完大单终于卸下紧绷的肩膀，一盘蒜蓉生蚝配清爽冰茶让她瞬间展颜。她说这家排档是她在城市里的秘密充电站。',
    fiveHeartGift: '高雅白领常客 · 精致大单豪爽赏',
  },
  cust_corgi: {
    tag: '墨镜潮柯基',
    story: '戴着炫酷小墨镜迈着小短腿准时赴约，虽然个头不高却气场两米八！吃完烤翅满意地扭扭屁股，撒下一地金闪闪小费。',
    fiveHeartGift: '解锁吧台潮酷柯基彩蛋 · 永久小费+2%',
  },
  cust_opera: {
    tag: '国韵老票友',
    story: '听完夜场好戏哼着小段进门，最爱慢悠悠品一壶热茶配寿喜锅。老先生抚须称赞：火候拿捏如唱腔，字正腔圆！',
    fiveHeartGift: '梨园票友口碑相传 · 雅致茶食知音',
  },
};

// ==================== 5. 实景像素排档装潢 + 144 种预设门头匾额 ====================

export const DECOR_SLOTS = [
  { id: 'lighting', name: '檐下灯饰' },
  { id: 'counterMat', name: '吧台材质' },
  { id: 'ornament', name: '镇店摆件' },
  { id: 'ambience', name: '夜景氛围' },
  { id: 'plaque', name: '门头招牌' },
];

export const DECOR_ITEMS = [
  // 檐下灯饰 (5款)
  {
    id: 'light_classic',
    slot: 'lighting',
    name: '暖黄灯笼',
    spriteKey: 'prop_lantern',
    cost: 0,
    stars: 0,
    tipBonus: 0,
    patienceBonus: 0,
    vipBonus: 0,
    desc: '经典暖琥珀灯火',
  },
  {
    id: 'light_neon',
    slot: 'lighting',
    name: '港风霓虹管',
    spriteKey: 'decor_lantern_neon',
    cost: 680,
    stars: 1,
    tipBonus: 0.03,
    patienceBonus: 0,
    vipBonus: 0,
    desc: '小费+3% · 口碑+1★',
  },
  {
    id: 'light_sakura',
    slot: 'lighting',
    name: '和风樱提灯',
    spriteKey: 'decor_lantern_sakura',
    cost: 1280,
    stars: 2,
    tipBonus: 0,
    patienceBonus: 0.04,
    vipBonus: 0,
    desc: '耐心+4% · 口碑+2★',
  },
  {
    id: 'light_star',
    slot: 'lighting',
    name: '靛金星月灯',
    spriteKey: 'decor_lantern_star',
    cost: 2200,
    stars: 2,
    tipBonus: 0.05,
    patienceBonus: 0,
    vipBonus: 0,
    desc: '小费+5% · 口碑+2★',
  },
  {
    id: 'light_bell',
    slot: 'lighting',
    name: '招财红金铃',
    spriteKey: 'decor_lantern_bell',
    cost: 3800,
    stars: 3,
    tipBonus: 0.03,
    patienceBonus: 0,
    vipBonus: 0.04,
    desc: '小费+3%·VIP+4%·+3★',
  },

  // 吧台材质 (5款 — 渲染于 counterY 吧台木面，零遮挡下方操作台)
  {
    id: 'bar_pine',
    slot: 'counterMat',
    name: '原木吧台',
    spriteKey: 'fx_expand',
    cost: 0,
    stars: 0,
    tipBonus: 0,
    patienceBonus: 0,
    vipBonus: 0,
    topColor: '#9c5f38',
    edgeColor: '#66381f',
    hiColor: '#c98856',
    desc: '经典温润木吧台',
  },
  {
    id: 'bar_walnut',
    slot: 'counterMat',
    name: '深胡桃木台',
    spriteKey: 'fx_expand',
    cost: 560,
    stars: 1,
    tipBonus: 0.03,
    patienceBonus: 0,
    vipBonus: 0,
    topColor: '#5c3322',
    edgeColor: '#361b12',
    hiColor: '#8f5438',
    desc: '小费+3% · 口碑+1★',
  },
  {
    id: 'bar_marble',
    slot: 'counterMat',
    name: '曜黑金纹石',
    spriteKey: 'fx_expand',
    cost: 1480,
    stars: 2,
    tipBonus: 0.05,
    patienceBonus: 0,
    vipBonus: 0,
    topColor: '#2d2b38',
    edgeColor: '#191722',
    hiColor: '#ffd659',
    desc: '小费+5% · 口碑+2★',
  },
  {
    id: 'bar_bamboo',
    slot: 'counterMat',
    name: '清雅青竹台',
    spriteKey: 'fx_expand',
    cost: 2400,
    stars: 2,
    tipBonus: 0,
    patienceBonus: 0.05,
    vipBonus: 0,
    topColor: '#3d6b47',
    edgeColor: '#23422b',
    hiColor: '#8ee09c',
    desc: '耐心+5% · 口碑+2★',
  },
  {
    id: 'bar_gold_lacquer',
    slot: 'counterMat',
    name: '鎏金黑漆台',
    spriteKey: 'fx_expand',
    cost: 4600,
    stars: 3,
    tipBonus: 0.08,
    patienceBonus: 0,
    vipBonus: 0,
    topColor: '#3b1f22',
    edgeColor: '#1f0f14',
    hiColor: '#ffe078',
    desc: '小费+8% · 口碑+3★',
  },

  // 镇店摆件 (6款 — 绘制在吧台檐角上方，绝不遮气泡与操作台)
  {
    id: 'orn_none',
    slot: 'ornament',
    name: '清爽留白',
    spriteKey: 'fx_star',
    cost: 0,
    stars: 0,
    tipBonus: 0,
    patienceBonus: 0,
    vipBonus: 0,
    desc: '简约素雅无摆件',
  },
  {
    id: 'orn_maneki',
    slot: 'ornament',
    name: '举爪招财猫',
    spriteKey: 'decor_maneki',
    cost: 880,
    stars: 1,
    tipBonus: 0.04,
    patienceBonus: 0,
    vipBonus: 0,
    desc: '小费+4% · 口碑+1★',
  },
  {
    id: 'orn_radio',
    slot: 'ornament',
    name: '复古收音机',
    spriteKey: 'decor_radio',
    cost: 1200,
    stars: 1,
    tipBonus: 0,
    patienceBonus: 0.04,
    vipBonus: 0,
    desc: '耐心+4% · 口碑+1★',
  },
  {
    id: 'orn_koi',
    slot: 'ornament',
    name: '像素锦鲤缸',
    spriteKey: 'decor_koi',
    cost: 2400,
    stars: 2,
    tipBonus: 0.02,
    patienceBonus: 0,
    vipBonus: 0.04,
    desc: 'VIP+4%·小费+2%·+2★',
  },
  {
    id: 'orn_sign_bbq',
    slot: 'ornament',
    name: '烤串小灯箱',
    spriteKey: 'decor_sign_bbq',
    cost: 3200,
    stars: 2,
    tipBonus: 0.06,
    patienceBonus: 0,
    vipBonus: 0,
    desc: '小费+6% · 口碑+2★',
  },
  {
    id: 'orn_pet_bed',
    slot: 'ornament',
    name: '橘猫暖绒垫',
    spriteKey: 'decor_pet_bed',
    cost: 4800,
    stars: 3,
    tipBonus: 0.08,
    patienceBonus: 0.03,
    vipBonus: 0,
    desc: '小费+8%·耐心+3%·+3★',
  },

  // 夜景氛围粒子 (5款 — 共享 MAX_PARTICLES<=36 预算，仅在上方夜景飘动)
  {
    id: 'amb_none',
    slot: 'ambience',
    name: '静谧星夜',
    spriteKey: 'fx_star',
    cost: 0,
    stars: 0,
    tipBonus: 0,
    patienceBonus: 0,
    vipBonus: 0,
    particleColor: null,
    desc: '纯粹宁静夜空',
  },
  {
    id: 'amb_firefly',
    slot: 'ambience',
    name: '暖金萤火',
    spriteKey: 'fx_star',
    cost: 720,
    stars: 1,
    tipBonus: 0,
    patienceBonus: 0.03,
    vipBonus: 0,
    particleColor: '#ffe078',
    desc: '耐心+3% · 口碑+1★',
  },
  {
    id: 'amb_sakura',
    slot: 'ambience',
    name: '落樱微风',
    spriteKey: 'fx_heart',
    cost: 1680,
    stars: 2,
    tipBonus: 0.04,
    patienceBonus: 0,
    vipBonus: 0,
    particleColor: '#ffa6c4',
    desc: '小费+4% · 口碑+2★',
  },
  {
    id: 'amb_neon_rain',
    slot: 'ambience',
    name: '霓虹细雨',
    spriteKey: 'fx_fever',
    cost: 2800,
    stars: 2,
    tipBonus: 0.05,
    patienceBonus: 0,
    vipBonus: 0,
    particleColor: '#6cd9ff',
    desc: '小费+5% · 口碑+2★',
  },
  {
    id: 'amb_lantern_spark',
    slot: 'ambience',
    name: '锦绣烟火',
    spriteKey: 'fx_trophy_gold',
    cost: 5200,
    stars: 3,
    tipBonus: 0.07,
    patienceBonus: 0,
    vipBonus: 0.02,
    particleColor: '#ffaa3b',
    desc: '小费+7%·VIP+2%·+3★',
  },
];

export const DECOR_ITEM_MAP = Object.fromEntries(DECOR_ITEMS.map((d) => [d.id, d]));

export const DEFAULT_DECOR_OWNED = ['light_classic', 'bar_pine', 'orn_none', 'amb_none'];
export const DEFAULT_DECOR_EQUIPPED = {
  lighting: 'light_classic',
  counterMat: 'bar_pine',
  ornament: 'orn_none',
  ambience: 'amb_none',
};

// 12 前缀 × 12 后缀 = 144 种预设像素门头匾额（零自由文本输入！）
export const PLAQUE_PREFIXES = [
  '海港', '深夜', '霓虹', '老巷', '星夜', '橘猫',
  '炭火', '烟火', '江畔', '水乡', '月色', '金铃',
];

export const PLAQUE_SUFFIXES = [
  '排档', '食堂', '小馆', '夜摊', '酒场', '烤屋',
  '暖灶', '茶寮', '鲜铺', '茶楼', '夜轩', '居',
];

export function formatPlaqueName(prefix, suffix) {
  const p = PLAQUE_PREFIXES.includes(prefix) ? prefix : PLAQUE_PREFIXES[0];
  const s = PLAQUE_SUFFIXES.includes(suffix) ? suffix : PLAQUE_SUFFIXES[0];
  return `${p}·${s}`;
}

export function computeDecorBonuses(decorOwned) {
  const ownedSet = new Set(Array.isArray(decorOwned) ? decorOwned : DEFAULT_DECOR_OWNED);
  let stars = 0;
  let tipBonus = 0;
  let patienceBonus = 0;
  let vipBonus = 0;
  for (let i = 0; i < DECOR_ITEMS.length; i++) {
    const item = DECOR_ITEMS[i];
    if (ownedSet.has(item.id)) {
      stars += item.stars || 0;
      tipBonus += item.tipBonus || 0;
      patienceBonus += item.patienceBonus || 0;
      vipBonus += item.vipBonus || 0;
    }
  }
  return { stars, tipBonus, patienceBonus, vipBonus };
}

export function computeReputationStars(state) {
  if (!state) return 1;
  const decor = computeDecorBonuses(state.decorOwned);
  const shopStars = (state.shopTier || 0) * 2;
  const districtStars = Math.max(0, ((state.unlockedDistricts || ['harbor']).length - 1) * 3);
  let goldDishStars = 0;
  const gs = state.goldStars || {};
  const keys = Object.keys(gs);
  for (let i = 0; i < keys.length; i++) {
    goldDishStars += Math.max(0, Math.min(MAX_GOLD_STARS, Math.floor(gs[keys[i]] || 0)));
  }
  let fiveHeartStars = 0;
  const bonds = state.customerBonds || {};
  const bKeys = Object.keys(bonds);
  for (let i = 0; i < bKeys.length; i++) {
    if (getBondLevel(bonds[bKeys[i]]) >= 5) fiveHeartStars += 1;
  }
  return 1 + decor.stars + shopStars + districtStars + goldDishStars + fiveHeartStars;
}

// ==================== 6. 四大城市夜市分店 + 老店派驻员工分红 ====================

export const MAX_STATIONED_PER_BRANCH = 2;

export const DISTRICTS = [
  {
    id: 'harbor',
    name: '海港老巷',
    shortName: '海港',
    bgKey: 'tavern-bg',
    cost: 0,
    signatureSlots: 1,
    dualTheme: false,
    dividendMult: 1.0,
    accent: '#ffbe55',
    bg: '#38251e',
    desc: '初始老店 · 海风灯火均衡客流',
    shortBonus: '经典均衡',
    bbqDrinkBonus: 0,
    comboChanceBoost: 0,
    goldenMult: 1.0,
    criticBoost: 0,
    allTipBonus: 0,
  },
  {
    id: 'neon',
    name: '霓虹不夜街',
    shortName: '霓虹街',
    bgKey: 'tavern-bg-neon',
    cost: 3600,
    signatureSlots: 1,
    dualTheme: false,
    dividendMult: 1.35,
    accent: '#ff6ec7',
    bg: '#381b3b',
    desc: '烧烤与饮品+20% · 套餐客+20%',
    shortBonus: '烧烤饮品+20%',
    bbqDrinkBonus: 0.2,
    comboChanceBoost: 0.2,
    goldenMult: 1.0,
    criticBoost: 0,
    allTipBonus: 0.05,
  },
  {
    id: 'canal',
    name: '灯桥水乡夜',
    shortName: '水乡夜',
    bgKey: 'tavern-bg-canal',
    cost: 9200,
    signatureSlots: 1,
    dualTheme: false,
    dividendMult: 1.75,
    accent: '#6cd9ff',
    bg: '#173647',
    desc: '料理/粉面主推·探店高频·黄金×1.5',
    shortBonus: '黄金火候×1.5',
    bbqDrinkBonus: 0,
    comboChanceBoost: 0.08,
    goldenMult: 1.5,
    criticBoost: 0.1,
    allTipBonus: 0.08,
  },
  {
    id: 'skyline',
    name: '云端江景天台',
    shortName: '江景台',
    bgKey: 'tavern-bg-skyline',
    cost: 18800,
    signatureSlots: 2,
    dualTheme: true,
    dividendMult: 2.3,
    accent: '#ffd659',
    bg: '#2b2442',
    desc: '解锁双招牌菜 · 双主题终极挑战',
    shortBonus: '双招牌·双主题',
    bbqDrinkBonus: 0.1,
    comboChanceBoost: 0.15,
    goldenMult: 1.3,
    criticBoost: 0.12,
    allTipBonus: 0.15,
  },
];

export const DISTRICT_MAP = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

export function getMaxSignatureSlots(state) {
  if (!state) return 1;
  const unlocked = Array.isArray(state.unlockedDistricts) ? state.unlockedDistricts : ['harbor'];
  if (unlocked.includes('skyline') || state.currentDistrict === 'skyline') {
    return 2;
  }
  return 1;
}

export function computeSingleStaffBranchDividend(staffDef, staffLevel, districtId) {
  if (!staffDef) return 0;
  const dist = DISTRICT_MAP[districtId] || DISTRICTS[0];
  const lv = Math.max(1, Math.floor(staffLevel || 1));
  const tier = staffDef.tier || 1;
  const base = 48 + lv * 22 + tier * 20;
  return Math.round(base * (dist.dividendMult || 1.0));
}

// ==================== 7. 全服夜市荣誉榜配置 ====================

export const LEADERBOARD_TABS = [
  { id: 'daily', label: '今日营收', unit: '¥', desc: '单晚最高营收(日榜)' },
  { id: 'alltime_rev', label: '历史营收', unit: '¥', desc: '历史单晚巅峰营收' },
  { id: 'alltime_day', label: '传奇天数', unit: '天', desc: '不眠夜宵最高天数' },
];

export const PRESET_AVATAR_IDS = [
  'chef_idle',
  'cust_cat',
  'cust_shiba',
  'cust_panda',
  'cust_corgi',
  'cust_streamer',
  'cust_hanfu',
  'cust_rocker',
  'cust_dj',
  'staff_laodie',
  'staff_catgirl',
  'staff_ahao',
];
