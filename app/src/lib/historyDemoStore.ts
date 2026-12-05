import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextResponse } from "next/server";
import {
  ALL_DEMO_SPOTS,
  DEFAULT_LIT_DEMO_IDS,
  DEFAULT_LIT_GUANGZHOU_IDS,
  DEFAULT_LIT_NANJING_IDS,
  GUANGZHOU_DEMO_META,
  NANJING_DEMO_META,
  VALID_DEMO_SPOT_IDS,
  type DemoCityId,
} from "./historyDemo";
import { albumDir, listPhotos } from "./travelPhotos";

const COOKIE_NAME = "synctrip_fp_demo";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "history-demo-state.json");

type StoredStateMap = Record<
  string,
  { litSpotIds: string[]; hasGuangzhouInit?: boolean; updatedAt: string }
>;

function readCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getDemoSessionId(req: Request): string | null {
  const raw = readCookieValue(req.headers.get("cookie"), COOKIE_NAME);
  return raw && UUID_RE.test(raw) ? raw : null;
}

export function getOrCreateDemoSessionId(req: Request): {
  sessionId: string;
  isNew: boolean;
} {
  const existing = getDemoSessionId(req);
  if (existing) return { sessionId: existing, isNew: false };
  return { sessionId: randomUUID(), isNew: true };
}

export function attachDemoSessionCookie(res: Response | NextResponse, sessionId: string) {
  const value = `${COOKIE_NAME}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 60}`;
  res.headers.append("Set-Cookie", value);
}

function readAllDemoStates(): StoredStateMap {
  try {
    if (!fs.existsSync(STATE_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as StoredStateMap) : {};
  } catch {
    return {};
  }
}

function writeAllDemoStates(states: StoredStateMap): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STATE_FILE}.${randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(states, null, 2), "utf8");
    fs.renameSync(tmp, STATE_FILE);
    return true;
  } catch {
    return false;
  }
}

export function sanitizeSpotIds(ids: string[]): string[] {
  const seen = new Set<string>();
  for (const id of ids) {
    if (VALID_DEMO_SPOT_IDS.has(id)) seen.add(id);
  }
  return [...seen];
}

export function getDemoLitSpotIds(sessionId: string | null): string[] {
  if (!sessionId) return [...DEFAULT_LIT_DEMO_IDS];
  const all = readAllDemoStates();
  const entry = all[sessionId];
  if (!entry || !Array.isArray(entry.litSpotIds)) {
    return [...DEFAULT_LIT_DEMO_IDS];
  }
  const clean = sanitizeSpotIds(entry.litSpotIds);
  // 兼容旧会话：首次升级新增广州示例时，补上广州默认点亮地点，不影响已有南京记录
  if (!entry.hasGuangzhouInit && !clean.some((id) => id.startsWith("gz-"))) {
    return sanitizeSpotIds([...clean, ...DEFAULT_LIT_GUANGZHOU_IDS]);
  }
  return clean;
}

export function saveDemoLitSpotIds(sessionId: string, ids: string[]): string[] {
  const clean = sanitizeSpotIds(ids);
  const all = readAllDemoStates();
  all[sessionId] = {
    litSpotIds: clean,
    hasGuangzhouInit: true,
    updatedAt: new Date().toISOString(),
  };
  writeAllDemoStates(all);
  return clean;
}

export function resetDemoCityLitIds(
  sessionId: string,
  city?: DemoCityId
): string[] {
  if (!city) {
    return saveDemoLitSpotIds(sessionId, DEFAULT_LIT_DEMO_IDS);
  }
  const current = getDemoLitSpotIds(sessionId);
  const prefix = city === "guangzhou" ? "gz-" : "nj-";
  const kept = current.filter((id) => !id.startsWith(prefix));
  const defaults =
    city === "guangzhou" ? DEFAULT_LIT_GUANGZHOU_IDS : DEFAULT_LIT_NANJING_IDS;
  return saveDemoLitSpotIds(sessionId, [...kept, ...defaults]);
}

export function getDemoAlbumDir(sessionId: string, spotId: string): string {
  const metaId = spotId.startsWith("gz-")
    ? GUANGZHOU_DEMO_META.id
    : NANJING_DEMO_META.id;
  return albumDir(metaId, sessionId, spotId);
}

export function listDemoPhotosBySpot(sessionId: string | null): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const spot of ALL_DEMO_SPOTS) {
    out[spot.id] = sessionId ? listPhotos(getDemoAlbumDir(sessionId, spot.id)) : [];
  }
  return out;
}
