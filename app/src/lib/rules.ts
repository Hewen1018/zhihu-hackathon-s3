import type {
  MemberPrivateInput,
  PersonaCard,
  PlanOption,
  PlanStop,
  Trip,
} from "./types";

export interface StopEvaluationResult {
  allowed: boolean;
  walkStatus: "ok" | "unverified" | "blocked";
  dietarySuitability: "ok" | "unverified" | "conflict";
  reasons: string[];
  pendingItems: string[];
  blockingChecks: string[];
}

/**
 * 硬底线守门员：
 * - 任一成员的步行上限、避开项（如爬山）、必须避开的硬性过敏/忌口被违反，即使其余多数人点赞也一票否决；
 * - 尽量避开（softDietaryAvoids）只做优先照顾与温和提示，不阻断确认；
 * - 关键字段为 null（如查不到连续步行时间、餐厅食材/营业未知）时标为待核实，绝不计作已满足；
 * - 若该餐次已被成员主动换为稳妥备选（swapped）或留待确定（tbd），则不再阻断整趟行程拍板。
 */
export function evaluateStopAgainstConstraints(
  stop: Pick<
    PlanStop,
    | "name"
    | "category"
    | "walkMinutes"
    | "estimatedCostPerPerson"
    | "tags"
    | "dietarySuitability"
    | "mealStatus"
  >,
  allInputs: MemberPrivateInput[]
): StopEvaluationResult {
  const reasons: string[] = [];
  const pendingItems: string[] = [];
  const blockingChecks: string[] = [];

  // 1. 避开项硬过滤（如：爬山）
  const allAvoid = new Set(
    allInputs.flatMap((i) => i.avoidTags.map((t) => t.trim())).filter(Boolean)
  );
  for (const tag of stop.tags) {
    if (allAvoid.has(tag)) {
      reasons.push(`包含成员明确避开的「${tag}」标签，已触发一票否决`);
    }
  }

  // 2. 连续步行上限校验
  const walkLimits = allInputs
    .map((i) => i.maxContinuousWalkMinutes)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const strictestWalk = walkLimits.length > 0 ? Math.min(...walkLimits) : null;

  let walkStatus: "ok" | "unverified" | "blocked" = "ok";
  if (strictestWalk !== null) {
    if (stop.walkMinutes === null) {
      walkStatus = "unverified";
      pendingItems.push(`${stop.name} 分段步行时间待核实`);
    } else if (stop.walkMinutes > strictestWalk) {
      walkStatus = "blocked";
      reasons.push(
        `连续步行 ${stop.walkMinutes} 分钟超过队内安全步行上限，需拆分休息点或替换`
      );
    }
  }

  // 3. 餐饮与硬性忌口/过敏校验（只用 hardDietaryLimits 阻断，不拿 softDietaryAvoids 卡死流程）
  const hasHardDietary = allInputs.some((i) => i.hardDietaryLimits.length > 0);
  let dietarySuitability: "ok" | "unverified" | "conflict" = stop.dietarySuitability;

  if (
    stop.category === "meal" &&
    hasHardDietary &&
    stop.mealStatus !== "tbd" &&
    stop.mealStatus !== "swapped"
  ) {
    if (stop.dietarySuitability === "conflict") {
      reasons.push(`${stop.name} 存在必须避开的过敏/忌口冲突，已排除`);
    } else if (stop.dietarySuitability === "unverified") {
      pendingItems.push(`${stop.name} 营业状态与过敏/忌口适配待核实`);
      blockingChecks.push(
        `「${stop.name}」尚未核实是否符合队内必须避开的饮食限制，可换一家或先将本顿留待确定`
      );
    }
  }

  return {
    allowed: reasons.length === 0,
    walkStatus,
    dietarySuitability,
    reasons,
    pendingItems,
    blockingChecks,
  };
}

/**
 * 预算范围澄清检查：
 * - 明确区分「是否含住宿」与「是否含往返大交通」两项；
 * - 若填了每人整趟预算上限但未明确是否含住宿或交通（null），绝不承诺总价合规。
 */
export function checkBudgetScopeClarity(allInputs: MemberPrivateInput[]): {
  needsClarification: boolean;
  note: string;
} {
  const withBudget = allInputs.filter(
    (i) => typeof i.budgetMax === "number" && i.budgetMax > 0
  );
  if (withBudget.length === 0) {
    return {
      needsClarification: false,
      note: "大家暂未填写硬性消费上限，方案以免费湖景/平路公园为主，搭配丰俭由人的本地简餐与可选茶点。",
    };
  }

  const unclearLodging = withBudget.some((i) => i.budgetIncludesLodging === null);
  const unclearTransport = withBudget.some(
    (i) => i.budgetIncludesTransport === null || i.budgetIncludesTransport === undefined
  );
  const excludesLodging = withBudget.some((i) => i.budgetIncludesLodging === false);
  const excludesTransport = withBudget.some((i) => i.budgetIncludesTransport === false);

  if (unclearLodging) {
    return {
      needsClarification: true,
      note: "部分每人整趟预算未明确是否包含住宿与往返交通，当前仅估算当地游玩与餐饮开销，不承诺总价一定达标。",
    };
  }

  const floor = Math.min(...withBudget.map((i) => i.budgetMax as number));
  const scopeParts: string[] = [];
  if (excludesLodging) scopeParts.push("不含住宿");
  else scopeParts.push("含住宿");
  if (unclearTransport) scopeParts.push("往返交通范围未说明");
  else if (excludesTransport) scopeParts.push("不含往返大交通");
  else scopeParts.push("含往返大交通");

  return {
    needsClarification: unclearTransport,
    note: `已按队内舒适消费区间控价（口径：${scopeParts.join("、")}），当地单日游玩与餐饮尽量控制在人均 ¥${Math.max(60, Math.round(floor / 3))}–¥${Math.max(120, Math.round(floor / 2))} 左右，丰俭由人。`,
  };
}

