import { z } from "zod";
import { getTripById, saveTrip } from "@/lib/store";
import { resolveTripActor } from "@/lib/session";
import { amap, anchor, km, locate } from "@/lib/travelLookup";
import type { MapPlace, JourneyLeg } from "@/lib/atlas";

const args = z.object({
  action: z.enum(["scene", "search", "booked", "journey", "compare"]),
  plan: z.string(),
  day: z.number().int(),
  text: z.string().max(80).optional(),
  hotel: z.string().max(40).optional(),
  index: z.number().int().nonnegative().default(0),
  cap: z.number().nonnegative().optional(),
  quotes: z
    .array(z.object({ id: z.string().max(40), total: z.number().positive() }))
    .max(5)
    .optional(),
  buffer: z.number().int().min(0).max(90).default(10),
  fromHotel: z.boolean().default(true),
});
type Raw = MapPlace & { cityname: string };
function places(raw: Raw[] | undefined, city: string): MapPlace[] {
  return (raw ?? [])
    .filter((p) => p.cityname === city || p.cityname === city + "市")
    .filter(
      (p) =>
        typeof p.location === "string" && /^[\d.]+,[\d.]+$/.test(p.location),
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      location: p.location,
      type: p.type,
      address: typeof p.address === "string" ? p.address : "",
    }));
}
const time = (v: number) =>
  (v < 0 ? "前一天 " : "") +
  [Math.floor((((v % 1440) + 1440) % 1440) / 60), ((v % 60) + 60) % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params,
    trip = getTripById(id),
    actor = trip && resolveTripActor(req, trip);
  if (!trip || !actor)
    return Response.json({ error: "请以小队成员身份打开。" }, { status: 403 });
  const input = args.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "请检查查询条件。" }, { status: 400 });
  const q = input.data,
    plan = trip.plans.find((p) => p.id === q.plan),
    day = plan?.days.find((d) => d.day === q.day);
  if (!day || !plan)
    return Response.json({ error: "方案已更新，请刷新。" }, { status: 409 });
  const city = trip.city,
    booked = trip.bookedHotel ?? null;
  const stopPlace = async (s: (typeof day.stops)[number]) => {
    const p = s.poi ?? (await locate(city, anchor(s)));
    return p
      ? {
          id: p.id,
          name: p.name,
          location: p.location,
          address: "",
          type: s.category,
        }
      : null;
  };
  try {
    if (q.action === "compare") {
      const limit = Math.min(
        q.cap ?? 0,
        ...trip.members.flatMap((m) =>
          m.privateInput?.budgetIncludesLodging && m.privateInput.budgetMax
            ? [m.privateInput.budgetMax * trip.expectedCount]
            : [],
        ),
      );
      return Response.json({
        choice: q.quotes?.find((h) => h.total <= limit)?.id ?? null,
      });
    }
    if (q.action === "search") {
      if (!q.text?.trim())
        return Response.json({ error: "请输入酒店或分店名称。" });
      const r = await amap("place/text", {
        city,
        citylimit: "true",
        keywords: q.text,
        types: "100000",
        offset: "8",
      });
      return Response.json({ hotels: places(r?.pois, city) });
    }
    if (q.action === "booked") {
      if (actor.role !== "organizer" || trip.finishedAt)
        return Response.json(
          { error: "只有发起人能设置小队入住分店。" },
          { status: 403 },
        );
      const raw = await amap("place/detail", { id: q.hotel ?? "" });
      const h = places(raw?.pois, city).find((p) => p.type.includes("住宿"));
      if (!h) return Response.json({ error: "未确认同城酒店分店。" });
      const fresh = getTripById(id)!;
      fresh.bookedHotel = h;
      saveTrip(fresh);
      return Response.json({ booked: h });
    }
    if (q.action === "scene") {
      const stops = await Promise.all(day.stops.map(stopPlace));
      const coords = stops.filter((p) => p !== null);
      const centroid = (list: MapPlace[]) =>
        [0, 1]
          .map((i) =>
            (
              list.reduce((v, p) => v + Number(p.location.split(",")[i]), 0) /
              list.length
            ).toFixed(6),
          )
          .join(",");
      const center = coords.length
        ? centroid(coords)
        : (booked?.location ??
          (await amap("geocode/geo", { city, address: city }))?.geocodes?.[0]
            ?.location);
      const near = async (location: string | undefined, types: string) =>
        location
          ? places(
              (
                await amap("place/around", {
                  location,
                  types,
                  radius: "8000",
                  offset: "25",
                  sortrule: "distance",
                })
              )?.pois,
              city,
            )
          : [];
      const nature = await near(
        center,
        "110101|190201|190202|190204|190205|190206|190207|190208",
      );
      const landscape = nature.filter(
        (p) =>
          !/(停车|厕所|管理|售票|游客|入口|出口|售货|检票|警务|市集|旗舰店)/.test(
            p.name,
          ),
      );
      const natural = landscape.filter((p) => p.type.includes("自然地名"));
      const parks = landscape.filter((p) => !p.type.includes("自然地名"));
      const terrain = [...natural.slice(0, 2), ...parks.slice(0, 3)];
      const all = await Promise.all(
        plan.days.flatMap((d) =>
          d.stops.filter((s) => s.category !== "rest").map(stopPlace),
        ),
      );
      const anchors = [
        ...new Map(
          all.filter((p) => p !== null).map((p) => [p.id, p]),
        ).values(),
      ];
      const hotels = anchors.length
        ? (await near(centroid(anchors), "100100"))
            .filter((h) => !/(\d+号楼|[东西南北]楼|停车场|前台)$/.test(h.name))
            .map((h) => ({
              ...h,
              meanKm:
                anchors.reduce((d, p) => d + km(h.location, p.location), 0) /
                anchors.length,
            }))
            .sort((a, b) => a.meanKm - b.meanKm)
            .slice(0, 5)
        : [];
      return Response.json({
        stops,
        terrain,
        hotels,
        booked,
        center,
        hotelAnchorCount: anchors.length,
      });
    }
    const target = day.stops[q.index],
      prev = day.stops[q.index - 1];
    if (!target || (!q.fromHotel && !prev))
      return Response.json({ error: "请选择具体的目的站。" });
    // 没订酒店也不该卡住行程：改用当天景点的重心作为"临时出发点"来估算，
    // 并在返回里明确标注这是估算，等订好酒店后可重新计算。
    let from = q.fromHotel ? booked : await stopPlace(prev);
    let estimatedFrom: string | null = null;
    if (!from && q.fromHotel) {
      const dayPoints = (
        await Promise.all(
          day.stops.filter((s) => s.category !== "rest").map(stopPlace),
        )
      ).filter((p): p is NonNullable<typeof p> => p !== null);
      if (dayPoints.length) {
        const c = [0, 1]
          .map((i) =>
            (
              dayPoints.reduce(
                (v, p) => v + Number(p.location.split(",")[i]),
                0,
              ) / dayPoints.length
            ).toFixed(6),
          )
          .join(",");
        from = {
          id: "estimated-origin",
          name: "住宿片区附近",
          location: c,
          address: "",
          type: "住宿",
        };
        estimatedFrom = c;
      }
    }
    const to = await stopPlace(target);
    if (!to)
      return Response.json({ error: "目的地的具体位置还没定位到，稍后再试。" });
    if (!from)
      return Response.json({
        error: "还没订酒店，也没能确定当天路线中心，请先补充想去的地点。",
      });
    const hh = target.time.match(/(\d\d):(\d\d)/);
    if (!hh) return Response.json({ error: "该站还没有到达时间。" });
    const arrival = +hh[1] * 60 + +hh[2],
      date = new Date(trip.startDate + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + q.day - 1);
    const walkMax = Math.min(
      Infinity,
      ...trip.members.flatMap((m) =>
        m.privateInput?.maxContinuousWalkMinutes
          ? [m.privateInput.maxContinuousWalkMinutes]
          : [],
      ),
    );
    const cap = Math.min(
      q.cap ?? Infinity,
      ...trip.members.flatMap((m) =>
        m.privateInput?.budgetMax
          ? [m.privateInput.budgetMax * trip.expectedCount]
          : [],
      ),
    );
    const common = { origin: from.location, destination: to.location },
      options: JourneyLeg[] = [];
    const add = (
      mode: string,
      minutes: number,
      walk: number,
      cost: number,
      paths: string[],
      earliest?: number,
    ) => {
      if (
        !Number.isFinite(minutes + walk + cost) ||
        minutes <= 0 ||
        walk < 0 ||
        cost < 0 ||
        cost > cap
      )
        return;
      const depart = earliest ?? arrival - q.buffer - minutes;
      options.push({
        mode,
        minutes,
        walk,
        cost,
        leave: time(depart),
        arrival: time(depart + minutes),
        buffer: arrival - depart - minutes,
        from: from.name,
        to: to.name,
        paths: paths.filter((p) => typeof p === "string" && p.length > 0),
      });
    };
    const w = (await amap("direction/walking", common).catch(() => null))?.route
      ?.paths?.[0];
    type Step = { polyline: string };
    if (w?.duration && Math.ceil(w.duration / 60) <= walkMax)
      add(
        "步行",
        Math.ceil(w.duration / 60),
        Number(w.distance),
        0,
        (w.steps ?? []).map((s: Step) => s.polyline),
      );
    const transit = async (start: number) => {
      const travelDate = new Date(date);
      if (start < 0) travelDate.setUTCDate(travelDate.getUTCDate() - 1);
      return (
        (
          await amap("direction/transit/integrated", {
            ...common,
            city,
            strategy: "0",
            date: travelDate.toISOString().slice(0, 10),
            time: time(start).slice(-5),
          })
        )?.route?.transits ?? []
      );
    };
    const trial = await transit(arrival - q.buffer - 30).catch(() => []);
    const estimate = trial.find(
      (r: { duration: string }) => Number(r.duration) > 0,
    );
    if (estimate) {
      const departure = arrival - q.buffer - Math.ceil(estimate.duration / 60);
      for (const r of await transit(departure).catch(() => [])) {
        const duration = Math.ceil(Number(r.duration) / 60);
        if (
          departure + duration > arrival - q.buffer ||
          typeof r.cost !== "string" ||
          !r.cost.trim() ||
          !r.walking_distance
        )
          continue;
        if (
          Number.isFinite(walkMax) &&
          r.segments.some(
            (s: { walking?: { duration?: string } }) =>
              !s.walking?.duration || Number(s.walking.duration) > walkMax * 60,
          )
        )
          continue;
        // 逐段拼出"坐几路 · 坐几站 · 在哪上车/下车"，方便直接念给用户听
        type BusLine = {
          name?: string;
          via_num?: string;
          via_stops?: unknown[];
          departure_stop?: { name?: string };
          arrival_stop?: { name?: string };
        };
        type Seg = {
          bus?: { buslines?: BusLine[] };
          walking?: { distance?: string };
          railway?: {
            name?: string;
            departure_stop?: { name?: string };
            arrival_stop?: { name?: string };
          };
        };
        const names = r.segments
          .map((s: Seg) => {
            const line = s.bus?.buslines?.[0];
            if (line?.name) {
              // 站数优先取 via_num；高德偶尔返回 0，此时用 via_stops 的条数兜底
              const listed = Number(line.via_num);
              const stops =
                Number.isFinite(listed) && listed > 0
                  ? listed
                  : Array.isArray(line.via_stops) && line.via_stops.length > 0
                    ? line.via_stops.length - 1
                    : 0;
              // 上下车站名挂在 buslines[0] 内，而非 segment.bus 上
              const board = line.departure_stop?.name;
              const alight = line.arrival_stop?.name;
              // 线路名里的"（白堤--吴山广场总站）"对用户是噪音，去掉再念更清楚。
              // 高德会给出嵌套括号（如"7路(城站火车站(地铁A1口)--灵隐)"），
              // 所以从末尾向外找配对括号，只要括号内含"起--终"式区间就整段剥掉，直到稳定。
              let clean = line.name;
              for (let guard = 0; guard < 6; guard++) {
                let depth = 0,
                  end = -1,
                  start = -1;
                for (let i = clean.length - 1; i >= 0; i--) {
                  const ch = clean[i];
                  if (ch === ")" || ch === "）") {
                    if (depth === 0) end = i;
                    depth++;
                  } else if (ch === "(" || ch === "（") {
                    depth--;
                    if (depth === 0 && end >= 0) {
                      start = i;
                      break;
                    }
                  }
                }
                if (start < 0 || end < 0) break;
                if (!/--|—|–/.test(clean.slice(start + 1, end))) break;
                clean = (clean.slice(0, start) + clean.slice(end + 1)).trim();
              }
              clean = clean.replace(/[（(]\s*[)）]/g, "").trim();
              const parts = [clean || line.name];
              if (stops > 0) parts.push(`坐 ${stops} 站`);
              if (board && alight && board !== alight)
                parts.push(`${board} 上车，${alight} 下车`);
              else if (board) parts.push(`${board} 上车`);
              return parts.join("，");
            }
            if (s.railway?.name) {
              const depart = s.railway.departure_stop?.name;
              const arrive = s.railway.arrival_stop?.name;
              return depart && arrive
                ? `${s.railway.name}（${depart} → ${arrive}）`
                : s.railway.name;
            }
            const walkKm = Number(s.walking?.distance);
            return Number.isFinite(walkKm) && walkKm > 0
              ? `步行约 ${Math.round(walkKm)} 米`
              : "";
          })
          .filter(Boolean);
        const paths = r.segments.flatMap(
          (s: { walking?: { steps?: Step[] }; bus?: { buslines?: Step[] } }) =>
            [
              ...(s.walking?.steps ?? []).map((step) => step.polyline),
              s.bus?.buslines?.[0]?.polyline,
            ].filter(Boolean),
        );
        if (names.length)
          add(
            names.join(" → "),
            duration,
            Number(r.walking_distance),
            Number(r.cost) * trip.expectedCount,
            paths,
            departure,
          );
      }
    }
    options.sort((a, b) => a.minutes - b.minutes || a.walk - b.walk);
    const leg = options[0];
    if (!leg)
      return Response.json({
        error: "没有查到同时符合预算、到达时段和步行条件的走法。",
      });
    const end = prev?.time.match(/\d\d:\d\d/g)?.at(-1);
    const clash = !q.fromHotel && end && leg.leave < end;
    // 建议几点出门：在最早可行班次上再往前留 10 分钟余量（找站、买票、上厕所）
    const leaveMin = (() => {
      const [h, m] = leg.leave.split(":").map(Number);
      return h * 60 + m;
    })();
    const suggestLeave = time(leaveMin - 10);
    const arriveAt = time(leaveMin - 10 + leg.minutes);
    const isFirstLeg = q.index === 0;
    const tripTip = estimatedFrom
      ? `你们还没定酒店，我先按这一天景点的中心位置估算：从这里过去约 ${leg.minutes} 分钟。` +
        `订好酒店告诉我具体位置，我再按真实出发地重算。`
      : isFirstLeg
        ? `从住处过去大概 ${leg.minutes} 分钟，${suggestLeave} 左右出门，${arriveAt} 前能到。`
        : `这段约 ${leg.minutes} 分钟，${suggestLeave} 出发，${arriveAt} 到。`;
    return Response.json({
      leg,
      tip: tripTip,
      suggestLeave,
      estimatedOrigin: estimatedFrom,
      notice: clash
        ? "赶不上原定时间。建议缩短上一站停留，或把本站往后移。"
        : "",
      checkedAt: new Date().toISOString(),
    });
  } catch {
    return Response.json({ error: "高德本次查询未成功，请稍后重试。" });
  }
}
