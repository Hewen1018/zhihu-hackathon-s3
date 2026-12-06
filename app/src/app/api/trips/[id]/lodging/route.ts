import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeTripLodging } from "@/lib/hangzhouLodging";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const LodgingPatchSchema = z.object({
  status: z.enum(["unset", "booked", "unbooked"]).optional(),
  hotelId: z.string().nullable().optional(),
  hotelName: z.string().max(48).optional(),
  hotelLon: z.number().nullable().optional(),
  hotelLat: z.number().nullable().optional(),
  hotelAddress: z.string().max(120).optional(),
  zoneId: z.string().nullable().optional(),
  nights: z.number().int().min(1).max(7).optional(),
  preferredTransitBySpot: z
    .record(z.string(), z.enum(["walk", "metro", "taxi"]))
    .optional(),
  roomSharing: z
    .enum(["same_gender_share", "mixed_split", "single_rooms"])
    .optional(),
  maleCount: z.number().int().min(0).max(5).optional(),
  femaleCount: z.number().int().min(0).max(5).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const trip = getTripById(id);
    if (!trip) {
      return NextResponse.json({ error: "未找到该行程" }, { status: 404 });
    }
    if (trip.finishedAt) {
      return NextResponse.json({ error: "这趟旅行已经结束" }, { status: 409 });
    }

    const member = resolveTripActor(req, trip);
    if (!member) {
      throw new ForbiddenTripAccessError("非本队合法成员不能修改住宿设置。");
    }

    const body = await req.json().catch(() => null);
    const parsed = LodgingPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "住宿参数不合法" },
        { status: 400 }
      );
    }

    const prev = trip.lodging;
    const next = sanitizeTripLodging(parsed.data, trip.days, trip.lodging);
    const locationChanged =
      prev?.status !== next.status ||
      prev?.hotelId !== next.hotelId ||
      prev?.zoneId !== next.zoneId ||
      (next.hotelId === "custom" && prev?.hotelName !== next.hotelName);
    trip.lodging = next;
    if (locationChanged && trip.plans.length > 0) {
      trip.needsRecheck = true;
    }
    saveTrip(trip);

    return NextResponse.json({
      trip: toPublicTripView(trip, member.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存住宿设置失败" },
      { status: 500 }
    );
  }
}
