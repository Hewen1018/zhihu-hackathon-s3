export type FoxMood =
  | "idle"
  | "welcome"
  | "privacy"
  | "guard"
  | "thinking"
  | "present"
  | "care";

export type TripMode = "multiplayer" | "demo";
export type TripLodgingStatus = "unset" | "booked" | "unbooked";
export type TransitMode = "walk" | "metro" | "taxi";
export type RoomSharingPreference =
  | "same_gender_share"
  | "mixed_split"
  | "single_rooms";

export interface TripLodging {
  status: TripLodgingStatus;
  hotelId?: string | null;
  hotelName?: string;
  hotelLon?: number | null;
  hotelLat?: number | null;
  hotelAddress?: string;
  zoneId?: string | null;
  nights?: number;
  preferredTransitBySpot?: Record<string, TransitMode>;
  /** 未订酒店时的分房结构（用于飞猪实时推荐房型与人均估算） */
  roomSharing?: RoomSharingPreference;
  maleCount?: number;
  femaleCount?: number;
}

export type MorningPreference = "early" | "late" | "flexible" | "skipped";
export type MeetupPreference = "together" | "regroup" | "discuss" | "skipped";
export type DetourPreference =
  | "dedicated"
  | "on_the_way"
  | "decide_on_day"
  | "skipped";

export interface PersonaCard {
  title: string;
  tagline: string;
  badge: string;
}

export interface MemberPrivateInput {
  budgetMax: number | null;
  budgetIncludesLodging: boolean | null;
  budgetIncludesTransport?: boolean | null;
  /** 仅本人可见：未订酒店时每晚可接受的房间参考上限（元/晚） */
  lodgingBudgetPerNight?: number | null;
  maxContinuousWalkMinutes: number | null;
  avoidTags: string[];
  /** 必须避开（过敏 / 绝对不吃，触犯一票否决） */
  hardDietaryLimits: string[];
  /** 尽量避开（不太爱吃，优先照顾但不阻断拍板） */
  softDietaryAvoids?: string[];
  morning: MorningPreference;
  meetup: MeetupPreference;
  /** 具体取舍题：想吃的名店面馆要多坐 40 分钟车怎么选 */
  detour?: DetourPreference;
  wish: string;
  sights?: string[];
  foods?: string[];
}

export interface MemberRecord {
  id: string;
  name: string;
  role: "organizer" | "member";
  /** 服务端私密会话令牌，严禁出现在任何公开视图里 */
  sessionToken?: string;
  visitedStopKeys?: string[];
  /** 仅本人可见：行前与随行防漏准备清单已勾选项 */
  checkedPrepKeys?: string[];
  joinedAt?: string;
  submitted: boolean;
  submittedAt: string | null;
  personaCard: PersonaCard | null;
  privateInput: MemberPrivateInput | null;
}

export interface MemberPublic {
  id: string;
  name: string;
  role: "organizer" | "member";
  joinedAt?: string;
  submitted: boolean;
  submittedAt: string | null;
  personaCard: PersonaCard | null;
}

export interface MorningSplitDetail {
  earlyPlan: string;
  latePlan: string;
  meetupTime: string;
  meetupPlace: string;
}

export interface PlanStop {
  poiName?: string;
  poi?: { id:string; name:string; location:string; cityname:string };
  id: string;
  time: string;
  name: string;
  category: "sight" | "meal" | "rest" | "indoor";
  walkMinutes: number | null;
  walkStatus: "ok" | "unverified" | "blocked";
  estimatedCostPerPerson: number | null;
  openingStatus: string | null;
  dietarySuitability: "ok" | "unverified" | "conflict";
  mealStatus?: "confirmed" | "unverified" | "swapped" | "tbd";
  restNote?: string | null;
  morningSplitDetail?: MorningSplitDetail | null;
  tags: string[];
  zhihuTip: string;
  sourceUrl: string | null;
  sourceTitle: string | null;
}

export interface DayPlan {
  day: number;
  locked: boolean;
  theme: string;
  meetTime: string;
  meetPlace?: string;
  stops: PlanStop[];
}

export interface WishPlacement {
  wishSummary: string;
  day: number;
  stopName: string;
}

export interface PlanPracticalSummary {
  maxSingleWalkMinutes: number | null;
  restSpotsCount: number;
  restSpotsList: string[];
  wishesPlaced: WishPlacement[];
  pendingWishes?: string[];
  wishNotes?: Record<string,string>;
  softDietaryNote: string | null;
}

export interface PlanOption {
  id: string;
  title: string;
  tagline: string;
  strategyType: "split_regroup" | "slow_together";
  fitScore: number;
  fitSummary: string;
  practicalSummary?: PlanPracticalSummary;
  days: DayPlan[];
  verificationStatus: "verified" | "pending_verify";
  pendingItems: string[];
  blockingChecks: string[];
  budgetNote: string;
}

export interface EvidenceItem {
  title: string;
  url: string | null;
  snippet: string;
  sourceType: "zhihu" | "global" | "weather";
}

export interface QaEntry {
  id: string;
  question: string;
  answer: string;
  mood?: FoxMood;
  askedByName?: string;
  createdAt: string;
  usedZhihu?: boolean;
}

