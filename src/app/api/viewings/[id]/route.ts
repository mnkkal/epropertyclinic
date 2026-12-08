import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { status, landlordNotes } = body;

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    if (!isAdmin && !activeUserId) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    if (!status) {
      return NextResponse.json({ success: false, error: "Status is required" }, { status: 400 });
    }

    const allViewings = await db.getViewings();
    const viewing = allViewings.find((v) => v.id === id);
    if (!viewing) {
      return NextResponse.json({ success: false, error: "Viewing request not found" }, { status: 404 });
    }

    if (!isAdmin) {
      const isLandlord = viewing.landlordId === activeUserId;
      const isTenant = viewing.tenantId === activeUserId;

      if (!isLandlord && !isTenant) {
        return NextResponse.json(
          { success: false, error: "Access Denied: You do not have permission to modify this viewing visit." },
          { status: 403 }
        );
      }

      if (isTenant && !isLandlord && status !== "cancelled") {
        return NextResponse.json(
          { success: false, error: "Access Denied: Tenants can only cancel their visits." },
          { status: 403 }
        );
      }
    }

    const updated = await db.updateViewingStatus(id, status, landlordNotes);
    return NextResponse.json({ success: true, viewing: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
