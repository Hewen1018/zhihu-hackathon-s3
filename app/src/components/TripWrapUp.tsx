"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Flag, Footprints, MessagesSquare } from "lucide-react";
import type { PublicTripView } from "@/lib/types";

export function TripWrapUp({
  trip,
  onUpdate,
}: {
  trip: PublicTripView;
  onUpdate: (trip: PublicTripView) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [keys, setKeys] = useState(trip.myVisitedStopKeys ?? []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const plan = trip.plans.find((p) => p.id === trip.activePlanId);

  async function submit(kind: "finish" | "visits") {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/trips/${trip.id}/wrap`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-member-id": trip.actorMemberId,
        },
        body: JSON.stringify({ kind, keys }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onUpdate(data.trip);
      setMessage(kind === "visits" ? "你的足迹已保存，可前往足迹地图查看。" : "");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "保存失败，请重试。");
    } finally {
      setBusy(false);
    }
  }

  if (trip.finishedAt) {
    return (
      <section className="overflow-hidden rounded-[28px] border border-[#E3DBD0] bg-[#FFFDF9] shadow-[0_10px_28px_rgba(36,77,67,0.06)]">
        <div className="relative overflow-hidden border-b border-[#EAE2D4] bg-gradient-to-br from-[#FBF8F1] via-[#FFFDF9] to-[#EEF6F2] px-6 py-6 text-[#1D352D]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-[#C8E2D6]/40 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 left-1/4 h-32 w-32 rounded-full bg-[#FADBC6]/38 blur-3xl"
          />
          <img
            src="/mascot/v7-poses/04_happy.png"
            alt="知伴小雪狐"
            className="pointer-events-none absolute right-4 bottom-2 hidden h-20 w-20 object-contain drop-shadow-[0_6px_12px_rgba(36,77,67,0.12)] select-none sm:block"
          />
          <p className="relative z-10 text-[11px] font-semibold tracking-[0.16em] text-[#3B6D5F] uppercase">
            SYNCTRIP · {trip.startDate} · {trip.days} 天 · 已归档
          </p>
          <h1 className="font-editorial relative z-10 mt-1.5 text-2xl font-bold tracking-tight text-[#1B332B]">
            {trip.city}这趟，你去了哪几站？
          </h1>
          <p className="relative z-10 mt-1.5 max-w-md text-xs leading-relaxed text-[#526059]">
            勾上自己实际去过的地方，只有你能看到自己的选择。保存后将同步点亮你的足迹地图。
          </p>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#D6E3DC] bg-[#F1F7F4] px-3.5 py-2.5 text-xs leading-relaxed text-[#2D473E]">
            <img
              src="/mascot/v7-poses/04_happy.png"
              alt="知伴"
              className="mt-0.5 h-7 w-7 shrink-0 rounded-full border border-[#DFD5C2] bg-white object-cover object-top"
            />
            <p>
              <span className="mr-1.5 font-semibold text-[#1E5648]">
                知伴收尾寄语
              </span>
              这趟 {trip.city} 大家有商有量走完了。已勾选{" "}
              <span className="font-semibold text-[#1B332B]">{keys.length}</span>{" "}
              站；想留念的话，也可以把美食照片或避坑建议分享到社区，帮下一波结伴的朋友少走弯路。
            </p>
          </div>
          {plan?.days.map((day) => (
            <fieldset
              key={day.day}
              className="space-y-1.5 rounded-2xl border border-[#E7E0D3] bg-[#FAF8F4] p-3.5"
            >
              <legend className="px-1 text-xs font-bold text-[#1E3B33]">
                第 {day.day} 天
              </legend>
              {day.stops.map((stop) => {
                const key = day.day + ":" + stop.id;
                const checked = keys.includes(key);
                return (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-xs transition ${
                      checked
                        ? "border-[#2E7D6F]/40 bg-[#EAF5F0] text-[#1C473C]"
                        : "border-transparent bg-white text-[#35403B] hover:border-[#DFD8CA]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy}
                      onChange={(e) =>
                        setKeys(
                          e.target.checked
                            ? [...keys, key]
                            : keys.filter((k) => k !== key)
                        )
                      }
                      className="h-4 w-4 accent-[#244D43]"
                    />
                    <span className="font-mono text-[11px] text-[#6B7872]">
                      {stop.time}
                    </span>
                    <span className="font-medium">{stop.name}</span>
                  </label>
                );
              })}
            </fieldset>
          ))}

          {trip.mode === "demo" && (
            <p className="rounded-xl bg-[#FAF4E8] px-3 py-2 text-[11px] text-[#7A5B22]">
              当前为单人试玩房间，勾选结果仅保存在本试玩房内，不会混入正式多人足迹。
            </p>
          )}

          {message && (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F5C4E]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {message}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => void submit("visits")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#244D43] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1C3D35] disabled:opacity-50"
            >
              {busy ? "保存中..." : "保存我的足迹"}
            </button>
            <Link
              href="/history"
              className="inline-flex items-center gap-1 rounded-full border border-[#D4DDD7] bg-white px-4 py-2.5 text-xs font-semibold text-[#244D43] transition hover:bg-[#EEF5F2]"
            >
              <Footprints className="h-3.5 w-3.5" />
              去我的足迹
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/community"
              className="inline-flex items-center gap-1 rounded-full border border-[#ECCDBE] bg-[#FDF2EB] px-4 py-2.5 text-xs font-semibold text-[#A8482B] transition hover:bg-[#FAE6DA]"
            >
              <MessagesSquare className="h-3.5 w-3.5" />
              去社区发随记
            </Link>
            <Link
              href="/trips"
              className="text-xs font-medium text-[#616E68] underline-offset-2 hover:text-[#1E4038] hover:underline"
            >
              返回小队列表
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-[24px] border border-[#E4DDD0] bg-[#FFFDF8] p-4 shadow-[0_2px_12px_rgba(30,64,56,0.03)] sm:px-5">
      {trip.actorRole !== "organizer" ? (
        <div className="flex items-center gap-2.5 text-xs text-[#5E6A65]">
          <Flag className="h-4 w-4 shrink-0 text-[#8A7550]" />
          <span>行程结束后，发起人归档后即可在这里勾选自己到访的地点。</span>
        </div>
      ) : confirming ? (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-[#2C3632]">
            确定结束这趟{" "}
            <span className="font-semibold">{trip.city}</span>{" "}
            旅行吗？归档后行程将锁定，每位队友可分别勾选自己去过的地点同步到足迹。
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void submit("finish")}
              className="cursor-pointer rounded-full bg-[#244D43] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1C3D35] disabled:opacity-50"
            >
              {busy ? "归档中..." : "确认结束并归档"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className="cursor-pointer rounded-full border border-[#DBD3C4] bg-white px-4 py-2 text-xs font-medium text-[#586560] transition hover:bg-[#F3EFE6]"
            >
              继续旅行
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#F4EFE4] text-[#7A5E2B]">
              <Flag className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[#1E3B33]">
                这趟旅行走完了吗？
              </p>
              <p className="text-[11px] text-[#66736D]">
                归档后可各自勾选去过的站点，点亮旅行足迹地图
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="shrink-0 cursor-pointer rounded-full border border-[#244D43]/35 bg-[#EEF5F2] px-4 py-2 text-xs font-semibold text-[#1E4F42] transition hover:bg-[#244D43] hover:text-white"
          >
            结束这趟旅行
          </button>
        </div>
      )}
      {message && (
        <p role="status" className="mt-2 text-xs font-medium text-[#B5472E]">
          {message}
        </p>
      )}
    </section>
  );
}
