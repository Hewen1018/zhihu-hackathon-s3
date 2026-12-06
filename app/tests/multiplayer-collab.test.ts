import assert from "node:assert/strict";
import test from "node:test";
import { computeRoomPlan } from "../src/lib/flyaiHotels";
import {
  estimateHangzhouTransit,
  extractHangzhouMappedStops,
  HANGZHOU_HOTELS,
} from "../src/lib/hangzhouLodging";
import { resolveStopPoi, shouldExcludeRestaurantByDietary } from "../src/lib/travelLookup";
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

  // 缺少或传空邀请令牌绝不能绕过校验占位
  const missingInvite = joinTripMember({
    tripId: trip.id,
    inviteToken: null,
    displayName: "无令牌访客",
    passcode: "xihu88",
  });
  assert.equal(missingInvite.ok, false);
  if (!missingInvite.ok) assert.equal(missingInvite.code, "INVALID_INVITE");
  assert.equal(getTripById(trip.id)?.members.length, 1);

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

  // 用同一邀请链接重新拉正确朋友加入成功，且绝不复用刚被移除成员的旧 ID！
  const joinReplacement = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "真正的小C",
    passcode: "ok66",
  });
  assert.equal(joinReplacement.ok, true);
  if (joinReplacement.ok) {
    assert.notEqual(joinReplacement.member.id, winnerMember!.id);
  }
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

test("回归验收：灵隐寺不误判为餐厅、真实坐标算距大于5km、断桥不漏查、一键换店清空全部过敏阻断、第2天运河重排不撞湖畔文案", async () => {
  const { trip } = createCustomTrip({
    city: "杭州",
    days: 2,
    expectedCount: 2,
    startDate: "2026-12-08",
    organizerName: "小A",
    passcode: "fix1",
  });
  const jB = joinTripMember({
    tripId: trip.id,
    inviteToken: trip.inviteToken,
    displayName: "小B",
    passcode: "fix1",
  });
  assert.ok(jB.ok);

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
    detour: "skipped",
    sights: ["灵隐寺", "断桥"],
    foods: [],
    wish: "",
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
    sights: [],
    foods: [],
    wish: "",
  };
  live.members[1].submitted = true;
  saveTrip(live);

  const planned = await generatePlansForTrip(live);
  const plan0 = planned.plans[0];
  const allStops = plan0.days.flatMap((d) => d.stops);

  // 1) 灵隐寺必须成功排入，且严格不是餐厅、dietarySuitability 为 ok
  const lingyin = allStops.find((s) => s.name.includes("灵隐寺"));
  assert.ok(lingyin, "expected 灵隐寺 to be placed");
  assert.notEqual(lingyin!.category, "meal");
  assert.equal(lingyin!.dietarySuitability, "ok");

  // 2) 灵隐寺距湖滨银泰酒店的真实估算距离必须 > 5km（绝不能再假算成步行 12 分钟！）
  const mapped = extractHangzhouMappedStops(plan0.days);
  const mappedLingyin = mapped.find((m) => m.name.includes("灵隐寺"));
  assert.ok(mappedLingyin, "expected mapped 灵隐寺 coordinate");
  const hubinHotel = HANGZHOU_HOTELS[0];
  const transit = estimateHangzhouTransit(
    hubinHotel.lon,
    hubinHotel.lat,
    mappedLingyin!.lon,
    mappedLingyin!.lat
  );
  assert.ok(transit.roadKm > 5, `expected Lingyin roadKm > 5, got ${transit.roadKm}`);
  assert.equal(transit.isNearby, false);

  // 3) 断桥必须被正确识别，不再出现在未找到心愿里
  assert.equal(
    plan0.practicalSummary?.pendingWishes?.includes("断桥") ?? false,
    false
  );

  // 4) 一键替换稳妥餐厅（不传 stopId）必须一次性清掉整套方案里第 1、2 天全部未核实餐厅阻断
  assert.ok(plan0.blockingChecks.length >= 2);
  const swapped = swapMealStopInTrip(planned, plan0.id);
  assert.equal(swapped.ok, true);
  assert.equal(swapped.trip.plans[0].blockingChecks.length, 0);

  // 5) 第 2 天（运河）发起全队调整商量，选项 1 不再套用第 1 天“湖畔/湖岸”文案
  swapped.trip.activePlanId = plan0.id;
  swapped.trip.currentTripDay = 2;
  const prop = createChangeProposal(swapped.trip, {
    proposerId: live.members[1].id,
    proposerName: "小B",
    isGentleRelay: false,
    scenario: "下午想少走一点",
    note: "",
    targetDays: [2],
    baseRevision: swapped.trip.revision,
  });
  assert.equal(prop.ok, true);
  if (!prop.ok) throw new Error(prop.error);
  const d2Added = prop.proposal!.choices[0].addedStops.map((s) => s.name).join(" ");
  assert.ok(
    d2Added.includes("运河") || d2Added.includes("小河直街"),
    `expected canal-aware Day 2 relaxed stops, got: ${d2Added}`
  );
});

