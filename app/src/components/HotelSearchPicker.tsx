"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ExternalLink,
  MapPin,
  Search,
  X,
} from "lucide-react";
import {
  HANGZHOU_HOTELS,
  HANGZHOU_STAY_ZONES,
  buildAmapUrl,
  buildCtripHotelUrl,
  isHangzhouCity,
  searchHangzhouHotels,
  type HangzhouHotel,
} from "@/lib/hangzhouLodging";

interface WebHotelHint {
  title: string;
  snippet: string;
  url: string;
}

export interface HotelSearchPickerProps {
  city: string;
  hotelId: string | null | undefined;
  hotelName: string | undefined;
  zoneId: string | null | undefined;
  onChange: (next: {
    hotelId: string | null;
    hotelName: string;
    zoneId?: string;
    hotelLon?: number | null;
    hotelLat?: number | null;
    hotelAddress?: string;
  }) => void;
  compact?: boolean;
}

const HZ_QUICK_TAGS = [
  "全季",
  "汉庭",
  "亚朵",
  "如家",
  "桔子水晶",
  "龙翔桥",
  "武林",
  "运河",
];

export function HotelSearchPicker({
  city,
  hotelId,
  hotelName,
  zoneId,
  onChange,
  compact = false,
}: HotelSearchPickerProps) {
  const isHz = isHangzhouCity(city);
  const selectedPreset = useMemo(
    () => (isHz && hotelId && hotelId !== "custom" ? HANGZHOU_HOTELS.find((h) => h.id === hotelId) ?? null : null),
    [hotelId, isHz]
  );

  const [query, setQuery] = useState<string>("");
  const [showAll, setShowAll] = useState<boolean>(false);
  const [searching, setSearching] = useState<boolean>(false);
  const [serverHotels, setServerHotels] = useState<HangzhouHotel[] | null>(null);
  const [webMatches, setWebMatches] = useState<WebHotelHint[]>([]);
  const [lastSearchedQuery, setLastSearchedQuery] = useState<string>("");
  const [customZone, setCustomZone] = useState<string>(zoneId || "hz-zone-hubin");

  // 切换目的地城市时清空旧城市的酒店搜索词与结果，避免把“西湖”带进广州或哈尔滨
  useEffect(() => {
    setQuery("");
    setServerHotels(null);
    setWebMatches([]);
    setLastSearchedQuery("");
    setShowAll(false);
  }, [city]);

  const localMatches = useMemo(() => {
    if (!isHz) return [];
    return searchHangzhouHotels(query);
  }, [isHz, query]);

  const displayedHotels = useMemo(() => {
    const base =
      serverHotels !== null && query.trim() === lastSearchedQuery
        ? serverHotels
        : localMatches;
    return showAll ? base : base.slice(0, compact ? 4 : 5);
  }, [compact, lastSearchedQuery, localMatches, query, serverHotels, showAll]);

  const totalMatched =
    serverHotels !== null && query.trim() === lastSearchedQuery
      ? serverHotels.length
      : localMatches.length;

  async function runSearch(overrideQuery?: string) {
    const q = (overrideQuery ?? query).trim();
    if (overrideQuery !== undefined) setQuery(overrideQuery);
    setSearching(true);
    try {
      const res = await fetch(
        `/api/hotels/search?city=${encodeURIComponent(city.trim() || "杭州")}&q=${encodeURIComponent(q)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        hotels?: HangzhouHotel[];
        webMatches?: WebHotelHint[];
      };
      setServerHotels(Array.isArray(data.hotels) ? data.hotels : []);
      setWebMatches(Array.isArray(data.webMatches) ? data.webMatches : []);
      setLastSearchedQuery(q);
    } catch {
      setServerHotels(null);
      setWebMatches([]);
    } finally {
      setSearching(false);
    }
  }

  function pickPreset(hotel: HangzhouHotel) {
    onChange({
      hotelId: hotel.id,
      hotelName: hotel.name,
      zoneId: customZone,
      hotelLon: hotel.lon,
      hotelLat: hotel.lat,
      hotelAddress: hotel.address,
    });
  }

  function pickCustom(name: string, nextZone?: string) {
    const clean = name.trim().slice(0, 48);
    if (!clean) return;
    const z = nextZone ?? customZone;
    setCustomZone(z);
    onChange({
      hotelId: "custom",
      hotelName: clean,
      zoneId: z,
    });
  }

  const trimmedQuery = query.trim();
  const isCustomSelected =
    hotelId === "custom" && Boolean((hotelName ?? "").trim());
  const exactPresetMatch = useMemo(
    () =>
      isHz &&
      trimmedQuery.length > 0 &&
      HANGZHOU_HOTELS.some(
        (h) => h.name.toLowerCase() === trimmedQuery.toLowerCase()
      ),
    [isHz, trimmedQuery]
  );

  const selectedLabel = selectedPreset
    ? selectedPreset.name
    : isCustomSelected
      ? (hotelName ?? "").trim()
      : null;

  const selectedSub = selectedPreset
    ? `${selectedPreset.address} · 参考 ¥${selectedPreset.priceMin}–¥${selectedPreset.priceMax}/晚`
    : isCustomSelected
      ? isHz
        ? `自定义酒店 · 参考片区：${
            HANGZHOU_STAY_ZONES.find((z) => z.id === (zoneId || customZone))
              ?.label ?? "湖滨 / 龙翔桥"
          }`
        : `自定义酒店 · ${city.trim()}`
      : null;

  return (
    <div className="space-y-2.5">
      {/* 当前已选酒店提示条 */}
      {selectedLabel && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DECBA8] bg-[#FDF6EA] px-3 py-2 text-xs">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 font-semibold text-[#5C3A0D]">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#8F5D19]" />
              <span className="truncate">已选：{selectedLabel}</span>
            </p>
            {selectedSub && (
              <p className="mt-0.5 truncate pl-5 text-[11px] text-[#7A684E]">
                {selectedSub}
              </p>
            )}
          </div>
          {isCustomSelected && isHz && (
            <select
              aria-label="调整自定义酒店所在片区"
              value={zoneId || customZone}
              onChange={(e) => pickCustom(selectedLabel, e.target.value)}
              className="rounded-lg border border-[#D8C5A2] bg-white px-2 py-1 text-[11px] text-[#4C381A] focus:outline-none"
            >
              {HANGZHOU_STAY_ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* 可直接输入 + 搜索酒店的输入框 */}
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#858E88]" />
          <input
            type="text"
            maxLength={48}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowAll(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void runSearch();
              }
            }}
            placeholder={
              isHz
                ? "自己填酒店名或商圈搜索，如：全季、亚朵、如家、龙翔桥…"
                : `输入${city.trim() || "目的地"}酒店名或商圈，如：全季、市中心…`
            }
            aria-label="搜索或输入已预订酒店名称"
            className="w-full rounded-xl border border-[#DDD4C2] bg-white py-2 pr-8 pl-8 text-xs text-[#242B28] placeholder:text-[#8E9690] focus:border-[#8F5D19] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="清空酒店搜索词"
              onClick={() => {
                setQuery("");
                setServerHotels(null);
                setWebMatches([]);
                setLastSearchedQuery("");
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-[#858E88] hover:bg-[#F2EFE8] hover:text-[#242B28]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void runSearch()}
          disabled={searching}
          className="shrink-0 cursor-pointer rounded-xl bg-[#8F5D19] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#754B12] disabled:opacity-60"
        >
          {searching ? "搜索中…" : "搜索"}
        </button>
      </div>

      {/* 杭州快捷搜索词 */}
      {isHz && (
        <div className="flex flex-wrap items-center gap-1 text-[10px]">
          <span className="text-[#7B827C]">快捷筛选：</span>
          {HZ_QUICK_TAGS.map((tag) => {
            const active = trimmedQuery === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  if (active) {
                    setQuery("");
                    setServerHotels(null);
                  } else {
                    setQuery(tag);
                    setShowAll(false);
                  }
                }}
                className={`cursor-pointer rounded-full border px-2 py-0.5 transition ${
                  active
                    ? "border-[#8F5D19] bg-[#8F5D19] font-medium text-white"
                    : "border-[#E3DCCD] bg-white text-[#5C6662] hover:border-[#C2B192]"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      )}

      {/* 全国匹配出的真实酒店列表 */}
      {displayedHotels.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#6D756F]">
            <span>
              {trimmedQuery
                ? `找到 ${totalMatched} 家匹配的${city.trim() || "目的地"}酒店（点击即可选定）`
                : isHz
                  ? `常用杭州参考酒店（共 ${HANGZHOU_HOTELS.length} 家，可直接点选或上方搜索）`
                  : `已检索到 ${totalMatched} 家${city.trim()}真实酒店（点击即可选定）`}
            </span>
            {totalMatched > displayedHotels.length && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="cursor-pointer font-medium text-[#8F5D19] hover:underline"
              >
                展开全部 ({totalMatched})
              </button>
            )}
            {showAll && totalMatched > (compact ? 4 : 5) && (
              <button
                type="button"
                onClick={() => setShowAll(false)}
                className="cursor-pointer text-[#6D756F] hover:underline"
              >
                收起
              </button>
            )}
          </div>

          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
            {displayedHotels.map((hotel) => {
              const active = selectedPreset?.id === hotel.id;
              return (
                <button
                  key={hotel.id}
                  type="button"
                  onClick={() => pickPreset(hotel)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? "border-[#8F5D19] bg-[#FDF6EA]"
                      : "border-[#E6E0D3] bg-white hover:border-[#C8B899] hover:bg-[#FFFCF6]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#242B28]">
                      {active && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#8F5D19]" />
                      )}
                      <span className="truncate">{hotel.name}</span>
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-[#68736C]">
                      <MapPin className="mr-0.5 inline h-2.5 w-2.5 text-[#8F8779]" />
                      {hotel.zone} · {hotel.address}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[#F7F2E7] px-2 py-0.5 text-[10px] font-semibold text-[#9E492D]">
                    ¥{hotel.priceMin}–{hotel.priceMax}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 联网补充检索结果（仅在配置了知乎全网搜索密钥且返回结果时出现） */}
      {webMatches.length > 0 && (
        <div className="space-y-1 rounded-xl border border-[#DCE4DE] bg-[#F5F8F6] p-2.5">
          <p className="text-[10px] font-semibold text-[#2E7D6F]">
            全网检索参考（点击可直接用作已订酒店名）
          </p>
          {webMatches.map((item, idx) => (
            <div
              key={`${item.url}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => pickCustom(item.title.slice(0, 32))}
                className="min-w-0 flex-1 cursor-pointer truncate text-left font-medium text-[#242B28] hover:text-[#2E7D6F]"
              >
                {item.title}
              </button>
              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-[10px] text-[#5C6662] hover:underline"
                >
                  来源 ↗
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 自己填的自定义酒店确认卡（只要输入了内容且不是完全同名的预置项就显示） */}
      {trimmedQuery.length > 0 && !exactPresetMatch && (
        <div className="space-y-2 rounded-xl border border-dashed border-[#CEBA95] bg-[#FFFAF0] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-[#4D3717]">
              {isHz && totalMatched === 0
                ? `内置清单里没找到「${trimmedQuery}」，可以直接按你填的名字使用：`
                : `没找到想住的那家？也可以直接用「${trimmedQuery}」：`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isHz && (
              <select
                aria-label="选择自定义酒店附近片区"
                value={customZone}
                onChange={(e) => setCustomZone(e.target.value)}
                className="rounded-lg border border-[#D8C5A2] bg-white px-2.5 py-1.5 text-[11px] text-[#242B28] focus:border-[#8F5D19] focus:outline-none"
              >
                {HANGZHOU_STAY_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    靠近：{z.label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => pickCustom(trimmedQuery)}
              className="cursor-pointer rounded-lg bg-[#2E7D6F] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#236358]"
            >
              使用「{trimmedQuery.length > 14 ? `${trimmedQuery.slice(0, 14)}…` : trimmedQuery}」
            </button>
            <a
              href={buildCtripHotelUrl(city.trim() || "杭州", trimmedQuery)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-[11px] text-[#7A541C] hover:underline"
            >
              携程搜
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={buildAmapUrl(city.trim() || "杭州", `${trimmedQuery} 酒店`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-[11px] text-[#5C6662] hover:underline"
            >
              高德查
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      {!isHz && trimmedQuery.length === 0 && !selectedLabel && (
        <p className="text-[11px] text-[#6E7771]">
          在上方直接输入{city.trim() || "目的地"}的酒店名称或商圈，点击「使用」即可记入行程。
        </p>
      )}
    </div>
  );
}
