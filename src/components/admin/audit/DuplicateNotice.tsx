"use client";

import { AlertTriangle, Copy, ShieldCheck } from "lucide-react";
import type { DuplicateMatch } from "@/lib/listing-moderation";
import { StatusPill } from "./AuditPrimitives";

/**
 * Result of the server-side duplicate check.
 *
 * A warning only. Nothing is rejected, suspended, merged or deleted because a
 * match appeared here — the moderator reads it and decides. Matching runs on
 * the server against normalised phone, address and title values, so the
 * browser never has to hold the catalogue to perform the comparison.
 */
export default function DuplicateNotice({
  matches,
  loading,
  error,
}: {
  matches: DuplicateMatch[];
  loading: boolean;
  error: string | null;
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#F5FAFB] border border-[#D5E7E9]">
        <Copy size={14} className="text-[#616D6E] shrink-0 animate-pulse" aria-hidden="true" />
        <p className="text-[12px] font-bold text-[#616D6E]">Checking for duplicate listings…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#EFF7F8] border border-[#B8DCE0]">
        <AlertTriangle size={14} className="text-[#925408] shrink-0" aria-hidden="true" />
        <p className="text-[12px] font-bold text-[#925408]">{error}</p>
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#EAF6F7] border border-[#A8D6DB]">
        <ShieldCheck size={14} className="text-[#222626] shrink-0" aria-hidden="true" />
        <p className="text-[12px] font-bold text-[#222626]">No duplicate match found</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#EFF7F8] border border-[#B8DCE0] overflow-hidden">
      <div className="flex items-start gap-2.5 px-4 py-2.5">
        <AlertTriangle size={15} className="text-[#925408] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[12px] font-black text-[#925408]">
            {matches.length} possible duplicate {matches.length === 1 ? "listing" : "listings"} found
          </p>
          <p className="text-[11px] font-semibold text-[#925408]/85 mt-0.5">
            Review these before approving. No action is taken automatically.
          </p>
        </div>
      </div>

      <ul className="border-t border-[#B8DCE0] divide-y divide-[#B8DCE0]/70 list-none">
        {matches.map((match) => (
          <li key={match.id} className="px-4 py-2.5 bg-white/45">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-[12px] font-black text-[#262A2B] break-words">{match.title}</p>
                <p className="text-[11px] font-bold text-[#616D6E] mt-0.5 break-all">
                  {match.locality} · ID {match.id}
                </p>
              </div>
              <StatusPill status={match.status} />
            </div>
            <p className="text-[11px] font-semibold text-[#925408] mt-1">
              {match.reasons.join(" · ")}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
