"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Eye,
  FileText,
  Home,
  IndianRupee,
  Images,
  MapPin,
  PauseCircle,
  ScrollText,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import type { ListingStatus, Property, User, VerificationDocumentRef } from "@/types";
import { adminVerificationRows } from "@/lib/verification-documents";
import { DocumentPreview } from "@/components/listing/PropertyVerificationStep";
import {
  effectiveListingStatus,
  formatJaipurDate,
  formatJaipurDateTime,
  readAuditHistory,
  resolveSuspensionPhase,
  STATUS_LABELS,
  type DuplicateMatch,
} from "@/lib/listing-moderation";
import { formatFullAddress, formatPhoneNumber, formatPrice } from "@/lib/utils";
import { AmenityChip, AuditCard, FieldGrid, FieldRow, StatusPill } from "./audit/AuditPrimitives";
import PhotoGallery from "./audit/PhotoGallery";
import ActivityTimeline from "./audit/ActivityTimeline";
import DuplicateNotice from "./audit/DuplicateNotice";
import {
  ApproveDialog,
  PermanentDeleteDialog,
  RejectDialog,
  RevokeDialog,
  SuspendDialog,
  type DeletePayload,
  type RejectPayload,
  type SuspendPayload,
} from "./audit/ModerationDialogs";

/**
 * ── ADMIN → PROPERTIES → INSPECT & AUDIT ──
 *
 * Everything a moderator needs to decide on one listing, and nothing that was
 * not actually collected.
 *
 * The governing rule for this panel is that it never invents property data. Every
 * value below is read straight from the stored listing or the owner's account,
 * and an optional field the owner left blank renders a quiet "Not Provided"
 * rather than a plausible-looking guess.
 *
 * Three values are deliberately absent, and their omission is the point: the
 * current owner flow has no control for any of them. `listings/new` seeds them
 * in form state and posts them unchanged, so every listing carries the same
 * value regardless of the property. Showing them — even labelled as defaults —
 * put facts in front of a moderator that no owner ever stated. They belong here
 * only once the owner form actually asks for them.
 *
 * Actions are equally conservative: every button here is a request the server
 * re-authorises and re-validates from the stored record. Hiding a control is a
 * courtesy to the moderator, never a security boundary.
 */

const PARKING_LABELS: Record<string, string> = {
  Bike: "Two-Wheeler / Bike Parking",
  Car: "Covered Car Parking",
  Both: "Both (Car + Bike)",
  None: "Open / None",
};

const TENANT_LABELS: Record<string, string> = {
  Bachelors: "Students / Working Professionals",
  Family: "Family",
  Any: "Anyone (Students / Professionals / Family)",
  "Company Lease": "Corporate / Company Lease",
};

const FURNISHING_LABELS: Record<string, string> = {
  Furnished: "Fully Furnished",
  "Semi-Furnished": "Semi-Furnished",
  Unfurnished: "Unfurnished",
};

/** Maps a stored value through a label table, falling back to the raw value. */
function label(table: Record<string, string>, value?: string | null): string {
  if (!value) return "";
  return table[value] ?? value;
}

/** A stored number, or `null` when the field was never filled in. `0` is a real answer. */
function numberOrNull(value: unknown): number | null {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return value;
}

function floorLabel(floor: unknown, totalFloors: unknown): string {
  const value = numberOrNull(floor);
  if (value === null) return "";
  const total = numberOrNull(totalFloors);
  const base = value === 0 ? "Ground Floor" : `Floor ${value}`;
  return total ? `${base} of ${total}` : base;
}

/** The file name at the end of a stored document URL, for display only. */
function documentName(url?: string | null): string {
  if (!url) return "";
  try {
    const path = new URL(url, "https://vassgo.local").pathname;
    const last = path.split("/").filter(Boolean).pop();
    return last ? decodeURIComponent(last) : "";
  } catch {
    return "";
  }
}

type DocumentVerification = { label: string; tone: "verified" | "review" | "rejected" };

