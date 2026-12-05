"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TripWrapUp } from "@/components/TripWrapUp";
import { foxVoice } from "@/lib/foxVoice";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Copy,
  ExternalLink,
  History,
  KeyRound,
  Lock,
  MapPin,
  MessageCircleQuestion,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  UserMinus,
  UserPlus,
  Users,
  Utensils,
} from "lucide-react";
import { useFoxCompanion } from "@/components/FoxCompanionProvider";
import {
  TravelLoadingBanner,
  type TravelLoadingVariant,
} from "@/components/TravelLoadingBanner";
import { TripHotelPanel } from "@/components/TripHotelPanel";
import {
  HANGZHOU_HOTELS,
  HANGZHOU_STAY_ZONES,
  isHangzhouCity,
} from "@/lib/hangzhouLodging";
import type {
  DetourPreference,
  InvitePreviewView,
  MeetupPreference,
  MorningPreference,
  ProposalVoteChoice,
  PublicTripView,
  TripLodging,
} from "@/lib/types";

type ActiveTab = "private" | "plans" | "intrip";

export default function TripWorkspacePage() {
  const params = useParams<{ id: string }>();
  const tripId = params.id;
  const {
    voiceEnabled, toggleVoice,
    mood: currentFoxMood,
    stageMode: currentStageMode,
    anchorEl: currentAnchorEl,
    stageAt,
    setButtonHovered,
    moveToElement,
    say,
  } = useFoxCompanion();
  const foxMoodRef = useRef(currentFoxMood);
  foxMoodRef.current = currentFoxMood;
  const stageModeRef = useRef(currentStageMode);
  stageModeRef.current = currentStageMode;
  const anchorElRef = useRef(currentAnchorEl);
  anchorElRef.current = currentAnchorEl;

  const headerRef = useRef<HTMLElement | null>(null);
  const joinCardRef = useRef<HTMLElement | null>(null);
  const privateBoxRef = useRef<HTMLDivElement | null>(null);
  const privateFormCardRef = useRef<HTMLFormElement | null>(null);
  const generateBtnRef = useRef<HTMLButtonElement | null>(null);
  const plansTabRef = useRef<HTMLDivElement | null>(null);
  const planGenBtnRef = useRef<HTMLButtonElement | null>(null);
  const firstPlanCardRef = useRef<HTMLElement | null>(null);
  const intripTabRef = useRef<HTMLDivElement | null>(null);
  const intripMainCardRef = useRef<HTMLElement | null>(null);
  const hasDroppedInRef = useRef<boolean>(false);

  // 单人试玩模式下的测试视角（正式多人模式下完全忽略，仅使用服务端 HttpOnly Cookie！）
  const [demoActorId, setDemoActorId] = useState<string>("A");
  const [inviteTokenFromUrl, setInviteTokenFromUrl] = useState<string | null>(
    null
  );

  const [trip, setTrip] = useState<PublicTripView | null>(null);
  const [invitePreview, setInvitePreview] = useState<InvitePreviewView | null>(
    null
  );
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("private");
  const [loading, setLoading] = useState<boolean>(true);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [busyVariant, setBusyVariant] = useState<TravelLoadingVariant>("bus");
  const [busySteps, setBusySteps] = useState<[string, string, string]>([
    "收齐小队心愿",
    "核验知乎口碑与硬底线",
    "端出舒服方案",
  ]);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // 加入小队表单状态（朋友打开邀请链接时使用）
  const [joinName, setJoinName] = useState<string>("");
  const [joinPasscode, setJoinPasscode] = useState<string>("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState<boolean>(false);

  // 私密表单状态（严格区分住宿/交通、必须避开/尽量避开，以及显式 skipped！）
  const [budgetMax, setBudgetMax] = useState<string>("");
  const [budgetIncludesLodging, setBudgetIncludesLodging] =
    useState<boolean>(false);
  const [budgetIncludesTransport, setBudgetIncludesTransport] =
    useState<boolean>(false);
  const [budgetScopeTouched, setBudgetScopeTouched] = useState<boolean>(false);
  const [lodgingBudgetPerNight, setLodgingBudgetPerNight] =
    useState<string>("");
  const [surveyCustomHotel, setSurveyCustomHotel] = useState<string>("");
  const [maxWalk, setMaxWalk] = useState<string>("");
  const [avoidClimb, setAvoidClimb] = useState<boolean>(false);
  const [hardDietary, setHardDietary] = useState<string>("");
  const [softDietary, setSoftDietary] = useState<string>("");
  const [morning, setMorning] = useState<MorningPreference>("skipped");
  const [meetup, setMeetup] = useState<MeetupPreference>("skipped");
  const [detour, setDetour] = useState<DetourPreference>("skipped");
  const [sights, setSights] = useState("");
  const [foods, setFoods] = useState("");
  const [wish, setWish] = useState<string>("");

  // 草案确认弹窗提示
  const [draftPrompt, setDraftPrompt] = useState<{
    submittedCount: number;
    expectedCount: number;
    message: string;
  } | null>(null);

  // 共同方案交互状态（先看摘要，按需展开逐站路线明细）
  const [showEvidence, setShowEvidence] = useState<boolean>(false);
  const [expandedPlanIds, setExpandedPlanIds] = useState<
    Record<string, boolean>
  >({});
  const [qaInput, setQaInput] = useState<string>("");
  const [confirmBlockedChecks, setConfirmBlockedChecks] = useState<{
    optionId: string;
    checks: string[];
    message: string;
  } | null>(null);

  // 旅途中公开商量提议状态（默认具名公开；也可选知伴温和转达，两者均对全队公开双备选方案）
  const [proposalNote, setProposalNote] = useState<string>("");
  const [proposalGentleRelay, setProposalGentleRelay] =
    useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      setInviteTokenFromUrl(sp.get("invite"));
    }
  }, []);

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const buildAuthHeaders = useCallback(
    (includeJson = false, explicitDemoActor?: string): HeadersInit => {
      const h: Record<string, string> = {};
      if (includeJson) h["Content-Type"] = "application/json";
      // 仅单人试玩房间传递 x-member-id；正式多人房间只认 HttpOnly Cookie！
      const targetDemo = explicitDemoActor ?? demoActorId;
      if (!trip || trip.mode === "demo") {
        h["x-member-id"] = targetDemo;
      }
      return h;
    },
    [demoActorId, trip]
  );

  const syncFormFromTrip = useCallback((view: PublicTripView) => {
    setSurveyCustomHotel(view.lodging?.hotelName ?? "");
    const p = view.myPrivateInput;
    if (!p) {
      setBudgetMax("");
      setBudgetIncludesLodging(false);
      setBudgetIncludesTransport(false);
      setBudgetScopeTouched(false);
      setLodgingBudgetPerNight("");
      setMaxWalk("");
      setAvoidClimb(false);
      setHardDietary("");
      setSoftDietary("");
      setMorning("skipped");
      setMeetup("skipped");
      setDetour("skipped");
      setSights(""); setFoods("");
      setWish("");
      return;
    }
    setBudgetMax(p.budgetMax ? String(p.budgetMax) : "");
    setBudgetIncludesLodging(p.budgetIncludesLodging === true);
    setBudgetIncludesTransport(p.budgetIncludesTransport === true);
    setBudgetScopeTouched(
      p.budgetIncludesLodging !== null ||
        (p.budgetIncludesTransport !== null &&
          p.budgetIncludesTransport !== undefined)
    );
    setLodgingBudgetPerNight(
      p.lodgingBudgetPerNight ? String(p.lodgingBudgetPerNight) : ""
    );
    setMaxWalk(
      p.maxContinuousWalkMinutes ? String(p.maxContinuousWalkMinutes) : ""
    );
    setAvoidClimb(p.avoidTags.includes("爬山"));
    setHardDietary(p.hardDietaryLimits.join("、"));
    setSoftDietary((p.softDietaryAvoids ?? []).join("、"));
    setMorning(p.morning ?? "skipped");
    setMeetup(p.meetup ?? "skipped");
    setDetour(p.detour ?? "skipped");
    setSights((p.sights ?? []).join("、")); setFoods((p.foods ?? []).join("、"));
    setWish(p.wish);
  }, []);

  const fetchTrip = useCallback(
    async (overrideDemoActor?: string, speakGreeting = false) => {
      setLoading(true);
      setForbiddenMsg(null);
      setInvitePreview(null);
      try {
        const headers: Record<string, string> = {};
        if (overrideDemoActor) {
          headers["x-member-id"] = overrideDemoActor;
        } else {
          headers["x-member-id"] = demoActorId;
        }
        const res = await fetch(`/api/trips/${tripId}`, {
          headers,
          cache: "no-store",
        });
        const data = (await res.json()) as {
          trip?: PublicTripView;
          needsJoin?: boolean;
          preview?: InvitePreviewView;
          error?: string;
        };

        if (res.status === 403) {
          if (data.needsJoin && data.preview) {
            setTrip(null);
            setInvitePreview(data.preview);
            if (data.preview.isFull) {
              say(
                `这趟 ${data.preview.expectedCount} 人小队已经满员啦！如果有人加错了，请让发起人移除后再重新邀请。`,
                "guard",
                {
                  speak: false,
                  holdMs: null,
                  stageMode: "floating",
                  targetRect: joinCardRef.current?.getBoundingClientRect() ?? null,
                }
              );
            } else {
              stageAt({
                mode: "top_perch",
                el: joinCardRef.current ?? headerRef.current,
                mood: "welcome",
                text: `${data.preview.organizerName} 邀请你一起去${data.preview.city}！填称呼和口令点加入才会占名额哦。`,
                speak: false,
              });
            }
            return;
          }

          const msg =
            data.error || "无权查看：非本小队成员无法读取任何进度或底线。";
          setForbiddenMsg(msg);
          say(
            "站住！这不是你所在的小队，我把树洞门锁死了不给进哦！",
            "guard",
            {
              speak: false,
              holdMs: null,
              stageMode: "floating",
              targetRect: headerRef.current?.getBoundingClientRect() ?? null,
            }
          );
          return;
        }

        if (!res.ok || !data.trip) {
          throw new Error(data.error || "加载失败");
        }
        setTrip(data.trip);
        syncFormFromTrip(data.trip);

        const current = data.trip;
        const progressLine = current.finishedAt ? "旅行结束了。可以记下这趟去过的地方了。"
          : current.activeProposal ? "有个新走法在商量。看看你更想怎么走？"
          : current.status === "in_trip" ? "行程已经定好了。要不要看看下一站？"
          : current.status === "options_ready" ? "路线已经排好了。你想先看哪一版？"
          : `现在有 ${current.submittedCount} 个人填好了，一共 ${current.expectedCount} 位。`;
        if (speakGreeting) {
          say(progressLine, data.trip.foxMood, {
            speak: true,
            targetRect: headerRef.current?.getBoundingClientRect() ?? null,
          });
        } else if (!hasDroppedInRef.current) {
          hasDroppedInRef.current = true;
          stageAt({
            mode: "rope_drop",
            el: headerRef.current,
            mood: "welcome",
            text: progressLine,
            speak: true,
            afterDropMode: "top_perch",
            afterDropEl: headerRef.current,
          });
        } else {
          const initialMood =
            data.trip.foxMood === "idle" ? "welcome" : data.trip.foxMood;
          moveToElement(
            headerRef.current,
            initialMood,
            data.trip.foxMessage,
            false
          );
        }
      } catch (err) {
        setToast(err instanceof Error ? err.message : "加载行程失败");
      } finally {
        setLoading(false);
      }
    },
    [tripId, demoActorId, syncFormFromTrip, moveToElement, say, stageAt]
  );

  useEffect(() => {
    void fetchTrip(demoActorId, false);
  }, [demoActorId, fetchTrip]);

  // Other members may finish the trip while this page stays open.
  const waitingForWrap = trip?.status === "in_trip" && !trip.finishedAt;
  useEffect(() => {
    if (!waitingForWrap) return;
    const ctrl = new AbortController();
    async function check() {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/trips/${tripId}`, {
          headers: { "x-member-id": demoActorId }, cache: "no-store", signal: ctrl.signal,
        });
        if (!res.ok) return;
        const { trip: latest } = await res.json();
        if (!ctrl.signal.aborted && latest?.finishedAt) setTrip(latest);
      } catch { /* The next check retries automatically. */ }
    }
    const timer = window.setInterval(check, 10000);
    window.addEventListener("focus", check);
    return () => { ctrl.abort(); window.clearInterval(timer); window.removeEventListener("focus", check); };
  }, [waitingForWrap, tripId, demoActorId]);

  async function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setJoinError(null);
    if (!joinName.trim()) {
      setJoinError("请先填一个称呼，方便朋友认出你。");
      return;
    }
    setJoining(true);
    try {
      const res = await fetch(`/api/trips/${tripId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: joinName.trim(),
          passcode: joinPasscode.trim() || null,
          inviteToken: inviteTokenFromUrl,
        }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        error?: string;
        code?: string;
      };
      if (!res.ok || !data.trip) {
        setJoinError(data.error || "加入失败");
        if (data.code === "FULL") {
          // 并发抢占落败满员时，立刻刷新为满员预览并触发知伴 403 守门拦人！
          void fetchTrip(undefined, false);
        } else if (data.code === "WRONG_PASSCODE") {
          say("口令没对上。找发起人确认一下，再试一次。", "guard", {
            speak: false,
            holdMs: 3600,
            stageMode: "floating",
            targetRect: joinCardRef.current?.getBoundingClientRect() ?? null,
          });
        }
        return;
      }

      setInvitePreview(null);
      setTrip(data.trip);
      syncFormFromTrip(data.trip);
      hasDroppedInRef.current = true;
      stageAt({
        mode: "top_perch",
        el: headerRef.current,
        mood: "welcome",
        text: data.trip.foxMessage,
        speak: false,
      });
      showNotice(`加入成功！欢迎你，${joinName.trim()}，下面只显示你自己的保密树洞。`);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "加入失败");
    } finally {
      setJoining(false);
    }
  }

  function getInviteLink(): string {
    if (typeof window === "undefined" || !trip) return "";
    const base = `${window.location.origin}/trip/${trip.id}`;
    return trip.inviteToken ? `${base}?invite=${encodeURIComponent(trip.inviteToken)}` : base;
  }

  async function handleCopyInviteLink() {
    const link = getInviteLink();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      showNotice(
        trip?.passcodeForOrganizer
          ? `邀请链接已复制！别忘了把口令「${trip.passcodeForOrganizer}」也告诉朋友。`
          : "邀请链接已复制，发给朋友就能独立打开加入！"
      );
      window.setTimeout(() => setCopiedLink(false), 2600);
    } catch {
      showNotice(`请手动复制链接：${link}`);
    }
  }

  async function handleRemoveMember(memberId: string, memberName: string) {
    setBusyMsg(`正在移出「${memberName}」并释放名额...`);
    try {
      const res = await fetch(`/api/trips/${tripId}/members/${memberId}`, {
        method: "DELETE",
        headers: buildAuthHeaders(false),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "移除成员失败");
      }
      setTrip(data.trip);
      showNotice(`已移出「${memberName}」，名额已释放，原邀请链接可重新拉朋友。`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "移除失败");
    } finally {
      setBusyMsg(null);
    }
  }

  function handleSwitchDemoActor(nextId: string) {
    setDemoActorId(nextId);
    if (nextId !== "OUTSIDER") {
      say(`切换到小${nextId}视角啦，这里只显示你自己的秘密。`, "idle", {
        speak: false,
      });
    }
  }

  function handleSwitchTab(nextTab: ActiveTab) {
    setActiveTab(nextTab);
    setButtonHovered(false);
    window.setTimeout(() => {
      if (nextTab === "private") {
        stageAt({
          mode: "top_perch",
          el: headerRef.current,
          mood: "idle",
          text: "这页的回答只有你能看。",
          speak: false,
        });
      } else if (nextTab === "plans") {
        stageAt({
          mode: "top_perch",
          el: firstPlanCardRef.current ?? plansTabRef.current ?? headerRef.current,
          mood: "present",
          text: "先看看在哪儿碰头。",
          speak: false,
        });
      } else {
        stageAt({
          mode: "top_perch",
          el: intripMainCardRef.current ?? intripTabRef.current ?? headerRef.current,
          mood: "care",
          text: "想换个走法？一起商量一下。",
          speak: false,
        });
      }
    }, 80);
  }

  function handleFocusPrivateArea() {
    if (foxMoodRef.current === "privacy") {
      return;
    }
    const mode = stageModeRef.current;
    if (mode === "top_perch" || mode === "rope_drop") {
      say(
        "只有你能看到自己的回答。",
        "privacy",
        {
          speak: false,
          holdMs: null,
          stageMode: "top_perch",
          anchorEl: anchorElRef.current ?? headerRef.current,
        }
      );
      return;
    }
    if (mode === "side_peek") {
      say(
        "只有你能看到自己的回答。",
        "privacy",
        {
          speak: false,
          holdMs: null,
          stageMode: "side_peek",
          anchorEl: anchorElRef.current ?? privateFormCardRef.current,
        }
      );
      return;
    }
    moveToElement(
      privateBoxRef.current,
      "privacy",
      "只有你能看到自己的回答。",
      false,
      null
    );
  }

  function handleLeavePrivateArea(e: React.FocusEvent<HTMLDivElement>) {
    // 仍在保密树洞内切换不同输入框时，保持原地捂眼不闪烁
    if (
      e.relatedTarget &&
      e.currentTarget.contains(e.relatedTarget as Node)
    ) {
      return;
    }
    if (foxMoodRef.current !== "privacy") {
      return;
    }
    const mode = stageModeRef.current;
    if (mode === "top_perch") {
      say("还没想好的可以先跳过。", "idle", {
        speak: false,
        stageMode: "top_perch",
        anchorEl: anchorElRef.current ?? headerRef.current,
      });
    } else if (mode === "side_peek") {
      say("还没想好的可以先跳过。", "idle", {
        speak: false,
        stageMode: "side_peek",
        anchorEl: anchorElRef.current ?? privateFormCardRef.current,
      });
    } else {
      say("还没想好的可以先跳过。", "idle", {
        speak: false,
        stageMode: "floating",
      });
    }
  }

  function handleInteractPreference() {
    if (
      stageModeRef.current === "side_peek" &&
      foxMoodRef.current !== "privacy"
    ) {
      return;
    }
    stageAt({
      mode: "side_peek",
      el: privateFormCardRef.current,
      mood: "idle",
      text: "不确定的题可以直接选「暂不表达，先跳过」，不会默认算成都可以。",
      speak: false,
    });
  }

  function handleHoverGenerateBtn(hovering: boolean) {
    setButtonHovered(hovering);
    if (hovering && stageModeRef.current !== "button_sit" && !busyMsg) {
      stageAt({
        mode: "button_sit",
        el: generateBtnRef.current,
        mood: "welcome",
        text: "准备好了就看看行程吧。",
        speak: false,
      });
    }
  }

  async function handleUpdateLodging(patch: Partial<TripLodging>) {
    if (!trip) return;
    const optimistic: TripLodging = {
      status: trip.lodging?.status ?? "unset",
      hotelId: trip.lodging?.hotelId ?? null,
      hotelName: trip.lodging?.hotelName ?? "",
      zoneId: trip.lodging?.zoneId ?? "hz-zone-hubin",
      nights:
        trip.lodging?.nights ?? Math.max(1, trip.days > 1 ? trip.days - 1 : 1),
      preferredTransitBySpot: trip.lodging?.preferredTransitBySpot ?? {},
      ...patch,
    };
    setTrip((prev) => (prev ? { ...prev, lodging: optimistic } : prev));
    try {
      const res = await fetch(`/api/trips/${tripId}/lodging`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { trip?: PublicTripView };
      if (res.ok && data.trip) {
        setTrip(data.trip);
      }
    } catch {
      showNotice("住宿设置保存失败，请重试");
    }
  }

  async function handleSavePrivate(e: React.FormEvent) {
    e.preventDefault();
    setBusyVariant("bus");
    setBusySteps(["加密个人底线", "同步队内完成进度", "继续保护隐私"]);
    setBusyMsg("正在保存…");
    try {
      const parsedBudget = budgetMax.trim() ? Number(budgetMax.trim()) : null;
      const parsedLodgingNight = lodgingBudgetPerNight.trim()
        ? Number(lodgingBudgetPerNight.trim())
        : null;
      const parsedWalk = maxWalk.trim() ? Number(maxWalk.trim()) : null;
      const hardLimits = hardDietary
        .split(/[,，、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const softLimits = softDietary
        .split(/[,，、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch(`/api/trips/${tripId}/private`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          budgetMax:
            parsedBudget && Number.isFinite(parsedBudget) && parsedBudget > 0
              ? Math.round(parsedBudget)
              : null,
          budgetIncludesLodging:
            parsedBudget && parsedBudget > 0
              ? budgetScopeTouched
                ? budgetIncludesLodging
                : false
              : null,
          budgetIncludesTransport:
            parsedBudget && parsedBudget > 0
              ? budgetScopeTouched
                ? budgetIncludesTransport
                : false
              : null,
          lodgingBudgetPerNight:
            parsedLodgingNight &&
            Number.isFinite(parsedLodgingNight) &&
            parsedLodgingNight > 0
              ? Math.round(parsedLodgingNight)
              : null,
          maxContinuousWalkMinutes:
            parsedWalk && Number.isFinite(parsedWalk) && parsedWalk > 0
              ? Math.round(parsedWalk)
              : null,
          avoidTags: avoidClimb ? ["爬山"] : [],
          hardDietaryLimits: hardLimits,
          softDietaryAvoids: softLimits,
          morning,
          meetup,
          detour,
          sights: sights.split(/[、，,\n]/).map(s => s.trim()).filter(Boolean),
          foods: foods.split(/[、，,\n]/).map(s => s.trim()).filter(Boolean),
          wish: wish.trim(),
        }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "保存失败");
      }
      setTrip(data.trip);
      setDraftPrompt(null);
      stageAt({
        mode: "button_sit",
        el: generateBtnRef.current,
        mood: "present",
        text: data.trip.foxMessage,
        speak: false,
      });
      showNotice("已锁进你的私密树洞，其他人只能看到「已填写」，看不到具体数字和忌口。");
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "保存失败");
    } finally {
      setBusyMsg(null);
    }
  }

  async function handleGeneratePlans(allowDraft = false) {
    setDraftPrompt(null);
    setBusyVariant("bus");
    setBusySteps([
      "汇总匿名底线与心愿",
      "知乎实测避坑与插入歇脚点",
      "端出真实可走方案",
    ]);
    setBusyMsg("正在核对路线和歇脚点…");
    setButtonHovered(false);
    moveToElement(
      planGenBtnRef.current ?? headerRef.current,
      "thinking",
      "先别急，我按大家的步行、忌口和作息把路线拆细核对一遍...",
      false,
      null
    );
    try {
      const res = await fetch(`/api/trips/${tripId}/plans/generate`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ allowDraft }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        needsDraftConfirm?: boolean;
        submittedCount?: number;
        expectedCount?: number;
        error?: string;
      };
      if (res.status === 409 && data.needsDraftConfirm) {
        setDraftPrompt({
          submittedCount: data.submittedCount ?? 0,
          expectedCount: data.expectedCount ?? 3,
          message:
            data.error ||
            "还有朋友没填完，默认建议等大家齐了再出正式版，也可以先出一版草案。",
        });
        say(
          `目前有 ${data.submittedCount}/${data.expectedCount} 人填完，要等大家齐了再出，还是先看一版草案呀？`,
          "thinking",
          { speak: false }
        );
        return;
      }
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "生成方案失败");
      }
      setTrip(data.trip);
      setActiveTab("plans");
      window.setTimeout(() => {
        stageAt({
          mode: "top_perch",
          el: firstPlanCardRef.current ?? plansTabRef.current ?? headerRef.current,
          mood: "present",
          text: "路线排好了。你们先看看，哪一段最想留？",
          speak: true,
        });
      }, 120);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "生成方案失败");
    } finally {
      setBusyMsg(null);
    }
  }

  async function handleSwapMeal(optionId: string, stopId?: string) {
    setBusyVariant("train");
    setBusySteps(["检查队内硬禁忌", "匹配稳妥可分餐馆子", "刷新方案校验"]);
    setBusyMsg("正在替换成更稳妥的餐厅...");
    try {
      const res = await fetch(`/api/trips/${tripId}/plans/swap-meal`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ optionId, stopId }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        swappedStopName?: string;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "换餐厅失败");
      }
      setTrip(data.trip);
      setConfirmBlockedChecks(null);
      say(data.trip.foxMessage, "present", { speak: false });
      showNotice(`已更换为：${data.swappedStopName}`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "更换餐厅失败");
    } finally {
      setBusyMsg(null);
    }
  }

  async function handleVote(optionId: string) {
    try {
      const res = await fetch(`/api/trips/${tripId}/vote`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ optionId }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "投票失败");
      }
      setTrip(data.trip);
      const myName =
        data.trip.members.find((m) => m.id === data.trip!.actorMemberId)?.name ||
        "你";
      say(`收到${myName}的一票！投票只用来选大家更喜欢的路线哦。`, "present", {
        speak: false,
      });
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "投票失败");
    }
  }

  async function handleAskQuestion(qText?: string) {
    const question = (qText ?? qaInput).trim();
    if (!question) return;
    setBusyVariant("train");
    setBusySteps(["听清你的疑问", "知乎直答过滤隐私思考", "给出高情商答复"]);
    setBusyMsg("让我看看这段行程…");
    say("我看看这段怎么安排的。", "thinking", { speak: false });
    try {
      const res = await fetch(`/api/trips/${tripId}/qa`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ question }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "追问失败");
      }
      setTrip(data.trip);
      say(data.trip.foxMessage, data.trip.foxMood, { speak: false });
      if (!qText) setQaInput("");
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "追问失败");
    } finally {
      setBusyMsg(null);
    }
  }

  async function handleConfirmPlan(
    optionId: string,
    opts?: { acknowledgedChecks?: boolean; deferUnverifiedMeals?: boolean }
  ) {
    setBusyMsg("正在拍板确认共同方案...");
    try {
      const res = await fetch(`/api/trips/${tripId}/confirm`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          optionId,
          acknowledgedChecks: opts?.acknowledgedChecks ?? false,
          deferUnverifiedMeals: opts?.deferUnverifiedMeals ?? false,
        }),
      });
      const data = (await res.json()) as {
        blocked?: boolean;
        blockingChecks?: string[];
        message?: string;
        trip?: PublicTripView;
        error?: string;
      };
      if (res.status === 409 && data.blocked) {
        setConfirmBlockedChecks({
          optionId,
          checks: data.blockingChecks || [],
          message: data.message || "存在待核对用餐安排",
        });
        say(
          "先别急着把这顿饭敲死！可以一键换一家更稳妥的餐厅，或者先确认其他游玩行程、把这顿饭标为待定。",
          "thinking",
          { speak: false }
        );
        return;
      }
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "确认失败");
      }
      setConfirmBlockedChecks(null);
      setTrip(data.trip);
      setActiveTab("intrip");
      say("行，就这么走。到时候想换一站，再一起商量。", "present", { speak: true });
      showNotice("已拍板方案，进入旅途随行阶段。");
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "确认失败");
    } finally {
      setBusyMsg(null);
    }
  }

  async function handleSwitchDemoDay(day: number) {
    try {
      const res = await fetch(`/api/trips/${tripId}/demo-day`, {
        method: "PATCH",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ currentTripDay: day }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "切换失败");
      }
      setTrip(data.trip);
      showNotice(`已切换到旅途第 ${day} 天（前序已完成日程自动锁定）。`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "切换失败");
    }
  }

  async function handleCreateProposal(scenario: string, targetDays: number[]) {
    if (!trip) return;
    setBusyVariant(scenario.includes("雨") ? "boat" : "bus");
    setBusySteps([
      "锁定已走完的日程",
      "生成全员改轻松与分段兼顾两套备选",
      "发给全队公开商量",
    ]);
    setBusyMsg(
      scenario.includes("雨")
        ? "正在生成室内避雨与分段兼顾两套备选，同步给全队商量..."
        : "正在整理两套兼顾每个人的调整备选，发给全队公开商量..."
    );
    try {
      const res = await fetch(`/api/trips/${tripId}/proposals`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          baseRevision: trip.revision,
          scenario,
          note: proposalNote.trim(),
          targetDays,
          isGentleRelay: proposalGentleRelay,
        }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        conflict?: boolean;
        error?: string;
      };
      if (res.status === 409 && data.conflict) {
        showNotice(data.error || "版本有更新，已刷新最新版方案");
        await fetchTrip(undefined, false);
        return;
      }
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "发起商量提议失败");
      }
      setTrip(data.trip);
      setProposalNote("");
      say(
        "接下来想一起歇会儿，还是各自逛一段再碰头？",
        "care",
        { speak: true }
      );
      showNotice("已发起全队商量，所有成员都可查看两套备选并表态。");
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "发起提议失败");
    } finally {
      setBusyMsg(null);
    }
  }

  async function handleRespondProposal(choice: ProposalVoteChoice) {
    try {
      const res = await fetch(`/api/trips/${tripId}/proposals/respond`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ choice }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "提交表态失败");
      }
      setTrip(data.trip);
      const label =
        choice === "all_relaxed"
          ? "支持「全员改轻松」"
          : choice === "split_rest_and_walk"
            ? "支持「分段兼顾」"
            : "倾向「维持原计划」";
      showNotice(`已记录你的表态：${label}。`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "表态失败");
    }
  }

  async function handleApplyProposal(
    choiceId: "all_relaxed" | "split_rest_and_walk"
  ) {
    setBusyVariant("bus");
    setBusySteps(["保留已走完日程", "写入大家确认的调整版本", "同步全队行程"]);
    setBusyMsg("正在按大家商量的结果更新后续行程...");
    try {
      const res = await fetch(`/api/trips/${tripId}/proposals/apply`, {
        method: "POST",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ choiceId }),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "应用调整方案失败");
      }
      setTrip(data.trip);
      say(data.trip.foxMessage, "care", { speak: false });
      showNotice(data.message || "已按商量结果更新剩余日程。");
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "更新行程失败");
    } finally {
      setBusyMsg(null);
    }
  }

  async function handleDismissProposal() {
    setBusyMsg("正在取消提议并维持原计划...");
    try {
      const res = await fetch(`/api/trips/${tripId}/proposals`, {
        method: "DELETE",
        headers: buildAuthHeaders(false),
      });
      const data = (await res.json()) as {
        trip?: PublicTripView;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.trip) {
        throw new Error(data.error || "取消提议失败");
      }
      setTrip(data.trip);
      say(data.trip.foxMessage, "idle", { speak: false });
      showNotice(data.message || "已取消本次提议，继续按原计划出行。");
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "取消提议失败");
    } finally {
      setBusyMsg(null);
    }
  }

  const activePlan =
    trip?.plans.find((p) => p.id === trip.activePlanId) ?? trip?.plans[0];
  if (trip?.finishedAt) return <main className="mx-auto max-w-xl px-4 py-24"><TripWrapUp key={trip.id + trip.actorMemberId} trip={trip} onUpdate={setTrip} /></main>;
  const me = trip?.members.find((m) => m.id === trip.actorMemberId) ?? null;

  return (
    <main className="min-h-screen px-4 pt-24 pb-36 sm:pt-28">
      <div className="mx-auto max-w-xl space-y-4">
        {/* === 场景 A：朋友打开真实多人小队邀请链接时的「预览 -> 填称呼口令加入 / 满员拦截」门户 === */}
        {invitePreview && !trip && (
          <section
            ref={joinCardRef}
            className="rounded-3xl border border-[#2E7D6F]/30 bg-white p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5C6662] hover:text-[#242B28]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回首页
              </Link>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  invitePreview.isFull
                    ? "bg-[#FCECE6] text-[#B5472E]"
                    : "bg-[#E8F3F0] text-[#2E7D6F]"
                }`}
              >
                {invitePreview.isFull
                  ? `已满员（${invitePreview.joinedCount}/${invitePreview.expectedCount}）`
                  : `还可加入 ${invitePreview.remainingSlots} 人`}
              </span>
            </div>

            <div className="rounded-2xl bg-[#FAF8F4] border border-[#EFEAE0] p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#2E7D6F]">
                来自 {invitePreview.organizerName} 的结伴出游邀请
              </p>
              <h1 className="text-lg font-bold text-[#242B28]">
                {invitePreview.city} · {invitePreview.days} 天结伴行
              </h1>
              <p className="text-xs text-[#5C6662]">
                出发日期：{invitePreview.startDate} · 计划共{" "}
                {invitePreview.expectedCount} 人（已加入{" "}
                {invitePreview.joinedCount} 人）
              </p>
            </div>

            {/* 进队前说清楚：自己的回答谁能看到、怎样才算占名额 */}
            <div className="rounded-2xl border border-[#2E7D6F]/25 bg-[#F4FAF8] p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#1F6458]">
                <ShieldCheck className="h-4 w-4 text-[#2E7D6F]" />
                加入前说明：你的回答谁能看到？
              </div>
              <p className="text-[11px] leading-relaxed text-[#3A4A45]">
                • 你填写的预算上限、连续步行时长、饮食忌口仅
                <span className="font-semibold text-[#1F6458]">
                  你自己和知伴
                </span>
                可见；发起人 {invitePreview.organizerName} 和其他同行朋友只能看到「已填写」，看不到具体数字和原因。
              </p>
              <p className="text-[11px] leading-relaxed text-[#3A4A45]">
                • 仅打开本链接或输错口令都不占名额；点击「确认加入」后才会占 1 个名额，之后再次打开会自动回到你自己的页面。
              </p>
            </div>

            {invitePreview.isFull ? (
              <div className="rounded-2xl border border-[#E07A5F]/45 bg-[#FCECE6]/70 p-5 text-center space-y-2.5">
                <ShieldAlert className="h-7 w-7 text-[#B5472E] mx-auto" />
                <h2 className="text-sm font-bold text-[#B5472E]">
                  这趟 {invitePreview.expectedCount} 人小队已经满员啦
                </h2>
                <p className="text-xs leading-relaxed text-[#5C6662]">
                  目前 {invitePreview.joinedCount}/{invitePreview.expectedCount}{" "}
                  个名额都已占满，无法再加入。如果是有人加错了队伍，请联系发起人{" "}
                  <span className="font-semibold text-[#242B28]">
                    {invitePreview.organizerName}
                  </span>{" "}
                  移除误加成员后再刷新本链接。
                </p>
                <button
                  type="button"
                  onClick={() => void fetchTrip(undefined, false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E7D6F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#25665A] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  刷新名额状态
                </button>
              </div>
            ) : (
              <form onSubmit={handleJoinSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#5C6662] mb-1">
                    你在小队里的称呼
                  </label>
                  <input
                    type="text"
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    placeholder="例如：小B / 阿晴"
                    maxLength={20}
                    className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#242B28] focus:border-[#2E7D6F] focus:bg-white focus:outline-none"
                  />
                </div>

                {invitePreview.requiresPasscode && (
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#5C6662] mb-1">
                      <KeyRound className="h-3.5 w-3.5 text-[#2E7D6F]" />
                      小队口令（向发起人 {invitePreview.organizerName} 获取）
                    </label>
                    <input
                      type="text"
                      value={joinPasscode}
                      onChange={(e) => setJoinPasscode(e.target.value)}
                      placeholder="输错口令不会占用名额"
                      className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#242B28] focus:border-[#2E7D6F] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                {joinError && (
                  <p className="rounded-xl bg-[#FCECE6] px-3 py-2 text-xs text-[#B5472E]">
                    {joinError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={joining}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2E7D6F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#25665A] disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  {joining ? "正在验证并占座..." : "确认加入小队（占 1 个名额）"}
                </button>
              </form>
            )}
          </section>
        )}

        {/* === 场景 B：正式小队 / 单人试玩顶部导航栏 === */}
        {(!invitePreview || trip) && (
          <header
            ref={headerRef}
            className="rounded-2xl border border-[#E5DFD3] bg-white p-3.5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5C6662] hover:text-[#242B28]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回首页
              </Link>
              {trip && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#242B28]">
                    {trip.city} · {trip.days} 天 · {trip.expectedCount} 人
                    <span className="ml-1.5 rounded bg-[#EFEAE0] px-1.5 py-0.5 text-[10px] text-[#5C6662]">
                      v{trip.revision}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => { if (voiceEnabled) foxVoice.preparePlayback(); void fetchTrip(undefined, true); }}
                    title="同步其他朋友最新进度"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] bg-[#FAF8F4] px-2 py-1 text-[11px] text-[#5C6662] hover:bg-[#EFEAE0] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    同步
                  </button>
                  <button type="button" aria-pressed={voiceEnabled} onClick={toggleVoice}
                    className="rounded-full border px-3 py-1 text-xs text-[#286a59]">
                    {voiceEnabled ? "语音已开" : "开启语音"}
                  </button>
                </div>
              )}
            </div>

            {/* 正式多人小队：只显示当前本人身份，严禁切视角偷看他人！ */}
            {trip && trip.mode === "multiplayer" && me && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EEF7F4] px-3 py-2 text-xs">
                <span className="font-semibold text-[#1F6458]">
                  当前身份：{me.name}
                  {me.role === "organizer" ? "（发起人）" : "（队员）"}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#2E7D6F]">
                  <Lock className="h-3 w-3" />
                  独立会话隔离 · 仅可填写和修改自己的答案
                </span>
              </div>
            )}

            {/* 单人快速试玩模式：保留清晰的角色视角切换器 */}
            {(!trip || trip.mode === "demo") && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#5C6662] mr-1">
                  单人试玩视角：
                </span>
                {(
                  trip?.members ?? [
                    { id: "A", name: "小A", role: "organizer" },
                    { id: "B", name: "小B", role: "member" },
                    { id: "C", name: "小C", role: "member" },
                  ]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSwitchDemoActor(m.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                      demoActorId === m.id
                        ? "bg-[#2E7D6F] text-white"
                        : "bg-[#FAF8F4] text-[#5C6662] border border-[#E5DFD3] hover:bg-[#EFEAE0]"
                    }`}
                  >
                    {m.name}
                    {m.role === "organizer" ? "（发起人）" : ""}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleSwitchDemoActor("OUTSIDER")}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    demoActorId === "OUTSIDER"
                      ? "bg-[#B5472E] text-white"
                      : "bg-[#FCECE6] text-[#B5472E] hover:bg-[#F8DBD0]"
                  }`}
                >
                  越权测试（陌生人）
                </button>
              </div>
            )}
          </header>
        )}

        {/* 提示横幅 */}
        {toast && (
          <div className="rounded-2xl border border-[#2E7D6F]/30 bg-[#EEF7F4] px-4 py-2.5 text-xs font-medium text-[#245A50]">
            {toast}
          </div>
        )}

        {/* 置顶旅行载入动效窗（复古手绘水彩巴士旋转双轮 / 绿皮火车 / 水彩雨天画舫） */}
        {busyMsg && (
          <div className="sticky top-3 z-30">
            <TravelLoadingBanner
              variant={busyVariant}
              message={busyMsg}
              steps={busySteps}
            />
          </div>
        )}

        {/* 403 越权拦截视图（单人试玩点陌生人，或正式小队成员被移除后触发） */}
        {forbiddenMsg && !invitePreview && (
          <section className="rounded-3xl border border-[#E07A5F]/40 bg-[#FCECE6]/70 p-6 text-center space-y-3">
            <ShieldAlert className="h-8 w-8 text-[#B5472E] mx-auto" />
            <h2 className="text-base font-bold text-[#B5472E]">
              已拦截越权访问（HTTP 403）
            </h2>
            <p className="text-xs text-[#5C6662]">{forbiddenMsg}</p>
            <button
              type="button"
              onClick={() => handleSwitchDemoActor("A")}
              className="rounded-xl bg-[#2E7D6F] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              切回「小A（发起人）」继续体验
            </button>
          </section>
        )}

        {loading && !trip && !forbiddenMsg && !invitePreview && (
          <TravelLoadingBanner
            variant="bus"
            message="正在加载小队房间与保密树洞..."
            steps={["校验小队身份", "读取成员进度", "唤醒知伴"]}
          />
        )}

        {trip && !forbiddenMsg && (
          <>
            {/* === 正式多人小队专属：未满员时聚焦主操作「邀请朋友」，满员后自动退为轻量条 === */}
            {trip.mode === "multiplayer" && (
              <section
                className={`rounded-2xl p-4 shadow-sm space-y-3 ${
                  trip.remainingSlots > 0
                    ? "border-2 border-[#2E7D6F] bg-[#F4FAF8]"
                    : "border border-[#E5DFD3] bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {trip.remainingSlots > 0 && (
                      <span className="inline-block mb-1 rounded-full bg-[#2E7D6F] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                        当前第一步 · 还可邀请 {trip.remainingSlots} 位朋友
                      </span>
                    )}
                    <h2 className="text-xs font-bold text-[#242B28]">
                      邀请同行朋友（已加入 {trip.joinedCount}/{trip.expectedCount}{" "}
                      人 · 已填完 {trip.submittedCount}/{trip.expectedCount} 人）
                    </h2>
                    <p className="text-[11px] text-[#5C6662]">
                      {trip.remainingSlots > 0
                        ? `把下面邀请链接发给另外 ${trip.remainingSlots} 位朋友，他们点开后填称呼即可独立加入，不用共填一份表单。`
                        : "小队成员已到齐。如果加错了人，发起人可在下方移除后用同一链接重邀。"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                      trip.remainingSlots > 0
                        ? "bg-[#2E7D6F] text-white hover:bg-[#25665A] shadow-sm"
                        : "border border-[#2E7D6F]/40 bg-white text-[#2E7D6F] hover:bg-[#EEF7F4]"
                    }`}
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        已复制邀请链接
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        {trip.remainingSlots > 0
                          ? "邀请朋友（复制链接）"
                          : "复制邀请链接"}
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white border border-[#E5DFD3] px-3 py-2 text-[11px] text-[#5C6662]">
                  <span className="truncate flex-1 font-mono text-[#242B28]">
                    {getInviteLink()}
                  </span>
                  {trip.passcodeForOrganizer && (
                    <span className="shrink-0 rounded-lg bg-[#FEF3C7] px-2 py-0.5 font-semibold text-[#92400E]">
                      小队口令：{trip.passcodeForOrganizer}
                    </span>
                  )}
                </div>
              </section>
            )}

            {/* 跨 Tab 强提醒：只要队内发起了行程调整商量，所有成员在任何页面都能立刻看到！ */}
            {trip.activeProposal && activeTab !== "intrip" && (
              <div className="rounded-2xl border-2 border-[#E07A5F] bg-[#FFF8F5] px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
                <div className="text-xs text-[#7A3B2B] space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-[#E07A5F]" />
                    队内有待商量的行程调整提议（
                    {trip.activeProposal.isGentleRelay
                      ? "由知伴温和转达"
                      : `${trip.activeProposal.proposerName} 提出`}
                    ：{trip.activeProposal.scenario}）
                  </div>
                  <p className="text-[11px] text-[#5C6662]">
                    已准备「全员改轻松」和「分段兼顾、准点汇合」两个备选，大家都可以查看并表态。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSwitchTab("intrip")}
                  className="shrink-0 rounded-xl bg-[#E07A5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C96449] cursor-pointer"
                >
                  去查看并表态
                </button>
              </div>
            )}

            {trip.status === "in_trip" && <TripWrapUp key={trip.id + trip.actorMemberId} trip={trip} onUpdate={setTrip} />}
            {/* 三阶段主 Tab */}
            <nav className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#EFEAE0] p-1">
              {[
                {
                  id: "private" as const,
                  label: `1. 私密表达 (${trip.submittedCount}/${trip.expectedCount})`,
                },
                {
                  id: "plans" as const,
                  label: `2. 共同方案${trip.planIsDraft ? " (草案)" : ` (${trip.plans.length})`}`,
                },
                {
                  id: "intrip" as const,
                  label: trip.activeProposal
                    ? "3. 旅途随行 (待商量)"
                    : "3. 旅途随行",
                },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSwitchTab(t.id)}
                  className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                    activeTab === t.id
                      ? "bg-white text-[#242B28] shadow-xs"
                      : "text-[#5C6662] hover:text-[#242B28]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>

            {/* ==================== TAB 1：私密表达 ==================== */}
            {activeTab === "private" && (
              <div className="space-y-4">
                {/* 成员进度条（严格只看加入/填写状态与公开人格卡，彻底不显任何隐私内容！） */}
                <section className="rounded-2xl border border-[#E5DFD3] bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold text-[#242B28]">
                      小队成员与填报进度（仅显示谁已加入/填完，看不到别人写的底线）
                    </h2>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {trip.members.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl border p-2.5 text-xs ${
                          m.submitted
                            ? "border-[#2E7D6F]/30 bg-[#EEF7F4]"
                            : "border-[#E5DFD3] bg-[#FAF8F4]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-[#242B28] truncate">
                            {m.name}
                            {m.id === trip.actorMemberId ? "（我）" : ""}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {m.submitted ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#2E7D6F]">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                已填写
                              </span>
                            ) : (
                              <span className="text-[10px] text-[#8A8277]">
                                填写中
                              </span>
                            )}
                            {trip.mode === "multiplayer" &&
                              trip.actorRole === "organizer" &&
                              m.role !== "organizer" && (
                                <button
                                  type="button"
                                  title={`移出 ${m.name}`}
                                  onClick={() => handleRemoveMember(m.id, m.name)}
                                  className="ml-1 rounded-md p-0.5 text-[#B5472E] hover:bg-[#FCECE6] cursor-pointer"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                </button>
                              )}
                          </div>
                        </div>
                        <div className="mt-1 text-[11px] text-[#5C6662]">
                          {m.personaCard
                            ? m.personaCard.title
                            : m.role === "organizer"
                              ? "发起人 · 待填写"
                              : "已加入 · 待填写"}
                        </div>
                      </div>
                    ))}

                    {Array.from({ length: trip.remainingSlots }).map((_, idx) => (
                      <div
                        key={`empty-${idx}`}
                        className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4]/70 p-2.5 text-xs text-[#8A8277] flex flex-col justify-center"
                      >
                        <span className="font-semibold">
                          待邀请空位 #{trip.members.length + idx + 1}
                        </span>
                        <span className="mt-0.5 text-[10px]">
                          发链接给朋友点加入后占位
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 本人私密树洞 + 精准问卷 */}
                <form
                  ref={privateFormCardRef}
                  onSubmit={handleSavePrivate}
                  className="rounded-3xl border border-[#E5DFD3] bg-white p-5 shadow-sm space-y-5"
                >
                  {/* 问卷第 0 项：酒店是否已经订好（全队同步，出方案后直接算附近交通费或推荐酒店） */}
                  <div className="rounded-2xl border border-[#E5DAC6] bg-[#FBF7EE] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6E4610]">
                        <BedDouble className="h-3.5 w-3.5 text-[#8F5D19]" />
                        住宿情况：{trip.city}的酒店订好了吗？（全队共享）
                      </span>
                      <span className="text-[11px] text-[#7A6E5C]">
                        出方案后自动算交通费 / 推荐预订
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateLodging({
                            status: "booked",
                            hotelId: isHangzhouCity(trip.city)
                              ? (trip.lodging?.hotelId ?? "hz-ht-hubin")
                              : "custom",
                          })
                        }
                        className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition ${
                          trip.lodging?.status === "booked"
                            ? "border-[#8F5D19] bg-white font-semibold text-[#5C3A0D] ring-1 ring-[#8F5D19]/25"
                            : "border-[#E2D8C6] bg-white/70 text-[#5C6662] hover:bg-white"
                        }`}
                      >
                        已订好酒店
                        <span className="mt-0.5 block text-[10px] font-normal text-[#6F756F]">
                          按酒店位置标附近景点与地铁/打车费
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateLodging({ status: "unbooked" })
                        }
                        className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition ${
                          trip.lodging?.status === "unbooked"
                            ? "border-[#2E7D6F] bg-[#EEF7F4] font-semibold text-[#1E544A] ring-1 ring-[#2E7D6F]/25"
                            : "border-[#E2D8C6] bg-white/70 text-[#5C6662] hover:bg-white"
                        }`}
                      >
                        还没订酒店，出方案后推荐
                        <span className="mt-0.5 block text-[10px] font-normal text-[#6F756F]">
                          可在下方私密区填每晚可接受房价
                        </span>
                      </button>
                    </div>

                    {trip.lodging?.status === "booked" &&
                      (isHangzhouCity(trip.city) ? (
                        <div className="space-y-2">
                          <select
                            aria-label="选择已预订的杭州酒店"
                            value={trip.lodging.hotelId ?? "hz-ht-hubin"}
                            onChange={(e) =>
                              void handleUpdateLodging({
                                hotelId: e.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-[#DDD4C2] bg-white px-3 py-2 text-xs text-[#242B28] focus:border-[#8F5D19] focus:outline-none"
                          >
                            {HANGZHOU_HOTELS.map((h) => (
                              <option key={h.id} value={h.id}>
                                {h.name}（{h.zone} · 参考 ¥{h.priceMin}–¥{h.priceMax}/晚）
                              </option>
                            ))}
                            <option value="custom">
                              其他酒店（自己填写名称和片区）
                            </option>
                          </select>
                          {trip.lodging.hotelId === "custom" && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                maxLength={48}
                                value={surveyCustomHotel}
                                onChange={(e) =>
                                  setSurveyCustomHotel(e.target.value)
                                }
                                onBlur={() =>
                                  void handleUpdateLodging({
                                    hotelName: surveyCustomHotel.trim(),
                                  })
                                }
                                placeholder="输入酒店名称，如：如家西湖店"
                                className="rounded-xl border border-[#DDD4C2] bg-white px-3 py-2 text-xs focus:border-[#8F5D19] focus:outline-none"
                              />
                              <select
                                aria-label="选择杭州酒店所在片区"
                                value={
                                  trip.lodging.zoneId ?? "hz-zone-hubin"
                                }
                                onChange={(e) =>
                                  void handleUpdateLodging({
                                    zoneId: e.target.value,
                                    hotelName: surveyCustomHotel.trim(),
                                  })
                                }
                                className="rounded-xl border border-[#DDD4C2] bg-white px-3 py-2 text-xs focus:border-[#8F5D19] focus:outline-none"
                              >
                                {HANGZHOU_STAY_ZONES.map((z) => (
                                  <option key={z.id} value={z.id}>
                                    片区：{z.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      ) : (
                        <input
                          type="text"
                          maxLength={48}
                          value={surveyCustomHotel}
                          onChange={(e) => setSurveyCustomHotel(e.target.value)}
                          onBlur={() =>
                            void handleUpdateLodging({
                              hotelId: "custom",
                              hotelName: surveyCustomHotel.trim(),
                            })
                          }
                          placeholder={`填写${trip.city}已预订的酒店名或所在片区`}
                          className="w-full rounded-xl border border-[#DDD4C2] bg-white px-3 py-2 text-xs focus:border-[#8F5D19] focus:outline-none"
                        />
                      ))}
                  </div>

                  <fieldset className="space-y-3 rounded-2xl border border-[#bdd1be] bg-[#f4f8ef] p-4">
                    <legend className="px-2 text-base font-bold">我的{trip.city}心愿单</legend>
                    <p className="text-xs text-[#536658]">只写地点或菜名，会匿名汇总进方案。多项用顿号隔开，也可以留空。</p>
                    <label className="block text-sm">想去的景点<input value={sights} onChange={e => setSights(e.target.value)} placeholder="例如：断桥、柳浪闻莺" className="mt-1 block w-full rounded-xl border bg-white p-2"/></label>
                    <label className="block text-sm">想吃的美食或餐厅<input value={foods} onChange={e => setFoods(e.target.value)} placeholder="例如：片儿川、想去的店名" className="mt-1 block w-full rounded-xl border bg-white p-2"/></label>
                    <label className="block text-sm">其他玩法（选填）<input value={wish} maxLength={160} onChange={e => setWish(e.target.value)} placeholder="例如：想在清晨拍照" className="mt-1 block w-full rounded-xl border bg-white p-2"/></label>
                  </fieldset>
                  {/* 保密树洞区：聚焦触发知伴捂眼保密态 */}
                  <div
                    ref={privateBoxRef}
                    onFocusCapture={handleFocusPrivateArea}
                    onBlurCapture={handleLeavePrivateArea}
                    className="rounded-2xl border border-[#EFEAE0] bg-[#FAF8F4] p-4 space-y-3.5"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#2E7D6F]">
                      <Lock className="h-3.5 w-3.5" />
                      {me?.name || "我"}的保密树洞（以下数字与忌口仅你自己可见，触犯硬红线一票否决）
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs text-[#5C6662] mb-1">
                          每人整趟预算上限（元，选填）
                        </label>
                        <input
                          type="number"
                          min={50}
                          value={budgetMax}
                          onChange={(e) => setBudgetMax(e.target.value)}
                          placeholder="例如 800"
                          className="w-full rounded-xl border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#2E7D6F] focus:outline-none"
                        />
                        {budgetMax.trim() !== "" && (
                          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#5C6662]">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={budgetIncludesLodging}
                                onChange={(e) => {
                                  setBudgetIncludesLodging(e.target.checked);
                                  setBudgetScopeTouched(true);
                                }}
                                className="accent-[#2E7D6F]"
                              />
                              含住宿
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={budgetIncludesTransport}
                                onChange={(e) => {
                                  setBudgetIncludesTransport(e.target.checked);
                                  setBudgetScopeTouched(true);
                                }}
                                className="accent-[#2E7D6F]"
                              />
                              含往返大交通
                            </label>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs text-[#5C6662] mb-1">
                          连续走多少分钟就想歇一会儿？（选填）
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={120}
                          value={maxWalk}
                          onChange={(e) => setMaxWalk(e.target.value)}
                          placeholder="例如 20（填了会在路中间插歇脚点）"
                          className="w-full rounded-xl border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#2E7D6F] focus:outline-none"
                        />
                      </div>
                    </div>

                    {trip.lodging?.status !== "booked" && (
                      <div>
                        <label className="block text-xs text-[#5C6662] mb-1">
                          还没订酒店时，每晚可接受的房间参考上限（元/晚，选填，仅自己可见）
                        </label>
                        <input
                          type="number"
                          min={80}
                          max={10000}
                          value={lodgingBudgetPerNight}
                          onChange={(e) =>
                            setLodgingBudgetPerNight(e.target.value)
                          }
                          placeholder="例如 350（出方案后悄悄优先排前贴合预算的顺路酒店）"
                          className="w-full rounded-xl border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#2E7D6F] focus:outline-none"
                        />
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-xs text-[#242B28] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={avoidClimb}
                        onChange={(e) => setAvoidClimb(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#2E7D6F]"
                      />
                      明确不想爬山 / 走陡坡
                    </label>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-[#B5472E] mb-1">
                          饮食 · 必须避开（过敏/红线，一票否决）
                        </label>
                        <input
                          type="text"
                          value={hardDietary}
                          onChange={(e) => setHardDietary(e.target.value)}
                          placeholder="例如：海鲜过敏、花生、不吃猪肉"
                          className="w-full rounded-xl border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#2E7D6F] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5C6662] mb-1">
                          饮食 · 尽量避开（不太爱吃，优先照顾）
                        </label>
                        <input
                          type="text"
                          value={softDietary}
                          onChange={(e) => setSoftDietary(e.target.value)}
                          placeholder="例如：太辣、香菜、太油腻"
                          className="w-full rounded-xl border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#2E7D6F] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 玩法偏好题：显式支持跳过，绝不把未答自动算成“我都行” */}
                  <div
                    onFocusCapture={handleInteractPreference}
                    onPointerDown={handleInteractPreference}
                    className="space-y-4"
                  >
                    <h3 className="text-sm font-bold text-[#242B28]">
                      这一趟，你想怎么玩？（不确定的题可以直接跳过）
                    </h3>

                    <div className="space-y-1.5">
                      <p className="text-xs text-[#5C6662]">
                        1. 多出一个上午，你更偏向哪种节奏？
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        {[
                          { v: "early", l: "趁人少早起出去逛 / 拍晨光" },
                          { v: "late", l: "睡到自然醒，慢慢出门找吃的" },
                          { v: "flexible", l: "早起晚起我都行，听大家的" },
                          { v: "skipped", l: "暂不确定，先跳过这题" },
                        ].map((opt) => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => {
                              setMorning(opt.v as MorningPreference);
                              handleInteractPreference();
                            }}
                            className={`text-left rounded-xl border px-3.5 py-2.5 text-xs transition cursor-pointer ${
                              morning === opt.v
                                ? "border-[#2E7D6F] bg-[#EEF7F4] text-[#1D5B50] font-semibold"
                                : "border-[#E5DFD3] bg-[#FAF8F4] text-[#5C6662]"
                            }`}
                          >
                            {opt.l}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs text-[#5C6662]">
                        2. 如果想去的地方刚好不一样，你更喜欢哪种约法？
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        {[
                          { v: "together", l: "大家尽量一路同行，少去一处也行" },
                          { v: "regroup", l: "上午各自逛一会儿，中午准点碰头" },
                          { v: "discuss", l: "先看看共同方案怎么排再一起商量" },
                          { v: "skipped", l: "暂不确定，先跳过这题" },
                        ].map((opt) => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => {
                              setMeetup(opt.v as MeetupPreference);
                              handleInteractPreference();
                            }}
                            className={`text-left rounded-xl border px-3.5 py-2.5 text-xs transition cursor-pointer ${
                              meetup === opt.v
                                ? "border-[#2E7D6F] bg-[#EEF7F4] text-[#1D5B50] font-semibold"
                                : "border-[#E5DFD3] bg-[#FAF8F4] text-[#5C6662]"
                            }`}
                          >
                            {opt.l}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs text-[#5C6662]">
                        3. 想吃的口碑面馆要多坐 40 分钟车，你会怎么选？
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        {[
                          { v: "dedicated", l: "专程坐车去吃，为了这口值得" },
                          { v: "on_the_way", l: "顺路再吃，不专门多坐 40 分钟车" },
                          { v: "decide_on_day", l: "当天看状态再定" },
                          { v: "skipped", l: "暂不表达，先跳过这题" },
                        ].map((opt) => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => {
                              setDetour(opt.v as DetourPreference);
                              handleInteractPreference();
                            }}
                            className={`text-left rounded-xl border px-3.5 py-2.5 text-xs transition cursor-pointer ${
                              detour === opt.v
                                ? "border-[#2E7D6F] bg-[#EEF7F4] text-[#1D5B50] font-semibold"
                                : "border-[#E5DFD3] bg-[#FAF8F4] text-[#5C6662]"
                            }`}
                          >
                            {opt.l}
                          </button>
                        ))}
                      </div>
                    </div>


                  </div>

                  {/* 草案确认条（未全员填完时提醒先等大家或明确生成草案） */}
                  {draftPrompt && (
                    <div className="rounded-2xl border border-[#E0A94D] bg-[#FFFBEB] p-3.5 space-y-2.5">
                      <p className="text-xs font-medium text-[#92400E]">
                        {draftPrompt.message}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleGeneratePlans(true)}
                          className="rounded-xl bg-[#D97706] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
                        >
                          先生成草案（已有 {draftPrompt.submittedCount}/
                          {draftPrompt.expectedCount} 人填写）
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftPrompt(null)}
                          className="rounded-xl border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs text-[#5C6662] cursor-pointer"
                        >
                          先等大家填完
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="submit"
                      disabled={busyMsg !== null}
                      className="flex-1 rounded-2xl border border-[#2E7D6F] bg-white py-3 text-xs font-semibold text-[#2E7D6F] hover:bg-[#EEF7F4] disabled:opacity-60 cursor-pointer"
                    >
                      保存{me?.name || "我"}的私密想法
                    </button>
                    <button
                      ref={generateBtnRef}
                      type="button"
                      disabled={busyMsg !== null}
                      onMouseEnter={() => handleHoverGenerateBtn(true)}
                      onMouseLeave={() => handleHoverGenerateBtn(false)}
                      onFocus={() => handleHoverGenerateBtn(true)}
                      onBlur={() => handleHoverGenerateBtn(false)}
                      onClick={() => handleGeneratePlans(false)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#2E7D6F] py-3 text-xs font-semibold text-white hover:bg-[#25665A] disabled:opacity-60 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4" />
                      {trip.submittedCount >= trip.expectedCount
                        ? "全员已齐，生成共同方案"
                        : `生成共同方案 (${trip.submittedCount}/${trip.expectedCount})`}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* ==================== TAB 2：共同方案 ==================== */}
            {activeTab === "plans" && (
              <div ref={plansTabRef} className="space-y-4">
                {/* 草案横幅 & 最后一人补完后的一键刷新 */}
                {trip.plans.length > 0 && trip.planIsDraft && (
                  <div className="rounded-2xl border border-[#E0A94D] bg-[#FFFBEB] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-[#92400E]">
                      <span className="font-bold">
                        当前为草案（基于 {trip.planSubmittedSnapshot}/
                        {trip.expectedCount} 人填写生成）
                      </span>
                      <span className="block mt-0.5 text-[11px]">
                        {trip.submittedCount >= trip.expectedCount
                          ? "最后一位朋友已经补完啦！点击右侧按钮立即更新成全员正式版。"
                          : `目前已有 ${trip.submittedCount}/${trip.expectedCount} 人填写，等最后一位朋友提交后再点更新即可。`}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busyMsg !== null}
                      onClick={() =>
                        handleGeneratePlans(
                          trip.submittedCount < trip.expectedCount
                        )
                      }
                      className="rounded-xl bg-[#2E7D6F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#25665A] cursor-pointer"
                    >
                      {trip.submittedCount >= trip.expectedCount
                        ? "更新为全员正式版"
                        : "按最新进度刷新草案"}
                    </button>
                  </div>
                )}

                {trip.needsRecheck && !trip.planIsDraft && (
                  <div className="rounded-2xl border border-[#E07A5F]/40 bg-[#FCECE6] px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-[#B5472E]">
                      有成员更新了私密条件，建议刷新共同方案。
                    </span>
                    <button
                      type="button"
                      disabled={busyMsg !== null}
                      onClick={() => handleGeneratePlans(true)}
                      className="shrink-0 rounded-xl bg-[#E07A5F] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      重新生成
                    </button>
                  </div>
                )}

                {/* 天气与知乎社区实测依据折叠条 */}
                <section className="rounded-2xl border border-[#E5DFD3] bg-white px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#242B28]">
                      <CloudSun className="h-4 w-4 text-[#2E7D6F]" />
                      {trip.weatherSummary || "出发日天气暂待核实"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowEvidence(!showEvidence)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2E7D6F] cursor-pointer"
                    >
                      知乎依据 ({trip.evidence.length})
                      {showEvidence ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  {showEvidence && (
                    <div className="space-y-2 border-t border-[#EFEAE0] pt-2.5 text-xs">
                      {trip.evidence.map((ev, idx) => (
                        <div
                          key={`${ev.title}-${idx}`}
                          className="rounded-xl bg-[#FAF8F4] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#242B28]">
                              {ev.title}
                            </span>
                            {ev.url && (
                              <a
                                href={ev.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[11px] text-[#2E7D6F] underline shrink-0"
                              >
                                原文
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-[#5C6662] line-clamp-2">
                            {ev.snippet}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 仅当前本人可见的私密生效回执（其他成员接口和页面均不包含此内容） */}
                {trip.plans.length > 0 &&
                  trip.myPrivateReceipts &&
                  trip.myPrivateReceipts.length > 0 && (
                    <section className="rounded-2xl border border-[#2E7D6F]/35 bg-[#F4FAF8] p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1F6458]">
                          <Lock className="h-3.5 w-3.5 text-[#2E7D6F]" />
                          仅你可见 · 你的私密条件已体现在下面方案中
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#2E7D6F] border border-[#2E7D6F]/25">
                          其他队友不可见
                        </span>
                      </div>
                      <ul className="space-y-1 text-xs text-[#24433C]">
                        {trip.myPrivateReceipts.map((receipt, i) => (
                          <li key={`rcpt-${i}`} className="leading-relaxed">
                            • {receipt}
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-[#5C6662]">
                        公共行程只展示实际地点、集合时间和可坐下歇脚的位置，不会公开你的具体数字或原因。
                      </p>
                    </section>
                  )}

                {trip.plans.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById("trip-hotel-section")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border border-[#E5DAC6] bg-[#FBF7EE] px-4 py-2.5 text-left text-xs transition hover:border-[#C9B38C]"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#5A3B0F]">
                      <BedDouble className="h-4 w-4 shrink-0 text-[#8F5D19]" />
                      {trip.lodging?.status === "booked"
                        ? "已填酒店 · 已按住处算好附近景点与步行/地铁/打车费"
                        : trip.lodging?.status === "unbooked"
                          ? "还没订酒店 · 已按行程排好顺路酒店推荐与预订入口"
                          : "住宿未选 · 可选「已订查交通费」或「未订推荐酒店」"}
                    </span>
                    <span className="shrink-0 font-semibold text-[#8F5D19]">
                      去查看 ↓
                    </span>
                  </button>
                )}

                {trip.plans.length === 0 ? (
                  <section className="rounded-3xl border border-[#E5DFD3] bg-white p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-[#242B28]">
                      还没有生成共同方案
                    </p>
                    <p className="text-xs text-[#5C6662]">
                      当前已有 {trip.submittedCount}/{trip.expectedCount}{" "}
                      人填写私密想法。默认等大家齐了再生成，也可先出草案看效果。
                    </p>
                    <button
                      ref={planGenBtnRef}
                      type="button"
                      onClick={() => handleGeneratePlans(false)}
                      disabled={busyMsg !== null}
                      className="rounded-2xl bg-[#2E7D6F] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      立即生成共同方案
                    </button>
                  </section>
                ) : (
                  trip.plans.map((plan, idx) => {
                    const voteCount = Object.values(trip.votes).filter(
                      (v) => v === plan.id
                    ).length;
                    const myVoted = trip.votes[trip.actorMemberId] === plan.id;
                    const ps = plan.practicalSummary;
                    const isExpanded = Boolean(expandedPlanIds[plan.id]);
                    const totalStops = plan.days.reduce(
                      (acc, d) => acc + d.stops.length,
                      0
                    );

                    return (
                      <section
                        key={plan.id}
                        ref={idx === 0 ? firstPlanCardRef : undefined}
                        className="rounded-3xl border border-[#E5DFD3] bg-white p-5 shadow-sm space-y-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {trip.planIsDraft && (
                              <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                                草案 · {trip.planSubmittedSnapshot}/
                                {trip.expectedCount} 人
                              </span>
                            )}
                            {ps?.maxSingleWalkMinutes !== null &&
                              ps?.maxSingleWalkMinutes !== undefined && (
                                <span className="rounded-full bg-[#E8F3F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#2E7D6F]">
                                  最长单段步行约 {ps.maxSingleWalkMinutes} 分钟
                                </span>
                              )}
                            {ps && (
                              <span className="rounded-full bg-[#F4EFE4] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D563F]">
                                沿途 {ps.restSpotsCount} 处可坐下歇脚
                              </span>
                            )}
                            {plan.verificationStatus === "pending_verify" && (
                              <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                                含待核实项
                              </span>
                            )}
                          </div>
                          <h3 className="mt-2 text-base font-bold text-[#242B28]">
                            {plan.title}
                          </h3>
                          <p className="mt-1 text-xs text-[#5C6662]">
                            {plan.tagline}
                          </p>
                        </div>

                        {/* 方案对比阶段只给纯文字摘要，直观看满意/不满意；地图等计划确定后在下方独立模块生成 */}
                        {/* 先展示核心决策摘要：每天集合时间、共同活动、步行负担与歇脚点 */}
                        <div className="rounded-2xl bg-[#FAF8F4] border border-[#EFEAE0] p-3.5 space-y-2.5 text-xs">
                          {/* 一眼看懂这版满意在哪、还有哪些待商量 */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EC] px-2.5 py-1 font-semibold text-[#1F7A52]"
                              title="越高说明越照顾到大家填写的偏好"
                            >
                              ✓ 全队契合度 {plan.fitScore}%
                            </span>
                            {ps && ps.wishesPlaced.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EC] px-2.5 py-1 font-semibold text-[#1F7A52]">
                                ✓ 已排入 {ps.wishesPlaced.length} 个心愿
                              </span>
                            )}
                            {ps?.pendingWishes?.length ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF3DD] px-2.5 py-1 font-semibold text-[#9A6B1E]">
                                ⚠ {ps.pendingWishes.length} 个心愿待商量
                              </span>
                            ) : null}
                            {plan.blockingChecks.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECE6] px-2.5 py-1 font-semibold text-[#B5472E]">
                                ⚠ {plan.blockingChecks.length} 处待核实
                              </span>
                            )}
                            {!ps?.pendingWishes?.length &&
                              plan.blockingChecks.length === 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EC] px-2.5 py-1 font-semibold text-[#1F7A52]">
                                  ✓ 全员心愿都安排上了
                                </span>
                              )}
                          </div>
                          <div className="space-y-1.5">
                            {plan.days.map((day) => {
                              const splitStop = day.stops.find(
                                (s) => s.morningSplitDetail
                              );
                              const mainNames = day.stops
                                .filter((s) => s.category !== "rest")
                                .slice(0, 3)
                                .map((s) => s.name);
                              return (
                                <div
                                  key={`sum-${plan.id}-${day.day}`}
                                  className="rounded-xl bg-white border border-[#EFEAE0] px-3 py-2 space-y-1"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-1">
                                    <span className="font-bold text-[#242B28]">
                                      第 {day.day} 天 · {day.theme}
                                    </span>
                                    <span className="text-[11px] font-semibold text-[#2E7D6F]">
                                      碰头 {day.meetTime}
                                      {day.meetPlace ? ` · ${day.meetPlace}` : ""}
                                    </span>
                                  </div>
                                  {splitStop?.morningSplitDetail ? (
                                    <p className="text-[11px] text-[#5C6662]">
                                      上午分头（早起：{splitStop.morningSplitDetail.earlyPlan}；晚起：{splitStop.morningSplitDetail.latePlan}），{splitStop.morningSplitDetail.meetupTime} 在 {splitStop.morningSplitDetail.meetupPlace} 碰头。
                                    </p>
                                  ) : (
                                    <p className="text-[11px] text-[#5C6662]">
                                      主要安排：{mainNames.join(" → ")}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <p className="text-[#5C6662]">{plan.budgetNote}</p>
                          {ps && ps.restSpotsList.length > 0 && (
                            <div className="text-[#242B28]">
                              <span className="font-semibold text-[#2E7D6F]">
                                途中可坐下歇脚：
                              </span>
                              {ps.restSpotsList.join(" · ")}
                            </div>
                          )}
                          {ps && ps.wishesPlaced.length > 0 && (
                            <div className="space-y-1">
                              <span className="font-semibold text-[#242B28]">
                                队内心愿排入位置（匿名汇总）：
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {ps.wishesPlaced.map((wp) => (
                                  <span
                                    key={`${wp.day}-${wp.wishSummary}`}
                                    className="rounded-lg bg-white border border-[#E5DFD3] px-2 py-0.5 text-[11px] text-[#5C6662]"
                                  >
                                    「{wp.wishSummary}」→ 第 {wp.day} 天
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {ps?.pendingWishes?.length ? <div><strong>暂留备选</strong>{ps.pendingWishes.map(w=><p key={w}>{w} · {ps.wishNotes?.[w] ?? "本版路线未安排，位置或时段待核实。"}</p>)}</div> : null}
                          {ps?.softDietaryNote && (
                            <p className="text-[11px] text-[#6D563F]">
                              {ps.softDietaryNote}
                            </p>
                          )}
                        </div>

                        {/* 按需展开完整逐站路线、歇脚细节与知乎依据 */}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPlanIds((prev) => ({
                              ...prev,
                              [plan.id]: !prev[plan.id],
                            }))
                          }
                          className="flex w-full items-center justify-between rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3.5 py-2.5 text-xs font-semibold text-[#242B28] hover:bg-[#EFEAE0] cursor-pointer"
                        >
                          <span>
                            {isExpanded
                              ? "收起逐站路线与知乎依据"
                              : `展开完整逐站路线与知乎依据（共 ${totalStops} 站${plan.blockingChecks.length > 0 ? " · 含待核实餐厅可换店" : ""}）`}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-[#2E7D6F]" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-[#2E7D6F]" />
                          )}
                        </button>

                        {/* 逐日详细行程（点开后展示完整分头/碰头明细、湖边歇脚点与换餐厅入口） */}
                        {isExpanded && (
                        <div className="space-y-3">
                          {plan.days.map((day) => (
                            <div
                              key={day.day}
                              className="rounded-2xl border border-[#EFEAE0] bg-[#FAF8F4] p-3.5 space-y-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-[#242B28]">
                                <span>
                                  第 {day.day} 天 · {day.theme}
                                </span>
                                <span className="text-[#2E7D6F]">
                                  碰头 {day.meetTime}
                                  {day.meetPlace ? ` · ${day.meetPlace}` : ""}
                                </span>
                              </div>
                              {day.stops.map((stop) => (
                                <div
                                  key={stop.id}
                                  className={`rounded-xl p-3 border space-y-1.5 ${
                                    stop.category === "rest"
                                      ? "bg-[#F4FAF8] border-[#BFE0D6]"
                                      : "bg-white border-[#EFEAE0]"
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2 text-xs">
                                    <span className="font-semibold text-[#242B28]">
                                      {stop.time} {stop.name}
                                    </span>
                                    <span className="shrink-0 text-[11px] text-[#5C6662]">
                                      {stop.walkMinutes !== null
                                        ? `步行约 ${stop.walkMinutes} 分钟`
                                        : "步行待核实"}
                                    </span>
                                  </div>

                                  {/* 上午分头 & 中午准点碰头明确展示 */}
                                  {stop.morningSplitDetail && (
                                    <div className="rounded-lg bg-[#FAF8F4] border border-[#EFEAE0] p-2 text-[11px] space-y-1 text-[#3A2E25]">
                                      <div>
                                        <span className="font-semibold text-[#2E7D6F]">
                                          早起安排：
                                        </span>
                                        {stop.morningSplitDetail.earlyPlan}
                                      </div>
                                      <div>
                                        <span className="font-semibold text-[#8C5332]">
                                          晚起安排：
                                        </span>
                                        {stop.morningSplitDetail.latePlan}
                                      </div>
                                      <div className="flex items-center gap-1 font-semibold text-[#242B28]">
                                        <MapPin className="h-3 w-3 text-[#E07A5F]" />
                                        中午碰头：{stop.morningSplitDetail.meetupTime}{" "}
                                        · {stop.morningSplitDetail.meetupPlace}
                                      </div>
                                    </div>
                                  )}

                                  {stop.restNote && (
                                    <p className="text-[11px] font-medium text-[#1F6458]">
                                      歇脚提示：{stop.restNote}
                                    </p>
                                  )}

                                  <p className="text-[11px] leading-relaxed text-[#5C6662]">
                                    {stop.zhihuTip}
                                  </p>

                                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px]">
                                    {stop.mealStatus === "tbd" && (
                                      <span className="rounded bg-[#EEF7F4] px-1.5 py-0.5 font-semibold text-[#2E7D6F]">
                                        本顿留待出发前再定
                                      </span>
                                    )}
                                    {stop.mealStatus === "swapped" && (
                                      <span className="rounded bg-[#EEF7F4] px-1.5 py-0.5 font-semibold text-[#2E7D6F]">
                                        已换稳妥可分餐备选
                                      </span>
                                    )}
                                    {stop.dietarySuitability === "unverified" &&
                                      stop.mealStatus !== "tbd" &&
                                      stop.mealStatus !== "swapped" && (
                                        <>
                                          <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[#92400E]">
                                            菜单/过敏适配待核实
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleSwapMeal(plan.id, stop.id)
                                            }
                                            className="inline-flex items-center gap-0.5 rounded bg-[#EEF7F4] px-2 py-0.5 font-semibold text-[#2E7D6F] hover:bg-[#D9EFE8] cursor-pointer"
                                          >
                                            <Utensils className="h-2.5 w-2.5" />
                                            换一家更稳妥的餐厅
                                          </button>
                                        </>
                                      )}
                                    {stop.openingStatus === null && (
                                      <span className="rounded bg-[#EFEAE0] px-1.5 py-0.5 text-[#5C6662]">
                                        营业时间待核实
                                      </span>
                                    )}
                                    {stop.sourceUrl && (
                                      <a
                                        href={stop.sourceUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-[#2E7D6F] underline"
                                      >
                                        查看依据
                                      </a>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                        )}

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleVote(plan.id)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                              myVoted
                                ? "border-[#2E7D6F] bg-[#EEF7F4] text-[#2E7D6F]"
                                : "border-[#E5DFD3] bg-white text-[#5C6662]"
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            {myVoted ? "已投这版" : "投票选这条路"} ({voteCount})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmPlan(plan.id)}
                            className="flex-1 rounded-xl bg-[#2E7D6F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#25665A] cursor-pointer"
                          >
                            拍板选这版，进入旅途
                          </button>
                        </div>
                      </section>
                    );
                  })
                )}

                {/* 明确过敏 + 餐厅未核实时：提供「换一家餐厅」或「先确认其他行程、这顿饭待定」两个实用出口！ */}
                {confirmBlockedChecks && (
                  <section className="rounded-2xl border border-[#E07A5F] bg-[#FCECE6] p-4 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#B5472E]">
                      <AlertTriangle className="h-4 w-4" />
                      遇到必须避开的饮食限制，且餐厅尚未核实
                    </div>
                    <p className="text-xs text-[#242B28]">
                      {confirmBlockedChecks.message}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleSwapMeal(confirmBlockedChecks.optionId)
                        }
                        className="rounded-xl bg-[#2E7D6F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#25665A] cursor-pointer"
                      >
                        换一家更稳妥的餐厅
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleConfirmPlan(confirmBlockedChecks.optionId, {
                            deferUnverifiedMeals: true,
                          })
                        }
                        className="rounded-xl bg-[#E07A5F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C96449] cursor-pointer"
                      >
                        先确认其他行程，这顿饭留待确定
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBlockedChecks(null)}
                        className="rounded-xl bg-white px-3 py-1.5 text-xs text-[#5C6662] border border-[#E5DFD3] cursor-pointer"
                      >
                        先返回看看
                      </button>
                    </div>
                  </section>
                )}

                {/* 酒店住宿与出发交通：已订显示附近景点 + 步行/地铁/打车费；未订按行程推荐酒店并可跳转预订 */}
                {trip.plans.length > 0 && (
                  <div id="trip-hotel-section">
                    <TripHotelPanel
                      trip={trip}
                      onUpdateLodging={handleUpdateLodging}
                      defaultPlanId={activePlan?.id ?? null}
                    />
                  </div>
                )}

                {trip.plans.length > 0 && (
                  <section className="rounded-3xl border border-[#E5DFD3] bg-white p-4 shadow-sm space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#242B28]">
                      <MessageCircleQuestion className="h-4 w-4 text-[#2E7D6F]" />
                      对方案有疑问？直接追问知伴（绝不泄露任何人的私密填写）
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        "是不是有人嫌贵？",
                        "为什么不把爬山放进去？",
                        "湖边那段路会不会太累？",
                      ].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => handleAskQuestion(chip)}
                          className="rounded-full bg-[#FAF8F4] border border-[#E5DFD3] px-3 py-1 text-[11px] text-[#5C6662] hover:bg-[#EFEAE0] cursor-pointer"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={qaInput}
                        onChange={(e) => setQaInput(e.target.value)}
                        placeholder="输入你的追问..."
                        className="flex-1 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3 py-2 text-xs focus:border-[#2E7D6F] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAskQuestion()}
                        disabled={!qaInput.trim() || busyMsg !== null}
                        className="rounded-xl bg-[#2E7D6F] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                      >
                        提问
                      </button>
                    </div>
                    {trip.qaHistory.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {trip.qaHistory.slice(-3).map((qa) => (
                          <div
                            key={qa.id}
                            className="rounded-xl bg-[#FAF8F4] p-3 text-xs space-y-1"
                          >
                            <div className="font-semibold text-[#242B28]">
                              问：{qa.question}
                            </div>
                            <div className="text-[#5C6662] leading-relaxed">
                              知伴：{qa.answer}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}

            {/* ==================== TAB 3：旅途随行与改动预览 ==================== */}
            {activeTab === "intrip" && (
              <div ref={intripTabRef} className="space-y-4">
                <section className="rounded-3xl border border-[#E5DFD3] bg-white p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#242B28]">
                      当前旅途进行到第几天：
                    </span>
                    <div className="flex gap-1.5">
                      {Array.from({ length: trip.days }, (_, i) => i + 1).map(
                        (d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => handleSwitchDemoDay(d)}
                            className={`rounded-xl px-3 py-1 text-xs font-semibold cursor-pointer ${
                              trip.currentTripDay === d
                                ? "bg-[#2E7D6F] text-white"
                                : "bg-[#FAF8F4] text-[#5C6662] border border-[#E5DFD3]"
                            }`}
                          >
                            第 {d} 天
                          </button>
                        )
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5C6662]">
                    已走完的天数会自动锁定保留，临时调轻松时先看清改了哪一段和集合时间变没变，再决定是否生效。
                  </p>
                </section>

                <section
                  ref={intripMainCardRef}
                  className="rounded-3xl border border-[#E5DFD3] bg-white p-4 shadow-sm space-y-4"
                >
                  {/* 全队公开的待商量提议卡片（只要有人发起调整，所有队员都能看到两套备选并表态） */}
                  {trip.activeProposal && (
                    <div className="rounded-2xl border-2 border-[#2E7D6F] bg-[#F4FAF8] p-4 space-y-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1F6458]">
                            <Users className="h-4 w-4 text-[#2E7D6F]" />
                            {trip.activeProposal.isGentleRelay
                              ? "知伴转达的行程调整商量（全队公开）"
                              : `${trip.activeProposal.proposerName} 发起的行程调整商量（全队公开）`}
                          </div>
                          <p className="text-xs text-[#242B28]">
                            调整原因：
                            <span className="font-semibold">
                              {trip.activeProposal.scenario}
                            </span>
                            {trip.activeProposal.note
                              ? ` · 「${trip.activeProposal.note}」`
                              : ""}
                          </p>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#2E7D6F] border border-[#2E7D6F]/30">
                          尚未改动 · 等待大家商量
                        </span>
                      </div>

                      {trip.activeProposal.lockedDaysNotice && (
                        <p className="rounded-lg bg-white/90 px-2.5 py-1.5 text-[11px] text-[#5C6662] border border-[#E5DFD3]">
                          {trip.activeProposal.lockedDaysNotice}
                        </p>
                      )}

                      {/* 全员实时表态进度条 */}
                      <div className="rounded-xl bg-white border border-[#E5DFD3] p-2.5 space-y-1.5">
                        <div className="text-[11px] font-semibold text-[#5C6662]">
                          大家目前的想法
                        </div>
                        {new Set(Object.values(trip.activeProposal.responses)).size > 1 && (
                          <p className="my-2 text-sm text-[#35483f]">
                            看来大家想留的那段不太一样。先说说各自最想保留哪一站？可以只改那一段，原行程先留着。
                          </p>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          {trip.members.map((m) => {
                            const r = trip.activeProposal!.responses[m.id];
                            const label =
                              r === "all_relaxed"
                                ? "支持选项 1（全员轻松）"
                                : r === "split_rest_and_walk"
                                  ? "支持选项 2（分段兼顾）"
                                  : r === "keep_original"
                                    ? "倾向维持原计划"
                                    : "待表态";
                            return (
                              <span
                                key={`resp-${m.id}`}
                                className={`rounded-lg px-2 py-1 text-[11px] ${
                                  r
                                    ? "bg-[#EEF7F4] text-[#1F6458] font-medium border border-[#2E7D6F]/25"
                                    : "bg-[#FAF8F4] text-[#8A8277] border border-[#E5DFD3]"
                                }`}
                              >
                                {m.name}：{label}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* 双备选卡片：同时保障累了的人与还想按原计划继续走的同伴 */}
                      <div className="grid grid-cols-1 gap-3">
                        {trip.activeProposal.choices.map((opt, idx) => {
                          const myPicked =
                            trip.activeProposal!.responses[
                              trip.actorMemberId
                            ] === opt.id;
                          const supportCount = Object.values(
                            trip.activeProposal!.responses
                          ).filter((v) => v === opt.id).length;

                          return (
                            <div
                              key={opt.id}
                              className={`rounded-2xl border p-3.5 space-y-2.5 bg-white ${
                                myPicked
                                  ? "border-[#2E7D6F] ring-1 ring-[#2E7D6F]/30"
                                  : "border-[#E5DFD3]"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#242B28]">
                                  选项 {idx + 1} · {opt.title}
                                </span>
                                <span className="rounded-full bg-[#FAF8F4] border border-[#E5DFD3] px-2 py-0.5 text-[10px] font-semibold text-[#5C6662]">
                                  {supportCount} 人支持
                                </span>
                              </div>
                              <p className="text-[11px] text-[#5C6662]">
                                {opt.tagline}
                              </p>
                              <p className="text-[11px] text-[#242B28] leading-relaxed">
                                {opt.summary}
                              </p>
                              <div className="text-[11px] font-medium text-[#1F6458]">
                                汇合/集合：{opt.meetTime}
                                {opt.meetPlace ? ` · ${opt.meetPlace}` : ""}（
                                {opt.meetupTimeChanged
                                  ? `原为 ${opt.oldMeetupTime}`
                                  : "原集合时间不变"}
                                ）
                              </div>

                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
                                <div className="rounded-xl bg-[#FCECE6]/70 border border-[#E07A5F]/30 p-2 space-y-1">
                                  <div className="font-bold text-[#B5472E]">
                                    将被调整的原路段
                                  </div>
                                  {opt.removedStops.map((s, sIdx) => (
                                    <div
                                      key={`rem-${opt.id}-${sIdx}`}
                                      className="line-through text-[#7A3B2B]"
                                    >
                                      第{s.day}天 {s.time} {s.name}
                                    </div>
                                  ))}
                                </div>
                                <div className="rounded-xl bg-[#EEF7F4] border border-[#2E7D6F]/30 p-2 space-y-1">
                                  <div className="font-bold text-[#1F6458]">
                                    调整后的安排
                                  </div>
                                  {opt.addedStops.map((s, sIdx) => (
                                    <div
                                      key={`add-${opt.id}-${sIdx}`}
                                      className="text-[#1F6458]"
                                    >
                                      第{s.day}天 {s.time} {s.name}
                                    </div>
                                  ))}
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={busyMsg !== null}
                                  onClick={() => handleRespondProposal(opt.id)}
                                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                    myPicked
                                      ? "border-[#2E7D6F] bg-[#EEF7F4] text-[#1F6458]"
                                      : "border-[#E5DFD3] bg-[#FAF8F4] text-[#5C6662] hover:bg-[#EFEAE0]"
                                  }`}
                                >
                                  {myPicked ? "已表态支持此项" : "我支持此项"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyMsg !== null}
                                  onClick={() => handleApplyProposal(opt.id)}
                                  className="rounded-xl bg-[#2E7D6F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#25665A] cursor-pointer"
                                >
                                  大家商量好，采用选项 {idx + 1}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyMsg !== null}
                          onClick={() => handleRespondProposal("keep_original")}
                          className={`rounded-xl border px-3 py-1.5 text-xs cursor-pointer ${
                            trip.activeProposal.responses[
                              trip.actorMemberId
                            ] === "keep_original"
                              ? "border-[#B5472E] bg-[#FCECE6] text-[#B5472E] font-semibold"
                              : "border-[#E5DFD3] bg-white text-[#5C6662]"
                          }`}
                        >
                          我倾向维持原计划
                        </button>
                        <button
                          type="button"
                          disabled={busyMsg !== null}
                          onClick={handleDismissProposal}
                          className="rounded-xl border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs text-[#5C6662] hover:bg-[#FAF8F4] cursor-pointer"
                        >
                          取消本次提议，维持原计划
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 发起新的全队公开调整商量 */}
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#242B28]">
                        旅途中想调整行程？发起全队商量
                      </h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#5C6662]">
                        行程已确认并进入游玩阶段，任何调整都会同步给全体同行人知情并表态，不会未经通知改动已定计划。系统会同时生成「全员改轻松」和「分段兼顾、准点汇合」两套备选，兼顾每个人的体验。
                      </p>
                    </div>
                    <input
                      type="text"
                      value={proposalNote}
                      onChange={(e) => setProposalNote(e.target.value)}
                      placeholder="补充具体情况（例如：下午走了有点累，想少走一段或进室内坐一会儿）"
                      className="w-full rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3 py-2 text-xs focus:border-[#2E7D6F] focus:outline-none"
                    />
                    <label className="flex items-center gap-2 text-[11px] text-[#5C6662] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={proposalGentleRelay}
                        onChange={(e) =>
                          setProposalGentleRelay(e.target.checked)
                        }
                        className="h-3.5 w-3.5 rounded accent-[#2E7D6F]"
                      />
                      由知伴代为温和转达（不突出个人名字，但仍向全队公开方案供大家表态）
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {[
                        "突然下雨了",
                        "下午想少走一点",
                        "临时想换家馆子",
                      ].map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          disabled={busyMsg !== null}
                          onClick={() =>
                            handleCreateProposal(
                              sc,
                              Array.from({ length: trip.days }, (_, i) => i + 1)
                            )
                          }
                          className="rounded-xl border border-[#E07A5F]/40 bg-[#FCECE6] px-3 py-2.5 text-xs font-semibold text-[#B5472E] hover:bg-[#F9DDD2] disabled:opacity-60 cursor-pointer"
                        >
                          {sc}（发起商量）
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {activePlan && (
                  <section className="space-y-3">
                    {/* 地图已独立成「旅行地图」页，这里只放一个入口，不再内嵌地图 */}
                    <a
                      href="/map"
                      className="flex items-center justify-between gap-2 rounded-3xl border border-[#2E7D6F]/30 bg-gradient-to-b from-[#F4FAF8] to-white p-4 shadow-sm"
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-lg">🗺️</span>
                        <span>
                          <span className="block text-sm font-bold text-[#1F5E50]">
                            打开旅行地图
                          </span>
                          <span className="block text-[11px] text-[#5C6662]">
                            计划已确定，去地图看看路线顺不顺、到哪一步了
                          </span>
                        </span>
                      </span>
                      <span className="text-sm font-semibold text-[#2E7D6F]">
                        进入 →
                      </span>
                    </a>
                    {activePlan.days.map((day) => {
                      const isLocked =
                        day.locked || day.day < trip.currentTripDay;
                      return (
                        <div
                          key={day.day}
                          className={`rounded-3xl border p-4 space-y-2.5 ${
                            isLocked
                              ? "border-[#D6CFC2] bg-[#F3EFE6]/70"
                              : "border-[#2E7D6F]/30 bg-white shadow-sm"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-[#242B28]">
                              第 {day.day} 天 · {day.theme}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                isLocked
                                  ? "bg-[#E5DFD3] text-[#5C6662]"
                                  : "bg-[#EEF7F4] text-[#2E7D6F]"
                              }`}
                            >
                              {isLocked && <Lock className="h-3 w-3" />}
                              {isLocked ? "已结束 · 锁定" : `集合 ${day.meetTime}`}
                            </span>
                          </div>
                          {day.stops.map((stop) => (
                            <div
                              key={stop.id}
                              className="rounded-xl bg-white/90 border border-[#EFEAE0] p-3 text-xs space-y-1"
                            >
                              <div className="font-semibold text-[#242B28]">
                                {stop.time} {stop.name}
                              </div>
                              {stop.restNote && (
                                <div className="text-[11px] font-medium text-[#1F6458]">
                                  歇脚提示：{stop.restNote}
                                </div>
                              )}
                              <div className="text-[11px] text-[#5C6662]">
                                {stop.zhihuTip}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </section>
                )}

                {trip.revisionHistory.length > 0 && (
                  <section className="rounded-2xl border border-[#E5DFD3] bg-white px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setShowHistory(!showHistory)}
                      className="flex w-full items-center justify-between text-xs font-semibold text-[#242B28] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5 text-[#2E7D6F]" />
                        行程变更记录（共 {trip.revisionHistory.length} 版）
                      </span>
                      {showHistory ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                    {showHistory && (
                      <div className="mt-2.5 space-y-2 border-t border-[#EFEAE0] pt-2.5">
                        {trip.revisionHistory
                          .slice()
                          .reverse()
                          .map((snap) => (
                            <div
                              key={snap.revision}
                              className="rounded-xl bg-[#FAF8F4] p-2.5 text-xs"
                            >
                              <div className="font-semibold text-[#242B28]">
                                v{snap.revision} · {snap.reason}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#5C6662]">
                                知伴：{snap.foxMessage}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
