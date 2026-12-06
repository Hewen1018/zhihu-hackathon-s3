import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { resolveFlyaiApiKey } from "./flyaiHotels";
import { amap } from "./travelLookup";

const execFileAsync = promisify(execFile);

export interface SpotPhotoResult {
  photoUrl: string | null;
  source: "fliggy_poi" | "amap_poi" | "fallback";
  rankBadge: string | null;
  matchedName: string | null;
}

const photoCache = new Map<string, { until: number; data: SpotPhotoResult }>();

function resolveFlyaiBundlePath(): string | null {
  const candidates = [
    path.join(
      process.cwd(),
      "node_modules",
      "@fly-ai",
      "flyai-cli",
      "dist",
      "flyai-bundle.cjs"
    ),
    path.join(
      process.cwd(),
      "app",
      "node_modules",
      "@fly-ai",
      "flyai-cli",
      "dist",
      "flyai-bundle.cjs"
    ),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function cleanKeyword(rawName: string, city: string): string {
  const cleanCity = city.replace(/市$/, "").trim();
  let s = rawName
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/附近.*$/g, "")
    .replace(/周边.*$/g, "")
    .replace(/顺路.*$/g, "")
    .replace(/坐着歇脚.*$/g, "")
    .replace(/平路.*$/g, "")
    .replace(/慢逛.*$/g, "")
    .replace(/汇合.*$/g, "")
    .replace(/准点碰头.*$/g, "")
    .split(/[\/·、,，]/)[0]
    .trim();
  if (!s || s.length < 2) return cleanCity;
  if (s.length > 18) s = s.slice(0, 18);
  return s;
}

function isUsableImageUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/default|placeholder|no_pic|blank/i.test(trimmed)) return false;
  return true;
}

/**
 * 自动按「城市 + 站点名称」从飞猪 FlyAI search-poi 与高德 POI 实景图筛选高清贴图（带 30 分钟服务端缓存）。
 */
export async function resolveLiveSpotPhoto(params: {
  city: string;
  name: string;
  category?: string;
}): Promise<SpotPhotoResult> {
  const cleanCity = params.city.replace(/市$/, "").trim() || "杭州";
  const keyword = cleanKeyword(params.name, cleanCity);
  const category = params.category || "sight";
  const cacheKey = `${cleanCity}::${keyword}::${category}`;

  const cached = photoCache.get(cacheKey);
  if (cached && cached.until > Date.now()) {
    return cached.data;
  }

  const save = (data: SpotPhotoResult) => {
    photoCache.set(cacheKey, { until: Date.now() + 30 * 60 * 1000, data });
    if (photoCache.size > 400) {
      const oldest = photoCache.keys().next().value;
      if (oldest) photoCache.delete(oldest);
    }
    return data;
  };

  // 1) 景点 / 室内 / 街区优先尝试飞猪 FlyAI search-poi（返回高质量景区主图 + 官方榜单标签）
  const apiKey = resolveFlyaiApiKey();
  const bundlePath = resolveFlyaiBundlePath();
  if (apiKey && bundlePath && category !== "meal") {
    try {
      const { stdout } = await execFileAsync(
        process.execPath,
        [
          bundlePath,
          "search-poi",
          "--city-name",
          cleanCity,
          "--keyword",
          keyword,
        ],
        {
          env: { ...process.env, FLYAI_API_KEY: apiKey },
          timeout: 6500,
          maxBuffer: 2 * 1024 * 1024,
        }
      );
      const jsonStart = stdout.indexOf("{");
      const parsed = jsonStart >= 0 ? JSON.parse(stdout.slice(jsonStart)) : null;
      const list = Array.isArray(parsed?.data?.itemList)
        ? (parsed.data.itemList as Array<{
            name?: string;
            mainPic?: string;
            listRank?: string | null;
          }>)
        : [];
      const best =
        list.find(
          (item) =>
            isUsableImageUrl(item.mainPic) &&
            item.name &&
            (item.name.includes(keyword) || keyword.includes(item.name))
        ) ?? list.find((item) => isUsableImageUrl(item.mainPic));

      if (best && isUsableImageUrl(best.mainPic)) {
        return save({
          photoUrl: best.mainPic.replace(/^http:\/\//i, "https://"),
          source: "fliggy_poi",
          rankBadge: best.listRank || null,
          matchedName: best.name || null,
        });
      }
    } catch {
      // 飞猪超时或查无结果，无缝降级高德实景图
    }
  }

  // 2) 高德 place/text (extensions=all) 查商圈、老街、餐厅或具体门店实景图
  if (process.env.AMAP_WEB_KEY) {
    try {
      const raw = await amap("place/text", {
        city: cleanCity,
        citylimit: "true",
        keywords: keyword,
        extensions: "all",
        offset: "5",
      });
      const pois = Array.isArray(raw?.pois)
        ? (raw.pois as Array<{
            name?: string;
            photos?: Array<{ url?: string }>;
          }>)
        : [];
      for (const poi of pois) {
        const pic = poi.photos?.find((ph) => isUsableImageUrl(ph.url))?.url;
        if (pic) {
          return save({
            photoUrl: pic.replace(/^http:\/\//i, "https://"),
            source: "amap_poi",
            rankBadge: null,
            matchedName: poi.name || null,
          });
        }
      }
    } catch {
      // 静默降级
    }
  }

  // 3) 若具体关键词未拉到图，再用城市名拉 1 张该城标志性地标图（绝不串用西湖图！）
  if (apiKey && bundlePath && keyword !== cleanCity) {
    try {
      const { stdout } = await execFileAsync(
        process.execPath,
        [bundlePath, "search-poi", "--city-name", cleanCity, "--keyword", cleanCity],
        {
          env: { ...process.env, FLYAI_API_KEY: apiKey },
          timeout: 6500,
          maxBuffer: 2 * 1024 * 1024,
        }
      );
      const jsonStart = stdout.indexOf("{");
      const parsed = jsonStart >= 0 ? JSON.parse(stdout.slice(jsonStart)) : null;
      const list = Array.isArray(parsed?.data?.itemList)
        ? (parsed.data.itemList as Array<{ name?: string; mainPic?: string }>)
        : [];
      const cityPic = list.find((item) => isUsableImageUrl(item.mainPic));
      if (cityPic && isUsableImageUrl(cityPic.mainPic)) {
        return save({
          photoUrl: cityPic.mainPic.replace(/^http:\/\//i, "https://"),
          source: "fliggy_poi",
          rankBadge: null,
          matchedName: cityPic.name || null,
        });
      }
    } catch {
      // 忽略
    }
  }

  return save({
    photoUrl: null,
    source: "fallback",
    rankBadge: null,
    matchedName: null,
  });
}
