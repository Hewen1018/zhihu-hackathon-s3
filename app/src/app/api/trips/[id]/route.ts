import { NextResponse } from "next/server";
import {
  ForbiddenTripAccessError,
  toInvitePreviewView,
  toPublicTripView,
} from "@/lib/privacy";
import { resolveTripActor } from "@/lib/session";
import { deleteTripById, getTripById } from "@/lib/store";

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
    const actor = resolveTripActor(req, trip);
    if (!actor) {
      // 正式多人小队未加入时，返回 403 同时附上公开邀请预览，方便前端渲染「加入 / 满员」引导页
      return NextResponse.json(
        {
          error:
            trip.mode === "multiplayer"
              ? "你尚未加入这趟小队，或已被发起人移出。请先通过邀请口令加入。"
              : "非本小队成员无法读取任何进度或底线。",
          needsJoin: trip.mode === "multiplayer",
          preview:
            trip.mode === "multiplayer"
              ? toInvitePreviewView(trip, null)
              : undefined,
        },
        { status: 403 }
      );
    }
    return NextResponse.json({ trip: toPublicTripView(trip, actor.id) });
  } catch (err) {
    if (err instanceof ForbiddenTripAccessError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "读取行程失败" },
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
    if (trip.mode === "multiplayer") {
      const actor = resolveTripActor(req, trip);
      if (!actor || actor.role !== "organizer") {
        return NextResponse.json(
          { error: "只有小队发起人可以删除多人行程房间。" },
          { status: 403 }
        );
      }
    }
    deleteTripById(id);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "删除行程失败" },
      { status: 500 }
    );
  }
}
