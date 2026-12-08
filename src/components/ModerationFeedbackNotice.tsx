"use client";

import { AlertTriangle, CalendarClock, PauseCircle } from "lucide-react";
import type { Property } from "@/types";
import {
  REJECTION_REASONS,
  effectiveListingStatus,
  findReason,
  formatJaipurDateTime,
  resolveSuspensionPhase,
} from "@/lib/listing-moderation";

/**
 * ── OWNER-FACING MODERATION NOTICE ──
 *
 * Tells an owner, on their own "My Properties" list, why a listing of theirs is
 * rejected or suspended and what the moderator wrote to them.
 *
 * Before this existed, `rejectionReason` was recorded when a listing was
 * rejected and then rendered nowhere: the owner saw a bare "Rejected" chip and
 * had no way to learn what to fix. The feedback was always written for them —
 * this is where they finally read it.
 *
 * WHAT THIS DELIBERATELY DOES NOT SHOW. The moderation record holds more than
 * the owner should see, so this reads a fixed, narrow set of fields rather than
 * spreading the record onto the page:
 *
 *   * `suspension.suspendedBy` / `moderatedBy` — which moderator acted. Internal
 *     staff identity is not the owner's business and naming an individual
 *     invites them to be contacted directly.
 *   * `auditHistory` — the full internal timeline, including earlier decisions,
 *     reversals and system events. The owner needs the decision that applies to
 *     them now, not the case file.
 *   * `suspension.restoreStatus` / `presetId` / `suspendedAt` — internal
 *     bookkeeping that would only confuse.
 *
 * Adding a field here means deciding, deliberately, that an owner should see it.
 */
export default function ModerationFeedbackNotice({ property }: { property: Property }) {
  const status = effectiveListingStatus(property);
  const suspension = property.suspension;
  const phase = resolveSuspensionPhase(suspension);

  // ── REJECTED ──
  if (status === "rejected") {
    const reason = findReason(REJECTION_REASONS, property.rejectionReasonCode);
    const feedback = property.rejectionReason?.trim();

    return (
      <section
        aria-label="Why this listing was rejected"
        className="rounded-2xl border-2 border-[#B8DCE0] bg-[#EAF6F7] p-3.5 sm:p-4"
      >
        <header className="flex items-start gap-2.5">
          <AlertTriangle size={16} className="text-[#2B6E76] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-[13px] font-black text-[#2B6E76]">
              This listing was not approved
            </h3>
            <p className="text-[11px] font-semibold text-[#2B6E76]/85 mt-0.5">
              Update the listing and it will be reviewed again.
            </p>
          </div>
        </header>

        {reason && (
          <p className="mt-3 text-[12px] font-bold text-[#262A2B]">
            Reason: <span className="font-semibold">{reason.label}</span>
          </p>
        )}

        {feedback && (
          // Rendered as text: React escapes it, and `whitespace-pre-line` keeps
          // the moderator's paragraph breaks. No HTML from the record is ever
          // interpreted as markup.
          <p className="mt-2 rounded-xl border border-[#B8DCE0] bg-white/70 px-3 py-2.5 text-[12px] font-medium leading-relaxed text-[#485051] whitespace-pre-line break-words">
            {feedback}
          </p>
        )}
      </section>
    );
  }

  // ── SUSPENDED, or a take-down scheduled to start later ──
  if (!suspension || (status !== "suspended" && phase !== "scheduled")) {
    return null;
  }

  const scheduled = phase === "scheduled";
  const description = suspension.description?.trim();

  return (
    <section
      aria-label={scheduled ? "Scheduled suspension details" : "Why this listing is suspended"}
      className="rounded-2xl border-2 border-[#DCC0D0] bg-[#F4E9F1] p-3.5 sm:p-4"
    >
      <header className="flex items-start gap-2.5">
        {scheduled ? (
          <CalendarClock size={16} className="text-[#6B2145] shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <PauseCircle size={16} className="text-[#6B2145] shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <h3 className="text-[13px] font-black text-[#6B2145]">
            {scheduled ? "This listing is scheduled to be suspended" : "This listing is suspended"}
          </h3>
          <p className="text-[11px] font-semibold text-[#6B2145]/85 mt-0.5">
            {scheduled
              ? "It stays visible to tenants until the start time below."
              : "It is hidden from tenant search until the suspension ends."}
          </p>
        </div>
      </header>

      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
        <div className="min-w-0">
          <dt className="text-[10px] font-black uppercase tracking-wide text-[#6B2145]/70">
            Suspended From
          </dt>
          <dd className="text-[12px] font-bold text-[#6B2145] break-words">
            <time dateTime={suspension.from}>{formatJaipurDateTime(suspension.from)}</time> IST
          </dd>
        </div>

        <div className="min-w-0">
          <dt className="text-[10px] font-black uppercase tracking-wide text-[#6B2145]/70">
            Suspended Until
          </dt>
          <dd className="text-[12px] font-bold text-[#6B2145] break-words">
            {suspension.until ? (
              <>
                <time dateTime={suspension.until}>{formatJaipurDateTime(suspension.until)}</time>{" "}
                IST
              </>
            ) : (
              "Until Further Notice"
            )}
          </dd>
        </div>

        <div className="min-w-0 sm:col-span-2">
          <dt className="text-[10px] font-black uppercase tracking-wide text-[#6B2145]/70">
            Reason
          </dt>
          <dd className="text-[12px] font-bold text-[#6B2145] break-words">
            {suspension.reasonLabel}
          </dd>
        </div>
      </dl>

      {description && (
        <p className="mt-2.5 rounded-xl border border-[#DCC0D0] bg-white/70 px-3 py-2.5 text-[12px] font-medium leading-relaxed text-[#485051] whitespace-pre-line break-words">
          {description}
        </p>
      )}

      {suspension.until && (
        <p className="mt-2.5 text-[11px] font-semibold text-[#6B2145]/80">
          Your listing goes live again automatically once this period ends. You do not need to do
          anything.
        </p>
      )}
    </section>
  );
}
