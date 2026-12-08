"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { ListingStatus } from "@/types";
import { STATUS_LABELS } from "@/lib/listing-moderation";

/**
 * The small shared pieces the Inspect & Audit panel is built from.
 *
 * They exist so the panel reads as one surface rather than a dozen ad-hoc
 * layouts, and so the rule about never inventing data lives in one place:
 * `FieldRow` is the only thing that decides what an empty value looks like.
 */

/** A warm-white information card with a sandstone border and a titled header. */
export function AuditCard({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="bg-white border border-[#CCE2E5] rounded-3xl overflow-hidden shadow-[0_2px_6px_rgba(44,29,24,0.04)]">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-[#F5FAFB] border-b border-[#D5E7E9]">
        <h3 className="flex items-center gap-2 font-black text-[13px] text-[#262A2B]">
          <Icon size={15} className="text-[#51A7B0] shrink-0" aria-hidden="true" />
          <span>{title}</span>
        </h3>
        {action}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/**
 * One label/value pair.
 *
 * An absent optional value renders a quiet "Not Provided" in place of the
 * value, keeping the row height identical so the grid never shifts. `0` and
 * `false` are real answers — a zero deposit, no balconies — and are printed as
 * such rather than being mistaken for "missing".
 */
export function FieldRow({
  label,
  value,
  wide,
}: {
  label: string;
  value: ReactNode;
  wide?: boolean;
}) {
  const isMissing =
    value === null ||
    value === undefined ||
    value === "" ||
    (typeof value === "number" && Number.isNaN(value));

  return (
    <div className={wide ? "sm:col-span-2 min-w-0" : "min-w-0"}>
      <dt className="text-[11px] font-bold uppercase tracking-wide text-[#616D6E]">{label}</dt>
      <dd
        className={`mt-0.5 text-[13px] font-bold break-words ${
          isMissing ? "text-[#A08D80] italic font-semibold" : "text-[#262A2B]"
        }`}
      >
        {isMissing ? "Not Provided" : value}
      </dd>
    </div>
  );
}

/** Two-column grid on wide screens, single column below. */
export function FieldGrid({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">{children}</dl>;
}

const STATUS_TONES: Record<ListingStatus, string> = {
  // Green is reserved for verified / approved states.
  approved: "bg-[#EAF6F7] text-[#222626] border-[#A8D6DB]",
  pending: "bg-[#EFF7F8] text-[#925408] border-[#B8DCE0]",
  rejected: "bg-[#EAF6F7] text-[#2B6E76] border-[#B8DCE0]",
  suspended: "bg-[#F4E9F1] text-[#6B2145] border-[#DCC0D0]",
  rented: "bg-[#EFF7F8] text-[#485051] border-[#CCE2E5]",
  inactive: "bg-[#F3EFEA] text-[#6E5A4E] border-[#DFD3C6]",
};

export function StatusPill({
  status,
  size = "sm",
}: {
  status: ListingStatus;
  size?: "sm" | "md";
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-black whitespace-nowrap ${
        STATUS_TONES[status] ?? STATUS_TONES.inactive
      } ${size === "md" ? "text-[11px] px-3 py-1" : "text-[10px] px-2.5 py-0.5"}`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

/** A compact selected-amenity chip, matching the owner form's tag styling. */
export function AmenityChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFF7F8] border border-[#CCE2E5] text-[12px] font-bold text-[#262A2B]">
      {label}
    </span>
  );
}

/** Inline validation message, tied to its field by `aria-describedby`. */
export function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-[11px] font-bold text-[#A32A12]">
      {message}
    </p>
  );
}
