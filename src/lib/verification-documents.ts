/**
 * Shared rules for the listing wizard's Step 5 verification documents.
 *
 * Imported by BOTH the browser (the Step 5 UI) and the server (the upload,
 * retrieval and listing-submission routes), so the two can never disagree
 * about which documents are acceptable or when the step is complete. It
 * deliberately contains no Node built-ins: the private byte store lives in
 * `verification-document-store.ts`, which is server-only.
 */
import type { PropertyVerification, VerificationDocumentRef } from "@/types";

/** Largest verification document accepted, matching the UI's "Max 10 MB". */
export const VERIFICATION_MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * Verification proofs are far narrower than property photos: PDF, JPG and PNG
 * only. WEBP, GIF and SVG are excluded — SVG in particular is an active
 * document format and must never be served back from a document endpoint.
 */
export const VERIFICATION_ALLOWED_MIME_TYPES: readonly string[] = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

export const VERIFICATION_ALLOWED_EXTENSIONS: readonly string[] = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
];

/** Accepted by the `<input type="file">` picker on Step 5. */
export const VERIFICATION_FILE_ACCEPT =
  ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

export interface VerificationOption {
  id: string;
  label: string;
}

export const IDENTITY_DOCUMENT_OPTIONS: readonly VerificationOption[] = [
  { id: "aadhaar", label: "Aadhaar / Masked Aadhaar" },
  { id: "voter_id", label: "Voter ID" },
  { id: "driving_licence", label: "Driving licence" },
  { id: "other", label: "Other government ID" },
];

/**
 * Address-proof options.
 *
 * The stored field is still `ownershipDocType`: the ids below are what past
 * listings already hold, and renaming them would orphan every existing record.
 * Only the labels changed, to describe ADDRESS verification rather than
 * ownership. Ownership rules elsewhere are untouched.
 */
export const OWNERSHIP_DOCUMENT_OPTIONS: readonly VerificationOption[] = [
  { id: "electricity_water_bill", label: "Electricity or water bill" },
  { id: "property_tax_receipt", label: "Property tax receipt" },
  { id: "registry_sale_deed", label: "Sale deed / registry" },
  { id: "other", label: "Other address proof" },
];

/**
 * Ids no longer offered, but still accepted so stored listings keep their
 * value. `allotment_letter` was an option before the address-proof wording;
 * dropping it from validation would blank it on the next save.
 */
export const LEGACY_OWNERSHIP_OPTION_IDS: readonly string[] = ["allotment_letter"];

/**
 * Why an owner chose not to upload a document.
 *
 * Recorded only on the path where no document is attached, and only ever a
 * note for the moderation desk: a reason is NOT a proof, and nothing in this
 * file or the UI treats a stored reason as verification of anything.
 *
 * The two lists share their ids on purpose — the difference is only which
 * document the sentence names — so one stored id reads the same either side
 * and the moderation desk sees one vocabulary rather than two.
 */
export const IDENTITY_SKIP_REASON_OPTIONS: readonly VerificationOption[] = [
  { id: "privacy_concern", label: "Privacy concern" },
  { id: "not_available_now", label: "ID not available right now" },
  { id: "no_suitable_document", label: "I don't have a suitable ID" },
  { id: "upload_trouble", label: "Having trouble uploading" },
  { id: "other", label: "Other" },
];

export const ADDRESS_SKIP_REASON_OPTIONS: readonly VerificationOption[] = [
  { id: "privacy_concern", label: "Privacy concern" },
  { id: "not_available_now", label: "Document not available right now" },
  { id: "no_suitable_document", label: "I don't have a suitable address proof" },
  { id: "upload_trouble", label: "Having trouble uploading" },
  { id: "other", label: "Other" },
];

/** The reason id that reveals the optional "Details" field. */
export const OTHER_SKIP_REASON_ID = "other";

export function resolveIdentitySkipReasonId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/[\u2018\u2019]/g, "'").toLowerCase();
  if (!cleaned) return "";
  const match = IDENTITY_SKIP_REASON_OPTIONS.find(
    (o) => o.id === cleaned || o.label.toLowerCase() === cleaned
  );
  return match ? match.id : "";
}

export function resolveAddressSkipReasonId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/[\u2018\u2019]/g, "'").toLowerCase();
  if (!cleaned) return "";
  const match = ADDRESS_SKIP_REASON_OPTIONS.find(
    (o) => o.id === cleaned || o.label.toLowerCase() === cleaned
  );
  return match ? match.id : "";
}

export function isIdentitySkipReason(id: unknown): boolean {
  return IDENTITY_SKIP_REASON_OPTIONS.some((o) => o.id === id);
}

export function isAddressSkipReason(id: unknown): boolean {
  return ADDRESS_SKIP_REASON_OPTIONS.some((o) => o.id === id);
}

/** Human label for a stored identity reason id, or "" when it is not one. */
export function labelForIdentitySkipReason(id: unknown): string {
  return IDENTITY_SKIP_REASON_OPTIONS.find((o) => o.id === id)?.label || "";
}

