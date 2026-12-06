import { NextResponse } from "next/server";
import { z } from "zod";
import { getTripById, saveTrip, writeAllTrips, readAllTrips } from "@/lib/store";
import { attachMemberSessionCookie, resolveTripActor } from "@/lib/session";
import { toPublicTripView } from "@/lib/privacy";

const action = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("finish") }),
  z.object({ kind: z.literal("visits"), keys: z.array(z.string()).max(500) }),
]);

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const parsed = action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "请重新选择到访地点。" }, { status: 400 });
  const trip = getTripById(id);
  if (!trip) return NextResponse.json({ error: "找不到这趟旅行。" }, { status: 404 });
  const actor = resolveTripActor(req, trip);
  if (!actor) return NextResponse.json({ error: "请用加入小队的浏览器打开。" }, { status: 403 });
  const plan = trip.plans.find(p => p.id === trip.activePlanId);
  if (trip.status !== "in_trip" || !plan) return NextResponse.json({ error: "先确认共同方案。" }, { status: 409 });
  if (parsed.data.kind === "finish") {
    if (actor.role !== "organizer") return NextResponse.json({ error: "由发起人结束旅行。" }, { status: 403 });
    if (trip.activeProposal) return NextResponse.json({ error: "先处理还在商量的行程调整。" }, { status: 409 });
    if (!trip.finishedAt) {
      trip.finishedAt = new Date().toISOString();
      trip.foxMessage = "这趟走完了。你去了哪几站？";
      saveTrip(trip);
    }
  } else {
    if (!trip.finishedAt) return NextResponse.json({ error: "旅行结束后可以记足迹。" }, { status: 409 });
    const valid = new Set(plan.days.flatMap(d => d.stops.map(s => d.day + ":" + s.id)));
    if (parsed.data.keys.some(k => !valid.has(k))) return NextResponse.json({ error: "行程里没有这个地点。" }, { status: 400 });
    actor.visitedStopKeys = [...new Set(parsed.data.keys)];
    writeAllTrips({ ...readAllTrips(), [id]: trip });
  }
  const response = NextResponse.json({ trip: toPublicTripView(trip, actor.id) });
  attachMemberSessionCookie(response, id, actor, req);
  return response;
}
