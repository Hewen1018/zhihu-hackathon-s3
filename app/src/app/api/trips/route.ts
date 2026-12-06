import { NextResponse } from "next/server";
import { z } from "zod";
import { generatePlansForTrip } from "@/lib/planner";
import { toPublicTripView } from "@/lib/privacy";
import { attachMemberSessionCookie } from "@/lib/session";
import {
  createCustomTrip,
  saveTrip,
  seedHangzhouDemoTrip,
} from "@/lib/store";

const LodgingInputSchema = z
  .object({
    status: z.enum(["unset", "booked", "unbooked"]).optional(),
    hotelId: z.string().nullable().optional(),
    hotelName: z.string().max(48).optional(),
    hotelLon: z.number().nullable().optional(),
    hotelLat: z.number().nullable().optional(),
    hotelAddress: z.string().max(120).optional(),
    zoneId: z.string().nullable().optional(),
    nights: z.number().int().min(1).max(7).optional(),
    roomSharing: z
      .enum(["same_gender_share", "mixed_split", "single_rooms"])
      .optional(),
    maleCount: z.number().int().min(0).max(5).optional(),
    femaleCount: z.number().int().min(0).max(5).optional(),
  })
  .optional()
  .nullable();

const CreateTripSchema = z.discriminatedUnion("preset", [
  z.object({
    preset: z.literal("hz-demo"),
    prefillAll: z.boolean().optional().default(true),
    isolated: z.boolean().optional().default(true),
    autoGenerate: z.boolean().optional().default(true),
  }),
  z.object({
    preset: z.literal("custom").optional().default("custom"),
    city: z.string().min(1, "请填写目的地城市").max(30),
    days: z.number().int().min(1).max(3),
    expectedCount: z.number().int().min(2).max(5),
    startDate: z.string().min(8),
    organizerName: z.string().trim().min(1, "请填写你的称呼").max(20).optional().default("小A"),
    passcode: z.string().trim().max(24).optional().nullable().default(null),
    lodging: LodgingInputSchema,
  }),
]);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateTripSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "请求参数不合法" },
        { status: 400 }
      );
    }

    if (parsed.data.preset === "hz-demo") {
      let trip = seedHangzhouDemoTrip(
        parsed.data.prefillAll,
        parsed.data.isolated
      );
      if (parsed.data.prefillAll && parsed.data.autoGenerate && trip.plans.length === 0) {
        trip = await generatePlansForTrip(trip);
        saveTrip(trip);
      }
      return NextResponse.json({
        trip: toPublicTripView(trip, "A"),
      });
    }

    const { trip, organizer } = createCustomTrip({
      city: parsed.data.city,
      days: parsed.data.days,
      expectedCount: parsed.data.expectedCount,
      startDate: parsed.data.startDate,
      organizerName: parsed.data.organizerName,
      passcode: parsed.data.passcode,
      lodging: parsed.data.lodging ?? undefined,
    });

    const res = NextResponse.json({
      trip: toPublicTripView(trip, organizer.id),
      memberToken: `${organizer.id}.${organizer.sessionToken}`,
    });
    attachMemberSessionCookie(res, trip.id, organizer, req);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "创建行程失败" },
      { status: 500 }
    );
  }
}
