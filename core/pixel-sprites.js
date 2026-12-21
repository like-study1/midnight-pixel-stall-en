// 深夜像素排档 — 高精度伪像素程序化精灵与兜底内景绘制器（零平台耦合，首帧 0ms 零白屏）
// 当 pixel-atlas.png / tavern-bg.png 尚未加载或未传入时，自动用锐利像素网格绘制全部 28+ 精灵与星夜排档内景。

import { PALETTE } from './config.js';

// 通用高精像素调色盘（深梅紫轮廓 + 暖冷多层明暗）
const P = {
  '.': null,
  'k': '#1c1018', // 深梅紫主轮廓
  'w': '#fff7e6', // 暖白高光
  'W': '#ffffff', // 纯白高光
  'g': '#d8cbb8', // 浅灰暖白
  'd': '#7a6978', // 中暗紫灰
  'D': '#443547', // 深紫灰
  // 肤色与毛色
  's': '#f5c29b', // 暖肤色
  'S': '#d4906a', // 肤色暗部
  'o': '#f5983b', // 大橘猫橘毛
  'O': '#c7641d', // 橘毛暗部
  'c': '#ffe3b3', // 橘猫奶白腹/脸
  // 红/粉/暖色
  'r': '#e84343', // 绯红
  'R': '#9e1f2d', // 暗红
  'p': '#ff8aa3', // 腮红/粉心
  'a': '#ff9d3b', // 琥珀橙
  'A': '#bd5719', // 焦糖棕
  'y': '#ffd952', // 明亮暖金
  'Y': '#c9881c', // 深金
  // 绿/青/蓝
  'e': '#5be382', // 鲜香菜绿
  'E': '#1f8a48', // 深菜叶绿
  't': '#7ed459', // 绿茶亮绿
  'T': '#367d2e', // 绿茶暗绿
  'b': '#5bc9f5', // 冰蓝
  'B': '#256fa3', // 湖蓝
  'n': '#2d3f73', // 深靛蓝围裙/衣
  'N': '#1a2447', // 深夜蓝暗部
  'v': '#9d62e8', // 酷炫紫发/耳机
  'V': '#562e91', // 暗紫
  // 木头与酱炭
  'm': '#8c5330', // 暖木
  'M': '#522c19', // 深木
  'u': '#b87646', // 浅木高光
  'h': '#5e3627', // 烤肉棕
  'H': '#381d16', // 焦炭深棕
};

// 行程压缩缓存：将每行字符串预编译为 [x, len, color] 片段，大幅减少 Canvas fillRect 调用次数
const COMPILED_CACHE = new Map();

function compileGrid(key, rows) {
  if (COMPILED_CACHE.has(key)) return COMPILED_CACHE.get(key);
  const h = rows.length;
  const w = rows[0].length;
  const spans = [];
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    let x = 0;
    while (x < w) {
      const ch = row[x];
      const col = P[ch];
      if (!col) {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < w && row[end] === ch) end += 1;
      spans.push([x, y, end - x, col]);
      x = end;
    }
  }
  const compiled = { w, h, spans };
  COMPILED_CACHE.set(key, compiled);
  return compiled;
}

function drawCompiledGrid(ctx, compiled, destX, destY, dw, dh) {
  const sx = dw / compiled.w;
  const sy = dh / compiled.h;
  const spans = compiled.spans;
  let lastColor = '';
  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    if (sp[3] !== lastColor) {
      lastColor = sp[3];
      ctx.fillStyle = lastColor;
    }
    const rx = Math.round(destX + sp[0] * sx);
    const ry = Math.round(destY + sp[1] * sy);
    const rx2 = Math.round(destX + (sp[0] + sp[2]) * sx);
    const ry2 = Math.round(destY + (sp[1] + 1) * sy);
    ctx.fillRect(rx, ry, Math.max(1, rx2 - rx), Math.max(1, ry2 - ry));
  }
}

