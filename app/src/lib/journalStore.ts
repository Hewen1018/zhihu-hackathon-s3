import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextResponse } from "next/server";
import type {
  JournalCardCategory,
  JournalCardRecord,
  JournalCardStyle,
} from "./journalCard";

const COOKIE_NAME = "synctrip_journal_uid";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const JOURNAL_PHOTO_RE = /^[0-9a-f-]{36}\.webp$/;
const STATIC_DEMO_PHOTO_RE = /^\/demo-photos\/[a-z0-9-]+\.webp$/;

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_FILE = path.join(DATA_DIR, "journal-cards.json");
export const JOURNAL_PHOTOS_DIR = path.join(DATA_DIR, "journal-photos");

interface StoredJournalCard extends JournalCardRecord {
  ownerId: string;
}

interface JournalDb {
  cards: StoredJournalCard[];
}

const runtime = globalThis as typeof globalThis & {
  syncTripJournalDb?: JournalDb | null;
};

function readDb(): JournalDb {
  if (runtime.syncTripJournalDb) return runtime.syncTripJournalDb;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(
        fs.readFileSync(STORE_FILE, "utf8")
      ) as Partial<JournalDb>;
      const db: JournalDb = {
        cards: Array.isArray(parsed.cards) ? parsed.cards : [],
      };
      runtime.syncTripJournalDb = db;
      return db;
    }
  } catch {
    // ignore corrupted read
  }
  const db: JournalDb = { cards: [] };
  runtime.syncTripJournalDb = db;
  return db;
}

function writeDb(db: JournalDb) {
  runtime.syncTripJournalDb = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STORE_FILE}.${randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
    fs.renameSync(tmp, STORE_FILE);
  } catch {
    // 兼容只读托管环境
  }
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getJournalUserId(req: Request): string | null {
  const raw = readCookie(req.headers.get("cookie"), COOKIE_NAME);
  return raw && UUID_RE.test(raw) ? raw : null;
}

export function getOrCreateJournalUserId(req: Request): string {
  return getJournalUserId(req) ?? randomUUID();
}

export function attachJournalCookie(
  res: Response | NextResponse,
  uid: string
) {
  res.headers.append(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(uid)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 90}`
  );
}

export function isValidJournalPhotoRef(ref: string): boolean {
  return JOURNAL_PHOTO_RE.test(ref) || STATIC_DEMO_PHOTO_RE.test(ref);
}

export function listJournalCards(
  ownerId: string | null,
  scopeKey?: string | null
): JournalCardRecord[] {
  if (!ownerId) return [];
  const db = readDb();
  return db.cards
    .filter((c) => c.ownerId === ownerId && (!scopeKey || c.scopeKey === scopeKey))
    .map((c) => ({
      id: c.id,
      scopeKey: c.scopeKey,
      city: c.city,
      placeName: c.placeName,
      category: c.category,
      note: c.note,
      style: c.style,
      stamp: c.stamp,
      rating: c.rating,
      photo: c.photo,
      dateLabel: c.dateLabel,
      foxNote: c.foxNote || undefined,
      createdAt: c.createdAt,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createJournalCard(params: {
  ownerId: string;
  scopeKey: string;
  city: string;
  placeName: string;
  category: JournalCardCategory;
  note: string;
  style: JournalCardStyle;
  stamp: string;
  rating: number | null;
  photo: string;
  dateLabel: string;
  foxNote?: string;
}): JournalCardRecord {
  const db = readDb();
  const cleanFoxNote = (params.foxNote ?? "").trim().slice(0, 80);
  const card: StoredJournalCard = {
    id: `jc-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`,
    ownerId: params.ownerId,
    scopeKey: params.scopeKey.slice(0, 120),
    city: params.city.trim().slice(0, 20) || "杭州",
    placeName: params.placeName.trim().slice(0, 60) || "旅途一站",
    category: params.category,
    note: params.note.trim().slice(0, 160),
    style: params.style,
    stamp: params.stamp.trim().slice(0, 12) || "到此一游",
    rating:
      typeof params.rating === "number" && params.rating >= 1 && params.rating <= 5
        ? Math.round(params.rating)
        : null,
    photo: isValidJournalPhotoRef(params.photo)
      ? params.photo
      : "/demo-photos/hz-baidi.webp",
    dateLabel: params.dateLabel.trim().slice(0, 20) || new Date().toISOString().slice(0, 10),
    foxNote: cleanFoxNote || undefined,
    createdAt: new Date().toISOString(),
  };
  db.cards.unshift(card);
  writeDb(db);
  return {
    id: card.id,
    scopeKey: card.scopeKey,
    city: card.city,
    placeName: card.placeName,
    category: card.category,
    note: card.note,
    style: card.style,
    stamp: card.stamp,
    rating: card.rating,
    photo: card.photo,
    dateLabel: card.dateLabel,
    foxNote: card.foxNote,
    createdAt: card.createdAt,
  };
}

export function deleteJournalCard(
  id: string,
  ownerId: string
): { ok: true; photoToRemove: string | null } | { ok: false; status: number } {
  const db = readDb();
  const idx = db.cards.findIndex((c) => c.id === id);
  if (idx === -1) return { ok: false, status: 404 };
  const target = db.cards[idx];
  if (target.ownerId !== ownerId) return { ok: false, status: 403 };
  db.cards.splice(idx, 1);
  writeDb(db);
  const stillUsed = db.cards.some((c) => c.photo === target.photo);
  return {
    ok: true,
    photoToRemove:
      !stillUsed && JOURNAL_PHOTO_RE.test(target.photo) ? target.photo : null,
  };
}
