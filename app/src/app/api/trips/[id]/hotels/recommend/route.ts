import { NextResponse } from "next/server";
import {
  computeRoomPlan,
  searchFlyaiHotelsForTrip,
  type FlyaiHotelAnchor,
} from "@/lib/flyaiHotels";
import { haversineKm } from "@/lib/hangzhouLodging";
import { ForbiddenTripAccessError } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById } from "@/lib/store";
import { anchor, resolveStopPoi } from "@/lib/travelLookup";
import type { RoomSharingPreference } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const trip = getTripById(id);
    if (!trip) {
      return NextResponse.json({ error: "未找到该行程" }, { status: 404 });
    }

    const member = resolveTripActor(req, trip);
    if (!member) {
      throw new ForbiddenTripAccessError("非本队合法成员不能查看该行程酒店推荐。");
    }

    const { searchParams } = new URL(req.url);
    const planId = searchParams.get("planId") || trip.activePlanId || trip.plans[0]?.id || "";
    const rawBand = searchParams.get("budgetBand") || "all";
    const budgetBand: "all" | "economy" | "mid" | "upscale" =
      rawBand === "economy" || rawBand === "mid" || rawBand === "upscale"
        ? rawBand
        : "all";
    const sortParam = searchParams.get("sort");
    const sort: "distance_asc" | "price_asc" | "rate_desc" =
      sortParam === "price_asc" || sortParam === "rate_desc"
        ? sortParam
        : "distance_asc";

    const roomSharingParam = searchParams.get("roomSharing");
    const roomSharing: RoomSharingPreference =
      roomSharingParam === "same_gender_share" ||
      roomSharingParam === "mixed_split" ||
      roomSharingParam === "single_rooms"
        ? roomSharingParam
        : (trip.lodging?.roomSharing ?? "same_gender_share");

    const maleParam = searchParams.get("maleCount");
    const femaleParam = searchParams.get("femaleCount");
    const lodgingOverride = {
      ...trip.lodging,
      roomSharing,
      maleCount:
        maleParam !== null && maleParam !== ""
          ? Number(maleParam)
          : trip.lodging?.maleCount,
      femaleCount:
        femaleParam !== null && femaleParam !== ""
          ? Number(femaleParam)
          : trip.lodging?.femaleCount,
    };

    const nights =
      trip.lodging?.nights ?? Math.max(1, Math.min(7, trip.days > 1 ? trip.days - 1 : 1));

    const roomPlan = computeRoomPlan(trip.expectedCount, lodgingOverride);

    // 静默计算全队最紧每晚房费上限（绝不把个人私密预算金额返回给前端）
    const roomBudgetCandidates: number[] = [];
    for (const m of trip.members) {
      const p = m.privateInput;
      if (!p) continue;
      if (p.lodgingBudgetPerNight && p.lodgingBudgetPerNight > 0) {
        roomBudgetCandidates.push(p.lodgingBudgetPerNight);
      } else if (p.budgetIncludesLodging && p.budgetMax && p.budgetMax > 0) {
        // 含住宿总预算：按约 40% 分配给住宿，再折算为单间每晚参考上限
        const perPersonNightly = (p.budgetMax * 0.4) / nights;
        const perRoomNightly = Math.round(
          (perPersonNightly * trip.expectedCount) / roomPlan.roomCount
        );
        if (perRoomNightly >= 120) {
          roomBudgetCandidates.push(perRoomNightly);
        }
      }
    }
    const strictTeamRoomBudget =
      roomBudgetCandidates.length > 0 ? Math.min(...roomBudgetCandidates) : null;

    const minRoomPrice =
      budgetBand === "economy"
        ? 150
        : budgetBand === "mid"
          ? 350
          : budgetBand === "upscale"
            ? 650
            : strictTeamRoomBudget && strictTeamRoomBudget < 180
              ? 100
              : 150;

    // 当用户主动点选了某个价位档（经济/舒适/高端）时，严格按该档位区间拉取，不再被队内上限压回同一批低价房
    const maxRoomPrice =
      budgetBand === "economy"
        ? 360
        : budgetBand === "mid"
          ? 650
          : budgetBand === "upscale"
            ? 2400
            : strictTeamRoomBudget;

    // 提取当前方案中的真实景点锚点，算地理重心并选最接近重心的地标作为飞猪 --poi-name
    const plan =
      trip.plans.find((p) => p.id === planId) ??
      trip.plans.find((p) => p.id === trip.activePlanId) ??
      trip.plans[0];

    const anchors: FlyaiHotelAnchor[] = [];
    const seen = new Set<string>();
    if (plan) {
      const candidateStops = plan.days.flatMap((d) =>
        d.stops
          .filter((s) => s.category !== "rest")
          .map((s) => ({ day: d.day, stop: s }))
      );
      const resolvedList = await Promise.all(
        candidateStops.slice(0, 10).map(async ({ day, stop }) => {
          const poi = await resolveStopPoi(trip.city, stop).catch(() => null);
          return { day, stop, poi };
        })
      );
      for (const { day, stop, poi } of resolvedList) {
        if (!poi?.location) continue;
        const [lonStr, latStr] = poi.location.split(",");
        const lon = Number(lonStr);
        const lat = Number(latStr);
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
        const label = poi.name || anchor(stop);
        if (seen.has(label)) continue;
        seen.add(label);
        anchors.push({ day, name: label, lon, lat });
      }
    }

    let poiName = "";
    if (anchors.length > 0) {
      const avgLon = anchors.reduce((s, a) => s + a.lon, 0) / anchors.length;
      const avgLat = anchors.reduce((s, a) => s + a.lat, 0) / anchors.length;
      const nearestToCentroid = [...anchors].sort(
        (a, b) =>
          haversineKm(a.lon, a.lat, avgLon, avgLat) -
          haversineKm(b.lon, b.lat, avgLon, avgLat)
      )[0];
      poiName = nearestToCentroid?.name ?? "";
    } else if (/杭州/.test(trip.city)) {
      poiName = "西湖";
    }

    const result = await searchFlyaiHotelsForTrip({
      city: trip.city,
      poiName,
      startDate: trip.startDate,
      nights,
      expectedCount: trip.expectedCount,
      lodging: lodgingOverride,
      anchors,
      budgetBand,
      minRoomPrice,
      maxRoomPrice,
      strictTeamRoomBudget,
      sort,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "获取飞猪酒店推荐失败" },
      { status: 500 }
    );
  }
}
