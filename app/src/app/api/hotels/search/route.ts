import { NextResponse } from "next/server";
import {
  buildAmapUrl,
  buildCtripHotelUrl,
  isHangzhouCity,
  searchHangzhouHotels,
  type HangzhouHotel,
} from "@/lib/hangzhouLodging";
import { amap } from "@/lib/travelLookup";
import { getZhihuTransportStatus, searchGlobal } from "@/lib/zhihu";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const city = (searchParams.get("city") || "杭州").trim().slice(0, 30);
  const q = (searchParams.get("q") || "").trim().slice(0, 48);

  const isHz = isHangzhouCity(city);
  let hotels: HangzhouHotel[] = isHz ? searchHangzhouHotels(q) : [];

  // 全国任意城市（含杭州搜自定义酒店时）支持高德实时检索真实酒店名称、地址与经纬度
  if (q.length >= 1 && process.env.AMAP_WEB_KEY && (!isHz || hotels.length === 0)) {
    try {
      const res = await amap("place/text", {
        city: city.replace(/市$/, ""),
        citylimit: "true",
        keywords: q,
        types: "100000",
        offset: "8",
      });
      const pois = Array.isArray(res?.pois) ? res.pois : [];
      const mapped: HangzhouHotel[] = [];
      for (const p of pois) {
        if (typeof p?.name !== "string" || typeof p?.location !== "string") continue;
        const [lonStr, latStr] = p.location.split(",");
        const lon = Number(lonStr);
        const lat = Number(latStr);
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
        const addr = typeof p.address === "string" ? p.address : `${city}市区`;
        mapped.push({
          id: `amap-${p.id || mapped.length}`,
          name: p.name.trim(),
          shortName: p.name.trim().slice(0, 8),
          zone: p.adname || `${city}主城区`,
          district: p.adname || city,
          address: addr,
          metroHint: "按高德真实酒店定位计算距离",
          priceMin: 0,
          priceMax: 0,
          tier: "mid",
          highlight: `${city}实测酒店 · ${addr}`,
          lon,
          lat,
        });
      }
      if (mapped.length > 0) {
        hotels = mapped;
      }
    } catch {
      // 静默降级
    }
  }

  // 若服务端配置了知乎全网搜索密钥且用户输入了关键词，补充最多 3 条真实检索参考
  let webMatches: Array<{ title: string; snippet: string; url: string }> = [];
  if (q.length >= 2 && hotels.length === 0) {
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
    hotels,
    webMatches,
    ctripUrl: buildCtripHotelUrl(city, q || `${city} 酒店`),
    amapUrl: buildAmapUrl(city, q ? `${q} 酒店` : "酒店"),
  });
}
