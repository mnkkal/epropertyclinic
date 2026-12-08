"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  Heart,
  MessageCircle,
  CheckCircle,
  Building,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Sparkles,
  LogIn,
  Calendar,
  CalendarCheck,
  User,
  Clock,
} from "lucide-react";
import PropertyCard from "@/components/PropertyCard";
import { Property, Enquiry, ViewingRequest } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { formatDate, formatPrice, formatPhoneNumber } from "@/lib/utils";

export default function TenantHomePage() {
  const { user, favorites } = useAuth();
  const [recommended, setRecommended] = useState<Property[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [viewings, setViewings] = useState<ViewingRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadTenantData() {
      if (!user) return;
      setLoading(true);
      try {
        const [pRes, eRes, vRes] = await Promise.all([
          fetch("/api/properties?city=Nagpur").then((r) => r.json()),
          fetch(`/api/enquiries?senderId=${user.id}`).then((r) => r.json()),
          fetch(`/api/viewings?tenantId=${user.id}`).then((r) => r.json()),
        ]);
        setRecommended((pRes.properties || []).slice(0, 3));
        setEnquiries(eRes.enquiries || []);
        setViewings(vRes.viewings || []);
      } catch (err) {
        console.error("Failed to load tenant data:", err);
      } finally {
        setLoading(false);
      }
    }
    loadTenantData();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <div className="card-heritage p-8 bg-white border-2 border-[#CCE2E5] shadow-xl space-y-4 rounded-3xl">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center mx-auto text-2xl border border-[#B8DCE0]">
            <Search size={28} />
          </div>
          <h1 className="text-xl font-black text-[#262A2B]">Tenant Account Portal</h1>
          <p className="text-xs text-[#485051] leading-relaxed font-medium">
            Please sign in to track your shortlisted properties, view sent inquiries, and manage your viewing appointments in Nagpur.
          </p>
          <Link href="/login" className="btn-terracotta text-xs py-3 px-6 justify-center font-bold shadow-md">
            <LogIn size={15} /> Sign In to Tenant Account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 pb-24 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#2B6E76] bg-[#EAF6F7] px-2.5 py-0.5 rounded-full border border-[#B8DCE0]">
              Nagpur Renter Hub
            </span>
            <span className="badge-jaipur-verified text-[10px]">
              <CheckCircle size={10} /> Verified Tenant Member
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B] mt-1">
            Hi, {user.name} 👋
          </h1>
          <p className="text-xs text-[#485051] mt-0.5 font-medium">
            Track your saved Nagpur homes, physical viewing appointments, and direct owner chats.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/app/tenant/profile"
            className="btn-sandstone text-xs py-2 px-3.5 rounded-xl font-bold flex items-center gap-1.5"
          >
            <User size={14} /> My Preferences
          </Link>
          <Link
            href="/search"
            className="btn-terracotta text-xs py-2 px-4 rounded-xl font-bold shadow flex items-center gap-1.5"
          >
            <Search size={14} /> Search Nagpur Homes
          </Link>
        </div>
      </div>

      {/* Quick Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/app/tenant/shortlist"
          className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] hover:border-[#51A7B0] rounded-3xl shadow-sm transition group"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center border border-[#B8DCE0]">
              <Heart size={20} className="fill-[#51A7B0]" />
            </div>
            <span className="text-2xl font-black text-[#262A2B]">{favorites.length}</span>
          </div>
          <h3 className="font-extrabold text-sm text-[#262A2B]">Saved Nagpur Shortlist</h3>
          <p className="text-xs text-[#616D6E] mt-0.5">Your favourite homes in Nagpur</p>
        </Link>

        <div className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-2xl bg-[#EAF6F7] text-[#222626] flex items-center justify-center border border-[#A8D6DB]">
              <CalendarCheck size={20} />
            </div>
            <span className="text-2xl font-black text-[#262A2B]">{viewings.length}</span>
          </div>
          <h3 className="font-extrabold text-sm text-[#262A2B]">Physical Viewing Visits</h3>
          <p className="text-xs text-[#616D6E] mt-0.5">Scheduled site visit appointments</p>
        </div>

        <div className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-2xl bg-[#EFF7F8] text-[#2B6E76] flex items-center justify-center border border-[#CCE2E5]">
              <MessageCircle size={20} />
            </div>
            <span className="text-2xl font-black text-[#262A2B]">{enquiries.length}</span>
          </div>
          <h3 className="font-extrabold text-sm text-[#262A2B]">Sent Inquiries</h3>
          <p className="text-xs text-[#616D6E] mt-0.5">Direct messages to Nagpur owners</p>
        </div>
      </div>

      {/* ── SCHEDULED PHYSICAL VISITS TRACKER ── */}
      {viewings.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-black text-[#262A2B] flex items-center gap-2">
            <CalendarCheck size={18} className="text-[#51A7B0]" /> My Viewing Visits
          </h2>
          <div className="space-y-3">
            {viewings.map((v) => (
              <div
                key={v.id}
                className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm text-[#262A2B]">{v.propertyTitle}</span>
                    {v.status === "accepted" ? (
                      <span className="badge-jaipur-verified text-[10px]">
                        ✓ Confirmed by Owner
                      </span>
                    ) : v.status === "declined" ? (
                      <span className="badge-destructive text-[10px]">Declined</span>
                    ) : (
                      <span className="badge-heritage text-[10px]">
                        <Clock size={10} /> Pending Owner Confirmation
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#616D6E] font-medium mt-1">
                    Landlord: <strong>{v.landlordName}</strong> · Visit Date: <strong>{v.preferredDate} ({v.timeSlotLabel})</strong>
                  </p>
                </div>

                <Link
                  href={`/property/${v.propertyId}`}
                  className="btn-sandstone text-xs py-1.5 px-3 rounded-xl font-bold self-end sm:self-auto"
                >
                  View Property →
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── RECOMMENDED HOMES IN JAIPUR ── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-[#262A2B] flex items-center gap-2">
            <Sparkles size={18} className="text-[#51A7B0]" /> Recommended for You in Nagpur
          </h2>
          <Link href="/search" className="text-xs font-bold text-[#51A7B0] hover:underline">
            View All →
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="card-heritage h-80 bg-[#EFF7F8] rounded-3xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {recommended.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
