import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import crypto from "crypto";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, phone, email, category, subject, description } = body;

    if (!name || !phone || !subject || !description) {
      return NextResponse.json(
        { error: "Name, phone, subject, and description are required." },
        { status: 400 }
      );
    }

    const cleanPhone = String(phone).replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit Indian mobile number." },
        { status: 400 }
      );
    }

    const ticketNumber = `GRV-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999)}`;
    const now = new Date();
    const ackDeadline = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours (IT Rules 2021)
    const resolutionDeadline = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000); // 15 days (IT Rules 2021)

    const db = await getDb();
    await db.insert(schema.grievances).values({
      ticketNumber,
      complainantName: String(name).trim(),
      complainantPhone: cleanPhone,
      complainantEmail: email ? String(email).trim().toLowerCase() : null,
      category: String(category || "general").trim(),
      subject: String(subject).trim(),
      description: String(description).trim(),
      status: "open",
      ackDeadline,
      resolutionDeadline,
    });

    return NextResponse.json({
      success: true,
      ticketNumber,
      ackDeadline: ackDeadline.toISOString(),
      resolutionDeadline: resolutionDeadline.toISOString(),
      message: "Grievance recorded successfully. An acknowledgment will be sent within 24 hours.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to record grievance";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
