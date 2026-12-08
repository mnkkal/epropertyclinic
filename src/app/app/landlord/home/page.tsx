"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building,
  PlusCircle,
  Eye,
  MessageCircle,
  Clock,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  Sparkles,
  Home,
  LogIn,
  FileCheck,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Property, Enquiry } from "@/types";
import { formatPrice } from "@/lib/utils";
import VassgoLogo from "@/components/VassgoLogo";
import VassgoVerifiedBadge from "@/components/VassgoVerifiedBadge";

export default function LandlordHomePage() {
  const { user } = useAuth();
  const router = useRouter();
  const [properties, setProperties] = useState<Property[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.replace("/login");
      return;
    }
    const currentUserId = user.id;
    async function loadData() {
      try {
        const [pRes, eRes] = await fetchPropertiesAndEnquiries(currentUserId);
        setProperties(pRes || []);
        setEnquiries(eRes || []);
      } catch (err) {
        console.error("Failed to load landlord data:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [user, router]);

  async function fetchPropertiesAndEnquiries(userId: string) {
    const [pRes, eRes] = await Promise.all([
      fetch(`/api/properties?landlordId=${userId}`).then((r) => r.json()),
      fetch(`/api/enquiries?landlordId=${userId}`).then((r) => r.json()),
    ]);
    return [pRes.properties, eRes.enquiries];
  }

  if (!user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-3 border-[#51A7B0] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const activeCount = properties.filter((p) => p.status === "approved").length;
  const pendingCount = properties.filter((p) => p.status === "pending").length;
  const totalViews = properties.reduce((acc, p) => acc + (p.views || 0), 0);

  const kycStatus = user.kycStatus || "unverified";
  const isKycVerified = kycStatus === "verified" || user.verifiedLandlord;
  const isKycSubmitted = kycStatus === "submitted";
  const isKycRejected = kycStatus === "rejected";

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#2B6E76] bg-[#EAF6F7] px-2.5 py-0.5 rounded-full border border-[#B8DCE0]">
              Nagpur Owner Dashboard
            </span>
            {isKycVerified && (
              <span className="badge-jaipur-verified text-[10px]">
                <CheckCircle size={10} /> Verified Landlord
              </span>
            )}
            {(user.isLifetimeFree || (user.role === "landlord" && activeCount > 0)) && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFF4E5] border border-[#F2C078] text-[#874900] text-[10px] font-extrabold shadow-2xs">
                <img
                  src="/ui-icons/02/badge-lifetime-free-square.svg"
                  alt="Lifetime Free"
                  className="w-3.5 h-3.5"
                />
                Lifetime Free Landlord
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B] mt-1">
            Welcome, {user.name}
          </h1>
          <p className="text-xs text-[#485051] mt-0.5 font-medium">
            Manage your verified rental listings, tenant visit appointments, and direct chats.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/app/landlord/listings/new"
            className="btn-terracotta text-xs py-2.5 px-4 font-black shadow rounded-2xl flex items-center gap-1.5"
          >
            <PlusCircle size={16} /> + List New Nagpur Property
          </Link>
        </div>
      </div>



      {/* Stats Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-[#616D6E] font-bold uppercase tracking-wider">
            <span>Live Homes</span>
            <div className="w-8 h-8 rounded-xl bg-[#EAF6F7] text-[#222626] flex items-center justify-center">
              <CheckCircle size={15} />
            </div>
          </div>
          <p className="text-2xl font-black text-[#262A2B]">{activeCount}</p>
          <p className="text-[11px] text-[#343434] font-semibold">Active in Nagpur</p>
        </div>

        <div className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-[#616D6E] font-bold uppercase tracking-wider">
            <span>In Review</span>
            <div className="w-8 h-8 rounded-xl bg-[#EFF7F8] text-[#925408] flex items-center justify-center">
              <Clock size={15} />
            </div>
          </div>
          <p className="text-2xl font-black text-[#262A2B]">{pendingCount}</p>
          <p className="text-[11px] text-[#925408] font-semibold">Moderation check</p>
        </div>

        <div className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-[#616D6E] font-bold uppercase tracking-wider">
            <span>Tenant Leads</span>
            <div className="w-8 h-8 rounded-xl bg-[#EFF7F8] text-[#2B6E76] flex items-center justify-center">
              <MessageCircle size={15} />
            </div>
          </div>
          <p className="text-2xl font-black text-[#262A2B]">{enquiries.length}</p>
          <p className="text-[11px] text-[#485051] font-semibold">Inquiries received</p>
        </div>

        <div className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-[#616D6E] font-bold uppercase tracking-wider">
            <span>Total Views</span>
            <div className="w-8 h-8 rounded-xl bg-[#EFF7F8] text-[#51A7B0] flex items-center justify-center">
              <Eye size={15} />
            </div>
          </div>
          <p className="text-2xl font-black text-[#262A2B]">{totalViews}</p>
          <p className="text-[11px] text-[#51A7B0] font-semibold">Nagpur tenant impressions</p>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/app/landlord/listings"
          className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] hover:border-[#51A7B0] rounded-3xl shadow-sm transition group"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center border border-[#B8DCE0]">
              <Building size={20} />
            </div>
            <ArrowRight size={16} className="text-[#616D6E] group-hover:translate-x-1 transition-transform" />
          </div>
          <h3 className="font-extrabold text-sm text-[#262A2B]">My Nagpur Properties</h3>
          <p className="text-xs text-[#485051] mt-0.5">
            View, edit rent & deposit, or mark listings as Rented Out.
          </p>
        </Link>

        <Link
          href="/app/landlord/enquiries"
          className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] hover:border-[#51A7B0] rounded-3xl shadow-sm transition group"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EAF6F7] text-[#222626] flex items-center justify-center border border-[#A8D6DB]">
              <MessageCircle size={20} />
            </div>
            <ArrowRight size={16} className="text-[#616D6E] group-hover:translate-x-1 transition-transform" />
          </div>
          <h3 className="font-extrabold text-sm text-[#262A2B]">Leads & Viewing Visits</h3>
          <p className="text-xs text-[#485051] mt-0.5">
            Accept physical visit appointments and chat directly on WhatsApp.
          </p>
        </Link>

        <Link
          href="/app/landlord/listings/new"
          className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] hover:border-[#51A7B0] rounded-3xl shadow-sm transition group"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center border border-[#B8DCE0]">
              <PlusCircle size={20} />
            </div>
            <ArrowRight size={16} className="text-[#616D6E] group-hover:translate-x-1 transition-transform" />
          </div>
          <h3 className="font-extrabold text-sm text-[#262A2B]">List New Nagpur Home</h3>
          <p className="text-xs text-[#485051] mt-0.5">
            Add a new flat, independent house, or PG with zero brokerage.
          </p>
        </Link>
      </div>

      {/* Recent Properties List */}
      <div className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
          <h2 className="font-black text-base text-[#262A2B]">My Nagpur Listings</h2>
          <Link href="/app/landlord/listings" className="text-xs font-bold text-[#51A7B0] hover:underline">
            View All ({properties.length}) →
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-16 bg-[#EFF7F8] rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : properties.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-xs text-[#485051] font-medium">No properties listed yet.</p>
            <Link
              href="/app/landlord/listings/new"
              className="btn-terracotta inline-flex text-xs py-2 px-4 font-bold shadow rounded-xl"
            >
              + List Property FREE
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {properties.slice(0, 3).map((prop) => (
              <div
                key={prop.id}
                className="p-3.5 bg-[#EFF7F8]/50 hover:bg-[#EFF7F8] rounded-2xl border border-[#CCE2E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-[#262A2B]">{prop.title}</span>
                    {prop.status === "approved" ? (
                      <span className="badge-jaipur-verified text-[9px]">Live</span>
                    ) : prop.status === "rented" ? (
                      <span className="bg-[#EFF7F8] text-[#616D6E] text-[9px] font-bold px-2 py-0.5 rounded border border-[#CCE2E5]">
                        Rented
                      </span>
                    ) : (
                      <span className="badge-heritage text-[9px]">In Review</span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#485051] mt-0.5">
                    {prop.locality}, Nagpur · {formatPrice(prop.rent)}/mo · {prop.views || 0} views
                  </p>
                </div>

                <Link
                  href={`/property/${prop.id}`}
                  className="btn-sandstone text-xs py-1.5 px-3 rounded-xl font-bold self-end sm:self-auto"
                >
                  View Listing →
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
