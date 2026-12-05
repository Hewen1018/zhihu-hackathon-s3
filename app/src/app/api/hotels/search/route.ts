import { NextResponse } from "next/server";
import {
  buildAmapUrl,
  buildCtripHotelUrl,
  isHangzhouCity,
  searchHangzhouHotels,
} from "@/lib/hangzhouLodging";
import { getZhihuTransportStatus, searchGlobal } from "@/lib/zhihu";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const city = (searchParams.get("city") || "杭州").trim().slice(0, 30);
  const q = (searchParams.get("q") || "").trim().slice(0, 48);

  const isHz = isHangzhouCity(city);
  const verifiedHotels = isHz ? searchHangzhouHotels(q) : [];

  // 若服务端配置了知乎全网搜索密钥且用户输入了关键词，补充最多 3 条真实检索参考（无密钥时零延迟跳过）
  let webMatches: Array<{ title: string; snippet: string; url: string }> = [];
  if (q.length >= 2) {
    const status = getZhihuTransportStatus();
    if (status.preferredTransport === "http") {
      try {
        const res = await searchGlobal(`${city} ${q} 酒店 地址`, 3);
        if (res.ok && res.items.length > 0) {
          webMatches = res.items.slice(0, 3).map((item) => ({
            title: item.title,
            snippet: item.contentText.slice(0, 90),
            url: item.url,
          }));
        }
      } catch {
        // 静默降级，不阻塞用户输入
      }
    }
  }

  return NextResponse.json({
    city,
    query: q,
    isHangzhou: isHz,
    hotels: verifiedHotels,
    webMatches,
    ctripUrl: buildCtripHotelUrl(city, q || `${city} 酒店`),
    amapUrl: buildAmapUrl(city, q ? `${q} 酒店` : "酒店"),
  });
}
