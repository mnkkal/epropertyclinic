import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function GET(req: NextRequest) {
  try {
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Admin authorization required." },
        { status: 401 }
      );
    }

    const identity = db.getAdminIdentity(token);
    // Handover §18: Super admin has access to view all document audit logs
    if (!identity || identity.adminStaffRole !== "super_admin") {
      return NextResponse.json(
        { error: "Access Denied: Super Admin clearance required to view document access logs." },
        { status: 403 }
      );
    }

    const logs = await db.getDocumentAccessLogs(200);
    return NextResponse.json({ success: true, logs });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch document access logs";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
