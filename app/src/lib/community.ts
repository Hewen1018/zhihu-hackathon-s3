export type CommunityPostType = "review" | "tip" | "moment";

export interface CommunityComment {
  id: string;
  authorName: string;
  content: string;
  createdAt: string;
  isMine?: boolean;
}

export interface CommunityPostPublic {
  id: string;
  type: CommunityPostType;
  city: string;
  placeName: string;
  rating: number | null;
  content: string;
  tags: string[];
  photos: string[];
  authorName: string;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  isMine: boolean;
  isExample: boolean;
  zhihuUrl?: string | null;
  comments: CommunityComment[];
}

export const ZHIHU_LAUNCH_PIN_URL =
  "https://www.zhihu.com/pin/2111543689503888188";

export const POST_TYPE_META: Record<
  CommunityPostType,
  { label: string; shortLabel: string; badgeClass: string; placeholder: string }
> = {
  review: {
    label: "景点 / 餐厅评分",
    shortLabel: "评分评价",
    badgeClass: "bg-[#E8F3EE] text-[#21594B] border-[#C7E0D5]",
    placeholder: "写写这个地方值不值得去、好不好走、排队和人均大概什么体验…",
  },
  tip: {
    label: "同行避坑建议",
    shortLabel: "避坑建议",
    badgeClass: "bg-[#FCEEE7] text-[#AC462B] border-[#F0CDBB]",
    placeholder: "例如：几点去人少、要不要提前预约、怎么避免和朋友走累吵架…",
  },
  moment: {
    label: "旅途随记 · 朋友圈",
    shortLabel: "旅途随记",
    badgeClass: "bg-[#F5EFE0] text-[#7A5B22] border-[#E4D6B5]",
    placeholder: "记下这趟出门的小感受、开心瞬间，或者一张想分享的照片…",
  },
};

export const COMMUNITY_PRESET_TAGS = [
  "平路好走",
  "适合歇脚",
  "人少出片",
  "预算友好",
  "排队提醒",
  "需提前预约",
  "适合拼桌",
  "雨天友好",
];

export const COMMUNITY_CITIES = [
  "全部",
  "杭州",
  "广州",
  "哈尔滨",
  "四川",
  "南京",
  "其他",
];

export function buildZhihuSearchUrl(query: string): string {
  return `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(query)}`;
}

export function resolveCommunityPhotoUrl(name: string): string {
  if (name.startsWith("/")) return name;
  return `/api/community/photos?name=${encodeURIComponent(name)}`;
}

export function formatPostForZhihu(post: {
  city: string;
  placeName: string;
  rating: number | null;
  type: CommunityPostType;
  content: string;
  tags: string[];
}): string {
  const stars =
    post.rating && post.rating >= 1
      ? `${"★".repeat(Math.round(post.rating))}${"☆".repeat(5 - Math.round(post.rating))}（${post.rating}/5）`
      : "";
  const header = `【${post.city} · ${post.placeName || POST_TYPE_META[post.type].shortLabel}】${stars ? ` ${stars}` : ""}`;
  const tagsLine =
    post.tags.length > 0
      ? `\n标签：${post.tags.map((t) => `#${t}`).join(" ")}`
      : "";
  return `${header}\n\n${post.content.trim()}${tagsLine}\n\n来自「知伴 · SyncTrip」朋友出游社区 #知乎黑客松 #和好朋友一起旅游`;
}

