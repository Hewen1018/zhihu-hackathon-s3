import type { DayPlan, TransitMode, TripLodging } from "./types";

export type HotelBudgetBand = "all" | "economy" | "mid" | "upscale";

export interface HangzhouHotel {
  id: string;
  name: string;
  shortName: string;
  zone: string;
  district: string;
  metroHint: string;
  address: string;
  priceMin: number;
  priceMax: number;
  tier: "economy" | "mid" | "upscale";
  highlight: string;
  lon: number;
  lat: number;
}

export interface StayZoneOption {
  id: string;
  label: string;
  district: string;
  lon: number;
  lat: number;
}

export const HANGZHOU_STAY_ZONES: StayZoneOption[] = [
  { id: "hz-zone-hubin", label: "湖滨 / 龙翔桥 / in77 片区", district: "上城区", lon: 120.1632, lat: 30.2552 },
  { id: "hz-zone-dingan", label: "定安路 / 河坊街 / 南山路片区", district: "上城区", lon: 120.1662, lat: 30.2458 },
  { id: "hz-zone-wulin", label: "武林广场 / 武林门码头片区", district: "拱墅区", lon: 120.1628, lat: 30.2745 },
  { id: "hz-zone-canal", label: "小河直街 / 拱宸桥运河片区", district: "拱墅区", lon: 120.1425, lat: 30.3118 },
  { id: "hz-zone-xixi", label: "西溪湿地周边片区", district: "西湖区", lon: 120.0708, lat: 30.2688 },
];

export const VALID_HZ_ZONE_IDS = new Set(HANGZHOU_STAY_ZONES.map((z) => z.id));

/** 已核验真实存在的杭州酒店（房价为平日/周末常见参考区间，实时房价与空房以预订平台为准） */
export const HANGZHOU_HOTELS: HangzhouHotel[] = [
  {
    id: "hz-ht-hubin",
    name: "汉庭酒店（杭州西湖湖滨银泰店）",
    shortName: "汉庭·湖滨银泰",
    zone: "湖滨 / 龙翔桥",
    district: "上城区",
    metroHint: "近地铁 1 号线定安路 B 口 / 龙翔桥站",
    address: "杭州市上城区浣纱路 102 号",
    priceMin: 300,
    priceMax: 500,
    tier: "economy",
    highlight: "闹中取静、性价比高，步行到西湖湖滨一公园约 10 分钟。",
    lon: 120.1656,
    lat: 30.2518,
  },
  {
    id: "hz-ht-meiyuan",
    name: "汉庭酒店（杭州西湖中国美院店）",
    shortName: "汉庭·中国美院",
    zone: "定安路 / 南山路",
    district: "上城区",
    metroHint: "紧邻地铁 1 号线定安路站 D 口",
    address: "杭州市上城区西湖大道 193 号",
    priceMin: 290,
    priceMax: 480,
    tier: "economy",
    highlight: "近柳浪闻莺、南山路与河坊街，地铁出门即达，预算更友好。",
    lon: 120.1669,
    lat: 30.2462,
  },
  {
    id: "hz-qj-lxq",
    name: "全季酒店（杭州西湖龙翔桥地铁站店）",
    shortName: "全季·龙翔桥",
    zone: "湖滨 / 龙翔桥",
    district: "上城区",
    metroHint: "地铁 1 号线龙翔桥站 D2 出口",
    address: "杭州市上城区平海路 26 号",
    priceMin: 450,
    priceMax: 700,
    tier: "mid",
    highlight: "紧贴西湖与湖滨商圈，下楼就是地铁口，早起拍晨光和碰头都方便。",
    lon: 120.1636,
    lat: 30.2554,
  },
  {
    id: "hz-atour-lxq",
    name: "亚朵酒店（杭州西湖湖滨龙翔桥地铁站店）",
    shortName: "亚朵·龙翔桥",
    zone: "湖滨 / 龙翔桥",
    district: "上城区",
    metroHint: "近地铁 1 号线龙翔桥站与 in77",
    address: "杭州市上城区解放路 / 延安路商圈",
    priceMin: 550,
    priceMax: 900,
    tier: "mid",
    highlight: "湖滨核心位置，房间舒适度高，逛完西湖吃晚饭步行回店很轻松。",
    lon: 120.1626,
    lat: 30.2524,
  },
  {
    id: "hz-ht-wulin",
    name: "汉庭酒店（杭州中心武林广场地铁站店）",
    shortName: "汉庭·武林广场",
    zone: "武林广场",
    district: "拱墅区",
    metroHint: "近地铁 1/3 号线武林广场站",
    address: "杭州市拱墅区武林广场核心区",
    priceMin: 320,
    priceMax: 550,
    tier: "economy",
    highlight: "介于西湖与大运河之间，双地铁换乘，两天行程折中很均衡。",
    lon: 120.1632,
    lat: 30.2736,
  },
  {
    id: "hz-qj-wlm",
    name: "全季酒店（杭州西湖文化广场武林门码头店）",
    shortName: "全季·武林门",
    zone: "武林门 / 运河",
    district: "拱墅区",
    metroHint: "近地铁西湖文化广场站与武林门码头",
    address: "杭州市拱墅区环城北路 / 西湖文化广场周边",
    priceMin: 430,
    priceMax: 680,
    tier: "mid",
    highlight: "靠近水上巴士武林门码头，往南去西湖、往北去小河直街都顺路。",
    lon: 120.1618,
    lat: 30.2788,
  },
  {
    id: "hz-qj-gcq",
    name: "全季酒店（杭州运河拱宸桥店）",
    shortName: "全季·拱宸桥",
    zone: "小河直街 / 运河",
    district: "拱墅区",
    metroHint: "近小河直街、桥西历史街区与拱宸桥",
    address: "杭州市拱墅区运河广场 / 小河直街片区",
    priceMin: 380,
    priceMax: 600,
    tier: "mid",
    highlight: "相对湖滨更安静，带老杭州运河慢生活氛围，步行可逛小河直街。",
    lon: 120.1436,
    lat: 30.3172,
  },
  {
    id: "hz-hyatt-xihu",
    name: "杭州君悦酒店",
    shortName: "君悦·西湖",
    zone: "湖滨一线",
    district: "上城区",
    metroHint: "近地铁 1 号线龙翔桥站，紧邻西湖湖岸",
    address: "杭州市上城区湖滨路 28 号",
    priceMin: 1200,
    priceMax: 2200,
    tier: "upscale",
    highlight: "紧贴西湖湖滨与音乐喷泉，景观与配套一步到位。",
    lon: 120.1592,
    lat: 30.2572,
  },
];

