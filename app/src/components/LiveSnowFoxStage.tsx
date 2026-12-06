"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Check, Copy, Heart, Info, Minus, Play, Sparkles, Volume2, VolumeX } from "lucide-react";
import {
  useFoxCompanion,
  type FoxStageMode,
} from "@/components/FoxCompanionProvider";
import { PixiZhihanRig } from "@/components/PixiZhihanRig";
import {
  RopeDropFox,
  SidePeekFox,
  TopPerchFox,
} from "@/components/FoxStageOverlayPoses";

const FOX_BOX_SIZE = 172;
const BUTTON_FOX_SIZE = 92;
const FOX_MINIMIZED_STORAGE_KEY = "synctrip_fox_minimized";

const POKE_LINES = [
  "我在。想商量哪一段，或者点下面拿一句现成话术。",
  "不用硬撑着赶路，想歇会儿随时叫我。",
  "今天步调挺稳的，记得顺路喝口水。",
  "哪一站最想留？先保住大家最期待的那段就好。",
];

const PAT_LINES = [
  "在呢，慢慢逛，不用赶特种兵。",
  "放心，私密底线我替你们捂得严严实实。",
  "出门玩开心最重要，有分歧我来帮大家端水。",
  "收到摸摸头，继续陪你们走下一站。",
];

interface QuickCompanionChip {
  id: string;
  label: string;
  phrase: string;
  mood: "welcome" | "care";
}

function getContextChips(pathname: string): QuickCompanionChip[] {
  if (pathname.startsWith("/map") || pathname.startsWith("/trip/")) {
    return [
      {
        id: "rest",
        label: "提议歇脚",
        phrase:
          "前面看着有家挺舒服的小店，要不要进去喝口水歇 20 分钟再接着逛？",
        mood: "care",
      },
      {
        id: "split",
        label: "分头汇合",
        phrase:
          "接下来一小时大家想看的有点不一样，要不各自慢慢逛，饭点在餐厅准点汇合？",
        mood: "welcome",
      },
      {
        id: "praise",
        label: "夸夸领队",
        phrase: "今天路线排得好顺，没怎么绕远路，辛苦提前做攻略啦。",
        mood: "welcome",
      },
    ];
  }
  if (pathname.startsWith("/start")) {
    return [
      {
        id: "invite-intro",
        label: "约伴开场",
        phrase:
          "咱们准备建个小队挑路线啦，预算、步数和忌口都能私下填，不用不好意思开口。",
        mood: "welcome",
      },
      {
        id: "ease",
        label: "打消顾虑",
        phrase:
          "这次按舒服的节奏慢慢逛，不想走太多路或有忌口直接私下填就好。",
        mood: "care",
      },
    ];
  }
  if (pathname.startsWith("/trips")) {
    return [
      {
        id: "nudge",
        label: "催填问卷",
        phrase:
          "发你个 2 分钟小问卷，预算和忌口只有知伴能看到，填完就能出咱们这趟的路线啦。",
        mood: "welcome",
      },
      {
        id: "ease",
        label: "打消顾虑",
        phrase:
          "这次按舒服的节奏慢慢逛，不想走太多路或有忌口直接私下填就好。",
        mood: "care",
      },
    ];
  }
  return [
    {
      id: "moment",
      label: "发圈短句",
      phrase: "和同频的朋友慢慢逛了两三天，没赶特种兵，吃得开心也走得舒服。",
      mood: "welcome",
    },
    {
      id: "next",
      label: "约下一趟",
      phrase: "这趟玩得挺合拍的，下次有空再一起挑个近一点的城市慢逛。",
      mood: "care",
    },
  ];
}

