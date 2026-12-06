export type JournalCardStyle =
  | "sticker"
  | "polaroid"
  | "watercolor"
  | "postcard"
  | "foodie";

export type JournalCardCategory = "sight" | "meal" | "rest" | "indoor";

export interface JournalCardRecord {
  id: string;
  scopeKey: string;
  city: string;
  placeName: string;
  category: JournalCardCategory;
  note: string;
  style: JournalCardStyle;
  stamp: string;
  rating: number | null;
  /** "/demo-photos/..." 静态参考图 或 "<uuid>.webp" 本地上传图 */
  photo: string;
  dateLabel: string;
  /** 可选：知伴随行小批注（不填则不显示印章批注栏） */
  foxNote?: string;
  createdAt: string;
}

export const JOURNAL_STYLE_META: Array<{
  id: JournalCardStyle;
  label: string;
  desc: string;
  swatch: string;
}> = [
  {
    id: "sticker",
    label: "剪纸贴纸",
    desc: "白边虚线 · 活页纸",
    swatch: "bg-[#FFFFFF] border-dashed border-[#B7AFA0]",
  },
  {
    id: "polaroid",
    label: "胶片拍立得",
    desc: "白边相纸 · 纸胶带",
    swatch: "bg-[#FFFFFF] border-[#D8D0C2]",
  },
  {
    id: "watercolor",
    label: "水彩纸笺",
    desc: "淡青柔雾 · 虚线边",
    swatch: "bg-gradient-to-br from-[#E3F1EA] to-[#FDF2E9] border-[#C5DAD0]",
  },
  {
    id: "postcard",
    label: "复古明信片",
    desc: "邮戳方框 · 横线手记",
    swatch: "bg-[#FAF4E8] border-[#DFD2BA]",
  },
  {
    id: "foodie",
    label: "美食风味签",
    desc: "暖杏菜单 · 探店评分",
    swatch: "bg-gradient-to-br from-[#FCEEE5] to-[#FFFBF5] border-[#ECCBB8]",
  },
];

export const JOURNAL_STAMPS = [
  "美味打卡",
  "到此一游",
  "慢逛留白",
  "拼桌推荐",
  "晴日微风",
  "雨天小确幸",
] as const;

export function getJournalNotePrompts(category: JournalCardCategory): string[] {
  if (category === "meal") {
    return [
      "热气腾腾的第一口，走累的腿瞬间回血。",
      "和朋友拼桌分着尝，每样都不踩雷。",
      "烟火气很足，下次来还要再吃这一家。",
      "坐下喝口热茶歇歇脚，聊天比赶路更舒服。",
    ];
  }
  if (category === "rest" || category === "indoor") {
    return [
      "躲进树荫/茶铺歇了一小时，旅途就需要这点留白。",
      "听风喝茶慢慢聊，不赶场的下午最惬意。",
      "室内舒服又出片，正好给电量回满格。",
    ];
  }
  return [
    "刚好赶上柔和的光线，顺手定格这一刻。",
    "平路好走不费腿，一路说说笑笑就到了。",
    "吹吹风、拍张合照，这趟出门很值得。",
    "把这一站装进手账，下次再约新的城市。",
  ];
}

export function getFoxJournalNotes(
  category: JournalCardCategory,
  stamp: string
): string[] {
  if (stamp === "雨天小确幸") {
    return [
      "下雨反而慢下来了，这一站歇得刚刚好。",
      "听雨喝口热的，比冒雨赶路舒服多了。",
      "雨天留白记一笔，大家步调还挺合拍。",
    ];
  }
  if (stamp === "拼桌推荐") {
    return [
      "能一起拼桌分菜的朋友，出门通常都很合拍。",
      "每样都尝一口也不浪费，这顿点得刚刚好。",
      "记进你们的共同清单，下次还能再来吃。",
    ];
  }
  if (stamp === "慢逛留白") {
    return [
      "不赶特种兵的这半小时，刚好帮大家回回血。",
      "把节奏放慢一点，聊起来才更自在。",
      "留白也是行程的一部分，这一站走得很稳。",
    ];
  }
  if (category === "meal" || stamp === "美味打卡") {
    return [
      "走累了吃口热的，整支小队电量都回来了。",
      "这一顿没绕远路，吃得顺口最重要。",
      "味道替今天加分了，已帮你收进随行手账。",
    ];
  }
  if (category === "rest" || category === "indoor") {
    return [
      "坐下来缓口气再出发，大家都不会硬撑。",
      "这一站安静好聊，很适合中途充个电。",
      "松弛一点走，下午的精神会好很多。",
    ];
  }
  return [
    "这一段平路好走，大家一起逛完刚合适。",
    "把今天的风和合照留在这页，下次再约。",
    "有商有量走完这一站，已帮你盖好随行章。",
  ];
}

export function resolveJournalPhotoUrl(photo: string): string {
  if (photo.startsWith("/")) return photo;
  return `/api/journal-cards/photos?name=${encodeURIComponent(photo)}`;
}

