import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { haversineKm } from "./hangzhouLodging";
import type { RoomSharingPreference, TripLodging } from "./types";

const execFileAsync = promisify(execFile);

export interface TeamRoomPlan {
  sharing: RoomSharingPreference;
  expectedCount: number;
  maleCount: number;
  femaleCount: number;
  roomCount: number;
  twinRooms: number;
  kingRooms: number;
  bedTypeFilter: "twin" | "king" | "twin,king";
  summary: string;
  rationale: string;
}

export interface FlyaiHotelAnchor {
  day: number;
  name: string;
  lon: number;
  lat: number;
}

export interface FlyaiRecommendedHotel {
  shId: string;
  name: string;
  address: string;
  star: string;
  brandName: string | null;
  decorationTime: string | null;
  interestsPoi: string | null;
  mainPic: string | null;
  detailUrl: string;
  lon: number | null;
  lat: number | null;
  pricePerRoom: number | null;
  priceText: string;
  estimatedTeamPerNight: number | null;
  estimatedPerPersonPerNight: number | null;
  estimatedTeamTotal: number | null;
  avgRoadKm: number | null;
  nearestStop: {
    name: string;
    day: number;
    roadKm: number;
    taxiMinutes: number;
    walkMinutes: number;
  } | null;
  matchesTeamBudget: boolean;
  recommendReason: string;
}

export interface FlyaiRecommendResult {
  source: "fliggy_live" | "unavailable";
  configured: boolean;
  city: string;
  poiName: string;
  checkInDate: string;
  checkOutDate: string;
  dateAdjustedNote: string | null;
  nights: number;
  roomPlan: TeamRoomPlan;
  anchorNames: string[];
  liveInventoryNote: string;
  hotels: FlyaiRecommendedHotel[];
  error?: string;
}

const YOUTH_HOSTEL_RE = /青年旅舍|青旅|床位|胶囊|太空舱|钟点房|多人间/i;

function readEnvFileKey(filePath: string, keyName: string): string {
  try {
    if (!fs.existsSync(filePath)) return "";
    const raw = fs.readFileSync(filePath, "utf8");
    const m = raw.match(new RegExp(`^\\s*${keyName}\\s*=\\s*(.+?)\\s*$`, "m"));
    if (!m) return "";
    return m[1].replace(/^['"]|['"]$/g, "").trim();
  } catch {
    return "";
  }
}

export function resolveFlyaiApiKey(): string {
  if (process.env.FLYAI_API_KEY?.trim()) {
    return process.env.FLYAI_API_KEY.trim();
  }
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, ".env.flyai.local"),
    path.join(cwd, ".env.flyai"),
    path.join(cwd, "..", ".env.flyai.local"),
    path.join(cwd, "..", ".env.flyai"),
  ];
  for (const p of candidates) {
    const val = readEnvFileKey(p, "FLYAI_API_KEY");
    if (val) return val;
  }
  return "";
}

