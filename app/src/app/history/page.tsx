import Link from "next/link";
import { headers } from "next/headers";
import { Compass, MapPin, Stamp } from "lucide-react";
import { readAllTrips } from "@/lib/store";
import { resolveTripActor } from "@/lib/session";
import { listPhotos, albumDir } from "@/lib/travelPhotos";
import { StopAlbum } from "@/components/StopAlbum";

export const dynamic = "force-dynamic";

function placeNote(city: string, place: string, tags: string[]) {
  if (city.includes("杭州")) {
    if (place.includes("柳浪闻莺")) return "南山路旁的西湖公园，沿湖的柳树和水岸步道是这里的特色。";
    if (place.includes("西溪")) return "溪流、池塘与水乡村落构成了西溪的湿地景观。";
    if (place.includes("小河直街")) return "沿运河支流展开的老街，街边保留着水乡民居。";
    if (place.includes("西湖") || place.includes("湖滨")) return "西湖东岸的湖滨一带，可以沿岸看湖面、远山和往来的游船。";
  }
  return tags.filter(t => !["待核实", "未核实"].includes(t)).join(" · ");
}

export default async function History() {
  const req = new Request("http://localhost", { headers: await headers() });
  const journeys = Object.values(readAllTrips()).flatMap(trip => {
    if (trip.mode !== "multiplayer" || (!trip.finishedAt && trip.status !== "in_trip")) return [];
    const me = resolveTripActor(req, trip);
    if (!me) return [];
    const plan = trip.plans.find(p => p.id === trip.activePlanId);
    const stops = trip.finishedAt ? plan?.days.flatMap(d => d.stops.flatMap(s => {
      const key = d.day + ":" + s.id;
      if (!me.visitedStopKeys?.includes(key)) return [];
      return [{key, name:s.name, day:d.day, note:placeNote(trip.city, s.name, s.tags),
        photos:listPhotos(albumDir(trip.id, me.id, key))}];
    })) ?? [] : [];
    return [{id:trip.id, city:trip.city, date:trip.startDate, ended:!!trip.finishedAt, stops}];
  }).sort((a,b) => b.date.localeCompare(a.date));
  const ongoing = journeys.filter(j => !j.ended);
  const cities = [...new Set(journeys.filter(j => j.ended).map(j => j.city))];
  const lit = new Set(journeys.filter(j => j.stops.length).map(j=>j.city));
  return <main className="mx-auto max-w-xl space-y-6 px-5 pt-20 pb-14">
    {/* 页头：纯色渐变 + 足迹统计徽章（不放吉祥物） */}
    <header className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#2b5d4f] via-[#244d43] to-[#1d3f37] px-6 py-8 text-white shadow-sm">
      <span className="pointer-events-none absolute -right-2 top-2 text-6xl opacity-15">🗺️</span>
      <span className="pointer-events-none absolute right-16 bottom-3 text-3xl opacity-15">📮</span>
      <div className="relative flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">我的旅行足迹</h1>
          <p className="mt-1 text-sm text-[#f0e7c9]">把走过的路，攒成一本自己的集章册</p>
        </div>
        <div className="flex flex-col items-center rounded-2xl bg-white/15 px-4 py-2 backdrop-blur-sm">
          <span className="text-2xl font-bold">{lit.size}</span>
          <span className="text-[11px] text-[#f0e7c9]">点亮城市</span>
        </div>
      </div>
    </header>

    {/* 进行中的旅行：更醒目的卡片 */}
    {ongoing.map(j => <Link key={j.id} href={"/trip/"+j.id} className="group flex items-center gap-3 rounded-2xl border border-[#9fcdb6] bg-gradient-to-r from-[#eaf6ee] to-[#f4fbf5] p-4 shadow-sm transition hover:shadow-md">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2e7d6f] text-white"><Compass size={22}/></span>
      <span className="flex-1"><strong className="text-[#1f5e50]">{j.city}</strong><small className="block text-[#5c766a]">旅行进行中 · 点进去看到哪一步了</small></span>
      <span className="text-sm font-semibold text-[#2e7d6f] transition group-hover:translate-x-0.5">回到行程 →</span>
    </Link>)}

    {/* 空状态：不放插画，只给一段简洁引导 */}
    {!cities.length && <div className="flex flex-col items-center rounded-3xl border border-dashed border-[#c6d5ca] bg-[#fffdf7] p-7 text-center">
      <p className="flex items-center gap-1.5 font-semibold text-[#2e6a59]"><Stamp size={18} className="text-[#907854]"/>还没有点亮的城市</p>
      <p className="mt-1.5 max-w-xs text-sm text-[#60705f]">旅行结束后，勾选自己去过的地点，就会把这座城市盖上专属邮戳。</p>
    </div>}

    {/* 已点亮城市：集章册式卡片 */}
    {cities.map(city => <details key={city} open className="overflow-hidden rounded-3xl border border-[#d8ddcf] bg-[#fffdf7] shadow-sm">
      <summary className="flex cursor-pointer items-center justify-between gap-2 bg-[#f3efe0] px-5 py-4 text-xl font-semibold text-[#2b4d43]">
        <span className="flex items-center gap-2"><MapPin size={20} className="text-[#b5472e]"/>{city}</span>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${lit.has(city) ? "bg-[#2e7d6f] text-white" : "border border-[#c6a97a] text-[#8a6a3a]"}`}>{lit.has(city) ? "✓ 已点亮" : "待补足迹"}</span>
      </summary>
      <div className="px-5 pb-5">
        {journeys.filter(j => j.ended && j.city === city).map(j => <article key={j.id} className="mt-5 space-y-4 border-t border-[#e8e3d4] pt-4">
          <div className="flex items-center justify-between text-sm"><time className="rounded-lg bg-[#f4f2e9] px-2.5 py-1 font-medium text-[#6b5a3c]">📅 {j.date}</time><Link href={"/trip/"+j.id} className="font-medium text-[#286a59] underline-offset-2 hover:underline">编辑到访地点</Link></div>
          {!j.stops.length && <p className="rounded-xl bg-[#f8f6ee] px-3 py-4 text-center text-sm text-[#7a7363]">这趟还没标记到访地点，去行程里勾选吧。</p>}
          {j.stops.map(s => <section key={s.key} className="rounded-2xl border border-[#ece7d6] bg-gradient-to-b from-[#f7f5ec] to-[#fcfbf4] p-4 shadow-[0_1px_0_#fff_inset]">
            <p className="flex items-center gap-1 text-xs font-medium text-[#8a7a52]"><span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#e7ddc0] text-[10px] text-[#6b5a3c]">{s.day}</span>第 {s.day} 天 · 已盖章</p>
            <h3 className="mt-1.5 text-base font-bold text-[#2b4d43]">{s.name}</h3>
            {s.note && <p className="mt-1 text-sm leading-relaxed text-[#536156]">{s.note}</p>}
            <StopAlbum trip={j.id} stop={s.key} initial={s.photos}/>
          </section>)}
        </article>)}
      </div>
    </details>)}
    <p className="text-center text-xs text-[#606d64]">使用加入小队时的浏览器，才能查看个人足迹和照片。</p>
  </main>;
}
