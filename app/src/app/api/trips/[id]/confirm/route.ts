import { NextResponse } from "next/server";
import { z } from "zod";
import { deferUnverifiedMealsInPlan } from "@/lib/planner";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { validateConfirmPlan } from "@/lib/rules";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const ConfirmSchema = z.object({
  optionId: z.string().min(1),
  acknowledgedChecks: z.boolean().optional().default(false),
  deferUnverifiedMeals: z.boolean().optional().default(false),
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
    const parsed = ConfirmSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "请选择要确认的方案" }, { status: 400 });
    }

    let workingTrip = trip;
    let deferredCount = 0;

    if (parsed.data.deferUnverifiedMeals) {
      const deferred = deferUnverifiedMealsInPlan(workingTrip, parsed.data.optionId);
      workingTrip = deferred.trip;
      deferredCount = deferred.deferredCount;
    }

    const plan = workingTrip.plans.find((p) => p.id === parsed.data.optionId);
    if (!plan) {
      return NextResponse.json({ error: "未找到对应方案" }, { status: 404 });
    }

    const check = validateConfirmPlan(
      plan,
      parsed.data.acknowledgedChecks || parsed.data.deferUnverifiedMeals
    );
    if (!check.allowed) {
      return NextResponse.json(
        {
          blocked: true,
          blockingChecks: check.blockingChecks,
          message: check.message,
          trip: toPublicTripView(workingTrip, actor.id),
        },
        { status: 409 }
      );
    }

    workingTrip.activePlanId = plan.id;
    workingTrip.status = "in_trip";
    workingTrip.foxMood = "present";
    workingTrip.foxMessage =
      deferredCount > 0
        ? `路线定了，还有 ${deferredCount} 顿饭的餐厅待定。`
        : `那就按「${plan.title}」走。`;
    saveTrip(workingTrip);

    return NextResponse.json({
      blocked: false,
      deferredCount,
      message: check.message,
      trip: toPublicTripView(workingTrip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "拍板确认失败" },
      { status: 500 }
    );
  }
}