/** Human label for a stored address reason id, or "" when it is not one. */
export function labelForAddressSkipReason(id: unknown): string {
  return ADDRESS_SKIP_REASON_OPTIONS.find((o) => o.id === id)?.label || "";
}

/** Human label for a stored identity id, or "" when it is not one. */
export function labelForIdentityOption(id: unknown): string {
  return IDENTITY_DOCUMENT_OPTIONS.find((o) => o.id === id)?.label || "";
}

/** Human label for a stored address-proof id, including retired ones. */
export function labelForOwnershipOption(id: unknown): string {
  const current = OWNERSHIP_DOCUMENT_OPTIONS.find((o) => o.id === id)?.label;
  if (current) return current;
  return id === "allotment_letter" ? "Allotment letter" : "";
}

/** The option id that reveals the free-text "document name" field. */
export const OTHER_DOCUMENT_OPTION_ID = "other";

/** Every inline message Step 5 can show, in one place so copy cannot drift. */
export const VERIFICATION_MESSAGES = {
  identityTypeMissing: "Select one ID document.",
  identityDocMissing: "Upload your ID proof to continue.",
  ownershipTypeMissing: "Select one ownership document.",
  ownershipDocMissing: "Upload your ownership proof to continue.",
  documentNameMissing: "Enter the document name.",
  unsupportedType: "File not uploaded. Use PDF, JPG or PNG.",
  fileTooLarge: "File is larger than 10 MB. Choose a smaller file.",
  propertyNameMissing: "Select whose name the property is in.",
  // Neutral by design: continuing without a document is a supported choice,
  // so the sentence asks for the missing answer and nothing more.
  identityReasonMissing: "Select one reason to continue.",
  addressReasonMissing: "Select one reason to continue.",
  // Already the wording the delete endpoint returns; named here so the client
  // and the route share one source of truth instead of two literals.
  documentDeleteFailed: "We couldn't remove your document right now. Please try again.",
} as const;

/**
 * What a client should do with its slot after asking the server to delete a
 * document.
 *
 * Extracted as a pure function so the rule can be asserted directly, without a
 * browser: the component only renders the outcome this returns.
 */
export type DocumentDeletionOutcome = "cleared" | "kept";

export interface DocumentDeletionDecision {
  outcome: DocumentDeletionOutcome;
  /** Neutral message to show when the document is kept. */
  message: string | null;
}

/**
 * One rule, deliberately: a 2xx response carrying exactly `success: true` is
 * the ONLY thing that clears the slot. Every other outcome keeps it.
 *
 * The single-rule shape is a security property, not tidiness. The delete
 * endpoint answers 404 for a document that does not exist AND for one that
 * belongs to someone else, precisely so a caller cannot probe which is which.
 * A client that read 404 as "already gone" would therefore render a REFUSED
 * cross-owner deletion as a successful one — showing the card disappear while
 * the owner's document sits untouched in the private store. So 404 is kept,
 * along with 400, 401, 403, every 5xx (including the 502 for an unconfirmed
 * removal), a malformed or absent 2xx body, and a network failure, which
 * reaches here as `status` 0.
 *
 * The consequence is accepted: if a successful deletion's response is lost in
 * transit, the card stays until the owner presses Delete again and gets a
 * definite answer. A visible, retryable card is the safe failure — the unsafe
 * one is a card that vanishes when nothing was deleted.
 *
 * The message never carries provider text: it is either the endpoint's own
 * neutral sentence or the shared constant above.
 */
export function resolveDocumentDeletion(
  status: number,
  body: unknown
): DocumentDeletionDecision {
  const payload =
    body && typeof body === "object" ? (body as Record<string, unknown>) : null;

  if (status >= 200 && status < 300 && payload?.success === true) {
    return { outcome: "cleared", message: null };
  }

  const serverMessage =
    typeof payload?.error === "string" && payload.error ? payload.error : null;

  return {
    outcome: "kept",
    message: serverMessage || VERIFICATION_MESSAGES.documentDeleteFailed,
  };
}

/** The three slots a Step 5 document can occupy. */
export type VerificationSlot = "identity" | "ownership" | "authorisation";

export const VERIFICATION_SLOTS: readonly VerificationSlot[] = [
  "identity",
  "ownership",
  "authorisation",
];

export function isVerificationSlot(value: unknown): value is VerificationSlot {
  return typeof value === "string" && (VERIFICATION_SLOTS as readonly string[]).includes(value);
}

export function isIdentityOption(id: unknown): boolean {
  return IDENTITY_DOCUMENT_OPTIONS.some((o) => o.id === id);
}

export function isOwnershipOption(id: unknown): boolean {
  if (OWNERSHIP_DOCUMENT_OPTIONS.some((o) => o.id === id)) return true;
  // A retired id stays valid so an existing listing is not blanked on save.
  return typeof id === "string" && LEGACY_OWNERSHIP_OPTION_IDS.includes(id);
}

/** Document ids are exactly 32 lowercase hex characters — nothing else. */
export const VERIFICATION_DOCUMENT_ID_PATTERN = /^[0-9a-f]{32}$/;

