/**
 * What a listing record is allowed to say to whom.
 *
 * The store keeps one Property object per listing, and it carries the owner's
 * verification proofs. Public search, public listing pages and every anonymous
 * API read must never see those fields, so responses pass through here before
 * they leave the server. Property marketing photos (`images`) are deliberately
 * untouched: they are public content and stay exactly as they were.
 */

/**
 * Keys removed for anyone who is not the listing's owner or a Property Clinic admin.
 *
 * `verification` holds the private document ids and their metadata.
 * `ownershipDocUrl` is the legacy field: listings created before private
 * storage existed recorded a permanently public storage URL there, so it is
 * stripped on the same responses rather than left to leak from old records.
 */
export const PRIVATE_VERIFICATION_FIELDS = ["verification", "ownershipDocUrl"] as const;

export type PrivateVerificationField = (typeof PRIVATE_VERIFICATION_FIELDS)[number];

/** Who is asking, as resolved from server-verified tokens only. */
export interface PropertyAudience {
  /** User id behind a verified session, or null for an anonymous visitor. */
  userId: string | null;
  isAdmin: boolean;
}

export const PUBLIC_AUDIENCE: PropertyAudience = { userId: null, isAdmin: false };

/**
 * Returns a shallow copy without any verification-document field.
 *
 * A copy, never a mutation: the objects handed in are the live in-memory store
 * records, and deleting keys in place would erase the owner's documents from
 * the database on the first public search.
 */
export interface VerificationBearingListing {
  landlordId?: string;
  landlordPhone?: string;
  landlordEmail?: string;
  verification?: unknown;
  ownershipDocUrl?: string;
}

export function stripVerificationDocuments<T extends VerificationBearingListing>(property: T): T {
  const clone = { ...property } as Record<string, unknown>;
  for (const field of PRIVATE_VERIFICATION_FIELDS) {
    delete clone[field];
  }
  // P0 Item 2: Protect owner contact details from public web scrapers and unauthenticated visitors
  if (clone.landlordEmail) {
    clone.landlordEmail = "";
  }
  if (clone.landlordPhone) {
    const raw = String(clone.landlordPhone);
    const digits = raw.replace(/\D/g, "").slice(-10);
    clone.landlordPhone = digits.length === 10 ? `+91 ${digits.slice(0, 5)} •••••` : "+91 ••••• •••••";
  }
  return clone as T;
}

/** True when this audience is entitled to see the listing's proofs. */
export function mayReadVerification(
  audience: PropertyAudience,
  property: { landlordId?: string }
): boolean {
  if (audience.isAdmin) return true;
  return Boolean(audience.userId && property.landlordId === audience.userId);
}

/** One listing, narrowed to what this audience may read. */
export function propertyForAudience<T extends VerificationBearingListing>(
  property: T,
  audience: PropertyAudience
): T {
  return mayReadVerification(audience, property) ? property : stripVerificationDocuments(property);
}

/** A list of listings, each narrowed to what this audience may read. */
export function propertiesForAudience<T extends VerificationBearingListing>(
  properties: T[],
  audience: PropertyAudience
): T[] {
  if (audience.isAdmin) return properties;
  return properties.map((p) => propertyForAudience(p, audience));
}

/** Whether a property is considered public (only approved listings). */
export function isPropertyPubliclyVisible(property: { status?: string }): boolean {
  return property.status === "approved";
}

/** Whether the given audience is allowed to read this specific property record. */
export function canAudienceAccessProperty(
  property: { landlordId?: string; status?: string },
  audience: PropertyAudience
): boolean {
  if (audience.isAdmin) return true;
  if (audience.userId && property.landlordId === audience.userId) return true;
  return isPropertyPubliclyVisible(property);
}
