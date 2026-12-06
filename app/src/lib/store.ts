import fs from "node:fs";
import path from "node:path";
import type { MemberRecord, Trip, TripLodging } from "./types";
import { sanitizeTripLodging } from "./hangzhouLodging";
import { buildPersonaCard } from "./rules";
import { generateOpaqueToken, safeTimingEqual } from "./session";

const DATA_DIR = path.join(process.cwd(), ".data");
const TRIPS_FILE = path.join(DATA_DIR, "trips.json");

// 单进程权威内存表：保证同一 Node 进程内最后 1 个名额并发加入的 100% 原子性，
// 同时支持只读磁盘托管环境平滑降级，不因写入失败而 500
// Route handlers and server-rendered history can load separate module instances.
const runtime = globalThis as typeof globalThis & {
  syncTripStore?: { memoryTrips: Record<string, Trip> | null; diskWritable: boolean };
};
const state = runtime.syncTripStore ??= { memoryTrips: null, diskWritable: true };

export function getStorageMode(): "disk" | "memory-fallback" {
  return state.diskWritable ? "disk" : "memory-fallback";
}

function hydrateMemoryTrips(): Record<string, Trip> {
  if (state.memoryTrips !== null) {
    return state.memoryTrips;
  }
  try {
    if (fs.existsSync(TRIPS_FILE)) {
      const raw = fs.readFileSync(TRIPS_FILE, "utf8");
      state.memoryTrips = JSON.parse(raw) as Record<string, Trip>;
      return state.memoryTrips;
    }
  } catch {
    // 读取失败时以空表兜底
  }
  state.memoryTrips = {};
  return state.memoryTrips;
}

export function readAllTrips(): Record<string, Trip> {
  return hydrateMemoryTrips();
}

