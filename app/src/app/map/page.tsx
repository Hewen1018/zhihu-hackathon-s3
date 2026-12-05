import Link from "next/link";
import { headers } from "next/headers";
import { Map as MapIcon, Compass } from "lucide-react";
import { readAllTrips } from "@/lib/store";
import { resolveTripActor } from "@/lib/session";
import { toPublicTripView } from "@/lib/privacy";
import { RouteRibbon } from "@/components/RouteRibbon";

export const dynamic = "force-dynamic";

export default async function MapPage() {
  const req = new Request("http://localhost", { headers: await headers() });

  // 找出"已经确认了方案"的行程。地图只在计划建好后才有意义。
  // 不再按 mode 过滤（demo / 旧数据 mode 可能为空）；多人房优先用会话凭证认人，
  // 认不出时对单人/demo 房退回到第一个成员，保证 demo 也能看到地图效果。
  let trip = null;
  let actorId = "";
  for (const t of Object.values(readAllTrips())
    .filter((t) => !t.finishedAt && t.activePlanId && t.plans.some((p) => p.id === t.activePlanId))
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""))) {
    const actor = resolveTripActor(req, t);
    if (actor) {
      trip = t;
      actorId = actor.id;
      break;
    }
    if (t.mode !== "multiplayer" && t.members[0]) {
      // demo / 单人试玩房：没有多人会话凭证，用首个成员视角展示
      trip = t;
      actorId = t.members[0].id;
      break;
    }
  }
  const plan = trip?.plans.find((p) => p.id === trip.activePlanId) ?? null;
  let view = null;
  try {
    view = trip ? toPublicTripView(trip, actorId) : null;
  } catch {
    view = null;
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 px-5 pt-20 pb-28">
      <header className="flex items-center gap-2 text-[#1f5e50]">
        <MapIcon size={22} />
        <h1 className="text-2xl font-semibold">旅行地图</h1>
      </header>

      {trip && plan && view ? (
        <>
          <p className="text-sm text-[#5c6662]">
            {trip.city} · 这份计划已经定好了。地图会按行程时间自动更新，随时进来都能看队伍到哪一步。
          </p>
          <RouteRibbon plan={plan} trip={view} />
        </>
      ) : (
        // 还没有确认的计划：不显示空地图，而是引导去建计划
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-[#c6d5ca] bg-[#fffdf7] p-8 text-center">
          <span className="mb-3 text-5xl opacity-70">🗺️</span>
          <h2 className="text-lg font-semibold text-[#2e6a59]">还没有可显示的地图</h2>
          <p className="mt-2 max-w-xs text-sm text-[#60705f]">
            旅行地图会在你们确定好一份行程方案之后自动生成。先去和朋友一起把计划定下来吧。
          </p>
          <Link
            href="/start"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#286a59] px-6 py-3 text-sm font-semibold text-white"
          >
            <Compass size={18} />
            去制定一个旅行计划
          </Link>
        </div>
      )}
    </main>
  );
}
