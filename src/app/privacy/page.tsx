"use client";

import Link from "next/link";
import { ShieldCheck, Lock, FileText, ArrowLeft, Mail, MapPin } from "lucide-react";
import VassgoLogo from "@/components/VassgoLogo";

export default function PrivacyPolicyPage() {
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
          <div className="w-12 h-12 rounded-2xl bg-[#EAF6F7] text-[#343434] flex items-center justify-center border border-[#A8D6DB]">
            <Lock size={24} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B]">Privacy & Data Policy</h1>
            <p className="text-xs text-[#616D6E] mt-1">
              Last updated: October 2026 · Property Clinic, Nagpur, Maharashtra
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border-2 border-[#CCE2E5] rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm text-sm text-[#343434] leading-relaxed">
        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B] flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#343434]" /> 1. Commitment to User Trust in Nagpur
          </h2>
          <p>
            Property Clinic is designed exclusively for the Nagpur residential rental market to connect genuine property owners directly with verified tenants with zero middleman spam. We collect only what is strictly necessary to prevent fraud, audit property authenticity, and ensure secure tenant-landlord communication.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B]">2. Information We Collect</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li><strong>Phone Numbers:</strong> Verified via OTP for account access and direct WhatsApp connections.</li>
            <li><strong>Property Details & Photos:</strong> Locality, rent, amenities, and room photographs uploaded by owners.</li>
            <li><strong>Ownership Verification Documents:</strong> Landlord electricity bills (JVVNL), JDA / Nagar Nigam tax receipts, or registry proofs submitted for verification.</li>
            <li><strong>Government ID (KYC):</strong> Aadhaar, Passport, or Voter ID for landlord identity verification where applicable.</li>
          </ul>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B]">3. Strict Document Isolation & Security</h2>
          <p>
            Landlord identity documents and property ownership proofs are stored in a dedicated, <strong>private encrypted cloud storage bucket</strong>. These documents are never published on the website, never shared with tenants, and never indexed by search engines. They are only inspected by authorized Property Clinic Nagpur moderation staff for verification purposes.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B]">4. Zero Broker Data Sharing</h2>
          <p>
            Property Clinic maintains a strict zero-brokerage model. We do not sell, rent, or distribute tenant or landlord phone numbers to real estate brokers, marketing agencies, or unsolicited third parties.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-lg font-black text-[#262A2B]">5. Your Rights & Data Deletion</h2>
          <p>
            You may request to view, update, or completely delete your account, listings, and stored verification documents at any time by contacting our Nagpur data protection desk at{" "}
            <a href="mailto:support@epropertyclinic.in" className="text-[#51A7B0] font-bold hover:underline">
              support@epropertyclinic.in
            </a>.
          </p>
        </section>
      </div>
    </div>
  );
}