function resolveFlyaiBundlePath(): string | null {
  const candidates = [
    path.join(
      process.cwd(),
      "node_modules",
      "@fly-ai",
      "flyai-cli",
      "dist",
      "flyai-bundle.cjs"
    ),
    path.join(
      process.cwd(),
      "app",
      "node_modules",
      "@fly-ai",
      "flyai-cli",
      "dist",
      "flyai-bundle.cjs"
    ),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * 按小队人数与分房/性别结构计算推荐房间数、床型组合与人均估算基数。
 */
export function computeRoomPlan(
  expectedCount: number,
  lodging?: Partial<TripLodging> | null
): TeamRoomPlan {
  const count = Math.max(1, Math.min(8, Math.round(expectedCount || 2)));
  const sharing: RoomSharingPreference =
    lodging?.roomSharing === "mixed_split" ||
    lodging?.roomSharing === "single_rooms"
      ? lodging.roomSharing
      : "same_gender_share";

  if (sharing === "single_rooms") {
    return {
      sharing,
      expectedCount: count,
      maleCount: 0,
      femaleCount: 0,
      roomCount: count,
      twinRooms: 0,
      kingRooms: count,
      bedTypeFilter: "king",
      summary: `${count} 间独立大床/单人房（每人一间）`,
      rationale: "优先互不打扰、作息独立，按每人 1 间房匹配酒店与人均费用。",
    };
  }

  if (sharing === "mixed_split") {
    let male =
      typeof lodging?.maleCount === "number" && Number.isFinite(lodging.maleCount)
        ? Math.max(0, Math.min(count, Math.round(lodging.maleCount)))
        : Math.floor(count / 2);
    let female =
      typeof lodging?.femaleCount === "number" &&
      Number.isFinite(lodging.femaleCount)
        ? Math.max(0, Math.min(count, Math.round(lodging.femaleCount)))
        : count - male;

    if (male + female !== count) {
      male = Math.min(male, count);
      female = Math.max(0, count - male);
    }

    const maleTwin = Math.floor(male / 2);
    const maleSingle = male % 2;
    const femaleTwin = Math.floor(female / 2);
    const femaleSingle = female % 2;
    const twinRooms = maleTwin + femaleTwin;
    const kingRooms = maleSingle + femaleSingle;
    const roomCount = Math.max(1, twinRooms + kingRooms);

    const parts: string[] = [];
    if (twinRooms > 0) parts.push(`${twinRooms} 间双床房`);
    if (kingRooms > 0) parts.push(`${kingRooms} 间大床/单人房`);

    const genderTag =
      male > 0 && female > 0
        ? `${male} 男 ${female} 女分房`
        : male > 0
          ? `${male} 位男生`
          : `${female} 位女生`;

    const bedTypeFilter: "twin" | "king" | "twin,king" =
      twinRooms > 0 && kingRooms > 0
        ? "twin,king"
        : twinRooms > 0
          ? "twin"
          : "king";

    return {
      sharing,
      expectedCount: count,
      maleCount: male,
      femaleCount: female,
      roomCount,
      twinRooms,
      kingRooms,
      bedTypeFilter,
      summary: `建议 ${parts.join(" + ")}（共 ${roomCount} 间 · ${genderTag}）`,
      rationale:
        "按同性 2 人拼双床、单出 1 人单独住的原则拆房，避免男女混住尴尬且尽量控制房费。",
    };
  }

  // same_gender_share：全同性优先 2 人一间双床
  const twinRooms = Math.floor(count / 2);
  const kingRooms = count % 2;
  const roomCount = Math.max(1, twinRooms + kingRooms);
  const parts: string[] = [];
  if (twinRooms > 0) parts.push(`${twinRooms} 间双床房`);
  if (kingRooms > 0) parts.push(`${kingRooms} 间大床房（或升级家庭多床房）`);

  return {
    sharing,
    expectedCount: count,
    maleCount: 0,
    femaleCount: 0,
    roomCount,
    twinRooms,
    kingRooms,
    bedTypeFilter: twinRooms > 0 ? "twin" : "king",
    summary: `建议 ${parts.join(" + ")}（共 ${roomCount} 间 · 同性拼双床）`,
    rationale: "优先筛选双床房型，两人拼房分摊成本最低、睡觉互不抢被子。",
  };
}

function addDaysIso(isoDate: string, offsetDays: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + 2 + offsetDays);
    return fallback.toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return base.toISOString().slice(0, 10);
}

function normalizeCheckDates(
  startDate: string,
  nights: number
): { checkInDate: string; checkOutDate: string; adjustedNote: string | null } {
  const todayIso = new Date().toISOString().slice(0, 10);
  const validStart = /^\d{4}-\d{2}-\d{2}$/.test(startDate)
    ? startDate
    : addDaysIso(todayIso, 2);

  if (validStart < todayIso) {
    const checkInDate = addDaysIso(todayIso, 2);
    const checkOutDate = addDaysIso(checkInDate, nights);
    return {
      checkInDate,
      checkOutDate,
      adjustedNote: `原出发日期早于今天，飞猪实时房价已按 ${checkInDate} 入住（${nights} 晚）检索参考。`,
    };
  }

  return {
    checkInDate: validStart,
    checkOutDate: addDaysIso(validStart, nights),
    adjustedNote: null,
  };
}

interface RawFlyaiItem {
  shId?: string;
  name?: string;
  address?: string;
  star?: string;
  brandName?: string | null;
  decorationTime?: string | null;
  interestsPoi?: string | null;
  mainPic?: string | null;
  detailUrl?: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
  price?: string | number | null;
}

const cache = new Map<
  string,
  { until: number; items: RawFlyaiItem[]; error?: string }
>();

function parsePriceYuan(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw === "string") {
    const m = raw.match(/(\d+(?:\.\d+)?)/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > 0) return Math.round(n);
    }
  }
  return null;
}

