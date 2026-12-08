import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";
import { propertiesForAudience } from "@/lib/property-privacy";
import { requestAudience } from "@/lib/request-identity";

/**
 * One wording for every refusal on this route: not signed in, and not your
 * list, on both the read and the write. Identical text and status for each
 * means a caller cannot tell "no session" from "wrong user" from "no such
 * account". It is never surfaced to a person — the client swallows it.
 */
const ACCESS_DENIED = "Access Denied: You can only access your own saved properties.";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    // Resolved from HMAC-verified tokens only. The `userId` query parameter is
    // a REQUEST, never an identity: it used to be taken as authorization, which
    // let an anonymous caller read any user's saved listings — and with them the
    // owners' verification-document metadata — simply by changing it.
    const audience = requestAudience(req);
    const requestedId = searchParams.get("userId");

    // An admin may look at a specific user's list, matching how every other
    // route in this app treats an admin token. Everyone else gets their own,
    // and asking for someone else's is refused rather than quietly redirected.
    let userId: string;
    if (audience.isAdmin) {
      userId = requestedId || audience.userId || "";
      if (!userId) {
        return NextResponse.json(
          { success: false, error: "A userId is required." },
          { status: 400 }
        );
      }
    } else {
      if (!audience.userId) {
        // Anonymous. Same status and wording as a mismatched user, so the
        // response says nothing about whether that account exists.
        return NextResponse.json({ success: false, error: ACCESS_DENIED }, { status: 401 });
      }
      if (requestedId && requestedId !== audience.userId) {
        return NextResponse.json({ success: false, error: ACCESS_DENIED }, { status: 403 });
      }
      userId = audience.userId;
    }

    const favoriteIds = await db.getFavorites(userId);
    // Public statuses only. The previous `true` returned pending, rejected and
    // suspended listings, which carry unmoderated content and the owner's
    // details; a saved-properties list has no reason to see them.
    const allProperties = await db.getProperties(undefined, false);
    const savedProperties = allProperties.filter((p) => favoriteIds.includes(p.id));

    // The same privacy filter the listing endpoints use: `verification` and the
    // legacy `ownershipDocUrl` are stripped for anyone who is not the listing's
    // own owner or an admin. A tenant's saved list is almost always other
    // people's listings, so in practice everything here loses both fields.
    const visible = propertiesForAudience(savedProperties, audience);

    return NextResponse.json(
      {
        success: true,
        favoriteIds,
        properties: visible,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch favorites";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Shape check for an id that will be used as a key inside the stored JSON.
 *
 * Deliberately a charset-and-length rule rather than a `prop-jpr-` prefix:
 * pinning the current generator's format would reject legitimate older ids,
 * while this still refuses anything oversized or carrying characters that have
 * no business in an identifier.
 */
function isSafePropertyId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

export async function POST(req: NextRequest) {
  try {
    // Identity comes from the verified session, never from the body. This
    // endpoint used to fall back to a hard-coded `usr-tnt-001` and take the
    // body's `userId` as authorization, so anyone could edit anyone's list.
    //
    // `isAdmin` is deliberately NOT consulted: an admin token authorises
    // moderation, not writing into another person's saved properties. An admin
    // acting here does so as themselves, through their own user session.
    const audience = requestAudience(req);
    if (!audience.userId) {
      return NextResponse.json({ success: false, error: ACCESS_DENIED }, { status: 401 });
    }
    const userId = audience.userId;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      body = null;
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
    }
    const payload = body as Record<string, unknown>;

    // The caller may still send `userId` for response compatibility, but it is
    // only ever checked against the session — never used to select the list.
    if (payload.userId !== undefined && payload.userId !== userId) {
      return NextResponse.json({ success: false, error: ACCESS_DENIED }, { status: 403 });
    }

    const propertyId = payload.propertyId;
    if (!isSafePropertyId(propertyId)) {
      return NextResponse.json({ error: "Property ID is required" }, { status: 400 });
    }

    // `action` is optional. Without it this stays the toggle the client has
    // always used; with it the request becomes idempotent, so a double tap or a
    // retried request cannot land the list in the opposite state to the one the
    // owner asked for.
    const action = payload.action;
    if (action !== undefined && action !== "add" && action !== "remove") {
      return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
    }

    const current = await db.getFavorites(userId);
    const alreadySaved = current.includes(propertyId);

    let result: { isFavorite: boolean; favorites: string[] };
    if (action === "add" && alreadySaved) {
      result = { isFavorite: true, favorites: current };
    } else if (action === "remove" && !alreadySaved) {
      result = { isFavorite: false, favorites: current };
    } else {
      result = await db.toggleFavorite(userId, propertyId);
    }

    return NextResponse.json(
      {
        success: true,
        isFavorite: result.isFavorite,
        favorites: result.favorites,
        message: result.isFavorite ? "Saved to favourites" : "Removed from favourites",
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to toggle favorite";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
