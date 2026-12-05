"use client";
import { useState } from "react";
import { Camera, Trash2 } from "lucide-react";

interface StopAlbumProps {
  trip?: string;
  stop: string;
  initial: string[];
  apiUrl?: string;
  buttonLabel?: string;
  emptyHint?: string;
  onPhotosChange?: (names: string[], extra?: { litSpotIds?: string[] }) => void;
}

export function StopAlbum({
  trip = "",
  stop,
  initial,
  apiUrl,
  buttonLabel = "添加照片",
  emptyHint,
  onPhotosChange,
}: StopAlbumProps) {
  const [names, setNames] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const url =
    apiUrl ??
    "/api/trips/" + encodeURIComponent(trip) + "/photos?stop=" + encodeURIComponent(stop);

  async function upload(files: File[]) {
    setBusy(true);
    setMessage("正在保存照片…");
    let current = names;
    let latestLit: string[] | undefined;
    try {
      for (const file of files) {
        if (file.size > 10 * 1024 * 1024) throw Error("每张照片最大 10 MB。");
        const r = await fetch(url, { method: "POST", body: file });
        if (!r.ok) {
          throw Error(
            r.status === 400 || r.status === 413 ? await r.text() : "照片未保存，请重试。"
          );
        }
        const payload = (await r.json()) as { name: string; litSpotIds?: string[] };
        current = [...current, payload.name];
        if (Array.isArray(payload.litSpotIds)) latestLit = payload.litSpotIds;
        setNames(current);
      }
      onPhotosChange?.(current, latestLit ? { litSpotIds: latestLit } : undefined);
      setMessage("照片已保存，仅自己可见。");
    } catch (e) {
      onPhotosChange?.(current, latestLit ? { litSpotIds: latestLit } : undefined);
      setMessage(e instanceof Error ? e.message : "上传失败。");
    } finally {
      setBusy(false);
    }
  }

  async function remove(name: string) {
    if (!window.confirm("删除这张旅行照片？")) return;
    try {
      const r = await fetch(url + "&name=" + encodeURIComponent(name), { method: "DELETE" });
      if (!r.ok) throw Error();
      const next = names.filter((v) => v !== name);
      setNames(next);
      onPhotosChange?.(next);
      setMessage("照片已删除。");
    } catch {
      setMessage("删除失败，请重试。");
    }
  }

  return (
    <div className="mt-3 space-y-2.5">
      {names.length > 0 ? (
        <div className="flex flex-wrap gap-2.5">
          {names.map((name, i) => (
            <div key={name} className="group flex flex-col items-start">
              <a
                href={url + "&name=" + encodeURIComponent(name)}
                target="_blank"
                rel="noreferrer"
                className="block overflow-hidden rounded-xl border border-[#dcd8cb] bg-[#f4f2ea]"
              >
                <img
                  loading="lazy"
                  src={url + "&name=" + encodeURIComponent(name)}
                  alt={"我的旅行照片 " + (i + 1)}
                  className="h-24 w-28 object-cover transition duration-200 group-hover:scale-105"
                />
              </a>
              <button
                type="button"
                onClick={() => remove(name)}
                className="mt-1 inline-flex cursor-pointer items-center gap-1 text-xs text-stone-500 transition hover:text-[#b5472e]"
              >
                <Trash2 size={11} />
                删除照片
              </button>
            </div>
          ))}
        </div>
      ) : emptyHint ? (
        <p className="text-xs text-[#6a756e]">{emptyHint}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#286a59]/35 bg-white px-3.5 py-2 text-xs font-medium text-[#286a59] transition hover:bg-[#eef6f2] focus-within:ring-2 focus-within:ring-[#286a59]/30">
          <Camera size={15} />
          {busy ? "上传中…" : buttonLabel}
          <input
            className="sr-only"
            aria-label={buttonLabel}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) void upload(files);
            }}
          />
        </label>
        {message && (
          <span role="status" className="text-xs text-[#4f6157]">
            {message}
          </span>
        )}
      </div>
    </div>
  );
}