export async function searchFlyaiHotelsForTrip(params: {
  city: string;
  poiName: string;
  startDate: string;
  nights: number;
  expectedCount: number;
  lodging?: Partial<TripLodging> | null;
  anchors: FlyaiHotelAnchor[];
  budgetBand?: "all" | "economy" | "mid" | "upscale";
  minRoomPrice?: number | null;
  maxRoomPrice?: number | null;
  strictTeamRoomBudget?: number | null;
  sort?: "distance_asc" | "price_asc" | "rate_desc";
}): Promise<FlyaiRecommendResult> {
  const nights = Math.max(1, Math.min(7, Math.round(params.nights || 1)));
  const roomPlan = computeRoomPlan(params.expectedCount, params.lodging);
  const { checkInDate, checkOutDate, adjustedNote } = normalizeCheckDates(
    params.startDate,
    nights
  );
  const cleanCity = params.city.replace(/市$/, "").trim() || "杭州";
  const poiName = params.poiName.trim();
  const anchorNames = [...new Set(params.anchors.map((a) => a.name))].slice(0, 5);
  const liveInventoryNote =
    "价格、星级与基础床型筛选来自飞猪 FlyAI 实时接口；具体子房型实时剩余间数与锁房下单请点击「去飞猪看剩余房型」确认。";

  const apiKey = resolveFlyaiApiKey();
  const bundlePath = resolveFlyaiBundlePath();
  if (!apiKey || !bundlePath) {
    return {
      source: "unavailable",
      configured: Boolean(apiKey),
      city: cleanCity,
      poiName,
      checkInDate,
      checkOutDate,
      dateAdjustedNote: adjustedNote,
      nights,
      roomPlan,
      anchorNames,
      liveInventoryNote,
      hotels: [],
      error: !apiKey
        ? "服务端尚未配置 FLYAI_API_KEY"
        : "未找到 @fly-ai/flyai-cli 运行包",
    };
  }

  const sort = params.sort ?? "distance_asc";
  const band = params.budgetBand ?? "all";
  const effectiveMinPrice =
    params.minRoomPrice && params.minRoomPrice > 0
      ? Math.round(params.minRoomPrice)
      : band === "upscale"
        ? 600
        : band === "mid"
          ? 320
          : band === "economy"
            ? 140
            : params.strictTeamRoomBudget && params.strictTeamRoomBudget < 180
              ? 95
              : 140;
  const effectiveMaxPrice =
    params.maxRoomPrice && params.maxRoomPrice > 0
      ? Math.round(params.maxRoomPrice)
      : band === "economy"
        ? 360
        : band === "mid"
          ? 650
          : band === "upscale"
            ? 2400
            : null;

  // 飞猪接口只支持 max-price；查舒适/高端档时用星级+距离/高评分优先拉取，避免按低价排序全返回郊区 ¥40 小旅馆
  const upstreamSort =
    band === "upscale"
      ? "price_desc"
      : band === "mid" && sort === "price_asc"
        ? "distance_asc"
        : sort;
  const starParam =
    band === "upscale"
      ? "4,5"
      : band === "mid"
        ? "3,4,5"
        : !effectiveMaxPrice || effectiveMaxPrice >= 200
          ? "3,4,5"
          : "";

  const args: string[] = [
    bundlePath,
    "search-hotel",
    "--dest-name",
    cleanCity,
    "--check-in-date",
    checkInDate,
    "--check-out-date",
    checkOutDate,
    "--hotel-types",
    "hotel",
    "--sort",
    upstreamSort,
  ];
  if (poiName) {
    args.push("--poi-name", poiName);
  }
  if (roomPlan.bedTypeFilter) {
    args.push("--hotel-bed-types", roomPlan.bedTypeFilter);
  }
  if (starParam) {
    args.push("--hotel-stars", starParam);
  }
  if (effectiveMaxPrice) {
    args.push("--max-price", String(effectiveMaxPrice));
  }

  const cacheKey = JSON.stringify(args.slice(1));
  const hit = cache.get(cacheKey);
  let rawItems: RawFlyaiItem[] = [];
  let callError: string | undefined;

  if (hit && hit.until > Date.now()) {
    rawItems = hit.items;
    callError = hit.error;
  } else {
    try {
      const { stdout } = await execFileAsync(process.execPath, args, {
        env: { ...process.env, FLYAI_API_KEY: apiKey },
        timeout: 12000,
        maxBuffer: 2 * 1024 * 1024,
      });
      const jsonStart = stdout.indexOf("{");
      const parsed = jsonStart >= 0 ? JSON.parse(stdout.slice(jsonStart)) : null;
      const list = parsed?.data?.itemList;
      if (Array.isArray(list)) {
        rawItems = list as RawFlyaiItem[];
        cache.set(cacheKey, { until: Date.now() + 5 * 60 * 1000, items: rawItems });
      } else {
        callError = parsed?.message || "飞猪返回列表为空";
      }
    } catch (err) {
      callError =
        err instanceof Error ? `飞猪实时检索暂不可用：${err.message.slice(0, 80)}` : "飞猪实时检索超时";
    }
  }

  // 若加了星级/床型/价格组合后 0 结果，自动放宽一次（去掉星级限制重查）
  if (rawItems.length === 0 && !callError) {
    const relaxedArgs = [
      bundlePath,
      "search-hotel",
      "--dest-name",
      cleanCity,
      "--check-in-date",
      checkInDate,
      "--check-out-date",
      checkOutDate,
      "--sort",
      sort,
      ...(poiName ? ["--poi-name", poiName] : []),
    ];
    try {
      const { stdout } = await execFileAsync(process.execPath, relaxedArgs, {
        env: { ...process.env, FLYAI_API_KEY: apiKey },
        timeout: 12000,
        maxBuffer: 2 * 1024 * 1024,
      });
      const jsonStart = stdout.indexOf("{");
      const parsed = jsonStart >= 0 ? JSON.parse(stdout.slice(jsonStart)) : null;
      if (Array.isArray(parsed?.data?.itemList)) {
        rawItems = parsed.data.itemList as RawFlyaiItem[];
        cache.set(cacheKey, { until: Date.now() + 5 * 60 * 1000, items: rawItems });
      }
    } catch {
      // 保留空结果，由前端平滑提示
    }
  }

  const allowHostel = Boolean(effectiveMaxPrice && effectiveMaxPrice < 140);
  const baseValid = rawItems.filter((item) => {
    if (!item.name || !item.detailUrl) return false;
    if (!allowHostel && YOUTH_HOSTEL_RE.test(item.name)) return false;
    const p = parsePriceYuan(item.price);
    // 剔除明显异常低价（如郊区村内 ¥44/¥60 旅馆）
    if (!allowHostel && p !== null && p < 110) return false;
    return true;
  });

  // 按所选价位区间（含下限与上限）严格过滤，确保切换“经济 / 舒适 / 高端”立刻呈现对应价位的真实酒店
  const inBand = baseValid.filter((item) => {
    const p = parsePriceYuan(item.price);
    if (p === null) return band === "all";
    if (p < effectiveMinPrice) return false;
    if (effectiveMaxPrice !== null && p > effectiveMaxPrice) return false;
    return true;
  });

  // 若严格区间无命中（极少数淡季/冷门城），放宽下限到 80% 仍尽量贴近所选档位，不再直接掉回 ¥44
  const relaxedInBand =
    inBand.length > 0
      ? inBand
      : baseValid.filter((item) => {
          const p = parsePriceYuan(item.price);
          if (p === null) return false;
          if (p < Math.round(effectiveMinPrice * 0.75)) return false;
          if (effectiveMaxPrice !== null && p > Math.round(effectiveMaxPrice * 1.15)) return false;
          return true;
        });

  const filtered = relaxedInBand.length > 0 ? relaxedInBand : baseValid;

  const budgetCap = params.strictTeamRoomBudget ?? effectiveMaxPrice ?? null;

  const enriched: FlyaiRecommendedHotel[] = filtered
    .map((item) => {
      const pricePerRoom = parsePriceYuan(item.price);
      const lat =
        item.latitude !== null && item.latitude !== undefined
          ? Number(item.latitude)
          : NaN;
      const lon =
        item.longitude !== null && item.longitude !== undefined
          ? Number(item.longitude)
          : NaN;
      const validCoord = Number.isFinite(lon) && Number.isFinite(lat);

      let avgRoadKm: number | null = null;
      let nearestStop: FlyaiRecommendedHotel["nearestStop"] = null;

      if (validCoord && params.anchors.length > 0) {
        const dists = params.anchors
          .map((a) => {
            const straight = haversineKm(lon, lat, a.lon, a.lat);
            const roadKm = Number((straight * 1.28).toFixed(1));
            return {
              name: a.name,
              day: a.day,
              roadKm,
              taxiMinutes: Math.max(6, Math.round(roadKm * 3.1)),
              walkMinutes: Math.max(3, Math.round((roadKm / 4.2) * 60)),
            };
          })
          .sort((a, b) => a.roadKm - b.roadKm);
        avgRoadKm = Number(
          (
            dists.reduce((sum, d) => sum + d.roadKm, 0) / dists.length
          ).toFixed(1)
        );
        nearestStop = dists[0] ?? null;
      }

      const estimatedTeamPerNight =
        pricePerRoom !== null ? pricePerRoom * roomPlan.roomCount : null;
      const estimatedPerPersonPerNight =
        estimatedTeamPerNight !== null
          ? Math.round(estimatedTeamPerNight / roomPlan.expectedCount)
          : null;
      const estimatedTeamTotal =
        estimatedTeamPerNight !== null ? estimatedTeamPerNight * nights : null;

      const matchesTeamBudget =
        budgetCap !== null && pricePerRoom !== null
          ? pricePerRoom <= budgetCap
          : true;

      const reasons: string[] = [];
      if (nearestStop) {
        reasons.push(
          nearestStop.roadKm <= 1.5
            ? `离「${nearestStop.name}」约 ${nearestStop.roadKm} km（步行约 ${nearestStop.walkMinutes} 分钟）`
            : `离「${nearestStop.name}」约 ${nearestStop.roadKm} km（打车约 ${nearestStop.taxiMinutes} 分钟）`
        );
      } else if (item.interestsPoi) {
        reasons.push(item.interestsPoi);
      }
      if (avgRoadKm !== null && params.anchors.length > 1) {
        reasons.push(`全行程景点均距 ${avgRoadKm} km`);
      }
      if (estimatedPerPersonPerNight !== null) {
        reasons.push(
          `按 ${roomPlan.roomCount} 间分摊人均约 ¥${estimatedPerPersonPerNight}/晚`
        );
      }

      return {
        shId: String(item.shId || item.name),
        name: item.name!.trim(),
        address: (item.address || "").trim(),
        star: (item.star || "舒适型").trim(),
        brandName: item.brandName || null,
        decorationTime: item.decorationTime || null,
        interestsPoi: item.interestsPoi || null,
        mainPic: item.mainPic || null,
        detailUrl: item.detailUrl!,
        lon: validCoord ? lon : null,
        lat: validCoord ? lat : null,
        pricePerRoom,
        priceText:
          pricePerRoom !== null
            ? `¥${pricePerRoom}`
            : typeof item.price === "string" && item.price.trim()
              ? item.price.trim()
              : "查看飞猪实时价",
        estimatedTeamPerNight,
        estimatedPerPersonPerNight,
        estimatedTeamTotal,
        avgRoadKm,
        nearestStop,
        matchesTeamBudget,
        recommendReason: reasons.join(" · ") || "顺路匹配当前游玩片区",
      };
    })
    .sort((a, b) => {
      if (band === "all" && a.matchesTeamBudget !== b.matchesTeamBudget) {
        return a.matchesTeamBudget ? -1 : 1;
      }
      if (sort === "price_asc") {
        return (a.pricePerRoom ?? 99999) - (b.pricePerRoom ?? 99999);
      }
      if (band === "upscale") {
        return (b.pricePerRoom ?? 0) - (a.pricePerRoom ?? 0);
      }
      if (a.avgRoadKm !== null && b.avgRoadKm !== null && a.avgRoadKm !== b.avgRoadKm) {
        return a.avgRoadKm - b.avgRoadKm;
      }
      return (a.pricePerRoom ?? 99999) - (b.pricePerRoom ?? 99999);
    })
    .slice(0, 6);

  return {
    source: callError && enriched.length === 0 ? "unavailable" : "fliggy_live",
    configured: true,
    city: cleanCity,
    poiName,
    checkInDate,
    checkOutDate,
    dateAdjustedNote: adjustedNote,
    nights,
    roomPlan,
    anchorNames,
    liveInventoryNote,
    hotels: enriched,
    ...(callError ? { error: callError } : {}),
  };
}
