"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BedDouble, Info, MapPin, ShieldCheck, X } from "lucide-react";

const COMPANION_STEPS = [
  {
    num: "01",
    title: "私下说真话",
    desc: "每人独立填写预算上限、步行承受度与忌口，彼此不公开原始数字。",
    img: "/mascot/v7-poses/02_privacy.png",
  },
  {
    num: "02",
    title: "排好路线与酒店",
    desc: "按住宿片区串联顺路餐厅与公交/打车费，生成兼顾差异的备选方案。",
    img: "/mascot/v7-poses/03_thinking.png",
  },
  {
    num: "03",
    title: "路上好商量",
    desc: "到站点亮行程地图与手账；遇下雨或走累时，公开双备选平滑调整。",
    img: "/mascot/v7-poses/05_care.png",
  },
] as const;

export function AboutSyncTripButton({
  variant = "light",
  label = "关于知伴",
}: {
  variant?: "light" | "dark";
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const modalNode =
    open && mounted
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="关于知伴 · SyncTrip"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[1260] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-[#E5DDD0] bg-[#FFFDF9] shadow-[0_24px_60px_rgba(22,36,30,0.28)]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#EAE2D4] bg-gradient-to-r from-[#EEF7F2] via-[#FFFDF9] to-[#FBF5EA] px-5 py-4">
                <div>
                  <p className="text-[10.5px] font-semibold tracking-[0.16em] text-[#3B6D5F] uppercase">
                    SYNCTRIP · 产品说明
                  </p>
                  <h2 className="font-editorial text-lg font-bold text-[#1B332B]">
                    知伴 · 双层陪伴 AI 协作旅行助手
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="关闭产品说明"
                  onClick={() => setOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#5C6660] hover:bg-[#F1ECE2]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs text-[#43524B]">
                {/* 产品定位 */}
                <div className="space-y-2.5">
                  <p className="leading-relaxed">
                    面向 2–5 人短途结伴出游。每人私下填好预算、步数与忌口，知伴替你们合并路线、核算住宿与车费，到站逐个点亮并生成手账卡——既做小队的 AI 随行伙伴，也护住朋友间的真实陪伴。
                  </p>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-[#274B40]">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#D5DFD8] bg-[#F5FAF7] px-2.5 py-1">
                      <ShieldCheck className="h-3 w-3 text-[#2E7D6F]" />
                      底线保密
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#D5DFD8] bg-[#F5FAF7] px-2.5 py-1">
                      <BedDouble className="h-3 w-3 text-[#B67A28]" />
                      飞猪酒店与车费
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#D5DFD8] bg-[#F5FAF7] px-2.5 py-1">
                      <MapPin className="h-3 w-3 text-[#C26A4A]" />
                      全国足迹点亮
                    </span>
                  </div>
                </div>

                {/* 知伴如何陪你们出行 */}
                <div className="space-y-2.5">
                  <h3 className="font-editorial text-sm font-bold text-[#1E3B33]">
                    知伴如何陪你们出行
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {COMPANION_STEPS.map((step) => (
                      <div
                        key={step.num}
                        className="flex items-center gap-3 rounded-2xl border border-[#E6DFD2] bg-[#FAF8F3] p-3 sm:flex-col sm:items-start sm:gap-2"
                      >
                        <img
                          src={step.img}
                          alt={step.title}
                          className="h-12 w-12 shrink-0 object-contain sm:h-14 sm:w-14"
                        />
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-semibold text-[#B46243]">
                              {step.num}
                            </span>
                            <span className="font-bold text-[#1E3B33]">
                              {step.title}
                            </span>
                          </div>
                          <p className="text-[11px] leading-relaxed text-[#626E69]">
                            {step.desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 为什么长在知乎 */}
                <div className="space-y-2.5 rounded-2xl border border-[#DCE3E8] bg-gradient-to-br from-[#F4F8FC] via-[#FFFDF9] to-[#EFF6F2] p-3.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#056DE8] text-[10.5px] font-bold text-white">
                      知
                    </span>
                    <h3 className="font-editorial text-[13px] font-bold text-[#1D352D]">
                      为什么长在知乎，而不是又一个普通攻略工具？
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-[#EAE4D8] bg-white/85 px-3 py-2">
                      <p className="text-[10.5px] font-semibold text-[#5E6863]">
                        内容种草平台
                      </p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-[#7A847F]">
                        单人找机位与打卡，越刷越容易塞成特种兵
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EAE4D8] bg-white/85 px-3 py-2">
                      <p className="text-[10.5px] font-semibold text-[#5E6863]">
                        高德地图 · 已接入
                      </p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-[#7A847F]">
                        负责“怎么走最快”的路线、公交与打车效率
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EAE4D8] bg-white/85 px-3 py-2">
                      <p className="text-[10.5px] font-semibold text-[#5E6863]">
                        飞猪酒店 · 已接入
                      </p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-[#7A847F]">
                        负责“住哪里划算”的房型分房与预订履约
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#BBD6CB] bg-gradient-to-br from-[#E7F4EE] to-[#EEF5FD] px-3 py-2">
                      <p className="text-[10.5px] font-bold text-[#1B4B3E]">
                        知伴 × 知乎
                      </p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-[#36564B]">
                        用知乎理性讨论做第三方依据，让同行更合拍
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          variant === "dark"
            ? "inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-medium text-[#EEF4F1] backdrop-blur-xs transition hover:bg-white/20"
            : "inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D5DFD8] bg-white/90 px-3 py-1.5 text-[11px] font-medium text-[#355248] shadow-2xs transition hover:border-[#244D43]/40 hover:bg-[#EFF6F2]"
        }
      >
        <Info className="h-3.5 w-3.5" />
        {label}
      </button>

      {modalNode}
    </>
  );
}
