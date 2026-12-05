import type { DayPlan, MemberPrivateInput, PlanStop } from "./types";

export type Poi = {
  name: string;
  location: string;
  cityname: string;
  id: string;
  source?: string;
};
// Coalesce identical lookups from the alternative plans shown on the same page.
const locations = new Map<
  string,
  {
    until: number;
    result: Promise<
      ReturnType<typeof requestAmap> extends Promise<infer T> ? T : never
    >;
  }
>();
let nextLookup = 0;
async function requestAmap(path: string, query: Record<string, string>) {
  const key = process.env.AMAP_WEB_KEY;
  if (!key) return null;
  const url = new URL("https://restapi.amap.com/v3/" + path);
  url.search = new URLSearchParams({ ...query, key }).toString();
  for (let attempt = 0; attempt < 3; attempt++) {
    const slot = Math.max(Date.now(), nextLookup);
    nextLookup = slot + 230;
    if (slot > Date.now())
      await new Promise((resolve) => setTimeout(resolve, slot - Date.now()));
    const r = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(6500),
    });
    if (!r.ok) throw Error("高德暂时不可用");
    const data = await r.json();
    if (data.status === "1") return data;
    if (!["10021", "10019", "10020", "10015"].includes(data.infocode))
      throw Error("高德查询未获授权或参数不适用");
    await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
  }
  throw Error("高德请求频繁");
}
export function amap(path: string, query: Record<string, string>) {
  if (!path.startsWith("place/") && path !== "geocode/geo")
    return requestAmap(path, query);
  const id = path + JSON.stringify(query),
    old = locations.get(id);
  if (old && old.until > Date.now()) return old.result;
  if (locations.size >= 512) locations.delete(locations.keys().next().value!);
  const result = requestAmap(path, query).catch((err) => {
    locations.delete(id);
    throw err;
  });
  locations.set(id, { until: Date.now() + 300000, result });
  return result;
}
export async function locate(city: string, name: string): Promise<Poi | null> {
  const result = await amap("place/text", {
    keywords: name,
    city,
    citylimit: "true",
    offset: "8",
  });
  const matches = (result?.pois ?? []).filter(
    (p: Poi) =>
      (p.name === name ||
        p.name.endsWith("-" + name) ||
        p.name.endsWith("·" + name)) &&
      typeof p.cityname === "string" &&
      p.cityname.replace(/市$/, "") === city.replace(/市$/, "") &&
      /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(p.location),
  );
  return matches.length === 1 ? matches[0] : null;
}
export function km(a: string, b: string) {
  const [x, y] = a.split(",").map(Number),
    [u, v] = b.split(",").map(Number);
  return (
    111.2 * Math.hypot((x - u) * Math.cos(((y + v) * Math.PI) / 360), y - v)
  );
}
export function anchor(s: PlanStop) {
  if (s.poiName) return s.poiName;
  const named = [
    "柳浪闻莺",
    "断桥残雪",
    "小河直街",
    "西溪国家湿地公园",
    "茅家埠",
    "湖滨一公园",
    "拱宸桥",
  ];
  if (/断桥/.test(s.name)) return "断桥残雪";
  if (/西溪湿地/.test(s.name)) return "西溪国家湿地公园";
  return named.find((n) => s.name.includes(n)) ?? s.name;
}

export async function resolveWishes(
  city: string,
  inputs: MemberPrivateInput[],
) {
  const names = [
    ...new Set(
      inputs.flatMap((i) => [...(i.sights ?? []), ...(i.foods ?? [])]),
    ),
  ];
  const resolved = new Map<string, Poi>();
  if (city.replace(/市$/, "") === "杭州") {
    const westLake = new Set([
      "平湖秋月",
      "白堤",
      "柳浪闻莺",
      "涌金广场",
      "长桥公园",
      "曲院风荷",
      "花港观鱼",
      "苏堤",
      "九溪",
      "茅家埠",
      "太子湾公园",
    ]);
    for (const name of names)
      if (westLake.has(name))
        resolved.set(name, {
          name,
          cityname: "杭州市",
          location: "",
          id: name,
          source:
            "https://westlake.hangzhou.gov.cn/attach/-1/2010091025032014399.pdf#page=5",
        });
  }
  if (!process.env.AMAP_WEB_KEY) return resolved;
  for (const name of names) {
    const p = await locate(city, name).catch(() => null);
    if (p) resolved.set(name, p);
  }
  return resolved;
}

