import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const ZHIHU_API_BASE = (
  process.env.ZHIHU_API_BASE || "https://developer.zhihu.com"
).replace(/\/+$/, "");

const DEFAULT_CLI_CANDIDATES = [
  path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
    "ZhihuCLI",
    "current",
    "zhihu-cli.exe",
  ),
  path.join(os.homedir(), ".box-agent-kanshan", "cli", "zhihu", "current", "zhihu-cli.exe"),
  "/Users/Shared/ZhihuCLI/current/zhihu-cli",
  path.join(os.homedir(), ".local", "share", "zhihu-cli", "current", "zhihu-cli"),
];

const ZHIHU_CLI_PATH =
  process.env.ZHIHU_CLI_PATH ||
  DEFAULT_CLI_CANDIDATES.find((p) => fs.existsSync(p)) ||
  DEFAULT_CLI_CANDIDATES[0];

const CACHE_DIR = path.join(process.cwd(), ".data");
const CACHE_FILE = path.join(CACHE_DIR, "zhihu-cache.json");
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export type ZhihuTransport = "http" | "cli" | "cache" | "none";

export interface ZhihuSearchItem {
  title: string;
  authorName: string;
  contentText: string;
  url: string;
  voteUpCount: number;
}

export interface ZhihuSearchResult {
  ok: boolean;
  items: ZhihuSearchItem[];
  degraded: boolean;
  reason: string | null;
  transport?: ZhihuTransport;
}

export interface ZhidaResult {
  ok: boolean;
  text: string;
  degraded: boolean;
  reason: string | null;
  transport?: ZhihuTransport;
}

export interface ZhihuTransportStatus {
  preferredTransport: "http" | "cli" | "none";
  httpConfigured: boolean;
  cliAvailable: boolean;
  cacheEntries: number;
}

