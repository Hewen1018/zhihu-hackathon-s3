"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  PenLine,
  Plus,
  RefreshCw,
  Share2,
  Star,
  Trash2,
  Users,
  Utensils,
  X,
} from "lucide-react";
import {
  JOURNAL_STAMPS,
  getDefaultSpotPhoto,
  getFoxJournalNotes,
  resolveJournalPhotoUrl,
  type JournalCardCategory,
  type JournalCardRecord,
} from "@/lib/journalCard";
import type { DemoCityId } from "@/lib/historyDemo";

export interface StickerEntry {
  id: string;
  source: "user" | "demo";
  city: string;
  dayKey: string;
  dayShort: string;
  dayTitle: string;
  dateLabel: string;
  placeName: string;
  subtitle: string;
  category: JournalCardCategory;
  kindLabel: string;
  photoUrl: string;
  rawPhoto: string;
  note: string;
  stamp: string;
  rating: number | null;
  foxNote?: string;
  demoCityId?: DemoCityId;
  spotId?: string;
  isPortrait?: boolean;
}

const DEMO_STICKERS: StickerEntry[] = [
  // ===== 南京 · 第 1 天 (2026-11-15 · 5 人秋装固定小队) =====
  {
    id: "demo-stk-nj-1",
    source: "demo",
    city: "南京",
    dayKey: "南京:1",
    dayShort: "15",
    dayTitle: "第 1 天 · 秦淮老城南",
    dateLabel: "2026-11-15",
    placeName: "小潘记 · 鸭血粉丝汤",
    subtitle: "美食 · ★ 4.0",
    category: "meal",
    kindLabel: "地道美食",
    photoUrl: "/demo-photos/nj-food.webp",
    rawPhoto: "/demo-photos/nj-food.webp",
    note: "刚落地先喝碗热乎鸭血粉丝配锅贴，出餐快把步调先拉齐。",
    stamp: "美味打卡",
    rating: 4,
    foxNote: "走累前先吃口热的，整支小队电量都拉满了。",
    demoCityId: "nanjing",
    spotId: "nj-xiaopanji",
  },
  {
    id: "demo-stk-nj-2",
    source: "demo",
    city: "南京",
    dayKey: "南京:1",
    dayShort: "15",
    dayTitle: "第 1 天 · 秦淮老城南",
    dateLabel: "2026-11-15",
    placeName: "老门东 · 5 人合照",
    subtitle: "全员合照 · 秦淮区",
    category: "sight",
    kindLabel: "全员合照",
    photoUrl: "/demo-photos/nj-laomendong.webp",
    rawPhoto: "/demo-photos/nj-laomendong.webp",
    note: "5 个人在青砖老巷和银杏树下等亮灯，平路好走不费腿。",
    stamp: "到此一游",
    rating: 5,
    foxNote: "这一段平路好走，大家边拍边逛刚合适。",
    demoCityId: "nanjing",
    spotId: "nj-laomendong",
    isPortrait: true,
  },
  {
    id: "demo-stk-nj-2b",
    source: "demo",
    city: "南京",
    dayKey: "南京:1",
    dayShort: "15",
    dayTitle: "第 1 天 · 秦淮老城南",
    dateLabel: "2026-11-15",
    placeName: "老门东 · 个人抓拍",
    subtitle: "个人照 · 秦淮区",
    category: "sight",
    kindLabel: "个人抓拍",
    photoUrl: "/demo-photos/nj-laomendong-solo.webp",
    rawPhoto: "/demo-photos/nj-laomendong-solo.webp",
    note: "朋友在后面喊我回头抓拍的一张，落日灯光刚打在青砖墙上。",
    stamp: "晴日微风",
    rating: 5,
    foxNote: "同一个老门东，既有全员合照也有专属单人留念。",
    demoCityId: "nanjing",
    spotId: "nj-laomendong",
    isPortrait: true,
  },
  {
    id: "demo-stk-nj-3f",
    source: "demo",
    city: "南京",
    dayKey: "南京:1",
    dayShort: "15",
    dayTitle: "第 1 天 · 秦淮老城南",
    dateLabel: "2026-11-15",
    placeName: "夫子庙 · 秦淮河夜色",
    subtitle: "全员合照 · 秦淮区",
    category: "sight",
    kindLabel: "全员合照",
    photoUrl: "/demo-photos/nj-fuzimiao.webp",
    rawPhoto: "/demo-photos/nj-fuzimiao.webp",
    note: "傍晚沿着秦淮河石栏慢走吹风，背后画舫刚好亮灯划过。",
    stamp: "到此一游",
    rating: 4,
    foxNote: "蓝调时刻最出片，吹着晚风也不急着赶路。",
    demoCityId: "nanjing",
    spotId: "nj-fuzimiao",
    isPortrait: true,
  },
  {
    id: "demo-stk-nj-3",
    source: "demo",
    city: "南京",
    dayKey: "南京:1",
    dayShort: "15",
    dayTitle: "第 1 天 · 秦淮老城南",
    dateLabel: "2026-11-15",
    placeName: "大牌档 · 5 人拼桌",
    subtitle: "拼桌合照 · ★ 5.0",
    category: "meal",
    kindLabel: "拼桌合照",
    photoUrl: "/demo-photos/nj-dapaidang-group.webp",
    rawPhoto: "/demo-photos/nj-dapaidang-group.webp",
    note: "5 个人围一桌举杯喝热茶，一人点两样把想吃的都照顾到了。",
    stamp: "拼桌推荐",
    rating: 5,
    foxNote: "能一起拼桌分菜的朋友，出门通常都很合拍。",
    demoCityId: "nanjing",
    spotId: "nj-dapaidang",
    isPortrait: true,
  },
  {
    id: "demo-stk-nj-3b",
    source: "demo",
    city: "南京",
    dayKey: "南京:1",
    dayShort: "15",
    dayTitle: "第 1 天 · 秦淮老城南",
    dateLabel: "2026-11-15",
    placeName: "大牌档 · 金陵菜实拍",
    subtitle: "美食 · ★ 5.0",
    category: "meal",
    kindLabel: "地道美食",
    photoUrl: "/demo-photos/nj-dapaidang-food.webp",
    rawPhoto: "/demo-photos/nj-dapaidang-food.webp",
    note: "砂锅美龄粥、盐水鸭、烤鸭包配桂花糖芋苗，一桌都没踩雷。",
    stamp: "美味打卡",
    rating: 5,
    foxNote: "暖灯下先拍一张满桌菜，再动筷子最有仪式感。",
    demoCityId: "nanjing",
    spotId: "nj-dapaidang",
  },

  // ===== 南京 · 第 2 天 (2026-11-16 · 同一拨 5 人小队) =====
  {
    id: "demo-stk-nj-4",
    source: "demo",
    city: "南京",
    dayKey: "南京:2",
    dayShort: "16",
    dayTitle: "第 2 天 · 玄武湖慢逛",
    dateLabel: "2026-11-16",
    placeName: "玄武湖 · 5 人环湖合影",
    subtitle: "全员合照 · 玄武区",
    category: "sight",
    kindLabel: "全员合照",
    photoUrl: "/demo-photos/nj-xuanwu-group.webp",
    rawPhoto: "/demo-photos/nj-xuanwu-group.webp",
    note: "睡到自然醒才出门，拿上热咖啡沿湖边平路晒太阳聊天。",
    stamp: "慢逛留白",
    rating: 5,
    foxNote: "不赶特种兵的这一上午，刚好帮大家回回血。",
    demoCityId: "nanjing",
    spotId: "nj-xuanwuhu",
    isPortrait: true,
  },
  {
    id: "demo-stk-nj-4b",
    source: "demo",
    city: "南京",
    dayKey: "南京:2",
    dayShort: "16",
    dayTitle: "第 2 天 · 玄武湖慢逛",
    dateLabel: "2026-11-16",
    placeName: "玄武湖 · 长椅好友互拍",
    subtitle: "好友随拍 · 玄武区",
    category: "rest",
    kindLabel: "好友互拍",
    photoUrl: "/demo-photos/nj-xuanwu-bench.webp",
    rawPhoto: "/demo-photos/nj-xuanwu-bench.webp",
    note: "两位朋友在柳树下长椅聊了一小时，顺手帮她们抓拍的瞬间。",
    stamp: "慢逛留白",
    rating: 5,
    foxNote: "把歇脚发呆的时间也记下来，才像真正的假期。",
    demoCityId: "nanjing",
    spotId: "nj-xuanwuhu",
    isPortrait: true,
  },
  {
    id: "demo-stk-nj-5",
    source: "demo",
    city: "南京",
    dayKey: "南京:2",
    dayShort: "16",
    dayTitle: "第 2 天 · 玄武湖慢逛",
    dateLabel: "2026-11-16",
    placeName: "鸡鸣汤包 · 顺路午饭",
    subtitle: "美食 · ★ 5.0",
    category: "meal",
    kindLabel: "地道美食",
    photoUrl: "/demo-photos/nj-jiming.webp",
    rawPhoto: "/demo-photos/nj-jiming.webp",
    note: "逛完湖边顺路吃两笼现蒸菊花汤包，蘸姜丝醋返程前很满足。",
    stamp: "美味打卡",
    rating: 5,
    foxNote: "这一顿没绕远路，吃得顺口最重要。",
    demoCityId: "nanjing",
    spotId: "nj-jiming",
  },

  // ===== 广州 · 第 1 天 (2026-10-19 · 另一拨 6 人同行小队) =====
  {
    id: "demo-stk-gz-2",
    source: "demo",
    city: "广州",
    dayKey: "广州:1",
    dayShort: "19",
    dayTitle: "第 1 天 · 西关早茶骑楼",
    dateLabel: "2026-10-19",
    placeName: "陶陶居 · 6 人早茶拼桌",
    subtitle: "拼桌合照 · 荔湾区",
    category: "meal",
    kindLabel: "拼桌合照",
    photoUrl: "/demo-photos/gz-taotaoju-group.webp",
    rawPhoto: "/demo-photos/gz-taotaoju-group.webp",
    note: "6 个人围坐在满洲窗下喝早茶，虾饺、红米肠和凤爪刚好点齐。",
    stamp: "拼桌推荐",
    rating: 5,
    foxNote: "人多拼桌最适合广式早茶，每样尝一口也不浪费。",
    demoCityId: "guangzhou",
    spotId: "gz-taotaoju",
    isPortrait: true,
  },
  {
    id: "demo-stk-gz-1",
    source: "demo",
    city: "广州",
    dayKey: "广州:1",
    dayShort: "19",
    dayTitle: "第 1 天 · 西关早茶骑楼",
    dateLabel: "2026-10-19",
    placeName: "陶陶居 · 虾饺皇与蛋挞",
    subtitle: "美食 · ★ 5.0",
    category: "meal",
    kindLabel: "早茶实拍",
    photoUrl: "/demo-photos/gz-food.webp",
    rawPhoto: "/demo-photos/gz-food.webp",
    note: "一壶茉莉花茶配透亮虾饺皇和酥皮蛋挞，慢悠悠喝到十一点。",
    stamp: "美味打卡",
    rating: 5,
    foxNote: "把节奏放慢一点，边喝早茶边聊才更自在。",
    demoCityId: "guangzhou",
    spotId: "gz-taotaoju",
  },
  {
    id: "demo-stk-gz-yq1",
    source: "demo",
    city: "广州",
    dayKey: "广州:1",
    dayShort: "19",
    dayTitle: "第 1 天 · 西关早茶骑楼",
    dateLabel: "2026-10-19",
    placeName: "永庆坊 · 6 人月亮桥",
    subtitle: "全员合照 · 荔湾区",
    category: "sight",
    kindLabel: "全员合照",
    photoUrl: "/demo-photos/gz-yongqing.webp",
    rawPhoto: "/demo-photos/gz-yongqing.webp",
    note: "西关骑楼遮荫又好走，在荔枝湾涌月亮桥前拍下全员合影。",
    stamp: "到此一游",
    rating: 4,
    foxNote: "平路老街配河涌微风，全队走下来都很轻松。",
    demoCityId: "guangzhou",
    spotId: "gz-yongqing",
    isPortrait: true,
  },
  {
    id: "demo-stk-gz-yq2",
    source: "demo",
    city: "广州",
    dayKey: "广州:1",
    dayShort: "19",
    dayTitle: "第 1 天 · 西关早茶骑楼",
    dateLabel: "2026-10-19",
    placeName: "永庆坊 · 满洲窗个人照",
    subtitle: "个人照 · 荔湾区",
    category: "sight",
    kindLabel: "个人抓拍",
    photoUrl: "/demo-photos/gz-yongqing-solo.webp",
    rawPhoto: "/demo-photos/gz-yongqing-solo.webp",
    note: "彩色满洲窗的光斑正好落到青石板上，朋友帮忙拍了单人照。",
    stamp: "晴日微风",
    rating: 5,
    foxNote: "上午的光线打在满洲窗上特别温柔。",
    demoCityId: "guangzhou",
    spotId: "gz-yongqing",
    isPortrait: true,
  },
  {
    id: "demo-stk-gz-sm",
    source: "demo",
    city: "广州",
    dayKey: "广州:1",
    dayShort: "19",
    dayTitle: "第 1 天 · 西关早茶骑楼",
    dateLabel: "2026-10-19",
    placeName: "沙面岛 · 榕树大道随拍",
    subtitle: "好友随拍 · 荔湾区",
    category: "sight",
    kindLabel: "好友随拍",
    photoUrl: "/demo-photos/gz-shamian.webp",
    rawPhoto: "/demo-photos/gz-shamian.webp",
    note: "午后买杯冰饮在大榕树荫下慢逛聊天，帮前面 4 位朋友抓拍。",
    stamp: "慢逛留白",
    rating: 5,
    foxNote: "树荫步道凉快平整，走一下午也不累腿。",
    demoCityId: "guangzhou",
    spotId: "gz-shamian",
    isPortrait: true,
  },
  {
    id: "demo-stk-gz-hsj",
    source: "demo",
    city: "广州",
    dayKey: "广州:1",
    dayShort: "19",
    dayTitle: "第 1 天 · 西关早茶骑楼",
    dateLabel: "2026-10-19",
    placeName: "惠食佳 · 滚烫啫啫煲",
    subtitle: "美食 · ★ 4.0",
    category: "meal",
    kindLabel: "地道美食",
    photoUrl: "/demo-photos/gz-huishijia.webp",
    rawPhoto: "/demo-photos/gz-huishijia.webp",
    note: "珠江南岸错峰取号没怎么排队，瓦煲开盖香气扑鼻配白灼菜心。",
    stamp: "美味打卡",
    rating: 4,
    foxNote: "错峰吃老字号，省下排队时间全队心情更好。",
    demoCityId: "guangzhou",
    spotId: "gz-huishijia",
  },

  // ===== 广州 · 第 2 天 (2026-10-20 · 同一拨 6 人同行小队) =====
  {
    id: "demo-stk-gz-3",
    source: "demo",
    city: "广州",
    dayKey: "广州:2",
    dayShort: "20",
    dayTitle: "第 2 天 · 珠江夜景收官",
    dateLabel: "2026-10-20",
    placeName: "广州塔 · 6 人蓝调合照",
    subtitle: "全员合照 · 海珠区",
    category: "sight",
    kindLabel: "全员合照",
    photoUrl: "/demo-photos/gz-canton.webp",
    rawPhoto: "/demo-photos/gz-canton.webp",
    note: "赶上蓝调时刻亮灯，吹着珠江晚风拍下 6 人收官大合照。",
    stamp: "晴日微风",
    rating: 5,
    foxNote: "把这晚的江风和合照留在手账里，下次再约。",
    demoCityId: "guangzhou",
    spotId: "gz-cantontower",
    isPortrait: true,
  },
  {
    id: "demo-stk-gz-3b",
    source: "demo",
    city: "广州",
    dayKey: "广州:2",
    dayShort: "20",
    dayTitle: "第 2 天 · 珠江夜景收官",
    dateLabel: "2026-10-20",
    placeName: "广州塔 · 柠檬茶双人拍",
    subtitle: "好友双拍 · 海珠区",
    category: "sight",
    kindLabel: "好友双拍",
    photoUrl: "/demo-photos/gz-canton-pair.webp",
    rawPhoto: "/demo-photos/gz-canton-pair.webp",
    note: "大合照拍完后拿上手打柠檬茶，在江边栏杆补拍一张双人留念。",
    stamp: "到此一游",
    rating: 5,
    foxNote: "同一片蓝调江景，全员和双人视角都留齐了。",
    demoCityId: "guangzhou",
    spotId: "gz-cantontower",
    isPortrait: true,
  },
  {
    id: "demo-stk-gz-4",
    source: "demo",
    city: "广州",
    dayKey: "广州:2",
    dayShort: "20",
    dayTitle: "第 2 天 · 珠江夜景收官",
    dateLabel: "2026-10-20",
    placeName: "珠江畔 · 广式糖水歇脚",
    subtitle: "糖水 · ★ 4.0",
    category: "rest",
    kindLabel: "歇脚留白",
    photoUrl: "/demo-photos/gz-dessert.webp",
    rawPhoto: "/demo-photos/gz-dessert.webp",
    note: "走完江边拐进老店点了红豆双皮奶和杨枝甘露，聊完这两天最爱的一站。",
    stamp: "慢逛留白",
    rating: 4,
    foxNote: "用一碗甜滋滋的糖水收官，返程地铁都在约下次。",
    demoCityId: "guangzhou",
    spotId: "gz-huishijia",
  },
];

