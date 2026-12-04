import { NextResponse } from "next/server";
import { z } from "zod";
import {
  applyOrDismissChangeProposal,
  createChangeProposal,
} from "@/lib/planner";
import { ForbiddenTripAccessError, toPublicTripView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById, saveTrip } from "@/lib/store";

const CreateProposalSchema = z.object({
  baseRevision: z.number().int().nonnegative(),
  scenario: z.string().min(1).max(60),
  note: z.string().max(160).optional().default(""),
  targetDays: z.array(z.number().int().positive()).min(1),
  isGentleRelay: z.boolean().optional().default(false),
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
    const parsed = CreateProposalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "提议参数不合法" },
        { status: 400 }
      );
    }

    const res = createChangeProposal(trip, {
      proposerId: actor.id,
      proposerName: actor.name,
      isGentleRelay: parsed.data.isGentleRelay,
      scenario: parsed.data.scenario,
      note: parsed.data.note,
      targetDays: parsed.data.targetDays,
      baseRevision: parsed.data.baseRevision,
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "发起商量提议失败", conflict: res.conflict },
        { status: res.conflict ? 409 : 400 }
      );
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
      { error: err instanceof Error ? err.message : "发起商量提议失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(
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

    const res = applyOrDismissChangeProposal(trip, "dismiss");
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    saveTrip(res.trip);
    return NextResponse.json({
      message: res.summary,
      trip: toPublicTripView(res.trip, actor.id),
    });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "取消提议失败" },
      { status: 500 }
    );
  }
}
