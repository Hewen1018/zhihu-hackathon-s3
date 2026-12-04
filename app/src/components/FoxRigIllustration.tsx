"use client";

import { useEffect, useRef, useState } from "react";
import type { FoxMood } from "@/lib/types";

interface FoxRigIllustrationProps {
  mood: FoxMood;
  facing?: 1 | -1;
  vx?: number;
  eyeOffset?: { x: number; y: number };
  isSpeaking?: boolean;
  mouthOpen?: number;
  isWalking?: boolean;
  waveBoost?: boolean;
  size?: number;
}

/**
 * 全身多关节骨骼 + 二阶弹簧阻尼物理 2D 小雪狐「知伴」：
 * - 层级骨骼：躯干 -> 颈/头 -> 双耳/渔夫帽；左右肩 -> 大臂 -> 小臂/手掌；左右髋 -> 双腿/脚；3 段分段尾巴 + 领巾飘带
 * - 同页安静停驻做精细肢体动作（挥手/捂眼/托腮/捧暖茶），仅跨页/切Tab移动时迈腿走动
 */
export function FoxRigIllustration({
  mood,
  facing = 1,
  vx = 0,
  eyeOffset = { x: 0, y: 0 },
  isSpeaking = false,
  mouthOpen = 0,
  isWalking = false,
  waveBoost = false,
  size = 136,
}: FoxRigIllustrationProps) {
  const [blink, setBlink] = useState(false);
  const [tick, setTick] = useState(0);

  // 二阶弹簧状态（尾巴、耳朵、领巾惯性摆动）
  const springRef = useRef({
    tailAngle: 0,
    tailVel: 0,
    earAngle: 0,
    earVel: 0,
    phase: 0,
  });
  const vxRef = useRef(vx);
  vxRef.current = vx;
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const walkingRef = useRef(isWalking);
  walkingRef.current = isWalking;

  useEffect(() => {
    const id = window.setInterval(() => {
      setBlink(true);
      window.setTimeout(() => setBlink(false), 140);
    }, 3600);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const s = springRef.current;
      s.phase += dt * (walkingRef.current ? 10.5 : 2.6);

      // 二阶弹簧阻尼：尾巴受水平速度与待机轻摆驱动
      const targetTail =
        -vxRef.current * 4.2 +
        Math.sin(s.phase * 1.1) * (moodRef.current === "present" ? 9 : 4.5);
      const tailForce = (targetTail - s.tailAngle) * 58 - s.tailVel * 7.5;
      s.tailVel += tailForce * dt;
      s.tailAngle += s.tailVel * dt;

      const targetEar =
        -vxRef.current * 2.4 +
        (moodRef.current === "thinking" ? 4 : Math.sin(s.phase * 0.8) * 2.2);
      const earForce = (targetEar - s.earAngle) * 72 - s.earVel * 9.0;
      s.earVel += earForce * dt;
      s.earAngle += s.earVel * dt;

      setTick((t) => (t + 1) % 10000);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const s = springRef.current;
  const breatheY = isWalking
    ? Math.abs(Math.sin(s.phase)) * -3.5
    : Math.sin(s.phase) * 1.6;

  // 步态：仅跨页移动期间迈开左右腿，停驻时安稳站立
  const leftLegAngle = isWalking ? Math.sin(s.phase) * 24 : 0;
  const rightLegAngle = isWalking ? -Math.sin(s.phase) * 24 : 0;

  // 上肢关节姿态（肩关节 + 肘关节）
  const isPrivacy = mood === "privacy";
  const isThinking = mood === "thinking";
  const isPresent = mood === "present" || waveBoost;
  const isCare = mood === "care";

  let leftUpperArm = 14;
  let leftForeArm = 8;
  let rightUpperArm = -14;
  let rightForeArm = -8;
  let headTilt = 0;
  let headDrop = 0;

  if (isWalking) {
    leftUpperArm = -Math.sin(s.phase) * 22;
    leftForeArm = -14;
    rightUpperArm = Math.sin(s.phase) * 22;
    rightForeArm = 14;
    headTilt = Math.max(-6, Math.min(6, vx * 0.7));
  } else if (isPrivacy) {
    // 双臂抬起、肘部弯折，双爪精准捂眼
    leftUpperArm = -112;
    leftForeArm = -46;
    rightUpperArm = 112;
    rightForeArm = 46;
    headDrop = 3;
    headTilt = -3;
  } else if (isPresent) {
    // 右臂抬起优雅挥手，左臂自然微摆
    const wave = Math.sin(s.phase * 2.2) * 16;
    rightUpperArm = 118;
    rightForeArm = 26 + wave;
    leftUpperArm = 16;
    leftForeArm = 10;
    headTilt = 4;
  } else if (isThinking) {
    // 右臂托腮，左臂轻叉腰，头微歪
    rightUpperArm = 86;
    rightForeArm = 68;
    leftUpperArm = 36;
    leftForeArm = -42;
    headTilt = -10;
  } else if (isCare) {
    // 双手胸前捧热茶安抚
    leftUpperArm = -48;
    leftForeArm = -56;
    rightUpperArm = 48;
    rightForeArm = 56;
    headTilt = 5;
  }

  const openAmt = isSpeaking ? Math.max(0.18, Math.min(1, mouthOpen)) : 0;
  void tick;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 176"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{
        transform: `scaleX(${facing})`,
      }}
      className="select-none drop-shadow-[0_10px_18px_rgba(36,43,40,0.16)]"
    >
      <defs>
        <radialGradient id="rigFur" cx="44%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#FAF6EE" />
          <stop offset="100%" stopColor="#EAE0CF" />
        </radialGradient>
        <linearGradient id="rigHat" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3B9685" />
          <stop offset="100%" stopColor="#246559" />
        </linearGradient>
        <linearGradient id="rigScarf" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ED8C6F" />
          <stop offset="100%" stopColor="#D66246" />
        </linearGradient>
      </defs>

      {/* 地面柔影 */}
      <ellipse cx="80" cy="166" rx="34" ry="6.5" fill="#242B28" opacity="0.14" />

      {/* 3 段分段蓬松大尾巴（二阶弹簧物理） */}
      <g
        transform={`translate(96, 126) rotate(${s.tailAngle})`}
      >
        <path
          d="M0 0 C22 -2, 34 -18, 28 -36 C22 -48, 8 -38, 4 -22 Z"
          fill="url(#rigFur)"
          stroke="#CFC5B4"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <g transform={`translate(24, -32) rotate(${s.tailAngle * 0.45})`}>
          <path
            d="M0 0 C12 -10, 14 -24, 3 -30 C-7 -33, -12 -18, -4 -4 Z"
            fill="#FFFFFF"
            stroke="#CFC5B4"
            strokeWidth="2"
          />
        </g>
      </g>

      {/* 整体呼吸与步态躯干组 */}
      <g transform={`translate(0, ${breatheY})`}>
        {/* 左腿 + 左脚（髋关节旋转） */}
        <g transform={`translate(67, 134) rotate(${leftLegAngle})`}>
          <rect
            x="-6"
            y="0"
            width="12"
            height="22"
            rx="6"
            fill="url(#rigFur)"
            stroke="#CFC5B4"
            strokeWidth="2"
          />
          <ellipse
            cx="2"
            cy="24"
            rx="9"
            ry="5"
            fill="#F4EFE5"
            stroke="#CFC5B4"
            strokeWidth="1.8"
          />
        </g>

        {/* 右腿 + 右脚 */}
        <g transform={`translate(93, 134) rotate(${rightLegAngle})`}>
          <rect
            x="-6"
            y="0"
            width="12"
            height="22"
            rx="6"
            fill="url(#rigFur)"
            stroke="#CFC5B4"
            strokeWidth="2"
          />
          <ellipse
            cx="2"
            cy="24"
            rx="9"
            ry="5"
            fill="#F4EFE5"
            stroke="#CFC5B4"
            strokeWidth="1.8"
          />
        </g>

        {/* 躯干 */}
        <path
          d="M54 102 C54 88, 106 88, 106 102 C109 124, 101 138, 80 138 C59 138, 51 124, 54 102 Z"
          fill="url(#rigFur)"
          stroke="#CFC5B4"
          strokeWidth="2.2"
        />
        <ellipse cx="80" cy="116" rx="16" ry="14" fill="#FFFFFF" opacity="0.92" />

        {/* 斜挎包背带 + 小罗盘 */}
        <path
          d="M59 95 L98 124"
          stroke="#8C6D52"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <g transform="translate(99, 124)">
          <circle r="7" fill="#F2CC68" stroke="#8C6D52" strokeWidth="1.6" />
          <circle r="3.4" fill="#2E7D6F" />
          <path d="M0 -2.6 L1.3 0 L0 2.6 L-1.3 0 Z" fill="#FFFFFF" />
        </g>

        {/* 橙色小领巾 + 弹簧飘带 */}
        <path
          d="M56 91 Q80 104 104 91 L97 103 Q80 110 63 103 Z"
          fill="url(#rigScarf)"
        />
        <g transform={`translate(90, 99) rotate(${s.tailAngle * 0.35})`}>
          <path d="M0 0 L14 12 L6 17 L-4 4 Z" fill="#E07A5F" />
        </g>
        <circle cx="80" cy="100" r="4.2" fill="#F6B966" />

        {/* 头部骨骼（颈部旋转 + 下压） */}
        <g transform={`translate(80, ${66 + headDrop}) rotate(${headTilt})`}>
          {/* 左耳 */}
          <g transform={`translate(-24, -22) rotate(${s.earAngle})`}>
            <path
              d="M-12 6 L-20 -32 L12 -10 Z"
              fill="url(#rigFur)"
              stroke="#CFC5B4"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M-9 0 L-15 -24 L6 -8 Z" fill="#F6C4B6" />
          </g>

          {/* 右耳 */}
          <g transform={`translate(24, -22) rotate(${s.earAngle * 0.85})`}>
            <path
              d="M12 6 L20 -32 L-12 -10 Z"
              fill="url(#rigFur)"
              stroke="#CFC5B4"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M9 0 L15 -24 L-6 -8 Z" fill="#F6C4B6" />
          </g>

          {/* 脸颊绒毛轮廓 */}
          <path
            d="M-36 -2 C-39 -22, -20 -32, 0 -32 C20 -32, 39 -22, 36 -2 C41 8, 32 22, 0 24 C-32 22, -41 8, -36 -2 Z"
            fill="url(#rigFur)"
            stroke="#CFC5B4"
            strokeWidth="2.2"
          />

          {/* 绿色渔夫帽 */}
          <path
            d="M-34 -23 Q0 -44 34 -23 L28 -36 Q0 -48 -28 -36 Z"
            fill="url(#rigHat)"
          />
          <path
            d="M-44 -22 Q0 -32 44 -22 Q0 -16 -44 -22 Z"
            fill="#236459"
            stroke="#1A4D44"
            strokeWidth="1.2"
          />
          <circle cx="19" cy="-30" r="3.2" fill="#F2CC68" />

          {/* 腮红 */}
          <ellipse cx="-24" cy="4" rx="6.2" ry="3.2" fill="#F4A492" opacity="0.72" />
          <ellipse cx="24" cy="4" rx="6.2" ry="3.2" fill="#F4A492" opacity="0.72" />

          {/* 眼睛与表情 */}
          {isPrivacy ? (
            <>
              <rect
                x="-6"
                y="-19"
                width="12"
                height="10"
                rx="2.5"
                fill="#F2CC68"
                stroke="#8C6D52"
                strokeWidth="1.5"
              />
              <path
                d="M-3 -19 V-23 A3 3 0 0 1 3 -23 V-19"
                stroke="#8C6D52"
                strokeWidth="1.6"
                fill="none"
              />
            </>
          ) : blink ? (
            <>
              <path d="M-23 -5 Q-17 -2 -11 -5" stroke="#242B28" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M11 -5 Q17 -2 23 -5" stroke="#242B28" strokeWidth="2.4" strokeLinecap="round" />
            </>
          ) : isCare || isPresent ? (
            <>
              <path d="M-23 -5 Q-17 -12 -11 -5" stroke="#242B28" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M11 -5 Q17 -12 23 -5" stroke="#242B28" strokeWidth="2.6" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="-17" cy="-6" r="6.2" fill="#242B28" />
              <circle
                cx={-17 + eyeOffset.x * 1.9}
                cy={-6 + eyeOffset.y * 1.9}
                r="2.4"
                fill="#FFFFFF"
              />
              <circle cx="-14.5" cy="-3.5" r="1" fill="#FFFFFF" opacity="0.85" />

              <circle cx="17" cy="-6" r="6.2" fill="#242B28" />
              <circle
                cx={17 + eyeOffset.x * 1.9}
                cy={-6 + eyeOffset.y * 1.9}
                r="2.4"
                fill="#FFFFFF"
              />
              <circle cx="19.5" cy="-3.5" r="1" fill="#FFFFFF" opacity="0.85" />
            </>
          )}

          {/* 小鼻子 */}
          <ellipse cx="0" cy="3.5" rx="3.2" ry="2.2" fill="#242B28" />

          {/* 语音口型同步嘴巴 */}
          {openAmt > 0.08 ? (
            <ellipse
              cx="0"
              cy="11.5"
              rx={3.4 + openAmt * 1.4}
              ry={1.8 + openAmt * 4.2}
              fill="#D96548"
              stroke="#242B28"
              strokeWidth="1.6"
            />
          ) : (
            <path
              d={
                isThinking
                  ? "M-5 11 Q0 9.5 5 11"
                  : "M-6.5 9.5 Q-3 14 0 10 Q3 14 6.5 9.5"
              }
              stroke="#242B28"
              strokeWidth="1.9"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </g>

        {/* 左臂多关节骨骼（肩 -> 大臂 -> 肘 -> 小臂/手掌） */}
        <g transform={`translate(54, 100) rotate(${leftUpperArm})`}>
          <rect
            x="-5"
            y="0"
            width="10"
            height="17"
            rx="5"
            fill="url(#rigFur)"
            stroke="#CFC5B4"
            strokeWidth="2"
          />
          <g transform={`translate(0, 15) rotate(${leftForeArm})`}>
            <rect
              x="-4.5"
              y="0"
              width="9"
              height="15"
              rx="4.5"
              fill="#FFFFFF"
              stroke="#CFC5B4"
              strokeWidth="2"
            />
            <circle
              cx="0"
              cy="15"
              r="6"
              fill="#FAF6EE"
              stroke="#CFC5B4"
              strokeWidth="1.8"
            />
          </g>
        </g>

        {/* 右臂多关节骨骼（肩 -> 大臂 -> 肘 -> 小臂/手掌） */}
        <g transform={`translate(106, 100) rotate(${rightUpperArm})`}>
          <rect
            x="-5"
            y="0"
            width="10"
            height="17"
            rx="5"
            fill="url(#rigFur)"
            stroke="#CFC5B4"
            strokeWidth="2"
          />
          <g transform={`translate(0, 15) rotate(${rightForeArm})`}>
            <rect
              x="-4.5"
              y="0"
              width="9"
              height="15"
              rx="4.5"
              fill="#FFFFFF"
              stroke="#CFC5B4"
              strokeWidth="2"
            />
            <circle
              cx="0"
              cy="15"
              r="6"
              fill="#FAF6EE"
              stroke="#CFC5B4"
              strokeWidth="1.8"
            />
          </g>
        </g>

        {/* 安抚态小暖茶杯道具 */}
        {isCare && (
          <g transform="translate(80, 114)">
            <rect
              x="-8"
              y="-5"
              width="16"
              height="13"
              rx="3.5"
              fill="#FFFFFF"
              stroke="#2E7D6F"
              strokeWidth="1.8"
            />
            <path d="M8 -2 Q13 1 8 5" stroke="#2E7D6F" strokeWidth="1.8" fill="none" />
            <path
              d="M-3 -9 Q-5 -14 -2 -18 M3 -9 Q1 -14 4 -18"
              stroke="#E07A5F"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.8"
            />
          </g>
        )}
      </g>
    </svg>
  );
}
