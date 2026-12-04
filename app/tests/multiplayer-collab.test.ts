import assert from "node:assert/strict";
import test from "node:test";
import {
  applyOrDismissChangeProposal,
  createChangeProposal,
  deferUnverifiedMealsInPlan,
  generatePlansForTrip,
  replanMidTrip,
  respondToChangeProposal,
  swapMealStopInTrip,
} from "../src/lib/planner";
import { toInvitePreviewView, toPublicTripView } from "../src/lib/privacy";
import { resolveTripActor } from "../src/lib/session";
import {
  createCustomTrip,
  getTripById,
  joinTripMember,
  removeTripMember,
  saveTrip,
  seedHangzhouDemoTrip,
} from "../src/lib/store";

test("多人建队、只看不占位、输错口令不占位、已加入重访自动回本人页", () => {
  const { trip, organizer } = createCustomTrip({
    city: "杭州",
    days: 2,
    expectedCount: 3,
    startDate: "2026-12-06",
    organizerName: "小A",
    passcode: "xihu88",
  });

  assert.equal(trip.mode, "multiplayer");
  assert.equal(trip.members.length, 1);

  // 打开邀请预览不占位
  const preview = toInvitePreviewView(trip, null);
  assert.equal(preview.joinedCount, 1);
  assert.equal(preview.remainingSlots, 2);
  assert.equal(preview.requiresPasscode, true);
  assert.equal(preview.isFull, false);

  // 输错口令绝不占位
  const badPass = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小B",
    passcode: "wrong999",
  });
  assert.equal(badPass.ok, false);
  if (!badPass.ok) assert.equal(badPass.code, "WRONG_PASSCODE");
  assert.equal(getTripById(trip.id)?.members.length, 1);

  // 小B 正确加入占 1 个名额（2/3）
  const joinB = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小B",
    passcode: "xihu88",
  });
  assert.equal(joinB.ok, true);
  if (!joinB.ok) throw new Error("expected joinB ok");
  assert.equal(joinB.alreadyJoined, false);
  assert.equal(getTripById(trip.id)?.members.length, 2);

  // 小B 带原凭证再次打开链接 -> 自动回到自己页，不重复占位
  const rejoinB = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小B",
    passcode: "xihu88",
    existingCred: {
      memberId: joinB.member.id,
      sessionToken: joinB.member.sessionToken!,
    },
  });
  assert.equal(rejoinB.ok, true);
  if (rejoinB.ok) {
    assert.equal(rejoinB.alreadyJoined, true);
    assert.equal(rejoinB.member.id, joinB.member.id);
  }
  assert.equal(getTripById(trip.id)?.members.length, 2);

  // 正式多人小队严禁靠伪造 x-member-id 偷看他人，必须校验真实 sessionToken
  const spoofReq = new Request("http://localhost:3000/api/trips/test", {
    headers: { "x-member-id": organizer.id },
  });
  assert.equal(resolveTripActor(spoofReq, getTripById(trip.id)!), null);
});

test("最后一个名额并发抢占只能放进 1 人；发起人移除误加成员后立刻释放名额重邀", async () => {
  const { trip, organizer } = createCustomTrip({
    city: "杭州",
    days: 2,
    expectedCount: 3,
    startDate: "2026-12-06",
    organizerName: "小A",
    passcode: "ok66",
  });

  // B 先占第 2 个名额
  const joinB = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小B",
    passcode: "ok66",
  });
  assert.equal(joinB.ok, true);

  // 第 3 个（最后一个）名额由 C 和 D 并发同时抢占 -> 严格只有 1 人成功、1 人满员
  const [resC, resD] = await Promise.all([
    Promise.resolve().then(() =>
      joinTripMember({
        tripId: trip.id,
        inviteToken: trip.inviteToken,
        displayName: "小C",
        passcode: "ok66",
      })
    ),
    Promise.resolve().then(() =>
      joinTripMember({
        tripId: trip.id,
        inviteToken: trip.inviteToken,
        displayName: "误入的小D",
        passcode: "ok66",
      })
    ),
  ]);

  const winners = [resC, resD].filter((r) => r.ok);
  const losers = [resC, resD].filter((r) => !r.ok);
  assert.equal(winners.length, 1);
  assert.equal(losers.length, 1);
  if (!losers[0].ok) assert.equal(losers[0].code, "FULL");
  assert.equal(getTripById(trip.id)?.members.length, 3);

  // 发起人 A 移除刚占位的成员 -> 立刻空出 1 个名额，且被移除者旧凭证立即失效
  const winnerMember = winners[0].ok ? winners[0].member : null;
  assert.ok(winnerMember);
  const rm = removeTripMember({
    tripId: trip.id,
    organizerId: organizer.id,
    targetMemberId: winnerMember!.id,
  });
  assert.equal(rm.ok, true);
  assert.equal(getTripById(trip.id)?.members.length, 2);

  const removedReq = new Request("http://localhost:3000/api/trips/test", {
    headers: {
      "x-member-token": `${winnerMember!.id}.${winnerMember!.sessionToken}`,
    },
  });
  assert.equal(resolveTripActor(removedReq, getTripById(trip.id)!), null);

  // 用同一邀请链接重新拉正确朋友加入成功！
  const joinReplacement = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "真正的小C",
    passcode: "ok66",
  });
  assert.equal(joinReplacement.ok, true);
  assert.equal(getTripById(trip.id)?.members.length, 3);
});

