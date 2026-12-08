import type { Metadata } from "next";
import Link from "next/link";
import { absoluteUrl } from "@/lib/site";
import {
  CheckCircle,
  ShieldCheck,
  MessageCircle,
  Home,
  Camera,
  FileCheck,
  UserCheck,
  Search,
  PlusCircle,
} from "lucide-react";

// Declares its own canonical instead of inheriting the root layout's, which
// would otherwise have this page telling Google it is the homepage.
export const metadata: Metadata = {
  alternates: {
    canonical: absoluteUrl("/how-it-works"),
  },
};

const STEPS_RENTER = [
  {
    step: "01",
    title: "Search Nagpur Localities",
    desc: "Search by locality, BHK, budget, or type natural queries like '2 BHK in Vaishali Nagar under 25k'. All Nagpur homes are vetted.",
    icon: Search,
  },
  {
    step: "02",
    title: "Inspect Real Room Photographs",
    desc: "Review authentic photographs, exact carpet area, floor details, and society amenities without fake stock photos.",
    icon: Camera,
  },
  {
    step: "03",
    title: "1-Tap Direct WhatsApp Chat",
    desc: "Chat directly with the real Nagpur property owner on WhatsApp with property ID and title pre-filled. Zero broker involvement.",
    icon: MessageCircle,
  },
  {
    step: "04",
    title: "Visit in Person & Finalize",
    desc: "Visit the home physically in Nagpur and deal directly with the verified landlord with 0% brokerage fees.",
    icon: CheckCircle,
  },
];

const STEPS_LANDLORD = [
  {
    step: "01",
    title: "Post Nagpur Property Free",
    desc: "Fill in 5 quick steps: Locality in Nagpur, room specifications, real photos, rent terms, and proof of ownership.",
    icon: Home,
  },
  {
    step: "02",
    title: "Property Clinic Nagpur Moderation",
    desc: "Our Nagpur moderation desk audits the address and ownership proof (JVVNL electricity bill or Registry) within 24 hours.",
    icon: ShieldCheck,
  },
  {
    step: "03",
    title: "Verified Badge & Goes Live",
    desc: "Once approved, your listing goes live with the '✓ Nagpur Verified' badge, getting 3x more genuine tenant inquiries.",
    icon: FileCheck,
  },
  {
    step: "04",
    title: "Direct WhatsApp Inquiries",
    desc: "Receive inquiries directly from genuine tenants on your WhatsApp and phone. Manage leads in your owner dashboard.",
    icon: UserCheck,
  },
];

