import { adaptHangzhouDaysToHotel } from "./hangzhouLodging";
import {
  fillCityStops,
  getCityCoreProfile,
  placeWishes,
  resolveWishes,
} from "./travelLookup";
import { sanitizeGroupMessage } from "./privacy";
import {
  checkBudgetScopeClarity,
  evaluateStopAgainstConstraints,
  validateChangeRequest,
} from "./rules";
import type {
  ChangeProposal,
  DayPlan,
  EvidenceItem,
  MemberPrivateInput,
  PlanOption,
  PlanPracticalSummary,
  PlanStop,
  ProposalChoiceOption,
  ProposalVoteChoice,
  ReplanDiffPreview,
  Trip,
  WishPlacement,
} from "./types";
import { fetchCityWeather } from "./weather";
import { askZhida, searchGlobal, searchZhihu } from "./zhihu";

function collectAllInputs(trip: Trip): MemberPrivateInput[] {
  return trip.members
    .map((m) => m.privateInput)
    .filter((i): i is MemberPrivateInput => Boolean(i));
}

function getStrictestWalkLimit(allInputs: MemberPrivateInput[]): number | null {
  const limits = allInputs
    .map((i) => i.maxContinuousWalkMinutes)
    .filter((v): v is number => typeof v === "number" && v > 0);
  return limits.length > 0 ? Math.min(...limits) : null;
}

function summarizeAnonymousWishes(
  allInputs: MemberPrivateInput[],
  days: DayPlan[]
): WishPlacement[] {
  const placed: WishPlacement[] = [];
  for (const input of allInputs) {
    for (const [category, wishes] of [
      ["meal", input.foods ?? []],
      ["sight", input.sights ?? []],
    ] as const) {
      for (const wish of wishes) {
        if (placed.some((p) => p.wishSummary === wish)) continue;
        for (const d of days) {
          const stop = d.stops.find(
            (s) =>
              (category === "meal"
                ? s.category === "meal"
                : s.category !== "meal") &&
              (s.name.includes(wish) ||
                (s.poiName?.includes(wish) ?? false) ||
                (s.morningSplitDetail?.earlyPlan.includes(wish) ?? false))
          );
          if (stop) {
            placed.push({ wishSummary: wish, day: d.day, stopName: stop.name });
            break;
          }
        }
      }
    }
  }
  return placed;
}

