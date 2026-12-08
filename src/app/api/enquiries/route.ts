import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const landlordId = searchParams.get("landlordId") || undefined;
    const senderId = searchParams.get("senderId") || undefined;

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    // Guard: Global inquiry dump requires Admin Token
    if (!landlordId && !senderId) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: "Access Denied: Admin authorization required to view global inquiries." },
          { status: 401 }
        );
      }
    } else {
      // If querying by landlordId or senderId, ensure requester matches or is admin
      if (!isAdmin) {
        if (landlordId && activeUserId !== landlordId) {
          return NextResponse.json(
            { error: "Access Denied: You can only view inquiries sent to your listings." },
            { status: 403 }
          );
        }
        if (senderId && activeUserId !== senderId) {
          return NextResponse.json(
            { error: "Access Denied: You can only view your own sent inquiries." },
            { status: 403 }
          );
        }
      }
    }

    await db.ensureLoaded(true);
    let enquiries = [];
    if (senderId) {
      enquiries = await db.getEnquiriesBySender(senderId);
    } else {
      enquiries = await db.getEnquiries(landlordId);
    }

    return NextResponse.json({ success: true, count: enquiries.length, enquiries });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch enquiries";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { propertyId, senderName, senderPhone, message } = body;

    if (!propertyId || !senderName || !senderPhone || !message) {
      return NextResponse.json(
        { error: "Property ID, Sender Name, Phone, and Message are required" },
        { status: 400 }
      );
    }

    const property = await db.getPropertyById(propertyId);
    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    if (property.inquiriesPaused) {
      return NextResponse.json(
        {
          error: `The landlord has temporarily paused new inquiries for this property (${property.inquiriesPausedReason || "On Hold"}).`,
        },
        { status: 400 }
      );
    }

    const enquiry = await db.createEnquiry({
      propertyId: property.id,
      propertyTitle: property.title,
      propertyCity: property.city,
      propertyPrice: property.rent,
      propertyImage: property.images[0] || "",
      landlordId: property.landlordId,
      landlordName: property.landlordName,
      landlordPhone: property.landlordPhone,
      senderId: body.senderId || "",
      senderName,
      senderPhone,
      senderEmail: body.senderEmail && body.senderEmail.trim() ? body.senderEmail.trim().toLowerCase() : "",
      message,
      preferredMoveInDate: body.preferredMoveInDate,
      tenantsCount: Number(body.tenantsCount) || 1,
    });

    return NextResponse.json({
      success: true,
      message: "Enquiry sent directly to landlord",
      enquiry,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create enquiry";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, status } = body;

    if (!id || !status) {
      return NextResponse.json({ error: "ID and status are required" }, { status: 400 });
    }

    const updated = await db.updateEnquiryStatus(id, status);
    if (!updated) {
      return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, enquiry: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update enquiry";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
