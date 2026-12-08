import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

/**
 * Possible duplicates of one listing.
 *
 * The comparison runs on the server against the listings already in the store,
 * so the browser never has to hold the catalogue to do it, and the response
 * carries only what a moderator needs to follow the lead — listing id, title,
 * locality, status and why it matched. No owner phone number, email or
 * document URL crosses this boundary.
 *
 * The result is advisory. Nothing downstream rejects, suspends, merges or
 * deletes on the strength of a match; a human reads the warning and decides.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Admin authorization required." },
        { status: 401 }
      );
    }

    const { id } = await params;
    if (!id || typeof id !== "string" || id.length > 120) {
      return NextResponse.json({ error: "Invalid listing reference." }, { status: 400 });
    }

    const matches = await db.findPropertyDuplicates(id);
    if (matches === null) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, matches });
  } catch (err: unknown) {
    console.error(
      "Duplicate check error:",
      err instanceof Error ? err.message : "unknown error"
    );
    return NextResponse.json(
      { error: "We couldn't run the duplicate check. Please try again." },
      { status: 500 }
    );
  }
}