function documentVerification(property: Property): DocumentVerification {
  if (property.propertyVerified || property.verifiedProperty) {
    return { label: "Verified", tone: "verified" };
  }
  if (property.status === "rejected") {
    return { label: "Rejected", tone: "rejected" };
  }
  return { label: "Needs Review", tone: "review" };
}

interface ModerationResponse {
  success?: boolean;
  property?: Property;
  message?: string;
  error?: string;
}

export default function InspectAuditModal({
  property,
  landlord,
  adminFetch,
  showToast,
  onClose,
  onUpdated,
  onDeleted,
}: {
  property: Property;
  /** The owner's account record, when the admin console has already loaded it. */
  landlord?: User;
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  showToast: (text: string, type?: "success" | "error" | "info" | "warning") => void;
  onClose: () => void;
  onUpdated: (property: Property) => void;
  onDeleted: (id: string) => void;
}) {
  const [dialog, setDialog] = useState<
    "none" | "approve" | "reject" | "suspend" | "revoke" | "delete"
  >("none");
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  /*
   * The document the moderator is previewing, if any. A separate piece of
   * state from `dialog`: this one stacks a READ-ONLY viewer over the audit
   * panel, and closing it must return here rather than dismissing both.
   */
  const [previewDoc, setPreviewDoc] = useState<
    { ref: VerificationDocumentRef; title: string } | null
  >(null);
  const previewOpenerRef = useRef<HTMLButtonElement | null>(null);

  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [duplicatesLoading, setDuplicatesLoading] = useState(true);
  const [duplicatesError, setDuplicatesError] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const status = effectiveListingStatus(property);
  const suspensionPhase = resolveSuspensionPhase(property.suspension);
  const history = useMemo(() => readAuditHistory(property), [property]);
  const isSingleRoom = property.propertyType === "Single Room";
  const amenities = Array.isArray(property.amenities) ? property.amenities.filter(Boolean) : [];
  const photos = Array.isArray(property.images) ? property.images : [];
  const doc = documentVerification(property);
  const docName = documentName(property.ownershipDocUrl);
  /*
   * What the owner actually supplied on each of the two verification screens.
   * Derived by the same helper — and therefore the same labels — the owner's
   * own screen uses, so the desk and the landlord can never read a document
   * as two different things.
   */
  const verificationRows = adminVerificationRows(property.verification);
  const documentRefs: Record<string, VerificationDocumentRef | undefined> = {
    identity: property.verification?.identityDoc,
    address: property.verification?.ownershipDoc,
  };

  const openPreview = (slot: string, title: string, button: HTMLButtonElement) => {
    const ref = documentRefs[slot];
    if (!ref) return;
    previewOpenerRef.current = button;
    // The row's own label travels with the document, so the viewer's heading
    // is the same canonical type the moderator just read.
    setPreviewDoc({ ref, title });
  };

  // Returning focus to the button that opened the viewer keeps the audit
  // panel's own tab ring intact once the viewer is gone.
  const closePreview = () => {
    setPreviewDoc(null);
    previewOpenerRef.current?.focus();
    previewOpenerRef.current = null;
  };

  // ── FOCUS MANAGEMENT ──
  // The panel takes focus on open and keeps Tab inside itself, so the admin
  // console behind it is never reachable by keyboard while it is up.
  useBodyScrollLock(true);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    return () => {
      restoreFocusRef.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A dialog stacked on top owns Escape and the tab ring until it closes.
      // The document viewer counts: it brings its own Escape handler, and
      // without this the same keypress would close the audit panel underneath
      // it as well.
      if (dialog !== "none" || previewDoc) return;

      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])"
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dialog, previewDoc, onClose]);

  // ── DUPLICATE CHECK ──
  // Matched on the server so the browser never needs the catalogue to do it.
  useEffect(() => {
    let cancelled = false;
    setDuplicatesLoading(true);
    setDuplicatesError(null);

    adminFetch(`/api/admin/properties/${property.id}/duplicates`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setDuplicatesError(data.error || "Duplicate check unavailable.");
          return;
        }
        setDuplicates(Array.isArray(data.matches) ? data.matches : []);
      })
      .catch(() => {
        if (!cancelled) setDuplicatesError("Duplicate check could not be reached.");
      })
      .finally(() => {
        if (!cancelled) setDuplicatesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [adminFetch, property.id]);

  // ── MODERATION ──
  const moderate = useCallback(
    async (action: string, payload: Record<string, unknown>, closeOnSuccess: boolean) => {
      setBusy(true);
      setServerError(null);
      try {
        const res = await adminFetch(`/api/properties/${property.id}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...payload }),
        });
        const data: ModerationResponse = await res.json().catch(() => ({}));

        if (!res.ok || !data.success || !data.property) {
          const message = data.error || "We couldn't update this listing. Please try again.";
          setServerError(message);
          showToast(message, "error");
          return;
        }

        onUpdated(data.property);
        showToast(data.message || "Listing updated", "success");
        setDialog("none");
        if (closeOnSuccess) onClose();
      } catch {
        const message = "We couldn't reach Property Clinic. Please check your connection and try again.";
        setServerError(message);
        showToast(message, "error");
      } finally {
        setBusy(false);
      }
    },
    [adminFetch, onClose, onUpdated, property.id, showToast]
  );

  const handleDelete = useCallback(
    async (payload: DeletePayload) => {
      setBusy(true);
      setServerError(null);
      try {
        const res = await adminFetch(`/api/properties/${property.id}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data: ModerationResponse = await res.json().catch(() => ({}));

        if (!res.ok || !data.success) {
          const message = data.error || "We couldn't delete this listing. Please try again.";
          setServerError(message);
          showToast(message, "error");
          return;
        }

        onDeleted(property.id);
        showToast(data.message || "Listing permanently deleted", "info");
        setDialog("none");
        onClose();
      } catch {
        const message = "We couldn't reach Property Clinic. Please check your connection and try again.";
        setServerError(message);
        showToast(message, "error");
      } finally {
        setBusy(false);
      }
    },
    [adminFetch, onClose, onDeleted, property.id, showToast]
  );

  const openDialog = (next: typeof dialog) => {
    setServerError(null);
    setDialog(next);
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 lg:p-6">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspect-audit-title"
        className="w-full max-w-6xl h-[95vh] sm:h-auto sm:max-h-[92vh] flex flex-col bg-[#F5FAFB] border-t sm:border border-[#CCE2E5] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
      >
        {/* ── STICKY HEADER ── */}
        <header className="shrink-0 bg-white border-b border-[#D5E7E9] px-4 sm:px-6 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusPill status={status} size="md" />
                {property.featured && (
                  <span className="badge-gold text-[10px]">
                    <Sparkles size={10} aria-hidden="true" /> Featured
                  </span>
                )}
              </div>
              <h2
                id="inspect-audit-title"
                className="mt-1.5 font-black text-[15px] sm:text-lg text-[#262A2B] leading-snug break-words"
              >
                {property.title}
              </h2>
              <p className="mt-0.5 text-[11px] font-bold text-[#616D6E] break-all">
                Listing ID {property.id} · Submitted {formatJaipurDate(property.createdAt)}
              </p>
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-[#EFF7F8] text-[#485051] hover:bg-[#E2F1F3] flex items-center justify-center shrink-0 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0]"
              aria-label="Close Inspect and Review panel"
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* ── SCROLLING BODY ── */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          <DuplicateNotice
            matches={duplicates}
            loading={duplicatesLoading}
            error={duplicatesError}
          />

          {property.suspension && suspensionPhase !== "none" && (
            <SuspensionBanner property={property} phase={suspensionPhase} />
          )}

          {status === "rejected" && property.rejectionReason && (
            <div className="rounded-2xl bg-[#EAF6F7] border border-[#B8DCE0] px-4 py-3">
              <p className="text-[11px] font-black uppercase tracking-wide text-[#2B6E76]">
                Feedback sent to the owner
              </p>
              <p className="mt-1 text-[12px] font-semibold text-[#2B6E76] whitespace-pre-line break-words">
                {property.rejectionReason}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            {/* ── LEFT COLUMN ── */}
            <div className="space-y-4 min-w-0">
              {/* A. Overview — a compact glance. The structured values live in
                  Specifications below, so the two do not restate each other. */}
              <AuditCard title="Property Overview" icon={Home}>
                <div className="flex flex-wrap gap-2">
                  <OverviewChip label="Type" value={property.propertyType} />
                  <OverviewChip
                    label={isSingleRoom ? "Configuration" : "BHK"}
                    value={
                      isSingleRoom ? "Single Room" : property.bhkLabel || `${property.bhk} BHK`
                    }
                  />
                  <OverviewChip
                    label="Furnishing"
                    value={label(FURNISHING_LABELS, property.furnishing)}
                  />
                  <OverviewChip label="Rent" value={`${formatPrice(property.rent)}/mo`} />
                  <OverviewChip
                    label="Available from"
                    value={property.availableFrom ? formatJaipurDate(property.availableFrom) : ""}
                  />
                  <OverviewChip label="Photos" value={String(photos.length)} />
                </div>
              </AuditCard>

              {/* B. Complete Address */}
              <AuditCard title="Complete Address" icon={MapPin}>
                <FieldGrid>
                  <FieldRow label="City" value={property.city} />
                  <FieldRow label="Locality" value={property.locality} />
                  <FieldRow label="PIN Code" value={property.pincode} />
                  <FieldRow label="Prominent Landmark" value={property.landmark} />
                  <FieldRow label="Full Address" value={formatFullAddress(property)} wide />
                </FieldGrid>
              </AuditCard>

              {/* C. Specifications */}
              <AuditCard title="Property Specifications" icon={Building2}>
                <FieldGrid>
                  <FieldRow label="Property Type" value={property.propertyType} />
                  <FieldRow
                    label="BHK Configuration"
                    value={isSingleRoom ? "Single Room" : property.bhkLabel || `${property.bhk} BHK`}
                  />
                  <FieldRow label="Bathrooms" value={numberOrNull(property.bathrooms)} />
                  <FieldRow
                    label={isSingleRoom ? "Room Area" : "Carpet Area"}
                    value={
                      numberOrNull(property.carpetArea)
                        ? `${property.carpetArea} sq.ft`
                        : null
                    }
                  />
                  <FieldRow
                    label={isSingleRoom ? "Room Floor" : "Property Floor"}
                    value={floorLabel(property.floor, property.totalFloors)}
                  />
                  <FieldRow
                    label="Total Building Floors"
                    value={numberOrNull(property.totalFloors)}
                  />
                  <FieldRow
                    label="Furnishing Status"
                    value={label(FURNISHING_LABELS, property.furnishing)}
                  />
                  <FieldRow
                    label="Parking Available"
                    value={label(PARKING_LABELS, property.parking)}
                  />
                  <FieldRow
                    label="Preferred Tenants"
                    value={label(TENANT_LABELS, property.preferredTenants)}
                    wide
                  />
                </FieldGrid>
              </AuditCard>

              {/* D. Selected Amenities — only what the owner actually ticked. */}
              <AuditCard title={`Selected Amenities (${amenities.length})`} icon={CheckCircle2}>
                {amenities.length === 0 ? (
                  <p className="text-[12px] font-semibold text-[#616D6E]">No amenities selected</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {amenities.map((amenity) => (
                      <AmenityChip key={amenity} label={amenity} />
                    ))}
                  </div>
                )}
              </AuditCard>
            </div>

            {/* ── RIGHT COLUMN ── */}
            <div className="space-y-4 min-w-0">
              {/* E. Photos */}
              <AuditCard title={`Property Photos (${photos.length})`} icon={Images}>
                <PhotoGallery images={photos} />
              </AuditCard>

              {/* F. Rent, Deposit & Move-in Terms */}
              <AuditCard title="Rent, Deposit & Move-in Terms" icon={IndianRupee}>
                <FieldGrid>
                  <FieldRow label="Monthly Rent" value={formatPrice(property.rent)} />
                  <FieldRow
                    label="Security Deposit"
                    value={
                      numberOrNull(property.deposit) === null
                        ? null
                        : formatPrice(property.deposit)
                    }
                  />
                  <FieldRow
                    label="Maintenance Charges"
                    value={
                      numberOrNull(property.maintenanceCharges) === null
                        ? null
                        : property.maintenanceCharges === 0
                        ? "None"
                        : `${formatPrice(property.maintenanceCharges as number)}/mo`
                    }
                  />
                  {/* The owner picks a policy, not an amount. The stored sentence is
                      shown verbatim and never converted into a number. */}
                  <FieldRow
                    label="Water Bill / Supply Charges"
                    value={property.waterCharges}
                    wide
                  />
                  <FieldRow
                    label="Electricity Bill Charges"
                    value={property.electricityCharges}
                    wide
                  />
                  <FieldRow
                    label="Available From"
                    value={property.availableFrom ? formatJaipurDate(property.availableFrom) : null}
                    wide
                  />
                </FieldGrid>
              </AuditCard>

              {/* H. Landlord & Document Verification */}
              <AuditCard title="Landlord & Document Verification" icon={UserRound}>
                <FieldGrid>
                  <FieldRow label="Landlord Name" value={property.landlordName} />
                  <FieldRow
                    label="Mobile Number"
                    value={
                      property.landlordPhone ? formatPhoneNumber(property.landlordPhone) : null
                    }
                  />
                  <FieldRow
                    label="Phone Verification"
                    value={
                      (landlord?.phoneVerified ?? property.phoneVerified) ? (
                        <span className="inline-flex items-center gap-1 text-[#222626]">
                          <BadgeCheck size={13} aria-hidden="true" /> Verified
                        </span>
                      ) : (
                        "Not verified"
                      )
                    }
                  />
                  {(landlord?.email || property.landlordEmail) && (
                    <FieldRow
                      label="Email"
                      value={landlord?.email || property.landlordEmail}
                    />
                  )}
                </FieldGrid>

                <div className="mt-4 pt-4 border-t border-[#D5E7E9]">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <p className="text-[11px] font-black uppercase tracking-wide text-[#616D6E]">
                      Verification Documents
                    </p>
                    {/* Unchanged, and deliberately: this pill reads the
                        listing's moderation status and nothing else. No
                        document and no reason below can move it — approving a
                        listing stays a decision a moderator makes. */}
                    <DocumentStatusPill verification={doc} />
                  </div>

                  <div className="mt-2 space-y-2.5">
                    {verificationRows.map((row) => (
                      <div key={row.slot} className="min-w-0">
                        <p className="text-[11px] font-black uppercase tracking-wide text-[#616D6E]">
                          {row.heading}
                        </p>

                        {row.state === "uploaded" && (
                          <>
                            {/* The type the owner selected — never the
                                filename, and never a guess at what the file
                                contains. */}
                            <p className="mt-0.5 text-[13px] font-bold text-[#262A2B]">
                              {row.typeLabel || "Document uploaded"}
                            </p>
                            {/* The owner's own filename, directly under the
                                type. Rendered as text, never as markup, and
                                allowed to wrap: a Devanagari or accented name
                                must stay readable. A document stored before
                                readable names existed shows a neutral line
                                rather than a guess. */}
                            <p className="mt-0.5 text-[12px] font-semibold text-[#616D6E] break-words">
                              {row.fileName || "Filename not recorded"}
                            </p>
                            {/* Opens the private bytes through the authorised
                                endpoint. There is no href, no public URL and
                                nothing reusable outside this session. */}
                            <button
                              type="button"
                              // The viewer opens under the same filename the
                              // row shows, falling back to the type when a
                              // legacy document has no recorded name.
                              onClick={(event) =>
                                openPreview(row.slot, row.fileName || row.typeLabel, event.currentTarget)
                              }
                              className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white text-[12px] font-black transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#262A2B]"
                            >
                              <Eye size={14} aria-hidden="true" /> View document
                            </button>
                          </>
                        )}

                        {row.state === "explained" && (
                          <>
                            <p className="mt-0.5 text-[13px] font-bold text-[#262A2B]">
                              Not uploaded &middot; {row.reasonLabel}
                            </p>
                            {/* Only when the owner actually wrote one.
                                Rendered as text, never as markup. */}
                            {row.reasonDetail && (
                              <p className="mt-0.5 text-[12px] font-semibold text-[#616D6E] whitespace-pre-line break-words">
                                {row.reasonDetail}
                              </p>
                            )}
                          </>
                        )}

                        {row.state === "absent" && (
                          <p className="mt-0.5 text-[13px] font-bold text-[#262A2B]">Not provided</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Records filed before private storage existed carry a
                      public ownership-document URL. Shown only when one is
                      actually there, exactly as it always was — no old record
                      is relabelled, and no private document is ever given a
                      link like this. */}
                  {property.ownershipDocUrl && (
                    <div className="mt-3 pt-3 border-t border-[#D5E7E9] min-w-0">
                      <p className="text-[11px] font-black uppercase tracking-wide text-[#616D6E]">
                        Legacy Ownership Document
                      </p>
                      <p className="mt-0.5 text-[13px] font-bold text-[#262A2B] break-all">
                        {docName || "Ownership document"}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#616D6E]">
                        Submitted with the listing on {formatJaipurDate(property.createdAt)}
                      </p>
                      <a
                        href={property.ownershipDocUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white text-[12px] font-black transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#262A2B]"
                      >
                        <FileText size={14} aria-hidden="true" /> Open Document
                      </a>
                    </div>
                  )}
                </div>
              </AuditCard>
            </div>
          </div>

          {/* G. Description — full width below both columns: owner prose reads
              badly in a narrow measure, and it keeps the two columns balanced. */}
          <AuditCard title="Property Description & Special Highlights" icon={ScrollText}>
            {property.description && property.description.trim() ? (
              // Rendered as text, never as markup: React escapes the value and
              // `whitespace-pre-line` preserves the owner's line breaks.
              <p className="text-[13px] font-medium text-[#262A2B] leading-relaxed whitespace-pre-line break-words max-w-[85ch]">
                {property.description}
              </p>
            ) : (
              <p className="text-[12px] font-semibold text-[#A08D80] italic">
                The owner did not write a description.
              </p>
            )}
          </AuditCard>

          {/* J. Activity history — last thing before the action footer. */}
          <ActivityTimeline events={history} />
        </div>

        {/* ── STICKY FOOTER ── */}
        <footer className="shrink-0 bg-white border-t border-[#D5E7E9] px-4 sm:px-6 py-3.5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => openDialog("delete")}
              className="inline-flex items-center gap-1.5 text-[12px] font-black text-[#A32A12] hover:text-[#2B6E76] hover:underline transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A32A12] rounded-lg px-1 py-1"
            >
              <Trash2 size={14} aria-hidden="true" /> Delete Permanently
            </button>

            <div className="flex items-center gap-2.5 flex-wrap justify-end">
              <FooterActions
                status={status}
                hasSuspension={Boolean(property.suspension)}
                busy={busy}
                onReject={() => openDialog("reject")}
                onApprove={() => openDialog("approve")}
                onSuspend={() => openDialog("suspend")}
                onRevoke={() => openDialog("revoke")}
              />
            </div>
          </div>
        </footer>
      </div>

      {dialog === "approve" && (
        <ApproveDialog
          title={property.title}
          busy={busy}
          onCancel={() => setDialog("none")}
          onConfirm={() => moderate("approve", {}, false)}
        />
      )}

      {dialog === "reject" && (
        <RejectDialog
          busy={busy}
          serverError={serverError}
          onCancel={() => setDialog("none")}
          onConfirm={(payload: RejectPayload) => moderate("reject", { ...payload }, false)}
        />
      )}

      {dialog === "suspend" && (
        <SuspendDialog
          busy={busy}
          serverError={serverError}
          onCancel={() => setDialog("none")}
          onConfirm={(payload: SuspendPayload) => moderate("suspend", { ...payload }, false)}
          onRequestPermanentDelete={() => openDialog("delete")}
        />
      )}

      {dialog === "revoke" && (
        <RevokeDialog
          restoreLabel={
            STATUS_LABELS[property.suspension?.restoreStatus ?? "approved"] ?? "Approved"
          }
          busy={busy}
          serverError={serverError}
          onCancel={() => setDialog("none")}
          onConfirm={(note) => moderate("revoke_suspension", { description: note }, false)}
        />
      )}

      {dialog === "delete" && (
        <PermanentDeleteDialog
          title={property.title}
          busy={busy}
          serverError={serverError}
          onCancel={() => setDialog("none")}
          onConfirm={handleDelete}
        />
      )}

      {/* The same viewer the owner sees, reading the same private endpoint —
          only the credential differs, and `adminFetch` supplies it, so the
          admin token is looked up in exactly one place. Closing returns to
          this panel rather than dismissing it. */}
      {previewDoc && (
        <DocumentPreview
          document={previewDoc.ref}
          title={previewDoc.title}
          fetchDocument={(url) => adminFetch(url, { cache: "no-store" })}
          onClose={closePreview}
        />
      )}
    </div>
  );
}

function OverviewChip({ label: chipLabel, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex flex-col px-3 py-1.5 rounded-xl bg-[#EFF7F8] border border-[#CCE2E5]">
      <span className="text-[9px] font-black uppercase tracking-wide text-[#616D6E]">
        {chipLabel}
      </span>
      <span className={`text-[12px] font-black ${value ? "text-[#262A2B]" : "text-[#A08D80] italic"}`}>
        {value || "Not Provided"}
      </span>
    </span>
  );
}

function DocumentStatusPill({ verification }: { verification: DocumentVerification }) {
  const tones = {
    verified: "bg-[#EAF6F7] text-[#222626] border-[#A8D6DB]",
    review: "bg-[#EFF7F8] text-[#925408] border-[#B8DCE0]",
    rejected: "bg-[#EAF6F7] text-[#2B6E76] border-[#B8DCE0]",
  } as const;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-black whitespace-nowrap ${
        tones[verification.tone]
      }`}
    >
      {verification.label}
    </span>
  );
}

/** Current suspension window, shown whenever one is scheduled or in force. */
function SuspensionBanner({
  property,
  phase,
}: {
  property: Property;
  phase: ReturnType<typeof resolveSuspensionPhase>;
}) {
  const suspension = property.suspension;
  if (!suspension) return null;

  const scheduled = phase === "scheduled";

  return (
    <div className="rounded-2xl bg-[#F4E9F1] border border-[#DCC0D0] px-4 py-3.5">
      <div className="flex items-start gap-2.5">
        <PauseCircle size={16} className="text-[#6B2145] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-black text-[#6B2145]">
            {scheduled ? "Suspension scheduled" : "Listing suspended"}
          </p>

          <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
            <div>
              <dt className="text-[10px] font-black uppercase tracking-wide text-[#6B2145]/70">
                Suspended From
              </dt>
              <dd className="text-[12px] font-bold text-[#6B2145]">
                {formatJaipurDateTime(suspension.from)} IST
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-black uppercase tracking-wide text-[#6B2145]/70">
                Suspended Until
              </dt>
              <dd className="text-[12px] font-bold text-[#6B2145]">
                {suspension.until
                  ? `${formatJaipurDateTime(suspension.until)} IST`
                  : "Until Further Notice"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-black uppercase tracking-wide text-[#6B2145]/70">
                Reason
              </dt>
              <dd className="text-[12px] font-bold text-[#6B2145]">{suspension.reasonLabel}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-black uppercase tracking-wide text-[#6B2145]/70">
                Actioned By
              </dt>
              <dd className="text-[12px] font-bold text-[#6B2145] break-words">
                {suspension.suspendedBy} · {formatJaipurDateTime(suspension.suspendedAt)} IST
              </dd>
            </div>
          </dl>

          <p className="mt-2 text-[12px] font-semibold text-[#6B2145] whitespace-pre-line break-words">
            {suspension.description}
          </p>

          {suspension.until && (
            <p className="mt-2 text-[11px] font-semibold text-[#6B2145]/80">
              The listing is restored automatically once this window ends — no further action
              needed.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The footer buttons for the listing's current status.
 *
 * "Approved" is rendered as a status indicator rather than a button: a live
 * listing has nothing left to approve, and offering the action again would only
 * let a moderator write a duplicate audit entry.
 */
function FooterActions({
  status,
  hasSuspension,
  busy,
  onReject,
  onApprove,
  onSuspend,
  onRevoke,
}: {
  status: ListingStatus;
  hasSuspension: boolean;
  busy: boolean;
  onReject: () => void;
  onApprove: () => void;
  onSuspend: () => void;
  onRevoke: () => void;
}) {
  const secondary =
    "px-4 py-2.5 rounded-xl bg-white border-2 border-[#CCE2E5] text-[#262A2B] text-[12px] font-black hover:bg-[#EFF7F8] hover:border-[#51A7B0] transition disabled:opacity-55 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0]";
  const danger =
    "px-4 py-2.5 rounded-xl bg-[#EAF6F7] border-2 border-[#B8DCE0] text-[#2B6E76] text-[12px] font-black hover:bg-[#FBE0D7] transition disabled:opacity-55 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A32A12]";
  const approve =
    "px-5 py-2.5 rounded-xl bg-[#343434] hover:bg-[#222626] text-white text-[12px] font-black transition disabled:opacity-55 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#262A2B]";

  if (status === "suspended") {
    return (
      <>
        <StatusIndicator tone="suspended" label="Suspended" />
        <button type="button" onClick={onRevoke} disabled={busy} className={approve}>
          Revoke Suspension
        </button>
      </>
    );
  }

  if (status === "approved" || status === "rented") {
    return (
      <>
        {hasSuspension && (
          <button type="button" onClick={onRevoke} disabled={busy} className={secondary}>
            Cancel Scheduled Suspension
          </button>
        )}
        <button type="button" onClick={onSuspend} disabled={busy} className={danger}>
          Suspend Listing
        </button>
        <StatusIndicator
          tone={status === "approved" ? "approved" : "neutral"}
          label={status === "approved" ? "Approved" : "Rented"}
        />
      </>
    );
  }

  if (status === "rejected") {
    return (
      <>
        <StatusIndicator tone="rejected" label="Rejected" />
        <button type="button" onClick={onApprove} disabled={busy} className={approve}>
          Approve Listing Live
        </button>
      </>
    );
  }

  if (status === "inactive") {
    return (
      <>
        <StatusIndicator tone="neutral" label="Inactive" />
        <button type="button" onClick={onApprove} disabled={busy} className={approve}>
          Approve Listing Live
        </button>
      </>
    );
  }

  // Pending
  return (
    <>
      <button type="button" onClick={onReject} disabled={busy} className={danger}>
        Reject with Feedback
      </button>
      <button type="button" onClick={onApprove} disabled={busy} className={approve}>
        Approve Listing Live
      </button>
    </>
  );
}

function StatusIndicator({
  tone,
  label: text,
}: {
  tone: "approved" | "rejected" | "suspended" | "neutral";
  label: string;
}) {
  const tones = {
    approved: "bg-[#EAF6F7] text-[#222626] border-[#A8D6DB]",
    rejected: "bg-[#EAF6F7] text-[#2B6E76] border-[#B8DCE0]",
    suspended: "bg-[#F4E9F1] text-[#6B2145] border-[#DCC0D0]",
    neutral: "bg-[#EFF7F8] text-[#485051] border-[#CCE2E5]",
  } as const;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border-2 text-[12px] font-black ${tones[tone]}`}
    >
      {tone === "approved" && <CheckCircle2 size={14} aria-hidden="true" />}
      {text}
    </span>
  );
}
