import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";

export function albumDir(trip: string, member: string, stop: string) {
  const key = createHash("sha256").update(JSON.stringify([trip,member,stop])).digest("hex");
  return path.join(process.cwd(), ".data", "albums", key);
}
export const photoName = /^[0-9a-f-]{36}\.webp$/;
export function listPhotos(dir: string) {
  try { return readdirSync(dir).filter(name => photoName.test(name)); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return []; throw e; }
}
