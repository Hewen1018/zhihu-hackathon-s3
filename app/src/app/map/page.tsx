import Link from "next/link";
import { headers } from "next/headers";
import { Compass } from "lucide-react";
import { readAllTrips } from "@/lib/store";
import { resolveTripActor } from "@/lib/session";
import { toPublicTripView } from "@/lib/privacy";
import {
  MapEmptyDemoButton,
  MapPageClient,
  type MapTripOption,
} from "@/components/MapPageClient";
import type { Trip } from "@/lib/types";

export const dynamic = "force-dynamic";

function tripSortTs(t: Trip): number {
  const revAt = t.revisionHistory[t.revisionHistory.length - 1]?.createdAt;
  if (revAt) {
    const ms = Date.parse(revAt);
    if (!Number.isNaN(ms)) return ms;
  }
  const joined = t.members[0]?.joinedAt;
  if (joined) {
    const ms = Date.parse(joined);
    if (!Number.isNaN(ms)) return ms;
  }
  const m = /^(?:trip|demo)-([0-9a-z]+)-/i.exec(t.id);
  if (m) {
    const parsed = parseInt(m[1], 36);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ tripId?: string }>;
}) {
  const sp = await searchParams;
  const requestedTripId =
    typeof sp?.tripId === "string" ? sp.tripId.trim() : "";
  const req = new Request("http://localhost", { headers: await headers() });

  const allCandidates = Object.values(readAllTrips())
    .filter((t) => !t.finishedAt && t.plans.length > 0)
    .sort((a, b) => {
      const aConf = a.activePlanId ? 1 : 0;
      const bConf = b.activePlanId ? 1 : 0;
      if (aConf !== bConf) return bConf - aConf;
      const tsDiff = tripSortTs(b) - tripSortTs(a);
      if (tsDiff !== 0) return tsDiff;
      return b.revision - a.revision;
    });

  const accessible: Array<{ trip: Trip; actorId: string }> = [];
  for (const t of allCandidates) {
    const actor = resolveTripActor(req, t);
    if (actor) {
      accessible.push({ trip: t, actorId: actor.id });
    } else if (t.mode !== "multiplayer" && t.members[0]) {
      accessible.push({ trip: t, actorId: t.members[0].id });
    }
  }

  const picked =
    (requestedTripId
      ? accessible.find((entry) => entry.trip.id === requestedTripId)
      : null) ??
    accessible[0] ??
    null;

  const trip = picked?.trip ?? null;
  const actorId = picked?.actorId ?? "";

  const confirmedPlan = trip?.activePlanId
    ? trip.plans.find((p) => p.id === trip.activePlanId) ?? null
    : null;
  const plan = confirmedPlan ?? trip?.plans[0] ?? null;

  let view = null;
  try {
    view = trip ? toPublicTripView(trip, actorId) : null;
  } catch {
    view = null;
  }

  // 生成自然友好的行程名称（不把内部哈希码暴露给普通用户）
  const baseCounts = new Map<string, number>();
  const tripOptions: MapTripOption[] = accessible
    .slice(0, 12)
    .map(({ trip: t }) => {
      const shortDate = t.startDate ? t.startDate.slice(5) : "";
      const roleTag =
        t.mode === "multiplayer"
          ? `${t.organizerName || t.members[0]?.name || "好友"}小队`
          : "试玩房";
      const status = t.activePlanId ? "已拍板" : "候选";
      const base = `${t.city} ${t.days}日${shortDate ? ` · ${shortDate}` : ""}（${roleTag}·${status}）`;
      const seq = (baseCounts.get(base) ?? 0) + 1;
      baseCounts.set(base, seq);
      const shortCode = t.id.slice(-4).toUpperCase();
      return {
        id: t.id,
        label: seq > 1 ? `${base} · #${shortCode}` : base,
      };
    });

  return (
    <main className="bg-watercolor-paper min-h-screen px-4 pt-5 pb-32 sm:px-6 sm:pt-7">
      <div className="mx-auto max-w-5xl">
        {trip && plan && view ? (
          <MapPageClient
            key={trip.id}
            initialTrip={view}
            plan={plan}
            isConfirmed={Boolean(confirmedPlan)}
            tripOptions={tripOptions}
          />
        ) : (
          <div className="mx-auto mt-10 flex max-w-md flex-col items-center rounded-[28px] border border-[#E4DDD0] bg-[#FFFDF9]/95 p-10 text-center shadow-[0_10px_30px_rgba(36,77,67,0.06)]">
            <img
              src="/mascot/v7-poses/03_thinking.png"
              alt="知伴小雪狐"
              className="mb-4 h-24 w-24 object-contain"
            />
            <h1 className="font-editorial text-2xl font-bold text-[#1D352D]">
              还没有展开的旅行地图
            </h1>
            <p className="mt-2.5 text-xs leading-relaxed text-[#5F6C66]">
              生成或确认行程方案后，这里会自动铺开水彩手账地图，到站可点亮、拍美食生成手账卡并勾选防漏清单。
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <MapEmptyDemoButton />
              <Link
                href="/start"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4DFD8] bg-white px-5 py-2.5 text-xs font-semibold text-[#1D352D] transition hover:border-[#244D43]/40 hover:bg-[#F3F8F5]"
              >
                <Compass size={14} />
                去发起一趟旅行
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
