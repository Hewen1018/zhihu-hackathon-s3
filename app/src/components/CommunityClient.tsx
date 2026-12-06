"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  PenLine,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useFoxCompanion } from "@/components/FoxCompanionProvider";
import {
  COMMUNITY_CITIES,
  COMMUNITY_PRESET_TAGS,
  POST_TYPE_META,
  ZHIHU_LAUNCH_PIN_URL,
  buildZhihuSearchUrl,
  formatPostForZhihu,
  resolveCommunityPhotoUrl,
  type CommunityPostPublic,
  type CommunityPostType,
} from "@/lib/community";

interface ZhihuItem {
  title: string;
  authorName: string;
  contentText: string;
  url: string;
  voteUpCount: number;
}

interface ZhihuResponse {
  query: string;
  ok: boolean;
  degraded: boolean;
  items: ZhihuItem[];
  searchUrl: string;
  note: string | null;
}

const KNOWN_CITIES = new Set(["杭州", "广州", "哈尔滨", "四川", "南京"]);
const QUICK_ZHIHU_TOPICS = [
  "和朋友旅游 怎么不吵架",
  "预算不同 旅游怎么AA不尴尬",
  "杭州 朋友旅游 避坑",
  "广州 早茶 永庆坊 排队",
  "哈尔滨 中央大街 穿搭",
  "四川 成都 慢逛 避坑",
];

const RATING_LABELS: Record<number, string> = {
  1: "不太推荐",
  2: "略低于预期",
  3: "中规中矩",
  4: "值得顺路",
  5: "非常推荐",
};

const AVATAR_TONES = [
  "bg-[#E3F0EA] text-[#21594B]",
  "bg-[#FBECE5] text-[#A4482D]",
  "bg-[#F3ECE0] text-[#7A5B22]",
  "bg-[#E7EEF3] text-[#2E5266]",
];

function avatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${min}`;
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CommunityClient({
  initialPosts,
}: {
  initialPosts: CommunityPostPublic[];
}) {
  const { stageAt } = useFoxCompanion();
  const composerRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [posts, setPosts] = useState<CommunityPostPublic[]>(initialPosts);

  // Filters & sorting
  const [cityFilter, setCityFilter] = useState<string>("全部");
  const [typeFilter, setTypeFilter] = useState<"all" | CommunityPostType>("all");
  const [sortBy, setSortBy] = useState<"latest" | "rating" | "likes">("latest");
  const [keyword, setKeyword] = useState<string>("");
  const [showAllPosts, setShowAllPosts] = useState<boolean>(false);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [postType, setPostType] = useState<CommunityPostType>("review");
  const [city, setCity] = useState("杭州");
  const [placeName, setPlaceName] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [rating, setRating] = useState<number | null>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [content, setContent] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [zhihuUrl, setZhihuUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [composerCopied, setComposerCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Post interactions
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentSubmitting, setCommentSubmitting] = useState<Record<string, boolean>>({});
  const [likeBusy, setLikeBusy] = useState<Record<string, boolean>>({});
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  // Zhihu bridge panel（默认展开，让知乎真实避坑检索直接可见可用）
  const [zhihuOpen, setZhihuOpen] = useState(true);
  const [zhihuQuery, setZhihuQuery] = useState("杭州 朋友旅游 避坑");
  const [zhihuLoading, setZhihuLoading] = useState(false);
  const [zhihuResult, setZhihuResult] = useState<ZhihuResponse | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("synctrip_comm_nick");
      if (saved) setAuthorName(saved);
    } catch {
      // ignore
    }
    stageAt({
      mode: "floating",
      mood: "idle",
      text: "这里可以看大家的评分和避坑，也能随手记下旅途感受。",
      speak: false,
    });
  }, [stageAt]);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2800);
  }

  function handleSelectType(next: CommunityPostType) {
    setPostType(next);
    if (next === "review" && rating === null) setRating(5);
    if (next === "tip" && rating === null) setRating(4);
    if (next === "moment") setRating(null);
  }

  function toggleTag(tag: string) {
    setTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 5) return prev;
      return [...prev, tag];
    });
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;

    const remaining = 4 - photos.length;
    if (remaining <= 0) {
      setFormError("每条动态最多上传 4 张照片。");
      return;
    }

    setFormError(null);
    setUploadingPhoto(true);
    const uploaded: string[] = [];
    try {
      for (const file of files.slice(0, remaining)) {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`「${file.name}」超过 10 MB，请换一张小一点的照片。`);
        }
        const res = await fetch("/api/community/photos", {
          method: "POST",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });
        if (!res.ok) {
          const msg = await res.text().catch(() => "");
          throw new Error(msg || "照片上传失败，请重试。");
        }
        const data = (await res.json()) as { name?: string };
        if (data.name) uploaded.push(data.name);
      }
      if (uploaded.length) {
        setPhotos((prev) => [...prev, ...uploaded].slice(0, 4));
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "照片上传失败");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSubmitPost(e: React.FormEvent) {
    e.preventDefault();
    if (!city.trim()) {
      setFormError("请填写所在城市。");
      return;
    }
    if (content.trim().length < 2) {
      setFormError("请写下至少 2 个字的评价、建议或随记。");
      return;
    }
    const cleanUrl = zhihuUrl.trim();
    if (cleanUrl && !/^https:\/\/([a-z0-9-]+\.)?zhihu\.com\//i.test(cleanUrl)) {
      setFormError("知乎链接需以 https:// 并指向 zhihu.com 域名。");
      return;
    }

    const cleanNick = authorName.trim() || "旅伴";
    try {
      window.localStorage.setItem("synctrip_comm_nick", cleanNick);
    } catch {
      // ignore
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: postType,
          city: city.trim(),
          placeName: placeName.trim() || city.trim(),
          rating,
          content: content.trim(),
          tags,
          photos,
          authorName: cleanNick,
          zhihuUrl: cleanUrl || null,
        }),
      });
      const data = (await res.json()) as {
        post?: CommunityPostPublic;
        error?: string;
      };
      if (!res.ok || !data.post) {
        throw new Error(data.error || "发布失败，请稍后重试。");
      }
      setPosts((prev) => [data.post!, ...prev]);
      setPlaceName("");
      setContent("");
      setTags([]);
      setPhotos([]);
      setZhihuUrl("");
      setComposerOpen(false);
      setCityFilter("全部");
      setTypeFilter("all");
      setSortBy("latest");
      showToast("已发布到社区。");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "发布失败");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyDraftForZhihu() {
    if (content.trim().length < 2) {
      setFormError("先写几句内容，再复制去知乎发想法。");
      return;
    }
    const text = formatPostForZhihu({
      city: city.trim() || "杭州",
      placeName: placeName.trim(),
      rating,
      type: postType,
      content: content.trim(),
      tags,
    });
    const ok = await copyTextSafely(text);
    if (ok) {
      setComposerCopied(true);
      showToast("已复制知乎文案，可粘贴发布。");
      window.setTimeout(() => setComposerCopied(false), 5000);
    }
  }

  async function handleCopyPostForZhihu(post: CommunityPostPublic) {
    const text = formatPostForZhihu({
      city: post.city,
      placeName: post.placeName,
      rating: post.rating,
      type: post.type,
      content: post.content,
      tags: post.tags,
    });
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedPostId(post.id);
      showToast("已复制知乎分享文案。");
      window.setTimeout(() => {
        setCopiedPostId((cur) => (cur === post.id ? null : cur));
      }, 5000);
    }
  }

  async function handleToggleLike(postId: string) {
    if (likeBusy[postId]) return;
    setLikeBusy((m) => ({ ...m, [postId]: true }));
    try {
      const res = await fetch(`/api/community/${postId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "like" }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { post?: CommunityPostPublic };
      if (data.post) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? data.post! : p))
        );
      }
    } finally {
      setLikeBusy((m) => ({ ...m, [postId]: false }));
    }
  }

  async function handleAddComment(e: React.FormEvent, postId: string) {
    e.preventDefault();
    const draft = (commentDrafts[postId] ?? "").trim();
    if (!draft || commentSubmitting[postId]) return;

    const cleanNick = authorName.trim() || "旅伴";
    try {
      if (authorName.trim()) {
        window.localStorage.setItem("synctrip_comm_nick", cleanNick);
      }
    } catch {
      // ignore
    }

    setCommentSubmitting((m) => ({ ...m, [postId]: true }));
    try {
      const res = await fetch(`/api/community/${postId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "comment",
          authorName: cleanNick,
          content: draft,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { post?: CommunityPostPublic };
      if (data.post) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? data.post! : p))
        );
        setCommentDrafts((m) => ({ ...m, [postId]: "" }));
        setOpenComments((m) => ({ ...m, [postId]: true }));
      }
    } finally {
      setCommentSubmitting((m) => ({ ...m, [postId]: false }));
    }
  }

  async function handleDeletePost(postId: string) {
    setDeletingId(postId);
    try {
      const res = await fetch(`/api/community/${postId}`, {
        method: "DELETE",
      });
      if (res.ok || res.status === 204) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        setConfirmDeleteId(null);
        showToast("已删除该条分享。");
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(data.error || "删除失败。");
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function runZhihuSearch(queryText: string) {
    const q = queryText.trim() || "杭州 朋友旅游 避坑";
    setZhihuQuery(q);
    setZhihuOpen(true);
    setZhihuLoading(true);
    try {
      const res = await fetch(
        `/api/community/zhihu?q=${encodeURIComponent(q)}`
      );
      if (res.ok) {
        const data = (await res.json()) as ZhihuResponse;
        setZhihuResult(data);
      } else {
        setZhihuResult({
          query: q,
          ok: false,
          degraded: true,
          items: [],
          searchUrl: buildZhihuSearchUrl(q),
          note: "暂未获取到实时列表，可直接前往知乎站内搜索。",
        });
      }
    } catch {
      setZhihuResult({
        query: q,
        ok: false,
        degraded: true,
        items: [],
        searchUrl: buildZhihuSearchUrl(q),
        note: "网络请求未完成，可直接前往知乎站内搜索。",
      });
    } finally {
      setZhihuLoading(false);
    }
  }

  const stats = useMemo(() => {
    const rated = posts.filter((p) => typeof p.rating === "number");
    const avg = rated.length
      ? (rated.reduce((sum, p) => sum + (p.rating ?? 0), 0) / rated.length).toFixed(1)
      : "—";
    const userCount = posts.filter((p) => !p.isExample).length;
    return { total: posts.length, userCount, avg };
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (cityFilter !== "全部") {
        if (cityFilter === "其他") {
          if (KNOWN_CITIES.has(p.city)) return false;
        } else if (p.city !== cityFilter) {
          return false;
        }
      }
      if (typeFilter !== "all" && p.type !== typeFilter) return false;
      if (kw) {
        const hay = `${p.city} ${p.placeName} ${p.content} ${p.authorName} ${p.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "rating") {
        const ra = a.rating ?? -1;
        const rb = b.rating ?? -1;
        if (rb !== ra) return rb - ra;
      } else if (sortBy === "likes") {
        if (b.likes !== a.likes) return b.likes - a.likes;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [posts, cityFilter, typeFilter, keyword, sortBy]);

  const isFiltered =
    cityFilter !== "全部" || typeFilter !== "all" || keyword.trim().length > 0;
  const DEFAULT_VISIBLE_COUNT = 5;
  const visiblePosts =
    showAllPosts || isFiltered
      ? filteredPosts
      : filteredPosts.slice(0, DEFAULT_VISIBLE_COUNT);
  const hiddenCount = Math.max(0, filteredPosts.length - visiblePosts.length);

  function openComposerAndScroll() {
    setComposerOpen(true);
    window.setTimeout(() => {
      composerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  return (
    <main className="bg-watercolor-paper min-h-screen px-4 pt-6 pb-32 sm:pt-10">
      <div className="mx-auto max-w-2xl space-y-5">
        {/* 头部明亮水彩手账 × 现代编辑风横幅 */}
        <section className="relative overflow-hidden rounded-[28px] border border-[#E3DBD0] bg-gradient-to-br from-[#FBF8F1] via-[#FFFDF9] to-[#EEF6F2] p-6 text-[#1D352D] shadow-[0_10px_28px_rgba(36,77,67,0.06)] sm:p-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-[#C8E2D6]/40 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-14 left-1/4 h-44 w-44 rounded-full bg-[#FADBC6]/38 blur-3xl"
          />

          <div className="relative z-10 flex items-end justify-between gap-4">
            <div className="max-w-md space-y-2.5">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#3B6D5F] uppercase">
                SYNCTRIP · 同行社区
              </p>
              <h1 className="font-editorial text-2xl font-bold tracking-tight text-[#1B332B] sm:text-[30px]">
                旅途评分与随记广场
              </h1>
              <p className="text-xs leading-relaxed text-[#526059] sm:text-[13px]">
                上传景点/餐厅评分、同行避坑建议，或把打卡手账一键发到这里；也支持检索知乎真实讨论与复制发想法。
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-medium text-[#2A4A40]">
                <span className="rounded-full border border-[#D8E1DB] bg-white/85 px-2.5 py-1 shadow-2xs">
                  共 {stats.total} 条分享
                  {stats.userCount > 0 ? `（含 ${stats.userCount} 条新发）` : ""}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E6DAC2] bg-[#FCF7EA] px-2.5 py-1 text-[#7D5E22] shadow-2xs">
                  <Star className="h-3 w-3 fill-[#E2A93B] text-[#E2A93B]" />
                  均分 {stats.avg}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    composerOpen ? setComposerOpen(false) : openComposerAndScroll()
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#244D43] px-4.5 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(36,77,67,0.16)] transition hover:bg-[#1C3D35]"
                >
                  <PenLine className="h-3.5 w-3.5" />
                  {composerOpen ? "收起发布框" : "发布评价 / 随记"}
                </button>
                <a
                  href={ZHIHU_LAUNCH_PIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-[#D5DFD8] bg-white/90 px-3.5 py-2 text-xs font-medium text-[#1E4F42] shadow-2xs transition hover:border-[#244D43]/40 hover:bg-[#F1F6F3]"
                >
                  知乎亮相帖
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <img
              src="/mascot/v7-poses/04_happy.png"
              alt="知伴小雪狐插画"
              className="pointer-events-none hidden h-28 w-28 shrink-0 rounded-2xl object-contain drop-shadow-[0_6px_14px_rgba(36,77,67,0.12)] select-none sm:block"
            />
          </div>
        </section>

        {/* 轻提示 Toast */}
        {toast && (
          <div
            role="status"
            className="flex items-center justify-between rounded-2xl border border-[#C7E0D5] bg-[#EAF5F0] px-4 py-2.5 text-xs font-medium text-[#1E5447]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="关闭提示"
              className="cursor-pointer p-0.5 text-[#2E7D6F] hover:text-[#1A3F36]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 知乎社区联动检索卡 */}
        <section className="rounded-[24px] border border-[#DCE4DE] bg-[#FFFDF8] p-4 shadow-[0_4px_18px_rgba(30,64,56,0.04)] sm:p-5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#056DE8] text-[12px] font-bold text-white">
                知
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#222B27]">
                  联动知乎社区 · 查真实避坑讨论
                </h2>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#66736D]">
                  把知乎理性复盘变成小队协商的“第三方依据”；走完后也可一键复制动态或手账感想，手动粘贴回知乎发想法
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setZhihuOpen((v) => !v)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#DDE4DE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#46564F] transition hover:bg-[#F3F6F4]"
            >
              {zhihuOpen ? "收起" : "搜知乎"}
              {zhihuOpen ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          </div>

          {zhihuOpen && (
            <div className="mt-3.5 space-y-3 border-t border-dashed border-[#E3DDD0] pt-3.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runZhihuSearch(zhihuQuery);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={zhihuQuery}
                  onChange={(e) => setZhihuQuery(e.target.value)}
                  placeholder="输入城市、景点或关键词，如：杭州 灵隐寺 预约"
                  className="min-w-0 flex-1 rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={zhihuLoading}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#244D43] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1D3E36] disabled:opacity-60"
                >
                  {zhihuLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  检索
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_ZHIHU_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => void runZhihuSearch(topic)}
                    className="cursor-pointer rounded-full border border-[#E5DFD3] bg-[#FAF8F4] px-2.5 py-1 text-[11px] text-[#52605A] transition hover:border-[#244D43]/40 hover:bg-[#EEF5F2] hover:text-[#1E4038]"
                  >
                    {topic}
                  </button>
                ))}
              </div>

              {zhihuResult && (
                <div className="space-y-2 rounded-2xl border border-[#E5DFD3] bg-[#FAF8F4] p-3">
                  {zhihuResult.items.length > 0 ? (
                    <ul className="space-y-2">
                      {zhihuResult.items.map((item, idx) => (
                        <li
                          key={`${item.url}-${idx}`}
                          className="rounded-xl border border-[#E6E0D4] bg-white p-2.5"
                        >
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="line-clamp-1 text-xs font-semibold text-[#1E4038] hover:underline"
                          >
                            {item.title}
                          </a>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#5C6662]">
                            {item.contentText}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#7D8883]">
                            <span>作者：{item.authorName}</span>
                            <span>{item.voteUpCount} 赞同</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs leading-relaxed text-[#5A6661]">
                      {zhihuResult.note ||
                        "暂未返回实时条目，可直接跳转知乎查看真实回答与想法。"}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <a
                      href={zhihuResult.searchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-[#056DE8] px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#045BC2]"
                    >
                      去知乎搜「{zhihuResult.query}」
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={ZHIHU_LAUNCH_PIN_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#D8D0C1] bg-white px-3 py-1.5 text-[11px] font-medium text-[#46564F] transition hover:bg-[#F3EFE6]"
                    >
                      查看团队知乎亮相帖
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 发布评价 / 避坑 / 朋友圈随记 表单 */}
        {composerOpen && (
          <section
            ref={composerRef}
            className="rounded-[26px] border border-[#CAD8D0] bg-[#FFFDF8] p-5 shadow-[0_10px_28px_rgba(30,64,56,0.08)] sm:p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#1E4038]">
                写一条旅行分享
              </h2>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="收起发布框"
                className="cursor-pointer rounded-full p-1 text-[#68746D] hover:bg-[#F0EBE1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPost} className="mt-4 space-y-4">
              {/* 帖子分类 */}
              <div className="grid grid-cols-3 gap-2">
                {(["review", "tip", "moment"] as CommunityPostType[]).map(
                  (t) => {
                    const active = postType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => handleSelectType(t)}
                        className={`cursor-pointer rounded-xl border px-2.5 py-2 text-center text-xs font-medium transition ${
                          active
                            ? "border-[#244D43] bg-[#E8F3EE] font-semibold text-[#1D463C]"
                            : "border-[#E4DDD0] bg-white text-[#5B6762] hover:border-[#C8C0B0]"
                        }`}
                      >
                        {POST_TYPE_META[t].shortLabel}
                      </button>
                    );
                  }
                )}
              </div>

              {/* 城市 + 地点 + 昵称 */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#68746D]">
                    常去城市：
                  </span>
                  {["杭州", "哈尔滨", "四川", "广州", "南京", "厦门"].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCity(c)}
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] transition ${
                        city === c
                          ? "bg-[#244D43] font-medium text-white"
                          : "border border-[#E4DDD0] bg-[#FAF8F4] text-[#55635D] hover:bg-[#EEF4F1]"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5C6662]">
                      城市
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      maxLength={20}
                      placeholder="例如：杭州"
                      className="w-full rounded-xl border border-[#E2DACB] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5C6662]">
                      景点 / 餐厅 / 街区
                    </label>
                    <input
                      type="text"
                      value={placeName}
                      onChange={(e) => setPlaceName(e.target.value)}
                      maxLength={48}
                      placeholder="例如：西湖白堤 / 老门东"
                      className="w-full rounded-xl border border-[#E2DACB] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5C6662]">
                      你的昵称
                    </label>
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      maxLength={20}
                      placeholder="例如：林同学 / 阿远"
                      className="w-full rounded-xl border border-[#E2DACB] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 1-5 星评分 */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E7E0D3] bg-[#FAF8F4] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#3C4742]">
                    体验评分
                  </span>
                  <div
                    className="flex items-center gap-0.5"
                    onMouseLeave={() => setHoverRating(null)}
                  >
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = (hoverRating ?? rating ?? 0) >= star;
                      return (
                        <button
                          key={star}
                          type="button"
                          aria-label={`${star} 星`}
                          onMouseEnter={() => setHoverRating(star)}
                          onClick={() => setRating(star)}
                          className="cursor-pointer p-0.5 transition hover:scale-110"
                        >
                          <Star
                            className={`h-5 w-5 ${
                              active
                                ? "fill-[#D99B26] text-[#D99B26]"
                                : "text-[#CFC6B5]"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] font-medium text-[#7A6232]">
                    {rating
                      ? `${rating} 分 · ${RATING_LABELS[rating]}`
                      : "纯随记（不打分）"}
                  </span>
                </div>
                {rating !== null && (
                  <button
                    type="button"
                    onClick={() => setRating(null)}
                    className="cursor-pointer text-[11px] text-[#7A847F] underline-offset-2 hover:text-[#242B28] hover:underline"
                  >
                    清除评分
                  </button>
                )}
              </div>

              {/* 正文输入 */}
              <div>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={4}
                  maxLength={800}
                  placeholder={POST_TYPE_META[postType].placeholder}
                  className="w-full resize-none rounded-2xl border border-[#E2DACB] bg-[#FAF8F4] px-3.5 py-3 text-sm leading-relaxed text-[#242B28] focus:border-[#244D43] focus:bg-white focus:outline-none"
                />
                <div className="mt-1 flex justify-end text-[10px] text-[#848E89]">
                  {content.length} / 800
                </div>
              </div>

              {/* 快捷标签 */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[#5C6662]">
                  贴几个标签（最多选 5 个）
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {COMMUNITY_PRESET_TAGS.map((tag) => {
                    const picked = tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] transition ${
                          picked
                            ? "border-[#244D43] bg-[#E8F3EE] font-medium text-[#1D463C]"
                            : "border-[#E4DDD0] bg-white text-[#5F6B66] hover:border-[#C5BDAD]"
                        }`}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 本地照片上传 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C6662]">
                    <Camera className="h-3.5 w-3.5 text-[#244D43]" />
                    配图（选填，最多 4 张，JPG/PNG/WebP）
                  </span>
                  <span className="text-[10px] text-[#848E89]">
                    {photos.length} / 4
                  </span>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {photos.map((name) => (
                    <div
                      key={name}
                      className="relative h-20 w-20 overflow-hidden rounded-xl border border-[#DFD8CA] bg-[#F5F1E8]"
                    >
                      <img
                        src={`/api/community/photos?name=${encodeURIComponent(name)}`}
                        alt="已上传配图"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label="移除这张照片"
                        onClick={() =>
                          setPhotos((prev) => prev.filter((p) => p !== name))
                        }
                        className="absolute top-1 right-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}

                  {photos.length < 4 && (
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#C7C0B2] bg-[#FAF8F4] text-[10px] text-[#606C67] transition hover:border-[#244D43] hover:bg-[#EFF6F3] hover:text-[#1E4038] disabled:opacity-50"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ImagePlus className="h-4 w-4" />
                      )}
                      {uploadingPhoto ? "处理中" : "添加照片"}
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </div>

              {/* 选填知乎链接 */}
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#5C6662]">
                  关联知乎讨论链接（选填，仅支持 zhihu.com）
                </label>
                <input
                  type="url"
                  value={zhihuUrl}
                  onChange={(e) => setZhihuUrl(e.target.value)}
                  placeholder="https://www.zhihu.com/question/... 或 pin/..."
                  className="w-full rounded-xl border border-[#E2DACB] bg-[#FAF8F4] px-3 py-2 text-xs text-[#242B28] focus:border-[#244D43] focus:bg-white focus:outline-none"
                />
              </div>

              {formError && (
                <p className="rounded-xl bg-[#FCEEE8] px-3 py-2 text-xs text-[#A8432A]">
                  {formError}
                </p>
              )}

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                <button
                  type="submit"
                  disabled={submitting || uploadingPhoto}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[#244D43] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1C3D35] disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {submitting ? "发布中..." : "发布到社区"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyDraftForZhihu()}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#D4DDD7] bg-white px-4 py-2.5 text-xs font-semibold text-[#244D43] transition hover:bg-[#EEF5F2]"
                >
                  {composerCopied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {composerCopied ? "已复制文案" : "复制去知乎发想法"}
                </button>
              </div>

              {composerCopied && (
                <div className="flex items-center justify-between rounded-xl bg-[#EEF5FC] px-3 py-2 text-[11px] text-[#175199]">
                  <span>格式文案已复制到剪贴板，需手动粘贴发布（不自动发帖）。</span>
                  <a
                    href="https://www.zhihu.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-0.5 font-semibold underline"
                  >
                    打开知乎
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </form>
          </section>
        )}

        {/* 筛选与排序条 */}
        <section className="space-y-3 rounded-[22px] border border-[#E4DDD0] bg-[#FFFDF8]/95 p-3.5 shadow-[0_2px_12px_rgba(30,64,56,0.03)]">
          {/* 城市横向筛选 */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {COMMUNITY_CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCityFilter(c)}
                className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs transition ${
                  cityFilter === c
                    ? "bg-[#244D43] font-semibold text-white"
                    : "border border-[#E5DFD3] bg-[#FAF8F4] text-[#55635D] hover:bg-[#EFECE3]"
                }`}
              >
                {c === "全部" ? "全部城市" : c}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {/* 类型筛选 */}
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: "all", label: "全部类型" },
                  { id: "review", label: "评分评价" },
                  { id: "tip", label: "避坑建议" },
                  { id: "moment", label: "旅途随记" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    typeFilter === tab.id
                      ? "bg-[#E7F2EC] font-semibold text-[#1E4F42]"
                      : "text-[#63706B] hover:bg-[#F3EFE6]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* 排序 + 搜索 */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-40">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#88948E]" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜地点 / 标签"
                  className="w-full rounded-xl border border-[#E4DDD0] bg-[#FAF8F4] py-1.5 pr-2.5 pl-8 text-[11px] text-[#242B28] focus:border-[#244D43] focus:bg-white focus:outline-none"
                />
              </div>
              <select
                aria-label="排序方式"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "latest" | "rating" | "likes")
                }
                className="cursor-pointer rounded-xl border border-[#E4DDD0] bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] font-medium text-[#3F4B46] focus:border-[#244D43] focus:outline-none"
              >
                <option value="latest">最新发布</option>
                <option value="rating">评分最高</option>
                <option value="likes">觉得有用</option>
              </select>
            </div>
          </div>
        </section>

        {/* 动态卡片列表 */}
        {filteredPosts.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[#D3CBB9] bg-[#FFFDF8] p-10 text-center">
            <p className="text-sm font-semibold text-[#2E4840]">
              这个筛选条件下还没有分享
            </p>
            <p className="mt-1 text-xs text-[#6B7772]">
              可以切换城市或关键词，或者直接写下第一条体验评价。
            </p>
            <button
              type="button"
              onClick={openComposerAndScroll}
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#244D43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D3E36]"
            >
              <PenLine className="h-3.5 w-3.5" />
              写第一条分享
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {visiblePosts.map((post) => {
              const meta = POST_TYPE_META[post.type];
              const commentsExpanded = Boolean(openComments[post.id]);
              const initialChar = post.authorName.trim().slice(0, 1) || "旅";
              return (
                <article
                  key={post.id}
                  className="rounded-[24px] border border-[#E5DFD3] bg-[#FFFDF8] p-5 shadow-[0_4px_18px_rgba(30,64,56,0.04)] transition hover:border-[#D4CFC2]"
                >
                  {/* 顶部作者行 */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${avatarTone(post.authorName)}`}
                      >
                        {initialChar}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#222B27]">
                            {post.authorName}
                          </span>
                          {post.isExample && (
                            <span className="rounded-md border border-[#DED4BF] bg-[#F6F1E5] px-1.5 py-0.5 text-[10px] font-medium text-[#7A6338]">
                              示例帖
                            </span>
                          )}
                          {post.isMine && !post.isExample && (
                            <span className="rounded-md border border-[#C7E0D5] bg-[#EAF5F0] px-1.5 py-0.5 text-[10px] font-medium text-[#1E5447]">
                              我的
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#7D8883]">
                          {formatDateLabel(post.createdAt)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                    >
                      {meta.shortLabel}
                    </span>
                  </div>

                  {/* 地点 + 星级行 */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6F3EB]/85 px-3 py-2">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2A423A]">
                      <MapPin className="h-3.5 w-3.5 text-[#2E7D6F]" />
                      {post.city}
                      {post.placeName && post.placeName !== post.city
                        ? ` · ${post.placeName}`
                        : ""}
                    </span>
                    <div className="flex items-center gap-2.5">
                      {post.rating !== null && (
                        <span
                          className="inline-flex items-center gap-1"
                          aria-label={`评分 ${post.rating} 分`}
                        >
                          <span className="inline-flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3.5 w-3.5 ${
                                  s <= post.rating!
                                    ? "fill-[#D99B26] text-[#D99B26]"
                                    : "text-[#D4CCBC]"
                                }`}
                              />
                            ))}
                          </span>
                          <span className="text-[11px] font-semibold text-[#7A5B1C]">
                            {post.rating}.0
                          </span>
                        </span>
                      )}
                      <Link
                        href={`/start?city=${encodeURIComponent(post.city)}`}
                        className="text-[10.5px] font-semibold text-[#245F50] hover:underline"
                      >
                        发起同城 →
                      </Link>
                    </div>
                  </div>

                  {/* 正文 */}
                  <p className="mt-3 whitespace-pre-line text-[13.5px] leading-[1.7] text-[#28312D]">
                    {post.content}
                  </p>

                  {/* 照片网格 */}
                  {post.photos.length > 0 && (
                    <div
                      className={`mt-3 grid gap-2 ${
                        post.photos.length === 1
                          ? "grid-cols-1 max-w-sm"
                          : post.photos.length === 3
                            ? "grid-cols-3"
                            : "grid-cols-2 max-w-md"
                      }`}
                    >
                      {post.photos.map((name) => {
                        const src = resolveCommunityPhotoUrl(name);
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => setLightboxPhoto(src)}
                            className={`group relative overflow-hidden rounded-2xl border border-[#E4DDD0] bg-[#F2EDE3] cursor-pointer ${
                              post.photos.length === 1
                                ? "aspect-[4/3]"
                                : "aspect-square"
                            }`}
                          >
                            <img
                              src={src}
                              alt={`${post.placeName} 配图`}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* 标签 */}
                  {post.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {post.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setKeyword(tag)}
                          className="cursor-pointer rounded-full border border-[#E7E0D3] bg-white px-2.5 py-0.5 text-[11px] text-[#5B6862] hover:border-[#244D43]/40 hover:text-[#1E4038]"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* 关联知乎链接 */}
                  {post.zhihuUrl && (
                    <div className="mt-3">
                      <a
                        href={post.zhihuUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6F3] bg-[#F4F8FD] px-3 py-1.5 text-[11px] font-medium text-[#1856A3] transition hover:bg-[#E9F1FB]"
                      >
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#056DE8] text-[9px] font-bold text-white">
                          知
                        </span>
                        查看关联的知乎讨论
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}

                  {/* 操作栏 */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#E6E0D3] pt-3 text-xs text-[#5E6A65]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={Boolean(likeBusy[post.id])}
                        onClick={() => void handleToggleLike(post.id)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition ${
                          post.likedByMe
                            ? "bg-[#FCECE6] font-semibold text-[#C04B2E]"
                            : "hover:bg-[#F3EFE6]"
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${
                            post.likedByMe ? "fill-[#C04B2E] text-[#C04B2E]" : ""
                          }`}
                        />
                        有用 {post.likes > 0 ? post.likes : ""}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenComments((m) => ({
                            ...m,
                            [post.id]: !m[post.id],
                          }))
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition hover:bg-[#F3EFE6]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        评论 {post.comments.length > 0 ? post.comments.length : ""}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyPostForZhihu(post)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition hover:bg-[#F3EFE6]"
                      >
                        {copiedPostId === post.id ? (
                          <Check className="h-3.5 w-3.5 text-[#21594B]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedPostId === post.id ? "已复制" : "复制去知乎"}
                      </button>

                      {copiedPostId === post.id && (
                        <a
                          href="https://www.zhihu.com/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#056DE8] hover:underline"
                        >
                          去发想法
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {post.isMine && !post.isExample && (
                      <div className="flex items-center gap-1.5">
                        {confirmDeleteId === post.id ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingId === post.id}
                              onClick={() => void handleDeletePost(post.id)}
                              className="cursor-pointer rounded-full bg-[#C04B2E] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#A33C23] disabled:opacity-60"
                            >
                              {deletingId === post.id ? "删除中..." : "确认删除"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="cursor-pointer rounded-full border border-[#DDD5C7] px-2.5 py-1 text-[11px] text-[#66726D] hover:bg-[#F3EFE6]"
                            >
                              取消
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(post.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[11px] text-[#8A948F] transition hover:bg-[#FCEEE8] hover:text-[#B5472E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            删除
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 评论区 */}
                  {(commentsExpanded || post.comments.length > 0) && (
                    <div className="mt-3 space-y-2 rounded-2xl bg-[#F7F4EC] p-3">
                      {post.comments.length > 0 && (
                        <ul className="space-y-1.5">
                          {post.comments.map((c) => (
                            <li
                              key={c.id}
                              className="text-xs leading-relaxed text-[#35403B]"
                            >
                              <span className="font-semibold text-[#1E4038]">
                                {c.authorName}
                              </span>
                              <span className="mx-1 text-[#9BA39F]">·</span>
                              <span>{c.content}</span>
                              <span className="ml-2 text-[10px] text-[#8E9792]">
                                {formatDateLabel(c.createdAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {commentsExpanded && (
                        <form
                          onSubmit={(e) => void handleAddComment(e, post.id)}
                          className="flex gap-2 pt-1"
                        >
                          <input
                            type="text"
                            value={commentDrafts[post.id] ?? ""}
                            onChange={(e) =>
                              setCommentDrafts((m) => ({
                                ...m,
                                [post.id]: e.target.value,
                              }))
                            }
                            maxLength={240}
                            placeholder="写一句补充建议或回复…"
                            className="min-w-0 flex-1 rounded-xl border border-[#DFD8CA] bg-white px-3 py-1.5 text-xs text-[#242B28] focus:border-[#244D43] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={
                              Boolean(commentSubmitting[post.id]) ||
                              !(commentDrafts[post.id] ?? "").trim()
                            }
                            className="shrink-0 cursor-pointer rounded-xl bg-[#244D43] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1C3C34] disabled:opacity-50"
                          >
                            发送
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
            {!isFiltered && filteredPosts.length > DEFAULT_VISIBLE_COUNT && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setShowAllPosts((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D4DDD7] bg-[#FFFDF8] px-5 py-2 text-xs font-semibold text-[#1E4F42] shadow-2xs transition hover:border-[#244D43]/45 hover:bg-[#EEF5F2]"
                >
                  {showAllPosts ? (
                    <>
                      收起部分分享
                      <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      展开其余 {hiddenCount} 条分享
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        <p className="pt-2 text-center text-[11px] text-[#86918C]">
          带「示例帖」标记的内容为预置示范卡片；你发布的评价、随记与照片保存在当前设备本地服务中。
        </p>
      </div>

      {/* 照片放大查看 */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="查看照片大图"
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            aria-label="关闭大图"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxPhoto}
            alt="社区照片大图"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </main>
  );
}
