import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const landlordId = searchParams.get("landlordId") || undefined;
    const tenantId = searchParams.get("tenantId") || undefined;
    const propertyId = searchParams.get("propertyId") || undefined;

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    // Require authentication
    if (!isAdmin && !activeUserId) {
      return NextResponse.json(
        { error: "Access Denied: Authentication required to view appointments." },
        { status: 401 }
      );
    }

    // Guard: Global viewings dump requires Admin Token
    if (!landlordId && !tenantId && !propertyId) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: "Access Denied: Admin authorization required to view global viewings." },
          { status: 403 }
        );
      }
    } else if (!isAdmin) {
      if (landlordId && activeUserId !== landlordId) {
        return NextResponse.json(
          { error: "Access Denied: You can only view viewing visits for your properties." },
          { status: 403 }
        );
      }
      if (tenantId && activeUserId !== tenantId) {
        return NextResponse.json(
          { error: "Access Denied: You can only view your own scheduled visits." },
          { status: 403 }
        );
      }
      if (propertyId && !landlordId && !tenantId) {
        const prop = await db.getPropertyById(propertyId);
        if (!prop || prop.landlordId !== activeUserId) {
          return NextResponse.json(
            { error: "Access Denied: You are not authorized to view visits for this property." },
            { status: 403 }
          );
        }
      }
    }

    const viewings = await db.getViewings({ landlordId, tenantId, propertyId });
    return NextResponse.json({ success: true, viewings });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      propertyId,
      landlordId,
      tenantId,
      tenantName,
      tenantPhone,
      tenantEmail,
      preferredDate,
      preferredTimeSlot,
      numberOfVisitors,
      message,
    } = body;

    if (!propertyId || !landlordId || !tenantName || !tenantPhone || !preferredDate || !preferredTimeSlot) {
      return NextResponse.json(
        { success: false, error: "Missing required viewing fields (Property, Date, Time slot, Name, Phone)" },
        { status: 400 }
      );
    }

    const prop = await db.getPropertyById(propertyId);
    if (!prop) {
      return NextResponse.json({ success: false, error: "Property not found in Jaipur" }, { status: 404 });
    }

    if (prop.inquiriesPaused) {
      return NextResponse.json(
        {
          success: false,
          error: `The landlord has temporarily paused new inquiries and visits for this property (${prop.inquiriesPausedReason || "On Hold"}).`,
        },
        { status: 400 }
      );
    }

    const timeSlotLabel =
      preferredTimeSlot === "morning"
        ? "Morning (10:00 AM - 01:00 PM)"
        : preferredTimeSlot === "afternoon"
        ? "Afternoon (01:00 PM - 04:00 PM)"
        : "Evening (04:00 PM - 07:00 PM)";

    const viewing = await db.createViewing({
      propertyId,
      propertyTitle: prop.title,
      propertyLocality: prop.locality,
      propertyCity: "Jaipur",
      propertyRent: prop.rent,
      propertyImage: prop.images && prop.images[0] ? prop.images[0] : undefined,
      landlordId: prop.landlordId,
      landlordName: prop.landlordName,
      landlordPhone: prop.landlordPhone,
      tenantId: tenantId || undefined,
      tenantName: tenantName.trim(),
      tenantPhone: tenantPhone.replace(/\D/g, "").slice(-10),
      tenantEmail: tenantEmail && tenantEmail.trim() ? tenantEmail.trim() : undefined,
      preferredDate,
      preferredTimeSlot,
      timeSlotLabel,
      numberOfVisitors: parseInt(String(numberOfVisitors)) || 1,
      message: message ? message.trim() : undefined,
    });

    return NextResponse.json({ success: true, viewing }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
