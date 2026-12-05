"use client";
import { useState } from "react";
import Link from "next/link";
import type { PublicTripView } from "@/lib/types";

export function TripWrapUp({ trip, onUpdate }: { trip: PublicTripView; onUpdate: (trip: PublicTripView) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [keys, setKeys] = useState(trip.myVisitedStopKeys ?? []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const plan = trip.plans.find(p => p.id === trip.activePlanId);
  async function submit(kind: "finish" | "visits") {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/trips/${trip.id}/wrap`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-member-id": trip.actorMemberId },
        body: JSON.stringify({ kind, keys }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onUpdate(data.trip);
      setMessage(kind === "visits" ? "你的足迹已保存。" : "");
    } catch (e) { setMessage(e instanceof Error ? e.message : "保存失败，请重试。"); }
    finally { setBusy(false); }
  }
  const button = "rounded-full bg-[#286a59] px-4 py-2 text-sm text-white disabled:opacity-50";
  return <section className="rounded-3xl border border-[#deded1] bg-[#fffdf7] p-5 space-y-4">
    {trip.finishedAt ? <>
      <p className="text-sm text-[#52695e]">{trip.startDate} · {trip.days} 天 · 已结束</p>
      <h1 className="text-2xl font-semibold">{trip.city}这趟，你去了哪几站？</h1>
      <p className="text-sm">勾上自己实际去过的地方。只有你能看到自己的选择。</p>
      {plan?.days.map(day => <fieldset key={day.day} className="space-y-1">
        <legend className="font-semibold">第 {day.day} 天</legend>
        {day.stops.map(stop => {
          const key = day.day + ":" + stop.id;
          return <label key={key} className="flex items-center gap-3 py-2"><input type="checkbox" checked={keys.includes(key)} disabled={busy}
            onChange={e => setKeys(e.target.checked ? [...keys, key] : keys.filter(k => k !== key))} />
            <span>{stop.time}　{stop.name}</span></label>;
        })}
      </fieldset>)}
      <button className={button} disabled={busy} onClick={() => submit("visits")}>保存我的足迹</button>
      <Link href="/history" className="ml-4 underline">我的旅行</Link>
      {trip.mode === "demo" && <p className="text-sm">这次是试玩，勾选结果只保存在试玩房间。</p>}
    </> : trip.actorRole !== "organizer" ? <p>旅行结束后，可以在这里记下自己去过的地方。</p> : confirming ? <>
      <p>结束这趟旅行？行程将归档，每个人可以分别勾选自己去过的地方。</p>
      <button className={button} disabled={busy} onClick={() => submit("finish")}>确认结束</button>
      <button className="ml-4" disabled={busy} onClick={() => setConfirming(false)}>继续旅行</button>
    </> : <button onClick={() => setConfirming(true)} className="text-[#286a59] underline">结束这趟旅行</button>}
    <p role="status" className="text-sm">{message}</p>
  </section>;
}
