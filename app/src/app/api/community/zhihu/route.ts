import { NextResponse } from "next/server";
import { buildZhihuSearchUrl } from "@/lib/community";
import { getZhihuTransportStatus, searchZhihu } from "@/lib/zhihu";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "杭州 朋友旅游 避坑")
    .trim()
    .slice(0, 60);
  const status = getZhihuTransportStatus();

  if (status.preferredTransport === "none") {
    return NextResponse.json({
      query: q,
      ok: false,
      degraded: true,
      items: [],
      searchUrl: buildZhihuSearchUrl(q),
      note: "本机未配置知乎开放平台密钥，可直接点击下方按钮在知乎站内查看真实讨论。",
    });
  }

  const res = await searchZhihu(q, 4);
  return NextResponse.json({
    query: q,
    ok: res.ok,
    degraded: res.degraded,
    items: res.items,
    searchUrl: buildZhihuSearchUrl(q),
    note: res.degraded
      ? "实时接口暂未返回结果，可直接前往知乎站内搜索。"
      : null,
  });
}
