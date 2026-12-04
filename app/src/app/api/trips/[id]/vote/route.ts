import { NextResponse } from "next/server";
import { z } from "zod";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { applyVote } from "@/lib/rules";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const VoteSchema = z.object({
  optionId: z.string().min(1),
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
    const parsed = VoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "请选择有效的方案" }, { status: 400 });
    }

    trip.votes = applyVote(trip.votes, actor.id, parsed.data.optionId);
    saveTrip(trip);

    return NextResponse.json({
      trip: toPublicTripView(trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "投票失败" },
      { status: 500 }
    );
  }
}
