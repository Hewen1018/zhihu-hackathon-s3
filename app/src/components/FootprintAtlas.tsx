"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Globe2,
  Images,
  Landmark,
  Map as MapIcon,
  MapPin,
  PieChart,
  Plus,
  RotateCcw,
  Sparkles,
  Stamp,
  Star,
  Utensils,
  X,
} from "lucide-react";
import { JournalCardMaker } from "@/components/JournalCardMaker";
import { TravelStickerJournal } from "@/components/TravelStickerJournal";
import {
  getDefaultSpotPhoto,
  resolveJournalPhotoUrl,
  type JournalCardRecord,
} from "@/lib/journalCard";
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
  GUANGZHOU_DISTRICTS,
  GUANGZHOU_VIEWBOX,
  projectGuangzhou,
} from "@/lib/guangzhouMapData";
import {
  ALL_DEMO_SPOTS,
  DEFAULT_LIT_GUANGZHOU_IDS,
  DEFAULT_LIT_NANJING_IDS,
  DEMO_GROUP_PHOTOS,
  DEMO_SPOT_PHOTOS,
  GUANGZHOU_DEMO_META,
  GUANGZHOU_DEMO_SPOTS,
  GUANGZHOU_WATER_AND_HILL,
  NANJING_DEMO_META,
  NANJING_DEMO_SPOTS,
  NANJING_WATER_AND_HILL,
  matchCityGeo,
  type DemoCityId,
  type DemoFootprintSpot,
  type DemoSpotPhoto,
} from "@/lib/historyDemo";
import { StopAlbum } from "./StopAlbum";

export interface RealJourneyStop {
  key: string;
  name: string;
  day: number;
  note: string;
  photos: string[];
  visited?: boolean;
  category?: "sight" | "meal" | "rest" | "indoor";
}

export interface RealJourneySummary {
  id: string;
  city: string;
  date: string;
  ended: boolean;
  stops: RealJourneyStop[];
  actorMemberId?: string;
  mode?: "multiplayer" | "demo";
}

interface FootprintAtlasProps {
  journeys: RealJourneySummary[];
  initialDemoLitIds: string[];
  initialDemoPhotos: Record<string, string[]>;
}

type SpotFilter = "all" | "sight" | "restaurant" | "lit" | "unlit";
type AtlasView = "china" | DemoCityId | "real";
type Projector = (lon: number, lat: number) => { x: number; y: number };

const DISTRICT_FILLS: Record<string, string> = {
  // 南京
  玄武区: "#ebe8dc",
  秦淮区: "#f1eade",
  鼓楼区: "#e9e7dc",
  建邺区: "#e6eae2",
  雨花台区: "#ece8dd",
  栖霞区: "#e5eae2",
  浦口区: "#e3e7e0",
  江宁区: "#eae7dc",
  // 广州
  荔湾区: "#f1eade",
  越秀区: "#ebe8dc",
  海珠区: "#e7ebe2",
  天河区: "#e9e7dc",
  白云区: "#e4e9e1",
  番禺区: "#eae7dc",
};

const CITY_COVER: Record<DemoCityId, string> = {
  nanjing: "/demo-photos/nj-laomendong.webp",
  guangzhou: "/demo-photos/gz-canton.webp",
};

const CITY_DEFAULT_SPOT: Record<DemoCityId, string> = {
  nanjing: "nj-fuzimiao",
  guangzhou: "gz-cantontower",
};

