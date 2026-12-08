import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";
import type { ModerationAction } from "@/lib/listing-moderation";

const MODERATION_ACTIONS: ReadonlyArray<ModerationAction> = [
  "approve",
  "reject",
  "suspend",
  "revoke_suspension",
  "set_pending",
];

function isModerationAction(value: unknown): value is ModerationAction {
  return typeof value === "string" && MODERATION_ACTIONS.includes(value as ModerationAction);
}

/**
 * Admin moderation endpoint for one listing.
 *
 * Everything that decides the outcome — the listing's current status, the
 * allowed transition, the timestamps and the moderator named in the audit
 * trail — is resolved server-side from the stored record, the signed admin
 * token and the server clock. The request body only carries the moderator's
 * intent (which action) and their typed inputs (reason, feedback, dates),
 * every one of which is validated in `db.moderateProperty` before anything is
 * written.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // ── AUTHORIZATION: a valid, unexpired, signed admin token, checked here on
    // the server. Hiding a button in the browser is not authorization. ──
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Valid Property Clinic Admin credentials required for moderation." },
        { status: 401 }
      );
    }

    const { id } = await params;
    if (!id || typeof id !== "string" || id.length > 120) {
      return NextResponse.json({ error: "Invalid listing reference." }, { status: 400 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
    }

    const actor = db.getAdminIdentity(token)?.name || "Administrator";
    const { action, featured, verifiedProperty } = body;

    // ── FLAGS ──
    // `featured` and `verifiedProperty` are presentation flags, not status
    // transitions, and are handled separately so they never smuggle a status
    // change in alongside themselves.
    if (action === undefined && (featured !== undefined || verifiedProperty !== undefined)) {
      const property = await db.getPropertyById(id);
      if (!property) {
        return NextResponse.json({ error: "Property not found" }, { status: 404 });
      }

      const updates: Record<string, unknown> = {
        moderatedAt: new Date().toISOString(),
        moderatedBy: actor,
      };
      if (featured !== undefined) updates.featured = Boolean(featured);
      if (verifiedProperty !== undefined) updates.verifiedProperty = Boolean(verifiedProperty);

      const updated = await db.updateProperty(id, updates);
      return NextResponse.json({
        success: true,
        message: "Listing flags updated",
        property: updated,
      });
    }

    if (!isModerationAction(action)) {
      return NextResponse.json(
        { error: "Unknown moderation action." },
        { status: 400 }
      );
    }

    const result = await db.moderateProperty({
      id,
      action,
      actor,
      payload: body,
    });

    if (!result.ok) {
      // Structured but non-sensitive: a field name to highlight and a message
      // written for a moderator, with no internal state leaked.
      return NextResponse.json(
        { error: result.error, field: result.field },
        { status: result.httpStatus }
      );
    }

    // Flags may accompany a transition; apply them after it so the response
    // carries the final record.
    let property = result.property;
    if (featured !== undefined || verifiedProperty !== undefined) {
      const flagUpdates: Record<string, unknown> = {};
      if (featured !== undefined) flagUpdates.featured = Boolean(featured);
      if (verifiedProperty !== undefined) flagUpdates.verifiedProperty = Boolean(verifiedProperty);
      property = (await db.updateProperty(id, flagUpdates)) || property;
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      property,
    });
  } catch (err: unknown) {
    console.error("Property moderation error:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "We couldn't update this listing. Please try again." },
      { status: 500 }
    );
  }
}