// Put verified wishes in existing flexible time slots, retaining meetings and rests.
export function placeWishes(
  days: DayPlan[],
  inputs: MemberPrivateInput[],
  resolved: Map<string, Poi>,
) {
  const used = new Set<string>();
  const all = days.flatMap((d) => d.stops);
  const shortlist = inputs.map((i) => [
    ...(i.sights ?? []).map((name) => ({ name, meal: false })),
    ...(i.foods ?? []).map((name) => ({ name, meal: true })),
  ]);
  for (
    let round = 0;
    round < Math.max(0, ...shortlist.map((s) => s.length));
    round++
  ) {
    for (const list of shortlist) {
      const w = list[round];
      if (!w || all.some((s) => s.name.includes(w.name))) continue;
      const p = resolved.get(w.name);
      if (!p) continue;
      const slot = all.find(
        (s) =>
          !used.has(s.id) &&
          !s.morningSplitDetail &&
          !/集合|碰头|返程|汇合/.test(s.name) &&
          !shortlist.some((l) => l.some((x) => s.name.includes(x.name))) &&
          (w.meal
            ? s.category === "meal"
            : s.category === "sight" || s.category === "indoor"),
      );
      if (!slot) continue;
      Object.assign(slot, {
        name: p.name,
        poiName: p.name,
        poi: p.location ? p : undefined,
        tags: [...(/山|峰|登高/.test(p.name) ? ["爬山"] : []), "成员心愿"],
        walkMinutes: null,
        estimatedCostPerPerson: null,
        openingStatus: null,
        restNote: null,
        walkStatus: "unverified",
        dietarySuitability: "unverified",
        mealStatus: w.meal ? "unverified" : undefined,
        sourceUrl:
          p.source ??
          "https://uri.amap.com/marker?position=" +
            p.location +
            "&name=" +
            encodeURIComponent(p.name),
        sourceTitle: p.source ? "西湖景区资料" : "高德地点",
        zhihuTip: "已查到地点资料。当日开放、前后站接驳及费用待核实。",
      });
      used.add(slot.id);
    }
  }
}

// Resolve the generic destination template around the group's own places first.
export async function fillCityStops(
  city: string,
  days: DayPlan[],
  wishes: Map<string, Poi>,
) {
  if (!process.env.AMAP_WEB_KEY) return;
  const first = [...wishes.values()].find((p) => p.location);
  const center =
    first?.location ??
    (await amap("geocode/geo", { city, address: city }))?.geocodes?.[0]
      ?.location;
  if (!center) return;
  const used = new Set(
    days.flatMap((d) => d.stops.flatMap((s) => (s.poi ? [s.poi.id] : []))),
  );
  for (const day of days) {
    let origin = day.stops.find((s) => s.poi)?.poi?.location ?? center;
    for (const s of day.stops) {
      if (s.poi) {
        origin = s.poi.location;
        continue;
      }
      const types =
        s.category === "meal"
          ? "050100|050300"
          : s.category === "rest"
            ? "050500|140100"
            : "110101|140100";
      const raw = await amap("place/around", {
        location: origin,
        types,
        radius: "5000",
        sortrule: "distance",
        offset: "12",
      });
      const p = (raw?.pois ?? []).find(
        (v: Poi) =>
          !used.has(v.id) &&
          v.cityname === city.replace(/市$/, "") + "市" &&
          /^\d+\.\d+,\d+\.\d+$/.test(v.location) &&
          !/(停车场|厕所|售票处|检票|管理处)/.test(v.name),
      );
      if (!p) continue;
      s.poi = {
        id: p.id,
        name: p.name,
        location: p.location,
        cityname: p.cityname,
      };
      s.poiName = p.name;
      s.name = p.name;
      s.walkStatus = "unverified";
      s.walkMinutes = null;
      s.openingStatus = null;
      s.estimatedCostPerPerson = null;
      s.tags = ["附近候选"];
      s.restNote = null;
      s.sourceTitle = "高德地点";
      s.sourceUrl =
        "https://uri.amap.com/marker?position=" +
        p.location +
        "&name=" +
        encodeURIComponent(p.name);
      s.zhihuTip = "已核对位置，营业、费用及现场条件待确认。";
      if (s.morningSplitDetail)
        s.morningSplitDetail.earlyPlan = "早起的朋友先去" + p.name;
      used.add(p.id);
      origin = p.location;
    }
    const meet = day.stops.find(
      (s) => s.time.startsWith(day.meetTime) && s.poi,
    );
    if (meet) {
      day.meetPlace = meet.name;
      for (const s of day.stops)
        if (s.morningSplitDetail) s.morningSplitDetail.meetupPlace = meet.name;
    }
  }
}
