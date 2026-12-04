import { NextResponse } from "next/server";
import { z } from "zod";
import { applyOrDismissChangeProposal } from "@/lib/planner";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const ApplySchema = z.object({
  choiceId: z.enum(["all_relaxed", "split_rest_and_walk"]),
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
    const parsed = ApplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "请选择要采用的调整版本" }, { status: 400 });
    }

    const res = applyOrDismissChangeProposal(trip, "apply", parsed.data.choiceId);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    saveTrip(res.trip);
    return NextResponse.json({
      message: res.summary,
      trip: toPublicTripView(res.trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "应用调整方案失败" },
      { status: 500 }
    );
  }
}