const STICKER_LAYOUT_PRESETS = [
  {
    tilt: "-rotate-[2.1deg]",
    outerShape: "rounded-[28px_22px_30px_20px]",
    innerShape: "rounded-[22px_16px_24px_14px]",
    tape: "right-3 -bottom-1.5 -rotate-6 bg-[#EED4BA]/85",
  },
  {
    tilt: "rotate-[1.8deg]",
    outerShape: "rounded-[24px]",
    innerShape: "rounded-[18px]",
    tape: "left-4 -top-1.5 -rotate-3 bg-[#C3DFD0]/82",
  },
  {
    tilt: "rotate-[1.4deg]",
    outerShape: "rounded-[34px_34px_20px_20px]",
    innerShape: "rounded-[28px_28px_14px_14px]",
    tape: "right-4 -top-1.5 rotate-6 bg-[#EBD9AA]/82",
  },
  {
    tilt: "-rotate-[1.7deg]",
    outerShape: "rounded-[18px]",
    innerShape: "rounded-[12px]",
    tape: "left-3 -bottom-1.5 rotate-3 bg-[#C4D9EE]/82",
  },
] as const;

const REFLECTION_STORAGE_KEY = "synctrip_journal_reflections_v1";

interface DayReflectionPreset {
  moodTag: string;
  text: string;
  foxMemo: string;
}

