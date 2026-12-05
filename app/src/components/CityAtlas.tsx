"use client";
import { useEffect, useState } from "react";
import gcoord from "gcoord";
import { AtlasTerrain, terrainKind } from "./AtlasArtwork";
import { mapLandmark } from "./mapLandmark";
import type { Atlas, MapPlace, JourneyLeg } from "@/lib/atlas";
import type { PublicTripView, DayPlan } from "@/lib/types";

type Props = {
  trip: PublicTripView;
  planId: string;
  day: DayPlan;
  selected: number;
  select: (i: number) => void;
  active: number;
  leg: number;
  fraction: number;
};
function xy(p: MapPlace) {
  return p.location.split(",").map(Number);
}
export function CityAtlas({
  trip,
  planId,
  day,
  selected,
  select,
  active,
  leg,
  fraction,
}: Props) {
  const [scene, setScene] = useState<Atlas | null>(null),
    [hotel, setHotel] = useState<MapPlace | null>(trip.bookedHotel ?? null);
  const [query, setQuery] = useState(""),
    [found, setFound] = useState<MapPlace[]>([]),
    [cap, setCap] = useState(""),
    [buffer, setBuffer] = useState(10);
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState(""),
    [route, setRoute] = useState<JourneyLeg | null>(null),
    [prices, setPrices] = useState<Record<string, string>>({}),
    [stayCap, setStayCap] = useState("");
  const [position, setPosition] = useState<{
      coords: number[];
      accuracy: number;
    } | null>(null),
    [locNote, setLocNote] = useState("");
  const [choice, setChoice] = useState<string | null>(null),
    [compared, setCompared] = useState(false),
    [sceneError, setSceneError] = useState(""),
    [retry, setRetry] = useState(0);
  const [includeMe, setIncludeMe] = useState(false);
  const [connections, setConnections] = useState<
    { index: number; leg?: JourneyLeg; notice: string }[]
  >([]);
  const endpoint = "/api/trips/" + trip.id + "/atlas";
  const params = JSON.stringify({ plan: planId, day: day.day });
  const member = trip.actorMemberId;
  async function call(fields: Record<string, unknown>) {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-member-id": member },
      body: JSON.stringify({ ...JSON.parse(params), ...fields }),
    });
    const data = await r.json();
    if (!r.ok || data.error) throw Error(data.error ?? "查询失败。");
    return data;
  }
  useEffect(() => {
    const ctrl = new AbortController();
    setSceneError("");
    setScene(null);
    fetch(endpoint, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", "x-member-id": member },
      body: JSON.stringify({ ...JSON.parse(params), action: "scene" }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (ctrl.signal.aborted) return;
        if (!Array.isArray(d.stops)) throw Error();
        setScene(d);
        setHotel(d.booked ?? null);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setSceneError("暂时没有取到高德地点。");
      });
    return () => ctrl.abort();
  }, [endpoint, params, member, trip.revision, retry]);
  useEffect(() => {
    setChoice(null);
    setCompared(false);
  }, [prices, stayCap, scene]);
  useEffect(() => {
    setHotel(trip.bookedHotel ?? null);
  }, [trip.bookedHotel?.id]);
  useEffect(() => {
    setRoute(null);
    setNote("");
  }, [selected, params, hotel?.id]);
  useEffect(() => {
    setConnections([]);
  }, [hotel?.id, cap, buffer, params, trip.revision]);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setNote("");
    setRoute(null);
    try {
      await task();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "查询失败。");
    } finally {
      setBusy(false);
    }
  }
  function locateMe() {
    if (!navigator.geolocation) {
      setLocNote("浏览器不支持定位。");
      return;
    }
    setLocNote("正在获取本次位置…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const coords = gcoord.transform(
          [p.coords.longitude, p.coords.latitude],
          gcoord.WGS84,
          gcoord.GCJ02,
        );
        setPosition({ coords, accuracy: Math.round(p.coords.accuracy) });
        setLocNote(
          "本次设备定位 · 误差约 " + Math.round(p.coords.accuracy) + " 米",
        );
      },
      () => setLocNote("未能获取位置，请检查浏览器定位权限。"),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }
  const terrain = scene?.terrain ?? [],
    stops = scene?.stops ?? [];
  const points = [...stops, ...terrain, hotel]
    .filter((p): p is MapPlace => !!p)
    .map(xy);
  if (!points.length && scene?.center)
    points.push(scene.center.split(",").map(Number));
  if (includeMe && position) points.push(position.coords);
  const routeLines = (route?.paths ?? [])
    .map((line) =>
      line
        .split(";")
        .map((p) => p.split(",").map(Number))
        .filter((p) => p.length === 2 && p.every(Number.isFinite)),
    )
    .filter((l) => l.length > 1);
  for (const line of routeLines) for (const p of line) points.push(p);
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const midX = (Math.max(...xs) + Math.min(...xs)) / 2,
    midY = (Math.max(...ys) + Math.min(...ys)) / 2;
  const cos = Math.cos((midY * Math.PI) / 180),
    scale = Math.min(
      238 / Math.max(0.008, (Math.max(...xs) - Math.min(...xs)) * cos),
      135 / Math.max(0.006, Math.max(...ys) - Math.min(...ys)),
    );
  const project = ([x, y]: number[]) => ({
    x: 160 + (x - midX) * cos * scale,
    y: 110 - (y - midY) * scale,
  });
  const pin = position && points.length ? project(position.coords) : null;
  const inside =
    pin && pin.x >= 5 && pin.x <= 315 && pin.y >= 5 && pin.y <= 215;
  const quoted = scene?.hotels.find((h) => h.id === choice);
  const terrainLabels = terrain
    .map((p) => ({ p, at: project(xy(p)) }))
    .sort((a, b) => a.at.y - b.at.y);
  return (
    <div className="space-y-3">
      {!scene && (
        <p role="status" className="rounded-xl bg-[#f4f2df] p-3 text-sm">
          {sceneError || "正在画这一天的地点…"}{" "}
          {sceneError && (
            <button
              onClick={() => setRetry((v) => v + 1)}
              className="underline"
            >
              重试
            </button>
          )}
        </p>
      )}
      {points.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-[#d6ceac] bg-[#faf6df]">
          <div className="flex items-center gap-2 border-b border-[#ded8bf] bg-[#f4efd8] px-3 py-1 text-sm font-bold text-[#476951]">
            <img
              src="/mascot/v7-poses/01_welcome.png"
              alt=""
              width="36"
              height="36"
            />
            {trip.city} · 第 {day.day} 天
          </div>
          <svg
            viewBox="0 0 320 220"
            className="w-full"
            aria-label="实际坐标投影的城市手绘图"
          >
            <defs>
              <pattern
                id="atlas-paper"
                width="27"
                height="21"
                patternUnits="userSpaceOnUse"
              >
                <path d="m3 8 3-1m14 9 4-1" stroke="#dacfb0" strokeWidth=".8" />
              </pattern>
            </defs>
            <rect width="320" height="220" fill="url(#atlas-paper)" />
            <g transform="translate(300 14)" fill="#757a5d">
              <text textAnchor="middle" fontSize="7">
                北
              </text>
              <path d="M0 3l-4 12 4-3 4 3z" />
            </g>
            {terrain.map((p, i) => {
              const a = project(xy(p));
              return (
                <g key={p.id} transform={`translate(${a.x} ${a.y})`}>
                  <AtlasTerrain
                    kind={terrainKind(p.type, p.name)}
                    boat={i === 0}
                  />
                  <title>{p.name}</title>
                </g>
              );
            })}
            {routeLines.map((line, i) => (
              <polyline
                key={i}
                points={line
                  .map((p) => {
                    const v = project(p);
                    return v.x.toFixed(1) + "," + v.y.toFixed(1);
                  })
                  .join(" ")}
                fill="none"
                stroke="#317f6c"
                strokeWidth="2.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {stops.map((p, i) => {
              const n = stops[i + 1];
              if (!p || !n) return null;
              const a = project(xy(p)),
                b = project(xy(n));
              return (
                <g key={i}>
                  <path
                    d={`M${a.x} ${a.y} L${b.x} ${b.y}`}
                    stroke={i === leg ? "#df8a43" : "#b49468"}
                    strokeWidth="3"
                    strokeDasharray="5 3"
                  />
                  {i === leg && (
                    <>
                      <image
                        href="/mascot/v7-travel/bus_full.png"
                        x={a.x + (b.x - a.x) * fraction - 10}
                        y={a.y + (b.y - a.y) * fraction - 20}
                        width="25"
                        height="23"
                      />
                      {/* 队伍此刻在路上：和小巴士一起走，和"正在景点"的状态区分开 */}
                      <g
                        transform={`translate(${a.x + (b.x - a.x) * fraction} ${a.y + (b.y - a.y) * fraction - 26})`}
                        pointerEvents="none"
                      >
                        <rect
                          x="-22"
                          y="-8"
                          width="44"
                          height="14"
                          rx="7"
                          fill="#df8a43"
                        />
                        <text
                          x="0"
                          y="2.5"
                          textAnchor="middle"
                          fill="#fffaf0"
                          fontSize="8.5"
                          fontWeight="700"
                        >
                          去下一站
                        </text>
                      </g>
                    </>
                  )}
                </g>
              );
            })}
            {terrainLabels.map(({ p, at }, i) => {
              const y = 18 + i * 31,
                x = at.x > 160 ? 312 : 8;
              return (
                <g key={p.id} pointerEvents="none">
                  <path
                    d={`M${at.x} ${at.y} L${x > 160 ? 272 : 48} ${y + 3}`}
                    stroke="#8d9c7e"
                    strokeDasharray="2 3"
                    opacity=".65"
                  />
                  <text
                    x={x}
                    y={y}
                    textAnchor={x > 160 ? "end" : "start"}
                    stroke="#fbf5df"
                    strokeWidth="3"
                    paintOrder="stroke"
                    fill="#3d6253"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {p.name.split("-").at(-1)?.slice(0, 12)}
                  </text>
                </g>
              );
            })}
            {stops.map((p, i) => {
              if (!p) return null;
              const a = project(xy(p));
              return (
                <g
                  key={i}
                  role="button"
                  tabIndex={0}
                  aria-label={p.name}
                  onClick={() => select(i)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      select(i);
                    }
                  }}
                  transform={`translate(${a.x} ${a.y})`}
                  style={{ cursor: "pointer" }}
                >
                  {i === active && (
                    <>
                      <ellipse
                        rx="19"
                        ry="8"
                        fill="#eebf68"
                        className="motion-safe:animate-pulse"
                      />
                      {/* 队伍此刻就在这个景点：加一枚"正在这里"的小标，和"在路上"的状态区分开 */}
                      <g transform="translate(0 -34)" pointerEvents="none">
                        <rect
                          x="-27"
                          y="-9"
                          width="54"
                          height="15"
                          rx="7.5"
                          fill="#286957"
                        />
                        <text
                          x="0"
                          y="2"
                          textAnchor="middle"
                          fill="#fdfbf2"
                          fontSize="9"
                          fontWeight="700"
                        >
                          正在这里
                        </text>
                      </g>
                    </>
                  )}
                  <g transform="scale(.85)">
                    {mapLandmark(p.name, day.stops[i].category)}
                  </g>
                  <circle
                    cx="9"
                    cy="-19"
                    r="7.5"
                    fill={
                      i === active
                        ? "#be623a"
                        : i === selected
                          ? "#346451"
                          : "#85734e"
                    }
                    stroke="#fff6d9"
                    strokeWidth="1.4"
                  />
                  <text
                    x="9"
                    y="-16"
                    textAnchor="middle"
                    fill="white"
                    fontSize="9"
                  >
                    {i + 1}
                  </text>
                  <title>{p.name}</title>
                </g>
              );
            })}
            {stops.map((p, i) => {
              if (!p || stops.slice(0, i).some((prev) => prev?.id === p.id))
                return null;
              const a = project(xy(p)),
                ids = stops.flatMap((s, k) => (s?.id === p.id ? [k + 1] : []));
              return (
                <text
                  key={p.id}
                  x={a.x}
                  y={a.y + 15}
                  textAnchor="middle"
                  stroke="#faf4dc"
                  strokeWidth="3.5"
                  paintOrder="stroke"
                  fontSize="10"
                  fontWeight="700"
                  fill="#375349"
                >
                  {ids.join("·")} {p.name.split("-").at(-1)?.slice(0, 10)}
                </text>
              );
            })}
            {hotel &&
              (() => {
                const a = project(xy(hotel));
                return (
                  <g transform={`translate(${a.x} ${a.y})`}>
                    <path
                      d="M-8 1v-10l8-5 8 5V1z"
                      fill="#bd744e"
                      stroke="#fff"
                    />
                    <text y="12" textAnchor="middle" fontSize="9">
                      住宿
                    </text>
                  </g>
                );
              })()}
            {inside && pin && (
              <g transform={`translate(${pin.x} ${pin.y})`}>
                <circle r="7" fill="#296fb9" stroke="white" strokeWidth="3" />
                <text y="-10" textAnchor="middle" fontSize="11">
                  我
                </text>
              </g>
            )}
          </svg>
          <p className="px-3 pb-2 text-xs text-[#4d6050]">
            高德地点 · 虚线表示行程顺序
            {routeLines.length > 0 ? " · 绿色实线为本段查询路线" : ""}
            {leg >= 0
              ? " · 按计划正在转场"
              : active >= 0
                ? " · 按计划正在游玩"
                : ""}
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        {day.stops.map((s, i) => (
          <button
            key={s.id}
            aria-pressed={i === selected}
            onClick={() => select(i)}
            className={
              i === selected
                ? "rounded-lg bg-[#345e51] px-2 py-1 text-xs text-white"
                : "rounded-lg border bg-white px-2 py-1 text-xs"
            }
          >
            {i + 1} · {stops[i]?.name ?? s.name}
            {scene && !stops[i] ? "（待定位）" : ""}
          </button>
        ))}
      </div>
      <p className="text-sm">
        <strong>{day.stops[selected]?.time}</strong>　
        {day.stops[selected]?.name}
      </p>
      <div className="flex flex-wrap gap-2 text-xs">
        <button
          onClick={locateMe}
          className="rounded-full border bg-white px-3 py-2"
        >
          标出我的位置
        </button>
        {pin && (!inside || includeMe) && (
          <button onClick={() => setIncludeMe(!includeMe)}>
            {includeMe ? "回到行程范围" : "同时显示我和行程"}
          </button>
        )}
        {position && (
          <button
            onClick={() => {
              setPosition(null);
              setIncludeMe(false);
              setLocNote("");
            }}
          >
            清除位置
          </button>
        )}
        <span role="status">
          {locNote}
          {pin && !inside ? " · 位于行程图范围外" : ""}
        </span>
      </div>
      <details className="rounded-xl bg-white p-3 text-sm">
        <summary className="cursor-pointer font-semibold">
          选酒店与分店出发时间
        </summary>
        <p className="my-2">
          {hotel ? "小队入住：" + hotel.name : "小队还没选入住分店。"}
        </p>
        <p className="text-xs">
          按到全程 {scene?.hotelAnchorCount ?? 0}{" "}
          个已定位地点的平均直线距离排序。可用订房平台的全队全程报价比较预算。
        </p>
        <label>
          住宿总预算 ¥{" "}
          <input
            type="number"
            min="1"
            value={stayCap}
            onChange={(e) => setStayCap(e.target.value)}
            className="w-20 rounded border"
          />
        </label>
        {(scene?.hotels ?? []).map((h) => (
          <div key={h.id} className="my-2 grid grid-cols-[1fr_6rem] gap-2">
            <span>
              {h.name}
              <small className="block text-stone-500">
                {h.address} · 距行程地点平均约 {h.meanKm?.toFixed(1)} 公里
              </small>
              <a
                className="text-xs text-teal-700 underline"
                target="_blank"
                rel="noreferrer"
                href={
                  "https://uri.amap.com/marker?" +
                  new URLSearchParams({
                    position: h.location,
                    name: h.name,
                    src: "SyncTrip",
                    coordinate: "gaode",
                    callnative: "0",
                  })
                }
              >
                在高德查看分店
              </a>
            </span>
            <input
              type="number"
              min="1"
              aria-label={h.name + "实际报价"}
              placeholder="实际总价 ¥"
              value={prices[h.id] ?? ""}
              onChange={(e) => setPrices({ ...prices, [h.id]: e.target.value })}
              className="rounded border px-1"
            />
            <button
              disabled={busy || trip.actorRole !== "organizer"}
              className="text-left text-xs text-teal-700"
              onClick={() =>
                run(async () =>
                  setHotel(
                    (await call({ action: "booked", hotel: h.id })).booked,
                  ),
                )
              }
            >
              已订这家分店
            </button>
          </div>
        ))}
        <button
          disabled={
            busy ||
            !(+stayCap > 0) ||
            !Object.values(prices).some((v) => +v > 0)
          }
          className="text-teal-800 underline disabled:opacity-50"
          onClick={() =>
            run(async () => {
              const r = await call({
                action: "compare",
                cap: +stayCap,
                quotes: scene?.hotels
                  .filter((h) => +prices[h.id] > 0)
                  .map((h) => ({ id: h.id, total: +prices[h.id] })),
              });
              setChoice(r.choice);
              setCompared(true);
            })
          }
        >
          比较已填报价
        </button>
        {compared && (
          <p className="rounded-lg bg-[#eef4e7] p-2">
            {quoted
              ? "推荐 " +
                quoted.name +
                "，填写的全程报价为 ¥" +
                prices[quoted.id] +
                "。"
              : "这些报价里还没有符合小队预算的分店。"}
          </p>
        )}
        <label className="block mt-3">
          已在别处订好？输入分店名称
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mt-1 block w-full rounded border p-2"
          />
        </label>
        <button
          disabled={busy || !query.trim()}
          onClick={() =>
            run(async () => {
              const r = await call({ action: "search", text: query });
              setFound(r.hotels);
              if (!r.hotels.length) setNote("未找到同城分店。");
            })
          }
        >
          查分店地址
        </button>
        {found.map((h) => (
          <button
            key={h.id}
            disabled={busy || trip.actorRole !== "organizer"}
            className="block text-left p-2 text-teal-800"
            onClick={() =>
              run(async () => {
                setHotel(
                  (await call({ action: "booked", hotel: h.id })).booked,
                );
                setFound([]);
              })
            }
          >
            {h.name} · {h.address}　选择
          </button>
        ))}
        <fieldset className="my-3 space-y-2 border-t pt-3">
          <legend>
            到第 {selected + 1} 站 · {day.stops[selected]?.name}
          </legend>
          <label className="block">
            全队本段预算（可选） ¥{" "}
            <input
              type="number"
              min="0"
              value={cap}
              onChange={(e) => {
                setCap(e.target.value);
                setRoute(null);
              }}
              className="w-20 border rounded"
            />
          </label>
          <label className="block">
            另留休息 / 机动{" "}
            <input
              type="number"
              min="0"
              max="90"
              value={buffer}
              onChange={(e) => {
                setBuffer(+e.target.value);
                setRoute(null);
              }}
              className="w-14 border rounded"
            />{" "}
            分钟
          </label>
          {[true, false].map((fromHotel) => (
            <button
              key={String(fromHotel)}
              disabled={busy || +cap < 0 || (!fromHotel && !selected)}
              className="mr-3 rounded-lg bg-[#286957] px-3 py-2 text-white disabled:opacity-45"
              onClick={() =>
                run(async () => {
                  const r = await call({
                    action: "journey",
                    index: selected,
                    cap: cap === "" ? undefined : +cap,
                    buffer,
                    fromHotel,
                  });
                  setRoute(r.leg);
                  setNote(r.tip || r.notice || "");
                })
              }
            >
              {fromHotel ? "从住处出发" : "从上一站出发"}
            </button>
          ))}
        </fieldset>
        {route && (
          <p className="rounded-xl bg-[#ecf4e9] p-3">
            {route.leave} 从{route.from}出发，{route.mode}到{route.to}。预计{" "}
            {route.minutes} 分钟，步行约 {route.walk} 米，全队交通费约 ¥
            {route.cost.toFixed(2)}。约 {route.arrival} 到，另留 {route.buffer}{" "}
            分钟。
          </p>
        )}
        <button
          disabled={busy || !hotel || !scene}
          className="rounded-lg border px-3 py-2 disabled:opacity-45"
          onClick={() =>
            run(async () => {
              setConnections([]);
              const rows: {
                index: number;
                leg?: JourneyLeg;
                notice: string;
              }[] = [];
              for (let i = 0; i < day.stops.length; i++) {
                if (!stops[i] || (i > 0 && !stops[i - 1])) {
                  rows.push({ index: i, notice: "有站点待定位，暂无法计算。" });
                  continue;
                }
                if (i > 0 && stops[i]?.id === stops[i - 1]?.id) {
                  rows.push({ index: i, notice: "同一地点，无需转场。" });
                  continue;
                }
                try {
                  const r = await call({
                    action: "journey",
                    index: i,
                    cap: cap === "" ? undefined : +cap,
                    buffer,
                    fromHotel: i === 0,
                  });
                  rows.push({ index: i, leg: r.leg, notice: r.notice });
                } catch (e) {
                  rows.push({
                    index: i,
                    notice: e instanceof Error ? e.message : "查询失败。",
                  });
                }
              }
              setConnections(rows);
            })
          }
        >
          从入住分店排全天交通
        </button>
        {connections.length > 0 && (
          <ol className="my-3 space-y-3">
            {connections.map((r) => (
              <li key={r.index}>
                <strong>
                  {r.index + 1} ·{" "}
                  {stops[r.index]?.name ?? day.stops[r.index].name}
                </strong>
                <p>
                  {r.leg &&
                    `${r.leg.leave} 出发 · ${r.leg.mode} · ${r.leg.minutes} 分钟 · 步行 ${r.leg.walk} 米 · 预留 ${r.leg.buffer} 分钟`}{" "}
                  {r.notice}
                </p>
              </li>
            ))}
          </ol>
        )}
        <p role="status">{busy ? "正在查询高德…" : note}</p>
      </details>
    </div>
  );
}
