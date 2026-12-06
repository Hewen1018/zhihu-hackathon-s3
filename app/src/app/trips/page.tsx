import Link from "next/link";
import { headers } from "next/headers";
import { Compass } from "lucide-react";
import {
  TripsListClient,
  type TripCardSummary,
} from "@/components/TripsListClient";
import { readAllTrips } from "@/lib/store";
import { resolveTripActor } from "@/lib/session";
import type { Trip } from "@/lib/types";

export const dynamic = "force-dynamic";

function tripCreatedTs(trip: Trip): number {
  const joined = trip.members[0]?.joinedAt;
  if (joined) {
    const t = Date.parse(joined);
    if (!Number.isNaN(t)) return t;
  }
  const m = /^(?:trip|demo)-([0-9a-z]+)-/i.exec(trip.id);
  if (m) {
    const parsed = parseInt(m[1], 36);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function formatCreatedShort(ts: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

function summarizeTrip(
  trip: Trip,
  actor?: { name: string; role: "organizer" | "member" } | null
): TripCardSummary {
  const joinedCount = trip.members.length;
  const submittedCount = trip.members.filter((m) => m.submitted).length;

  let statusLabel = "收集偏好中";
  let statusClass = "border-[#E3D6B8] bg-[#FAF4E6] text-[#7A5B22]";
  if (trip.finishedAt) {
    statusLabel = "已归档";
    statusClass = "border-[#D7DFDA] bg-[#F1F4F2] text-[#5B6862]";
  } else if (trip.status === "in_trip") {
    statusLabel = "旅途进行中";
    statusClass = "border-[#BEDAD0] bg-[#E6F3EE] text-[#1D5446]";
  } else if (
    trip.status === "options_ready" ||
    trip.status === "negotiating" ||
    trip.plans.length > 0
  ) {
    statusLabel = "商量方案中";
    statusClass = "border-[#F0CFC0] bg-[#FCEFE8] text-[#A8482B]";
  }

  const hotelBooked =
    trip.lodging?.status === "booked" || trip.lodgingStatus === "booked";
  const customName =
    trip.lodging?.hotelName?.trim() || trip.bookedHotel?.name?.trim() || "";
  const hotelLabel = hotelBooked
    ? customName
      ? `已订：${customName}`
      : "已订好酒店"
    : "待推荐酒店";

  const isDemo = trip.mode !== "multiplayer";
  const shortCode = trip.id.slice(-4).toUpperCase();

  return {
    id: trip.id,
    shortCode,
    createdLabel: formatCreatedShort(tripCreatedTs(trip)),
    city: trip.city,
    startDate: trip.startDate,
    days: trip.days,
    expectedCount: trip.expectedCount,
    joinedCount,
    submittedCount,
    organizerName: trip.organizerName || trip.members[0]?.name || "发起人",
    myName: actor?.name,
    myRole: actor?.role,
    canDelete: isDemo || actor?.role === "organizer",
    statusLabel,
    statusClass,
    hotelBooked,
    hotelLabel,
    hasPlan: trip.plans.length > 0,
    isDemo,
  };
}

export default async function TripsPage() {
  const req = new Request("http://localhost", { headers: await headers() });
  const allTrips = Object.values(readAllTrips()).sort((a, b) => {
    const aActive = a.finishedAt ? 0 : 1;
    const bActive = b.finishedAt ? 0 : 1;
    if (aActive !== bActive) return bActive - aActive;
    const tsDiff = tripCreatedTs(b) - tripCreatedTs(a);
    if (tsDiff !== 0) return tsDiff;
    return (b.startDate || "").localeCompare(a.startDate || "");
  });

  const myMultiplayer: TripCardSummary[] = [];
  const demoRooms: TripCardSummary[] = [];

  for (const trip of allTrips) {
    if (trip.mode === "multiplayer") {
      const actor = resolveTripActor(req, trip);
      if (actor) {
        myMultiplayer.push(summarizeTrip(trip, actor));
      }
    } else {
      demoRooms.push(summarizeTrip(trip, null));
    }
  }

  return (
    <main className="bg-watercolor-paper min-h-screen px-4 pt-6 pb-32 sm:pt-10">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* 顶部明亮水彩纸感横幅 */}
        <section className="relative overflow-hidden rounded-[28px] border border-[#E3DBD0] bg-gradient-to-br from-[#FBF8F1] via-[#FFFDF9] to-[#EEF6F2] p-6 text-[#1D352D] shadow-[0_10px_28px_rgba(36,77,67,0.06)] sm:p-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -right-10 h-44 w-44 rounded-full bg-[#C8E2D6]/40 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 left-1/4 h-36 w-36 rounded-full bg-[#FADBC6]/35 blur-3xl"
          />
          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#3B6D5F] uppercase">
                SYNCTRIP · 我的小队
              </p>
              <h1 className="font-editorial text-2xl font-bold tracking-tight text-[#1B332B] sm:text-[30px]">
                我的同行行程
              </h1>
              <p className="max-w-md text-xs leading-relaxed text-[#526059]">
                这里收着当前浏览器加入的结伴行程与本地试玩记录，随时点进去继续商量，多余的旧记录也可以直接清理。
              </p>
            </div>
            <Link
              href="/start"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#244D43] px-4.5 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(36,77,67,0.16)] transition hover:bg-[#1C3D35]"
            >
              <Compass className="h-3.5 w-3.5" />
              发起新行程
            </Link>
          </div>
        </section>

        <TripsListClient
          initialMultiplayer={myMultiplayer}
          initialDemos={demoRooms.slice(0, 10)}
          totalDemoCount={demoRooms.length}
        />
      </div>
    </main>
  );
}
