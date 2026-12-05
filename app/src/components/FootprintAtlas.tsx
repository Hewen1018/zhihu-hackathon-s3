"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Landmark,
  MapPin,
  RotateCcw,
  Sparkles,
  Stamp,
  Utensils,
} from "lucide-react";
import {
  CHINA_PROVINCES,
  CHINA_VIEWBOX,
  NANJING_DISTRICTS,
  NANJING_VIEWBOX,
  SCS_DASH_PATHS,
  SCS_INSET,
  SCS_LAND_PATHS,
  projectChina,
  projectNanjing,
} from "@/lib/footprintMapData";
import {
  DEFAULT_LIT_NANJING_IDS,
  NANJING_DEMO_META,
  NANJING_DEMO_SPOTS,
  NANJING_WATER_AND_HILL,
  matchCityGeo,
  type DemoFootprintSpot,
} from "@/lib/historyDemo";
import { StopAlbum } from "./StopAlbum";

export interface RealJourneyStop {
  key: string;
  name: string;
  day: number;
  note: string;
  photos: string[];
}

export interface RealJourneySummary {
  id: string;
  city: string;
  date: string;
  ended: boolean;
  stops: RealJourneyStop[];
}

interface FootprintAtlasProps {
  journeys: RealJourneySummary[];
  initialDemoLitIds: string[];
  initialDemoPhotos: Record<string, string[]>;
}

type SpotFilter = "all" | "sight" | "restaurant" | "lit" | "unlit";

const DISTRICT_FILLS: Record<string, string> = {
  玄武区: "#ebe8dc",
  秦淮区: "#f1eade",
  鼓楼区: "#e9e7dc",
  建邺区: "#e6eae2",
  雨花台区: "#ece8dd",
  栖霞区: "#e5eae2",
  浦口区: "#e3e7e0",
  江宁区: "#eae7dc",
};

function pointsToSmoothClosedPath(coords: Array<[number, number]>): string {
  if (coords.length < 3) return "";
  const pts = coords.map(([lo, la]) => projectNanjing(lo, la));
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: Number(((a.x + b.x) / 2).toFixed(1)),
    y: Number(((a.y + b.y) / 2).toFixed(1)),
  });
  const start = mid(pts[pts.length - 1], pts[0]);
  let d = `M${start.x},${start.y}`;
  for (let i = 0; i < pts.length; i++) {
    const next = pts[(i + 1) % pts.length];
    const m = mid(pts[i], next);
    d += `Q${pts[i].x},${pts[i].y} ${m.x},${m.y}`;
  }
  return `${d}Z`;
}

function pointsToSmoothCurve(coords: Array<[number, number]>): string {
  if (coords.length < 2) return "";
  const pts = coords.map(([lo, la]) => projectNanjing(lo, la));
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = ((pts[i].x + pts[i + 1].x) / 2).toFixed(1);
    const my = ((pts[i].y + pts[i + 1].y) / 2).toFixed(1);
    d += `Q${pts[i].x},${pts[i].y} ${mx},${my}`;
  }
  const last = pts[pts.length - 1];
  d += `L${last.x},${last.y}`;
  return d;
}

function getLabelLayout(spot: DemoFootprintSpot, x: number, y: number) {
  const charCount = spot.shortLabel.length;
  const pillW = Math.max(54, charCount * 13 + 18);
  const pillH = 24;
  switch (spot.labelSide) {
    case "left":
      return {
        rx: x - 18 - pillW,
        ry: y - pillH / 2,
        w: pillW,
        h: pillH,
        tx: x - 18 - pillW / 2,
        ty: y + 4.5,
      };
    case "top":
      return {
        rx: x - pillW / 2,
        ry: y - 19 - pillH,
        w: pillW,
        h: pillH,
        tx: x,
        ty: y - 19 - pillH / 2 + 4.5,
      };
    case "bottom":
      return {
        rx: x - pillW / 2,
        ry: y + 19,
        w: pillW,
        h: pillH,
        tx: x,
        ty: y + 19 + pillH / 2 + 4.5,
      };
    case "right":
    default:
      return {
        rx: x + 18,
        ry: y - pillH / 2,
        w: pillW,
        h: pillH,
        tx: x + 18 + pillW / 2,
        ty: y + 4.5,
      };
  }
}

