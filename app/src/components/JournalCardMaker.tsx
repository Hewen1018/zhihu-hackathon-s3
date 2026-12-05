"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  Check,
  Download,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  JOURNAL_STAMPS,
  JOURNAL_STYLE_META,
  getDefaultSpotPhoto,
  getFoxJournalNotes,
  getJournalNotePrompts,
  resolveJournalPhotoUrl,
  type JournalCardCategory,
  type JournalCardRecord,
  type JournalCardStyle,
} from "@/lib/journalCard";

interface JournalCardMakerProps {
  /** 唯一归属键，例如 tripId:day:stopId 或 demo-nanjing:nj-fuzimiao */
  scopeKey: string;
  city: string;
  placeName: string;
  category: JournalCardCategory;
  dateLabel?: string;
  /** 可选：保存手账卡时若站点未点亮，可自动顺手点亮 */
  onSaved?: () => void;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const ch of text) {
    if (ch === "\n") {
      lines.push(line);
      line = "";
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function exportJournalCardPng(card: {
  city: string;
  placeName: string;
  note: string;
  style: JournalCardStyle;
  stamp: string;
  rating: number | null;
  photoUrl: string;
  dateLabel: string;
  foxNote?: string;
}) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // 1) 背景纸张
  if (card.style === "sticker") {
    ctx.fillStyle = "#FCFBF7";
    ctx.fillRect(0, 0, W, H);
    // 淡淡的活页横线
    ctx.strokeStyle = "#EFEAE0";
    ctx.lineWidth = 2;
    for (let y = 110; y < H - 60; y += 54) {
      ctx.beginPath();
      ctx.moveTo(92, y);
      ctx.lineTo(W - 44, y);
      ctx.stroke();
    }
    // 左侧活页装订圆孔
    for (let hy = 156; hy < H - 110; hy += 120) {
      ctx.beginPath();
      ctx.arc(48, hy, 13, 0, Math.PI * 2);
      ctx.fillStyle = "#F0EBE1";
      ctx.fill();
      ctx.strokeStyle = "#E1DACB";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else if (card.style === "watercolor") {
    ctx.fillStyle = "#FAF7F1";
    ctx.fillRect(0, 0, W, H);
    const g1 = ctx.createRadialGradient(160, 180, 20, 160, 180, 480);
    g1.addColorStop(0, "rgba(196, 226, 213, 0.58)");
    g1.addColorStop(1, "rgba(196, 226, 213, 0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createRadialGradient(920, 1140, 20, 920, 1140, 520);
    g2.addColorStop(0, "rgba(246, 210, 188, 0.56)");
    g2.addColorStop(1, "rgba(246, 210, 188, 0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = "#C9D7CF";
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 42);
    ctx.stroke();
    ctx.restore();
  } else if (card.style === "postcard") {
    ctx.fillStyle = "#F8F2E6";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#DCCFBB";
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 24);
    ctx.stroke();
  } else if (card.style === "foodie") {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#FDF1E8");
    grad.addColorStop(1, "#FFFBF5");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#ECCDBB";
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 40, 40, W - 80, H - 80, 36);
    ctx.stroke();
  } else {
    // polaroid
    ctx.fillStyle = "#F4EFE6";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.shadowColor = "rgba(30, 50, 42, 0.14)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, 72, 92, W - 144, H - 184, 24);
    ctx.fill();
    ctx.restore();
  }

  // 2) 加载照片
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("load image failed"));
    img.src = card.photoUrl;
  });

  const px = card.style === "polaroid" ? 116 : card.style === "sticker" ? 148 : 96;
  const py = card.style === "polaroid" ? 148 : card.style === "sticker" ? 176 : 148;
  const pw = W - px * 2 + (card.style === "sticker" ? 36 : 0);
  const ph = Math.round(pw * 0.76);
  const pr = card.style === "polaroid" ? 12 : card.style === "sticker" ? 42 : 28;

  if (card.style === "sticker") {
    ctx.save();
    ctx.translate(px + pw / 2, py + ph / 2);
    ctx.rotate(-0.028);
    // 柔和投影 + 白边剪纸底框
    ctx.save();
    ctx.shadowColor = "rgba(42, 36, 28, 0.14)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, -pw / 2 - 22, -ph / 2 - 22, pw + 44, ph + 44, pr + 14);
    ctx.fill();
    ctx.restore();
    // 外圈虚线剪裁边
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = "#C9C0B0";
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, -pw / 2 - 28, -ph / 2 - 28, pw + 56, ph + 56, pr + 18);
    ctx.stroke();
    ctx.restore();
    // 照片裁剪
    ctx.save();
    drawRoundedRect(ctx, -pw / 2, -ph / 2, pw, ph, pr);
    ctx.clip();
    const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const boxRatio = pw / ph;
    let sx = 0,
      sy = 0,
      sw = img.naturalWidth,
      sh = img.naturalHeight;
    if (imgRatio > boxRatio) {
      sw = img.naturalHeight * boxRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / boxRatio;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, -pw / 2, -ph / 2, pw, ph);
    ctx.restore();
    // 右下角纸胶带装饰
    ctx.save();
    ctx.translate(pw / 2 - 52, ph / 2 + 12);
    ctx.rotate(-0.18);
    ctx.fillStyle = "rgba(241, 214, 186, 0.85)";
    drawRoundedRect(ctx, -64, -18, 128, 36, 8);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  } else {
    ctx.save();
    drawRoundedRect(ctx, px, py, pw, ph, pr);
    ctx.clip();
    const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const boxRatio = pw / ph;
    let sx = 0,
      sy = 0,
      sw = img.naturalWidth,
      sh = img.naturalHeight;
    if (imgRatio > boxRatio) {
      sw = img.naturalHeight * boxRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / boxRatio;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, px, py, pw, ph);
    ctx.restore();
  }

  // 拍立得顶部半透明纸胶带
  if (card.style === "polaroid") {
    ctx.save();
    ctx.translate(W / 2, 108);
    ctx.rotate(-0.04);
    ctx.fillStyle = "rgba(182, 214, 198, 0.68)";
    ctx.fillRect(-130, -28, 260, 54);
    ctx.restore();
  }

  // 顶部小眉标
  ctx.fillStyle = card.style === "foodie" ? "#B45134" : "#3B6B5E";
  ctx.font = '600 26px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(
    card.style === "sticker"
      ? `STICKER LOG · ${card.city}`
      : card.style === "foodie"
        ? `FOODIE NOTE · ${card.city}`
        : card.style === "postcard"
          ? `POSTCARD · ${card.city}`
          : `SYNCTRIP JOURNAL · ${card.city}`,
    card.style === "sticker" ? 112 : px,
    card.style === "polaroid" ? 132 : 112
  );

  // 复古小邮戳印章（照片右下/右上角）
  if (card.stamp) {
    ctx.save();
    ctx.translate(px + pw - 92, py + ph - 18);
    ctx.rotate(-0.14);
    ctx.fillStyle =
      card.style === "foodie"
        ? "rgba(255, 248, 242, 0.94)"
        : "rgba(255, 253, 248, 0.94)";
    ctx.strokeStyle = card.style === "foodie" ? "#C55636" : "#286A59";
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, -98, -32, 196, 64, 32);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = card.style === "foodie" ? "#B44829" : "#1F5749";
    ctx.font = '700 28px "Songti SC", "STSong", serif';
    ctx.textAlign = "center";
    ctx.fillText(card.stamp, 0, 10);
    ctx.restore();
  }

  // 3) 文字区
  const textY = py + ph + 86;
  ctx.textAlign = "left";
  ctx.fillStyle = "#1E3029";
  ctx.font = '700 44px "Songti SC", "STSong", "Noto Serif SC", serif';
  ctx.fillText(card.placeName.slice(0, 18), px, textY);

  if (card.rating) {
    ctx.fillStyle = "#D49321";
    ctx.font = '600 30px "PingFang SC", sans-serif';
    ctx.fillText(
      `${"★".repeat(card.rating)}${"☆".repeat(5 - card.rating)}  ${card.rating}.0`,
      px,
      textY + 48
    );
  }

  const noteStartY = textY + (card.rating ? 108 : 70);
  if (card.style === "postcard") {
    ctx.strokeStyle = "#E2D6C1";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px, noteStartY + i * 58 + 14);
      ctx.lineTo(px + pw, noteStartY + i * 58 + 14);
      ctx.stroke();
    }
  }

  const displayNote = card.note.trim() || "把这一刻的风景与味道，留在旅途手账里。";
  ctx.fillStyle = "#35433D";
  ctx.font = '400 32px "Songti SC", "STSong", "PingFang SC", serif';
  const lines = wrapCanvasText(ctx, `“${displayNote}”`, pw - 8).slice(
    0,
    card.foxNote?.trim() ? 2 : 4
  );
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, px, noteStartY + idx * 52);
  });

  // 底部日期 & 知伴落款
  const footY = card.style === "polaroid" ? H - 128 : H - 84;

  // 可选：知伴随行小批注 + 小雪狐印章
  const cleanFox = (card.foxNote ?? "").trim();
  if (cleanFox) {
    const boxH = 88;
    const boxY = footY - boxH - 34;
    ctx.save();
    ctx.fillStyle =
      card.style === "foodie"
        ? "rgba(253, 240, 230, 0.92)"
        : "rgba(235, 245, 240, 0.92)";
    ctx.strokeStyle = card.style === "foodie" ? "#EACAB7" : "#C9DDD3";
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, px, boxY, pw, boxH, 24);
    ctx.fill();
    ctx.stroke();

    // 加载小雪狐头像印章（失败不影响导出）
    try {
      const foxImg = new Image();
      foxImg.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        foxImg.onload = () => resolve();
        foxImg.onerror = () => reject(new Error("fox stamp failed"));
        foxImg.src = "/mascot/v7-poses/04_happy.png";
      });
      const ax = px + 18;
      const ay = boxY + 14;
      const as = 60;
      ctx.save();
      ctx.beginPath();
      ctx.arc(ax + as / 2, ay + as / 2, as / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.clip();
      ctx.drawImage(foxImg, ax, ay, as, as);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(ax + as / 2, ay + as / 2, as / 2, 0, Math.PI * 2);
      ctx.strokeStyle = "#DFD5C2";
      ctx.lineWidth = 2;
      ctx.stroke();
    } catch {
      // ignore avatar stamp load failure
    }

    ctx.textAlign = "left";
    ctx.fillStyle = card.style === "foodie" ? "#A64A2D" : "#215A4C";
    ctx.font = '600 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("知伴随行批注", px + 94, boxY + 34);
    ctx.fillStyle = "#3B4A44";
    ctx.font = '400 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    const foxLines = wrapCanvasText(ctx, cleanFox, pw - 118);
    ctx.fillText(foxLines[0] ?? cleanFox.slice(0, 26), px + 94, boxY + 67);
    ctx.restore();
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#7B8680";
  ctx.font = '500 24px "PingFang SC", sans-serif';
  ctx.fillText(`${card.dateLabel} · ${card.city}`, px, footY);
  ctx.textAlign = "right";
  ctx.fillText("知伴 · SyncTrip 随行手账", px + pw, footY);

  const link = document.createElement("a");
  link.download = `知伴手账-${card.city}-${card.placeName.slice(0, 12)}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function JournalCardPreview({
  city,
  placeName,
  note,
  style,
  stamp,
  rating,
  photoUrl,
  dateLabel,
  foxNote,
  compact = false,
}: {
  city: string;
  placeName: string;
  note: string;
  style: JournalCardStyle;
  stamp: string;
  rating: number | null;
  photoUrl: string;
  dateLabel: string;
  foxNote?: string;
  compact?: boolean;
}) {
  const displayNote =
    note.trim() || "把这一刻的味道与微风，随手写进旅途手账里。";

  const frameClass =
    style === "sticker"
      ? "border border-[#E7E1D4] rounded-[24px] shadow-[0_10px_26px_rgba(38,44,38,0.08)]"
      : style === "polaroid"
        ? "bg-white border border-[#E5DED1] shadow-[0_12px_28px_rgba(32,52,44,0.11)] rounded-xl"
        : style === "watercolor"
          ? "border border-dashed border-[#BFCFCA] rounded-[22px] shadow-[0_8px_24px_rgba(36,77,67,0.08)]"
          : style === "postcard"
            ? "bg-[#FAF4E8] border border-[#DED1BB] rounded-2xl shadow-[0_8px_22px_rgba(92,70,38,0.08)]"
            : "bg-gradient-to-br from-[#FDF1E8] via-[#FFFBF6] to-[#FFFDF9] border border-[#ECCDBE] rounded-[22px] shadow-[0_8px_22px_rgba(168,74,46,0.08)]";

  const frameStyle =
    style === "sticker"
      ? {
          backgroundColor: "#FCFBF7",
          backgroundImage:
            "repeating-linear-gradient(to bottom, transparent 0px, transparent 23px, rgba(224,216,200,0.42) 23px, rgba(224,216,200,0.42) 24px)",
        }
      : style === "watercolor"
        ? {
            backgroundColor: "#FAF7F1",
            backgroundImage:
              "radial-gradient(circle at 12% 10%, rgba(198,228,215,0.58), transparent 48%), radial-gradient(circle at 90% 88%, rgba(249,216,195,0.58), transparent 46%)",
          }
        : undefined;

  return (
    <div
      style={frameStyle}
      className={`relative overflow-hidden transition-all duration-300 ${frameClass} ${
        compact
          ? style === "sticker"
            ? "p-2.5 pl-4"
            : "p-2.5"
          : style === "sticker"
            ? "p-4 pl-7 sm:p-4 sm:pl-8"
            : "p-3.5 sm:p-4"
      }`}
    >
      {/* 活页贴纸左侧打孔 */}
      {style === "sticker" && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-3 bottom-3 flex flex-col justify-between ${
            compact ? "left-1.5" : "left-2.5"
          }`}
        >
          {(compact ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5, 6]).map((dot) => (
            <span
              key={dot}
              className={`block rounded-full border border-[#E2DACB] bg-[#F2EDE3]/90 ${
                compact ? "h-1.5 w-1.5" : "h-2.5 w-2.5"
              }`}
            />
          ))}
        </div>
      )}
      {/* 拍立得纸胶带装饰 */}
      {style === "polaroid" && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -rotate-2 rounded-xs bg-[#B9D8C8]/70 backdrop-blur-2xs ${
            compact ? "top-0.5 h-2.5 w-14" : "top-1 h-4 w-24"
          }`}
        />
      )}

      {/* 顶部手账眉标 */}
      <div className="mb-2 flex items-center justify-between gap-2 text-[9.5px] font-semibold tracking-[0.14em] uppercase">
        <span
          className={
            style === "foodie"
              ? "text-[#B54E31]"
              : style === "postcard"
                ? "text-[#7E6337]"
                : "text-[#35695B]"
          }
        >
          {style === "sticker"
            ? `STICKER LOG · ${city}`
            : style === "foodie"
              ? `FOODIE NOTE · ${city}`
              : style === "postcard"
                ? `POSTCARD · ${city}`
                : `JOURNAL · ${city}`}
        </span>
        {style === "postcard" && !compact && (
          <span className="rounded border border-dashed border-[#CBBBA0] px-1.5 py-0.5 text-[8.5px] tracking-normal text-[#876D43]">
            邮票区 · {dateLabel.slice(5)}
          </span>
        )}
      </div>

      {/* 照片区 */}
      {style === "sticker" ? (
        <div className={compact ? "px-1 py-1" : "px-2 py-1.5"}>
          <div
            className={`relative -rotate-[1.6deg] rounded-[22px] border border-dashed border-[#C7BEB0] p-1 transition ${
              compact ? "rounded-[14px] p-0.5" : ""
            }`}
          >
            <div
              className={`relative aspect-[4/3] w-full overflow-hidden border-white bg-[#EFEAE0] shadow-[0_8px_20px_rgba(44,38,28,0.12)] ${
                compact
                  ? "rounded-[11px] border-[3px]"
                  : "rounded-[18px] border-[6px]"
              }`}
            >
              <img
                src={photoUrl}
                alt={placeName}
                className="h-full w-full object-cover"
              />
              {stamp && (
                <span
                  className={`pointer-events-none absolute top-2 right-2 rotate-6 rounded-full border-[1.5px] border-[#C75A3A] bg-[#FFFDF9]/94 px-2 py-0.5 font-editorial font-bold text-[#B34728] shadow-xs ${
                    compact ? "text-[8px]" : "text-[10px]"
                  }`}
                >
                  {stamp}
                </span>
              )}
            </div>
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute right-4 -bottom-1.5 -rotate-6 rounded-xs bg-[#EED3B7]/85 ${
                compact ? "h-1.5 w-7" : "h-3 w-12"
              }`}
            />
          </div>
        </div>
      ) : (
        <div
          className={`relative aspect-[4/3] w-full overflow-hidden bg-[#EFEAE0] ${
            style === "polaroid" ? "rounded-[6px]" : "rounded-xl"
          }`}
        >
          <img
            src={photoUrl}
            alt={placeName}
            className="h-full w-full object-cover"
          />
          {stamp && (
            <span
              className={`pointer-events-none absolute right-2 bottom-2 -rotate-6 rounded-full border-[1.5px] bg-[#FFFDF9]/92 px-2 py-0.5 font-editorial font-bold shadow-xs backdrop-blur-xs ${
                compact ? "text-[9px]" : "text-[11px]"
              } ${
                style === "foodie"
                  ? "border-[#C75A3A] text-[#B34728]"
                  : "border-[#2B6B5A] text-[#1F5648]"
              }`}
            >
              {stamp}
            </span>
          )}
        </div>
      )}

      {/* 标题与随手写的一句话 */}
      <div
        className={`${compact ? "mt-2 space-y-0.5" : "mt-3 space-y-1.5"} ${
          style === "sticker" ? "text-center" : ""
        }`}
      >
        <div
          className={`flex items-center gap-2 ${
            style === "sticker" ? "justify-center" : "justify-between"
          }`}
        >
          <h4
            className={`font-editorial truncate font-bold text-[#1D3028] ${
              compact ? "text-xs" : "text-base"
            }`}
          >
            {placeName}
          </h4>
          {rating !== null && (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[#B67B16]">
              <Star className="h-3 w-3 fill-[#DC9D28] text-[#DC9D28]" />
              {rating}.0
            </span>
          )}
        </div>

        <p
          className={`font-editorial text-[#35433D] ${
            compact
              ? "line-clamp-2 text-[11px] leading-snug"
              : "text-[13px] leading-[1.75]"
          } ${
            style === "postcard" && !compact
              ? "border-t border-b border-dashed border-[#DFD2BC] py-1.5"
              : ""
          }`}
        >
          “{displayNote}”
        </p>

        {!compact && foxNote?.trim() && (
          <div
            className={`mt-2 flex items-center gap-2 rounded-xl border px-2.5 py-2 ${
              style === "foodie"
                ? "border-[#ECD0BF] bg-[#FDF2EA]/90"
                : "border-[#D1E1D9] bg-[#EEF6F2]/90"
            }`}
          >
            <img
              src="/mascot/v7-poses/04_happy.png"
              alt="知伴印章"
              className="h-7 w-7 shrink-0 rounded-full border border-[#DFD5C2] bg-white object-cover object-top"
            />
            <div className="min-w-0 flex-1 leading-snug">
              <span
                className={`mr-1 text-[9.5px] font-semibold ${
                  style === "foodie" ? "text-[#A64A2D]" : "text-[#215A4C]"
                }`}
              >
                知伴随行章
              </span>
              <p className="text-[11px] text-[#3B4A44]">{foxNote.trim()}</p>
            </div>
          </div>
        )}

        {!compact && (
          <div className="flex items-center justify-between pt-1 text-[10px] text-[#7D8882]">
            <span>{dateLabel}</span>
            <span>知伴 · 随行手账</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function JournalCardMaker({
  scopeKey,
  city,
  placeName,
  category,
  dateLabel,
  onSaved,
}: JournalCardMakerProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const defaultPhoto = useMemo(
    () => getDefaultSpotPhoto(city, placeName, category),
    [city, placeName, category]
  );
  const prompts = useMemo(() => getJournalNotePrompts(category), [category]);
  const todayLabel = dateLabel || new Date().toISOString().slice(0, 10);

  const [open, setOpen] = useState(false);
  const [cards, setCards] = useState<JournalCardRecord[]>([]);
  const [style, setStyle] = useState<JournalCardStyle>("sticker");
  const [stamp, setStamp] = useState<string>(
    category === "meal" ? "美味打卡" : "到此一游"
  );
  const [rating, setRating] = useState<number | null>(
    category === "meal" ? 5 : null
  );
  const [note, setNote] = useState<string>("");
  const [includeFoxNote, setIncludeFoxNote] = useState<boolean>(true);
  const [foxNoteIdx, setFoxNoteIdx] = useState<number>(0);
  const [foxNoteCustom, setFoxNoteCustom] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string>(defaultPhoto);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [viewingCard, setViewingCard] = useState<JournalCardRecord | null>(null);

  const foxCandidates = useMemo(
    () => getFoxJournalNotes(category, stamp),
    [category, stamp]
  );
  const effectiveFoxNote = includeFoxNote
    ? (foxNoteCustom ?? foxCandidates[foxNoteIdx % foxCandidates.length] ?? "").trim()
    : "";

  // 切换站点时重置默认风格/参考图并加载已保存的手账卡
  useEffect(() => {
    setPhoto(defaultPhoto);
    setStyle("sticker");
    setStamp(category === "meal" ? "美味打卡" : "到此一游");
    setRating(category === "meal" ? 5 : null);
    setNote("");
    setFoxNoteIdx(0);
    setFoxNoteCustom(null);
    setFeedback(null);

    let alive = true;
    fetch(`/api/journal-cards?scopeKey=${encodeURIComponent(scopeKey)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { cards?: JournalCardRecord[] } | null) => {
        if (alive && Array.isArray(d?.cards)) {
          setCards(d.cards);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [scopeKey, defaultPhoto, category]);

  async function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFeedback("照片超过 10 MB，请换一张小一点的。");
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/journal-cards/photos", {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!res.ok) {
        throw new Error((await res.text().catch(() => "")) || "照片上传失败");
      }
      const data = (await res.json()) as { name?: string };
      if (data.name) {
        setPhoto(data.name);
        setOpen(true);
        setFeedback("已自动套入当前手账风格，可以切换模板或写一句话。");
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveCard() {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/journal-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scopeKey,
          city,
          placeName,
          category,
          note: note.trim() || prompts[0],
          style,
          stamp,
          rating,
          photo,
          dateLabel: todayLabel,
          foxNote: effectiveFoxNote,
        }),
      });
      const data = (await res.json()) as {
        card?: JournalCardRecord;
        error?: string;
      };
      if (!res.ok || !data.card) {
        throw new Error(data.error || "保存失败");
      }
      setCards((prev) => [data.card!, ...prev]);
      setFeedback("手账卡片已保存到本机，刷新不丢失。");
      onSaved?.();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function handleExport(target: {
    city: string;
    placeName: string;
    note: string;
    style: JournalCardStyle;
    stamp: string;
    rating: number | null;
    photo: string;
    dateLabel: string;
    foxNote?: string;
  }) {
    setExporting(true);
    setFeedback(null);
    try {
      await exportJournalCardPng({
        ...target,
        photoUrl: resolveJournalPhotoUrl(target.photo),
      });
      setFeedback("已生成高清 PNG 手账图并开始下载。");
    } catch {
      setFeedback("导出图片失败，请重试。");
    } finally {
      setExporting(false);
    }
  }

  async function handleShareToCommunity() {
    setSharing(true);
    setFeedback(null);
    try {
      const uploadedPhotos: string[] = [];
      // 把当前手账配图转存一份到社区相册，使发帖带图完整展示
      const blobRes = await fetch(resolveJournalPhotoUrl(photo));
      if (blobRes.ok) {
        const blob = await blobRes.blob();
        const up = await fetch("/api/community/photos", {
          method: "POST",
          headers: { "Content-Type": blob.type || "image/webp" },
          body: blob,
        });
        if (up.ok) {
          const ud = (await up.json()) as { name?: string };
          if (ud.name) uploadedPhotos.push(ud.name);
        }
      }

      const nick =
        (typeof window !== "undefined" &&
          window.localStorage.getItem("synctrip_comm_nick")) ||
        "旅伴";

      const postRes = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: category === "meal" ? "review" : "moment",
          city,
          placeName,
          rating: rating ?? (category === "meal" ? 5 : null),
          content: effectiveFoxNote
            ? `${note.trim() || prompts[0]}\n（知伴随行批注：${effectiveFoxNote}）`
            : note.trim() || prompts[0],
          tags: [stamp].filter(Boolean).slice(0, 1),
          photos: uploadedPhotos,
          authorName: nick,
        }),
      });
      if (!postRes.ok) {
        throw new Error("同步到社区失败");
      }
      setFeedback("已分享到「社区」广场，点底部社区栏即可看到。");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "分享失败");
    } finally {
      setSharing(false);
    }
  }

  async function handleDeleteCard(id: string) {
    const res = await fetch(
      `/api/journal-cards?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok || res.status === 204) {
      setCards((prev) => prev.filter((c) => c.id !== id));
      if (viewingCard?.id === id) setViewingCard(null);
      setFeedback("已删除该手账卡片。");
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#E6DFD1] bg-gradient-to-br from-[#FBF8F1] via-[#FFFDF9] to-[#F3F8F5] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#FCEEE6] text-[#B85032]">
            <BookOpen className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#1E362E]">
              {category === "meal" ? "拍美食 · 自动生成手账卡" : "随手拍 · 生成打卡手账卡"}
            </p>
            <p className="text-[10.5px] text-[#66736D]">
              传一张照片 + 写一句话，一键套用 5 种手账/贴纸风格
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
            open
              ? "border border-[#D5CFC2] bg-white text-[#4F5D57] hover:bg-[#F3EFE6]"
              : "bg-[#244D43] text-white shadow-2xs hover:bg-[#1B3C34]"
          }`}
        >
          <Sparkles className="h-3 w-3" />
          {open ? "收起" : cards.length > 0 ? `再做一张 (${cards.length})` : "制作手账"}
        </button>
      </div>

      {/* 隐藏文件选择（手机端可调起相机拍美食） */}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFilePick}
        className="sr-only"
      />

      {/* 已保存的手账缩略墙 */}
      {!open && cards.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          {cards.slice(0, 4).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setViewingCard(c)}
              className="cursor-pointer text-left transition hover:-translate-y-0.5"
            >
              <JournalCardPreview
                compact
                city={c.city}
                placeName={c.placeName}
                note={c.note}
                style={c.style}
                stamp={c.stamp}
                rating={c.rating}
                photoUrl={resolveJournalPhotoUrl(c.photo)}
                dateLabel={c.dateLabel}
              />
            </button>
          ))}
        </div>
      )}

      {/* 手账编辑器 */}
      {open && (
        <div className="space-y-3.5 border-t border-dashed border-[#E2DACE] pt-3">
          {/* 实时手账预览 */}
          <div className="mx-auto max-w-sm">
            <JournalCardPreview
              city={city}
              placeName={placeName}
              note={note}
              style={style}
              stamp={stamp}
              rating={rating}
              photoUrl={resolveJournalPhotoUrl(photo)}
              dateLabel={todayLabel}
              foxNote={effectiveFoxNote}
            />
          </div>

          {/* 换照片 + 评分 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#244D43]/35 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1E4F42] transition hover:bg-[#EAF4EF] disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                {uploading ? "处理中..." : "拍一张 / 选本地照片"}
              </button>
              {photo !== defaultPhoto && (
                <button
                  type="button"
                  onClick={() => setPhoto(defaultPhoto)}
                  className="cursor-pointer text-[10.5px] text-[#6B7872] underline underline-offset-2 hover:text-[#1E3B33]"
                >
                  恢复参考图
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5">
              <span className="mr-1 text-[10.5px] text-[#6E7A74]">打分</span>
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-label={`手账 ${s} 星`}
                  onClick={() => setRating((cur) => (cur === s ? null : s))}
                  className="cursor-pointer p-0.5"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      (rating ?? 0) >= s
                        ? "fill-[#DC9D28] text-[#DC9D28]"
                        : "text-[#D2C9B8]"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* 4 套风格一键切换 */}
          <div className="space-y-1.5">
            <span className="block text-[10.5px] font-medium text-[#5C6862]">
              自动生成风格
            </span>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {JOURNAL_STYLE_META.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setStyle(m.id)}
                  className={`cursor-pointer rounded-xl border px-2.5 py-2 text-left transition ${
                    style === m.id
                      ? "border-[#244D43] bg-[#E8F3EE] text-[#1A4338] shadow-2xs"
                      : "border-[#E3DBD0] bg-white text-[#52605A] hover:border-[#C2BDB0]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-3 w-3 shrink-0 rounded-full border ${m.swatch}`}
                    />
                    <span className="truncate text-[11px] font-semibold">
                      {m.label}
                    </span>
                  </div>
                  <span className="mt-0.5 block truncate text-[9.5px] opacity-75">
                    {m.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 印章选择 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] font-medium text-[#5C6862]">
              盖个印章：
            </span>
            {JOURNAL_STAMPS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStamp((cur) => (cur === st ? "" : st));
                  setFoxNoteCustom(null);
                }}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] transition ${
                  stamp === st
                    ? "bg-[#244D43] font-medium text-white"
                    : "border border-[#E3DBD0] bg-white text-[#5B6862] hover:bg-[#F3EFE6]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* 随手写一句话 */}
          <div className="space-y-1.5">
            <label className="block text-[10.5px] font-medium text-[#5C6862]">
              随手写一句话（印在手账卡上）
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={120}
              placeholder={prompts[0]}
              className="w-full rounded-xl border border-[#DFD7C8] bg-white px-3 py-2 text-xs text-[#222E29] focus:border-[#244D43]"
            />
            <div className="flex flex-wrap gap-1">
              {prompts.slice(0, 3).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setNote(p)}
                  className="cursor-pointer rounded-full bg-[#F2EDE2] px-2 py-0.5 text-[10px] text-[#5D665F] transition hover:bg-[#E6EFEA] hover:text-[#1E4F42]"
                >
                  {p.slice(0, 14)}…
                </button>
              ))}
            </div>
          </div>

          {/* 可选：知伴随行小批注 + 小雪狐印章 */}
          <div className="space-y-1.5 rounded-xl border border-[#DCE6DF] bg-[#F3F8F5]/80 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10.5px] font-semibold text-[#1E4F42]">
                <input
                  type="checkbox"
                  checked={includeFoxNote}
                  onChange={(e) => setIncludeFoxNote(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#244D43]"
                />
                附知伴随行批注与小印章
              </label>
              {includeFoxNote && (
                <button
                  type="button"
                  onClick={() => {
                    setFoxNoteCustom(null);
                    setFoxNoteIdx((n) => n + 1);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#2A6253] shadow-2xs transition hover:bg-[#E7F3ED]"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  换一句
                </button>
              )}
            </div>
            {includeFoxNote && (
              <input
                type="text"
                aria-label="知伴随行批注"
                value={effectiveFoxNote}
                onChange={(e) => setFoxNoteCustom(e.target.value)}
                maxLength={80}
                className="w-full rounded-lg border border-[#D4E0D8] bg-white px-2.5 py-1.5 text-[11px] text-[#35433D] focus:border-[#244D43]"
              />
            )}
          </div>

          {feedback && (
            <p
              role="status"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1F594A]"
            >
              <Check className="h-3.5 w-3.5" />
              {feedback}
            </p>
          )}

          {/* 操作按钮行 */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={saving || uploading}
              onClick={() => void handleSaveCard()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#244D43] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1B3C34] disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              {saving ? "保存中..." : "保存手账卡"}
            </button>
            <button
              type="button"
              disabled={exporting || uploading}
              onClick={() =>
                void handleExport({
                  city,
                  placeName,
                  note: note.trim() || prompts[0],
                  style,
                  stamp,
                  rating,
                  photo,
                  dateLabel: todayLabel,
                  foxNote: effectiveFoxNote,
                })
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D4DDD7] bg-white px-3.5 py-2 text-[11px] font-semibold text-[#244D43] transition hover:bg-[#EEF5F2] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? "导出中..." : "存为图片"}
            </button>
            <button
              type="button"
              disabled={sharing || uploading}
              onClick={() => void handleShareToCommunity()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#ECCDBE] bg-[#FDF2EB] px-3.5 py-2 text-[11px] font-semibold text-[#A8482B] transition hover:bg-[#FAE6DA] disabled:opacity-50"
            >
              <Share2 className="h-3.5 w-3.5" />
              {sharing ? "同步中..." : "发到社区"}
            </button>
          </div>

          {/* 已保存列表（展开状态下也方便管理） */}
          {cards.length > 0 && (
            <div className="space-y-2 border-t border-dashed border-[#E2DACE] pt-3">
              <p className="text-[11px] font-semibold text-[#3C4A44]">
                这一站已保存的手账（{cards.length}）
              </p>
              <div className="grid grid-cols-2 gap-2">
                {cards.map((c) => (
                  <div key={c.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => setViewingCard(c)}
                      className="w-full cursor-pointer text-left"
                    >
                      <JournalCardPreview
                        compact
                        city={c.city}
                        placeName={c.placeName}
                        note={c.note}
                        style={c.style}
                        stamp={c.stamp}
                        rating={c.rating}
                        photoUrl={resolveJournalPhotoUrl(c.photo)}
                        dateLabel={c.dateLabel}
                      />
                    </button>
                    <button
                      type="button"
                      aria-label="删除手账卡"
                      onClick={() => void handleDeleteCard(c.id)}
                      className="absolute top-1.5 right-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white opacity-90 transition hover:bg-[#C04B2E]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 大图查看弹窗 */}
      {viewingCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="查看手账卡片"
          onClick={() => setViewingCard(null)}
          className="fixed inset-0 z-[1250] flex items-center justify-center bg-black/72 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            aria-label="关闭手账大图"
            onClick={() => setViewingCard(null)}
            className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3"
          >
            <JournalCardPreview
              city={viewingCard.city}
              placeName={viewingCard.placeName}
              note={viewingCard.note}
              style={viewingCard.style}
              stamp={viewingCard.stamp}
              rating={viewingCard.rating}
              photoUrl={resolveJournalPhotoUrl(viewingCard.photo)}
              dateLabel={viewingCard.dateLabel}
              foxNote={viewingCard.foxNote}
            />
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleExport(viewingCard)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#1E3B33] shadow-md hover:bg-[#F2EDE3]"
              >
                <Download className="h-3.5 w-3.5" />
                下载高清 PNG
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteCard(viewingCard.id)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#C04B2E] px-3.5 py-2 text-xs font-semibold text-white shadow-md hover:bg-[#A33C23]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
