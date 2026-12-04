"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";

export type TravelLoadingVariant = "bus" | "train" | "plane" | "boat";

interface TravelLoadingBannerProps {
  message: string;
  variant?: TravelLoadingVariant;
  steps?: [string, string, string];
}

/**
 * 治愈绘本风「微缩旅行视差载入窗」（0 生图额度，纯分层手绘 SVG + 60fps 视差滚动）：
 * - 远山/云朵、中景树木/灯塔/拱桥、近景公路/铁轨/波光三层真实视差滚动
 * - 4 套高细节动画交通工具：复古露营旅行巴士（车轮真实旋转+车顶行李+知伴探耳开车+车灯光束）、
 *   复古风景绿皮火车（蒸汽烟圈+连杆转轮）、复古螺旋桨小飞机、西湖雨天暖灯画舫
 * - 车体始终朝前平稳行驶（不再倒车），配合下方实时递进的三段式路线节点
 */
export function TravelLoadingBanner({
  message,
  variant = "bus",
  steps = ["收齐小队心愿", "核验知乎实测与底线", "端出舒服方案"],
}: TravelLoadingBannerProps) {
  // 随等待时长自然点亮第 1 -> 2 -> 3 站，让等待过程有真实的“行程推进感”
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    setActiveStep(0);
    const t1 = window.setTimeout(() => setActiveStep(1), 900);
    const t2 = window.setTimeout(() => setActiveStep(2), 2800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [message, variant]);

  const skyClass =
    variant === "boat"
      ? "from-[#E5F0EE] via-[#EEF5F2] to-[#D9EAE6]"
      : variant === "plane"
        ? "from-[#FFF4E4] via-[#FBF7EE] to-[#E3F2EE]"
        : "from-[#FFF8EA] via-[#F5F9F6] to-[#E5F2EC]";

  return (
    <div className="rounded-[22px] border-[1.5px] border-[#D7C6AA] bg-gradient-to-b from-[#FFFDF9] to-[#F9F3E7] p-3.5 shadow-[0_10px_24px_-8px_rgba(74,52,38,0.15)] overflow-hidden">
      {/* === 微缩手绘风景视差取景窗 === */}
      <div
        className={`relative h-[112px] w-full rounded-2xl border border-[#DFD2BC] bg-gradient-to-b ${skyClass} overflow-hidden select-none`}
      >
        {/* 1) 温暖太阳 / 云端微光 */}
        {variant !== "boat" ? (
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.07, 1], opacity: [0.85, 1, 0.85] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute right-6 top-2.5 h-8 w-8 rounded-full bg-[#F8D88A]/80 shadow-[0_0_20px_6px_rgba(248,216,138,0.45)]"
          />
        ) : (
          /* 雨天轻柔斜雨丝 */
          <motion.svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-[200%]"
            viewBox="0 0 600 96"
            preserveAspectRatio="none"
            animate={{ x: ["0%", "-12%"], y: ["0%", "8%"] }}
            transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
          >
            {[30, 95, 165, 240, 310, 385, 455, 530].map((x, idx) => (
              <line
                key={x}
                x1={x}
                y1={(idx % 3) * 14}
                x2={x - 10}
                y2={(idx % 3) * 14 + 22}
                stroke="#7BA7A1"
                strokeWidth="1.2"
                strokeLinecap="round"
                opacity="0.45"
              />
            ))}
          </motion.svg>
        )}

        {/* 2) 缓慢漂浮的蓬松云朵层（无缝循环向左滚动） */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1.5 flex w-[200%]"
          animate={{ x: ["0%", "-50%"] }}
          transition={{
            duration: variant === "plane" ? 5.5 : 16,
            repeat: Infinity,
            ease: "linear",
          }}
        >
          <CloudRibbon />
          <CloudRibbon />
        </motion.div>

        {/* 3) 远景水彩起伏山丘 / 西湖亭桥层 */}
        {variant !== "plane" && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-5 flex w-[200%]"
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
          >
            <FarHillsRibbon watery={variant === "boat"} />
            <FarHillsRibbon watery={variant === "boat"} />
          </motion.div>
        )}

        {/* 4) 中景小树 / 里程牌 / 线杆 / 芦苇（中速视差） */}
        {variant !== "plane" && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-5 flex w-[200%]"
            animate={{ x: ["0%", "-50%"] }}
            transition={{
              duration: variant === "boat" ? 9.5 : 5.2,
              repeat: Infinity,
              ease: "linear",
            }}
          >
            <MidSceneryRibbon variant={variant} />
            <MidSceneryRibbon variant={variant} />
          </motion.div>
        )}

        {/* 5) 近景地面轨道层（公路虚线 / 木枕铁轨 / 水面波纹 / 蓬松云海） */}
        {variant === "bus" && <ScrollingRoadTrack />}
        {variant === "train" && <ScrollingRailTrack />}
        {variant === "boat" && <ScrollingWaterTrack />}
        {variant === "plane" && <ScrollingCloudDeck />}

        {/* 6) 画面主角：手绘水彩交通工具（露营车与雨天画舫使用同画风原生水彩原画 + 60fps 旋转实心水彩车轮！） */}
        <motion.div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2"
          style={{
            bottom:
              variant === "plane"
                ? 28
                : variant === "boat"
                  ? 7
                  : variant === "train"
                    ? 14
                    : 8,
          }}
          animate={
            variant === "plane"
              ? {
                  x: [-28, 22, -28],
                  y: [0, -7, 2, -5, 0],
                  rotate: [-2.5, 2.5, -1.5, 1.5, -2.5],
                }
              : variant === "boat"
                ? {
                    x: [-16, 18, -16],
                    y: [0, -3, 1.2, -2.4, 0],
                    rotate: [-2.4, 2.4, -2.4],
                  }
                : {
                    x: [-20, 22, -20],
                    y: [0, -1.6, 0.4, -1.2, 0],
                    rotate: [0, -0.6, 0.5, 0],
                  }
          }
          transition={{
            x: { duration: 5.4, repeat: Infinity, ease: "easeInOut" },
            y: { duration: 1.15, repeat: Infinity, ease: "easeInOut" },
            rotate: { duration: 1.8, repeat: Infinity, ease: "easeInOut" },
          }}
        >
          <div className="relative flex items-end">
            {/* 柔和移动尾气小云朵 / 蒸汽 */}
            {variant !== "boat" && (
              <div className="mb-3.5 mr-0.5 flex items-center gap-1">
                <motion.span
                  animate={{
                    opacity: [0, 0.65, 0],
                    scale: [0.6, 1.25, 1.4],
                    x: [4, -12, -22],
                    y: [0, -4, -9],
                  }}
                  transition={{ duration: 1.15, repeat: Infinity, ease: "easeOut" }}
                  className="inline-block h-2.5 w-2.5 rounded-full bg-white/90 border border-[#D4E2DD]"
                />
                <motion.span
                  animate={{
                    opacity: [0, 0.8, 0],
                    scale: [0.5, 1.05, 1.3],
                    x: [2, -8, -16],
                    y: [0, -3, -6],
                  }}
                  transition={{
                    duration: 1.15,
                    repeat: Infinity,
                    delay: 0.42,
                    ease: "easeOut",
                  }}
                  className="inline-block h-2 w-2 rounded-full bg-white/95 border border-[#D4E2DD]"
                />
              </div>
            )}

            {variant === "bus" && <WatercolorCampBus />}
            {variant === "train" && <ScenicGreenTrainSvg />}
            {variant === "plane" && <TravelPropPlaneSvg />}
            {variant === "boat" && <WatercolorRainBoat />}
          </div>
        </motion.div>

        {/* 取景窗左上角小邮票角标 */}
        <span className="pointer-events-none absolute left-2.5 top-2 inline-flex items-center gap-1 rounded-full bg-white/85 backdrop-blur-xs border border-[#DFD2BC] px-2 py-0.5 text-[9.5px] font-semibold text-[#2E7D6F] shadow-2xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E07A5F] animate-pulse" />
          {variant === "bus"
            ? "知伴露营车发车中"
            : variant === "train"
              ? "知伴绿皮快车行驶中"
              : variant === "plane"
                ? "云端航线规划中"
                : "雨天西湖画舫启航"}
        </span>
      </div>

      {/* === 底部三段式递进旅行路线站牌 === */}
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {steps.map((label, idx) => {
          const reached = idx <= activeStep;
          const isCurrent = idx === activeStep;
          return (
            <div
              key={label}
              className={`flex items-center gap-1.5 rounded-xl px-2 py-1 text-[10.5px] transition-colors ${
                isCurrent
                  ? "bg-[#E7F4F0] text-[#1F6458] font-semibold border border-[#BFE0D6]"
                  : reached
                    ? "bg-[#F4EFE4] text-[#5C4B3B] font-medium border border-[#E5DAC6]"
                    : "bg-white/60 text-[#8A8277] border border-transparent"
              }`}
            >
              <span
                className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                  isCurrent
                    ? "bg-[#2E7D6F] text-white"
                    : reached
                      ? "bg-[#E07A5F] text-white"
                      : "bg-[#E5DFD3] text-[#7D756A]"
                }`}
              >
                {idx + 1}
              </span>
              <span className="truncate">{label}</span>
            </div>
          );
        })}
      </div>

      {/* 当前实时状态提示 */}
      <p className="mt-2 px-0.5 text-xs font-medium text-[#3A2E25] flex items-center gap-2">
        <span className="inline-block h-2 w-2 rounded-full bg-[#E07A5F] animate-ping shrink-0" />
        <span>{message}</span>
      </p>
    </div>
  );
}

function CloudRibbon() {
  return (
    <svg
      className="h-8 w-1/2 shrink-0"
      viewBox="0 0 320 34"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M24 22H60C64 22 67 19 67 15.5C67 12.2 64.5 9.6 61.3 9.2C59.8 5.2 55.9 2.5 51.3 2.5C46.2 2.5 41.9 5.8 40.7 10.4C39.8 9.9 38.7 9.6 37.5 9.6C33.8 9.6 30.8 12.5 30.5 16.1C26.9 16.4 24 19 24 22Z"
        fill="#FFFFFF"
        fillOpacity="0.88"
      />
      <path
        d="M150 26H196C200 26 203 23 203 19.5C203 16 200 13.5 196.5 13.2C194.5 8.5 189.8 5.5 184.4 5.5C178.4 5.5 173.4 9.6 172 15C170.8 14.4 169.5 14 168 14C164 14 160.8 17 160.5 20.8C156 21 150 22.8 150 26Z"
        fill="#FFFFFF"
        fillOpacity="0.8"
      />
      <path
        d="M254 18H286C289 18 291 16 291 13.4C291 10.8 288.8 8.8 286.2 8.6C284.8 5.6 281.8 3.6 278.3 3.6C274.2 3.6 270.8 6.4 269.9 10.2C266.2 10.5 254 14 254 18Z"
        fill="#FFFFFF"
        fillOpacity="0.85"
      />
    </svg>
  );
}

function FarHillsRibbon({ watery }: { watery: boolean }) {
  return (
    <svg
      className="h-12 w-1/2 shrink-0"
      viewBox="0 0 320 48"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M0 48V34C28 18 62 16 96 28C130 40 164 14 206 20C248 26 284 12 320 26V48H0Z"
        fill={watery ? "#C3DBD7" : "#CDE2DA"}
      />
      <path
        d="M0 48V40C38 26 78 28 122 36C166 44 206 24 254 30C284 34 304 30 320 36V48H0Z"
        fill={watery ? "#AFCEC9" : "#B9D5CB"}
      />
      {watery && (
        /* 西湖远景三潭小亭剪影 */
        <g opacity="0.65" fill="#7EA6A0">
          <path d="M196 25L206 18L216 25H196Z" />
          <rect x="200" y="25" width="12" height="7" />
        </g>
      )}
    </svg>
  );
}

function MidSceneryRibbon({ variant }: { variant: TravelLoadingVariant }) {
  if (variant === "boat") {
    return (
      <svg className="h-10 w-1/2 shrink-0" viewBox="0 0 320 40" fill="none" aria-hidden="true">
        {/* 西湖远岸柳丝与小拱桥 */}
        <path d="M40 40C48 26 68 26 76 40H40Z" stroke="#85A7A0" strokeWidth="2.2" fill="#E3EFEA" />
        <circle cx="152" cy="24" r="9" fill="#8BB9AC" />
        <rect x="150.5" y="31" width="3" height="9" fill="#8D755C" />
        <circle cx="268" cy="26" r="8" fill="#9BC2B6" />
        <rect x="266.8" y="32" width="2.4" height="8" fill="#8D755C" />
      </svg>
    );
  }
  return (
    <svg className="h-10 w-1/2 shrink-0" viewBox="0 0 320 40" fill="none" aria-hidden="true">
      {/* 手绘圆树、松树与里程路牌 */}
      <g>
        <rect x="33" y="27" width="3.5" height="13" rx="1" fill="#7D6248" />
        <circle cx="35" cy="21" r="9" fill="#74AE9C" stroke="#4A3426" strokeWidth="1.2" />
        <circle cx="32" cy="18" r="2.5" fill="#9ACBB9" />
      </g>
      <g>
        <rect x="96" y="29" width="3" height="11" rx="1" fill="#7D6248" />
        <path d="M97.5 11L106 30H89L97.5 11Z" fill="#539382" stroke="#4A3426" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
      {/* 公路小路牌 */}
      <g>
        <rect x="166" y="24" width="2.5" height="16" fill="#7D6248" />
        <rect x="158" y="19" width="18" height="8" rx="2" fill="#FAF4E8" stroke="#4A3426" strokeWidth="1.2" />
        <line x1="162" y1="23" x2="172" y2="23" stroke="#E07A5F" strokeWidth="1.5" strokeLinecap="round" />
      </g>
      <g>
        <rect x="234" y="26" width="3.5" height="14" rx="1" fill="#7D6248" />
        <circle cx="236" cy="20" r="8.5" fill="#85BCAA" stroke="#4A3426" strokeWidth="1.2" />
      </g>
      <g>
        <rect x="289" y="28" width="3" height="12" rx="1" fill="#7D6248" />
        <path d="M290.5 13L298 30H283L290.5 13Z" fill="#609D8C" stroke="#4A3426" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

function ScrollingRoadTrack() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-[#E7DEC9] border-t border-[#CBBFA8] overflow-hidden">
      <motion.div
        className="flex h-full w-[200%] items-center"
        animate={{ x: ["0%", "-50%"] }}
        transition={{ duration: 2.1, repeat: Infinity, ease: "linear" }}
      >
        <svg className="h-3 w-1/2 shrink-0" viewBox="0 0 320 12" preserveAspectRatio="none" aria-hidden="true">
          <line
            x1="0"
            y1="6"
            x2="320"
            y2="6"
            stroke="#FAF6EC"
            strokeWidth="2.4"
            strokeDasharray="16 16"
            strokeLinecap="round"
          />
        </svg>
        <svg className="h-3 w-1/2 shrink-0" viewBox="0 0 320 12" preserveAspectRatio="none" aria-hidden="true">
          <line
            x1="0"
            y1="6"
            x2="320"
            y2="6"
            stroke="#FAF6EC"
            strokeWidth="2.4"
            strokeDasharray="16 16"
            strokeLinecap="round"
          />
        </svg>
      </motion.div>
    </div>
  );
}

function ScrollingRailTrack() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-[#DFD7C8] border-t border-[#8B7D6B] overflow-hidden">
      <div className="h-[2.5px] w-full bg-[#7A8482]" />
      <motion.div
        className="flex h-4 w-[200%] items-start"
        animate={{ x: ["0%", "-50%"] }}
        transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
      >
        {[0, 1].map((dup) => (
          <svg
            key={dup}
            className="h-4 w-1/2 shrink-0"
            viewBox="0 0 320 16"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {Array.from({ length: 16 }).map((_, i) => (
              <rect
                key={i}
                x={i * 20 + 4}
                y="1"
                width="9"
                height="6"
                rx="1"
                fill="#8E6F52"
              />
            ))}
          </svg>
        ))}
      </motion.div>
    </div>
  );
}

function ScrollingWaterTrack() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-b from-[#94C4BA] to-[#74AFA3] overflow-hidden">
      <motion.div
        className="flex h-full w-[200%] items-center"
        animate={{ x: ["0%", "-50%"] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: "linear" }}
      >
        {[0, 1].map((dup) => (
          <svg
            key={dup}
            className="h-6 w-1/2 shrink-0"
            viewBox="0 0 320 24"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 7 Q20 2 40 7 T80 7 T120 7 T160 7 T200 7 T240 7 T280 7 T320 7"
              fill="none"
              stroke="#DDF1EC"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M12 16 Q32 12 52 16 T92 16 T132 16 T172 16 T212 16 T252 16 T292 16"
              fill="none"
              stroke="#BFE0D8"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.8"
            />
          </svg>
        ))}
      </motion.div>
    </div>
  );
}

function ScrollingCloudDeck() {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 flex h-7 w-[200%]"
      animate={{ x: ["0%", "-50%"] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: "linear" }}
    >
      {[0, 1].map((dup) => (
        <svg
          key={dup}
          className="h-7 w-1/2 shrink-0"
          viewBox="0 0 320 28"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 28V16C18 8 42 8 60 17C80 7 110 8 128 18C148 9 180 7 204 17C226 8 258 9 278 18C294 11 308 11 320 16V28H0Z"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
        </svg>
      ))}
    </motion.div>
  );
}

/** 同画风原生手绘水彩复古露营巴士：独立拆分的前后正圆水彩车轮 60fps 真实滚动 + 柔暖前照车灯光束！ */
function WatercolorCampBus() {
  return (
    <div className="relative" style={{ width: 118, height: 96 }}>
      {/* 柔和地面接触投影 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[10%] right-[12%] bottom-[1px] h-2 rounded-full bg-[#4A3426]/18 blur-[1.5px]"
      />

      {/* 车头暖黄前照灯光束 */}
      <svg
        aria-hidden="true"
        width="36"
        height="26"
        viewBox="0 0 36 26"
        fill="none"
        className="pointer-events-none absolute -right-7 bottom-3.5"
      >
        <defs>
          <linearGradient id="wcBusBeam" x1="0" y1="12" x2="36" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBE08C" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#FBE08C" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 7L36 1V25L0 17Z" fill="url(#wcBusBeam)" />
      </svg>

      {/* 手绘水彩车身（带轻微避震呼吸起伏） */}
      <motion.img
        src="/mascot/v7-travel/bus_body.png?v1"
        alt="知伴手绘水彩复古露营巴士"
        draggable={false}
        animate={{ y: [0, -1.5, 0.3, -1, 0] }}
        transition={{ duration: 0.72, repeat: Infinity, ease: "easeInOut" }}
        className="relative z-10 block h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(74,52,38,0.14)]"
      />

      {/* 后轮（精准对准 wheel_meta 坐标，顺时针真实旋转！） */}
      <motion.img
        src="/mascot/v7-travel/bus_wheel_rear.png?v1"
        alt=""
        draggable={false}
        animate={{ rotate: [0, 360] }}
        transition={{ duration: 0.58, repeat: Infinity, ease: "linear" }}
        style={{
          left: "21.496%",
          top: "88.119%",
          width: "18.757%",
          height: "22.938%",
          marginLeft: "-9.378%",
          marginTop: "-11.469%",
        }}
        className="pointer-events-none absolute z-20 block"
      />

      {/* 前轮（精准对准 wheel_meta 坐标，顺时针真实旋转！） */}
      <motion.img
        src="/mascot/v7-travel/bus_wheel_front.png?v1"
        alt=""
        draggable={false}
        animate={{ rotate: [0, 360] }}
        transition={{ duration: 0.58, repeat: Infinity, ease: "linear" }}
        style={{
          left: "69.336%",
          top: "87.758%",
          width: "19.389%",
          height: "23.711%",
          marginLeft: "-9.694%",
          marginTop: "-11.855%",
        }}
        className="pointer-events-none absolute z-20 block"
      />
    </div>
  );
}

/** 同画风原生手绘水彩江南雨天画舫：暖灯微光 + 湖面柔晃 */
function WatercolorRainBoat() {
  return (
    <div className="relative" style={{ width: 122, height: 87 }}>
      {/* 两盏纸灯笼的温暖微光晕 */}
      <motion.span
        aria-hidden="true"
        animate={{ opacity: [0.35, 0.68, 0.35], scale: [0.95, 1.12, 0.95] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[42%] top-[28%] h-7 w-7 rounded-full bg-[#F8C46C]/60 blur-md"
      />
      <motion.span
        aria-hidden="true"
        animate={{ opacity: [0.35, 0.68, 0.35], scale: [0.95, 1.12, 0.95] }}
        transition={{ duration: 2.2, delay: 0.5, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute right-[10%] top-[26%] h-7 w-7 rounded-full bg-[#F8C46C]/60 blur-md"
      />
      <img
        src="/mascot/v7-travel/boat_full.png?v1"
        alt="知伴手绘水彩江南雨天小画舫"
        draggable={false}
        className="relative z-10 block h-full w-full object-contain drop-shadow-[0_4px_6px_rgba(46,90,82,0.22)]"
      />
    </div>
  );
}

/** 精致复古两节绿皮风景火车（暖灯拱窗 + 旋转耦合车轮 + 车头灯） */
function ScenicGreenTrainSvg() {
  return (
    <svg width="132" height="54" viewBox="0 0 132 54" fill="none" aria-hidden="true">
      <ellipse cx="64" cy="49" rx="56" ry="3" fill="#4A3426" fillOpacity="0.14" />

      {/* 后节风景车厢 */}
      <rect x="6" y="16" width="48" height="26" rx="5" fill="#478C7E" stroke="#4A3426" strokeWidth="2" />
      <path d="M10 16H50C52 16 53 17.5 53 20H7C7 17.5 8 16 10 16Z" fill="#FAF4E8" stroke="#4A3426" strokeWidth="1.4" />
      <rect x="12" y="22" width="10" height="9" rx="2.5" fill="#FFF7E4" stroke="#4A3426" strokeWidth="1.4" />
      <rect x="25" y="22" width="10" height="9" rx="2.5" fill="#FFF7E4" stroke="#4A3426" strokeWidth="1.4" />
      <rect x="38" y="22" width="10" height="9" rx="2.5" fill="#FFF7E4" stroke="#4A3426" strokeWidth="1.4" />
      <line x1="7" y1="35" x2="53" y2="35" stroke="#E07A5F" strokeWidth="2.4" />

      {/* 车厢连接钩 */}
      <rect x="54" y="32" width="9" height="4" rx="1.5" fill="#4A3426" />

      {/* 复古流线火车头 */}
      <rect x="74" y="8" width="8" height="8" rx="2" fill="#4A3426" />
      <path
        d="M62 15H104C113 15 120 22 121 33V42H62V15Z"
        fill="#2E7D6F"
        stroke="#4A3426"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M63 15H101C105 15 107 17 108 19.5H63V15Z" fill="#FAF4E8" stroke="#4A3426" strokeWidth="1.4" />
      <rect x="68" y="21" width="14" height="10" rx="2.5" fill="#FFF7E4" stroke="#4A3426" strokeWidth="1.4" />
      <path d="M86 21H104C108.5 21 112 24.5 113.5 31H86V21Z" fill="#FFF7E4" stroke="#4A3426" strokeWidth="1.4" />
      <line x1="63" y1="35" x2="120" y2="35" stroke="#E07A5F" strokeWidth="2.5" />
      <circle cx="118" cy="37.5" r="2.8" fill="#FBE08C" stroke="#4A3426" strokeWidth="1.2" />

      {/* 旋转车轮 */}
      {[18, 42, 76, 106].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="44" r="6" fill="#4A3426" />
          <motion.g
            animate={{ rotate: 360 }}
            transition={{ duration: 0.62, repeat: Infinity, ease: "linear" }}
            style={{ transformOrigin: `${cx}px 44px` }}
          >
            <circle cx={cx} cy="44" r="3" fill="#FAF4E8" />
            <line x1={cx - 2.6} y1="44" x2={cx + 2.6} y2="44" stroke="#4A3426" strokeWidth="1.1" />
          </motion.g>
        </g>
      ))}
    </svg>
  );
}

/** 治愈复古螺旋桨旅行小飞机（真实旋转螺旋桨 + 飘动丝带） */
function TravelPropPlaneSvg() {
  return (
    <svg width="108" height="52" viewBox="0 0 108 52" fill="none" aria-hidden="true">
      {/* 尾翼飘带 */}
      <motion.path
        d="M4 22Q10 19 16 23"
        stroke="#E07A5F"
        strokeWidth="2.2"
        strokeLinecap="round"
        animate={{ d: ["M4 22Q10 18 16 23", "M4 24Q10 27 16 23", "M4 22Q10 18 16 23"] }}
        transition={{ duration: 0.8, repeat: Infinity }}
      />
      {/* 尾翼 */}
      <path d="M22 25L15 11H25L33 22" fill="#E07A5F" stroke="#4A3426" strokeWidth="2" strokeLinejoin="round" />
      {/* 圆润机身 */}
      <path
        d="M17 27C17 21 26 18 46 18H76C88 18 96 22.5 96 28C96 33.5 88 37 76 37H31L17 27Z"
        fill="#FFFBF2"
        stroke="#4A3426"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* 青绿腰线与主翼 */}
      <path d="M22 30H94" stroke="#2E7D6F" strokeWidth="3" />
      <path d="M46 27L35 45H51L63 29" fill="#2E7D6F" stroke="#4A3426" strokeWidth="2" strokeLinejoin="round" />
      {/* 圆形舷窗 */}
      <circle cx="52" cy="24.5" r="3" fill="#EBF6F3" stroke="#4A3426" strokeWidth="1.3" />
      <circle cx="63" cy="24.5" r="3" fill="#EBF6F3" stroke="#4A3426" strokeWidth="1.3" />
      <circle cx="75" cy="24.5" r="3.4" fill="#FFF2D6" stroke="#4A3426" strokeWidth="1.3" />
      {/* 螺旋桨高速旋转 */}
      <ellipse cx="98" cy="28" rx="2.6" ry="3.4" fill="#E07A5F" stroke="#4A3426" strokeWidth="1.4" />
      <motion.line
        x1="101"
        y1="14"
        x2="101"
        y2="42"
        stroke="#4A3426"
        strokeWidth="2.4"
        strokeLinecap="round"
        animate={{ scaleY: [1, 0.25, 1], opacity: [0.9, 0.45, 0.9] }}
        transition={{ duration: 0.16, repeat: Infinity, ease: "linear" }}
        style={{ transformOrigin: "101px 28px" }}
      />
    </svg>
  );
}
