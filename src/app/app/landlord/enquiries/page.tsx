"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  MessageCircle,
  Phone,
  Calendar,
  CheckCircle,
  Clock,
  User,
  Inbox,
  Send,
  Building,
  CalendarCheck,
  XCircle,
  RotateCcw,
} from "lucide-react";
import { Enquiry, ViewingRequest } from "@/types";
import { formatPrice, formatDate, formatTimeAgo, formatPhoneNumber } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";

export default function LandlordEnquiriesPage() {
  const { user, showToast } = useAuth();
  const [activeTab, setActiveTab] = useState<"enquiries" | "viewings">("enquiries");
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [viewings, setViewings] = useState<ViewingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("all");

  useEffect(() => {
    async function loadData() {
      if (!user) return;
      setLoading(true);
      try {
        const [eRes, vRes] = await Promise.all([
          fetch(`/api/enquiries?landlordId=${user.id}`).then((r) => r.json()),
          fetch(`/api/viewings?landlordId=${user.id}`).then((r) => r.json()),
        ]);
        setEnquiries(eRes.enquiries || []);
        setViewings(vRes.viewings || []);
      } catch (err) {
        console.error("Failed to load enquiries/viewings:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [user]);

  const updateEnquiryStatus = async (id: string, status: "new" | "contacted" | "closed") => {
    try {
      const res = await fetch("/api/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (data.success) {
        setEnquiries((prev) =>
          prev.map((e) => (e.id === id ? { ...e, status } : e))
        );
        showToast(`Enquiry marked as ${status}`, "info");
      }
    } catch {
      showToast("Failed to update status", "error");
    }
  };

  const updateViewingStatus = async (id: string, status: ViewingRequest["status"]) => {
    try {
      const res = await fetch(`/api/viewings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (data.success && data.viewing) {
        setViewings((prev) =>
          prev.map((v) => (v.id === id ? data.viewing : v))
        );
        showToast(`Viewing request marked as ${status}`, "success");
      }
    } catch {
      showToast("Failed to update viewing status", "error");
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <div className="card-heritage p-8 bg-white border-2 border-[#CCE2E5] shadow-xl space-y-4 rounded-3xl">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center mx-auto text-2xl border border-[#B8DCE0]">
            <Inbox size={28} />
          </div>
          <h1 className="text-xl font-black text-[#262A2B]">Owner Inquiries Inbox</h1>
          <p className="text-xs text-[#485051] leading-relaxed font-medium">
            Please sign in to your property owner account to view incoming tenant leads, WhatsApp chats, and schedule physical house visits in Nagpur.
          </p>
          <Link href="/login" className="btn-terracotta text-xs py-3 px-6 justify-center font-bold shadow-md">
            Sign In to View Inquiries →
          </Link>
        </div>
      </div>
    );
  }

  const pendingViewingsCount = viewings.filter((v) => v.status === "pending").length;

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B]">
            Tenant Leads & Visit Appointments
          </h1>
          <p className="text-xs text-[#485051] mt-0.5 font-medium">
            Manage inquiries, physical viewing requests, and direct WhatsApp chats with verified tenants.
          </p>
        </div>

        {/* Dual Tab Switcher */}
        <div className="flex items-center gap-2 bg-[#EFF7F8] p-1 rounded-2xl border border-[#CCE2E5] self-start sm:self-auto text-xs font-bold">
          <button
            onClick={() => setActiveTab("enquiries")}
            className={`px-4 py-2 rounded-xl transition flex items-center gap-1.5 ${
              activeTab === "enquiries"
                ? "bg-[#51A7B0] text-white shadow-xs"
                : "text-[#343434] hover:text-[#262A2B]"
            }`}
          >
            <MessageCircle size={14} />
            <span>Messages ({enquiries.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("viewings")}
            className={`px-4 py-2 rounded-xl transition flex items-center gap-1.5 ${
              activeTab === "viewings"
                ? "bg-[#51A7B0] text-white shadow-xs"
                : "text-[#343434] hover:text-[#262A2B]"
            }`}
          >
            <CalendarCheck size={14} />
            <span>Physical Visits ({viewings.length})</span>
            {pendingViewingsCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-[#343434] text-white text-[9px] font-black flex items-center justify-center">
                {pendingViewingsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ── TAB 1: TENANT MESSAGES ── */}
      {activeTab === "enquiries" && (
        <div className="space-y-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="card-heritage h-28 bg-[#EFF7F8] rounded-3xl animate-pulse" />
              ))}
            </div>
          ) : enquiries.length === 0 ? (
            <div className="card-heritage p-12 bg-white border-2 border-dashed border-[#CCE2E5] text-center space-y-3 rounded-3xl max-w-lg mx-auto shadow-sm">
              <div className="w-12 h-12 rounded-full bg-[#EFF7F8] text-[#51A7B0] flex items-center justify-center mx-auto text-xl border border-[#CCE2E5]">
                💬
              </div>
              <h3 className="font-black text-sm text-[#262A2B]">No tenant inquiries yet</h3>
              <p className="text-xs text-[#485051] max-w-xs mx-auto">
                Inquiries from genuine tenants for your Nagpur listings will appear here.
              </p>
            </div>
          ) : (
            enquiries.map((enq) => {
              const whatsappUrl = `https://wa.me/91${enq.senderPhone}?text=${encodeURIComponent(
                `Hello ${enq.senderName}! Thank you for your inquiry on Property Clinic regarding my property "${enq.propertyTitle}". I am happy to help you with the details.`
              )}`;

              return (
                <div
                  key={enq.id}
                  className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-3 hover:border-[#51A7B0] transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D5E7E9] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-[#262A2B]">{enq.senderName}</span>
                        <span className="text-xs font-mono text-[#616D6E] bg-[#EFF7F8] px-2 py-0.5 rounded border border-[#CCE2E5]">
                          {formatPhoneNumber(enq.senderPhone)}
                        </span>
                      </div>
                      <p className="text-xs text-[#485051] mt-0.5 font-medium">
                        Property: <strong className="text-[#262A2B]">{enq.propertyTitle}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#616D6E]">
                        {formatTimeAgo(enq.createdAt)}
                      </span>
                      <select
                        aria-label={`Enquiry status for ${enq.senderName} on ${enq.propertyTitle}`}
                        value={enq.status}
                        onChange={(e) => updateEnquiryStatus(enq.id, e.target.value as any)}
                        className="input-heritage text-xs font-bold text-[#262A2B] py-1 px-2.5"
                      >
                        <option value="new">New Lead</option>
                        <option value="contacted">Contacted</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-3 bg-[#EFF7F8]/60 rounded-2xl border border-[#CCE2E5] text-xs text-[#262A2B] font-medium leading-relaxed">
                    <p className="italic">"{enq.message}"</p>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div className="text-[11px] text-[#616D6E]">
                      {enq.preferredMoveInDate && (
                        <span>Target Move-in: <strong>{formatDate(enq.preferredMoveInDate)}</strong></span>
                      )}
                    </div>

                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-whatsapp text-xs py-2 px-3.5 rounded-xl font-bold flex items-center gap-1.5 shadow"
                    >
                      <MessageCircle size={14} />
                      <span>Reply on WhatsApp</span>
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ── TAB 2: PHYSICAL VIEWING VISITS ── */}
      {activeTab === "viewings" && (
        <div className="space-y-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="card-heritage h-32 bg-[#EFF7F8] rounded-3xl animate-pulse" />
              ))}
            </div>
          ) : viewings.length === 0 ? (
            <div className="card-heritage p-12 bg-white border-2 border-dashed border-[#CCE2E5] text-center space-y-3 rounded-3xl max-w-lg mx-auto shadow-sm">
              <div className="w-12 h-12 rounded-full bg-[#EFF7F8] text-[#51A7B0] flex items-center justify-center mx-auto text-xl border border-[#CCE2E5]">
                📅
              </div>
              <h3 className="font-black text-sm text-[#262A2B]">No viewing appointments requested</h3>
              <p className="text-xs text-[#485051] max-w-xs mx-auto">
                When tenants click "Request a Physical Viewing" on your property, their requested dates and times will appear here.
              </p>
            </div>
          ) : (
            viewings.map((viewing) => {
              const isPending = viewing.status === "pending";
              const isAccepted = viewing.status === "accepted";
              const isDeclined = viewing.status === "declined";

              const whatsappUrl = `https://wa.me/91${viewing.tenantPhone}?text=${encodeURIComponent(
                `Hello ${viewing.tenantName}! Regarding your visit request for "${viewing.propertyTitle}" on ${viewing.preferredDate} (${viewing.timeSlotLabel}): I have confirmed your appointment.`
              )}`;

              return (
                <div
                  key={viewing.id}
                  className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-3 hover:border-[#51A7B0] transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D5E7E9] pb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-[#262A2B]">{viewing.tenantName}</span>
                        <span className="text-xs font-mono text-[#616D6E] bg-[#EFF7F8] px-2 py-0.5 rounded border border-[#CCE2E5]">
                          {formatPhoneNumber(viewing.tenantPhone)}
                        </span>
                        {isPending && (
                          <span className="badge-heritage text-[10px]">
                            <Clock size={10} /> Pending Confirmation
                          </span>
                        )}
                        {isAccepted && (
                          <span className="badge-jaipur-verified text-[10px]">
                            <CheckCircle size={10} /> Visit Confirmed
                          </span>
                        )}
                        {isDeclined && (
                          <span className="badge-destructive text-[10px]">Declined</span>
                        )}
                      </div>
                      <p className="text-xs text-[#485051] mt-0.5 font-medium">
                        Property: <strong className="text-[#262A2B]">{viewing.propertyTitle}</strong>
                      </p>
                    </div>

                    {/* Visit Schedule Box */}
                    <div className="p-2.5 bg-[#EFF7F8] rounded-xl border border-[#CCE2E5] text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-[#2B6E76]">
                        <Calendar size={13} className="text-[#51A7B0]" />
                        <span>{viewing.preferredDate}</span>
                      </div>
                      <p className="text-[11px] text-[#485051] font-semibold">{viewing.timeSlotLabel}</p>
                    </div>
                  </div>

                  {viewing.message && (
                    <div className="p-3 bg-[#EFF7F8]/60 rounded-2xl border border-[#CCE2E5] text-xs text-[#262A2B] font-medium leading-relaxed">
                      <p className="italic">Note: "{viewing.message}"</p>
                    </div>
                  )}

                  {/* Actions: Accept, Decline & WhatsApp */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2">
                      {isPending && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateViewingStatus(viewing.id, "accepted")}
                            className="btn-royal-green text-xs py-1.5 px-3 rounded-xl font-bold flex items-center gap-1 shadow-xs"
                          >
                            <CheckCircle size={13} /> Accept Visit
                          </button>
                          <button
                            type="button"
                            onClick={() => updateViewingStatus(viewing.id, "declined")}
                            className="p-1.5 px-3 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold border border-rose-200"
                          >
                            <XCircle size={13} /> Decline
                          </button>
                        </>
                      )}
                      {isAccepted && (
                        <span className="text-xs text-[#343434] font-bold flex items-center gap-1">
                          <CheckCircle size={13} /> You accepted this visit appointment
                        </span>
                      )}
                    </div>

                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-whatsapp text-xs py-1.5 px-3.5 rounded-xl font-bold flex items-center gap-1.5 shadow-xs"
                    >
                      <MessageCircle size={14} />
                      <span>Confirm on WhatsApp</span>
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