export function writeAllTrips(trips: Record<string, Trip>) {
  state.memoryTrips = trips;
  if (!state.diskWritable) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    // 原子临时文件落盘，防止并发写入半截 JSON
    const tmpFile = `${TRIPS_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(trips, null, 2), "utf8");
    fs.renameSync(tmpFile, TRIPS_FILE);
  } catch {
    try {
      fs.writeFileSync(TRIPS_FILE, JSON.stringify(trips, null, 2), "utf8");
    } catch {
      state.diskWritable = false;
    }
  }
}

export function getTripById(id: string): Trip | null {
  const trips = readAllTrips();
  if (trips[id]) {
    const trip = structuredClone(trips[id]);
    // 旧数据没有 lodgingStatus：已存了分店坐标就视为已订，否则视为还没定
    if (!trip.lodgingStatus) {
      trip.lodgingStatus = trip.bookedHotel ? "booked" : "not_yet";
    }
    return trip;
  }
  // 兼容旧版直接访问 /trip/hz-demo
  if (id === "hz-demo") {
    return seedHangzhouDemoTrip(true, false);
  }
  return null;
}

export function saveTrip(trip: Trip): Trip {
  const trips = readAllTrips();
  if (trips[trip.id]?.finishedAt) throw new Error("这趟旅行已经结束。");
  trips[trip.id] = structuredClone(trip);
  writeAllTrips(trips);
  return trip;
}

export function deleteTripById(id: string): boolean {
  const trips = readAllTrips();
  if (!trips[id]) return false;
  delete trips[id];
  writeAllTrips(trips);
  return true;
}

/**
 * 正式多人协作小队建队：
 * - 只先占发起人自己的 1 个名额，其余 (expectedCount - 1) 个名额真正留空，等朋友点邀请链接输入称呼与口令加入才占位！
 * - 签发专属邀请码 inviteToken 与发起人私有会话凭证 sessionToken。
 */
export function createCustomTrip(params: {
  city: string;
  days: number;
  expectedCount: number;
  startDate: string;
  organizerName?: string;
  passcode?: string | null;
  lodging?: Partial<TripLodging> | null;
}): { trip: Trip; organizer: MemberRecord } {
  const rand = generateOpaqueToken(4).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4) || "x1";
  const id = `trip-${Date.now().toString(36)}-${rand}`;
  const cleanName = (params.organizerName || "小A").trim() || "小A";
  const cleanPasscode = params.passcode?.trim() ? params.passcode.trim() : null;
  const now = new Date().toISOString();

  const organizer: MemberRecord = {
    id: "m1",
    name: cleanName,
    role: "organizer",
    sessionToken: generateOpaqueToken(20),
    joinedAt: now,
    submitted: false,
    submittedAt: null,
    personaCard: null,
    privateInput: null,
  };

  const remaining = Math.max(0, params.expectedCount - 1);
  const trip: Trip = {
    id,
    mode: "multiplayer",
    inviteToken: generateOpaqueToken(12),
    passcode: cleanPasscode,
    organizerName: cleanName,
    city: params.city.trim(),
    days: params.days,
    startDate: params.startDate,
    timezone: "Asia/Shanghai",
    expectedCount: params.expectedCount,
    lodging: sanitizeTripLodging(params.lodging, params.days),
    members: [organizer],
    nextMemberSeq: 2,
    revision: 0,
    status: "collecting",
    currentTripDay: 1,
    activePlanId: null,
    planIsDraft: false,
    planSubmittedSnapshot: 0,
    foxMood: "welcome",
    foxMessage: `去${params.city}的小队建好了。把链接发给另外 ${remaining} 位朋友就行。`,
    plans: [],
    votes: {},
    qaHistory: [],
    revisionHistory: [],
    evidence: [],
    weatherSummary: null,
    needsRecheck: false,
    degradedNotes: [],
    lodgingStatus: "unsure",
  };

  saveTrip(trip);
  return { trip, organizer };
}

export type JoinTripResult =
  | { ok: true; alreadyJoined: boolean; trip: Trip; member: MemberRecord }
  | {
      ok: false;
      code:
        | "NOT_FOUND"
        | "INVALID_INVITE"
        | "WRONG_PASSCODE"
        | "FULL"
        | "INVALID_NAME";
      status: number;
      error: string;
    };

/**
 * 原子级名额校验与加入（同步执行于单线程事件循环）：
 * - 已加入成员再次打开链接：直接认回原身份，不重复占位；
 * - 输错口令 / 无效邀请码：直接拒绝，绝不占位；
 * - 最后一个名额高并发抢占：同步判断 members.length >= expectedCount 后立刻写入，绝不超员！
 */
export function joinTripMember(params: {
  tripId: string;
  inviteToken?: string | null;
  displayName: string;
  passcode?: string | null;
  existingCred?: { memberId: string; sessionToken: string } | null;
}): JoinTripResult {
  const trips = readAllTrips();
  const trip = trips[params.tripId];
  if (!trip) {
    return {
      ok: false,
      code: "NOT_FOUND",
      status: 404,
      error: "未找到这趟行程，请核对邀请链接是否完整。",
    };
  }

  // 1) 已加入成员重访自动回到自己的页面，不重复占位（恒定时间比对）
  if (params.existingCred) {
    const existing = trip.members.find(
      (m) =>
        m.id === params.existingCred?.memberId &&
        m.sessionToken &&
        safeTimingEqual(m.sessionToken, params.existingCred.sessionToken)
    );
    if (existing) {
      return { ok: true, alreadyJoined: true, trip, member: existing };
    }
  }

  if (trip.finishedAt) return { ok: false, code: "FULL", status: 409, error: "这趟旅行已经结束。" };

  // 2) 严格校验邀请令牌（未传、传空或令牌不匹配均直接拦截，防止空值绕过）
  if (
    trip.mode === "multiplayer" &&
    trip.inviteToken &&
    (!params.inviteToken || !safeTimingEqual(params.inviteToken, trip.inviteToken))
  ) {
    return {
      ok: false,
      code: "INVALID_INVITE",
      status: 403,
      error: "邀请链接无效或已失效，请让发起人重新复制链接。",
    };
  }

  // 3) 校验满员（满员先拦，不消耗也不暴露口令对错）
  if (trip.members.length >= trip.expectedCount) {
    return {
      ok: false,
      code: "FULL",
      status: 409,
      error: `这趟 ${trip.expectedCount} 人小队已经满员啦。如果有人加错了，可以让发起人移除后再重新邀请。`,
    };
  }

  // 4) 校验小队口令（恒定时间比对，输错绝不占位！）
  if (trip.passcode && trip.passcode.trim().length > 0) {
    const inputPass = (params.passcode ?? "").trim();
    if (!inputPass || !safeTimingEqual(inputPass, trip.passcode.trim())) {
      return {
        ok: false,
        code: "WRONG_PASSCODE",
        status: 403,
        error: "小队口令不对，未占用名额。请向发起人确认后再试。",
      };
    }
  }

  const cleanName = params.displayName.trim();
  if (!cleanName || cleanName.length > 20) {
    return {
      ok: false,
      code: "INVALID_NAME",
      status: 400,
      error: "请填写 1～20 个字的称呼，方便朋友认出你。",
    };
  }

  // 避免重名困惑，自动附轻编号（如“小B”已有则成“小B 2”）
  let finalName = cleanName;
  if (trip.members.some((m) => m.name === finalName)) {
    let suffix = 2;
    while (trip.members.some((m) => m.name === `${cleanName}${suffix}`)) {
      suffix += 1;
    }
    finalName = `${cleanName}${suffix}`;
  }

  // 分配单调递增的新成员 ID（即使移除过旧成员也绝不复用旧 ID，彻底防旧凭证或投票混淆）
  const usedIds = new Set(trip.members.map((m) => m.id));
  let seq = Math.max(trip.nextMemberSeq ?? 2, trip.members.length + 1);
  while (usedIds.has(`m${seq}`)) {
    seq += 1;
  }
  trip.nextMemberSeq = seq + 1;

  const newMember: MemberRecord = {
    id: `m${seq}`,
    name: finalName,
    role: "member",
    sessionToken: generateOpaqueToken(20),
    joinedAt: new Date().toISOString(),
    submitted: false,
    submittedAt: null,
    personaCard: null,
    privateInput: null,
  };

  trip.members.push(newMember);
  const left = Math.max(0, trip.expectedCount - trip.members.length);
  trip.foxMood = "welcome";
  trip.foxMessage =
    left === 0
      ? `${finalName} 来了，人到齐了。大家各自选选想怎么玩吧。`
      : `${finalName} 加入了，还可以邀请 ${left} 人。`;

  saveTrip(trip);
  return { ok: true, alreadyJoined: false, trip, member: newMember };
}

export type RemoveMemberResult =
  | { ok: true; trip: Trip; removedName: string }
  | { ok: false; status: number; error: string };

/**
 * 发起人移除误加成员：立刻释放 1 个名额，旧成员会话失效，原邀请链接可继续拉新朋友！
 */
export function removeTripMember(params: {
  tripId: string;
  organizerId: string;
  targetMemberId: string;
}): RemoveMemberResult {
  const trips = readAllTrips();
  const trip = trips[params.tripId];
  if (!trip) {
    return { ok: false, status: 404, error: "未找到该行程" };
  }

  if (trip.finishedAt) return { ok: false, status: 409, error: "这趟旅行已经结束。" };
  const organizer = trip.members.find((m) => m.id === params.organizerId);
  if (!organizer || organizer.role !== "organizer") {
    return { ok: false, status: 403, error: "只有发起人可以移除误加的成员。" };
  }

  if (params.targetMemberId === organizer.id) {
    return { ok: false, status: 400, error: "发起人不能移除自己。" };
  }

  const idx = trip.members.findIndex((m) => m.id === params.targetMemberId);
  if (idx === -1) {
    return { ok: false, status: 404, error: "该成员不在当前小队里。" };
  }

  const [removed] = trip.members.splice(idx, 1);
  delete trip.votes[removed.id];
  if (trip.plans.length > 0) {
    trip.needsRecheck = true;
  }
  const left = Math.max(0, trip.expectedCount - trip.members.length);
  trip.foxMood = "idle";
  trip.foxMessage = `已将「${removed.name}」移出小队，当前腾出 ${left} 个空位，可以用原邀请链接继续拉朋友加入。`;

  saveTrip(trip);
  return { ok: true, trip, removedName: removed.name };
}

/**
 * 创建并保存「杭州 3 人 2 日游」单人试玩房间：
 * - 默认 isolated=true，每次点单人试玩都生成独立房间 ID，互不串台、互不污染进度；
 * - 首页不剧透角色私密答案，进房后支持切换 A/B/C/陌生人视角体验完整闭环。
 */
export function seedHangzhouDemoTrip(prefillAll = true, isolated = true): Trip {
  const rand = generateOpaqueToken(4).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4) || "d1";
  const id = isolated ? `demo-${Date.now().toString(36)}-${rand}` : "hz-demo";
  const now = new Date().toISOString();

  const inputA = {
    budgetMax: null,
    budgetIncludesLodging: null,
    budgetIncludesTransport: null,
    maxContinuousWalkMinutes: null,
    avoidTags: [],
    hardDietaryLimits: [],
    softDietaryAvoids: [],
    morning: "early" as const,
    meetup: "regroup" as const,
    wish: "清晨去西湖边拍人少的晨光",
  };
  const inputB = {
    budgetMax: null,
    budgetIncludesLodging: null,
    budgetIncludesTransport: null,
    maxContinuousWalkMinutes: 20,
    avoidTags: [],
    hardDietaryLimits: [],
    softDietaryAvoids: ["太辣"],
    morning: "late" as const,
    meetup: "discuss" as const,
    wish: "想吃地道的杭州片儿川，不想当特种兵",
  };
  const inputC = {
    budgetMax: 500,
    budgetIncludesLodging: false,
    budgetIncludesTransport: false,
    maxContinuousWalkMinutes: null,
    avoidTags: ["爬山"],
    hardDietaryLimits: [],
    softDietaryAvoids: [],
    morning: "flexible" as const,
    meetup: "together" as const,
    wish: "湖边散步晒太阳就好，少走陡坡",
  };

  const makeMember = (
    memberId: string,
    name: string,
    role: "organizer" | "member",
    input: typeof inputA | typeof inputB | typeof inputC
  ): MemberRecord => ({
    id: memberId,
    name,
    role,
    joinedAt: now,
    submitted: prefillAll,
    submittedAt: prefillAll ? now : null,
    personaCard: prefillAll ? buildPersonaCard(input) : null,
    privateInput: prefillAll ? input : null,
  });

  const trip: Trip = {
    id,
    mode: "demo",
    organizerName: "小A",
    city: "杭州",
    days: 2,
    startDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
    timezone: "Asia/Shanghai",
    expectedCount: 3,
    lodging: sanitizeTripLodging({ status: "unset", nights: 1 }, 2),
    members: [
      makeMember("A", "小A", "organizer", inputA),
      makeMember("B", "小B", "member", inputB),
      makeMember("C", "小C", "member", inputC),
    ],
    revision: 0,
    status: "collecting",
    currentTripDay: 1,
    activePlanId: null,
    planIsDraft: false,
    planSubmittedSnapshot: 0,
    foxMood: "idle",
    foxMessage:
      "欢迎来到独立单人试玩房！上方可以随时切换小A、小B、小C或陌生人视角，看看各自私密树洞怎么互相保密，再点「生成共同方案」。",
    plans: [],
    votes: {},
    qaHistory: [],
    revisionHistory: [],
    evidence: [],
    weatherSummary: null,
    needsRecheck: false,
    degradedNotes: [],
    lodgingStatus: "unsure",
  };

  return saveTrip(trip);
}
