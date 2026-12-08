import type { AdminStaffRole } from "@/types";

/**
 * Who may touch a verification document.
 *
 * Kept as a pure decision function — no framework types, no I/O — so the rule
 * is unit-testable on its own and identical for GET (preview) and DELETE
 * (remove). Every route calls this AFTER resolving the caller from a
 * server-verified session token, never from anything the client asserts.
 */

export interface DocumentRequester {
  /** The user id behind a verified session cookie/header, or null. */
  userId: string | null;
  /** True only when a server-verified admin token was presented. */
  isAdmin: boolean;
  adminStaffRole?: AdminStaffRole;
  adminId?: string;
}

export interface DocumentSubject {
  ownerId: string;
}

export type DocumentAccessDecision =
  | { allowed: true; reason: "owner" | "admin" }
  | { allowed: false; status: 401 | 404; error: string };

export const DOCUMENT_ACCESS_MESSAGES = {
  signedOut: "Please sign in to your Property Clinic account to view this document.",
  notFound: "Document not found.",
} as const;

/**
 * The rules, in order (Handover §18):
 *
 *  - No verified session at all -> 401. Nothing about the document leaks.
 *  - Support staff -> 404 (Support staff has no document file access; they see "uploaded ✓" only).
 *  - Admin / Super Admin / Verification Staff -> allowed (Property Clinic moderation reviews every proof).
 *  - The uploading landlord -> allowed.
 *  - Anyone else, and any id that does not exist -> the SAME 404. A signed-in
 *    landlord probing ids therefore cannot tell "someone else's document" from
 *    "no such document", so the endpoint is not an existence oracle.
 */
export function decideDocumentAccess(
  requester: DocumentRequester,
  document: DocumentSubject | null
): DocumentAccessDecision {
  if (!requester.isAdmin && !requester.userId) {
    return { allowed: false, status: 401, error: DOCUMENT_ACCESS_MESSAGES.signedOut };
  }

  if (!document) {
    return { allowed: false, status: 404, error: DOCUMENT_ACCESS_MESSAGES.notFound };
  }

  // Support staff has no file access per Handover §18
  if (requester.isAdmin && requester.adminStaffRole === "support_staff") {
    return { allowed: false, status: 404, error: DOCUMENT_ACCESS_MESSAGES.notFound };
  }

  if (requester.isAdmin) return { allowed: true, reason: "admin" };

  if (requester.userId && document.ownerId === requester.userId) {
    return { allowed: true, reason: "owner" };
  }

  return { allowed: false, status: 404, error: DOCUMENT_ACCESS_MESSAGES.notFound };
}

/**
 * Response headers for a document body.
 *
 * `no-store` keeps proofs out of shared caches and the browser's disk cache;
 * `nosniff` plus a verified content type means the bytes can only ever be
 * interpreted as the PDF/JPG/PNG they were proven to be; the CSP neutralises
 * the document if a browser ever did treat it as one; and `frame-ancestors`
 * limits framing to this origin's own preview.
 */
export function documentResponseHeaders(input: {
  mimeType: string;
  displayName: string;
  size: number;
  /** The owner's own filename, when one was recorded. */
  originalName?: string;
}): Record<string, string> {
  const safeName = input.displayName.replace(/["\\]/g, "");

  const readable = (input.originalName || "").trim();
  const disposition =
    readable && readable !== safeName
      ? `inline; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(readable)}`
      : `inline; filename="${safeName}"`;

  return {
    "Content-Type": input.mimeType,
    "Content-Length": String(input.size),
    "Content-Disposition": disposition,
    "Cache-Control": "private, no-store, max-age=0, must-revalidate",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy":
      "default-src 'none'; img-src 'self' data: blob:; style-src 'unsafe-inline'; object-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'self'",
    "X-Robots-Tag": "noindex, nofollow, noarchive, noimageindex",
  };
}
