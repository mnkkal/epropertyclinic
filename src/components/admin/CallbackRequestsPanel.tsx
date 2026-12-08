"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Headphones, PhoneCall } from "lucide-react";
import type { CallbackNotes, CallbackRequest, CallbackStatus } from "@/types";
import { formatIndianMobileDisplay } from "@/lib/callback-validation";

export type CallbackRequestWithCount = CallbackRequest & {
  requestsToday?: number;
};

interface CallbackRequestsPanelProps {
  requests: CallbackRequestWithCount[];
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  showToast: (
    text: string,
    type?: "success" | "error" | "info" | "warning"
  ) => void;
  onRequestUpdated: (updated: CallbackRequestWithCount) => void;
}

type FilterKey = "all" | "new" | "handling" | "couldnt_reach" | "done" | "cancelled_by_customer";

function formatAskedTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const tz = "Asia/Kolkata";
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: tz });
  const yesterdayKey = new Date(Date.now() - 86400000).toLocaleDateString("en-CA", {
    timeZone: tz,
  });
  const itemKey = date.toLocaleDateString("en-CA", { timeZone: tz });
  const timeStr = date.toLocaleTimeString("en-IN", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).toUpperCase();

  if (itemKey === todayKey) return `Today\n${timeStr}`;
  if (itemKey === yesterdayKey) return `Yesterday\n${timeStr}`;
  const dayStr = date.toLocaleDateString("en-IN", {
    timeZone: tz,
    day: "numeric",
    month: "short",
  });
  return `${dayStr}\n${timeStr}`;
}

function formatTimeOnly(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date
    .toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toUpperCase();
}

function StatusBadge({
  status,
  triesCount,
}: {
  status: CallbackStatus;
  triesCount?: number;
}) {
  if (status === "new") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FEF3C7] text-[#92400E] border border-[#B8DCE0]">
        New
      </span>
    );
  }
  if (status === "handling") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#E0E7FF] text-[#3730A3] border border-[#C7D2FE]">
        Handling
      </span>
    );
  }
  if (status === "couldnt_reach") {
    return (
      <div className="inline-flex flex-col items-start gap-0.5">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]">
          Couldn’t reach
        </span>
        {Boolean(triesCount && triesCount > 0) && (
          <span className="text-[10px] font-bold text-[#7A6155] pl-1">
            {triesCount} {triesCount === 1 ? "try" : "tries"}
          </span>
        )}
      </div>
    );
  }
  if (status === "done") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]">
        Done
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white text-[#485051] border border-dashed border-[#CDB9A2]">
      Cancelled by customer
    </span>
  );
}

