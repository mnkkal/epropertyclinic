"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { MessageCircle, Phone, Clock, Search, ArrowRight, Inbox, ChevronLeft, ShieldCheck } from "lucide-react";
import { Enquiry } from "@/types";
import { formatPrice, formatDate, formatTimeAgo, createWhatsAppLink } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import VassgoLogo from "@/components/VassgoLogo";

export default function TenantEnquiriesPage() {
  const { user } = useAuth();
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadSentEnquiries() {
      setLoading(true);
      try {
        const senderId = user?.id || "usr-tnt-001";
        const res = await fetch(`/api/enquiries?senderId=${senderId}`);
        const data = await res.json();
        setEnquiries(data.enquiries || []);
      } catch (err) {
        console.error("Failed to load sent enquiries:", err);
      } finally {
        setLoading(false);
      }
    }
    loadSentEnquiries();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="card-heritage p-8 bg-white border-2 border-[#CCE2E5] shadow-xl space-y-4 rounded-3xl">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center mx-auto border border-[#B8DCE0]/50">
            <Inbox size={28} />
          </div>
          <h1 className="text-xl font-black text-[#262A2B]">Tenant Inquiries Portal</h1>
          <p className="text-xs text-[#485051] leading-relaxed font-medium">
            Please sign in to track the messages and inquiry forms you have sent to landlords on Property Clinic.
          </p>
          <Link href="/login" className="btn-terracotta text-xs py-3 px-6 justify-center font-black shadow-md rounded-2xl">
            Sign In to View Sent Inquiries →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6 max-w-4xl">
      <div>
        <Link
          href="/app/tenant/home"
          className="inline-flex items-center gap-1 text-xs text-[#616D6E] hover:text-[#262A2B] font-bold mb-3 transition"
        >
          <ChevronLeft size={16} /> Back to Account
        </Link>
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B]">My Sent Inquiries</h1>
            <p className="text-xs sm:text-sm text-[#485051] font-medium">
              Track messages and requests you have sent to verified property owners.
            </p>
          </div>
          <span className="badge-heritage font-black text-xs">
            {enquiries.length} Inquiries
          </span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="card-heritage h-28 animate-pulse bg-[#EFF7F8] rounded-3xl" />
          ))}
        </div>
      ) : enquiries.length === 0 ? (
        <div className="card-heritage p-12 text-center bg-white border-2 border-dashed border-[#CCE2E5] max-w-md mx-auto my-8 rounded-3xl space-y-3 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center mx-auto border border-[#B8DCE0]/50">
            <Inbox size={28} />
          </div>
          <h3 className="font-black text-[#262A2B] text-base">No inquiries sent yet</h3>
          <p className="text-xs text-[#485051] leading-relaxed max-w-xs mx-auto">
            When you send inquiries or request viewings on property pages, they will appear here.
          </p>
          <div className="pt-2">
            <Link href="/search" className="btn-terracotta text-xs py-2.5 px-5 inline-flex items-center gap-1.5 font-bold shadow rounded-2xl">
              <Search size={15} /> Find Nagpur Homes to Inquire
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {enquiries.map((enq) => {
            const whatsappUrl = createWhatsAppLink({
              phone: enq.landlordPhone,
              propertyTitle: enq.propertyTitle,
              propertyId: enq.propertyId,
              city: enq.propertyCity,
              renterName: user?.name,
            });

            return (
              <div key={enq.id} className="card-heritage p-5 sm:p-6 bg-white border-2 border-[#CCE2E5] shadow-sm rounded-3xl space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D5E7E9] pb-3">
                  <div>
                    <h3 className="font-black text-sm sm:text-base text-[#262A2B]">{enq.propertyTitle}</h3>
                    <p className="text-xs text-[#616D6E] font-medium">
                      {enq.propertyCity} · <strong className="text-[#51A7B0]">{formatPrice(enq.propertyPrice)}/month</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#616D6E] font-medium">{formatTimeAgo(enq.createdAt)}</span>
                    <span
                      className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${
                        enq.status === "contacted"
                          ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                          : enq.status === "closed"
                          ? "bg-slate-100 text-slate-700 border-slate-300"
                          : "bg-amber-100 text-amber-900 border-amber-300"
                      }`}
                    >
                      {enq.status === "new" ? "Sent to Owner" : enq.status}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#EFF7F8] rounded-2xl text-xs text-[#343434] border border-[#CCE2E5] leading-relaxed">
                  <p className="font-bold text-[#616D6E] text-[10px] uppercase tracking-wider mb-1">Your Message:</p>
                  "{enq.message}"
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="text-xs text-[#485051]">
                    Owner: <strong className="text-[#262A2B] font-bold">{enq.landlordName}</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-whatsapp text-xs py-2 px-3.5 rounded-xl font-bold flex items-center gap-1.5 shadow-xs"
                    >
                      <MessageCircle size={14} /> Open WhatsApp Chat
                    </a>
                    <Link
                      href={`/property/${enq.propertyId}`}
                      className="btn-sandstone text-xs py-2 px-3.5 rounded-xl font-bold"
                    >
                      View Property
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
