import { NextResponse } from "next/server";
import { z } from "zod";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { buildPersonaCard } from "@/lib/rules";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const PrivateInputSchema = z.object({
  budgetMax: z.number().int().positive().nullable(),
  budgetIncludesLodging: z.boolean().nullable(),
  budgetIncludesTransport: z.boolean().nullable().optional().default(null),
  lodgingBudgetPerNight: z.number().int().positive().nullable().optional().default(null),
  maxContinuousWalkMinutes: z.number().int().positive().nullable(),
  avoidTags: z.array(z.string()).default([]),
  hardDietaryLimits: z.array(z.string()).default([]),
  softDietaryAvoids: z.array(z.string()).optional().default([]),
  morning: z.enum(["early", "late", "flexible", "skipped"]),
  meetup: z.enum(["together", "regroup", "discuss", "skipped"]),
  detour: z
    .enum(["dedicated", "on_the_way", "decide_on_day", "skipped"])
    .optional()
    .default("skipped"),
  sights: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  foods: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  wish: z.string().max(160).default(""),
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

    const member = resolveTripActor(req, trip);
    if (!member) {
      throw new ForbiddenTripAccessError("非本队合法成员不能修改私密填报。");
    }

    const body = await req.json();
    const parsed = PrivateInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "填写内容格式有误" },
        { status: 400 }
      );
    }

    member.privateInput = parsed.data;
    member.submitted = true;
    member.submittedAt = new Date().toISOString();
    member.personaCard = buildPersonaCard(parsed.data);

    const done = trip.members.filter((m) => m.submitted).length;
    if (trip.plans.length > 0) {
      trip.needsRecheck = true;
      trip.foxMood = "thinking";
      trip.foxMessage =
        trip.planIsDraft && done >= trip.expectedCount
          ? `大家都填好了，可以按最新的想法再排一次。`
          : "填写内容有更新，重新排一次就能用上。";
    } else {
      trip.foxMood = done >= trip.expectedCount ? "present" : "idle";
      trip.foxMessage =
        done >= trip.expectedCount
          ? `大家都填好了，可以排路线了。`
          : `已有 ${done} 人填好，还差 ${trip.expectedCount - done} 人。`;
    }

    saveTrip(trip);
    return NextResponse.json({
      trip: toPublicTripView(trip, member.id),
      personaCard: member.personaCard,
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存私密想法失败" },
      { status: 500 }
    );
  }
}
