"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Footprints,
  Map,
  MessagesSquare,
  Users,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/start", label: "发起", Icon: Compass },
  { href: "/trips", label: "小队", Icon: Users },
  { href: "/community", label: "社区", Icon: MessagesSquare },
  { href: "/map", label: "地图", Icon: Map },
  { href: "/history", label: "足迹", Icon: Footprints },
] as const;

export function TravelNav() {
  const path = usePathname();
  const [hiddenByGate, setHiddenByGate] = useState(false);

  useEffect(() => {
    const sync = () => {
      setHiddenByGate(document.body?.dataset?.inviteGate === "1");
    };
    sync();
    window.addEventListener("synctrip-nav-visibility", sync);
    return () => {
      window.removeEventListener("synctrip-nav-visibility", sync);
    };
  }, [path]);

  if (hiddenByGate) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[1000] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <nav
        aria-label="主导航"
        className="pointer-events-auto mx-auto flex max-w-lg items-center justify-between gap-1 rounded-[26px] border border-[#D4DCD4]/95 bg-[#FFFDF8]/92 p-1.5 shadow-[0_10px_30px_rgba(26,57,50,0.13)] backdrop-blur-md"
      >
        {NAV_ITEMS.map(({ href, label, Icon }) => {
          const active =
            href === "/history"
              ? path === "/history"
              : href === "/map"
                ? path === "/map" || path.endsWith("/map")
                : href === "/community"
                  ? path === "/community" || path.startsWith("/community/")
                  : href === "/trips"
                    ? path === "/trips" ||
                      (path.startsWith("/trip/") && !path.endsWith("/map"))
                    : path === "/start";

          return (
            <Link
              key={href}
              href={href}
              prefetch={false}
              aria-current={active ? "page" : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] py-1.5 text-[11px] leading-tight transition ${
                active
                  ? "bg-[#E4F1EB] font-semibold text-[#1E4F42] shadow-[inset_0_0_0_1px_rgba(36,77,67,0.12)]"
                  : "font-medium text-[#616F69] hover:bg-[#F4F0E7]/80 hover:text-[#244D43]"
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2.25 : 1.85} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