test("核心验收场景：B 私填连续走 20 分钟想歇脚，A 看不到数字，但杭州湖边路线中段确实插入坐下歇脚点；3 天给足 3 天；草案/换餐厅/重排Diff全通", async () => {
  const { trip, organizer } = createCustomTrip({
    city: "杭州",
    days: 3,
    expectedCount: 3,
    startDate: "2026-12-06",
    organizerName: "小A",
    passcode: "hz3",
  });

  const jB = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小B",
    passcode: "hz3",
  });
  const jC = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小C",
    passcode: "hz3",
  });
  assert.ok(jB.ok && jC.ok);

  const live = getTripById(trip.id)!;
  // A 与 B 先填（2/3 -> 先出草案）
  live.members[0].privateInput = {
    budgetMax: 1200,
    budgetIncludesLodging: true,
    budgetIncludesTransport: false,
    maxContinuousWalkMinutes: null,
    avoidTags: [],
    hardDietaryLimits: [],
    softDietaryAvoids: [],
    morning: "early",
    meetup: "regroup",
    wish: "断桥拍晨光",
  };
  live.members[0].submitted = true;

  // B 私下填“连续走 20 分钟就想歇一会儿” + 硬性海鲜过敏
  live.members[1].privateInput = {
    budgetMax: null,
    budgetIncludesLodging: null,
    budgetIncludesTransport: null,
    maxContinuousWalkMinutes: 20,
    avoidTags: [],
    hardDietaryLimits: ["海鲜过敏"],
    softDietaryAvoids: ["香菜"],
    morning: "late",
    meetup: "skipped",
    wish: "吃片儿川",
  };
  live.members[1].submitted = true;
  saveTrip(live);

  // 验证 A 视图里：只显示 B 已填写，彻底拿不到 B 的 20 分钟、sessionToken、心愿或过敏原！
  const viewA = toPublicTripView(live, organizer.id);
  const bPublic = viewA.members.find((m) => m.name === "小B");
  assert.equal(bPublic?.submitted, true);
  assert.equal("privateInput" in (bPublic as object), false);
  assert.equal("sessionToken" in (bPublic as object), false);
  assert.equal("maxContinuousWalkMinutes" in (bPublic as object), false);
  assert.equal("budgetMax" in (bPublic as object), false);
  assert.equal(JSON.stringify(viewA.members).includes("海鲜"), false);
  assert.equal(JSON.stringify(viewA.members).includes("片儿川"), false);

  // 2/3 时提前生成 -> 明确标注草案
  const draftTrip = await generatePlansForTrip(live);
  assert.equal(draftTrip.planIsDraft, true);
  assert.equal(draftTrip.planSubmittedSnapshot, 2);

  // 杭州 3 天必须给足完整 3 天！
  assert.equal(draftTrip.plans[0].days.length, 3);
  assert.deepEqual(
    draftTrip.plans[0].days.map((d) => d.day),
    [1, 2, 3]
  );

  // 杭州第 1 天湖边那段路中间确实安排了可以坐下来歇脚的地方，且单段步行 <= 20 分钟！
  const d1Stops = draftTrip.plans[0].days[0].stops;
  const hasLakesideSeatRest = d1Stops.some(
    (s) =>
      s.category === "rest" &&
      (s.name.includes("湖") || s.name.includes("歇脚") || Boolean(s.restNote))
  );
  assert.equal(hasLakesideSeatRest, true);
  for (const s of d1Stops) {
    if (s.walkMinutes !== null) {
      assert.ok(s.walkMinutes <= 20, `stop ${s.name} walk ${s.walkMinutes} > 20`);
    }
  }

  // 验证单人试玩每次生成独立房间 ID
  const demo1 = seedHangzhouDemoTrip(true, true);
  const demo2 = seedHangzhouDemoTrip(true, true);
  assert.notEqual(demo1.id, demo2.id);

  // 验证硬性过敏遇到未核实餐厅：换一家餐厅 & 留待确定均可顺利解阻断
  assert.ok(draftTrip.plans[0].blockingChecks.length > 0);
  const swapped = swapMealStopInTrip(draftTrip, draftTrip.plans[0].id);
  assert.equal(swapped.ok, true);

  const deferred = deferUnverifiedMealsInPlan(draftTrip, draftTrip.plans[0].id);
  assert.equal(deferred.ok, true);
  assert.equal(deferred.trip.plans[0].blockingChecks.length, 0);

  // 验证旅途重排支持 preview Diff（看清改了哪段、集合时间变没变、已过第 1 天锁定）
  deferred.trip.activePlanId = deferred.trip.plans[0].id;
  deferred.trip.currentTripDay = 2;
  const previewRes = await replanMidTrip(deferred.trip, {
    baseRevision: deferred.trip.revision,
    scenario: "有人走不动想轻松点",
    userNote: "下午想找茶馆坐会儿",
    targetDays: [1, 2],
    preview: true,
  });
  assert.equal(previewRes.ok, true);
  assert.equal(previewRes.preview, true);
  assert.deepEqual(previewRes.diff?.lockedDays, [1]);
  assert.deepEqual(previewRes.diff?.targetDays, [2]);
  assert.ok((previewRes.diff?.removedStops.length ?? 0) > 0);
  assert.ok((previewRes.diff?.addedStops.length ?? 0) > 0);
});

