import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachCommunityCookie,
  createCommunityPost,
  getCommunityUserId,
  getOrCreateCommunityUserId,
  listCommunityPosts,
} from "@/lib/communityStore";

export const runtime = "nodejs";

const CreatePostSchema = z.object({
  type: z.enum(["review", "tip", "moment"]),
  city: z.string().trim().min(1, "请填写城市").max(20),
  placeName: z.string().trim().max(48).optional().default(""),
  rating: z.number().int().min(1).max(5).nullable().optional().default(null),
  content: z.string().trim().min(2, "写点真实感受或建议吧").max(800),
  tags: z.array(z.string().max(14)).max(5).optional().default([]),
  photos: z.array(z.string()).max(4).optional().default([]),
  authorName: z.string().trim().min(1, "请填写昵称").max(20).optional().default("旅伴"),
  zhihuUrl: z
    .string()
    .trim()
    .url("请输入有效的知乎链接")
    .refine(
      (u) => /^https:\/\/([a-z0-9-]+\.)?zhihu\.com\//i.test(u),
      "仅支持填写 zhihu.com 链接"
    )
    .optional()
    .or(z.literal(""))
    .nullable(),
});

export async function GET(req: Request) {
  const viewerId = getCommunityUserId(req);
  const posts = listCommunityPosts(viewerId);
  return NextResponse.json({ posts });
}

export async function POST(req: Request) {
  const parsed = CreatePostSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "发布内容格式有误" },
      { status: 400 }
    );
  }

  const uid = getOrCreateCommunityUserId(req);
  const post = createCommunityPost({
    authorId: uid,
    authorName: parsed.data.authorName || "旅伴",
    type: parsed.data.type,
    city: parsed.data.city,
    placeName: parsed.data.placeName || parsed.data.city,
    rating: parsed.data.rating ?? null,
    content: parsed.data.content,
    tags: parsed.data.tags,
    photos: parsed.data.photos,
    zhihuUrl: parsed.data.zhihuUrl || null,
  });

  const res = NextResponse.json({ post }, { status: 201 });
  attachCommunityCookie(res, uid);
  return res;
}
