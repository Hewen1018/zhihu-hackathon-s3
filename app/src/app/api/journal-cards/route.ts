import { unlink } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  JOURNAL_PHOTOS_DIR,
  JOURNAL_PHOTO_RE,
  attachJournalCookie,
  createJournalCard,
  deleteJournalCard,
  getJournalUserId,
  getOrCreateJournalUserId,
  isValidJournalPhotoRef,
  listJournalCards,
} from "@/lib/journalStore";

export const runtime = "nodejs";

const CreateSchema = z.object({
  scopeKey: z.string().trim().min(1).max(120),
  city: z.string().trim().min(1).max(20),
  placeName: z.string().trim().min(1).max(60),
  category: z.enum(["sight", "meal", "rest", "indoor"]).default("sight"),
  note: z.string().trim().max(160).default(""),
  style: z.enum(["sticker", "polaroid", "watercolor", "postcard", "foodie"]).default("sticker"),
  stamp: z.string().trim().max(12).default("到此一游"),
  rating: z.number().int().min(1).max(5).nullable().optional().default(null),
  photo: z.string().trim().refine(isValidJournalPhotoRef, "图片引用无效"),
  dateLabel: z.string().trim().max(20).optional().default(""),
  foxNote: z.string().trim().max(80).optional().default(""),
});

export async function GET(req: Request) {
  const scopeKey = new URL(req.url).searchParams.get("scopeKey");
  const uid = getJournalUserId(req);
  return NextResponse.json({ cards: listJournalCards(uid, scopeKey) });
}

export async function POST(req: Request) {
  const parsed = CreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "手账卡片格式有误" },
      { status: 400 }
    );
  }
  const uid = getOrCreateJournalUserId(req);
  const card = createJournalCard({
    ownerId: uid,
    ...parsed.data,
    rating: parsed.data.rating ?? null,
    dateLabel: parsed.data.dateLabel || new Date().toISOString().slice(0, 10),
  });
  const res = NextResponse.json({ card }, { status: 201 });
  attachJournalCookie(res, uid);
  return res;
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const uid = getJournalUserId(req);
  if (!id || !uid) {
    return NextResponse.json({ error: "无权删除该手账卡" }, { status: 403 });
  }
  const result = deleteJournalCard(id, uid);
  if (!result.ok) {
    return NextResponse.json({ error: "未找到或无权删除" }, { status: result.status });
  }
  if (result.photoToRemove && JOURNAL_PHOTO_RE.test(result.photoToRemove)) {
    await unlink(path.join(JOURNAL_PHOTOS_DIR, result.photoToRemove)).catch(
      () => undefined
    );
  }
  return new NextResponse(null, { status: 204 });
}