/**
 * 趣味偏好题 -> 温暖无贬义的旅行人格卡（显式区分 skipped，绝不把跳过脑补成“我都行”！）
 */
export function buildPersonaCard(input: MemberPrivateInput): PersonaCard {
  if (input.morning === "early") {
    return {
      title: "晨光捕手",
      tagline: "喜欢人少风清的清晨时段，愿意早起把好光线留给风景。",
      badge: "早起出片派",
    };
  }
  if (input.morning === "late" && input.meetup === "regroup") {
    return {
      title: "松弛生活家",
      tagline: "不爱赶早班行程，睡醒后直奔地道吃食，也支持分头约饭。",
      badge: "慢节奏美食派",
    };
  }
  if (input.meetup === "together") {
    return {
      title: "同频同行者",
      tagline: "比起打卡数量，更看重大家一起晃悠聊天的松弛感。",
      badge: "稳稳同行派",
    };
  }
  if (input.morning === "skipped" && input.meetup === "skipped") {
    return {
      title: "先看草案派",
      tagline: "偏好题先留了白，等共同方案出来后再一起微调细节。",
      badge: "待定观察中",
    };
  }
  return {
    title: "弹性协调派",
    tagline: "节奏弹性不错，哪里需要搭把手就能顺过去。",
    badge: "随性百搭派",
  };
}

/**
 * 投票幂等校验：同一成员在同一版本下只保留最新一次选择，重复点按不重复计票。
 */
export function applyVote(
  currentVotes: Record<string, string>,
  memberId: string,
  optionId: string
): Record<string, string> {
  return {
    ...currentVotes,
    [memberId]: optionId,
  };
}

export interface ChangeValidationResult {
  ok: boolean;
  conflict: boolean;
  lockedDaysNotice: string | null;
  allowedTargetDays: number[];
  message: string;
}

/**
 * 改期与乐观锁校验：
 * - 版本号落后时，提示已有新版方案并要求先同步；
 * - 当地已进入第 2 天时，若请求包含第 1 天，强制锁定第 1 天，只允许对第 2 天（及之后）重排。
 */
export function validateChangeRequest(
  trip: Pick<Trip, "revision" | "currentTripDay" | "days">,
  params: { baseRevision: number; targetDays: number[] }
): ChangeValidationResult {
  if (params.baseRevision < trip.revision) {
    return {
      ok: false,
      conflict: true,
      lockedDaysNotice: null,
      allowedTargetDays: [],
      message: `小队方案已更新至 v${trip.revision}，请先刷新查看最新版后再合并修改意见。`,
    };
  }

  const pastDays = params.targetDays.filter((d) => d < trip.currentTripDay);
  const futureOrCurrentDays = params.targetDays.filter(
    (d) => d >= trip.currentTripDay && d <= trip.days
  );

  if (pastDays.length > 0) {
    const fallbackDays =
      futureOrCurrentDays.length > 0
        ? futureOrCurrentDays
        : [Math.min(trip.currentTripDay, trip.days)];
    return {
      ok: true,
      conflict: false,
      lockedDaysNotice: `第 ${pastDays.join("、")} 天行程已结束并锁定，不可回改；已为你保留前序日程，仅针对第 ${fallbackDays.join("、")} 天拟定新安排。`,
      allowedTargetDays: fallbackDays,
      message: "已锁定已过天数，仅重排剩余日程。",
    };
  }

  return {
    ok: true,
    conflict: false,
    lockedDaysNotice: null,
    allowedTargetDays:
      futureOrCurrentDays.length > 0
        ? futureOrCurrentDays
        : [Math.min(trip.currentTripDay, trip.days)],
    message: "可以调整当前及后续日程。",
  };
}

/**
 * 最终拍板前核对：
 * - 若存在过敏/未核实餐厅阻断项，返回清晰提示，并引导成员选择「换一家更稳妥的餐厅」或「先确认其他行程，把这顿饭标为待定」。
 */
export function validateConfirmPlan(
  plan: PlanOption,
  acknowledgedChecks = false
): { allowed: boolean; blockingChecks: string[]; message: string } {
  if (plan.blockingChecks.length > 0 && !acknowledgedChecks) {
    return {
      allowed: false,
      blockingChecks: plan.blockingChecks,
      message: `还不能直接敲定用餐安排：${plan.blockingChecks.join("；")}。你可以直接换一家更稳妥的餐厅，或先确认其余行程把这顿饭留待确定。`,
    };
  }

  return {
    allowed: true,
    blockingChecks: [],
    message: `已确认方案「${plan.title}」，进入旅途随行模式。`,
  };
}
