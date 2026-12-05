"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { foxVoice } from "@/lib/foxVoice";
import type { FoxMood } from "@/lib/types";

export type FoxStageMode =
  | "floating"
  | "side_peek"
  | "top_perch"
  | "button_sit"
  | "rope_drop";

export interface TargetPoint {
  x: number;
  y: number;
  seq: number;
}

interface SayOptions {
  speak?: boolean;
  targetRect?: DOMRect | null;
  holdMs?: number | null;
  stageMode?: FoxStageMode;
  anchorEl?: HTMLElement | null;
}

interface StageActionOptions {
  mode: FoxStageMode;
  el?: HTMLElement | null;
  mood?: FoxMood;
  text?: string;
  speak?: boolean;
  holdMs?: number | null;
  afterDropMode?: FoxStageMode;
  afterDropEl?: HTMLElement | null;
}

interface FoxCompanionContextValue {
  mood: FoxMood;
  stageMode: FoxStageMode;
  anchorEl: HTMLElement | null;
  buttonHovered: boolean;
  actionSeq: number;
  text: string;
  isSpeaking: boolean;
  mouthOpen: number;
  voiceEnabled: boolean;
  voiceConfigured: boolean;
  autoplayBlocked: boolean;
  targetPoint: TargetPoint | null;
  setMood: (mood: FoxMood, holdMs?: number | null) => void;
  setButtonHovered: (hovered: boolean) => void;
  stageAt: (opts: StageActionOptions) => void;
  say: (text: string, mood?: FoxMood, opts?: SayOptions) => void;
  moveToElement: (
    el: HTMLElement | null,
    mood?: FoxMood,
    text?: string,
    speak?: boolean,
    holdMs?: number | null
  ) => void;
  toggleVoice: () => void;
  canReplay: boolean;
  replayVoice: () => void;
}

const FoxCompanionContext = createContext<FoxCompanionContextValue | null>(
  null
);

function getDefaultHoldMs(m: FoxMood): number | null {
  switch (m) {
    case "welcome":
      return 4600;
    case "present":
      return 4400;
    case "care":
      return 6400;
    case "privacy":
      return null;
    case "guard":
      return null;
    case "thinking":
      return null;
    default:
      return null;
  }
}

function computeAnchorFromRect(rect: DOMRect): { x: number; y: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const minRightCenter = rect.right + 148;
  if (minRightCenter + 136 <= vw) {
    return {
      x: Math.min(vw - 140, minRightCenter),
      y: Math.min(vh - 110, Math.max(150, rect.top + 80)),
    };
  }
  const maxLeftCenter = rect.left - 148;
  if (maxLeftCenter >= 140) {
    return {
      x: maxLeftCenter,
      y: Math.min(vh - 110, Math.max(150, rect.top + 80)),
    };
  }
  return {
    x: Math.max(140, vw - 144),
    y: Math.max(180, vh - 110),
  };
}

