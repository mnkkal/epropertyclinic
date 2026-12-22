import { isValidPropertyType, isValidServicePincode, normalizeFurnishingStatus, parseNonNegativeNumber, parsePositiveNumber, parseWholeNumber, validatePropertyImages } from "@/lib/property-validation";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";
import { propertyForAudience, canAudienceAccessProperty } from "@/lib/property-privacy";
import { requestAudience } from "@/lib/request-identity";
import {
  VerificationStorageError,
  authoritativeDocumentRefs,
} from "@/lib/verification-document-store";
import {
  firstVerificationIssue,
  isVerificationComplete,
  normaliseVerificationPayload,
  verificationDocumentRefs,
  withAuthoritativeDocuments,
} from "@/lib/verification-documents";
import {
  FLOOR_EXCEEDS_TOTAL_MESSAGE,
  PROPERTY_FLOOR_INVALID_MESSAGE,
  TOTAL_FLOORS_RANGE_MESSAGE,
  isValidPropertyFloor,
  isValidTotalFloors,
} from "@/lib/property-floors";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startTime = performance.now();
  try {
    const { id } = await params;
    const audience = requestAudience(req);
    const property = await db.getPropertyById(id);

    if (!property || !canAudienceAccessProperty(property, audience)) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Increment views asynchronously without blocking page response
    db.incrementViews(id).catch((err) =>
      console.error("[PropertyClinicDB] View count increment error:", err)
    );

    const duration = (performance.now() - startTime).toFixed(1);
    const res = NextResponse.json({
      success: true,
      property: propertyForAudience(property, audience),
    });
    res.headers.set("Server-Timing", `db;dur=${duration}`);
    return res;
  } catch (err: unknown) {
    console.error("Failed to fetch property", err);
    return NextResponse.json({ error: "Failed to fetch property" }, { status: 500 });
  }
}

/**
 * Fields nobody may set through this route, at any privilege level.
 *
 * `id` is the record's key and `landlordId` is who owns it: neither is an
 * edit, and `updateProperty` spreads whatever it is given straight over the
 * stored record. `createdAt` is provenance. An admin who genuinely needs to
 * move a listing between accounts should have a deliberate tool for it, not a
 * general-purpose edit endpoint.
 */
const IMMUTABLE_PROPERTY_FIELDS = ["id", "landlordId", "createdAt"] as const;

/**
 * Fields only a verified admin may set here.
 *
 * The three that were listed before — `status`, `verifiedProperty`,
 * `featured` — were not the whole trust surface. `propertyVerified` is read
 * by the moderation desk's own badge (`propertyVerified || verifiedProperty`),
 * so an owner who set it painted "Verified" on their own listing. The rest
 * are the same kind of claim: trust tiers, the moderation record, and the
 * counters a listing is ranked and trusted by.
 *
 * Admin ability is unchanged — everything here is still writable with a
 * verified admin token, exactly as before.
 */