// 16×16 精绘像素精灵库（全 28 主键 + 表情叠加支持）
const SPRITE_GRIDS = {
  // 1. 渔港老吴（红帽 + 浓胡子 + 蓝黄港工服）
  cust_diver: [
    '....kkkkkkkk....',
    '...krrrrrrrrk...',
    '..krrkkkkkkrrk..',
    '..krkbbwwbbkrk..',
    '..krkBBbbBBkrk..',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..kssspSSpsssk..',
    '..ksHHHHHHHHsk..',
    '...kHssssssHk...',
    '..kkHHHHHHHHkk..',
    '.knyykkkkkkyynk.',
    '.knnyynnnnyynnk.',
    '.kNnnnyyyynnnNk.',
    '..kNNnnnnnnNNk..',
    '...kkkkkkkkkk...',
  ],
  // 2. 招财大橘猫 VIP（红白头带 + 竖耳 + 肥美橘脸 + 招财金铃）
  cust_cat: [
    '..kk........kk..',
    '.kook......kook.',
    '.koOokkkkkoOok..',
    '.koooooooooook..',
    '.krrrrrrrrrrrk..',
    '.krrwwrrrrwwrk..',
    '.koooooooooook..',
    '.kookkocckkook..',
    '.koooocppcoook..',
    '.kOoccckkcccOk..',
    '..kOccccccccOk..',
    '..krrkkkkkkrrk..',
    '.krrryyyyyyrrrk.',
    '.kRrooyyYYoorRk.',
    '..kOooooooooOk..',
    '...kkkkkkkkkk...',
  ],
  // 3. 深夜码农（凌乱黑紫短发 + 反光方眼镜 + 绿帽衫）
  cust_coder: [
    '...kkkkkkkkkk...',
    '..kDDDDDDDDDDk..',
    '.kDDDkDDDDkDDDk.',
    '.kDDssssssssDDk.',
    '.kDskkksskkkskD.',
    '.kDskbwsskbwskD.',
    '.kDskkksskkkskD.',
    '..ksSspsspSsSk..',
    '...ksskkkkssk...',
    '...kSSSSSSSSk...',
    '..kEEkkkkkkEEk..',
    '.kEEeeeeeeeeEEk.',
    '.kEeEeeeeeeEeEk.',
    '.kEEeewwwwEeEEk.',
    '..kEEEeeeeEEEk..',
    '...kkkkkkkkkk...',
  ],
  // 4. 摇滚酷妹（酷炫紫发 + 金红头戴大耳机 + 皮衣）
  cust_rocker: [
    '...kkkkkkkkkk...',
    '..krrvvvvvvrrk..',
    '.krvvvvvvvvvvrk.',
    '.krkVvvvvvvVkrk.',
    '.krkvssssssvkrk.',
    '.krkvskssskvkrk.',
    '.krkvspsspSvkrk.',
    '..kkvssrrssvkk..',
    '...kvvSssSvvvk..',
    '..kVVkSSSSkVVk..',
    '.kDDDkrrrrkDDDk.',
    '.kDDDkkyykkDDDk.',
    '.kDDDkkkkkkDDDk.',
    '.kDDkDDyyDDkDDk.',
    '..kDDDDDDDDDDk..',
    '...kkkkkkkkkk...',
  ],
  // 5. 胡子老饕（蓬松银白头发 + 霸气白胡子 + 绛红和服）
  cust_foodie: [
    '...kkkkkkkkkk...',
    '..kwwwwwwwwwwk..',
    '.kwwggggggggwwk.',
    '.kwgssssssssgwk.',
    '.kwskksssskkswk.',
    '.kwssSpSSpSsswk.',
    '.kwwgwwwwwwgwwk.',
    '.kwwwwgkkggwwwk.',
    '..kwwwwwwwwwwk..',
    '...kggwwwwggk...',
    '..kRRkkkkkkRRk..',
    '.kRRrryyyyrrRRk.',
    '.kRrrrywwyrrrRk.',
    '.kRRrrrrrrrrRRk.',
    '..kRRRrrrrRRRk..',
    '...kkkkkkkkkk...',
  ],
  // 6. 微醺白领（偏分深发 + 微红醉醺脸颊 + 白衬衫红领带）
  cust_salary: [
    '...kkkkkkkkkk...',
    '..kHHHHHHhhhhk..',
    '.kHHHhhhhhhHHHk.',
    '.kHHssssssssHHk.',
    '.kHskksssskkskH.',
    '.kHsppsSSsppssk.',
    '..kssspSSpsssk..',
    '...ksskkkkssk...',
    '...kSSSSSSSSk...',
    '..kwwkrrrrkwwk..',
    '.kDDwwkrrkwwDDk.',
    '.kDDDwwkkwwDDDk.',
    '.kDDDDwrrwDDDDk.',
    '.kDDDDkrrkDDDDk.',
    '..kDDDDDDDDDDk..',
    '...kkkkkkkkkk...',
  ],
  // 6b. 外卖小哥（亮黄安全头盔 + 护目镜沿 + 蓝白反光马甲）
  cust_rider: [
    '...kkkkkkkkkk...',
    '..kyyyyyyyyyyk..',
    '.kyyWWyyyyyyYYk.',
    '.kykbbbbbbbbkyk.',
    '.kykBBwwwwBBkyk.',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksskkkkssk...',
    '..kBBkkkkkkBBk..',
    '.kBBbWWbbWWbBBk.',
    '.kBbBbbWWbbBbBk.',
    '.kBBbyyyyyybBBk.',
    '.kBBbWWbbWWbBBk.',
    '..kBBBBBBBBBBk..',
    '...kkkkkkkkkk...',
  ],
  // 6c. 广场舞姨（蓬松紫棕卷发 + 珍珠耳环 + 喜庆亮红开衫 + 花丝巾）
  cust_auntie: [
    '..kkVVkkkkVVkk..',
    '.kVVvvVVVVvvVVk.',
    '.kVvvVvvvvVvvVk.',
    '.kVvssssssssvVk.',
    '.kWskksssskksWk.',
    '.kWsspsSSpsssWk.',
    '..kssspkkpsssk..',
    '...kssSSSSssk...',
    '..kppyyyyyyppk..',
    '.krrkpyyppykrrk.',
    '.krrrkkppkkrrrk.',
    '.kRRrrrrrrrrRRk.',
    '.kRRrrWWWWrrRRk.',
    '.kRRrrrrrrrrRRk.',
    '..kRRRRRRRRRRk..',
    '...kkkkkkkkkk...',
  ],
  // 6d. 机车硬汉（飞机头 + 酷炫黑墨镜 + 铆钉黑皮夹克 + 红内搭）
  cust_biker: [
    '..kkkkkkkkkkk...',
    '.kDDDDDDddDDDk..',
    '.kDDddDDDDDDDk..',
    '..kssssssssssk..',
    '.kkDDDDkkDDDDkk.',
    '.kDddDDkkDddDDk.',
    '..kssSsSSsSssk..',
    '...ksskkkkssk...',
    '..kDDkrrrrkDDk..',
    '.kDDWkrrrrkWDDk.',
    '.kDDDkrrrrkDDDk.',
    '.kDDWkkrrkkWDDk.',
    '.kDDDDkrrkDDDDk.',
    '.kDDWDDDDDDWDDk.',
    '..kDDDDDDDDDDk..',
    '...kkkkkkkkkk...',
  ],
  // 6e. 通宵学妹（俏皮双丸子头 + 金丝圆框眼镜 + 浅米学院针织衫 + 红领结）
  cust_student: [
    '.kkk........kkk.',
    'kHHHk.kkkk.kHHHk',
    'kHHhkkHHHHkkhHHk',
    '.kkkHHssssHHkkk.',
    '..kHsyksskyshk..',
    '..kHsbwsskbwsk..',
    '..kHsyksskyshk..',
    '...ksspsSpssk...',
    '...kccrrrrcck...',
    '..kccckrrkccck..',
    '.kcccwwkkwwccck.',
    '.kccwwwwwwwwcck.',
    '.kccwccccccwcck.',
    '.kcccwwwwwwccck.',
    '..kcccccccccck..',
    '...kkkkkkkkkk...',
  ],
  // 6f. 招财柴犬VIP（金黄胖脸柴犬 + 俏皮小草帽 + 大红铃铛领巾）
  cust_shiba: [
    '...kkkkkkkkkk...',
    '..kyyYYYYYYyyk..',
    '.kkyyrrrrrryykk.',
    'kyyykkkkkkkkkyyk',
    '.kkkaaaaaaaaakk.',
    '.kaakaaaaaaakaak',
    '.kaakkaccakkaak.',
    '.kaaaccppccaaak.',
    '.kAaccckkcccaAk.',
    '..kAccccccccAk..',
    '..krrkkkkkkrrk..',
    '.krrryyWWyyrrrk.',
    '.kRraayYYyaarRk.',
    '.kAaaaaaaaaaaAk.',
    '..kAAaaaaaaAAk..',
    '...kkkkkkkkkk...',
  ],
  // 6g. 摇扇大爷（花白寸头 + 经典白背心 + 肩搭白毛巾 + 小圆竹扇）
  cust_uncle: [
    '...kkkkkkkkkk...',
    '..kggddddddggk..',
    '..kgddddddddgk..',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...kssggggssk...',
    '..kWWksssskWWk..',
    '.ksWWkWWWWkWWsk.',
    '.ksWWwWWWWwWWyk.',
    '.ksggwWWWWwuyyk.',
    '.kssgwWWWWwuyyk.',
    '..kggwwwwwwumk..',
    '..kwwwwwwwwkkk..',
    '..kWWWWWWWWWWk..',
    '...kkkkkkkkkk...',
  ],
  // 6h. 画家姐姐（酒红贝雷帽 + 卷翘短发 + 小雀斑 + 浅绿风衣）
  cust_artist: [
    '.....kkkkkk.....',
    '..kkRRRRRRRRkk..',
    '.kRRrrrrrrrrRRk.',
    '.kRrrrrrrrrrrRk.',
    '.khhkkkkkkkkhhk.',
    '.khhsssssssshhk.',
    '.khskksssskkshk.',
    '.khspSsSSsSpshk.',
    '..khhskkkkshhk..',
    '..kEEkkkkkkEEk..',
    '.kEEttWWWWttEEk.',
    '.kEttEttttEttEk.',
    '.kEEtttyytttEEk.',
    '.kEEttttttttEEk.',
    '..kEEEttttEEEk..',
    '...kkkkkkkkkk...',
  ],
  // 6i. 探店博主（潮牌米白渔夫帽 + 亮青撞色卫衣 + 迷你收音麦）
  cust_streamer: [
    '...kkkkkkkkkk...',
    '..kccwwwwwwcck..',
    '.kccggggggggcck.',
    'kcccggggggggccck',
    '.kkksssssssskkk.',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksskkkkssk...',
    '..kbbkkkkkkbbk..',
    '.kbbBbbWWbbBbbk.',
    '.kbbBbkDrkbBbbk.',
    '.kWWbbkkkkbbWWk.',
    '.kbbBbbbbbbBbbk.',
    '.kBBBbbbbbbBBBk.',
    '..kBBBBBBBBBBk..',
    '...kkkkkkkkkk...',
  ],
  // 15. 夜班护士（浅粉白护士帽 + 淡蓝制服 + 齐刘海）
  cust_nurse: [
    '....kkkkkkkk....',
    '...kWWWrWWWWk...',
    '..kWWprrrpWWWk..',
    '..kHHHHHHHHHHk..',
    '..kHssssssssHk..',
    '..kHskksskkskH..',
    '..kHsspsSpssHk..',
    '...ksskkkkssk...',
    '..kbbWWWWWWbbk..',
    '.kbbbWWbbWWbbbk.',
    '.kbbbbbWWbbbbbk.',
    '.kbbBbbbbbbBbbk.',
    '.kbbBbbWWbbBbbk.',
    '.kBBBbbbbbbBBBk.',
    '..kBBBBBBBBBBk..',
    '...kkkkkkkkkk...',
  ],
  // 16. 健身猛男（红汗带寸头 + 亮橙无袖运动背心 + 古铜壮肩）
  cust_boxer: [
    '...kkkkkkkkkk...',
    '..kHHHHHHHHHHk..',
    '..krrrrrrrrrrk..',
    '..krrWWrrrrrrk..',
    '..kSSSSSSSSSSk..',
    '..kSkkSSSSkkSk..',
    '..kSSsSSSSsSSk..',
    '...kSSkkkkSSk...',
    '.kkSSkkaaakSSkk.',
    'kSSSkkaaaakkSSSk',
    'kSSSkkaWWakkSSSk',
    '.kSSkkaaAAkkSSk.',
    '..kSSkaaaakSSk..',
    '..kSkkAAAAkkSk..',
    '...kAAAAAAAAk...',
    '....kkkkkkkk....',
  ],
  // 17. 慈祥阿婆（银白发髻玉簪 + 紫罗兰绣花唐装）
  cust_granny: [
    '.....kkkkkk.....',
    '...kkeeWWggkk...',
    '..kggWWWWWWggk..',
    '..kggssssssggk..',
    '..kgskksskkskg..',
    '..kgsspsSpssgk..',
    '...ksskkkkssk...',
    '..kVVkkyykkVVk..',
    '.kVVvvvyyvvvVVk.',
    '.kVvVvvppvvVvVk.',
    '.kVVvvvvvvvvVVk.',
    '.kVVvvvyyvvvVVk.',
    '.kVVvvvppvvvVVk.',
    '..kVVVvvvvVVVk..',
    '..kVVVVVVVVVVk..',
    '...kkkkkkkkkk...',
  ],
  // 18. 滑板少年（反戴亮红棒球帽 + 青绿T恤 + 小创可贴）
  cust_skater: [
    '...kkkkkkkkkk...',
    '..krrrrrrrrrrk..',
    '.krrWWrrrrrrRRkk',
    '..kHHHHHHHHkkk..',
    '..kHsssssssskk..',
    '..kskksssskksk..',
    '..ksspsSSpWWsk..',
    '...ksskkkkssk...',
    '..keekkkkkkeek..',
    '.keetttttttteek.',
    '.keettWWWWtteek.',
    '.keetttbbttteek.',
    '.kEEttttttttEEk.',
    '.kEEttttttttEEk.',
    '..kEEEEEEEEEEk..',
    '...kkkkkkkkkk...',
  ],
  // 19. 汉服姑娘（双丫髻金步摇 + 湖青交领汉服）
  cust_hanfu: [
    '.kkk........kkk.',
    'kHyyk.kkkk.kyyHk',
    'kHHHkHHHHHHkHHHk',
    '.kkkHssssssHkkk.',
    '..kHskksskkskH..',
    '..kHsspsSpssHk..',
    '...ksskkkkssk...',
    '..kbbWWkkWWbbk..',
    '.kbbbbbWWbbbbbk.',
    '.kbbWbbbyybbWbk.',
    '.kbbWWbWWbWWbbk.',
    '.kBbbbbbbWWbbbBk',
    '.kBbbbbbbyybbbBk',
    '..kBBbbbbbbBBk..',
    '..kBBBBBBBBBBk..',
    '...kkkkkkkkkk...',
  ],
  // 20. 胖团熊猫VIP（黑白圆耳萌熊猫 + 红领巾竹叶帽）
  cust_panda: [
    '.kkk..keee..kkk.',
    'kDDDkkeEEekkDDDk',
    'kDDDkWWWWWWkDDDk',
    '.kkkWWWWWWWWkkk.',
    '.kWWDDWWWWDDWWk.',
    '.kWDkWWDWWkWDWk.',
    '.kWWDDWkkWDDWWk.',
    '.kWWWWppppWWWWk.',
    '..kWWWkkkkWWWk..',
    '..krrkkkkkkrrk..',
    '.krrrryyyyrrrrk.',
    '.kDDrrWWWWrrDDk.',
    '.kDDWWWWWWWWDDk.',
    '.kDDDWWWWWWDDDk.',
    '..kDDWWWWWWDDk..',
    '...kkkkkkkkkk...',
  ],
  // 21. 儒雅医生（金丝眼镜 + 清爽分头 + 白大褂 + 听诊器）
  cust_doctor: [
    '...kkkkkkkkkk...',
    '..kHHHHhhhhHHk..',
    '.kHHHhhhhhhHHHk.',
    '..kHssssssssHk..',
    '..ksyksssskysh..',
    '..ksbwssssbwsk..',
    '..ksyksssskysh..',
    '...ksskkkkssk...',
    '..kWWkbbbbkWWk..',
    '.kWWWkDbbDkWWWk.',
    '.kWWWDkbbkDWWWk.',
    '.kWWWDkWWkDWWWk.',
    '.kWWWkDWWkWWWWk.',
    '.kggWWkWWkWWggk.',
    '..kggggggggggk..',
    '...kkkkkkkkkk...',
  ],
  // 22. 远洋水手（白蓝水手帽 + 蓝白条纹海魂衫 + 红领巾）
  cust_sailor: [
    '...kkkkkkkkkk...',
    '..kWWWWWWWWWWk..',
    '.kWWbbbbbbbbWWk.',
    '..kHHHHHHHHHHk..',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksskkkkssk...',
    '..kBBkrrrrkBBk..',
    '.kWWWBkrrkBWWWk.',
    '.kBBBBkrrkBBBBk.',
    '.kWWWWWWWWWWWWk.',
    '.kBBBBBBBBBBBBk.',
    '.kWWWWWWWWWWWWk.',
    '..kBBBBBBBBBBk..',
    '...kkkkkkkkkk...',
  ],
  // 23. 民谣歌手（深褐针织帽 + 胡茬 + 姜黄格子衬衫）
  cust_musician: [
    '....kkkkkkkk....',
    '...kmmmmmmmmk...',
    '..kmMMmmmmMMmk..',
    '..kMMMMMMMMMMk..',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '..ksHHkkkkHHsk..',
    '...kHHHHHHHHk...',
    '..kyykkkkkkyyk..',
    '.kyyAyyAAyyAyyk.',
    '.kAAyyyyyyyyAAk.',
    '.kyyAyyAAyyAyyk.',
    '.kAAyyAyyAyyAAk.',
    '..kYYYYYYYYYYk..',
    '...kkkkkkkkkk...',
  ],
  // 24. 咖啡师兄（棕色小马尾 + 墨绿围裙 + 白衬衫）
  cust_barista: [
    '...kkkkkkkkkk...',
    '..kmmmmmmmmmmkk.',
    '.kmmuuummmmmmmmk',
    '..kmssssssssmk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksskkkkssk...',
    '..kWWkEEEEkWWk..',
    '.kWWWkEEEEkWWWk.',
    '.kWWkEEWWEEkWWk.',
    '.kWWkEEEEEEkWWk.',
    '.kWWkEEttEEkWWk.',
    '.kggkEEEEEEkggk.',
    '..kEEEEEEEEEEk..',
    '..kEEEEEEEEEEk..',
    '...kkkkkkkkkk...',
  ],
  // 25. 霓虹DJ（荧光青挑染刺头 + 炫紫发光墨镜 + 霓虹夹克）
  cust_dj: [
    '..kk..kkkk..kk..',
    '.kbbkkDDDDkkbbk.',
    '.kDbbDDDDDDbbDk.',
    '..kDssssssssDk..',
    '.kkvvVVkkVVvvkk.',
    '.kvWWvvkkvvWWvk.',
    '..kssspSSpsssk..',
    '...ksskkkkssk...',
    '..kVVkbbbbkVVk..',
    '.kVVvkbWWbkVVVk.',
    '.kbbVkbbbbkVbbk.',
    '.kVVvkkkkkkvVVk.',
    '.kVVvbbbbbbvVVk.',
    '.kVVVVbbbbVVVVk.',
    '..kVVVVVVVVVVk..',
    '...kkkkkkkkkk...',
  ],
  // 26. 隔壁厨师（白圆帽 + 白厨衣红领巾，同行宵夜客）
  cust_chef_guest: [
    '...kkkkkkkkkk...',
    '..kWWggggggWWk..',
    '.kWWWWWWWWWWWWk.',
    '..kggggggggggk..',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksskkkkssk...',
    '..kWWkrrrrkWWk..',
    '.kWWWrkrrkrWWWk.',
    '.kWWWWWkkWWWWWk.',
    '.kWWkWWkWWkWWWk.',
    '.kWWWWWWWWWWWWk.',
    '.kggkWWkWWkWggk.',
    '..kggggggggggk..',
    '...kkkkkkkkkk...',
  ],
  // 27. 背包驴友（卡其遮阳帽 + 亮黄冲锋衣 + 胸前复古相机）
  cust_tourist: [
    '....kkkkkkkk....',
    '..kkuuuuuuuukk..',
    '.kuuuMMMMMMuuuk.',
    'kuuukkkkkkkkuuuk',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksskkkkssk...',
    '..kyykkkkkkyyk..',
    '.kmyyykDDkyyymk.',
    '.kmyyykDbkyyymk.',
    '.kmyyykDDkyyymk.',
    '.kMyyyyyyyyyyMk.',
    '.kMYYYYYYYYYYMk.',
    '..kYYYYYYYYYYk..',
    '...kkkkkkkkkk...',
  ],
  // 28. 干练白领（栗色波浪发 + 酒红西装外套 + 珍珠项链）
  cust_ol: [
    '...kkkkkkkkkk...',
    '..kmmuuuuuummk..',
    '.kmmuummmmuummk.',
    '.kmmssssssssmmk.',
    '.kmskksssskksmk.',
    '.kmsspsSSpsssmk.',
    '.kmmsskkkkssmmk.',
    '..kmkWWWWWWkmk..',
    '..kRRkWWWWkRRk..',
    '.kRRRrkWWkrRRRk.',
    '.kRRRRkWWkRRRRk.',
    '.kRRRRkkkkRRRRk.',
    '.kRRrrRRRRrrRRk.',
    '.kRRRRRRRRRRRRk.',
    '..kRRRRRRRRRRk..',
    '...kkkkkkkkkk...',
  ],
  // 29. 墨镜柯基VIP（大耳白眉柯基 + 酷墨镜 + 蓝领结）
  cust_corgi: [
    '.kkk........kkk.',
    'kaak........kaak',
    'kaAakkkkkkkaAak.',
    '.kaaaaaaaaaaaak.',
    '.kaWWaaaaWWaaak.',
    '.kkDDDDkkDDDDkk.',
    '.kDddDDkkDddDDk.',
    '.kaaccckkcccaak.',
    '..kaccccccccaak.',
    '..kbbkkkkkkbbk..',
    '.kbbBbbWWbbBbbk.',
    '.kbbbbbBBbbbbbk.',
    '.kAaaaccccaaaAk.',
    '.kAaaaccccaaaAk.',
    '..kAAaaaaaaAAk..',
    '...kkkkkkkkkk...',
  ],
  // 30. 戏迷票友（复古瓜皮帽 + 深红对襟马褂 + 圆墨镜）
  cust_opera: [
    '......kkkk......',
    '...kkkrrrrkkk...',
    '..kDDrrrrrrDDk..',
    '..kDDDDyyDDDDk..',
    '..kssssssssssk..',
    '.kkDDDkkkkDDDkk.',
    '.kDddDssssDddDk.',
    '..kssspkkpsssk..',
    '...kssggggssk...',
    '..kRRkkyykkRRk..',
    '.kRRRrryyrrRRRk.',
    '.kRRrrrrrrrrRRk.',
    '.kRRrrryyrrrRRk.',
    '.kRRrrrrrrrrRRk.',
    '..kRRRRRRRRRRk..',
    '...kkkkkkkkkk...',
  ],
  // 7. 厨师常态（白头巾 + 笑眯眼 + 深靛蓝居酒屋围裙）
  chef_idle: [
    '...kkkkkkkkkk...',
    '..kwwwwwwwwwwk..',
    '.kwwggggggggwwk.',
    '.krrrrrrrrrrrrk.',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksswwwwssk...',
    '..kwwkkkkkkwwk..',
    '.kwwnnnnnnnnwwk.',
    '.kssnnwwwwnnssk.',
    '.kssnnnnnnnnssk.',
    '..kNnnnnnnnnNk..',
    '..kNnnNNNNnnNk..',
    '...kNNk..kNNk...',
    '...kkkk..kkkk...',
  ],
  chef_walk1: [
    '...kkkkkkkkkk...',
    '..kwwwwwwwwwwk..',
    '.kwwggggggggwwk.',
    '.krrrrrrrrrrrrk.',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksswwwwssk...',
    '..kwwkkkkkkwwk..',
    '.kwwnnnnnnnnwwk.',
    'ksswnnwwwwnnwssk',
    '.kk.nnnnnnnn.kk.',
    '..kNnnnnnnnnNk..',
    '.kNNnnk..knnNNk.',
    '.kNNk......kNNk.',
    '.kkkk......kkkk.',
  ],
  chef_walk2: [
    '...kkkkkkkkkk...',
    '..kwwwwwwwwwwk..',
    '.kwwggggggggwwk.',
    '.krrrrrrrrrrrrk.',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksswwwwssk...',
    '..kwwkkkkkkwwk..',
    '..kwnnnnnnnnwkk.',
    '..ksnnwwwwnnsk..',
    '..kNnnnnnnnnNk..',
    '...kNnnnnnnNk...',
    '...kNNk..kNNk...',
    '....kNNkkNNk....',
    '....kkkkkkkk....',
  ],
  chef_carry: [
    '...kkkkkkkkkk...',
    '..kwwwwwwwwwwk..',
    '.kwwggggggggwwk.',
    '.krrrrrrrrrrrrk.',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '.ksskkwwwwkkssk.',
    'ksswwkkkkkkwwssk',
    '.kkwnnnnnnnnwkk.',
    '..kNnnwwwwnnNk..',
    '..kNnnnnnnnnNk..',
    '..kNnnnnnnnnNk..',
    '.kNNnnk..knnNNk.',
    '.kNNk......kNNk.',
    '.kkkk......kkkk.',
  ],
  // 8. 饮品：热绿茶 / 冰扎啤 / 冰块水
  drink_tea: [
    '.....w...w......',
    '....w.....w.....',
    '.....w...w......',
    '..kkkkkkkkkkkk..',
    '.kggttttttttggk.',
    '.kgttTTTTTTttgk.',
    '.kggkkkkkkkkggk.',
    '.kggmmmmmmmmggk.',
    '.kggmMMMMMMmggk.',
    '.kggmmuuuuMMggk.',
    '.kggmmmmmmmmggk.',
    '..kggmMMMMmggk..',
    '..kggmmmmmmggk..',
    '...kggggggggk...',
    '....kkkkkkkk....',
    '................',
  ],
  drink_beer: [
    '....kkkkkkkk....',
    '...kWWWWWWWWk...',
    '..kWWwwWWwwWWk..',
    '..kwwyyyyyywwkk.',
    '..kkyyyyyyyykggk',
    '..kyyYYyyYYyk.gk',
    '..kyyYYyyYYyk.gk',
    '..kyyYYyyYYyk.gk',
    '..kyyyyyyyyykggk',
    '..kyyYYyyYYykkk.',
    '..kYYyyYYyyYYk..',
    '..kYYYYYYYYYYk..',
    '..kggggggggggk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
  ],
  drink_water: [
    '................',
    '...kkkkkkkkkk...',
    '..kWWbbbbbbWWk..',
    '..kWbbWWWWbbWk..',
    '..kWbbWbbWbbWk..',
    '..kWbbWWWWbbWk..',
    '..kWbbbbbbbbWk..',
    '..kWbbBBWWbbWk..',
    '..kWbbBBWWbbWk..',
    '..kWbbBBBBbbWk..',
    '...kWBBBBBBWk...',
    '...kWBBBBBBWk...',
    '...kWWWWWWWWk...',
    '....kkkkkkkk....',
    '................',
    '................',
  ],
  // 9. 菜品：炭火烤串 / 秘制卷饼 / 深夜拉面
  dish_skewer: [
    '............kk..',
    '...........kuuk.',
    '....kk....khhk..',
    '...krrk..khhak..',
    '..krhhrkkhaahk..',
    '..khhahhhahhk...',
    '...khhhhhhhk....',
    '..keekhhhkeek...',
    '.khhahkhkhahhk..',
    '.khhhahhhaahhk..',
    '..khhrrrrhhhk...',
    '...khhhhhhhk....',
    '..kuukkkkkk.....',
    '.kuuk...........',
    '.kkk............',
    '................',
  ],
  dish_wrap: [
    '................',
    '.....kkkkkk.....',
    '...kkeeerreek...',
    '..keehhrhhheek..',
    '.keehhyyhhheek..',
    '.kcckkkkkkkcck..',
    '.kccuuuuuuucck..',
    '.kcuuummmmuuuk..',
    '..kcuuuuuuuuk...',
    '..kcuuummuuuk...',
    '...kcuuuuuuk....',
    '...krrwwwrrk....',
    '....krrrrrk.....',
    '....krrrrrk.....',
    '.....kkkkk......',
    '................',
  ],
  dish_ramen: [
    '....w..w..w.....',
    '...w....w..w....',
    '..kkkkkkkkkkkk..',
    '.kWWyyyaayyyWWk.',
    '.kWyyWWyyeeeyWk.',
    '.kWyWyyWyeEeyWk.',
    '.kWyyWWyyrrryWk.',
    '.kWyyyyyyyyyyWk.',
    '.krrrrrrrrrrrrk.',
    '.kRrrrrrrrrrrRk.',
    '.kRRrrryyrrrRRk.',
    '..kRRrrrrrrRRk..',
    '...kRRRRRRRRk...',
    '....krrrrrrk....',
    '.....kkkkkk.....',
    '................',
  ],
  // 10. 原材料补给罐：香菜罐 / 秘制酱坛 / 茶酒桶
  mat_cilantro: [
    '....kk...kk.....',
    '...keek.keek....',
    '..keEeeekeeek...',
    '.keEeeeeeEeeek..',
    '.keeeeeeeeeeek..',
    '..kEEeeeeeEEk...',
    '..kkkkkkkkkkk...',
    '.kWWgggggggWWk..',
    '.kWgEEEEEEEgWk..',
    '.kWgeeeeeeeegWk.',
    '.kWgeEeeeeEegWk.',
    '.kWgeeeeeeeegWk.',
    '.kWgEEEEEEEgWk..',
    '..kWWWWWWWWWk...',
    '...kkkkkkkkk....',
    '................',
  ],
  mat_sauce: [
    '......kkkk......',
    '.....kmmmmk.....',
    '....kmuuuukk....',
    '....kkkkkkkk....',
    '...krrrrrrrrk...',
    '..krrRRRRRRrrk..',
    '..krRrrrrrrRrk..',
    '.krrRrrwwrrRrrk.',
    '.krrRrrwwrrRrrk.',
    '.krrRrrrrrrRrrk.',
    '.krrRrrrrrrRrrk.',
    '..krrRRRRRRrrk..',
    '..krrrrrrrrrrk..',
    '...kRRRRRRRRk...',
    '....kkkkkkkk....',
    '................',
  ],
  mat_keg: [
    '...kkkkkkkkkk...',
    '..kmmuuuuuummk..',
    '.kDDDDDDDDDDDDk.',
    '.kmmuuummuuummk.',
    '.kmmuuummuuummk.',
    '.kmmuuummuuummk.',
    '.kDDDDyyyyDDDDk.',
    '.kmmuuuyyuuummk.',
    '.kmmuuummuuummk.',
    '.kmmuuummuuummk.',
    '.kDDDDDDDDDDDDk.',
    '.kmmuuummuuummk.',
    '..kMMMMMMMMMMk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
  ],
  // 11. 道具设备：烤炉 / 汤锅 / 灯笼 / 脏碗
  prop_grill: [
    '................',
    '....a..y..a.....',
    '...a.y.a.y.a....',
    '.kkkkkkkkkkkkkk.',
    '.kDgDgDgDgDgDgK.',
    '.kDaYaRaYaRaDaK.',
    '.kDRaRaYaRaRaDK.',
    '.kDDDDDDDDDDDDk.',
    '..kDDrrrrrrDDk..',
    '..kDDraayaaDDk..',
    '..kDDDDDDDDDDk..',
    '..kDDk....kDDk..',
    '..kDDk....kDDk..',
    '..kkkk....kkkk..',
    '................',
    '................',
  ],
  prop_pot: [
    '....w...w..w....',
    '...w..w...w.....',
    '..kkkkkkkkkkkk..',
    '.kDDbbbbbbbbDDk.',
    'kDDkDDWWWWDDkDDk',
    '.kk.kDDDDDDk.kk.',
    '....kDddddDk....',
    '....kDddddDk....',
    '....kDddddDk....',
    '....kDDDDDDk....',
    '....kDDaaDDk....',
    '....kRyaayRk....',
    '.....kkkkkk.....',
    '................',
    '................',
    '................',
  ],
  prop_lantern: [
    '.......kk.......',
    '.....kkkkkk.....',
    '....kDDDDDDk....',
    '...krrraarrrk...',
    '..krraayyaarrk..',
    '..kraayWWyaark..',
    '..krrraWWarrrk..',
    '..kraayWWyaark..',
    '..krraayyaarrk..',
    '...krrraarrrk...',
    '....kDDDDDDk....',
    '.....kkkkkk.....',
    '......kYYk......',
    '......kYYk......',
    '.......kk.......',
    '................',
  ],
  prop_bowl_dirty: [
    '...........kk...',
    '..........kmmk..',
    '.........kmmk...',
    '........kmmk....',
    '..kkkkkkkkkkkk..',
    '.kggghhgggrrggk.',
    '.kggggggggggggk.',
    '.kddggggggggddk.',
    '..kddggggggddk..',
    '...kddddddddk...',
    '....kddddddk....',
    '.....kkkkkk.....',
    '................',
    '................',
    '................',
    '................',
  ],
  // 12. 徽章特效：金币 / 爱心 / 急躁 / 星星 / 铃铛
  fx_coin: [
    '................',
    '.....kkkkkk.....',
    '...kkyyyyyykk...',
    '..kyyWWyyyyYYk..',
    '..kyWWyyYYyyYk..',
    '.kyyWyyYYYYyyYk.',
    '.kyyyyYYyyYYyyk.',
    '.kyyyyYYyyYYyyk.',
    '.kyyyyyYYYYyyYk.',
    '..kyyyyyyyyyYk..',
    '..kYYyyyyyyYYk..',
    '...kkYYYYYYkk...',
    '.....kkkkkk.....',
    '................',
    '................',
    '................',
  ],
  fx_heart: [
    '................',
    '................',
    '...kkkk..kkkk...',
    '..krrrrkkrrrrk..',
    '.krrWWrrrrrrrk..',
    '.krWppprrrrrrrk.',
    '.krrrrrrrrrrrrk.',
    '.krrrrrrrrrrrRk.',
    '..krrrrrrrrrRk..',
    '...krrrrrrrRk...',
    '....krrrrrRk....',
    '.....krrrRk.....',
    '......krRk......',
    '.......kk.......',
    '................',
    '................',
  ],
  fx_angry: [
    '................',
    '..kk........kk..',
    '.krrk......krrk.',
    '..krrk....krrk..',
    '...krrkkkkrrk...',
    '....krrrrrrk....',
    '.....krWWrk.....',
    '....krrrrrrk....',
    '...krrkkkkrrk...',
    '..krrk....krrk..',
    '.krrk......krrk.',
    '..kk........kk..',
    '................',
    '................',
    '................',
    '................',
  ],
  fx_star: [
    '.......kk.......',
    '......kyyk......',
    '......kyyk......',
    '.....kyWWyk.....',
    '.kkkkyWWWWykkkk.',
    'kyyyyyWWWWyyyyyk',
    '.kYYYYWWWWYYYYk.',
    '...kYYyyyyYYk...',
    '....kyyyyyyk....',
    '...kyyykkYYyk...',
    '...kyyk..kYYk...',
    '..kyyk....kYYk..',
    '..kkk......kkk..',
    '................',
    '................',
    '................',
  ],
  fx_bell: [
    '.......kk.......',
    '......kyyk......',
    '....kkyyyykk....',
    '...kyyWWyyyyk...',
    '..kyyWWyyyyYYk..',
    '..kyyWyyyyyyYk..',
    '..kyyyyyyyyyYk..',
    '..kyyyyyyyyyYk..',
    '.kyyyyyyyyyyyYk.',
    '.kYYYYYYYYYYYYk.',
    '.kkkkkkkkkkkkkk.',
    '......kYYk......',
    '.......kk.......',
    '................',
    '................',
    '................',
  ],
  // 13. 厨余垃圾桶（合盖 / 掀盖丢弃激活态）
  prop_trash: [
    '.....kkkkkk.....',
    '....kddddddk....',
    '..kkddddddddkk..',
    '.kggWWWWWWWWggk.',
    '.kddddddddddddk.',
    '..kkkkkkkkkkkk..',
    '..kddgddgddgdk..',
    '..kddgddgddgdk..',
    '..kDDgDDgDDgDk..',
    '..kddgddgddgdk..',
    '..kDDgDDgDDgDk..',
    '..kddgddgddgdk..',
    '..kDDgDDgDDgDk..',
    '...kDDDDDDDDk...',
    '....kkkkkkkk....',
    '................',
  ],
  prop_trash_open: [
    '..kkkkkk........',
    '.kggWWggkk......',
    '.kddddddddkk....',
    '..kkddddddddkk..',
    '....kkrrrrrrkk..',
    '..kkraayyyyaark.',
    '..kddrrrrrrrddk.',
    '..kddgddgddgdk..',
    '..kDDgDDgDDgDk..',
    '..kddgddgddgdk..',
    '..kDDgDDgDDgDk..',
    '..kddgddgddgdk..',
    '..kDDgDDgDDgDk..',
    '...kDDDDDDDDk...',
    '....kkkkkkkk....',
    '................',
  ],
  // 14. 3 道新解锁高价硬菜：蒜蓉烤生蚝 / 铁板鳗鱼饭 / 招牌海鲜锅
  dish_oyster: [
    '................',
    '.....kkkkkk.....',
    '...kkDDDDDDkk...',
    '..kDDggWWggDDk..',
    '.kDDgyyWWyygDDk.',
    '.kDgyyeyyryygDk.',
    '.kDgyyyeeyyygDk.',
    '.kDgyyrWWyyygDk.',
    '..kDgyyyyyygDk..',
    '..kDDggggggDDk..',
    '...kDDddddDDk...',
    '....kDDDDDDk....',
    '.....kkkkkk.....',
    '................',
    '................',
    '................',
  ],
  dish_eel: [
    '................',
    '..kkkkkkkkkkkk..',
    '.kRRRRRRRRRRRRk.',
    '.kRwwAAaAAawwRk.',
    '.kRwwAaWWaAwwRk.',
    '.kRwAAaAAaAAwRk.',
    '.kRwAyyAAyyAwRk.',
    '.kRwwAAaAAawwRk.',
    '.kRwwweeewwwwRk.',
    '.kRwwwwwwwwwwRk.',
    '.kRRRRRRRRRRRRk.',
    '..kRrrrrrrrrRk..',
    '..kRRRRRRRRRRk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
  ],
  dish_hotpot: [
    '....w..w..w.....',
    '...w....w..w....',
    '..kkkkkkkkkkkk..',
    '.kDDrrraarrrDDk.',
    'kDDkrraWWaarkDDk',
    '.kk.krryyrrk.kk.',
    '...kRRreerRRk...',
    '...kRRrWWrRRk...',
    '...kRRrrrrRRk...',
    '...kDDDDDDDDk...',
    '....kDDaaDDk....',
    '....kRyaayRk....',
    '.....kkkkkk.....',
    '................',
    '................',
    '................',
  ],
  // 15. 8 位 100% 原创中式夜市可雇佣像素员工
  staff_xiaomei: [
    '....kkkkkkkk....',
    '...kHHHHHHHHk...',
    '..kHHssssssHHk..',
    '..kHskksskkskH..',
    '..kHsspsSpssHk..',
    '...ksskkkkssk...',
    '..kaaakkkkaaak..',
    '.kaaaWWaaWWaaak.',
    '.kssaaaaaaaaSSk.',
    '.kssaaWWWWaaSSk.',
    '..kAaaaaaaaaAk..',
    '..kAaaAAAAaaAk..',
    '...kAAk..kAAk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
  staff_aqiang: [
    '...kkkkkkkkkk...',
    '..krrrrrrrrrrk..',
    '.krrwwrrrrwwrrk.',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksskkkkssk...',
    '..kbbkkkkkkbbk..',
    '.kbbBBBBBBBBbbk.',
    '.kssBBwwwwBBssk.',
    '..kBbbbbbbbbBk..',
    '..kBbbBBBBbbBk..',
    '...kBBk..kBBk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
  staff_cuihua: [
    '...kkkkkkkkkk...',
    '..keeeeeeeeeek..',
    '.kEEeeWWWWeeEEk.',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...ksskkkkssk...',
    '..kEEkkkkkkEEk..',
    '.kwwEEeeeeEEwwk.',
    '.kssEEwwwwEEssk.',
    '..kEeeeeeeeeEk..',
    '..kEeeEEEEeeEk..',
    '...kEEk..kEEk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
  staff_tiezhu: [
    '...kkkkkkkkkk...',
    '..kHHHHHHHHHHk..',
    '..kHssssssssHk..',
    '..kHskksskkskH..',
    '..kHssSSSSssHk..',
    '...kssHHHHssk...',
    '..kDDkkkkkkDDk..',
    '.kssDDDDDDDDssk.',
    '.krrDDddddDDrrk.',
    '.kssDDDDDDDDssk.',
    '..kDDDDDDDDDDk..',
    '..kDDkDDDDkDDk..',
    '...kDDk..kDDk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
  staff_laozhou: [
    '...kkkkkkkkkk...',
    '..kggggggggggk..',
    '..kgssssssssgk..',
    '..kskkksskkksk..',
    '..kskbwsskbwsk..',
    '..kskkksskkksk..',
    '...kssggggssk...',
    '..kTTkkkkkkTTk..',
    '.kTTttttttttTTk.',
    '.kssTTyyyyTTssk.',
    '..kTttttttttTk..',
    '..kTttTTTTttTk..',
    '...kTTk..kTTk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
  staff_catgirl: [
    '..kk........kk..',
    '.koOk......kOok.',
    '.koorrrrrrrrook.',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '...kssyyyyssk...',
    '..kppkkkkkkppk..',
    '.kppRRrrrrRRppk.',
    '.kssRryyyyRrSsk.',
    '..kRrrrrrrrrRk..',
    '..kRrrRRRRrrRk..',
    '...kRRk..kRRk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
  staff_ahao: [
    '...kkkkkkkkkk...',
    '..kWWWWWWWWWWk..',
    '..kWWggggggWWk..',
    '..kkyyyyyyyykk..',
    '..kssssssssssk..',
    '..kskksssskksk..',
    '..ksspsSSpsssk..',
    '..kDDkkkkkkDDk..',
    '.kDDyyDDDDyyDDk.',
    '.kssDDyyDDyyssk.',
    '..kDDDDDDDDDDk..',
    '..kDDyDDDDyDDk..',
    '...kDDk..kDDk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
  // 陈老爹（中式深棕织锦厨袍 + 暖金绣纹围裙 + 和蔼白眉笑脸 + 大炒勺）
  staff_laodie: [
    '....kkkkkkkk....',
    '...kggwwwwggk...',
    '..kggssssssggk..',
    '..kgwkksskkwgk..',
    '..ksspsSSpsssk..',
    '...kswwwwwwsk...',
    '..kMMyykkkyyMk..',
    '.kMMmmMMMMmmMMk.',
    '.kssMmyyyyMMssk.',
    '.kssMmyWWymMssk.',
    '..kMMmyyyymMMk..',
    '..kMMMmmmmMMMk..',
    '...kMMk..kMMk...',
    '...kkkk..kkkk...',
    '................',
    '................',
  ],
  // 16. 经营管理像素小图标：广告喇叭 / 培训升级 / 扩店锤星 / 铜锁
  fx_ad: [
    '................',
    '.........kkk....',
    '.......kkyyyk...',
    '.....kkrrWWyk...',
    '...kkrrrrWWyk...',
    '..krrrrrrWWyk...',
    '.krrWWrrrWWyk...',
    '.krrrrrrrWWyk...',
    '..krrrrrrWWyk...',
    '...kkrrrrWWyk...',
    '....kDDkkyyyk...',
    '....kDDk..kkk...',
    '....kDDk........',
    '.....kk.........',
    '................',
    '................',
  ],
  fx_train: [
    '................',
    '.......kk.......',
    '......kyyk......',
    '.....kyWWyk.....',
    '....kyyWWyyk....',
    '...kYYYYYYYYk...',
    '......kyyk......',
    '.....kyWWyk.....',
    '....kyyWWyyk....',
    '...kYYYYYYYYk...',
    '..kbbWWWWWWbbk..',
    '..kbBbbbbbbBbk..',
    '..kBBBBBBBBBBk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
  ],
  fx_expand: [
    '.......kk.......',
    '.....kkyykk.....',
    '...kkyyWWyykk...',
    '..krrrrrrrrrrk..',
    '.krrWWrrrrWWrrk.',
    '..kkkkkkkkkkkk..',
    '..kmmuuuuuummk..',
    '..kmuWWuuWWumk..',
    '..kmuWWuuWWumk..',
    '..kmmuuRRuummk..',
    '..kmmuuRRuummk..',
    '..kMMuuRRuuMMk..',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
    '................',
  ],
  fx_lock: [
    '................',
    '.....kkkkkk.....',
    '....kddddddk....',
    '...kddkkkkddk...',
    '...kdk....kdk...',
    '...kdk....kdk...',
    '..kkkkkkkkkkkk..',
    '..kyyWWyyyyYYk..',
    '..kyyWWyyyyYYk..',
    '..kyyyykkYYYYk..',
    '..kyyyykkYYYYk..',
    '..kyyyyyyYYYYk..',
    '..kYYYYYYYYYYk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
  ],
  // 17. v2.5 新增 6 道高精像素硬菜（对齐 @artist-v6 168 精灵图集键名）
  // 蜜汁烤鸡翅（两串油亮焦糖烤翅 + 白芝麻 + 葱花）
  dish_wings: [
    '.............kk.',
    '............kuuk',
    '....kkkk...kAAk.',
    '..kkaaaakk.kaAk.',
    '.kaWWaaWaaakAk..',
    '.kaAaaeaaAAk....',
    '..kAAaaaaAAk.kk.',
    '...kAAaaAAk.kuuk',
    '..kkkaaaakk.kAAk',
    '.kaWWaaWaaakAAk.',
    '.kaAaaeaaAAkAk..',
    '..kAAaaaaAAkk...',
    '..kuukAAaaAk....',
    '.kuuk.kkkkk.....',
    '.kkk............',
    '................',
  ],
  // 铁板炒饭（热气黑铁板 + 金黄蛋炒饭 + 火腿丁 + 葱花 + 荷包蛋）
  dish_friedrice: [
    '....w...w...w...',
    '...w....w..w....',
    '..kkkkkkkkkkkk..',
    '.kDDyyryyeeyDDk.',
    '.kDyyWWyyeyryDk.',
    '.kDyWWyyWWyeyDk.',
    '.kDyWyaayWWyyDk.',
    '.kDyWWaaWWyeyDk.',
    '.kDyyWWWWyryyDk.',
    '.kDDyeyyyryyDDk.',
    '.kDDDDDDDDDDDDk.',
    '..kDDddddddddDk.',
    '..kDDDDDDDDDDDk.',
    '...kkkkkkkkkkk..',
    '................',
    '................',
  ],
  // 脆皮锅贴（长木盘排着 4 只金黄焦底脆皮锅贴 + 小醋碟）
  dish_dumpling: [
    '................',
    '................',
    '..kkkkkkkkkkkk..',
    '.kmmuuuuuuuummk.',
    '.kmucckkcckkuMk.',
    '.kmcWcckcWccuMk.',
    '.kmyyAykkyyAuMk.',
    '.kmucckkcckkuMk.',
    '.kmcWcckcWccuMk.',
    '.kmyyAykkyyAuMk.',
    '.kmmuuukDDkuMMk.',
    '.kmmuuukHHkuMMk.',
    '.kMMMMMMMMMMMMk.',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
  ],
  // 酸辣肥肠粉（青花瓷碗红亮酸辣粉 + 青绿香菜 + 花生碎 + 肥肠）
  dish_noodle_spicy: [
    '....w..w..w.....',
    '...w....w..w....',
    '..kkkkkkkkkkkk..',
    '.kWWrrraarrrWWk.',
    '.kWrreerraayrWk.',
    '.kWrrWWrrAArrWk.',
    '.kWraarrreeerWk.',
    '.kWRrrrrrrrrRWk.',
    '.kWWbbWWWWbbWWk.',
    '.kWbbWWbbWWbbWk.',
    '..kWWbbWWbbWWk..',
    '...kWWWWWWWWk...',
    '....kbbWWbbk....',
    '.....kkkkkk.....',
    '................',
    '................',
  ],
  // 麻辣小龙虾（满盆鲜红油亮小龙虾配干辣椒花椒香菜）
  dish_crayfish: [
    '....w...w.......',
    '..kk........kk..',
    '.krrk.kkkk.krrk.',
    '.kRrkkrrrrkkRrk.',
    '..krrWWrrWWrrk..',
    '.krrraarrrraark.',
    '.kRrrreerreeRrk.',
    '.krrWWrrrrWWrrk.',
    '.kRrrrrrrrrrrRk.',
    '.kDDrrrrrrrrDDk.',
    '.kDDDrrrrrrDDDk.',
    '..kDDDDDDDDDDk..',
    '...kddddddddk...',
    '....kkkkkkkk....',
    '................',
    '................',
  ],
  // 炭烤大龙虾（霸气火红整只炭烤大龙虾铺金黄芝士蒜蓉与柠檬片）
  dish_lobster: [
    '.kkk........kkk.',
    'krrrk..kk..krrrk',
    'krWrkkrrrrkkrWrk',
    '.krrkrrWWrrkrrk.',
    '..kkrrryyyrrkk..',
    '...krryWWyrrk...',
    '...krryeyyrrk...',
    '..kRrrryyrrrRk..',
    '..kRrryWWyrrRk..',
    '...kRrrryyrRk...',
    '...kRRrrrrRRk...',
    '..krrRRrrRRrrk..',
    '.krRrrkRRkrrRrk.',
    '.kkkk..kk..kkkk.',
    '................',
    '................',
  ],
  // 18. v2.5 新增 3 个 UI 像素功能图标：暂停 / 狂热火焰 / 成就奖杯
  fx_pause: [
    '................',
    '...kkkkkkkkkk...',
    '..kyyyyyyyyyyk..',
    '.kyWWyyyyyyYYyk.',
    '.kyykkk..kkkyYk.',
    '.kyykWk..kWkyYk.',
    '.kyykWk..kWkyYk.',
    '.kyykWk..kWkyYk.',
    '.kyykWk..kWkyYk.',
    '.kyykWk..kWkyYk.',
    '.kyykWk..kWkyYk.',
    '.kyykkk..kkkyYk.',
    '.kYYYYYYYYYYYYk.',
    '..kYYYYYYYYYYk..',
    '...kkkkkkkkkk...',
    '................',
  ],
  fx_fever: [
    '.......kk.......',
    '......krrk......',
    '.....krrark.....',
    '....krraark.....',
    '...krraayrrk....',
    '..krraayyyrrk...',
    '..kraayWWyark...',
    '.krraayWWyarrk..',
    '.kraayWWWWyark..',
    '.kraayyWWyyark..',
    '.krraaayyaarrk..',
    '..krrraaaarrrk..',
    '...kRrrrrrrRk...',
    '....kRRRRRRk....',
    '.....kkkkkk.....',
    '................',
  ],
  fx_trophy: [
    '................',
    '...kkkkkkkkkk...',
    '.kkkyyWWWWyykkk.',
    'kykkyyWWyyyykkyk',
    'kykkyyyyyyyYkkyk',
    'kykkyyyyyyyYkkyk',
    '.kk.kyyyyyYk.kk.',
    '....kyyyyyYk....',
    '.....kYYYYk.....',
    '......kYYk......',
    '......kYYk......',
    '....kkyyyykk....',
    '...kyyWWWWyyk...',
    '...kYYYYYYYYk...',
    '...kkkkkkkkkk...',
    '................',
  ],
};

// 修复 prop_grill 中误写大写 K -> 小写 k
SPRITE_GRIDS.prop_grill = SPRITE_GRIDS.prop_grill.map((row) => row.replace(/K/g, 'k'));

// 统一精灵绘制入口：优先走高精 pixel-atlas.png（含 _happy / _angry 变体），未加载时无缝兜底到程序化像素精灵
export function drawSprite(ctx, key, destX, destY, dw, dh, assets, opts) {
  const rx = Math.round(destX);
  const ry = Math.round(destY);
  const rw = Math.max(1, Math.round(dw));
  const rh = Math.max(1, Math.round(dh));

  const atlas = assets && assets.atlas;
  const meta = assets && assets.meta;
  const mood = opts && opts.mood;
  const flipX = Boolean(opts && opts.flipX);

  // 解析带表情后缀的键（例如 cust_cat_worried / cust_cat_happy / cust_cat_angry）
  let resolvedKey = key;
  if (mood && mood !== 'normal' && meta && meta.sprites && meta.sprites[`${key}_${mood}`]) {
    resolvedKey = `${key}_${mood}`;
  }

  const spriteRect = meta && meta.sprites && meta.sprites[resolvedKey];
  const atlasReady = Boolean(
    atlas &&
    spriteRect &&
    (atlas.width > 0 || atlas.naturalWidth > 0) &&
    atlas.complete !== false
  );

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  if (flipX) {
    ctx.translate(rx + rw, ry);
    ctx.scale(-1, 1);
    if (atlasReady) {
      ctx.drawImage(
        atlas,
        spriteRect.x,
        spriteRect.y,
        spriteRect.w,
        spriteRect.h,
        0,
        0,
        rw,
        rh
      );
      ctx.restore();
      return true;
    }
  } else if (atlasReady) {
    ctx.drawImage(
      atlas,
      spriteRect.x,
      spriteRect.y,
      spriteRect.w,
      spriteRect.h,
      rx,
      ry,
      rw,
      rh
    );
    ctx.restore();
    return true;
  }

  // 程序化像素网格兜底（0ms 首帧即刻出画）
  const rows = SPRITE_GRIDS[key] || SPRITE_GRIDS.fx_star;
  const compiled = compileGrid(key, rows);
  if (flipX) {
    drawCompiledGrid(ctx, compiled, 0, 0, rw, rh);
  } else {
    drawCompiledGrid(ctx, compiled, rx, ry, rw, rh);
  }

  // 兜底表情小细节（图集未加载时也能一眼分辨：happy 笑眼颊红 / worried 皱眉撇嘴+亮蓝汗珠 / angry 涨红脸+怒眉+红怒标）
  if (key.startsWith('cust_') && mood && mood !== 'normal') {
    const px = Math.max(2, Math.round(rw / 16));
    const bx = flipX ? 0 : rx;
    const by = flipX ? 0 : ry;
    if (mood === 'happy') {
      ctx.fillStyle = '#ff7d9e';
      ctx.fillRect(bx + px * 3, by + px * 7, px * 2, px);
      ctx.fillRect(bx + px * 11, by + px * 7, px * 2, px);
      ctx.fillStyle = '#fff0b8';
      ctx.fillRect(bx + px * 6, by + px * 8, px * 4, px);
    } else if (mood === 'worried') {
      // 皱眉 + 撇嘴 + 额角亮蓝大汗珠
      ctx.fillStyle = '#1c1018';
      ctx.fillRect(bx + px * 4, by + px * 5, px * 2, px);
      ctx.fillRect(bx + px * 10, by + px * 5, px * 2, px);
      ctx.fillRect(bx + px * 6, by + px * 8, px * 4, px);
      ctx.fillRect(bx + px * 5, by + px * 9, px, px);
      ctx.fillRect(bx + px * 10, by + px * 9, px, px);
      ctx.fillStyle = '#1c1018';
      ctx.fillRect(bx + px * 12, by + px * 3, px * 2, px * 3);
      ctx.fillStyle = '#5bc9f5';
      ctx.fillRect(bx + px * 12, by + px * 4, px * 2, px * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx + px * 12, by + px * 4, px, px);
    } else if (mood === 'angry') {
      // 额头脸颊泛红 + 倒八字怒眉 + 右上红怒筋
      ctx.fillStyle = 'rgba(232, 67, 67, 0.42)';
      ctx.fillRect(bx + px * 3, by + px * 4, px * 10, px * 5);
      ctx.fillStyle = '#1c1018';
      ctx.fillRect(bx + px * 4, by + px * 5, px * 2, px);
      ctx.fillRect(bx + px * 6, by + px * 6, px, px);
      ctx.fillRect(bx + px * 10, by + px * 5, px * 2, px);
      ctx.fillRect(bx + px * 9, by + px * 6, px, px);
      ctx.fillStyle = '#ff3b3b';
      ctx.fillRect(bx + px * 11, by + px * 2, px * 3, px);
      ctx.fillRect(bx + px * 12, by + px * 1, px, px * 3);
    }
  }

  ctx.restore();
  return false;
}

// 像素风阶梯倒角面板（100% Canvas 2D 兼容，无需 roundRect，呈星露谷/死亡细胞锐利像素质感）
export function drawPixelPanel(ctx, x, y, w, h, opts) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(4, Math.round(w));
  const rh = Math.max(4, Math.round(h));
  const b = Math.max(2, Math.round((opts && opts.borderSize) || 2));
  const bg = (opts && opts.bg) || PALETTE.panelBg;
  const border = (opts && opts.border) || PALETTE.panelBorder;
  const highlight = (opts && opts.highlight) || null;
  const shadow = (opts && opts.shadow) || PALETTE.outline;

  // 外部像素阴影（右下偏移 1 阶）
  if (!opts || opts.dropShadow !== false) {
    ctx.fillStyle = shadow;
    ctx.fillRect(rx + b, ry + rh, rw - b * 2, b);
    ctx.fillRect(rx + rw, ry + b, b, rh - b * 2);
  }

  // 像素阶梯空心边框（4 条边独立绘制，确保半透明 bg 绝不被底色染成不透明实块！）
  ctx.fillStyle = border;
  ctx.fillRect(rx + b, ry, rw - b * 2, b); // 顶边
  ctx.fillRect(rx + b, ry + rh - b, rw - b * 2, b); // 底边
  ctx.fillRect(rx, ry + b, b, rh - b * 2); // 左边
  ctx.fillRect(rx + rw - b, ry + b, b, rh - b * 2); // 右边

  // 内部填充
  if (bg && bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.fillRect(rx + b, ry + b, Math.max(0, rw - b * 2), Math.max(0, rh - b * 2));
  }

  // 顶部内高光
  if (highlight) {
    ctx.fillStyle = highlight;
    ctx.fillRect(rx + b * 2, ry + b, Math.max(0, rw - b * 4), b);
  }
}

// 高精度伪像素深夜排档内景兜底背景（与 tavern-bg.png 相同的上28%夜窗+暖帘 / 中32%暖木吧台 / 下40%深木厨房分区）
export function drawFallbackTavernBg(ctx, w, h, timeSec, layout) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const px = Math.max(2, Math.round(Math.min(w, h) / 140));
  const barY = layout ? Math.round(layout.counterY) : Math.round(h * 0.48);
  const kitchenY = layout ? Math.round(layout.deckY) : Math.round(h * 0.62);

  // 1. 顶部深木屋檐与夜空背景（分阶像素色带，零逐帧 gradient 对象分配！）
  const skyBands = [
    [0, 0.34, PALETTE.skyTop],
    [0.34, 0.72, PALETTE.skyMid],
    [0.72, 1.0, '#31253a'],
  ];
  for (let i = 0; i < skyBands.length; i++) {
    const y0 = Math.round(barY * skyBands[i][0]);
    const y1 = Math.round(barY * skyBands[i][1]);
    ctx.fillStyle = skyBands[i][2];
    ctx.fillRect(0, y0, w, Math.max(1, y1 - y0));
  }

  // 像素星点与新月（在窗户上方区域闪烁）
  const winTop = Math.round(barY * 0.16);
  const winBot = Math.round(barY * 0.72);
  const winL = Math.round(w * 0.34);
  const winR = Math.round(w * 0.94);

  // 两侧暗木墙壁与酒架木板
  ctx.fillStyle = '#2d1917';
  ctx.fillRect(0, 0, winL, barY);
  ctx.fillRect(winR, 0, w - winR, barY);
  ctx.fillRect(0, 0, w, winTop);
  ctx.fillRect(0, winBot, w, barY - winBot);

  // 窗内星夜海港剪影
  ctx.fillStyle = '#151c38';
  ctx.fillRect(winL, winTop, winR - winL, winBot - winTop);
  ctx.fillStyle = '#232e54';
  const horizonY = Math.round(winTop + (winBot - winTop) * 0.66);
  ctx.fillRect(winL, horizonY, winR - winL, winBot - horizonY);

  // 远景海港屋檐与灯火剪影
  ctx.fillStyle = '#14172b';
  const bStep = Math.max(12, Math.round((winR - winL) / 9));
  for (let bx = winL; bx < winR; bx += bStep) {
    const idx = Math.floor((bx - winL) / bStep);
    const bh = px * (5 + ((idx * 7) % 6));
    ctx.fillRect(bx, horizonY - bh, bStep - px, bh + px * 2);
    // 远处暖黄小窗灯
    if (idx % 2 === 0) {
      ctx.fillStyle = '#ffbe55';
      ctx.fillRect(bx + px * 2, horizonY - bh + px * 2, px, px);
      ctx.fillStyle = '#14172b';
    }
  }

  // 闪烁像素星星
  const stars = [
    [0.12, 0.18], [0.28, 0.32], [0.46, 0.16], [0.64, 0.28],
    [0.78, 0.15], [0.89, 0.34], [0.55, 0.42], [0.20, 0.48],
  ];
  for (let i = 0; i < stars.length; i++) {
    const twinkle = Math.sin(timeSec * 2.2 + i * 1.7) > -0.25;
    ctx.fillStyle = twinkle ? '#fff2c2' : '#7b8ec4';
    const sx = Math.round(winL + (winR - winL) * stars[i][0]);
    const sy = Math.round(winTop + (horizonY - winTop) * stars[i][1]);
    ctx.fillRect(sx, sy, px, px);
  }

  // 像素弯月
  const moonX = Math.round(winR - px * 11);
  const moonY = Math.round(winTop + px * 4);
  ctx.fillStyle = '#ffe999';
  ctx.fillRect(moonX, moonY, px * 4, px * 4);
  ctx.fillStyle = '#151c38';
  ctx.fillRect(moonX + px * 2, moonY, px * 2, px * 3);

  // 木格窗框
  ctx.fillStyle = '#4a2819';
  ctx.fillRect(winL, winTop, winR - winL, px * 2);
  ctx.fillRect(winL, winBot - px * 2, winR - winL, px * 2);
  ctx.fillRect(winL, winTop, px * 2, winBot - winTop);
  ctx.fillRect(winR - px * 2, winTop, px * 2, winBot - winTop);
  const midWinX = Math.round((winL + winR) * 0.5);
  ctx.fillRect(midWinX - px, winTop, px * 2, winBot - winTop);
  ctx.fillRect(winL, Math.round((winTop + winBot) * 0.5), winR - winL, px);

  // 左侧门口红白条纹暖帘（排队区背景）
  const doorL = Math.round(w * 0.03);
  const doorW = Math.max(24, winL - doorL - px * 3);
  ctx.fillStyle = '#121526';
  ctx.fillRect(doorL, winTop, doorW, barY - winTop);
  const strips = 4;
  const sw = Math.floor(doorW / strips);
  const norenH = Math.round((barY - winTop) * 0.36);
  for (let i = 0; i < strips; i++) {
    const sway = Math.round(Math.sin(timeSec * 1.8 + i * 0.8) * (px * 0.5));
    const sx = doorL + i * sw;
    ctx.fillStyle = i % 2 === 0 ? '#b82a2a' : '#8f1f24';
    ctx.fillRect(sx, winTop, sw - px, norenH + sway);
    ctx.fillStyle = '#f5e6c8';
    ctx.fillRect(sx + px, winTop + norenH - px * 3 + sway, Math.max(2, sw - px * 3), px);
  }
  // 暖帘木杆
  ctx.fillStyle = PALETTE.woodLight;
  ctx.fillRect(doorL - px, winTop - px, doorW + px * 2, px * 2);

  // 暖木横梁与酒架装饰
  ctx.fillStyle = PALETTE.woodDark;
  ctx.fillRect(0, winBot, w, px * 2);
  ctx.fillStyle = PALETTE.woodMid;
  const plankH = Math.max(6, Math.round((barY - winBot) / 4));
  for (let py = winBot + px * 2; py < barY; py += plankH) {
    ctx.fillStyle = (Math.floor(py / plankH) % 2 === 0) ? '#4b291a' : '#3f2216';
    ctx.fillRect(0, py, w, plankH);
    ctx.fillStyle = '#2b1510';
    ctx.fillRect(0, py + plankH - 1, w, 1);
  }

  // 2. 中段木质吧台与出餐台底色
  ctx.fillStyle = PALETTE.barTop;
  ctx.fillRect(0, barY, w, kitchenY - barY);
  ctx.fillStyle = PALETTE.woodHi;
  ctx.fillRect(0, barY, w, px * 2);
  ctx.fillStyle = PALETTE.barEdge;
  ctx.fillRect(0, barY + px * 4, w, px * 2);
  // 吧台木纹像素点缀
  ctx.fillStyle = '#7c4829';
  for (let gx = px * 4; gx < w; gx += px * 16) {
    ctx.fillRect(gx, barY + px * 8, px * 6, px);
  }

  // 3. 下段深炭木厨房操作台区（分阶像素深木底，零逐帧 gradient 分配）
  const deckSpan = Math.max(1, h - kitchenY);
  ctx.fillStyle = '#2a191b';
  ctx.fillRect(0, kitchenY, w, Math.round(deckSpan * 0.45));
  ctx.fillStyle = '#221417';
  ctx.fillRect(0, kitchenY + Math.round(deckSpan * 0.45), w, Math.round(deckSpan * 0.3));
  ctx.fillStyle = '#1a0f14';
  ctx.fillRect(0, kitchenY + Math.round(deckSpan * 0.75), w, h - (kitchenY + Math.round(deckSpan * 0.75)));
  ctx.fillStyle = '#4f2c22';
  ctx.fillRect(0, kitchenY, w, px * 2);

  ctx.restore();
}
