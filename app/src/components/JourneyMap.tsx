"use client";
import { useEffect, useState } from "react";
import { CityAtlas } from "./CityAtlas";
import type { PlanOption, PublicTripView } from "@/lib/types";

function clock(value: string) {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}
import { mapLandmark } from "./mapLandmark";
export function JourneyMap({
  plan,
  trip,
}: {
  plan: PlanOption;
  trip: PublicTripView;
}) {
  const [dayNo, setDay] = useState<number | null>(null),
    [now, setNow] = useState<Date | null>(null),
    [focus, setFocus] = useState<number | null>(null);
  const [cap, setCap] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  const local = now
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: trip.timezone || "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(now)
    : "";
  const today =
    Math.round(
      (Date.parse(local.slice(0, 10)) - Date.parse(trip.startDate)) / 86400000,
    ) + 1;
  const day = plan.days.find((d) => d.day === (dayNo ?? today)) ?? plan.days[0];
  if (!day?.stops.length) return null;
  const stops = day.stops,
    times = stops.map((s) => (s.time.match(/\d{2}:\d{2}/g) ?? []).map(clock));
  const live =
    trip.status === "in_trip" &&
    trip.activePlanId === plan.id &&
    !trip.finishedAt &&
    today === day.day;
  const minute = live ? clock(local.slice(-5)) : -1;
  const at = times.findIndex(([a, b]) => minute >= a && minute < (b ?? a + 1));
  const leg = times.findIndex(
    ([, end], i) =>
      end !== undefined && minute >= end && minute < times[i + 1]?.[0],
  );
  const travelFraction =
    leg < 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            (minute - times[leg][1]) / (times[leg + 1][0] - times[leg][1]),
          ),
        );
  const sel = Math.min(
    focus ?? (at >= 0 ? at : leg >= 0 ? leg : 0),
    stops.length - 1,
  );
  const pts = stops.map((_, i) => ({ x: i % 2 ? 237 : 78, y: 59 + i * 62 }));
  const height = pts.at(-1)!.y + 39;
  const current = stops[sel];
  const next = stops[sel + 1];
  const checkout = new Date(trip.startDate + "T00:00:00Z");
  checkout.setUTCDate(checkout.getUTCDate() + trip.days - 1);
  const hotelSearch =
    "https://www.booking.com/searchresults.zh-cn.html?" +
    new URLSearchParams({
      ss: trip.city,
      checkin: trip.startDate,
      checkout: Number.isFinite(checkout.getTime())
        ? checkout.toISOString().slice(0, 10)
        : "",
      group_adults: String(trip.expectedCount),
      group_children: "0",
      no_rooms: "1",
      selected_currency: "CNY",
    });
  const routeSearch = next
    ? "https://api.map.baidu.com/direction?" +
      new URLSearchParams({
        origin: current.poiName ?? current.name.split(/[（(/→]/)[0],
        destination: next.poiName ?? next.name.split(/[（(/→]/)[0],
        region: trip.city,
        mode: "transit",
        output: "html",
        src: "SyncTrip",
      })
    : null;
  async function lookup(kind: "transit" | "hotel") {
    setBusy(true);
    setNote("");
    try {
      const r = await fetch("/api/trips/" + trip.id + "/logistics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-member-id": trip.actorMemberId,
        },
        body: JSON.stringify({
          kind,
          plan: plan.id,
          day: day.day,
          index: sel,
          cap: Number(cap),
        }),
      });
      if (!r.ok) throw Error();
      const x = await r.json();
      setNote(
        x.note +
          (x.source
            ? " · " +
              x.source +
              " · " +
              new Date(x.checkedAt).toLocaleTimeString("zh-CN")
            : ""),
      );
    } catch {
      setNote("查询失败，请稍后再试。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-2xl border border-[#c7d6c7] bg-[#fbfaf2] p-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <strong>{trip.city} · 行程小地图</strong>
        <div>
          {plan.days.map((d) => (
            <button
              type="button"
              key={d.day}
              disabled={busy}
              aria-pressed={d.day === day.day}
              onClick={() => {
                setDay(d.day);
                setFocus(null);
                setNote("");
              }}
              className={
                d.day === day.day
                  ? "rounded-full bg-[#286957] px-3 py-1 text-xs text-white"
                  : "px-2 text-xs"
              }
            >
              第{d.day}天
            </button>
          ))}
        </div>
      </header>
      <CityAtlas
        key={trip.id + "-" + plan.id + "-" + day.day}
        trip={trip}
        planId={plan.id}
        day={day}
        selected={sel}
        select={(i) => {
          setFocus(i);
          setNote("");
        }}
        active={at}
        leg={leg}
        fraction={travelFraction}
      />
      <details className="text-sm">
        <summary className="cursor-pointer">按顺序看全天安排</summary>
        <svg
          viewBox={`0 0 320 ${height}`}
          className="mx-auto block w-full max-w-sm rounded-xl bg-[#e9eedb]"
          style={{ maxHeight: 420 }}
          aria-label="按站点顺序绘制的路线示意"
        >
          <defs>
            <pattern
              id={"grid-" + plan.id + "-" + day.day}
              width="48"
              height="26"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M0 13L24 0l24 13-24 13z"
                fill="none"
                stroke="#cdd8be"
                strokeWidth=".65"
              />
            </pattern>
          </defs>
          <rect
            width="320"
            height={height}
            fill={`url(#grid-${plan.id}-${day.day})`}
          />
          {stops.some((s) => /湖|河|船|溪|堤/.test(s.name)) && (
            <g aria-hidden="true">
              <path
                d={`M-12 1 Q54 38 29 ${height * 0.28} T35 ${height * 0.63} Q62 ${height * 0.85} 32 ${height} H-12Z`}
                fill="#9fc9c1"
                stroke="#cad7ac"
                strokeWidth="4"
              />
              {pts.map((p, i) => (
                <path
                  key={i}
                  d={`M3 ${p.y}q5 3 11 0m-8 6q4 2 9 0`}
                  stroke="#d8e9dc"
                  fill="none"
                />
              ))}
              <image
                href="/mascot/v7-travel/boat_full.png"
                x="0"
                y={height * 0.55}
                width="31"
                height="26"
              />
            </g>
          )}
          {pts.map((p, i) => (
            <g key={i}>
              <ellipse cx={p.x} cy={p.y + 5} rx="43" ry="12" fill="#cfdbc3" />
              {[0, 1, 2].map((k) => (
                <g
                  key={k}
                  transform={`translate(${i % 2 ? 30 + k * 13 : 260 + k * 12} ${p.y - 20 + (k % 2) * 11})`}
                >
                  <ellipse rx="8" ry="3" fill="#c4d3b6" />
                  <path d="M0 0v-13" stroke="#886a50" strokeWidth="3" />
                  <ellipse
                    cy="-13"
                    rx="6"
                    ry="10"
                    fill={k % 2 ? "#779a7a" : "#a3bb8c"}
                  />
                </g>
              ))}
            </g>
          ))}
          {pts.slice(1).map((p, i) => {
            const a = pts[i];
            const path = `M${a.x} ${a.y} C${a.x} ${a.y + 36} ${p.x} ${p.y - 36} ${p.x} ${p.y}`;
            return (
              <g key={i}>
                <path d={path} stroke="#c9b99d" strokeWidth="12" fill="none" />
                <path
                  d={path}
                  stroke={leg === i ? "#e2944c" : "#fff4d8"}
                  strokeWidth="8"
                  fill="none"
                />
                <path
                  d={path}
                  stroke="#bda078"
                  strokeDasharray="4 5"
                  fill="none"
                />
                {leg === i && (
                  <image
                    href="/mascot/v7-travel/bus_full.png"
                    x={a.x + (p.x - a.x) * travelFraction - 15}
                    y={a.y + (p.y - a.y) * travelFraction - 21}
                    width="32"
                    height="30"
                  />
                )}
              </g>
            );
          })}
          {pts.map((p, i) => (
            <g
              key={stops[i].id}
              role="button"
              tabIndex={0}
              aria-label={stops[i].name}
              onKeyDown={(e) => {
                if (!busy && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  setFocus(i);
                  setNote("");
                }
              }}
              onClick={() => {
                if (!busy) {
                  setFocus(i);
                  setNote("");
                }
              }}
              transform={`translate(${p.x} ${p.y})`}
              style={{ cursor: "pointer" }}
            >
              {at === i && (
                <ellipse
                  rx="36"
                  ry="12"
                  fill="#efbf70"
                  className="motion-safe:animate-pulse"
                />
              )}
              {mapLandmark(stops[i].name, stops[i].category)}
              {at === i && (
                <g transform="translate(22,-18)">
                  <circle r="8" fill="#c65d32" stroke="white" strokeWidth="2" />
                  <circle r="2.5" fill="white" />
                </g>
              )}
              <rect
                x="-55"
                y="10"
                width="110"
                height="19"
                rx="9"
                fill={i === sel ? "#295f51" : "#fffaf0"}
              />
              <text
                textAnchor="middle"
                y="23"
                fontSize="10"
                fill={i === sel ? "white" : "#31483a"}
              >
                {i + 1} · {stops[i].name.slice(0, 8)}
              </text>
            </g>
          ))}
        </svg>
        <p className="text-xs text-[#55685b]">
          {at >= 0
            ? "按计划正在游玩：" + stops[at].name
            : leg >= 0
              ? "按计划正在转场：" +
                stops[leg].name +
                " → " +
                stops[leg + 1].name
              : "当日路线示意"}{" "}
          · 非实际定位
        </p>
      </details>
      <details className="border-t pt-2 text-xs">
        <summary className="cursor-pointer font-semibold">
          更多交通与房价查询
        </summary>
        <nav className="my-3 flex flex-wrap gap-3 text-[#286957]">
          {routeSearch && (
            <a target="_blank" rel="noreferrer" href={routeSearch}>
              在百度地图核对起终点和换乘 ↗
            </a>
          )}
          {trip.days > 1 && (
            <a target="_blank" rel="noreferrer" href={hotelSearch}>
              按本队日期和人数查实际房价 ↗
            </a>
          )}
        </nav>
        <label className="mt-3 block">
          本次查询的全队预算上限（元）
          <input
            type="number"
            min="1"
            value={cap}
            disabled={busy}
            onChange={(e) => {
              setCap(e.target.value);
              setNote("");
            }}
            className="ml-2 w-20 rounded border p-1"
          />
        </label>
        <p className="my-2 text-stone-600">
          交通按这一段全队总额查询；住宿按全队同住一间、整个住宿期总额查询。
        </p>
        <div className="flex gap-4">
          {sel < stops.length - 1 && (
            <button
              disabled={busy || !(+cap > 0)}
              className="text-teal-800 underline disabled:opacity-50"
              onClick={() => lookup("transit")}
            >
              查到下一站的公共交通
            </button>
          )}
          {trip.days > 1 && (
            <button
              disabled={busy || !(+cap > 0)}
              className="text-teal-800 underline disabled:opacity-50"
              onClick={() => lookup("hotel")}
            >
              查路线附近的酒店
            </button>
          )}
        </div>
        <p role="status" className="mt-1">
          {busy ? "正在核对…" : note}
        </p>
      </details>
    </section>
  );
}
