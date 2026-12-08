export type PropertyType =
  | "Apartment"
  | "Independent House"
  | "Villa"
  | "Single Room"
  | "Studio Apartment"
  | "1 RK / Studio"
  | "Builder Floor"
  | "Duplex"
  | "Penthouse"
  | "PG / Co-living";

export type FurnishingStatus = "Furnished" | "Semi-Furnished" | "Unfurnished";

export type ParkingType = "Car" | "Bike" | "Car + bike" | "Both" | "None" | "No parking";

/**
 * Moderation state of a listing.
 *
 * `"suspended"` was added for the Admin "Inspect & Audit" flow. It is an
 * ADDITION, not a rename: every value that existed before still means exactly
 * what it meant, and records written before it existed are unaffected. Public
 * reads already show `"approved"` only, so a suspended listing drops out of
 * search and the homepage through the same filter that hides a rejected one.
 */
export type ListingStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "inactive"
  | "rented"
  | "suspended";

export type UserRole = "customer" | "landlord" | "broker" | "admin";

export type AdminStaffRole = "super_admin" | "verification_staff" | "support_staff";

export type KycStatus = "verified" | "submitted" | "pending" | "unverified" | "rejected";

export type UserAccountStatus = "active" | "suspended";

export type VerificationTier =
  | "phone_verified"
  | "identity_verified"
  | "property_verified"
  | "vassgo_verified";

export interface TenantPreferences {
  preferredLocalities: string[];
  minBudget: number;
  maxBudget: number;
  propertyTypes: string[];
  bhkOptions: string[];
  moveInDate: string;
  occupantType: "family" | "working_professional" | "student" | "any";
  familySize?: number;
  foodPreference?: "veg_only" | "no_preference";
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isLandlord?: boolean; // True if user has listed properties or submitted owner KYC
  isTenant?: boolean; // True if user has sent enquiries, viewings, or search preferences
  isBroker?: boolean; // True if user is a registered real estate broker / agent
  brokerAgencyName?: string;
  brokerReraNumber?: string;
  activeRole?: UserRole; // Current active UI mode (customer vs landlord)
  avatar?: string;
  adminTitle?: string;
  adminStaffRole?: AdminStaffRole; // Staff clearance (super_admin, verification_staff, support_staff)
  adminPassword?: string;
  adminPin?: string;
  kycStatus: KycStatus;
  kycRejectionReason?: string;
  kycSubmittedAt?: string;
  kycVerifiedAt?: string;
  kycDocuments?: {
    idType?: "aadhaar" | "passport" | "voter_id" | "driving_license";
    idNumber?: string;
    idDocFrontUrl?: string;
    idDocBackUrl?: string;
    ownershipDocUrl?: string;
    submittedAt?: string;
  };
  accountStatus: UserAccountStatus;
  createdAt: string;
  verifiedLandlord?: boolean;
  isLifetimeFree?: boolean;
  phoneVerified?: boolean;
  identityVerified?: boolean;
  propertyVerified?: boolean;
  pcVerified?: boolean;
  memberSince?: string;
  responseTime?: string;
  tenantPreferences?: TenantPreferences;
  documents?: {
    idProof?: string;
    ownershipProof?: string;
    verifiedAt?: string;
  };
}

/**
 * Why a listing was rejected. The code is the stable machine value; the label
 * shown to the owner comes from the catalogue in `src/lib/listing-moderation.ts`
 * so the wording can be edited in exactly one place.
 */
export type RejectionReasonCode =
  | "incorrect_details"
  | "fake_duplicate"
  | "document_issue"
  | "other";

/** Why a live listing was taken down. */
export type SuspensionReasonCode =
  | "owner_request"
  | "property_rented"
  | "policy_violation"
  | "document_issue"
  | "incorrect_details"
  | "other";

/** Why a listing was permanently removed. */
export type DeletionReasonCode =
  | "owner_request"
  | "fake_duplicate"
  | "policy_violation"
  | "other";

/**
 * An active or scheduled take-down window on a listing.
 *
 * Timestamps are ISO-8601 UTC strings generated on the SERVER, never from the
 * moderator's device clock. `until === null` means "Until Further Notice" — the
 * listing stays down until a moderator revokes the suspension by hand.
 *
 * `restoreStatus` records what the listing was before the take-down so that a
 * revoke (manual) or an expiry (automatic) puts it back exactly where it was,
 * rather than assuming "approved".
 */
