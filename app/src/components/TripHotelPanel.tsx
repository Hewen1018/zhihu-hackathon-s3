"use client";

import { useMemo, useState } from "react";
import {
  BedDouble,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Footprints,
  MapPin,
  Navigation,
  Sparkles,
  TrainFront,
} from "lucide-react";
import {
  HANGZHOU_HOTELS,
  HANGZHOU_STAY_ZONES,
  buildAmapUrl,
  buildCtripHotelUrl,
  estimateHangzhouTransit,
  extractHangzhouMappedStops,
  isHangzhouCity,
  recommendHangzhouHotels,
  resolveHangzhouStayAnchor,
  type HangzhouHotel,
  type HotelBudgetBand,
  type MappedPlanStop,
} from "@/lib/hangzhouLodging";
import type { PlanOption, PublicTripView, TransitMode, TripLodging } from "@/lib/types";

interface TripHotelPanelProps {
  trip: PublicTripView;
  onUpdateLodging: (patch: Partial<TripLodging>) => Promise<void> | void;
  defaultPlanId?: string | null;
}

function formatFare(min: number, max: number): string {
  if (min === 0 && max === 0) return "¥0";
  return min === max ? `¥${min}` : `¥${min}–¥${max}`;
}

/** 杭州行程与酒店相对位置示意投影（按真实经纬度等比缩放） */
function makeHzProjector(
  points: Array<{ lon: number; lat: number }>,
  width: number,
  height: number
) {
  const cosLat = Math.cos((30.27 * Math.PI) / 180);
  const allLons = [120.125, 120.174, ...points.map((p) => p.lon)];
  const allLats = [30.232, 30.285, ...points.map((p) => p.lat)];
  const rawMinLon = Math.min(...allLons);
  const rawMaxLon = Math.max(...allLons);
  const rawMinLat = Math.min(...allLats);
  const rawMaxLat = Math.max(...allLats);
  const padLon = Math.max(0.012, (rawMaxLon - rawMinLon) * 0.16);
  const padLat = Math.max(0.008, (rawMaxLat - rawMinLat) * 0.18);
  const minLon = rawMinLon - padLon;
  const maxLon = rawMaxLon + padLon;
  const minLat = rawMinLat - padLat;
  const maxLat = rawMaxLat + padLat;
  const spanX = (maxLon - minLon) * cosLat;
  const spanY = maxLat - minLat;
  const sc = Math.min((width - 40) / spanX, (height - 40) / spanY);
  const ox = (width - spanX * sc) / 2;
  const oy = (height - spanY * sc) / 2;

  return (lon: number, lat: number) => ({
    x: Number((ox + (lon - minLon) * cosLat * sc).toFixed(1)),
    y: Number((oy + (maxLat - lat) * sc).toFixed(1)),
  });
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

const WEST_LAKE_COORDS: Array<[number, number]> = [
  [120.132, 30.256],
  [120.145, 30.26],
  [120.156, 30.255],
  [120.155, 30.241],
  [120.144, 30.232],
  [120.131, 30.236],
  [120.127, 30.247],
];

const GRAND_CANAL_COORDS: Array<[number, number]> = [
  [120.135, 30.326],
  [120.141, 30.312],
  [120.144, 30.3],
  [120.154, 30.289],
  [120.161, 30.279],
  [120.173, 30.276],
];

const XIXI_COORDS: Array<[number, number]> = [
  [120.056, 30.275],
  [120.072, 30.28],
  [120.084, 30.271],
  [120.078, 30.258],
  [120.06, 30.26],
];

export function TripHotelPanel({
  trip,
  onUpdateLodging,
  defaultPlanId,
}: TripHotelPanelProps) {
  const isHz = isHangzhouCity(trip.city);
  const defaultNights = Math.max(1, trip.days > 1 ? trip.days - 1 : 1);
  const lodging: TripLodging = trip.lodging ?? {
    status: "unset",
    hotelId: null,
    hotelName: "",
    zoneId: "hz-zone-hubin",
    nights: defaultNights,
    preferredTransitBySpot: {},
  };

  const [collapsed, setCollapsed] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    defaultPlanId || trip.activePlanId || trip.plans[0]?.id || ""
  );
  const [budgetBand, setBudgetBand] = useState<HotelBudgetBand>("all");
  const [selectedStopKey, setSelectedStopKey] = useState<string>("");
  const [highlightedHotelId, setHighlightedHotelId] = useState<string | null>(
    null
  );
  const [customNameDraft, setCustomNameDraft] = useState<string>(
    lodging.hotelName ?? ""
  );

  const activePlan: PlanOption | undefined = useMemo(
    () =>
      trip.plans.find((p) => p.id === selectedPlanId) ??
      trip.plans.find((p) => p.id === trip.activePlanId) ??
      trip.plans[0],
    [selectedPlanId, trip.activePlanId, trip.plans]
  );

  const mappedStops: MappedPlanStop[] = useMemo(
    () => (isHz && activePlan ? extractHangzhouMappedStops(activePlan.days) : []),
    [activePlan, isHz]
  );

  const activeStop: MappedPlanStop | null = useMemo(
    () =>
      mappedStops.find((s) => s.key === selectedStopKey) ??
      mappedStops[0] ??
      null,
    [mappedStops, selectedStopKey]
  );

  const anchor = useMemo(
    () => (isHz ? resolveHangzhouStayAnchor(lodging) : null),
    [isHz, lodging]
  );

  const recommendations = useMemo(
    () =>
      isHz
        ? recommendHangzhouHotels(
            mappedStops,
            budgetBand,
            trip.hotelBudgetFitIds
          )
        : [],
    [budgetBand, isHz, mappedStops, trip.hotelBudgetFitIds]
  );

  const transitRows = useMemo(() => {
    if (!anchor) return [];
    const pref = lodging.preferredTransitBySpot ?? {};
    return mappedStops
      .map((stop) => {
        const est = estimateHangzhouTransit(
          anchor.lon,
          anchor.lat,
          stop.lon,
          stop.lat
        );
        const chosenMode: TransitMode = pref[stop.key] ?? est.recommendedMode;
        return { stop, est, chosenMode };
      })
      .sort((a, b) => a.est.roadKm - b.est.roadKm);
  }, [anchor, lodging.preferredTransitBySpot, mappedStops]);

  const nearbyRows = useMemo(
    () => transitRows.filter((r) => r.est.isNearby),
    [transitRows]
  );
  const fartherRows = useMemo(
    () => transitRows.filter((r) => !r.est.isNearby),
    [transitRows]
  );

  const fareTotals = useMemo(() => {
    let chosenMin = 0;
    let chosenMax = 0;
    let metroTotal = 0;
    let taxiMin = 0;
    let taxiMax = 0;
    for (const r of transitRows) {
      const opt = r.est.options[r.chosenMode];
      chosenMin += opt.fareMin;
      chosenMax += opt.fareMax;
      metroTotal += r.est.options.metro.fareMin;
      taxiMin += r.est.options.taxi.fareMin;
      taxiMax += r.est.options.taxi.fareMax;
    }
    return { chosenMin, chosenMax, metroTotal, taxiMin, taxiMax };
  }, [transitRows]);

  const nights = lodging.nights ?? defaultNights;

  function setStopMode(stopKey: string, mode: TransitMode) {
    void onUpdateLodging({
      preferredTransitBySpot: {
        ...(lodging.preferredTransitBySpot ?? {}),
        [stopKey]: mode,
      },
    });
  }

  function applyGlobalMode(preset: "smart" | "metro" | "taxi") {
    if (!anchor) return;
    const next: Record<string, TransitMode> = {
      ...(lodging.preferredTransitBySpot ?? {}),
    };
    for (const s of mappedStops) {
      if (preset === "smart") {
        next[s.key] = estimateHangzhouTransit(
          anchor.lon,
          anchor.lat,
          s.lon,
          s.lat
        ).recommendedMode;
      } else {
        next[s.key] = preset;
      }
    }
    void onUpdateLodging({ preferredTransitBySpot: next });
  }

  function selectRecommendedHotel(hotel: HangzhouHotel) {
    void onUpdateLodging({
      status: "booked",
      hotelId: hotel.id,
      hotelName: hotel.name,
    });
    setHighlightedHotelId(null);
  }

  // 杭州路线与酒店示意地图投影
  const svgW = 640;
  const svgH = 300;
  const mapPoints = useMemo(() => {
    const pts: Array<{ lon: number; lat: number }> = mappedStops.map((s) => ({
      lon: s.lon,
      lat: s.lat,
    }));
    if (anchor) pts.push({ lon: anchor.lon, lat: anchor.lat });
    if (lodging.status === "unbooked") {
      for (const r of recommendations.slice(0, 3)) {
        pts.push({ lon: r.hotel.lon, lat: r.hotel.lat });
      }
    }
    return pts;
  }, [anchor, lodging.status, mappedStops, recommendations]);

  const projectHz = useMemo(
    () => makeHzProjector(mapPoints, svgW, svgH),
    [mapPoints]
  );

  const showXixi = useMemo(
    () => mappedStops.some((s) => s.lon < 120.1),
    [mappedStops]
  );

  // 去重过近的地图站点标签（避免西湖湖滨同一片区叠字）
  const dedupedMapStops = useMemo(() => {
    const out: Array<{ stop: MappedPlanStop; x: number; y: number; showLabel: boolean }> = [];
    for (const stop of mappedStops) {
      const p = projectHz(stop.lon, stop.lat);
      const tooClose = out.some(
        (o) => o.showLabel && Math.hypot(o.x - p.x, o.y - p.y) < 42
      );
      out.push({ stop, x: p.x, y: p.y, showLabel: !tooClose || activeStop?.key === stop.key });
    }
    return out;
  }, [activeStop?.key, mappedStops, projectHz]);

  const renderTransitRow = (row: (typeof transitRows)[number]) => {
    const { stop, est, chosenMode } = row;
    const isSelected = activeStop?.key === stop.key;
    const activeOpt = est.options[chosenMode];

    return (
      <div
        key={stop.key}
        className={`rounded-2xl border p-3 transition ${
          isSelected
            ? "border-[#8f5d19]/60 bg-[#fdf8ef]"
            : "border-[#E5DFD3] bg-white hover:border-[#cfc9b9]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedStopKey(stop.key)}
            className="flex min-w-0 cursor-pointer items-center gap-1.5 text-left"
          >
            <span className="shrink-0 rounded-full bg-[#EFEAE0] px-2 py-0.5 text-[10px] font-medium text-[#5C6662]">
              D{stop.day}
            </span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                stop.category === "meal"
                  ? "bg-[#FCECE6] text-[#B5472E]"
                  : "bg-[#EEF7F4] text-[#256C5F]"
              }`}
            >
              {stop.category === "meal" ? "餐厅" : stop.category === "rest" ? "歇脚" : "景点"}
            </span>
            <span className="truncate text-xs font-semibold text-[#242B28] hover:underline sm:text-sm">
              {stop.shortName}
            </span>
            <span className="shrink-0 text-[11px] text-[#6d7770]">
              约 {est.roadKm} km
            </span>
            {est.isNearby && (
              <span className="shrink-0 rounded-full bg-[#E6F4EC] px-2 py-0.5 text-[10px] font-medium text-[#1F624D]">
                酒店附近
              </span>
            )}
          </button>

          <a
            href={buildAmapUrl(trip.city, stop.shortName)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#2E7D6F] hover:underline"
          >
            <Navigation size={11} />
            查路线
          </a>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {(
            [
              { mode: "walk", Icon: Footprints },
              { mode: "metro", Icon: TrainFront },
              { mode: "taxi", Icon: Car },
            ] as const
          ).map(({ mode, Icon }) => {
            const opt = est.options[mode];
            const picked = chosenMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setStopMode(stop.key, mode);
                  setSelectedStopKey(stop.key);
                }}
                className={`flex cursor-pointer flex-col items-start rounded-xl border px-2.5 py-2 text-left transition ${
                  picked
                    ? "border-[#2E7D6F] bg-[#EEF7F4] text-[#1D4E45]"
                    : "border-[#E5DFD3] bg-[#FAF8F4] text-[#5C6662] hover:border-[#C8C3B4]"
                }`}
              >
                <span className="inline-flex w-full items-center justify-between gap-1 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Icon size={12} />
                    {opt.label}
                  </span>
                  <span className={picked ? "text-[#B5472E]" : "text-[#3F4D45]"}>
                    {formatFare(opt.fareMin, opt.fareMax)}
                  </span>
                </span>
                <span className="mt-0.5 text-[10px] text-[#6A756D]">
                  约 {opt.minutes} 分钟
                </span>
              </button>
            );
          })}
        </div>

        {activeOpt.note && (
          <p className="mt-1.5 text-[11px] text-[#6d7870]">
            {activeOpt.label}提示：{activeOpt.note}
          </p>
        )}
      </div>
    );
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-[#E2D6C0] bg-[#FFFDF8] shadow-sm">
      {/* 头部 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE7D8] bg-gradient-to-r from-[#FBF5EA] to-[#FFFDF8] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#8F5D19] text-white">
            <BedDouble size={15} />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#242B28]">
              {trip.city}住宿与出发交通
            </h3>
            <p className="text-[11px] text-[#6D6658]">
              {lodging.status === "booked"
                ? isHz && anchor
                  ? `已订酒店：${anchor.label}`
                  : lodging.hotelName
                    ? `已订酒店：${lodging.hotelName}`
                    : "已订好酒店，可补充酒店名"
                : lodging.status === "unbooked"
                  ? "未订酒店 · 按当前行程推荐顺路住宿并支持跳转预订"
                  : "问卷中尚未选定酒店状态，可在这里直接选择"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DFD5C3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#544D41] hover:bg-[#F6F1E6]"
        >
          {collapsed ? (
            <>
              展开
              <ChevronDown size={13} />
            </>
          ) : (
            <>
              收起
              <ChevronUp size={13} />
            </>
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="space-y-4 p-5">
          {/* 双选切换：已订好 vs 还没订 */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                void onUpdateLodging({
                  status: "booked",
                  hotelId: isHz ? (lodging.hotelId ?? "hz-ht-hubin") : "custom",
                })
              }
              className={`flex cursor-pointer flex-col items-start gap-0.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                lodging.status === "booked"
                  ? "border-[#8F5D19] bg-[#FDF6EA] ring-1 ring-[#8F5D19]/25"
                  : "border-[#E5DFD3] bg-[#FAF8F4] hover:border-[#C2B295]"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#242B28]">
                {lodging.status === "booked" && (
                  <Check size={13} className="text-[#8F5D19]" />
                )}
                已订好酒店
              </span>
              <span className="text-[11px] text-[#5C6662]">
                标出附近景点，对比步行 / 地铁 / 打车车费
              </span>
            </button>

            <button
              type="button"
              onClick={() => void onUpdateLodging({ status: "unbooked" })}
              className={`flex cursor-pointer flex-col items-start gap-0.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                lodging.status === "unbooked"
                  ? "border-[#2E7D6F] bg-[#EEF7F4] ring-1 ring-[#2E7D6F]/25"
                  : "border-[#E5DFD3] bg-[#FAF8F4] hover:border-[#9EB9AE]"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#242B28]">
                {lodging.status === "unbooked" && (
                  <Check size={13} className="text-[#2E7D6F]" />
                )}
                还没订酒店，帮我推荐
              </span>
              <span className="text-[11px] text-[#5C6662]">
                根据行程推荐顺路酒店，列明参考价并跳转预订
              </span>
            </button>
          </div>

          {/* 方案切换（若有多套方案） */}
          {isHz && trip.plans.length > 1 && lodging.status !== "unset" && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[#5C6662]">按哪套方案测算：</span>
              {trip.plans.map((p, i) => {
                const active = activePlan?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlanId(p.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 font-medium transition ${
                      active
                        ? "bg-[#2E7D6F] text-white"
                        : "bg-[#F1ECE1] text-[#536058] hover:bg-[#E7E0D1]"
                    }`}
                  >
                    方案 {i + 1}：{p.title.slice(0, 10)}
                  </button>
                );
              })}
            </div>
          )}

          {/* 杭州轻量相对位置路线图 */}
          {isHz && lodging.status !== "unset" && mappedStops.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-[#DCE2D8] bg-[#EDF2EB]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE2D8] bg-[#F5F7F3] px-3.5 py-2 text-[11px] text-[#526058]">
                <span className="font-medium">
                  杭州酒店与行程相对位置示意（点站点可看距离）
                </span>
                <div className="flex flex-wrap items-center gap-2.5 text-[10px]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-[3px] bg-[#8F5D19]" />
                    {lodging.status === "booked" ? "已选酒店" : "推荐 H1–H3"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2E7D6F]" />
                    景点/歇脚
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#E07A5F]" />
                    餐厅
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                role="img"
                aria-label="杭州酒店与行程路线位置示意图"
                className="h-auto w-full select-none"
              >
                {/* 柔和底格 */}
                <rect x="0" y="0" width={svgW} height={svgH} fill="#F1EFE6" />

                {/* 西湖轮廓 */}
                <path
                  d={smoothClosed(WEST_LAKE_COORDS.map(([lo, la]) => projectHz(lo, la)))}
                  fill="#C7DFE4"
                  stroke="#ADCED6"
                  strokeWidth="1.2"
                />
                {(() => {
                  const wl = projectHz(120.141, 30.246);
                  return (
                    <text
                      x={wl.x}
                      y={wl.y}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#4B747E"
                    >
                      西湖
                    </text>
                  );
                })()}

                {/* 西溪湿地（3 日游出现时显示） */}
                {showXixi && (
                  <>
                    <path
                      d={smoothClosed(XIXI_COORDS.map(([lo, la]) => projectHz(lo, la)))}
                      fill="#D2E2D0"
                      stroke="#BAD0B8"
                      strokeWidth="1"
                    />
                    {(() => {
                      const xx = projectHz(120.07, 30.268);
                      return (
                        <text
                          x={xx.x}
                          y={xx.y + 18}
                          textAnchor="middle"
                          fontSize="9.5"
                          fill="#537251"
                        >
                          西溪湿地
                        </text>
                      );
                    })()}
                  </>
                )}

                {/* 京杭大运河 */}
                <path
                  d={smoothOpen(GRAND_CANAL_COORDS.map(([lo, la]) => projectHz(lo, la)))}
                  fill="none"
                  stroke="#C7DFE4"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                {(() => {
                  const gc = projectHz(120.151, 30.294);
                  return (
                    <text
                      x={gc.x + 12}
                      y={gc.y}
                      fontSize="9.5"
                      fill="#547B84"
                    >
                      大运河
                    </text>
                  );
                })()}

                {/* 行程串联虚线 */}
                {mappedStops.length >= 2 && (
                  <path
                    d={smoothOpen(mappedStops.map((s) => projectHz(s.lon, s.lat)))}
                    fill="none"
                    stroke="#8BA49A"
                    strokeWidth="1.8"
                    strokeDasharray="4 4"
                    strokeOpacity="0.8"
                  />
                )}

                {/* 已选酒店 -> 当前选中站点连线 */}
                {anchor &&
                  activeStop &&
                  (() => {
                    const hp = projectHz(anchor.lon, anchor.lat);
                    const sp = projectHz(activeStop.lon, activeStop.lat);
                    const mx = (hp.x + sp.x) / 2;
                    const my = (hp.y + sp.y) / 2 - 18;
                    return (
                      <path
                        d={`M${hp.x},${hp.y} Q${mx.toFixed(1)},${my.toFixed(1)} ${sp.x},${sp.y}`}
                        fill="none"
                        stroke="#8F5D19"
                        strokeWidth="2.8"
                        strokeDasharray="6 4"
                        strokeLinecap="round"
                      />
                    );
                  })()}

                {/* 行程站点 */}
                {dedupedMapStops.map(({ stop, x, y, showLabel }) => {
                  const isMeal = stop.category === "meal";
                  const isSel = activeStop?.key === stop.key;
                  const fill = isMeal ? "#E07A5F" : "#2E7D6F";
                  const labelW = Math.max(52, stop.shortName.length * 10.5 + 14);
                  const placeLeft = x > svgW * 0.62;
                  const lx = placeLeft ? x - 11 - labelW : x + 11;
                  return (
                    <g
                      key={stop.key}
                      role="button"
                      tabIndex={0}
                      className="cursor-pointer"
                      onClick={() => setSelectedStopKey(stop.key)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedStopKey(stop.key);
                        }
                      }}
                    >
                      {isSel && (
                        <circle
                          cx={x}
                          cy={y}
                          r="12"
                          fill="none"
                          stroke={fill}
                          strokeWidth="2"
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={isSel ? 7.5 : 6}
                        fill={fill}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      {showLabel && (
                        <g>
                          <rect
                            x={lx}
                            y={y - 10}
                            width={labelW}
                            height="20"
                            rx="10"
                            fill={isSel ? "#242B28" : "#FFFFFF"}
                            fillOpacity="0.94"
                            stroke={isSel ? "#242B28" : fill}
                            strokeWidth="0.9"
                          />
                          <text
                            x={lx + labelW / 2}
                            y={y + 3.5}
                            textAnchor="middle"
                            fontSize="9.8"
                            fontWeight="600"
                            fill={isSel ? "#FFFFFF" : "#242B28"}
                          >
                            {stop.shortName}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* 已订酒店「住」锚点 */}
                {anchor &&
                  (() => {
                    const hp = projectHz(anchor.lon, anchor.lat);
                    const pw = Math.max(60, anchor.shortLabel.length * 10.2 + 18);
                    return (
                      <g className="pointer-events-none">
                        <circle
                          cx={hp.x}
                          cy={hp.y}
                          r="17"
                          fill="#8F5D19"
                          fillOpacity="0.18"
                        />
                        <rect
                          x={hp.x - 10}
                          y={hp.y - 10}
                          width="20"
                          height="20"
                          rx="5"
                          fill="#8F5D19"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                        <text
                          x={hp.x}
                          y={hp.y + 3.8}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="700"
                          fill="#FFFFFF"
                        >
                          住
                        </text>
                        <rect
                          x={hp.x - pw / 2}
                          y={hp.y - 31}
                          width={pw}
                          height="18"
                          rx="9"
                          fill="#734911"
                          stroke="#FFFDF8"
                          strokeWidth="0.9"
                        />
                        <text
                          x={hp.x}
                          y={hp.y - 19}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="600"
                          fill="#FFFFFF"
                        >
                          {anchor.shortLabel}
                        </text>
                      </g>
                    );
                  })()}

                {/* 未订酒店：前 3 家推荐 H1–H3 */}
                {lodging.status === "unbooked" &&
                  recommendations.slice(0, 3).map((rec, idx) => {
                    const hp = projectHz(rec.hotel.lon, rec.hotel.lat);
                    const ox = idx === 1 ? 14 : idx === 2 ? -14 : 0;
                    const oy = idx === 1 ? -10 : idx === 2 ? 10 : 0;
                    const isHi = highlightedHotelId === rec.hotel.id;
                    return (
                      <g
                        key={rec.hotel.id}
                        className="cursor-pointer"
                        onMouseEnter={() => setHighlightedHotelId(rec.hotel.id)}
                        onMouseLeave={() => setHighlightedHotelId(null)}
                      >
                        <rect
                          x={hp.x + ox - 11}
                          y={hp.y + oy - 9}
                          width="22"
                          height="18"
                          rx="5"
                          fill={isHi ? "#6B430E" : "#8F5D19"}
                          stroke="#FFFFFF"
                          strokeWidth="1.8"
                        />
                        <text
                          x={hp.x + ox}
                          y={hp.y + oy + 3.4}
                          textAnchor="middle"
                          fontSize="9.2"
                          fontWeight="700"
                          fill="#FFFFFF"
                        >
                          H{idx + 1}
                        </text>
                      </g>
                    );
                  })}
              </svg>
            </div>
          )}

          {/* ==================== 非杭州城市兜底（不瞎编酒店和票价） ==================== */}
          {!isHz && lodging.status !== "unset" && (
            <div className="space-y-3 rounded-2xl border border-[#E5DFD3] bg-[#FAF8F4] p-4 text-xs text-[#4C5952]">
              {lodging.status === "booked" ? (
                <>
                  <label className="block font-semibold text-[#242B28]">
                    已预订的{trip.city}酒店 / 所在片区
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      maxLength={48}
                      value={customNameDraft}
                      onChange={(e) => setCustomNameDraft(e.target.value)}
                      onBlur={() =>
                        void onUpdateLodging({
                          hotelId: "custom",
                          hotelName: customNameDraft.trim(),
                        })
                      }
                      placeholder={`例如：${trip.city}市中心地铁口附近 / 酒店全称`}
                      className="min-w-0 flex-1 rounded-xl border border-[#E5DFD3] bg-white px-3 py-2 text-xs text-[#242B28] focus:border-[#2E7D6F] focus:outline-none"
                    />
                    <a
                      href={buildAmapUrl(
                        trip.city,
                        customNameDraft.trim() || `${trip.city}地铁`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#2E7D6F] px-3.5 py-2 text-xs font-semibold text-white"
                    >
                      高德查实时交通
                      <ExternalLink size={12} />
                    </a>
                  </div>
                  <p className="text-[11px] text-[#6A756E]">
                    当前内置的精细地铁/出租车票价估算仅覆盖演示城市杭州；{trip.city}的实时车费与耗时请直接点上方高德地图核对，避免编造不准的数字。
                  </p>
                </>
              ) : (
                <>
                  <p className="leading-relaxed">
                    当前内置的核验酒店清单仅覆盖演示城市杭州。为避免编造{trip.city}的房价与空房，你可以直接前往携程或高德按行程片区查看实时房源：
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildCtripHotelUrl(trip.city, `${trip.city} 酒店`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#E07A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C96449]"
                    >
                      去携程查{trip.city}酒店
                      <ExternalLink size={12} />
                    </a>
                    <a
                      href={buildAmapUrl(trip.city, "市中心 酒店")}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CFC2] bg-white px-3.5 py-2 text-xs font-medium text-[#242B28]"
                    >
                      高德看附近位置
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ==================== 杭州 · 分支 A：已订好酒店 ==================== */}
          {isHz && lodging.status === "booked" && anchor && (
            <div className="space-y-3.5 border-t border-[#EFE9DC] pt-3.5">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#242B28]">
                  选择或更换你预订的杭州酒店
                </label>
                <select
                  aria-label="选择已预订的杭州酒店"
                  value={lodging.hotelId ?? "hz-ht-hubin"}
                  onChange={(e) =>
                    void onUpdateLodging({ hotelId: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#D9D2C3] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] sm:text-sm focus:border-[#8F5D19] focus:bg-white focus:outline-none"
                >
                  {HANGZHOU_HOTELS.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}（{h.zone} · 参考 ¥{h.priceMin}–¥{h.priceMax}/晚）
                    </option>
                  ))}
                  <option value="custom">其他酒店（自己填写名称和片区）</option>
                </select>

                {lodging.hotelId === "custom" && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      maxLength={48}
                      value={customNameDraft}
                      onChange={(e) => setCustomNameDraft(e.target.value)}
                      onBlur={() =>
                        void onUpdateLodging({
                          hotelName: customNameDraft.trim(),
                        })
                      }
                      placeholder="输入酒店名，如：如家西湖店"
                      className="rounded-xl border border-[#D9D2C3] bg-white px-3 py-2 text-xs focus:border-[#8F5D19] focus:outline-none"
                    />
                    <select
                      aria-label="选择杭州酒店所在片区"
                      value={lodging.zoneId ?? "hz-zone-hubin"}
                      onChange={(e) =>
                        void onUpdateLodging({
                          zoneId: e.target.value,
                          hotelName: customNameDraft.trim(),
                        })
                      }
                      className="rounded-xl border border-[#D9D2C3] bg-white px-3 py-2 text-xs focus:border-[#8F5D19] focus:outline-none"
                    >
                      {HANGZHOU_STAY_ZONES.map((z) => (
                        <option key={z.id} value={z.id}>
                          片区：{z.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F7F1E5] px-3.5 py-2.5 text-xs text-[#544A3A]">
                  <div>
                    <p className="flex items-center gap-1.5 font-medium text-[#3B3021]">
                      <MapPin size={13} className="text-[#8F5D19]" />
                      {anchor.address}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6F6350]">
                      {anchor.metroHint}
                    </p>
                  </div>
                  {anchor.hotel && (
                    <a
                      href={buildCtripHotelUrl(trip.city, anchor.hotel.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#D8C6A6] bg-white px-2.5 py-1 text-[11px] font-medium text-[#7C5013] hover:bg-[#FDF8EE]"
                    >
                      携程看门店
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>

              {transitRows.length > 0 && (
                <>
                  {/* 一键切换 + 汇总 */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#242B28]">
                      从酒店到本次行程各站的交通与费用
                    </span>
                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => applyGlobalMode("smart")}
                        className="cursor-pointer rounded-full border border-[#D4D8CE] bg-white px-2.5 py-0.5 text-[#374A41] hover:bg-[#EEF7F4]"
                      >
                        近走远铁
                      </button>
                      <button
                        type="button"
                        onClick={() => applyGlobalMode("metro")}
                        className="cursor-pointer rounded-full border border-[#D4D8CE] bg-white px-2.5 py-0.5 text-[#374A41] hover:bg-[#EEF7F4]"
                      >
                        全地铁
                      </button>
                      <button
                        type="button"
                        onClick={() => applyGlobalMode("taxi")}
                        className="cursor-pointer rounded-full border border-[#D4D8CE] bg-white px-2.5 py-0.5 text-[#374A41] hover:bg-[#EEF7F4]"
                      >
                        全打车
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#CFE0D7] bg-[#EEF7F4] px-4 py-3">
                    <div>
                      <p className="text-[11px] text-[#3D5B4F]">
                        单程从酒店出发 · 共 {transitRows.length} 站（按当前选择）
                      </p>
                      <p className="mt-0.5 text-base font-bold text-[#1F493E]">
                        参考合计 {formatFare(fareTotals.chosenMin, fareTotals.chosenMax)}
                      </p>
                    </div>
                    <div className="space-y-0.5 text-right text-[11px] text-[#4C645A]">
                      <p>全坐地铁：约 ¥{fareTotals.metroTotal}</p>
                      <p>
                        全打车：约 {formatFare(fareTotals.taxiMin, fareTotals.taxiMax)}
                      </p>
                    </div>
                  </div>

                  {nearbyRows.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#1F624D]">
                        酒店附近（步行可达 · ≤ 1.8 km，共 {nearbyRows.length} 处）
                      </p>
                      {nearbyRows.map(renderTransitRow)}
                    </div>
                  )}

                  {fartherRows.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#47564F]">
                        {nearbyRows.length > 0
                          ? `其余行程站（建议地铁或打车，共 ${fartherRows.length} 处）`
                          : `全部行程站（由近到远，共 ${fartherRows.length} 处）`}
                      </p>
                      {fartherRows.map(renderTransitRow)}
                    </div>
                  )}
                </>
              )}

              <p className="text-[11px] leading-relaxed text-[#717B74]">
                估算口径：杭州地铁按里程分段计价（起步 ¥2 含 4km，4–12km 每 4km 加 ¥1）；杭州巡游出租车起步 ¥13（含 3km），3–10km 为 ¥2.5/km，超 10km 为 ¥3.75/km。西湖周末拥堵及网约车动态调价以实时平台为准。
              </p>
            </div>
          )}

          {/* ==================== 杭州 · 分支 B：还没订酒店（推荐 + 跳转预订） ==================== */}
          {isHz && lodging.status === "unbooked" && (
            <div className="space-y-3.5 border-t border-[#EFE9DC] pt-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F2E9] px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#5C6662]">
                    价位：
                  </span>
                  {(
                    [
                      { id: "all", label: "全部" },
                      { id: "economy", label: "经济 ¥290–550" },
                      { id: "mid", label: "舒适 ¥380–900" },
                      { id: "upscale", label: "高端 ¥1200+" },
                    ] as Array<{ id: HotelBudgetBand; label: string }>
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBudgetBand(b.id)}
                      className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        budgetBand === b.id
                          ? "bg-[#2E7D6F] text-white"
                          : "bg-white text-[#536058] hover:bg-[#ECEAE0]"
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5C6662]">
                  住几晚
                  <select
                    aria-label="选择入住晚数"
                    value={nights}
                    onChange={(e) =>
                      void onUpdateLodging({ nights: Number(e.target.value) })
                    }
                    className="rounded-lg border border-[#D6D0C2] bg-white px-2 py-1 text-xs font-semibold text-[#242B28]"
                  >
                    <option value={1}>1 晚</option>
                    <option value={2}>2 晚</option>
                    <option value={3}>3 晚</option>
                    <option value={4}>4 晚</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-[#242B28]">
                    按当前杭州行程推荐的顺路酒店（共 {recommendations.length} 家）
                  </span>
                  <span className="text-[11px] text-[#6D7770]">
                    已综合路线距离排序
                  </span>
                </div>

                {recommendations.map((rec, idx) => {
                  const { hotel } = rec;
                  const isTop = idx === 0;
                  const isHi = highlightedHotelId === hotel.id;
                  const totalMin = hotel.priceMin * nights;
                  const totalMax = hotel.priceMax * nights;

                  return (
                    <article
                      key={hotel.id}
                      onMouseEnter={() => setHighlightedHotelId(hotel.id)}
                      onMouseLeave={() => setHighlightedHotelId(null)}
                      className={`rounded-2xl border p-4 transition ${
                        isHi
                          ? "border-[#8F5D19] bg-[#FDF8EF]"
                          : isTop
                            ? "border-[#B8D2C6] bg-[#F4FAF7]"
                            : "border-[#E5DFD3] bg-white hover:border-[#C8C3B4]"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            {idx < 3 && (
                              <span className="rounded-full bg-[#8F5D19] px-2 py-0.5 font-bold text-white">
                                H{idx + 1}
                              </span>
                            )}
                            {isTop && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#2E7D6F] px-2 py-0.5 font-medium text-white">
                                <Sparkles size={10} />
                                综合推荐
                              </span>
                            )}
                            <span className="rounded-full bg-[#EFEAE0] px-2 py-0.5 text-[#5B5344]">
                              {hotel.zone}
                            </span>
                          </div>
                          <h4 className="text-sm font-semibold text-[#242B28]">
                            {hotel.name}
                          </h4>
                          <p className="text-xs text-[#546159]">
                            {hotel.highlight}
                          </p>
                          <p className="text-[11px] text-[#6D7770]">
                            {hotel.address} · {hotel.metroHint}
                          </p>
                        </div>

                        <div className="shrink-0 rounded-xl border border-[#EADCC8] bg-[#FFFAF2] px-3 py-2 text-right">
                          <p className="text-base font-bold text-[#B5472E]">
                            ¥{hotel.priceMin}–¥{hotel.priceMax}
                            <span className="ml-0.5 text-[11px] font-normal text-[#786A5A]">
                              / 晚
                            </span>
                          </p>
                          {nights > 1 && (
                            <p className="mt-0.5 text-[11px] font-medium text-[#5C5042]">
                              {nights} 晚参考 ¥{totalMin}–¥{totalMax}
                            </p>
                          )}
                          <p className="text-[10px] text-[#877C6E]">
                            平日参考价
                          </p>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-white/85 px-3 py-2 text-[11px] text-[#4B5A52] ring-1 ring-[#E6E3D8]">
                        <span>
                          距行程均距约{" "}
                          <strong className="text-[#242B28]">
                            {rec.avgRoadKm} km
                          </strong>
                        </span>
                        <span>
                          地铁单程 {formatFare(rec.metroRange[0], rec.metroRange[1])}
                        </span>
                        <span>
                          打车单程 {formatFare(rec.taxiRange[0], rec.taxiRange[1])}
                        </span>
                        {rec.nearbyStops.length > 0 ? (
                          <span className="text-[#1F624D]">
                            步行可达：
                            {rec.nearbyStops
                              .slice(0, 3)
                              .map(
                                (n) =>
                                  `${n.stop.shortName}(约${n.walkMinutes}分)`
                              )
                              .join("、")}
                          </span>
                        ) : rec.nearestStop ? (
                          <span>
                            最近：{rec.nearestStop.stop.shortName}（约{" "}
                            {rec.nearestStop.roadKm} km）
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <a
                          href={buildCtripHotelUrl(trip.city, hotel.name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#E07A5F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#C96449]"
                        >
                          去携程预订
                          <ExternalLink size={12} />
                        </a>
                        <button
                          type="button"
                          onClick={() => selectRecommendedHotel(hotel)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#2E7D6F] bg-white px-3.5 py-2 text-xs font-semibold text-[#2E7D6F] transition hover:bg-[#EEF7F4]"
                        >
                          <Check size={13} />
                          选定这家（看交通费）
                        </button>
                        <a
                          href={buildAmapUrl(trip.city, hotel.name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-[#57665E] hover:bg-[#F0EEE6]"
                        >
                          高德看位置
                          <ExternalLink size={11} />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>

              <p className="text-[11px] leading-relaxed text-[#717B74]">
                说明：以上酒店名称与地址均已核验；房价为平日/周末常见参考区间，实时房价与空房请以携程预订页为准。
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