export function FootprintAtlas({
  journeys,
  initialDemoLitIds,
  initialDemoPhotos,
}: FootprintAtlasProps) {
  const [view, setView] = useState<"china" | "nanjing">("china");
  const [showDemo, setShowDemo] = useState(true);
  const [hoveredProvince, setHoveredProvince] = useState<string | null>(null);
  const [litIds, setLitIds] = useState<string[]>(initialDemoLitIds);
  const [photosBySpot, setPhotosBySpot] =
    useState<Record<string, string[]>>(initialDemoPhotos);
  const [selectedSpotId, setSelectedSpotId] = useState<string>("nj-fuzimiao");
  const [filter, setFilter] = useState<SpotFilter>("all");
  const [busySpotId, setBusySpotId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string>("");
  const detailCardRef = useRef<HTMLElement | null>(null);

  const litSet = useMemo(() => new Set(litIds), [litIds]);

  const ongoing = useMemo(() => journeys.filter((j) => !j.ended), [journeys]);
  const endedJourneys = useMemo(() => journeys.filter((j) => j.ended), [journeys]);
  const realCities = useMemo(
    () => [...new Set(endedJourneys.map((j) => j.city))],
    [endedJourneys]
  );
  const realLitCities = useMemo(
    () => new Set(endedJourneys.filter((j) => j.stops.length > 0).map((j) => j.city)),
    [endedJourneys]
  );

  // 全国地图上需要高亮的省份与城市标记
  const chinaOverlay = useMemo(() => {
    const litProvinceCodes = new Set<string>();
    const demoProvinceCodes = new Set<string>();
    const cityPins: Array<{
      key: string;
      name: string;
      provinceAdcode: string;
      provinceName: string;
      x: number;
      y: number;
      isDemo: boolean;
      subtitle: string;
    }> = [];

    for (const cityName of realLitCities) {
      const geo = matchCityGeo(cityName);
      if (!geo) continue;
      litProvinceCodes.add(geo.provinceAdcode);
      const count = endedJourneys
        .filter((j) => j.city === cityName)
        .reduce((sum, j) => sum + j.stops.length, 0);
      const pos = projectChina(geo.lon, geo.lat);
      cityPins.push({
        key: `real-${cityName}`,
        name: geo.name,
        provinceAdcode: geo.provinceAdcode,
        provinceName: geo.provinceName,
        x: pos.x,
        y: pos.y,
        isDemo: false,
        subtitle: `已打卡 ${count} 处`,
      });
    }

    const njLitCount = litIds.length;
    if (showDemo) {
      if (njLitCount > 0) {
        demoProvinceCodes.add(NANJING_DEMO_META.provinceAdcode);
      }
      const pos = projectChina(NANJING_DEMO_META.lon, NANJING_DEMO_META.lat);
      cityPins.push({
        key: "demo-nanjing",
        name: "南京",
        provinceAdcode: NANJING_DEMO_META.provinceAdcode,
        provinceName: NANJING_DEMO_META.provinceName,
        x: pos.x,
        y: pos.y,
        isDemo: true,
        subtitle:
          njLitCount > 0
            ? `${njLitCount}/${NANJING_DEMO_SPOTS.length}`
            : "待点亮",
      });
    }

    return { litProvinceCodes, demoProvinceCodes, cityPins };
  }, [endedJourneys, litIds.length, realLitCities, showDemo]);

  const demoStats = useMemo(() => {
    const total = NANJING_DEMO_SPOTS.length;
    const sightTotal = NANJING_DEMO_SPOTS.filter((s) => s.category === "sight").length;
    const restTotal = NANJING_DEMO_SPOTS.filter((s) => s.category === "restaurant").length;
    const sightLit = NANJING_DEMO_SPOTS.filter(
      (s) => s.category === "sight" && litSet.has(s.id)
    ).length;
    const restLit = NANJING_DEMO_SPOTS.filter(
      (s) => s.category === "restaurant" && litSet.has(s.id)
    ).length;
    const totalPhotos = Object.values(photosBySpot).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    return {
      total,
      lit: litIds.length,
      sightTotal,
      restTotal,
      sightLit,
      restLit,
      totalPhotos,
    };
  }, [litIds.length, litSet, photosBySpot]);

  const totalLitCityCount = useMemo(() => {
    const names = new Set<string>();
    for (const c of realLitCities) names.add(c.replace(/市$/, "").trim());
    if (showDemo && litIds.length > 0) names.add("南京");
    return names.size;
  }, [litIds.length, realLitCities, showDemo]);

  const filteredSpots = useMemo(() => {
    return NANJING_DEMO_SPOTS.filter((s) => {
      if (filter === "sight") return s.category === "sight";
      if (filter === "restaurant") return s.category === "restaurant";
      if (filter === "lit") return litSet.has(s.id);
      if (filter === "unlit") return !litSet.has(s.id);
      return true;
    });
  }, [filter, litSet]);

  const selectedSpot = useMemo(
    () =>
      NANJING_DEMO_SPOTS.find((s) => s.id === selectedSpotId) ??
      NANJING_DEMO_SPOTS[0],
    [selectedSpotId]
  );

  // 南京地图上串联“已点亮”地点的足迹虚线
  const litRoutePath = useMemo(() => {
    const litCoords = NANJING_DEMO_SPOTS.filter((s) => litSet.has(s.id)).map(
      (s) => [s.lon, s.lat] as [number, number]
    );
    return litCoords.length >= 2 ? pointsToSmoothCurve(litCoords) : "";
  }, [litSet]);

  const njGeoLayers = useMemo(
    () => ({
      xuanwuLake: pointsToSmoothClosedPath(NANJING_WATER_AND_HILL.xuanwuLake),
      zijinHill: pointsToSmoothClosedPath(NANJING_WATER_AND_HILL.zijinHill),
      yangtzeRiver: pointsToSmoothCurve(NANJING_WATER_AND_HILL.yangtzeRiver),
      qinhuaiRiver: pointsToSmoothCurve(NANJING_WATER_AND_HILL.qinhuaiRiver),
      xuanwuLabel: projectNanjing(118.798, 32.08),
      zijinLabel: projectNanjing(118.84, 32.069),
      yangtzeLabel: projectNanjing(118.731, 32.067),
      qinhuaiLabel: projectNanjing(118.822, 32.006),
    }),
    []
  );

  async function toggleSpotLit(spotId: string) {
    const wasLit = litSet.has(spotId);
    const optimistic = wasLit
      ? litIds.filter((id) => id !== spotId)
      : [...litIds, spotId];
    setLitIds(optimistic);
    setBusySpotId(spotId);
    setStatusNote("");
    try {
      const res = await fetch("/api/history-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", spotId }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { litSpotIds: string[] };
      setLitIds(data.litSpotIds);
      const target = NANJING_DEMO_SPOTS.find((s) => s.id === spotId);
      setStatusNote(
        wasLit
          ? `已取消「${target?.shortLabel ?? "该地点"}」的点亮状态。`
          : `已点亮「${target?.shortLabel ?? "该地点"}」，可以在下方添加本地照片。`
      );
    } catch {
      setLitIds(litIds);
      setStatusNote("保存打卡状态失败，请重试。");
    } finally {
      setBusySpotId(null);
    }
  }

  async function resetDemoLit() {
    setBusySpotId("reset");
    setStatusNote("");
    try {
      const res = await fetch("/api/history-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { litSpotIds: string[] };
      setLitIds(data.litSpotIds);
      setStatusNote("已恢复南京示例默认的 5 处点亮地点（已传照片不受影响）。");
    } catch {
      setLitIds(DEFAULT_LIT_NANJING_IDS);
      setStatusNote("未能同步到服务端，已暂在当前页面恢复默认。");
    } finally {
      setBusySpotId(null);
    }
  }

  function focusSpot(spotId: string, scrollToCard = false) {
    setSelectedSpotId(spotId);
    if (scrollToCard) {
      detailCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  const demoCountNote =
    showDemo && litIds.length > 0 && realLitCities.size === 0
      ? "（含南京示例）"
      : showDemo && litIds.length > 0 && !realLitCities.has("南京")
        ? "（含南京示例）"
        : "";

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 pt-12 pb-32 sm:px-5 sm:pt-16">
      {/* 顶部横幅 */}
      <header className="relative overflow-hidden rounded-[2rem] bg-[#244d43] px-6 py-7 text-white shadow-sm">
        <img
          src="/mascot/v7-travel/boat_full.png"
          alt=""
          className="pointer-events-none absolute right-2 bottom-1 h-24 w-28 object-contain opacity-95"
        />
        <p className="mb-1.5 text-sm text-[#e1d6ae]">
          已点亮 {totalLitCityCount} 座城市{demoCountNote}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">我的旅行足迹</h1>
        <p className="mt-2 max-w-md pr-24 text-xs leading-relaxed text-[#d7e6e0]">
          在地图上点亮去过的城市；点进城市后，可以逐个打卡景点与餐厅，并上传仅自己可见的本地照片。
        </p>
      </header>

      {/* 正在进行中的真实行程 */}
      {ongoing.map((j) => (
        <Link
          key={j.id}
          href={"/trip/" + j.id}
          className="flex items-center gap-3 rounded-2xl border border-[#bbd6c7] bg-[#ecf5ed] p-4 transition hover:bg-[#e3f0e5]"
        >
          <Compass size={22} className="text-[#244d43]" />
          <span className="flex-1">
            <strong className="text-[#1f342d]">{j.city}</strong>
            <small className="block text-xs text-[#4a6359]">正在游玩</small>
          </span>
          <span className="text-sm font-medium text-[#245f50]">回到行程 →</span>
        </Link>
      ))}

      {/* 交互地图主卡片：全国地图 ↔ 南京市内地图 */}
      <AnimatePresence mode="wait" initial={false}>
        {view === "china" ? (
          <motion.section
            key="china-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden rounded-3xl border border-[#d8ddcf] bg-[#fffdf7] shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebe8dc] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-[#22322c]">
                  中国足迹地图
                </h2>
                <p className="text-xs text-[#606d64]">
                  {hoveredProvince
                    ? `当前指向：${hoveredProvince}${
                        showDemo && hoveredProvince === "江苏省"
                          ? " · 点击进入南京市内足迹"
                          : ""
                      }`
                    : showDemo
                      ? "点击亮起的「南京」或江苏省，进入市内景点与餐厅打卡"
                      : "旅行结束并勾选到访地点后，对应城市会在这里点亮"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDemo((v) => !v)}
                className="cursor-pointer rounded-full border border-[#d2d8cb] bg-[#f7f5ee] px-3 py-1.5 text-xs font-medium text-[#3b5248] transition hover:bg-[#eef3ec]"
              >
                {showDemo ? "隐藏南京示例" : "开启南京示例"}
              </button>
            </div>

            <div className="relative bg-gradient-to-b from-[#f3f6f1] to-[#edf2eb] px-2 pt-3 pb-2 sm:px-4">
              {/* 图例 */}
              <div className="pointer-events-none absolute top-3.5 left-4 z-10 flex flex-wrap items-center gap-3 rounded-full border border-[#d9e0d6] bg-white/90 px-3 py-1 text-[11px] text-[#4c5b53] backdrop-blur-sm">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#d96b4d]" />
                  示例已点亮
                </span>
                {realLitCities.size > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#286a59]" />
                    真实足迹
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#e4dfd0] ring-1 ring-[#c9c3b1]" />
                  未点亮
                </span>
              </div>

              <svg
                viewBox={`0 0 ${CHINA_VIEWBOX.width} ${CHINA_VIEWBOX.height}`}
                role="img"
                aria-label="中国旅行足迹地图，当前已点亮南京示例"
                className="h-auto w-full select-none"
              >
                <defs>
                  <clipPath id="scs-inset-clip">
                    <rect
                      x={SCS_INSET.x}
                      y={SCS_INSET.y}
                      width={SCS_INSET.width}
                      height={SCS_INSET.height}
                      rx="6"
                    />
                  </clipPath>
                  <radialGradient id="nj-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#e07a5f" stopOpacity="0.52" />
                    <stop offset="100%" stopColor="#e07a5f" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* 各省级行政区 */}
                <g>
                  {CHINA_PROVINCES.map((prov) => {
                    const isRealLit = chinaOverlay.litProvinceCodes.has(prov.adcode);
                    const isDemoLit = chinaOverlay.demoProvinceCodes.has(prov.adcode);
                    const isHovered = hoveredProvince === prov.name;
                    const isClickableNanjing = showDemo && prov.adcode === "320000";

                    let fill = "#e5e0d1";
                    if (isRealLit) fill = isHovered ? "#4f8d7a" : "#6ba392";
                    else if (isDemoLit) fill = isHovered ? "#e69a7f" : "#ecb59e";
                    else if (isHovered) fill = "#dbd5c3";

                    return (
                      <path
                        key={prov.adcode}
                        d={prov.d}
                        fill={fill}
                        stroke={isDemoLit || isRealLit ? "#fffdf7" : "#f7f5ee"}
                        strokeWidth={isDemoLit || isRealLit ? 1.35 : 0.85}
                        strokeLinejoin="round"
                        className={
                          isClickableNanjing
                            ? "cursor-pointer transition-colors duration-150"
                            : "transition-colors duration-150"
                        }
                        onMouseEnter={() => setHoveredProvince(prov.name)}
                        onMouseLeave={() => setHoveredProvince(null)}
                        onClick={() => {
                          if (isClickableNanjing) setView("nanjing");
                        }}
                      />
                    );
                  })}
                </g>

                {/* 城市点亮标记 */}
                <g>
                  {chinaOverlay.cityPins.map((pin) => {
                    const pillText = `${pin.name} · ${pin.subtitle}`;
                    const pillW = Math.max(74, pillText.length * 9.2 + 16);
                    const pinColor = pin.isDemo ? "#d96b4d" : "#286a59";
                    const active = pin.isDemo ? litIds.length > 0 : true;
                    return (
                      <g
                        key={pin.key}
                        role={pin.isDemo ? "button" : undefined}
                        tabIndex={pin.isDemo ? 0 : undefined}
                        aria-label={
                          pin.isDemo
                            ? `进入南京示例足迹地图，已点亮 ${litIds.length} 处`
                            : `${pin.name}，${pin.subtitle}`
                        }
                        className={pin.isDemo ? "cursor-pointer" : undefined}
                        onClick={() => {
                          if (pin.isDemo) setView("nanjing");
                        }}
                        onKeyDown={(e) => {
                          if (pin.isDemo && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            setView("nanjing");
                          }
                        }}
                        onMouseEnter={() => setHoveredProvince(pin.provinceName)}
                        onMouseLeave={() => setHoveredProvince(null)}
                      >
                        {active && (
                          <>
                            <circle cx={pin.x} cy={pin.y} r="24" fill="url(#nj-glow)" />
                            <circle
                              cx={pin.x}
                              cy={pin.y}
                              r="11"
                              fill="none"
                              stroke={pinColor}
                              strokeWidth="1.8"
                              strokeOpacity="0.65"
                            >
                              <animate
                                attributeName="r"
                                values="7;20"
                                dur="2.4s"
                                repeatCount="indefinite"
                              />
                              <animate
                                attributeName="stroke-opacity"
                                values="0.75;0"
                                dur="2.4s"
                                repeatCount="indefinite"
                              />
                            </circle>
                          </>
                        )}
                        <circle
                          cx={pin.x}
                          cy={pin.y}
                          r="6.2"
                          fill={active ? pinColor : "#989286"}
                          stroke="#ffffff"
                          strokeWidth="2.2"
                        />
                        {/* 标签胶囊 */}
                        <g transform={`translate(${pin.x + 11}, ${pin.y - 12})`}>
                          <rect
                            x="0"
                            y="0"
                            width={pillW}
                            height="24"
                            rx="12"
                            fill="#ffffff"
                            fillOpacity="0.96"
                            stroke={active ? pinColor : "#b7b2a6"}
                            strokeWidth="1.2"
                          />
                          <text
                            x={pillW / 2}
                            y="15.8"
                            textAnchor="middle"
                            fontSize="11.5"
                            fontWeight="600"
                            fill={active ? "#24312b" : "#6c695f"}
                          >
                            {pillText}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </g>

                {/* 标准南海诸岛附图框 */}
                <g>
                  <rect
                    x={SCS_INSET.x}
                    y={SCS_INSET.y}
                    width={SCS_INSET.width}
                    height={SCS_INSET.height}
                    rx="6"
                    fill="#eef3ec"
                    stroke="#c2cbc0"
                    strokeWidth="1.1"
                  />
                  <g clipPath="url(#scs-inset-clip)">
                    {SCS_LAND_PATHS.map((d, idx) => (
                      <path
                        key={`land-${idx}`}
                        d={d}
                        fill="#e2ddd0"
                        stroke="#f6f4ec"
                        strokeWidth="0.5"
                      />
                    ))}
                    {SCS_DASH_PATHS.map((d, idx) => (
                      <path
                        key={`dash-${idx}`}
                        d={d}
                        fill="none"
                        stroke="#7f8b81"
                        strokeWidth="1.35"
                        strokeLinecap="round"
                      />
                    ))}
                  </g>
                  <text
                    x={SCS_INSET.x + SCS_INSET.width - 7}
                    y={SCS_INSET.y + SCS_INSET.height - 7}
                    textAnchor="end"
                    fontSize="9.5"
                    fill="#657369"
                  >
                    南海诸岛
                  </text>
                </g>
              </svg>
            </div>

            {/* 南京示例快速入口卡片 */}
            {showDemo && (
              <div className="border-t border-[#ebe8dc] bg-[#fffdf7] p-4 sm:px-5">
                <button
                  type="button"
                  onClick={() => setView("nanjing")}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#ead4c8] bg-gradient-to-r from-[#fdf5f0] to-[#fffdf9] px-4 py-3.5 text-left transition hover:border-[#d96b4d]/60 hover:shadow-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-[#23312b]">
                        南京
                      </span>
                      <span className="rounded-full border border-[#e6bfb0] bg-[#fbece5] px-2 py-0.5 text-[11px] font-medium text-[#b54d32]">
                        示例足迹
                      </span>
                      <span className="text-xs font-medium text-[#286a59]">
                        {demoStats.lit > 0
                          ? `已点亮 ${demoStats.lit}/${demoStats.total} 处`
                          : "暂未点亮地点"}
                      </span>
                    </div>
                    <p className="text-xs text-[#5d6860]">
                      景点 {demoStats.sightLit}/{demoStats.sightTotal} · 餐厅{" "}
                      {demoStats.restLit}/{demoStats.restTotal} · 已传照片{" "}
                      {demoStats.totalPhotos} 张
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#286a59] px-3.5 py-2 text-xs font-medium text-white">
                    进入市内地图
                    <ChevronRight size={14} />
                  </span>
                </button>
              </div>
            )}
          </motion.section>
        ) : (
          <motion.section
            key="nanjing-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            {/* 南京市内地图主卡 */}
            <div className="overflow-hidden rounded-3xl border border-[#d8ddcf] bg-[#fffdf7] shadow-sm">
              {/* 顶部返回与统计 */}
              <div className="space-y-3 border-b border-[#ebe8dc] px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setView("china")}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d5dccf] bg-[#f6f4ec] px-3 py-1.5 text-xs font-medium text-[#2a4239] transition hover:bg-[#ebf1ea]"
                  >
                    <ArrowLeft size={14} />
                    返回全国地图
                  </button>
                  <button
                    type="button"
                    onClick={resetDemoLit}
                    disabled={busySpotId === "reset"}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs text-[#66726a] transition hover:bg-[#f1efe7] hover:text-[#2c3f37] disabled:opacity-50"
                  >
                    <RotateCcw size={12} />
                    恢复默认点亮
                  </button>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-semibold text-[#1f3029]">
                        南京市 · 主城足迹
                      </h2>
                      <span className="rounded-full border border-[#e6bfb0] bg-[#fbece5] px-2 py-0.5 text-[11px] font-medium text-[#b54d32]">
                        示例
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#616e66]">
                      {NANJING_DEMO_META.dateLabel} · 点地图上的坐标或下方卡片即可打卡点亮、上传本地照片
                    </p>
                  </div>
                  <div className="text-right text-xs text-[#4b5b52]">
                    <span className="text-base font-bold text-[#286a59]">
                      {demoStats.lit}
                    </span>
                    <span className="text-[#78837b]"> / {demoStats.total} 已点亮</span>
                  </div>
                </div>

                {/* 进度条 */}
                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#ece8dc]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#286a59] to-[#d96b4d] transition-all duration-300"
                      style={{
                        width: `${Math.round((demoStats.lit / demoStats.total) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-[#5e6a62]">
                    <span className="inline-flex items-center gap-1">
                      <Landmark size={12} className="text-[#286a59]" />
                      景点 {demoStats.sightLit}/{demoStats.sightTotal}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Utensils size={12} className="text-[#d96b4d]" />
                      餐厅 {demoStats.restLit}/{demoStats.restTotal}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Camera size={12} className="text-[#69786f]" />
                      本地照片 {demoStats.totalPhotos} 张
                    </span>
                  </div>
                </div>

                {/* 筛选胶囊 */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {(
                    [
                      { id: "all", label: `全部 (${demoStats.total})` },
                      { id: "sight", label: `景点 (${demoStats.sightTotal})` },
                      { id: "restaurant", label: `餐厅 (${demoStats.restTotal})` },
                      { id: "lit", label: `已点亮 (${demoStats.lit})` },
                      {
                        id: "unlit",
                        label: `待打卡 (${demoStats.total - demoStats.lit})`,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilter(tab.id)}
                        className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                          active
                            ? "bg-[#244d43] text-white"
                            : "bg-[#f2efe6] text-[#536058] hover:bg-[#e7e3d6]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 南京主城区矢量地图 */}
              <div className="relative bg-[#e6ece4]">
                {/* 图例 */}
                <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2.5 rounded-full border border-[#d7dfd5] bg-white/92 px-3 py-1 text-[11px] text-[#49574f] backdrop-blur-sm">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#286a59]" />
                    景点已亮
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#d96b4d]" />
                    餐厅已亮
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[#8a8579] bg-[#fffdf7]" />
                    待打卡
                  </span>
                </div>

                <svg
                  viewBox={`0 0 ${NANJING_VIEWBOX.width} ${NANJING_VIEWBOX.height}`}
                  role="img"
                  aria-label="南京市主城区景点与餐厅打卡地图"
                  className="h-auto w-full select-none"
                >
                  <defs>
                    <clipPath id="nanjing-frame-clip">
                      <rect
                        x="0"
                        y="0"
                        width={NANJING_VIEWBOX.width}
                        height={NANJING_VIEWBOX.height}
                      />
                    </clipPath>
                    <radialGradient id="sight-halo" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#286a59" stopOpacity="0.38" />
                      <stop offset="100%" stopColor="#286a59" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="rest-halo" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#d96b4d" stopOpacity="0.4" />
                      <stop offset="100%" stopColor="#d96b4d" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  <g clipPath="url(#nanjing-frame-clip)">
                    {/* 南京各行政区真实边界 */}
                    {NANJING_DISTRICTS.map((dist) => (
                      <path
                        key={dist.adcode}
                        d={dist.d}
                        fill={DISTRICT_FILLS[dist.name] ?? "#ece9de"}
                        stroke="#fcfbf7"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    ))}

                    {/* 紫金山参考绿地轮廓 */}
                    <path
                      d={njGeoLayers.zijinHill}
                      fill="#d4e2d0"
                      fillOpacity="0.82"
                      stroke="#bfd2ba"
                      strokeWidth="1"
                    />
                    {/* 玄武湖参考水体 */}
                    <path
                      d={njGeoLayers.xuanwuLake}
                      fill="#c8dee2"
                      fillOpacity="0.92"
                      stroke="#b0cdd3"
                      strokeWidth="1"
                    />
                    {/* 长江参考水带 */}
                    <path
                      d={njGeoLayers.yangtzeRiver}
                      fill="none"
                      stroke="#c5dce2"
                      strokeWidth="22"
                      strokeLinecap="round"
                      strokeOpacity="0.88"
                    />
                    {/* 秦淮河参考水带 */}
                    <path
                      d={njGeoLayers.qinhuaiRiver}
                      fill="none"
                      stroke="#c9dfe4"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeOpacity="0.9"
                    />

                    {/* 行政区水印名 */}
                    {NANJING_DISTRICTS.filter(
                      (dist) =>
                        dist.name !== "江宁区" &&
                        dist.name !== "浦口区" &&
                        dist.lx >= 0 &&
                        dist.lx <= NANJING_VIEWBOX.width &&
                        dist.ly >= 0 &&
                        dist.ly <= NANJING_VIEWBOX.height
                    ).map((dist) => (
                      <text
                        key={`lbl-${dist.adcode}`}
                        x={dist.name === "秦淮区" ? dist.lx - 18 : dist.lx}
                        y={dist.name === "秦淮区" ? dist.ly + 14 : dist.ly}
                        textAnchor="middle"
                        fontSize="14"
                        fontWeight="600"
                        letterSpacing="2"
                        fill="#8f8d7f"
                        fillOpacity="0.45"
                        className="pointer-events-none"
                      >
                        {dist.name}
                      </text>
                    ))}

                    {/* 自然地标小字 */}
                    <text
                      x={njGeoLayers.xuanwuLabel.x}
                      y={njGeoLayers.xuanwuLabel.y}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="#5a7f87"
                      className="pointer-events-none"
                    >
                      玄武湖
                    </text>
                    <text
                      x={njGeoLayers.zijinLabel.x}
                      y={njGeoLayers.zijinLabel.y}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#5f7d5b"
                      className="pointer-events-none"
                    >
                      紫金山
                    </text>
                    <text
                      x={njGeoLayers.yangtzeLabel.x}
                      y={njGeoLayers.yangtzeLabel.y}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="#517882"
                      transform={`rotate(-54 ${njGeoLayers.yangtzeLabel.x} ${njGeoLayers.yangtzeLabel.y})`}
                      className="pointer-events-none"
                    >
                      长江
                    </text>
                    <text
                      x={njGeoLayers.qinhuaiLabel.x}
                      y={njGeoLayers.qinhuaiLabel.y}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#5b8088"
                      className="pointer-events-none"
                    >
                      秦淮河
                    </text>

                    {/* 已点亮足迹连线 */}
                    {litRoutePath && (
                      <path
                        d={litRoutePath}
                        fill="none"
                        stroke="#c38f5e"
                        strokeWidth="2.4"
                        strokeDasharray="6 6"
                        strokeLinecap="round"
                        strokeOpacity="0.72"
                      />
                    )}

                    {/* 景点与餐厅打卡坐标 */}
                    {NANJING_DEMO_SPOTS.map((spot) => {
                      const pos = projectNanjing(spot.lon, spot.lat);
                      const isLit = litSet.has(spot.id);
                      const isSelected = selectedSpot.id === spot.id;
                      const isVisible =
                        filter === "all" ||
                        (filter === "sight" && spot.category === "sight") ||
                        (filter === "restaurant" && spot.category === "restaurant") ||
                        (filter === "lit" && isLit) ||
                        (filter === "unlit" && !isLit);
                      const photoCount = (photosBySpot[spot.id] ?? []).length;
                      const accent =
                        spot.category === "sight" ? "#286a59" : "#d96b4d";
                      const layout = getLabelLayout(spot, pos.x, pos.y);

                      return (
                        <g
                          key={spot.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`${spot.name}，${
                            spot.category === "sight" ? "景点" : "餐厅"
                          }，${isLit ? "已点亮" : "待打卡"}`}
                          opacity={isVisible ? 1 : 0.22}
                          className="cursor-pointer transition-opacity duration-200"
                          onClick={() => focusSpot(spot.id, true)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              focusSpot(spot.id, true);
                            }
                          }}
                        >
                          {/* 点亮光晕 */}
                          {isLit && (
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r={isSelected ? 30 : 23}
                              fill={
                                spot.category === "sight"
                                  ? "url(#sight-halo)"
                                  : "url(#rest-halo)"
                              }
                            />
                          )}

                          {/* 选中外环 */}
                          {isSelected && (
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r="17"
                              fill="none"
                              stroke={isLit ? accent : "#56635b"}
                              strokeWidth="2.2"
                              strokeOpacity="0.85"
                            />
                          )}

                          {/* 主坐标圆点 */}
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={isSelected ? 12.5 : 10.5}
                            fill={isLit ? accent : "#fffdf8"}
                            stroke={isLit ? "#ffffff" : "#8c877c"}
                            strokeWidth={isLit ? 2.6 : 1.8}
                            strokeDasharray={isLit ? undefined : "3 2"}
                          />

                          {/* 类别小符号 */}
                          {spot.category === "sight" ? (
                            <path
                              d={`M${pos.x} ${pos.y - 4.8} L${pos.x + 1.5} ${pos.y - 1.5} L${pos.x + 4.8} ${pos.y} L${pos.x + 1.5} ${pos.y + 1.5} L${pos.x} ${pos.y + 4.8} L${pos.x - 1.5} ${pos.y + 1.5} L${pos.x - 4.8} ${pos.y} L${pos.x - 1.5} ${pos.y - 1.5} Z`}
                              fill={isLit ? "#f6e7bd" : "#979184"}
                            />
                          ) : (
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r="3.4"
                              fill={isLit ? "#fff4eb" : "#979184"}
                            />
                          )}

                          {/* 照片数角标 */}
                          {photoCount > 0 && (
                            <g transform={`translate(${pos.x + 9}, ${pos.y - 10})`}>
                              <circle
                                cx="0"
                                cy="0"
                                r="7.5"
                                fill="#24312b"
                                stroke="#ffffff"
                                strokeWidth="1.5"
                              />
                              <text
                                x="0"
                                y="3.2"
                                textAnchor="middle"
                                fontSize="8.8"
                                fontWeight="700"
                                fill="#ffffff"
                              >
                                {photoCount}
                              </text>
                            </g>
                          )}

                          {/* 地点名称胶囊 */}
                          <g>
                            <rect
                              x={layout.rx}
                              y={layout.ry}
                              width={layout.w}
                              height={layout.h}
                              rx="12"
                              fill={isSelected ? "#24312b" : "#ffffff"}
                              fillOpacity={isSelected ? "0.95" : isLit ? "0.94" : "0.86"}
                              stroke={
                                isSelected
                                  ? "#24312b"
                                  : isLit
                                    ? accent
                                    : "#c7c2b6"
                              }
                              strokeWidth={isSelected ? "1.4" : "1"}
                            />
                            <text
                              x={layout.tx}
                              y={layout.ty}
                              textAnchor="middle"
                              fontSize="11.5"
                              fontWeight={isLit || isSelected ? "600" : "500"}
                              fill={
                                isSelected
                                  ? "#ffffff"
                                  : isLit
                                    ? "#223029"
                                    : "#6b685f"
                              }
                            >
                              {spot.shortLabel}
                            </text>
                          </g>
                        </g>
                      );
                    })}
                  </g>
                </svg>

                <p className="border-t border-[#dce2d8] bg-[#f4f6f1] px-4 py-2 text-[11px] text-[#66736a]">
                  示意标注用于展示足迹位置，实际步行与导航请以地图软件为准。
                </p>
              </div>
            </div>

            {/* 当前选中地点：打卡点亮 + 本地照片上传 */}
            <article
              ref={detailCardRef}
              className="rounded-3xl border border-[#cfd8cb] bg-[#fffdf7] p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                        selectedSpot.category === "sight"
                          ? "bg-[#e9f3ee] text-[#235c4d]"
                          : "bg-[#fbeee7] text-[#b44b2f]"
                      }`}
                    >
                      {selectedSpot.category === "sight" ? (
                        <Landmark size={12} />
                      ) : (
                        <Utensils size={12} />
                      )}
                      {selectedSpot.category === "sight" ? "景点" : "餐厅"}
                    </span>
                    <span className="text-[#626f67]">
                      {selectedSpot.district} · {selectedSpot.timeHint}
                    </span>
                    {litSet.has(selectedSpot.id) ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#f4ebd2] px-2 py-0.5 text-[11px] font-medium text-[#7c5d1f]">
                        <Sparkles size={11} />
                        已点亮
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#efede6] px-2 py-0.5 text-[11px] text-[#6d6b62]">
                        待打卡
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-semibold text-[#1f3029]">
                    {selectedSpot.name}
                  </h3>
                </div>

                <button
                  type="button"
                  disabled={busySpotId === selectedSpot.id}
                  onClick={() => toggleSpotLit(selectedSpot.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                    litSet.has(selectedSpot.id)
                      ? "border border-[#c9d3c7] bg-[#f3f5f0] text-[#3a4f45] hover:bg-[#e8ede6]"
                      : selectedSpot.category === "sight"
                        ? "bg-[#286a59] text-white hover:bg-[#1f5648]"
                        : "bg-[#d96b4d] text-white hover:bg-[#c0593d]"
                  }`}
                >
                  {litSet.has(selectedSpot.id) ? (
                    <>
                      <Check size={14} />
                      已点亮（取消）
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      打卡并点亮
                    </>
                  )}
                </button>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-[#425049]">
                {selectedSpot.summary}
              </p>

              <div className="mt-3 space-y-1 rounded-2xl bg-[#f5f3ea] px-3.5 py-2.5 text-xs text-[#59655d]">
                <p className="flex items-start gap-1.5">
                  <MapPin size={13} className="mt-0.5 shrink-0 text-[#6e7b73]" />
                  <span>{selectedSpot.address}</span>
                </p>
                <p className="flex items-start gap-1.5">
                  <Clock size={13} className="mt-0.5 shrink-0 text-[#6e7b73]" />
                  <span>{selectedSpot.hoursNote}</span>
                </p>
              </div>

              {statusNote && (
                <p role="status" className="mt-2.5 text-xs font-medium text-[#2a6556]">
                  {statusNote}
                </p>
              )}

              {/* 本地照片上传相册 */}
              <div className="mt-4 border-t border-[#ebe7da] pt-3.5">
                <p className="text-xs font-semibold text-[#2d3e37]">
                  我的地点照片（{(photosBySpot[selectedSpot.id] ?? []).length} 张）
                </p>
                <StopAlbum
                  key={selectedSpot.id}
                  stop={selectedSpot.id}
                  initial={photosBySpot[selectedSpot.id] ?? []}
                  apiUrl={`/api/history-demo/photos?stop=${encodeURIComponent(selectedSpot.id)}`}
                  buttonLabel="上传本地照片"
                  emptyHint={
                    litSet.has(selectedSpot.id)
                      ? "还没有照片，可以从电脑或手机里选几张留作记录（支持 JPG/PNG/WebP，单张上限 10 MB）。"
                      : "可以直接上传本地照片，上传后会自动点亮这个地点。"
                  }
                  onPhotosChange={(nextNames, extra) => {
                    setPhotosBySpot((prev) => ({
                      ...prev,
                      [selectedSpot.id]: nextNames,
                    }));
                    if (extra?.litSpotIds) {
                      setLitIds(extra.litSpotIds);
                    }
                  }}
                />
              </div>
            </article>

            {/* 全部地点快览列表 */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-[#2a3b34]">
                  南京打卡清单（{filteredSpots.length}）
                </h3>
                <span className="text-xs text-[#6a766e]">
                  点击卡片在地图定位并传照片
                </span>
              </div>

              {filteredSpots.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#cfd6ca] bg-[#fffdf7] p-6 text-center text-xs text-[#647068]">
                  当前筛选下没有地点，可以切回「全部」查看。
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {filteredSpots.map((spot) => {
                    const isLit = litSet.has(spot.id);
                    const isSelected = selectedSpot.id === spot.id;
                    const photoCount = (photosBySpot[spot.id] ?? []).length;
                    return (
                      <div
                        key={spot.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => focusSpot(spot.id, true)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            focusSpot(spot.id, true);
                          }
                        }}
                        className={`flex cursor-pointer flex-col justify-between gap-2.5 rounded-2xl border p-3.5 transition ${
                          isSelected
                            ? "border-[#286a59] bg-[#f4faf6] shadow-xs"
                            : isLit
                              ? "border-[#d8ddcf] bg-[#fffdf7] hover:border-[#b7c4b4]"
                              : "border-dashed border-[#d4d0c5] bg-[#faf8f2] hover:border-[#b8b3a6]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <span
                                className={
                                  spot.category === "sight"
                                    ? "font-medium text-[#286a59]"
                                    : "font-medium text-[#c55a3c]"
                                }
                              >
                                {spot.category === "sight" ? "景点" : "餐厅"}
                              </span>
                              <span className="text-[#88928b]">·</span>
                              <span className="text-[#69756d]">{spot.district}</span>
                            </div>
                            <p className="mt-0.5 truncate text-sm font-semibold text-[#21312a]">
                              {spot.name}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={busySpotId === spot.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedSpotId(spot.id);
                              void toggleSpotLit(spot.id);
                            }}
                            className={`shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                              isLit
                                ? "bg-[#e7f3ec] text-[#225d4e] hover:bg-[#dcebe2]"
                                : "border border-[#cbc6b9] bg-white text-[#5d635d] hover:border-[#286a59] hover:text-[#286a59]"
                            }`}
                          >
                            {isLit ? "已点亮" : "点亮"}
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[#6a766e]">
                          <span>{spot.timeHint}</span>
                          <span className="inline-flex items-center gap-1">
                            <Camera size={12} />
                            {photoCount > 0 ? `${photoCount} 张照片` : "去传照片"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </motion.section>
        )}
      </AnimatePresence>

      {/* 真实多人行程归档区（保留原有逻辑） */}
      <section className="space-y-3 pt-1">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-[#2a3b34]">我的真实行程记录</h2>
          <span className="text-xs text-[#6a756d]">
            {realCities.length > 0 ? `${realCities.length} 座城市` : "暂无归档"}
          </span>
        </div>

        {realCities.length === 0 ? (
          <div className="flex items-start gap-3 rounded-2xl border border-dashed border-[#c6d5ca] bg-[#fffdf7]/80 p-4 text-xs leading-relaxed text-[#55635a]">
            <Stamp size={20} className="mt-0.5 shrink-0 text-[#907854]" />
            <div>
              真实小队旅行结束后，发起人点「结束这趟旅行」并由你勾选去过的地点，对应城市就会自动点亮并保存到这里。
            </div>
          </div>
        ) : (
          realCities.map((city) => (
            <details
              key={city}
              className="rounded-3xl border border-[#d8ddcf] bg-[#fffdf7] p-5"
            >
              <summary className="cursor-pointer text-lg font-semibold text-[#21312a]">
                {city}{" "}
                <span className="ml-2 text-xs font-normal text-[#376952]">
                  {realLitCities.has(city) ? "已点亮" : "待补足迹"}
                </span>
              </summary>
              {endedJourneys
                .filter((j) => j.city === city)
                .map((j) => (
                  <article
                    key={j.id}
                    className="mt-4 space-y-4 border-t border-[#eae6da] pt-4"
                  >
                    <div className="flex justify-between text-xs text-[#55635a]">
                      <time>{j.date}</time>
                      <Link
                        href={"/trip/" + j.id}
                        className="font-medium text-[#286a59] underline"
                      >
                        编辑到访地点
                      </Link>
                    </div>
                    {j.stops.length === 0 && (
                      <p className="text-xs text-[#6a756e]">还没有标记到访地点。</p>
                    )}
                    {j.stops.map((s) => (
                      <section
                        key={s.key}
                        className="rounded-2xl bg-[#f4f2e9] p-4"
                      >
                        <p className="flex items-center gap-1 text-xs text-[#586955]">
                          <MapPin size={13} />第 {s.day} 天
                        </p>
                        <h3 className="mt-1 font-semibold text-[#22322b]">{s.name}</h3>
                        {s.note && (
                          <p className="mt-1 text-xs text-[#536156]">{s.note}</p>
                        )}
                        <StopAlbum trip={j.id} stop={s.key} initial={s.photos} />
                      </section>
                    ))}
                  </article>
                ))}
            </details>
          ))
        )}
      </section>

      <p className="px-1 text-xs text-[#68756d]">
        足迹打卡状态与上传的照片按当前浏览器独立保存在本地，仅自己可见。
      </p>
    </main>
  );
}
