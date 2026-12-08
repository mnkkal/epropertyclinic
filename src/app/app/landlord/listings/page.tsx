"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Plus,
  Home,
  CheckCircle,
  Clock,
  XCircle,
  Eye,
  Trash2,
  Edit,
  AlertCircle,
  MessageCircle,
  ExternalLink,
  ShieldCheck,
  RotateCcw,
  Check,
  Pause,
  Play,
  Sliders,
  Settings,
} from "lucide-react";
import { Property } from "@/types";
import { formatPrice, formatTime12Hr } from "@/lib/utils";
import { effectiveListingStatus } from "@/lib/listing-moderation";
import { useAuth } from "@/context/AuthContext";
import ModerationFeedbackNotice from "@/components/ModerationFeedbackNotice";
import VerificationBadges from "@/components/VerificationBadges";
import VassgoVerifiedBadge from "@/components/VassgoVerifiedBadge";
import VassgoLogo from "@/components/VassgoLogo";

export default function LandlordListingsPage() {
  const { user, showToast } = useAuth();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit Rent & Deposit Modal State
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [editRent, setEditRent] = useState("");
  const [editDeposit, setEditDeposit] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Privacy & Contact Hours Modal State
  const [privacyProperty, setPrivacyProperty] = useState<Property | null>(null);
  const [contactStart, setContactStart] = useState("09:00");
  const [contactEnd, setContactEnd] = useState("20:30");
  const [inquiriesPaused, setInquiriesPaused] = useState(false);
  const [pausedReason, setPausedReason] = useState("Token advance received");
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  useEffect(() => {
    async function loadLandlordProperties() {
      // No signed-in owner means there is nothing of theirs to show. This used
      // to fall back to a hardcoded landlord id, which loaded another owner's
      // listings for anyone who opened the page — and those cards now carry
      // moderator feedback addressed to that owner.
      if (!user?.id) {
        setProperties([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const token =
          typeof window !== "undefined" ? localStorage.getItem("pc_user_token") : null;
        const res = await fetch(
          `/api/properties?landlordId=${encodeURIComponent(user.id)}`,
          { headers: token ? { "x-user-token": token } : undefined }
        );
        const data = await res.json();
        setProperties(data.properties || []);
      } catch (err) {
        console.error("Failed to load landlord properties:", err);
      } finally {
        setLoading(false);
      }
    }
    loadLandlordProperties();
  }, [user]);

  // 1-Click Availability / Rented Switch
  const handleToggleAvailability = async (id: string, currentlyAvailable: boolean) => {
    try {
      const res = await fetch(`/api/properties/${id}/availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !currentlyAvailable }),
      });
      const data = await res.json();
      if (data.success && data.property) {
        setProperties((prev) =>
          prev.map((p) => (p.id === id ? data.property : p))
        );
        showToast(
          !currentlyAvailable
            ? "Property confirmed available and active in Nagpur!"
            : "Property marked as Rented Out.",
          "success"
        );
      }
    } catch {
      showToast("Failed to update availability status", "error");
    }
  };

  // 1-Click Toggle Pause Inquiries Switch
  const handleTogglePauseInquiries = async (property: Property) => {
    const nextPaused = !property.inquiriesPaused;
    try {
      const res = await fetch(`/api/properties/${property.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inquiriesPaused: nextPaused,
          inquiriesPausedReason: nextPaused ? "Temporarily paused by owner" : "",
        }),
      });
      const data = await res.json();
      if (data.success && data.property) {
        setProperties((prev) =>
          prev.map((p) => (p.id === property.id ? data.property : p))
        );
        showToast(
          nextPaused
            ? "Inquiries paused! Tenants cannot contact or book visits until resumed."
            : "Inquiries resumed! Verified tenants can now contact you during active hours.",
          "success"
        );
      }
    } catch {
      showToast("Failed to update inquiry status", "error");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this listing?")) return;
    try {
      const res = await fetch(`/api/properties/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setProperties((prev) => prev.filter((p) => p.id !== id));
        showToast("Listing deleted successfully", "info");
      } else {
        showToast(data.error || "Failed to delete listing", "error");
      }
    } catch {
      showToast("Failed to delete listing", "error");
    }
  };

  const handleOpenEdit = (prop: Property) => {
    setEditingProperty(prop);
    setEditRent(String(prop.rent));
    setEditDeposit(String(prop.deposit));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProperty) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/properties/${editingProperty.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rent: !isNaN(parseInt(editRent)) ? parseInt(editRent) : editingProperty.rent,
          deposit: !isNaN(parseInt(editDeposit)) ? parseInt(editDeposit) : 0,
        }),
      });
      const data = await res.json();
      if (data.success && data.property) {
        setProperties((prev) =>
          prev.map((p) => (p.id === data.property.id ? data.property : p))
        );
        showToast("Listing rent & deposit updated!", "success");
        setEditingProperty(null);
      }
    } catch {
      showToast("Failed to update listing", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  // Open Privacy & Contact Hours Modal
  const handleOpenPrivacy = (prop: Property) => {
    setPrivacyProperty(prop);
    setContactStart(prop.contactHoursStart || "09:00");
    setContactEnd(prop.contactHoursEnd || "20:30");
    setInquiriesPaused(Boolean(prop.inquiriesPaused));
    setPausedReason(prop.inquiriesPausedReason || "Token advance received");
  };

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!privacyProperty) return;
    setSavingPrivacy(true);
    try {
      const res = await fetch(`/api/properties/${privacyProperty.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactHoursStart: contactStart,
          contactHoursEnd: contactEnd,
          inquiriesPaused: inquiriesPaused,
          inquiriesPausedReason: inquiriesPaused ? pausedReason : "",
        }),
      });
      const data = await res.json();
      if (data.success && data.property) {
        setProperties((prev) =>
          prev.map((p) => (p.id === data.property.id ? data.property : p))
        );
        showToast("Contact hours and privacy settings saved!", "success");
        setPrivacyProperty(null);
      }
    } catch {
      showToast("Failed to update privacy settings", "error");
    } finally {
      setSavingPrivacy(false);
    }
  };

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B]">
            My Nagpur Rental Listings
          </h1>
          <p className="text-xs text-[#485051] mt-0.5 font-medium">
            Manage your verified homes, set custom calling hours, and pause inquiries anytime.
          </p>
        </div>
        <Link
          href="/app/landlord/listings/new"
          className="btn-terracotta text-xs py-2.5 px-4 font-black shadow self-start sm:self-auto rounded-2xl flex items-center gap-1.5"
        >
          <Plus size={16} /> + List New Nagpur Property
        </Link>
      </div>

      {/* Listings List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="card-heritage h-32 bg-[#EFF7F8] rounded-3xl animate-pulse" />
          ))}
        </div>
      ) : properties.length === 0 ? (
        <div className="card-heritage p-12 bg-white border-2 border-dashed border-[#CCE2E5] text-center space-y-3 rounded-3xl max-w-lg mx-auto shadow-sm">
          <div className="flex justify-center mx-auto">
            <VassgoLogo size="lg" variant="full" />
          </div>
          <h2 className="font-black text-base text-[#262A2B]">No properties listed yet</h2>
          <p className="text-xs text-[#485051] max-w-sm mx-auto">
            Post your flat, floor, or house in Nagpur to start receiving direct verified tenant inquiries on WhatsApp.
          </p>
          <Link
            href="/app/landlord/listings/new"
            className="btn-terracotta inline-flex text-xs py-2.5 px-5 font-bold rounded-xl shadow"
          >
            + Post Property FREE
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {properties.map((property) => {
            const listingStatus = effectiveListingStatus(property);
            const isLive = listingStatus === "approved";
            const isRented = listingStatus === "rented";
            const isPending = listingStatus === "pending";
            const isRejected = listingStatus === "rejected";
            const isSuspended = listingStatus === "suspended";
            const isPaused = Boolean(property.inquiriesPaused);

            const startTime = formatTime12Hr(property.contactHoursStart || "09:00");
            const endTime = formatTime12Hr(property.contactHoursEnd || "20:30");

            return (
              <div
                key={property.id}
                className={`card-heritage p-4 sm:p-5 bg-white border-2 rounded-3xl shadow-sm space-y-4 transition-all ${
                  isPaused
                    ? "border-amber-300 bg-amber-50/30"
                    : "border-[#CCE2E5] hover:border-[#51A7B0]"
                }`}
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  {/* `max-w-full` because the parent stacks with `items-start` on
                      a phone: a column flex child aligned to the start sizes to
                      its own content, so without a cap this row grew past the
                      card and scrolled the whole page sideways. */}
                  <div className="flex items-center gap-3.5 min-w-0 max-w-full">
                    <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-slate-100 flex-shrink-0 border border-[#CCE2E5]">
                      <Image
                        src={property.images && property.images[0] ? property.images[0] : "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=200"}
                        alt={property.title}
                        fill
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/property/${property.id}`}
                          // `truncate` sets white-space: nowrap, and a nowrap flex
                          // item's min-content width is its full text width — so
                          // without min-w-0 it refuses to shrink and pushes the
                          // card past the viewport on a phone. This makes the
                          // truncation that was always intended actually happen.
                          className="font-black text-sm sm:text-base text-[#262A2B] hover:text-[#51A7B0] transition truncate min-w-0"
                        >
                          {property.title}
                        </Link>
                        {isLive && !isRented && !isPaused && (
                          <span className="badge-jaipur-verified text-[10px] flex items-center gap-1">
                            <VassgoVerifiedBadge size={11} />
                            <span>Active Live</span>
                          </span>
                        )}
                        {isLive && isPaused && (
                          <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
                            <Pause size={10} /> Inquiries Paused
                          </span>
                        )}
                        {isRented && (
                          <span className="bg-[#EFF7F8] text-[#616D6E] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#CCE2E5]">
                            Rented Out
                          </span>
                        )}
                        {isPending && (
                          <span className="badge-heritage text-[10px]">
                            <Clock size={10} /> Pending Moderation
                          </span>
                        )}
                        {isRejected && (
                          <span className="bg-[#EAF6F7] text-[#2B6E76] border border-[#B8DCE0] text-[10px] font-black px-2.5 py-0.5 rounded-full">
                            Rejected
                          </span>
                        )}
                        {isSuspended && (
                          <span className="bg-[#F4E9F1] text-[#6B2145] border border-[#DCC0D0] text-[10px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
                            <Pause size={10} /> Suspended
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#616D6E] font-semibold mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-[#51A7B0]">{property.id}</span>
                        <span>·</span>
                        <span>
                          {property.locality}, Nagpur ·{" "}
                          {property.propertyType === "Single Room"
                            ? "Single Room"
                            : property.bhkLabel || `${property.bhk} BHK`}{" "}
                          · {formatPrice(property.rent)}/mo
                        </span>
                      </p>

                      <div className="flex items-center gap-2.5 text-[11px] text-[#485051] mt-1.5 flex-wrap">
                        <span className="flex items-center gap-1 font-bold text-[#222626] bg-[#EAF6F7] px-2 py-0.5 rounded-md border border-[#A8D6DB]">
                          <Clock size={11} className="text-[#343434]" /> {startTime} – {endTime}
                        </span>
                        <span className="text-[10px] font-bold text-[#343434] bg-[#EFF7F8] px-2 py-0.5 rounded-md border border-[#CCE2E5]">
                          💧 {property.waterCharges || "Water Inc."}
                        </span>
                        <span className="text-[10px] font-bold text-[#51A7B0] bg-[#EFF7F8] px-2 py-0.5 rounded-md border border-[#CCE2E5]">
                          ⚡ {property.electricityCharges || "Metered"}
                        </span>
                        <span className="flex items-center gap-1 font-semibold">
                          <Eye size={12} className="text-[#51A7B0]" /> {property.views || 0} views
                        </span>
                        <span className="flex items-center gap-1 font-semibold">
                          <MessageCircle size={12} className="text-[#51A7B0]" /> {property.enquiriesCount || 0} leads
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions & Controls */}
                  <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
                    {/* 1-Click Pause Inquiries Toggle */}
                    {isLive && !isRented && (
                      <button
                        type="button"
                        onClick={() => handleTogglePauseInquiries(property)}
                        className={`text-xs px-3 py-1.5 rounded-xl font-black border transition flex items-center gap-1.5 ${
                          isPaused
                            ? "bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100"
                            : "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                        }`}
                        title={isPaused ? "Resume receiving inquiries" : "Pause new incoming inquiries"}
                      >
                        {isPaused ? <Play size={12} /> : <Pause size={12} />}
                        <span>{isPaused ? "Resume Inquiries" : "Pause Inquiries"}</span>
                      </button>
                    )}

                    {/* Privacy & Calling Hours Settings */}
                    <button
                      type="button"
                      onClick={() => handleOpenPrivacy(property)}
                      className="btn-sandstone text-xs py-1.5 px-3 rounded-xl font-bold flex items-center gap-1"
                    >
                      <Clock size={13} className="text-[#51A7B0]" /> Hours & Privacy
                    </button>

                    <Link
                      href={`/property/${property.id}`}
                      className="btn-sandstone text-xs py-1.5 px-3 rounded-xl font-bold flex items-center gap-1"
                    >
                      <ExternalLink size={12} /> View
                    </Link>

                    <button
                      onClick={() => handleOpenEdit(property)}
                      className="btn-sandstone text-xs py-1.5 px-3 rounded-xl font-bold flex items-center gap-1"
                    >
                      <Edit size={12} /> Edit Rent
                    </button>

                    <button
                      onClick={() => handleDelete(property.id)}
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
                      title="Delete Listing"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* Why this listing is rejected or suspended, in the owner's own
                    words from the moderator. Renders nothing for every other
                    status, so an approved or pending card is unchanged. */}
                <ModerationFeedbackNotice property={property} />
              </div>
            );
          })}
        </div>
      )}

      {/* ── PRIVACY & CONTACT HOURS SETTINGS MODAL ── */}
      {privacyProperty && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card-heritage w-full max-w-md p-6 bg-white rounded-3xl shadow-2xl border-2 border-[#CCE2E5] space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <div>
                <h3 className="font-black text-base text-[#262A2B]">Calling Hours & Privacy</h3>
                <p className="text-xs text-[#616D6E]">Control when tenants can reach you for this property</p>
              </div>
              <button
                onClick={() => setPrivacyProperty(null)}
                className="w-7 h-7 rounded-full bg-[#EFF7F8] text-[#616D6E] flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePrivacy} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Available From (AM/PM)</label>
                  <input
                    type="time"
                    required
                    value={contactStart}
                    onChange={(e) => setContactStart(e.target.value)}
                    className="input-heritage text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Available Until (PM)</label>
                  <input
                    type="time"
                    required
                    value={contactEnd}
                    onChange={(e) => setContactEnd(e.target.value)}
                    className="input-heritage text-xs font-bold"
                  />
                </div>
              </div>

              <div className="p-3 bg-[#EFF7F8] rounded-2xl border border-[#CCE2E5] text-xs text-[#485051] leading-relaxed">
                <p className="font-bold text-[#262A2B] mb-0.5">🔒 Strict Off-Hours Protection:</p>
                Outside of these hours, WhatsApp & visit scheduling buttons will show you as <strong>Offline</strong> so you are never disturbed late at night or early morning.
              </div>

              {/* Pause Inquiries Toggle */}
              <div className="p-4 bg-amber-50/60 rounded-2xl border border-amber-200 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <p className="text-xs font-black text-[#262A2B]">Pause All Inquiries</p>
                    <p className="text-[11px] text-[#616D6E]">Stop new tenant messages & visits temporarily</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={inquiriesPaused}
                    onChange={(e) => setInquiriesPaused(e.target.checked)}
                    className="w-5 h-5 accent-[#51A7B0] rounded cursor-pointer"
                  />
                </label>

                {inquiriesPaused && (
                  <div>
                    <label htmlFor="listing-hold-reason" className="block text-xs font-bold text-[#262A2B] mb-1">Reason for Hold (Optional)</label>
                    <select
                      id="listing-hold-reason"
                      value={pausedReason}
                      onChange={(e) => setPausedReason(e.target.value)}
                      className="input-heritage text-xs font-bold"
                    >
                      <option value="Token advance received">Token advance received from tenant</option>
                      <option value="Currently finalizing with tenant">Currently finalizing tenancy agreement</option>
                      <option value="Owner traveling">Owner out of town / traveling</option>
                      <option value="Under maintenance or painting">Under minor repair or painting</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2 border-t border-[#D5E7E9]">
                <button
                  type="button"
                  onClick={() => setPrivacyProperty(null)}
                  className="btn-sandstone flex-1 text-xs justify-center py-2.5 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPrivacy}
                  className="btn-terracotta flex-1 text-xs justify-center py-2.5 font-bold shadow-md"
                >
                  {savingPrivacy ? "Saving..." : "Save Privacy Settings"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT RENT & DEPOSIT MODAL ── */}
      {editingProperty && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card-heritage w-full max-w-md p-6 bg-white rounded-3xl shadow-2xl border-2 border-[#CCE2E5] space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <h3 className="font-black text-base text-[#262A2B]">Edit Rent & Deposit</h3>
              <button
                onClick={() => setEditingProperty(null)}
                className="w-7 h-7 rounded-full bg-[#EFF7F8] text-[#616D6E] flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Monthly Rent (₹) *</label>
                <input
                  type="number"
                  required
                  value={editRent}
                  onChange={(e) => setEditRent(e.target.value)}
                  className="input-heritage text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Security Deposit (₹) *</label>
                <input
                  type="number"
                  required
                  value={editDeposit}
                  onChange={(e) => setEditDeposit(e.target.value)}
                  className="input-heritage text-xs font-bold"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-[#D5E7E9]">
                <button
                  type="button"
                  onClick={() => setEditingProperty(null)}
                  className="btn-sandstone flex-1 text-xs justify-center py-2.5 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-terracotta flex-1 text-xs justify-center py-2.5 font-bold shadow-md"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
