import { NextResponse } from "next/server";
import { z } from "zod";
import { replanMidTrip } from "@/lib/planner";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const ReplanSchema = z.object({
  baseRevision: z.number().int().nonnegative(),
  scenario: z.string().min(1).max(60),
  userNote: z.string().max(160).optional().default(""),
  targetDays: z.array(z.number().int().positive()).min(1),
  preview: z.boolean().optional().default(false),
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
    const parsed = ReplanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "重排参数不合法" },
        { status: 400 }
      );
    }

    const result = await replanMidTrip(trip, parsed.data);
    if (!result.ok) {
      return NextResponse.json(
        {
          conflict: result.conflict ?? false,
          message: result.message,
          trip: toPublicTripView(result.trip, actor.id),
        },
        { status: result.conflict ? 409 : 400 }
      );
    }

    if (result.preview) {
      return NextResponse.json({
        preview: true,
        diff: result.diff,
        lockedDaysNotice: result.lockedDaysNotice,
        message: result.message,
      });
    }

    saveTrip(result.trip);
    return NextResponse.json({
      preview: false,
      diff: result.diff,
      lockedDaysNotice: result.lockedDaysNotice,
      message: result.message,
      trip: toPublicTripView(result.trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "旅途重排失败" },
      { status: 500 }
    );
  }
}
