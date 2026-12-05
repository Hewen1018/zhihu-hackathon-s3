import {
  computeQuietBudgetFitHotelIds,
  isHangzhouCity,
  sanitizeTripLodging,
} from "./hangzhouLodging";
import type {
  InvitePreviewView,
  MemberPublic,
  PublicTripView,
  Trip,
} from "./types";

export class ForbiddenTripAccessError extends Error {
  statusCode = 403;
  constructor(message = "只有当前行程的成员可以查看或操作本队信息。") {
    super(message);
    this.name = "ForbiddenTripAccessError";
  }
}

/**
 * 公开邀请页预览投影（只打开链接不占位）：
 * 只暴露谁发起、去哪儿、什么时候出发、剩余几个名额、是否满员、是否需口令；
 * 彻底零泄露任何成员的私密预算、体力、忌口或心愿！
 */
export function toInvitePreviewView(
  trip: Trip,
  alreadyJoined: { id: string; name: string; role: "organizer" | "member" } | null
): InvitePreviewView {
  const joinedCount = trip.members.length;
  const remainingSlots = Math.max(0, trip.expectedCount - joinedCount);
  return {
    tripId: trip.id,
    mode: trip.mode ?? "demo",
    city: trip.city,
    days: trip.days,
    startDate: trip.startDate,
    organizerName:
      trip.organizerName ||
      trip.members.find((m) => m.role === "organizer")?.name ||
      "发起人",
    expectedCount: trip.expectedCount,
    joinedCount,
    remainingSlots,
    isFull: remainingSlots <= 0,
    requiresPasscode: Boolean(trip.passcode && trip.passcode.trim().length > 0),
    alreadyJoinedMember: alreadyJoined,
  };
}

function buildPrivateReceiptsForActor(
  trip: Trip,
  input: Trip["members"][number]["privateInput"]
): string[] {
  if (!input || trip.plans.length === 0) return [];
  const receipts: string[] = [];
  const firstPlan = trip.plans[0];
  const allStops = firstPlan.days.flatMap((d) => d.stops);

  if (
    typeof input.maxContinuousWalkMinutes === "number" &&
    input.maxContinuousWalkMinutes > 0
  ) {
    const restCount = allStops.filter(
      (s) => s.category === "rest" || Boolean(s.restNote)
    ).length;
    receipts.push(
      `已按你填写的连续步行 ${input.maxContinuousWalkMinutes} 分钟上限，拆短了单段步行并沿途安排了 ${Math.max(1, restCount)} 处可坐下歇脚的位置（公共行程只写在哪儿歇脚，不会说明原因）。`
    );
  }

  if (input.avoidTags.includes("爬山")) {
    receipts.push("已按你的底线自动过滤爬山与陡坡路段。");
  }

  if (input.hardDietaryLimits.length > 0) {
    receipts.push(
      `已记住你必须避开的饮食项（${input.hardDietaryLimits.join("、")}），未核实餐厅会拦截并提供换店或先留待定。`
    );
  }

  if (input.detour === "on_the_way") {
    receipts.push("已按你“顺路再吃、不专程绕远”的选择，午饭优先排在沿途顺路点。");
  } else if (input.detour === "dedicated") {
    receipts.push("已尽量为你保留特色口碑馆子作为重点餐点。");
  }

  if (
    typeof input.lodgingBudgetPerNight === "number" &&
    input.lodgingBudgetPerNight > 0
  ) {
    receipts.push(
      `已记住你填写的每晚住宿参考上限 ¥${input.lodgingBudgetPerNight}，未订酒店时会在推荐列表中优先排前更贴合的顺路选项（不会公开你的具体数字）。`
    );
  }

  if (input.wish.trim()) {
    const shortWish =
      input.wish.trim().length > 18
        ? `${input.wish.trim().slice(0, 18)}…`
        : input.wish.trim();
    receipts.push(`你私下填写的「${shortWish}」已匿名融入共同行程。`);
  }

  return receipts;
}

/**
 * 严格投影为公开团队视图：
 * 1. 非本队成员直接拒绝（403）；
 * 2. 其余成员只保留进度和公开人格卡，彻底剥离 sessionToken、私密预算、步行上限、忌口与个人愿望原文；
 * 3. 仅对 actorMemberId 本人返回自己的 myPrivateInput 与 myPrivateReceipts；
 * 4. 仅对发起人本人返回 passcodeForOrganizer，方便复制发给朋友。
 */
