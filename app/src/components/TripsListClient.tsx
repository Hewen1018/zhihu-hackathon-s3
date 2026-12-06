"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BedDouble,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  FlaskConical,
  Trash2,
  Users,
} from "lucide-react";

export interface TripCardSummary {
  id: string;
  shortCode: string;
  createdLabel: string;
  city: string;
  startDate: string;
  days: number;
  expectedCount: number;
  joinedCount: number;
  submittedCount: number;
  organizerName: string;
  myName?: string;
  myRole?: "organizer" | "member";
  canDelete: boolean;
  statusLabel: string;
  statusClass: string;
  hotelBooked: boolean;
  hotelLabel: string;
  hasPlan: boolean;
  isDemo: boolean;
}

export function TripsListClient({
  initialMultiplayer,
  initialDemos,
  totalDemoCount,
}: {
  initialMultiplayer: TripCardSummary[];
  initialDemos: TripCardSummary[];
  totalDemoCount: number;
}) {
  const [multiplayer, setMultiplayer] =
    useState<TripCardSummary[]>(initialMultiplayer);
  const [demos, setDemos] = useState<TripCardSummary[]>(initialDemos);
  const [demoTotal, setDemoTotal] = useState<number>(totalDemoCount);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [multiOpen, setMultiOpen] = useState<boolean>(true);
  const [showAllMulti, setShowAllMulti] = useState<boolean>(false);
  const [demosOpen, setDemosOpen] = useState<boolean>(false);
  const [showAllDemos, setShowAllDemos] = useState<boolean>(false);

  async function handleDelete(item: TripCardSummary) {
    setDeletingId(item.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 204) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "删除失败，请重试。");
      }
      if (item.isDemo) {
        setDemos((prev) => prev.filter((t) => t.id !== item.id));
        setDemoTotal((n) => Math.max(0, n - 1));
      } else {
        setMultiplayer((prev) => prev.filter((t) => t.id !== item.id));
      }
      setConfirmId(null);
      setNotice(`已清理「${item.city} · ${item.days} 天行程」。`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeletingId(null);
    }
  }

  function renderCard(item: TripCardSummary) {
    const submitPct =
      item.expectedCount > 0
        ? Math.min(
            100,
            Math.round((item.submittedCount / item.expectedCount) * 100)
          )
        : 0;

    return (
      <article
        key={item.id}
        className="rounded-[24px] border border-[#E4DDD0] bg-[#FFFDF8] p-5 shadow-[0_4px_18px_rgba(30,64,56,0.04)] transition hover:border-[#244D43]/35 hover:shadow-[0_8px_24px_rgba(30,64,56,0.07)]"
      >
        <div className="flex items-start justify-between gap-3">
          <Link
            href={`/trip/${item.id}`}
            prefetch={false}
            className="group min-w-0 flex-1 space-y-1.5"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-editorial text-[17px] font-bold text-[#1B332B] group-hover:text-[#153129]">
                {item.city} · {item.days} 天行程
              </h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${item.statusClass}`}
              >
                {item.statusLabel}
              </span>
              {item.myRole === "organizer" && (
                <span className="rounded-full bg-[#E8F2ED] px-2 py-0.5 text-[10px] font-medium text-[#21594B]">
                  我发起的
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#616E68]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#2E7D6F]" />
                {item.startDate || "日期待定"}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#2E7D6F]" />
                {item.joinedCount}/{item.expectedCount} 人加入
              </span>
              <span className="inline-flex items-center gap-1">
                <BedDouble className="h-3.5 w-3.5 text-[#9B6B22]" />
                <span className="max-w-[150px] truncate">{item.hotelLabel}</span>
              </span>
            </div>
          </Link>

          <Link
            href={`/trip/${item.id}`}
            prefetch={false}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EEF5F2] px-3.5 py-1.5 text-xs font-semibold text-[#1E4F42] transition hover:bg-[#244D43] hover:text-white"
          >
            进入
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* 填写进度条 */}
        <div className="mt-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6A7671]">
            <span>
              {item.myName
                ? `身份：${item.myName}`
                : `发起人：${item.organizerName}`}
              {item.createdLabel ? ` · 建于 ${item.createdLabel}` : ""}
            </span>
            <span>
              已填问卷 {item.submittedCount}/{item.expectedCount}
              {item.hasPlan ? " · 已出方案" : ""}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECE7DC]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2E7D6F] to-[#4A9A8B] transition-all"
              style={{ width: `${submitPct}%` }}
            />
          </div>
        </div>

        {/* 快捷操作行（地图直达 + 删除旧房间） */}
        {(item.hasPlan || item.canDelete) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#E8E2D5] pt-2.5 text-[11px]">
            <div>
              {item.hasPlan && (
                <Link
                  href={`/map?tripId=${encodeURIComponent(item.id)}`}
                  prefetch={false}
                  className="font-semibold text-[#245F50] hover:underline"
                >
                  查看这趟地图 →
                </Link>
              )}
            </div>

            {item.canDelete && (
              <div className="flex items-center gap-1.5">
                {confirmId === item.id ? (
                  <>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDelete(item)}
                      className="cursor-pointer rounded-full bg-[#C04B2E] px-2.5 py-0.5 text-[10.5px] font-semibold text-white hover:bg-[#A33C23] disabled:opacity-60"
                    >
                      {deletingId === item.id ? "清理中..." : "确认删除"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="cursor-pointer rounded-full border border-[#DDD5C7] px-2.5 py-0.5 text-[10.5px] text-[#66726D] hover:bg-[#F3EFE6]"
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(item.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[#8A948F] transition hover:bg-[#FCEEE8] hover:text-[#B5472E]"
                  >
                    <Trash2 className="h-3 w-3" />
                    删除房间
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <p
          role="status"
          className="rounded-2xl border border-[#C7E0D5] bg-[#EAF5F0] px-4 py-2.5 text-xs font-medium text-[#1E5447]"
        >
          {notice}
        </p>
      )}

      {/* 多人小队区块（支持折叠与分批展开） */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#1E3B33]">
            <Users className="h-4 w-4 text-[#2E7D6F]" />
            我的多人小队
            <span className="rounded-full bg-[#E8F2ED] px-2 py-0.5 text-[11px] font-semibold text-[#21594B]">
              {multiplayer.length}
            </span>
          </h2>
          {multiplayer.length > 0 && (
            <button
              type="button"
              onClick={() => setMultiOpen((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D8E1DB] bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#46564F] transition hover:bg-[#EFF5F2]"
            >
              {multiOpen ? "收起" : "展开"}
              {multiOpen ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          )}
        </div>

        {multiplayer.length === 0 ? (
          <div className="flex flex-col items-center rounded-[24px] border border-dashed border-[#CBD6CE] bg-[#FFFDF8] p-8 text-center">
            <img
              src="/mascot/v7-poses/01_welcome.png"
              alt="知伴小雪狐"
              className="mb-3 h-20 w-20 object-contain opacity-90"
            />
            <h3 className="text-sm font-semibold text-[#244D43]">
              当前浏览器还没有加入的多人小队
            </h3>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#66736D]">
              去「发起」页建一趟新行程，或者直接打开朋友发给你的专属邀请链接加入。
            </p>
            <Link
              href="/start"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#244D43] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#1C3C34]"
            >
              <Compass className="h-3.5 w-3.5" />
              去发起一趟旅行
            </Link>
          </div>
        ) : multiOpen ? (
          <div className="space-y-3">
            {(showAllMulti ? multiplayer : multiplayer.slice(0, 2)).map(
              renderCard
            )}
            {multiplayer.length > 2 && (
              <div className="flex justify-center pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowAllMulti((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D4DDD7] bg-[#FFFDF8] px-4 py-1.5 text-xs font-medium text-[#1E4F42] transition hover:bg-[#EEF5F2]"
                >
                  {showAllMulti ? (
                    <>
                      收起部分小队
                      <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      展开其余 {multiplayer.length - 2} 个小队
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* 本地独立试玩房区块（默认折叠成单行，点击展开） */}
      {demos.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between rounded-[20px] border border-[#E6DFD2] bg-[#FFFDF8]/90 px-4 py-3 shadow-2xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#4B4236]">
              <FlaskConical className="h-4 w-4 text-[#C26A4A]" />
              独立试玩记录
              <span className="rounded-full bg-[#F6EFE2] px-2 py-0.5 text-[11px] font-semibold text-[#7A5B22]">
                {demoTotal}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => setDemosOpen((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DFD7C8] bg-white px-3 py-1 text-[11px] font-medium text-[#5A5247] transition hover:bg-[#F7F3EA]"
            >
              {demosOpen ? "收起" : "展开查看"}
              {demosOpen ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          </div>
          {demosOpen && (
            <div className="space-y-3">
              {(showAllDemos ? demos : demos.slice(0, 3)).map(renderCard)}
              {demos.length > 3 && (
                <div className="flex justify-center pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowAllDemos((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DFD7C8] bg-[#FFFDF8] px-4 py-1.5 text-xs font-medium text-[#5A5247] transition hover:bg-[#F7F3EA]"
                  >
                    {showAllDemos ? (
                      <>
                        收起更多试玩记录
                        <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        展开其余 {demos.length - 3} 条最近记录
                        <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
