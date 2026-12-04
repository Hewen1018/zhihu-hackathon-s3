import { NextResponse } from "next/server";
import { generatePlansForTrip } from "@/lib/planner";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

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

    let allowDraft = false;
    try {
      const body = (await req.json()) as { allowDraft?: boolean };
      allowDraft = Boolean(body?.allowDraft);
    } catch {
      allowDraft = false;
    }

    const submittedCount = trip.members.filter((m) => m.submitted).length;
    if (submittedCount === 0) {
      return NextResponse.json(
        { error: "至少先有 1 位成员保存自己的想法后，才能生成方案草案哦。" },
        { status: 400 }
      );
    }

    if (submittedCount < trip.expectedCount && !allowDraft) {
      return NextResponse.json(
        {
          needsDraftConfirm: true,
          submittedCount,
          expectedCount: trip.expectedCount,
          error: `目前有 ${submittedCount}/${trip.expectedCount} 位成员完成填写。默认建议等大家填完再生成；也可以先出草案，等最后一位朋友补完后再更新。`,
        },
        { status: 409 }
      );
    }

    const updated = await generatePlansForTrip(trip);
    saveTrip(updated);

    return NextResponse.json({
      trip: toPublicTripView(updated, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "生成方案失败" },
      { status: 500 }
    );
  }
}
