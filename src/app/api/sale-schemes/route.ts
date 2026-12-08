import { NextRequest, NextResponse } from "next/server";
import { db as serverDb } from "@/lib/server-db";
import {
  createSaleScheme,
  deleteSaleScheme,
  listSaleSchemes,
  updateSaleScheme,
} from "@/lib/sale-schemes-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const schemes = await listSaleSchemes();
    return NextResponse.json({ success: true, schemes });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load sale schemes";
    return NextResponse.json({ success: false, error: message, schemes: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    if (!serverDb.verifyAdminToken(token)) {
      return NextResponse.json({ error: "Access Denied: Admin authorization required." }, { status: 401 });
    }

    const body = await req.json();
    if (!String(body.title || "").trim() || !String(body.locality || "").trim() || !String(body.config || "").trim() || !String(body.priceLabel || "").trim()) {
      return NextResponse.json(
        { error: "Title, Nagpur Locality, Configuration/Size, and Price are required." },
        { status: 400 }
      );
    }

    const scheme = await createSaleScheme(body);
    return NextResponse.json({ success: true, scheme }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create sale property";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const token = req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    if (!serverDb.verifyAdminToken(token)) {
      return NextResponse.json({ error: "Access Denied: Admin authorization required." }, { status: 401 });
    }

    const body = await req.json();
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Property ID is required." }, { status: 400 });
    }

    const updated = await updateSaleScheme(id, body);
    if (!updated) {
      return NextResponse.json({ error: "Property not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true, scheme: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update sale property";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const token = req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    if (!serverDb.verifyAdminToken(token)) {
      return NextResponse.json({ error: "Access Denied: Admin authorization required." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Scheme ID is required." }, { status: 400 });
    }

    await deleteSaleScheme(id);
    return NextResponse.json({ success: true, message: "Property / scheme removed." });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete sale scheme";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