/** 预置示范内容（明确标注 isExample: true，配图为 AI 生成示例图，不冒充真实访谈结论或他人知乎原帖） */
export const SEED_COMMUNITY_POSTS: Array<{
  id: string;
  type: CommunityPostType;
  city: string;
  placeName: string;
  rating: number | null;
  content: string;
  tags: string[];
  photos: string[];
  authorName: string;
  createdAt: string;
  baseLikes: number;
  zhihuUrl?: string | null;
  comments: Array<{
    id: string;
    authorName: string;
    content: string;
    createdAt: string;
  }>;
}> = [
  {
    id: "seed-hz-baidi",
    type: "review",
    city: "杭州",
    placeName: "断桥 · 白堤晨光段",
    rating: 5,
    content:
      "3 人同行里有早起拍照和晚起补觉两种作息，试了上午分头走：早起组 8 点到白堤光线很柔和、人也少，顺手拍了张湖边合照；晚起组睡饱 11 点半直接龙翔桥碰头吃午饭，两边都没觉得被勉强。",
    tags: ["平路好走", "人少出片", "适合歇脚"],
    photos: ["/demo-photos/hz-baidi.webp"],
    authorName: "林屿（示例）",
    createdAt: "2026-12-05T16:30:00+08:00",
    baseLikes: 18,
    zhihuUrl: ZHIHU_LAUNCH_PIN_URL,
    comments: [
      {
        id: "seed-c1",
        authorName: "阿泽（示例）",
        content: "早起湖边风会凉一点，带件薄外套比较稳。",
        createdAt: "2026-12-05T17:10:00+08:00",
      },
    ],
  },
  {
    id: "seed-hz-bus",
    type: "tip",
    city: "杭州",
    placeName: "水上巴士 1 号线（武林门—拱宸桥）",
    rating: 4,
    content:
      "参考票价 3 元，坐船看运河两岸和拱宸桥完全不费腿，很适合第 2 天体力下降时安排。避坑提醒：周末下午热门班次容易满员顺延下一班，最好提前 15 分钟到码头看清方向。",
    tags: ["预算友好", "适合歇脚", "排队提醒"],
    photos: ["/demo-photos/hz-canal.webp"],
    authorName: "陈南（示例）",
    createdAt: "2026-12-05T14:50:00+08:00",
    baseLikes: 24,
    zhihuUrl: buildZhihuSearchUrl("杭州 水上巴士 1号线 拱宸桥 避坑"),
    comments: [],
  },
  {
    id: "seed-hz-xiaohe",
    type: "moment",
    city: "杭州",
    placeName: "小河直街历史街区",
    rating: 5,
    content:
      "下午走到有点飘雨，临时把后面的步行段取消，两个人钻进运河边茶铺坐了一小时听雨喝茶聊天。反而觉得这种不赶场的留白，是一趟旅行里最舒服的时刻。",
    tags: ["平路好走", "雨天友好", "适合歇脚"],
    photos: ["/demo-photos/hz-xiaohe.webp"],
    authorName: "周禾（示例）",
    createdAt: "2026-12-05T14:05:00+08:00",
    baseLikes: 15,
    zhihuUrl: buildZhihuSearchUrl("杭州 小河直街 下雨 喝茶 攻略"),
    comments: [],
  },
  {
    id: "seed-gz-canton",
    type: "moment",
    city: "广州",
    placeName: "海心沙 · 珠江畔广州塔",
    rating: 5,
    content:
      "傍晚 6 点左右走到海心沙江边刚好赶上蓝调时刻，对岸广州塔亮灯后拍全员合照很出片。步道全程平路，走累了在江边吹风聊天，完全不用挤登塔长队。",
    tags: ["平路好走", "人少出片", "预算友好"],
    photos: ["/demo-photos/gz-canton.webp"],
    authorName: "陆鸣（示例）",
    createdAt: "2026-12-05T13:10:00+08:00",
    baseLikes: 21,
    zhihuUrl: buildZhihuSearchUrl("广州 海心沙 广州塔 夜景 拍照 攻略"),
    comments: [
      {
        id: "seed-c2",
        authorName: "程安（示例）",
        content: "海心桥需要免费预约，想去桥上拍的话记得提前在小程序约一下。",
        createdAt: "2026-12-05T13:45:00+08:00",
      },
    ],
  },
  {
    id: "seed-hrb-central",
    type: "tip",
    city: "哈尔滨",
    placeName: "中央大街 · 索菲亚教堂周边",
    rating: 5,
    content:
      "冬天和朋友一起逛中央大街，傍晚飘雪亮灯最有氛围。避坑建议：手机低温掉电很快，队里尽量带足暖宝宝和充电宝；每隔 40 分钟插一个室内热饮或俄餐歇脚点，怕冷的队友就不会难受。",
    tags: ["适合歇脚", "人少出片"],
    photos: ["/demo-photos/hrb-snow.webp"],
    authorName: "宋北（示例）",
    createdAt: "2026-12-05T11:20:00+08:00",
    baseLikes: 27,
    zhihuUrl: buildZhihuSearchUrl("哈尔滨 中央大街 索菲亚教堂 冬天 避坑"),
    comments: [],
  },
  {
    id: "seed-sc-chengdu",
    type: "moment",
    city: "四川",
    placeName: "成都人民公园 · 露天竹林茶社",
    rating: 5,
    content:
      "逛完宽窄巷子腿有点酸，4 个人直接拐进公园竹林下要了四杯盖碗茶和瓜子，坐着晒太阳聊了一整个下午。人均二三十块，谁也不用迁就谁的步数，特别适合放进川渝行程第 2 天当缓冲。",
    tags: ["平路好走", "适合歇脚", "预算友好"],
    photos: ["/demo-photos/sc-chengdu.webp"],
    authorName: "唐语（示例）",
    createdAt: "2026-12-05T10:15:00+08:00",
    baseLikes: 22,
    zhihuUrl: buildZhihuSearchUrl("成都 人民公园 喝茶 攻略"),
    comments: [
      {
        id: "seed-c3",
        authorName: "江川（示例）",
        content: "周末下午湖边竹椅比较抢手，一点半前到更好找连座。",
        createdAt: "2026-12-05T10:50:00+08:00",
      },
    ],
  },
  {
    id: "seed-gz-dimsum",
    type: "review",
    city: "广州",
    placeName: "西关老字号早茶（第十甫路一带）",
    rating: 5,
    content:
      "3–4 个人去广州最值得的就是拼桌喝早茶，虾饺、烧卖、红米肠、艇仔粥都能点一轮分着尝，人均不高还照顾到了不吃辣的朋友。周末 9 点半后开始等位，早起派可以先去取号。",
    tags: ["适合拼桌", "排队提醒", "预算友好"],
    photos: ["/demo-photos/gz-dimsum.webp"],
    authorName: "许夏（示例）",
    createdAt: "2026-12-04T19:00:00+08:00",
    baseLikes: 16,
    zhihuUrl: buildZhihuSearchUrl("广州 西关 早茶 推荐 排队"),
    comments: [],
  },
  {
    id: "seed-hz-zhiweiguan",
    type: "tip",
    city: "杭州",
    placeName: "湖滨沿线正餐 / 老字号面馆",
    rating: 4,
    content:
      "12 点到 1 点是排队最高峰，如果队里有人饿得快，建议 11:30 前先落座；有饮食忌口或过敏的话，点单前记得直接和店员确认汤底（如猪油、海鲜干货）。",
    tags: ["排队提醒", "适合拼桌"],
    photos: ["/demo-photos/hz-meal.webp"],
    authorName: "沈舟（示例）",
    createdAt: "2026-12-04T12:15:00+08:00",
    baseLikes: 19,
    zhihuUrl: buildZhihuSearchUrl("杭州 湖滨 餐厅 老字号 排队 避坑"),
    comments: [],
  },
  {
    id: "seed-nj-laomendong",
    type: "review",
    city: "南京",
    placeName: "老门东历史文化街区",
    rating: 5,
    content:
      "青砖老巷全是平路，小吃份量小很适合一群朋友买几样分着尝。建议傍晚亮灯前 1 小时到，既能和明城墙、银杏一起拍大合照，又能顺路连着看夜景。",
    tags: ["平路好走", "适合拼桌", "人少出片"],
    photos: ["/demo-photos/nj-laomendong.webp"],
    authorName: "顾青（示例）",
    createdAt: "2026-12-03T19:40:00+08:00",
    baseLikes: 14,
    zhihuUrl: buildZhihuSearchUrl("南京 老门东 夜景 美食 攻略"),
    comments: [],
  },
];
