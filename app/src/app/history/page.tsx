import { headers } from "next/headers";
import { readAllTrips } from "@/lib/store";
import { resolveTripActor } from "@/lib/session";
import { listPhotos, albumDir } from "@/lib/travelPhotos";
import {
  getDemoLitSpotIds,
  getDemoSessionId,
  listDemoPhotosBySpot,
} from "@/lib/historyDemoStore";
import {
  FootprintAtlas,
  type RealJourneySummary,
} from "@/components/FootprintAtlas";

export const dynamic = "force-dynamic";

function placeNote(city: string, place: string, tags: string[]) {
  if (city.includes("杭州")) {
    if (place.includes("柳浪闻莺"))
      return "南山路旁的西湖公园，沿湖的柳树和水岸步道是这里的特色。";
    if (place.includes("西溪"))
      return "溪流、池塘与水乡村落构成了西溪的湿地景观。";
    if (place.includes("小河直街"))
      return "沿运河支流展开的老街，街边保留着水乡民居。";
    if (place.includes("西湖") || place.includes("湖滨"))
      return "西湖东岸的湖滨一带，可以沿岸看湖面、远山和往来的游船。";
  }
  return tags.filter((t) => !["待核实", "未核实"].includes(t)).join(" · ");
}

export default async function History() {
  const req = new Request("http://localhost", { headers: await headers() });
  const journeys: RealJourneySummary[] = Object.values(readAllTrips())
    .flatMap((trip) => {
      if (
        trip.mode !== "multiplayer" ||
        (!trip.finishedAt && trip.status !== "in_trip")
      ) {
        return [];
      }
      const me = resolveTripActor(req, trip);
      if (!me) return [];
      const plan = trip.plans.find((p) => p.id === trip.activePlanId);
      const stops = trip.finishedAt
        ? (plan?.days.flatMap((d) =>
            d.stops.flatMap((s) => {
              const key = d.day + ":" + s.id;
              if (!me.visitedStopKeys?.includes(key)) return [];
              return [
                {
                  key,
                  name: s.name,
                  day: d.day,
                  note: placeNote(trip.city, s.name, s.tags),
                  photos: listPhotos(albumDir(trip.id, me.id, key)),
                },
              ];
            })
          ) ?? [])
        : [];
      const revAt =
        trip.revisionHistory[trip.revisionHistory.length - 1]?.createdAt;
      const sortKey =
        revAt || trip.members[0]?.joinedAt || trip.startDate || "";
      return [
        {
          id: trip.id,
          city: trip.city,
          date: trip.startDate,
          ended: !!trip.finishedAt,
          stops,
          sortKey,
        },
      ];
    })
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .map((item) => ({
      id: item.id,
      city: item.city,
      date: item.date,
      ended: item.ended,
      stops: item.stops,
    }));

  const demoSessionId = getDemoSessionId(req);
  const initialDemoLitIds = getDemoLitSpotIds(demoSessionId);
  const initialDemoPhotos = listDemoPhotosBySpot(demoSessionId);

  return (
    <FootprintAtlas
      journeys={journeys}
      initialDemoLitIds={initialDemoLitIds}
      initialDemoPhotos={initialDemoPhotos}
    />
  );
}
