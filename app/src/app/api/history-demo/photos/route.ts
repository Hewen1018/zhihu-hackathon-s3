import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { VALID_NANJING_SPOT_IDS } from "@/lib/historyDemo";
import {
  attachDemoSessionCookie,
  getDemoAlbumDir,
  getDemoLitSpotIds,
  getDemoSessionId,
  getOrCreateDemoSessionId,
  saveDemoLitSpotIds,
} from "@/lib/historyDemoStore";
import { photoName } from "@/lib/travelPhotos";

export const runtime = "nodejs";

const MAX_BYTES = 10 * 1024 * 1024;

function getSpotId(req: Request): string | null {
  const spot = new URL(req.url).searchParams.get("stop") ?? "";
  return VALID_NANJING_SPOT_IDS.has(spot) ? spot : null;
}

export async function POST(req: Request) {
  const spotId = getSpotId(req);
  if (!spotId) return new Response("未找到对应示例地点。", { status: 400 });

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
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return new Response("请选择有效的 JPG、PNG 或 WebP 照片。", { status: 400 });
  }

  const { sessionId } = getOrCreateDemoSessionId(req);
  const dir = getDemoAlbumDir(sessionId, spotId);
  const name = `${randomUUID()}.webp`;
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), image, { flag: "wx" });

  // 上传照片时自动点亮该地点
  const currentLit = getDemoLitSpotIds(sessionId);
  const litSpotIds = currentLit.includes(spotId)
    ? currentLit
    : saveDemoLitSpotIds(sessionId, [...currentLit, spotId]);

  const res = Response.json({ name, litSpotIds });
  attachDemoSessionCookie(res, sessionId);
  return res;
}

async function handleReadOrDelete(req: Request, remove: boolean) {
  const spotId = getSpotId(req);
  const sessionId = getDemoSessionId(req);
  const name = new URL(req.url).searchParams.get("name") ?? "";
  if (!spotId || !sessionId || !photoName.test(name)) {
    return new Response(null, { status: 404 });
  }
  const file = path.join(getDemoAlbumDir(sessionId, spotId), name);
  try {
    if (remove) {
      await unlink(file);
      return new Response(null, { status: 204 });
    }
    return new Response(new Uint8Array(await readFile(file)), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      return new Response(null, { status: 404 });
    }
    throw e;
  }
}

export function GET(req: Request) {
  return handleReadOrDelete(req, false);
}

export function DELETE(req: Request) {
  return handleReadOrDelete(req, true);
}
