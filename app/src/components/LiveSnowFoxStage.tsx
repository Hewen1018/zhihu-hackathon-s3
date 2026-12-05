"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Info, Play, Volume2, VolumeX } from "lucide-react";
import {
  useFoxCompanion,
  type FoxStageMode,
} from "@/components/FoxCompanionProvider";
import { PixiZhihanRig } from "@/components/PixiZhihanRig";
import { RiveMascotCanvas } from "@/components/RiveMascotCanvas";
import {
  RopeDropFox,
  SidePeekFox,
  TopPerchFox,
} from "@/components/FoxStageOverlayPoses";

const FOX_BOX_SIZE = 172;
const BUTTON_FOX_SIZE = 92;

const POKE_LINES = [
  "我在。想商量哪一段？",
  "想换个走法吗？",
  "哪一站最想留？可以先从那儿排。",
];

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
  const [hasRive, setHasRive] = useState(false);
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

  // 初始化视口 + Rive 检测
  useEffect(() => {
    setMounted(true);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });
    const init = {
      x: Math.max(88, vw - 110),
      y: Math.max(180, vh - 120),
    };
    posRef.current = init;
    setPos(init);

    fetch("/mascot/zhihan.riv", { method: "HEAD" })
      .then((res) => {
        if (res.ok) setHasRive(true);
      })
      .catch(() => {});

    const onResize = () => {
      const nvw = window.innerWidth;
      const nvh = window.innerHeight;
      setViewport({ w: nvw, h: nvh });
      const clamped = {
        x: Math.min(nvw - 76, Math.max(76, posRef.current.x)),
        y: Math.min(nvh - 80, Math.max(140, posRef.current.y)),
      };
      posRef.current = clamped;
      setPos(clamped);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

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
    targetRef.current = { x: targetPoint.x, y: targetPoint.y };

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
    const line = POKE_LINES[Math.floor(Math.random() * POKE_LINES.length)];
    say(line, "welcome", { speak: true, stageMode: "floating" });
  }

  if (!mounted) return null;

  const vw = viewport.w;
  const vh = viewport.h;
  const bubbleWidth = 264;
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
    ? liveRect.width > 380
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
    foxHeadX = topPerchCenterX;
    foxHeadY = liveRect.top - 48;
    // 紧挨顶部趴边小狐狸右侧（宽屏）或左侧，尖角横向直指小狐狸脑袋！
    if (topPerchCenterX + 86 + bubbleWidth + 12 <= vw) {
      bubbleLeft = topPerchCenterX + 82;
      bubbleTop = Math.max(12, liveRect.top - 92);
      pointerSide = "left";
    } else if (topPerchCenterX - 86 - bubbleWidth >= 12) {
      bubbleLeft = topPerchCenterX - 82 - bubbleWidth;
      bubbleTop = Math.max(12, liveRect.top - 92);
      pointerSide = "right";
    } else {
      bubbleLeft = Math.max(12, Math.min(vw - bubbleWidth - 12, liveRect.left + 8));
      bubbleTop = Math.max(10, liveRect.top - 110);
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
                    ? { label: "协调方案中", bg: "bg-[#FCEEE7]", text: "text-[#B65636]" }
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
            <span className="text-[11.5px] font-bold tracking-tight text-[#3A2E25]">
              知伴
            </span>
            <span
              className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold leading-none ${statusBadge.bg} ${statusBadge.text}`}
            >
              {statusBadge.label}
            </span>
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
          </div>
        </div>

        <p className="relative z-10 text-[12px] leading-[1.6] text-[#3A2E25] line-clamp-3 pr-1">
          {text}
        </p>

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

      {/* === 常规全身大动作形态（从卡片侧边顺滑滑出/退场缩回，告别瞬移！） === */}
      {effectiveMode === "floating" && (
        <motion.div
          role="button"
          tabIndex={0}
          aria-label="知伴小雪狐（点击打招呼）"
          onClick={handlePokeFox}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") handlePokeFox();
          }}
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
          className="pointer-events-auto absolute z-10 flex items-center justify-center cursor-pointer"
        >
          {hasRive ? (
            <RiveMascotCanvas
              mood={mood}
              isSpeaking={isSpeaking}
              isWalking={isWalking}
              eyeOffset={eyeOffset}
              waveTriggerSeq={waveTriggerSeq}
              size={FOX_BOX_SIZE}
            />
          ) : (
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
          )}
        </motion.div>
      )}
    </div>
  );
}