interface CacheEntry<T> {
  savedAt: number;
  value: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
let diskCacheLoaded = false;
const inFlightRequests = new Map<string, Promise<unknown>>();

function getAccessSecret(): string | null {
  const secret =
    process.env.ZHIHU_ACCESS_SECRET?.trim() ||
    process.env.ZHIHU_API_KEY?.trim() ||
    "";
  return secret.length > 0 ? secret : null;
}

function hasLocalCli(): boolean {
  try {
    return fs.existsSync(ZHIHU_CLI_PATH);
  } catch {
    return false;
  }
}

export function getZhihuTransportStatus(): ZhihuTransportStatus {
  ensureMemoryCacheHydrated();
  const httpConfigured = Boolean(getAccessSecret());
  const cliAvailable = hasLocalCli();
  return {
    preferredTransport: httpConfigured
      ? "http"
      : cliAvailable
        ? "cli"
        : "none",
    httpConfigured,
    cliAvailable,
    cacheEntries: memoryCache.size,
  };
}

export function clearZhihuMemoryCache(): void {
  memoryCache.clear();
  diskCacheLoaded = true;
}

function ensureMemoryCacheHydrated(): void {
  if (diskCacheLoaded) return;
  diskCacheLoaded = true;
  try {
    if (!fs.existsSync(CACHE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) as Record<
      string,
      CacheEntry<unknown>
    >;
    const now = Date.now();
    for (const [k, entry] of Object.entries(raw)) {
      if (entry && typeof entry.savedAt === "number" && now - entry.savedAt <= CACHE_TTL_MS) {
        memoryCache.set(k, entry);
      }
    }
  } catch {
    // 忽略只读环境或损坏缓存文件
  }
}

function persistDiskCache(): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    const obj: Record<string, CacheEntry<unknown>> = {};
    for (const [k, v] of memoryCache.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(CACHE_FILE, JSON.stringify(obj, null, 2), "utf8");
  } catch {
    // AI Works 等只读托管环境允许静默降级为纯内存缓存
  }
}

function getCached<T>(key: string): T | null {
  ensureMemoryCacheHydrated();
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.savedAt > CACHE_TTL_MS) {
    memoryCache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setCached<T>(key: string, value: T): void {
  ensureMemoryCacheHydrated();
  memoryCache.set(key, { savedAt: Date.now(), value });
  persistDiskCache();
}

function withInFlightDedup<T>(key: string, task: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = task().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

export function stripHtmlHighlight(input: string): string {
  return input
    .replace(/<\/?em>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildAuthHeaders(secret: string): Record<string, string> {
  return {
    Authorization: `Bearer ${secret}`,
    "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
    "Content-Type": "application/json",
  };
}

function formatZhihuErrorCode(code: number, message?: string): string {
  const hintMap: Record<number, string> = {
    10001: "参数错误",
    20001: "鉴权失败（请核对 ZHIHU_ACCESS_SECRET 与服务器时间）",
    30001: "触发接口频率或当日额度限制",
    90001: "知乎开放平台服务内部异常",
  };
  const label = hintMap[code] || `错误码 ${code}`;
  return message ? `${label}：${message}` : label;
}

function extractItems(rawJson: string): ZhihuSearchItem[] {
  const parsed = JSON.parse(rawJson) as {
    Code?: number;
    Message?: string;
    Data?: {
      Items?: Array<{
        Title?: string;
        AuthorName?: string;
        ContentText?: string;
        Summary?: string;
        Url?: string;
        VoteUpCount?: number;
      }>;
    };
  };

  if (parsed.Code && parsed.Code !== 0) {
    throw new Error(formatZhihuErrorCode(parsed.Code, parsed.Message));
  }

  const rawItems = parsed.Data?.Items ?? [];
  return rawItems
    .filter((i) => i.Title && (i.ContentText || i.Summary))
    .map((i) => ({
      title: stripHtmlHighlight(String(i.Title)),
      authorName: String(i.AuthorName || "知乎用户"),
      contentText: stripHtmlHighlight(
        String(i.ContentText || i.Summary || "")
      ).slice(0, 260),
      url: String(i.Url || ""),
      voteUpCount: Number(i.VoteUpCount || 0),
    }));
}

async function fetchZhihuSearchHttp(
  endpoint: "/api/v1/content/zhihu_search" | "/api/v1/content/global_search",
  query: string,
  count: number,
  secret: string
): Promise<ZhihuSearchItem[]> {
  const maxCount = endpoint.includes("global_search") ? 20 : 10;
  const clampedCount = Math.max(1, Math.min(maxCount, Math.floor(count || 4)));

  const url = new URL(`${ZHIHU_API_BASE}${endpoint}`);
  url.searchParams.set("Query", query);
  url.searchParams.set("Count", String(clampedCount));
  if (endpoint.includes("global_search")) {
    url.searchParams.set("SearchDB", "all");
  }

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: buildAuthHeaders(secret),
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });

  const raw = await res.text();
  if (!res.ok) {
    throw new Error(`知乎 HTTP ${res.status}：${raw.slice(0, 140)}`);
  }
  return extractItems(raw);
}

async function fetchZhidaHttp(
  query: string,
  model: "zhida-fast-1p5" | "zhida-thinking-1p5" | "zhida-agent",
  secret: string
): Promise<string> {
  const res = await fetch(`${ZHIHU_API_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: buildAuthHeaders(secret),
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: query }],
      stream: false,
    }),
    signal: AbortSignal.timeout(25000),
    cache: "no-store",
  });

  const raw = await res.text();
  if (!res.ok) {
    throw new Error(`知乎直答 HTTP ${res.status}：${raw.slice(0, 140)}`);
  }

  const parsed = JSON.parse(raw) as {
    error?: { message?: string; code?: string };
    choices?: Array<{
      message?: { content?: string };
    }>;
  };

  if (parsed.error?.message) {
    throw new Error(`知乎直答返回异常：${parsed.error.message}`);
  }

  return (parsed.choices?.[0]?.message?.content || "").trim();
}

async function runZhihuCli(args: string[]): Promise<string> {
  if (!hasLocalCli()) {
    throw new Error(
      "未配置 ZHIHU_ACCESS_SECRET，且当前环境无本地 zhihu-cli.exe"
    );
  }
  const { stdout } = await execFileAsync(ZHIHU_CLI_PATH, args, {
    timeout: 18000,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
  });
  return stdout;
}

export async function searchZhihu(
  query: string,
  count = 4
): Promise<ZhihuSearchResult> {
  const clampedCount = Math.max(1, Math.min(10, Math.floor(count || 4)));
  const key = `zhihu:${query}:${clampedCount}`;
  const cached = getCached<ZhihuSearchResult>(key);
  if (cached) return { ...cached, transport: "cache" };

  return withInFlightDedup(key, async () => {
    const secret = getAccessSecret();

    if (secret) {
      try {
        const items = await fetchZhihuSearchHttp(
          "/api/v1/content/zhihu_search",
          query,
          clampedCount,
          secret
        );
        const res: ZhihuSearchResult = {
          ok: true,
          items,
          degraded: false,
          reason: null,
          transport: "http",
        };
        if (items.length > 0) setCached(key, res);
        return res;
      } catch (httpErr) {
        if (!hasLocalCli() || process.env.ZHIHU_ALLOW_CLI_FALLBACK === "false") {
          return {
            ok: false,
            items: [],
            degraded: true,
            reason:
              httpErr instanceof Error ? httpErr.message : "知乎 HTTP 搜索失败",
            transport: "http",
          };
        }
      }
    }

    try {
      const out = await runZhihuCli([
        "search",
        "zhihu",
        "--query",
        query,
        "--count",
        String(clampedCount),
        "--timeout",
        "15s",
      ]);
      const items = extractItems(out);
      const res: ZhihuSearchResult = {
        ok: true,
        items,
        degraded: false,
        reason: null,
        transport: "cli",
      };
      if (items.length > 0) setCached(key, res);
      return res;
    } catch (err) {
      return {
        ok: false,
        items: [],
        degraded: true,
        reason: err instanceof Error ? err.message : "知乎搜索调用失败",
        transport: "none",
      };
    }
  });
}

export async function searchGlobal(
  query: string,
  count = 4
): Promise<ZhihuSearchResult> {
  const clampedCount = Math.max(1, Math.min(20, Math.floor(count || 4)));
  const key = `global:${query}:${clampedCount}`;
  const cached = getCached<ZhihuSearchResult>(key);
  if (cached) return { ...cached, transport: "cache" };

  return withInFlightDedup(key, async () => {
    const secret = getAccessSecret();

    if (secret) {
      try {
        const items = await fetchZhihuSearchHttp(
          "/api/v1/content/global_search",
          query,
          clampedCount,
          secret
        );
        const res: ZhihuSearchResult = {
          ok: true,
          items,
          degraded: false,
          reason: null,
          transport: "http",
        };
        if (items.length > 0) setCached(key, res);
        return res;
      } catch (httpErr) {
        if (!hasLocalCli() || process.env.ZHIHU_ALLOW_CLI_FALLBACK === "false") {
          return {
            ok: false,
            items: [],
            degraded: true,
            reason:
              httpErr instanceof Error ? httpErr.message : "全网 HTTP 搜索失败",
            transport: "http",
          };
        }
      }
    }

    try {
      const out = await runZhihuCli([
        "search",
        "global",
        "--query",
        query,
        "--count",
        String(clampedCount),
        "--timeout",
        "15s",
      ]);
      const items = extractItems(out);
      const res: ZhihuSearchResult = {
        ok: true,
        items,
        degraded: false,
        reason: null,
        transport: "cli",
      };
      if (items.length > 0) setCached(key, res);
      return res;
    } catch (err) {
      return {
        ok: false,
        items: [],
        degraded: true,
        reason: err instanceof Error ? err.message : "全网搜索调用失败",
        transport: "none",
      };
    }
  });
}

export async function askZhida(
  query: string,
  model: "zhida-fast-1p5" | "zhida-thinking-1p5" = "zhida-fast-1p5"
): Promise<ZhidaResult> {
  const key = `zhida:${model}:${query}`;
  const cached = getCached<ZhidaResult>(key);
  if (cached) return { ...cached, transport: "cache" };

  return withInFlightDedup(key, async () => {
    const secret = getAccessSecret();

    if (secret) {
      try {
        const text = await fetchZhidaHttp(query, model, secret);
        if (!text) {
          return {
            ok: false,
            text: "",
            degraded: true,
            reason: "知乎直答返回为空",
            transport: "http",
          };
        }
        const res: ZhidaResult = {
          ok: true,
          text,
          degraded: false,
          reason: null,
          transport: "http",
        };
        setCached(key, res);
        return res;
      } catch (httpErr) {
        if (!hasLocalCli() || process.env.ZHIHU_ALLOW_CLI_FALLBACK === "false") {
          return {
            ok: false,
            text: "",
            degraded: true,
            reason:
              httpErr instanceof Error ? httpErr.message : "知乎直答 HTTP 调用失败",
            transport: "http",
          };
        }
      }
    }

    try {
      const out = await runZhihuCli([
        "answer",
        "--query",
        query,
        "--model",
        model,
        "--output",
        "text",
        "--timeout",
        "20s",
      ]);
      const text = out.trim();
      if (!text) {
        return {
          ok: false,
          text: "",
          degraded: true,
          reason: "知乎直答返回为空",
          transport: "cli",
        };
      }
      const res: ZhidaResult = {
        ok: true,
        text,
        degraded: false,
        reason: null,
        transport: "cli",
      };
      setCached(key, res);
      return res;
    } catch (err) {
      return {
        ok: false,
        text: "",
        degraded: true,
        reason: err instanceof Error ? err.message : "知乎直答调用失败",
        transport: "none",
      };
    }
  });
}
