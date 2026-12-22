import { isValidSaleCategory, validatePropertyImages } from "@/lib/property-validation";
import { NextRequest, NextResponse } from "next/server";
import { db as serverDb } from "@/lib/server-db";
import {
  createSaleScheme,
  deleteSaleScheme,
  listSaleSchemes,
  updateSaleScheme,
} from "@/lib/sale-schemes-store";

export const dynamic = "force-dynamic";

function validateSaleInput(body: unknown, creating: boolean) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "Invalid property details.";
  const input = body as Record<string, unknown>;
  for (const field of ["title", "locality", "config", "priceLabel"]) {
    if ((creating || field in input) && (typeof input[field] !== "string" || !input[field].trim())) {
      return "Title, Nagpur Locality, Configuration/Size, and Price are required.";
    }
  }
  if ("category" in input && !isValidSaleCategory(input.category)) return "Select a valid property category.";
  if ("images" in input) {
    const result = validatePropertyImages(input.images);
    if (!result.ok) return result.error;
    input.images = result.images;
  }
  if ("image" in input && typeof input.image !== "string") return "Enter a valid cover image.";
  if (typeof input.image === "string" && /^data:/i.test(input.image.trim())) return "Upload the cover image before submitting.";
  return null;
}

export async function GET() {
  try {
    const schemes = await listSaleSchemes();
    return NextResponse.json({ success: true, schemes });
  } catch (err: unknown) {
    console.error("Failed to load sale schemes", err);
    return NextResponse.json({ success: false, error: "Failed to load sale schemes", schemes: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    if (!serverDb.verifyAdminToken(token)) {
      return NextResponse.json({ error: "Access Denied: Admin authorization required." }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const error = validateSaleInput(body, true);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const scheme = await createSaleScheme(body);
    return NextResponse.json({ success: true, scheme }, { status: 201 });
  } catch (err: unknown) {
    console.error("Failed to create sale property", err);
    return NextResponse.json({ error: "Failed to create sale property" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const token = req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    if (!serverDb.verifyAdminToken(token)) {
      return NextResponse.json({ error: "Access Denied: Admin authorization required." }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const error = validateSaleInput(body, false);
    if (error) return NextResponse.json({ error }, { status: 400 });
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
    console.error("Failed to update sale property", err);
    return NextResponse.json({ error: "Failed to update sale property" }, { status: 500 });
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
    console.error("Failed to delete sale scheme", err);
    return NextResponse.json({ error: "Failed to delete sale scheme" }, { status: 500 });
  }
}