/**
 * Guards every path built from a caller-supplied id. A value that is not a
 * bare 32-hex string can never reach the filesystem, so `..`, absolute paths
 * and null bytes are rejected before any lookup happens.
 */
export function isVerificationDocumentId(value: unknown): value is string {
  return typeof value === "string" && VERIFICATION_DOCUMENT_ID_PATTERN.test(value);
}

/**
 * Reduces an uploaded filename to something safe to store and echo back.
 *
 * Directory components, control characters and anything outside a small
 * allowlist are dropped, so the value can never be used as a path and never
 * lands in HTML as markup. The result is display metadata only — it is never
 * part of the storage path.
 */
export function sanitiseDocumentDisplayName(rawName: unknown): string {
  const raw = typeof rawName === "string" ? rawName : "";
  // Take the last path segment for both POSIX and Windows separators.
  const base = raw.split(/[\\/]/).pop() || "";
  const cleaned = base
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[^A-Za-z0-9._ ()-]/g, "_")
    .replace(/\s+/g, " ")
    .replace(/^[._ ]+/, "")
    .trim();

  if (!cleaned) return "document";
  return cleaned.length > 80 ? cleaned.slice(0, 80) : cleaned;
}

/**
 * Longest storage filename component, in BYTES.
 *
 * Bytes, not characters: one Devanagari character is three UTF-8 bytes, and
 * object stores and filesystems limit the encoded length. A generous cap that
 * still leaves room for the id prefix and the extension.
 */
export const MAX_STORAGE_FILENAME_BYTES = 100;

/*
 * `TextEncoder`, not `Buffer`: this module is imported by the browser as well
 * as the server, and deliberately uses no Node built-in.
 */
const UTF8 = new TextEncoder();

/** UTF-8 byte length of a string, in both runtimes. */
function utf8Length(value: string): number {
  return UTF8.encode(value).length;
}

/** Truncates to a byte budget without splitting a multi-byte character. */
function truncateUtf8(value: string, maxBytes: number): string {
  if (utf8Length(value) <= maxBytes) return value;
  let out = "";
  let used = 0;
  // Iterating the string yields whole code points, so a surrogate pair is
  // never cut in half.
  for (const char of value) {
    const size = utf8Length(char);
    if (used + size > maxBytes) break;
    out += char;
    used += size;
  }
  return out;
}

/**
 * The owner's own filename, made safe to use as the last component of a
 * storage key — and readable when they see it again.
 *
 * `sanitiseDocumentDisplayName` below cannot do this job: it replaces every
 * character outside `[A-Za-z0-9._ ()-]`, so "आधार.pdf" collapses to "pdf" and
 * "café.png" to "caf_.png". That is the right rule for an HTTP header value,
 * and the wrong one for a name a landlord in Jaipur has to recognise.
 *
 * So this keeps letters from every script and removes only what is actually
 * dangerous or awkward in a key:
 *
 *   - directory components, for both POSIX and Windows separators;
 *   - runs of dots, which is what makes `..` traversal impossible;
 *   - control characters and Unicode line/paragraph separators;
 *   - the ASCII punctuation that object stores and URLs handle badly.
 *
 * The result is NFC-normalised so the same name always yields the same key,
 * capped by UTF-8 length, and always carries the extension the verified
 * content type implies — a name is never allowed to disagree with the bytes.
 */
