"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Compass,
  KeyRound,
  Lock,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { useFoxCompanion } from "@/components/FoxCompanionProvider";
import { TravelLoadingBanner } from "@/components/TravelLoadingBanner";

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
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  );
  const [loading, setLoading] = useState<"demo" | "custom" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 刚进首页：② 小狐狸从顶部卡片上沿探出半个脑袋扒边看着你
  useEffect(() => {
    const timer = window.setTimeout(() => {
      stageAt({
        mode: "top_perch",
        el: heroRef.current,
        mood: "idle",
        text: "嗨！建个小队把邀请链接发给朋友，大家的顾虑我都锁在各自的保密树洞里。",
        speak: false,
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [stageAt]);

  function handlePrimaryBtnEnter() {
    setButtonHovered(true);
    if (stageModeRef.current !== "button_sit") {
      stageAt({
        mode: "button_sit",
        el: createBtnRef.current,
        mood: "welcome",
        text: `建好队就能复制链接发给另外 ${Math.max(1, expectedCount - 1)} 位朋友啦！`,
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
      text: "悄悄探头看看……你们这趟打算去哪座城市玩几天、几个人一起呀？",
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
      text: `好嘞，露营车发车！这就帮你们建一趟去${city.trim()}的 ${expectedCount} 人小队！`,
      speak: true,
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
        }),
      });
      const data = (await res.json()) as {
        trip?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "创建行程失败");
      }
      router.push(`/trip/${data.trip.id}`);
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
      text: "绿皮小火车发车！帮你开一间全新的独立试玩房，体验三方隐私协商！",
      speak: true,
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
      router.push(`/trip/${data.trip.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "启动试玩失败");
      setLoading(null);
    }
  }

  const inviteOthersCount = Math.max(1, expectedCount - 1);

  return (
    <main className="min-h-screen px-4 pt-28 pb-32 sm:pt-32">
      <div className="mx-auto max-w-xl space-y-6">
        {/* 头部介绍卡片（上方留白给知伴②顶部趴边） */}
        <section
          ref={heroRef}
          className="rounded-3xl border border-[#E5DFD3] bg-white p-6 shadow-sm"
        >
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3F0] px-2.5 py-0.5 text-xs font-medium text-[#2E7D6F]">
              <Compass className="h-3.5 w-3.5" />
              知伴 · SyncTrip · 朋友出游防绝交协作助手
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#242B28] sm:text-2xl">
              跟朋友结伴出游，先悄悄把顾虑告诉我
            </h1>
            <p className="text-sm leading-relaxed text-[#5C6662]">
              发起小队并把邀请链接发给同行朋友。每个人只在自己的手机或浏览器里私下填写预算、体力与忌口，彼此完全不可见；知伴帮你综合成都不累、不勉强的共同方案。
            </p>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2.5 text-xs text-[#5C6662]">
            <div className="rounded-2xl bg-[#FAF8F4] p-3 border border-[#EFEAE0]">
              <Lock className="h-4 w-4 text-[#2E7D6F] mb-1" />
              <div className="font-semibold text-[#242B28]">各自填各自</div>
              <div className="mt-0.5">只看进度不泄密</div>
            </div>
            <div className="rounded-2xl bg-[#FAF8F4] p-3 border border-[#EFEAE0]">
              <Users className="h-4 w-4 text-[#E07A5F] mb-1" />
              <div className="font-semibold text-[#242B28]">底线一票否决</div>
              <div className="mt-0.5">步行与忌口真生效</div>
            </div>
            <div className="rounded-2xl bg-[#FAF8F4] p-3 border border-[#EFEAE0]">
              <Sparkles className="h-4 w-4 text-[#2E7D6F] mb-1" />
              <div className="font-semibold text-[#242B28]">途中锁天微调</div>
              <div className="mt-0.5">改前看差异不扫兴</div>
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
                : `知伴露营车发车！正在创建「${city.trim()}」${expectedCount} 人专属小队...`
            }
            steps={["创建小队房间", "生成专属邀请链接", "开启各自保密树洞"]}
          />
        )}

        {/* 主入口：真实多人建队（由发起人建队 -> 复制邀请链接发给朋友独立加入！） */}
        <section
          ref={customCardRef}
          onFocusCapture={handleCustomCardInteract}
          onPointerDown={handleCustomCardInteract}
          className="rounded-3xl border border-[#2E7D6F]/30 bg-gradient-to-br from-[#F0F8F5] via-white to-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2E7D6F]">
            <UserPlus className="h-4 w-4" />
            发起真实多人小队（可发链接给朋友独立打开加入）
          </div>
          <h2 className="mt-1 text-lg font-bold text-[#242B28]">
            建一趟你们的新行程
          </h2>
          <p className="mt-1 pr-20 sm:pr-24 text-xs leading-relaxed text-[#5C6662]">
            只需填好目的地、日期、天数与总人数，建队后立刻拿到专属邀请链接发给朋友，每个人都在自己页面独立填写。
          </p>

          <form onSubmit={handleCreateCustom} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#5C6662] mb-1.5">
                  目的地城市
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="例如：杭州、成都、苏州"
                  className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#242B28] focus:border-[#2E7D6F] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C6662] mb-1.5">
                  你的称呼（发起人）
                </label>
                <input
                  type="text"
                  value={organizerName}
                  onChange={(e) => setOrganizerName(e.target.value)}
                  placeholder="例如：小A / 阿杰"
                  maxLength={20}
                  className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#242B28] focus:border-[#2E7D6F] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C6662] mb-1.5">
                  出发日期
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-2.5 py-2.5 text-xs sm:text-sm text-[#242B28] focus:border-[#2E7D6F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C6662] mb-1.5">
                  游玩天数
                </label>
                <select
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#242B28] focus:border-[#2E7D6F] focus:bg-white focus:outline-none"
                >
                  <option value={1}>1 天</option>
                  <option value={2}>2 天</option>
                  <option value={3}>3 天</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C6662] mb-1.5">
                  小队总人数
                </label>
                <select
                  value={expectedCount}
                  onChange={(e) => setExpectedCount(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#242B28] focus:border-[#2E7D6F] focus:bg-white focus:outline-none"
                >
                  <option value={2}>2 人</option>
                  <option value={3}>3 人</option>
                  <option value={4}>4 人</option>
                  <option value={5}>5 人</option>
                </select>
              </div>
            </div>

            <p className="rounded-xl bg-[#EEF7F4] px-3 py-2 text-xs text-[#256C5F] font-medium">
              当前共 {expectedCount} 人：含你在内，建队后还可邀请{" "}
              <span className="font-bold">{inviteOthersCount}</span> 位朋友通过链接加入。
            </p>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#5C6662] mb-1.5">
                <KeyRound className="h-3.5 w-3.5 text-[#2E7D6F]" />
                设置小队口令（选填，推荐设置以防陌生人误点链接占位）
              </label>
              <input
                type="text"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="例如：西湖见 / 1205（留空则仅凭链接即可加入）"
                maxLength={24}
                className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#242B28] focus:border-[#2E7D6F] focus:bg-white focus:outline-none"
              />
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
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2E7D6F] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#25665A] disabled:opacity-60 cursor-pointer"
            >
              {loading === "custom"
                ? "正在建队并生成邀请链接..."
                : `创建${city.trim() || "新"} ${expectedCount} 人小队并获取邀请链接`}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </section>

        {/* 次入口：单人多视角快速试玩（每次独立房间，且首页绝不剧透任何角色的私密答案！） */}
        <section className="rounded-3xl border border-[#E5DFD3] bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <span className="inline-block rounded-full bg-[#FAF4E8] border border-[#E6DAC4] px-2.5 py-0.5 text-[11px] font-semibold text-[#8C5332]">
                单人快速试玩 · 独立进度
              </span>
              <h2 className="text-sm font-bold text-[#242B28]">
                暂时只有你一个人？开一间杭州 3 人独立试玩房
              </h2>
              <p className="text-xs leading-relaxed text-[#5C6662]">
                每次试玩都会生成独立房间，互不干扰。进入后可自由切换三位朋友及陌生人视角，亲眼验证各自底线保密且能左右最终路线（这里不提前剧透任何角色的私密输入）。
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartDemo}
              disabled={loading !== null}
              className="shrink-0 rounded-2xl border border-[#2E7D6F] bg-white px-4 py-2.5 text-xs font-semibold text-[#2E7D6F] transition hover:bg-[#EEF7F4] disabled:opacity-60 cursor-pointer"
            >
              {loading === "demo" ? "开启试玩房..." : "开启独立试玩"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
