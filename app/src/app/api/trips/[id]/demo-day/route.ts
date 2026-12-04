import { NextResponse } from "next/server";
import { z } from "zod";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const DemoDaySchema = z.object({
  currentTripDay: z.number().int().min(1).max(3),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const trip = getTripById(id);
    if (!trip) {
      return NextResponse.json({ error: "未找到该行程" }, { status: 404 });
    }
    const actor = resolveTripActor(req, trip);
    if (!actor) {
      throw new ForbiddenTripAccessError();
    }

    const body = await req.json();
    const parsed = DemoDaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "天数范围无效" }, { status: 400 });
    }

    const nextDay = Math.min(parsed.data.currentTripDay, trip.days);
    trip.currentTripDay = nextDay;
    trip.plans = trip.plans.map((plan) => ({
      ...plan,
      days: plan.days.map((d) => ({
        ...d,
        locked: d.day < nextDay,
      })),
    }));

    saveTrip(trip);
    return NextResponse.json({
      trip: toPublicTripView(trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "切换行程日失败" },
      { status: 500 }
    );
  }
}
