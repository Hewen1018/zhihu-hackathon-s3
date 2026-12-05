"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Footprints, Map } from "lucide-react";

export function TravelNav() {
  const path = usePathname();
  const items = [
    { href: "/start", label: "开始旅行", Icon: Compass },
    { href: "/map", label: "旅行地图", Icon: Map },
    { href: "/history", label: "旅行足迹", Icon: Footprints },
  ];
  return <nav aria-label="主导航" className="fixed inset-x-0 bottom-0 z-[1000] border-t border-[#d7e0d8] bg-[#fffdf8]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
    <div className="mx-auto flex max-w-xl justify-around">
      {items.map(({href,label,Icon}) => {
        const active =
          href === "/history" ? path === "/history"
          : href === "/map" ? path === "/map" || path.endsWith("/map")
          : path !== "/history" && path !== "/map" && !path.endsWith("/map");
        return <Link key={href} href={href} prefetch={false} aria-current={active ? "page" : undefined}
          className={`flex flex-1 items-center justify-center gap-1.5 py-4 text-sm ${active ? "text-[#245f50] font-bold" : "text-[#68746d]"}`}>
          <Icon size={20}/>{label}</Link>;
      })}
    </div>
  </nav>;
}
