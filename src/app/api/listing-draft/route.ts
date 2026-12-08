import { NextRequest, NextResponse } from "next/server";
import { requestAudience } from "@/lib/request-identity";
import { db } from "@/lib/server-db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  let { userId } = requestAudience(req);
  if (!userId) {
    const phone = req.nextUrl.searchParams.get("phone");
    if (phone) {
      const cleanPhone = phone.replace(/\D/g, "").slice(-10);
      const u = await db.getUserByPhone(cleanPhone);
      if (u) userId = u.id;
    }
  }
  if (!userId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const draft = await db.getListingDraft(userId);
  return NextResponse.json({
    success: true,
    draft: draft?.data || null,
    updatedAt: draft?.updatedAt || null,
  });
}

export async function PUT(req: NextRequest) {
  let { userId } = requestAudience(req);
  try {
    const body = await req.json();
    const draftData = body && typeof body.data === "object" && body.data !== null ? body.data : body;
    if (!userId && (draftData?.form?.landlordPhone || body?.phone)) {
      const cleanPhone = String(draftData?.form?.landlordPhone || body?.phone).replace(/\D/g, "").slice(-10);
      const userByPhone = await db.getUserByPhone(cleanPhone);
      if (userByPhone) userId = userByPhone.id;
    }
    if (!userId) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    const updatedAt = await db.saveListingDraft(userId, draftData as Record<string, unknown>);
    return NextResponse.json({ success: true, updatedAt });
  } catch {
    return NextResponse.json({ error: "Could not save draft" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  let { userId } = requestAudience(req);
  if (!userId) {
    const phone = req.nextUrl.searchParams.get("phone");
    if (phone) {
      const cleanPhone = phone.replace(/\D/g, "").slice(-10);
      const u = await db.getUserByPhone(cleanPhone);
      if (u) userId = u.id;
    }
  }
  if (!userId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  await db.clearListingDraft(userId);
  return NextResponse.json({ success: true });
}