export interface RevisionRecord {
  revision: number;
  createdAt: string;
  reason: string;
  foxMessage: string;
  plans?: PlanOption[];
  lockedDays?: number[];
}

export interface ReplanDiffPreview {
  targetDays: number[];
  lockedDays: number[];
  lockedDaysNotice: string | null;
  meetupTimeChanged: boolean;
  oldMeetupTime: string;
  newMeetupTime: string;
  removedStops: Array<{ day: number; time: string; name: string }>;
  addedStops: Array<{ day: number; time: string; name: string }>;
  summary: string;
}

export type ProposalVoteChoice =
  | "all_relaxed"
  | "split_rest_and_walk"
  | "keep_original";

export interface ProposalChoiceOption {
  id: "all_relaxed" | "split_rest_and_walk";
  title: string;
  tagline: string;
  meetTime: string;
  meetPlace: string;
  meetupTimeChanged: boolean;
  oldMeetupTime: string;
  removedStops: Array<{ day: number; time: string; name: string }>;
  addedStops: Array<{ day: number; time: string; name: string }>;
  summary: string;
  updatedDays: DayPlan[];
}

export interface ChangeProposal {
  id: string;
  baseRevision: number;
  createdAt: string;
  proposerId: string;
  proposerName: string;
  isGentleRelay: boolean;
  scenario: string;
  note: string;
  targetDays: number[];
  lockedDays: number[];
  lockedDaysNotice: string | null;
  choices: [ProposalChoiceOption, ProposalChoiceOption];
  responses: Record<string, ProposalVoteChoice>;
}

export interface Trip {
  id: string;
  mode?: TripMode;
  inviteToken?: string;
  passcode?: string | null;
  organizerName?: string;
  city: string;
  days: number;
  startDate: string;
  timezone: string;
  expectedCount: number;
  lodging?: TripLodging;
  members: MemberRecord[];
  nextMemberSeq?: number;
  revision: number;
  finishedAt?: string;
  bookedHotel?: import("./atlas").MapPlace;
  /**
   * 住宿状态：
   * - unsure  还没想过住哪
   * - not_yet 决定先不定酒店，让知伴按片区给建议
   * - booked  已经订好，bookedHotel 里是具体分店坐标
   */
  lodgingStatus?: "unsure" | "not_yet" | "booked";
  status: "collecting" | "negotiating" | "options_ready" | "in_trip";
  currentTripDay: number;
  activePlanId: string | null;
  planIsDraft?: boolean;
  planSubmittedSnapshot?: number;
  activeProposal?: ChangeProposal | null;
  foxMood: FoxMood;
  foxMessage: string;
  plans: PlanOption[];
  votes: Record<string, string>;
  qaHistory: QaEntry[];
  revisionHistory: RevisionRecord[];
  evidence: EvidenceItem[];
  weatherSummary: string | null;
  needsRecheck: boolean;
  degradedNotes: string[];
}

export interface InvitePreviewView {
  tripId: string;
  mode: TripMode;
  city: string;
  days: number;
  startDate: string;
  organizerName: string;
  expectedCount: number;
  joinedCount: number;
  remainingSlots: number;
  isFull: boolean;
  requiresPasscode: boolean;
  alreadyJoinedMember: {
    id: string;
    name: string;
    role: "organizer" | "member";
  } | null;
}

export interface PublicTripView {
  id: string;
  mode: TripMode;
  inviteToken: string | null;
  hasPasscode: boolean;
  /** 仅发起人本人可见，便于复制发给朋友；其他成员拿到的永远是 null */
  passcodeForOrganizer: string | null;
  organizerName: string;
  city: string;
  days: number;
  startDate: string;
  timezone: string;
  expectedCount: number;
  lodging?: TripLodging;
  /** 服务端静默计算的贴合预算参考酒店 ID 列表，不包含任何成员的私密预算数字 */
  hotelBudgetFitIds?: string[] | null;
  joinedCount: number;
  remainingSlots: number;
  actorMemberId: string;
  actorRole: "organizer" | "member";
  members: MemberPublic[];
  submittedCount: number;
  myPrivateInput: MemberPrivateInput | null;
  /** 仅当前本人可见的私密回执（绝不写入共享 trip.plans，也不会出现在其他成员的接口返回里） */
  myPrivateReceipts: string[];
  revision: number;
  status: Trip["status"];
  finishedAt?: string;
  bookedHotel?: import("./atlas").MapPlace;
  /**
   * 住宿状态：
   * - unsure  还没想过住哪
   * - not_yet 决定先不定酒店，让知伴按片区给建议
   * - booked  已经订好，bookedHotel 里是具体分店坐标
   */
  lodgingStatus?: "unsure" | "not_yet" | "booked";
  myVisitedStopKeys?: string[];
  myCheckedPrepKeys?: string[];
  currentTripDay: number;
  activePlanId: string | null;
  planIsDraft: boolean;
  planSubmittedSnapshot: number;
  activeProposal: ChangeProposal | null;
  foxMood: FoxMood;
  foxMessage: string;
  plans: PlanOption[];
  votes: Record<string, string>;
  qaHistory: QaEntry[];
  revisionHistory: RevisionRecord[];
  evidence: EvidenceItem[];
  weatherSummary: string | null;
  needsRecheck: boolean;
  degradedNotes: string[];
}
