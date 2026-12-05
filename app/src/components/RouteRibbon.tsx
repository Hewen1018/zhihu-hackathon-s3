"use client";
import { useEffect, useMemo, useState } from "react";
import type { PlanOption, PublicTripView } from "@/lib/types";

/**
 * 旅行地图（折线示意版）
 * - 不按真实地理坐标投影，只把一天里的站点按顺序排成一条蛇形折线，
 *   表达"先去哪、再去哪"的顺序关系，整齐好看，不会出现贴图错位。
 * - 每两站之间显示该段的公共交通方式（坐几路、几站、怎么换乘），
 *   数据来自 /api/trips/[id]/atlas 的 journey 查询。
 * - 队伍当前位置按行程时间推算：在景点时停在圆点上，在路上时沿折线移动。
 */

type LegInfo = {
  mode: string;
  minutes: number;
  cost: number;
  walk: number;
  loading: boolean;
  error?: string;
};

function clock(v: string) {
  const m = v.match(/(\d{1,2}):(\d{2})/);
  return m ? +m[1] * 60 + +m[2] : -1;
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
  const stops = useMemo(
    () => (day?.stops ?? []).filter((s) => s.category !== "rest"),
    [day],
  );
  const [legs, setLegs] = useState<Record<number, LegInfo>>({});

  // 逐段向后端查公交走法；按天缓存，避免重复请求（搜索类额度有限）
  useEffect(() => {
    let alive = true;
    setLegs({});
    (async () => {
      for (let i = 1; i < stops.length; i++) {
        if (!alive) return;
        setLegs((p) => ({ ...p, [i]: { ...(p[i] ?? {}), mode: "", minutes: 0, cost: 0, walk: 0, loading: true } }));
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
                loading: false,
              },
            }));
          } else {
            setLegs((p) => ({ ...p, [i]: { mode: "", minutes: 0, cost: 0, walk: 0, loading: false, error: d.error || "没查到走法" } }));
          }
        } catch {
          if (!alive) return;
          setLegs((p) => ({ ...p, [i]: { mode: "", minutes: 0, cost: 0, walk: 0, loading: false, error: "查询失败" } }));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [trip.id, plan.id, dayNo, stops.length]);

  // 当前队伍位置：live 时按本地时间判断在第几个景点 / 第几段路上
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(id);
  }, []);
  const live = trip.status === "in_trip" && trip.activePlanId === plan.id && !trip.finishedAt;
  const nowMin = live && now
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
    (t, i) => i < stops.length - 1 && nowMin > t.end && nowMin < times[i + 1].start,
  );

  if (!stops.length)
    return <p className="rounded-xl bg-[#f4f2df] p-4 text-sm">这一天还没有安排地点。</p>;

  // 蛇形布局：每行 2 个点，左→右，右行下一排再右→左，自然折回
  const perRow = 2;
  const rowH = 128;
  const colX = [92, 268];
  const pos = stops.map((_, i) => {
    const row = Math.floor(i / perRow);
    const inRow = i % perRow;
    const x = row % 2 === 0 ? colX[inRow] : colX[perRow - 1 - inRow];
    return { x, y: 70 + row * rowH };
  });
  const rows = Math.ceil(stops.length / perRow);
  const svgH = 70 + (rows - 1) * rowH + 70;

  const catIcon = (c: string) =>
    c === "meal" ? "🍜" : c === "indoor" ? "🏛️" : c === "sight" ? "📸" : "📍";

  return (
    <div className="space-y-3">
      {/* 天数切换 */}
      <div className="flex flex-wrap gap-1.5">
        {plan.days.map((d) => (
          <button
            key={d.day}
            onClick={() => setDayNo(d.day)}
            className={
              d.day === dayNo
                ? "rounded-full bg-[#286957] px-3.5 py-1 text-xs font-semibold text-white"
                : "rounded-full border border-[#cdd8be] px-3.5 py-1 text-xs text-[#4a5a4c]"
            }
          >
            第 {d.day} 天
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#d6ceac] bg-gradient-to-b from-[#fbf7e6] to-[#f3efd8]">
        <div className="flex items-center gap-2 border-b border-[#e3dcc0] bg-[#f2ecd6] px-3 py-2 text-sm font-bold text-[#3f6a52]">
          📍 {trip.city} · 第 {dayNo} 天 · {day?.theme ?? "行程路线"}
        </div>

        <svg viewBox={`0 0 360 ${svgH}`} className="block w-full" role="img" aria-label="当天路线折线示意图">
          {/* 折线连接 */}
          {pos.map((p, i) => {
            if (i === 0) return null;
            const a = pos[i - 1];
            const mid = { x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 };
            const leg = legs[i];
            const highlight = onLeg === i - 1;
            return (
              <g key={`seg-${i}`}>
                <path
                  d={`M${a.x} ${a.y} Q${mid.x} ${mid.y} ${p.x} ${p.y}`}
                  fill="none"
                  stroke={highlight ? "#df8a43" : "#b7ca8e"}
                  strokeWidth={highlight ? 4 : 3}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
                {/* 段间交通标签 */}
                <g transform={`translate(${mid.x} ${mid.y})`}>
                  <rect x="-70" y="-14" width="140" height="28" rx="9" fill="#ffffff" stroke="#e0d8bb" />
                  <text x="0" y="-2" textAnchor="middle" fontSize="9" fontWeight="700" fill="#3f6a52">
                    {leg?.loading ? "查询交通中…" : leg?.error ? "交通待定" : (leg?.mode ? leg.mode.slice(0, 16) : "—")}
                  </text>
                  <text x="0" y="9" textAnchor="middle" fontSize="8" fill="#7a8570">
                    {leg && !leg.loading && !leg.error && leg.minutes > 0
                      ? `约 ${leg.minutes} 分钟 · ¥${leg.cost.toFixed(0)} · 步行 ${leg.walk} 米`
                      : ""}
                  </text>
                </g>
                {/* 在路上：小巴士沿这段移动 */}
                {highlight && (
                  <image href="/mascot/v7-travel/bus_full.png" x={mid.x - 12} y={mid.y - 30} width="24" height="22" />
                )}
              </g>
            );
          })}

          {/* 站点圆点 */}
          {pos.map((p, i) => {
            const s = stops[i];
            const here = atStop === i;
            return (
              <g key={`stop-${i}`} transform={`translate(${p.x} ${p.y})`}>
                {here && <circle r="30" fill="#eebf68" opacity="0.5" className="motion-safe:animate-pulse" />}
                <circle r="22" fill={here ? "#2e7d6f" : "#fffdf5"} stroke={here ? "#1f5e50" : "#c6a97a"} strokeWidth="2.5" />
                <text x="0" y="6" textAnchor="middle" fontSize="18">{catIcon(s.category)}</text>
                {/* 序号 */}
                <circle cx="17" cy="-17" r="9" fill="#df8a43" />
                <text x="17" y="-13.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">{i + 1}</text>
                {/* 名称 */}
                <text x="0" y="40" textAnchor="middle" fontSize="10" fontWeight="700" fill="#2b4d43"
                  stroke="#fbf7e6" strokeWidth="3" paintOrder="stroke">
                  {s.name.length > 9 ? s.name.slice(0, 9) + "…" : s.name}
                </text>
                <text x="0" y="52" textAnchor="middle" fontSize="8" fill="#7a8570">
                  {(s.time.match(/\d{1,2}:\d{2}/) ?? [""])[0]}
                </text>
                {here && (
                  <g transform="translate(0 -40)">
                    <rect x="-26" y="-9" width="52" height="15" rx="7.5" fill="#286957" />
                    <text x="0" y="2" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fdfbf2">正在这里</text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        <p className="border-t border-[#e3dcc0] px-3 py-2 text-[11px] text-[#7a8570]">
          折线只表示游玩顺序，不代表真实方位；交通与耗时来自高德实时查询。
          {live ? "" : " 旅行开始后，队伍走到哪一步会在这里跟着动。"}
        </p>
      </div>
    </div>
  );
}