export interface ListingSuspension {
  reasonCode: SuspensionReasonCode;
  reasonLabel: string;
  description: string;
  /** ISO UTC. A future value means the take-down is scheduled, not yet applied. */
  from: string;
  /** ISO UTC, or null for "Until Further Notice". */
  until: string | null;
  /** Status to return to when the window ends or a moderator revokes it. */
  restoreStatus: ListingStatus;
  /** Preset the moderator picked, kept for display ("7 Days", "Custom Date"…). */
  presetId: string;
  suspendedBy: string;
  /** ISO UTC, server-generated at the moment the moderator confirmed. */
  suspendedAt: string;
}

export type AuditEventType =
  | "submitted"
  | "approved"
  | "rejected"
  | "suspended"
  | "suspension_revoked"
  | "auto_reactivated"
  | "updated"
  | "deleted";

/**
 * One entry in a listing's moderation timeline.
 *
 * Every field is written by the server. Nothing here is ever accepted from the
 * browser, so the timeline cannot be back-dated or attributed to another
 * moderator by a crafted request.
 */
export interface ListingAuditEvent {
  id: string;
  type: AuditEventType;
  /** ISO-8601 UTC, generated server-side. Rendered in Asia/Kolkata. */
  at: string;
  /** Internal display name of the moderator, e.g. "Property Clinic Super Admin". */
  actor: string;
  fromStatus?: ListingStatus;
  toStatus?: ListingStatus;
  reasonCode?: string;
  reasonLabel?: string;
  /** Owner-facing feedback / explanation the moderator wrote. */
  description?: string;
  suspendedFrom?: string;
  suspendedUntil?: string | null;
}

/**
 * A retained record of a permanently deleted listing.
 *
 * The listing row itself is removed, so this is the only trace left. It holds
 * the identifiers a moderator needs to answer "what happened to listing X" and
 * deliberately carries NO owner phone number, email or document URL.
 */
export interface DeletedListingRecord {
  propertyId: string;
  title: string;
  landlordId: string;
  landlordName: string;
  locality: string;
  lastStatus: ListingStatus;
  reasonCode: DeletionReasonCode;
  reasonLabel: string;
  description: string;
  deletedBy: string;
  deletedAt: string;
  /** The listing's timeline as it stood at deletion. */
  auditHistory: ListingAuditEvent[];
}

/**
 * A stored verification document, as it is safe to hand to the owner's browser.
 *
 * `id` is a random 32-hex handle with no relationship to the listing, the
 * owner, or the file's original name — the storage path is never derived from
 * anything guessable, and no URL is ever included.
 */
export interface VerificationDocumentRef {
  id: string;
  /**
   * ASCII-safe display filename. Kept because it is what goes into the
   * `Content-Disposition` header, where a non-ASCII byte cannot appear
   * unencoded.
   */
  name: string;
  /**
   * The owner's own filename with its script intact — "आधार.pdf" stays
   * "आधार.pdf". Display and traceability only: never an identifier, never
   * used for authorisation, and stripped from every public response along
   * with the rest of the verification block.
   *
   * Absent on documents stored before this existed; readers fall back.
   */
  originalName?: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

/** Step 5 of the listing wizard: who the owner is, and what they may list. */
export interface PropertyVerification {
  identityDocType?: string;
  /** Free-text document name, required only when `identityDocType` is "other". */
  identityDocOtherName?: string;
  identityDoc?: VerificationDocumentRef;
  ownershipDocType?: string;
  /** Free-text document name, required only when `ownershipDocType` is "other". */
  ownershipDocOtherName?: string;
  ownershipDoc?: VerificationDocumentRef;
  /**
   * Why the owner chose not to upload a government ID, recorded ONLY when no
   * identity document is stored. Holds an option id from
   * `IDENTITY_SKIP_REASON_OPTIONS`; "" when a document was uploaded instead.
   *
   * A reason is never a verification result. It is a note for the moderation
   * desk about a listing with no proof attached — nothing about it marks the
   * listing, the owner or the address as verified.
   */
  identitySkipReason?: string;
  /** Optional free text, kept only when `identitySkipReason` is "other". */
  identitySkipReasonOther?: string;
  /**
   * The same, for the property-address screen. Named for the screen it
   * belongs to; its document lives in the legacy-named `ownershipDoc` field,
   * which existing records already use and which is not renamed here.
   */
  addressSkipReason?: string;
  /** Optional free text, kept only when `addressSkipReason` is "other". */
  addressSkipReasonOther?: string;
  /** True when the property is registered in another family member's name. */
  familyMemberOwned?: boolean;
  /** Owner consent / authorisation letter, required when `familyMemberOwned`. */
  authorisationDoc?: VerificationDocumentRef;
}

export interface Property {
  id: string;
  title: string;
  description: string;
  propertyType: PropertyType;
  bhk: number; // 0 for Studio/1RK, 1, 2, 3, 4, etc.
  bhkLabel?: string; // "1 RK", "1 BHK", "2 BHK", etc.
  bathrooms: number;
  balconies?: number;
  carpetArea: number; // in sq ft
  areaUnit?: "sqft" | "sqyd" | "sqm" | "acre";
  superArea?: number;
  floor: number;
  floorLabel?: string;
  totalFloors: number;
  facing?: "North" | "South" | "East" | "West" | "North-East" | "North-West" | "South-East" | "South-West" | "" | "Don't know";
  