export function FoxCompanionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mood, setMoodState] = useState<FoxMood>("welcome");
  const [stageMode, setStageMode] = useState<FoxStageMode>("floating");
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [buttonHovered, setButtonHovered] = useState<boolean>(false);
  const [actionSeq, setActionSeq] = useState<number>(1);
  const [text, setText] = useState<string>(
    "你好，我是知伴。这次打算去哪儿？"
  );
  const [spokenLine, setSpokenLine] = useState<string | null>("你好，我是知伴。这次打算去哪儿？");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceConfigured, setVoiceConfigured] = useState(true);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [targetPoint, setTargetPoint] = useState<TargetPoint | null>(null);

  const seqRef = useRef(0);
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const stageModeRef = useRef(stageMode);
  stageModeRef.current = stageMode;
  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;
  const settleTimerRef = useRef<number | null>(null);
  const dropTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (dropTimerRef.current !== null) {
      window.clearTimeout(dropTimerRef.current);
      dropTimerRef.current = null;
    }
  }, []);

  const applyMoodWithChoreography = useCallback(
    (nextMood: FoxMood, holdMsOverride?: number | null) => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      setMoodState(nextMood);
      setActionSeq((s) => s + 1);

      const holdMs =
        holdMsOverride !== undefined
          ? holdMsOverride
          : getDefaultHoldMs(nextMood);

      if (holdMs && holdMs > 0) {
        settleTimerRef.current = window.setTimeout(() => {
          settleTimerRef.current = null;
          setMoodState((curr) => (curr === nextMood ? "idle" : curr));
        }, holdMs);
      }
    },
    []
  );

  useEffect(() => {
    try {
      const enabled = localStorage.getItem("synctrip.voice") === "on";
      voiceEnabledRef.current = enabled;
      setVoiceEnabled(enabled);
    } catch {}
    fetch("/api/tts")
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => {
        if (typeof d.configured === "boolean") {
          setVoiceConfigured(d.configured);
        }
      })
      .catch(() => {});
  }, []);

  const triggerSpeak = useCallback((spokenText: string, spokenMood: FoxMood) => {
    if (!voiceEnabledRef.current) return;
    void foxVoice.speak(spokenText, spokenMood, {
      onStart: () => {
        setAutoplayBlocked(false);
        setIsSpeaking(true);
      },
      onAmplitude: (amp) => {
        setMouthOpen(amp);
      },
      onEnd: () => {
        setIsSpeaking(false);
        setMouthOpen(0);
      },
      onAutoplayBlocked: () => {
        setAutoplayBlocked(true);
        setIsSpeaking(false);
        setMouthOpen(0);
      },
      onUnconfigured: () => {
        setVoiceConfigured(false);
      },
    });
  }, []);

  const stageAt = useCallback(
    (opts: StageActionOptions) => {
      clearTimers();
      setStageMode(opts.mode);
      setAnchorEl(opts.el ?? null);
      setActionSeq((s) => s + 1);

      const nextMood = opts.mood ?? (opts.mode === "floating" ? moodRef.current : "idle");
      if (opts.mood) {
        applyMoodWithChoreography(opts.mood, opts.holdMs);
      } else {
        setMoodState(nextMood);
      }

      if (opts.text) { setText(opts.text); setSpokenLine(opts.speak ? opts.text : null); }

      if (opts.mode === "floating" && opts.el && typeof window !== "undefined") {
        const pt = computeAnchorFromRect(opts.el.getBoundingClientRect());
        seqRef.current += 1;
        setTargetPoint({ ...pt, seq: seqRef.current });
      }

      // ⑥ 拉绳空降：2.7 秒荡绳出场后自动轻巧落位到后续自然姿态！
      if (opts.mode === "rope_drop") {
        const nextAfterMode = opts.afterDropMode ?? "top_perch";
        const nextAfterEl = opts.afterDropEl ?? opts.el ?? null;
        dropTimerRef.current = window.setTimeout(() => {
          dropTimerRef.current = null;
          setStageMode((curr) => (curr === "rope_drop" ? nextAfterMode : curr));
          if (nextAfterEl) {
            setAnchorEl(nextAfterEl);
            if (nextAfterMode === "floating" && typeof window !== "undefined") {
              const pt = computeAnchorFromRect(nextAfterEl.getBoundingClientRect());
              seqRef.current += 1;
              setTargetPoint({ ...pt, seq: seqRef.current });
            }
          }
        }, 2700);
      }

      if (opts.speak && opts.text) {
        triggerSpeak(opts.text, nextMood);
      }
    },
    [clearTimers, applyMoodWithChoreography, triggerSpeak]
  );

  const say = useCallback(
    (nextText: string, nextMood?: FoxMood, opts: SayOptions = {}) => {
      if (dropTimerRef.current !== null) {
        window.clearTimeout(dropTimerRef.current);
        dropTimerRef.current = null;
      }
      const m = nextMood ?? moodRef.current;
      const nextStage = opts.stageMode ?? "floating";
      setStageMode(nextStage);
      if (opts.anchorEl !== undefined) {
        setAnchorEl(opts.anchorEl);
      }
      applyMoodWithChoreography(m, opts.holdMs);
      setText(nextText);
      setSpokenLine(opts.speak ? nextText : null);

      if (nextStage === "floating" && opts.targetRect && typeof window !== "undefined") {
        const pt = computeAnchorFromRect(opts.targetRect);
        seqRef.current += 1;
        setTargetPoint({ ...pt, seq: seqRef.current });
      }

      if (opts.speak === true) {
        triggerSpeak(nextText, m);
      }
    },
    [applyMoodWithChoreography, triggerSpeak]
  );

  const moveToElement = useCallback(
    (
      el: HTMLElement | null,
      nextMood?: FoxMood,
      nextText?: string,
      speak = false,
      holdMs?: number | null
    ) => {
      if (dropTimerRef.current !== null) {
        window.clearTimeout(dropTimerRef.current);
        dropTimerRef.current = null;
      }
      setStageMode("floating");
      setAnchorEl(el);
      const m = nextMood ?? moodRef.current;
      if (nextMood) {
        applyMoodWithChoreography(nextMood, holdMs);
      }
      if (nextText) { setText(nextText); setSpokenLine(speak ? nextText : null); }
      if (el && typeof window !== "undefined") {
        const pt = computeAnchorFromRect(el.getBoundingClientRect());
        seqRef.current += 1;
        setTargetPoint({ ...pt, seq: seqRef.current });
      }
      if (speak && nextText) {
        triggerSpeak(nextText, m);
      }
    },
    [applyMoodWithChoreography, triggerSpeak]
  );

  const toggleVoice = useCallback(() => {
    const next = !voiceEnabledRef.current;
    if (next) foxVoice.preparePlayback();
    voiceEnabledRef.current = next;
    setVoiceEnabled(next);
    try { localStorage.setItem("synctrip.voice", next ? "on" : "off"); } catch {}
    setAutoplayBlocked(false);
    if (next) {
      triggerSpeak(spokenLine ?? "我在。现在可以听到了。", mood);
    } else {
      foxVoice.stop();
      setIsSpeaking(false);
      setMouthOpen(0);
    }
  }, [spokenLine, mood, triggerSpeak]);

  const replayVoice = useCallback(() => {
    foxVoice.preparePlayback();
    setAutoplayBlocked(false);
    try { localStorage.setItem("synctrip.voice", "on"); } catch {}
    setVoiceEnabled(true);
    voiceEnabledRef.current = true;
    if (spokenLine) triggerSpeak(spokenLine, mood);
  }, [spokenLine, mood, triggerSpeak]);

  useEffect(() => {
    return () => {
      clearTimers();
      foxVoice.stop();
    };
  }, [clearTimers]);

  return (
    <FoxCompanionContext.Provider
      value={{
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
        setMood: applyMoodWithChoreography,
        setButtonHovered,
        stageAt,
        say,
        moveToElement,
        toggleVoice,
        canReplay: !!spokenLine,
        replayVoice,
      }}
    >
      {children}
    </FoxCompanionContext.Provider>
  );
}

export function useFoxCompanion() {
  const ctx = useContext(FoxCompanionContext);
  if (!ctx) {
    throw new Error("useFoxCompanion 必须在 FoxCompanionProvider 内使用");
  }
  return ctx;
}
