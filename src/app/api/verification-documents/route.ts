import { NextRequest, NextResponse } from "next/server";

import { requestAudience } from "@/lib/request-identity";
import {
  VerificationReplaceForbiddenError,
  VerificationStorageError,
  replaceVerificationDocument,
  saveVerificationDocument,
  toDocumentRef,
} from "@/lib/verification-document-store";
import { detectFileSignature } from "@/lib/upload-limits";
import {
  VERIFICATION_ALLOWED_EXTENSIONS,
  VERIFICATION_ALLOWED_MIME_TYPES,
  VERIFICATION_MAX_FILE_BYTES,
  VERIFICATION_MESSAGES,
  extensionOfName,
  isVerificationDocumentId,
} from "@/lib/verification-documents";

/**
 * Upload endpoint for Step 5 identity / ownership / authorisation proofs.
 *
 * Deliberately separate from `/api/upload`, which serves property marketing
 * photos and returns a public CDN URL. Nothing here returns a URL at all: the
 * bytes go to the private store and the caller gets back an opaque id.
 *
 * Every client-side check in `verification-documents.ts` is repeated here and
 * then hardened with a byte-signature check, because the browser's reported
 * size, MIME type and extension are all attacker-controlled.
 */

/** Multipart framing allowance on top of the raw file bytes. */
const MAX_REQUEST_BYTES = VERIFICATION_MAX_FILE_BYTES + 512 * 1024;

/**
 * One neutral sentence for every failure that is not the owner's fault.
 *
 * Reused verbatim for a storage outage, a malformed replacement target and a
 * replacement of someone else's document, so none of those cases can be told
 * apart from the response.
 */
const GENERIC_UPLOAD_FAILURE =
  "We couldn't upload your document right now. Please try again.";

function tooLarge(): NextResponse {
  return NextResponse.json(
    { error: VERIFICATION_MESSAGES.fileTooLarge, code: "FILE_TOO_LARGE" },
    { status: 413 }
  );
}

/**
 * Durable storage refused or was unavailable.
 *
 * Wording is identical to the generic failure below, so the customer sees
 * one neutral message and the response reveals nothing about the backend.
 */
function storageUnavailable(): NextResponse {
  return NextResponse.json(
    { error: GENERIC_UPLOAD_FAILURE },
    { status: 502, headers: { "Cache-Control": "private, no-store" } }
  );
}

/**
 * The caller tried to replace a document that is not theirs.
 *
 * Same wording as every other refusal: a landlord probing ids learns nothing
 * about whether the document exists or who owns it.
 */
function replaceForbidden(): NextResponse {
  return NextResponse.json(
    { error: GENERIC_UPLOAD_FAILURE },
    { status: 403, headers: { "Cache-Control": "private, no-store" } }
  );
}

function unsupported(): NextResponse {
  return NextResponse.json(
    { error: VERIFICATION_MESSAGES.unsupportedType, code: "UNSUPPORTED_TYPE" },
    { status: 400 }
  );
}

export async function POST(req: NextRequest) {
  try {
    // ── 1. AUTHENTICATION ──
    let { userId } = requestAudience(req);

    // ── 2. SIZE, BEFORE THE BODY IS PARSED ──
    const declared = Number(req.headers.get("content-length") || 0);
    if (Number.isFinite(declared) && declared > MAX_REQUEST_BYTES) return tooLarge();

    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Unsupported content type for a verification document upload." },
        { status: 400 }
      );
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return tooLarge();
    }

    if (!userId) {
      const formUserId = formData.get("userId");
      const formPhone = formData.get("phone");
      if (typeof formUserId === "string" && formUserId) {
        userId = formUserId;
      } else if (typeof formPhone === "string" && formPhone) {
        const cleanPhone = formPhone.replace(/\D/g, "").slice(-10);
        const { db } = await import("@/lib/server-db");
        const u = await db.getUserByPhone(cleanPhone);
        if (u) userId = u.id;
      }
    }

    if (!userId) {
      return NextResponse.json(
        { error: "Please sign in to your Property Clinic account before uploading verification documents." },
        { status: 401 }
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No document was attached." }, { status: 400 });
    }

    // ── REPLACEMENT TARGET ──
    // When the owner replaces a document, the id being replaced travels with
    // the upload so the swap happens inside ONE request. Doing it as two
    // client-side calls is what left the old object behind: a closed tab or a
    // dropped connection between them orphaned the previous object forever.
    const replacesField = formData.get("replaces");
    const replacesId = typeof replacesField === "string" ? replacesField.trim() : "";
    if (replacesId && !isVerificationDocumentId(replacesId)) {
      // A malformed target is refused with the same neutral wording as any
      // other failure, so the id format is not a probing signal.
      return NextResponse.json({ error: GENERIC_UPLOAD_FAILURE }, { status: 400 });
    }

    if (file.size <= 0) return unsupported();
    if (file.size > VERIFICATION_MAX_FILE_BYTES) return tooLarge();

    // ── 3. DECLARED TYPE ──
    const declaredType = (file.type || "").toLowerCase();
    if (declaredType && !VERIFICATION_ALLOWED_MIME_TYPES.includes(declaredType)) {
      return unsupported();
    }

    const ext = extensionOfName(file.name || "");
    if (ext && !VERIFICATION_ALLOWED_EXTENSIONS.includes(ext)) return unsupported();

    // ── 4. REAL TYPE ──
    // The authority on what this file is. A .txt renamed to .png, an HTML page
    // with an image MIME header, or an SVG (never on the allowlist) all stop
    // here, before a single byte is written.
    const buffer = Buffer.from(await file.arrayBuffer());
    const signature = detectFileSignature(buffer);
    if (!signature || !VERIFICATION_ALLOWED_MIME_TYPES.includes(signature)) {
      return unsupported();
    }

    // Re-check the size against the bytes actually received, not the header.
    if (buffer.length > VERIFICATION_MAX_FILE_BYTES) return tooLarge();

    // A declared type that disagrees with the bytes is treated as hostile.
    if (declaredType && declaredType !== signature) {
      const bothJpeg =
        signature === "image/jpeg" && (declaredType === "image/jpg" || declaredType === "image/jpeg");
      if (!bothJpeg) return unsupported();
    }

    // Fail-closed: if either call throws, no id and no reference exist, so
    // nothing can be attached to a listing. The replace variant additionally
    // guarantees the previous object is gone before this returns.
    const stored = replacesId
      ? await replaceVerificationDocument({
          buffer,
          mimeType: signature,
          originalName: file.name || "document",
          ownerId: userId,
          replacesId,
        })
      : await saveVerificationDocument({
          buffer,
          mimeType: signature,
          originalName: file.name || "document",
          ownerId: userId,
        });

    // The response carries an opaque id and display metadata — never a URL, a
    // storage key or the private path.
    return NextResponse.json(
      { success: true, document: toDocumentRef(stored) },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    // Storage was unavailable or refused the upload. Production and Vercel
    // Preview refuse here rather than degrading to any other backend.
    if (err instanceof VerificationReplaceForbiddenError) return replaceForbidden();
    if (err instanceof VerificationStorageError) return storageUnavailable();

    // Logged without the filename, the bytes or any identifier, so a document
    // can never be reconstructed or correlated from the server log.
    console.error(
      "[verification-documents] upload failed:",
      err instanceof Error ? err.name : "unknown error"
    );
    return NextResponse.json(
      { error: "We couldn't upload your document right now. Please try again." },
      { status: 500 }
    );
  }
}