  // Location
  address: string;
  locality: string;
  city: string;
  pincode: string;
  state: string;
  landmark?: string;
  lat: number;
  lng: number;

  // Financials & Utilities
  rent: number;
  deposit: number;
  depositAmount?: number; // Custom deposit amount
  maintenanceCharges?: number; // per month
  waterCharges?: string; // e.g. "Included in Rent", "As per Water Meter", "Fixed (₹200/mo)", "Shared"
  waterFixed?: number; // Fixed water ₹/month
  electricityCharges?: string; // e.g. "As per Sub-Meter (₹8 - ₹10/unit)", "As per JVVNL Bill", "Included in Rent", "Shared"
  electricityRate?: number; // ₹/unit when electricity = Sub-meter
  electricityFixed?: number; // Fixed electricity ₹/month
  negotiable?: boolean;

  // Features
  furnishing: FurnishingStatus;
  amenities: string[];
  parking: ParkingType;
  preferredTenants: string;
  availableFrom: string; // YYYY-MM-DD
  ageOfPropertyYears?: number;

  // Media
  images: string[];
  videoUrl?: string; // Optional video tour URL (up to 2 min)
  videoPoster?: string; // Video preview poster image URL
  videoDuration?: number; // Video duration in seconds
  /**
   * LEGACY: a publicly reachable ownership-document URL written by listings
   * created before private verification storage existed. Never returned to the
   * public — `stripVerificationDocuments()` removes it alongside
   * `verification` on every non-owner, non-admin response.
   */
  ownershipDocUrl?: string;
  /**
   * Private identity / ownership / authorisation proofs for this listing.
   *
   * Holds opaque document IDs only — never a storage URL, key or public ID.
   * The bytes live outside `public/` and are reachable solely through
   * `/api/verification-documents/[id]`, which re-checks the caller server-side.
   */
  verification?: PropertyVerification;

  // Ownership & Moderation
  /**
   * Idempotency key sent by the owner's submit form. Lets a retried submission
   * (e.g. after a timed-out response) resolve to the listing already persisted
   * instead of creating a duplicate.
   */
  submissionKey?: string;
  landlordId: string;
  landlordName: string;
  landlordPhone: string;
  landlordEmail: string;
  landlordVerified: boolean;
  isLifetimeFree?: boolean;
  isOwner: boolean; // true = owner, false = authorized agent

  // 4-Tier Verification
  phoneVerified?: boolean;
  identityVerified?: boolean;
  propertyVerified?: boolean; // Ownership document verified
  pcVerified?: boolean; // Highest tier on-ground verified

  // Platform Moderation Status
  status: ListingStatus;
  verifiedProperty: boolean; // Admin inspection verified
  featured: boolean; // Promoted by admin
  rejectionReason?: string;
  /** Machine code behind `rejectionReason`, present on rejections made from the audit panel. */
  rejectionReasonCode?: RejectionReasonCode;
  moderatedAt?: string;
  moderatedBy?: string;
  verifiedAt?: string; // Date when property was verified by admin

  /**
   * Active or scheduled take-down. Absent on every listing that has never been
   * suspended, which is why it is optional — records written before this field
   * existed stay valid and read as "never suspended".
   */
  suspension?: ListingSuspension;
  /**
   * Moderation timeline, oldest first. Optional for the same
   * backward-compatibility reason: a listing with no history simply has none.
   */
  auditHistory?: ListingAuditEvent[];

  // Owner Privacy & Contact Controls
  contactHoursStart?: string; // e.g. "09:00"
  contactHoursEnd?: string; // e.g. "20:30"
  contactDays?: string[] | string; // e.g. ["Mon", "Tue"] or "Every day"
  idSkipReason?: string; // Reason given on "Tell us why?" for government ID
  proofSkipReason?: string; // Reason given on "Tell us why?" for address proof
  isBrokerListing?: boolean; // Posted by registered broker/agent
  brokerId?: string; // User ID of the broker
  assignedModeratorId?: string; // ID of verification staff assigned to audit
  assignedModeratorName?: string;
  inquiriesPaused?: boolean; // True if landlord paused new calls/visits
  inquiriesPausedReason?: string; // e.g. "Token advance received", "Under finalization", "Owner traveling"

  // Expiration & Availability
  lastAvailabilityConfirmedAt?: string;
  isAvailable?: boolean;

