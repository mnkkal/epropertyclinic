/**
 * ── Property Clinic LISTING MODERATION SERVICE ──
 *
 * The single source of truth for what a moderator is allowed to do to a
 * listing, what a suspension window means, and how a listing's *effective*
 * status is derived from its stored status plus that window.
 *
 * Everything here is a pure function over plain data, so the same rules run in
 * three places without drifting apart:
 *
 *   1. `src/lib/server-db.ts`  — applies transitions and reconciles expiries.
 *   2. `src/app/api/properties/[id]/status/route.ts` — validates requests.
 *   3. `src/components/admin/…`  — decides which footer buttons to render.
 *
 * The browser copy is a convenience for rendering only. Every decision that
 * changes stored data is re-taken on the server from the stored record, so a
 * crafted request cannot skip a check by lying about the current status.
 */

import type {
  DeletionReasonCode,
  ListingAuditEvent,
  ListingStatus,
  ListingSuspension,
  Property,
  RejectionReasonCode,
  SuspensionReasonCode,
} from "@/types";

// ─────────────────────────────────────────────────────────────────────────────
// TIME — Jaipur (Asia/Kolkata, UTC+05:30, no daylight saving)
// ─────────────────────────────────────────────────────────────────────────────

export const JAIPUR_TIME_ZONE = "Asia/Kolkata";

/** Asia/Kolkata is a fixed +05:30 offset with no DST, so this constant is exact. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Converts a date + time the moderator picked *in Jaipur local time* into the
 * ISO-8601 UTC instant we store.
 *
 * `new Date("2026-08-28T14:00")` would be parsed in the *server's* zone, which
 * on a cloud host is UTC — silently shifting every custom suspension window by
 * five and a half hours. Building the instant from `Date.UTC` and subtracting
 * the fixed offset avoids depending on the host's zone entirely.
 *
 * Returns `null` when either part is missing or malformed.
 */
export function jaipurLocalToUtcIso(dateStr?: string, timeStr?: string): string | null {
  if (!dateStr || !timeStr) return null;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hours > 23 || minutes > 59) return null;

  const utcMs = Date.UTC(year, month - 1, day, hours, minutes) - IST_OFFSET_MS;
  const instant = new Date(utcMs);
  if (Number.isNaN(instant.getTime())) return null;
  // Rejects impossible civil dates such as 31 February, which `Date.UTC` rolls
  // forward silently.
  if (instant.getTime() !== utcMs) return null;
  const roundTrip = new Date(utcMs + IST_OFFSET_MS);
  if (roundTrip.getUTCDate() !== day || roundTrip.getUTCMonth() !== month - 1) return null;

  return instant.toISOString();
}

