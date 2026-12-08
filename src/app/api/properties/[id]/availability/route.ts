import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const property = await db.getPropertyById(id);
    if (!property) {
      return NextResponse.json({ success: false, error: "Property not found" }, { status: 404 });
    }

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    if (!isAdmin && (!activeUserId || activeUserId !== property.landlordId)) {
      return NextResponse.json(
        { success: false, error: "Access Denied: You can only update availability for your own listings." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { isAvailable } = body;

    const updated = await db.confirmPropertyAvailability(id, isAvailable !== false);
    if (!updated) {
      return NextResponse.json({ success: false, error: "Property not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, property: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
