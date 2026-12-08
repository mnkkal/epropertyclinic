import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function GET(req: NextRequest) {
  try {
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Admin authorization required to view platform stats." },
        { status: 401 }
      );
    }

    await db.ensureLoaded(true);
    const stats = await db.getAdminStats();
    return NextResponse.json({ success: true, stats });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch admin stats";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Master Admin authorization required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    if (body.action === "reset_seed") {
      await db.resetToSeed();
      return NextResponse.json({
        success: true,
        message: "Database reset to clean production state successfully",
        stats: await db.getAdminStats(),
      });
    }
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to execute admin action";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