function buildPracticalSummary(
  days: DayPlan[],
  allInputs: MemberPrivateInput[]
): PlanPracticalSummary {
  const allStops = days.flatMap((d) => d.stops);
  const walks = allStops
    .map((s) => s.walkMinutes)
    .filter((v): v is number => typeof v === "number");
  const maxSingleWalkMinutes = walks.length > 0 ? Math.max(...walks) : null;

  const restStops = allStops.filter(
    (s) =>
      s.category === "rest" ||
      Boolean(s.restNote) ||
      s.tags.includes("歇脚") ||
      s.tags.includes("湖边座位")
  );
  const restSpotsList = restStops.map((s) => s.name);

  const softAvoids = Array.from(
    new Set(
      allInputs
        .flatMap((i) => i.softDietaryAvoids ?? [])
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  const softDietaryNote =
    softAvoids.length > 0
      ? `点菜时会尽量避开队内不太偏好的口味（共 ${softAvoids.length} 项软偏好，均支持自由单点调整）。`
      : null;

  const placed = summarizeAnonymousWishes(allInputs, days);
  return {
    maxSingleWalkMinutes,
    restSpotsCount: restStops.length,
    restSpotsList,
    wishesPlaced: placed,
    pendingWishes: [...new Set(allInputs.flatMap(i => [...i.sights ?? [], ...i.foods ?? []]))].filter(w => !placed.some(p => p.wishSummary === w)),
    softDietaryNote,
  };
}

function buildHangzhouDays(params: {
  daysCount: number;
  zhihuItems: EvidenceItem[];
  strategy: "split_regroup" | "slow_together";
  strictestWalk: number | null;
  allInputs: MemberPrivateInput[];
}): DayPlan[] {
  const { daysCount, zhihuItems, strategy, strictestWalk, allInputs } = params;
  const firstRef = zhihuItems[0]?.url ?? null;
  const firstTitle = zhihuItems[0]?.title ?? null;
  const needsFrequentRest = strictestWalk !== null && strictestWalk <= 25;
  const targetLegWalk = needsFrequentRest
    ? Math.max(10, Math.min(15, strictestWalk - 2))
    : 26;

  const wishesText = allInputs.flatMap(i => [i.wish, ...(i.foods ?? []), ...(i.sights ?? [])]).join(" ");
  const wantsMorningPhoto = /晨光|日出|拍照|断桥/.test(wishesText);
  const wantsNoodles = /片儿川|面/.test(wishesText);
  const detourOnWay = allInputs.some((i) => i.detour === "on_the_way");
  const detourDedicated = allInputs.some((i) => i.detour === "dedicated");
  const preferNoDetourMeal = detourOnWay && !detourDedicated;

  // === 第 1 天：根据「作息分头 vs 全程同行」与「步行上限（是否插入湖边歇脚点）」真实改变路段 ===
  const day1Morning: PlanStop =
    strategy === "split_regroup"
      ? {
          id: "hz-d1-split-1",
          time: "08:00 - 11:30",
          name: wantsMorningPhoto
            ? "上午分头自由（早起组断桥/白堤拍晨光，晚起组睡到自然醒）"
            : "上午分头自由（早起组湖边散步，晚起组慢慢起床）",
          category: "sight",
          walkMinutes: needsFrequentRest ? Math.min(15, targetLegWalk) : 22,
          walkStatus: "ok",
          estimatedCostPerPerson: 0,
          openingStatus: "全天开放",
          dietarySuitability: "ok",
          morningSplitDetail: {
            earlyPlan: wantsMorningPhoto
              ? "08:00 断桥 -> 白堤人少晨光平路慢走拍照（途中随时长椅歇脚）"
              : "08:30 白堤树荫慢走赏湖景",
            latePlan: "睡到自然醒，10:30 后出发去湖滨，出行方式待核实",
            meetupTime: "12:00",
            meetupPlace: "湖滨一公园（地铁龙翔桥 C 口湖边牌坊旁）",
          },
          restNote: needsFrequentRest
            ? "白堤沿线每隔约 12–15 分钟即有湖边石凳与树荫亭可坐下"
            : null,
          tags: ["平路", "可分头"],
          zhihuTip: firstTitle
            ? `参考知乎社区经验《${firstTitle.slice(0, 26)}》：清晨湖边人少光柔，午后再合体吃午饭最不互相勉强。`
            : "清晨湖边人少光柔，晚起的朋友睡饱后再汇合，节奏最舒服。",
          sourceUrl: firstRef,
          sourceTitle: firstTitle,
        }
      : {
          id: "hz-d1-together-1",
          time: "10:30 - 11:45",
          name: "全员在湖滨一公园汇合出发（不赶早、一起走湖边平路）",
          category: "sight",
          walkMinutes: needsFrequentRest ? Math.min(14, targetLegWalk) : 20,
          walkStatus: "ok",
          estimatedCostPerPerson: 0,
          openingStatus: "全天开放",
          dietarySuitability: "ok",
          restNote: needsFrequentRest
            ? "龙翔桥地铁出站即平路，走约 12 分钟就有湖畔树荫长椅"
            : null,
          tags: ["平路", "一路同行"],
          zhihuTip: "大家约同一个舒心时间直接碰头，全程平路不赶早班行程。",
          sourceUrl: firstRef,
          sourceTitle: firstTitle,
        };

  const day1Meal: PlanStop = {
    id: strategy === "split_regroup" ? "hz-d1-split-meal" : "hz-d1-slow-meal",
    time: "12:00 - 13:30",
    name: preferNoDetourMeal
      ? "湖滨沿湖顺路简餐 / 近湖面馆（步行约 6 分钟，不绕远路）"
      : wantsNoodles || detourDedicated
        ? "湖滨一公园准点碰头 + 老字号片儿川（丰俭由人）"
        : "湖滨一公园碰头 + 杭帮家常面馆 / 简餐",
    category: "meal",
    walkMinutes: preferNoDetourMeal ? 6 : 8,
    walkStatus: "ok",
    estimatedCostPerPerson: 40,
    openingStatus: null,
    dietarySuitability: "unverified",
    mealStatus: "unverified",
    tags: ["平路", "美食"],
    zhihuTip: preferNoDetourMeal
      ? "优先选在湖滨沿线顺路吃饭，省下约 40 分钟往返车程；具体忌口汤底出发前核对。"
      : "具体店名当日排队与忌口汤底（如猪油、海鲜、辣度）建议出发前再确认，支持单点分食。",
    sourceUrl: null,
    sourceTitle: null,
  };

  // 核心实测场景：一旦队内有人私下填了连续步行 <= 25 分钟（如 B 填了 20 分钟），
  // 湖边下午这段路直接拆成「前半段平路 + 中间明确湖边坐下歇脚点 + 后半段平路」，且绝不泄露是谁填的！
  const day1AfternoonStops: PlanStop[] = needsFrequentRest
    ? [
        {
          id: `hz-d1-${strategy}-lake-a`,
          time: "14:00 - 14:40",
          name: "西湖湖畔平路慢逛（湖滨 -> 柳浪闻莺前半段）",
          category: "sight",
          walkMinutes: targetLegWalk,
          walkStatus: "ok",
          estimatedCostPerPerson: 0,
          openingStatus: "全天开放",
          dietarySuitability: "ok",
          tags: ["平路", "树荫"],
          zhihuTip: `本段严格控制在步行约 ${targetLegWalk} 分钟以内，沿着树荫湖岸慢慢走。`,
          sourceUrl: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
          sourceTitle: "西湖景区官方公园导览资料",
        },
        {
          id: `hz-d1-${strategy}-lake-rest`,
          time: "14:45 - 15:25",
          name: "湖畔树荫茶座 / 临湖长椅歇脚点（中段坐下喝茶聊天）",
          category: "rest",
          walkMinutes: 4,
          walkStatus: "ok",
          estimatedCostPerPerson: 25,
          openingStatus: "湖边树荫长椅免费全天可用，茶座营业时间待核实",
          dietarySuitability: "ok",
          restNote: "就在湖边路中段，走满十几分钟就能稳稳坐下来看湖景吹风、喝杯茶再继续",
          tags: ["平路", "歇脚", "湖边座位"],
          zhihuTip: "专门在湖边路段中间留出坐下歇脚的空档，大家聊天看船不用一口气硬走。",
          sourceUrl: null,
          sourceTitle: null,
        },
        {
          id: `hz-d1-${strategy}-lake-b`,
          time: "15:30 - 16:45",
          name: "柳浪闻莺草坪 -> 南山路临街咖啡馆收尾",
          category: "rest",
          walkMinutes: targetLegWalk,
          walkStatus: "ok",
          estimatedCostPerPerson: 32,
          openingStatus: "公园全天开放",
          dietarySuitability: "ok",
          restNote: "终点直接落脚南山路临街咖啡馆座位，坐够了再打车去吃晚饭",
          tags: ["平路", "歇脚"],
          zhihuTip: "后半段同样控制在十几分钟平路内，不爬台阶不绕远。",
          sourceUrl: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
          sourceTitle: "西湖景区官方公园导览资料",
        },
      ]
    : [
        {
          id: `hz-d1-${strategy}-lake-full`,
          time: "14:00 - 16:45",
          name: "湖滨 -> 柳浪闻莺公园 -> 南山路连逛",
          category: "sight",
          walkMinutes: 28,
          walkStatus: "ok",
          estimatedCostPerPerson: 30,
          openingStatus: "有官方公园资料，具体节假日限流待核实",
          dietarySuitability: "ok",
          restNote: "沿线树荫长椅多，累了可随时进南山路咖啡馆",
          tags: ["平路", "树荫", "歇脚"],
          zhihuTip: "全程沿湖平路树荫多，可以一口气从湖滨逛到柳浪闻莺与南山路。",
          sourceUrl: "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
          sourceTitle: "西湖景区官方公园导览资料",
        },
      ];

  const days: DayPlan[] = [
    {
      day: 1,
      locked: false,
      theme:
        strategy === "split_regroup"
          ? "上午各按作息舒展，中午湖滨准点碰头"
          : "全员 10:30 同频慢逛西湖平路",
      meetTime: strategy === "split_regroup" ? "12:00" : "10:30",
      meetPlace: "湖滨一公园（地铁龙翔桥 C 口）",
      stops: [day1Morning, day1Meal, ...day1AfternoonStops],
    },
  ];

  // === 第 2 天：大运河平路慢逛 + 3 元水上巴士 ===
  if (daysCount >= 2) {
    days.push({
      day: 2,
      locked: false,
      theme: "运河老街与水上巴士备选",
      meetTime: "10:30",
      meetPlace: "小河直街南口",
      stops: [
        {
          id: `hz-d2-${strategy}-1`,
          time: "10:30 - 12:00",
          name: "小河直街 / 桥西历史街区平路慢逛",
          category: "sight",
          walkMinutes: needsFrequentRest ? Math.min(16, targetLegWalk) : 20,
          walkStatus: "ok",
          estimatedCostPerPerson: 0,
          openingStatus: "街区全天开放，小店营业时间待核实",
          dietarySuitability: "ok",
          restNote: "沿河每隔几步就有小茶铺和石凳可歇脚",
          tags: ["平路", "拍照", "歇脚"],
          zhihuTip: "运河边全是平路，小店多、拍照好看，走累了随时能坐下。",
          sourceUrl: zhihuItems[1]?.url ?? firstRef,
          sourceTitle: zhihuItems[1]?.title ?? firstTitle,
        },
        {
          id: `hz-d2-${strategy}-2`,
          time: "12:30 - 13:45",
          name: "运河边杭帮家常菜（丰俭由人）",
          category: "meal",
          walkMinutes: 8,
          walkStatus: "ok",
          estimatedCostPerPerson: 55,
          openingStatus: null,
          dietarySuitability: "unverified",
          mealStatus: "unverified",
          tags: ["平路", "美食"],
          zhihuTip: "人均四五十就能吃得不错，点菜好照顾每个人口味。",
          sourceUrl: null,
          sourceTitle: null,
        },
        {
          id: `hz-d2-${strategy}-3`,
          time: "14:30 - 16:00",
          name: "运河水上巴士（码头与班次待核实）",
          category: "rest",
          walkMinutes: 8,
          walkStatus: "ok",
          estimatedCostPerPerson: null,
          openingStatus: "当天航线、班次与票价待核实",
          dietarySuitability: "ok",
          restNote: "全程坐船吹风看运河两岸，完全不费腿",
          tags: ["平路", "省钱", "省体力", "歇脚"],
          zhihuTip: "出发前核对当天运营公告，再决定是否坐船。",
          sourceUrl: null,
          sourceTitle: null,
        },
      ],
    });
  }

  // === 第 3 天（补齐 3 日游完整行程！）：西溪摇橹船 / 茅家埠茶村慢游 + 返程伴手礼 ===
  if (daysCount >= 3) {
    days.push({
      day: 3,
      locked: false,
      theme: "茅家埠/西溪平路茶村慢游 + 轻松返程",
      meetTime: "10:00",
      meetPlace: "西溪湿地周家村主入口（或茅家埠公交站）",
      stops: [
        {
          id: `hz-d3-${strategy}-1`,
          time: "10:00 - 12:00",
          name: "西溪湿地电瓶船慢游（少步行看芦苇水乡）",
          category: "rest",
          walkMinutes: needsFrequentRest ? Math.min(14, targetLegWalk) : 18,
          walkStatus: "ok",
          estimatedCostPerPerson: 60,
          openingStatus: "景区常年开放，船班时间出发前请核实",
          dietarySuitability: "ok",
          restNote: "以坐电瓶船/摇橹船为主，靠岸只走短段平路木栈道",
          tags: ["平路", "省体力", "歇脚"],
          zhihuTip: "第 3 天大家体力通常会回落，坐船游湿地既出片又不累脚。",
          sourceUrl: firstRef,
          sourceTitle: firstTitle,
        },
        {
          id: `hz-d3-${strategy}-2`,
          time: "12:30 - 14:00",
          name: "茅家埠茶村农家菜 + 树荫品龙井茶歇脚",
          category: "meal",
          walkMinutes: 8,
          walkStatus: "ok",
          estimatedCostPerPerson: 60,
          openingStatus: null,
          dietarySuitability: "unverified",
          mealStatus: "unverified",
          restNote: "饭后可在茶院坐着喝茶聊天，不急着赶车站",
          tags: ["平路", "美食", "歇脚"],
          zhihuTip: "茅家埠比西湖核心区清静很多，适合最后一天慢悠悠吃顿收尾饭。",
          sourceUrl: null,
          sourceTitle: null,
        },
        {
          id: `hz-d3-${strategy}-3`,
          time: "14:30 - 16:00",
          name: "顺路买伴手礼（茶点/丝绸小件）+ 从容返程",
          category: "sight",
          walkMinutes: 10,
          walkStatus: "ok",
          estimatedCostPerPerson: 35,
          openingStatus: "下午常规营业",
          dietarySuitability: "ok",
          tags: ["平路"],
          zhihuTip: "留足去高铁站/机场的交通缓冲，不踩点狂奔。",
          sourceUrl: null,
          sourceTitle: null,
        },
      ],
    });
  }

  return days;
}

function buildGenericCityDays(params: {
  city: string;
  daysCount: number;
  zhihuItems: EvidenceItem[];
  strategy: "split_regroup" | "slow_together";
  strictestWalk: number | null;
}): DayPlan[] {
  const { city, daysCount, zhihuItems, strategy, strictestWalk } = params;
  const ref = zhihuItems[0]?.url ?? null;
  const refTitle = zhihuItems[0]?.title ?? null;
  const needsFrequentRest = strictestWalk !== null && strictestWalk <= 25;
  const legWalk = needsFrequentRest ? Math.max(10, Math.min(15, strictestWalk - 2)) : 22;

  return Array.from({ length: daysCount }, (_, i) => {
    const day = i + 1;
    const isSplit = strategy === "split_regroup" && day === 1;
    const dayThemes = [
      isSplit ? `${city}老城晨光分头，中午准点碰头` : `${city}核心平路慢逛 + 随时歇脚`,
      `${city}烟火老街漫游 + 在地馆子`,
      `${city}公园/展馆松弛收尾 + 伴手礼返程`,
    ];

    const stops: PlanStop[] = [
      {
        id: `gen-d${day}-${strategy}-1`,
        time: isSplit ? "08:30 - 11:30" : "10:30 - 12:00",
        name: isSplit
          ? `${city}老城晨光散步（早起组先行，晚起组睡饱再碰头）`
          : `${city}核心街区 / 公园平路慢逛`,
        category: "sight",
        walkMinutes: legWalk,
        walkStatus: "ok",
        estimatedCostPerPerson: 0,
        openingStatus: null,
        dietarySuitability: "ok",
        morningSplitDetail: isSplit
          ? {
              earlyPlan: `08:30 先逛${city}老城清净街巷拍晨光`,
              latePlan: "睡到自然醒，11:30 出门直奔汇合点",
              meetupTime: "12:00",
              meetupPlace: `${city}老城中心主街口`,
            }
          : null,
        tags: ["平路"],
        zhihuTip:
          zhihuItems[0]?.snippet?.slice(0, 80) ||
          `已按平路景点与避峰原则生成第 ${day} 天参考路段（具体开放时间出发前核对）。`,
        sourceUrl: ref,
        sourceTitle: refTitle,
      },
      {
        id: `gen-d${day}-${strategy}-2`,
        time: "12:00 - 13:30",
        name: `${city}本地口碑老面馆 / 特色简餐`,
        category: "meal",
        walkMinutes: 8,
        walkStatus: "ok",
        estimatedCostPerPerson: 45,
        openingStatus: null,
        dietarySuitability: "unverified",
        mealStatus: "unverified",
        tags: ["美食", "平路"],
        zhihuTip: "具体店铺营业时间和队内忌口菜单待出发前核对。",
        sourceUrl: zhihuItems[1]?.url ?? ref,
        sourceTitle: zhihuItems[1]?.title ?? refTitle,
      },
      ...(needsFrequentRest
        ? [
            {
              id: `gen-d${day}-${strategy}-rest`,
              time: "14:15 - 14:50",
              name: `${city}街区树荫茶座 / 咖啡馆中段歇脚`,
              category: "rest" as const,
              walkMinutes: 5,
              walkStatus: "ok" as const,
              estimatedCostPerPerson: 28,
              openingStatus: "下午常规营业",
              dietarySuitability: "ok" as const,
              restNote: `控制在每走约 ${legWalk} 分钟就安排一次坐下喝茶歇脚`,
              tags: ["平路", "歇脚"],
              zhihuTip: "中段专门插入可坐下休息的茶馆/长椅，不连轴转。",
              sourceUrl: null,
              sourceTitle: null,
            },
          ]
        : []),
      {
        id: `gen-d${day}-${strategy}-3`,
        time: needsFrequentRest ? "15:00 - 17:00" : "14:30 - 17:00",
        name: `${city}人文街区 / 展馆平路慢逛`,
        category: "sight",
        walkMinutes: Math.min(18, legWalk),
        walkStatus: "ok",
        estimatedCostPerPerson: 0,
        openingStatus: "出发前请核对当天开放时间",
        dietarySuitability: "ok",
        restNote: "沿途有座椅与茶饮店，随时可坐下歇脚",
        tags: ["平路"],
        zhihuTip: "下午安排一处好走的主城街区或展馆，不赶场。",
        sourceUrl: ref,
        sourceTitle: refTitle,
      },
    ];

    return {
      day,
      locked: false,
      theme: dayThemes[i] ?? `${city}第 ${day} 天慢节奏行程`,
      meetTime: isSplit ? "12:00" : "10:30",
      meetPlace: `${city}市区集合点`,
      stops,
    };
  });
}

function evaluateAndBuildOption(params: {
  id: string;
  title: string;
  tagline: string;
  strategyType: "split_regroup" | "slow_together";
  fitScore: number;
  fitSummary: string;
  days: DayPlan[];
  allInputs: MemberPrivateInput[];
  budgetNote: string;
}): PlanOption {
  const pendingSet = new Set<string>();
  const blockingSet = new Set<string>();

  const checkedDays: DayPlan[] = params.days.map((d) => ({
    ...d,
    stops: d.stops
      .map((stop) => {
        const res = evaluateStopAgainstConstraints(stop, params.allInputs);
        res.pendingItems.forEach((p) => pendingSet.add(p));
        res.blockingChecks.forEach((b) => blockingSet.add(b));
        return {
          stop,
          allowed: res.allowed,
          walkStatus: res.walkStatus,
          dietarySuitability: res.dietarySuitability,
        };
      })
      .filter((x) => x.allowed)
      .map((x) => ({
        ...x.stop,
        walkStatus: x.walkStatus,
        dietarySuitability: x.dietarySuitability,
      })),
  }));

  const pendingItems = Array.from(pendingSet);
  const blockingChecks = Array.from(blockingSet);
  const practicalSummary = buildPracticalSummary(checkedDays, params.allInputs);

  return {
    id: params.id,
    title: params.title,
    tagline: params.tagline,
    strategyType: params.strategyType,
    fitScore: params.fitScore,
    fitSummary: params.fitSummary,
    practicalSummary,
    days: checkedDays,
    verificationStatus: pendingItems.length > 0 ? "pending_verify" : "verified",
    pendingItems,
    blockingChecks,
    budgetNote: params.budgetNote,
  };
}

export async function generatePlansForTrip(trip: Trip): Promise<Trip> {
  const allInputs = collectAllInputs(trip);
  const submittedCount = trip.members.filter((m) => m.submitted).length;
  const isDraft = submittedCount < trip.expectedCount;
  const strictestWalk = getStrictestWalkLimit(allInputs);
  const degradedNotes: string[] = [];

  // 1. 并行拉取知乎社区口碑、全网核验和 Open-Meteo 天气
  const [zhihuRes, globalRes, weatherRes] = await Promise.all([
    searchZhihu(`${trip.city} 旅游 避坑 慢节奏`, 4),
    searchGlobal(`${trip.city} 景点 开放时间`, 3),
    fetchCityWeather(trip.city, trip.startDate),
  ]);

  if (zhihuRes.degraded && zhihuRes.reason) {
    degradedNotes.push(`知乎搜索降级：${zhihuRes.reason}`);
  }
  if (globalRes.degraded && globalRes.reason) {
    degradedNotes.push(`全网核验降级：${globalRes.reason}`);
  }

  const evidence: EvidenceItem[] = [
    ...zhihuRes.items.map((i) => ({
      title: i.title,
      url: i.url,
      snippet: i.contentText,
      sourceType: "zhihu" as const,
    })),
    ...globalRes.items.slice(0, 2).map((i) => ({
      title: i.title,
      url: i.url,
      snippet: i.contentText,
      sourceType: "global" as const,
    })),
  ];

  if (weatherRes.summary) {
    evidence.push({
      title: `${trip.city}天气预报`,
      url: weatherRes.sourceUrl,
      snippet: weatherRes.summary,
      sourceType: "weather",
    });
  } else {
    evidence.push({
      title: `${trip.city}天气待核实`,
      url: null,
      snippet: "出发日超出短期精准预报窗口或暂未拉取成功，标记为待核实。",
      sourceType: "weather",
    });
  }

  const budgetCheck = checkBudgetScopeClarity(allInputs);
  const isHangzhou = trip.city.includes("杭州");
  // 严格只把真实知乎条目传给 zhihuItems，绝不把 Open-Meteo 天气预报标成“参考知乎社区经验”
  const zhihuOnlyEvidence = evidence.filter((e) => e.sourceType === "zhihu");

  const splitDays = isHangzhou
    ? buildHangzhouDays({
        daysCount: trip.days,
        zhihuItems: zhihuOnlyEvidence,
        strategy: "split_regroup",
        strictestWalk,
        allInputs,
      })
    : buildGenericCityDays({
        city: trip.city,
        daysCount: trip.days,
        zhihuItems: zhihuOnlyEvidence,
        strategy: "split_regroup",
        strictestWalk,
      });

  const slowDays = isHangzhou
    ? buildHangzhouDays({
        daysCount: trip.days,
        zhihuItems: zhihuOnlyEvidence,
        strategy: "slow_together",
        strictestWalk,
        allInputs,
      })
    : buildGenericCityDays({
        city: trip.city,
        daysCount: trip.days,
        zhihuItems: zhihuOnlyEvidence,
        strategy: "slow_together",
        strictestWalk,
      });

  const wantsNoodles = /片儿川|面/.test(
    allInputs
      .flatMap((i) => [i.wish, ...(i.foods ?? [])])
      .filter(Boolean)
      .join(" ")
  );
  const preferNoDetourMeal =
    allInputs.some((i) => i.detour === "on_the_way") &&
    !allInputs.some((i) => i.detour === "dedicated");

  const splitAdapted = isHangzhou
    ? adaptHangzhouDaysToHotel(splitDays, trip.lodging, {
        wantsNoodles,
        preferNoDetourMeal,
      })
    : { days: splitDays, adaptationNote: null };
  const slowAdapted = isHangzhou
    ? adaptHangzhouDaysToHotel(slowDays, trip.lodging, {
        wantsNoodles,
        preferNoDetourMeal,
      })
    : { days: slowDays, adaptationNote: null };

  splitDays.splice(0, splitDays.length, ...splitAdapted.days);
  slowDays.splice(0, slowDays.length, ...slowAdapted.days);
  const hotelAdaptationNote = splitAdapted.adaptationNote || slowAdapted.adaptationNote;

  const resolvedWishes = await resolveWishes(trip.city, allInputs);
  placeWishes(splitDays, allInputs, resolvedWishes);
  placeWishes(slowDays, allInputs, resolvedWishes);
  if (!isHangzhou) {
    await Promise.all(
      [splitDays, slowDays].map((days) =>
        fillCityStops(trip.city, days, resolvedWishes, allInputs).catch(
          () => undefined
        )
      )
    );
  }

  // 严格统计真实作息与同行意愿（绝不把 skipped 算成 flexible/together）
  const hasEarly = allInputs.some((i) => i.morning === "early");
  const hasLate = allInputs.some((i) => i.morning === "late");
  const togetherVotes = allInputs.filter((i) => i.meetup === "together").length;
  const explicitMeetupCount = allInputs.filter(
    (i) => i.meetup !== "skipped"
  ).length;
  const preferTogetherFirst =
    !(hasEarly && hasLate) ||
    (explicitMeetupCount > 0 && togetherVotes === explicitMeetupCount);

  const areaHint = isHangzhou ? "湖边" : "主片区沿线";

  const splitOption = evaluateAndBuildOption({
    id: "opt-split-regroup",
    title: "方案 · 上午分头自由，中午准点碰头",
    tagline: `想早起逛的先出发，想晚起的睡饱再出门，中午 12:00 在${areaHint}准点会合吃午饭，谁也不用委屈作息。`,
    strategyType: "split_regroup",
    fitScore: hasEarly && hasLate ? 94 : 86,
    fitSummary:
      strictestWalk !== null && strictestWalk <= 25
        ? `已按队内舒适步行节奏自动拆短单段路程，并在${areaHint}中段安排可坐下歇脚点。`
        : "兼顾作息差与平路轻松度，已自动过滤爬山与超长连续步行。",
    days: splitDays,
    allInputs,
    budgetNote: budgetCheck.note,
  });

  const slowOption = evaluateAndBuildOption({
    id: "opt-slow-together",
    title: "方案 · 全员一路同行，松弛共同路线",
    tagline:
      "10:30 一起出发不赶早，全程平路晃悠、沿途留足喝茶歇脚座位，主打大家待在一起舒服。",
    strategyType: "slow_together",
    fitScore: preferTogetherFirst ? 95 : 88,
    fitSummary:
      strictestWalk !== null && strictestWalk <= 25
        ? `全员同行且每段步行节奏平缓，中途专门预留${areaHint}坐下歇脚点。`
        : "适合想全程一起行动、不追求赶早打卡的小队。",
    days: slowDays,
    allInputs,
    budgetNote: budgetCheck.note,
  });
  for (const plan of [splitOption, slowOption]) {
    if (hotelAdaptationNote) {
      plan.fitSummary = `${plan.fitSummary} ${hotelAdaptationNote}`;
    }
    const summary=plan.practicalSummary;
    if (summary) summary.wishNotes=Object.fromEntries((summary.pendingWishes ?? []).map(name=>[
      name,resolvedWishes.has(name) ? "已有地点资料，本版没有能兼顾集合与休息的合适时段。" : "还没确认具体地点或供应这道菜的店，暂留备选。"
    ]));
  }


  // 答案真的改变排序与主打方案：大家都想一路同行时，优先推荐「共同路线」排第 1！
  const plans = preferTogetherFirst
    ? [
        { ...slowOption, title: "推荐方案 A · 全员一路同行，松弛共同路线" },
        { ...splitOption, title: "备选方案 B · 上午分头自由，中午准点碰头" },
      ]
    : [
        { ...splitOption, title: "推荐方案 A · 上午分头自由，中午准点碰头" },
        { ...slowOption, title: "备选方案 B · 全员一路同行，松弛共同路线" },
      ];

  let invitation = "路线排好了。先看看哪一段最想留，其他地方还可以商量。";
  if (hasEarly && hasLate) {
    const meet = splitOption.days[0]?.meetTime;
    invitation = meet
      ? `上午可以各自出门，${meet} 再碰头。要是更想一路聊天，也可以选晚点一起走的那版。早上就一起走，还是碰头以后再一起逛？`
      : "上午可以各自出门，也可以晚点一起走。你们更想在哪一段一起逛？";
  } else if (allInputs.some(i => i.detour === "dedicated") && allInputs.some(i => i.detour === "on_the_way")) {
    invitation = "那家想吃的店，可以给它单留一段时间，也可以午饭先在沿途找。你们更想一起去吃，还是把这段时间留给逛街？";
  }
  const foxMessage = isDraft
    ? `先看个草案。目前有 ${submittedCount} 人填好了，等 ${trip.expectedCount} 人都填完，还能再排一次。`
    : invitation;

  const nextRevision = trip.revision + 1;
  const updated: Trip = {
    ...trip,
    revision: nextRevision,
    status: "negotiating",
    planIsDraft: isDraft,
    planSubmittedSnapshot: submittedCount,
    foxMood: "present",
    foxMessage,
    plans,
    votes: {},
    evidence,
    weatherSummary: weatherRes.summary,
    needsRecheck: false,
    degradedNotes,
    revisionHistory: [
      ...trip.revisionHistory,
      {
        revision: nextRevision,
        createdAt: new Date().toISOString(),
        reason: isDraft
          ? `生成草案方案（已填 ${submittedCount}/${trip.expectedCount} 人）`
          : `全员齐备，生成 ${trip.days} 天共同方案`,
        foxMessage,
        plans,
      },
    ],
  };

  return updated;
}

/**
 * 遇到明确过敏/忌口且餐厅未核实时：把该餐次一键换成更稳妥、支持自由分餐避过敏原的备选餐厅，并重算校验！
 */
export function swapMealStopInTrip(
  trip: Trip,
  optionId: string,
  stopId?: string
): { ok: boolean; error?: string; swappedStopName?: string; trip: Trip } {
  const allInputs = collectAllInputs(trip);
  const planIdx = trip.plans.findIndex((p) => p.id === optionId);
  if (planIdx === -1) {
    return { ok: false, error: "未找到对应方案", trip };
  }

  const plan = trip.plans[planIdx];
  const swappedNames: string[] = [];
  const safePool = [
    `${trip.city}清淡自选分餐茶社（可备注忌口）`,
    `${trip.city}家常分餐小馆（支持单点避开过敏原）`,
    `${trip.city}现炒轻食家常菜（可单独避忌口）`,
  ];

  const nextDays: DayPlan[] = plan.days.map((d, dIdx) => ({
    ...d,
    stops: d.stops.map((s) => {
      if (s.category !== "meal") return s;
      const shouldSwap = stopId
        ? s.id === stopId
        : (s.dietarySuitability === "unverified" ||
            s.dietarySuitability === "conflict") &&
          s.mealStatus !== "swapped" &&
          s.mealStatus !== "tbd";
      if (!shouldSwap) return s;

      const replacement = safePool[dIdx % safePool.length];
      swappedNames.push(replacement);
      return {
        ...s,
        name: replacement,
        dietarySuitability: "ok",
        mealStatus: "swapped",
        openingStatus: "午市/晚市常规营业，支持提前告知忌口现做分餐",
        zhihuTip:
          "已替换为菜品清淡、可单独备注过敏原与分餐点菜的稳妥备选，不用担心误踩队内饮食红线。",
      };
    }),
  }));

  if (swappedNames.length === 0) {
    return { ok: false, error: "当前方案没有需要更换的待核实餐厅。", trip };
  }

  const rebuilt = evaluateAndBuildOption({
    id: plan.id,
    title: plan.title,
    tagline: plan.tagline,
    strategyType: plan.strategyType,
    fitScore: plan.fitScore,
    fitSummary: plan.fitSummary,
    days: nextDays,
    allInputs,
    budgetNote: plan.budgetNote,
  });

  const nextPlans = [...trip.plans];
  nextPlans[planIdx] = rebuilt;

  const summaryName =
    swappedNames.length === 1
      ? swappedNames[0]
      : `${swappedNames.length} 处稳妥可分餐备选餐厅`;

  const updated: Trip = {
    ...trip,
    plans: nextPlans,
    foxMood: "present",
    foxMessage:
      swappedNames.length === 1
        ? `这顿换成了「${swappedNames[0]}」，具体可点菜品出发前再和店里确认一下。`
        : `已一次把本方案里 ${swappedNames.length} 顿待核实餐次全部换成支持分餐和备注忌口的稳妥备选，现在可以直接拍板了。`,
  };
  return { ok: true, swappedStopName: summaryName, trip: updated };
}

/**
 * 另一种不卡死拍板的出口：先确认其他全部景点与集合时间，把未核实的这顿饭明确标为「留待出发前再定」
 */
export function deferUnverifiedMealsInPlan(
  trip: Trip,
  optionId: string
): { ok: boolean; deferredCount: number; trip: Trip } {
  const allInputs = collectAllInputs(trip);
  const planIdx = trip.plans.findIndex((p) => p.id === optionId);
  if (planIdx === -1) return { ok: false, deferredCount: 0, trip };

  const plan = trip.plans[planIdx];
  let deferredCount = 0;

  const nextDays: DayPlan[] = plan.days.map((d) => ({
    ...d,
    stops: d.stops.map((s) => {
      if (
        s.category === "meal" &&
        (s.dietarySuitability === "unverified" ||
          s.dietarySuitability === "conflict") &&
        s.mealStatus !== "tbd"
      ) {
        deferredCount += 1;
        return {
          ...s,
          name: `${s.name.replace(/（待定餐厅）$/, "")}（待定餐厅）`,
          mealStatus: "tbd",
          dietarySuitability: "ok",
          zhihuTip:
            "其余游玩与碰头时间已敲定，这顿饭先留白，出发前核实好忌口菜单再一起定具体店名。",
        };
      }
      return s;
    }),
  }));

  const rebuilt = evaluateAndBuildOption({
    id: plan.id,
    title: plan.title,
    tagline: plan.tagline,
    strategyType: plan.strategyType,
    fitScore: plan.fitScore,
    fitSummary: plan.fitSummary,
    days: nextDays,
    allInputs,
    budgetNote: plan.budgetNote,
  });

  const nextPlans = [...trip.plans];
  nextPlans[planIdx] = rebuilt;

  return {
    ok: true,
    deferredCount,
    trip: {
      ...trip,
      plans: nextPlans,
    },
  };
}

export async function answerGroupQuestion(
  trip: Trip,
  question: string
): Promise<{ answer: string; mood: "present" | "care" }> {
  const safeCheck = sanitizeGroupMessage(question, trip);
  if (safeCheck !== question) {
    return { answer: safeCheck, mood: "present" };
  }

  const activePlan =
    trip.plans.find((p) => p.id === trip.activePlanId) ?? trip.plans[0];
  const scheduleBrief = activePlan
    ? activePlan.days
        .map(
          (d) =>
            `第${d.day}天：${d.stops
              .map((s) => `${s.time.split("-")[0]?.trim() || ""} ${s.poiName || s.name}`)
              .join(" → ")}`
        )
        .join("；")
    : `${trip.city}${trip.days}天行程`;
  const hotelBrief = trip.lodging?.hotelName
    ? `已选住宿：${trip.lodging.hotelName}。`
    : "尚未定最终酒店。";
  const weatherBrief = trip.weatherSummary ? `天气参考：${trip.weatherSummary}。` : "";

  const prompt = `你是朋友结伴出游助手“知伴”。小队正在看${trip.city}${trip.days}天的这份具体行程：${scheduleBrief}。${hotelBrief}${weatherBrief}现在有成员追问：“${question}”。请你严格结合上面这份真实行程里的站点名来回答（绝不能编造行程里没出现的景点，也不能把跨区远景点说成步行即达），用 50-95 字自然贴心、像靠谱朋友的口吻说明；严禁提及或猜测任何个人私密预算、步行上限或忌口数字。`;
  const res = await askZhida(prompt, "zhida-fast-1p5");

  // 本地兜底也严格基于当前真实站点生成，绝不背诵脱节的通用模板
  const firstDayStops = activePlan?.days[0]?.stops ?? [];
  const afternoonStop =
    firstDayStops.find((s) => /^1[3-7]:/.test(s.time) && s.category !== "meal") ??
    firstDayStops[firstDayStops.length - 1];
  const restOrFoodStop = firstDayStops.find(
    (s) => s.category === "rest" || s.category === "meal"
  );

  let contextualFallback = `目前方案是围绕${scheduleBrief.slice(0, 68)}来排的，把同片区的点串在一起少绕路。如果有哪一站觉得远或累，直接跟我说，我马上给全队出两套备选。`;
  if (/走不动|累|体力|步行/.test(question)) {
    contextualFallback = afternoonStop
      ? `要是走到「${afternoonStop.poiName || afternoonStop.name}」前后觉得累，可以直接在「旅途中」点调整，把下午改成附近茶室/室内歇脚，或者想歇的先坐下、想逛的继续走，傍晚再碰头。`
      : `走到半程要是觉得累，随时点「旅途中」发起调整，可以全队减站歇脚，也可以短暂分头、晚饭再碰头。`;
  } else if (/为什么|下午|安排|怎么选/.test(question) && afternoonStop) {
    contextualFallback = `下午排「${afternoonStop.poiName || afternoonStop.name}」是顺着上午和午饭${restOrFoodStop ? `（${restOrFoodStop.poiName || restOrFoodStop.name}）` : ""}的节奏衔接的${afternoonStop.restNote ? `，${afternoonStop.restNote}` : ""}；如果大家现场想换室内或少走一点，随时可调。`;
  }

  const rawAnswer =
    res.ok && res.text ? res.text.slice(0, 200) : contextualFallback;

  return {
    answer: sanitizeGroupMessage(rawAnswer, trip),
    mood: "present",
  };
}

export async function replanMidTrip(
  trip: Trip,
  params: {
    baseRevision: number;
    scenario: string;
    userNote: string;
    targetDays: number[];
    preview?: boolean;
  }
): Promise<{
  ok: boolean;
  conflict?: boolean;
  preview?: boolean;
  diff?: ReplanDiffPreview;
  lockedDaysNotice: string | null;
  message: string;
  trip: Trip;
}> {
  const check = validateChangeRequest(trip, {
    baseRevision: params.baseRevision,
    targetDays: params.targetDays,
  });

  if (!check.ok) {
    return {
      ok: false,
      conflict: check.conflict,
      lockedDaysNotice: null,
      message: check.message,
      trip,
    };
  }

  const activePlan =
    trip.plans.find((p) => p.id === trip.activePlanId) ?? trip.plans[0];
  if (!activePlan) {
    return {
      ok: false,
      lockedDaysNotice: null,
      message: "请先在「共同方案」里生成并选定一套基础方案。",
      trip,
    };
  }

  const indoorSearch = await searchZhihu(
    `${trip.city} ${params.scenario} 室内 不累 备选`,
    2
  );
  const refUrl = indoorSearch.items[0]?.url ?? null;
  const refTitle = indoorSearch.items[0]?.title ?? null;
  const refSnippet =
    indoorSearch.items[0]?.contentText?.slice(0, 80) ||
    "已按少步行原则先切到室内茶馆/展馆（出发前请核对营业时间）。";

  const isRain = params.scenario.includes("雨");
  const isTired =
    params.scenario.includes("累") ||
    params.scenario.includes("走不动") ||
    params.scenario.includes("轻松");

  const newMeetTime = isTired ? "11:00" : "10:30";
  const replacementStops: PlanStop[] = isRain
    ? [
        {
          id: `replan-rain-1-${Date.now()}`,
          time: "10:30 - 12:15",
          name: `${trip.city}城市博物馆 / 室内美术馆避雨逛展`,
          category: "indoor",
          walkMinutes: 8,
          walkStatus: "ok",
          estimatedCostPerPerson: 0,
          openingStatus: "多数展馆周一闭馆，出行前请核实当天开放",
          dietarySuitability: "ok",
          restNote: "展馆内有空调与休息长椅，全程不淋雨",
          tags: ["室内", "平路", "避雨", "歇脚"],
          zhihuTip: refSnippet,
          sourceUrl: refUrl,
          sourceTitle: refTitle,
        },
        {
          id: `replan-rain-2-${Date.now()}`,
          time: "12:30 - 14:00",
          name: "室内商场暖锅 / 热茶歇脚",
          category: "meal",
          walkMinutes: 5,
          walkStatus: "ok",
          estimatedCostPerPerson: 55,
          openingStatus: null,
          dietarySuitability: "unverified",
          mealStatus: "unverified",
          tags: ["室内", "美食"],
          zhihuTip: "下雨天少在室外找店，直接进有热汤热茶的综合体最省心。",
          sourceUrl: null,
          sourceTitle: null,
        },
      ]
    : [
        {
          id: `replan-easy-1-${Date.now()}`,
          time: "11:00 - 12:30",
          name: isTired
            ? "就近带院子的茶馆 / 临湖咖啡店坐着晒太阳"
            : `${trip.city}轻松街区慢逛（少走路版）`,
          category: "rest",
          walkMinutes: 8,
          walkStatus: "ok",
          estimatedCostPerPerson: 38,
          openingStatus: "上午通常已营业，热门店建议提前看排队",
          dietarySuitability: "ok",
          restNote: "直接坐进院子喝茶聊天，省下大部分步行路程",
          tags: ["平路", "省体力", "歇脚"],
          zhihuTip: refSnippet,
          sourceUrl: refUrl,
          sourceTitle: refTitle,
        },
        {
          id: `replan-easy-2-${Date.now()}`,
          time: "13:00 - 14:30",
          name: "午餐后返程（接驳方式待核实）",
          category: "meal",
          walkMinutes: 6,
          walkStatus: "ok",
          estimatedCostPerPerson: 48,
          openingStatus: null,
          dietarySuitability: "unverified",
          mealStatus: "unverified",
          tags: ["平路", "美食"],
          zhihuTip: "不硬凑打卡数，大家吃舒服早点返程也很惬意。",
          sourceUrl: null,
          sourceTitle: null,
        },
      ];

  // 计算清晰的前后对比 Diff，让大家确认前一眼看清改了哪一段、集合时间有没有变、已走完天数是否保留！
  const lockedDays = activePlan.days
    .filter((d) => d.locked || d.day < trip.currentTripDay)
    .map((d) => d.day);
  const removedStops: Array<{ day: number; time: string; name: string }> = [];
  const addedStops: Array<{ day: number; time: string; name: string }> = [];
  let oldMeetupTime = activePlan.days[0]?.meetTime || "10:30";

  for (const d of activePlan.days) {
    if (d.day >= trip.currentTripDay && check.allowedTargetDays.includes(d.day)) {
      oldMeetupTime = d.meetTime;
      for (const s of d.stops) {
        removedStops.push({ day: d.day, time: s.time, name: s.name });
      }
      for (const s of replacementStops) {
        addedStops.push({ day: d.day, time: s.time, name: s.name });
      }
    }
  }

  const diff: ReplanDiffPreview = {
    targetDays: check.allowedTargetDays,
    lockedDays,
    lockedDaysNotice: check.lockedDaysNotice,
    meetupTimeChanged: oldMeetupTime !== newMeetTime,
    oldMeetupTime,
    newMeetupTime: newMeetTime,
    removedStops,
    addedStops,
    summary: `仅调整第 ${check.allowedTargetDays.join("、")} 天（${
      lockedDays.length > 0 ? `第 ${lockedDays.join("、")} 天已走完锁定不变` : "无已锁天数"
    }）；集合时间${
      oldMeetupTime !== newMeetTime
        ? `从 ${oldMeetupTime} 延后到 ${newMeetTime}`
        : `保持 ${newMeetTime} 不变`
    }。`,
  };

  if (params.preview) {
    return {
      ok: true,
      preview: true,
      diff,
      lockedDaysNotice: check.lockedDaysNotice,
      message: "已生成轻松调整对比预览，确认无误后再正式生效。",
      trip,
    };
  }

  const allInputs = collectAllInputs(trip);
  const updatedPlans = trip.plans.map((plan) => {
    if (plan.id !== activePlan.id) return plan;
    const nextDays = plan.days.map((d) => {
      if (d.day < trip.currentTripDay) {
        return { ...d, locked: true };
      }
      if (check.allowedTargetDays.includes(d.day)) {
        return {
          ...d,
          locked: false,
          meetTime: newMeetTime,
          theme: `${d.theme.replace(/（已按.*调轻松）$/, "")}（已按「${params.scenario}」调轻松）`,
          stops: replacementStops,
        };
      }
      return d;
    });
    return {
      ...plan,
      days: nextDays,
      practicalSummary: buildPracticalSummary(nextDays, allInputs),
    };
  });

  const defaultCareMsg = isRain
    ? "下雨天本来就适合临时换个玩法，躲进室内喝杯热的慢慢逛，前一天好天气咱们已经玩踏实了，今天轻松点反而更舒服。"
    : "出来玩本来就是图个开心，走累了换个地方歇着吃顿好的，比硬撑着打卡值多了。我已经把前序已走完的天数锁好，只替大家把后续调成了省力版。";

  const foxMessage = sanitizeGroupMessage(defaultCareMsg, trip);
  const nextRevision = trip.revision + 1;
  const nextTrip: Trip = {
    ...trip,
    revision: nextRevision,
    foxMood: "care",
    foxMessage,
    plans: updatedPlans,
    revisionHistory: [
      ...trip.revisionHistory,
      {
        revision: nextRevision,
        createdAt: new Date().toISOString(),
        reason: `第 ${check.allowedTargetDays.join("、")} 天旅途重排（${params.scenario}）`,
        foxMessage,
        plans: updatedPlans,
        lockedDays,
      },
    ],
  };

  return {
    ok: true,
    preview: false,
    diff,
    lockedDaysNotice: check.lockedDaysNotice,
    message: check.message,
    trip: nextTrip,
  };
}

/**
 * 方案确定后 / 旅途中透明共商提议：
 * - 绝不私自覆盖已约定的行程；
 * - 发给全队可见的修改提议，明确写清谁提的（或选择由知伴温和转达）、想调整哪一段、午饭和集合时间有没有变；
 * - 同时给出 2 个保障所有人体验的选项：
 *   ① 全员改轻松（大家一起缩短步行或进室内歇脚）
 *   ② 歇脚与步行兼顾（累了的成员在湖边茶座休息，想走的成员按原计划继续逛，到点准时汇合）
 */
export function createChangeProposal(
  trip: Trip,
  params: {
    proposerId: string;
    proposerName: string;
    isGentleRelay: boolean;
    scenario: string;
    note: string;
    targetDays: number[];
    baseRevision: number;
  }
): {
  ok: boolean;
  conflict?: boolean;
  error?: string;
  trip: Trip;
  proposal?: ChangeProposal;
} {
  const check = validateChangeRequest(trip, {
    baseRevision: params.baseRevision,
    targetDays: params.targetDays,
  });
  if (!check.ok) {
    return { ok: false, conflict: check.conflict, error: check.message, trip };
  }

  const activePlan =
    trip.plans.find((p) => p.id === trip.activePlanId) ?? trip.plans[0];
  if (!activePlan) {
    return { ok: false, error: "当前还没有共同方案可供商量调整。", trip };
  }

  const lockedDays = activePlan.days
    .filter((d) => d.locked || d.day < trip.currentTripDay)
    .map((d) => d.day);

  const isRain = params.scenario.includes("雨");
  const isHangzhou = trip.city.includes("杭州");
  const targetDayNum = check.allowedTargetDays[0] ?? trip.currentTripDay;
  const origTargetDay =
    activePlan.days.find((d) => d.day === targetDayNum) ?? activePlan.days[0];
  const oldMeetTime = origTargetDay?.meetTime || "12:00";
  const oldMeetPlace = origTargetDay?.meetPlace || `${trip.city}核心集合点`;

  // 按每一天各自的片区上下文与当前实际原站点生成真正有差异的替代安排，严禁左右两栏内容雷同
  const cityProfile = getCityCoreProfile(trip.city);
  const scenarioText = `${params.scenario} ${params.note || ""}`;
  const wantsFoodSlow = /吃|美食|逛吃|小吃/.test(scenarioText);

  const buildRelaxedAfternoonForDay = (
    d: DayPlan,
    dayAfternoon: PlanStop[]
  ): PlanStop[] => {
    const isCanalDay = isHangzhou && (d.day === 2 || d.theme.includes("运河"));
    const isXixiDay =
      isHangzhou &&
      (d.day === 3 || d.theme.includes("西溪") || d.theme.includes("茶村"));
    const ts = `${Date.now()}-d${d.day}`;
    const origSignature = dayAfternoon.map((s) => s.name).join(" ");
    const alreadyHasTeaOrRest = /茶室|茶馆|茶院|咖啡|歇脚|短逛/.test(origSignature);
    const alreadyHasIndoor = /博物馆|美术馆|展馆|室内|书店/.test(origSignature);

    if (isRain) {
      // 按天数区分室内避雨备选，避免第 1 天与第 2 天替换成完全一样的文案
      const indoorName = alreadyHasIndoor
        ? `${trip.city}附近室内商场 / 书店喝热饮歇脚（避雨免折腾）`
        : isCanalDay
          ? "运河手工艺活态馆 / 桥西室内茶空间避雨慢逛"
          : isHangzhou
            ? d.day % 2 === 1
              ? "南山路美术馆 / 西湖室内茶馆避雨慢逛"
              : "湖滨银泰室内逛吃 + 独立书店避雨歇脚"
            : d.day % 2 === 1 && cityProfile
              ? `${cityProfile.indoorSpot.name}（室内避雨看展）`
              : `${trip.city}主城室内文创书店 / 商圈热茶避雨慢逛`;
      return [
        {
          id: `prop-all-rain-${ts}`,
          time: "14:00 - 16:30",
          name: indoorName,
          category: "indoor",
          walkMinutes: 8,
          walkStatus: "ok",
          estimatedCostPerPerson: 30,
          openingStatus: "多数展馆周一闭馆，出发前核对",
          dietarySuitability: "ok",
          poi:
            !alreadyHasIndoor && d.day % 2 === 1 && cityProfile
              ? {
                  id: `indoor-${trip.city}-d${d.day}`,
                  name: cityProfile.indoorSpot.name,
                  location: cityProfile.indoorSpot.location,
                  cityname: trip.city,
                }
              : d.stops.find((s) => s.poi)?.poi,
          poiName:
            !alreadyHasIndoor && d.day % 2 === 1 && cityProfile
              ? cityProfile.indoorSpot.name
              : undefined,
          restNote: "全程室内有座位，不淋雨且步行大幅减少",
          tags: ["室内", "平路", "歇脚"],
          zhihuTip: "午饭照旧，下午直接切进室内避雨歇脚，节奏更轻松。",
          sourceUrl: null,
          sourceTitle: null,
        },
      ];
    }

    if (wantsFoodSlow) {
      const diningHub =
        cityProfile?.diningDistricts[0]?.name ?? `${trip.city}主城特色小吃街与商圈`;
      return [
        {
          id: `prop-all-food-${ts}`,
          time: "14:30 - 17:00",
          name: `${diningHub}慢逛打卡 + 甜品茶歇`,
          category: "rest",
          walkMinutes: 10,
          walkStatus: "ok",
          estimatedCostPerPerson: 40,
          openingStatus: "下午常规营业",
          dietarySuitability: "ok",
          restNote: "边逛边吃不赶景点，走累了随时进店坐下",
          tags: ["顺路美食圈", "平路", "歇脚"],
          zhihuTip: "把下午步行景点换成轻松逛吃，大家看心情挑喜欢的甜品和小吃。",
          sourceUrl: null,
          sourceTitle: null,
        },
      ];
    }

    // 若原下午已经是茶室/歇脚轻松版，进一步实质减负：改为室内轻逛或提前自由活动/回酒店午休，绝不生成与原路段一模一样的文字
    if (alreadyHasTeaOrRest) {
      const secondStageName = !alreadyHasIndoor
        ? cityProfile
          ? `精简下午路段：仅轻逛 ${cityProfile.indoorSpot.name}（其余时间自由休息）`
          : `精简下午路段：改去${trip.city}室内书店/文创空间吹空调歇脚`
        : "取消下午固定景点：回酒店午休或就近自由活动，17:30 再碰头吃晚饭";
      return [
        {
          id: `prop-all-ultralight-${ts}`,
          time: "14:30 - 16:30",
          name: secondStageName,
          category: "indoor",
          walkMinutes: 6,
          walkStatus: "ok",
          estimatedCostPerPerson: 0,
          openingStatus: "弹性时间，随时可回住处休息",
          dietarySuitability: "ok",
          restNote: "比原先进一步减负，不再安排多段步行转场",
          tags: ["省体力", "室内", "自由活动"],
          zhihuTip: "原下午已偏轻松，本次改为更彻底的减负方案，留足午休与自由时间。",
          sourceUrl: null,
          sourceTitle: null,
        },
      ];
    }

    const restName = isCanalDay
      ? "小河直街临河老茶馆 / 桥西院子茶室坐着歇脚聊天"
      : isXixiDay
        ? "茅家埠茶院树荫品茶歇脚（少走路慢收尾）"
        : isHangzhou
          ? "湖畔树荫茶座 / 南山路带院子茶室坐着歇脚聊天"
          : `${trip.city}主城舒适茶室 / 独立书店坐着歇脚聊天`;
    const shortStrollName = isCanalDay
      ? "运河河岸平路短逛 15 分钟 + 顺路吃晚饭"
      : isXixiDay
        ? "湿地木栈道短逛 15 分钟 + 轻松返程"
        : isHangzhou
          ? "就近湖岸平路短逛 15 分钟 + 顺路吃晚饭"
          : `${trip.city}附近平路街区短逛 15 分钟 + 商圈晚饭`;

    const anchorPoi =
      d.stops.find((s) => s.category === "meal" && s.poi)?.poi ??
      d.stops.find((s) => s.poi)?.poi;

    const candidate: PlanStop[] = [
      {
        id: `prop-all-easy-1-${ts}`,
        time: "14:00 - 15:30",
        name: restName,
        category: "rest",
        walkMinutes: 10,
        walkStatus: "ok",
        estimatedCostPerPerson: 35,
        openingStatus: "下午常规营业",
        dietarySuitability: "ok",
        poi: anchorPoi ? { ...anchorPoi, id: `${anchorPoi.id}-tea-${d.day}` } : undefined,
        restNote: "把下午长步行改成坐下喝茶聊天，省力不赶场",
        tags: ["平路", "省体力", "歇脚"],
        zhihuTip: "午饭和集合时间不变，下午少走一大段，留出时间聊天歇脚。",
        sourceUrl: null,
        sourceTitle: null,
      },
      {
        id: `prop-all-easy-2-${ts}`,
        time: "15:45 - 16:45",
        name: shortStrollName,
        category: "sight",
        walkMinutes: 15,
        walkStatus: "ok",
        estimatedCostPerPerson: 0,
        openingStatus: "全天开放",
        dietarySuitability: "ok",
        poi: anchorPoi ? { ...anchorPoi, id: `${anchorPoi.id}-stroll-${d.day}` } : undefined,
        tags: ["平路"],
        zhihuTip: "走一小段平路吹吹风收尾，不硬撑。",
        sourceUrl: null,
        sourceTitle: null,
      },
    ];

    // 最终 Diff 兜底：若仍与原路段同名，强制切换为弹性自由活动
    const sameAsBefore =
      dayAfternoon.length === candidate.length &&
      dayAfternoon.every((s, idx) => s.name === candidate[idx]?.name);
    if (sameAsBefore) {
      return [
        {
          id: `prop-all-free-${ts}`,
          time: "14:00 - 17:00",
          name: "下午转为弹性自由活动（可回住处午休或就近逛商场），17:30 碰头晚饭",
          category: "rest",
          walkMinutes: 5,
          walkStatus: "ok",
          estimatedCostPerPerson: 0,
          openingStatus: "自由安排",
          dietarySuitability: "ok",
          restNote: "彻底省去下午奔波，晚饭前再轻松汇合",
          tags: ["自由活动", "省体力"],
          zhihuTip: "把下午清空给大家自由休息，傍晚再一起吃顿好的。",
          sourceUrl: null,
          sourceTitle: null,
        },
      ];
    }

    return candidate;
  };

  const buildSplitStopForDay = (d: DayPlan, dayAfternoon: PlanStop[]): PlanStop => {
    const isCanalDay = isHangzhou && (d.day === 2 || d.theme.includes("运河"));
    const areaLabel = isCanalDay
      ? "运河老街茶铺"
      : isHangzhou
        ? "湖畔树荫茶座"
        : `${trip.city}附近茶室 / 咖啡馆`;
    const dayMeetPlace = d.meetPlace || oldMeetPlace;
    return {
      id: `prop-split-1-${Date.now()}-d${d.day}`,
      time: "14:00 - 16:30",
      name: `下午分段兼顾：想歇脚的坐${areaLabel}，想走的继续按原路线逛`,
      category: "rest",
      walkMinutes: 12,
      walkStatus: "ok",
      estimatedCostPerPerson: 30,
      openingStatus: "茶座与原定路线均正常开放",
      dietarySuitability: "ok",
      morningSplitDetail: {
        earlyPlan:
          dayAfternoon.length > 0
            ? `继续步行组：照原计划走完「${dayAfternoon.map((s) => s.name).join(" → ")}」`
            : `继续步行组：按原定片区把下午风景完整逛完`,
        latePlan: `歇脚组：午饭后直接去附近${areaLabel}坐着喝茶休息，不勉强走路`,
        meetupTime: "16:30",
        meetupPlace: `${dayMeetPlace} 附近咖啡馆 / 晚餐点准时汇合`,
      },
      restNote: "想走路的不被砍行程，累了的不用硬撑，16:30 准时碰头一起吃晚饭",
      tags: ["平路", "歇脚", "可分头"],
      zhihuTip: "兼顾体力不同的朋友：谁都不委屈，也不用一方迁就另一方。",
      sourceUrl: null,
      sourceTitle: null,
    };
  };

  const allRemovedForChoice1: Array<{ day: number; time: string; name: string }> = [];
  const allAddedForChoice1: Array<{ day: number; time: string; name: string }> = [];
  const allAddedForChoice2: Array<{ day: number; time: string; name: string }> = [];

  const allRelaxedDays = activePlan.days.map((d) => {
    if (d.day < trip.currentTripDay) return { ...d, locked: true };
    if (!check.allowedTargetDays.includes(d.day)) return d;
    const dayMeal = d.stops.find((s) => s.category === "meal");
    const morningStops = d.stops.filter(
      (s) => s.id !== dayMeal?.id && /^0[6-9]|^1[0-1]/.test(s.time)
    );
    const dayAfternoon = d.stops.filter(
      (s) => s.id !== dayMeal?.id && !/^0[6-9]|^1[0-1]/.test(s.time)
    );
    const relaxedStops = buildRelaxedAfternoonForDay(d, dayAfternoon);
    for (const s of dayAfternoon) {
      allRemovedForChoice1.push({ day: d.day, time: s.time, name: s.name });
    }
    for (const s of relaxedStops) {
      allAddedForChoice1.push({ day: d.day, time: s.time, name: s.name });
    }
    return {
      ...d,
      locked: false,
      theme: `${d.theme.replace(/（.*）$/, "")}（全员轻松版）`,
      stops: [
        ...morningStops,
        ...(dayMeal ? [dayMeal] : []),
        ...relaxedStops,
      ],
    };
  });

  const splitDays = activePlan.days.map((d) => {
    if (d.day < trip.currentTripDay) return { ...d, locked: true };
    if (!check.allowedTargetDays.includes(d.day)) return d;
    const dayMeal = d.stops.find((s) => s.category === "meal");
    const morningStops = d.stops.filter(
      (s) => s.id !== dayMeal?.id && /^0[6-9]|^1[0-1]/.test(s.time)
    );
    const dayAfternoon = d.stops.filter(
      (s) => s.id !== dayMeal?.id && !/^0[6-9]|^1[0-1]/.test(s.time)
    );
    const splitStop = buildSplitStopForDay(d, dayAfternoon);
    allAddedForChoice2.push({
      day: d.day,
      time: splitStop.time,
      name: splitStop.name,
    });
    return {
      ...d,
      locked: false,
      theme: `${d.theme.replace(/（.*）$/, "")}（下午分段兼顾 · 16:30 汇合）`,
      stops: [
        ...morningStops,
        ...(dayMeal ? [dayMeal] : []),
        splitStop,
      ],
    };
  });

  const choice1: ProposalChoiceOption = {
    id: "all_relaxed",
    title: "选项 1 · 全员改轻松（下午少走一段）",
    tagline: `午饭地点与 ${oldMeetTime} 集合时间照旧，全队下午改去坐下歇脚或室内慢逛。`,
    meetTime: oldMeetTime,
    meetPlace: oldMeetPlace,
    meetupTimeChanged: false,
    oldMeetupTime: oldMeetTime,
    removedStops: allRemovedForChoice1,
    addedStops: allAddedForChoice1,
    summary: `仅调整第 ${check.allowedTargetDays.join("、")} 天下午，午饭与集合时间（${oldMeetTime}）照旧。`,
    updatedDays: allRelaxedDays,
  };

  const choice2: ProposalChoiceOption = {
    id: "split_rest_and_walk",
    title: "选项 2 · 分段兼顾（想歇的坐茶座，想走的继续逛）",
    tagline: `下午可以沿原路线逛，也可以找个地方坐坐，16:30 准点碰头。`,
    meetTime: "16:30",
    meetPlace: `${oldMeetPlace} 附近咖啡馆`,
    meetupTimeChanged: false,
    oldMeetupTime: oldMeetTime,
    removedStops: [],
    addedStops: allAddedForChoice2,
    summary: `午饭与上午集合时间（${oldMeetTime}）不变；原步行路线完整保留不砍，16:30 汇合吃晚饭。`,
    updatedDays: splitDays,
  };

  const proposal: ChangeProposal = {
    id: `prop-${Date.now().toString(36)}`,
    baseRevision: trip.revision,
    createdAt: new Date().toISOString(),
    proposerId: params.proposerId,
    proposerName: params.isGentleRelay ? "由知伴代为提出" : params.proposerName,
    isGentleRelay: params.isGentleRelay,
    scenario: params.scenario,
    note: params.note,
    targetDays: check.allowedTargetDays,
    lockedDays,
    lockedDaysNotice: check.lockedDaysNotice,
    choices: [choice1, choice2],
    responses: {},
  };

  const whoLabel = params.isGentleRelay
    ? "有个走法想跟大家商量一下"
    : `${params.proposerName} 想跟大家商量一下路线`;

  const updated: Trip = {
    ...trip,
    activeProposal: proposal,
    foxMood: "care",
    foxMessage: `${whoLabel}。午饭照旧。${isRain ? "下午可以一起找个室内地方避雨，想接着逛的话，先看看雨势。" : "下午可以一起喝杯茶。要是还有地方想逛，也可以分开走一段。"}分开的话，咱们约 ${choice2.meetTime} 再碰头。原路线也留着，大家选选看。`,
  };

  return { ok: true, trip: updated, proposal };
}

export function respondToChangeProposal(
  trip: Trip,
  memberId: string,
  choice: ProposalVoteChoice
): { ok: boolean; error?: string; trip: Trip } {
  if (!trip.activeProposal) {
    return { ok: false, error: "当前没有待商量的行程调整提议。", trip };
  }
  const updatedProposal: ChangeProposal = {
    ...trip.activeProposal,
    responses: {
      ...trip.activeProposal.responses,
      [memberId]: choice,
    },
  };
  return {
    ok: true,
    trip: {
      ...trip,
      activeProposal: updatedProposal,
    },
  };
}

export function applyOrDismissChangeProposal(
  trip: Trip,
  action: "apply" | "dismiss",
  choiceId?: "all_relaxed" | "split_rest_and_walk"
): { ok: boolean; error?: string; trip: Trip; summary?: string } {
  const proposal = trip.activeProposal;
  if (!proposal) {
    return { ok: false, error: "当前没有待处理的行程调整提议。", trip };
  }

  if (action === "dismiss") {
    return {
      ok: true,
      summary: "已取消本次修改提议，维持原定行程不变。",
      trip: {
        ...trip,
        activeProposal: null,
        foxMood: "idle",
        foxMessage: "那就照原来的路线走。",
      },
    };
  }

  const chosen = proposal.choices.find((c) => c.id === choiceId) ?? proposal.choices[0];
  const activePlan =
    trip.plans.find((p) => p.id === trip.activePlanId) ?? trip.plans[0];
  if (!activePlan) {
    return { ok: false, error: "未找到当前生效方案。", trip };
  }

  const allInputs = collectAllInputs(trip);
  const updatedPlans = trip.plans.map((p) => {
    if (p.id !== activePlan.id) return p;
    return {
      ...p,
      days: chosen.updatedDays.map((d) => ({
        ...d,
        locked: d.day < trip.currentTripDay,
      })),
      practicalSummary: buildPracticalSummary(chosen.updatedDays, allInputs),
    };
  });

  const nextRevision = trip.revision + 1;
  const foxMessage = `第 ${proposal.targetDays.join("、")} 天改成了「${chosen.title}」。集合时间是 ${chosen.meetTime}。`;

  return {
    ok: true,
    summary: foxMessage,
    trip: {
      ...trip,
      revision: nextRevision,
      plans: updatedPlans,
      activeProposal: null,
      foxMood: "present",
      foxMessage,
      revisionHistory: [
        ...trip.revisionHistory,
        {
          revision: nextRevision,
          createdAt: new Date().toISOString(),
          reason: `全队商量采用：${chosen.title}（${proposal.scenario}）`,
          foxMessage,
          plans: updatedPlans,
          lockedDays: proposal.lockedDays,
        },
      ],
    },
  };
}
