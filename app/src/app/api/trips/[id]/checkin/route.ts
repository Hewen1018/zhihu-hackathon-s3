import { NextResponse } from "next/server";
import { z } from "zod";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, readAllTrips, saveTrip, writeAllTrips } from "@/lib/store";

const CheckinSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("toggle_stop"),
    stopKey: z.string().min(1).max(80),
  }),
  z.object({
    kind: z.literal("toggle_prep"),
    prepKey: z.string().min(1).max(120),
  }),
]);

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
    const parsed = CheckinSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "请求参数不正确" }, { status: 400 });
    }
    // 旅行结束后仍允许在足迹页补点亮/取消点亮已去过的站点，但不再修改行前准备清单
    if (trip.finishedAt && parsed.data.kind !== "toggle_stop") {
      return NextResponse.json({ error: "这趟旅行已经结束" }, { status: 409 });
    }

    const member = resolveTripActor(req, trip);
    if (!member) {
      throw new ForbiddenTripAccessError("非本队合法成员不能记录个人打卡或清单。");
    }

    if (parsed.data.kind === "toggle_stop") {
      const key = parsed.data.stopKey;
      const validKeys = new Set(
        trip.plans.flatMap((p) =>
          p.days.flatMap((d) => d.stops.map((s) => `${d.day}:${s.id}`))
        )
      );
      if (validKeys.size > 0 && !validKeys.has(key)) {
        return NextResponse.json({ error: "当前行程里没有这一站" }, { status: 400 });
      }
      const prev = member.visitedStopKeys ?? [];
      member.visitedStopKeys = prev.includes(key)
        ? prev.filter((k) => k !== key)
        : [...prev, key];
    } else {
      const key = parsed.data.prepKey;
      const prev = member.checkedPrepKeys ?? [];
      if (prev.includes(key)) {
        member.checkedPrepKeys = prev.filter((k) => k !== key);
      } else if (prev.length < 300) {
        member.checkedPrepKeys = [...prev, key];
      }
    }

    if (trip.finishedAt) {
      writeAllTrips({ ...readAllTrips(), [trip.id]: trip });
    } else {
      saveTrip(trip);
    }
    return NextResponse.json({
      trip: toPublicTripView(trip, member.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存打卡失败" },
      { status: 500 }
    );
  }
}