export function toPublicTripView(
  trip: Trip,
  actorMemberId: string
): PublicTripView {
  const actor = trip.members.find((m) => m.id === actorMemberId);
  if (!actor) {
    throw new ForbiddenTripAccessError(
      `当前访客不属于行程 ${trip.id}，已拦截读取请求。`
    );
  }

  const members: MemberPublic[] = trip.members.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    joinedAt: m.joinedAt,
    submitted: m.submitted,
    submittedAt: m.submittedAt,
    personaCard: m.personaCard,
  }));

  const mode = trip.mode ?? "demo";
  const joinedCount = members.length;
  const remainingSlots = Math.max(0, trip.expectedCount - joinedCount);

  const lodgingBudgets = trip.members
    .map((m) => m.privateInput?.lodgingBudgetPerNight)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const strictestLodgingPerNight =
    lodgingBudgets.length > 0 ? Math.min(...lodgingBudgets) : null;
  const hotelBudgetFitIds = isHangzhouCity(trip.city)
    ? computeQuietBudgetFitHotelIds(strictestLodgingPerNight)
    : null;

  return {
    id: trip.id,
    mode,
    inviteToken: mode === "multiplayer" ? trip.inviteToken ?? null : null,
    hasPasscode: Boolean(trip.passcode && trip.passcode.trim().length > 0),
    passcodeForOrganizer:
      actor.role === "organizer" && trip.passcode ? trip.passcode : null,
    organizerName:
      trip.organizerName ||
      trip.members.find((m) => m.role === "organizer")?.name ||
      "发起人",
    city: trip.city,
    days: trip.days,
    startDate: trip.startDate,
    timezone: trip.timezone,
    expectedCount: trip.expectedCount,
    lodging: sanitizeTripLodging(trip.lodging, trip.days),
    hotelBudgetFitIds,
    joinedCount,
    remainingSlots,
    actorMemberId,
    actorRole: actor.role,
    members,
    submittedCount: members.filter((m) => m.submitted).length,
    myPrivateInput: actor.privateInput
      ? structuredClone(actor.privateInput)
      : null,
    myPrivateReceipts: buildPrivateReceiptsForActor(trip, actor.privateInput),
    revision: trip.revision,
    status: trip.status,
    finishedAt: trip.finishedAt,
    bookedHotel: trip.bookedHotel,
    myVisitedStopKeys: actor.visitedStopKeys ?? [],
    myCheckedPrepKeys: actor.checkedPrepKeys ?? [],
    currentTripDay: trip.currentTripDay,
    activePlanId: trip.activePlanId,
    planIsDraft: Boolean(trip.planIsDraft),
    planSubmittedSnapshot: trip.planSubmittedSnapshot ?? 0,
    activeProposal: trip.activeProposal
      ? structuredClone(trip.activeProposal)
      : null,
    foxMood: trip.foxMood,
    foxMessage: trip.foxMessage,
    plans: structuredClone(trip.plans),
    votes: { ...trip.votes },
    qaHistory: structuredClone(trip.qaHistory),
    revisionHistory: structuredClone(trip.revisionHistory),
    evidence: structuredClone(trip.evidence),
    weatherSummary: trip.weatherSummary,
    needsRecheck: trip.needsRecheck,
    degradedNotes: [...trip.degradedNotes],
  };
}

/**
 * 防泄密输出过滤器：
 * 确保给全队看的说明、追问回答与重排话术中，不把任何成员名字与私人预算/步行/忌口关联泄露。
 */
export function sanitizeGroupMessage(text: string, trip: Trip): string {
  const memberNames = trip.members.map((m) => m.name);
  const sensitiveNumbers = trip.members
    .flatMap((m) => [
      m.privateInput?.budgetMax ? String(m.privateInput.budgetMax) : null,
      m.privateInput?.maxContinuousWalkMinutes
        ? String(m.privateInput.maxContinuousWalkMinutes)
        : null,
    ])
    .filter((v): v is string => Boolean(v));

  const leakPattern =
    /(预算.{0,6}(低|紧|不够|只有|上限)|嫌贵|走不动|不能爬山|忌口|过敏|500元|20分钟)/;
  const mentionsMemberAndSecret =
    memberNames.some((name) => text.includes(name)) &&
    (leakPattern.test(text) || sensitiveNumbers.some((n) => text.includes(n)));

  const asksWhoIsTight =
    /(谁|哪位|是不是有人).{0,10}(嫌贵|预算|省钱|走不动|爬不动)/.test(text);

  if (mentionsMemberAndSecret || asksWhoIsTight) {
    return "小雪狐会把每个人的真实底线锁在保密树洞里，不会在群里点名或核实是谁填的。我们直接对比几条路线的步行时长、歇脚点和花费区间就好：目前备选都控制在轻松可走、丰俭由人的范围内。";
  }

  let cleaned = text;
  for (const name of memberNames) {
    if (cleaned.includes(name) && /(省钱|预算|体力|忌口|过敏|步行)/.test(cleaned)) {
      cleaned = cleaned.replaceAll(name, "小队成员");
    }
  }
  return cleaned;
}
