import { NextResponse } from "next/server";
import { z } from "zod";
import { VALID_DEMO_SPOT_IDS } from "@/lib/historyDemo";
import {
  attachDemoSessionCookie,
  getDemoLitSpotIds,
  getDemoSessionId,
  getOrCreateDemoSessionId,
  listDemoPhotosBySpot,
  resetDemoCityLitIds,
  saveDemoLitSpotIds,
} from "@/lib/historyDemoStore";

export const runtime = "nodejs";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("toggle"), spotId: z.string() }),
  z.object({ action: z.literal("set"), litSpotIds: z.array(z.string()).max(60) }),
  z.object({
    action: z.literal("reset"),
    city: z.enum(["nanjing", "guangzhou"]).optional(),
  }),
]);

export async function GET(req: Request) {
  const sessionId = getDemoSessionId(req);
  return NextResponse.json({
    litSpotIds: getDemoLitSpotIds(sessionId),
    photosBySpot: listDemoPhotosBySpot(sessionId),
  });
}

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "请求参数不正确。" }, { status: 400 });
  }

  const { sessionId } = getOrCreateDemoSessionId(req);
  let nextIds: string[];

  if (parsed.data.action === "reset") {
    nextIds = resetDemoCityLitIds(sessionId, parsed.data.city);
  } else if (parsed.data.action === "toggle") {
    const { spotId } = parsed.data;
    if (!VALID_DEMO_SPOT_IDS.has(spotId)) {
      return NextResponse.json({ error: "示例里没有这个地点。" }, { status: 400 });
    }
    const current = getDemoLitSpotIds(sessionId);
    const updated = current.includes(spotId)
      ? current.filter((id) => id !== spotId)
      : [...current, spotId];
    nextIds = saveDemoLitSpotIds(sessionId, updated);
  } else {
    nextIds = saveDemoLitSpotIds(sessionId, parsed.data.litSpotIds);
  }

  const res = NextResponse.json({ litSpotIds: nextIds });
  attachDemoSessionCookie(res, sessionId);
  return res;
}
