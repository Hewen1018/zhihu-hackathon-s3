"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BedDouble,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Play,
  UserPlus,
} from "lucide-react";
import { AboutSyncTripButton } from "@/components/AboutSyncTripButton";
import { useFoxCompanion } from "@/components/FoxCompanionProvider";
import { HotelSearchPicker } from "@/components/HotelSearchPicker";
import { TravelLoadingBanner } from "@/components/TravelLoadingBanner";
import {
  SEED_COMMUNITY_POSTS,
  resolveCommunityPhotoUrl,
  type CommunityPostPublic,
} from "@/lib/community";
import { isHangzhouCity } from "@/lib/hangzhouLodging";
import type { RoomSharingPreference, TripLodgingStatus } from "@/lib/types";

const QUICK_DESTINATIONS = [
  {
    city: "杭州",
    days: 2,
    badge: "主推演示",
    note: "西湖平路 · 运河慢逛",
    cover: "/demo-photos/hz-baidi.webp",
  },
  {
    city: "哈尔滨",
    days: 3,
    badge: "北国冰雪",
    note: "中央大街 · 暖屋美食",
    cover: "/demo-photos/hrb-snow.webp",
  },
  {
    city: "四川",
    days: 3,
    badge: "巴蜀松弛",
    note: "成都茶馆 · 川西风光",
    cover: "/demo-photos/sc-chengdu.webp",
  },
  {
    city: "广州",
    days: 2,
    badge: "岭南早茶",
    note: "珠江夜景 · 骑楼老街",
    cover: "/demo-photos/gz-canton.webp",
  },
  {
    city: "厦门",
    days: 2,
    badge: "东南看海",
    note: "环岛日落 · 节奏舒缓",
    cover: "/demo-photos/xm-xiamen.webp",
  },
] as const;

interface PreviewPost {
  id: string;
  city: string;
  placeName: string;
  content: string;
  authorName: string;
  photo: string | null;
  isExample: boolean;
}

const INITIAL_PREVIEW_POSTS: PreviewPost[] = SEED_COMMUNITY_POSTS.slice(
  0,
  2
).map((p) => ({
  id: p.id,
  city: p.city,
  placeName: p.placeName,
  content: p.content,
  authorName: p.authorName,
  photo: p.photos[0] ?? null,
  isExample: true,
}));

