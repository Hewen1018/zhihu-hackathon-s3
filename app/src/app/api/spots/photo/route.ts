import { NextResponse } from "next/server";
import { resolveLiveSpotPhoto } from "@/lib/flyaiSpots";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const city = (searchParams.get("city") || "").trim().slice(0, 24);
  const name = (searchParams.get("name") || "").trim().slice(0, 64);
  const category = (searchParams.get("category") || "sight").trim().slice(0, 20);

  if (!city || !name) {
    return NextResponse.json({
      photoUrl: null,
      source: "fallback",
      rankBadge: null,
      matchedName: null,
    });
  }

  const data = await resolveLiveSpotPhoto({ city, name, category });
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "public, max-age=1800",
    },
  });
}