export const VALID_HZ_HOTEL_IDS = new Set(HANGZHOU_HOTELS.map((h) => h.id));

export function isHangzhouCity(city: string): boolean {
  return city.trim().includes("杭州");
}

export function buildCtripHotelUrl(city: string, keyword: string): string {
  const cleanCity = city.replace(/市$/, "").trim();
  if (cleanCity.includes("杭州")) {
    return `https://hotels.ctrip.com/hotels/list?city=17&keyword=${encodeURIComponent(keyword)}`;
  }
  const q = keyword.includes(cleanCity) ? keyword : `${cleanCity} ${keyword}`.trim();
  return `https://hotels.ctrip.com/hotels/list?keyword=${encodeURIComponent(q)}`;
}

export function buildAmapUrl(city: string, query: string): string {
  const cleanCity = city.replace(/市$/, "").trim();
  const q = query.includes(cleanCity) ? query : `${cleanCity} ${query}`.trim();
  return `https://www.amap.com/search?query=${encodeURIComponent(q)}`;
}

export interface MappedPlanStop {
  key: string;
  id: string;
  day: number;
  time: string;
  name: string;
  shortName: string;
  category: "sight" | "meal" | "rest" | "indoor";
  lon: number;
  lat: number;
}

const HZ_STOP_PATTERNS: Array<{
  re: RegExp;
  shortName: string;
  lon: number;
  lat: number;
}> = [
  { re: /断桥|白堤|拍晨光|晨光/, shortName: "断桥·白堤", lon: 120.1514, lat: 30.2591 },
  { re: /片儿川|面馆|湖滨沿湖顺路简餐|杭帮家常面/, shortName: "湖滨午餐/面馆", lon: 120.1612, lat: 30.2508 },
  { re: /树荫茶座|临湖长椅|歇脚点/, shortName: "湖畔茶座歇脚", lon: 120.1566, lat: 30.2462 },
  { re: /柳浪闻莺|南山路/, shortName: "柳浪闻莺·南山路", lon: 120.1558, lat: 30.2408 },
  { re: /湖滨一公园|湖滨/, shortName: "湖滨一公园", lon: 120.1585, lat: 30.2528 },
  { re: /小河直街|桥西/, shortName: "小河直街", lon: 120.1389, lat: 30.3046 },
  { re: /运河边.*菜|运河.*餐|杭帮家常菜/, shortName: "运河家常菜", lon: 120.1412, lat: 30.3095 },
  { re: /水上巴士|武林门|拱宸桥/, shortName: "武林门码头/船", lon: 120.1596, lat: 30.2792 },
  { re: /西溪|周家村/, shortName: "西溪湿地", lon: 120.0715, lat: 30.2682 },
  { re: /茅家埠|龙井|茶村/, shortName: "茅家埠茶村", lon: 120.1235, lat: 30.2412 },
  { re: /河坊街|南宋御街|吴山/, shortName: "河坊街·御街", lon: 120.1695, lat: 30.2415 },
  { re: /美术馆|博物馆|展馆|室内/, shortName: "南山路展馆", lon: 120.1525, lat: 30.2345 },
  { re: /伴手礼|返程|高铁|东站/, shortName: "返程/伴手礼", lon: 120.205, lat: 30.285 },
  { re: /素食|清淡|轻食|稳妥/, shortName: "湖滨安心餐厅", lon: 120.162, lat: 30.2535 },
];

