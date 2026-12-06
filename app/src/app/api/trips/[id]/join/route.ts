import { NextResponse } from "next/server";
import { z } from "zod";
import { toPublicTripView } from "@/lib/privacy";
import {
  attachMemberSessionCookie,
  readMemberSessionFromRequest,
} from "@/lib/session";
import { joinTripMember } from "@/lib/store";

const JoinSchema = z.object({
  displayName: z.string().trim().min(1, "请填写你的称呼").max(20),
  passcode: z.string().optional().nullable().default(null),
  inviteToken: z.string().optional().nullable().default(null),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = JoinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "请检查称呼与口令格式" },
        { status: 400 }
      );
    }

    const existingCred = readMemberSessionFromRequest(req, id);
    const result = joinTripMember({
      tripId: id,
      inviteToken: parsed.data.inviteToken,
      displayName: parsed.data.displayName,
      passcode: parsed.data.passcode,
      existingCred,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.status }
      );
    }

    const res = NextResponse.json({
      alreadyJoined: result.alreadyJoined,
      trip: toPublicTripView(result.trip, result.member.id),
      memberToken: `${result.member.id}.${result.member.sessionToken}`,
    });
    attachMemberSessionCookie(res, result.trip.id, result.member, req);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "加入小队失败" },
      { status: 500 }
    );
  }
}
