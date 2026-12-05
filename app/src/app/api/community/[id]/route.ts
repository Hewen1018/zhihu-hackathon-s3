import { unlink } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  COMMUNITY_PHOTOS_DIR,
  COMMUNITY_PHOTO_RE,
  addCommunityComment,
  attachCommunityCookie,
  deleteCommunityPost,
  getCommunityUserId,
  getOrCreateCommunityUserId,
  toggleCommunityLike,
} from "@/lib/communityStore";

export const runtime = "nodejs";

const ActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("like") }),
  z.object({
    action: z.literal("comment"),
    authorName: z.string().trim().max(20).optional().default("旅伴"),
    content: z.string().trim().min(1, "写一句评论再发吧").max(240),
  }),
]);

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "请求参数不正确" },
      { status: 400 }
    );
  }

  const uid = getOrCreateCommunityUserId(req);
  const updated =
    parsed.data.action === "like"
      ? toggleCommunityLike(id, uid)
      : addCommunityComment({
          postId: id,
          authorId: uid,
          authorName: parsed.data.authorName || "旅伴",
          content: parsed.data.content,
        });

  if (!updated) {
    return NextResponse.json({ error: "未找到这条帖子" }, { status: 404 });
  }

  const res = NextResponse.json({ post: updated });
  attachCommunityCookie(res, uid);
  return res;
}

export async function DELETE(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const uid = getCommunityUserId(req);
  if (!uid) {
    return NextResponse.json({ error: "只能删除自己发布的帖子" }, { status: 403 });
  }
  const result = deleteCommunityPost(id, uid);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  for (const name of result.photos) {
    if (!COMMUNITY_PHOTO_RE.test(name)) continue;
    await unlink(path.join(COMMUNITY_PHOTOS_DIR, name)).catch(() => undefined);
  }
  return new NextResponse(null, { status: 204 });
}