export default function HomePage() {
  const router = useRouter();
  const { stageAt, setButtonHovered, stageMode } = useFoxCompanion();
  const heroRef = useRef<HTMLElement | null>(null);
  const createBtnRef = useRef<HTMLButtonElement | null>(null);
  const customCardRef = useRef<HTMLElement | null>(null);
  const stageModeRef = useRef(stageMode);
  stageModeRef.current = stageMode;

  const [city, setCity] = useState("杭州");
  const [days, setDays] = useState(2);
  const [expectedCount, setExpectedCount] = useState(3);
  const [organizerName, setOrganizerName] = useState("小A");
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  );
  const [hotelStatus, setHotelStatus] = useState<TripLodgingStatus>("unbooked");
  const [roomSharing, setRoomSharing] =
    useState<RoomSharingPreference>("same_gender_share");
  const [maleCount, setMaleCount] = useState<number>(1);
  const [hotelId, setHotelId] = useState<string>("hz-ht-hubin");
  const [customHotelName, setCustomHotelName] = useState<string>("");
  const [customHotelLon, setCustomHotelLon] = useState<number | null>(null);
  const [customHotelLat, setCustomHotelLat] = useState<number | null>(null);
  const [customHotelAddress, setCustomHotelAddress] = useState<string>("");
  const [customZoneId, setCustomZoneId] = useState<string>("hz-zone-hubin");
  const [loading, setLoading] = useState<"demo" | "custom" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewPosts, setPreviewPosts] = useState<PreviewPost[]>(
    INITIAL_PREVIEW_POSTS
  );

  // 支持从社区等页面通过 ?city=... 自动填入目的地
  useEffect(() => {
    try {
      const paramCity = new URLSearchParams(window.location.search).get("city");
      if (paramCity && paramCity.trim()) {
        const clean = paramCity.trim().slice(0, 20);
        setCity(clean);
        const match = QUICK_DESTINATIONS.find((d) => d.city === clean);
        if (match) setDays(match.days);
      }
    } catch {
      // ignore
    }
  }, []);

  // 刚进首页：小雪狐从顶部横幅上沿探头（静默，不自动吵闹）
  useEffect(() => {
    const timer = window.setTimeout(() => {
      stageAt({
        mode: "top_perch",
        el: heroRef.current,
        mood: "idle",
        text: "这次想去哪儿？先选个地方，朋友们可以稍后加入。",
        speak: false,
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [stageAt]);

  // 轻拉社区最新 2 条分享用于底部预览卡
  useEffect(() => {
    let active = true;
    fetch("/api/community")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { posts?: CommunityPostPublic[] } | null) => {
        if (!active || !data?.posts?.length) return;
        setPreviewPosts(
          data.posts.slice(0, 2).map((p) => ({
            id: p.id,
            city: p.city,
            placeName: p.placeName,
            content: p.content,
            authorName: p.authorName,
            photo: p.photos[0] ?? null,
            isExample: p.isExample,
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function handlePrimaryBtnEnter() {
    setButtonHovered(true);
    if (stageModeRef.current !== "button_sit") {
      stageAt({
        mode: "button_sit",
        el: createBtnRef.current,
        mood: "welcome",
        text: `建好队就能复制链接发给另外 ${Math.max(1, expectedCount - 1)} 位朋友。`,
        speak: false,
      });
    }
  }

  function handlePrimaryBtnLeave() {
    setButtonHovered(false);
  }

  function handleCustomCardInteract() {
    if (stageModeRef.current === "side_peek") return;
    stageAt({
      mode: "side_peek",
      el: customCardRef.current,
      mood: "idle",
      text: "人数算上你自己。",
      speak: false,
    });
  }

  async function handleCreateCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!city.trim()) {
      setError("请填写想去的目的地城市");
      return;
    }
    if (!organizerName.trim()) {
      setError("请填写你的称呼，方便朋友们认出是谁发起的");
      return;
    }
    setLoading("custom");
    setError(null);
    setButtonHovered(false);
    stageAt({
      mode: "floating",
      el: customCardRef.current,
      mood: "present",
      text: `去${city.trim()}，${expectedCount} 个人。正在准备邀请链接。`,
      speak: false,
    });
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preset: "custom",
          city: city.trim(),
          days,
          expectedCount,
          startDate,
          organizerName: organizerName.trim(),
          passcode: passcode.trim() || null,
          lodging: {
            status: hotelStatus,
            hotelId:
              hotelStatus === "booked"
                ? isHangzhouCity(city)
                  ? hotelId
                  : "custom"
                : null,
            hotelName:
              hotelStatus === "booked"
                ? customHotelName.trim()
                : "",
            hotelLon: hotelStatus === "booked" ? customHotelLon : null,
            hotelLat: hotelStatus === "booked" ? customHotelLat : null,
            hotelAddress: hotelStatus === "booked" ? customHotelAddress : "",
            zoneId:
              hotelStatus === "booked" &&
              isHangzhouCity(city) &&
              hotelId === "custom"
                ? customZoneId
                : "hz-zone-hubin",
            nights: Math.max(1, days > 1 ? days - 1 : 1),
            roomSharing,
            maleCount:
              roomSharing === "mixed_split"
                ? Math.min(maleCount, expectedCount)
                : undefined,
            femaleCount:
              roomSharing === "mixed_split"
                ? Math.max(0, expectedCount - Math.min(maleCount, expectedCount))
                : undefined,
          },
        }),
      });
      const data = (await res.json()) as {
        trip?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "创建行程失败");
      }
      router.push(`/trip/${data.trip.id}?tab=plans`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建行程失败");
      setLoading(null);
    }
  }

  async function handleStartDemo() {
    setLoading("demo");
    setError(null);
    stageAt({
      mode: "floating",
      el: heroRef.current,
      mood: "present",
      text: "我们去杭州看看。",
      speak: false,
    });
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preset: "hz-demo",
          prefillAll: true,
          isolated: true,
        }),
      });
      const data = (await res.json()) as {
        trip?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "创建试玩房间失败");
      }
      router.push(`/trip/${data.trip.id}?tab=plans`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "启动试玩失败");
      setLoading(null);
    }
  }

  const inviteOthersCount = Math.max(1, expectedCount - 1);

  return (
    <main className="bg-watercolor-paper min-h-screen px-4 pt-24 pb-32 sm:pt-28">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* 1. 精简顶部横幅（上方留白给知伴顶部趴边） */}
        <section
          ref={heroRef}
          className="relative overflow-hidden rounded-[28px] border border-[#E3DBD0] bg-gradient-to-br from-[#FBF8F1] via-[#FFFDF9] to-[#ECF5F0] px-6 py-5 text-[#1D352D] shadow-[0_10px_28px_rgba(36,77,67,0.06)] sm:px-7 sm:py-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-12 h-52 w-52 rounded-full bg-[#C8E2D6]/40 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 left-1/4 h-44 w-44 rounded-full bg-[#FADBC6]/38 blur-3xl"
          />

          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="max-w-md space-y-2.5">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[#3B6D5F] uppercase">
                SYNCTRIP · 知伴同行
              </p>
              <h1 className="font-editorial text-[24px] leading-[1.2] font-bold tracking-tight text-[#1B332B] sm:text-[30px]">
                发起一趟合拍的结伴旅行
              </h1>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleStartDemo}
                  disabled={loading !== null}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#244D43] px-4 py-2 text-xs font-semibold text-[#FAF8F4] shadow-[0_6px_16px_rgba(36,77,67,0.18)] transition hover:bg-[#1B3C34] disabled:opacity-60"
                >
                  <Play className="h-3 w-3 fill-current" />
                  {loading === "demo"
                    ? "正在开启试玩房..."
                    : "30 秒单人试玩 →"}
                </button>
                <AboutSyncTripButton label="关于知伴" />
              </div>
            </div>

            <div className="hidden shrink-0 sm:block">
              <img
                src="/mascot/v7-travel/bus_full.png"
                alt="知伴水彩露营车插画"
                className="pointer-events-none h-24 w-auto object-contain drop-shadow-[0_8px_16px_rgba(36,77,67,0.12)] select-none"
              />
            </div>
          </div>
        </section>

        {/* 旅行载入动效 */}
        {loading && (
          <TravelLoadingBanner
            variant={loading === "demo" ? "train" : "bus"}
            message={
              loading === "demo"
                ? "绿皮小火车发车，正在开辟全新的独立单人试玩房..."
                : `知伴露营车发车，正在创建「${city.trim()}」${expectedCount} 人专属小队...`
            }
            steps={["创建小队房间", "生成专属邀请链接", "准备填写"]}
          />
        )}

        {/* 2. 主表单卡：发起真实多人小队（放最前面，进页就能直接建队） */}
        <section
          ref={customCardRef}
          onFocusCapture={handleCustomCardInteract}
          onPointerDown={handleCustomCardInteract}
          className="rounded-[28px] border border-[#D4DFD8] bg-[#FFFDF8] p-5 shadow-[0_8px_28px_rgba(30,64,56,0.06)] sm:p-7"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#1B332B] sm:text-xl">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#E7F3EE] text-[#1F5447]">
                <UserPlus className="h-3.5 w-3.5" />
              </span>
              建一趟新行程
            </h2>
            <span className="text-[11px] text-[#7D8883]">
              可发链接给朋友私下填写
            </span>
          </div>

          <form onSubmit={handleCreateCustom} className="mt-4 space-y-4">
            {/* 城市 & 称呼 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#4D5A54]">
                  目的地城市
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="例如：杭州、成都、苏州"
                  className="w-full rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#242B28] transition focus:border-[#244D43] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#4D5A54]">
                  你的称呼（发起人）
                </label>
                <input
                  type="text"
                  value={organizerName}
                  onChange={(e) => setOrganizerName(e.target.value)}
                  placeholder="例如：小A / 阿远"
                  maxLength={20}
                  className="w-full rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#242B28] transition focus:border-[#244D43] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* 出发日期 + 天数胶囊 + 人数胶囊 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1.5 block text-xs font-medium text-[#4D5A54]">
                  出发日期
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] transition focus:border-[#244D43] focus:bg-white focus:outline-none sm:text-[13px]"
                />
              </div>

              <div className="sm:col-span-4">
                <span className="mb-1.5 block text-xs font-medium text-[#4D5A54]">
                  游玩天数
                </span>
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] p-1">
                  {[1, 2, 3].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      aria-pressed={days === d}
                      className={`cursor-pointer rounded-lg py-1.5 text-xs transition ${
                        days === d
                          ? "bg-[#244D43] font-semibold text-white shadow-xs"
                          : "font-medium text-[#586560] hover:bg-white/70"
                      }`}
                    >
                      {d}天
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-4">
                <span className="mb-1.5 block text-xs font-medium text-[#4D5A54]">
                  总人数
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] p-1">
                  {[2, 3, 4, 5].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setExpectedCount(cnt)}
                      aria-pressed={expectedCount === cnt}
                      className={`cursor-pointer rounded-lg py-1.5 text-xs transition ${
                        expectedCount === cnt
                          ? "bg-[#244D43] font-semibold text-white shadow-xs"
                          : "font-medium text-[#586560] hover:bg-white/70"
                      }`}
                    >
                      {cnt}人
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <p className="rounded-xl border border-[#D4E6DF] bg-[#EEF7F4] px-3.5 py-2 text-xs text-[#20594B]">
              当前共 <span className="font-semibold">{expectedCount}</span> 人：含你在内，建队后还可邀请{" "}
              <span className="font-semibold">{inviteOthersCount}</span> 位朋友通过链接加入。
            </p>

            {/* 行前住宿询问（保留已有可搜索/自定义酒店组件） */}
            <div className="space-y-2.5 rounded-2xl border border-[#E4DDD0] bg-[#F8F5EE]/90 p-3.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#2B3530]">
                <BedDouble className="h-3.5 w-3.5 text-[#8F5D19]" />
                这趟旅行，酒店订好了吗？
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setHotelStatus("unbooked")}
                  className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                    hotelStatus === "unbooked"
                      ? "border-[#244D43] bg-[#EAF4F0] font-semibold text-[#1B4A3E]"
                      : "border-[#E3DCD0] bg-white text-[#5C6662] hover:border-[#C5C0B2]"
                  }`}
                >
                  还没订酒店
                  <span className="mt-0.5 block text-[10px] font-normal text-[#68746D]">
                    出方案后按行程推荐并可跳转预订
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setHotelStatus("booked")}
                  className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                    hotelStatus === "booked"
                      ? "border-[#8F5D19] bg-[#FDF6EA] font-semibold text-[#6F4812]"
                      : "border-[#E3DCD0] bg-white text-[#5C6662] hover:border-[#C5C0B2]"
                  }`}
                >
                  已订好酒店
                  <span className="mt-0.5 block text-[10px] font-normal text-[#68746D]">
                    按住处联动附近餐厅与地铁/打车费
                  </span>
                </button>
              </div>

              {hotelStatus === "unbooked" && (
                <div className="space-y-2 rounded-xl border border-[#DFD8CA] bg-white/90 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-[#2B3530]">
                      小队分房方式（用于飞猪实时推荐房型与人均估算）
                    </span>
                    <span className="text-[10px] text-[#6B7771]">
                      当前 {expectedCount} 人
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "same_gender_share", label: "同性拼双床" },
                        { id: "mixed_split", label: "男女需分房" },
                        { id: "single_rooms", label: "每人单独一间" },
                      ] as Array<{ id: RoomSharingPreference; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setRoomSharing(opt.id);
                          if (opt.id === "mixed_split") {
                            setMaleCount((prev) =>
                              Math.max(1, Math.min(expectedCount - 1, prev || 1))
                            );
                          }
                        }}
                        className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                          roomSharing === opt.id
                            ? "border-[#244D43] bg-[#EAF4F0] text-[#1B4A3E]"
                            : "border-[#E3DCD0] bg-[#FAF8F4] text-[#5C6662] hover:border-[#C5C0B2]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {roomSharing === "mixed_split" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F7F4EC] px-2.5 py-2 text-[11px] text-[#3A4640]">
                      <div className="flex items-center gap-2">
                        <span>男生</span>
                        <button
                          type="button"
                          onClick={() => setMaleCount((v) => Math.max(0, v - 1))}
                          className="h-6 w-6 cursor-pointer rounded-md border border-[#D4CEC0] bg-white font-bold text-[#242B28]"
                        >
                          -
                        </button>
                        <span className="min-w-4 text-center font-semibold">
                          {Math.min(maleCount, expectedCount)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setMaleCount((v) => Math.min(expectedCount, v + 1))
                          }
                          className="h-6 w-6 cursor-pointer rounded-md border border-[#D4CEC0] bg-white font-bold text-[#242B28]"
                        >
                          +
                        </button>
                        <span>人</span>
                      </div>
                      <span className="font-medium text-[#244D43]">
                        女生 {Math.max(0, expectedCount - Math.min(maleCount, expectedCount))} 人
                      </span>
                    </div>
                  )}
                  <p className="text-[10.5px] leading-relaxed text-[#64706A]">
                    出方案后会结合全队私密预算、分房结构与想玩景点的地理位置，通过飞猪实时推送顺路酒店与分摊人均参考。
                  </p>
                </div>
              )}

              {hotelStatus === "booked" && (
                <div className="pt-0.5">
                  <HotelSearchPicker
                    compact
                    city={city}
                    hotelId={hotelId}
                    hotelName={customHotelName}
                    zoneId={customZoneId}
                    onChange={(next) => {
                      setHotelId(next.hotelId ?? "custom");
                      setCustomHotelName(next.hotelName);
                      setCustomHotelLon(next.hotelLon ?? null);
                      setCustomHotelLat(next.hotelLat ?? null);
                      setCustomHotelAddress(next.hotelAddress ?? "");
                      if (next.zoneId) setCustomZoneId(next.zoneId);
                    }}
                  />
                </div>
              )}
            </div>

            {/* 可折叠的小队口令（选填） */}
            <div className="rounded-2xl border border-dashed border-[#DFD8CA] bg-[#FAF8F4]/70 px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => setShowPasscode((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between text-xs font-medium text-[#52605A] hover:text-[#1E4038]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-[#2E7D6F]" />
                  设置小队口令（选填，防陌生人误点占位）
                  {passcode.trim() && (
                    <span className="rounded-full bg-[#E5F2EC] px-2 py-0.5 text-[10px] font-semibold text-[#1E5447]">
                      已设置
                    </span>
                  )}
                </span>
                {showPasscode ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {showPasscode && (
                <div className="mt-2.5">
                  <input
                    type="text"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="例如：西湖见 / 1205（留空则仅凭链接即可加入）"
                    maxLength={24}
                    className="w-full rounded-xl border border-[#DFD8CA] bg-white px-3.5 py-2 text-sm text-[#242B28] focus:border-[#244D43] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {error && (
              <p className="rounded-xl bg-[#FCECE6] px-3 py-2 text-xs text-[#B5472E]">
                {error}
              </p>
            )}

            <button
              ref={createBtnRef}
              type="submit"
              onMouseEnter={handlePrimaryBtnEnter}
              onMouseLeave={handlePrimaryBtnLeave}
              onFocus={handlePrimaryBtnEnter}
              onBlur={handlePrimaryBtnLeave}
              disabled={loading !== null}
              className="mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#244D43] px-5 py-3.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(36,77,67,0.22)] transition hover:bg-[#1C3D35] disabled:opacity-60"
            >
              {loading === "custom"
                ? "正在建队并生成邀请链接..."
                : `创建${city.trim() || "新"} ${expectedCount} 人小队并获取邀请链接`}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </section>

        {/* 3. 热门短途灵感（移至建队表单下方，点击自动填入并滚动回表单） */}
        <section aria-label="快捷选择目的地" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-editorial text-sm font-bold text-[#1E3B33]">
              热门短途灵感 · 点一下填入上方
            </h2>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1.5">
            {QUICK_DESTINATIONS.map((dest) => {
              const selected = city.trim() === dest.city;
              return (
                <button
                  key={dest.city}
                  type="button"
                  onClick={() => {
                    setCity(dest.city);
                    setDays(dest.days);
                    setError(null);
                    customCardRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }}
                  className={`group w-[148px] shrink-0 cursor-pointer overflow-hidden rounded-[22px] border bg-[#FFFDF9] p-1.5 pb-2.5 text-left transition ${
                    selected
                      ? "border-[#244D43] shadow-[0_8px_22px_rgba(36,77,67,0.14)] ring-1 ring-[#244D43]/25"
                      : "border-[#E3DCD0] shadow-[0_3px_12px_rgba(36,77,67,0.04)] hover:border-[#BFC9C2] hover:shadow-[0_6px_16px_rgba(36,77,67,0.08)]"
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[16px] bg-[#EDE8DD]">
                    <img
                      src={dest.cover}
                      alt={`${dest.city}风景`}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                    />
                    <span
                      className={`absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-xs ${
                        selected
                          ? "bg-[#244D43] text-white"
                          : "bg-white/88 text-[#244138]"
                      }`}
                    >
                      {dest.days}天
                    </span>
                  </div>
                  <div className="mt-2 px-1.5">
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="font-editorial text-[15px] font-bold text-[#1B332B]">
                        {dest.city}
                      </span>
                      <span className="text-[10px] font-medium text-[#8B6A3A]">
                        {dest.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[10.5px] text-[#66736D]">
                      {dest.note}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. 社区精选一瞥（直达 /community） */}
        <section className="rounded-[26px] border border-[#E4DDD0] bg-[#FFFDF8] p-5 shadow-[0_4px_18px_rgba(30,64,56,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-base font-bold text-[#1E3B33]">
              社区随记一瞥
            </h2>
            <Link
              href="/community"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EAF3EE] px-3 py-1.5 text-[11px] font-semibold text-[#1F5447] transition hover:bg-[#DCECE4]"
            >
              去社区看看
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {previewPosts.map((post) => (
              <Link
                key={post.id}
                href="/community"
                className="group block overflow-hidden rounded-2xl border border-[#EAE3D6] bg-[#FAF8F4]/90 transition hover:border-[#244D43]/35 hover:bg-white"
              >
                {post.photo && (
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#EFEAE0]">
                    <img
                      src={resolveCommunityPhotoUrl(post.photo)}
                      alt={`${post.placeName} 配图`}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                )}
                <div className="p-3.5">
                  <span className="block truncate text-xs font-semibold text-[#203D35]">
                    {post.city} · {post.placeName}
                  </span>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#5C6662]">
                    {post.content}
                  </p>
                  <div className="mt-2 flex items-center gap-1.5 text-[10px] text-[#848E89]">
                    <span>{post.authorName}</span>
                    {post.isExample && (
                      <span className="rounded bg-[#EFE9DC] px-1.5 py-0.5 text-[9.5px] text-[#7A6338]">
                        示例帖
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