interface RectSnapshot {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

type PointerSide = "top" | "bottom" | "left" | "right";
type TransitionPhase = "entering" | "settled" | "exiting";

function readRect(el: HTMLElement | null): RectSnapshot | null {
  if (!el || !el.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    left: r.left,
    right: r.right,
    top: r.top,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

/**
 * 零瞬移全自动破框陪伴舞台 + 漫画指向箭头同步气泡：
 * 1. 任何形态/位置切换严格遵循「旧形态退场缩回 (0.32s) -> 隐藏过场 (0.08s) -> 新形态探出/滑入 -> 站稳后 0.25s 弹出带箭头气泡」
 * 2. 对话框绝不干贴原地：转场期间同步收起，落位后紧贴小狐狸弹出，且边缘带精准指向小狐狸脑袋的漫画尖角箭头
 */
export function LiveSnowFoxStage() {
  const pathname = usePathname() || "/";
  const {
    mood,
    stageMode,
    anchorEl,
    buttonHovered,
    actionSeq,
    text,
    isSpeaking,
    mouthOpen,
    voiceEnabled,
    voiceConfigured,
    autoplayBlocked,
    targetPoint,
    say,
    toggleVoice,
    canReplay,
    replayVoice,
  } = useFoxCompanion();

  const [mounted, setMounted] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [viewport, setViewport] = useState({ w: 1200, h: 800 });

  // 渲染态与目标态分离：实现平滑退场 -> 切换 -> 入场，彻底消灭瞬移！
  const [shownMode, setShownMode] = useState<FoxStageMode>(stageMode);
  const [shownAnchorEl, setShownAnchorEl] = useState<HTMLElement | null>(
    anchorEl
  );
  const [shownSeq, setShownSeq] = useState<number>(actionSeq);
  const [mountSeq, setMountSeq] = useState<number>(0);
  const [phase, setPhase] = useState<TransitionPhase>("entering");
  const [bubbleReady, setBubbleReady] = useState<boolean>(false);

  const [liveRect, setLiveRect] = useState<RectSnapshot | null>(null);
  const [pos, setPos] = useState({ x: 900, y: 520 });
  const [vx, setVx] = useState(0);
  const [facing, setFacing] = useState<1 | -1>(1);
  const [isWalking, setIsWalking] = useState(false);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [waveTriggerSeq, setWaveTriggerSeq] = useState(0);
  const [showVoiceHint, setShowVoiceHint] = useState(false);
  const [showQuickBar, setShowQuickBar] = useState(false);
  const [patIdx, setPatIdx] = useState(0);
  const [copyablePhrase, setCopyablePhrase] = useState<string | null>(null);
  const [copiedPhrase, setCopiedPhrase] = useState(false);
  const [mobileToastText, setMobileToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prevActionSeqRef = useRef<number>(actionSeq);
  const greetedPathsRef = useRef<Set<string>>(new Set());

  const contextChips = useMemo(() => getContextChips(pathname), [pathname]);

  useEffect(() => {
    setCopyablePhrase(null);
    setCopiedPhrase(false);
    setShowQuickBar(false);
  }, [pathname]);

  // 首次进入核心页且知伴处于收起态时，轻弹 4.2 秒友好问候（不遮挡表单且自动消失），让评委前 3 秒立刻感知活体桌宠陪伴
  useEffect(() => {
    if (!mounted || !minimized || pathname === "/") return;
    const key = pathname.startsWith("/trip/") ? "/trip" : pathname;
    if (greetedPathsRef.current.has(key)) return;
    greetedPathsRef.current.add(key);
    const greet =
      key === "/start"
        ? "点我展开互动，建队与分房有疑问随时问我。"
        : key === "/map"
          ? "点我随时陪你看路线，到站点亮我会给你打气。"
          : key === "/trip"
            ? "点我展开互动，私密底线我会捂眼替你保密。"
            : "点我展开知伴，随时陪你逛。";
    const t0 = window.setTimeout(() => {
      setMobileToastText(greet);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setMobileToastText(null);
      }, 4200);
    }, 650);
    return () => window.clearTimeout(t0);
  }, [mounted, minimized, pathname]);

  // 当页面触发了新的对话气泡时，自动清掉上一次快捷芯片残留的“复制话术”框，并在手机端收起态轻提示 3.5 秒
  useEffect(() => {
    if (actionSeq === prevActionSeqRef.current) return;
    prevActionSeqRef.current = actionSeq;
    if (copyablePhrase && !text.includes(copyablePhrase.slice(0, 8))) {
      setCopyablePhrase(null);
      setCopiedPhrase(false);
    }
    if (minimized && text && mood !== "idle") {
      setMobileToastText(text);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setMobileToastText(null);
      }, 3600);
    }
  }, [actionSeq, copyablePhrase, minimized, mood, text]);

  const posRef = useRef(pos);
  posRef.current = pos;
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const shownModeRef = useRef(shownMode);
  shownModeRef.current = shownMode;
  const shownAnchorRef = useRef(shownAnchorEl);
  shownAnchorRef.current = shownAnchorEl;
  const targetRef = useRef<{ x: number; y: number } | null>(null);
  const lastSeqRef = useRef(0);
  const exitTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  // 初始化视口 + 窄屏默认收起防遮挡（已移除无效的 zhihan.riv 404 探测）
  useEffect(() => {
    setMounted(true);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });
    try {
      const saved = window.sessionStorage.getItem(FOX_MINIMIZED_STORAGE_KEY);
      if (saved === "1" || (saved === null && vw < 640)) {
        setMinimized(true);
      }
    } catch {
      if (vw < 640) setMinimized(true);
    }
    const init = {
      x: Math.max(88, vw - 102),
      y: Math.max(180, vh - 196),
    };
    posRef.current = init;
    setPos(init);

