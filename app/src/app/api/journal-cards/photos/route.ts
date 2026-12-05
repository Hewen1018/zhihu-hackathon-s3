import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import {
  JOURNAL_PHOTOS_DIR,
  JOURNAL_PHOTO_RE,
  attachJournalCookie,
  getOrCreateJournalUserId,
} from "@/lib/journalStore";

export const runtime = "nodejs";

const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length")) > MAX_BYTES) {
    return new Response("每张照片最大 10 MB。", { status: 413 });
  }
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > MAX_BYTES) {
    return new Response("每张照片最大 10 MB。", { status: 413 });
  }

  let image: Buffer;
  try {
    const input = sharp(raw, { limitInputPixels: 64000000 });
    const { format } = await input.metadata();
    if (!["jpeg", "png", "webp"].includes(format ?? "")) throw Error();
    image = await input
      .rotate()
      .resize({
        width: 1400,
        height: 1400,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 84 })
      .toBuffer();
  } catch {
    return new Response("请选择有效的 JPG、PNG 或 WebP 照片。", { status: 400 });
  }

  const uid = getOrCreateJournalUserId(req);
  const name = `${randomUUID()}.webp`;
  await mkdir(JOURNAL_PHOTOS_DIR, { recursive: true });
  await writeFile(path.join(JOURNAL_PHOTOS_DIR, name), image, { flag: "wx" });

  const res = Response.json({ name });
  attachJournalCookie(res, uid);
  return res;
}

export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  if (!JOURNAL_PHOTO_RE.test(name)) {
    return new Response(null, { status: 404 });
  }
  try {
    const buf = await readFile(path.join(JOURNAL_PHOTOS_DIR, name));
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      return new Response(null, { status: 404 });
    }
    throw e;
  }
}
