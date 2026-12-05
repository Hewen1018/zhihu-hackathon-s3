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
  return <main className="mx-auto max-w-xl space-y-6 px-5 pt-20 pb-10">
    <header className="relative overflow-hidden rounded-[2rem] bg-[#244d43] px-6 py-8 text-white">
      <img src="/mascot/v7-travel/boat_full.png" alt="" className="absolute bottom-1 right-2 h-24 w-28 object-contain"/>
      <p className="mb-2 text-sm text-[#e1d6ae]">已点亮 {lit.size} 座城市</p>
      <h1 className="text-3xl font-semibold">我的旅行足迹</h1>
    </header>
    {ongoing.map(j => <Link key={j.id} href={"/trip/"+j.id} className="flex items-center gap-3 rounded-2xl border border-[#bbd6c7] bg-[#ecf5ed] p-4">
      <Compass size={24}/><span className="flex-1"><strong>{j.city}</strong><small className="block">正在游玩</small></span>回到行程 →</Link>)}
    {!cities.length && <div className="rounded-2xl border border-dashed border-[#c6d5ca] p-5"><Stamp className="mb-3 text-[#907854]"/>旅行结束后，勾选自己去过的地点，城市就会在这里点亮。</div>}
    {cities.map(city => <details key={city} className="rounded-3xl border border-[#d8ddcf] bg-[#fffdf7] p-5">
      <summary className="cursor-pointer text-xl font-semibold">{city} <span className="ml-2 text-sm font-normal text-[#376952]">{lit.has(city) ? "已点亮" : "待补足迹"}</span></summary>
      {journeys.filter(j => j.ended && j.city === city).map(j => <article key={j.id} className="mt-5 space-y-4 border-t pt-4">
        <div className="flex justify-between text-sm"><time>{j.date}</time><Link href={"/trip/"+j.id} className="text-[#286a59] underline">编辑到访地点</Link></div>
        {!j.stops.length && <p>还没有标记到访地点。</p>}
        {j.stops.map(s => <section key={s.key} className="rounded-2xl bg-[#f4f2e9] p-4">
          <p className="flex items-center gap-1 text-xs text-[#586955]"><MapPin size={14}/>第 {s.day} 天</p>
          <h3 className="mt-1 font-semibold">{s.name}</h3>
          {s.note && <p className="mt-1 text-sm text-[#536156]">{s.note}</p>}
          <StopAlbum trip={j.id} stop={s.key} initial={s.photos}/>
        </section>)}
      </article>)}
    </details>)}
    <p className="text-xs text-[#606d64]">使用加入小队时的浏览器查看个人足迹和照片。</p>
  </main>;
}