test("私密回执严格本人可见 + 40 分钟绕路取舍改变午餐 + 旅途中公开双方案商量与锁定前序日程", async () => {
  const { trip, organizer } = createCustomTrip({
    city: "杭州",
    days: 2,
    expectedCount: 3,
    startDate: "2026-12-06",
    organizerName: "小A",
    passcode: "hz2",
  });

  const jB = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小B",
    passcode: "hz2",
  });
  const jC = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小C",
    passcode: "hz2",
  });
  assert.ok(jB.ok && jC.ok);
  if (!jB.ok || !jC.ok) throw new Error("join failed");

  const live = getTripById(trip.id)!;
  live.members[0].privateInput = {
    budgetMax: 1000,
    budgetIncludesLodging: false,
    budgetIncludesTransport: false,
    maxContinuousWalkMinutes: null,
    avoidTags: [],
    hardDietaryLimits: [],
    softDietaryAvoids: [],
    morning: "early",
    meetup: "regroup",
    detour: "dedicated",
    wish: "断桥拍晨光",
  };
  live.members[0].submitted = true;

  live.members[1].privateInput = {
    budgetMax: null,
    budgetIncludesLodging: null,
    budgetIncludesTransport: null,
    maxContinuousWalkMinutes: 20,
    avoidTags: [],
    hardDietaryLimits: ["海鲜过敏"],
    softDietaryAvoids: [],
    morning: "late",
    meetup: "skipped",
    detour: "on_the_way",
    wish: "",
  };
  live.members[1].submitted = true;

  live.members[2].privateInput = {
    budgetMax: null,
    budgetIncludesLodging: null,
    budgetIncludesTransport: null,
    maxContinuousWalkMinutes: null,
    avoidTags: [],
    hardDietaryLimits: [],
    softDietaryAvoids: [],
    morning: "flexible",
    meetup: "together",
    detour: "skipped",
    wish: "西湖慢逛",
  };
  live.members[2].submitted = true;
  saveTrip(live);

  const planned = await generatePlansForTrip(live);
  assert.equal(planned.planIsDraft, false);

  // 1) 验证“绕路 40 分钟吃面馆”选“顺路再吃”确实影响了杭州第 1 天午餐（避免绕路，改为湖畔步行可达）
  const d1Lunch = planned.plans[0].days[0].stops.find((s) => s.category === "meal");
  assert.ok(d1Lunch);
  assert.ok(
    d1Lunch!.name.includes("湖滨") || d1Lunch!.zhihuTip.includes("绕路"),
    `expected lakeside no-detour lunch, got ${d1Lunch!.name}`
  );

  // 2) 验证 myPrivateReceipts 严格仅当前本人可见，绝不泄露给 A 或 C！
  const viewA = toPublicTripView(planned, organizer.id);
  const viewB = toPublicTripView(planned, jB.member.id);
  const viewC = toPublicTripView(planned, jC.member.id);

  assert.ok(
    viewB.myPrivateReceipts.some((r) => r.includes("20 分钟") && r.includes("歇脚")),
    `expected B receipt for 20 min walk, got: ${JSON.stringify(viewB.myPrivateReceipts)}`
  );
  assert.ok(
    viewB.myPrivateReceipts.some((r) => r.includes("40 分钟") || r.includes("顺路")),
    `expected B receipt for detour choice, got: ${JSON.stringify(viewB.myPrivateReceipts)}`
  );
  assert.equal(
    viewA.myPrivateReceipts.some((r) => r.includes("20 分钟") || r.includes("海鲜")),
    false
  );
  assert.equal(
    viewC.myPrivateReceipts.some((r) => r.includes("20 分钟") || r.includes("海鲜")),
    false
  );

  // 3) 确认方案进入旅途第 2 天后，B 发起调整提议：全队可见双备选，未确认前绝不擅自改原行程！
  planned.activePlanId = planned.plans[0].id;
  planned.status = "in_trip";
  planned.currentTripDay = 2;
  const originalDay1Stops = JSON.stringify(planned.plans[0].days[0].stops);
  const originalDay2Stops = JSON.stringify(planned.plans[0].days[1].stops);

  const created = createChangeProposal(planned, {
    proposerId: jB.member.id,
    proposerName: "小B",
    isGentleRelay: false,
    scenario: "下午想少走一点",
    note: "走了一上午有点累，下午想歇一会儿",
    targetDays: [1, 2],
    baseRevision: planned.revision,
  });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error(created.error);

  // 发起提议后，A、B、C 三人视角都立刻能看到该公开提议，且原行程尚未被暗自改动！
  const propViewA = toPublicTripView(created.trip, organizer.id);
  const propViewC = toPublicTripView(created.trip, jC.member.id);
  assert.ok(propViewA.activeProposal);
  assert.ok(propViewC.activeProposal);
  assert.equal(propViewA.activeProposal!.proposerName, "小B");
  assert.equal(propViewA.activeProposal!.choices.length, 2);
  assert.equal(propViewA.activeProposal!.choices[0].id, "all_relaxed");
  assert.equal(propViewA.activeProposal!.choices[1].id, "split_rest_and_walk");
  assert.deepEqual(propViewA.activeProposal!.lockedDays, [1]);
  assert.equal(
    JSON.stringify(created.trip.plans[0].days[1].stops),
    originalDay2Stops
  );

  // A 和 C 各自表态支持「选项 2：分段兼顾，想走的继续逛、想歇的坐茶座，准点汇合」
  const respA = respondToChangeProposal(
    created.trip,
    organizer.id,
    "split_rest_and_walk"
  );
  assert.equal(respA.ok, true);
  if (!respA.ok) throw new Error(respA.error);
  const respC = respondToChangeProposal(
    respA.trip,
    jC.member.id,
    "split_rest_and_walk"
  );
  assert.equal(respC.ok, true);
  if (!respC.ok) throw new Error(respC.error);
  assert.equal(
    respC.trip.activeProposal?.responses[organizer.id],
    "split_rest_and_walk"
  );
  assert.equal(
    respC.trip.activeProposal?.responses[jC.member.id],
    "split_rest_and_walk"
  );

  // 确认采用「选项 2（分段兼顾）」：第 1 天锁定完全不变，第 2 天更新为分段兼顾版，版本号 +1，提议关闭！
  const applied = applyOrDismissChangeProposal(
    respC.trip,
    "apply",
    "split_rest_and_walk"
  );
  assert.equal(applied.ok, true);
  if (!applied.ok) throw new Error(applied.error);
  assert.equal(applied.trip.activeProposal, null);
  assert.equal(applied.trip.revision, planned.revision + 1);
  assert.equal(
    JSON.stringify(applied.trip.plans[0].days[0].stops),
    originalDay1Stops
  );
  assert.notEqual(
    JSON.stringify(applied.trip.plans[0].days[1].stops),
    originalDay2Stops
  );
});
