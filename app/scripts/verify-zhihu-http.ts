/**
 * 纯 HTTP 模式安全自检脚本：
 * - 从 app/.env.local 读取 ZHIHU_ACCESS_SECRET（绝不打印密钥明文）
 * - 强制关闭本地 zhihu-cli 兜底（ZHIHU_ALLOW_CLI_FALLBACK=false）
 * - 依次实测官方 HTTP 端点：zhihu_search、global_search、zhida
 */

import fs from "node:fs";
import path from "node:path";
import {
  askZhida,
  clearZhihuMemoryCache,
  getZhihuTransportStatus,
  searchGlobal,
  searchZhihu,
} from "../src/lib/zhihu";

function loadEnvLocalSilently() {
  const envFile = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envFile)) {
    throw new Error("未找到 app/.env.local 文件");
  }
  const raw = fs.readFileSync(envFile, "utf8").replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (key && val) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocalSilently();
  process.env.ZHIHU_ALLOW_CLI_FALLBACK = "false";
  clearZhihuMemoryCache();

  const status = getZhihuTransportStatus();
  console.log("TRANSPORT_STATUS:", JSON.stringify(status));
  if (!status.httpConfigured) {
    console.error("ERROR: ZHIHU_ACCESS_SECRET 为空，请检查 app/.env.local。");
    process.exit(1);
  }

  const s1 = await searchZhihu("杭州 西湖 慢游 避坑", 3);
  console.log(
    "1_ZHIHU_SEARCH:",
    JSON.stringify({
      ok: s1.ok,
      transport: s1.transport,
      degraded: s1.degraded,
      count: s1.items.length,
      reason: s1.reason,
      sampleTitles: s1.items.map((i) => i.title),
    })
  );

  const s2 = await searchGlobal("杭州 西湖 景区 开放时间", 2);
  console.log(
    "2_GLOBAL_SEARCH:",
    JSON.stringify({
      ok: s2.ok,
      transport: s2.transport,
      degraded: s2.degraded,
      count: s2.items.length,
      reason: s2.reason,
      sampleTitles: s2.items.map((i) => i.title),
    })
  );

  const z1 = await askZhida(
    "请用35字以内、温和自然的口吻，建议去杭州玩的朋友上午分头行动、中午汇合。",
    "zhida-fast-1p5"
  );
  console.log(
    "3_ZHIDA_HTTP:",
    JSON.stringify({
      ok: z1.ok,
      transport: z1.transport,
      degraded: z1.degraded,
      len: z1.text.length,
      reason: z1.reason,
      preview: z1.text.slice(0, 80),
    })
  );

  if (!s1.ok || !s2.ok || !z1.ok) {
    process.exit(2);
  }
}

main().catch((err) => {
  console.error("VERIFY_ERROR:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