export default function HowItWorksPage() {
  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section */}
      <section className="relative overflow-hidden hero-pinkcity py-20 px-4 sm:px-6 text-center">
        <div className="max-w-content mx-auto relative z-10">
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-black text-[#262A2B] mb-4 tracking-tight">
            How Property Clinic Works in Nagpur
          </h1>
          <p className="text-[#485051] max-w-xl mx-auto text-xs sm:text-sm md:text-base leading-relaxed font-medium">
            Eliminating broker spam, fake photos, and fraudulent advance requests in Nagpur through manual moderation and direct owner WhatsApp connections.
          </p>
        </div>
      </section>

      {/* For Tenants */}
      <section className="max-w-content mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF6F7] text-[#222626] font-black text-lg flex items-center justify-center shadow-xs border border-[#A8D6DB]">
            T
          </div>
          <div>
            <span className="text-[11px] font-extrabold text-[#343434] uppercase tracking-wider">Tenant Guide</span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#262A2B]">For Nagpur Tenants & Renters</h2>
            <p className="text-xs text-[#616D6E] mt-0.5 font-medium">Find and rent verified homes across Nagpur without paying broker commissions</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS_RENTER.map(({ step, title, desc, icon: Icon }) => (
            <div
              key={step}
              className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl flex flex-col justify-between hover:shadow-xl hover:border-[#51A7B0] transition-all duration-300"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-3xl font-black text-[#51A7B0]">{step}</span>
                  <div className="w-10 h-10 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center shadow-xs">
                    <Icon size={20} />
                  </div>
                </div>
                <h3 className="font-black text-base text-[#262A2B] mb-2">{title}</h3>
                <p className="text-xs text-[#485051] leading-relaxed font-medium">{desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2">
          <Link href="/search" className="btn-terracotta text-xs sm:text-sm py-3 px-6 rounded-2xl font-bold shadow">
            <Search size={16} /> Explore Nagpur Verified Homes →
          </Link>
        </div>
      </section>

      {/* For Landlords */}
      <section className="bg-[#EFF7F8]/90 py-16 border-y-2 border-[#D5E7E9]">
        <div className="max-w-content mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF6F7] text-[#2B6E76] font-black text-lg flex items-center justify-center shadow-xs border border-[#B8DCE0]">
              O
            </div>
            <div>
              <span className="text-[11px] font-extrabold text-[#51A7B0] uppercase tracking-wider">Owner Guide</span>
              <h2 className="text-2xl sm:text-3xl font-black text-[#262A2B]">For Nagpur Property Owners</h2>
              <p className="text-xs text-[#616D6E] mt-0.5 font-medium">List your property free and receive direct inquiries from verified tenants</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {STEPS_LANDLORD.map(({ step, title, desc, icon: Icon }) => (
              <div
                key={step}
                className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl flex flex-col justify-between hover:shadow-xl hover:border-[#51A7B0] transition-all duration-300"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-3xl font-black text-[#343434]">{step}</span>
                    <div className="w-10 h-10 rounded-2xl bg-[#EAF6F7] text-[#222626] flex items-center justify-center shadow-xs">
                      <Icon size={20} />
                    </div>
                  </div>
                  <h3 className="font-black text-base text-[#262A2B] mb-2">{title}</h3>
                  <p className="text-xs text-[#485051] leading-relaxed font-medium">{desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <Link
              href="/signup?role=landlord"
              className="btn-royal-green text-xs sm:text-sm py-3 px-6 rounded-2xl font-bold shadow"
            >
              <PlusCircle size={16} /> List Your Nagpur Property Free →
            </Link>
          </div>
        </div>
      </section>

      {/* Comparison Table */}
      <section className="max-w-content mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2B6E76] tracking-wider uppercase mb-1">
            <span>Why Property Clinic Nagpur</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#262A2B] mt-2">
            Traditional Nagpur Broker Portals vs. Property Clinic Standard
          </h2>
        </div>

        <div className="card-heritage p-0 bg-white border-2 border-[#CCE2E5] rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#262A2B]">
              <thead className="bg-[#EFF7F8] text-[#616D6E] font-bold border-b border-[#D5E7E9] uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-4 sm:p-5">Feature</th>
                  <th className="p-4 sm:p-5 text-rose-700">Traditional Broker Portals</th>
                  <th className="p-4 sm:p-5 text-[#222626] bg-[#EAF6F7]/70 font-black">The Property Clinic Experience</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5E7E9]">
                <tr>
                  <td className="p-4 sm:p-5 font-bold">Nagpur Listing Verification</td>
                  <td className="p-4 sm:p-5 text-[#616D6E]">Unverified stock photos & fake prices</td>
                  <td className="p-4 sm:p-5 font-bold text-[#222626] bg-[#EAF6F7]/40">✓ Audited in Nagpur</td>
                </tr>
                <tr>
                  <td className="p-4 sm:p-5 font-bold">Brokerage / Commissions</td>
                  <td className="p-4 sm:p-5 text-[#616D6E]">15 to 30 days rent as commission</td>
                  <td className="p-4 sm:p-5 font-bold text-[#222626] bg-[#EAF6F7]/40">✓ 0% Brokerage · Direct Owners</td>
                </tr>
                <tr>
                  <td className="p-4 sm:p-5 font-bold">Ownership Documentation</td>
                  <td className="p-4 sm:p-5 text-[#616D6E]">No electricity bill or ID verification</td>
                  <td className="p-4 sm:p-5 font-bold text-[#222626] bg-[#EAF6F7]/40">✓ JVVNL bill & deed check</td>
                </tr>
                <tr>
                  <td className="p-4 sm:p-5 font-bold">Communication</td>
                  <td className="p-4 sm:p-5 text-[#616D6E]">Spam calls from multiple brokers</td>
                  <td className="p-4 sm:p-5 font-bold text-[#222626] bg-[#EAF6F7]/40">✓ 1-Tap Direct WhatsApp Chat with owner</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