test("飞猪分房计算与地图站点锚点解析：男女分房、同性拼房、每人一间与杭州湖滨锚点", async () => {
  // 3 人（1 男 2 女）男女分房 -> 1 间双床 + 1 间大床/单人 = 2 间
  const mixed3 = computeRoomPlan(3, {
    roomSharing: "mixed_split",
    maleCount: 1,
    femaleCount: 2,
  });
  assert.equal(mixed3.roomCount, 2);
  assert.equal(mixed3.twinRooms, 1);
  assert.equal(mixed3.kingRooms, 1);
  assert.equal(mixed3.bedTypeFilter, "twin,king");

  // 4 人（2 男 2 女）男女分房 -> 2 间双床 = 2 间
  const mixed4 = computeRoomPlan(4, {
    roomSharing: "mixed_split",
    maleCount: 2,
    femaleCount: 2,
  });
  assert.equal(mixed4.roomCount, 2);
  assert.equal(mixed4.twinRooms, 2);
  assert.equal(mixed4.kingRooms, 0);
  assert.equal(mixed4.bedTypeFilter, "twin");

  // 3 人每人单独一间 -> 3 间大床
  const solo3 = computeRoomPlan(3, { roomSharing: "single_rooms" });
  assert.equal(solo3.roomCount, 3);
  assert.equal(solo3.kingRooms, 3);
  assert.equal(solo3.bedTypeFilter, "king");

  // 杭州默认长句站点名能直接解析真实坐标，不再返回 null 导致地图退回“现场导航为准”
  const p1 = await resolveStopPoi("杭州", {
    name: "全员在湖滨一公园汇合后沿湖平路慢逛",
    category: "sight",
  });
  assert.ok(p1?.location, "expected 湖滨一公园 real coordinates");
  const p2 = await resolveStopPoi("杭州", {
    name: "运河水上巴士北上至拱宸桥",
    category: "sight",
  });
  assert.ok(p2?.location, "expected 运河/拱宸桥 real coordinates");
});

test("西安与全国通用回归：分级忌口过滤、无指定餐食推顺路美食圈、二次调整绝不左右雷同", async () => {
  // 1) 主题冲突忌口过滤：不吃猪肉/肉类拦截烤肉涮烤，香菜等小料不误拦正常综合菜馆
  const meatAvoidInput = [
    {
      budgetMax: 1500,
      budgetIncludesLodging: true,
      maxContinuousWalkMinutes: 25,
      avoidTags: [],
      hardDietaryLimits: ["不吃猪肉"],
      softDietaryAvoids: ["不吃香菜"],
      morning: "flexible" as const,
      meetup: "together" as const,
      wish: "",
    },
  ];
  assert.equal(shouldExcludeRestaurantByDietary("盛运自助涮烤", meatAvoidInput), true);
  assert.equal(shouldExcludeRestaurantByDietary("长安大牌档（综合陕菜）", meatAvoidInput), false);

  const cilantroOnlyInput = [
    {
      budgetMax: 1500,
      budgetIncludesLodging: true,
      maxContinuousWalkMinutes: 25,
      avoidTags: [],
      hardDietaryLimits: [],
      softDietaryAvoids: ["不吃香菜"],
      morning: "flexible" as const,
      meetup: "together" as const,
      wish: "",
    },
  ];
  assert.equal(shouldExcludeRestaurantByDietary("长安大牌档（钟楼店）", cilantroOnlyInput), false);

  // 2) 西安未指定具体餐馆时：主城核心景点（如城墙/大雁塔/钟鼓楼），餐次推顺路美食圈且绝不塞瑞幸咖啡/烤肉
  const { trip, organizer } = createCustomTrip({
    city: "西安",
    days: 2,
    expectedCount: 2,
    startDate: "2026-12-09",
    organizerName: "小A",
  });
  const live = getTripById(trip.id)!;
  live.members[0].privateInput = meatAvoidInput[0];
  live.members[0].submitted = true;
  saveTrip(live);

  const planned = await generatePlansForTrip(live);
  const plan0 = planned.plans[0];
  const allStopNames = plan0.days.flatMap((d) => d.stops.map((s) => s.name)).join(" ");
  assert.equal(allStopNames.includes("瑞幸"), false, `should not include Luckin Coffee: ${allStopNames}`);
  assert.equal(allStopNames.includes("涮烤"), false, `should not include BBQ/meat buffet: ${allStopNames}`);
  assert.equal(allStopNames.includes("东安禅寺"), false, `should not fall back to suburban temple: ${allStopNames}`);
  assert.ok(
    /美食圈|商圈/.test(allStopNames),
    `expected dining district suggestion when no specific food wish given, got: ${allStopNames}`
  );

  // 3) 连续两次发起“下午想少走一点”调整：第 2 次绝不出现左右两栏一模一样！
  planned.activePlanId = plan0.id;
  planned.status = "in_trip";
  planned.currentTripDay = 1;
  const p1 = createChangeProposal(planned, {
    proposerId: organizer.id,
    proposerName: "小A",
    isGentleRelay: true,
    scenario: "下午想少走一点",
    note: "",
    targetDays: [1, 2],
    baseRevision: planned.revision,
  });
  assert.equal(p1.ok, true);
  if (!p1.ok) throw new Error(p1.error);
  const applied = applyOrDismissChangeProposal(p1.trip, "apply", "all_relaxed");
  assert.equal(applied.ok, true);

  const p2 = createChangeProposal(applied.trip, {
    proposerId: organizer.id,
    proposerName: "小A",
    isGentleRelay: true,
    scenario: "下午想少走一点",
    note: "",
    targetDays: [1, 2],
    baseRevision: applied.trip.revision,
  });
  assert.equal(p2.ok, true);
  if (!p2.ok) throw new Error(p2.error);
  const removedSig = p2.proposal!.choices[0].removedStops.map((s) => s.name).join("|");
  const addedSig = p2.proposal!.choices[0].addedStops.map((s) => s.name).join("|");
  assert.notEqual(
    removedSig,
    addedSig,
    `proposal left and right must NEVER be identical: ${removedSig}`
  );
});
