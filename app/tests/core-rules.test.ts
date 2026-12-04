import assert from "node:assert/strict";
import test from "node:test";
import {
  ForbiddenTripAccessError,
  sanitizeGroupMessage,
  toPublicTripView,
} from "../src/lib/privacy";
import {
  applyVote,
  checkBudgetScopeClarity,
  evaluateStopAgainstConstraints,
  validateChangeRequest,
  validateConfirmPlan,
} from "../src/lib/rules";
import type { MemberPrivateInput, PlanOption, Trip } from "../src/lib/types";

function makeDemoTrip(): Trip {
  const inputC: MemberPrivateInput = {
    budgetMax: 500,
    budgetIncludesLodging: null,
    maxContinuousWalkMinutes: 20,
    avoidTags: ["爬山"],
    hardDietaryLimits: [],
    morning: "flexible",
    meetup: "together",
    wish: "不想走太累",
  };
  return {
    id: "hz-demo",
    city: "杭州",
    days: 2,
    startDate: "2026-12-05",
    timezone: "Asia/Shanghai",
    expectedCount: 3,
    members: [
      {
        id: "A",
        name: "小A",
        role: "organizer",
        submitted: true,
        submittedAt: "2026-12-02T00:00:00Z",
        personaCard: { title: "晨光捕手", tagline: "早起拍照", badge: "早起" },
        privateInput: {
          budgetMax: null,
          budgetIncludesLodging: null,
          maxContinuousWalkMinutes: null,
          avoidTags: [],
          hardDietaryLimits: [],
          morning: "early",
          meetup: "regroup",
          wish: "清晨拍西湖",
        },
      },
      {
        id: "B",
        name: "小B",
        role: "member",
        submitted: true,
        submittedAt: "2026-12-02T00:00:00Z",
        personaCard: { title: "松弛生活家", tagline: "吃面", badge: "美食" },
        privateInput: {
          budgetMax: null,
          budgetIncludesLodging: null,
          maxContinuousWalkMinutes: null,
          avoidTags: [],
          hardDietaryLimits: [],
          morning: "late",
          meetup: "discuss",
          wish: "吃片儿川",
        },
      },
      {
        id: "C",
        name: "小C",
        role: "member",
        submitted: true,
        submittedAt: "2026-12-02T00:00:00Z",
        personaCard: { title: "弹性协调派", tagline: "都行", badge: "百搭" },
        privateInput: inputC,
      },
    ],
    revision: 2,
    status: "in_trip",
    currentTripDay: 2,
    activePlanId: "opt-1",
    foxMood: "present",
    foxMessage: "ok",
    plans: [],
    votes: {},
    qaHistory: [],
    revisionHistory: [],
    evidence: [],
    weatherSummary: null,
    needsRecheck: false,
    degradedNotes: [],
  };
}

test("成员与私密区：发起人 A 不能读取 C 的私密内容，陌生人直接 403", () => {
  const trip = makeDemoTrip();
  const viewA = toPublicTripView(trip, "A");
  assert.equal(viewA.myPrivateInput?.wish, "清晨拍西湖");
  assert.equal("privateInput" in viewA.members[2], false);

  assert.throws(
    () => toPublicTripView(trip, "OTHER_TRIP_MEMBER"),
    ForbiddenTripAccessError
  );
});

test("方案校验用例 1-3：连续步行超限、未知步行时间、未知忌口处理", () => {
  const cInput: MemberPrivateInput = {
    budgetMax: 500,
    budgetIncludesLodging: null,
    maxContinuousWalkMinutes: 20,
    avoidTags: ["爬山"],
    hardDietaryLimits: ["海鲜"],
    morning: "flexible",
    meetup: "together",
    wish: "",
  };

  // 用例 1：多人喜爱仍超过连续步行上限 -> 排除
  const overWalk = evaluateStopAgainstConstraints(
    {
      name: "长线环湖",
      category: "sight",
      walkMinutes: 35,
      estimatedCostPerPerson: 0,
      tags: ["平路"],
      dietarySuitability: "ok",
    },
    [cInput]
  );
  assert.equal(overWalk.allowed, false);
  assert.equal(overWalk.walkStatus, "blocked");

  // 用例 2：查不到步行时间 -> 待核实
  const unknownWalk = evaluateStopAgainstConstraints(
    {
      name: "未知路段",
      category: "sight",
      walkMinutes: null,
      estimatedCostPerPerson: 0,
      tags: [],
      dietarySuitability: "ok",
    },
    [cInput]
  );
  assert.equal(unknownWalk.walkStatus, "unverified");
  assert.ok(unknownWalk.pendingItems.length > 0);

  // 用例 3：忌口未知 -> 产生阻断核对提示
  const unknownDiet = evaluateStopAgainstConstraints(
    {
      name: "片儿川老店",
      category: "meal",
      walkMinutes: 10,
      estimatedCostPerPerson: 38,
      tags: [],
      dietarySuitability: "unverified",
    },
    [cInput]
  );
  assert.equal(unknownDiet.dietarySuitability, "unverified");
  assert.ok(unknownDiet.blockingChecks.length > 0);
});

test("方案校验用例 4 & 6：预算范围不明不承诺总价合规；追问谁想省钱不泄密", () => {
  const trip = makeDemoTrip();
  const budgetCheck = checkBudgetScopeClarity(
    trip.members.map((m) => m.privateInput!)
  );
  assert.equal(budgetCheck.needsClarification, true);
  assert.match(budgetCheck.note, /不承诺总价/);

  const qaReply = sanitizeGroupMessage("是不是有人嫌贵？", trip);
  assert.doesNotMatch(qaReply, /小C|500/);
  assert.match(qaReply, /保密树洞|不.*点名/);

  const leaked = sanitizeGroupMessage("因为小C预算只有500元而且走不动", trip);
  assert.doesNotMatch(leaked, /小C|500/);
});

test("讨论与改期：投票幂等、版本冲突拦截、第 2 天改期锁死第 1 天、忌口阻断确认", () => {
  const trip = makeDemoTrip();

  // 1. 投票幂等
  let votes = applyVote({}, "A", "opt-1");
  votes = applyVote(votes, "A", "opt-1");
  votes = applyVote(votes, "A", "opt-2");
  assert.equal(Object.keys(votes).length, 1);
  assert.equal(votes["A"], "opt-2");

  // 2. 版本冲突
  const conflict = validateChangeRequest(trip, {
    baseRevision: 1,
    targetDays: [2],
  });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.conflict, true);

  // 3. 第 2 天请求改 [1, 2] -> 锁死第 1 天，只重排第 2 天
  const dayLock = validateChangeRequest(trip, {
    baseRevision: 2,
    targetDays: [1, 2],
  });
  assert.equal(dayLock.ok, true);
  assert.deepEqual(dayLock.allowedTargetDays, [2]);
  assert.match(dayLock.lockedDaysNotice || "", /第 1 天.*锁定/);

  // 4. 硬性忌口未核实 -> 阻断直接确认
  const blockedPlan: PlanOption = {
    id: "opt-1",
    title: "测试方案",
    tagline: "",
    strategyType: "slow_together",
    fitScore: 90,
    fitSummary: "",
    days: [],
    verificationStatus: "pending_verify",
    pendingItems: ["餐厅待核实"],
    blockingChecks: ["确认「片儿川」是否符合队内饮食限制"],
    budgetNote: "",
  };
  const confirmBlocked = validateConfirmPlan(blockedPlan, false);
  assert.equal(confirmBlocked.allowed, false);
  const confirmAck = validateConfirmPlan(blockedPlan, true);
  assert.equal(confirmAck.allowed, true);
});
