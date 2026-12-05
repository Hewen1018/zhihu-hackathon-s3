import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextResponse } from "next/server";
import {
  SEED_COMMUNITY_POSTS,
  type CommunityPostPublic,
  type CommunityPostType,
} from "./community";

const COOKIE_NAME = "synctrip_comm_uid";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const COMMUNITY_PHOTO_RE = /^[0-9a-f-]{36}\.webp$/;

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_FILE = path.join(DATA_DIR, "community-posts.json");
export const COMMUNITY_PHOTOS_DIR = path.join(DATA_DIR, "community-photos");

interface StoredComment {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

interface StoredPost {
  id: string;
  type: CommunityPostType;
  city: string;
  placeName: string;
  rating: number | null;
  content: string;
  tags: string[];
  photos: string[];
  authorId: string;
  authorName: string;
  createdAt: string;
  likedBy: string[];
  comments: StoredComment[];
  zhihuUrl?: string | null;
}

interface CommunityDb {
  posts: StoredPost[];
  seedLikes: Record<string, string[]>;
  seedComments: Record<string, StoredComment[]>;
}

const runtime = globalThis as typeof globalThis & {
  syncTripCommunityDb?: CommunityDb | null;
};

function emptyDb(): CommunityDb {
  return { posts: [], seedLikes: {}, seedComments: {} };
}

function readDb(): CommunityDb {
  if (runtime.syncTripCommunityDb) return runtime.syncTripCommunityDb;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(
        fs.readFileSync(STORE_FILE, "utf8")
      ) as Partial<CommunityDb>;
      const db: CommunityDb = {
        posts: Array.isArray(parsed.posts) ? parsed.posts : [],
        seedLikes:
          parsed.seedLikes && typeof parsed.seedLikes === "object"
            ? parsed.seedLikes
            : {},
        seedComments:
          parsed.seedComments && typeof parsed.seedComments === "object"
            ? parsed.seedComments
            : {},
      };
      runtime.syncTripCommunityDb = db;
      return db;
    }
  } catch {
    // fallback to empty
  }
  const db = emptyDb();
  runtime.syncTripCommunityDb = db;
  return db;
}

