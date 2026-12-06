"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bus,
  Car,
  Clock,
  Footprints,
  MapPin,
  Navigation,
  Sparkles,
} from "lucide-react";
import type { PlanOption, PublicTripView } from "@/lib/types";

/**
 * 随行路线折线与逐段交通指南（重构版）：
 * - 完整展示当天所有行程站点（不再省略下午或歇脚点）；
 * - 上方为轻盈水彩节点路线图（精巧圆点 + 流畅渐进折线 + 当前站呼吸光环 + 简洁耗时徽标）；
 * - 下方为独立展开的「全程逐段接驳指南」，完整展示线路名、上下车站、步行米数与预估费用，绝不挤压截断。
 */

type LegInfo = {
  mode: string;
  minutes: number;
  cost: number;
  walk: number;
  suggestLeave?: string;
  tip?: string;
  loading: boolean;
  error?: string;
};

function clock(v: string) {
  const m = v.match(/(\d{1,2}):(\d{2})/);
  return m ? +m[1] * 60 + +m[2] : -1;
}

function shortLabel(name: string, max = 10) {
  const clean = name.replace(/[（(].*?[)）]/g, "").trim() || name;
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

function catIcon(c: string) {
  if (c === "meal") return "🍜";
  if (c === "indoor") return "🏛️";
  if (c === "rest") return "🍵";
  if (c === "sight") return "📸";
  return "📍";
}

function catBadge(c: string) {
  if (c === "meal") return { text: "餐饮", cls: "bg-[#FCECE6] text-[#B5472E]" };
  if (c === "indoor") return { text: "室内", cls: "bg-[#E9F1FA] text-[#285A8B]" };
  if (c === "rest") return { text: "歇脚", cls: "bg-[#F4EFE0] text-[#7D5A1B]" };
  return { text: "景点", cls: "bg-[#E7F4EF] text-[#1F624D]" };
}

export function RouteRibbon({
  plan,
  trip,
}: {
  plan: PlanOption;
  trip: PublicTripView;
}) {
  const [dayNo, setDayNo] = useState(plan.days[0]?.day ?? 1);
  const day = plan.days.find((d) => d.day === dayNo) ?? plan.days[0];
  // 完整保留当天所有站点，不再偷偷过滤掉 rest 或下午站点
  const stops = useMemo(() => day?.stops ?? [], [day]);
  const [legs, setLegs] = useState<Record<number, LegInfo>>({});
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  // 逐段向后端查高德实时交通（步行 / 公交地铁 / 打车兜底）
  useEffect(() => {
    let alive = true;
    setLegs({});
    setSelectedIdx(null);
    (async () => {
      for (let i = 1; i < stops.length; i++) {
        if (!alive) return;
        setLegs((p) => ({
          ...p,
          [i]: { mode: "", minutes: 0, cost: 0, walk: 0, loading: true },
        }));
        try {
          const r = await fetch(`/api/trips/${trip.id}/atlas`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(trip.mode === "demo"
                ? { "x-member-id": trip.actorMemberId }
                : {}),
            },
            body: JSON.stringify({
              action: "journey",
              plan: plan.id,
              day: dayNo,
              index: i,
              fromIndex: i - 1,
              fromHotel: false,
              buffer: 10,
            }),
          });
          const d = await r.json();
          if (!alive) return;
          if (d.leg) {
            setLegs((p) => ({
              ...p,
              [i]: {
                mode: d.leg.mode,
                minutes: d.leg.minutes,
                cost: d.leg.cost,
                walk: d.leg.walk,
                suggestLeave: d.suggestLeave,
                tip: d.tip,
                loading: false,
              },
            }));
          } else {
            setLegs((p) => ({
              ...p,
              [i]: {
                mode: "",
                minutes: 0,
                cost: 0,
                walk: 0,
                loading: false,
                error: d.error || "现场按导航直达",
              },
            }));
          }
        } catch {
          if (!alive) return;
          setLegs((p) => ({
            ...p,
            [i]: {
              mode: "",
              minutes: 0,
              cost: 0,
              walk: 0,
              loading: false,
              error: "实时查询超时，可出发前复核",
            },
          }));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [trip.id, trip.mode, trip.actorMemberId, plan.id, dayNo, stops]);

  // 当前队伍位置
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(id);
  }, []);

  const live =
    trip.status === "in_trip" && trip.activePlanId === plan.id && !trip.finishedAt;
  const nowMin =
    live && now
      ? (() => {
          const s = new Intl.DateTimeFormat("sv-SE", {
            timeZone: trip.timezone || "Asia/Shanghai",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          }).format(now);
          return clock(s);
        })()
      : -1;

  const times = stops.map((s) => {
    const all = (s.time.match(/\d{1,2}:\d{2}/g) ?? []).map(clock);
    return { start: all[0] ?? -1, end: all[all.length - 1] ?? -1 };
  });
  const atStop = times.findIndex((t) => nowMin >= t.start && nowMin <= t.end);
  const onLeg = times.findIndex(
    (t, i) => i < stops.length - 1 && nowMin > t.end && nowMin < times[i + 1].start
  );

  if (!stops.length) {
    return (
      <p className="rounded-2xl border border-[#E3DCC6] bg-[#FAF7EE] p-5 text-sm text-[#5A6660]">
        这一天还没有安排地点。
      </p>
    );
  }

  // 更舒展的横向节点布局：每行最多 3 个精巧节点（小圆点 r=14），视觉清爽不拥挤
  const perRow = stops.length <= 2 ? 2 : 3;
  const svgW = 560;
  const colX =
    perRow === 2 ? [155, 405] : [96, 280, 464];
  const rowH = 128;
  const topPad = 58;
  const pos = stops.map((_, i) => {
    const row = Math.floor(i / perRow);
    const inRow = i % perRow;
    const x = row % 2 === 0 ? colX[inRow] : colX[perRow - 1 - inRow];
    return { x, y: topPad + row * rowH };
  });
  const rows = Math.ceil(stops.length / perRow);
  const svgH = topPad + (rows - 1) * rowH + 62;

  const hasLiveLegs = Object.values(legs).some(
    (l) => !l.loading && !l.error && l.minutes > 0
  );

  return (
    <div className="space-y-4">
      {/* 顶部天数切换 + 站点计数 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {plan.days.map((d) => (
            <button
              key={d.day}
              type="button"
              onClick={() => setDayNo(d.day)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                d.day === dayNo
                  ? "bg-[#244D43] text-white shadow-[0_4px_12px_rgba(36,77,67,0.2)]"
                  : "border border-[#D5DDCF] bg-white text-[#4A5A52] hover:border-[#2E7D6F]"
              }`}
            >
              第 {d.day} 天（{d.stops.length} 站）
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EFE2] px-3 py-1 text-[11px] font-medium text-[#5C665E]">
          <Sparkles size={11} className="text-[#C77D32]" />
          点击上方圆点可定位对应接驳段
        </span>
      </div>

      {/* 一、水彩手账路线折线图（精巧小圆点 + 柔光动效 + 简洁耗时徽标） */}
      <motion.div
        key={`${plan.id}-d${dayNo}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative overflow-hidden rounded-[26px] border border-[#DFD7BF] bg-gradient-to-br from-[#FDFBF3] via-[#FAF6E8] to-[#EEF5EF] shadow-[0_10px_28px_rgba(36,77,67,0.06)]"
      >
        {/* 柔和背景光斑 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-10 h-36 w-36 rounded-full bg-[#C9E3D7]/35 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 -left-8 h-32 w-32 rounded-full bg-[#F7DEC4]/35 blur-2xl"
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E0C9] bg-[#F6F0DC]/80 px-4 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#254B40] sm:text-sm">
            <MapPin size={14} className="text-[#D47448]" />
            <span>
              {trip.city} · 第 {dayNo} 天 · {day?.theme ?? "当日路线"}
            </span>
          </div>
          <span className="rounded-full bg-white/85 px-2.5 py-0.5 text-[10.5px] font-medium text-[#5A6760]">
            共 {stops.length} 站 · {Math.max(0, stops.length - 1)} 段行程
          </span>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="relative z-10 block w-full select-none"
          role="img"
          aria-label="当天完整行程路线示意图"
        >
          <defs>
            <linearGradient id="ribbonStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6AA48E" />
              <stop offset="55%" stopColor="#8DB892" />
              <stop offset="100%" stopColor="#E09457" />
            </linearGradient>
          </defs>

          {/* 折线与轻盈耗时小徽标 */}
          {pos.map((p, i) => {
            if (i === 0) return null;
            const a = pos[i - 1];
            const isVertical = Math.abs(a.x - p.x) < 1;
            const ctrlX = isVertical ? a.x + 28 : (a.x + p.x) / 2;
            const ctrlY = isVertical ? (a.y + p.y) / 2 : a.y - 16;
            const mid = {
              x: isVertical ? a.x + 16 : (a.x + p.x) / 2,
              y: isVertical ? (a.y + p.y) / 2 + 4 : a.y - 11,
            };
            const leg = legs[i];
            const highlight = onLeg === i - 1 || selectedIdx === i;
            const chipText = leg?.loading
              ? "计算中…"
              : leg && !leg.error && leg.minutes > 0
                ? `${leg.minutes}分`
                : "顺路";

            return (
              <g key={`seg-${i}`}>
                <motion.path
                  initial={{ pathLength: 0, opacity: 0.25 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.65, delay: i * 0.12 }}
                  d={`M${a.x} ${a.y} Q${ctrlX} ${ctrlY} ${p.x} ${p.y}`}
                  fill="none"
                  stroke={highlight ? "#DF8342" : "url(#ribbonStroke)"}
                  strokeWidth={highlight ? 3.5 : 2.5}
                  strokeDasharray="5 5"
                  strokeLinecap="round"
                />
                {/* 仅放精巧耗时小胶囊，完整线路在下方卡片展示，绝不截断 */}
                <g
                  transform={`translate(${mid.x} ${mid.y})`}
                  className="cursor-pointer"
                  onClick={() => setSelectedIdx(i)}
                >
                  <rect
                    x="-22"
                    y="-9"
                    width="44"
                    height="18"
                    rx="9"
                    fill={highlight ? "#244D43" : "#FFFFFF"}
                    stroke={highlight ? "#244D43" : "#D9D2B8"}
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill={highlight ? "#FFFFFF" : "#3E6255"}
                  >
                    {chipText}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 精巧站点圆点（缩小半径为 14px，留足呼吸感） */}
          {pos.map((p, i) => {
            const s = stops[i];
            const here = atStop === i;
            const picked = selectedIdx === i;
            const isMeal = s.category === "meal";
            const strokeColor = here
              ? "#1F5E50"
              : picked
                ? "#DF8342"
                : isMeal
                  ? "#D97553"
                  : "#3A7A68";

            return (
              <g
                key={`stop-${s.id}-${i}`}
                transform={`translate(${p.x} ${p.y})`}
                className="cursor-pointer"
                onClick={() => setSelectedIdx(i === 0 ? 1 : i)}
              >
                {here && (
                  <circle
                    r="23"
                    fill="#E9BF6A"
                    opacity="0.38"
                    className="motion-safe:animate-ping"
                  />
                )}
                {(here || picked) && (
                  <circle
                    r="19"
                    fill={here ? "#E9BF6A" : "#FCE6D4"}
                    opacity="0.55"
                  />
                )}
                <circle
                  r="14.5"
                  fill={here ? "#244D43" : "#FFFDF8"}
                  stroke={strokeColor}
                  strokeWidth="2.2"
                />
                <text x="0" y="4.5" textAnchor="middle" fontSize="12.5">
                  {catIcon(s.category)}
                </text>
                {/* 精巧角标序号 */}
                <circle cx="12" cy="-12" r="7" fill={isMeal ? "#D97553" : "#2E7D6F"} />
                <text
                  x="12"
                  y="-9.2"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  {i + 1}
                </text>
                {/* 站名与时间 */}
                <text
                  x="0"
                  y="30"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#223D35"
                  stroke="#FAF6E8"
                  strokeWidth="3"
                  paintOrder="stroke"
                >
                  {shortLabel(s.poiName || s.name, 9)}
                </text>
                <text x="0" y="42" textAnchor="middle" fontSize="8.5" fill="#748078">
                  {(s.time.match(/\d{1,2}:\d{2}/) ?? [""])[0]}
                </text>
                {here && (
                  <g transform="translate(0 -29)">
                    <rect x="-22" y="-8" width="44" height="14" rx="7" fill="#244D43" />
                    <text
                      x="0"
                      y="1.8"
                      textAnchor="middle"
                      fontSize="8"
                      fontWeight="700"
                      fill="#FAF8F2"
                    >
                      当前站点
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </motion.div>

      {/* 二、独立「全程逐段接驳指南」（完整展示每段交通方式，绝不截断、不压圆点） */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#1E3B33] sm:text-sm">
            <Navigation size={14} className="text-[#2E7D6F]" />
            第 {dayNo} 天逐段接驳详情（共 {Math.max(0, stops.length - 1)} 段）
          </h3>
          <span className="text-[11px] text-[#738079]">
            {hasLiveLegs
              ? "实时步行 / 公交地铁 / 打车方案已更新"
              : "正在结合站点位置估算段间走法"}
          </span>
        </div>

        <AnimatePresence mode="popLayout">
          {stops.slice(1).map((toStop, idx) => {
            const segIdx = idx + 1;
            const fromStop = stops[idx];
            const leg = legs[segIdx];
            const isSelected = selectedIdx === segIdx || onLeg === idx;
            const isWalk = Boolean(leg?.mode && leg.mode.includes("步行"));
            const isTaxi = Boolean(leg?.mode && leg.mode.includes("打车"));
            const fromBadge = catBadge(fromStop.category);
            const toBadge = catBadge(toStop.category);

            return (
              <motion.article
                key={`${dayNo}-leg-${fromStop.id}-${toStop.id}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25, delay: idx * 0.06 }}
                onClick={() => setSelectedIdx(segIdx)}
                className={`cursor-pointer rounded-2xl border p-3.5 transition sm:p-4 ${
                  isSelected
                    ? "border-[#DF8342] bg-[#FFF9F2] shadow-[0_8px_20px_rgba(223,131,66,0.12)]"
                    : "border-[#E3DDD0] bg-white/95 hover:border-[#BFD3C9] hover:shadow-xs"
                }`}
              >
                {/* 起终点标题行 */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#244D43] text-[10px] font-bold text-white">
                    {segIdx}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${fromBadge.cls}`}>
                    {fromBadge.text}
                  </span>
                  <span className="font-semibold text-[#22342E]">
                    {shortLabel(fromStop.poiName || fromStop.name, 14)}
                  </span>
                  <span className="px-1 text-[#9BA59F]">→</span>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#D97553] text-[10px] font-bold text-white">
                    {segIdx + 1}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${toBadge.cls}`}>
                    {toBadge.text}
                  </span>
                  <span className="font-semibold text-[#22342E]">
                    {shortLabel(toStop.poiName || toStop.name, 14)}
                  </span>
                  <span className="ml-auto text-[11px] text-[#7A8680]">
                    {fromStop.time.split("-")[0]?.trim()} → {toStop.time.split("-")[0]?.trim()}
                  </span>
                </div>

                {/* 完整交通方式主体（手机窄屏纵向分层排版：上行完整线路文字，下行指标胶囊，绝不挤压成竖排单字） */}
                <div className="mt-2.5 flex flex-col gap-2 rounded-xl bg-[#F7F5EE] px-3 py-2.5">
                  <div className="flex w-full items-start gap-2">
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-[#2E7D6F] shadow-2xs">
                      {isTaxi ? (
                        <Car size={13} />
                      ) : isWalk ? (
                        <Footprints size={13} />
                      ) : (
                        <Bus size={13} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-xs leading-relaxed font-semibold text-[#213B33]">
                        {leg?.loading
                          ? "正在查询高德实时公交与步行方案…"
                          : leg?.error
                            ? leg.error
                            : leg?.mode || "同片区顺路前往"}
                      </p>
                      {leg?.suggestLeave && !leg.error && (
                        <p className="mt-0.5 text-[11px] leading-snug text-[#66746D]">
                          建议 {leg.suggestLeave} 左右出发，预留约 10 分钟候车/找路余量
                        </p>
                      )}
                    </div>
                  </div>

                  {leg && !leg.loading && !leg.error && leg.minutes > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-8 text-[11px] font-semibold">
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[#244D43] shadow-2xs">
                        <Clock size={11} />
                        约 {leg.minutes} 分钟
                      </span>
                      {leg.walk > 0 && (
                        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[#586860] shadow-2xs">
                          步行 {leg.walk}m
                        </span>
                      )}
                      {leg.cost > 0 && (
                        <span className="shrink-0 rounded-full bg-[#FCEEE7] px-2.5 py-1 text-[#B5472E]">
                          约 ¥{leg.cost.toFixed(0)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>
      </div>

      <p className="px-1 text-[11px] leading-relaxed text-[#7A857E]">
        说明：上方折线展示当日完整先后顺序，下方逐段展示高德实时步行/公交/打车估算；出发前请以手机实时导航路况为准。
      </p>
    </div>
  );
}
