import { NextResponse } from "next/server";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, removeTripMember } from "@/lib/store";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { id, memberId } = await context.params;
    const trip = getTripById(id);
    if (!trip) {
      return NextResponse.json({ error: "未找到该行程" }, { status: 404 });
    }
    const actor = resolveTripActor(req, trip);
    if (!actor) {
      throw new ForbiddenTripAccessError("无权操作：请先作为发起人加入本队。");
    }

    const res = removeTripMember({
      tripId: id,
      organizerId: actor.id,
      targetMemberId: memberId,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json({
      removedName: res.removedName,
      trip: toPublicTripView(res.trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "移除成员失败" },
      { status: 500 }
    );
  }
}
