"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Loader2, Play } from "lucide-react";

interface SyncTripPrologueProps {
  open: boolean;
  startingDemo: boolean;
  onComplete: () => void;
  onStartDemo: () => void;
}

interface PillarRow {
  char: string;
  label: string;
  copy: string;
  color: string;
  bg: string;
  border: string;
  orbGlow: string;
  orbBg: string;
  textColor: string;
}

const PILLARS: PillarRow[] = [
  {
    char: "密",
    label: "分寸",
    copy: "预算、步数与忌口各自私填，只进路线规划，彼此不可见。",
    color: "#6BE3BE",
    bg: "rgba(107, 227, 190, 0.065)",
    border: "rgba(107, 227, 190, 0.22)",
    orbGlow: "0 0 18px rgba(107, 227, 190, 0.42)",
    orbBg: "radial-gradient(circle at 35% 30%, #DCFFF3 0%, #6BE3BE 58%, #28856B 100%)",
    textColor: "#0E362B",
  },
  {
    char: "知",
    label: "共识",
    copy: "意见不一时调知乎真实讨论，用客观依据替朋友圆场。",
    color: "#78BDFF",
    bg: "rgba(120, 189, 255, 0.065)",
    border: "rgba(120, 189, 255, 0.22)",
    orbGlow: "0 0 18px rgba(120, 189, 255, 0.42)",
    orbBg: "radial-gradient(circle at 35% 30%, #E6F3FF 0%, #78BDFF 58%, #2164B5 100%)",
    textColor: "#0D2B4F",
  },
  {
    char: "柔",
    label: "弹性",
    copy: "遇下雨或突发变动时锁死前序日程，给双备选公开商量。",
    color: "#F3A084",
    bg: "rgba(243, 160, 132, 0.068)",
    border: "rgba(243, 160, 132, 0.23)",
    orbGlow: "0 0 18px rgba(243, 160, 132, 0.4)",
    orbBg: "radial-gradient(circle at 35% 30%, #FFF0E9 0%, #F3A084 58%, #B55033 100%)",
    textColor: "#461A0E",
  },
  {
    char: "记",
    label: "回忆",
    copy: "串好高德路线与飞猪住宿，到站点亮足迹与活页手账。",
    color: "#F5CF82",
    bg: "rgba(245, 207, 130, 0.065)",
    border: "rgba(245, 207, 130, 0.22)",
    orbGlow: "0 0 18px rgba(245, 207, 130, 0.38)",
    orbBg: "radial-gradient(circle at 35% 30%, #FFF8E3 0%, #F5CF82 58%, #A67521 100%)",
    textColor: "#3E2908",
  },
];

/** 确定性星点坐标（避免 SSR/CSR hydration 不一致） */
const FIREFLIES = Array.from({ length: 58 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 31.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const s3 = Math.sin(i * 419.2 + 71.9) * 43758.5453;
  const frac = (n: number) => n - Math.floor(n);
  const palette = ["#F5EFE0", "#A6EBD6", "#9BD0FF", "#F8C8A6", "#F7DF9E"];
  const x = (frac(s1) * 96 + 2).toFixed(2);
  const y = (frac(s2) * 94 + 3).toFixed(2);
  const r = i % 9 === 0 ? 3 : i % 3 === 0 ? 2 : 1.5;
  const duration = (2.8 + frac(s3) * 3.8).toFixed(2);
  const delay = (frac(s1 + s2) * 4.5).toFixed(2);
  return {
    id: i,
    left: `${x}%`,
    top: `${y}%`,
    size: r,
    color: palette[i % palette.length],
    duration: `${duration}s`,
    delay: `${delay}s`,
    bright: i % 9 === 0,
  };
});

