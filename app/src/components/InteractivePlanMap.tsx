"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BedDouble,
  Camera,
  Car,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Compass,
  ExternalLink,
  Footprints,
  Lock,
  Navigation,
  Sparkles,
  Square,
  Ticket,
  TrainFront,
  Utensils,
} from "lucide-react";
import { useFoxCompanion } from "@/components/FoxCompanionProvider";
import { HANGZHOU_DISTRICTS_GEO } from "@/lib/hangzhouMapData";
import {
  buildAmapUrl,
  estimateHangzhouTransit,
  extractAnyCityMappedStops,
  isHangzhouCity,
  resolveUniversalStayAnchor,
} from "@/lib/hangzhouLodging";
import { JournalCardMaker } from "@/components/JournalCardMaker";
import { getDefaultSpotPhoto } from "@/lib/journalCard";
import { getStopCompanionGuide } from "@/lib/stopCompanionGuide";
import type { DayPlan, PlanOption, PlanStop, PublicTripView } from "@/lib/types";

interface InteractivePlanMapProps {
  trip: PublicTripView;
  plan?: PlanOption | null;
  allowPlanSwitch?: boolean;
  compactHeader?: boolean;
  splitLayout?: boolean;
  onToggleStop: (stopKey: string) => Promise<void> | void;
  onTogglePrep: (prepKey: string) => Promise<void> | void;
  busyKey?: string | null;
  heading?: string;
}

interface RichStation {
  key: string;
  day: number;
  dayLocked: boolean;
  dayTheme: string;
  orderInDay: number;
  globalOrder: number;
  stop: PlanStop;
  shortName: string;
  lon: number;
  lat: number;
}

const DISTRICT_FILLS: Record<string, string> = {
  上城区: "#f0ecdf",
  拱墅区: "#ebe9de",
  西湖区: "#e9ede4",
  滨江区: "#e7eae4",
  萧山区: "#ebe8df",
  余杭区: "#e8ebe3",
};

const WEST_LAKE_COORDS: Array<[number, number]> = [
  [120.131, 30.256],
  [120.145, 30.26],
  [120.156, 30.255],
  [120.155, 30.241],
  [120.144, 30.232],
  [120.131, 30.236],
  [120.127, 30.247],
];

const BAI_CAUSEWAY: Array<[number, number]> = [
  [120.1518, 30.2588],
  [120.1445, 30.2572],
  [120.1375, 30.2556],
];

const SU_CAUSEWAY: Array<[number, number]> = [
  [120.1355, 30.2545],
  [120.137, 30.244],
  [120.1385, 30.2345],
];

const GRAND_CANAL_COORDS: Array<[number, number]> = [
  [120.132, 30.332],
  [120.137, 30.319],
  [120.141, 30.308],
  [120.145, 30.298],
  [120.155, 30.288],
  [120.161, 30.279],
  [120.175, 30.275],
];

const BAO_SHI_HILL: Array<[number, number]> = [
  [120.136, 30.264],
  [120.148, 30.266],
  [120.154, 30.261],
  [120.144, 30.259],
];

const WU_SHAN_HILL: Array<[number, number]> = [
  [120.159, 30.239],
  [120.168, 30.241],
  [120.17, 30.234],
  [120.161, 30.233],
];

const XIXI_COORDS: Array<[number, number]> = [
  [120.056, 30.275],
  [120.073, 30.28],
  [120.086, 30.271],
  [120.079, 30.258],
  [120.06, 30.26],
];

const QIANTANG_RIVER_COORDS: Array<[number, number]> = [
  [120.115, 30.185],
  [120.145, 30.205],
  [120.176, 30.224],
  [120.208, 30.246],
  [120.236, 30.265],
];

function approxSegmentKm(
  aLon: number,
  aLat: number,
  bLon: number,
  bLat: number
): number | null {
  if (
    !Number.isFinite(aLon) ||
    !Number.isFinite(aLat) ||
    !Number.isFinite(bLon) ||
    !Number.isFinite(bLat)
  ) {
    return null;
  }
  const cosLat = Math.cos((((aLat + bLat) / 2) * Math.PI) / 180);
  const dx = (bLon - aLon) * 111.32 * cosLat;
  const dy = (bLat - aLat) * 110.57;
  const km = Math.hypot(dx, dy);
  return km >= 0.15 ? Number(km.toFixed(1)) : null;
}

function segmentMidpoint(
  a: { x: number; y: number },
  b: { x: number; y: number }
): { x: number; y: number; dist: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const curve = dist < 1 ? 0 : Math.min(26, dist * 0.16);
  const cx = (a.x + b.x) / 2 - (dist > 0 ? (dy / dist) * curve : 0);
  const cy = (a.y + b.y) / 2 + (dist > 0 ? (dx / dist) * curve : 0);
  // Quadratic Bezier midpoint at t = 0.5
  return {
    x: Number((0.25 * a.x + 0.5 * cx + 0.25 * b.x).toFixed(1)),
    y: Number((0.25 * a.y + 0.5 * cy + 0.25 * b.y).toFixed(1)),
    dist,
  };
}

function smoothClosed(pts: Array<{ x: number; y: number }>): string {
  if (pts.length < 3) return "";
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: Number(((a.x + b.x) / 2).toFixed(1)),
    y: Number(((a.y + b.y) / 2).toFixed(1)),
  });
  const start = mid(pts[pts.length - 1], pts[0]);
  let d = `M${start.x},${start.y}`;
  for (let i = 0; i < pts.length; i++) {
    const m = mid(pts[i], pts[(i + 1) % pts.length]);
    d += `Q${pts[i].x},${pts[i].y} ${m.x},${m.y}`;
  }
  return `${d}Z`;
}

function smoothOpen(pts: Array<{ x: number; y: number }>): string {
  if (pts.length < 2) return "";
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = ((pts[i].x + pts[i + 1].x) / 2).toFixed(1);
    const my = ((pts[i].y + pts[i + 1].y) / 2).toFixed(1);
    d += `Q${pts[i].x},${pts[i].y} ${mx},${my}`;
  }
  const last = pts[pts.length - 1];
  return `${d}L${last.x},${last.y}`;
}

function segmentCurve(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return `M${a.x},${a.y}L${b.x},${b.y}`;
  const curve = Math.min(26, dist * 0.16);
  const mx = (a.x + b.x) / 2 - (dy / dist) * curve;
  const my = (a.y + b.y) / 2 + (dx / dist) * curve;
  return `M${a.x},${a.y}Q${mx.toFixed(1)},${my.toFixed(1)} ${b.x},${b.y}`;
}

function polyRingToD(
  ring: Array<[number, number]>,
  proj: (lo: number, la: number) => { x: number; y: number }
): string {
  if (ring.length < 3) return "";
  const pts = ring.map(([lo, la]) => proj(lo, la));
  return (
    `M${pts[0].x},${pts[0].y}` +
    pts
      .slice(1)
      .map((p) => `L${p.x},${p.y}`)
      .join("") +
    "Z"
  );
}

interface LabelBox {
  rx: number;
  ry: number;
  w: number;
  h: number;
}

function overlapArea(a: LabelBox, b: LabelBox): number {
  const ox = Math.max(0, Math.min(a.rx + a.w, b.rx + b.w) - Math.max(a.rx, b.rx));
  const oy = Math.max(0, Math.min(a.ry + a.h, b.ry + b.h) - Math.max(a.ry, b.ry));
  return ox * oy;
}