const DEFAULT_DAY_REFLECTIONS: Record<string, DayReflectionPreset> = {
  "南京:1": {
    moodTag: "慢逛 · 不累腿",
    text: "刚落地大家节奏还有点不一样，先用一碗热乎乎的鸭血粉丝汤把步调拉齐。傍晚去老门东全是平路，不用赶打卡点，边走边聊反而拍到了最自然的大合照；晚上拼桌点一桌金陵菜，每人想吃的都照顾到了。",
    foxMemo: "今天吃得热乎、路也平缓，大家都没喊累。",
  },
  "南京:2": {
    moodTag: "松弛 · 留白日",
    text: "睡到自然醒才慢悠悠去玄武湖，在湖边长椅晒太阳聊了一小时，谁都没觉得是在浪费时间。返程前顺路吃碗汤包垫肚子，这趟两日游结束得很舒服，也没把人逛散架。",
    foxMemo: "留出一点放空的空白，往往是回来后最记得的半天。",
  },
  "广州:1": {
    moodTag: "早茶 · 拼桌开心",
    text: "一顿早茶从九点喝到十一点，六人围桌把虾饺、红米肠、烧卖和蛋挞都尝了一遍也不浪费。下午躲进西关骑楼和沙面榕树荫里慢慢逛，完全没有赶特种兵的焦虑。",
    foxMemo: "能一起拼桌分着吃的朋友，出门通常都很合拍。",
  },
  "广州:2": {
    moodTag: "江风 · 完美收官",
    text: "傍晚在海心沙吹着风等广州塔亮灯，拍完六人收官大合照和柠檬茶双人照，又拐进老店吃碗红豆双皮奶复盘这两天。各自想去的点都兼顾到了，返程地铁上大家已经在约下一趟。",
    foxMemo: "有商有量走完这一趟，已替你们把这两页收进手账本。",
  },
  "南京:ALL": {
    moodTag: "两日小结",
    text: "5 人同行两天没排满特种兵行程，吃到了鸭血粉丝、金陵菜和现蒸汤包，也在老门东、秦淮河和玄武湖留下了全员合照与抓拍。最重要的是大家都能按舒服的步调走，没有谁硬撑。",
    foxMemo: "南京 2 天 9 枚贴纸已收齐，同一拨 5 人的秋日回忆都在这里。",
  },
  "广州:ALL": {
    moodTag: "两日小结",
    text: "这趟广州 6 人小队一半时间在喝早茶、吃啫啫煲和糖水，一半时间在骑楼、沙面和珠江边吹风。人多拼桌反而更省心，想吃早茶的、想拍夜景的都满足了。",
    foxMemo: "广州 2 天 9 枚贴纸已收齐，岭南慢节奏很适合结伴。",
  },
  "ALL:ALL": {
    moodTag: "旅途总记",
    text: "翻回去看最先想起来的，往往不是打了多少个热门地标，而是哪一顿一起分着吃完的热汤面、哪一条吹着风聊完的平路老街。",
    foxMemo: "每次出门都少一点迁就、多一点自在，下一站我继续陪你们排。",
  },
};

function wrapSimpleText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const ch of text) {
    if (ch === "\n") {
      lines.push(line);
      line = "";
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, -1)}…`;
    return kept;
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function exportLooseLeafPagePng(opts: {
  heading: string;
  dateLine: string;
  countText: string;
  reflection?: string;
  foxMemo?: string;
  entries: StickerEntry[];
}) {
  const showEntries = opts.entries.slice(0, 6);
  const rows = Math.max(1, Math.ceil(showEntries.length / 2));
  const hasReflection = Boolean(opts.reflection?.trim());
  const reflOffset = hasReflection ? 210 : 0;
  const W = 1080;
  const H = Math.max(1380, 380 + reflOffset + rows * 445 + 130);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // 活页纸底色
  ctx.fillStyle = "#FCFBF7";
  ctx.fillRect(0, 0, W, H);

  // 淡横线
  ctx.strokeStyle = "#EFEAE0";
  ctx.lineWidth = 2;
  for (let y = 110; y < H - 56; y += 52) {
    ctx.beginPath();
    ctx.moveTo(96, y);
    ctx.lineTo(W - 44, y);
    ctx.stroke();
  }

  // 左侧装订圆孔
  for (let hy = 152; hy < H - 90; hy += 122) {
    ctx.beginPath();
    ctx.arc(48, hy, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#F0EBE1";
    ctx.fill();
    ctx.strokeStyle = "#DFD8C8";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 页眉
  ctx.textAlign = "left";
  ctx.fillStyle = "#8C8174";
  ctx.font = '500 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(opts.dateLine, 120, 128);

  ctx.fillStyle = "#3E2F23";
  ctx.font = '700 58px "Songti SC", "STSong", "Noto Serif SC", serif';
  ctx.fillText(opts.heading, 120, 206);

  ctx.fillStyle = "#246A59";
  ctx.font = '600 28px "PingFang SC", sans-serif';
  ctx.fillText(opts.countText, 120, 258);

  // 可选：今日同行感想便签
  if (hasReflection && opts.reflection) {
    ctx.save();
    ctx.fillStyle = "rgba(251, 246, 234, 0.94)";
    ctx.strokeStyle = "#E5DAC5";
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 120, 290, W - 184, 176, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#8C6937";
    ctx.font = '600 22px "PingFang SC", sans-serif';
    ctx.fillText("今日同行感想", 152, 326);

    ctx.fillStyle = "#3F342A";
    ctx.font = '400 25px "Songti SC", "STSong", "PingFang SC", serif';
    const rLines = wrapSimpleText(ctx, opts.reflection.trim(), W - 250, 2);
    rLines.forEach((ln, idx) => {
      ctx.fillText(ln, 152, 368 + idx * 38);
    });

    if (opts.foxMemo?.trim()) {
      ctx.fillStyle = "#2A6051";
      ctx.font = '500 21px "PingFang SC", sans-serif';
      ctx.fillText(`知伴小记：${opts.foxMemo.trim().slice(0, 36)}`, 152, 446);
    }
    ctx.restore();
  }

  // 贴纸网格（2 列）
  const colW = 410;
  const imgW = 340;
  const imgH = 255;
  const startX = 128;
  const startY = 320 + reflOffset;
  const gapX = 56;
  const rowH = 440;
  const tilts = [-0.032, 0.028, 0.024, -0.028, -0.02, 0.026];
  const tapeColors = [
    "rgba(238,212,186,0.86)",
    "rgba(195,223,208,0.84)",
    "rgba(235,217,170,0.84)",
    "rgba(196,217,238,0.84)",
  ];

  for (let i = 0; i < showEntries.length; i++) {
    const item = showEntries[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = startX + col * (colW + gapX) + colW / 2;
    const cy = startY + row * rowH + imgH / 2 + 12;

    const img = new Image();
    img.crossOrigin = "anonymous";
    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("img"));
        img.src = item.photoUrl;
      });
    } catch {
      continue;
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilts[i % tilts.length]);

    // 白边剪纸框 + 阴影
    ctx.save();
    ctx.shadowColor = "rgba(44, 38, 28, 0.14)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, -imgW / 2 - 14, -imgH / 2 - 14, imgW + 28, imgH + 28, 30);
    ctx.fill();
    ctx.restore();

    // 虚线剪裁边
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = "#C7BEB0";
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -imgW / 2 - 20, -imgH / 2 - 20, imgW + 40, imgH + 40, 34);
    ctx.stroke();
    ctx.restore();

    // 照片
    ctx.save();
    drawRoundedRect(ctx, -imgW / 2, -imgH / 2, imgW, imgH, 22);
    ctx.clip();
    const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
    const br = imgW / imgH;
    let sx = 0,
      sy = 0,
      sw = img.naturalWidth,
      sh = img.naturalHeight;
    if (ir > br) {
      sw = img.naturalHeight * br;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / br;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, -imgW / 2, -imgH / 2, imgW, imgH);
    ctx.restore();

    // 小纸胶带
    ctx.save();
    ctx.translate(i % 2 === 0 ? imgW / 2 - 38 : -imgW / 2 + 44, i % 2 === 0 ? imgH / 2 + 8 : -imgH / 2 - 8);
    ctx.rotate(i % 2 === 0 ? -0.14 : -0.06);
    ctx.fillStyle = tapeColors[i % tapeColors.length];
    drawRoundedRect(ctx, -40, -11, 80, 22, 6);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // 贴纸下方居中标题与副标
    ctx.textAlign = "center";
    ctx.fillStyle = "#3D3127";
    ctx.font = '700 28px "Songti SC", "STSong", "PingFang SC", serif';
    ctx.fillText(item.placeName.slice(0, 12), cx, cy + imgH / 2 + 64);

    ctx.fillStyle = "#8C8174";
    ctx.font = '400 22px "PingFang SC", sans-serif';
    ctx.fillText(item.subtitle.slice(0, 18), cx, cy + imgH / 2 + 96);

    if (item.note?.trim()) {
      ctx.fillStyle = "#5F5448";
      ctx.font = '400 20px "Songti SC", "STSong", "PingFang SC", serif';
      const nLine = wrapSimpleText(ctx, `“${item.note.trim()}”`, colW - 12, 1)[0];
      if (nLine) ctx.fillText(nLine, cx, cy + imgH / 2 + 129);
    }
  }

  // 页脚
  ctx.textAlign = "left";
  ctx.fillStyle = "#8B8175";
  ctx.font = '500 22px "PingFang SC", sans-serif';
  ctx.fillText("记录已经走过的风景与味道", 120, H - 56);
  ctx.textAlign = "right";
  ctx.fillText("知伴 · SyncTrip 随行活页手账", W - 56, H - 56);

  const link = document.createElement("a");
  link.download = `知伴活页手账-${opts.heading.replace(/\s+/g, "")}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function recordToSticker(r: JournalCardRecord): StickerEntry {
  const dayMatch = /:(\d+):/.exec(r.scopeKey) || /day(\d+)/i.exec(r.scopeKey);
  const dayNum = dayMatch ? dayMatch[1] : "1";
  const shortDay = r.dateLabel.length >= 10 ? r.dateLabel.slice(8, 10) : `D${dayNum}`;
  const kindLabel =
    r.category === "meal"
      ? "美食"
      : r.category === "rest"
        ? "合照 / 歇脚"
        : "风景";
  const subParts = [r.stamp || kindLabel];
  if (r.rating) subParts.push(`★ ${r.rating}.0`);
  return {
    id: r.id,
    source: "user",
    city: r.city,
    dayKey: `${r.city}:${dayNum}`,
    dayShort: shortDay,
    dayTitle: `第 ${dayNum} 天 · ${r.city}随手记`,
    dateLabel: r.dateLabel,
    placeName: r.placeName,
    subtitle: subParts.join(" · "),
    category: r.category,
    kindLabel,
    photoUrl: resolveJournalPhotoUrl(r.photo),
    rawPhoto: r.photo,
    note: r.note,
    stamp: r.stamp,
    rating: r.rating,
    foxNote: r.foxNote,
  };
}