function writeDb(db: CommunityDb) {
  runtime.syncTripCommunityDb = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STORE_FILE}.${randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
    fs.renameSync(tmp, STORE_FILE);
  } catch {
    // 兼容只读托管环境，保留内存态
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

export function getCommunityUserId(req: Request): string | null {
  const raw = readCookie(req.headers.get("cookie"), COOKIE_NAME);
  return raw && UUID_RE.test(raw) ? raw : null;
}

export function getOrCreateCommunityUserId(req: Request): string {
  return getCommunityUserId(req) ?? randomUUID();
}

export function attachCommunityCookie(
  res: Response | NextResponse,
  uid: string
) {
  res.headers.append(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(uid)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 90}`
  );
}

export function listCommunityPosts(viewerId: string | null): CommunityPostPublic[] {
  const db = readDb();

  const userPosts: CommunityPostPublic[] = db.posts.map((p) => ({
    id: p.id,
    type: p.type,
    city: p.city,
    placeName: p.placeName,
    rating: p.rating,
    content: p.content,
    tags: p.tags,
    photos: p.photos.filter((f) => COMMUNITY_PHOTO_RE.test(f)),
    authorName: p.authorName,
    createdAt: p.createdAt,
    likes: p.likedBy.length,
    likedByMe: Boolean(viewerId && p.likedBy.includes(viewerId)),
    isMine: Boolean(viewerId && p.authorId === viewerId),
    isExample: false,
    zhihuUrl: p.zhihuUrl ?? null,
    comments: p.comments.map((c) => ({
      id: c.id,
      authorName: c.authorName,
      content: c.content,
      createdAt: c.createdAt,
      isMine: Boolean(viewerId && c.authorId === viewerId),
    })),
  }));

  const seedPosts: CommunityPostPublic[] = SEED_COMMUNITY_POSTS.map((s) => {
    const extraLikes = db.seedLikes[s.id] ?? [];
    const extraComments = db.seedComments[s.id] ?? [];
    return {
      id: s.id,
      type: s.type,
      city: s.city,
      placeName: s.placeName,
      rating: s.rating,
      content: s.content,
      tags: s.tags,
      photos: s.photos,
      authorName: s.authorName,
      createdAt: s.createdAt,
      likes: s.baseLikes + extraLikes.length,
      likedByMe: Boolean(viewerId && extraLikes.includes(viewerId)),
      isMine: false,
      isExample: true,
      zhihuUrl: s.zhihuUrl ?? null,
      comments: [
        ...s.comments.map((c) => ({ ...c, isMine: false })),
        ...extraComments.map((c) => ({
          id: c.id,
          authorName: c.authorName,
          content: c.content,
          createdAt: c.createdAt,
          isMine: Boolean(viewerId && c.authorId === viewerId),
        })),
      ],
    };
  });

  return [...userPosts, ...seedPosts].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export function createCommunityPost(params: {
  authorId: string;
  authorName: string;
  type: CommunityPostType;
  city: string;
  placeName: string;
  rating: number | null;
  content: string;
  tags: string[];
  photos: string[];
  zhihuUrl?: string | null;
}): CommunityPostPublic {
  const db = readDb();
  const post: StoredPost = {
    id: `post-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`,
    type: params.type,
    city: params.city.trim().slice(0, 20) || "杭州",
    placeName: params.placeName.trim().slice(0, 48),
    rating:
      typeof params.rating === "number" && params.rating >= 1 && params.rating <= 5
        ? Math.round(params.rating)
        : null,
    content: params.content.trim().slice(0, 800),
    tags: [...new Set(params.tags.map((t) => t.trim().slice(0, 14)).filter(Boolean))].slice(0, 5),
    photos: params.photos.filter((f) => COMMUNITY_PHOTO_RE.test(f)).slice(0, 4),
    authorId: params.authorId,
    authorName: params.authorName.trim().slice(0, 20) || "旅伴",
    createdAt: new Date().toISOString(),
    likedBy: [],
    comments: [],
    zhihuUrl: params.zhihuUrl || null,
  };
  db.posts.unshift(post);
  writeDb(db);
  return {
    id: post.id,
    type: post.type,
    city: post.city,
    placeName: post.placeName,
    rating: post.rating,
    content: post.content,
    tags: post.tags,
    photos: post.photos,
    authorName: post.authorName,
    createdAt: post.createdAt,
    likes: 0,
    likedByMe: false,
    isMine: true,
    isExample: false,
    zhihuUrl: post.zhihuUrl,
    comments: [],
  };
}

export function toggleCommunityLike(
  postId: string,
  viewerId: string
): CommunityPostPublic | null {
  const db = readDb();
  const userPost = db.posts.find((p) => p.id === postId);
  if (userPost) {
    userPost.likedBy = userPost.likedBy.includes(viewerId)
      ? userPost.likedBy.filter((u) => u !== viewerId)
      : [...userPost.likedBy, viewerId];
    writeDb(db);
    return listCommunityPosts(viewerId).find((p) => p.id === postId) ?? null;
  }
  const seed = SEED_COMMUNITY_POSTS.find((s) => s.id === postId);
  if (!seed) return null;
  const cur = db.seedLikes[postId] ?? [];
  db.seedLikes[postId] = cur.includes(viewerId)
    ? cur.filter((u) => u !== viewerId)
    : [...cur, viewerId];
  writeDb(db);
  return listCommunityPosts(viewerId).find((p) => p.id === postId) ?? null;
}

export function addCommunityComment(params: {
  postId: string;
  authorId: string;
  authorName: string;
  content: string;
}): CommunityPostPublic | null {
  const db = readDb();
  const comment: StoredComment = {
    id: `c-${Date.now().toString(36)}-${randomUUID().slice(0, 5)}`,
    authorId: params.authorId,
    authorName: params.authorName.trim().slice(0, 20) || "旅伴",
    content: params.content.trim().slice(0, 240),
    createdAt: new Date().toISOString(),
  };

  const userPost = db.posts.find((p) => p.id === params.postId);
  if (userPost) {
    userPost.comments.push(comment);
    writeDb(db);
    return listCommunityPosts(params.authorId).find((p) => p.id === params.postId) ?? null;
  }
  const seed = SEED_COMMUNITY_POSTS.find((s) => s.id === params.postId);
  if (!seed) return null;
  db.seedComments[params.postId] = [...(db.seedComments[params.postId] ?? []), comment];
  writeDb(db);
  return listCommunityPosts(params.authorId).find((p) => p.id === params.postId) ?? null;
}

export function deleteCommunityPost(
  postId: string,
  viewerId: string
): { ok: true; photos: string[] } | { ok: false; status: number; error: string } {
  const db = readDb();
  const idx = db.posts.findIndex((p) => p.id === postId);
  if (idx === -1) {
    return { ok: false, status: 404, error: "未找到这条帖子或示例帖不可删除。" };
  }
  const target = db.posts[idx];
  if (target.authorId !== viewerId) {
    return { ok: false, status: 403, error: "只能删除自己发布的帖子。" };
  }
  db.posts.splice(idx, 1);
  writeDb(db);
  return { ok: true, photos: target.photos };
}
