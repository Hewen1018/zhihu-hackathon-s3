import { NextResponse } from "next/server";
import { z } from "zod";
import { respondToChangeProposal } from "@/lib/planner";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const RespondSchema = z.object({
  choice: z.enum(["all_relaxed", "split_rest_and_walk", "keep_original"]),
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
    const parsed = RespondSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "请选择有效的表态选项" }, { status: 400 });
    }

    const res = respondToChangeProposal(trip, actor.id, parsed.data.choice);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    saveTrip(res.trip);
    return NextResponse.json({
      trip: toPublicTripView(res.trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "提交表态失败" },
      { status: 500 }
    );
  }
}