const ADMIN_ONLY_PROPERTY_FIELDS = [
  "status",
  "verifiedProperty",
  "propertyVerified",
  "pcVerified",
  "landlordVerified",
  "identityVerified",
  "phoneVerified",
  "verifiedAt",
  "featured",
  "suspension",
  "auditHistory",
  // The moderation record's own timestamp and actor. `auditHistory` was
  // already here, but these two are read independently: the desk's moderation
  // timeline shows `moderatedBy` as who reviewed the listing, and the public
  // card falls back to `moderatedAt` for its "verified since" date. An owner
  // who could set them could name a moderator who never looked at it.
  "moderatedAt",
  "moderatedBy",
  "views",
  "enquiriesCount",
  "rating",
  "reviewsCount",
  // The legacy public ownership-document URL. The moderation desk renders it
  // as a link a human clicks, so an owner must not be able to choose where
  // that link goes. Stored values are left exactly as they are.
  "ownershipDocUrl",
] as const;

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const property = await db.getPropertyById(id);
    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Authorization Guard: Only the property owner or Property Clinic Admin can update
    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    if (!isAdmin && (!activeUserId || activeUserId !== property.landlordId)) {
      return NextResponse.json(
        { error: "Access Denied: You can only edit properties listed under your account." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid property details." }, { status: 400 });
    }

    for (const field of ["title", "address", "locality"] as const) {
      if (field in body && (typeof body[field] !== "string" || !body[field].trim())) {
        return NextResponse.json({ error: `Enter a valid ${field}.` }, { status: 400 });
      }
      if (field in body) body[field] = body[field].trim();
    }

    const numericFields = [
      ["rent", parsePositiveNumber],
      ["deposit", parseNonNegativeNumber],
      ["maintenanceCharges", parseNonNegativeNumber],
      ["carpetArea", parseNonNegativeNumber],
      ["bhk", (value: unknown) => parseWholeNumber(value, 0)],
      ["bathrooms", (value: unknown) => parseWholeNumber(value, 1)],
    ] as const;
    for (const [field, parse] of numericFields) {
      if (!(field in body)) continue;
      const value = parse(body[field]);
      if (value === null) return NextResponse.json({ error: `Enter a valid ${field}.` }, { status: 400 });
      body[field] = value;
    }
    if ("propertyType" in body) {
      if (!isValidPropertyType(body.propertyType)) {
        return NextResponse.json({ error: "Select a valid property type." }, { status: 400 });
      }
      body.propertyType = body.propertyType.trim();
    }
    if ("furnishing" in body) {
      body.furnishing = normalizeFurnishingStatus(body.furnishing);
      if (!body.furnishing) return NextResponse.json({ error: "Select a valid furnishing status." }, { status: 400 });
    }
    if ("pincode" in body) {
      if (!isValidServicePincode(body.pincode)) {
        return NextResponse.json({ error: "Enter a PIN code in the service area." }, { status: 400 });
      }
      body.pincode = body.pincode.trim();
    }
    if ("images" in body) {
      const images = validatePropertyImages(body.images);
      if (!images.ok) return NextResponse.json({ error: images.error, code: images.code }, { status: 400 });
      body.images = images.images;
    }
    if ("videoUrl" in body) {
      if (typeof body.videoUrl !== "string") {
        return NextResponse.json({ error: "Enter a valid video URL." }, { status: 400 });
      }
      body.videoUrl = body.videoUrl.trim();
    }

    // ── FLOORS ──
    // The same rule the form and POST apply, re-checked on edits — but only
    // when this request actually changes a floor field. An edit that touches
    // neither is left completely alone, so a legacy record whose stored values
    // predate this rule keeps saving as before and is never rewritten. Range
    // checks apply only to the value being SUPPLIED; the stored side is used
    // as-is for the comparison, so an old out-of-range total is not "cleaned".
    const editsFloor = body.floor !== undefined;
    const editsTotalFloors = body.totalFloors !== undefined;

    if (editsFloor || editsTotalFloors) {
      if (editsTotalFloors && !isValidTotalFloors(body.totalFloors)) {
        return NextResponse.json(
          { error: TOTAL_FLOORS_RANGE_MESSAGE, code: "TOTAL_FLOORS_OUT_OF_RANGE" },
          { status: 400 }
        );
      }

      if (editsFloor && !isValidPropertyFloor(body.floor)) {
        return NextResponse.json(
          { error: PROPERTY_FLOOR_INVALID_MESSAGE, code: "PROPERTY_FLOOR_INVALID" },
          { status: 400 }
        );
      }

      const nextFloor = editsFloor ? Number(body.floor) : Number(property.floor);
      const nextTotalFloors = editsTotalFloors
        ? Number(body.totalFloors)
        : Number(property.totalFloors);

      if (
        Number.isFinite(nextFloor) &&
        Number.isFinite(nextTotalFloors) &&
        nextFloor > nextTotalFloors
      ) {
        return NextResponse.json(
          { error: FLOOR_EXCEEDS_TOTAL_MESSAGE, code: "FLOOR_EXCEEDS_TOTAL_FLOORS" },
          { status: 400 }
        );
      }
    }

    // ── PROTECTED FIELDS ──
    // Dropped rather than rejected, so an editor that echoes back a whole
    // property object keeps working: the legitimate edits in it still apply,
    // and the claims it cannot make are simply not written.
    for (const field of IMMUTABLE_PROPERTY_FIELDS) delete body[field];
    if (!isAdmin) {
      for (const field of ADMIN_ONLY_PROPERTY_FIELDS) delete body[field];
    }

    // ── VERIFICATION BLOCK ──
    // Only when the request actually carries one. An edit that says nothing
    // about verification must leave the stored block exactly as it is, which
    // is why this is keyed on the property being PRESENT rather than truthy.
    if ("verification" in body) {
      let verification = normaliseVerificationPayload(body.verification);

      // `null` is a refusal, not an absence: absent, null, scalar and array
      // values all land here, and none of them may overwrite a stored block.
      if (!verification) {
        return NextResponse.json(
          {
            error: "Please complete the verification step before saving.",
            code: "VERIFICATION_INVALID",
          },
          { status: 400 }
        );
      }

      const ids = verificationDocumentRefs(verification).map((d) => d.id);
      if (ids.length > 0) {
        let stored: Awaited<ReturnType<typeof authoritativeDocumentRefs>>;
        try {
          // Checked against the LISTING'S OWNER, never the caller. An
          // admin-assisted edit must not be able to launder a third party's
          // document onto someone else's listing either, and an owner cannot
          // attach a document that is not theirs — which is precisely what
          // this route allowed before. The same read supplies the reference
          // that gets written, so an edit cannot rewrite a document's recorded
          // name, type, size or upload time either.
          stored = await authoritativeDocumentRefs(property.landlordId, ids);
        } catch (err) {
          // Storage could not answer, so ownership is unknown. Nothing is
          // written: an unverifiable document reference is never stored.
          if (err instanceof VerificationStorageError) {
            return NextResponse.json(
              {
                error:
                  "We couldn't verify the attached documents right now. Please try again in a moment.",
                code: "VERIFICATION_STORAGE_UNAVAILABLE",
              },
              { status: 503 }
            );
          }
          throw err;
        }

        if (!stored.ok) {
          return NextResponse.json(
            {
              error:
                "One of the attached verification documents could not be matched to this listing's owner.",
              code: "VERIFICATION_DOCUMENT_MISMATCH",
            },
            { status: 403 }
          );
        }

        // Storage is the record, not the request. See the POST route.
        verification = withAuthoritativeDocuments(verification, stored.refs);
      }

      if (!isVerificationComplete(verification)) {
        return NextResponse.json(
          {
            error:
              firstVerificationIssue(verification) ||
              "Please complete the verification step before saving.",
            code: "VERIFICATION_INCOMPLETE",
          },
          { status: 400 }
        );
      }

      // The normalised value replaces whatever was sent, so unknown nested
      // keys and a nested `ownershipDocUrl` are dropped rather than stored.
      body.verification = verification;
    }

    const updated = await db.updateProperty(id, body);
    if (!updated) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, property: updated });
  } catch (err: unknown) {
    console.error("Failed to update property", err);
    return NextResponse.json({ error: "Failed to update property" }, { status: 500 });
  }
}