export default function CallbackRequestsPanel({
  requests,
  selectedId,
  onSelectId,
  adminFetch,
  showToast,
  onRequestUpdated,
}: CallbackRequestsPanelProps) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [resultChoice, setResultChoice] = useState<CallbackStatus>("handling");
  const [notes, setNotes] = useState<CallbackNotes>({
    whatTheyWantToDo: "",
    theirRequirement: "",
    problemTheyFace: "",
    whatWeDidNextStep: "",
  });
  const [takingBusy, setTakingBusy] = useState(false);
  const [savingBusy, setSavingBusy] = useState(false);

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === selectedId) || null,
    [requests, selectedId]
  );

  // Sync editor form when selected request changes
  useEffect(() => {
    if (!selectedRequest) return;
    setResultChoice(
      selectedRequest.status === "new" ? "handling" : selectedRequest.status
    );
    setNotes({
      whatTheyWantToDo: selectedRequest.notes?.whatTheyWantToDo || "",
      theirRequirement: selectedRequest.notes?.theirRequirement || "",
      problemTheyFace: selectedRequest.notes?.problemTheyFace || "",
      whatWeDidNextStep: selectedRequest.notes?.whatWeDidNextStep || "",
    });
  }, [selectedRequest?.id, selectedRequest?.updatedAt]);

  const counts = useMemo(() => {
    return {
      all: requests.length,
      new: requests.filter((r) => r.status === "new").length,
      handling: requests.filter((r) => r.status === "handling").length,
      couldnt_reach: requests.filter((r) => r.status === "couldnt_reach").length,
      done: requests.filter((r) => r.status === "done").length,
      cancelled_by_customer: requests.filter(
        (r) => r.status === "cancelled_by_customer"
      ).length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (filter === "all") return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  const handleTakeCall = async () => {
    if (!selectedRequest) return;
    setTakingBusy(true);
    try {
      const res = await adminFetch("/api/callback-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "take", id: selectedRequest.id }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.request) {
        onRequestUpdated({
          ...data.request,
          requestsToday: selectedRequest.requestsToday,
        });
        showToast(
          `Assigned to ${data.request.handledBy || "you"} — status set to Handling`,
          "success"
        );
      } else {
        showToast(data.error || "Could not take request", "error");
      }
    } catch {
      showToast("Network error updating request", "error");
    } finally {
      setTakingBusy(false);
    }
  };

  const handleSave = async () => {
    if (!selectedRequest) return;
    setSavingBusy(true);
    try {
      const res = await adminFetch("/api/callback-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          id: selectedRequest.id,
          status: resultChoice,
          notes,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.request) {
        onRequestUpdated({
          ...data.request,
          requestsToday: selectedRequest.requestsToday,
        });
        showToast("Call back details & status saved", "success");
      } else {
        showToast(data.error || "Could not save changes", "error");
      }
    } catch {
      showToast("Network error saving request", "error");
    } finally {
      setSavingBusy(false);
    }
  };

  // ── DETAIL VIEW (Page 9 / screen 29) ──
  if (selectedRequest) {
    const mobileFormatted = formatIndianMobileDisplay(selectedRequest.mobile);
    const isCancelled = selectedRequest.status === "cancelled_by_customer";

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onSelectId(null)}
          className="inline-flex items-center gap-1 text-xs font-extrabold text-[#F5B097] hover:text-white hover:underline cursor-pointer"
        >
          <ArrowLeft size={14} /> All call back requests
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl sm:text-2xl font-black text-white font-sans">
            {selectedRequest.requestCode} ·{" "}
            {selectedRequest.customerName || "New customer"}
          </h2>
          <StatusBadge
            status={selectedRequest.status}
            triesCount={selectedRequest.triesCount}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* LEFT COLUMN: CUSTOMER */}
          <div className="bg-white rounded-2xl border-2 border-[#CCE2E5] p-5 space-y-3 shadow-sm">
            <p className="text-[11px] font-black tracking-wider uppercase text-[#2B6E76]">
              CUSTOMER
            </p>

            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-[120px_1fr] items-baseline gap-2">
                <span className="font-bold text-[#7A6155]">Name</span>
                <span className="font-bold text-[#262A2B]">
                  {selectedRequest.customerName || "New customer"}{" "}
                  <span className="font-medium text-[#7A6155]">
                    (
                    {selectedRequest.loggedIn
                      ? `logged in · ${selectedRequest.userRoleLabel || "user"}`
                      : "not logged in"}
                    )
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                <span className="font-bold text-[#7A6155]">Mobile</span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-extrabold text-sm text-[#51A7B0]">
                    {mobileFormatted}
                  </span>
                  <a
                    href={`tel:+91${selectedRequest.mobile}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#343434] hover:bg-[#222626] text-white text-xs font-extrabold shadow-xs transition"
                  >
                    <PhoneCall size={13} /> Call
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-[120px_1fr] items-baseline gap-2">
                <span className="font-bold text-[#7A6155]">Email</span>
                <span className="font-semibold text-[#262A2B]">
                  {selectedRequest.email || "—"}
                </span>
              </div>

              <div className="grid grid-cols-[120px_1fr] items-baseline gap-2">
                <span className="font-bold text-[#7A6155]">Asked from</span>
                <span className="font-semibold text-[#262A2B]">
                  {selectedRequest.askedFrom}
                </span>
              </div>

              <div className="grid grid-cols-[120px_1fr] items-baseline gap-2">
                <span className="font-bold text-[#7A6155]">Listing</span>
                <span className="font-semibold text-[#262A2B]">
                  {selectedRequest.draftListingSummary || "—"}
                </span>
              </div>

              <div className="grid grid-cols-[120px_1fr] items-baseline gap-2">
                <span className="font-bold text-[#7A6155]">Call time chosen</span>
                <span className="font-semibold text-[#262A2B]">
                  {selectedRequest.callTime}
                </span>
              </div>

              <div className="grid grid-cols-[120px_1fr] items-baseline gap-2">
                <span className="font-bold text-[#7A6155]">Asked at</span>
                <span className="font-semibold text-[#262A2B]">
                  {formatAskedTimestamp(selectedRequest.createdAt).replace("\n", " ")}
                </span>
              </div>

              <div className="grid grid-cols-[120px_1fr] items-baseline gap-2">
                <span className="font-bold text-[#7A6155]">Requests today</span>
                <span className="font-semibold text-[#262A2B]">
                  {selectedRequest.requestsToday || 1} of 3
                </span>
              </div>
            </div>

            <div className="mt-3 p-3.5 rounded-xl bg-[#F5FAFB] border border-[#CCE2E5] space-y-1">
              <p className="text-[11px] font-extrabold text-[#925408]">
                Customer’s description
              </p>
              <p className="text-xs font-semibold text-[#262A2B] leading-relaxed">
                {selectedRequest.description || "No description provided."}
              </p>
            </div>
          </div>

          {/* RIGHT COLUMN: OUR TEAM */}
          <div className="bg-white rounded-2xl border-2 border-[#CCE2E5] p-5 space-y-4 shadow-sm">
            <p className="text-[11px] font-black tracking-wider uppercase text-[#2B6E76]">
              OUR TEAM
            </p>

            <div>
              <button
                type="button"
                onClick={handleTakeCall}
                disabled={takingBusy || isCancelled}
                className="w-full h-11 rounded-xl bg-[#343434] hover:bg-[#222626] text-white text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Headphones size={16} />
                {takingBusy
                  ? "Claiming…"
                  : selectedRequest.handledBy && selectedRequest.handlingSince
                  ? `Handling: ${selectedRequest.handledBy} · since ${formatTimeOnly(
                      selectedRequest.handlingSince
                    )}`
                  : "I’ll call this customer"}
              </button>
              <p className="mt-1.5 text-[11px] text-[#7A6155]">
                After tapping: all staff see “Handling: [your name] · since [time]”, so only one person calls.
              </p>
            </div>

            {/* Result of the call */}
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold text-[#262A2B]">
                Result of the call
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: "done", label: "Done — solved" },
                    { key: "couldnt_reach", label: "Couldn’t reach" },
                    { key: "handling", label: "Still handling" },
                  ] as const
                ).map((opt) => {
                  const active = resultChoice === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={isCancelled}
                      onClick={() => setResultChoice(opt.key)}
                      className={`px-3.5 py-2 rounded-full text-xs font-extrabold border transition cursor-pointer disabled:opacity-50 ${
                        active
                          ? "bg-[#51A7B0] border-[#51A7B0] text-white"
                          : "bg-white border-[#CCE2E5] text-[#262A2B] hover:bg-[#F5FAFB]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Staff Note Boxes */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">
                  What they want to do
                </label>
                <input
                  type="text"
                  value={notes.whatTheyWantToDo}
                  onChange={(e) =>
                    setNotes((prev) => ({
                      ...prev,
                      whatTheyWantToDo: e.target.value,
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#CCE2E5] focus:border-[#51A7B0] bg-white text-xs font-semibold text-[#262A2B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">
                  Their requirement
                </label>
                <input
                  type="text"
                  value={notes.theirRequirement}
                  onChange={(e) =>
                    setNotes((prev) => ({
                      ...prev,
                      theirRequirement: e.target.value,
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#CCE2E5] focus:border-[#51A7B0] bg-white text-xs font-semibold text-[#262A2B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">
                  Problem they face
                </label>
                <input
                  type="text"
                  value={notes.problemTheyFace}
                  onChange={(e) =>
                    setNotes((prev) => ({
                      ...prev,
                      problemTheyFace: e.target.value,
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#CCE2E5] focus:border-[#51A7B0] bg-white text-xs font-semibold text-[#262A2B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">
                  What we did / next step
                </label>
                <input
                  type="text"
                  value={notes.whatWeDidNextStep}
                  onChange={(e) =>
                    setNotes((prev) => ({
                      ...prev,
                      whatWeDidNextStep: e.target.value,
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#CCE2E5] focus:border-[#51A7B0] bg-white text-xs font-semibold text-[#262A2B] outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={savingBusy || isCancelled}
                className="px-6 h-10 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
              >
                {savingBusy ? "Saving…" : "Save"}
              </button>
              <span className="text-[11px] text-[#7A6155]">
                Your name and the time are saved automatically
              </span>
            </div>

            {/* HISTORY */}
            <div className="pt-3 border-t border-[#D5E7E9] space-y-2">
              <p className="text-[11px] font-black tracking-wider uppercase text-[#2B6E76]">
                HISTORY
              </p>
              <div className="space-y-1.5 text-xs">
                {(selectedRequest.history || []).map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-[75px_110px_1fr] gap-2 items-baseline text-[#485051]"
                  >
                    <span className="font-bold text-[#7A6155]">
                      {formatTimeOnly(item.at)}
                    </span>
                    <span className="font-bold text-[#262A2B] truncate">
                      {item.staffName || "—"}
                    </span>
                    <span>{item.action}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── LIST VIEW (Page 8 / screen 28) ──
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <img
            src="/icons/need-help/emoji-request-a-call-back@2x.png"
            alt=""
            width={22}
            height={22}
            className="w-[22px] h-[22px] object-contain"
          />
          <h2 className="text-lg sm:text-xl font-black text-white font-sans">
            Call back requests
          </h2>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "new", label: `New ${counts.new}` },
              { key: "handling", label: `Handling${counts.handling ? ` ${counts.handling}` : ""}` },
              { key: "couldnt_reach", label: "Couldn’t reach" },
              { key: "done", label: "Done" },
              { key: "cancelled_by_customer", label: "Cancelled" },
              { key: "all", label: "All" },
            ] as const
          ).map((chip) => {
            const active = filter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                  active
                    ? "bg-[#51A7B0] text-white border-[#51A7B0]"
                    : "bg-[#EFF7F8] text-[#262A2B] border-[#CCE2E5] hover:bg-white"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-2xl border-2 border-[#CCE2E5] shadow-sm overflow-x-auto">
        {filteredRequests.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2 text-xs text-[#7A6155]">
            <p className="font-bold text-[#262A2B] text-sm">
              No call back requests in this filter
            </p>
            <p>
              When a visitor submits “Request a call back” from Need help?, it appears here live.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#D5E7E9] text-[10px] font-black tracking-wider uppercase text-[#3F9099] bg-[#F5FAFB]">
                <th className="py-3 px-4">REQUEST ID</th>
                <th className="py-3 px-3">ASKED</th>
                <th className="py-3 px-3">CUSTOMER</th>
                <th className="py-3 px-3">MOBILE</th>
                <th className="py-3 px-3">ASKED FROM</th>
                <th className="py-3 px-3">CALL TIME</th>
                <th className="py-3 px-3">DESCRIPTION</th>
                <th className="py-3 px-3">STATUS</th>
                <th className="py-3 px-4">HANDLED BY</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E3D1] text-xs">
              {filteredRequests.map((req) => (
                <tr
                  key={req.id}
                  onClick={() => onSelectId(req.id)}
                  className={`cursor-pointer transition ${
                    req.status === "new"
                      ? "bg-[#FFFBEB]/60 hover:bg-[#FEF3C7]/40"
                      : "hover:bg-[#F5FAFB]"
                  }`}
                >
                  <td className="py-3.5 px-4 font-extrabold text-[#262A2B] whitespace-nowrap">
                    {req.requestCode}
                  </td>
                  <td className="py-3.5 px-3 text-[#485051] whitespace-pre-line leading-tight">
                    {formatAskedTimestamp(req.createdAt)}
                  </td>
                  <td className="py-3.5 px-3">
                    <p className="font-bold text-[#262A2B]">
                      {req.customerName || "New customer"}
                    </p>
                    <p className="text-[11px] text-[#7A6155]">
                      {req.loggedIn
                        ? `logged in · ${req.userRoleLabel || "user"}`
                        : "not logged in"}
                    </p>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <a
                      href={`tel:+91${req.mobile}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-extrabold text-[#51A7B0] hover:underline"
                    >
                      {formatIndianMobileDisplay(req.mobile)}
                    </a>
                  </td>
                  <td className="py-3.5 px-3">
                    <p className="font-semibold text-[#262A2B]">{req.askedFrom}</p>
                    {req.draftListingSummary && (
                      <p className="text-[11px] text-[#7A6155]">draft listing</p>
                    )}
                  </td>
                  <td className="py-3.5 px-3 font-medium text-[#262A2B]">
                    {req.callTime}
                  </td>
                  <td className="py-3.5 px-3 max-w-[220px] text-[#262A2B]">
                    <span className="line-clamp-2">
                      {req.description || "—"}
                    </span>
                  </td>
                  <td className="py-3.5 px-3">
                    <StatusBadge
                      status={req.status}
                      triesCount={req.triesCount}
                    />
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#485051]">
                    {req.handledBy || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
