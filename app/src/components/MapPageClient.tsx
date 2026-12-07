"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, ChevronDown, CloudRain, Loader2, Map as MapIcon } from "lucide-react";
import { useFoxCompanion } from "./FoxCompanionProvider";
import { InteractivePlanMap } from "./InteractivePlanMap";
import { RouteRibbon } from "./RouteRibbon";
import type { PlanOption, PublicTripView } from "@/lib/types";

export interface MapTripOption {
  id: string;
  label: string;
}

interface MapPageClientProps {
  initialTrip: PublicTripView;
  plan: PlanOption;
  isConfirmed: boolean;
  tripOptions?: MapTripOption[];
}

export function MapPageClient({
  initialTrip,
  plan,
  isConfirmed,
  tripOptions = [],
}: MapPageClientProps) {
  const router = useRouter();
  const { say } = useFoxCompanion();
  const [trip, setTrip] = useState<PublicTripView>(initialTrip);
  const [mode, setMode] = useState<"atlas" | "ribbon">("atlas");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  // 进入或切换随行地图行程时，同步知伴当前所在城市上下文（绝不再“失忆”问这次打算去哪儿）
  useEffect(() => {
    say(
      `当前在${trip.city}${trip.days}日随行地图。点圆点可到站点亮，切「公交折线」能看每段具体怎么坐车。`,
      "idle",
      { speak: false }
    );
  }, [say, trip.id, trip.city, trip.days]);

  useEffect(() => {
    if (!switcherOpen) return;
    function handleOutside(ev: MouseEvent) {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(ev.target as Node)
      ) {
        setSwitcherOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [switcherOpen]);

  const currentTripLabel =
    tripOptions.find((o) => o.id === trip.id)?.label ??
    `${trip.city} ${trip.days}日`;

  const authHeaders = (): HeadersInit => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (trip.mode === "demo") {
      h["x-member-id"] = trip.actorMemberId;
    }
    return h;
  };

  async function toggleStop(stopKey: string) {
    const prev = trip.myVisitedStopKeys ?? [];
    const next = prev.includes(stopKey)
      ? prev.filter((k) => k !== stopKey)
      : [...prev, stopKey];
    setTrip((t) => ({ ...t, myVisitedStopKeys: next }));
    setBusyKey(stopKey);
    try {
      const res = await fetch(`/api/trips/${trip.id}/checkin`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ kind: "toggle_stop", stopKey }),
      });
      const data = (await res.json()) as { trip?: PublicTripView };
      if (res.ok && data.trip) setTrip(data.trip);
    } catch {
      setTrip((t) => ({ ...t, myVisitedStopKeys: prev }));
    } finally {
      setBusyKey(null);
    }
  }

  async function togglePrep(prepKey: string) {
    const prev = trip.myCheckedPrepKeys ?? [];
    const next = prev.includes(prepKey)
      ? prev.filter((k) => k !== prepKey)
      : [...prev, prepKey];
    setTrip((t) => ({ ...t, myCheckedPrepKeys: next }));
    setBusyKey(prepKey);
    try {
      const res = await fetch(`/api/trips/${trip.id}/checkin`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ kind: "toggle_prep", prepKey }),
      });
      const data = (await res.json()) as { trip?: PublicTripView };
      if (res.ok && data.trip) setTrip(data.trip);
    } catch {
      setTrip((t) => ({ ...t, myCheckedPrepKeys: prev }));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* 单层轻盈水彩顶栏：把 4 层套娃压缩为 1 行，让地图立刻占满首屏主角 */}
      <header className="relative z-20 flex flex-col gap-3 rounded-[24px] border border-[#E4DDD0]/90 bg-[#FFFDF9]/90 px-4 py-3.5 shadow-[0_6px_22px_rgba(36,77,67,0.05)] backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <img
            src="/mascot/v7-travel/bus_full.png"
            alt=""
            className="hidden h-9 w-auto shrink-0 object-contain select-none sm:block"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-editorial text-xl font-bold tracking-tight text-[#1D352D] sm:text-2xl">
                {trip.city} · 随行地图
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                  isConfirmed
                    ? "bg-[#E5F2EC] text-[#1E5648]"
                    : "bg-[#FBF0E6] text-[#A84D2E]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isConfirmed ? "bg-[#2E7D6F]" : "bg-[#E07A5F]"
                  }`}
                />
                {isConfirmed ? "已拍板" : "候选预览"}
              </span>
            </div>
          </div>

          {tripOptions.length > 1 && (
            <div ref={switcherRef} className="relative">
              <button
                id="map-trip-switcher"
                type="button"
                aria-label="切换行程"
                aria-haspopup="listbox"
                aria-expanded={switcherOpen}
                onClick={() => setSwitcherOpen((v) => !v)}
                className="inline-flex max-w-[260px] cursor-pointer items-center gap-1.5 rounded-full border border-[#DFD8C9] bg-[#F7F3EA] py-1 pr-2.5 pl-3 text-[11px] font-medium text-[#364740] transition hover:border-[#244D43]/40 hover:bg-white"
              >
                <span className="truncate">{currentTripLabel}</span>
                <ChevronDown
                  className={`h-3 w-3 shrink-0 text-[#64716B] transition-transform ${
                    switcherOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {switcherOpen && (
                <div
                  role="listbox"
                  aria-label="可切换的行程列表"
                  className="absolute left-0 z-30 mt-1.5 max-h-64 w-64 overflow-y-auto rounded-2xl border border-[#E2D9C9] bg-[#FFFDF9] p-1.5 shadow-[0_14px_34px_rgba(36,77,67,0.14)]"
                >
                  {tripOptions.map((opt) => {
                    const active = opt.id === trip.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setSwitcherOpen(false);
                          if (!active) {
                            router.push(
                              `/map?tripId=${encodeURIComponent(opt.id)}`
                            );
                          }
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[11.5px] transition ${
                          active
                            ? "bg-[#E9F4EF] font-semibold text-[#1E4F42]"
                            : "text-[#3B4B44] hover:bg-[#F5F1E8]"
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {active && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#2E7D6F]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <div className="inline-flex rounded-full border border-[#E2DACB] bg-[#F4EFE5] p-0.5 text-[11.5px]">
            <button
              type="button"
              onClick={() => setMode("atlas")}
              className={`cursor-pointer rounded-full px-3 py-1 font-medium transition ${
                mode === "atlas"
                  ? "bg-white font-semibold text-[#1D352D] shadow-xs"
                  : "text-[#626E68] hover:text-[#1D352D]"
              }`}
            >
              点亮地图
            </button>
            <button
              type="button"
              onClick={() => setMode("ribbon")}
              className={`cursor-pointer rounded-full px-3 py-1 font-medium transition ${
                mode === "ribbon"
                  ? "bg-white font-semibold text-[#1D352D] shadow-xs"
                  : "text-[#626E68] hover:text-[#1D352D]"
              }`}
            >
              公交折线
            </button>
          </div>

          {isConfirmed && (
            <Link
              href={`/trip/${trip.id}?tab=intrip&focus=replan`}
              title="走累了或遇雨想调整行程？发起全队公开双备选商量"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#EBCAB8] bg-[#FDF1EA] px-3 py-1.5 text-[11.5px] font-semibold text-[#A8492C] transition hover:bg-[#F9E2D5]"
            >
              <CloudRain className="h-3.5 w-3.5" />
              发起行程商量
            </Link>
          )}

          <Link
            href={`/trip/${trip.id}`}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#D3DED7] bg-[#EEF6F2] px-3 py-1.5 text-[11.5px] font-semibold text-[#1E4F42] transition hover:bg-[#244D43] hover:text-white"
          >
            回到房间
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {mode === "atlas" ? (
        <InteractivePlanMap
          trip={trip}
          plan={isConfirmed ? plan : undefined}
          allowPlanSwitch={!isConfirmed}
          compactHeader
          splitLayout
          onToggleStop={toggleStop}
          onTogglePrep={togglePrep}
          busyKey={busyKey}
        />
      ) : (
        <div className="mx-auto max-w-3xl">
          <RouteRibbon plan={plan} trip={trip} />
        </div>
      )}
    </div>
  );
}

/** 地图页空状态：一键生成独立杭州示例并直接展开水彩随行地图 */
export function MapEmptyDemoButton() {
  const router = useRouter();
  const { say } = useFoxCompanion();
  const [loading, setLoading] = useState(false);

  async function handleOpenDemoMap() {
    if (loading) return;
    setLoading(true);
    say("正在展开杭州 2 日示例随行地图，点圆点就能试着打卡点亮。", "welcome", {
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
          autoGenerate: true,
        }),
      });
      const data = (await res.json()) as { trip?: { id: string } };
      if (res.ok && data.trip?.id) {
        router.push(`/map?tripId=${data.trip.id}`);
        router.refresh();
        return;
      }
    } catch {
      // fallback below
    }
    setLoading(false);
    router.push("/start");
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={() => void handleOpenDemoMap()}
      className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#244D43] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1B3C34] disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <MapIcon className="h-3.5 w-3.5" />
      )}
      {loading ? "正在展开杭州地图..." : "看杭州示例地图"}
    </button>
  );
}