export function safeStorageFilename(rawName: unknown, mimeType: string): string {
  const extension = extensionForMimeType(mimeType);
  const raw = typeof rawName === "string" ? rawName : "";

  let base = (raw.split(/[\\/]/).pop() || "").normalize("NFC");

  base = base
    /*
     * Everything invisible. Control characters (Cc), Unicode FORMAT
     * characters (Cf) and the line/paragraph separators (Zl, Zp).
     *
     * Cf is the one that matters here. It covers the bidi overrides and
     * isolates — U+202D, U+202E, U+2066–U+2069 — which are what turn
     * "invoice<RLO>fdp.exe" into something a moderator reads as
     * "invoiceexe.pdf"; every zero-width formatting character in
     * U+200B–U+200F; the word joiner U+2060; and the BOM U+FEFF. None of them
     * is visible, and all of them would otherwise sit inside a filename
     * somebody is being asked to trust.
     *
     * Letters and combining marks of every script are categories L and M, so
     * Devanagari, Arabic, Bengali and the rest pass through untouched. The one
     * real cost is ZWNJ and ZWJ (U+200C/U+200D), which are Cf: a name using
     * them to force a particular Devanagari conjunct is very slightly
     * re-shaped, though every letter survives. An invisible character inside a
     * name a moderator must read is the worse of the two.
     */
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")
    // Any run of dots becomes one, so "..", "..." and "a/../b" lose their
    // traversal meaning while an ordinary "report.final.pdf" still reads well.
    .replace(/\.{2,}/g, ".")
    // Separators and the punctuation that object keys, URLs and shells treat
    // specially. Letters, marks and digits of every script are untouched.
    .replace(/[\\/:*?"<>|#%&{}$!'`@+=,;^~\[\]]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    // A leading dot would make a hidden file; leading spaces and underscores
    // are just noise.
    .replace(/^[.\s_]+/, "")
    .trim();

  // Split off the trailing extension so the byte cap trims the NAME, not the
  // suffix, and so the canonical extension is appended exactly once.
  let stem = stemWithoutVerifiedExtension(base, mimeType);
  stem = truncateUtf8(stem, MAX_STORAGE_FILENAME_BYTES - utf8Length(extension));
  stem = stem.replace(/[.\s_]+$/, "");

  if (!stem) return `document${extension}`;
  return `${stem}${extension}`;
}

/** Lowercased dot-extension of a filename, or "" when it has none. */
export function extensionOfName(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0] : "";
}

/** Canonical extension for a verified content type. */
export function extensionForMimeType(mimeType: string): string {
  if (mimeType === "application/pdf") return ".pdf";
  if (mimeType === "image/png") return ".png";
  return ".jpg";
}

/**
 * Every spelling of the verified type's own extension.
 *
 * Used to recognise an extension a filename ALREADY carries, so it is not
 * appended a second time. ".jpeg" is here because it names the same bytes as
 * ".jpg": "bill.jpeg.jpeg" must not become "bill.jpeg.jpg".
 */
function extensionAliasesForMimeType(mimeType: string): string[] {
  if (mimeType === "application/pdf") return [".pdf"];
  if (mimeType === "image/png") return [".png"];
  return [".jpg", ".jpeg"];
}

/**
 * The name with its trailing extension removed, ready for the verified one to
 * be appended exactly once.
 *
 * The verified type's own extension is stripped REPEATEDLY and
 * case-insensitively. A single strip is not enough: a name already ending
 * ".pdf.pdf" would keep one copy and be handed another, and since these
 * functions are re-applied to their own output on every save, a doubled name
 * could never heal itself. Windows hides known extensions by default, so a
 * file a landlord sees as "XYZ.Aadhaar.pdf" is quite often
 * "XYZ.Aadhaar.pdf.pdf" on disk and arrives here exactly that way.
 *
 * Only when the name does NOT already end in the verified extension is one
 * trailing extension of another kind removed — that is what keeps the suffix
 * honest about the bytes ("report.png" holding a PDF becomes "report.pdf").
 * Dots inside the stem are never touched, so "XYZ.Aadhaar.pdf" stays
 * "XYZ.Aadhaar.pdf" and "report.final.pdf" stays "report.final.pdf".
 */
function stemWithoutVerifiedExtension(name: string, mimeType: string): string {
  const aliases = extensionAliasesForMimeType(mimeType);
  let stem = name;
  let hadVerifiedExtension = false;

  for (;;) {
    const lower = stem.toLowerCase();
    const alias = aliases.find((a) => lower.endsWith(a) && stem.length > a.length);
    if (!alias) break;
    stem = stem.slice(0, stem.length - alias.length);
    hadVerifiedExtension = true;
  }

  if (!hadVerifiedExtension) {
    const dot = stem.lastIndexOf(".");
    if (dot > 0) stem = stem.slice(0, dot);
  }

  return stem;
}

/**
 * `name` carrying the verified type's extension exactly once, in canonical
 * lower case.
 *
 * The ASCII display form goes through the same rule as the readable storage
 * name, so the two can never disagree about how many extensions a document
 * has.
 */
export function withVerifiedExtension(name: string, mimeType: string): string {
  const stem = stemWithoutVerifiedExtension(name, mimeType).replace(/[.\s_]+$/, "");
  const extension = extensionForMimeType(mimeType);
  return stem ? `${stem}${extension}` : `document${extension}`;
}

export type FileRejectionReason = "too-large" | "unsupported-type" | null;

/**
 * Client-side pre-flight on a picked file. The server repeats every one of
 * these checks (and adds byte-signature sniffing) — this only saves the owner
 * a pointless round trip.
 */
export function rejectVerificationFile(file: {
  size: number;
  type?: string;
  name?: string;
}): FileRejectionReason {
  if (file.size > VERIFICATION_MAX_FILE_BYTES) return "too-large";
  if (file.size <= 0) return "unsupported-type";

  const declaredType = (file.type || "").toLowerCase();
  if (declaredType && !VERIFICATION_ALLOWED_MIME_TYPES.includes(declaredType)) {
    return "unsupported-type";
  }

  const ext = extensionOfName(file.name || "");
  if (ext && !VERIFICATION_ALLOWED_EXTENSIONS.includes(ext)) return "unsupported-type";
  if (!declaredType && !ext) return "unsupported-type";

  return null;
}

export function messageForRejection(reason: Exclude<FileRejectionReason, null>): string {
  return reason === "too-large"
    ? VERIFICATION_MESSAGES.fileTooLarge
    : VERIFICATION_MESSAGES.unsupportedType;
}

/** Field-keyed inline errors for Step 5. Absent key = that field is fine. */
export interface VerificationIssues {
  identityType?: string;
  identityOtherName?: string;
  identityDoc?: string;
  ownershipType?: string;
  ownershipOtherName?: string;
  ownershipDoc?: string;
  propertyName?: string;
  identitySkipReason?: string;
  addressSkipReason?: string;
}

/**
 * The single source of truth for "may the owner continue?".
 *
 * Issues are keyed by field, and `firstVerificationIssue` reads them in the
 * order the form is laid out, so the banner always names the field nearest the
 * top of the step.
 */
export function findVerificationIssues(state: PropertyVerification): VerificationIssues {
  const issues: VerificationIssues = {};

  // Both documents are OPTIONAL. An owner may continue having uploaded
  // neither, so an absent document is never an issue.
  //
  // A document type is only required once a document exists: an upload with no
  // type would reach the moderation desk unlabelled, which is the one
  // combination that helps nobody. Selecting a type without uploading is fine.
  if (state.identityDoc && !isIdentityOption(state.identityDocType)) {
    issues.identityType = VERIFICATION_MESSAGES.identityTypeMissing;
  } else if (
    state.identityDocType === OTHER_DOCUMENT_OPTION_ID &&
    !(state.identityDocOtherName || "").trim()
  ) {
    issues.identityOtherName = VERIFICATION_MESSAGES.documentNameMissing;
  }

  if (state.ownershipDoc && !isOwnershipOption(state.ownershipDocType)) {
    issues.ownershipType = VERIFICATION_MESSAGES.ownershipTypeMissing;
  } else if (
    state.ownershipDocType === OTHER_DOCUMENT_OPTION_ID &&
    !(state.ownershipDocOtherName || "").trim()
  ) {
    issues.ownershipOtherName = VERIFICATION_MESSAGES.documentNameMissing;
  }

  // The other half of "optional": a screen that ends with no document must
  // instead carry a reason. The DOCUMENT stays optional — the ANSWER does not,
  // so a listing never reaches moderation with a silent gap where a proof or
  // an explanation should be. Uploading a document satisfies the screen on its
  // own, which is why the reason is only asked for when none is stored.
  //
  // The free text beside "Other" is never required: a blank one is accepted.
  if (!state.identityDoc && !isIdentitySkipReason(state.identitySkipReason)) {
    issues.identitySkipReason = VERIFICATION_MESSAGES.identityReasonMissing;
  }

  if (!state.ownershipDoc && !isAddressSkipReason(state.addressSkipReason)) {
    issues.addressSkipReason = VERIFICATION_MESSAGES.addressReasonMissing;
  }

  // "Is the property in your name?" no longer appears on these screens, which
  // now describe ADDRESS verification. `familyMemberOwned` is left exactly as
  // it is on existing records — never required, never rewritten, never coerced.

  return issues;
}

export function isVerificationComplete(state: PropertyVerification): boolean {
  return Object.keys(findVerificationIssues(state)).length === 0;
}

/**
 * Step 5 is presented as two screens, so each one gates on its own fields
 * only: the Identity screen must not be held up by an ownership document the
 * owner has not been shown yet, and vice versa.
 */

/**
 * The document half of each screen, checked on its own.
 *
 * This is what gates the forward button BEFORE the owner has said they are
 * continuing without a document: at that point the screen is legitimately
 * answer-less, and holding the button hostage to a reason nobody has been
 * asked for yet would strand them. Pressing that button opens the reason
 * section, and from then on the full key set below applies.
 */
export const IDENTITY_DOCUMENT_ISSUE_KEYS: readonly (keyof VerificationIssues)[] = [
  "identityType",
  "identityOtherName",
];

export const OWNERSHIP_DOCUMENT_ISSUE_KEYS: readonly (keyof VerificationIssues)[] = [
  "ownershipType",
  "ownershipOtherName",
];

/** The full rule for a screen: its document answers AND its reason. */
export const IDENTITY_ISSUE_KEYS: readonly (keyof VerificationIssues)[] = [
  ...IDENTITY_DOCUMENT_ISSUE_KEYS,
  "identitySkipReason",
];

export const OWNERSHIP_ISSUE_KEYS: readonly (keyof VerificationIssues)[] = [
  ...OWNERSHIP_DOCUMENT_ISSUE_KEYS,
  "addressSkipReason",
];

function firstOf(
  state: PropertyVerification,
  keys: readonly (keyof VerificationIssues)[]
): string | null {
  const issues = findVerificationIssues(state);
  for (const key of keys) {
    if (issues[key]) return issues[key] as string;
  }
  return null;
}

export function isIdentityComplete(state: PropertyVerification): boolean {
  return firstOf(state, IDENTITY_ISSUE_KEYS) === null;
}

export function isOwnershipComplete(state: PropertyVerification): boolean {
  return firstOf(state, OWNERSHIP_ISSUE_KEYS) === null;
}

export function isIdentityDocumentComplete(state: PropertyVerification): boolean {
  return firstOf(state, IDENTITY_DOCUMENT_ISSUE_KEYS) === null;
}

export function isOwnershipDocumentComplete(state: PropertyVerification): boolean {
  return firstOf(state, OWNERSHIP_DOCUMENT_ISSUE_KEYS) === null;
}

export function firstIdentityIssue(state: PropertyVerification): string | null {
  return firstOf(state, IDENTITY_ISSUE_KEYS);
}

export function firstOwnershipIssue(state: PropertyVerification): string | null {
  return firstOf(state, OWNERSHIP_ISSUE_KEYS);
}

/** The topmost outstanding issue, for the single banner above the buttons. */
export function firstVerificationIssue(state: PropertyVerification): string | null {
  const issues = findVerificationIssues(state);
  const order: (keyof VerificationIssues)[] = [
    ...IDENTITY_ISSUE_KEYS,
    ...OWNERSHIP_ISSUE_KEYS,
  ];
  for (const key of order) {
    const message = issues[key];
    if (message) return message;
  }
  return null;
}

/* ═══════════════════════════════════════════════════════════════════════════
   MODERATION VIEW
   One description of a listing's verification, for the desk that reviews it.
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * What the moderation desk shows for one of the two screens.
 *
 *  - "uploaded"  — a private document is attached; `typeLabel` names the type
 *                  the owner chose, and `documentId` reads the bytes back
 *                  through the authorised endpoint.
 *  - "explained" — no document, but the owner said why.
 *  - "absent"    — neither. Every record filed before this flow existed.
 *
 * None of these is a verification RESULT. A row says what the owner supplied,
 * and nothing here — no state, no label — feeds the listing's approval or
 * verified status, which are decided by a moderator and stored elsewhere.
 */
export type AdminVerificationRowState = "uploaded" | "explained" | "absent";

export interface AdminVerificationRow {
  slot: "identity" | "address";
  heading: string;
  /** The canonical label of the chosen type. "" unless state is "uploaded". */
  typeLabel: string;
  /** Opaque id for the authorised preview. "" unless state is "uploaded". */
  documentId: string;
  /**
   * The owner's own filename, for the moderator to read and quote. "" for a
   * document stored before readable names existed, where the desk shows a
   * neutral fallback rather than inventing one.
   */
  fileName: string;
  /** The canonical reason label. "" unless state is "explained". */
  reasonLabel: string;
  /** The owner's optional note. "" unless they wrote one. */
  reasonDetail: string;
  state: AdminVerificationRowState;
}

/**
 * What the OWNER'S own document card shows beneath the type they selected.
 *
 * The readable filename, falling back to the ASCII display form for a
 * document stored before readable names existed — that form is mangled
 * ("आधार.pdf" reads as "pdf.pdf"), but it is what the owner was shown at the
 * time and it is a real recorded value rather than a guess. "" when there is
 * nothing at all, and the card then renders no filename line rather than an
 * empty one.
 *
 * This is display text. It is never an identifier, never used to build a
 * path, and never sent anywhere — the card already holds the reference it
 * describes.
 */
export function documentCardFilename(
  doc: Pick<VerificationDocumentRef, "originalName" | "name"> | undefined | null
): string {
  if (!doc) return "";
  const readable = typeof doc.originalName === "string" ? doc.originalName.trim() : "";
  if (readable) return readable;
  return typeof doc.name === "string" ? doc.name.trim() : "";
}

/**
 * The title the private preview opens under.
 *
 * The owner's own filename first, so the viewer names the document the way
 * they do. Then the ASCII display form, then the type they selected, and only
 * then a neutral word — a document with no recorded name of any kind still
 * gets a title rather than an empty heading.
 *
 * The type comes LAST rather than first because a landlord with three
 * uploaded documents sees the same type label on each; the filename is what
 * tells them which one they just opened.
 */
export function documentPreviewTitle(
  doc: Pick<VerificationDocumentRef, "originalName" | "name"> | undefined | null,
  typeLabel?: string
): string {
  const filename = documentCardFilename(doc);
  if (filename) return filename;
  const label = typeof typeLabel === "string" ? typeLabel.trim() : "";
  return label || "Document";
}

/**
 * Describes a stored verification block for the moderation desk.
 *
 * Pure and total: an absent block, a legacy record and a half-filled one all
 * return the same two rows, so the desk never has to guess and never throws.
 * Labels come from the same functions the owner's own screen uses, which is
 * what stops the two surfaces drifting apart. Nothing is inferred: a type that
 * is not a known id yields "", never a guess at what the file might contain.
 *
 * The address row is ADDRESS verification. It is not, and must not be
 * described as, proof of ownership.
 */
export function adminVerificationRows(
  state: PropertyVerification | undefined | null
): AdminVerificationRow[] {
  const v = state || {};

  const row = (
    slot: "identity" | "address",
    heading: string,
    doc: VerificationDocumentRef | undefined,
    typeLabel: string,
    reasonLabel: string,
    reasonDetail: unknown
  ): AdminVerificationRow => {
    if (doc && isVerificationDocumentId(doc.id)) {
      return {
        slot,
        heading,
        typeLabel,
        documentId: doc.id,
        // Never `doc.name`: that is the ASCII header form, in which
        // "आधार.pdf" reads as "pdf".
        fileName: typeof doc.originalName === "string" ? doc.originalName : "",
        reasonLabel: "",
        reasonDetail: "",
        state: "uploaded",
      };
    }
    if (reasonLabel) {
      return {
        slot,
        heading,
        typeLabel: "",
        documentId: "",
        fileName: "",
        reasonLabel,
        reasonDetail: typeof reasonDetail === "string" ? reasonDetail.trim() : "",
        state: "explained",
      };
    }
    return {
      slot,
      heading,
      typeLabel: "",
      documentId: "",
      fileName: "",
      reasonLabel: "",
      reasonDetail: "",
      state: "absent",
    };
  };

  return [
    row(
      "identity",
      "Government ID",
      v.identityDoc,
      labelForIdentityOption(v.identityDocType),
      labelForIdentitySkipReason(v.identitySkipReason),
      v.identitySkipReasonOther
    ),
    row(
      "address",
      "Address proof",
      v.ownershipDoc,
      labelForOwnershipOption(v.ownershipDocType),
      labelForAddressSkipReason(v.addressSkipReason),
      v.addressSkipReasonOther
    ),
  ];
}

/** Every document reference held by a verification block, ids included. */
export function verificationDocumentRefs(
  state: PropertyVerification | undefined | null
): VerificationDocumentRef[] {
  if (!state) return [];
  return [state.identityDoc, state.ownershipDoc, state.authorisationDoc].filter(
    (d): d is VerificationDocumentRef => Boolean(d && isVerificationDocumentId(d.id))
  );
}

/**
 * The same verification block, with every document reference replaced by the
 * authoritative one storage supplied.
 *
 * Only the OWNER'S CHOICES survive from the request: which type of document
 * this is, the free-text name for an "Other" type, and the skip reasons.
 * Everything describing the file itself — its display name, its readable
 * filename, its MIME type, its size and when it was uploaded — is taken from
 * the object's own recorded metadata, because all of it arrived in a request
 * body and none of it is the client's to assert.
 *
 * A safe-looking `originalName` is still a client-supplied one. Passing
 * `safeStorageFilename` proves a value cannot break a path; it says nothing
 * about whether the value is TRUE. Without this substitution a caller could
 * upload "real-aadhaar.pdf" and file it as "electricity-bill.pdf" — perfectly
 * well-formed, and a lie the moderation desk would have no way to see, since
 * the desk reads the listing while the bucket holds the real name.
 *
 * An id with no authoritative reference is DROPPED rather than kept: the
 * screen then reads as having no document, which the completeness check
 * refuses. Silently keeping the client's version would defeat the point.
 */
export function withAuthoritativeDocuments(
  state: PropertyVerification,
  refs: ReadonlyMap<string, VerificationDocumentRef>
): PropertyVerification {
  const authoritative = (doc: VerificationDocumentRef | undefined) =>
    doc && isVerificationDocumentId(doc.id) ? refs.get(doc.id) : undefined;

  return {
    ...state,
    identityDoc: authoritative(state.identityDoc),
    ownershipDoc: authoritative(state.ownershipDoc),
    authorisationDoc: authoritative(state.authorisationDoc),
  };
}

/** The empty Step 5 state, used by the wizard and by tests. */
export function emptyVerification(): PropertyVerification {
  return {
    identityDocType: "",
    identityDocOtherName: "",
    identityDoc: undefined,
    ownershipDocType: "",
    ownershipDocOtherName: "",
    ownershipDoc: undefined,
    // No reason is pre-selected: the owner opens the step having neither
    // uploaded nor explained, and both screens ask before either is recorded.
    identitySkipReason: "",
    identitySkipReasonOther: "",
    addressSkipReason: "",
    addressSkipReasonOther: "",
    // Deliberately undefined, not false: "Is the property in your name?" opens
    // with neither answer selected rather than pre-claiming ownership.
    familyMemberOwned: undefined,
    authorisationDoc: undefined,
  };
}

/**
 * Normalises a client-submitted verification block for storage.
 *
 * Anything not on this list is dropped, so a crafted payload cannot smuggle a
 * URL, a storage key or an extra field into the listing record. Document
 * *ownership* is checked separately by the caller — this only fixes the shape.
 */
export function normaliseVerificationPayload(raw: unknown): PropertyVerification | null {
  // A `null` return means "this value cannot be stored", and every caller MUST
  // treat it as a refusal rather than as "nothing was supplied". An array is
  // rejected alongside scalars: it is an object to `typeof`, but a
  // verification block is not a list, and letting one through produced a
  // block of silent defaults.
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;

  const readRef = (value: unknown): VerificationDocumentRef | undefined => {
    if (!value || typeof value !== "object") return undefined;
    const ref = value as Record<string, unknown>;
    if (!isVerificationDocumentId(ref.id)) return undefined;
    let mimeType = typeof ref.mimeType === "string" ? ref.mimeType.toLowerCase() : "";
    const filename = typeof ref.filename === "string" ? ref.filename : (typeof ref.originalName === "string" ? ref.originalName : "");
    if (!mimeType && filename) {
      if (filename.toLowerCase().endsWith(".pdf")) mimeType = "application/pdf";
      else if (filename.toLowerCase().endsWith(".png")) mimeType = "image/png";
      else if (filename.toLowerCase().endsWith(".jpg") || filename.toLowerCase().endsWith(".jpeg")) mimeType = "image/jpeg";
    }
    if (!mimeType || !VERIFICATION_ALLOWED_MIME_TYPES.includes(mimeType)) {
      mimeType = "application/pdf";
    }
    const displayName = typeof ref.name === "string" && ref.name ? ref.name : (filename || "document.pdf");
    return {
      id: ref.id,
      name: sanitiseDocumentDisplayName(displayName),
      ...(typeof ref.originalName === "string" && ref.originalName
        ? { originalName: safeStorageFilename(ref.originalName, mimeType) }
        : (filename ? { originalName: safeStorageFilename(filename, mimeType) } : {})),
      mimeType,
      size: typeof ref.size === "number" && ref.size > 0 ? Math.floor(ref.size) : 1024,
      uploadedAt:
        typeof ref.uploadedAt === "string" && ref.uploadedAt
          ? ref.uploadedAt
          : new Date().toISOString(),
    };
  };

  const rawIdType = typeof input.identityDocType === "string" ? input.identityDocType.trim().toLowerCase() : "";
  let identityDocType = isIdentityOption(input.identityDocType) ? (input.identityDocType as string) : "";
  if (!identityDocType) {
    if (rawIdType.includes("aadhaar")) identityDocType = "aadhaar";
    else if (rawIdType.includes("voter")) identityDocType = "voter_id";
    else if (rawIdType.includes("licence") || rawIdType.includes("driving")) identityDocType = "driving_licence";
    else if (rawIdType.includes("passport") || rawIdType.includes("pan") || rawIdType.includes("other")) identityDocType = "other";
  }

  const rawOwnType = typeof input.ownershipDocType === "string" ? input.ownershipDocType.trim().toLowerCase() : "";
  let ownershipDocType = isOwnershipOption(input.ownershipDocType) ? (input.ownershipDocType as string) : "";
  if (!ownershipDocType) {
    if (rawOwnType.includes("electric") || rawOwnType.includes("water") || rawOwnType.includes("bill")) ownershipDocType = "electricity_water_bill";
    else if (rawOwnType.includes("tax")) ownershipDocType = "property_tax_receipt";
    else if (rawOwnType.includes("sale") || rawOwnType.includes("registry") || rawOwnType.includes("deed")) ownershipDocType = "registry_sale_deed";
    else if (rawOwnType.includes("other")) ownershipDocType = "other";
  }

  const identityDoc = readRef(input.identityDoc);
  const ownershipDoc = readRef(input.ownershipDoc);

  /*
   * A reason survives only on the screen it belongs to, only when that screen
   * has no document, and only as one of the known ids.
   *
   * The "no document" half is the load-bearing one. It makes the storage shape
   * carry the same exclusivity the UI does, so a crafted payload cannot file a
   * listing that claims a proof AND an excuse for having none — and so a reason
   * left over from before an upload cannot ride along behind it.
   */
  const resolvedIdSkip = !identityDoc ? resolveIdentitySkipReasonId(input.identitySkipReason) : "";
  const resolvedAddrSkip = !ownershipDoc ? resolveAddressSkipReasonId(input.addressSkipReason) : "";
  const identitySkipReason =
    !identityDoc && isIdentitySkipReason(resolvedIdSkip) ? resolvedIdSkip : "";
  const addressSkipReason =
    !ownershipDoc && isAddressSkipReason(resolvedAddrSkip) ? resolvedAddrSkip : "";

  /** Free text is optional everywhere: a blank one is stored as "". */
  const reasonDetail = (reason: string, raw: unknown): string =>
    reason === OTHER_SKIP_REASON_ID && typeof raw === "string"
      ? raw.trim().slice(0, 200)
      : "";

  return {
    identityDocType,
    identityDocOtherName:
      identityDocType === OTHER_DOCUMENT_OPTION_ID &&
      typeof input.identityDocOtherName === "string"
        ? input.identityDocOtherName.trim().slice(0, 120)
        : "",
    identityDoc,
    ownershipDocType,
    ownershipDocOtherName:
      ownershipDocType === OTHER_DOCUMENT_OPTION_ID &&
      typeof input.ownershipDocOtherName === "string"
        ? input.ownershipDocOtherName.trim().slice(0, 120)
        : "",
    ownershipDoc,
    identitySkipReason,
    identitySkipReasonOther: reasonDetail(identitySkipReason, input.identitySkipReasonOther),
    addressSkipReason,
    addressSkipReasonOther: reasonDetail(addressSkipReason, input.addressSkipReasonOther),
    // Only a real boolean survives. An absent or malformed answer stays
    // absent rather than collapsing to `false`, which would silently record
    // "the property is in my name" on the owner's behalf.
    familyMemberOwned:
      typeof input.familyMemberOwned === "boolean" ? input.familyMemberOwned : undefined,
    authorisationDoc: readRef(input.authorisationDoc),
  };
}
