import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function GET(req: NextRequest) {
  try {
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Admin privileges required to view user reports." },
        { status: 401 }
      );
    }

    await db.ensureLoaded(true);
    const reports = await db.getReports();
    return NextResponse.json({ success: true, count: reports.length, reports });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch reports";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { propertyId, reporterName, reporterPhone, reasonCategory, details } = body;

    if (!propertyId || !reporterName || !reporterPhone || !reasonCategory || !details) {
      return NextResponse.json(
        { error: "Property ID, Reporter Name, Phone, Category, and Details are required" },
        { status: 400 }
      );
    }

    const property = await db.getPropertyById(propertyId);
    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    const report = await db.createReport({
      propertyId: property.id,
      propertyTitle: property.title,
      propertyCity: property.city,
      landlordId: property.landlordId,
      landlordName: property.landlordName,
      reporterName,
      reporterPhone,
      reporterEmail: body.reporterEmail,
      reasonCategory,
      details,
    });

    return NextResponse.json({
      success: true,
      message: "Report submitted to Property Clinic trust & safety moderation team.",
      report,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to submit report";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Admin privileges required to resolve reports." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { id, status, adminNotes, actionTaken, removeListing, suspendLandlord } = body;

    if (!id) {
      return NextResponse.json({ error: "Report ID is required" }, { status: 400 });
    }

    const reports = await db.getReports();
    const report = reports.find((r) => r.id === id);
    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    // Action execution
    if (removeListing && report.propertyId) {
      await db.updateProperty(report.propertyId, {
        status: "rejected",
        rejectionReason: "Removed due to verified user report.",
      });
    }

    if (suspendLandlord && report.landlordId) {
      await db.updateUser(report.landlordId, { accountStatus: "suspended" });
    }

    const updated = await db.updateReport(id, {
      status: status || "resolved",
      adminNotes,
      actionTaken:
        actionTaken ||
        (removeListing
          ? "listing_removed"
          : suspendLandlord
          ? "landlord_suspended"
          : "none"),
      resolvedAt: new Date().toISOString(),
    });

    return NextResponse.json({ success: true, message: "Report updated", report: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update report";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
