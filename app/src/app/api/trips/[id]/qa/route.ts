import { NextResponse } from "next/server";
import { z } from "zod";
import { answerGroupQuestion } from "@/lib/planner";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const QASchema = z.object({
  question: z.string().min(1, "请输入想追问的问题").max(200),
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
    const parsed = QASchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "问题不能为空" },
        { status: 400 }
      );
    }

    const reply = await answerGroupQuestion(trip, parsed.data.question);
    trip.qaHistory.push({
      id: `qa-${Date.now().toString(36)}`,
      question: parsed.data.question,
      answer: reply.answer,
      mood: reply.mood,
      askedByName: actor.name,
      createdAt: new Date().toISOString(),
    });
    trip.foxMood = reply.mood;
    trip.foxMessage = reply.answer;

    saveTrip(trip);
    return NextResponse.json({
      trip: toPublicTripView(trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "追问失败" },
      { status: 500 }
    );
  }
}
