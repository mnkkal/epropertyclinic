import { NextRequest, NextResponse } from "next/server";

import { requestAudience } from "@/lib/request-identity";
import {
  DOCUMENT_ACCESS_MESSAGES,
  decideDocumentAccess,
  documentResponseHeaders,
} from "@/lib/verification-access";
import {
  deleteVerificationDocument,
  readVerificationDocumentBytes,
  readVerificationDocumentMeta,
} from "@/lib/verification-document-store";
import {
  VERIFICATION_MESSAGES,
  isVerificationDocumentId,
} from "@/lib/verification-documents";
import { db } from "@/lib/server-db";

/**
 * The only route that can read a verification document back.
 *
 * There is no public URL, no signed CDN link and no static path — the bytes
 * are read from the private store on each request, and only after the caller
 * has been resolved from a server-verified session and checked against the
 * document's recorded owner. A landlord probing ids gets the same 404 for
 * "belongs to someone else" as for "does not exist".
 */

function notFound(): NextResponse {
  return NextResponse.json(
    { error: DOCUMENT_ACCESS_MESSAGES.notFound },
    { status: 404, headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // A malformed id never reaches the filesystem. It is also answered exactly
  // like a missing one, so the id format itself is not a probing signal.
  if (!isVerificationDocumentId(id)) {
    const { userId, isAdmin } = requestAudience(req);
    if (!userId && !isAdmin) {
      return NextResponse.json({ error: DOCUMENT_ACCESS_MESSAGES.signedOut }, { status: 401 });
    }
    return notFound();
  }

  const audience = requestAudience(req);
  const meta = await readVerificationDocumentMeta(id);
  const decision = decideDocumentAccess(audience, meta);

  if (!decision.allowed) {
    return NextResponse.json(
      { error: decision.error },
      { status: decision.status, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const bytes = await readVerificationDocumentBytes(id);
  if (!meta || !bytes) return notFound();

  // Handover §18: Log every view (who, which document, when)
  await db.logDocumentAccess({
    documentId: id,
    accessedBy: audience.isAdmin ? (audience.adminIdentity?.id || "admin") : (audience.userId || "owner"),
    accessorRole: audience.isAdmin ? (audience.adminIdentity?.adminStaffRole || "admin") : "owner",
    accessorName: audience.isAdmin ? (audience.adminIdentity?.name || "Property Clinic Admin") : "Landlord Owner",
    action: "view",
  }).catch(() => {});

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: documentResponseHeaders({
      mimeType: meta.mimeType,
      displayName: meta.displayName,
      originalName: meta.originalName,
      size: bytes.length,
    }),
  });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const audience = requestAudience(req);

  if (!isVerificationDocumentId(id)) {
    if (!audience.userId && !audience.isAdmin) {
      return NextResponse.json({ error: DOCUMENT_ACCESS_MESSAGES.signedOut }, { status: 401 });
    }
    return notFound();
  }

  const meta = await readVerificationDocumentMeta(id);
  // The same decision function as GET: changing the id in a Remove request to
  // another landlord's document is refused for exactly the same reason.
  const decision = decideDocumentAccess(audience, meta);

  if (!decision.allowed) {
    return NextResponse.json(
      { error: decision.error },
      { status: decision.status, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  // Reported only when the removal was actually confirmed. Claiming success
  // while the object survives would leave the owner believing a document was
  // deleted when it was not.
  const removed = await deleteVerificationDocument(id);
  if (!removed) {
    return NextResponse.json(
      { error: VERIFICATION_MESSAGES.documentDeleteFailed },
      { status: 502, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  // Handover §18: Log document deletion audit
  await db.logDocumentAccess({
    documentId: id,
    accessedBy: audience.isAdmin ? (audience.adminIdentity?.id || "admin") : (audience.userId || "owner"),
    accessorRole: audience.isAdmin ? (audience.adminIdentity?.adminStaffRole || "admin") : "owner",
    accessorName: audience.isAdmin ? (audience.adminIdentity?.name || "Property Clinic Admin") : "Landlord Owner",
    action: "delete",
  }).catch(() => {});

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
