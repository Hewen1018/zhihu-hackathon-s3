import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getTripById } from "@/lib/store";
import { resolveTripActor } from "@/lib/session";
import { albumDir, photoName } from "@/lib/travelPhotos";

type Context = {params: Promise<{id:string}>};
async function authorize(req: Request, ctx: Context) {
  const {id} = await ctx.params;
  const trip = getTripById(id);
  const stop = new URL(req.url).searchParams.get("stop") ?? "";
  const actor = trip?.mode === "multiplayer" && resolveTripActor(req,trip);
  if (!trip?.finishedAt || !actor || !actor.visitedStopKeys?.includes(stop)) return null;
  return albumDir(id,actor.id,stop);
}
export async function POST(req: Request, ctx: Context) {
  const dir = await authorize(req,ctx);
  if (!dir) return new Response(null,{status:403});
  const max = 10 * 1024 * 1024;
  if (Number(req.headers.get("content-length")) > max) return new Response("每张照片最大 10 MB",{status:413});
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > max) return new Response("每张照片最大 10 MB",{status:413});
  let image: Buffer;
  try {
    const input = sharp(raw,{limitInputPixels: 64000000});
    const {format} = await input.metadata();
    if (!["jpeg","png","webp"].includes(format ?? "")) throw Error();
    image = await input.rotate().resize({width:1600,height:1600,fit:"inside",withoutEnlargement:true}).webp({quality:82}).toBuffer();
  } catch { return new Response("请选择有效的 JPG、PNG 或 WebP 照片。",{status:400}); }
  const name = randomUUID()+".webp";
  await mkdir(dir,{recursive:true});
  await writeFile(path.join(dir,name),image,{flag:"wx"});
  return Response.json({name});
}
async function photo(req: Request, ctx: Context, remove: boolean) {
  const dir = await authorize(req,ctx);
  const name = new URL(req.url).searchParams.get("name") ?? "";
  if (!dir || !photoName.test(name)) return new Response(null,{status:404});
  try {
    const file = path.join(dir,name);
    if (remove) { await unlink(file); return new Response(null,{status:204}); }
    return new Response(new Uint8Array(await readFile(file)),{headers:{"Content-Type":"image/webp","Cache-Control":"private, no-store"}});
  } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return new Response(null,{status:404}); throw e; }
}
export function GET(req: Request,ctx: Context) { return photo(req,ctx,false); }
export function DELETE(req: Request,ctx: Context) { return photo(req,ctx,true); }
