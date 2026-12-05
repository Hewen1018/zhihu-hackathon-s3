"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Footprints } from "lucide-react";

export function TravelNav() {
  const path = usePathname();
  return <nav aria-label="主导航" className="fixed inset-x-0 bottom-0 z-[1000] border-t border-[#d7e0d8] bg-[#fffdf8]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
    <div className="mx-auto flex max-w-xl justify-around">
      {[{ href: "/start", label: "开始旅行", Icon: Compass }, { href: "/history", label: "旅行足迹", Icon: Footprints }].map(({href,label,Icon}) => {
        const active = href === "/history" ? path === href : path !== "/history";
        return <Link key={href} href={href} prefetch={false} aria-current={active ? "page" : undefined}
          className={`flex flex-1 items-center justify-center gap-2 py-4 text-sm ${active ? "text-[#245f50] font-bold" : "text-[#68746d]"}`}>
          <Icon size={20}/>{label}</Link>;
      })}
    </div>
  </nav>;
}