    const onResize = () => {
      const nvw = window.innerWidth;
      const nvh = window.innerHeight;
      setViewport({ w: nvw, h: nvh });
      if (nvw < 640) {
        try {
          if (window.sessionStorage.getItem(FOX_MINIMIZED_STORAGE_KEY) !== "0") {
            setMinimized(true);
          }
        } catch {
          setMinimized(true);
        }
      }
      // 视口切换后自动靠右停稳，避免从窄屏切回宽屏时小狐狸滞留在页面中间
      const anchoredRight = {
        x: Math.max(92, nvw - 102),
        y: Math.min(nvh - 184, Math.max(180, posRef.current.y)),
      };
      posRef.current = anchoredRight;
      setPos(anchoredRight);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  // 地图页宽屏小于 1400px 时默认收起以免盖住右侧站点详情与导航按钮；用户随时可点角落图标展开
  useEffect(() => {
    if (!mounted) return;
    if (pathname.startsWith("/map") && viewport.w < 1400) {
      setMinimized(true);
    }
  }, [mounted, pathname, viewport.w]);

  // === 核心：零瞬移三段式转场状态机（旧态退场缩回 -> 新态平滑出现 -> 落稳后气泡弹出） ===
  useEffect(() => {
    const modeChanged = stageMode !== shownModeRef.current;
    const anchorChanged =
      anchorEl !== shownAnchorRef.current &&
      (stageMode === "side_peek" ||
        stageMode === "top_perch" ||
        stageMode === "button_sit");

    if (!modeChanged && !anchorChanged) {
      // 如果正好在退场半路上切回当前位置，取消退场并恢复稳态
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
        setPhase("settled");
        setBubbleReady(true);
      } else if (phase === "settled") {
        setBubbleReady(true);
      }
      // 同位置仅切换情绪（如思考 -> 欢呼），保持气泡同步更新
      setShownSeq(actionSeq);
      return;
    }

    if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);

    // 1) 立刻收起旧气泡，让当前小狐狸做完整退场动作（缩回卡片后 / 向上拉绳 / 滑回边后）
    setBubbleReady(false);
    setPhase("exiting");

    const exitDurationMs = shownModeRef.current === "floating" ? 260 : 340;
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      // 2) 切换到新形态与新锚点，开始平滑入场
      setShownMode(stageMode);
      setShownAnchorEl(anchorEl);
      setShownSeq(actionSeq);
      setMountSeq((s) => s + 1);
      setPhase("entering");

      const enterDurationMs =
        stageMode === "rope_drop"
          ? 920
          : stageMode === "side_peek"
            ? 640
            : stageMode === "top_perch"
              ? 800
              : 420;

      // 3) 小狐狸在新位置真正探出头/落稳后，气泡带着指向箭头轻巧弹出！
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        setPhase("settled");
        setBubbleReady(true);
      }, enterDurationMs);
    }, exitDurationMs);
  }, [stageMode, anchorEl, actionSeq]);

  // 首次挂载时等待入场完成后弹出气泡（纳入 settleTimerRef 防止和首帧切形态竞态）
  useEffect(() => {
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      setPhase("settled");
      setBubbleReady(true);
    }, 820);
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, []);

  // 实时跟踪当前正在渲染的锚点元素位置（滚动、缩放、布局变化时严丝合缝贴边！）
  useEffect(() => {
    if (!shownAnchorEl) {
      setLiveRect(null);
      return;
    }

    let rafId = 0;
    const syncRect = () => {
      setLiveRect(readRect(shownAnchorEl));
    };
    const scheduleSync = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncRect();
      });
    };

    syncRect();
    window.addEventListener("scroll", scheduleSync, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", scheduleSync);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(scheduleSync);
      ro.observe(shownAnchorEl);
    }

    const t1 = window.setTimeout(syncRect, 60);
    const t2 = window.setTimeout(syncRect, 220);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleSync, { capture: true });
      window.removeEventListener("resize", scheduleSync);
      ro?.disconnect();
    };
  }, [shownAnchorEl, shownMode, shownSeq]);

  // 全局鼠标眼球追踪
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const refX = liveRect
        ? shownMode === "side_peek"
          ? liveRect.left - 40
          : shownMode === "top_perch"
            ? liveRect.left + liveRect.width * 0.5
            : posRef.current.x
        : posRef.current.x;
      const refY = liveRect
        ? shownMode === "top_perch"
          ? liveRect.top - 40
          : shownMode === "side_peek"
            ? liveRect.top + 110
            : posRef.current.y
        : posRef.current.y;
      const dx = e.clientX - refX;
      const dy = e.clientY - refY;
      const dist = Math.hypot(dx, dy) || 1;
      setEyeOffset({
        x: Math.max(-1, Math.min(1, dx / Math.max(140, dist))),
        y: Math.max(-1, Math.min(1, dy / Math.max(140, dist))),
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [liveRect, shownMode]);

  // floating 模式平滑迈步走位
  useEffect(() => {
    if (!targetPoint || targetPoint.seq === lastSeqRef.current) return;
    lastSeqRef.current = targetPoint.seq;
    targetRef.current = {
      x: targetPoint.x,
      y: Math.min(window.innerHeight - 188, Math.max(140, targetPoint.y)),
    };

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      const target = targetRef.current;
      if (!target) return;

      const dx = target.x - posRef.current.x;
      const dy = target.y - posRef.current.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 2.5) {
        posRef.current = { x: target.x, y: target.y };
        setPos({ x: target.x, y: target.y });
        setVx(0);
        setIsWalking(false);
        targetRef.current = null;
        return;
      }

      const factor = 1 - Math.exp(-6.5 * dt);
      const stepX = dx * factor;
      const stepY = dy * factor;
      const nextX = posRef.current.x + stepX;
      const nextY = posRef.current.y + stepY;

      posRef.current = { x: nextX, y: nextY };
      setPos({ x: nextX, y: nextY });
      setVx(stepX / Math.max(0.016, dt) / 60);
      if (Math.abs(dx) > 4) {
        setFacing(dx > 0 ? 1 : -1);
      }
      setIsWalking(dist > 14);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [targetPoint]);

  function handlePokeFox() {
    if (moodRef.current === "guard") {
      say("这段内容只有小队成员能看。", "guard", {
        speak: true,
        holdMs: null,
        stageMode: "floating",
      });
      return;
    }
    if (moodRef.current === "privacy") {
      say("慢慢填，只有你能看到自己的回答。", "privacy", {
        speak: true,
        holdMs: null,
        stageMode: shownModeRef.current,
        anchorEl: shownAnchorRef.current,
      });
      return;
    }
    setWaveTriggerSeq((s) => s + 1);
    setCopyablePhrase(null);
    setShowQuickBar((v) => !v);
    const line = POKE_LINES[Math.floor(Math.random() * POKE_LINES.length)];
    say(line, "welcome", {
      speak: false,
      stageMode: shownModeRef.current,
      anchorEl: shownAnchorRef.current,
    });
  }

  function handlePatFox() {
    setWaveTriggerSeq((s) => s + 1);
    setCopyablePhrase(null);
    const nextLine = PAT_LINES[patIdx % PAT_LINES.length];
    setPatIdx((n) => n + 1);
    say(nextLine, "care", {
      speak: false,
      stageMode: shownModeRef.current,
      anchorEl: shownAnchorRef.current,
    });
  }

  function handlePickChip(chip: QuickCompanionChip) {
    setWaveTriggerSeq((s) => s + 1);
    setCopyablePhrase(chip.phrase);
    setCopiedPhrase(false);
    say(`“${chip.phrase}”`, chip.mood, {
      speak: false,
      holdMs: null,
      stageMode: shownModeRef.current,
      anchorEl: shownAnchorRef.current,
    });
  }

  async function handleCopyPhrase() {
    if (!copyablePhrase) return;
    try {
      await navigator.clipboard.writeText(copyablePhrase);
      setCopiedPhrase(true);
      window.setTimeout(() => setCopiedPhrase(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  function setFoxMinimized(next: boolean) {
    setMinimized(next);
    try {
      window.sessionStorage.setItem(FOX_MINIMIZED_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }

  // 封面页 `/` 已有主视觉小雪狐，不再叠加重复浮窗
  if (!mounted || pathname === "/") return null;

  if (minimized) {
    return (
      <div className="pointer-events-none fixed right-2.5 bottom-[88px] z-[1050] flex max-w-[calc(100vw-24px)] items-end justify-end gap-2">
        {mobileToastText && (
          <button
            type="button"
            onClick={() => {
              setMobileToastText(null);
              setFoxMinimized(false);
            }}
            className="pointer-events-auto max-w-[230px] cursor-pointer rounded-2xl border border-[#D7C6AA] bg-[#FFFDF9]/96 px-3 py-2 text-left text-[11px] leading-snug text-[#3A2E25] shadow-[0_8px_22px_rgba(36,77,67,0.16)] backdrop-blur-md"
          >
            <span className="font-bold text-[#286A59]">知伴：</span>
            {mobileToastText}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setMobileToastText(null);
            setFoxMinimized(false);
          }}
          title="展开知伴小雪狐"
          aria-label="展开知伴小雪狐"
          className="pointer-events-auto relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#2E7D6F] bg-gradient-to-br from-[#FFFDF8] to-[#ECF6F1] p-0.5 shadow-[0_10px_26px_rgba(36,77,67,0.28)] ring-4 ring-[#2E7D6F]/20 backdrop-blur-md transition hover:scale-105 hover:ring-[#E07A5F]/35"
        >
          {/* 柔和呼吸光圈：不增大占屏体积，但第一眼醒目可辨 */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 rounded-full border-2 border-[#2E7D6F]/45 motion-safe:animate-ping"
            style={{ animationDuration: "2.8s" }}
          />
          <img
            src="/mascot/v7-poses/01_welcome.png"
            alt="知伴小雪狐"
            className="relative z-10 h-full w-full rounded-full object-cover object-top"
          />
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 z-20 flex h-3 w-3 items-center justify-center rounded-full bg-[#E07A5F] ring-2 ring-[#FFFDF8]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
          </span>
          <span
            aria-hidden="true"
            className="absolute -bottom-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#244D43] px-1.5 py-[1px] text-[9px] leading-tight font-bold tracking-wide text-[#FFFDF8] shadow-xs ring-1 ring-[#FFFDF8]"
          >
            知伴
          </span>
        </button>
      </div>
    );
  }

  const vw = viewport.w;
  const vh = viewport.h;

  // 手机窄屏（< 640px）展开时：底部导航正上方固定紧凑陪伴条，完整保留互动与话术复制能力
  if (vw < 640) {
    return (
      <div
        className="pointer-events-none fixed inset-x-3 bottom-[84px] z-[1050]"
        aria-live="polite"
      >
        <div className="pointer-events-auto rounded-2xl border border-[#D7C6AA] bg-[#FFFDF9]/98 p-3 shadow-[0_12px_30px_rgba(36,77,67,0.2)] backdrop-blur-md">
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              onClick={handlePatFox}
              aria-label="摸摸知伴小雪狐"
              className="h-11 w-11 shrink-0 cursor-pointer rounded-full border border-[#E5DCC9] bg-[#FAF4E8] p-0.5 transition active:scale-95"
            >
              <img
                src={
                  mood === "privacy"
                    ? "/mascot/v7-poses/02_privacy.png"
                    : mood === "guard"
                      ? "/mascot/v7-poses/guard/head.png?v4"
                      : "/mascot/v7-poses/01_welcome.png"
                }
                alt="知伴小雪狐"
                className="h-full w-full rounded-full object-cover object-top"
              />
            </button>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-[#3A2E25]">
                  知伴
                  {mood === "privacy"
                    ? " · 捂眼保密中"
                    : mood === "guard"
                      ? " · 锁门守卫中"
                      : ""}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowQuickBar((v) => !v)}
                    className={`inline-flex cursor-pointer items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                      showQuickBar
                        ? "border-[#2E7D6F] bg-[#E8F5F0] text-[#1F594A]"
                        : "border-[#E2D6C0] bg-[#FAF4E8] text-[#6D5C4B]"
                    }`}
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    互动
                  </button>
                  {canReplay && (
                    <button
                      type="button"
                      onClick={replayVoice}
                      title="朗读当前台词"
                      className="rounded-full p-1 text-[#6D5C4B] hover:bg-[#EFE6D6] cursor-pointer"
                    >
                      <Play className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleVoice}
                    title={voiceEnabled ? "静音" : "开启语音"}
                    className="rounded-full p-1 text-[#6D5C4B] hover:bg-[#EFE6D6] cursor-pointer"
                  >
                    {voiceEnabled ? (
                      <Volume2 className="h-3 w-3 text-[#2E7D6F]" />
                    ) : (
                      <VolumeX className="h-3 w-3 text-[#B5472E]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFoxMinimized(true)}
                    aria-label="收起知伴"
                    className="inline-flex items-center gap-0.5 rounded-full border border-[#E2D6C0] bg-[#FAF4E8] px-2 py-0.5 text-[10px] font-medium text-[#6D5C4B] cursor-pointer"
                  >
                    <Minus className="h-2.5 w-2.5" />
                    收起
                  </button>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#3A2E25]">{text}</p>

              {showQuickBar && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={handlePatFox}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E6D6BE] bg-[#FFF8EC] px-2.5 py-1 text-[10.5px] font-medium text-[#6C4B24]"
                  >
                    <Heart className="h-2.5 w-2.5 text-[#D96B4D]" />
                    摸摸头
                  </button>
                  {contextChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => handlePickChip(chip)}
                      className="cursor-pointer rounded-full border border-[#D4E3DC] bg-[#F1F8F5] px-2.5 py-1 text-[10.5px] font-medium text-[#215548]"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}

              {copyablePhrase && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6DAC4] bg-[#FAF5EA] px-2.5 py-1.5 text-[11px] text-[#5C4B3B]">
                  <span className="truncate">{copyablePhrase}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyPhrase()}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#244D43] px-2.5 py-0.5 text-[10px] font-semibold text-white"
                  >
                    {copiedPhrase ? (
                      <>
                        <Check className="h-2.5 w-2.5" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="h-2.5 w-2.5" />
                        复制话术
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }
  const topPerchSize = vw < 540 ? 118 : 166;
  let bubbleWidth = Math.min(vw >= 640 ? 286 : 268, Math.max(216, vw - 28));
  const isExiting = phase === "exiting";

  // 确定当前有效渲染模式（窄屏防裁切自动降级）
  let effectiveMode = shownMode;
  const rectVisible =
    liveRect !== null && liveRect.bottom > 70 && liveRect.top < vh - 40;

  if (effectiveMode === "side_peek") {
    if (!rectVisible || liveRect!.left < 118) {
      // 窄屏/手机端左侧放不下探头时，柔和退回右下角浮窗，绝不压住表单上方的进度条卡片
      effectiveMode = "floating";
    }
  } else if (effectiveMode === "top_perch") {
    if (!rectVisible || liveRect!.top < 72) {
      effectiveMode = "floating";
    }
  } else if (effectiveMode === "button_sit") {
    if (!rectVisible || liveRect!.top < 84 || liveRect!.top > vh - 30) {
      effectiveMode = "floating";
    }
  }

  // 各形态精确坐标（侧边探头默认贴近表单中段“趣味玩法偏好题”一侧，同时保证上方气泡永不撞顶挤到耳尖）
  const sidePeekCenterY = liveRect
    ? Math.min(
        vh - 115,
        Math.max(228, liveRect.top + Math.min(liveRect.height * 0.46, 310))
      )
    : 280;

  const topPerchCenterX = liveRect
    ? vw < 540
      ? Math.min(vw - topPerchSize * 0.5 - 4, liveRect.right - topPerchSize * 0.54)
      : liveRect.width > 380
        ? liveRect.right - 122
        : liveRect.left + liveRect.width * 0.5
    : vw / 2;

  const ropeAnchorX = liveRect
    ? Math.min(vw - 92, liveRect.right + 108)
    : Math.max(140, vw - 140);
  const ropeTargetY = liveRect
    ? Math.min(vh - 160, Math.max(178, liveRect.top + 108))
    : 210;

  const btnFoxLeft = liveRect
    ? Math.min(
        vw - BUTTON_FOX_SIZE - 8,
        Math.max(8, liveRect.right - BUTTON_FOX_SIZE - 6)
      )
    : vw - 120;
  const btnFoxTop = liveRect ? liveRect.top - BUTTON_FOX_SIZE + 12 : vh - 140;

  // === 计算紧跟小狐狸脑袋的同步气泡位置 + 漫画尖角箭头方向 ===
  let bubbleLeft = Math.max(
    12,
    Math.min(vw - bubbleWidth - 12, pos.x - bubbleWidth / 2)
  );
  const showBelowDefault = pos.y < 252;
  let bubbleTop = showBelowDefault
    ? Math.min(vh - 132, pos.y + FOX_BOX_SIZE / 2 + 16)
    : Math.max(12, pos.y - FOX_BOX_SIZE / 2 - 140);
  let pointerSide: PointerSide = showBelowDefault ? "top" : "bottom";

  let foxHeadX = pos.x;
  let foxHeadY = pos.y - 30;

  if (effectiveMode === "side_peek" && liveRect) {
    foxHeadX = liveRect.left - 50;
    foxHeadY = sidePeekCenterY - 26;
    // 紧挨左侧探头小狐狸正上方并留出清爽呼吸间距，尖角朝下直指探出的小脑袋，绝不碰耳尖也不盖住右侧卡片！
    const idealLeft = liveRect.left - bubbleWidth - 10;
    bubbleLeft = idealLeft >= 12 ? idealLeft : 12;
    bubbleTop = Math.max(12, sidePeekCenterY - 204);
    pointerSide = "bottom";
  } else if (effectiveMode === "top_perch" && liveRect) {
    const foxHalf = topPerchSize * 0.5;
    foxHeadX = topPerchCenterX;
    foxHeadY = liveRect.top - Math.round(topPerchSize * 0.28);
    // 紧挨顶部趴边小狐狸右侧（宽屏）或左侧，窄屏自动收缩气泡宽度避免被帽檐/耳朵遮住收起按钮
    if (topPerchCenterX + foxHalf + 8 + bubbleWidth + 12 <= vw) {
      bubbleLeft = topPerchCenterX + foxHalf + 8;
      bubbleTop = Math.max(12, liveRect.top - 92);
      pointerSide = "left";
    } else if (topPerchCenterX - foxHalf - 10 - bubbleWidth >= 12) {
      bubbleLeft = topPerchCenterX - foxHalf - 10 - bubbleWidth;
      bubbleTop = Math.max(12, liveRect.top - 92);
      pointerSide = "right";
    } else {
      bubbleLeft = 10;
      bubbleWidth = Math.max(
        186,
        Math.min(282, Math.floor(topPerchCenterX - foxHalf - 12 - bubbleLeft))
      );
      bubbleTop = Math.max(10, liveRect.top - 88);
      pointerSide = "right";
    }
  } else if (effectiveMode === "button_sit" && liveRect) {
    foxHeadX = btnFoxLeft + BUTTON_FOX_SIZE * 0.5;
    foxHeadY = btnFoxTop + 34;
    if (liveRect.right + 22 + bubbleWidth + 12 <= vw) {
      bubbleLeft = liveRect.right + 22;
      bubbleTop = Math.min(vh - 135, Math.max(16, btnFoxTop - 6));
      pointerSide = "left";
    } else {
      bubbleLeft = Math.max(12, btnFoxLeft - bubbleWidth - 14);
      bubbleTop = Math.max(12, btnFoxTop - 10);
      pointerSide = "right";
    }
  } else if (effectiveMode === "rope_drop") {
    foxHeadX = ropeAnchorX;
    foxHeadY = ropeTargetY;
    bubbleLeft = Math.max(
      12,
      Math.min(vw - bubbleWidth - 12, ropeAnchorX - bubbleWidth / 2)
    );
    bubbleTop = Math.min(vh - 128, ropeTargetY + 104);
    pointerSide = "top";
  }

  const pointerOffsetX = Math.max(
    20,
    Math.min(bubbleWidth - 20, Math.round(foxHeadX - bubbleLeft))
  );
  const pointerOffsetY = Math.max(
    18,
    Math.min(64, Math.round(foxHeadY - bubbleTop))
  );

  const showBubbleNow = bubbleReady && !isExiting;

  // 根据当前所处位置与情绪显示状态小标签（原地捂眼时优先显示「捂眼保密中」）
  const statusBadge =
    mood === "privacy"
      ? { label: "捂眼保密中", bg: "bg-[#F6ECE4]", text: "text-[#8C5332]" }
      : mood === "guard"
        ? { label: "锁门守卫中", bg: "bg-[#FCEAE4]", text: "text-[#B5472E]" }
        : effectiveMode === "side_peek"
          ? { label: "悄悄瞧一眼", bg: "bg-[#E8F5F0]", text: "text-[#256C5F]" }
          : effectiveMode === "top_perch"
            ? { label: "趴边陪着你", bg: "bg-[#F4EFE4]", text: "text-[#6D563F]" }
            : effectiveMode === "rope_drop"
              ? { label: "拉绳空降啦", bg: "bg-[#FCEEE7]", text: "text-[#B65636]" }
              : effectiveMode === "button_sit"
                ? { label: "等你点出发", bg: "bg-[#FDF3DF]", text: "text-[#9A6222]" }
                : mood === "thinking"
                  ? { label: "认真权衡中", bg: "bg-[#EBF4F2]", text: "text-[#2E7D6F]" }
                  : mood === "care"
                    ? {
                        label: pathname.startsWith("/start") ? "贴心提醒" : "协调方案中",
                        bg: "bg-[#FCEEE7]",
                        text: "text-[#B65636]",
                      }
                    : mood === "present"
                      ? { label: "方案已备好", bg: "bg-[#FEF3DF]", text: "text-[#A0611B]" }
                      : { label: "在线陪伴", bg: "bg-[#E8F5F0]", text: "text-[#256C5F]" };

  const pointerBg =
    pointerSide === "bottom"
      ? "bg-[#FBF4E7]"
      : pointerSide === "top"
        ? "bg-[#FFFDF9]"
        : "bg-[#FDF8EE]";

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
      aria-live="polite"
    >
      {/* 治愈绘本风漫画气泡框：软萌双层暖羊皮纸质感 + 小爪印徽章 + 动态心境标 + 精准漫画尖角 */}
      <motion.div
        initial={false}
        animate={{
          opacity: showBubbleNow ? 1 : 0,
          scale: showBubbleNow ? 1 : 0.86,
          y: showBubbleNow ? 0 : pointerSide === "top" ? -8 : 8,
        }}
        transition={{ type: "spring", stiffness: 360, damping: 24 }}
        style={{
          left: bubbleLeft,
          top: bubbleTop,
          width: bubbleWidth,
          pointerEvents: showBubbleNow ? "auto" : "none",
        }}
        className="absolute z-20 rounded-[22px] border-[1.5px] border-[#D7C6AA] bg-gradient-to-b from-[#FFFDF9] via-[#FDF8EE] to-[#FBF4E7] p-3 shadow-[0_10px_24px_-6px_rgba(74,52,38,0.16),0_2px_6px_rgba(74,52,38,0.06)]"
      >
        {/* 内层细虚线手账缝边装饰 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[4px] rounded-[18px] border border-dashed border-[#E6DAC4]/85"
        />

        {/* 漫画尖角指示箭头（按实时像素坐标精准指向小狐狸脑袋） */}
        {pointerSide === "bottom" && (
          <span
            aria-hidden="true"
            style={{ left: pointerOffsetX - 7 }}
            className={`absolute -bottom-[8px] h-3.5 w-3.5 rotate-45 rounded-br-[3px] border-r-[1.5px] border-b-[1.5px] border-[#D7C6AA] ${pointerBg}`}
          />
        )}
        {pointerSide === "top" && (
          <span
            aria-hidden="true"
            style={{ left: pointerOffsetX - 7 }}
            className={`absolute -top-[8px] h-3.5 w-3.5 rotate-45 rounded-tl-[3px] border-l-[1.5px] border-t-[1.5px] border-[#D7C6AA] ${pointerBg}`}
          />
        )}
        {pointerSide === "left" && (
          <span
            aria-hidden="true"
            style={{ top: pointerOffsetY - 7 }}
            className={`absolute -left-[8px] h-3.5 w-3.5 rotate-45 rounded-bl-[3px] border-l-[1.5px] border-b-[1.5px] border-[#D7C6AA] ${pointerBg}`}
          />
        )}
        {pointerSide === "right" && (
          <span
            aria-hidden="true"
            style={{ top: pointerOffsetY - 7 }}
            className={`absolute -right-[8px] h-3.5 w-3.5 rotate-45 rounded-tr-[3px] border-r-[1.5px] border-t-[1.5px] border-[#D7C6AA] ${pointerBg}`}
          />
        )}

        <div className="relative z-10 flex items-center justify-between gap-1.5 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {/* 手绘小雪狐爪印徽章 */}
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E6F3EE] border border-[#C6E2D9]">
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="4.5" cy="5.5" r="1.5" fill="#2E7D6F" />
                <circle cx="8" cy="4.2" r="1.55" fill="#2E7D6F" />
                <circle cx="11.5" cy="5.5" r="1.5" fill="#2E7D6F" />
                <path
                  d="M4.6 10.6C4.6 8.8 6.1 7.6 8 7.6C9.9 7.6 11.4 8.8 11.4 10.6C11.4 11.9 10.3 12.6 8 12.6C5.7 12.6 4.6 11.9 4.6 10.6Z"
                  fill="#E07A5F"
                />
              </svg>
            </span>
            <span className="shrink-0 whitespace-nowrap text-[11.5px] font-bold tracking-tight text-[#3A2E25]">
              知伴
            </span>
            {bubbleWidth >= 278 &&
              (mood === "privacy" ||
                mood === "guard" ||
                (!canReplay && voiceConfigured)) && (
                <span
                  className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold leading-none ${statusBadge.bg} ${statusBadge.text}`}
                >
                  {statusBadge.label}
                </span>
              )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isSpeaking && (
              <span
                aria-hidden="true"
                className="inline-flex items-end gap-[2px] h-3 px-0.5"
              >
                <span className="w-[2px] h-2 rounded-full bg-[#E07A5F] animate-bounce" />
                <span className="w-[2px] h-3 rounded-full bg-[#2E7D6F] animate-bounce [animation-delay:120ms]" />
                <span className="w-[2px] h-1.5 rounded-full bg-[#E07A5F] animate-bounce [animation-delay:240ms]" />
              </span>
            )}
            {!voiceConfigured && (
              <button
                type="button"
                onClick={() => setShowVoiceHint((v) => !v)}
                title="如何接入 10 岁男童自然音色"
                className="inline-flex items-center gap-0.5 rounded-full border border-[#F0D49C] bg-[#FEF6E2] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#9A6222] hover:bg-[#FDECC4] cursor-pointer transition"
              >
                <Info className="h-2.5 w-2.5" />
                童声
              </button>
            )}
            <button
              type="button"
              onClick={replayVoice}
              disabled={!canReplay}
              hidden={!canReplay}
              title="朗读当前台词"
              className="rounded-full p-1 text-[#6D5C4B] hover:bg-[#EFE6D6] hover:text-[#3A2E25] cursor-pointer transition"
            >
              <Play className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={toggleVoice}
              title={voiceEnabled ? "静音" : "开启语音"}
              className="rounded-full p-1 text-[#6D5C4B] hover:bg-[#EFE6D6] hover:text-[#3A2E25] cursor-pointer transition"
            >
              {voiceEnabled ? (
                <Volume2 className="h-3 w-3 text-[#2E7D6F]" />
              ) : (
                <VolumeX className="h-3 w-3 text-[#B5472E]" />
              )}
            </button>
            {mood !== "guard" && mood !== "privacy" && (
              <button
                type="button"
                onClick={() => setShowQuickBar((v) => !v)}
                aria-expanded={showQuickBar}
                title="和知伴轻量互动或获取高情商话术"
                className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold cursor-pointer transition ${
                  showQuickBar
                    ? "border-[#244D43] bg-[#244D43] text-white"
                    : "border-[#CFE0D7] bg-[#ECF5F0] text-[#1E5648] hover:bg-[#DFEEE6]"
                }`}
              >
                <Sparkles className="h-2.5 w-2.5" />
                互动
              </button>
            )}
            <button
              type="button"
              onClick={() => setFoxMinimized(true)}
              title="收起知伴"
              aria-label="收起知伴"
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-[#E2D6C0] bg-[#FAF4E8] px-1.5 py-0.5 text-[9.5px] font-medium text-[#6D5C4B] hover:bg-[#EFE6D6] hover:text-[#2F251D] cursor-pointer transition"
            >
              <Minus className="h-2.5 w-2.5" />
              收起
            </button>
          </div>
        </div>

        <p className="relative z-10 text-[12px] leading-[1.6] text-[#3A2E25] line-clamp-4 pr-1">
          {text}
        </p>

        {copyablePhrase && mood !== "guard" && mood !== "privacy" && (
          <div className="relative z-10 mt-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#7D6C5B]">
              可直接发群里的现成话术
            </span>
            <button
              type="button"
              onClick={() => void handleCopyPhrase()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D4E0D8] bg-[#EEF6F2] px-2 py-0.5 text-[10px] font-semibold text-[#1E5446] transition hover:bg-[#DFF0E8]"
            >
              {copiedPhrase ? (
                <Check className="h-2.5 w-2.5" />
              ) : (
                <Copy className="h-2.5 w-2.5" />
              )}
              {copiedPhrase ? "已复制" : "复制话术"}
            </button>
          </div>
        )}

        {showQuickBar && mood !== "guard" && mood !== "privacy" && (
          <div className="relative z-10 mt-2 flex flex-wrap items-center gap-1 border-t border-dashed border-[#E6DAC5] pt-2">
            <button
              type="button"
              onClick={handlePatFox}
              className="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-[#F0D3C4] bg-[#FDF1EA] px-2 py-0.5 text-[10px] font-medium text-[#A8492C] transition hover:bg-[#F9E3D7]"
            >
              <Heart className="h-2.5 w-2.5" />
              摸摸头
            </button>
            {contextChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => handlePickChip(chip)}
                className="cursor-pointer rounded-full border border-[#DFD5C2] bg-white px-2 py-0.5 text-[10px] font-medium text-[#3C4B44] transition hover:border-[#244D43]/40 hover:bg-[#EEF6F2] hover:text-[#1E4F42]"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {/* 右下角极轻巧的手账小闪星装饰 */}
        <svg
          width="10"
          height="10"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 bottom-2 opacity-65"
        >
          <path
            d="M6 1L7.1 4.9L11 6L7.1 7.1L6 11L4.9 7.1L1 6L4.9 4.9L6 1Z"
            fill="#E2B25B"
          />
        </svg>

        {showVoiceHint && !voiceConfigured && (
          <div className="relative z-10 mt-2 rounded-xl bg-[#FFFDF8] border border-[#E6DAC4] p-2 text-[11px] leading-relaxed text-[#6D5C4B]">
            已就绪 CosyVoice2 / Fish Audio 接口。将 10 岁男孩音色 URI 与密钥写入{" "}
            <code className="font-mono text-[#3A2E25]">app/.env.local</code>{" "}
            即可发声（详见 docs/RIVE_LIVE2D_AND_VOICE_SETUP.md）。
          </div>
        )}

        {autoplayBlocked && voiceEnabled && voiceConfigured && (
          <button
            type="button"
            onClick={replayVoice}
            className="relative z-10 mt-1.5 w-full rounded-xl bg-[#E8F5F0] px-2 py-1 text-[11px] font-semibold text-[#2E7D6F] hover:bg-[#D8EDE6] cursor-pointer transition"
          >
            点此听知伴开口
          </button>
        )}
      </motion.div>

      {/* === 形态 ①：卡片左侧·斜身半身探头（仅换形态/锚点时挂载，原地切捂眼绝不重播入场！） === */}
      {effectiveMode === "side_peek" && liveRect && (
        <SidePeekFox
          key={`peek-${mountSeq}`}
          cardLeft={liveRect.left}
          centerY={sidePeekCenterY}
          eyeOffset={eyeOffset}
          privacy={mood === "privacy"}
          exiting={isExiting}
          onClick={handlePokeFox}
        />
      )}

      {/* === 形态 ②：卡片顶部·半露脑袋到眼睛趴边（原地切捂眼绝不重播入场！） === */}
      {effectiveMode === "top_perch" && liveRect && (
        <TopPerchFox
          key={`perch-${mountSeq}`}
          centerX={topPerchCenterX}
          cardTop={liveRect.top}
          size={topPerchSize}
          eyeOffset={eyeOffset}
          privacy={mood === "privacy"}
          exiting={isExiting}
          onClick={handlePokeFox}
        />
      )}

      {/* === 形态 ⑤：蹲坐主按钮上方晃尾等出发 === */}
      {effectiveMode === "button_sit" && liveRect && (
        <motion.div
          role="button"
          tabIndex={0}
          aria-label="知伴正蹲在主按钮上等你出发"
          onClick={handlePokeFox}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") handlePokeFox();
          }}
          initial={{ y: -22, scale: 0.82, opacity: 0 }}
          animate={
            isExiting
              ? { y: -18, scale: 0.82, opacity: 0 }
              : {
                  y: buttonHovered ? -6 : 0,
                  scale: buttonHovered ? 1.07 : 1,
                  rotate: buttonHovered ? -3 : 0,
                  opacity: 1,
                }
          }
          transition={
            isExiting
              ? { duration: 0.24, ease: "easeIn" }
              : { type: "spring", stiffness: 280, damping: 18 }
          }
          style={{
            left: btnFoxLeft,
            top: btnFoxTop,
            width: BUTTON_FOX_SIZE,
            height: BUTTON_FOX_SIZE,
          }}
          className="pointer-events-auto absolute z-30 flex items-center justify-center cursor-pointer"
        >
          <PixiZhihanRig
            mood={buttonHovered ? "welcome" : "idle"}
            actionSeq={buttonHovered ? shownSeq + 1 : shownSeq}
            eyeOffset={eyeOffset}
            isSpeaking={isSpeaking}
            mouthOpen={mouthOpen}
            size={BUTTON_FOX_SIZE}
          />
        </motion.div>
      )}

      {/* === 形态 ⑥：页面顶部·抓复古挂绳空降登场 === */}
      {effectiveMode === "rope_drop" && (
        <RopeDropFox
          key={`rope-${shownSeq}`}
          anchorX={ropeAnchorX}
          targetY={ropeTargetY}
          exiting={isExiting}
          onClick={handlePokeFox}
        />
      )}

      {/* === 常规全身大动作形态（独立交互区与缩小按钮并列，无非法 button 嵌套！） === */}
      {effectiveMode === "floating" && (
        <motion.div
          initial={{ x: -42, scale: 0.88, opacity: 0 }}
          animate={
            isExiting
              ? { x: -46, scale: 0.86, opacity: 0 }
              : { x: 0, scale: 1, opacity: 1 }
          }
          transition={
            isExiting
              ? { duration: 0.24, ease: "easeIn" }
              : { duration: 0.36, ease: "easeOut" }
          }
          style={{
            left: pos.x - FOX_BOX_SIZE / 2,
            top: pos.y - FOX_BOX_SIZE / 2,
            width: FOX_BOX_SIZE,
            height: FOX_BOX_SIZE,
          }}
          className="pointer-events-auto absolute z-10 flex items-center justify-center"
        >
          <div
            role="button"
            tabIndex={0}
            aria-label="知伴小雪狐（点击打招呼）"
            onClick={handlePokeFox}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") handlePokeFox();
            }}
            className="flex h-full w-full cursor-pointer items-center justify-center"
          >
            <PixiZhihanRig
              mood={mood}
              actionSeq={shownSeq}
              facing={facing}
              vx={vx}
              eyeOffset={eyeOffset}
              isSpeaking={isSpeaking}
              mouthOpen={mouthOpen}
              isWalking={isWalking}
              size={FOX_BOX_SIZE}
            />
          </div>
          <button
            type="button"
            onClick={() => setFoxMinimized(true)}
            title="缩小知伴"
            aria-label="缩小知伴"
            className="absolute top-2 right-2 z-20 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-[#DED4C2] bg-[#FFFDF8]/92 text-[#6D5C4B] shadow-xs backdrop-blur-xs transition hover:bg-[#EFE6D6] hover:text-[#2F251D]"
          >
            <Minus className="h-3 w-3" />
          </button>
        </motion.div>
      )}
    </div>
  );
}
