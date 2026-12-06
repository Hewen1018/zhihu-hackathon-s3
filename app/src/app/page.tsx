"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Compass,
  Footprints,
  Loader2,
  MapPin,
  MessagesSquare,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useFoxCompanion } from "@/components/FoxCompanionProvider";
import { AboutSyncTripButton } from "@/components/AboutSyncTripButton";
import { SyncTripPrologue } from "@/components/SyncTripPrologue";

const PROLOGUE_SESSION_KEY = "synctrip_prologue_seen_v1";

export default function Cover() {
  const router = useRouter();
  const { say } = useFoxCompanion();
  const [startingDemo, setStartingDemo] = useState(false);
  // 新会话默认直接呈现深湖青序章（避免首帧闪烁浅色封面）；同会话已看过则自动收起
  const [prologueOpen, setPrologueOpen] = useState(true);

  useEffect(() => {
    try {
      const forceReplay = new URLSearchParams(window.location.search).get("intro") === "1";
      if (!forceReplay && window.sessionStorage.getItem(PROLOGUE_SESSION_KEY) === "1") {
        setPrologueOpen(false);
      }
    } catch {
      // sessionStorage 不可用时保持正常展示
    }
  }, []);

  function dismissPrologue() {
    try {
      window.sessionStorage.setItem(PROLOGUE_SESSION_KEY, "1");
    } catch {
      // ignore
    }
    setPrologueOpen(false);
  }

  function replayPrologue() {
    setPrologueOpen(true);
  }

  async function handleQuickDemo() {
    if (startingDemo) return;
    setStartingDemo(true);
    say("正在打开杭州 3 人独立试玩房。", "welcome", { speak: false });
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
      const data = (await res.json()) as { trip?: { id: string } };
      if (res.ok && data.trip?.id) {
        try {
          window.sessionStorage.setItem(PROLOGUE_SESSION_KEY, "1");
        } catch {
          // ignore
        }
        router.push(`/trip/${data.trip.id}?tab=plans`);
        return;
      }
    } catch {
      // fallback to /start
    }
    setStartingDemo(false);
    router.push("/start");
  }

  return (
    <>
      <SyncTripPrologue
        open={prologueOpen}
        startingDemo={startingDemo}
        onComplete={dismissPrologue}
        onStartDemo={() => void handleQuickDemo()}
      />
      <main className="bg-watercolor-paper flex min-h-[calc(100vh-5rem)] items-center justify-center px-4 py-10 sm:py-14">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        {/* 主水彩封面卡 */}
        <section className="relative overflow-hidden rounded-[32px] border border-[#1E4038]/15 bg-gradient-to-br from-[#244D43] via-[#20453C] to-[#17332C] p-7 text-[#FAF8F4] shadow-[0_20px_48px_rgba(23,51,44,0.2)] sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-14 h-56 w-56 rounded-full bg-[#E1D6AE]/16 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 left-1/4 h-48 w-48 rounded-full bg-[#E07A5F]/14 blur-3xl"
          />

          <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-md space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="inline-flex items-center gap-2 rounded-full border border-[#E6DCB8]/30 bg-white/8 px-3 py-1 text-[11px] font-semibold tracking-[0.16em] text-[#EFE5C4] uppercase">
                  SYNCTRIP · 双层陪伴
                </p>
                <AboutSyncTripButton variant="dark" label="了解产品" />
                <button
                  type="button"
                  onClick={replayPrologue}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/20 bg-white/6 px-2.5 py-1 text-[11px] font-medium text-[#DFECE6] backdrop-blur-xs transition hover:bg-white/16"
                >
                  <Sparkles className="h-3 w-3 text-[#EFE5C4]" />
                  重看序章
                </button>
              </div>
              <div className="space-y-2">
                <h1 className="font-editorial text-4xl font-bold tracking-tight sm:text-5xl">
                  知伴
                </h1>
                <p className="text-lg font-medium text-[#EEF4F1] sm:text-xl">
                  朋友结伴「防绝交」，懂分寸的 AI 陪伴助手
                </p>
              </div>
              <p className="text-xs leading-relaxed text-[#D8E5DF] sm:text-sm">
                接住说不出口的小顾虑，让这趟同行尽兴不散场。
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Link
                  href="/start"
                  onClick={() =>
                    say("你好，我是知伴。这次打算去哪儿？", "welcome", {
                      speak: false,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-[#FAF8F4] px-5 py-3 text-sm font-semibold text-[#1B3A32] shadow-sm transition hover:bg-[#F0EAE0]"
                >
                  <Compass className="h-4 w-4" />
                  开始发起行程
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  disabled={startingDemo}
                  onClick={() => void handleQuickDemo()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E6DCB8]/45 bg-white/10 px-4 py-3 text-xs font-semibold text-[#F6F0DC] backdrop-blur-xs transition hover:bg-white/18 disabled:opacity-60 sm:text-sm"
                >
                  {startingDemo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current" />
                  )}
                  {startingDemo ? "正在开房..." : "30 秒单人试玩"}
                </button>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-center sm:flex-col">
              <div className="relative flex h-36 w-36 items-center justify-center rounded-[28px] border border-white/15 bg-white/10 p-3 backdrop-blur-xs sm:h-44 sm:w-44">
                <img
                  src="/mascot/v7-poses/01_welcome.png"
                  alt="知伴小雪狐插画"
                  className="h-full w-full object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.22)] select-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 三项核心亮点条 */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            {
              Icon: ShieldCheck,
              title: "私密底线保密",
              desc: "预算上限、步数与忌口互相不可见，只体现在路线安排里。",
            },
            {
              Icon: RefreshCw,
              title: "途中平滑改期",
              desc: "下雨或走累时锁定已过天数，给出双备选公开商量。",
            },
            {
              Icon: MapPin,
              title: "地图到站点亮",
              desc: "串联酒店、餐厅与车费，打卡留存本地照片与足迹。",
            },
          ].map(({ Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-[22px] border border-[#E4DDD0] bg-[#FFFDF8]/95 p-4 shadow-[0_4px_16px_rgba(30,64,56,0.04)]"
            >
              <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F3EE] text-[#1E4F42]">
                <Icon className="h-4 w-4" />
              </div>
              <h2 className="font-editorial mt-2.5 text-sm font-bold text-[#1E3B33]">
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5E6A65]">
                {desc}
              </p>
            </div>
          ))}
        </section>

        {/* 快捷入口行（产品背景与知乎互补说明已统一收进顶部「了解产品」弹窗，首页保持轻盈） */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[#3A5148]">
          <Link
            href="/community"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DC] bg-[#FFFDF8] px-4 py-2 shadow-2xs transition hover:border-[#244D43]/40 hover:bg-[#F1F6F3]"
          >
            <MessagesSquare className="h-3.5 w-3.5 text-[#2E7D6F]" />
            逛逛旅行社区
          </Link>
          <Link
            href="/history"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DC] bg-[#FFFDF8] px-4 py-2 shadow-2xs transition hover:border-[#244D43]/40 hover:bg-[#F1F6F3]"
          >
            <Footprints className="h-3.5 w-3.5 text-[#C26A4A]" />
            查看旅行足迹
          </Link>
        </div>
      </div>
      </main>
    </>
  );
}
