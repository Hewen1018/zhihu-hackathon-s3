import { NextResponse } from "next/server";
import { z } from "zod";
import { swapMealStopInTrip } from "@/lib/planner";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const SwapMealSchema = z.object({
  optionId: z.string().min(1),
  stopId: z.string().optional(),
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
    const actor = resolveTripActor(req, trip);
    if (!actor) {
      throw new ForbiddenTripAccessError();
    }

    const body = await req.json();
    const parsed = SwapMealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "参数不合法" }, { status: 400 });
    }

    const res = swapMealStopInTrip(trip, parsed.data.optionId, parsed.data.stopId);
    if (!res.ok) {
      return NextResponse.json({ error: res.error || "换餐厅失败" }, { status: 400 });
    }

    saveTrip(res.trip);
    return NextResponse.json({
      swappedStopName: res.swappedStopName,
      trip: toPublicTripView(res.trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "更换餐厅失败" },
      { status: 500 }
    );
  }
}