/** 为常见演示地点匹配一张契合氛围的参考图（用户上传本地美食/风景照后立即替换） */
export function getDefaultSpotPhoto(
  city: string,
  placeName: string,
  category: JournalCardCategory
): string {
  const hay = `${city} ${placeName}`;
  // 广州专属地点与菜品（优先精确匹配，避免不同店/景点撞图）
  if (/惠食佳|啫啫煲/.test(hay)) return "/demo-photos/gz-huishijia.webp";
  if (/炳胜|叉烧|菠萝包/.test(hay)) return "/demo-photos/gz-bingsheng.webp";
  if (/双皮奶|杨枝甘露|糖水/.test(hay) || (/广州/.test(city) && /甜品|歇脚/.test(hay))) {
    return "/demo-photos/gz-dessert.webp";
  }
  if (/陶陶居|早茶|虾饺|点都德/.test(hay)) return "/demo-photos/gz-food.webp";
  if (/永庆坊|恩宁路|月亮桥/.test(hay)) return "/demo-photos/gz-yongqing.webp";
  if (/沙面/.test(hay)) return "/demo-photos/gz-shamian.webp";
  if (/陈家祠/.test(hay)) return "/demo-photos/gz-chenjiaci.webp";
  if (/北京路|大佛寺/.test(hay)) return "/demo-photos/gz-beijinglu.webp";
  if (/东山口/.test(hay)) return "/demo-photos/gz-dongshankou.webp";
  if (/广州塔|海心沙|珠江/.test(hay)) {
    return category === "meal"
      ? "/demo-photos/gz-huishijia.webp"
      : "/demo-photos/gz-canton.webp";
  }

  // 南京专属地点与菜品（与老门东 5 人小队保持一致）
  if (/大牌档|美龄粥|盐水鸭|金陵/.test(hay)) return "/demo-photos/nj-dapaidang-food.webp";
  if (/鸡鸣汤包|汤包/.test(hay)) return "/demo-photos/nj-jiming.webp";
  if (/李记|牛肉锅贴|锅贴/.test(hay)) return "/demo-photos/nj-liji.webp";
  if (/小潘记|鸭血|回味/.test(hay)) return "/demo-photos/nj-food.webp";
  if (/夫子庙|秦淮/.test(hay)) return "/demo-photos/nj-fuzimiao.webp";
  if (/老门东/.test(hay)) return "/demo-photos/nj-laomendong.webp";
  if (/玄武湖/.test(hay)) return "/demo-photos/nj-xuanwu-group.webp";
  if (/先锋书店|先锋/.test(hay)) return "/demo-photos/nj-xianfeng.webp";
  if (/南京博物院|南博/.test(hay)) return "/demo-photos/nj-njbwy.webp";
  if (/哈尔滨|中央大街|索菲亚/.test(hay)) {
    return "/demo-photos/hrb-snow.webp";
  }
  if (/成都|四川|茶社|宽窄|锦里/.test(hay)) {
    return "/demo-photos/sc-chengdu.webp";
  }
  if (/厦门|鼓浪屿|环岛/.test(hay)) {
    return "/demo-photos/xm-xiamen.webp";
  }
  if (/小河直街|茶座|茶馆|喝茶|咖啡|歇脚|室内|雨/.test(hay)) {
    return "/demo-photos/hz-xiaohe.webp";
  }
  if (/水上巴士|拱宸桥|运河|船/.test(hay)) {
    return "/demo-photos/hz-canal.webp";
  }
  if (category === "meal" || /面|餐厅|美食圈|商圈餐饮|知味观|奎元馆|新白鹿|外婆家|院子|午饭|晚饭|大牌档|锅贴|汤包|肉夹馍|凉皮/.test(hay)) {
    if (city.includes("广州") || city.includes("深圳")) {
      return "/demo-photos/gz-dimsum.webp";
    }
    if (city.includes("南京") || city.includes("西安") || city.includes("北京")) {
      return "/demo-photos/nj-food.webp";
    }
    return "/demo-photos/hz-meal.webp";
  }
  if (/西安|北京|洛阳|开封|太原|平遥|城墙|大雁塔|钟鼓楼|兵马俑|故宫|胡同|前门/.test(hay)) {
    return "/demo-photos/nj-laomendong.webp";
  }
  if (/上海|重庆|长沙|武汉|深圳|外滩|解放碑|五一广场|江畔|滨江/.test(hay)) {
    return "/demo-photos/gz-canton.webp";
  }
  if (/苏州|扬州|无锡|平江路|园林|博物院|博物馆|美术馆|展馆/.test(hay)) {
    return "/demo-photos/nj-xuanwu.webp";
  }
  if (/青岛|三亚|海口|大连|珠海|海滩|看海|海岛/.test(hay)) {
    return "/demo-photos/xm-xiamen.webp";
  }
  if (/南京/.test(city)) return "/demo-photos/nj-laomendong.webp";
  if (/广州/.test(city)) return "/demo-photos/gz-canton.webp";
  if (/杭州/.test(city)) return "/demo-photos/hz-baidi.webp";
  return "/demo-photos/sc-chengdu.webp";
}