export function SyncTripPrologue({
  open,
  startingDemo,
  onComplete,
  onStartDemo,
}: SyncTripPrologueProps) {
  const [step, setStep] = useState<1 | 2>(1);

  // 每次重新打开序章时回到第 1 屏
  useEffect(() => {
    if (open) setStep(1);
  }, [open]);

  // 序章展示期间复用 TravelNav 既有的 inviteGate 机制隐藏底部导航栏，卸载/关闭时必定恢复
  useEffect(() => {
    if (!open) return;
    document.body.dataset.inviteGate = "1";
    window.dispatchEvent(new Event("synctrip-nav-visibility"));
    return () => {
      delete document.body.dataset.inviteGate;
      window.dispatchEvent(new Event("synctrip-nav-visibility"));
    };
  }, [open]);

  // 支持按 Escape 跳过序章
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onComplete();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onComplete]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="synctrip-prologue"
          role="dialog"
          aria-modal="true"
          aria-label="知伴 · 序章介绍"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.018 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[1150] overflow-y-auto overflow-x-hidden select-none"
          style={{
            backgroundColor: "#0B1915",
            backgroundImage: [
              "radial-gradient(ellipse 68% 54% at 50% 34%, rgba(36, 92, 78, 0.42), transparent 72%)",
              "radial-gradient(circle at 14% 22%, rgba(86, 178, 152, 0.14), transparent 42%)",
              "radial-gradient(circle at 88% 78%, rgba(224, 122, 95, 0.12), transparent 44%)",
              "radial-gradient(circle at 78% 16%, rgba(235, 210, 148, 0.08), transparent 36%)",
              "linear-gradient(180deg, #0D201B 0%, #091512 56%, #07100E 100%)",
            ].join(", "),
          }}
        >
          {/* 柔和浮动的湖青与暖灯雾团 */}
          <div
            aria-hidden="true"
            className="prologue-anim pointer-events-none fixed -top-24 left-[8%] h-80 w-80 rounded-full blur-3xl"
            style={{
              background: "rgba(74, 168, 142, 0.11)",
              animation: "prologue-orb-float 9.5s ease-in-out infinite",
            }}
          />
          <div
            aria-hidden="true"
            className="prologue-anim pointer-events-none fixed right-[6%] -bottom-24 h-80 w-80 rounded-full blur-3xl"
            style={{
              background: "rgba(232, 142, 108, 0.09)",
              animation: "prologue-orb-float 11.5s ease-in-out infinite reverse",
            }}
          />

          {/* 细碎微光星点 / 萤火 */}
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
            {FIREFLIES.map((dot) => (
              <span
                key={dot.id}
                className="prologue-anim absolute rounded-full"
                style={{
                  left: dot.left,
                  top: dot.top,
                  width: `${dot.size}px`,
                  height: `${dot.size}px`,
                  backgroundColor: dot.color,
                  boxShadow: dot.bright ? `0 0 8px ${dot.color}` : undefined,
                  animation: `prologue-twinkle ${dot.duration} ease-in-out ${dot.delay} infinite`,
                }}
              />
            ))}
          </div>

          {/* 居中主体内容 */}
          <div className="relative z-10 flex min-h-[100dvh] w-full items-center justify-center px-5 py-8 sm:px-6">
            <AnimatePresence mode="wait">
              {step === 1 ? (
                <motion.section
                  key="prologue-step-1"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  className="mx-auto flex w-full max-w-[500px] flex-col items-center text-center"
                >
                  {/* 顶部 4 颗微光圆点 */}
                  <div className="flex items-center gap-2.5" aria-hidden="true">
                    {PILLARS.map((p, idx) => (
                      <span
                        key={p.char}
                        className="prologue-anim inline-block h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: p.color,
                          boxShadow: `0 0 10px ${p.color}`,
                          animation: `prologue-dot-pulse 3.2s ease-in-out ${(idx * 0.45).toFixed(2)}s infinite`,
                        }}
                      />
                    ))}
                  </div>

                  {/* 序章小标题 */}
                  <p className="mt-4 text-[11px] font-medium tracking-[0.34em] text-[#8EACA1]/80">
                    序章 · 一趟同行
                  </p>

                  {/* 情绪主标题（手机端逗号后主动换行，避免“群。”单独孤字掉行；桌面端保留一行） */}
                  <h1 className="font-editorial mt-3 text-[25px] leading-snug font-bold tracking-tight text-[#F6F3EB] sm:text-[29px]">
                    最好的结伴，
                    <br className="sm:hidden" />
                    是不必硬撑着合群。
                  </h1>

                  {/* 痛点短叙事（只写情绪，不与下方 4 条能力文案重复） */}
                  <div className="mt-4 space-y-0.5 text-[13px] leading-[1.95] text-[#AEBFB8] sm:text-[13.5px]">
                    <p>朋友出门，最怕的从来不是走错路，</p>
                    <p>而是心里有顾虑，却怕一开口就扫了大家的兴。</p>
                    <p className="pt-0.5 text-[#C8D8D1]">
                      我们在{" "}
                      <span className="font-medium text-[#6BE3BE]">分寸</span>
                      <span className="text-[#6F8B80]">、</span>
                      <span className="font-medium text-[#78BDFF]">共识</span>
                      <span className="text-[#6F8B80]">、</span>
                      <span className="font-medium text-[#F3A084]">弹性</span>
                      {" 与 "}
                      <span className="font-medium text-[#F5CF82]">回忆</span>
                      {" 里，留出了四个位置："}
                    </p>
                  </div>

                  {/* 4 条半透明磨砂横条 */}
                  <ul className="mt-7 w-full space-y-2.5 text-left" aria-label="知伴四项核心陪伴能力">
                    {PILLARS.map((item, idx) => (
                      <motion.li
                        key={item.char}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.36,
                          delay: 0.08 + idx * 0.06,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="flex items-center gap-3.5 rounded-[15px] px-4 py-2.5 backdrop-blur-sm transition duration-200 hover:translate-x-0.5"
                        style={{
                          backgroundColor: item.bg,
                          border: `1px solid ${item.border}`,
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
                          style={{
                            background: item.orbBg,
                            boxShadow: item.orbGlow,
                            color: item.textColor,
                          }}
                        >
                          {item.char}
                        </span>
                        <p className="text-[12px] leading-relaxed text-[#D8E5DF] sm:text-[12.5px]">
                          {item.copy}
                        </p>
                      </motion.li>
                    ))}
                  </ul>

                  {/* 底部操作栈 */}
                  <div className="mt-8 flex w-full flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#8AD8BF]/40 px-8 py-3.5 text-[14px] font-semibold tracking-wide text-[#F6F3EB] transition duration-200 hover:border-[#A8E8D3]/65 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8E8D3]"
                      style={{
                        background:
                          "radial-gradient(circle at 50% 0%, rgba(107, 227, 190, 0.32), rgba(32, 79, 67, 0.72) 72%)",
                        boxShadow:
                          "0 10px 30px rgba(17, 68, 55, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.16)",
                      }}
                    >
                      走进这趟同行
                    </button>

                    <button
                      type="button"
                      disabled={startingDemo}
                      onClick={onStartDemo}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#78BDFF]/25 bg-[#78BDFF]/[0.07] px-5 py-3 text-[12.5px] font-medium text-[#CBE3FA] backdrop-blur-xs transition duration-200 hover:border-[#78BDFF]/45 hover:bg-[#78BDFF]/[0.13] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9BD0FF] disabled:opacity-60"
                    >
                      {startingDemo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                      {startingDemo
                        ? "正在打开杭州 3 人试玩房..."
                        : "30 秒单人试玩 · 直接看杭州 3 人房"}
                    </button>

                    <button
                      type="button"
                      onClick={onComplete}
                      className="mt-1 cursor-pointer px-3 py-1 text-[11.5px] tracking-widest text-[#7E9C91]/85 transition hover:text-[#D5E6DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8E8D3]"
                    >
                      跳过
                    </button>
                  </div>
                </motion.section>
              ) : (
                <motion.section
                  key="prologue-step-2"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  className="mx-auto flex w-full max-w-[440px] flex-col items-center text-center"
                >
                  <p className="text-[10.5px] font-semibold tracking-[0.32em] text-[#8FADA2]/85 uppercase">
                    SYNCTRIP · 随行伙伴
                  </p>

                  {/* 柔和光晕中的 2D 小雪狐 */}
                  <div className="relative mt-6 flex h-44 w-44 items-center justify-center">
                    <div
                      aria-hidden="true"
                      className="prologue-anim absolute inset-0 rounded-full blur-2xl"
                      style={{
                        background:
                          "radial-gradient(circle, rgba(107, 227, 190, 0.28) 0%, rgba(245, 207, 130, 0.14) 55%, transparent 74%)",
                        animation: "prologue-dot-pulse 4.2s ease-in-out infinite",
                      }}
                    />
                    <div
                      className="prologue-anim relative flex h-38 w-38 items-center justify-center rounded-full border border-[#B8E6D6]/25 bg-white/[0.06] p-4 backdrop-blur-sm"
                      style={{
                        boxShadow:
                          "0 18px 42px rgba(7, 24, 19, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.16)",
                        animation: "prologue-fox-bob 4s ease-in-out infinite",
                      }}
                    >
                      <img
                        src="/mascot/v7-poses/01_welcome.png"
                        alt="知伴小雪狐打招呼"
                        className="h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.32)]"
                      />
                    </div>
                  </div>

                  <h2 className="font-editorial mt-7 text-[28px] font-bold tracking-tight text-[#F6F3EB] sm:text-[32px]">
                    你好，我是知伴。
                  </h2>

                  <div className="mt-3.5 space-y-1 text-[13.5px] leading-[1.95] text-[#B8CBC4]">
                    <p>这次打算和谁，去哪座城？</p>
                    <p className="text-[#D4E3DD]">
                      带上行李和好心情就好，剩下的琐事，一路有我陪你们商量。
                    </p>
                  </div>

                  {/* 进入主界面操作 */}
                  <div className="mt-9 flex w-full flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={onComplete}
                      className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FAF7F1] px-8 py-3.5 text-[14px] font-semibold text-[#17362E] shadow-[0_12px_30px_rgba(0,0,0,0.28)] transition duration-200 hover:bg-[#EFEAE0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF7F1]"
                    >
                      你好呀，开始出发
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <div className="mt-1 flex items-center justify-center gap-5 text-[11.5px] text-[#8AA89D]">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex cursor-pointer items-center gap-1 transition hover:text-[#DCECE5]"
                      >
                        <ArrowLeft className="h-3 w-3" />
                        返回上一页
                      </button>
                      <span aria-hidden="true" className="text-[#456358]">
                        ·
                      </span>
                      <Link
                        href="/start"
                        onClick={onComplete}
                        className="transition hover:text-[#DCECE5]"
                      >
                        直接发起行程 →
                      </Link>
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
