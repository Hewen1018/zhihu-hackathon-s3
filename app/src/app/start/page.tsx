"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BedDouble,
  KeyRound,
  UserPlus,
} from "lucide-react";
import { useFoxCompanion } from "@/components/FoxCompanionProvider";
import { TravelLoadingBanner } from "@/components/TravelLoadingBanner";
import {
  HANGZHOU_HOTELS,
  HANGZHOU_STAY_ZONES,
  isHangzhouCity,
} from "@/lib/hangzhouLodging";
import type { TripLodgingStatus } from "@/lib/types";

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
  const [hotelStatus, setHotelStatus] = useState<TripLodgingStatus>("unbooked");
  const [hotelId, setHotelId] = useState<string>("hz-ht-hubin");
  const [customHotelName, setCustomHotelName] = useState<string>("");
  const [customZoneId, setCustomZoneId] = useState<string>("hz-zone-hubin");
  const [loading, setLoading] = useState<"demo" | "custom" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 刚进首页：② 小狐狸从顶部卡片上沿探出半个脑袋扒边看着你
  useEffect(() => {
    const timer = window.setTimeout(() => {
      stageAt({
        mode: "top_perch",
        el: heroRef.current,
        mood: "idle",
        text: "这次想去哪儿？先选个地方，朋友们可以稍后加入。",
        speak: true,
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
              hotelStatus === "booked" &&
              (!isHangzhouCity(city) || hotelId === "custom")
                ? customHotelName.trim()
                : "",
            zoneId:
              hotelStatus === "booked" &&
              isHangzhouCity(city) &&
              hotelId === "custom"
                ? customZoneId
                : "hz-zone-hubin",
            nights: Math.max(1, days > 1 ? days - 1 : 1),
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
          <h1 className="text-2xl font-bold">发起一趟旅行</h1>
          <p className="mt-2 text-sm">先定个地方，再邀请朋友一起商量。</p>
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
            steps={["创建小队房间", "生成专属邀请链接", "准备填写"]}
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

            {/* 行前住宿询问：建队时即可选，进入问卷与方案页后也可随时修改 */}
            <div className="rounded-2xl border border-[#E5DFD3] bg-[#FAF8F4] p-3.5 space-y-2.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#242B28]">
                <BedDouble className="h-3.5 w-3.5 text-[#8F5D19]" />
                这趟旅行，酒店订好了吗？
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setHotelStatus("unbooked")}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition ${
                    hotelStatus === "unbooked"
                      ? "border-[#2E7D6F] bg-[#EEF7F4] font-semibold text-[#1E544A]"
                      : "border-[#E5DFD3] bg-white text-[#5C6662] hover:border-[#C5C0B2]"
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
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition ${
                    hotelStatus === "booked"
                      ? "border-[#8F5D19] bg-[#FDF6EA] font-semibold text-[#6F4812]"
                      : "border-[#E5DFD3] bg-white text-[#5C6662] hover:border-[#C5C0B2]"
                  }`}
                >
                  已订好酒店
                  <span className="mt-0.5 block text-[10px] font-normal text-[#68746D]">
                    按住处标附近景点与地铁/打车费
                  </span>
                </button>
              </div>

              {hotelStatus === "booked" &&
                (isHangzhouCity(city) ? (
                  <div className="space-y-2 pt-0.5">
                    <select
                      aria-label="选择已预订的杭州酒店"
                      value={hotelId}
                      onChange={(e) => setHotelId(e.target.value)}
                      className="w-full rounded-xl border border-[#DDD6C7] bg-white px-3 py-2 text-xs text-[#242B28] focus:border-[#8F5D19] focus:outline-none"
                    >
                      {HANGZHOU_HOTELS.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}（{h.zone}）
                        </option>
                      ))}
                      <option value="custom">其他酒店（手动输入）</option>
                    </select>
                    {hotelId === "custom" && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          maxLength={48}
                          value={customHotelName}
                          onChange={(e) => setCustomHotelName(e.target.value)}
                          placeholder="输入酒店名称（选填）"
                          className="rounded-xl border border-[#DDD6C7] bg-white px-3 py-2 text-xs text-[#242B28] focus:border-[#8F5D19] focus:outline-none"
                        />
                        <select
                          aria-label="选择杭州酒店所在片区"
                          value={customZoneId}
                          onChange={(e) => setCustomZoneId(e.target.value)}
                          className="rounded-xl border border-[#DDD6C7] bg-white px-3 py-2 text-xs text-[#242B28] focus:border-[#8F5D19] focus:outline-none"
                        >
                          {HANGZHOU_STAY_ZONES.map((z) => (
                            <option key={z.id} value={z.id}>
                              {z.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                ) : (
                  <input
                    type="text"
                    maxLength={48}
                    value={customHotelName}
                    onChange={(e) => setCustomHotelName(e.target.value)}
                    placeholder={`填写${city.trim() || "目的地"}酒店名或所在片区（选填）`}
                    className="w-full rounded-xl border border-[#DDD6C7] bg-white px-3 py-2 text-xs text-[#242B28] focus:border-[#8F5D19] focus:outline-none"
                  />
                ))}
            </div>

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