function pointsToSmoothClosedPath(
  coords: Array<[number, number]>,
  project: Projector
): string {
  if (coords.length < 3) return "";
  const pts = coords.map(([lo, la]) => project(lo, la));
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

function pointsToSmoothCurve(
  coords: Array<[number, number]>,
  project: Projector
): string {
  if (coords.length < 2) return "";
  const pts = coords.map(([lo, la]) => project(lo, la));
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

function computeCityStats(
  spots: DemoFootprintSpot[],
  litSet: Set<string>,
  photosBySpot: Record<string, string[]>
) {
  const total = spots.length;
  const lit = spots.filter((s) => litSet.has(s.id)).length;
  const sightTotal = spots.filter((s) => s.category === "sight").length;
  const restTotal = spots.filter((s) => s.category === "restaurant").length;
  const sightLit = spots.filter(
    (s) => s.category === "sight" && litSet.has(s.id)
  ).length;
  const restLit = spots.filter(
    (s) => s.category === "restaurant" && litSet.has(s.id)
  ).length;
  const totalPhotos = spots.reduce(
    (sum, s) => sum + (photosBySpot[s.id]?.length ?? 0),
    0
  );
  return { total, lit, sightTotal, restTotal, sightLit, restLit, totalPhotos };
}

const DEMO_SPOT_MEMORY_NOTES: Record<string, { note: string; rating?: number }> = {
  "nj-dapaidang": {
    note: "一人点两样拼桌分着尝，美龄粥、盐水鸭和烤鸭包都没踩雷。",
    rating: 5,
  },
  "nj-jiming": {
    note: "逛完玄武湖顺路来一笼热汤包配鸭血粉丝，返程前很满足。",
    rating: 5,
  },
  "nj-liji": {
    note: "外皮焦脆、肉汁很足，老城南烟火气十足。",
    rating: 4,
  },
  "nj-xiaopanji": {
    note: "鸭血粉丝汤配锅巴出餐很快，走累了垫肚子刚合适。",
    rating: 4,
  },
  "nj-laomendong": {
    note: "5 人同行在青砖老巷和银杏树下等亮灯，平路好走不费腿。",
    rating: 5,
  },
  "nj-fuzimiao": {
    note: "傍晚沿秦淮河慢走吹风，亮灯后的游船很有氛围。",
    rating: 4,
  },
  "nj-xuanwuhu": {
    note: "睡到自然醒才出门，湖边长椅晒太阳聊了一小时。",
    rating: 5,
  },
  "gz-taotaoju": {
    note: "6 人围桌慢慢喝早茶，虾饺皇、红米肠、烧卖和蛋挞刚好每样尝一口。",
    rating: 5,
  },
  "gz-huishijia": {
    note: "珠江南岸吃热气腾腾的啫啫煲，错峰取号没怎么排队。",
    rating: 4,
  },
  "gz-bingsheng": {
    note: "叉烧和菠萝包大家一致好评，吃完步行就能去海心沙看塔。",
    rating: 5,
  },
  "gz-yongqing": {
    note: "西关骑楼遮荫又好走，沿河月亮桥很适合停下拍合照。",
    rating: 4,
  },
  "gz-shamian": {
    note: "榕树下步道平整凉快，午后慢逛聊天一点都不累。",
    rating: 5,
  },
  "gz-cantontower": {
    note: "赶上蓝调时刻亮灯，吹着江风拍下全员收官大合照。",
    rating: 5,
  },
};

export function FootprintAtlas({
  journeys,
  initialDemoLitIds,
  initialDemoPhotos,
}: FootprintAtlasProps) {
  const [section, setSection] = useState<"atlas" | "stats" | "journal">("atlas");
  const [showUnlitSpots, setShowUnlitSpots] = useState(false);
  const [userJournalCards, setUserJournalCards] = useState<JournalCardRecord[]>([]);
  const [userStickerCount, setUserStickerCount] = useState(0);
  const [digestModal, setDigestModal] = useState<"restaurant" | "sight" | "all" | null>(
    null
  );
  const [view, setView] = useState<AtlasView>("china");
  const [showDemo, setShowDemo] = useState(true);
  const [hoveredProvince, setHoveredProvince] = useState<string | null>(null);
  const [litIds, setLitIds] = useState<string[]>(initialDemoLitIds);
  const [photosBySpot, setPhotosBySpot] =
    useState<Record<string, string[]>>(initialDemoPhotos);
  const [selectedSpotId, setSelectedSpotId] = useState<string>("nj-fuzimiao");
  const [filter, setFilter] = useState<SpotFilter>("all");
  const [busySpotId, setBusySpotId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string>("");
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    src: string;
    title: string;
    caption: string;
    dateLabel: string;
    label?: string;
    cityName?: string;
  } | null>(null);
  const detailCardRef = useRef<HTMLElement | null>(null);

  const [selectedRealCity, setSelectedRealCity] = useState<string | null>(null);
  const [localJourneys, setLocalJourneys] = useState<RealJourneySummary[]>(journeys);
  const [togglingRealStop, setTogglingRealStop] = useState<string | null>(null);

  // 拉取当前浏览器在地图/手账保存过的真实打卡笔记，用于汇总弹窗直接展示“留下的话”
  useEffect(() => {
    let alive = true;
    fetch("/api/journal-cards")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { cards?: JournalCardRecord[] } | null) => {
        if (alive && Array.isArray(d?.cards)) {
          setUserJournalCards(d.cards);
          setUserStickerCount(d.cards.length);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [section, digestModal]);

  const litSet = useMemo(() => new Set(litIds), [litIds]);

  const ongoing = useMemo(() => localJourneys.filter((j) => !j.ended), [localJourneys]);
  const endedJourneys = useMemo(
    () => localJourneys.filter((j) => j.ended),
    [localJourneys]
  );
  const realCities = useMemo(
    () => [...new Set(endedJourneys.map((j) => j.city))],
    [endedJourneys]
  );
  // 只要真实行程已结束归档，无论途中是否手动逐站打卡，立刻在中国地图上点亮对应城市与省份！
  const realLitCities = useMemo(
    () => new Set(endedJourneys.map((j) => j.city)),
    [endedJourneys]
  );

  async function toggleRealJourneyStop(journey: RealJourneySummary, stopKey: string) {
    const busyId = `${journey.id}::${stopKey}`;
    setTogglingRealStop(busyId);
    try {
      const res = await fetch(`/api/trips/${journey.id}/checkin`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(journey.mode === "demo" && journey.actorMemberId
            ? { "x-member-id": journey.actorMemberId }
            : {}),
        },
        body: JSON.stringify({ kind: "toggle_stop", stopKey }),
      });
      if (!res.ok) return;
      setLocalJourneys((prev) =>
        prev.map((j) => {
          if (j.id !== journey.id) return j;
          return {
            ...j,
            stops: j.stops.map((st) =>
              st.key === stopKey ? { ...st, visited: !st.visited } : st
            ),
          };
        })
      );
    } finally {
      setTogglingRealStop(null);
    }
  }

  function openRealCity(cityName: string) {
    setSection("atlas");
    setSelectedRealCity(cityName);
    setView("real");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const njStats = useMemo(
    () => computeCityStats(NANJING_DEMO_SPOTS, litSet, photosBySpot),
    [litSet, photosBySpot]
  );
  const gzStats = useMemo(
    () => computeCityStats(GUANGZHOU_DEMO_SPOTS, litSet, photosBySpot),
    [litSet, photosBySpot]
  );

  const activeCity: DemoCityId = view === "guangzhou" ? "guangzhou" : "nanjing";
  const activeMeta =
    activeCity === "guangzhou" ? GUANGZHOU_DEMO_META : NANJING_DEMO_META;
  const activeSpots =
    activeCity === "guangzhou" ? GUANGZHOU_DEMO_SPOTS : NANJING_DEMO_SPOTS;
  const activeStats = activeCity === "guangzhou" ? gzStats : njStats;
  const activeViewBox =
    activeCity === "guangzhou" ? GUANGZHOU_VIEWBOX : NANJING_VIEWBOX;
  const activeProject: Projector =
    activeCity === "guangzhou" ? projectGuangzhou : projectNanjing;
  const activeGroupPhotos = useMemo(
    () => DEMO_GROUP_PHOTOS.filter((p) => p.cityId === activeCity),
    [activeCity]
  );

  function openDemoCity(cityId: DemoCityId, focusId?: string) {
    setSection("atlas");
    setView(cityId);
    setFilter("all");
    setShowUnlitSpots(false);
    setStatusNote("");
    const nextSpot = focusId ?? CITY_DEFAULT_SPOT[cityId];
    setSelectedSpotId(nextSpot);
    if (focusId) {
      window.setTimeout(() => {
        detailCardRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 240);
    }
  }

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
      demoCityId: DemoCityId | null;
      active: boolean;
      subtitle: string;
      litCount: number;
    }> = [];

    for (const cityName of realLitCities) {
      const geo = matchCityGeo(cityName);
      if (!geo) continue;
      litProvinceCodes.add(geo.provinceAdcode);
      const cityJourneys = endedJourneys.filter((j) => j.city === cityName);
      const checkedCount = cityJourneys.reduce(
        (sum, j) => sum + j.stops.filter((s) => s.visited).length,
        0
      );
      const pos = projectChina(geo.lon, geo.lat);
      cityPins.push({
        key: `real-${cityName}`,
        name: geo.name,
        provinceAdcode: geo.provinceAdcode,
        provinceName: geo.provinceName,
        x: pos.x,
        y: pos.y,
        demoCityId: null,
        active: true,
        subtitle:
          checkedCount > 0
            ? `已点亮 ${checkedCount} 处`
            : `已去 ${cityJourneys.length} 次`,
        litCount: checkedCount > 0 ? checkedCount : cityJourneys.length,
      });
    }

    if (showDemo) {
      if (njStats.lit > 0) {
        demoProvinceCodes.add(NANJING_DEMO_META.provinceAdcode);
      }
      const njPos = projectChina(NANJING_DEMO_META.lon, NANJING_DEMO_META.lat);
      cityPins.push({
        key: "demo-nanjing",
        name: "南京",
        provinceAdcode: NANJING_DEMO_META.provinceAdcode,
        provinceName: NANJING_DEMO_META.provinceName,
        x: njPos.x,
        y: njPos.y,
        demoCityId: "nanjing",
        active: njStats.lit > 0,
        subtitle: njStats.lit > 0 ? `已去 ${njStats.lit} 处` : "示例",
        litCount: njStats.lit,
      });

      if (gzStats.lit > 0) {
        demoProvinceCodes.add(GUANGZHOU_DEMO_META.provinceAdcode);
      }
      const gzPos = projectChina(
        GUANGZHOU_DEMO_META.lon,
        GUANGZHOU_DEMO_META.lat
      );
      cityPins.push({
        key: "demo-guangzhou",
        name: "广州",
        provinceAdcode: GUANGZHOU_DEMO_META.provinceAdcode,
        provinceName: GUANGZHOU_DEMO_META.provinceName,
        x: gzPos.x,
        y: gzPos.y,
        demoCityId: "guangzhou",
        active: gzStats.lit > 0,
        subtitle: gzStats.lit > 0 ? `已去 ${gzStats.lit} 处` : "示例",
        litCount: gzStats.lit,
      });
    }

    return { litProvinceCodes, demoProvinceCodes, cityPins };
  }, [endedJourneys, gzStats.lit, gzStats.total, njStats.lit, njStats.total, realLitCities, showDemo]);

  const { totalLitCityCount, demoCountNote } = useMemo(() => {
    const names = new Set<string>();
    const demoAdded: string[] = [];
    for (const c of realLitCities) names.add(c.replace(/市$/, "").trim());
    if (showDemo && njStats.lit > 0) {
      if (!names.has("南京")) demoAdded.push("南京");
      names.add("南京");
    }
    if (showDemo && gzStats.lit > 0) {
      if (!names.has("广州")) demoAdded.push("广州");
      names.add("广州");
    }
    const note =
      demoAdded.length > 0 ? `（含${demoAdded.join("、")}示例）` : "";
    return { totalLitCityCount: names.size, demoCountNote: note };
  }, [gzStats.lit, njStats.lit, realLitCities, showDemo]);

  const filteredSpots = useMemo(() => {
    return activeSpots.filter((s) => {
      if (!showUnlitSpots && !litSet.has(s.id)) return false;
      if (filter === "sight") return s.category === "sight";
      if (filter === "restaurant") return s.category === "restaurant";
      return true;
    });
  }, [activeSpots, filter, litSet, showUnlitSpots]);

  const selectedSpot = useMemo(
    () => activeSpots.find((s) => s.id === selectedSpotId) ?? activeSpots[0],
    [activeSpots, selectedSpotId]
  );

  const featuredGroupPhotos = useMemo(
    () => DEMO_GROUP_PHOTOS.filter((p) => p.featured),
    []
  );

  const selectedSpotPhotos = useMemo<DemoSpotPhoto[]>(
    () => DEMO_SPOT_PHOTOS[selectedSpot.id] ?? [],
    [selectedSpot.id]
  );

  // 当前城市地图上串联“已点亮”地点的足迹虚线
  const litRoutePath = useMemo(() => {
    const litCoords = activeSpots
      .filter((s) => litSet.has(s.id))
      .map((s) => [s.lon, s.lat] as [number, number]);
    return litCoords.length >= 2
      ? pointsToSmoothCurve(litCoords, activeProject)
      : "";
  }, [activeProject, activeSpots, litSet]);

  const njGeoLayers = useMemo(
    () => ({
      xuanwuLake: pointsToSmoothClosedPath(
        NANJING_WATER_AND_HILL.xuanwuLake,
        projectNanjing
      ),
      zijinHill: pointsToSmoothClosedPath(
        NANJING_WATER_AND_HILL.zijinHill,
        projectNanjing
      ),
      yangtzeRiver: pointsToSmoothCurve(
        NANJING_WATER_AND_HILL.yangtzeRiver,
        projectNanjing
      ),
      qinhuaiRiver: pointsToSmoothCurve(
        NANJING_WATER_AND_HILL.qinhuaiRiver,
        projectNanjing
      ),
      xuanwuLabel: projectNanjing(118.798, 32.08),
      zijinLabel: projectNanjing(118.84, 32.069),
      yangtzeLabel: projectNanjing(118.731, 32.067),
      qinhuaiLabel: projectNanjing(118.822, 32.006),
    }),
    []
  );

  const gzGeoLayers = useMemo(
    () => ({
      pearlMain: pointsToSmoothCurve(
        GUANGZHOU_WATER_AND_HILL.pearlRiverMain,
        projectGuangzhou
      ),
      pearlWest: pointsToSmoothCurve(
        GUANGZHOU_WATER_AND_HILL.pearlRiverWestBranch,
        projectGuangzhou
      ),
      yuexiuPark: pointsToSmoothClosedPath(
        GUANGZHOU_WATER_AND_HILL.yuexiuPark,
        projectGuangzhou
      ),
      ershaIsland: pointsToSmoothClosedPath(
        GUANGZHOU_WATER_AND_HILL.ershaIsland,
        projectGuangzhou
      ),
      pearlLabel: projectGuangzhou(113.283, 23.111),
      yuexiuLabel: projectGuangzhou(113.266, 23.141),
      ershaLabel: projectGuangzhou(113.308, 23.111),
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
      const target = ALL_DEMO_SPOTS.find((s) => s.id === spotId);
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

  async function resetDemoLit(city: DemoCityId) {
    setBusySpotId("reset");
    setStatusNote("");
    const cityLabel = city === "guangzhou" ? "广州" : "南京";
    const defaults =
      city === "guangzhou" ? DEFAULT_LIT_GUANGZHOU_IDS : DEFAULT_LIT_NANJING_IDS;
    const prefix = city === "guangzhou" ? "gz-" : "nj-";
    try {
      const res = await fetch("/api/history-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset", city }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { litSpotIds: string[] };
      setLitIds(data.litSpotIds);
      setStatusNote(
        `已恢复${cityLabel}示例默认的 ${defaults.length} 处点亮地点（已传照片不受影响）。`
      );
    } catch {
      setLitIds((prev) => [
        ...prev.filter((id) => !id.startsWith(prefix)),
        ...defaults,
      ]);
      setStatusNote("未能同步到服务端，已暂在当前页面恢复默认。");
    } finally {
      setBusySpotId(null);
    }
  }

  function focusSpot(spotId: string, scrollToCard = false) {
    setSelectedSpotId(spotId);
    if (scrollToCard) {
      detailCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }

  const demoCityCards: Array<{
    id: DemoCityId;
    name: string;
    province: string;
    dateLabel: string;
    stats: typeof njStats;
    cover: string;
    cardGradient: string;
    ringStart: string;
    ringEnd: string;
    badgeClass: string;
  }> = [
    {
      id: "nanjing",
      name: "南京",
      province: "江苏",
      dateLabel: "2026-11 · 2天",
      stats: njStats,
      cover: CITY_COVER.nanjing,
      cardGradient:
        "border-[#C6DFD2] bg-gradient-to-br from-[#E5F4EC] via-[#F4FAF7] to-[#FFFDF9] hover:border-[#286A59]/55",
      ringStart: "#246E5C",
      ringEnd: "#57AE97",
      badgeClass: "border-[#BBD7C9] bg-[#E5F3EC] text-[#1E594A]",
    },
    {
      id: "guangzhou",
      name: "广州",
      province: "广东",
      dateLabel: "2026-10 · 2天",
      stats: gzStats,
      cover: CITY_COVER.guangzhou,
      cardGradient:
        "border-[#EDD0BE] bg-gradient-to-br from-[#FDECE2] via-[#FEF6F0] to-[#FFFDF9] hover:border-[#D96B4D]/60",
      ringStart: "#CE5C3E",
      ringEnd: "#F09B7A",
      badgeClass: "border-[#E9C4B1] bg-[#FBECE5] text-[#B54D32]",
    },
  ];

  // 足迹数据统计与图表（全部基于当前真实打卡与归档动态计算，零虚构数据）
  const analytics = useMemo(() => {
    const provCodes = new Set<string>([
      ...chinaOverlay.litProvinceCodes,
      ...chinaOverlay.demoProvinceCodes,
    ]);
    const realStops = endedJourneys.reduce((s, j) => s + j.stops.length, 0);
    const realPhotos = endedJourneys.reduce(
      (s, j) => s + j.stops.reduce((ps, st) => ps + st.photos.length, 0),
      0
    );

    const demoSightLit = showDemo ? njStats.sightLit + gzStats.sightLit : 0;
    const demoSightTotal = showDemo ? njStats.sightTotal + gzStats.sightTotal : 0;
    const demoRestLit = showDemo ? njStats.restLit + gzStats.restLit : 0;
    const demoRestTotal = showDemo ? njStats.restTotal + gzStats.restTotal : 0;
    const demoUserPhotos = showDemo
      ? njStats.totalPhotos + gzStats.totalPhotos
      : 0;
    const samplePhotos = showDemo
      ? ALL_DEMO_SPOTS.reduce(
          (sum, sp) =>
            sum + (litSet.has(sp.id) ? (DEMO_SPOT_PHOTOS[sp.id]?.length ?? 1) : 0),
          0
        )
      : 0;

    const litSpots = demoSightLit + demoRestLit + realStops;
    const totalSpots = demoSightTotal + demoRestTotal + realStops;
    const pct = totalSpots > 0 ? Math.round((litSpots / totalSpots) * 100) : 0;
    const unlitSpots = Math.max(0, totalSpots - litSpots);
    const userPhotos = demoUserPhotos + realPhotos;
    const totalPhotos = userPhotos + samplePhotos;

    const cityBars: Array<{
      key: string;
      city: string;
      sub: string;
      lit: number;
      total: number;
      pct: number;
      barClass: string;
      demoId: DemoCityId | null;
    }> = [];
    if (showDemo) {
      cityBars.push({
        key: "nj",
        city: "南京",
        sub: "江苏 · 示例",
        lit: njStats.lit,
        total: njStats.total,
        pct: Math.round((njStats.lit / Math.max(1, njStats.total)) * 100),
        barClass: "from-[#236B5A] via-[#3A8F7A] to-[#6BC0A9]",
        demoId: "nanjing",
      });
      cityBars.push({
        key: "gz",
        city: "广州",
        sub: "广东 · 示例",
        lit: gzStats.lit,
        total: gzStats.total,
        pct: Math.round((gzStats.lit / Math.max(1, gzStats.total)) * 100),
        barClass: "from-[#C85639] via-[#E07A5F] to-[#F3AE8E]",
        demoId: "guangzhou",
      });
    }
    for (const cityName of realCities) {
      const cnt = endedJourneys
        .filter((j) => j.city === cityName)
        .reduce((s, j) => s + j.stops.length, 0);
      if (cnt > 0) {
        cityBars.push({
          key: `real-${cityName}`,
          city: cityName,
          sub: "真实归档",
          lit: cnt,
          total: cnt,
          pct: 100,
          barClass: "from-[#396A94] via-[#5B8EB9] to-[#8DB9DC]",
          demoId: null,
        });
      }
    }

    const monthMap = new Map<
      string,
      { month: string; label: string; sight: number; food: number; real: number; tag: string }
    >();
    const addMonth = (
      ym: string,
      patch: { sight?: number; food?: number; real?: number; tag?: string }
    ) => {
      const prev = monthMap.get(ym) ?? {
        month: ym,
        label: ym.length === 7 ? `${ym.slice(5)}月` : ym,
        sight: 0,
        food: 0,
        real: 0,
        tag: "",
      };
      const tags = new Set(
        [prev.tag, patch.tag ?? ""].filter(Boolean).flatMap((t) => t.split("·"))
      );
      monthMap.set(ym, {
        ...prev,
        sight: prev.sight + (patch.sight ?? 0),
        food: prev.food + (patch.food ?? 0),
        real: prev.real + (patch.real ?? 0),
        tag: Array.from(tags).join("·"),
      });
    };
    if (showDemo) {
      addMonth("2026-10", {
        sight: gzStats.sightLit,
        food: gzStats.restLit,
        tag: "广州",
      });
      addMonth("2026-11", {
        sight: njStats.sightLit,
        food: njStats.restLit,
        tag: "南京",
      });
    }
    for (const j of endedJourneys) {
      const ym = /^\d{4}-\d{2}/.test(j.date) ? j.date.slice(0, 7) : "近期";
      addMonth(ym, { real: j.stops.length, tag: j.city });
    }
    const monthlyBars = Array.from(monthMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );
    const maxMonthly = Math.max(
      1,
      ...monthlyBars.map((b) => b.sight + b.food + b.real)
    );

    const distMap = new Map<string, { district: string; lit: number; total: number }>();
    for (const sp of activeSpots) {
      const prev = distMap.get(sp.district) ?? {
        district: sp.district,
        lit: 0,
        total: 0,
      };
      distMap.set(sp.district, {
        district: sp.district,
        lit: prev.lit + (litSet.has(sp.id) ? 1 : 0),
        total: prev.total + 1,
      });
    }
    const activeDistricts = Array.from(distMap.values()).sort(
      (a, b) => b.total - a.total || b.lit - a.lit
    );

    return {
      provinceCount: provCodes.size,
      demoSightLit,
      demoSightTotal,
      demoRestLit,
      demoRestTotal,
      realStops,
      litSpots,
      totalSpots,
      unlitSpots,
      pct,
      userPhotos,
      samplePhotos,
      totalPhotos,
      cityBars,
      monthlyBars,
      maxMonthly,
      activeDistricts,
    };
  }, [
    activeSpots,
    chinaOverlay.demoProvinceCodes,
    chinaOverlay.litProvinceCodes,
    endedJourneys,
    gzStats,
    litSet,
    njStats,
    realCities,
    showDemo,
  ]);

  // 汇总所有“已打卡餐厅 / 已走过景点 + 留下的话”（合并真实行程已点亮站点、真实自写手账与示例点亮地点）
  const visitedDigest = useMemo(() => {
    interface DigestItem {
      id: string;
      kind: "restaurant" | "sight";
      city: string;
      name: string;
      sub: string;
      note: string;
      foxNote?: string;
      rating: number | null;
      photos: DemoSpotPhoto[];
      isUser: boolean;
      demoCityId?: DemoCityId;
      spotId?: string;
      realCityName?: string;
    }

    const items: DigestItem[] = [];
    const userNoteBySpot = new Map<string, JournalCardRecord>();
    const seenRealKeys = new Set<string>();

    for (const c of userJournalCards) {
      const matchedSpot = ALL_DEMO_SPOTS.find((sp) =>
        c.scopeKey.endsWith(`:${sp.id}`)
      );
      if (matchedSpot && !userNoteBySpot.has(matchedSpot.id)) {
        userNoteBySpot.set(matchedSpot.id, c);
        continue;
      }
      const cleanCity = c.city.replace(/市$/, "").trim();
      seenRealKeys.add(`${cleanCity}:${c.placeName.trim()}`);
      items.push({
        id: `usr-${c.id}`,
        kind: c.category === "meal" ? "restaurant" : "sight",
        city: cleanCity,
        name: c.placeName,
        sub: `${c.dateLabel}${c.stamp ? ` · ${c.stamp}` : ""}`,
        note: c.note || "已贴进我的随行手账。",
        foxNote: c.foxNote,
        rating: c.rating,
        photos: [
          {
            id: `usr-ph-${c.id}`,
            src: resolveJournalPhotoUrl(c.photo),
            label: "自记照片",
            title: c.placeName,
            caption: c.note || "已贴进我的随行手账。",
            dateLabel: c.dateLabel,
            cityName: cleanCity,
          },
        ],
        isUser: true,
      });
    }

    // 合并真实已结束行程中已点亮的景点与餐厅（如西安、杭州等全国任意城市）
    for (const j of endedJourneys) {
      const cleanCity = j.city.replace(/市$/, "").trim();
      for (const st of j.stops) {
        if (!st.visited) continue;
        const dedupeKey = `${cleanCity}:${st.name.trim()}`;
        if (seenRealKeys.has(dedupeKey)) continue;
        seenRealKeys.add(dedupeKey);
        const isMeal =
          st.category === "meal" ||
          /肉夹馍|面|餐|馆|菜|火锅|烧烤|茶楼|小吃|早茶|泡馍|凉皮|美食/.test(
            st.name
          );
        const realPhotos: DemoSpotPhoto[] = st.photos.slice(0, 2).map((fname, idx) => ({
          id: `real-ph-${j.id}-${st.key}-${idx}`,
          src: `/api/trips/${encodeURIComponent(j.id)}/photos?stop=${encodeURIComponent(st.key)}&name=${encodeURIComponent(fname)}`,
          label: "我的实拍",
          title: st.name,
          caption: st.note || `${cleanCity}第 ${st.day} 天打卡留念`,
          dateLabel: j.date,
          cityName: cleanCity,
        }));
        if (realPhotos.length === 0) {
          realPhotos.push({
            id: `real-fb-${j.id}-${st.key}`,
            src: getDefaultSpotPhoto(cleanCity, st.name, isMeal ? "meal" : "sight"),
            label: isMeal ? "行程餐厅" : "行程景点",
            title: st.name,
            caption: st.note || `${cleanCity}真实行程已点亮`,
            dateLabel: j.date,
            cityName: cleanCity,
          });
        }
        items.push({
          id: `real-${j.id}-${st.key}`,
          kind: isMeal ? "restaurant" : "sight",
          city: cleanCity,
          name: st.name,
          sub: `${j.date} · 第 ${st.day} 天`,
          note: st.note || `在${cleanCity}真实行程中完成到站点亮。`,
          rating: null,
          photos: realPhotos,
          isUser: true,
          realCityName: j.city,
        });
      }
    }

    if (showDemo) {
      const addDemoCity = (cityId: DemoCityId, cityName: string, spots: DemoFootprintSpot[]) => {
        for (const sp of spots) {
          if (!litSet.has(sp.id)) continue;
          const userCard = userNoteBySpot.get(sp.id);
          const preset = DEMO_SPOT_MEMORY_NOTES[sp.id];
          const basePhotos: DemoSpotPhoto[] =
            DEMO_SPOT_PHOTOS[sp.id] && DEMO_SPOT_PHOTOS[sp.id].length > 0
              ? DEMO_SPOT_PHOTOS[sp.id]
              : [
                  {
                    id: `fallback-${sp.id}`,
                    src: getDefaultSpotPhoto(
                      cityName,
                      sp.shortLabel,
                      sp.category === "restaurant" ? "meal" : "sight"
                    ),
                    label: sp.category === "restaurant" ? "美食实拍" : "风景实拍",
                    title: sp.name,
                    caption: preset?.note || sp.summary,
                    dateLabel: cityId === "nanjing" ? "2026-11-15" : "2026-10-19",
                    cityName,
                  },
                ];
          const mergedPhotos: DemoSpotPhoto[] = [];
          if (userCard) {
            const uSrc = resolveJournalPhotoUrl(userCard.photo);
            mergedPhotos.push({
              id: `usr-spot-${userCard.id}`,
              src: uSrc,
              label: "自记照片",
              title: userCard.placeName || sp.name,
              caption: userCard.note || preset?.note || sp.summary,
              dateLabel: userCard.dateLabel,
              cityName,
            });
          }
          const uploadedNames = photosBySpot[sp.id] ?? [];
          for (const fname of uploadedNames.slice(0, 2)) {
            const upSrc = `/api/history-demo/photos?name=${encodeURIComponent(fname)}`;
            if (!mergedPhotos.some((p) => p.src === upSrc)) {
              mergedPhotos.push({
                id: `up-${sp.id}-${fname}`,
                src: upSrc,
                label: "我的实拍",
                title: sp.name,
                caption: userCard?.note || preset?.note || sp.summary,
                dateLabel: cityId === "nanjing" ? "2026-11-15" : "2026-10-19",
                cityName,
              });
            }
          }
          for (const bp of basePhotos) {
            if (!mergedPhotos.some((p) => p.src === bp.src)) {
              mergedPhotos.push(bp);
            }
          }
          items.push({
            id: `demo-${sp.id}`,
            kind: sp.category,
            city: cityName,
            name: sp.name,
            sub: `${sp.district} · ${sp.timeHint}`,
            note: userCard?.note || preset?.note || sp.summary,
            foxNote: userCard?.foxNote,
            rating: userCard?.rating ?? preset?.rating ?? null,
            photos: mergedPhotos.slice(0, 2),
            isUser: Boolean(userCard) || uploadedNames.length > 0,
            demoCityId: cityId,
            spotId: sp.id,
          });
        }
      };
      addDemoCity("nanjing", "南京", NANJING_DEMO_SPOTS);
      addDemoCity("guangzhou", "广州", GUANGZHOU_DEMO_SPOTS);
    }

    const restaurants = items.filter((i) => i.kind === "restaurant");
    const sights = items.filter((i) => i.kind === "sight");

    const buildPreview = (list: DigestItem[], emptyText: string) => {
      if (list.length === 0) return emptyText;
      const names = list
        .slice(0, 2)
        .map((x) => x.name.replace(/（.*?）/g, "").replace(/历史文化街区|公园/g, "").trim());
      return list.length > 2 ? `${names.join("、")}等` : names.join("、");
    };

    return {
      all: items,
      restaurants,
      sights,
      restaurantPreview: buildPreview(restaurants, "点亮餐厅后会汇总在这里"),
      sightPreview: buildPreview(sights, "点亮景点后会汇总在这里"),
    };
  }, [endedJourneys, litSet, photosBySpot, showDemo, userJournalCards]);

  const donutR = 44;
  const donutC = 2 * Math.PI * donutR;
  // 环形图只展示“已经去过的地点”，100% 实心彩色更有成就感（不出现灰色“待去打卡”）
  const denom = Math.max(1, analytics.litSpots);
  const sightArc = (analytics.demoSightLit / denom) * donutC;
  const foodArc = (analytics.demoRestLit / denom) * donutC;
  const realArc = (analytics.realStops / denom) * donutC;
  const maxCityLit = Math.max(1, ...analytics.cityBars.map((b) => b.lit));
  const visitedDistricts = analytics.activeDistricts.filter((d) => d.lit > 0);
  const maxDistrictLit = Math.max(1, ...visitedDistricts.map((d) => d.lit));
  const unlitInActiveCity = Math.max(0, activeStats.total - activeStats.lit);

  return (
    <main className="bg-watercolor-paper min-h-screen px-4 pt-6 pb-32 sm:px-5 sm:pt-10">
      <div className="mx-auto max-w-3xl space-y-5">
        {/* 顶部精简水彩横幅 */}
        <header className="relative overflow-hidden rounded-[28px] border border-[#DCE4DC] bg-gradient-to-br from-[#E4F3EC] via-[#FFFDF8] to-[#FDECE1] px-6 py-5 text-[#1D352D] shadow-[0_12px_34px_rgba(36,77,67,0.08)] sm:px-7 sm:py-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-14 -right-12 h-48 w-48 rounded-full bg-[#B9DEC9]/45 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 left-1/4 h-40 w-40 rounded-full bg-[#F8CEB4]/45 blur-3xl"
          />
          <img
            src="/mascot/v7-travel/boat_full.png"
            alt=""
            className="pointer-events-none absolute top-3 right-3 h-16 w-18 object-contain drop-shadow-[0_8px_16px_rgba(36,77,67,0.14)] select-none sm:top-auto sm:right-5 sm:bottom-1.5 sm:h-26 sm:w-28"
          />
          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C6DFD1] bg-white/85 px-3 py-0.5 text-[11px] font-semibold tracking-[0.08em] text-[#245F50] shadow-2xs backdrop-blur-xs">
              <Globe2 className="h-3 w-3" />
              已点亮 {totalLitCityCount} 座城市{demoCountNote}
            </span>
          </div>
          <h1 className="font-editorial relative z-10 mt-2 text-2xl font-bold tracking-tight text-[#1B332B] sm:text-[30px]">
            {section === "journal"
              ? "我的旅行手账"
              : section === "stats"
                ? "我的足迹分析"
                : "我的旅行足迹"}
          </h1>

          {/* 三栏独立子视图切换：足迹地图 | 足迹分析 | 我的手账 */}
          <div className="relative z-10 mt-3.5 inline-flex max-w-full rounded-full border border-[#D8E1DA] bg-white/90 p-1 shadow-2xs backdrop-blur-xs">
            <button
              type="button"
              onClick={() => setSection("atlas")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition sm:gap-1.5 sm:px-4 ${
                section === "atlas"
                  ? "bg-[#244D43] text-white shadow-xs"
                  : "text-[#4D5C55] hover:text-[#1D352D]"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0" />
              足迹地图
            </button>
            <button
              type="button"
              onClick={() => setSection("stats")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition sm:gap-1.5 sm:px-4 ${
                section === "stats"
                  ? "bg-[#244D43] text-white shadow-xs"
                  : "text-[#4D5C55] hover:text-[#1D352D]"
              }`}
            >
              <PieChart className="h-3.5 w-3.5 shrink-0" />
              足迹分析
            </button>
            <button
              type="button"
              onClick={() => setSection("journal")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition sm:gap-1.5 sm:px-4 ${
                section === "journal"
                  ? "bg-[#244D43] text-white shadow-xs"
                  : "text-[#4D5C55] hover:text-[#1D352D]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              我的手账
              {userStickerCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                    section === "journal"
                      ? "bg-white/20 text-white"
                      : "bg-[#E8F3EE] text-[#1E5648]"
                  }`}
                >
                  +{userStickerCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* === 分区 B：活页贴纸风「我的手账」 === */}
        {section === "journal" ? (
          <TravelStickerJournal
            showDemo={showDemo}
            onUserCountChange={setUserStickerCount}
            onOpenCitySpot={(cityId, spotId) => openDemoCity(cityId, spotId)}
          />
        ) : section === "stats" ? (
          /* === 分区 C：独立「足迹分析」子页（已去足迹构成 + 各城与月度分布） === */
          <section aria-label="足迹统计图表" className="space-y-4">
            {analytics.litSpots > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                {/* 左卡：SVG 全彩实心环形图 */}
                <div className="flex flex-col justify-between gap-4 rounded-[26px] border border-[#DCE3DA] bg-gradient-to-br from-[#F2F9F5] via-[#FFFDF9] to-[#FBF5EC] p-5 shadow-[0_6px_22px_rgba(36,77,67,0.05)] sm:col-span-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-editorial flex items-center gap-1.5 text-[15px] font-bold text-[#1B332B]">
                        <PieChart className="h-4 w-4 text-[#2B7A69]" />
                        已去足迹构成
                      </h2>
                      <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-medium text-[#245F50]">
                        成就统计
                      </span>
                    </div>

                    <div className="mt-4 flex items-center gap-4">
                      <div className="relative h-28 w-28 shrink-0">
                        <svg
                          viewBox="0 0 112 112"
                          className="h-full w-full -rotate-90"
                          role="img"
                          aria-label={`累计到访 ${analytics.litSpots} 处，景点 ${analytics.demoSightLit} 处，美食 ${analytics.demoRestLit} 处`}
                        >
                          <defs>
                            <linearGradient
                              id="fp-grad-sight"
                              x1="0%"
                              y1="0%"
                              x2="100%"
                              y2="100%"
                            >
                              <stop offset="0%" stopColor="#1F6A58" />
                              <stop offset="100%" stopColor="#5AB59E" />
                            </linearGradient>
                            <linearGradient
                              id="fp-grad-food"
                              x1="0%"
                              y1="0%"
                              x2="100%"
                              y2="100%"
                            >
                              <stop offset="0%" stopColor="#C95639" />
                              <stop offset="100%" stopColor="#F2A081" />
                            </linearGradient>
                            <linearGradient
                              id="fp-grad-real"
                              x1="0%"
                              y1="0%"
                              x2="100%"
                              y2="100%"
                            >
                              <stop offset="0%" stopColor="#356791" />
                              <stop offset="100%" stopColor="#82B4DB" />
                            </linearGradient>
                          </defs>
                          <circle
                            cx="56"
                            cy="56"
                            r={donutR}
                            fill="none"
                            stroke="#ECE6DA"
                            strokeWidth="12"
                          />
                          {sightArc > 0.2 && (
                            <circle
                              cx="56"
                              cy="56"
                              r={donutR}
                              fill="none"
                              stroke="url(#fp-grad-sight)"
                              strokeWidth="12"
                              strokeDasharray={`${sightArc} ${donutC - sightArc}`}
                              strokeDashoffset={0}
                              className="transition-all duration-500"
                            />
                          )}
                          {foodArc > 0.2 && (
                            <circle
                              cx="56"
                              cy="56"
                              r={donutR}
                              fill="none"
                              stroke="url(#fp-grad-food)"
                              strokeWidth="12"
                              strokeDasharray={`${foodArc} ${donutC - foodArc}`}
                              strokeDashoffset={-sightArc}
                              className="transition-all duration-500"
                            />
                          )}
                          {realArc > 0.2 && (
                            <circle
                              cx="56"
                              cy="56"
                              r={donutR}
                              fill="none"
                              stroke="url(#fp-grad-real)"
                              strokeWidth="12"
                              strokeDasharray={`${realArc} ${donutC - realArc}`}
                              strokeDashoffset={-(sightArc + foodArc)}
                              className="transition-all duration-500"
                            />
                          )}
                        </svg>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="font-editorial text-xl font-bold text-[#1B332B]">
                            {analytics.litSpots}
                            <span className="ml-0.5 font-sans text-[10px] font-medium text-[#5E6D66]">
                              处
                            </span>
                          </span>
                          <span className="text-[9.5px] text-[#6A7771]">
                            累计足迹
                          </span>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-2.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[#30443C]">
                            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#1F6A58] to-[#5AB59E]" />
                            景点漫步
                          </span>
                          <span className="font-semibold text-[#1E5648]">
                            {analytics.demoSightLit} 处
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[#30443C]">
                            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#C95639] to-[#F2A081]" />
                            地道美食
                          </span>
                          <span className="font-semibold text-[#B44D30]">
                            {analytics.demoRestLit} 处
                          </span>
                        </div>
                        {analytics.realStops > 0 && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[#30443C]">
                              <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#356791] to-[#82B4DB]" />
                              真实归档
                            </span>
                            <span className="font-semibold text-[#2E6291]">
                              {analytics.realStops} 处
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-2xl border border-[#DFE7E0] bg-white/85 p-3">
                    <p className="text-[11px] leading-relaxed text-[#46574F]">
                      已记录{" "}
                      <strong className="font-semibold text-[#1E5648]">
                        {visitedDigest.sights.length} 处景点
                      </strong>{" "}
                      与{" "}
                      <strong className="font-semibold text-[#B44D30]">
                        {visitedDigest.restaurants.length} 家餐厅
                      </strong>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDigestModal("restaurant")}
                        className="cursor-pointer rounded-full border border-[#ECCDBE] bg-[#FDF2EB] px-2.5 py-1 text-[10.5px] font-semibold text-[#A8482B] transition hover:bg-[#FAE4D7]"
                      >
                        看吃过的餐厅 →
                      </button>
                      <button
                        type="button"
                        onClick={() => setDigestModal("all")}
                        className="cursor-pointer rounded-full border border-[#D4DFD8] bg-[#F2F7F4] px-2.5 py-1 text-[10.5px] font-medium text-[#1E5446] transition hover:bg-[#E4EFE9]"
                      >
                        全部清单与留言
                      </button>
                    </div>
                  </div>
                </div>

                {/* 右卡：各城足迹排行渐变条 + 月度堆叠柱状图 */}
                <div className="flex flex-col justify-between gap-4 rounded-[26px] border border-[#E7DCD0] bg-gradient-to-br from-[#FDF6EE] via-[#FFFDF9] to-[#F1F6FA] p-5 shadow-[0_6px_22px_rgba(36,77,67,0.05)] sm:col-span-7">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-editorial flex items-center gap-1.5 text-[15px] font-bold text-[#1B332B]">
                        <BarChart3 className="h-4 w-4 text-[#C85A3D]" />
                        各城足迹与月度分布
                      </h2>
                      <span className="text-[10px] text-[#7A847E]">
                        点城市查看详情
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {analytics.cityBars
                        .filter((b) => b.lit > 0)
                        .map((bar) => {
                          const relPct = Math.round(
                            (bar.lit / maxCityLit) * 100
                          );
                          return (
                            <button
                              key={bar.key}
                              type="button"
                              onClick={() => {
                                if (bar.demoId) openDemoCity(bar.demoId);
                                else openRealCity(bar.city);
                              }}
                              className="group block w-full cursor-pointer text-left"
                            >
                              <div className="mb-1 flex items-baseline justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-[#21362E] group-hover:text-[#1D5C4C]">
                                  {bar.city}
                                  <span className="ml-1.5 text-[10px] font-normal text-[#79847E]">
                                    {bar.sub}
                                  </span>
                                </span>
                                <span className="font-mono text-[10.5px] font-semibold text-[#245A4B]">
                                  已去 {bar.lit} 处 →
                                </span>
                              </div>
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EDE2]">
                                <div
                                  className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${bar.barClass}`}
                                  style={{
                                    width: `${Math.max(14, relPct)}%`,
                                  }}
                                />
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {analytics.monthlyBars.length > 0 && (
                    <div className="border-t border-dashed border-[#E5DDD0] pt-3">
                      <div className="mb-2 flex items-center justify-between text-[10.5px] text-[#6C7771]">
                        <span className="font-medium text-[#47554E]">
                          按月打卡分布
                        </span>
                        <span className="inline-flex items-center gap-2.5">
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2 w-2 rounded-xs bg-[#2B7A69]" />
                            景点
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2 w-2 rounded-xs bg-[#DF7657]" />
                            美食
                          </span>
                          {analytics.realStops > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-xs bg-[#4D81AD]" />
                              归档
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex items-end justify-around gap-3 pt-1">
                        {analytics.monthlyBars.map((m) => {
                          const sum = m.sight + m.food + m.real;
                          const totalH = Math.max(
                            sum > 0 ? 14 : 4,
                            Math.round((sum / analytics.maxMonthly) * 52)
                          );
                          const sightH =
                            sum > 0 ? Math.round((m.sight / sum) * totalH) : 0;
                          const foodH =
                            sum > 0 ? Math.round((m.food / sum) * totalH) : 0;
                          const realH = Math.max(0, totalH - sightH - foodH);
                          return (
                            <div
                              key={m.month}
                              className="flex flex-1 flex-col items-center gap-1"
                            >
                              <span className="font-mono text-[10px] font-semibold text-[#3C4B44]">
                                {sum} 处
                              </span>
                              <div className="flex h-[54px] w-full max-w-[54px] flex-col justify-end rounded-xl bg-[#F2ECE0]/85 p-1">
                                <div className="flex w-full flex-col overflow-hidden rounded-lg transition-all duration-500">
                                  {realH > 0 && (
                                    <div
                                      className="w-full bg-gradient-to-b from-[#6FA6D3] to-[#3B6D97]"
                                      style={{ height: `${realH}px` }}
                                    />
                                  )}
                                  {foodH > 0 && (
                                    <div
                                      className="w-full bg-gradient-to-b from-[#F19F80] to-[#CF5E3F]"
                                      style={{ height: `${foodH}px` }}
                                    />
                                  )}
                                  {sightH > 0 && (
                                    <div
                                      className="w-full bg-gradient-to-b from-[#55B099] to-[#226A59]"
                                      style={{ height: `${sightH}px` }}
                                    />
                                  )}
                                </div>
                              </div>
                              <span className="text-[10.5px] font-medium text-[#35453E]">
                                {m.label}
                              </span>
                              {m.tag && (
                                <span className="-mt-0.5 truncate text-[9.5px] text-[#7D8782]">
                                  {m.tag}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-[26px] border border-dashed border-[#D3CCB9] bg-[#FFFDF8] p-8 text-center">
                <p className="text-sm font-semibold text-[#233C34]">
                  还没有可统计的足迹数据
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDemo(true)}
                    className="cursor-pointer rounded-full bg-[#244D43] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3C34]"
                  >
                    开启南京/广州示例预览
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection("atlas")}
                    className="cursor-pointer rounded-full border border-[#D4DDD7] bg-white px-4 py-1.5 text-xs font-medium text-[#244D43] hover:bg-[#F1F6F3]"
                  >
                    返回足迹地图
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          <>
        {/* 2 张清爽概览卡：点亮城市 & 留念手账（详细景点/餐厅清单收纳至地图右上角「打卡清单」按钮） */}
        <section
          aria-label="足迹数据概览"
          className="grid grid-cols-2 gap-3"
        >
          {/* 卡 1：点亮城市 */}
          <button
            type="button"
            onClick={() => {
              setView("china");
              document
                .getElementById("china-footprint-card")
                ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }}
            className="group relative cursor-pointer overflow-hidden rounded-[22px] border border-[#C5DFD1] bg-gradient-to-br from-[#DFF2E8] via-[#EFF8F3] to-[#FFFDFB] p-4 text-left shadow-[0_6px_18px_rgba(36,77,67,0.05)] transition hover:-translate-y-0.5 hover:border-[#286A59]/50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#355A4D]">
                点亮城市
              </span>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/85 text-[#1F6452] shadow-2xs">
                <MapPin className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="font-editorial mt-2 text-2xl font-bold text-[#173A30]">
              {totalLitCityCount}
              <span className="ml-1 font-sans text-xs font-medium text-[#527065]">
                座
              </span>
            </p>
            <p className="mt-1 truncate text-[11px] text-[#4E6E62]">
              覆盖 {analytics.provinceCount} 个省份 · 看地图
            </p>
          </button>

          {/* 卡 2：留念手账 */}
          <button
            type="button"
            onClick={() => setSection("journal")}
            className="group relative cursor-pointer overflow-hidden rounded-[22px] border border-[#C7DAED] bg-gradient-to-br from-[#E2EEF9] via-[#EFF6FC] to-[#FFFDFB] p-4 text-left shadow-[0_6px_18px_rgba(44,93,138,0.05)] transition hover:-translate-y-0.5 hover:border-[#3D72A3]/55"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#2F5376]">
                留念手账
              </span>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/85 text-[#2E6291] shadow-2xs">
                <Camera className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="font-editorial mt-2 text-2xl font-bold text-[#193550]">
              {analytics.totalPhotos}
              <span className="ml-1 font-sans text-xs font-medium text-[#527392]">
                张
              </span>
            </p>
            <p className="mt-1 truncate text-[11px] text-[#4C6D8C] group-hover:text-[#1D4E78]">
              去翻每日贴纸与感想 →
            </p>
          </button>
        </section>

        {/* 正在进行中的真实行程（足迹页仅展示最新 1 条，避免把中国地图挤出首屏；更多小队直达 /trips） */}
        {ongoing.length > 0 && (
          <div className="space-y-2">
            {ongoing.slice(0, 1).map((j) => (
              <Link
                key={j.id}
                href={"/trip/" + j.id}
                className="flex items-center gap-3 rounded-[22px] border border-[#BBD8C9] bg-gradient-to-r from-[#DFF2E9] via-[#EFF8F4] to-[#FDF9F0] px-4 py-3 shadow-[0_4px_14px_rgba(36,77,67,0.05)] transition hover:border-[#244D43]/45 hover:shadow-[0_6px_20px_rgba(36,77,67,0.09)]"
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-white/90 text-[#244d43] shadow-2xs">
                  <Compass size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <strong className="font-editorial shrink-0 whitespace-nowrap text-[15px] text-[#1B332B]">
                      {j.city}
                    </strong>
                    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#244D43]/10 px-2 py-0.5 text-[10px] font-semibold text-[#1E594A]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2E7D6F]" />
                      进行中
                    </span>
                    {j.date && (
                      <span className="whitespace-nowrap text-[11px] font-medium text-[#5A6D65]">
                        {j.date}
                      </span>
                    )}
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-[#244D43] px-3 py-1.5 text-xs font-semibold text-white">
                  回到行程 →
                </span>
              </Link>
            ))}
            {ongoing.length > 1 && (
              <div className="flex justify-end px-1">
                <Link
                  href="/trips"
                  className="text-[11px] font-medium text-[#2E6B5D] hover:underline"
                >
                  还有 {ongoing.length - 1} 个进行中小队 → 去「小队」查看
                </Link>
              </div>
            )}
          </div>
        )}

        {/* 交互地图主卡片：全国地图 ↔ 南京 / 广州市内地图 */}
        <AnimatePresence mode="wait" initial={false}>
          {view === "china" ? (
            <motion.section
              key="china-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              <div
                id="china-footprint-card"
                className="overflow-hidden rounded-[26px] border border-[#d8ddcf] bg-[#fffdf7] shadow-[0_6px_22px_rgba(30,64,56,0.05)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebe8dc] px-5 py-4">
                  <div>
                    <h2 className="font-editorial text-base font-bold text-[#1B332B]">
                      中国足迹地图
                    </h2>
                    <p className="text-xs text-[#606d64]">
                      {hoveredProvince
                        ? `当前指向：${hoveredProvince}${
                            realCities.some(
                              (c) => matchCityGeo(c)?.provinceName === hoveredProvince
                            )
                              ? " · 点击查看足迹"
                              : showDemo && hoveredProvince === "江苏省"
                                ? " · 点击查看南京示例"
                                : showDemo && hoveredProvince === "广东省"
                                  ? " · 点击查看广州示例"
                                  : ""
                          }`
                        : realLitCities.size > 0
                          ? `已点亮：${[...realLitCities].join("、")}（点击省份查看详情）`
                          : showDemo
                            ? "点击高亮省份查看示例城市，或结束行程自动点亮"
                            : "结束一趟行程后，对应城市与省份会自动点亮"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visitedDigest.all.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDigestModal("all")}
                        className="cursor-pointer rounded-full border border-[#d2d8cb] bg-white px-3 py-1.5 text-xs font-medium text-[#245F50] transition hover:bg-[#eef5f2]"
                      >
                        打卡清单 ({visitedDigest.all.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowDemo((v) => !v)}
                      className="cursor-pointer rounded-full border border-[#d2d8cb] bg-[#f7f5ee] px-3 py-1.5 text-xs font-medium text-[#3b5248] transition hover:bg-[#eef3ec]"
                    >
                      {showDemo ? "隐藏示例城市" : "开启示例城市"}
                    </button>
                  </div>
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
                    aria-label="中国旅行足迹地图，当前已点亮南京、广州示例"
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
                        <stop
                          offset="0%"
                          stopColor="#e07a5f"
                          stopOpacity="0.52"
                        />
                        <stop
                          offset="100%"
                          stopColor="#e07a5f"
                          stopOpacity="0"
                        />
                      </radialGradient>
                    </defs>

                    {/* 各省级行政区 */}
                    <g>
                      {CHINA_PROVINCES.map((prov) => {
                        const isRealLit = chinaOverlay.litProvinceCodes.has(
                          prov.adcode
                        );
                        const isDemoLit = chinaOverlay.demoProvinceCodes.has(
                          prov.adcode
                        );
                        const isHovered = hoveredProvince === prov.name;
                        const matchedRealCity =
                          realCities.find(
                            (c) => matchCityGeo(c)?.provinceAdcode === prov.adcode
                          ) ?? null;
                        const clickCity: DemoCityId | null = !showDemo
                          ? null
                          : prov.adcode === "320000"
                            ? "nanjing"
                            : prov.adcode === "440000"
                              ? "guangzhou"
                              : null;

                        let fill = "#e5e0d1";
                        if (isRealLit) fill = isHovered ? "#377362" : "#569683";
                        else if (isDemoLit)
                          fill = isHovered ? "#e69a7f" : "#ecb59e";
                        else if (isHovered) fill = "#dbd5c3";

                        return (
                          <path
                            key={prov.adcode}
                            d={prov.d}
                            fill={fill}
                            stroke={
                              isDemoLit || isRealLit ? "#fffdf7" : "#f7f5ee"
                            }
                            strokeWidth={isDemoLit || isRealLit ? 1.35 : 0.85}
                            strokeLinejoin="round"
                            className={
                              matchedRealCity || clickCity
                                ? "cursor-pointer transition-colors duration-150"
                                : "transition-colors duration-150"
                            }
                            onMouseEnter={() => setHoveredProvince(prov.name)}
                            onMouseLeave={() => setHoveredProvince(null)}
                            onClick={() => {
                              if (matchedRealCity) openRealCity(matchedRealCity);
                              else if (clickCity) openDemoCity(clickCity);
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
                        const isDemo = pin.demoCityId !== null;
                        const realCityMatch = !isDemo
                          ? realCities.find((c) => matchCityGeo(c)?.name === pin.name) ?? pin.name
                          : null;
                        const pinColor = isDemo ? "#d96b4d" : "#286a59";
                        return (
                          <g
                            key={pin.key}
                            role="button"
                            tabIndex={0}
                            aria-label={
                              isDemo
                                ? `进入${pin.name}示例足迹地图，已点亮 ${pin.litCount} 处`
                                : `查看${pin.name}真实足迹详情，${pin.subtitle}`
                            }
                            className="cursor-pointer"
                            onClick={() => {
                              if (pin.demoCityId) openDemoCity(pin.demoCityId);
                              else if (realCityMatch) openRealCity(realCityMatch);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                if (pin.demoCityId) openDemoCity(pin.demoCityId);
                                else if (realCityMatch) openRealCity(realCityMatch);
                              }
                            }}
                            onMouseEnter={() =>
                              setHoveredProvince(pin.provinceName)
                            }
                            onMouseLeave={() => setHoveredProvince(null)}
                          >
                            {pin.active && (
                              <>
                                <circle
                                  cx={pin.x}
                                  cy={pin.y}
                                  r="24"
                                  fill="url(#nj-glow)"
                                />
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
                              fill={pin.active ? pinColor : "#989286"}
                              stroke="#ffffff"
                              strokeWidth="2.2"
                            />
                            {/* 标签胶囊 */}
                            <g
                              transform={`translate(${pin.x + 11}, ${pin.y - 12})`}
                            >
                              <rect
                                x="0"
                                y="0"
                                width={pillW}
                                height="24"
                                rx="12"
                                fill="#ffffff"
                                fillOpacity="0.96"
                                stroke={pin.active ? pinColor : "#b7b2a6"}
                                strokeWidth="1.2"
                              />
                              <text
                                x={pillW / 2}
                                y="15.8"
                                textAnchor="middle"
                                fontSize="11.5"
                                fontWeight="600"
                                fill={pin.active ? "#24312b" : "#6c695f"}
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

                {/* 已点亮城市紧凑入口（真实归档城市 + 示例城市统一收敛为精简卡片，点进单独查看） */}
                {(realCities.length > 0 || showDemo) && (
                  <div className="grid grid-cols-1 gap-2.5 border-t border-[#ebe8dc] bg-gradient-to-b from-[#FAF8F2]/80 to-[#FFFDF9] p-4 sm:grid-cols-2 sm:px-5">
                    {realCities.map((cityName) => {
                      const cityJourneys = endedJourneys.filter(
                        (j) => j.city === cityName
                      );
                      const totalStops = cityJourneys.reduce(
                        (sum, j) => sum + j.stops.length,
                        0
                      );
                      const litStops = cityJourneys.reduce(
                        (sum, j) => sum + j.stops.filter((s) => s.visited).length,
                        0
                      );
                      const latestDate = cityJourneys[0]?.date || "";
                      const geo = matchCityGeo(cityName);
                      const coverSrc = getDefaultSpotPhoto(
                        cityName,
                        cityName,
                        "sight"
                      );
                      return (
                        <button
                          key={`real-city-${cityName}`}
                          type="button"
                          onClick={() => openRealCity(cityName)}
                          className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-[#C3DDD0] bg-gradient-to-br from-[#E4F4EC] via-[#F4FAF7] to-[#FFFDFB] p-2.5 pr-3.5 text-left shadow-[0_3px_12px_rgba(36,77,67,0.05)] transition hover:-translate-y-0.5 hover:border-[#245F50]/50 hover:shadow-[0_8px_20px_rgba(36,77,67,0.1)]"
                        >
                          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/90 bg-[#e6efe9] shadow-xs">
                            <img
                              src={coverSrc}
                              alt={`${cityName} 足迹`}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-editorial text-base font-bold text-[#1D332B]">
                                {cityName}
                              </span>
                              <span className="rounded-full border border-[#BBD8C9] bg-white/90 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#1F5E4D]">
                                真实足迹
                              </span>
                            </div>
                            <p className="truncate text-[11px] font-medium text-[#46574F]">
                              {geo ? `${geo.provinceName} · ` : ""}
                              {cityJourneys.length} 趟归档
                              {totalStops > 0 ? ` · ${litStops}/${totalStops} 站` : ""}
                            </p>
                            {latestDate && (
                              <p className="text-[10px] text-[#75817A]">
                                {latestDate}
                              </p>
                            )}
                          </div>
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#244D43] text-white transition group-hover:translate-x-0.5 group-hover:bg-[#1b3a32]">
                            <ChevronRight size={14} />
                          </span>
                        </button>
                      );
                    })}

                    {showDemo &&
                      demoCityCards.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => openDemoCity(c.id)}
                          className={`group flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-2.5 pr-3.5 text-left shadow-[0_3px_12px_rgba(36,77,67,0.04)] transition hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(36,77,67,0.08)] ${c.cardGradient}`}
                        >
                          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/90 bg-[#efeae0] shadow-xs">
                            <img
                              src={c.cover}
                              alt={`${c.name} 合照缩略图`}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-editorial text-base font-bold text-[#1D332B]">
                                {c.name}
                              </span>
                              <span
                                className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold ${c.badgeClass}`}
                              >
                                示例
                              </span>
                            </div>
                            <p className="text-[11px] font-medium text-[#46574F]">
                              景点 {c.stats.sightLit} 处 · 美食 {c.stats.restLit} 处
                            </p>
                            <p className="text-[10px] text-[#75817A]">
                              {c.dateLabel}
                              {c.stats.totalPhotos > 0
                                ? ` · 自传 ${c.stats.totalPhotos} 张`
                                : ""}
                            </p>
                          </div>
                          <div
                            className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-full text-white shadow-xs"
                            style={{
                              background: `linear-gradient(135deg, ${c.ringStart}, ${c.ringEnd})`,
                            }}
                          >
                            <span className="font-editorial text-xs leading-none font-bold">
                              {c.stats.lit}
                            </span>
                            <span className="mt-0.5 text-[8px] leading-none opacity-90">
                              站已去
                            </span>
                          </div>
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#244D43] text-white transition group-hover:translate-x-0.5 group-hover:bg-[#1b3a32]">
                            <ChevronRight size={14} />
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* 精简版合照与手账入口横条（足迹分析图表已独立到顶部「足迹分析」栏） */}
              {showDemo && (
                <section className="rounded-[24px] border border-[#E4DDD0] bg-gradient-to-r from-[#FBF8F1] via-[#FFFDF9] to-[#F1F7F4] p-4 shadow-[0_4px_16px_rgba(30,64,56,0.04)] sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Images className="h-4 w-4 text-[#2E7D6F]" />
                      <h2 className="font-editorial text-sm font-bold text-[#1B332B]">
                        同行合照与每日感想
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSection("stats")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D4DFD8] bg-white px-3 py-1.5 text-[11px] font-medium text-[#245F50] transition hover:bg-[#EFF6F2]"
                      >
                        <PieChart className="h-3 w-3" />
                        看足迹分析
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection("journal")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#244D43] px-3.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#1B3C34]"
                      >
                        <BookOpen className="h-3 w-3" />
                        打开手账 →
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {featuredGroupPhotos.map((photo) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setLightboxPhoto(photo)}
                        title={`${photo.cityName} · ${photo.title}`}
                        className="group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-xl border border-[#E6DFD2] bg-[#F0EBE1]"
                      >
                        <img
                          src={photo.src}
                          alt={photo.title}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute bottom-1 left-1 rounded-full bg-[#1E4038]/80 px-1.5 py-0.2 text-[9px] font-medium text-white backdrop-blur-xs">
                          {photo.cityName}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </motion.section>
          ) : view === "real" ? (
            /* 独立单城真实足迹详情页（点击真实城市卡片或地图省份才进入，不再铺满全国地图页） */
            <motion.section
              key={`real-city-view-${selectedRealCity ?? "all"}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden rounded-[26px] border border-[#CFE0D7] bg-[#FFFDF8] shadow-[0_8px_26px_rgba(36,77,67,0.06)]"
            >
              <div className="space-y-3 border-b border-[#E5ECE7] bg-gradient-to-br from-[#E6F4ED] via-[#FAFDFA] to-[#FBF7EE] px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setView("china")}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d5dccf] bg-[#f6f4ec] px-3 py-1.5 text-xs font-medium text-[#2a4239] transition hover:bg-[#ebf1ea]"
                    >
                      <ArrowLeft size={14} />
                      全国地图
                    </button>
                    {realCities.length > 1 && (
                      <div className="inline-flex flex-wrap rounded-full border border-[#d8dfd5] bg-[#f4f2ea] p-0.5 text-[11px]">
                        {realCities.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setSelectedRealCity(c)}
                            className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition ${
                              selectedRealCity === c
                                ? "bg-[#244D43] text-white"
                                : "text-[#58655f] hover:text-[#1f3b33]"
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {(() => {
                  const targetCity = selectedRealCity ?? realCities[0] ?? "";
                  const geo = targetCity ? matchCityGeo(targetCity) : null;
                  return (
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-editorial text-xl font-bold text-[#1B332B]">
                        {targetCity} · 我的真实足迹
                      </h2>
                      {geo && (
                        <span className="rounded-full bg-[#E0F1E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#1F5E4D]">
                          已点亮 {geo.provinceName}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                {endedJourneys
                  .filter((j) =>
                    selectedRealCity
                      ? j.city === selectedRealCity
                      : j.city === realCities[0]
                  )
                  .map((j) => {
                    const checkedCount = j.stops.filter((s) => s.visited).length;
                    return (
                      <div
                        key={j.id}
                        className="space-y-3 rounded-2xl border border-[#DCE5DE] bg-white p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#52625B]">
                            {j.date} · 已点亮 {checkedCount}/{j.stops.length} 站
                          </span>
                          <Link
                            href={`/trip/${j.id}`}
                            className="text-xs font-semibold text-[#2E7D6F] hover:underline"
                          >
                            回看行程 →
                          </Link>
                        </div>

                        {j.stops.length > 0 ? (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {j.stops.map((st) => {
                              const isBusy =
                                togglingRealStop === `${j.id}::${st.key}`;
                              return (
                                <div
                                  key={st.key}
                                  className={`rounded-xl border p-3 transition ${
                                    st.visited
                                      ? "border-[#9EC7B7] bg-[#F2FAF6]"
                                      : "border-[#E5E0D5] bg-[#FAF9F5]"
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-semibold text-[#21362E]">
                                        D{st.day} · {st.name}
                                      </p>
                                      {st.note && (
                                        <p className="mt-0.5 text-[11px] text-[#66736C]">
                                          {st.note}
                                        </p>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void toggleRealJourneyStop(j, st.key)
                                      }
                                      className={`shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                        st.visited
                                          ? "bg-[#244D43] text-white"
                                          : "border border-[#2E7D6F] bg-white text-[#2E7D6F] hover:bg-[#EAF4F0]"
                                      }`}
                                    >
                                      {st.visited ? "已点亮 ✓" : "补点亮"}
                                    </button>
                                  </div>
                                  <div className="mt-2">
                                    <StopAlbum
                                      trip={j.id}
                                      stop={st.key}
                                      initial={st.photos}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-[#6B7771]">
                            该趟行程已归档并点亮对应省份。
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            </motion.section>
          ) : (
            <motion.section
              key={`city-view-${activeCity}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {/* 市内地图主卡（南京 / 广州共用） */}
              <div className="overflow-hidden rounded-[26px] border border-[#d8ddcf] bg-[#fffdf7] shadow-[0_6px_22px_rgba(30,64,56,0.05)]">
                {/* 顶部返回、城市快切与重置（随城市切换柔和渐变底色） */}
                <div
                  className={`space-y-3 border-b border-[#ebe8dc] px-5 py-4 ${
                    activeCity === "guangzhou"
                      ? "bg-gradient-to-br from-[#FDEEE4] via-[#FFFBF8] to-[#F7F5EE]"
                      : "bg-gradient-to-br from-[#E6F4ED] via-[#FAFDFA] to-[#FBF7EE]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setView("china")}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d5dccf] bg-[#f6f4ec] px-3 py-1.5 text-xs font-medium text-[#2a4239] transition hover:bg-[#ebf1ea]"
                      >
                        <ArrowLeft size={14} />
                        全国地图
                      </button>
                      <div className="inline-flex rounded-full border border-[#d8dfd5] bg-[#f4f2ea] p-0.5 text-[11px]">
                        {(["nanjing", "guangzhou"] as DemoCityId[]).map(
                          (cid) => (
                            <button
                              key={cid}
                              type="button"
                              onClick={() => openDemoCity(cid)}
                              className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition ${
                                activeCity === cid
                                  ? "bg-[#244D43] text-white"
                                  : "text-[#58655f] hover:text-[#1f3b33]"
                              }`}
                            >
                              {cid === "nanjing" ? "南京" : "广州"}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void resetDemoLit(activeCity)}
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
                        <h2 className="font-editorial text-xl font-bold text-[#1B332B]">
                          {activeMeta.city}市 · 主城足迹
                        </h2>
                        <span className="rounded-full border border-[#e6bfb0] bg-[#fbece5] px-2 py-0.5 text-[11px] font-medium text-[#b54d32]">
                          示例
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#616e66]">
                        {activeMeta.dateLabel} · 点地图上的坐标或下方卡片即可打卡点亮、上传本地照片
                      </p>
                    </div>
                    <div className="text-right text-xs text-[#4b5b52]">
                      <span className="font-editorial text-xl font-bold text-[#286a59]">
                        {activeStats.lit}
                      </span>
                      <span className="ml-1 text-[#5A6A62]">处已到访</span>
                    </div>
                  </div>

                  {/* 已去过双色比例条（纯成果展示） */}
                  <div className="space-y-1.5">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#ece8dc]">
                      {activeStats.lit > 0 && (
                        <>
                          <div
                            className="h-full bg-gradient-to-r from-[#236B5A] to-[#56AF98] transition-all duration-300"
                            style={{
                              width: `${Math.round((activeStats.sightLit / activeStats.lit) * 100)}%`,
                            }}
                          />
                          <div className="h-full flex-1 bg-gradient-to-r from-[#DF7657] to-[#F2A487]" />
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-[#5e6a62]">
                      <span className="inline-flex items-center gap-1">
                        <Landmark size={12} className="text-[#286a59]" />
                        景点 {activeStats.sightLit} 处
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Utensils size={12} className="text-[#d96b4d]" />
                        餐厅 {activeStats.restLit} 处
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Camera size={12} className="text-[#69786f]" />
                        本地照片 {activeStats.totalPhotos} 张
                      </span>
                    </div>

                    {/* 已到访城区分布迷你条图 */}
                    {visitedDistricts.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 pt-1.5 sm:grid-cols-4">
                        {visitedDistricts.map((d) => {
                          const dp = Math.round((d.lit / maxDistrictLit) * 100);
                          return (
                            <div
                              key={d.district}
                              className="rounded-xl border border-white/80 bg-white/75 px-2.5 py-1.5 backdrop-blur-2xs"
                            >
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="truncate font-medium text-[#30423A]">
                                  {d.district}
                                </span>
                                <span className="font-mono font-semibold text-[#286a59]">
                                  {d.lit} 处
                                </span>
                              </div>
                              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#EFEAE0]">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    activeCity === "guangzhou"
                                      ? "bg-gradient-to-r from-[#CF5E3F] to-[#F1A082]"
                                      : "bg-gradient-to-r from-[#236B5A] to-[#5BB49D]"
                                  }`}
                                  style={{ width: `${Math.max(18, dp)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 筛选胶囊（默认仅展示已去过；如需补记可展开其它地点） */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "all", label: `已去过 (${activeStats.lit})` },
                          {
                            id: "sight",
                            label: `景点 (${activeStats.sightLit})`,
                          },
                          {
                            id: "restaurant",
                            label: `餐厅 (${activeStats.restLit})`,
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

                    {unlitInActiveCity > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowUnlitSpots((v) => !v)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                          showUnlitSpots
                            ? "border-[#244D43]/40 bg-[#E7F3EC] text-[#1E5446]"
                            : "border-[#DDD5C7] bg-white/85 text-[#5D6962] hover:bg-white"
                        }`}
                      >
                        <Plus size={12} />
                        {showUnlitSpots
                          ? "收起未去地点"
                          : `补记其它去过的点 (${unlitInActiveCity})`}
                      </button>
                    )}
                  </div>
                </div>

                {/* 主城区矢量地图 */}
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
                    {showUnlitSpots && (
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[#8a8579] bg-[#fffdf7]" />
                        可补记
                      </span>
                    )}
                  </div>

                  <svg
                    viewBox={`0 0 ${activeViewBox.width} ${activeViewBox.height}`}
                    role="img"
                    aria-label={`${activeMeta.city}市主城区景点与餐厅打卡地图`}
                    className="h-auto w-full select-none"
                  >
                    <defs>
                      <clipPath id={`city-frame-clip-${activeCity}`}>
                        <rect
                          x="0"
                          y="0"
                          width={activeViewBox.width}
                          height={activeViewBox.height}
                        />
                      </clipPath>
                      <radialGradient
                        id="sight-halo"
                        cx="50%"
                        cy="50%"
                        r="50%"
                      >
                        <stop
                          offset="0%"
                          stopColor="#286a59"
                          stopOpacity="0.38"
                        />
                        <stop
                          offset="100%"
                          stopColor="#286a59"
                          stopOpacity="0"
                        />
                      </radialGradient>
                      <radialGradient
                        id="rest-halo"
                        cx="50%"
                        cy="50%"
                        r="50%"
                      >
                        <stop
                          offset="0%"
                          stopColor="#d96b4d"
                          stopOpacity="0.4"
                        />
                        <stop
                          offset="100%"
                          stopColor="#d96b4d"
                          stopOpacity="0"
                        />
                      </radialGradient>
                    </defs>

                    <g clipPath={`url(#city-frame-clip-${activeCity})`}>
                      {activeCity === "nanjing" ? (
                        <>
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
                          <path
                            d={njGeoLayers.zijinHill}
                            fill="#d4e2d0"
                            fillOpacity="0.82"
                            stroke="#bfd2ba"
                            strokeWidth="1"
                          />
                          <path
                            d={njGeoLayers.xuanwuLake}
                            fill="#c8dee2"
                            fillOpacity="0.92"
                            stroke="#b0cdd3"
                            strokeWidth="1"
                          />
                          <path
                            d={njGeoLayers.yangtzeRiver}
                            fill="none"
                            stroke="#c5dce2"
                            strokeWidth="22"
                            strokeLinecap="round"
                            strokeOpacity="0.88"
                          />
                          <path
                            d={njGeoLayers.qinhuaiRiver}
                            fill="none"
                            stroke="#c9dfe4"
                            strokeWidth="7"
                            strokeLinecap="round"
                            strokeOpacity="0.9"
                          />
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
                              x={
                                dist.name === "秦淮区"
                                  ? dist.lx - 18
                                  : dist.lx
                              }
                              y={
                                dist.name === "秦淮区"
                                  ? dist.ly + 14
                                  : dist.ly
                              }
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
                        </>
                      ) : (
                        <>
                          {GUANGZHOU_DISTRICTS.map((dist) => (
                            <path
                              key={dist.adcode}
                              d={dist.d}
                              fill={DISTRICT_FILLS[dist.name] ?? "#ece9de"}
                              stroke="#fcfbf7"
                              strokeWidth="2"
                              strokeLinejoin="round"
                            />
                          ))}
                          {/* 越秀公园参考绿地 */}
                          <path
                            d={gzGeoLayers.yuexiuPark}
                            fill="#d4e2d0"
                            fillOpacity="0.85"
                            stroke="#bfd2ba"
                            strokeWidth="1"
                          />
                          {/* 珠江主航道与西航道参考水带 */}
                          <path
                            d={gzGeoLayers.pearlWest}
                            fill="none"
                            stroke="#c5dce2"
                            strokeWidth="18"
                            strokeLinecap="round"
                            strokeOpacity="0.88"
                          />
                          <path
                            d={gzGeoLayers.pearlMain}
                            fill="none"
                            stroke="#c1dae1"
                            strokeWidth="24"
                            strokeLinecap="round"
                            strokeOpacity="0.92"
                          />
                          {/* 二沙岛绿地 */}
                          <path
                            d={gzGeoLayers.ershaIsland}
                            fill="#d8e5d3"
                            stroke="#f6f9f4"
                            strokeWidth="1"
                          />
                          {GUANGZHOU_DISTRICTS.filter(
                            (dist) =>
                              dist.lx > 0 &&
                              dist.lx < GUANGZHOU_VIEWBOX.width &&
                              dist.ly > 0 &&
                              dist.ly < GUANGZHOU_VIEWBOX.height
                          ).map((dist) => (
                            <text
                              key={`lbl-${dist.adcode}`}
                              x={dist.lx}
                              y={dist.ly}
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
                          <text
                            x={gzGeoLayers.pearlLabel.x}
                            y={gzGeoLayers.pearlLabel.y + 3}
                            textAnchor="middle"
                            fontSize="10.5"
                            fill="#4d747e"
                            className="pointer-events-none"
                          >
                            珠江
                          </text>
                          <text
                            x={gzGeoLayers.yuexiuLabel.x}
                            y={gzGeoLayers.yuexiuLabel.y + 3}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#5b7a57"
                            className="pointer-events-none"
                          >
                            越秀公园
                          </text>
                          <text
                            x={gzGeoLayers.ershaLabel.x}
                            y={gzGeoLayers.ershaLabel.y + 3}
                            textAnchor="middle"
                            fontSize="9"
                            fill="#547350"
                            className="pointer-events-none"
                          >
                            二沙岛
                          </text>
                        </>
                      )}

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
                      {activeSpots
                        .filter((spot) => showUnlitSpots || litSet.has(spot.id))
                        .map((spot) => {
                        const pos = activeProject(spot.lon, spot.lat);
                        const isLit = litSet.has(spot.id);
                        const isSelected = selectedSpot.id === spot.id;
                        const isVisible =
                          filter === "all" ||
                          (filter === "sight" && spot.category === "sight") ||
                          (filter === "restaurant" &&
                            spot.category === "restaurant") ||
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
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r={isSelected ? 12.5 : 10.5}
                              fill={isLit ? accent : "#fffdf8"}
                              stroke={isLit ? "#ffffff" : "#8c877c"}
                              strokeWidth={isLit ? 2.6 : 1.8}
                              strokeDasharray={isLit ? undefined : "3 2"}
                            />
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
                            {photoCount > 0 && (
                              <g
                                transform={`translate(${pos.x + 9}, ${pos.y - 10})`}
                              >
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
                            <g>
                              <rect
                                x={layout.rx}
                                y={layout.ry}
                                width={layout.w}
                                height={layout.h}
                                rx="12"
                                fill={isSelected ? "#24312b" : "#ffffff"}
                                fillOpacity={
                                  isSelected ? "0.95" : isLit ? "0.94" : "0.86"
                                }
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

              {/* 本城合照留念条（同一趟旅行固定小队） */}
              <section className="rounded-[24px] border border-[#E4DDD0] bg-[#FFFDF8] p-4 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#1E3B33]">
                    <Images className="h-3.5 w-3.5 text-[#2E7D6F]" />
                    {activeMeta.city}同行合照留念
                  </h3>
                  <span className="text-[10.5px] text-[#6E7B74]">
                    {activeCity === "nanjing"
                      ? "本趟同行 · 5 人小队（点击放大）"
                      : "本趟同行 · 6 人小队（点击放大）"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {activeGroupPhotos.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setLightboxPhoto(photo)}
                      className="group cursor-pointer overflow-hidden rounded-xl border border-[#E6DFD2] bg-white p-1.5 text-left transition hover:border-[#244D43]/40"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#EFEAE0]">
                        <img
                          src={photo.src}
                          alt={photo.title}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      </div>
                      <p className="mt-1.5 truncate px-0.5 text-[10.5px] font-semibold text-[#23342D]">
                        {photo.title}
                      </p>
                    </button>
                  ))}
                </div>
              </section>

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
                    onClick={() => void toggleSpotLit(selectedSpot.id)}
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
                    <MapPin
                      size={13}
                      className="mt-0.5 shrink-0 text-[#6e7b73]"
                    />
                    <span>{selectedSpot.address}</span>
                  </p>
                  <p className="flex items-start gap-1.5">
                    <Clock
                      size={13}
                      className="mt-0.5 shrink-0 text-[#6e7b73]"
                    />
                    <span>{selectedSpot.hoursNote}</span>
                  </p>
                </div>

                {/* 该地点的场景 / 合照 / 个人抓拍（支持单地点 1–2 张不同视角，点击放大） */}
                {selectedSpotPhotos.length > 0 && (
                  <div className="mt-3.5 rounded-2xl border border-[#E6DFD2] bg-[#FAF7F0] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#2B433B]">
                        本站留念照片（{selectedSpotPhotos.length} 张）
                      </span>
                      <span className="text-[10px] text-[#7A847E]">
                        {selectedSpotPhotos.length > 1
                          ? "同一拨同行好友 · 多视角抓拍"
                          : "点击查看大图"}
                      </span>
                    </div>
                    <div
                      className={`grid gap-2.5 ${
                        selectedSpotPhotos.length > 1
                          ? "grid-cols-2"
                          : "grid-cols-1 sm:grid-cols-2"
                      }`}
                    >
                      {selectedSpotPhotos.map((ph) => (
                        <button
                          key={ph.id}
                          type="button"
                          onClick={() => setLightboxPhoto(ph)}
                          className="group cursor-pointer overflow-hidden rounded-xl border border-[#E4DDD0] bg-white p-1.5 text-left transition hover:border-[#244D43]/45"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#EAE4D8]">
                            <img
                              src={ph.src}
                              alt={ph.title}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-[#1C3830]/80 px-2 py-0.5 text-[9.5px] font-medium text-white backdrop-blur-xs">
                              {ph.label}
                            </span>
                          </div>
                          <p className="mt-1.5 truncate px-0.5 text-[11px] font-semibold text-[#21332C]">
                            {ph.title}
                          </p>
                          <p className="line-clamp-1 px-0.5 text-[10px] text-[#64716B]">
                            {ph.caption}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {statusNote && (
                  <p
                    role="status"
                    className="mt-2.5 text-xs font-medium text-[#2a6556]"
                  >
                    {statusNote}
                  </p>
                )}

                {/* 打卡美食 / 景点手账卡生成器 */}
                <div className="mt-4">
                  <JournalCardMaker
                    scopeKey={`${activeMeta.id}:${selectedSpot.id}`}
                    city={activeMeta.city}
                    placeName={selectedSpot.shortLabel}
                    category={
                      selectedSpot.category === "restaurant" ? "meal" : "sight"
                    }
                    dateLabel={activeMeta.dateLabel}
                    onSaved={() => {
                      if (!litSet.has(selectedSpot.id)) {
                        void toggleSpotLit(selectedSpot.id);
                      }
                    }}
                  />
                </div>

                {/* 本地照片上传相册 */}
                <div className="mt-4 border-t border-[#ebe7da] pt-3.5">
                  <p className="text-xs font-semibold text-[#2d3e37]">
                    我的地点照片（{(photosBySpot[selectedSpot.id] ?? []).length}{" "}
                    张）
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
                    {activeMeta.city}打卡清单（{filteredSpots.length}）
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
                      const uploadedCount = (photosBySpot[spot.id] ?? []).length;
                      const presetPhotos = DEMO_SPOT_PHOTOS[spot.id] ?? [];
                      const coverPhoto = presetPhotos[0];
                      const displayPhotoCount = uploadedCount + presetPhotos.length;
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
                              ? "border-[#286a59] bg-gradient-to-br from-[#E4F4EC] via-[#F2FAF6] to-[#FFFDFB] shadow-xs"
                              : isLit
                                ? spot.category === "restaurant"
                                  ? "border-[#EED2C2] bg-gradient-to-br from-[#FEF2EA] to-[#FFFDF9] hover:border-[#DDA98E]"
                                  : "border-[#CBE0D4] bg-gradient-to-br from-[#ECF7F1] to-[#FFFDF9] hover:border-[#9EC4B0]"
                                : "border-dashed border-[#d4d0c5] bg-[#faf8f2]/90 hover:border-[#b8b3a6]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            {coverPhoto && (
                              <div className="relative h-11 w-14 shrink-0 overflow-hidden rounded-xl border border-white bg-[#EDE7DC] shadow-2xs">
                                <img
                                  src={coverPhoto.src}
                                  alt={spot.shortLabel}
                                  className="h-full w-full object-cover"
                                />
                                {presetPhotos.length > 1 && (
                                  <span className="absolute right-0.5 bottom-0.5 rounded bg-black/65 px-1 text-[8.5px] font-semibold text-white">
                                    {displayPhotoCount}张
                                  </span>
                                )}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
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
                                <span className="text-[#69756d]">
                                  {spot.district}
                                </span>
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
                              {displayPhotoCount > 0
                                ? `${displayPhotoCount} 张照片`
                                : "去传照片"}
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
            <h2 className="text-sm font-semibold text-[#2a3b34]">
              我的真实行程记录
            </h2>
            <span className="text-xs text-[#6a756d]">
              {realCities.length > 0 ? `${realCities.length} 座城市` : "暂无归档"}
            </span>
          </div>

          {realCities.length === 0 ? (
            <div className="flex items-start gap-3 rounded-2xl border border-dashed border-[#C7D7CC] bg-gradient-to-r from-[#F4F9F6] via-[#FFFDF9] to-[#FDF6EE] p-4 text-xs leading-relaxed text-[#55635a]">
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
                        <p className="text-xs text-[#6a756e]">
                          还没有标记到访地点。
                        </p>
                      )}
                      {j.stops.map((s) => (
                        <section
                          key={s.key}
                          className="rounded-2xl bg-[#f4f2e9] p-4"
                        >
                          <p className="flex items-center gap-1 text-xs text-[#586955]">
                            <MapPin size={13} />第 {s.day} 天
                          </p>
                          <h3 className="mt-1 font-semibold text-[#22322b]">
                            {s.name}
                          </h3>
                          {s.note && (
                            <p className="mt-1 text-xs text-[#536156]">
                              {s.note}
                            </p>
                          )}
                          <StopAlbum
                            trip={j.id}
                            stop={s.key}
                            initial={s.photos}
                          />
                        </section>
                      ))}
                    </article>
                  ))}
              </details>
            ))
          )}
        </section>

        <p className="px-1 text-xs text-[#68756d]">
          足迹打卡状态与你上传的本地照片按当前浏览器独立保存，仅自己可见。
        </p>
          </>
        )}
      </div>

      {/* 已打卡餐厅 / 景点与留下的话 · 汇总弹窗 */}
      {digestModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="已打卡地点与留言汇总"
          onClick={() => setDigestModal(null)}
          className="fixed inset-0 z-[1220] flex items-center justify-center bg-black/58 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-[#E5DDD0] bg-[#FFFDF9] shadow-[0_24px_60px_rgba(22,36,30,0.28)]"
          >
            <div className="border-b border-[#EAE2D4] bg-gradient-to-r from-[#FBF6EA] via-[#FFFDF9] to-[#EEF6F2] px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-lg font-bold text-[#1B332B]">
                    {digestModal === "restaurant"
                      ? "吃过的餐厅与留言汇总"
                      : digestModal === "sight"
                        ? "走过的景点与留言汇总"
                        : "全部打卡地点与留言"}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#616E68]">
                    自动汇总已点亮城市与你在手账里写下的话
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="关闭汇总弹窗"
                  onClick={() => setDigestModal(null)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#5C6660] hover:bg-[#F1ECE2]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {(
                  [
                    {
                      id: "restaurant" as const,
                      label: `吃过的餐厅 (${visitedDigest.restaurants.length})`,
                    },
                    {
                      id: "sight" as const,
                      label: `走过的景点 (${visitedDigest.sights.length})`,
                    },
                    {
                      id: "all" as const,
                      label: `全部 (${visitedDigest.all.length})`,
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDigestModal(t.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      digestModal === t.id
                        ? "bg-[#244D43] text-white"
                        : "border border-[#DFD7C8] bg-white text-[#526059] hover:bg-[#F3EFE6]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4 sm:p-5">
              {(() => {
                const list =
                  digestModal === "restaurant"
                    ? visitedDigest.restaurants
                    : digestModal === "sight"
                      ? visitedDigest.sights
                      : visitedDigest.all;
                if (list.length === 0) {
                  return (
                    <div className="rounded-2xl border border-dashed border-[#D8D0C2] bg-[#FAF8F2] p-8 text-center text-xs text-[#6B756F]">
                      这里还没有记录。点进城市地图点亮去过的地方，或在「我的手账」贴一张照片就会汇总到这里。
                    </div>
                  );
                }
                return list.map((item) => (
                  <article
                    key={item.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      item.kind === "restaurant"
                        ? "border-[#EED7C8] bg-gradient-to-br from-[#FEF6F0] to-[#FFFDFB]"
                        : "border-[#D1E2D9] bg-gradient-to-br from-[#F2F9F5] to-[#FFFDFB]"
                    }`}
                  >
                    <div className={item.photos.length > 1 ? "space-y-2.5" : "flex gap-3"}>
                      {item.photos.length === 1 && item.photos[0] && (
                        <button
                          type="button"
                          onClick={() => setLightboxPhoto(item.photos[0])}
                          title="点击放大查看"
                          className="group relative h-20 w-26 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-white bg-[#EFEAE0] shadow-2xs"
                        >
                          <img
                            src={item.photos[0].src}
                            alt={item.photos[0].title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          <span className="absolute bottom-1 left-1 rounded-full bg-[#1C3830]/75 px-1.5 py-0.2 text-[8.5px] font-medium text-white backdrop-blur-xs">
                            {item.photos[0].label}
                          </span>
                        </button>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.2 text-[9.5px] font-semibold ${
                                item.kind === "restaurant"
                                  ? "bg-[#FBEBE2] text-[#B34D30]"
                                  : "bg-[#E4F2EB] text-[#1E5A4B]"
                              }`}
                            >
                              {item.city}
                            </span>
                            <h3 className="font-editorial truncate text-sm font-bold text-[#1D322A]">
                              {item.name}
                            </h3>
                            {item.photos.length > 1 && (
                              <span className="shrink-0 rounded-full border border-[#DDD5C7] bg-white/90 px-1.5 py-0.2 text-[9px] font-medium text-[#5A6761]">
                                {item.photos.length} 张
                              </span>
                            )}
                            {item.isUser && (
                              <span className="shrink-0 rounded bg-[#244D43] px-1.5 py-0.2 text-[9px] font-medium text-white">
                                自记
                              </span>
                            )}
                          </div>
                          {item.rating !== null && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-[10.5px] font-semibold text-[#B67B16]">
                              <Star className="h-3 w-3 fill-[#DC9D28] text-[#DC9D28]" />
                              {item.rating}.0
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[#7A847E]">{item.sub}</p>

                        {item.photos.length > 1 && (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            {item.photos.map((ph) => (
                              <button
                                key={ph.id}
                                type="button"
                                onClick={() => setLightboxPhoto(ph)}
                                title={`${ph.title} · 点击放大`}
                                className="group relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl border border-white bg-[#EFEAE0] shadow-2xs"
                              >
                                <img
                                  src={ph.src}
                                  alt={ph.title}
                                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                />
                                <span className="absolute bottom-1.5 left-1.5 rounded-full bg-[#1C3830]/78 px-2 py-0.5 text-[9px] font-medium text-white backdrop-blur-xs">
                                  {ph.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        <p className="font-editorial pt-0.5 text-[12px] leading-relaxed text-[#3B443F]">
                          “{item.note}”
                        </p>
                        {item.foxNote && (
                          <p className="text-[10.5px] text-[#2A6252]">
                            知伴小记：{item.foxNote}
                          </p>
                        )}
                        {item.demoCityId && (
                          <button
                            type="button"
                            onClick={() => {
                              const cid = item.demoCityId!;
                              const sid = item.spotId;
                              setDigestModal(null);
                              openDemoCity(cid, sid);
                            }}
                            className="inline-flex cursor-pointer items-center gap-0.5 pt-0.5 text-[10.5px] font-semibold text-[#245F50] hover:underline"
                          >
                            <MapPin className="h-3 w-3" />
                            在{item.city}地图定位 / 写新笔记 →
                          </button>
                        )}
                        {!item.demoCityId && item.realCityName && (
                          <button
                            type="button"
                            onClick={() => {
                              const targetCity = item.realCityName!;
                              setDigestModal(null);
                              openRealCity(targetCity);
                            }}
                            className="inline-flex cursor-pointer items-center gap-0.5 pt-0.5 text-[10.5px] font-semibold text-[#245F50] hover:underline"
                          >
                            <MapPin className="h-3 w-3" />
                            在{item.city}足迹档案查看 / 补传照片 →
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ));
              })()}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#EAE2D4] bg-[#FAF8F2] px-5 py-3 text-[11px]">
              <span className="text-[#6E7872]">
                想按天看贴纸和导出整页图？
              </span>
              <button
                type="button"
                onClick={() => {
                  setDigestModal(null);
                  setSection("journal");
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#244D43] px-3.5 py-1.5 font-semibold text-white hover:bg-[#1B3C34]"
              >
                <BookOpen className="h-3 w-3" />
                去我的手账 →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 示例合照大图预览弹窗 */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.title}
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/78 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            aria-label="关闭大图"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg overflow-hidden rounded-3xl bg-[#FFFDF8] p-2.5 shadow-2xl"
          >
            <img
              src={lightboxPhoto.src}
              alt={lightboxPhoto.title}
              className="max-h-[70vh] w-full rounded-2xl object-contain"
            />
            <div className="space-y-1 px-2 pt-3 pb-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#1E3B33]">
                  {lightboxPhoto.title}
                </p>
                <span className="shrink-0 text-[11px] text-[#7D8782]">
                  {lightboxPhoto.dateLabel}
                </span>
              </div>
              <p className="text-xs text-[#5E6A65]">{lightboxPhoto.caption}</p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