function computeNonOverlappingLabels(
  items: Array<{ key: string; text: string; x: number; y: number }>,
  width: number,
  height: number,
  reserved: LabelBox[]
): Record<string, LabelBox> {
  const placed: LabelBox[] = [...reserved];
  const pinBoxes: LabelBox[] = items.map((it) => ({
    rx: it.x - 16,
    ry: it.y - 16,
    w: 32,
    h: 32,
  }));
  const result: Record<string, LabelBox> = {};

  for (const it of items) {
    const w = Math.max(58, it.text.length * 11.4 + 18);
    const h = 24;
    const candidates: LabelBox[] = [
      { rx: it.x + 19, ry: it.y - h / 2, w, h }, // right
      { rx: it.x - 19 - w, ry: it.y - h / 2, w, h }, // left
      { rx: it.x - w / 2, ry: it.y - 20 - h, w, h }, // top
      { rx: it.x - w / 2, ry: it.y + 20, w, h }, // bottom
      { rx: it.x + 14, ry: it.y - 18 - h, w, h }, // top-right
      { rx: it.x - 14 - w, ry: it.y - 18 - h, w, h }, // top-left
      { rx: it.x + 14, ry: it.y + 18, w, h }, // bottom-right
      { rx: it.x - 14 - w, ry: it.y + 18, w, h }, // bottom-left
      { rx: it.x + 22, ry: it.y - 36 - h, w, h }, // higher right
      { rx: it.x - 22 - w, ry: it.y + 34, w, h }, // lower left
    ];

    let best = candidates[0];
    let bestScore = Infinity;
    for (let ci = 0; ci < candidates.length; ci++) {
      const c = candidates[ci];
      let score = ci * 8;
      // 严惩超出画布边界或压住左上角图例
      if (c.rx < 10) score += (10 - c.rx) * 60;
      if (c.rx + c.w > width - 10) score += (c.rx + c.w - (width - 10)) * 60;
      if (c.ry < 42) score += (42 - c.ry) * 50;
      if (c.ry + c.h > height - 10) score += (c.ry + c.h - (height - 10)) * 60;
      for (const p of placed) {
        const padded = { rx: p.rx - 4, ry: p.ry - 3, w: p.w + 8, h: p.h + 6 };
        score += overlapArea(c, padded) * 12;
      }
      for (const pb of pinBoxes) {
        score += overlapArea(c, pb) * 20;
      }
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }

    const clamped: LabelBox = {
      rx: Math.max(8, Math.min(width - w - 8, best.rx)),
      ry: Math.max(38, Math.min(height - h - 8, best.ry)),
      w,
      h,
    };
    placed.push(clamped);
    result[it.key] = clamped;
  }

  return result;
}

function buildGenericShortName(name: string): string {
  const clean = name.replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, "").trim();
  return clean.length > 9 ? `${clean.slice(0, 9)}…` : clean;
}