/**
 * Removes a listing permanently.
 *
 * Two callers, two different bars:
 *
 *   * The **owner** deleting their own listing — unchanged, and gated only by
 *     the ownership check that was already here.
 *   * A **moderator** deleting someone else's listing — an irreversible action
 *     against another person's data, so it additionally requires a recorded
 *     reason, a written explanation and the word DELETE typed exactly. Those
 *     are re-validated here on the server; the confirmation dialog in the admin
 *     panel is a courtesy, not the control.
 *
 * Neither path touches Cloudinary. See `db.permanentlyDeleteProperty`.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const property = await db.getPropertyById(id);
    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Authorization Guard: Only the property owner or Property Clinic Admin can delete
    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    if (!isAdmin && (!activeUserId || activeUserId !== property.landlordId)) {
      return NextResponse.json(
        { error: "Access Denied: You can only delete properties listed under your account." },
        { status: 403 }
      );
    }

    if (isAdmin) {
      let body: Record<string, unknown> = {};
      try {
        body = (await req.json()) as Record<string, unknown>;
      } catch {
        // An empty body is not an error in itself — validation below produces
        // the specific message about what is missing.
      }

      const adminIdentity = db.getAdminIdentity(adminToken);
      const actor = adminIdentity?.name || "Administrator";

      const result = await db.permanentlyDeleteProperty({
        id,
        actor,
        reasonCode: body.reasonCode,
        description: body.description,
        confirmation: body.confirmation,
      });

      if (!result.ok) {
        return NextResponse.json(
          { error: result.error, field: result.field },
          { status: result.httpStatus }
        );
      }

      return NextResponse.json({ success: true, message: result.message });
    }

    const deleted = await db.deleteProperty(id);
    if (!deleted) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Property removed successfully" });
  } catch (err: unknown) {
    console.error("Failed to delete property", err);
    return NextResponse.json({ error: "Failed to delete property" }, { status: 500 });
  }
}