export function TravelStickerJournal({
  showDemo,
  onOpenCitySpot,
  onUserCountChange,
}: {
  showDemo: boolean;
  onOpenCitySpot: (cityId: DemoCityId, spotId?: string) => void;
  onUserCountChange?: (count: number) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [userCards, setUserCards] = useState<JournalCardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCity, setSelectedCity] = useState<string>("南京");
  const [selectedDayKey, setSelectedDayKey] = useState<string>("南京:1");
  const [viewing, setViewing] = useState<StickerEntry | null>(null);
  const [exportingPage, setExportingPage] = useState(false);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [zhihuDraftCopied, setZhihuDraftCopied] = useState(false);
  const [customReflections, setCustomReflections] = useState<
    Record<string, string>
  >({});
  const [editingReflection, setEditingReflection] = useState(false);
  const [reflectionDraft, setReflectionDraft] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(REFLECTION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          setCustomReflections(parsed as Record<string, string>);
        }
      }
    } catch {
      // ignore storage read error
    }
  }, []);

  // 快速贴纸弹窗状态
  const [composerOpen, setComposerOpen] = useState(false);
  const [formCity, setFormCity] = useState("南京");
  const [formDay, setFormDay] = useState("1");
  const [formKind, setFormKind] = useState<"meal" | "sight" | "people">("meal");
  const [formPlace, setFormPlace] = useState("");
  const [formNote, setFormNote] = useState("");
  const [formStamp, setFormStamp] = useState<string>("美味打卡");
  const [formRating, setFormRating] = useState<number | null>(5);
  const [formPhoto, setFormPhoto] = useState<string>("/demo-photos/nj-food.webp");
  const [formIncludeFox, setFormIncludeFox] = useState(true);
  const [formFoxIdx, setFormFoxIdx] = useState(0);
  const [formFoxCustom, setFormFoxCustom] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/journal-cards")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { cards?: JournalCardRecord[] } | null) => {
        if (alive && Array.isArray(d?.cards)) {
          setUserCards(d.cards);
          onUserCountChange?.(d.cards.length);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [onUserCountChange]);

  const allEntries = useMemo(() => {
    const mine = userCards.map(recordToSticker);
    return showDemo ? [...mine, ...DEMO_STICKERS] : mine;
  }, [showDemo, userCards]);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const e of allEntries) set.add(e.city);
    return Array.from(set);
  }, [allEntries]);

  // 确保所选城市与天次始终有效
  const effectiveCity =
    selectedCity === "ALL" || cities.includes(selectedCity)
      ? selectedCity
      : cities[0] ?? "ALL";

  const cityEntries = useMemo(
    () =>
      effectiveCity === "ALL"
        ? allEntries
        : allEntries.filter((e) => e.city === effectiveCity),
    [allEntries, effectiveCity]
  );

  const dayTabs = useMemo(() => {
    const map = new Map<
      string,
      {
        dayKey: string;
        city: string;
        dayShort: string;
        dayLabel: string;
        dateLabel: string;
        title: string;
        count: number;
      }
    >();
    for (const e of cityEntries) {
      const prev = map.get(e.dayKey);
      const dayNo = e.dayKey.split(":")[1] || "1";
      if (prev) {
        prev.count += 1;
      } else {
        map.set(e.dayKey, {
          dayKey: e.dayKey,
          city: e.city,
          dayShort: e.dayShort,
          dayLabel: effectiveCity === "ALL" ? e.city : `D${dayNo}`,
          dateLabel: e.dateLabel,
          title: e.dayTitle,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.dateLabel.localeCompare(b.dateLabel) || a.dayKey.localeCompare(b.dayKey)
    );
  }, [cityEntries, effectiveCity]);

  const effectiveDayKey =
    selectedDayKey === "ALL" || dayTabs.some((t) => t.dayKey === selectedDayKey)
      ? selectedDayKey
      : dayTabs[0]?.dayKey ?? "ALL";

  const visibleEntries = useMemo(
    () =>
      effectiveDayKey === "ALL"
        ? cityEntries
        : cityEntries.filter((e) => e.dayKey === effectiveDayKey),
    [cityEntries, effectiveDayKey]
  );

  const activeDayMeta = dayTabs.find((t) => t.dayKey === effectiveDayKey) ?? null;

  const pageCounts = useMemo(() => {
    let food = 0;
    let people = 0;
    let sight = 0;
    for (const e of visibleEntries) {
      if (e.category === "meal") {
        food += 1;
      } else if (e.isPortrait || e.category === "rest") {
        people += 1;
      } else {
        sight += 1;
      }
    }
    return { food, people, sight, total: visibleEntries.length };
  }, [visibleEntries]);

  const formCategory: JournalCardCategory =
    formKind === "meal" ? "meal" : formKind === "people" ? "rest" : "sight";
  const foxCandidates = useMemo(
    () => getFoxJournalNotes(formCategory, formStamp),
    [formCategory, formStamp]
  );
  const activeFoxNote = formIncludeFox
    ? (formFoxCustom ?? foxCandidates[formFoxIdx % foxCandidates.length] ?? "").trim()
    : "";

  function showNotice(msg: string, durationMs = 3200) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => {
        if (cur === msg) {
          setZhihuDraftCopied(false);
          return null;
        }
        return cur;
      });
    }, durationMs);
  }

  function openComposer(prefill?: {
    city?: string;
    day?: string;
    placeName?: string;
    kind?: "meal" | "sight" | "people";
  }) {
    const targetCity =
      prefill?.city ?? (effectiveCity !== "ALL" ? effectiveCity : "杭州");
    const targetDay =
      prefill?.day ??
      (effectiveDayKey !== "ALL" ? effectiveDayKey.split(":")[1] || "1" : "1");
    const targetKind = prefill?.kind ?? "meal";
    setFormCity(targetCity);
    setFormDay(targetDay);
    setFormKind(targetKind);
    setFormPlace(prefill?.placeName ?? "");
    setFormNote("");
    setFormStamp(
      targetKind === "meal"
        ? "美味打卡"
        : targetKind === "people"
          ? "晴日微风"
          : "到此一游"
    );
    setFormRating(targetKind === "meal" ? 5 : null);
    setFormPhoto(
      getDefaultSpotPhoto(
        targetCity,
        prefill?.placeName ?? "",
        targetKind === "meal" ? "meal" : "sight"
      )
    );
    setFormFoxIdx(0);
    setFormFoxCustom(null);
    setViewing(null);
    setComposerOpen(true);
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showNotice("照片超过 10 MB，请换一张小一点的。");
      return;
    }
    setUploading(true);
    try {
      const res = await fetch("/api/journal-cards/photos", {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!res.ok) throw new Error("上传失败");
      const data = (await res.json()) as { name?: string };
      if (data.name) {
        setFormPhoto(data.name);
        showNotice("已套入白边虚线贴纸框。");
      }
    } catch {
      showNotice("照片上传失败，请重试。");
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveSticker(e: React.FormEvent) {
    e.preventDefault();
    const cleanCity = formCity.trim() || "杭州";
    const cleanPlace =
      formPlace.trim() ||
      (formKind === "meal"
        ? "当地特色美食"
        : formKind === "people"
          ? "同行合照留念"
          : "路边好风景");
    const cleanDay = formDay.replace(/[^\d]/g, "") || "1";
    const dateLabel =
      cleanCity === "南京"
        ? `2026-11-${cleanDay === "1" ? "15" : "16"}`
        : cleanCity === "广州"
          ? `2026-10-${cleanDay === "1" ? "19" : "20"}`
          : new Date().toISOString().slice(0, 10);

    setSaving(true);
    try {
      const res = await fetch("/api/journal-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scopeKey: `notebook:${cleanCity}:${cleanDay}:${Date.now().toString(36)}`,
          city: cleanCity,
          placeName: cleanPlace,
          category: formCategory,
          note:
            formNote.trim() ||
            (formKind === "meal"
              ? "热乎乎的一口，把今天的味道贴进手账。"
              : "把这一刻的好心情留在活页本里。"),
          style: "sticker",
          stamp: formStamp,
          rating: formRating,
          photo: formPhoto,
          dateLabel,
          foxNote: activeFoxNote,
        }),
      });
      const data = (await res.json()) as { card?: JournalCardRecord };
      if (!res.ok || !data.card) throw new Error("保存失败");
      const next = [data.card, ...userCards];
      setUserCards(next);
      onUserCountChange?.(next.length);
      setSelectedCity(cleanCity);
      setSelectedDayKey(`${cleanCity}:${cleanDay}`);
      setComposerOpen(false);
      showNotice(`已把「${cleanPlace}」贴到 ${cleanCity} 第 ${cleanDay} 天活页上。`);
    } catch {
      showNotice("保存贴纸失败，请重试。");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteUserSticker(id: string) {
    const res = await fetch(
      `/api/journal-cards?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok || res.status === 204) {
      const next = userCards.filter((c) => c.id !== id);
      setUserCards(next);
      onUserCountChange?.(next.length);
      setViewing(null);
      showNotice("已撕下并删除该贴纸。");
    }
  }

  async function handleShareSticker(entry: StickerEntry) {
    setSharingId(entry.id);
    try {
      const uploaded: string[] = [];
      const blobRes = await fetch(entry.photoUrl);
      if (blobRes.ok) {
        const blob = await blobRes.blob();
        const up = await fetch("/api/community/photos", {
          method: "POST",
          headers: { "Content-Type": blob.type || "image/webp" },
          body: blob,
        });
        if (up.ok) {
          const ud = (await up.json()) as { name?: string };
          if (ud.name) uploaded.push(ud.name);
        }
      }
      const nick =
        (typeof window !== "undefined" &&
          window.localStorage.getItem("synctrip_comm_nick")) ||
        "旅伴";
      const postRes = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: entry.category === "meal" ? "review" : "moment",
          city: entry.city,
          placeName: entry.placeName,
          rating: entry.rating,
          content: entry.foxNote
            ? `${entry.note}\n（知伴随行批注：${entry.foxNote}）`
            : entry.note,
          tags: [entry.stamp].filter(Boolean).slice(0, 1),
          photos: uploaded,
          authorName: nick,
        }),
      });
      if (!postRes.ok) throw new Error();
      showNotice("已同步到「社区」广场。");
    } catch {
      showNotice("分享到社区失败，请重试。");
    } finally {
      setSharingId(null);
    }
  }

  const reflectionKey =
    effectiveDayKey === "ALL" ? `${effectiveCity}:ALL` : effectiveDayKey;
  const defaultReflection: DayReflectionPreset =
    DEFAULT_DAY_REFLECTIONS[reflectionKey] ?? {
      moodTag: "随手记",
      text: `在${effectiveCity === "ALL" ? "这几座城市" : effectiveCity}按舒服的节奏慢慢逛了一天，把好吃的和好玩的都贴在这页留念。`,
      foxMemo: "点右上角「编辑感想」，可以写下你们这一天最难忘的小插曲。",
    };
  const currentReflectionText =
    customReflections[reflectionKey] ?? defaultReflection.text;
  const hasCustomReflection = Object.prototype.hasOwnProperty.call(
    customReflections,
    reflectionKey
  );

  useEffect(() => {
    setEditingReflection(false);
  }, [reflectionKey]);

  function saveReflection(nextText: string) {
    const trimmed = nextText.trim();
    const updated = { ...customReflections };
    if (!trimmed) {
      delete updated[reflectionKey];
    } else {
      updated[reflectionKey] = trimmed.slice(0, 260);
    }
    setCustomReflections(updated);
    try {
      window.localStorage.setItem(
        REFLECTION_STORAGE_KEY,
        JSON.stringify(updated)
      );
    } catch {
      // ignore storage write error
    }
    setEditingReflection(false);
    showNotice(trimmed ? "已保存这一页的旅行感想。" : "已恢复示例感想。");
  }

  async function handleExportPage() {
    if (visibleEntries.length === 0) return;
    setExportingPage(true);
    try {
      await exportLooseLeafPagePng({
        heading:
          activeDayMeta
            ? `${activeDayMeta.city} · ${activeDayMeta.title.split(" · ")[0]}`
            : effectiveCity === "ALL"
              ? "我的旅行贴纸全览"
              : `${effectiveCity} · 整趟手账`,
        dateLine: activeDayMeta
          ? `${activeDayMeta.dateLabel} · ${activeDayMeta.title}`
          : `已收藏 ${visibleEntries.length} 枚旅途贴纸`,
        countText: `共贴下 ${visibleEntries.length} 枚记忆贴纸`,
        reflection: currentReflectionText,
        foxMemo: defaultReflection.foxMemo,
        entries: visibleEntries,
      });
      showNotice("整页高清活页手账图已开始下载。");
    } catch {
      showNotice("导出整页手账失败，请重试。");
    } finally {
      setExportingPage(false);
    }
  }

  async function handleCopyZhihuRecap() {
    if (visibleEntries.length === 0) return;
    const titleLine = activeDayMeta
      ? `【${activeDayMeta.city}结伴复盘 · ${activeDayMeta.title}】`
      : effectiveCity === "ALL"
        ? "【我的结伴旅行避坑与随记】"
        : `【${effectiveCity}结伴旅行整趟复盘】`;
    const bullets = visibleEntries
      .slice(0, 8)
      .map((e, i) => {
        const star = e.rating ? `（${e.rating}.0★）` : "";
        return `${i + 1}. ${e.placeName}${star}：${e.note}`;
      })
      .join("\n");
    const draft = [
      titleLine,
      currentReflectionText,
      "",
      "本页打卡与体验：",
      bullets,
      "",
      `知伴小记：${defaultReflection.foxMemo}`,
      "#和朋友一起旅行 #旅行避坑 #知伴SyncTrip",
    ].join("\n");

    try {
      await navigator.clipboard.writeText(draft);
      setZhihuDraftCopied(true);
      showNotice("已复制知乎复盘草稿，可点右侧按钮去知乎手动粘贴发想法。", 8000);
    } catch {
      showNotice("复制未成功，请检查浏览器剪贴板权限。");
    }
  }

  function handleNextDay() {
    if (dayTabs.length <= 1) return;
    const idx = dayTabs.findIndex((t) => t.dayKey === effectiveDayKey);
    const nextIdx = idx === -1 ? 0 : (idx + 1) % dayTabs.length;
    setSelectedDayKey(dayTabs[nextIdx].dayKey);
  }

  return (
    <section aria-label="我的活页贴纸手账" className="space-y-4">
      {/* 顶部城市筛选 + 圆形日期翻页条（呼应清爽活页手账体验） */}
      <div className="rounded-[26px] border border-[#E5DDD0] bg-gradient-to-br from-[#FBF8F1] via-[#FFFDF9] to-[#F2F7F4] p-4 shadow-[0_6px_20px_rgba(36,77,67,0.05)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {cities.map((c) => {
              const active = effectiveCity === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setSelectedCity(c);
                    const first = allEntries.find((e) => e.city === c);
                    setSelectedDayKey(first?.dayKey ?? "ALL");
                  }}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? "bg-[#244D43] text-white shadow-2xs"
                      : "border border-[#E2DACB] bg-white text-[#4A5852] hover:bg-[#F3EFE6]"
                  }`}
                >
                  {c}
                </button>
              );
            })}
            {cities.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCity("ALL");
                  setSelectedDayKey("ALL");
                }}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                  effectiveCity === "ALL"
                    ? "bg-[#3D3127] text-white shadow-2xs"
                    : "border border-[#E2DACB] bg-white text-[#5C6660] hover:bg-[#F3EFE6]"
                }`}
              >
                全部 ({allEntries.length})
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => openComposer()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-gradient-to-r from-[#244D43] to-[#326B5D] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(36,77,67,0.18)] transition hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" />
            拍美食 / 合照贴上去
          </button>
        </div>

        {/* 圆形日期切换条 */}
        {dayTabs.length > 0 && (
          <div className="mt-3.5 flex items-center gap-2.5 overflow-x-auto pb-1">
            {dayTabs.map((tab) => {
              const active = effectiveDayKey === tab.dayKey;
              const isGz = tab.city === "广州";
              return (
                <button
                  key={tab.dayKey}
                  type="button"
                  onClick={() => setSelectedDayKey(tab.dayKey)}
                  className={`flex min-w-[66px] shrink-0 cursor-pointer flex-col items-center gap-1 rounded-2xl px-2.5 py-2 transition ${
                    active
                      ? "bg-white shadow-[0_6px_16px_rgba(38,44,38,0.08)] ring-1 ring-[#DFD7C8]"
                      : "opacity-80 hover:bg-white/60 hover:opacity-100"
                  }`}
                >
                  <span className="text-[10px] font-medium text-[#7C7469]">
                    {tab.dayLabel}
                  </span>
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-[3px] text-xs font-bold transition ${
                      active
                        ? isGz
                          ? "border-[#DF7859] bg-[#FDF2EB] text-[#8E3C23]"
                          : "border-[#2B7A69] bg-[#EAF5F0] text-[#194A3E]"
                        : "border-[#E3DDD0] bg-[#F7F4EC] text-[#5B544B]"
                    }`}
                  >
                    {tab.dayShort}
                  </span>
                  <span className="text-[9.5px] text-[#8A8073]">
                    {tab.count} 枚
                  </span>
                </button>
              );
            })}

            {dayTabs.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedDayKey("ALL")}
                className={`flex min-w-[66px] shrink-0 cursor-pointer flex-col items-center gap-1 rounded-2xl px-2.5 py-2 transition ${
                  effectiveDayKey === "ALL"
                    ? "bg-white shadow-[0_6px_16px_rgba(38,44,38,0.08)] ring-1 ring-[#DFD7C8]"
                    : "opacity-80 hover:bg-white/60 hover:opacity-100"
                }`}
              >
                <span className="text-[10px] font-medium text-[#7C7469]">
                  整趟
                </span>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full border-[3px] text-[10.5px] font-bold transition ${
                    effectiveDayKey === "ALL"
                      ? "border-[#5D4C3E] bg-[#F6F1E7] text-[#3D3127]"
                      : "border-dashed border-[#D6CFC2] bg-[#FAF7F1] text-[#6B6359]"
                  }`}
                >
                  全览
                </span>
                <span className="text-[9.5px] text-[#8A8073]">
                  {cityEntries.length} 枚
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {toast && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C7E0D5] bg-[#EAF5F0] px-4 py-2 text-xs font-medium text-[#1E5447]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 shrink-0" />
            {toast}
          </span>
          {zhihuDraftCopied && (
            <a
              href="https://www.zhihu.com/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setZhihuDraftCopied(false)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#056DE8] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#045AC2]"
            >
              打开知乎粘贴发布
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {/* 活页横线贴纸纸面（左侧装订圆孔 + 白边虚线贴纸网格） */}
      <div
        className="relative overflow-hidden rounded-[30px] border border-[#E6DFD2] p-5 pl-10 shadow-[0_14px_36px_rgba(44,38,28,0.07)] sm:p-8 sm:pl-14"
        style={{
          backgroundColor: "#FCFBF7",
          backgroundImage:
            "repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, rgba(224,216,200,0.42) 27px, rgba(224,216,200,0.42) 28px)",
        }}
      >
        {/* 左侧活页装订圆孔列 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-7 bottom-7 left-3 flex flex-col justify-between sm:left-4"
        >
          {Array.from({ length: 10 }).map((_, idx) => (
            <span
              key={idx}
              className="block h-3 w-3 rounded-full border border-[#E1DACB] bg-[#EFEAE0]/90 shadow-[inset_0_1px_2px_rgba(60,50,36,0.08)] sm:h-3.5 sm:w-3.5"
            />
          ))}
        </div>

        {/* 活页纸眉 */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#8E8376]">
              {activeDayMeta
                ? `${activeDayMeta.dateLabel} · ${activeDayMeta.city} ${activeDayMeta.title}`
                : effectiveCity === "ALL"
                  ? "全部城市 · 贴纸收藏全览"
                  : `${effectiveCity} · 整趟贴纸全览`}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-editorial text-3xl font-bold tracking-tight text-[#433326] sm:text-4xl">
                {pageCounts.total}
                <span className="ml-1.5 font-sans text-sm font-medium text-[#8C8073]">
                  枚已打卡贴纸
                </span>
              </h2>
              {pageCounts.total > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  {pageCounts.food > 0 && (
                    <span className="rounded-full bg-[#FDF0E7] px-2 py-0.5 font-medium text-[#B34E30]">
                      美食 {pageCounts.food}
                    </span>
                  )}
                  {pageCounts.people > 0 && (
                    <span className="rounded-full bg-[#EAF4EE] px-2 py-0.5 font-medium text-[#215C4D]">
                      合照/歇脚 {pageCounts.people}
                    </span>
                  )}
                  {pageCounts.sight > 0 && (
                    <span className="rounded-full bg-[#ECF2F9] px-2 py-0.5 font-medium text-[#2F5D88]">
                      风景 {pageCounts.sight}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={visibleEntries.length === 0}
              onClick={() => void handleCopyZhihuRecap()}
              title="把本页贴纸与同行感想整理为知乎复盘草稿并复制（手动粘贴，不自动群发）"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#CBE0F8] bg-[#EEF5FE] px-3 py-1.5 text-[11px] font-semibold text-[#056DE8] shadow-2xs transition hover:bg-[#E1EEFD] disabled:opacity-50"
            >
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-xs bg-[#056DE8] text-[8.5px] font-bold text-white">
                知
              </span>
              发知乎复盘
            </button>
            <button
              type="button"
              disabled={exportingPage || visibleEntries.length === 0}
              onClick={() => void handleExportPage()}
              title="把这一页活页贴纸整张导出为高清 PNG"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#DFD6C5] bg-white/92 px-3 py-1.5 text-[11px] font-semibold text-[#4A3B2D] shadow-2xs transition hover:border-[#244D43]/40 hover:bg-[#F2F7F4] hover:text-[#1E4F42] disabled:opacity-50"
            >
              {exportingPage ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {exportingPage ? "生成中..." : "整页导出"}
            </button>
          </div>
        </div>

        {/* 今日同行感想便签（带纸胶带，支持点击编辑并本地保存） */}
        {visibleEntries.length > 0 && (
          <div className="relative mt-5 rounded-2xl border border-[#E8DEC9] bg-gradient-to-br from-[#FFFDF7] via-[#FBF6EA]/95 to-[#F2F8F4]/85 px-4 py-3.5 shadow-[0_4px_14px_rgba(62,47,35,0.04)]">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1.5 left-6 h-2.5 w-12 -rotate-2 rounded-xs bg-[#EED4BA]/82 backdrop-blur-2xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A5B2A]">
                  <PenLine className="h-3 w-3" />
                  {effectiveDayKey === "ALL" ? "整趟旅行感想" : "今日同行感想"}
                </span>
                <span className="rounded-full border border-[#E7DAC0] bg-white/85 px-2 py-0.5 text-[10px] font-medium text-[#7C6742]">
                  {defaultReflection.moodTag}
                </span>
                {!hasCustomReflection && showDemo && (
                  <span className="text-[10px] text-[#9E9282]">示例随记</span>
                )}
              </div>

              {!editingReflection && (
                <button
                  type="button"
                  onClick={() => {
                    setReflectionDraft(currentReflectionText);
                    setEditingReflection(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E2D8C5] bg-white/90 px-2.5 py-0.5 text-[10.5px] font-medium text-[#52463A] transition hover:border-[#244D43]/40 hover:text-[#1E4F42]"
                >
                  <PenLine className="h-2.5 w-2.5" />
                  写我的感想
                </button>
              )}
            </div>

            {editingReflection ? (
              <div className="mt-2.5 space-y-2">
                <textarea
                  rows={3}
                  maxLength={260}
                  value={reflectionDraft}
                  onChange={(e) => setReflectionDraft(e.target.value)}
                  placeholder="写几句这一天印象最深的美食、风景或和朋友相处的小瞬间..."
                  className="font-editorial w-full resize-none rounded-xl border border-[#DCD1BC] bg-white px-3 py-2 text-[13px] leading-relaxed text-[#3B3026] focus:border-[#244D43]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-[#8E8376]">
                    {reflectionDraft.length}/260 · 仅保存在当前浏览器
                  </span>
                  <div className="flex items-center gap-1.5">
                    {hasCustomReflection && (
                      <button
                        type="button"
                        onClick={() => saveReflection("")}
                        className="cursor-pointer rounded-full px-2.5 py-1 text-[10.5px] text-[#7D7367] hover:bg-[#F1ECE1]"
                      >
                        恢复示例
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingReflection(false)}
                      className="cursor-pointer rounded-full border border-[#DFD7C8] bg-white px-3 py-1 text-[10.5px] font-medium text-[#5C5349] hover:bg-[#F4EFE6]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => saveReflection(reflectionDraft)}
                      className="cursor-pointer rounded-full bg-[#244D43] px-3 py-1 text-[10.5px] font-semibold text-white hover:bg-[#1B3C34]"
                    >
                      保存感想
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="font-editorial mt-2 text-[13px] leading-[1.8] text-[#3F342A]">
                {currentReflectionText}
              </p>
            )}

            <div className="mt-2.5 flex items-center gap-2 border-t border-dashed border-[#E6DBC7] pt-2 text-[11px] text-[#2F5D4E]">
              <img
                src="/mascot/v7-poses/04_happy.png"
                alt="知伴"
                className="h-5 w-5 shrink-0 rounded-full border border-[#DFD5C2] bg-white object-cover object-top"
              />
              <span className="leading-snug">
                <strong className="mr-1 font-semibold">知伴小记：</strong>
                {defaultReflection.foxMemo}
              </span>
            </div>
          </div>
        )}

        {/* 贴纸墙主体 */}
        {loading ? (
          <div className="py-16 text-center text-xs text-[#8A8073]">
            正在翻开你的旅行手账本...
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <img
              src="/mascot/v7-poses/01_welcome.png"
              alt="知伴小雪狐"
              className="mb-3 h-20 w-20 object-contain opacity-90"
            />
            <p className="font-editorial text-base font-bold text-[#3D3127]">
              这一页还是空白的活页纸
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#7D7367]">
              拍一张当地美食、街角风景或朋友合照，自动生成白边虚线剪纸贴纸贴在这里；在「地图」页保存的手账也会自动同步过来。
            </p>
            <button
              type="button"
              onClick={() => openComposer()}
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#244D43] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#1B3C34]"
            >
              <Camera className="h-3.5 w-3.5" />
              贴上第一枚贴纸
            </button>
          </div>
        ) : (
          <div
            className={`mt-7 grid gap-x-5 gap-y-8 sm:gap-x-8 sm:gap-y-10 ${
              visibleEntries.length === 3 || visibleEntries.length >= 5
                ? "grid-cols-2 sm:grid-cols-3"
                : "grid-cols-2"
            }`}
          >
            {visibleEntries.map((entry, idx) => {
              const preset =
                STICKER_LAYOUT_PRESETS[idx % STICKER_LAYOUT_PRESETS.length];
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setViewing(entry)}
                  className="group flex cursor-pointer flex-col items-center text-center focus-visible:rounded-2xl"
                >
                  {/* 外圈虚线剪裁边 + 粗白边剪纸贴纸 */}
                  <div
                    className={`relative w-full max-w-[238px] border-[1.5px] border-dashed border-[#C7BEB0] p-1 transition duration-300 group-hover:-translate-y-1.5 group-hover:scale-[1.03] group-hover:rotate-0 group-hover:border-[#244D43]/55 ${preset.tilt} ${preset.outerShape}`}
                  >
                    <div
                      className={`relative aspect-[4/3] w-full overflow-hidden border-[6px] border-white bg-[#EFEAE0] shadow-[0_10px_24px_rgba(44,38,28,0.12)] sm:border-[7px] ${preset.innerShape}`}
                    >
                      <img
                        src={entry.photoUrl}
                        alt={entry.placeName}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                      />
                      {entry.source === "user" && (
                        <span className="absolute top-1.5 left-1.5 rounded-full bg-[#244D43]/88 px-2 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
                          我的
                        </span>
                      )}
                    </div>
                    {/* 角落小纸胶带 */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute h-2.5 w-10 rounded-xs backdrop-blur-2xs sm:h-3 sm:w-12 ${preset.tape}`}
                    />
                  </div>

                  {/* 居中手账标题、轻副标与一句话短感想 */}
                  <span className="font-editorial mt-3.5 line-clamp-1 text-[13.5px] font-bold text-[#3D3127] group-hover:text-[#1D5446] sm:text-[15px]">
                    {entry.placeName}
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#8E8376]">
                    {entry.subtitle}
                  </span>
                  {entry.note && (
                    <span className="font-editorial mt-1.5 line-clamp-2 max-w-[232px] text-[11.5px] leading-relaxed text-[#5E5347]">
                      “{entry.note}”
                    </span>
                  )}
                </button>
              );
            })}

            {/* 空白虚线「+ 贴一张」引导位 */}
            <button
              type="button"
              onClick={() => openComposer()}
              className="group flex cursor-pointer flex-col items-center justify-center text-center"
            >
              <div className="flex aspect-[4/3] w-full max-w-[238px] flex-col items-center justify-center gap-1.5 rounded-[26px] border-[1.5px] border-dashed border-[#D3CBB9] bg-white/55 text-[#8A7F72] transition group-hover:-translate-y-1 group-hover:border-[#244D43]/55 group-hover:bg-[#F2F8F4] group-hover:text-[#1E5446]">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2EDE2] transition group-hover:bg-[#244D43] group-hover:text-white">
                  <Plus className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold">贴一张新照片</span>
              </div>
              <span className="mt-3.5 text-[12px] font-medium text-[#8E8376]">
                美食 · 风景 · 合照
              </span>
              <span className="mt-0.5 text-[10.5px] text-[#A89E91]">
                自动加白边虚线
              </span>
            </button>
          </div>
        )}

        {/* 活页底部提示 + 右下角翻到下一天圆按钮 */}
        <div className="mt-8 flex items-center justify-between gap-2 border-t border-dashed border-[#E6DFD2] pt-3.5">
          <div className="flex items-center gap-2 text-[11px] text-[#847A6E]">
            <img
              src="/mascot/v7-poses/04_happy.png"
              alt="知伴"
              className="h-6 w-6 rounded-full border border-[#DFD5C2] bg-white object-cover object-top"
            />
            <span>点击任意贴纸可看细致打卡记录与知伴批注</span>
          </div>
          {dayTabs.length > 1 && effectiveDayKey !== "ALL" && (
            <button
              type="button"
              onClick={handleNextDay}
              title="翻到下一天"
              aria-label="翻到下一天"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#DFD6C5] bg-white text-[#3D3127] shadow-xs transition hover:border-[#244D43]/50 hover:bg-[#244D43] hover:text-white"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 隐藏文件选择 */}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleUpload}
        className="sr-only"
      />

      {/* === 弹窗 1：点击贴纸查看细致打卡详情 === */}
      {viewing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="贴纸打卡详情"
          onClick={() => setViewing(null)}
          className="fixed inset-0 z-[1250] flex items-center justify-center bg-black/62 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm overflow-hidden rounded-[28px] border border-[#E5DDD0] bg-[#FCFBF7] p-5 shadow-[0_24px_60px_rgba(20,30,26,0.28)]"
            style={{
              backgroundImage:
                "repeating-linear-gradient(to bottom, transparent 0px, transparent 25px, rgba(224,216,200,0.34) 25px, rgba(224,216,200,0.34) 26px)",
            }}
          >
            <button
              type="button"
              aria-label="关闭贴纸详情"
              onClick={() => setViewing(null)}
              className="absolute top-3.5 right-3.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#5C5349] shadow-xs hover:bg-[#EFEAE0]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="rounded-full bg-[#244D43] px-2.5 py-0.5 font-semibold text-white">
                {viewing.city}
              </span>
              <span className="rounded-full border border-[#DFD7C8] bg-white px-2 py-0.5 text-[#665C50]">
                {viewing.dateLabel}
              </span>
              <span className="rounded-full bg-[#F4EFE4] px-2 py-0.5 text-[#7A5E2B]">
                {viewing.kindLabel}
              </span>
            </div>

            <div className="mx-auto max-w-[290px] -rotate-[1.2deg] rounded-[24px] border-[1.5px] border-dashed border-[#C7BEB0] p-1">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[18px] border-[6px] border-white bg-[#EFEAE0] shadow-[0_10px_24px_rgba(44,38,28,0.14)]">
                <img
                  src={viewing.photoUrl}
                  alt={viewing.placeName}
                  className="h-full w-full object-cover"
                />
                {viewing.stamp && (
                  <span className="font-editorial absolute right-2 bottom-2 -rotate-6 rounded-full border-[1.5px] border-[#C75A3A] bg-[#FFFDF9]/94 px-2 py-0.5 text-[10px] font-bold text-[#B34728]">
                    {viewing.stamp}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-2 text-center">
              <div className="flex items-center justify-center gap-2">
                <h3 className="font-editorial text-lg font-bold text-[#2D241C]">
                  {viewing.placeName}
                </h3>
                {viewing.rating !== null && (
                  <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#B67B16]">
                    <Star className="h-3.5 w-3.5 fill-[#DC9D28] text-[#DC9D28]" />
                    {viewing.rating}.0
                  </span>
                )}
              </div>
              <p className="font-editorial text-[13px] leading-relaxed text-[#463D34]">
                “{viewing.note}”
              </p>
            </div>

            {viewing.foxNote && (
              <div className="mt-3 flex items-center gap-2 rounded-2xl border border-[#D1E1D9] bg-[#EEF6F2]/95 px-3 py-2 text-left">
                <img
                  src="/mascot/v7-poses/04_happy.png"
                  alt="知伴随行章"
                  className="h-7 w-7 shrink-0 rounded-full border border-[#DFD5C2] bg-white object-cover object-top"
                />
                <div className="min-w-0 flex-1">
                  <span className="block text-[9.5px] font-semibold text-[#1F5A4B]">
                    知伴随行章
                  </span>
                  <p className="text-[11px] leading-snug text-[#3A4A44]">
                    {viewing.foxNote}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {viewing.source === "demo" && viewing.demoCityId ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const cid = viewing.demoCityId!;
                      const sid = viewing.spotId;
                      setViewing(null);
                      onOpenCitySpot(cid, sid);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#244D43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B3C34]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    在{viewing.city}地图看详情
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openComposer({
                        city: viewing.city,
                        day: viewing.dayKey.split(":")[1] || "1",
                        placeName: viewing.placeName,
                        kind: viewing.category === "meal" ? "meal" : "sight",
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D8CFC0] bg-white px-3.5 py-2 text-xs font-semibold text-[#3D3127] hover:bg-[#F3EFE6]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    再贴一张我的
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={sharingId === viewing.id}
                    onClick={() => void handleShareSticker(viewing)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#244D43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B3C34] disabled:opacity-50"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    {sharingId === viewing.id ? "同步中..." : "发到社区"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteUserSticker(viewing.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#ECC5B8] bg-[#FDF1EC] px-3.5 py-2 text-xs font-semibold text-[#B5472E] hover:bg-[#F9E1D8]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除贴纸
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* === 弹窗 2：拍美食 / 风景 / 合照，贴到活页手账 === */}
      {composerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="添加新贴纸"
          onClick={() => setComposerOpen(false)}
          className="fixed inset-0 z-[1250] flex items-center justify-center bg-black/62 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveSticker}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-md space-y-3.5 overflow-y-auto rounded-[28px] border border-[#E5DDD0] bg-[#FFFDF9] p-5 shadow-[0_24px_60px_rgba(20,30,26,0.28)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-bold text-[#1E332B]">
                贴一张新记忆到活页本
              </h3>
              <button
                type="button"
                aria-label="关闭弹窗"
                onClick={() => setComposerOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#66716B] hover:bg-[#F2EDE3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 实时白边虚线贴纸预览 */}
            <div
              className="flex flex-col items-center rounded-2xl border border-[#E8E1D4] px-4 py-4"
              style={{
                backgroundColor: "#FCFBF7",
                backgroundImage:
                  "repeating-linear-gradient(to bottom, transparent 0px, transparent 22px, rgba(224,216,200,0.42) 22px, rgba(224,216,200,0.42) 23px)",
              }}
            >
              <div className="relative w-48 -rotate-[1.8deg] rounded-[24px] border-[1.5px] border-dashed border-[#C7BEB0] p-1">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[18px] border-[6px] border-white bg-[#EFEAE0] shadow-[0_8px_20px_rgba(44,38,28,0.12)]">
                  <img
                    src={resolveJournalPhotoUrl(formPhoto)}
                    alt="贴纸预览"
                    className="h-full w-full object-cover"
                  />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 -bottom-1.5 h-2.5 w-10 -rotate-6 rounded-xs bg-[#EED4BA]/85"
                />
              </div>
              <p className="font-editorial mt-2.5 text-sm font-bold text-[#3D3127]">
                {formPlace.trim() || "给这枚贴纸起个名字"}
              </p>
              <p className="text-[10.5px] text-[#8E8376]">
                {formStamp}
                {formRating ? ` · ★ ${formRating}.0` : ""}
              </p>
            </div>

            {/* 选照片 + 类型 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#244D43]/40 bg-[#EEF6F2] px-3.5 py-1.5 text-xs font-semibold text-[#1E4F42] hover:bg-[#E1EFE8] disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                {uploading ? "处理中..." : "拍一张 / 选本地照片"}
              </button>

              <div className="inline-flex rounded-full border border-[#E2DACB] bg-[#F6F2E9] p-0.5 text-[11px]">
                {(
                  [
                    { id: "meal", label: "美食", Icon: Utensils },
                    { id: "sight", label: "风景", Icon: MapPin },
                    { id: "people", label: "合照", Icon: Users },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setFormKind(id);
                      setFormFoxCustom(null);
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                      formKind === id
                        ? "bg-white font-semibold text-[#1E3B33] shadow-2xs"
                        : "text-[#6A716C]"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* 城市 & 第几天 */}
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-[#526059]">
                  所属城市
                </label>
                <input
                  type="text"
                  value={formCity}
                  onChange={(e) => setFormCity(e.target.value)}
                  placeholder="南京 / 广州 / 杭州"
                  maxLength={16}
                  className="w-full rounded-xl border border-[#DFD7C8] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#526059]">
                  第几天
                </label>
                <select
                  value={formDay}
                  onChange={(e) => setFormDay(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD7C8] bg-[#FAF8F4] px-2.5 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white"
                >
                  <option value="1">第 1 天</option>
                  <option value="2">第 2 天</option>
                  <option value="3">第 3 天</option>
                </select>
              </div>
            </div>

            {/* 贴纸标题 + 一句话 */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#526059]">
                食物 / 景点名称（显示在贴纸正下方）
              </label>
              <input
                type="text"
                value={formPlace}
                onChange={(e) => setFormPlace(e.target.value)}
                placeholder="例如：皮肚面、夫子庙夜色、三人江边合照"
                maxLength={28}
                className="w-full rounded-xl border border-[#DFD7C8] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#526059]">
                随手写一句话（点开贴纸时展示）
              </label>
              <input
                type="text"
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                placeholder="热气腾腾的第一口，走累的腿瞬间回血。"
                maxLength={120}
                className="w-full rounded-xl border border-[#DFD7C8] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white"
              />
            </div>

            {/* 印章 & 评分 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {JOURNAL_STAMPS.slice(0, 4).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setFormStamp(st);
                      setFormFoxCustom(null);
                    }}
                    className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] transition ${
                      formStamp === st
                        ? "bg-[#244D43] font-medium text-white"
                        : "border border-[#E2DACB] bg-white text-[#5B6862]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-label={`${s} 星`}
                    onClick={() => setFormRating((cur) => (cur === s ? null : s))}
                    className="cursor-pointer p-0.5"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        (formRating ?? 0) >= s
                          ? "fill-[#DC9D28] text-[#DC9D28]"
                          : "text-[#D4CCB9]"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* 可选知伴随行批注 */}
            <div className="space-y-1.5 rounded-xl border border-[#DCE6DF] bg-[#F3F8F5]/85 p-2.5">
              <div className="flex items-center justify-between">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#1E4F42]">
                  <input
                    type="checkbox"
                    checked={formIncludeFox}
                    onChange={(e) => setFormIncludeFox(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#244D43]"
                  />
                  附知伴随行批注
                </label>
                {formIncludeFox && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormFoxCustom(null);
                      setFormFoxIdx((n) => n + 1);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#2A6253]"
                  >
                    <RefreshCw className="h-2.5 w-2.5" />
                    换一句
                  </button>
                )}
              </div>
              {formIncludeFox && (
                <input
                  type="text"
                  value={activeFoxNote}
                  onChange={(e) => setFormFoxCustom(e.target.value)}
                  maxLength={80}
                  className="w-full rounded-lg border border-[#D4E0D8] bg-white px-2.5 py-1.5 text-[11px] text-[#35433D]"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={saving || uploading}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#244D43] py-2.5 text-xs font-semibold text-white transition hover:bg-[#1B3C34] disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              {saving ? "贴上手账中..." : "保存并贴到这一天"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
