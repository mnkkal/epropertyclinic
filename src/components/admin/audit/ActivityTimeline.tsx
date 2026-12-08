"use client";

import { useId, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AuditEventType, ListingAuditEvent } from "@/types";
import { formatJaipurDateTime, STATUS_LABELS } from "@/lib/listing-moderation";

const EVENT_STYLES: Record<
  AuditEventType,
  { icon: LucideIcon; label: string; dot: string; text: string }
> = {
  submitted: {
    icon: Send,
    label: "Submitted for review",
    dot: "bg-[#EFF7F8] border-[#CCE2E5] text-[#485051]",
    text: "text-[#262A2B]",
  },
  approved: {
    icon: CheckCircle2,
    label: "Approved and published",
    dot: "bg-[#EAF6F7] border-[#A8D6DB] text-[#222626]",
    text: "text-[#222626]",
  },
  rejected: {
    icon: XCircle,
    label: "Rejected with feedback",
    dot: "bg-[#EAF6F7] border-[#B8DCE0] text-[#2B6E76]",
    text: "text-[#2B6E76]",
  },
  suspended: {
    icon: PauseCircle,
    label: "Suspended",
    dot: "bg-[#F4E9F1] border-[#DCC0D0] text-[#6B2145]",
    text: "text-[#6B2145]",
  },
  suspension_revoked: {
    icon: RotateCcw,
    label: "Suspension revoked",
    dot: "bg-[#EFF7F8] border-[#B8DCE0] text-[#925408]",
    text: "text-[#925408]",
  },
  auto_reactivated: {
    icon: PlayCircle,
    label: "Automatically reactivated",
    dot: "bg-[#EAF6F7] border-[#A8D6DB] text-[#222626]",
    text: "text-[#222626]",
  },
  updated: {
    icon: Clock,
    label: "Updated",
    dot: "bg-[#EFF7F8] border-[#CCE2E5] text-[#485051]",
    text: "text-[#262A2B]",
  },
  deleted: {
    icon: Trash2,
    label: "Permanently deleted",
    dot: "bg-[#EAF6F7] border-[#B8DCE0] text-[#2B6E76]",
    text: "text-[#2B6E76]",
  },
};

/**
 * The listing's moderation timeline, collapsed by default.
 *
 * Every entry is rendered from server-written fields only. Timestamps are
 * stored in UTC and displayed in Nagpur time, so two moderators reading the
 * same event see the same clock regardless of their device settings — nothing
 * here is derived from the browser's own clock.
 */
export default function ActivityTimeline({ events }: { events: ListingAuditEvent[] }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  // Newest first: the most recent decision is what a moderator is looking for.
  const ordered = [...events].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <section className="bg-white border border-[#CCE2E5] rounded-3xl overflow-hidden">
      <h3>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-[#F5FAFB] hover:bg-[#EFF7F8] transition text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#51A7B0]"
        >
          <span className="flex items-center gap-2 font-black text-[13px] text-[#262A2B]">
            <Clock size={15} className="text-[#51A7B0] shrink-0" aria-hidden="true" />
            <span>View Activity History ({ordered.length})</span>
          </span>
          <ChevronDown
            size={17}
            aria-hidden="true"
            className={`text-[#616D6E] shrink-0 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      </h3>

      <div id={panelId} hidden={!open} className="px-4 sm:px-5 pb-5 pt-4">
        {ordered.length === 0 ? (
          <p className="text-[12px] font-semibold text-[#616D6E]">
            No moderation activity has been recorded for this listing yet.
          </p>
        ) : (
          <ol className="relative space-y-4 list-none">
            {ordered.map((event, position) => {
              const style = EVENT_STYLES[event.type] ?? EVENT_STYLES.updated;
              const Icon = style.icon;
              const isLast = position === ordered.length - 1;

              // A suspension recorded with a start time later than the moment it
              // was recorded had not taken effect yet when it was written.
              const isScheduled =
                event.type === "suspended" &&
                Boolean(event.suspendedFrom) &&
                Date.parse(event.suspendedFrom as string) > Date.parse(event.at);
              const headline = isScheduled ? "Suspension scheduled" : style.label;

              // Only a real move between two different statuses is a transition.
              // A submission has nothing to move from, and legacy rows that
              // recorded the same status on both sides have not moved at all —
              // neither gets a line rather than an invented "— → X" or "X → X".
              const showTransition =
                Boolean(event.fromStatus) &&
                Boolean(event.toStatus) &&
                event.fromStatus !== event.toStatus;

              return (
                <li key={event.id} className="relative flex gap-3">
                  <div className="flex flex-col items-center shrink-0">
                    <span
                      className={`w-8 h-8 rounded-full border flex items-center justify-center ${style.dot}`}
                    >
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    {!isLast && <span className="flex-1 w-px bg-[#D5E7E9] mt-1" aria-hidden="true" />}
                  </div>

                  <div className="min-w-0 pb-1">
                    <p className={`text-[13px] font-black ${style.text}`}>{headline}</p>
                    <p className="text-[11px] font-bold text-[#616D6E] mt-0.5">
                      <time dateTime={event.at}>{formatJaipurDateTime(event.at)} IST</time>
                      {" · "}
                      {event.actor}
                    </p>

                    {showTransition && (
                      <p className="text-[11px] font-semibold text-[#485051] mt-1">
                        {STATUS_LABELS[event.fromStatus!]}
                        {" → "}
                        {STATUS_LABELS[event.toStatus!]}
                      </p>
                    )}

                    {event.reasonLabel && (
                      <p className="text-[11px] font-bold text-[#262A2B] mt-1">
                        Reason: <span className="font-semibold">{event.reasonLabel}</span>
                      </p>
                    )}

                    {event.suspendedFrom && (
                      <p className="text-[11px] font-semibold text-[#485051] mt-0.5">
                        From {formatJaipurDateTime(event.suspendedFrom)} ·{" "}
                        {event.suspendedUntil
                          ? `Until ${formatJaipurDateTime(event.suspendedUntil)}`
                          : "Until further notice"}
                      </p>
                    )}

                    {event.description && (
                      // `whitespace-pre-line` renders the moderator's line breaks;
                      // React escapes the text itself, so no markup can execute.
                      <p className="text-[12px] font-medium text-[#485051] mt-1.5 whitespace-pre-line break-words bg-[#F5FAFB] border border-[#D5E7E9] rounded-xl px-3 py-2">
                        {event.description}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
