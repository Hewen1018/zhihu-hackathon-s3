import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextResponse } from "next/server";
import {
  DEFAULT_LIT_NANJING_IDS,
  NANJING_DEMO_META,
  NANJING_DEMO_SPOTS,
  VALID_NANJING_SPOT_IDS,
} from "./historyDemo";
import { albumDir, listPhotos } from "./travelPhotos";

const COOKIE_NAME = "synctrip_fp_demo";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "history-demo-state.json");

type StoredStateMap = Record<string, { litSpotIds: string[]; updatedAt: string }>;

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
    if (VALID_NANJING_SPOT_IDS.has(id)) seen.add(id);
  }
  return [...seen];
}

export function getDemoLitSpotIds(sessionId: string | null): string[] {
  if (!sessionId) return [...DEFAULT_LIT_NANJING_IDS];
  const entry = readAllDemoStates()[sessionId];
  if (!entry || !Array.isArray(entry.litSpotIds)) {
    return [...DEFAULT_LIT_NANJING_IDS];
  }
  return sanitizeSpotIds(entry.litSpotIds);
}

export function saveDemoLitSpotIds(sessionId: string, ids: string[]): string[] {
  const clean = sanitizeSpotIds(ids);
  const all = readAllDemoStates();
  all[sessionId] = { litSpotIds: clean, updatedAt: new Date().toISOString() };
  writeAllDemoStates(all);
  return clean;
}

export function getDemoAlbumDir(sessionId: string, spotId: string): string {
  return albumDir(NANJING_DEMO_META.id, sessionId, spotId);
}

export function listDemoPhotosBySpot(sessionId: string | null): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const spot of NANJING_DEMO_SPOTS) {
    out[spot.id] = sessionId ? listPhotos(getDemoAlbumDir(sessionId, spot.id)) : [];
  }
  return out;
}
