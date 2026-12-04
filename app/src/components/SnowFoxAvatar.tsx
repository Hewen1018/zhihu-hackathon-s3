"use client";

import { PixiZhihanRig } from "@/components/PixiZhihanRig";
import type { FoxMood } from "@/lib/types";

interface SnowFoxAvatarProps {
  mood: FoxMood;
  size?: number;
}

const MOOD_LABEL: Record<FoxMood, string> = {
  idle: "静待大家",
  welcome: "热情欢迎",
  privacy: "树洞保密中",
  guard: "锁门守卫中",
  thinking: "正在核对",
  present: "方案端好啦",
  care: "稳住气氛",
};

export function SnowFoxAvatar({ mood, size = 112 }: SnowFoxAvatarProps) {
  return (
    <div className="flex flex-col items-center gap-1 select-none shrink-0">
      <PixiZhihanRig mood={mood} size={size} />
      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFEAE0] text-[#5C6662]">
        知伴 · {MOOD_LABEL[mood]}
      </span>
    </div>
  );
}
