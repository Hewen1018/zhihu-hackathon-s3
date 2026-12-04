import { NextResponse } from "next/server";
import { toInvitePreviewView } from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { getTripById } from "@/lib/store";

/**
 * 公开邀请预览接口（只读不占位）：
 * 朋友点开邀请链接时先看到谁发起、去哪儿、什么时候出发、还剩几个名额、是否需口令；
 * 若当前浏览器已加入本队，自动识别返回 alreadyJoinedMember，直接跳回自己的页面！
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const trip = getTripById(id);
    if (!trip) {
      return NextResponse.json({ error: "未找到该行程" }, { status: 404 });
    }

    const existing = resolveTripActor(req, trip);
    const alreadyJoined = existing
      ? { id: existing.id, name: existing.name, role: existing.role }
      : null;

    return NextResponse.json({
      preview: toInvitePreviewView(trip, alreadyJoined),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "读取邀请信息失败" },
      { status: 500 }
    );
  }
}
