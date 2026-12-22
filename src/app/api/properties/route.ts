import { NextRequest, NextResponse } from "next/server";
import {
  FLOOR_EXCEEDS_TOTAL_MESSAGE,
  PROPERTY_FLOOR_INVALID_MESSAGE,
  TOTAL_FLOORS_RANGE_MESSAGE,
  isValidPropertyFloor,
  isValidTotalFloors,
} from "@/lib/property-floors";
import { db } from "@/lib/server-db";
import { propertiesForAudience, propertyForAudience } from "@/lib/property-privacy";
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
import { PropertyType, SearchFilters, User } from "@/types";
import {
  isValidPropertyType,
  isValidServicePincode,
  normalizeFurnishingStatus,
  parseNonNegativeNumber,
  parsePositiveNumber,
  parseWholeNumber,
  validatePropertyImages,
} from "@/lib/property-validation";

export async function GET(req: NextRequest) {
  const startTime = performance.now();
  try {
    const { searchParams } = new URL(req.url);

    // Resolved from HMAC-verified tokens only. Decides whether this response
    // may carry the listings' private verification documents.
    const audience = requestAudience(req);

    const query = searchParams.get("query") || undefined;
    const city = searchParams.get("city") || undefined;
    const locality = searchParams.get("locality") || undefined;
    const propertyType = searchParams.get("propertyType") || undefined;
    const rawBhk = searchParams.get("bhk") || undefined;
    const bhk = rawBhk !== undefined
      ? (rawBhk.trim().toLowerCase() === "0" || rawBhk.trim().toLowerCase().includes("single")
          ? "0"
          : (rawBhk.match(/\d+/) ? rawBhk.match(/\d+/)![0] : rawBhk))
      : undefined;
    const bathrooms = searchParams.get("bathrooms") || undefined;

    let minPrice: number | undefined = undefined;
    let maxPrice: number | undefined = undefined;
    const minParam = searchParams.get("minPrice");
    const maxParam = searchParams.get("maxPrice");
    if (minParam && !isNaN(parseInt(minParam, 10))) minPrice = parseInt(minParam, 10);
    if (maxParam && !isNaN(parseInt(maxParam, 10))) maxPrice = parseInt(maxParam, 10);

    const budgetParam = searchParams.get("budget");
    if (budgetParam && minPrice === undefined && maxPrice === undefined) {
      const b = budgetParam.toLowerCase().trim();
      if (b === "10000" || b.includes("under")) maxPrice = 10000;
      else if (b === "20000" || b.includes("10k-20k") || b.includes("10000-20000")) {
        minPrice = 10000;
        maxPrice = 20000;
      } else if (b === "35000" || b.includes("20k-35k")) {
        minPrice = 20000;
        maxPrice = 35000;
      } else if (b === "60000" || b.includes("35k-60k")) {
        minPrice = 35000;
        maxPrice = 60000;
      } else if (b === "above60000" || b.includes("above")) {
        minPrice = 60000;
      }
    }
    const furnishing = searchParams.get("furnishing") || undefined;
    const parking = searchParams.get("parking") || undefined;
    const verifiedOnly = searchParams.get("verifiedOnly") === "true";
    const featuredOnly = searchParams.get("featuredOnly") === "true";
    const sortBy = (searchParams.get("sortBy") as SearchFilters["sortBy"]) || undefined;
    const landlordId = searchParams.get("landlordId") || undefined;
    const allowAllStatuses = searchParams.get("allowAll") === "true" || searchParams.get("admin") === "true";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1") || 1);
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Math.min(100, Math.max(1, parseInt(limitParam) || 12)) : undefined;

    // Listings awaiting moderation carry landlord phone/email and the owner's
    // verification documents, so the unfiltered view is Admin-only.
    if (allowAllStatuses) {
      if (!audience.isAdmin) {
        return NextResponse.json(
          { error: "Access Denied: Admin authorization required to view unmoderated listings." },
          { status: 401 }
        );
      }
      await db.ensureLoaded(true);
    }

    const amenitiesParam = searchParams.get("amenities");
    const amenities = amenitiesParam ? amenitiesParam.split(",").map((a) => a.trim()) : undefined;

    let properties = [];

    if (landlordId) {
      const isOwner = audience.userId && audience.userId === landlordId;
      if (audience.isAdmin || isOwner) {
        properties = await db.getPropertiesByLandlord(landlordId);
      } else {
        const allLandlordProps = await db.getPropertiesByLandlord(landlordId);
        properties = allLandlordProps.filter((p) => p.status === "approved");
      }
    } else {
      const filters: SearchFilters = {
        query,
        city,
        locality,
        propertyType,
        bhk,
        bathrooms,
        minPrice,
        maxPrice,
        furnishing,
        amenities,
        parking,
        verifiedOnly,
        featuredOnly,
        sortBy,
      };
      properties = await db.getProperties(filters, allowAllStatuses);
    }

    // Public search, the public listing feed and an anonymous `landlordId`
    // query all lose every verification-document field here. Only the listing's
    // own owner or a Property Clinic admin sees them. Marketing photos are untouched.
    const total = properties.length;
    let paginated = properties;
    if (limit) {
      const startIndex = (page - 1) * limit;
      paginated = properties.slice(startIndex, startIndex + limit);
    }

    const visible = propertiesForAudience(paginated, audience);
    const totalPages = limit ? Math.max(1, Math.ceil(total / limit)) : 1;

    const res = NextResponse.json({
      success: true,
      count: visible.length,
      total,
      page,
      limit: limit || total,
      totalPages,
      properties: visible,
    });

    // Public Edge Cache: Cache safe, unauthenticated read queries on the edge CDN
    if (!audience.isAdmin && !landlordId && !allowAllStatuses) {
      res.headers.set(
        "Cache-Control",
        "public, s-maxage=60, stale-while-revalidate=120"
      );
    }

    const duration = (performance.now() - startTime).toFixed(1);
    res.headers.set("Server-Timing", `db;dur=${duration}`);
    return res;
  } catch (err: unknown) {
    console.error("Properties fetch error:", err);
    return NextResponse.json({ error: "Failed to fetch properties" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    let body;
    try {
      body = await req.json();
    } catch {
      // A body truncated by the platform's request-size cap lands here.
      return NextResponse.json(
        {
          error:
            "We couldn't read your submission because it was too large. Please re-upload your photos and try again.",
          code: "REQUEST_TOO_LARGE",
        },
        { status: 413 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid property details." }, { status: 400 });
    }

    // ── AUTHENTICATION: valid user session OR verified Admin session ──
    const audience = requestAudience(req);
    const sessionUserId = audience.userId;

    if (!sessionUserId && !audience.isAdmin) {
      return NextResponse.json(
        { error: "Please sign in to your account before submitting a property." },
        { status: 401 }
      );
    }

    const landlordUser: User | null = sessionUserId ? await db.getUserById(sessionUserId) : null;
    if (sessionUserId && !landlordUser && !audience.isAdmin) {
      return NextResponse.json(
        { error: "Invalid session or user account not found. Please sign in again." },
        { status: 401 }
      );
    }

    if (landlordUser && landlordUser.accountStatus === "suspended") {
      return NextResponse.json(
        { error: "Your account is suspended. Please contact support." },
        { status: 403 }
      );
    }

    // Required fields validation (defaulting owner identity from verified session when omitted)
    const { bhk } = body;
    const trimmedTitle = typeof body.title === "string" ? body.title.trim() : "";
    const trimmedAddress = typeof body.address === "string" ? body.address.trim() : "";
    const trimmedPropertyType = typeof body.propertyType === "string" ? body.propertyType.trim() : "";
    const resolvedLandlordName = String(
      body.landlordName || landlordUser?.name || audience.adminIdentity?.name || "Property Clinic"
    ).trim();
    const resolvedLandlordPhone = String(
      body.landlordPhone || landlordUser?.phone || "9325586151"
    ).trim();

    if (!trimmedTitle || !trimmedAddress || !trimmedPropertyType || !resolvedLandlordName || !resolvedLandlordPhone) {
      return NextResponse.json(
        { error: "Missing required property fields (Title, Address, Property Type, Landlord Contact)." },
        { status: 400 }
      );
    }

    if (!isValidPropertyType(trimmedPropertyType)) {
      return NextResponse.json(
        { error: "Please select a valid property type.", code: "INVALID_PROPERTY_TYPE" },
        { status: 400 }
      );
    }

    const parsedRent = parsePositiveNumber(body.rent);
    if (parsedRent === null) {
      return NextResponse.json(
        { error: "Monthly rent must be a valid number greater than 0.", code: "INVALID_RENT" },
        { status: 400 }
      );
    }

    const hasDeposit = body.deposit !== undefined && body.deposit !== null && body.deposit !== "";
    const parsedDeposit = hasDeposit ? parseNonNegativeNumber(body.deposit) : 0;
    if (parsedDeposit === null) {
      return NextResponse.json(
        { error: "Security deposit must be 0 or a valid positive number.", code: "INVALID_DEPOSIT" },
        { status: 400 }
      );
    }

    const hasMaintenance =
      body.maintenanceCharges !== undefined && body.maintenanceCharges !== null && body.maintenanceCharges !== "";
    const parsedMaintenance = hasMaintenance ? parseNonNegativeNumber(body.maintenanceCharges) : 0;
    if (parsedMaintenance === null) {
      return NextResponse.json(
        { error: "Maintenance charges must be 0 or a valid positive number.", code: "INVALID_MAINTENANCE" },
        { status: 400 }
      );
    }

    const hasCarpetArea =
      body.carpetArea !== undefined && body.carpetArea !== null && body.carpetArea !== "";
    const parsedCarpetArea = hasCarpetArea ? parseNonNegativeNumber(body.carpetArea) : 0;
    if (parsedCarpetArea === null) {
      return NextResponse.json(
        { error: "Carpet area must be 0 or a valid positive number.", code: "INVALID_CARPET_AREA" },
        { status: 400 }
      );
    }

    const hasBathrooms =
      body.bathrooms !== undefined && body.bathrooms !== null && body.bathrooms !== "";
    const finalBathrooms = hasBathrooms ? parseWholeNumber(body.bathrooms, 1) : 1;
    if (finalBathrooms === null) {
      return NextResponse.json(
        { error: "Bathrooms must be a whole number of at least 1.", code: "INVALID_BATHROOMS" },
        { status: 400 }
      );
    }

    const normalizedFurnishing =
      body.furnishing !== undefined && body.furnishing !== null && body.furnishing !== ""
        ? normalizeFurnishingStatus(body.furnishing)
        : "Unfurnished";
    if (normalizedFurnishing === null) {
      return NextResponse.json(
        { error: "Please select a valid furnishing status.", code: "INVALID_FURNISHING" },
        { status: 400 }
      );
    }

    // When an admin creates a rental listing directly, bind to an existing user for that phone or create a verified owner record.
    let landlordId = sessionUserId || "";
    if (!landlordId && audience.isAdmin) {
      const cleanPhone = resolvedLandlordPhone.replace(/\D/g, "").slice(-10) || "9325586151";
      const existingOwner = await db.getUserByPhone(cleanPhone);
      if (existingOwner) {
        landlordId = existingOwner.id;
      } else {
        const createdOwner = await db.createUser({
          name: resolvedLandlordName,
          phone: cleanPhone,
          email:
            typeof body.landlordEmail === "string" && body.landlordEmail.trim()
              ? body.landlordEmail.trim().toLowerCase()
              : `owner.${cleanPhone}@epropertyclinic.in`,
          role: "landlord",
          kycStatus: "verified",
          verifiedLandlord: true,
        });
        landlordId = createdOwner.id;
      }
    }

    // Strictly parse floors
    const parsedFloor =
      body.floor !== undefined && body.floor !== null && body.floor !== "" && !isNaN(Number(body.floor))
        ? Number(body.floor)
        : 0;

    const parsedTotalFloors =
      body.totalFloors !== undefined && body.totalFloors !== null && body.totalFloors !== "" && !isNaN(Number(body.totalFloors))
        ? Number(body.totalFloors)
        : 1;

    // ── FLOORS ──
    // The same rule the form applies, re-checked here so a direct API call
    // cannot bypass it. Only values the request actually SUPPLIES are range
    // checked; an omitted field keeps the long-standing defaults parsed above,
    // so existing callers that never sent these fields are unaffected.
    const suppliedTotalFloors =
      body.totalFloors !== undefined && body.totalFloors !== null && body.totalFloors !== "";
    if (suppliedTotalFloors && !isValidTotalFloors(body.totalFloors)) {
      return NextResponse.json(
        { error: TOTAL_FLOORS_RANGE_MESSAGE, code: "TOTAL_FLOORS_OUT_OF_RANGE" },
        { status: 400 }
      );
    }

    const suppliedFloor =
      body.floor !== undefined && body.floor !== null && body.floor !== "";
    if (suppliedFloor && !isValidPropertyFloor(body.floor)) {
      return NextResponse.json(
        { error: PROPERTY_FLOOR_INVALID_MESSAGE, code: "PROPERTY_FLOOR_INVALID" },
        { status: 400 }
      );
    }

    // A listing cannot sit on a floor the building does not have.
    if (parsedFloor > parsedTotalFloors) {
      return NextResponse.json(
        { error: FLOOR_EXCEEDS_TOTAL_MESSAGE, code: "FLOOR_EXCEEDS_TOTAL_FLOORS" },
        { status: 400 }
      );
    }

    // Strictly parse images (never inject mock Unsplash photos or accept inline data: URIs).
    const imageCheck = body.images === undefined ? { ok: true as const, images: [] } : validatePropertyImages(body.images);
    if (!imageCheck.ok) {
      return NextResponse.json(
        { error: imageCheck.error, code: imageCheck.code },
        { status: 400 }
      );
    }
    const parsedImages = imageCheck.images;

    // ── LOCATION ──
    // Accept verified Nagpur (440xxx / 441xxx) or Jaipur service-area PIN codes.
    const submittedPincode = typeof body.pincode === "string" ? body.pincode.trim() : "";
    const isNagpurPincode = /^44[01]\d{3}$/.test(submittedPincode);
    if (!isValidServicePincode(submittedPincode)) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid 6-digit Nagpur PIN code (e.g. 440022, 440010, 440015).",
          code: "PINCODE_NOT_IN_SERVICE_AREA",
        },
        { status: 400 }
      );
    }

    // ── IDEMPOTENCY ──
    // If the response to an earlier attempt never reached the browser and the
    // owner retried, return the listing already persisted instead of creating
    // a duplicate.
    const submissionKey =
      typeof body.submissionKey === "string" && body.submissionKey.trim()
        ? body.submissionKey.trim().slice(0, 100)
        : "";

    if (submissionKey) {
      const existing = await db.getPropertyBySubmissionKey(submissionKey, landlordId);
      if (existing) {
        return NextResponse.json({
          success: true,
          duplicate: true,
          message: "Property already submitted successfully! It is in Property Clinic moderation review.",
          property: existing,
          user: await db.getUserById(landlordId),
        });
      }
    }

    // Strictly parse amenities (never inject mock amenities)
    const parsedAmenities = Array.isArray(body.amenities) ? body.amenities : [];

    const isLockedOneUnit =
      trimmedPropertyType === "Single Room" ||
      trimmedPropertyType === "1 RK / Studio" ||
      trimmedPropertyType === "PG / Co-living";

    if (!isLockedOneUnit && bhk !== undefined && bhk !== null && bhk !== "") {
      if (parseWholeNumber(bhk, 0) === null) {
        return NextResponse.json(
          { error: "BHK must be a whole number of 0 or greater.", code: "INVALID_BHK" },
          { status: 400 }
        );
      }
    }

    const finalBhk = isLockedOneUnit ? 1 : Number(bhk) >= 0 ? Number(bhk) : 1;
    const finalBhkLabel =
      body.bhkLabel ||
      (trimmedPropertyType === "Single Room"
        ? "1 Room"
        : trimmedPropertyType === "1 RK / Studio"
        ? "1 RK"
        : trimmedPropertyType === "PG / Co-living"
        ? "PG"
        : `${finalBhk} BHK`);

    // ── VERIFICATION DOCUMENTS ──
    // The payload may only carry opaque document ids. `normalise` throws away
    // every unknown key (so a URL or storage path cannot be smuggled in), and
    // the private store is then read once per id — which both confirms the
    // document was uploaded by THIS landlord and supplies the reference that
    // actually gets stored. Swapping in another owner's id, an id that does
    // not exist, or a truthful id wearing invented metadata are all refused
    // or overwritten here rather than silently attached.
    let verification = normaliseVerificationPayload(body.verification);

    // A `null` here is NOT "nothing supplied" — it is "this cannot be stored",
    // which `normalise` returns for an absent, null, scalar or array value.
    // Treating it as absent is what let a submission skip the whole block
    // below, verification rules included, simply by leaving the field off.
    // New submissions must carry a usable block; stored records are read
    // straight from the database and never pass through here, so listings
    // filed before this flow existed keep loading exactly as they do now.
    if (!verification) {
      return NextResponse.json(
        {
          error: "Please complete the verification step before submitting.",
          code: "VERIFICATION_INCOMPLETE",
        },
        { status: 400 }
      );
    }

    {
      const ids = verificationDocumentRefs(verification).map((d) => d.id);
      if (ids.length > 0) {
        let stored: Awaited<ReturnType<typeof authoritativeDocumentRefs>>;
        try {
          stored = await authoritativeDocumentRefs(landlordId, ids);
        } catch (err) {
          // Storage could not answer. Refusing is the only safe direction: the
          // listing is not created, and no unverified document reference is
          // attached to it. The owner is not told their document is wrong,
          // because we do not know that.
          if (err instanceof VerificationStorageError) {
            return NextResponse.json(
              {
                error:
                  "We couldn't verify your uploaded documents right now. Please try submitting again in a moment.",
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
                "One of the attached verification documents could not be matched to your account. Please re-upload it.",
              code: "VERIFICATION_DOCUMENT_MISMATCH",
            },
            { status: 403 }
          );
        }

        // Storage is the record, not the request. Everything describing the
        // file is replaced with what the object itself says; only the owner's
        // own choices — the document type and the skip reasons — survive from
        // the payload. This is what stops the moderation desk and the bucket
        // ever disagreeing about a document's name.
        verification = withAuthoritativeDocuments(verification, stored.refs);
      }

      // Step 5's own rule, re-checked on the server rather than trusted from
      // the browser: each screen must end with either a document or a reason
      // for having none. `normalise` has already dropped anything unknown, so
      // what is checked here is exactly what would be stored.
      //
      // Note what this does NOT do: nothing above or below marks the listing,
      // the owner or the address as verified. A stored reason is a note for
      // the moderation desk and carries no more standing than an empty field.
      if (!isVerificationComplete(verification)) {
        return NextResponse.json(
          {
            error:
              firstVerificationIssue(verification) ||
              "Please complete the verification step before submitting.",
            code: "VERIFICATION_INCOMPLETE",
          },
          { status: 400 }
        );
      }
    }

    const newProperty = await db.createProperty({
      title: trimmedTitle,
      description: typeof body.description === "string" ? body.description.trim() : "",
      propertyType: trimmedPropertyType as PropertyType,
      bhk: finalBhk,
      bhkLabel: finalBhkLabel,
      bathrooms: finalBathrooms,
      balconies: body.balconies !== undefined && !isNaN(Number(body.balconies)) ? Number(body.balconies) : 0,
      carpetArea: parsedCarpetArea,
      areaUnit: body.areaUnit === "sqm" ? "sqm" : "sqft",
      superArea: body.superArea && !isNaN(Number(body.superArea)) ? Number(body.superArea) : undefined,
      floor: parsedFloor,
      floorLabel: typeof body.floorLabel === "string" ? body.floorLabel.trim() : undefined,
      totalFloors: parsedTotalFloors,
      facing: body.facing === "Don't know" ? "" : body.facing || "",
      address: trimmedAddress,
      locality: (body.locality || "South Ambazari Road").trim(),
      city: isNagpurPincode ? "Nagpur" : "Jaipur",
      pincode: submittedPincode,
      state: isNagpurPincode ? "Maharashtra" : "Rajasthan",
      landmark: typeof body.landmark === "string" ? body.landmark.trim() : "",
      lat: body.lat ?? body.latitude ?? (isNagpurPincode ? 21.1249 : 26.9124),
      lng: body.lng ?? body.longitude ?? (isNagpurPincode ? 79.0558 : 75.7873),
      rent: parsedRent,
      deposit: parsedDeposit,
      maintenanceCharges: parsedMaintenance,
      waterCharges: body.waterCharges || "Included in Rent (Free)",
      electricityCharges: body.electricityCharges || "As per Sub-Meter (e.g. ₹8 - ₹10/unit)",
      negotiable: Boolean(body.negotiable),
      furnishing: normalizedFurnishing,
      amenities: parsedAmenities,
      parking: body.parking || "None",
      preferredTenants: body.preferredTenants || "Any",
      availableFrom: body.availableFrom || new Date().toISOString().split("T")[0],
      ageOfPropertyYears: body.ageOfPropertyYears && !isNaN(Number(body.ageOfPropertyYears)) ? Number(body.ageOfPropertyYears) : 0,
      images: parsedImages,
      videoUrl: typeof body.videoUrl === "string" && body.videoUrl.trim() ? body.videoUrl.trim() : undefined,
      videoDuration: typeof body.videoDuration === "number" ? body.videoDuration : undefined,
      contactHoursStart: typeof body.contactHoursStart === "string" ? body.contactHoursStart : undefined,
      contactHoursEnd: typeof body.contactHoursEnd === "string" ? body.contactHoursEnd : undefined,
      contactDays: typeof body.contactDays === "string" ? body.contactDays : undefined,
      verification: verification || undefined,
      landlordId,
      landlordName: resolvedLandlordName,
      landlordPhone: resolvedLandlordPhone,
      landlordEmail: typeof body.landlordEmail === "string" && body.landlordEmail.trim() ? body.landlordEmail.trim().toLowerCase() : "",
      // Server-authoritative: an owner cannot mark themselves verified; admins may publish directly.
      landlordVerified: Boolean(audience.isAdmin || landlordUser?.verifiedLandlord || landlordUser?.kycStatus === "verified"),
      submissionKey: submissionKey || undefined,
      isOwner: body.isOwner !== false,
      status: audience.isAdmin && body.status === "approved" ? "approved" : "pending",
      verifiedProperty: Boolean(audience.isAdmin && body.status === "approved"),
      featured: Boolean(audience.isAdmin && body.featured),
    });

    const updatedUser = await db.getUserById(landlordId);
    await db.clearListingDraft(landlordId).catch(() => {});

    return NextResponse.json({
      success: true,
      message:
        audience.isAdmin && body.status === "approved"
          ? "Rental property published live!"
          : "Property submitted successfully! It is now in moderation review.",
      property: propertyForAudience(newProperty, { userId: landlordId, isAdmin: audience.isAdmin }),
      user: updatedUser,
    });
  } catch (err: unknown) {
    console.error("Property submission error:", err);
    return NextResponse.json(
      { error: "We couldn't submit your property. Please try again." },
      { status: 500 }
    );
  }
}
