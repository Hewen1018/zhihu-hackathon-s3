"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";

export interface StagePoseMeta {
  canvasSize: [number, number];
  side_peek: { edgeX: number; bbox: [number, number, number, number] };
  top_perch: { ledgeY: number; bbox: [number, number, number, number] };
  rope_drop: { ropeTopX: number; bbox: [number, number, number, number] };
}

let cachedStageMeta: StagePoseMeta | null = null;

const STAGE_ASSET_VER = "v2";

export function useStagePoseMeta(): StagePoseMeta {
  const [meta, setMeta] = useState<StagePoseMeta>(
    cachedStageMeta ?? {
      canvasSize: [1024, 1024],
      side_peek: { edgeX: 791, bbox: [164, 60, 687, 892] },
      top_perch: { ledgeY: 681, bbox: [123, 156, 773, 573] },
      rope_drop: { ropeTopX: 785, bbox: [122, 0, 728, 963] },
    }
  );

  useEffect(() => {
    if (cachedStageMeta) return;
    fetch(`/mascot/v7-stage/stage_meta.json?${STAGE_ASSET_VER}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: StagePoseMeta | null) => {
        if (d) {
          cachedStageMeta = d;
          setMeta(d);
        }
      })
      .catch(() => {});
  }, []);

  return meta;
}

/**
 * ① 卡片左侧·斜身半身探头（支持原地切换「捂眼保密态」，绝不跳到别处！）
 */
export function SidePeekFox({
  cardLeft,
  centerY,
  size = 176,
  eyeOffset,
  privacy = false,
  exiting = false,
  onClick,
}: {
  cardLeft: number;
  centerY: number;
  size?: number;
  eyeOffset: { x: number; y: number };
  privacy?: boolean;
  exiting?: boolean;
  onClick: () => void;
}) {
  const meta = useStagePoseMeta();
  const scale = size / 1024;
  const left = cardLeft - meta.side_peek.edgeX * scale;
  const top = centerY - size * 0.5;
  const edgePx = meta.side_peek.edgeX * scale;

  return (
    <div
      style={{ left, top, width: size, height: size }}
      className="pointer-events-none absolute z-30 select-none"
    >
      {/* 仅在卡片左侧真实探出区域响应点击，绝不让透明留白挡住卡片里的复选框或输入框 */}
      <div
        role="button"
        tabIndex={0}
        aria-label="知伴正从卡片左侧斜探上半身观察"
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onClick();
        }}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: edgePx,
          height: size,
        }}
        className="pointer-events-auto cursor-pointer z-10"
      />
      {/* 后景严格裁剪在卡片左边框 edgePx 处：以卡片底角边框处为“门轴铰链”，与扒边小爪紧密咬合做一气呵成的弧线弹性摆出（告别生硬平移与手腕断层！） */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          clipPath: `inset(-30px ${Math.max(0, size - edgePx)}px -30px -45px)`,
        }}
      >
        <motion.div
          initial={{ rotate: 46, x: 24, scale: 0.94, opacity: 0 }}
          animate={
            exiting
              ? { rotate: 46, x: 26, scale: 0.94, opacity: 0 }
              : {
                  rotate: 0,
                  x: 0,
                  scale: 1,
                  opacity: 1,
                }
          }
          transition={
            exiting
              ? { duration: 0.24, ease: "easeIn" }
              : {
                  delay: 0.1,
                  duration: 0.54,
                  ease: [0.22, 1.12, 0.36, 1],
                  opacity: { duration: 0.14, delay: 0.1 },
                }
          }
          style={{
            width: size,
            height: size,
            transformOrigin: `${edgePx}px ${size * 0.86}px`,
          }}
        >
          <motion.div
            animate={{
              rotate: exiting ? 0 : privacy ? -2.2 : eyeOffset.x * 1.4,
              scale: privacy ? 0.99 : 1,
            }}
            transition={{ type: "spring", stiffness: 110, damping: 16 }}
            style={{
              position: "relative",
              width: size,
              height: size,
              transformOrigin: `${edgePx}px ${size * 0.86}px`,
            }}
          >
            <motion.img
              src={`/mascot/v7-stage/side_peek_back.png?${STAGE_ASSET_VER}`}
              alt="知伴从卡片左侧斜探上半身"
              draggable={false}
              animate={{ opacity: privacy ? 0 : 1 }}
              transition={{ duration: 0.2 }}
              style={{ position: "absolute", inset: 0, width: size, height: size }}
              className="block"
            />
            <motion.img
              src={`/mascot/v7-stage/side_peek_privacy.png?${STAGE_ASSET_VER}`}
              alt="知伴在卡片左侧原地捂住眼睛保密"
              draggable={false}
              initial={{ opacity: 0 }}
              animate={{ opacity: privacy ? 1 : 0 }}
              transition={{ duration: 0.22 }}
              style={{ position: "absolute", inset: 0, width: size, height: size }}
              className="block"
            />
          </motion.div>
        </motion.div>
      </div>

      {/* 前景搭边小爪：正常探头时紧扒左边框；原地捂眼时先松爪抬离边框，解除保密时放回边框！ */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          clipPath: `inset(-12px -24px -12px ${Math.max(0, edgePx - 2)}px)`,
        }}
        className="pointer-events-none"
      >
        <motion.img
          src={`/mascot/v7-stage/side_peek_paws.png?${STAGE_ASSET_VER}`}
          alt=""
          draggable={false}
          initial={{ x: -12, scale: 0.92, opacity: 0 }}
          animate={
            exiting || privacy
              ? { x: -12, y: privacy ? -6 : 0, scale: 0.9, opacity: 0 }
              : { x: 0, y: 0, scale: 1, opacity: 1 }
          }
          transition={
            exiting
              ? { duration: 0.16, delay: 0.12, ease: "easeIn" }
              : privacy
                ? { duration: 0.18, ease: "easeIn" }
                : { type: "spring", stiffness: 320, damping: 22 }
          }
          style={{
            position: "absolute",
            inset: 0,
            width: size,
            height: size,
            transformOrigin: `${edgePx}px ${size * 0.58}px`,
            filter: "drop-shadow(2px 2px 3px rgba(74, 52, 38, 0.16))",
          }}
          className="block pointer-events-none"
        />
      </div>
    </div>
  );
}

/**
 * ② 卡片顶部·半露脑袋到眼睛趴边（支持原地抬双爪捂眼保密，绝不跳到页面下方！）
 */
export function TopPerchFox({
  centerX,
  cardTop,
  size = 166,
  eyeOffset,
  privacy = false,
  exiting = false,
  onClick,
}: {
  centerX: number;
  cardTop: number;
  size?: number;
  eyeOffset: { x: number; y: number };
  privacy?: boolean;
  exiting?: boolean;
  onClick: () => void;
}) {
  const meta = useStagePoseMeta();
  const scale = size / 1024;
  const ledgePx = meta.top_perch.ledgeY * scale;
  const left = centerX - size * 0.5;
  const top = cardTop - ledgePx;

  return (
    <div
      style={{ left, top, width: size, height: size }}
      className="pointer-events-none absolute z-30 select-none"
    >
      {/* 仅在卡片顶部探出区域响应点击，绝不挡住卡片顶部的按钮与链接 */}
      <div
        role="button"
        tabIndex={0}
        aria-label="知伴正趴在卡片顶部露半个脑袋看你"
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onClick();
        }}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: size,
          height: ledgePx + 14,
        }}
        className="pointer-events-auto cursor-pointer z-10"
      />
      {/* 后景裁剪容器：先等两只小爪搭上卡片上沿(0.20s)，再探出耳尖与亮晶晶眼睛；退场时脑袋先沉下去，双爪再松手！ */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          clipPath: `inset(-36px -36px ${Math.max(0, size - ledgePx)}px -36px)`,
        }}
      >
        <motion.div
          initial={{ y: 96, opacity: 0 }}
          animate={
            exiting
              ? { y: 96, opacity: 0 }
              : {
                  y: [96, 26, 26, 0, -4, 0],
                  opacity: [0, 1, 1, 1, 1, 1],
                }
          }
          transition={
            exiting
              ? { duration: 0.24, ease: "easeIn" }
              : {
                  delay: 0.2,
                  y: {
                    duration: 4.8,
                    times: [0, 0.09, 0.14, 0.22, 0.65, 1],
                    ease: "easeInOut",
                  },
                  opacity: { duration: 0.16, delay: 0.2 },
                }
          }
          style={{
            width: size,
            height: size,
            transformOrigin: `${size * 0.5}px ${ledgePx}px`,
          }}
        >
          <motion.div
            animate={{
              rotate: exiting ? 0 : privacy ? -1.5 : eyeOffset.x * 2.8,
              y: privacy ? 2 : 0,
            }}
            transition={{ type: "spring", stiffness: 110, damping: 16 }}
            style={{
              position: "relative",
              width: size,
              height: size,
              transformOrigin: `${size * 0.5}px ${ledgePx}px`,
            }}
          >
            <motion.img
              src={`/mascot/v7-stage/top_perch_back.png?${STAGE_ASSET_VER}`}
              alt="知伴趴在卡片顶边只露半个脑袋"
              draggable={false}
              animate={{ opacity: privacy ? 0 : 1 }}
              transition={{ duration: 0.2 }}
              style={{ position: "absolute", inset: 0, width: size, height: size }}
              className="block"
            />
            <motion.img
              src={`/mascot/v7-stage/top_perch_privacy.png?${STAGE_ASSET_VER}`}
              alt="知伴在卡片顶边原地抬双爪捂眼保密"
              draggable={false}
              initial={{ opacity: 0 }}
              animate={{ opacity: privacy ? 1 : 0 }}
              transition={{ duration: 0.22 }}
              style={{ position: "absolute", inset: 0, width: size, height: size }}
              className="block"
            />
          </motion.div>
        </motion.div>
      </div>

      {/* 前景双爪：正常趴边时搭在卡片顶边；原地捂眼时抬起收拢去捂眼睛，解除保密再落回顶边！ */}
      <motion.img
        src={`/mascot/v7-stage/top_perch_front.png?${STAGE_ASSET_VER}`}
        alt=""
        draggable={false}
        initial={{ y: 16, scale: 0.86, opacity: 0 }}
        animate={
          exiting
            ? { y: 16, scale: 0.86, opacity: 0 }
            : privacy
              ? { y: -14, scale: 0.9, opacity: 0 }
              : { y: 0, scale: 1, opacity: 1 }
        }
        transition={
          exiting
            ? { duration: 0.18, delay: 0.14, ease: "easeIn" }
            : privacy
              ? { duration: 0.18, ease: "easeIn" }
              : { type: "spring", stiffness: 320, damping: 22 }
        }
        style={{
          position: "absolute",
          inset: 0,
          width: size,
          height: size,
          transformOrigin: `${size * 0.5}px ${ledgePx}px`,
          filter: "drop-shadow(0px 3px 3px rgba(74, 52, 38, 0.16))",
        }}
        className="block pointer-events-none"
      />
    </div>
  );
}

/**
 * ⑥ 页面顶部·抓复古罗盘挂绳空降（进场单摆垂降；退场顺滑拉绳向上收起，无缝衔接下一步！）
 */
export function RopeDropFox({
  anchorX,
  targetY,
  size = 182,
  exiting = false,
  onClick,
}: {
  anchorX: number;
  targetY: number;
  size?: number;
  exiting?: boolean;
  onClick: () => void;
}) {
  const meta = useStagePoseMeta();
  const scale = size / 1024;
  const ropeLocalX = meta.rope_drop.ropeTopX * scale;
  const left = anchorX - ropeLocalX;
  const ropeLength = Math.max(24, targetY - size * 0.48);

  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label="知伴正拉着旅行挂绳空降登场"
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onClick();
      }}
      initial={{ y: -(ropeLength + size), rotate: -13 }}
      animate={
        exiting
          ? { y: -(ropeLength + size * 0.9), rotate: 6, opacity: 0.4 }
          : {
              y: [-(ropeLength + size), 18, -10, 4, 0],
              rotate: [-13, 10, -6.5, 3.5, -1.5, 0.8, 0],
              opacity: 1,
            }
      }
      transition={
        exiting
          ? { duration: 0.34, ease: "easeIn" }
          : {
              y: {
                duration: 1.0,
                times: [0, 0.56, 0.74, 0.88, 1],
                ease: "easeOut",
              },
              rotate: { duration: 2.3, ease: "easeInOut" },
              opacity: { duration: 0.18 },
            }
      }
      style={{
        left,
        top: 0,
        width: size,
        height: ropeLength + size,
        transformOrigin: `${ropeLocalX}px 0px`,
      }}
      className="pointer-events-auto absolute z-40 cursor-pointer select-none"
    >
      {/* 浏览器最顶边无缝延伸的复古编织麻绳 */}
      <svg
        width={14}
        height={ropeLength + 12}
        viewBox={`0 0 14 ${ropeLength + 12}`}
        style={{
          position: "absolute",
          left: ropeLocalX - 7,
          top: 0,
        }}
        className="pointer-events-none"
        aria-hidden="true"
      >
        <line
          x1="7"
          y1="0"
          x2="7"
          y2={ropeLength + 10}
          stroke="#4A3426"
          strokeWidth="6.4"
          strokeLinecap="round"
        />
        <line
          x1="7"
          y1="0"
          x2="7"
          y2={ropeLength + 10}
          stroke="#9E734B"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        <line
          x1="7"
          y1="0"
          x2="7"
          y2={ropeLength + 10}
          stroke="#C79B6D"
          strokeWidth="2.2"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />
      </svg>

      <motion.img
        src="/mascot/v7-stage/rope_drop.png"
        alt="知伴抓着旅行挂绳空降"
        draggable={false}
        animate={exiting ? { y: 0 } : { y: [0, -5, 0] }}
        transition={{
          duration: 2.1,
          repeat: exiting ? 0 : Infinity,
          ease: "easeInOut",
          delay: 0.85,
        }}
        style={{
          position: "absolute",
          left: 0,
          top: ropeLength,
          width: size,
          height: size,
          filter: "drop-shadow(0px 8px 12px rgba(74, 52, 38, 0.12))",
        }}
        className="block"
      />
    </motion.div>
  );
}
