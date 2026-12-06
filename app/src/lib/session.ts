import crypto from "node:crypto";
import type { NextResponse } from "next/server";
import type { MemberRecord, Trip } from "./types";

export function generateOpaqueToken(bytes = 18): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getMemberCookieName(tripId: string): string {
  const safe = tripId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `synctrip_m_${safe}`;
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function readMemberSessionFromRequest(
  req: Request,
  tripId: string
): { memberId: string; sessionToken: string } | null {
  // 1) 优先从 HttpOnly Cookie 读取（真实多浏览器/多设备会话凭证）
  const cookies = parseCookies(req.headers.get("cookie"));
  const rawCookie = cookies[getMemberCookieName(tripId)];
  if (rawCookie) {
    const dot = rawCookie.indexOf(".");
    if (dot > 0) {
      return {
        memberId: rawCookie.slice(0, dot),
        sessionToken: rawCookie.slice(dot + 1),
      };
    }
  }

  // 2) 允许通过专用令牌请求头传参（供自动化并发测试脚本使用，绝不接受未验证的裸 x-member-id）
  const headerToken = req.headers.get("x-member-token")?.trim();
  if (headerToken) {
    const dot = headerToken.indexOf(".");
    if (dot > 0) {
      return {
        memberId: headerToken.slice(0, dot),
        sessionToken: headerToken.slice(dot + 1),
      };
    }
  }

  return null;
}

/**
 * 严格解析当前请求对应的合法成员：
 * - 正式多人小队（mode === "multiplayer"）：只认服务端签发的 sessionToken（Cookie / x-member-token），
 *   彻底杜绝通过改 x-member-id 偷看或冒充他人！被发起人移除后旧凭证立刻失效返回 null（403）。
 * - 单人试玩模式（mode === "demo" 或旧版演示数据）：允许通过 x-member-id 切换 A/B/C/OUTSIDER 视角。
 */
export function resolveTripActor(req: Request, trip: Trip): MemberRecord | null {
  const isMultiplayer = trip.mode === "multiplayer";

  if (isMultiplayer) {
    const cred = readMemberSessionFromRequest(req, trip.id);
    if (!cred) return null;
    const member = trip.members.find((m) => m.id === cred.memberId);
    if (!member || !member.sessionToken) return null;
    // 恒定时间比对防时序猜测
    if (!safeTimingEqual(member.sessionToken, cred.sessionToken)) {
      return null;
    }
    return member;
  }

  // 单人试玩房间：兼容 x-member-id 视角切换
  const demoActorId = req.headers.get("x-member-id")?.trim() || "";
  if (!demoActorId) return null;
  return trip.members.find((m) => m.id === demoActorId) ?? null;
}

export function attachMemberSessionCookie(
  res: NextResponse,
  tripId: string,
  member: MemberRecord,
  req?: Request
) {
  if (!member.sessionToken) return;
  const forwardedProto = req?.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const isHttps =
    forwardedProto === "https" ||
    Boolean(req?.url.startsWith("https://"));
  res.cookies.set({
    name: getMemberCookieName(tripId),
    value: `${member.id}.${member.sessionToken}`,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 同一浏览器可回看自己的旅行
  });
}