/** Today's date in Jaipur as `YYYY-MM-DD`, for date-input `min` attributes. */
export function jaipurToday(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Renders a stored UTC instant in Jaipur time, e.g. "28 Aug 2026, 7:30 pm".
 *
 * Audit entries are written with server timestamps and read back by moderators
 * in India, so the display zone is pinned rather than taken from the viewer's
 * device — two moderators looking at the same event must see the same clock.
 */
export function formatJaipurDateTime(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    timeZone: JAIPUR_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/** Date-only variant of {@link formatJaipurDateTime}. */
export function formatJaipurDate(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    timeZone: JAIPUR_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// REASON CATALOGUES
// ─────────────────────────────────────────────────────────────────────────────

export interface ReasonOption<T extends string> {
  code: T;
  label: string;
  /** `true` when a free-text explanation must be substantial, not a word. */
  requiresDetail: boolean;
}

export const REJECTION_REASONS: ReadonlyArray<ReasonOption<RejectionReasonCode>> = [
  { code: "incorrect_details", label: "Incorrect Property Details", requiresDetail: false },
  { code: "fake_duplicate", label: "Fake / Duplicate Listing", requiresDetail: false },
  { code: "document_issue", label: "Document Issue", requiresDetail: false },
  { code: "other", label: "Other", requiresDetail: true },
];

export const SUSPENSION_REASONS: ReadonlyArray<ReasonOption<SuspensionReasonCode>> = [
  { code: "owner_request", label: "Owner Request", requiresDetail: false },
  { code: "property_rented", label: "Property Rented", requiresDetail: false },
  { code: "policy_violation", label: "Policy Violation", requiresDetail: false },
  { code: "document_issue", label: "Document Issue", requiresDetail: false },
  { code: "incorrect_details", label: "Incorrect Property Details", requiresDetail: false },
  { code: "other", label: "Other Reason", requiresDetail: true },
];

export const DELETION_REASONS: ReadonlyArray<ReasonOption<DeletionReasonCode>> = [
  { code: "owner_request", label: "Owner Request", requiresDetail: false },
  { code: "fake_duplicate", label: "Fake / Duplicate Listing", requiresDetail: false },
  { code: "policy_violation", label: "Policy Violation", requiresDetail: false },
  { code: "other", label: "Other", requiresDetail: true },
];

/** Shortest useful owner-facing explanation, and the stricter bar for "Other". */
export const MIN_FEEDBACK_LENGTH = 12;
export const MIN_DETAILED_FEEDBACK_LENGTH = 25;

export function findReason<T extends string>(
  catalogue: ReadonlyArray<ReasonOption<T>>,
  code?: string | null
): ReasonOption<T> | undefined {
  if (!code) return undefined;
  return catalogue.find((r) => r.code === code);
}

// ─────────────────────────────────────────────────────────────────────────────
// SUSPENSION PRESETS
// ─────────────────────────────────────────────────────────────────────────────

export interface SuspensionPreset {
  id: string;
  label: string;
  /** Whole days from the start of the window. `null` for the open-ended ones. */
  days: number | null;
  /** Whole calendar months from the start of the window. */
  months: number | null;
  /** The window never ends on its own; a moderator must revoke it. */
  indefinite: boolean;
  /** Not a suspension at all — the UI routes this to the destructive path. */
  isDeletion: boolean;
  /** The moderator supplies explicit From/To values. */
  isCustom: boolean;
}

/**
 * The suspension lengths a moderator can choose.
 *
 * Deliberately short. "1 Month" and "2 Months" were removed because Custom Date
 * already expresses any duration between a week and a year, and every extra
 * radio makes the common choice slower to find.
 *
 * A stored suspension keeps its `presetId` for display only — the window is two
 * absolute UTC instants, and `findSuspensionPreset` is consulted solely while
 * validating a NEW request. Records written under a preset that no longer
 * exists here therefore keep working exactly as before.
 */
export const SUSPENSION_PRESETS: ReadonlyArray<SuspensionPreset> = [
  { id: "7_days", label: "7 Days", days: 7, months: null, indefinite: false, isDeletion: false, isCustom: false },
  { id: "12_months", label: "12 Months", days: null, months: 12, indefinite: false, isDeletion: false, isCustom: false },
  { id: "custom", label: "Custom Date", days: null, months: null, indefinite: false, isDeletion: false, isCustom: true },
  { id: "indefinite", label: "Until Further Notice", days: null, months: null, indefinite: true, isDeletion: false, isCustom: false },
  { id: "permanent_delete", label: "Permanent Delete", days: null, months: null, indefinite: false, isDeletion: true, isCustom: false },
];

export function findSuspensionPreset(id?: string | null): SuspensionPreset | undefined {
  if (!id) return undefined;
  return SUSPENSION_PRESETS.find((p) => p.id === id);
}

/** Adds whole calendar months, clamping to the last valid day of the target month. */
function addMonthsUtc(from: Date, months: number): Date {
  const result = new Date(from.getTime());
  const targetDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDayOfTarget = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(targetDay, lastDayOfTarget));
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// EFFECTIVE STATUS — the durable half of automatic reactivation
// ─────────────────────────────────────────────────────────────────────────────

export type SuspensionPhase = "none" | "scheduled" | "active" | "expired";

/**
 * Where a listing sits in its suspension window right now.
 *
 * This is deliberately a *calculation over stored timestamps* rather than a
 * timer. Browser `setTimeout`, React effects and in-process schedulers all die
 * with the tab, the render or the serverless invocation that created them, so
 * none of them can be trusted to lift a suspension days later. Deriving the
 * phase on every read means a suspension expires correctly even if nothing at
 * all ran in between — the very first request after the deadline sees it.
 */
export function resolveSuspensionPhase(
  suspension: ListingSuspension | undefined | null,
  now: number = Date.now()
): SuspensionPhase {
  if (!suspension) return "none";

  const from = Date.parse(suspension.from);
  if (Number.isNaN(from)) return "none";

  if (now < from) return "scheduled";
  if (suspension.until === null) return "active";

  const until = Date.parse(suspension.until);
  if (Number.isNaN(until)) return "active";

  return now >= until ? "expired" : "active";
}

/**
 * The status a listing should be treated as having right now, accounting for a
 * scheduled window that has not opened yet and an expired one that nothing has
 * cleaned up.
 *
 * Reads that must never show a suspended listing use this rather than the raw
 * `status` column, so correctness does not depend on the reconciliation write
 * below having already happened.
 */
export function effectiveListingStatus(
  property: Pick<Property, "status" | "suspension">,
  now: number = Date.now()
): ListingStatus {
  const phase = resolveSuspensionPhase(property.suspension, now);
  if (phase === "active") return "suspended";
  if (phase === "expired" || phase === "scheduled") {
    return property.suspension?.restoreStatus ?? property.status;
  }
  return property.status;
}

export interface SuspensionReconciliation {
  updates: Partial<Property>;
  event: ListingAuditEvent;
}

/**
 * The write half of automatic reactivation: if a listing's stored status has
 * fallen out of step with its suspension window, returns the update that puts
 * it back in step plus the audit entry that records why.
 *
 * Returns `null` — meaning "nothing to do, do not write" — in the overwhelming
 * majority of calls, which is what keeps this cheap to run on every read.
 */
export function reconcileSuspension(
  property: Property,
  now: number = Date.now()
): SuspensionReconciliation | null {
  const suspension = property.suspension;
  if (!suspension) return null;

  const phase = resolveSuspensionPhase(suspension, now);
  const nowIso = new Date(now).toISOString();

  // The window has opened. A take-down scheduled for later becomes real here,
  // without any timer having had to survive in the meantime.
  if (phase === "active" && property.status !== "suspended") {
    return {
      updates: { status: "suspended" },
      event: buildAuditEvent({
        type: "suspended",
        at: nowIso,
        actor: `${suspension.suspendedBy} (scheduled)`,
        fromStatus: property.status,
        toStatus: "suspended",
        reasonCode: suspension.reasonCode,
        reasonLabel: suspension.reasonLabel,
        description: suspension.description,
        suspendedFrom: suspension.from,
        suspendedUntil: suspension.until,
      }),
    };
  }

  // The window has closed. The listing goes back to whatever it was before.
  if (phase === "expired") {
    return {
      updates: { status: suspension.restoreStatus, suspension: undefined },
      event: buildAuditEvent({
        type: "auto_reactivated",
        at: nowIso,
        actor: "Property Clinic System",
        fromStatus: "suspended",
        toStatus: suspension.restoreStatus,
        reasonLabel: "Suspension period ended",
        description: `The suspension window closed on ${formatJaipurDateTime(
          suspension.until
        )} and the listing was restored automatically.`,
        suspendedFrom: suspension.from,
        suspendedUntil: suspension.until,
      }),
    };
  }

  // A window that has not opened yet must not hide the listing early.
  if (phase === "scheduled" && property.status === "suspended") {
    return {
      updates: { status: suspension.restoreStatus },
      event: buildAuditEvent({
        type: "suspension_revoked",
        at: nowIso,
        actor: "Property Clinic System",
        fromStatus: "suspended",
        toStatus: suspension.restoreStatus,
        reasonLabel: "Suspension not yet in effect",
        description: "The scheduled suspension window has not started yet.",
        suspendedFrom: suspension.from,
        suspendedUntil: suspension.until,
      }),
    };
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// AUDIT EVENTS
// ─────────────────────────────────────────────────────────────────────────────

let auditCounter = 0;

export function buildAuditEvent(
  input: Omit<ListingAuditEvent, "id"> & { id?: string }
): ListingAuditEvent {
  auditCounter = (auditCounter + 1) % 100000;
  const id =
    input.id ||
    `ae-${Date.now().toString(36)}-${auditCounter.toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

  const event: ListingAuditEvent = {
    id,
    type: input.type,
    at: input.at,
    actor: input.actor,
  };

  if (input.fromStatus) event.fromStatus = input.fromStatus;
  if (input.toStatus) event.toStatus = input.toStatus;
  if (input.reasonCode) event.reasonCode = input.reasonCode;
  if (input.reasonLabel) event.reasonLabel = input.reasonLabel;
  if (input.description) event.description = input.description;
  if (input.suspendedFrom) event.suspendedFrom = input.suspendedFrom;
  if (input.suspendedUntil !== undefined) event.suspendedUntil = input.suspendedUntil;

  return event;
}

/**
 * A listing's timeline, oldest first.
 *
 * Records created before the timeline existed have no `auditHistory`. Rather
 * than back-filling them with invented events, this synthesises the one entry
 * we can state truthfully from stored columns — when the listing was submitted
 * — and, where the record carries a moderation timestamp, the outcome it
 * already recorded.
 */
export function readAuditHistory(property: Property): ListingAuditEvent[] {
  if (property.auditHistory && property.auditHistory.length > 0) {
    return [...property.auditHistory].sort(
      (a, b) => Date.parse(a.at) - Date.parse(b.at)
    );
  }

  const legacy: ListingAuditEvent[] = [];

  if (property.createdAt) {
    legacy.push(
      buildAuditEvent({
        id: `${property.id}-legacy-submitted`,
        type: "submitted",
        at: property.createdAt,
        actor: property.landlordName || "Property Owner",
        toStatus: "pending",
      })
    );
  }

  if (property.moderatedAt && property.status !== "pending") {
    legacy.push(
      buildAuditEvent({
        id: `${property.id}-legacy-moderated`,
        type: property.status === "approved" ? "approved" : "rejected",
        at: property.moderatedAt,
        actor: property.moderatedBy || "Property Clinic Admin",
        toStatus: property.status,
        description: property.rejectionReason,
      })
    );
  }

  return legacy;
}

// ─────────────────────────────────────────────────────────────────────────────
// TRANSITIONS
// ─────────────────────────────────────────────────────────────────────────────

export type ModerationAction =
  | "approve"
  | "reject"
  | "suspend"
  | "revoke_suspension"
  | "set_pending";

/**
 * Which stored statuses each action may be applied to.
 *
 * `approve` deliberately excludes `"approved"`: the footer shows "Approved" as
 * a status indicator, and a second approval of an already-live listing means
 * the moderator is acting on a stale view. `suspend` excludes `"suspended"` for
 * the same reason. Both cases come back as a clear conflict rather than a
 * silent no-op that rewrites the audit trail.
 */
const ALLOWED_FROM: Record<ModerationAction, ReadonlyArray<ListingStatus>> = {
  approve: ["pending", "rejected", "inactive"],
  reject: ["pending"],
  suspend: ["approved", "rented"],
  revoke_suspension: ["suspended", "approved", "rented", "inactive"],
  set_pending: ["pending", "approved", "rejected", "inactive", "rented", "suspended"],
};

export interface TransitionCheck {
  ok: boolean;
  error?: string;
}

export function checkTransition(
  action: ModerationAction,
  current: ListingStatus
): TransitionCheck {
  const allowed = ALLOWED_FROM[action];
  if (!allowed) {
    return { ok: false, error: "Unknown moderation action." };
  }
  if (!allowed.includes(current)) {
    return {
      ok: false,
      error: `This listing is currently "${STATUS_LABELS[current] ?? current}", so it cannot be ${ACTION_PAST_TENSE[action]}. Close and reopen the panel to see its latest state.`,
    };
  }
  return { ok: true };
}

const ACTION_PAST_TENSE: Record<ModerationAction, string> = {
  approve: "approved",
  reject: "rejected",
  suspend: "suspended",
  revoke_suspension: "restored",
  set_pending: "returned to review",
};

export const STATUS_LABELS: Record<ListingStatus, string> = {
  pending: "Pending Review",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
  rented: "Rented",
  inactive: "Inactive",
};

// ─────────────────────────────────────────────────────────────────────────────
// REQUEST VALIDATION
// ─────────────────────────────────────────────────────────────────────────────

export interface ValidationFailure {
  ok: false;
  /** Which form field to highlight, so the panel can explain errors inline. */
  field: string;
  error: string;
}

export type ValidationResult<T> = ({ ok: true } & T) | ValidationFailure;

export interface RejectionInput {
  reasonCode?: unknown;
  feedback?: unknown;
}

export function validateRejection(
  input: RejectionInput
): ValidationResult<{ reason: ReasonOption<RejectionReasonCode>; feedback: string }> {
  const reason = findReason(REJECTION_REASONS, typeof input.reasonCode === "string" ? input.reasonCode : null);
  if (!reason) {
    return { ok: false, field: "reasonCode", error: "Please choose a rejection reason." };
  }

  const feedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
  const minimum = reason.requiresDetail ? MIN_DETAILED_FEEDBACK_LENGTH : MIN_FEEDBACK_LENGTH;

  if (!feedback) {
    return {
      ok: false,
      field: "feedback",
      error: "Please write the feedback the owner will receive.",
    };
  }
  if (feedback.length < minimum) {
    return {
      ok: false,
      field: "feedback",
      error: reason.requiresDetail
        ? `"Other" needs a detailed explanation — at least ${minimum} characters — so the owner knows exactly what to fix.`
        : `Please write at least ${minimum} characters of feedback for the owner.`,
    };
  }

  return { ok: true, reason, feedback };
}

export interface SuspensionInput {
  reasonCode?: unknown;
  description?: unknown;
  presetId?: unknown;
  /** Jaipur-local parts, used only when `presetId === "custom"`. */
  fromDate?: unknown;
  fromTime?: unknown;
  toDate?: unknown;
  toTime?: unknown;
}

export interface SuspensionWindow {
  from: string;
  until: string | null;
  preset: SuspensionPreset;
}

/**
 * Validates a suspension request and resolves it to an absolute UTC window.
 *
 * `now` is always the server clock. The browser never supplies an instant —
 * only the civil date and time a moderator typed, which is converted here.
 */
export function validateSuspension(
  input: SuspensionInput,
  now: number = Date.now()
): ValidationResult<{
  reason: ReasonOption<SuspensionReasonCode>;
  description: string;
  window: SuspensionWindow;
}> {
  const reason = findReason(
    SUSPENSION_REASONS,
    typeof input.reasonCode === "string" ? input.reasonCode : null
  );
  if (!reason) {
    return { ok: false, field: "reasonCode", error: "Please choose a suspension reason." };
  }

  const description = typeof input.description === "string" ? input.description.trim() : "";
  const minimum = reason.requiresDetail ? MIN_DETAILED_FEEDBACK_LENGTH : MIN_FEEDBACK_LENGTH;
  if (!description) {
    return {
      ok: false,
      field: "description",
      error: "Please explain the suspension so the owner can understand the decision.",
    };
  }
  if (description.length < minimum) {
    return {
      ok: false,
      field: "description",
      error: reason.requiresDetail
        ? `"Other Reason" needs a detailed explanation — at least ${minimum} characters.`
        : `Please write at least ${minimum} characters explaining the suspension.`,
    };
  }

  const preset = findSuspensionPreset(typeof input.presetId === "string" ? input.presetId : null);
  if (!preset) {
    return { ok: false, field: "presetId", error: "Please choose a suspension period." };
  }
  if (preset.isDeletion) {
    return {
      ok: false,
      field: "presetId",
      error: "Permanent deletion is a separate action and cannot be applied as a suspension.",
    };
  }

  if (preset.indefinite) {
    return {
      ok: true,
      reason,
      description,
      window: { from: new Date(now).toISOString(), until: null, preset },
    };
  }

  if (preset.isCustom) {
    const from = jaipurLocalToUtcIso(
      typeof input.fromDate === "string" ? input.fromDate : undefined,
      typeof input.fromTime === "string" ? input.fromTime : undefined
    );
    if (!from) {
      return { ok: false, field: "fromDate", error: "Please pick a valid From date and time." };
    }

    const until = jaipurLocalToUtcIso(
      typeof input.toDate === "string" ? input.toDate : undefined,
      typeof input.toTime === "string" ? input.toTime : undefined
    );
    if (!until) {
      return { ok: false, field: "toDate", error: "Please pick a valid To date and time." };
    }

    const fromMs = Date.parse(from);
    const untilMs = Date.parse(until);

    if (untilMs <= fromMs) {
      return {
        ok: false,
        field: "toDate",
        error: "The To date and time must be later than the From date and time.",
      };
    }
    if (untilMs <= now) {
      return {
        ok: false,
        field: "toDate",
        error: "This suspension would already have ended. Please choose a To date in the future.",
      };
    }
    // A From in the past is treated as "start now"; a From more than a day back
    // is a typo rather than an intention.
    if (fromMs < now - 24 * 60 * 60 * 1000) {
      return {
        ok: false,
        field: "fromDate",
        error: "The From date and time cannot be in the past.",
      };
    }

    return { ok: true, reason, description, window: { from, until, preset } };
  }

  const fromDate = new Date(now);
  let untilDate: Date;
  if (preset.days !== null) {
    untilDate = new Date(fromDate.getTime() + preset.days * 24 * 60 * 60 * 1000);
  } else if (preset.months !== null) {
    untilDate = addMonthsUtc(fromDate, preset.months);
  } else {
    return { ok: false, field: "presetId", error: "Please choose a suspension period." };
  }

  return {
    ok: true,
    reason,
    description,
    window: { from: fromDate.toISOString(), until: untilDate.toISOString(), preset },
  };
}

/** The exact word a moderator must type to confirm an irreversible deletion. */
export const DELETE_CONFIRMATION_WORD = "DELETE";

export interface DeletionInput {
  reasonCode?: unknown;
  description?: unknown;
  confirmation?: unknown;
}

export function validateDeletion(
  input: DeletionInput
): ValidationResult<{ reason: ReasonOption<DeletionReasonCode>; description: string }> {
  const reason = findReason(
    DELETION_REASONS,
    typeof input.reasonCode === "string" ? input.reasonCode : null
  );
  if (!reason) {
    return { ok: false, field: "reasonCode", error: "Please choose a deletion reason." };
  }

  const description = typeof input.description === "string" ? input.description.trim() : "";
  const minimum = reason.requiresDetail ? MIN_DETAILED_FEEDBACK_LENGTH : MIN_FEEDBACK_LENGTH;
  if (description.length < minimum) {
    return {
      ok: false,
      field: "description",
      error: `Please record at least ${minimum} characters explaining this permanent deletion.`,
    };
  }

  // Compared exactly, with no trimming or case folding: typing the word is the
  // deliberate pause before an irreversible action, so "delete " must not pass.
  if (input.confirmation !== DELETE_CONFIRMATION_WORD) {
    return {
      ok: false,
      field: "confirmation",
      error: `Type ${DELETE_CONFIRMATION_WORD} exactly, in capitals, to confirm.`,
    };
  }

  return { ok: true, reason, description };
}

/** Builds the stored suspension record from a validated request. */
export function buildSuspension(params: {
  reason: ReasonOption<SuspensionReasonCode>;
  description: string;
  window: SuspensionWindow;
  restoreStatus: ListingStatus;
  actor: string;
  at: string;
}): ListingSuspension {
  return {
    reasonCode: params.reason.code,
    reasonLabel: params.reason.label,
    description: params.description,
    from: params.window.from,
    until: params.window.until,
    restoreStatus: params.restoreStatus,
    presetId: params.window.preset.id,
    suspendedBy: params.actor,
    suspendedAt: params.at,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// DUPLICATE DETECTION
// ─────────────────────────────────────────────────────────────────────────────

/** Last ten digits, so "+91 98290 12345" and "9829012345" compare equal. */
export function normalizePhone(phone?: string | null): string {
  if (!phone) return "";
  return phone.replace(/\D/g, "").slice(-10);
}

/** Lower-cased, punctuation- and whitespace-free, for tolerant text equality. */
export function normalizeText(text?: string | null): string {
  if (!text) return "";
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export interface DuplicateMatch {
  id: string;
  title: string;
  locality: string;
  status: ListingStatus;
  createdAt: string;
  /** Human-readable signals, e.g. "Same owner phone", "Identical address". */
  reasons: string[];
  /** Higher means more signals agreed. Used only for ordering. */
  score: number;
}

export const MAX_DUPLICATE_MATCHES = 6;

/**
 * Finds listings that may be duplicates of `target`, comparing only values
 * already stored internally.
 *
 * This is advisory only: nothing in the codebase acts on the result. A match
 * renders a warning for a human to judge and never triggers a rejection,
 * suspension, merge or deletion.
 */
export function findDuplicateMatches(
  target: Property,
  candidates: ReadonlyArray<Property>
): DuplicateMatch[] {
  const targetPhone = normalizePhone(target.landlordPhone);
  const targetAddress = normalizeText(
    `${target.address ?? ""}${target.locality ?? ""}${target.pincode ?? ""}`
  );
  const targetTitle = normalizeText(target.title);
  const targetLocality = normalizeText(target.locality);

  const matches: DuplicateMatch[] = [];

  for (const candidate of candidates) {
    if (candidate.id === target.id) continue;

    const reasons: string[] = [];
    let score = 0;

    const samePhone = Boolean(targetPhone) && normalizePhone(candidate.landlordPhone) === targetPhone;
    const sameAddress =
      Boolean(targetAddress) &&
      normalizeText(`${candidate.address ?? ""}${candidate.locality ?? ""}${candidate.pincode ?? ""}`) ===
        targetAddress;
    const sameTitle = Boolean(targetTitle) && normalizeText(candidate.title) === targetTitle;
    const sameLocality =
      Boolean(targetLocality) && normalizeText(candidate.locality) === targetLocality;

    if (sameAddress && samePhone) {
      reasons.push("Same owner and identical address");
      score += 3;
    } else if (sameAddress) {
      reasons.push("Identical address");
      score += 2;
    }

    if (sameTitle && sameLocality && !sameAddress) {
      reasons.push("Same title in the same locality");
      score += 2;
    }

    if (samePhone && !sameAddress && (sameTitle || sameLocality)) {
      reasons.push("Same owner phone in the same locality");
      score += 1;
    }

    if (reasons.length === 0) continue;

    matches.push({
      id: candidate.id,
      title: candidate.title,
      locality: candidate.locality,
      status: effectiveListingStatus(candidate),
      createdAt: candidate.createdAt,
      reasons,
      score,
    });
  }

  matches.sort((a, b) => b.score - a.score || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return matches.slice(0, MAX_DUPLICATE_MATCHES);
}

// ─────────────────────────────────────────────────────────────────────────────
// PHOTO RESOLUTION VERDICT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Thresholds for the only photo verdict this panel is willing to state.
 *
 * The judgement is made purely from the decoded pixel dimensions the browser
 * reports for an image it has already loaded — a measured fact, not a guess.
 * Blur, exposure and "does this look like the property" are explicitly out of
 * scope: there is no image-analysis service here, and inventing a verdict would
 * mislead the moderator making the call.
 */
export const GOOD_PHOTO_MIN_WIDTH = 1024;
export const GOOD_PHOTO_MIN_HEIGHT = 683;
export const LOW_PHOTO_MIN_WIDTH = 640;
export const LOW_PHOTO_MIN_HEIGHT = 480;

export type PhotoVerdict = "good" | "low" | "unknown";

export function photoResolutionVerdict(width?: number, height?: number): PhotoVerdict {
  if (!width || !height) return "unknown";
  if (width < LOW_PHOTO_MIN_WIDTH || height < LOW_PHOTO_MIN_HEIGHT) return "low";
  if (width >= GOOD_PHOTO_MIN_WIDTH && height >= GOOD_PHOTO_MIN_HEIGHT) return "good";
  return "unknown";
}