export function InteractivePlanMap({
  trip,
  plan: forcedPlan,
  allowPlanSwitch = true,
  compactHeader = false,
  splitLayout = false,
  onToggleStop,
  onTogglePrep,
  busyKey = null,
  heading = "随行点亮地图",
}: InteractivePlanMapProps) {
  const { say } = useFoxCompanion();
  const isHz = isHangzhouCity(trip.city);
  const [livePhotoMap, setLivePhotoMap] = useState<
    Record<string, { photoUrl: string | null; rankBadge: string | null }>
  >({});
  const [failedPhotoUrls, setFailedPhotoUrls] = useState<Record<string, boolean>>({});
  const [pickedPlanId, setPickedPlanId] = useState<string>(
    forcedPlan?.id || trip.activePlanId || trip.plans[0]?.id || ""
  );
  const activePlan: PlanOption | undefined = useMemo(
    () =>
      forcedPlan ??
      trip.plans.find((p) => p.id === pickedPlanId) ??
      trip.plans.find((p) => p.id === trip.activePlanId) ??
      trip.plans[0],
    [forcedPlan, pickedPlanId, trip.activePlanId, trip.plans]
  );

  const [selectedDay, setSelectedDay] = useState<number | "all">(
    activePlan?.days[0]?.day ?? 1
  );
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [showChecklistDrawer, setShowChecklistDrawer] = useState<boolean>(false);
  const [rightTab, setRightTab] = useState<"guide" | "photo">("guide");
  const [showStationPrep, setShowStationPrep] = useState<boolean>(false);

  const visitedSet = useMemo(
    () => new Set(trip.myVisitedStopKeys ?? []),
    [trip.myVisitedStopKeys]
  );
  const prepSet = useMemo(
    () => new Set(trip.myCheckedPrepKeys ?? []),
    [trip.myCheckedPrepKeys]
  );

  const allStations: RichStation[] = useMemo(() => {
    if (!activePlan) return [];
    const mapped = extractAnyCityMappedStops(activePlan.days, trip.city);
    const mappedByKey = new Map(mapped.map((m) => [m.key, m]));
    const out: RichStation[] = [];
    let g = 0;
    for (const d of activePlan.days) {
      let inDay = 0;
      for (const s of d.stops) {
        if (s.walkStatus === "blocked") continue;
        g += 1;
        inDay += 1;
        const key = `${d.day}:${s.id}`;
        const m = mappedByKey.get(key);
        out.push({
          key,
          day: d.day,
          dayLocked: d.locked,
          dayTheme: d.theme,
          orderInDay: inDay,
          globalOrder: g,
          stop: s,
          shortName: m ? m.shortName : buildGenericShortName(s.poiName || s.name),
          lon: m?.lon ?? NaN,
          lat: m?.lat ?? NaN,
        });
      }
    }
    return out;
  }, [activePlan, trip.city]);

  const visibleStations = useMemo(() => {
    if (selectedDay === "all") return allStations;
    return allStations.filter((st) => st.day === selectedDay);
  }, [allStations, selectedDay]);

  const currentStation: RichStation | null = useMemo(() => {
    const inVis = visibleStations.find((s) => s.key === selectedKey);
    if (inVis) return inVis;
    return visibleStations[0] ?? allStations[0] ?? null;
  }, [allStations, selectedKey, visibleStations]);

  // 自动按「当前城市 + 当前站点」联网筛选真实高清实景图（飞猪 search-poi / 高德实景图，客户端按 key 缓存）
  const livePhotoKey = currentStation
    ? `${trip.city}::${currentStation.stop.poiName || currentStation.stop.name}::${currentStation.stop.category}`
    : "";
  const livePhotoEntry = livePhotoKey ? livePhotoMap[livePhotoKey] : undefined;

  useEffect(() => {
    if (!currentStation || !livePhotoKey || livePhotoMap[livePhotoKey] !== undefined) {
      return;
    }
    let alive = true;
    const ctrl = new AbortController();
    const qs = new URLSearchParams({
      city: trip.city,
      name: currentStation.stop.poiName || currentStation.stop.name,
      category: currentStation.stop.category,
    });
    fetch(`/api/spots/photo?${qs.toString()}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: { photoUrl?: string | null; rankBadge?: string | null } | null
        ) => {
          if (!alive) return;
          setLivePhotoMap((prev) => ({
            ...prev,
            [livePhotoKey]: {
              photoUrl: data?.photoUrl ?? null,
              rankBadge: data?.rankBadge ?? null,
            },
          }));
        }
      )
      .catch(() => {});
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [currentStation, livePhotoKey, livePhotoMap, trip.city]);

  const stayAnchor = useMemo(
    () => resolveUniversalStayAnchor(trip.lodging, trip.city),
    [trip.city, trip.lodging]
  );

  // 准备清单总统计（基于当前选中的天或全程）
  const visiblePrepEntries = useMemo(() => {
    return visibleStations.flatMap((st) => {
      const g = getStopCompanionGuide(st.stop, trip.city);
      return g.prepItems.map((item) => ({
        prepKey: `${st.key}::${item.id}`,
        stationName: st.shortName,
        stationKey: st.key,
        day: st.day,
        tag: item.tag,
        text: item.text,
      }));
    });
  }, [trip.city, visibleStations]);

  const prepDoneCount = useMemo(
    () => visiblePrepEntries.filter((e) => prepSet.has(e.prepKey)).length,
    [prepSet, visiblePrepEntries]
  );

  const visibleLitCount = useMemo(
    () => visibleStations.filter((st) => visitedSet.has(st.key)).length,
    [visibleStations, visitedSet]
  );
  const totalLitCount = useMemo(
    () => allStations.filter((st) => visitedSet.has(st.key)).length,
    [allStations, visitedSet]
  );

  const svgW = 720;
  const svgH = 390;

  // 全国通用真实地理投影：只要当天站点包含真实经纬度（杭州及其他任意城市均适用），按真实方位等比缩放
  const hasRealGeo = useMemo(
    () =>
      visibleStations.filter(
        (s) => Number.isFinite(s.lon) && Number.isFinite(s.lat)
      ).length >= 2,
    [visibleStations]
  );

  const hzProjection = useMemo(() => {
    if (!hasRealGeo && !isHz) return null;
    const valid = visibleStations.filter(
      (s) => Number.isFinite(s.lon) && Number.isFinite(s.lat)
    );
    if (valid.length === 0) return null;
    const avgLat = valid.reduce((sum, s) => sum + s.lat, 0) / valid.length;
    const cosLat = Math.cos((avgLat * Math.PI) / 180);
    const lons = valid.map((s) => s.lon);
    const lats = valid.map((s) => s.lat);
    if (stayAnchor) {
      const nearDay = valid.some(
        (s) =>
          Math.hypot(
            (s.lon - stayAnchor.lon) * 111 * cosLat,
            (s.lat - stayAnchor.lat) * 111
          ) <= 8
      );
      if (nearDay || selectedDay === "all") {
        lons.push(stayAnchor.lon);
        lats.push(stayAnchor.lat);
      }
    }
    if (isHz) {
      const nearLake = valid.some((s) => s.lat < 30.275 && s.lon > 120.11);
      if (nearLake) {
        lons.push(120.132, 120.168);
        lats.push(30.236, 30.261);
      }
    }
    const minLo = Math.min(...lons);
    const maxLo = Math.max(...lons);
    const minLa = Math.min(...lats);
    const maxLa = Math.max(...lats);
    const padLo = Math.max(0.0046, (maxLo - minLo) * 0.34);
    const padLa = Math.max(0.0032, (maxLa - minLa) * 0.34);
    const lo0 = minLo - padLo;
    const lo1 = maxLo + padLo;
    const la0 = minLa - padLa;
    const la1 = maxLa + padLa;
    const spanX = (lo1 - lo0) * cosLat;
    const spanY = la1 - la0;
    const sc = Math.min((svgW - 64) / spanX, (svgH - 76) / spanY);
    const ox = (svgW - spanX * sc) / 2;
    const oy = (svgH - spanY * sc) / 2 + 10;

    return (lon: number, lat: number) => ({
      x: Number((ox + (lon - lo0) * cosLat * sc).toFixed(1)),
      y: Number((oy + (la1 - lat) * sc).toFixed(1)),
    });
  }, [hasRealGeo, isHz, selectedDay, stayAnchor, visibleStations]);

  // 给过近的站点做微小视觉防重叠偏移（不改真实坐标，仅防圆点完全重合）
  const stationPositions = useMemo(() => {
    const out: Record<string, { x: number; y: number }> = {};
    if (hzProjection) {
      const valid = visibleStations.filter(
        (s) => Number.isFinite(s.lon) && Number.isFinite(s.lat)
      );
      const fallbackLon = valid[0]?.lon ?? 120.16;
      const fallbackLat = valid[0]?.lat ?? 30.255;
      const placed: Array<{ x: number; y: number }> = [];
      for (const st of visibleStations) {
        let { x, y } = hzProjection(
          Number.isFinite(st.lon) ? st.lon : fallbackLon,
          Number.isFinite(st.lat) ? st.lat : fallbackLat
        );
        for (let iter = 0; iter < 6; iter++) {
          const hit = placed.find((p) => Math.hypot(p.x - x, p.y - y) < 32);
          if (!hit) break;
          const angle = iter * 1.15 + 0.5;
          x = Number(Math.max(48, Math.min(svgW - 48, x + Math.cos(angle) * 28)).toFixed(1));
          y = Number(Math.max(64, Math.min(svgH - 42, y + Math.sin(angle) * 24)).toFixed(1));
        }
        placed.push({ x, y });
        out[st.key] = { x, y };
      }
      return out;
    }

    // 无真实坐标兜底：美观蛇形手绘小径
    const n = Math.max(1, visibleStations.length);
    const padX = 95;
    const usableW = svgW - padX * 2;
    visibleStations.forEach((st, idx) => {
      const t = n === 1 ? 0.5 : idx / (n - 1);
      const x = Number((padX + t * usableW).toFixed(1));
      const wave = n <= 2 ? 0 : Math.sin(t * Math.PI * (n >= 5 ? 2.1 : 1.4)) * 78;
      const y = Number((svgH * 0.54 - wave).toFixed(1));
      out[st.key] = { x, y };
    });
    return out;
  }, [hzProjection, visibleStations]);

  const hotelScreenPos = useMemo(() => {
    if (!hzProjection || !stayAnchor) return null;
    const p = hzProjection(stayAnchor.lon, stayAnchor.lat);
    if (p.x < 18 || p.x > svgW - 18 || p.y < 32 || p.y > svgH - 18) return null;
    return p;
  }, [hzProjection, isHz, stayAnchor]);

  const labelBoxes = useMemo(() => {
    const reserved: LabelBox[] = [
      { rx: 8, ry: 8, w: 300, h: 32 }, // 左上角图例
    ];
    if (hotelScreenPos && stayAnchor) {
      const hw = Math.max(62, stayAnchor.shortLabel.length * 10.5 + 20);
      reserved.push({
        rx: hotelScreenPos.x - hw / 2,
        ry: hotelScreenPos.y - 36,
        w: hw,
        h: 48,
      });
    }
    return computeNonOverlappingLabels(
      visibleStations.map((st) => ({
        key: st.key,
        text: st.shortName,
        x: stationPositions[st.key]?.x ?? svgW / 2,
        y: stationPositions[st.key]?.y ?? svgH / 2,
      })),
      svgW,
      svgH,
      reserved
    );
  }, [hotelScreenPos, stationPositions, stayAnchor, visibleStations]);

  if (!activePlan || allStations.length === 0) return null;

  const currentIdx = currentStation
    ? visibleStations.findIndex((s) => s.key === currentStation.key)
    : -1;
  const currentGuide = currentStation
    ? getStopCompanionGuide(currentStation.stop, trip.city)
    : null;
  const currentLit = currentStation ? visitedSet.has(currentStation.key) : false;
  const currentTransit =
    stayAnchor &&
    currentStation &&
    Number.isFinite(currentStation.lon) &&
    Number.isFinite(currentStation.lat)
      ? estimateHangzhouTransit(
          stayAnchor.lon,
          stayAnchor.lat,
          currentStation.lon,
          currentStation.lat
        )
      : null;

  const currentDayObj: DayPlan | undefined =
    selectedDay === "all"
      ? undefined
      : activePlan.days.find((d) => d.day === selectedDay);

  const showXixi =
    isHz && visibleStations.some((s) => s.lon < 120.1);
  const showCanal =
    isHz &&
    (selectedDay === "all" || visibleStations.some((s) => s.lat > 30.272));

  const pct =
    visibleStations.length > 0
      ? Math.round((visibleLitCount / visibleStations.length) * 100)
      : 0;

  const dayTelemetry = useMemo(() => {
    let sightCnt = 0;
    let mealCnt = 0;
    let restCnt = 0;
    let totalWalkMin = 0;
    for (const st of visibleStations) {
      if (st.stop.category === "meal") mealCnt += 1;
      else if (st.stop.category === "rest") restCnt += 1;
      else sightCnt += 1;
      if (typeof st.stop.walkMinutes === "number" && st.stop.walkMinutes > 0) {
        totalWalkMin += st.stop.walkMinutes;
      }
    }
    const nextUnlit = visibleStations.find((st) => !visitedSet.has(st.key)) ?? null;
    return { sightCnt, mealCnt, restCnt, totalWalkMin, nextUnlit };
  }, [visibleStations, visitedSet]);

  return (
    <section
      className={
        splitLayout
          ? "grid grid-cols-1 items-start gap-5 lg:grid-cols-12"
          : "overflow-hidden rounded-[28px] border border-[#E2DACB] bg-[#FFFDF9] shadow-[0_8px_28px_rgba(36,77,67,0.06)]"
      }
    >
      <div
        className={
          splitLayout
            ? "overflow-hidden rounded-[28px] border border-[#DFD8CA] bg-[#FFFDF9] shadow-[0_10px_30px_rgba(36,77,67,0.07)] lg:sticky lg:top-5 lg:col-span-7"
            : ""
        }
      >
      {/* 头部标题 + 按天胶囊 + 防漏清单开关 */}
      <div
        className={`space-y-2.5 border-b border-[#EAE3D6] bg-gradient-to-r from-[#F4F8F5] via-[#FBF9F4] to-[#FFFDF9] px-4 sm:px-5 ${
          compactHeader ? "py-3" : "py-4"
        }`}
      >
        {!compactHeader && (
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#E4F1EB] text-[#1E4F42]">
                  <Compass size={14} />
                </span>
                <h3 className="font-editorial text-lg font-bold text-[#1D342C]">
                  {trip.city} · {heading}
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] text-[#5B6961]">
                点击站点查看游玩建议、拍美食生成手账卡并逐站打卡点亮
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowChecklistDrawer((v) => !v)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                showChecklistDrawer
                  ? "border-[#244D43] bg-[#244D43] text-white"
                  : "border-[#D1DCD5] bg-white text-[#1E4F42] hover:bg-[#ECF4EF]"
              }`}
            >
              <ClipboardCheck size={14} />
              防漏清单 {prepDoneCount}/{visiblePrepEntries.length}
            </button>
          </div>
        )}

        {/* 多方案切换（仅共同方案页且有 >= 2 套时展示） */}
        {allowPlanSwitch && !forcedPlan && trip.plans.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-[#5C6662]">查看方案：</span>
            {trip.plans.map((p, idx) => {
              const active = p.id === activePlan.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPickedPlanId(p.id);
                    setSelectedKey("");
                  }}
                  className={`cursor-pointer rounded-full px-3 py-1 font-medium transition ${
                    active
                      ? "bg-[#2E7D6F] text-white"
                      : "bg-white text-[#526058] ring-1 ring-[#DCE1D6] hover:bg-[#F1F5F2]"
                  }`}
                >
                  方案 {idx + 1}：{p.title.replace(/^[^·]*·\s*/, "").slice(0, 10)}
                </button>
              );
            })}
          </div>
        )}

        {/* 按天切换胶囊 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {activePlan.days.map((d) => {
              const dayStations = allStations.filter((s) => s.day === d.day);
              const dayLit = dayStations.filter((s) => visitedSet.has(s.key)).length;
              const allDone = dayStations.length > 0 && dayLit === dayStations.length;
              const active = selectedDay === d.day;
              return (
                <button
                  key={d.day}
                  type="button"
                  onClick={() => {
                    setSelectedDay(d.day);
                    setSelectedKey("");
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#244D43] text-white shadow-2xs"
                      : "bg-[#F1EEE5] text-[#4E5C54] hover:bg-[#E5E1D5]"
                  }`}
                >
                  第 {d.day} 天
                  <span
                    className={`rounded-full px-1.5 py-0 text-[10px] ${
                      active
                        ? "bg-white/20 text-white"
                        : allDone
                          ? "bg-[#DCEFE4] text-[#1D614B]"
                          : "bg-white/80 text-[#66726A]"
                    }`}
                  >
                    {dayLit}/{dayStations.length}
                  </span>
                  {d.locked && <Lock size={10} className="opacity-75" />}
                </button>
              );
            })}
            {activePlan.days.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDay("all");
                  setSelectedKey("");
                }}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  selectedDay === "all"
                    ? "bg-[#244D43] text-white"
                    : "bg-[#F1EEE5] text-[#4E5C54] hover:bg-[#E5E1D5]"
                }`}
              >
                全程 ({totalLitCount}/{allStations.length})
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[#4C5C54]">
              <strong className="text-sm text-[#245F50]">{visibleLitCount}</strong>{" "}
              / {visibleStations.length} 已亮
            </span>
            {compactHeader && (
              <button
                type="button"
                onClick={() => setShowChecklistDrawer((v) => !v)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  showChecklistDrawer
                    ? "border-[#244D43] bg-[#244D43] text-white"
                    : "border-[#D4DFD7] bg-white text-[#1E4F42] hover:bg-[#ECF4EF]"
                }`}
              >
                <ClipboardCheck size={13} />
                清单 {prepDoneCount}/{visiblePrepEntries.length}
              </button>
            )}
          </div>
        </div>

        {/* 进度条 */}
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6E3D7]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2E7D6F] to-[#E07A5F] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          {currentDayObj && (
            <p className="text-[11px] text-[#5B6860]">
              当日主题：{currentDayObj.theme}
              {currentDayObj.meetPlace ? ` · 碰头参考：${currentDayObj.meetPlace}` : ""}
            </p>
          )}
        </div>
      </div>

      {/* 可折叠：当日防漏准备总清单 */}
      {showChecklistDrawer && (
        <div className="border-b border-[#E5DEC9] bg-[#FBF8F0] px-5 py-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#3C3323]">
              {selectedDay === "all" ? "全程" : `第 ${selectedDay} 天`}出发防漏清单（仅自己可见，自动保存）
            </p>
            <span className="text-[11px] text-[#6E6454]">
              已准备 {prepDoneCount} / {visiblePrepEntries.length} 项
            </span>
          </div>
          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {visiblePrepEntries.map((item) => {
              const checked = prepSet.has(item.prepKey);
              return (
                <button
                  key={item.prepKey}
                  type="button"
                  disabled={busyKey === item.prepKey}
                  onClick={() => void onTogglePrep(item.prepKey)}
                  className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition ${
                    checked
                      ? "border-[#D4DFD6] bg-[#F2F7F4] text-[#6D7B73] line-through"
                      : "border-[#E7E0CE] bg-white text-[#242B28] hover:border-[#C5BA9E]"
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#2E7D6F]" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#999284]" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span
                      className={`mr-1.5 inline-block rounded-full px-1.5 py-0 text-[10px] font-medium no-underline ${
                        item.tag === "门票/预约"
                          ? "bg-[#FBECE3] text-[#A8472A]"
                          : item.tag === "随身物品"
                            ? "bg-[#E8F3EE] text-[#225C4D]"
                            : "bg-[#EFECE3] text-[#5B584E]"
                      }`}
                    >
                      {item.tag}
                    </span>
                    {item.text}
                    <span className="ml-1.5 text-[10px] text-[#848C86]">
                      （{item.stationName}）
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 交互地图画布 */}
      <div className="relative bg-[#E8EDE5]">
        {/* 左上角图例 */}
        <div className="pointer-events-none absolute top-2.5 left-3 z-10 flex flex-wrap items-center gap-2.5 rounded-full border border-[#D4DCD2] bg-white/92 px-3 py-1 text-[10.5px] text-[#49574F] backdrop-blur-sm">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#286A59]" />
            景点已亮
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D96B4D]" />
            餐厅已亮
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border border-[#6E7A73] bg-white" />
            待到达
          </span>
          {hotelScreenPos && (
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#8F5D19]" />
              酒店
            </span>
          )}
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label={`${trip.city}随行点亮行程地图`}
          className="h-auto w-full select-none"
        >
          <defs>
            <clipPath id={`plan-map-clip-${trip.id}`}>
              <rect x="0" y="0" width={svgW} height={svgH} />
            </clipPath>
            <radialGradient id="lit-sight-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#286A59" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#286A59" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="lit-meal-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#D96B4D" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#D96B4D" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="wc-sage-wash" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#BFD9C7" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#BFD9C7" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="wc-peach-wash" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F2D2BE" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#F2D2BE" stopOpacity="0" />
            </radialGradient>
            <pattern
              id="wc-journal-grid"
              width="36"
              height="36"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(8)"
            >
              <path
                d="M 36 0 L 0 0 0 36"
                fill="none"
                stroke="#C9C3B3"
                strokeWidth="0.65"
                strokeOpacity="0.34"
              />
            </pattern>
            <pattern
              id="wc-paper-dots"
              width="14"
              height="14"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="0.6" fill="#9A9484" fillOpacity="0.16" />
            </pattern>
          </defs>

          <g clipPath={`url(#plan-map-clip-${trip.id})`}>
            {isHz && hzProjection ? (
              <>
                <rect x="0" y="0" width={svgW} height={svgH} fill="#F4F0E6" />

                {/* 杭州真实主城行政区边界 */}
                {HANGZHOU_DISTRICTS_GEO.map((dist) => (
                  <g key={dist.adcode}>
                    {dist.rings.map((ring, ri) => (
                      <path
                        key={`${dist.adcode}-${ri}`}
                        d={polyRingToD(ring, hzProjection)}
                        fill={DISTRICT_FILLS[dist.name] ?? "#EFEBE0"}
                        stroke="#FCFBF7"
                        strokeWidth="2.4"
                        strokeLinejoin="round"
                      />
                    ))}
                  </g>
                ))}

                {/* 温柔水彩手账肌理：淡绿/暖杏晕染 + 细街道参考网格 + 纸点纹 */}
                <circle cx="115" cy="88" r="155" fill="url(#wc-sage-wash)" className="pointer-events-none" />
                <circle cx="620" cy="310" r="165" fill="url(#wc-sage-wash)" className="pointer-events-none" />
                <circle cx="590" cy="70" r="130" fill="url(#wc-peach-wash)" className="pointer-events-none" />
                <rect x="0" y="0" width={svgW} height={svgH} fill="url(#wc-journal-grid)" className="pointer-events-none" />
                <rect x="0" y="0" width={svgW} height={svgH} fill="url(#wc-paper-dots)" className="pointer-events-none" />

                {/* 柔和绿地山丘 */}
                <path
                  d={smoothClosed(BAO_SHI_HILL.map(([lo, la]) => hzProjection(lo, la)))}
                  fill="#D5E3D1"
                  fillOpacity="0.78"
                />
                <path
                  d={smoothClosed(WU_SHAN_HILL.map(([lo, la]) => hzProjection(lo, la)))}
                  fill="#D5E3D1"
                  fillOpacity="0.78"
                />

                {/* 西溪湿地 */}
                {showXixi && (
                  <>
                    <path
                      d={smoothClosed(XIXI_COORDS.map(([lo, la]) => hzProjection(lo, la)))}
                      fill="#CFE1CC"
                      stroke="#B8D0B5"
                      strokeWidth="1"
                    />
                    {(() => {
                      const p = hzProjection(120.071, 30.274);
                      return (
                        <text
                          x={p.x}
                          y={p.y}
                          textAnchor="middle"
                          fontSize="10.5"
                          fill="#50714E"
                          className="pointer-events-none"
                        >
                          西溪湿地
                        </text>
                      );
                    })()}
                  </>
                )}

                {/* 钱塘江淡蓝水彩边带（当视野覆盖东南江岸时轻柔露出） */}
                <path
                  d={smoothOpen(QIANTANG_RIVER_COORDS.map(([lo, la]) => hzProjection(lo, la)))}
                  fill="none"
                  stroke="#C4DFE5"
                  strokeWidth="26"
                  strokeLinecap="round"
                  strokeOpacity="0.58"
                  className="pointer-events-none"
                />

                {/* 西湖水体 + 白堤 / 苏堤 / 小瀛洲 */}
                <path
                  d={smoothClosed(WEST_LAKE_COORDS.map(([lo, la]) => hzProjection(lo, la)))}
                  fill="#C4DFE5"
                  stroke="#A5C9D2"
                  strokeWidth="1.5"
                />
                <path
                  d={smoothOpen(BAI_CAUSEWAY.map(([lo, la]) => hzProjection(lo, la)))}
                  fill="none"
                  stroke="#F3EFE4"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeOpacity="0.9"
                />
                <path
                  d={smoothOpen(SU_CAUSEWAY.map(([lo, la]) => hzProjection(lo, la)))}
                  fill="none"
                  stroke="#DFEAD9"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeOpacity="0.92"
                />
                {(() => {
                  const isle = hzProjection(120.145, 30.241);
                  const wl = hzProjection(120.135, 30.243);
                  return (
                    <>
                      <circle cx={isle.x} cy={isle.y} r="4.5" fill="#CFE0CA" stroke="#A5C9D2" strokeWidth="0.9" />
                      <text
                        x={wl.x}
                        y={wl.y}
                        textAnchor="middle"
                        fontSize="13"
                        fontWeight="600"
                        letterSpacing="3"
                        fill="#48737E"
                        fillOpacity="0.72"
                        className="pointer-events-none"
                      >
                        西湖
                      </text>
                    </>
                  );
                })()}

                {/* 京杭大运河（水彩双层水波笔触） */}
                {showCanal && (
                  <>
                    <path
                      d={smoothOpen(GRAND_CANAL_COORDS.map(([lo, la]) => hzProjection(lo, la)))}
                      fill="none"
                      stroke="#BDD9E0"
                      strokeWidth="15"
                      strokeLinecap="round"
                      strokeOpacity="0.72"
                    />
                    <path
                      d={smoothOpen(GRAND_CANAL_COORDS.map(([lo, la]) => hzProjection(lo, la)))}
                      fill="none"
                      stroke="#E5F3F6"
                      strokeWidth="2.4"
                      strokeDasharray="10 14"
                      strokeLinecap="round"
                      strokeOpacity="0.82"
                    />
                    {(() => {
                      const gc = hzProjection(120.15, 30.294);
                      return (
                        <text
                          x={gc.x + 16}
                          y={gc.y}
                          fontSize="10.5"
                          fill="#476F79"
                          fillOpacity="0.78"
                          className="pointer-events-none"
                        >
                          京杭大运河
                        </text>
                      );
                    })()}
                  </>
                )}

                {/* 行政区淡淡水印：自动隐藏任何靠近酒店、站点或站名胶囊的水印，彻底杜绝叠字 */}
                {HANGZHOU_DISTRICTS_GEO.map((dist) => {
                  const cp = hzProjection(dist.center[0], dist.center[1]);
                  if (cp.x < 80 || cp.x > svgW - 80 || cp.y < 68 || cp.y > svgH - 36) {
                    return null;
                  }
                  const hitHotel =
                    hotelScreenPos &&
                    Math.abs(cp.x - hotelScreenPos.x) < 76 &&
                    Math.abs(cp.y - hotelScreenPos.y) < 42;
                  const hitStation = Object.values(stationPositions).some(
                    (p) => Math.abs(cp.x - p.x) < 62 && Math.abs(cp.y - p.y) < 34
                  );
                  const hitLabel = Object.values(labelBoxes).some(
                    (b) =>
                      cp.x + 34 > b.rx - 6 &&
                      cp.x - 34 < b.rx + b.w + 6 &&
                      cp.y + 12 > b.ry - 6 &&
                      cp.y - 12 < b.ry + b.h + 6
                  );
                  if (hitHotel || hitStation || hitLabel) return null;
                  return (
                    <text
                      key={`wm-${dist.adcode}`}
                      x={cp.x}
                      y={cp.y}
                      textAnchor="middle"
                      fontSize="13.5"
                      fontWeight="600"
                      letterSpacing="4"
                      fill="#8A8778"
                      fillOpacity="0.3"
                      className="pointer-events-none"
                    >
                      {dist.name}
                    </text>
                  );
                })}
              </>
            ) : (
              /* 非杭州任意城市：丰富水彩手账底图（与杭州同等质感，带柔和云山、水系与坐标网格） */
              <>
                <rect x="0" y="0" width={svgW} height={svgH} fill="#F4F0E6" />
                <circle cx="110" cy="85" r="165" fill="url(#wc-sage-wash)" className="pointer-events-none" />
                <circle cx="620" cy="305" r="175" fill="url(#wc-sage-wash)" className="pointer-events-none" />
                <circle cx="585" cy="75" r="140" fill="url(#wc-peach-wash)" className="pointer-events-none" />
                <path
                  d={`M0,295 Q175,230 360,282 T720,250 L720,${svgH} L0,${svgH} Z`}
                  fill="#DFE9DB"
                  fillOpacity="0.82"
                />
                <path
                  d="M0,122 Q210,72 425,128 T720,92 L720,0 L0,0 Z"
                  fill="#E8EFE3"
                  fillOpacity="0.72"
                />
                {/* 柔和水彩河湾装饰带 */}
                <path
                  d="M-20,330 Q180,275 370,322 T740,292"
                  fill="none"
                  stroke="#C5DFE5"
                  strokeWidth="16"
                  strokeLinecap="round"
                  strokeOpacity="0.62"
                  className="pointer-events-none"
                />
                <path
                  d="M-20,330 Q180,275 370,322 T740,292"
                  fill="none"
                  stroke="#EAF6F8"
                  strokeWidth="2.2"
                  strokeDasharray="10 14"
                  strokeLinecap="round"
                  strokeOpacity="0.85"
                  className="pointer-events-none"
                />
                <rect x="0" y="0" width={svgW} height={svgH} fill="url(#wc-journal-grid)" className="pointer-events-none" />
                <rect x="0" y="0" width={svgW} height={svgH} fill="url(#wc-paper-dots)" className="pointer-events-none" />
                <text
                  x={svgW - 22}
                  y={30}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="600"
                  fill="#5C7066"
                >
                  {trip.city} · {hasRealGeo ? "主城方位路线" : "随行顺序路线"}
                </text>
              </>
            )}

            {/* 酒店到当天首站的出发虚线 */}
            {hotelScreenPos && visibleStations[0] && (
              <path
                d={segmentCurve(
                  hotelScreenPos,
                  stationPositions[visibleStations[0].key]
                )}
                fill="none"
                stroke="#8F5D19"
                strokeWidth="2.2"
                strokeDasharray="5 5"
                strokeOpacity="0.72"
              />
            )}

            {/* 逐段路线连线：已点亮走过的段变为实线，长段中点附轻量里程/步行时长徽章 */}
            {visibleStations.map((st, idx) => {
              if (idx === 0) return null;
              const prev = visibleStations[idx - 1];
              if (selectedDay === "all" && prev.day !== st.day) return null;
              const a = stationPositions[prev.key];
              const b = stationPositions[st.key];
              const litSeg = visitedSet.has(prev.key) && visitedSet.has(st.key);
              const partialLit = visitedSet.has(prev.key) || visitedSet.has(st.key);
              const mid = segmentMidpoint(a, b);
              const km = approxSegmentKm(prev.lon, prev.lat, st.lon, st.lat);
              const segLabel =
                km !== null
                  ? `${km}km`
                  : typeof st.stop.walkMinutes === "number" && st.stop.walkMinutes > 0
                    ? `约${st.stop.walkMinutes}分`
                    : null;
              const showSegBadge =
                Boolean(segLabel) &&
                mid.dist >= 104 &&
                mid.x > 46 &&
                mid.x < svgW - 46 &&
                mid.y > 52 &&
                mid.y < svgH - 30;
              return (
                <g key={`seg-${prev.key}-${st.key}`} className="pointer-events-none">
                  <path
                    d={segmentCurve(a, b)}
                    fill="none"
                    stroke={litSeg ? "#286A59" : partialLit ? "#C38D52" : "#92A59C"}
                    strokeWidth={litSeg ? 3.8 : 2.5}
                    strokeDasharray={litSeg ? undefined : "6 6"}
                    strokeLinecap="round"
                    strokeOpacity={litSeg ? 0.92 : 0.78}
                  />
                  {showSegBadge && segLabel && (
                    <g transform={`translate(${mid.x}, ${mid.y})`}>
                      <rect
                        x="-20"
                        y="-8.5"
                        width="40"
                        height="17"
                        rx="8.5"
                        fill="#FFFDF8"
                        fillOpacity="0.92"
                        stroke={litSeg ? "#8FC0B0" : "#D4CFC2"}
                        strokeWidth="0.9"
                      />
                      <text
                        x="0"
                        y="3.3"
                        textAnchor="middle"
                        fontSize="8.8"
                        fontWeight="600"
                        fill={litSeg ? "#1F5D4E" : "#626E68"}
                      >
                        {segLabel}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* 已订酒店「住」锚点 */}
            {hotelScreenPos && stayAnchor && (() => {
              const hw = Math.max(62, stayAnchor.shortLabel.length * 10.5 + 18);
              return (
                <g className="pointer-events-none">
                  <circle
                    cx={hotelScreenPos.x}
                    cy={hotelScreenPos.y}
                    r="19"
                    fill="#8F5D19"
                    fillOpacity="0.16"
                  />
                  <rect
                    x={hotelScreenPos.x - 11}
                    y={hotelScreenPos.y - 11}
                    width="22"
                    height="22"
                    rx="6"
                    fill="#8F5D19"
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                  />
                  <text
                    x={hotelScreenPos.x}
                    y={hotelScreenPos.y + 4}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#FFFFFF"
                  >
                    住
                  </text>
                  <rect
                    x={hotelScreenPos.x - hw / 2}
                    y={hotelScreenPos.y - 34}
                    width={hw}
                    height="19"
                    rx="9.5"
                    fill="#734911"
                    stroke="#FFFDF8"
                    strokeWidth="1"
                  />
                  <text
                    x={hotelScreenPos.x}
                    y={hotelScreenPos.y - 21}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="#FFFFFF"
                  >
                    {stayAnchor.shortLabel}
                  </text>
                </g>
              );
            })()}

            {/* 站点可点击标点与无重叠标签 */}
            {visibleStations.map((st) => {
              const pos = stationPositions[st.key];
              const isLit = visitedSet.has(st.key);
              const isSelected = currentStation?.key === st.key;
              const isMeal = st.stop.category === "meal";
              const accent = isMeal ? "#D96B4D" : "#286A59";
              const box = labelBoxes[st.key];
              const badgeNum =
                selectedDay === "all" ? `D${st.day}` : String(st.orderInDay);

              return (
                <g
                  key={st.key}
                  role="button"
                  tabIndex={0}
                  aria-label={`第 ${st.day} 天第 ${st.orderInDay} 站：${st.shortName}，${isLit ? "已点亮" : "待到达"}`}
                  className="cursor-pointer"
                  onClick={() => setSelectedKey(st.key)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedKey(st.key);
                    }
                  }}
                >
                  {/* 点亮柔和光晕 */}
                  {isLit && (
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isSelected ? 30 : 24}
                      fill={isMeal ? "url(#lit-meal-glow)" : "url(#lit-sight-glow)"}
                    />
                  )}

                  {/* 当前选中动态脉冲外圈 */}
                  {isSelected && (
                    <>
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r="18"
                        fill="none"
                        stroke={isLit ? accent : "#244D43"}
                        strokeWidth="2.2"
                        strokeOpacity="0.85"
                      />
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r="18"
                        fill="none"
                        stroke={accent}
                        strokeWidth="1.8"
                        strokeOpacity="0.55"
                      >
                        <animate
                          attributeName="r"
                          values="17;28"
                          dur="2.2s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="stroke-opacity"
                          values="0.6;0"
                          dur="2.2s"
                          repeatCount="indefinite"
                        />
                      </circle>
                    </>
                  )}

                  {/* 主圆点 */}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={isSelected ? 13.5 : 11.5}
                    fill={isLit ? accent : "#FFFFFF"}
                    stroke={isLit ? "#FFFFFF" : accent}
                    strokeWidth={isLit ? 2.6 : 2.2}
                  />

                  {/* 已点亮显示勾，未点亮显示序号 */}
                  {isLit ? (
                    <path
                      d={`M${pos.x - 4.2},${pos.y + 0.3} L${pos.x - 1.2},${pos.y + 3.4} L${pos.x + 4.6},${pos.y - 3.2}`}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : (
                    <text
                      x={pos.x}
                      y={pos.y + 3.8}
                      textAnchor="middle"
                      fontSize={selectedDay === "all" ? "9" : "10.5"}
                      fontWeight="700"
                      fill={accent}
                    >
                      {badgeNum}
                    </text>
                  )}

                  {/* 站名胶囊 */}
                  {box && (
                    <g>
                      <rect
                        x={box.rx}
                        y={box.ry}
                        width={box.w}
                        height={box.h}
                        rx="12"
                        fill={isSelected ? "#20332C" : "#FFFFFF"}
                        fillOpacity={isSelected ? "0.96" : "0.93"}
                        stroke={isSelected ? "#20332C" : isLit ? accent : "#C9C5B9"}
                        strokeWidth={isSelected ? "1.3" : "1"}
                      />
                      <text
                        x={box.rx + box.w / 2}
                        y={box.ry + 15.8}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight={isSelected || isLit ? "600" : "500"}
                        fill={isSelected ? "#FFFFFF" : isLit ? "#1E3029" : "#49544E"}
                      >
                        {st.shortName}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
            {/* 右下角手账风极简指南针与内框细线 */}
            <rect
              x="7"
              y="7"
              width={svgW - 14}
              height={svgH - 14}
              rx="14"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.65"
              strokeWidth="1.2"
              className="pointer-events-none"
            />
            <g
              transform={`translate(${svgW - 38}, ${svgH - 36})`}
              opacity="0.58"
              className="pointer-events-none"
            >
              <circle cx="0" cy="0" r="16" fill="#FFFDF8" fillOpacity="0.78" stroke="#BFB9A8" strokeWidth="1" />
              <path d="M0 -11 L3.5 0 L0 -2.5 L-3.5 0 Z" fill="#244D43" />
              <path d="M0 11 L3.5 0 L0 2.5 L-3.5 0 Z" fill="#C97458" />
              <text x="0" y="-12.5" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#244D43">
                N
              </text>
            </g>
          </g>
        </svg>

        {/* 当日路线概览与一键定位条（丰富地图信息层，不增加长文字负担） */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4DDD0] bg-[#FAF8F2] px-3.5 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-[#4B5A53]">
            {dayTelemetry.sightCnt > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-medium text-[#245A4B] ring-1 ring-[#DCE4DF]">
                景点 {dayTelemetry.sightCnt}
              </span>
            )}
            {dayTelemetry.mealCnt > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-medium text-[#B04C2E] ring-1 ring-[#EED8CC]">
                美食 {dayTelemetry.mealCnt}
              </span>
            )}
            {dayTelemetry.restCnt > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-medium text-[#6C5E44] ring-1 ring-[#E4DEC9]">
                歇脚 {dayTelemetry.restCnt}
              </span>
            )}
            {dayTelemetry.totalWalkMin > 0 && (
              <span className="inline-flex items-center gap-1 text-[#5A6861]">
                <Footprints size={11} className="text-[#2E7D6F]" />
                步行约 {dayTelemetry.totalWalkMin} 分
              </span>
            )}
          </div>

          {dayTelemetry.nextUnlit ? (
            <button
              type="button"
              onClick={() => setSelectedKey(dayTelemetry.nextUnlit!.key)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#EAF4EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E5648] transition hover:bg-[#DCECE4]"
            >
              <Sparkles size={11} />
              去下一未亮：{dayTelemetry.nextUnlit.shortName} →
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E5F2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E5648]">
              <Check size={11} />
              本页站点已全亮
            </span>
          )}
        </div>

        {/* 底部横向站点快选条（手机端单手点选更顺手） */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-[#E4DDD0] bg-[#F8F5EE] px-3.5 py-2.5">
          {visibleStations.map((st) => {
            const lit = visitedSet.has(st.key);
            const active = currentStation?.key === st.key;
            return (
              <button
                key={`chip-${st.key}`}
                type="button"
                onClick={() => setSelectedKey(st.key)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? "border-[#244D43] bg-[#244D43] text-white"
                    : lit
                      ? "border-[#A9C9BC] bg-[#E8F4EE] text-[#1E5B4C]"
                      : "border-[#DDD6C8] bg-white text-[#526058] hover:border-[#AEB9B2]"
                }`}
              >
                {lit ? (
                  <Check size={11} />
                ) : (
                  <span className="opacity-70">
                    {selectedDay === "all" ? `D${st.day}` : st.orderInDay}
                  </span>
                )}
                {st.shortName}
              </button>
            );
          })}
        </div>
      </div>
      </div>

      {/* 选中站点的「实景封面 + 知伴随行锦囊 + 拍美食手账卡 + 防漏准备清单」 */}
      {currentStation && currentGuide && (
        <article
          className={
            splitLayout
              ? "overflow-hidden rounded-[28px] border border-[#DFD8CA] bg-[#FFFDF9] shadow-[0_10px_30px_rgba(36,77,67,0.07)] lg:col-span-5"
              : "overflow-hidden border-t border-[#EAE3D6]"
          }
        >
          {/* 顶部柔和实景氛围封面（优先使用飞猪/高德自动匹配的真实城市实景图，异常自动回退本地城图） */}
          <div className="relative h-36 w-full overflow-hidden bg-[#ECE6DA] sm:h-40">
            {(() => {
              const fallbackUrl = getDefaultSpotPhoto(
                trip.city,
                currentStation.stop.name,
                currentStation.stop.category
              );
              const candidateUrl = livePhotoEntry?.photoUrl || null;
              const useLive = Boolean(candidateUrl && !failedPhotoUrls[candidateUrl]);
              const activeSrc = useLive ? candidateUrl! : fallbackUrl;
              return (
                <img
                  src={activeSrc}
                  alt={currentStation.shortName}
                  onError={() => {
                    if (candidateUrl && useLive) {
                      setFailedPhotoUrls((prev) => ({ ...prev, [candidateUrl]: true }));
                    }
                  }}
                  className="h-full w-full object-cover transition-opacity duration-300"
                />
              );
            })()}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#162721]/78 via-[#162721]/20 to-transparent"
            />
            <div className="absolute top-3 left-3 flex max-w-[65%] flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="rounded-full bg-[#FFFDF8]/92 px-2.5 py-0.5 font-semibold text-[#1E352D] backdrop-blur-xs">
                第 {currentStation.day} 天 · 第 {currentStation.orderInDay} 站
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold backdrop-blur-xs ${
                  currentStation.stop.category === "meal"
                    ? "bg-[#FCECE6]/95 text-[#A84326]"
                    : "bg-[#E7F4EE]/95 text-[#1E5648]"
                }`}
              >
                {currentStation.stop.category === "meal" && (
                  <Utensils size={10} />
                )}
                {currentStation.stop.category === "meal"
                  ? "美食"
                  : currentStation.stop.category === "rest"
                    ? "歇脚"
                    : currentStation.stop.category === "indoor"
                      ? "室内"
                      : "景点"}
              </span>
              {livePhotoEntry?.rankBadge && (
                <span className="truncate rounded-full bg-[#244D43]/88 px-2 py-0.5 text-[10px] font-medium text-[#FAF8F2] backdrop-blur-xs">
                  {livePhotoEntry.rankBadge}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={busyKey === currentStation.key}
              onClick={() => {
                const willLight = !currentLit;
                void onToggleStop(currentStation.key);
                if (willLight) {
                  say(
                    `「${currentStation.shortName}」已点亮！${trip.city}这一站走完啦，要是走累了或想改下一站随时跟我说。`,
                    "present",
                    { speak: false }
                  );
                }
              }}
              className={`absolute top-3 right-3 inline-flex cursor-pointer items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-xs transition disabled:opacity-50 ${
                currentLit
                  ? "bg-[#FFFDF8]/95 text-[#1F594A] hover:bg-white"
                  : currentStation.stop.category === "meal"
                    ? "bg-[#D96B4D] text-white hover:bg-[#C0583C]"
                    : "bg-[#244D43] text-white hover:bg-[#1A3932]"
              }`}
            >
              {currentLit ? (
                <>
                  <Check size={13} />
                  已点亮
                </>
              ) : (
                <>
                  <Sparkles size={13} />
                  到站点亮
                </>
              )}
            </button>

            <div className="absolute inset-x-4 bottom-3 text-white">
              <p className="inline-flex items-center gap-1 text-[11px] text-white/88">
                <Clock size={11} />
                {currentStation.stop.time}
                {currentLit ? " · 已打卡留念" : " · 待到达"}
              </p>
              <h4 className="font-editorial mt-0.5 line-clamp-1 text-lg font-bold tracking-tight drop-shadow-xs">
                {currentStation.stop.name}
              </h4>
            </div>
          </div>

          <div className="space-y-4 p-4 sm:p-5">
            {/* 右侧独立双栏切换：「玩法建议」与「随手拍手账」分屏收纳，互不挤占 */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E5DEC9] bg-[#F5F1E7] p-1">
              <button
                type="button"
                onClick={() => setRightTab("guide")}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  rightTab === "guide"
                    ? "bg-white text-[#1D352D] shadow-xs"
                    : "text-[#5C6862] hover:text-[#1D352D]"
                }`}
              >
                <Compass size={14} className={rightTab === "guide" ? "text-[#244D43]" : ""} />
                玩法建议
              </button>
              <button
                type="button"
                onClick={() => setRightTab("photo")}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  rightTab === "photo"
                    ? "bg-white text-[#1D352D] shadow-xs"
                    : "text-[#5C6862] hover:text-[#1D352D]"
                }`}
              >
                <Camera size={14} className={rightTab === "photo" ? "text-[#C85A3D]" : ""} />
                随手拍手账
              </button>
            </div>

            {rightTab === "guide" ? (
              <div className="space-y-3.5">
                {/* 知伴一句轻陪伴提醒 */}
                <div className="flex items-center gap-3 rounded-2xl border border-[#E7E1D2] bg-[#FAF6EC] px-3.5 py-2.5">
                  <img
                    src="/mascot/v7-poses/01_welcome.png"
                    alt="知伴"
                    className="h-9 w-9 shrink-0 rounded-full border border-[#DFD6C2] bg-white object-cover"
                  />
                  <div className="min-w-0 flex-1 text-xs leading-relaxed text-[#3E463F]">
                    <span className="mr-1.5 font-semibold text-[#286A59]">知伴提醒</span>
                    {currentGuide.foxWhisper}
                  </div>
                </div>

                {/* 门票 / 预约 / 步行 / 导航速览 */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 leading-snug font-medium ${
                      currentGuide.needsReservation
                        ? "border border-[#EFCAB8] bg-[#FDF1EA] text-[#9E4225]"
                        : "border border-[#DCE3DA] bg-[#F5F7F3] text-[#3F5148]"
                    }`}
                  >
                    <Ticket size={12} className="shrink-0" />
                    <span>{currentGuide.ticketSummary}</span>
                  </span>
                  {typeof currentStation.stop.walkMinutes === "number" && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#DCE3DA] bg-[#F5F7F3] px-2.5 py-1.5 text-[#3F5148]">
                      <Footprints size={12} />
                      步行约 {currentStation.stop.walkMinutes} 分钟
                    </span>
                  )}
                  <a
                    href={buildAmapUrl(trip.city, currentStation.shortName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#C9DDD4] bg-[#EEF7F4] px-2.5 py-1.5 font-medium text-[#236153] hover:bg-[#E1F0EA]"
                  >
                    <Navigation size={11} />
                    高德查导航
                  </a>
                </div>

                {/* 若已订好酒店，附从酒店出发的交通对比 */}
                {stayAnchor && currentTransit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6D7BD] bg-[#FBF6EB] px-3.5 py-2.5 text-[11px] text-[#554938]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#6E4610]">
                      <BedDouble size={13} />
                      从「{stayAnchor.shortLabel}」出发 · 约 {currentTransit.roadKm} km
                      {currentTransit.isNearby && (
                        <span className="rounded-full bg-[#E5F3EB] px-1.5 py-0 text-[10px] font-medium text-[#1F624D]">
                          酒店附近
                        </span>
                      )}
                    </span>
                    <div className="flex flex-wrap gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Footprints size={11} />
                        步行 {currentTransit.options.walk.minutes}分 ¥0
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <TrainFront size={11} />
                        地铁 {currentTransit.options.metro.minutes}分 ¥
                        {currentTransit.options.metro.fareMin}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Car size={11} />
                        打车 {currentTransit.options.taxi.minutes}分 ¥
                        {currentTransit.options.taxi.fareMin}–¥
                        {currentTransit.options.taxi.fareMax}
                      </span>
                    </div>
                  </div>
                )}

                {/* 怎么逛 & 好玩的建议 */}
                <div className="space-y-1.5 rounded-2xl bg-[#F6F4EC] p-3.5">
                  <p className="text-xs font-bold text-[#25362F]">这一站怎么玩 / 建议</p>
                  <ul className="space-y-1 text-xs leading-relaxed text-[#46534C]">
                    {currentGuide.highlights
                      .filter(
                        (tip) =>
                          !currentStation.stop.zhihuTip ||
                          tip.trim() !== currentStation.stop.zhihuTip.trim()
                      )
                      .map((tip, i) => (
                        <li key={`hl-${i}`}>• {tip}</li>
                      ))}
                    {currentStation.stop.zhihuTip && (
                      <li className="text-[#2E6254]">
                        • {currentStation.stop.zhihuTip}
                        {currentStation.stop.sourceUrl && (
                          <a
                            href={currentStation.stop.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-1.5 inline-flex items-center gap-0.5 underline"
                          >
                            参考来源
                            <ExternalLink size={10} />
                          </a>
                        )}
                      </li>
                    )}
                  </ul>
                </div>

                {/* 本站防漏准备（默认折叠，一键展开，保持右侧轻盈不过长） */}
                <div className="rounded-2xl border border-[#E6DFD2] bg-[#FAF8F3]">
                  <button
                    type="button"
                    onClick={() => setShowStationPrep((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[#2E4038] hover:text-[#1A352D]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ClipboardCheck size={13} className="text-[#2E7D6F]" />
                      本站准备清单
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#5A6861] ring-1 ring-[#E2DACB]">
                        {
                          currentGuide.prepItems.filter((it) =>
                            prepSet.has(`${currentStation.key}::${it.id}`)
                          ).length
                        }
                        /{currentGuide.prepItems.length}
                      </span>
                    </span>
                    {showStationPrep ? (
                      <ChevronUp size={14} className="text-[#6B7670]" />
                    ) : (
                      <ChevronDown size={14} className="text-[#6B7670]" />
                    )}
                  </button>
                  {showStationPrep && (
                    <div className="space-y-1.5 border-t border-[#EAE2D4] px-3 py-2.5">
                      {currentGuide.prepItems.map((item) => {
                        const prepKey = `${currentStation.key}::${item.id}`;
                        const checked = prepSet.has(prepKey);
                        return (
                          <button
                            key={prepKey}
                            type="button"
                            disabled={busyKey === prepKey}
                            onClick={() => void onTogglePrep(prepKey)}
                            className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition ${
                              checked
                                ? "border-[#CFE0D5] bg-[#EFF7F2] text-[#6B7A72] line-through"
                                : "border-[#E5DFD3] bg-white text-[#242B28] hover:border-[#C2BDB0]"
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="h-4 w-4 shrink-0 text-[#2E7D6F]" />
                            ) : (
                              <Square className="h-4 w-4 shrink-0 text-[#9B9588]" />
                            )}
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium no-underline ${
                                item.tag === "门票/预约"
                                  ? "bg-[#FBECE3] text-[#A8472A]"
                                  : item.tag === "随身物品"
                                    ? "bg-[#E8F3EE] text-[#225C4D]"
                                    : "bg-[#EFECE3] text-[#5B584E]"
                              }`}
                            >
                              {item.tag}
                            </span>
                            <span className="min-w-0 flex-1">{item.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* 独立的「随手拍手账」界面 */
              <JournalCardMaker
                scopeKey={`${trip.id}:${currentStation.key}`}
                city={trip.city}
                placeName={currentStation.shortName}
                category={currentStation.stop.category}
                dateLabel={trip.startDate || undefined}
                onSaved={() => {
                  if (!currentLit) {
                    void onToggleStop(currentStation.key);
                  }
                }}
              />
            )}

            {/* 上一站 / 下一站 */}
          <div className="flex items-center justify-between border-t border-[#ECE6DA] pt-3 text-xs">
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() => {
                if (currentIdx > 0) setSelectedKey(visibleStations[currentIdx - 1].key);
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DCD5C8] bg-white px-3 py-1.5 font-medium text-[#3B4A43] transition hover:bg-[#F3EFE6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={14} />
              上一站
            </button>
            <span className="text-[11px] text-[#6D7770]">
              {currentIdx + 1} / {visibleStations.length} 站
            </span>
            <button
              type="button"
              disabled={currentIdx < 0 || currentIdx >= visibleStations.length - 1}
              onClick={() => {
                if (currentIdx >= 0 && currentIdx < visibleStations.length - 1) {
                  setSelectedKey(visibleStations[currentIdx + 1].key);
                }
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DCD5C8] bg-white px-3 py-1.5 font-medium text-[#3B4A43] transition hover:bg-[#F3EFE6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              下一站
              <ChevronRight size={14} />
            </button>
          </div>
          </div>
        </article>
      )}
    </section>
  );
}
