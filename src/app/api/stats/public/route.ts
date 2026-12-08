import { NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const approvedLandlords = await db.getApprovedLandlordsCount();
    return NextResponse.json(
      {
        approvedLandlords,
        totalSpots: 200,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { approvedLandlords: 0, totalSpots: 200 },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