  // Social & Engagement
  views: number;
  enquiriesCount: number;
  rating: number;
  reviewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Enquiry {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  propertyPrice: number;
  propertyImage?: string;
  
  landlordId: string;
  landlordName: string;
  landlordPhone: string;
  
  senderId?: string;
  senderName: string;
  senderPhone: string;
  senderEmail: string;
  message: string;
  preferredMoveInDate?: string;
  tenantsCount?: number;
  status: "new" | "contacted" | "closed";
  createdAt: string;
}

export interface ViewingRequest {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyLocality: string;
  propertyCity: string;
  propertyRent: number;
  propertyImage?: string;
  
  landlordId: string;
  landlordName: string;
  landlordPhone: string;
  
  tenantId?: string;
  tenantName: string;
  tenantPhone: string;
  tenantEmail?: string;
  
  preferredDate: string; // YYYY-MM-DD
  preferredTimeSlot: "morning" | "afternoon" | "evening";
  timeSlotLabel: string; // e.g. "Morning (10:00 AM - 01:00 PM)"
  numberOfVisitors: number;
  message?: string;
  status: "pending" | "accepted" | "rescheduled" | "declined" | "completed";
  landlordNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: "enquiry" | "viewing" | "moderation_approved" | "moderation_rejected" | "expiration_warning" | "system";
  linkUrl?: string;
  read: boolean;
  createdAt: string;
}

export interface PropertyReport {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  landlordId: string;
  landlordName: string;
  
  reporterName: string;
  reporterPhone: string;
  reporterEmail?: string;
  reasonCategory:
    | "fraudulent"
    | "incorrect_pricing"
    | "already_rented"
    | "fake_photos"
    | "advance_demanded"
    | "duplicate"
    | "other";
  details: string;
  status: "pending" | "investigating" | "resolved" | "dismissed";
  adminNotes?: string;
  actionTaken?: "none" | "listing_removed" | "landlord_suspended" | "details_corrected";
  createdAt: string;
  resolvedAt?: string;
}

export interface AdminStats {
  totalProperties: number;
  activeProperties: number;
  pendingProperties: number;
  rejectedProperties: number;
  suspendedProperties: number;
  rentedProperties: number;
  featuredProperties: number;
  totalUsers: number;
  totalLandlords: number;
  totalCustomers: number;
  verifiedLandlords: number;
  suspendedUsers: number;
  totalEnquiries: number;
  totalViewings?: number;
  totalReports: number;
  pendingReports: number;
  citiesCount: Record<string, number>;
  totalBrokers?: number;
  pendingKycAudits?: number;
  newCallbackRequests?: number;
}

export type CallbackCallTime =
  | "As soon as possible"
  | "Morning 9–12"
  | "Afternoon 12–4"
  | "Evening 4–8:30";

export type CallbackStatus =
  | "new"
  | "handling"
  | "couldnt_reach"
  | "done"
  | "cancelled_by_customer";

export interface CallbackHistoryItem {
  id: string;
  at: string;
  staffName: string | null;
  action: string;
}

export interface CallbackNotes {
  whatTheyWantToDo: string;
  theirRequirement: string;
  problemTheyFace: string;
  whatWeDidNextStep: string;
}

export interface CallbackRequest {
  id: string;
  requestCode: string; // CB-0001, CB-0002 — Admin only, never sent to customer
  userId?: string;
  customerName?: string;
  loggedIn: boolean;
  userRoleLabel?: string; // e.g., "owner" | "renter"
  mobile: string; // 10-digit normalized mobile
  email?: string;
  askedFrom: string; // e.g., "Home" | "Login" | "Create account" | "OTP" | "3/6 · Rent"
  draftListingSummary?: string;
  callTime: CallbackCallTime;
  description?: string;
  status: CallbackStatus;
  triesCount: number;
  handledBy?: string;
  handlingSince?: string;
  notes: CallbackNotes;
  history: CallbackHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface DocumentAccessLog {
  id: string;
  documentId: string;
  accessedBy: string; // userId or adminId
  accessorRole: string; // "owner" | "super_admin" | "verification_staff"
  accessorName: string;
  accessedAt: string; // ISO-8601 UTC
  ipAddress?: string;
  action: "view" | "delete";
}

export interface SearchFilters {
  query?: string;
  city?: string;
  locality?: string;
  propertyType?: string;
  bhk?: string | number;
  bathrooms?: string | number;
  minPrice?: number;
  maxPrice?: number;
  furnishing?: string;
  amenities?: string[];
  parking?: string;
  verifiedOnly?: boolean;
  featuredOnly?: boolean;
  preferredTenants?: string;
  availableWithinDays?: number;
  sortBy?: "price_asc" | "price_desc" | "newest" | "rating" | "area";
}
