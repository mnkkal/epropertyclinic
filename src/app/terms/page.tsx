"use client";

import Link from "next/link";
import { ShieldCheck, FileText, ArrowLeft, CheckCircle } from "lucide-react";

export default function TermsOfServicePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="border-b border-[#D5E7E9] pb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#51A7B0] hover:underline mb-4"
        >
          <ArrowLeft size={14} /> Back to Property Clinic Home
        </Link>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center border border-[#B8DCE0]">
            <FileText size={24} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B]">Terms of Service</h1>
            <p className="text-xs text-[#616D6E] mt-1">
              Effective October 2026 · Applicable across Nagpur, Maharashtra
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border-2 border-[#CCE2E5] rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm text-sm text-[#343434] leading-relaxed">
        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B]">1. The Property Clinic Platform</h2>
          <p>
            Property Clinic is a direct rental platform operating exclusively in Nagpur. We facilitate direct connections between residential property owners and prospective tenants with 0% brokerage.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B]">2. Landlord Obligations & Truth in Advertising</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li>Landlords warrant that they hold lawful title, ownership, or authorized power of attorney for properties listed on Property Clinic.</li>
            <li>All photographs must depict the actual property and room condition in Nagpur. Stock photos and deceptive imagery are prohibited.</li>
            <li>Landlords must disclose actual rental rates, deposits, maintenance fees, and utility arrangements honestly.</li>
          </ul>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B]">3. Zero Advance Fee Safety Policy</h2>
          <p>
            Tenants are strongly advised never to transfer advance token money or deposits before personally inspecting the property and meeting the owner. Property Clinic staff will never request cash or digital payments on behalf of a landlord.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B]">4. Moderation & Listing Removal</h2>
          <p>
            Property Clinic reserves the right to suspend or reject any listing that fails Nagpur locality checks, provides unreadable or invalid documents, or violates Rajasthan rental regulations.
          </p>
        </section>
      </div>
    </div>
  );
}