export function extractHangzhouMappedStops(days: DayPlan[]): MappedPlanStop[] {
  const list: MappedPlanStop[] = [];
  for (const d of days) {
    for (const s of d.stops) {
      if (s.walkStatus === "blocked") continue;
      const matched = HZ_STOP_PATTERNS.find((p) => p.re.test(s.name));
      const fallback =
        d.day === 1
          ? { shortName: s.name.slice(0, 8), lon: 120.159, lat: 30.249 }
          : d.day === 2
            ? { shortName: s.name.slice(0, 8), lon: 120.146, lat: 30.295 }
            : { shortName: s.name.slice(0, 8), lon: 120.125, lat: 30.26 };
      const chosen = matched ?? fallback;
      list.push({
        key: `${d.day}:${s.id}`,
        id: s.id,
        day: d.day,
        time: s.time,
        name: s.name,
        shortName: chosen.shortName,
        category: s.category,
        lon: chosen.lon,
        lat: chosen.lat,
      });
    }
  }
  return list;
}

export function haversineKm(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface TransitOptionEstimate {
  mode: TransitMode;
  label: string;
  minutes: number;
  fareMin: number;
  fareMax: number;
  note?: string;
}

export interface StopTransitEstimate {
  straightKm: number;
  roadKm: number;
  isNearby: boolean;
  recommendedMode: TransitMode;
  options: Record<TransitMode, TransitOptionEstimate>;
}

/**
 * 按杭州官方公开计价标准做参考估算：
 * - 杭州地铁：起步 ¥2（含 4km）；4–12km 每 4km +¥1；12–24km 每 6km +¥1；24km 以上每 8km +¥1
 * - 杭州巡游出租车：起步 ¥13（含 3km）；3–10km ¥2.5/km；10km 以上 ¥3.75/km（含 50% 回空费）
 */
export function estimateHangzhouTransit(
  fromLon: number,
  fromLat: number,
  toLon: number,
  toLat: number
): StopTransitEstimate {
  const straightKm = haversineKm(fromLon, fromLat, toLon, toLat);
  const roadKm = Math.max(0.2, Number((straightKm * 1.28).toFixed(1)));
  const isNearby = roadKm <= 1.8;

  const walkMinutes = Math.max(3, Math.round((roadKm / 4.5) * 60));

  const metroKm = Math.max(0.8, straightKm * 1.22);
  let metroFare = 2;
  if (metroKm > 4 && metroKm <= 12) {
    metroFare = 2 + Math.ceil((metroKm - 4) / 4);
  } else if (metroKm > 12 && metroKm <= 24) {
    metroFare = 4 + Math.ceil((metroKm - 12) / 6);
  } else if (metroKm > 24) {
    metroFare = 6 + Math.ceil((metroKm - 24) / 8);
  }
  const metroMinutes = Math.max(10, Math.round(metroKm * 2.3 + 10));

  let taxiBase = 13;
  if (roadKm > 3 && roadKm <= 10) {
    taxiBase = 13 + (roadKm - 3) * 2.5;
  } else if (roadKm > 10) {
    taxiBase = 13 + 7 * 2.5 + (roadKm - 10) * 3.75;
  }
  const taxiMin = Math.round(taxiBase);
  const taxiMax = Math.round(taxiBase + Math.max(3, roadKm * 1.2));
  const taxiMinutes = Math.max(5, Math.round(roadKm * 2.9 + 5));

  return {
    straightKm: Number(straightKm.toFixed(1)),
    roadKm,
    isNearby,
    recommendedMode: isNearby ? "walk" : "metro",
    options: {
      walk: {
        mode: "walk",
        label: "步行",
        minutes: walkMinutes,
        fareMin: 0,
        fareMax: 0,
        note: isNearby ? "酒店附近，步行可达" : "路程较远，建议乘车",
      },
      metro: {
        mode: "metro",
        label: "地铁",
        minutes: metroMinutes,
        fareMin: metroFare,
        fareMax: metroFare,
        note: roadKm <= 1.0 ? "很近，步行比进出站更快" : "含进出站参考时间",
      },
      taxi: {
        mode: "taxi",
        label: "打车",
        minutes: taxiMinutes,
        fareMin: taxiMin,
        fareMax: taxiMax,
        note: "西湖周末及高峰可能拥堵等候",
      },
    },
  };
}

export interface ResolvedHzAnchor {
  label: string;
  shortLabel: string;
  address: string;
  metroHint: string;
  lon: number;
  lat: number;
  hotel: HangzhouHotel | null;
}

export function resolveHangzhouStayAnchor(
  lodging: TripLodging | undefined
): ResolvedHzAnchor | null {
  if (!lodging || lodging.status !== "booked") return null;
  if (lodging.hotelId === "custom" || (!lodging.hotelId && lodging.hotelName)) {
    const zone =
      HANGZHOU_STAY_ZONES.find((z) => z.id === lodging.zoneId) ??
      HANGZHOU_STAY_ZONES[0];
    const name = (lodging.hotelName ?? "").trim() || `${zone.label}住处`;
    return {
      label: name,
      shortLabel: name.length > 7 ? `${name.slice(0, 7)}…` : name,
      address: `参考片区：${zone.label}（${zone.district}）`,
      metroHint: "按所选片区中心估算距离",
      lon: zone.lon,
      lat: zone.lat,
      hotel: null,
    };
  }
  const preset =
    HANGZHOU_HOTELS.find((h) => h.id === lodging.hotelId) ?? HANGZHOU_HOTELS[0];
  return {
    label: preset.name,
    shortLabel: preset.shortName,
    address: preset.address,
    metroHint: preset.metroHint,
    lon: preset.lon,
    lat: preset.lat,
    hotel: preset,
  };
}

export interface RankedHangzhouHotel {
  hotel: HangzhouHotel;
  avgRoadKm: number;
  matchesTeamBudget: boolean;
  nearbyStops: Array<{ stop: MappedPlanStop; walkMinutes: number; roadKm: number }>;
  nearestStop: { stop: MappedPlanStop; walkMinutes: number; roadKm: number } | null;
  metroRange: [number, number];
  taxiRange: [number, number];
}

export function matchHzBudgetBand(
  hotel: HangzhouHotel,
  band: HotelBudgetBand
): boolean {
  if (band === "all") return true;
  if (band === "economy") return hotel.tier === "economy";
  if (band === "mid") return hotel.tier === "mid";
  return hotel.tier === "upscale";
}

export function recommendHangzhouHotels(
  stops: MappedPlanStop[],
  band: HotelBudgetBand,
  teamBudgetFitIds?: string[] | null
): RankedHangzhouHotel[] {
  const pool =
    stops.length > 0
      ? stops
      : [
          {
            key: "default:hubin",
            id: "hubin",
            day: 1,
            time: "10:30",
            name: "湖滨一公园",
            shortName: "湖滨一公园",
            category: "sight" as const,
            lon: 120.1585,
            lat: 30.2528,
          },
        ];

  const fitSet =
    teamBudgetFitIds && teamBudgetFitIds.length > 0
      ? new Set(teamBudgetFitIds)
      : null;

  return HANGZHOU_HOTELS.filter((h) => matchHzBudgetBand(h, band))
    .map((hotel) => {
      const items = pool.map((stop) => ({
        stop,
        est: estimateHangzhouTransit(hotel.lon, hotel.lat, stop.lon, stop.lat),
      }));
      items.sort((a, b) => a.est.roadKm - b.est.roadKm);

      const avgRoadKm = Number(
        (items.reduce((acc, i) => acc + i.est.roadKm, 0) / items.length).toFixed(1)
      );
      const nearbyStops = items
        .filter((i) => i.est.isNearby)
        .map((i) => ({
          stop: i.stop,
          walkMinutes: i.est.options.walk.minutes,
          roadKm: i.est.roadKm,
        }));
      const first = items[0] ?? null;
      const metroFares = items.map((i) => i.est.options.metro.fareMin);
      const taxiMins = items.map((i) => i.est.options.taxi.fareMin);
      const taxiMaxs = items.map((i) => i.est.options.taxi.fareMax);

      return {
        hotel,
        avgRoadKm,
        matchesTeamBudget: fitSet ? fitSet.has(hotel.id) : true,
        nearbyStops,
        nearestStop: first
          ? {
              stop: first.stop,
              walkMinutes: first.est.options.walk.minutes,
              roadKm: first.est.roadKm,
            }
          : null,
        metroRange: [Math.min(...metroFares), Math.max(...metroFares)] as [number, number],
        taxiRange: [Math.min(...taxiMins), Math.max(...taxiMaxs)] as [number, number],
      };
    })
    .sort((a, b) => {
      if (fitSet && a.matchesTeamBudget !== b.matchesTeamBudget) {
        return a.matchesTeamBudget ? -1 : 1;
      }
      if (a.avgRoadKm !== b.avgRoadKm) return a.avgRoadKm - b.avgRoadKm;
      return a.hotel.priceMin - b.hotel.priceMin;
    });
}

/** 仅供服务端调用：静默筛出符合队内最紧每晚住宿预算的酒店 ID，不向公开视图暴露任何具体金额 */
export function computeQuietBudgetFitHotelIds(
  strictestPerNight: number | null
): string[] | null {
  if (!strictestPerNight || strictestPerNight <= 0) return null;
  const matched = HANGZHOU_HOTELS.filter((h) => h.priceMin <= strictestPerNight).map(
    (h) => h.id
  );
  if (matched.length > 0) return matched;
  // 若全队预算极紧，兜底返回参考价最低的两家（绝不泄露具体预算数字）
  return [...HANGZHOU_HOTELS]
    .sort((a, b) => a.priceMin - b.priceMin)
    .slice(0, 2)
    .map((h) => h.id);
}

export function sanitizeTripLodging(
  raw: Partial<TripLodging> | null | undefined,
  days: number,
  fallback?: TripLodging
): TripLodging {
  const defaultNights = Math.max(1, Math.min(7, days > 1 ? days - 1 : 1));
  const base: TripLodging = fallback ?? {
    status: "unset",
    hotelId: null,
    hotelName: "",
    zoneId: "hz-zone-hubin",
    nights: defaultNights,
    preferredTransitBySpot: {},
  };
  if (!raw || typeof raw !== "object") return { ...base };

  const status =
    raw.status === "booked" || raw.status === "unbooked" || raw.status === "unset"
      ? raw.status
      : base.status;

  let hotelId = base.hotelId ?? null;
  if (raw.hotelId === null || raw.hotelId === "custom") {
    hotelId = raw.hotelId;
  } else if (typeof raw.hotelId === "string" && VALID_HZ_HOTEL_IDS.has(raw.hotelId)) {
    hotelId = raw.hotelId;
  }

  const hotelName =
    typeof raw.hotelName === "string"
      ? raw.hotelName.trim().slice(0, 48)
      : (base.hotelName ?? "");

  const zoneId =
    typeof raw.zoneId === "string" && VALID_HZ_ZONE_IDS.has(raw.zoneId)
      ? raw.zoneId
      : (base.zoneId ?? "hz-zone-hubin");

  const nights =
    typeof raw.nights === "number" && Number.isFinite(raw.nights)
      ? Math.max(1, Math.min(7, Math.round(raw.nights)))
      : (base.nights ?? defaultNights);

  const preferredTransitBySpot: Record<string, TransitMode> = {};
  const source =
    raw.preferredTransitBySpot && typeof raw.preferredTransitBySpot === "object"
      ? raw.preferredTransitBySpot
      : (base.preferredTransitBySpot ?? {});
  for (const [k, v] of Object.entries(source)) {
    if (k.length <= 64 && (v === "walk" || v === "metro" || v === "taxi")) {
      preferredTransitBySpot[k] = v;
    }
  }

  return {
    status,
    hotelId,
    hotelName,
    zoneId,
    nights,
    preferredTransitBySpot,
  };
}
