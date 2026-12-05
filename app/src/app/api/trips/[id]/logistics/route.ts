import { getTripById } from "@/lib/store";
import { resolveTripActor } from "@/lib/session";
import { amap, anchor, km, locate } from "@/lib/travelLookup";
import { z } from "zod";

const query=z.object({plan:z.string(),day:z.number().int(),index:z.number().int().nonnegative(),kind:z.enum(["hotel","transit"]),cap:z.number().positive().max(1000000)});
const reply=(note:string,source?:string)=>Response.json({note,source,checkedAt:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});

/**
 * 住宿片区推荐：只告诉用户"住哪一带方便"，不声称房价与余房。
 * 高德没有酒店库存/报价能力，这里刻意不做价格承诺，避免给用户假信息。
 */
async function lodgingArea(city:string, center:string, anchors:{location:string}[]) {
  // 以景点重心的 8 公里半径内找住宿 POI，用它们的聚集程度判断"这一带好不好订"
  const raw = await amap("place/around", {
    location: center,
    types: "100000",
    radius: "8000",
    offset: "25",
    sortrule: "distance",
  }).catch(() => null);
  const hotels = (raw?.pois ?? []).filter(
    (p: { name?: string; location?: string; type?: string }) =>
      typeof p.location === "string" &&
      /^[\d.]+,[\d.]+$/.test(p.location) &&
      !/(停车场|前台|\d+号楼|[东西南北]楼)$/.test(p.name ?? ""),
  );
  if (!hotels.length)
    return reply("这一带暂时没查到住宿点，建议按行程首日景点的就近商圈自行挑选。", "高德 POI");
  // 用最近的商圈/步行街给这片区域起名，比住宅小区名更有参考价值
  const landmarkRaw = await amap("place/around", {
    location: center,
    types: "061000",
    radius: "3000",
    offset: "8",
    sortrule: "distance",
  }).catch(() => null);
  // 商圈名里常混入门店后缀，剥掉"（xx店）"再说起来更自然
  // 逛街购物类 POI 里取最短又有辨识度的那个，太长（如"XX美食时尚休闲广场"）念着别扭
  const stripped = ((landmarkRaw?.pois ?? []) as { name?: string; distance?: string }[])
    .map((p) => ({
      name: (p.name ?? "").replace(/[（(][^（()）]*[)）]/g, "").trim(),
      distance: Number(p.distance ?? "999999"),
    }))
    .filter((p) => p.name.length >= 2 && p.name.length <= 10);
  const landmark = stripped.sort((a, b) => a.distance - b.distance)[0]?.name;
  // 兜底文案本身已含"附近"，拼接时不要再加"一带"，否则会念成"行程重心附近一带"
  const areaName = landmark ? `${landmark}一带` : "行程重心附近";
  const meanKm =
    anchors.length
      ? anchors.reduce((d, a) => d + km(center, a.location), 0) / anchors.length
      : 0;
  const count = hotels.length;
  const density =
    count >= 18 ? "住宿很密，选择多" : count >= 8 ? "住宿比较多" : "住宿点不算多，建议早点订";
  return reply(
    `建议住在「${areaName}」。这里到你们想去的几处平均直线约 ${meanKm.toFixed(1)} 公里，${density}。` +
      `这一带离景点分布的中心最近，通勤最省时间；具体房价与空房请到时在订房平台确认。`,
    "高德 POI · 片区建议",
  );
}
export async function POST(req:Request,ctx:{params:Promise<{id:string}>}) {
  const {id}=await ctx.params, trip=getTripById(id);
  if(!trip || !resolveTripActor(req,trip)) return new Response(null,{status:403});
  const parsed=query.safeParse(await req.json().catch(()=>null));
  if(!parsed.success) return new Response(null,{status:400});
  const q=parsed.data,plan=trip.plans.find(p=>p.id===q.plan),day=plan?.days.find(d=>d.day===q.day);
  if(!plan||!day) return new Response(null,{status:404});
  if(!process.env.AMAP_WEB_KEY) return reply("尚无可核实的地点坐标与当日路线，暂不推荐。");
  const ceilings=trip.members.flatMap(m => m.privateInput?.budgetMax && (q.kind==="transit" || m.privateInput.budgetIncludesLodging === true) ? [m.privateInput.budgetMax * trip.expectedCount] : []);
  q.cap=Math.min(q.cap,...ceilings);
  try {
    if(q.kind==="hotel"){
      if(trip.days<2) return reply("单日行程未安排过夜。");
      const names=[...new Set(plan.days.flatMap(d=>d.stops.filter(s=>s.category!=="rest").map(anchor)))];
      const coords=await Promise.all(names.map(n=>locate(trip.city,n)));
      if(!coords.length||coords.some(p=>!p)) return reply("还有站点未能唯一定位，暂不能判断住哪里方便。");
      const xy=coords.map(p=>p!.location.split(",").map(Number));
      const center=[0,1].map(i=>(xy.reduce((a,p)=>a+p[i],0)/xy.length).toFixed(6)).join(",");
      return await lodgingArea(trip.city,center,coords.filter(Boolean) as {location:string}[]);
    }
    const [a,b]=day.stops.slice(q.index,q.index+2);
    if(!a||!b) return reply("这段路线缺少起点或终点。");
    const [from,to]=await Promise.all([locate(trip.city,anchor(a)),locate(trip.city,anchor(b))]);
    if(!from||!to) return reply("起终点尚未唯一定位，无法核实接驳方式。");
    const time=a.time.match(/\d{2}:\d{2}/g)?.at(-1),arrive=b.time.match(/\d{2}:\d{2}/)?.[0];
    if(!time||!arrive) return reply("先确认这一段的出发与到达时间。");
    const date=new Date(trip.startDate+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+day.day-1);
    const data=await amap("direction/transit/integrated",{origin:from.location,destination:to.location,city:trip.city,strategy:"1",date:date.toISOString().slice(0,10),time});
    const minutes=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));
    const limit=Math.min(Infinity,...trip.members.flatMap(m=>m.privateInput?.maxContinuousWalkMinutes?[m.privateInput.maxContinuousWalkMinutes]:[]));
    for(const r of data?.route?.transits??[]){
      if(typeof r.cost!=="string"||!r.cost.trim()||!Number.isFinite(+r.cost)||+r.cost<0||+r.cost*trip.expectedCount>q.cap||!(+r.duration>0)||Math.ceil(r.duration/60)>minutes(arrive)-minutes(time)) continue;
      if(Number.isFinite(limit) && (!r.segments?.length || r.segments.some((s:{walking?:{duration?:string}})=>!s.walking?.duration || Number(s.walking.duration)>limit*60))) continue;
      const lines=r.segments.flatMap((s:{bus?:{buslines?:{name:string}[]}})=>s.bus?.buslines?.[0]?.name??[]);
      if(lines.length) return reply(`${from.name} → ${to.name}：${lines.join(" → ")}，约 ${Math.ceil(r.duration/60)} 分钟，全队估算 ¥${(+r.cost*trip.expectedCount).toFixed(2)}。`,"高德公交路径规划");
    }
    return reply("未查到符合该时段、预算和步行要求的公交或地铁路线。");
  }catch{return reply("本次查询未获得可核实的结果，请稍后重查。");}
}
