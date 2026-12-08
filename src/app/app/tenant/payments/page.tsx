"use client";

import Link from "next/link";
import { CreditCard, CheckCircle, Clock, ShieldCheck, ChevronLeft, ArrowRight, IndianRupee, Lock, Sparkles } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import VassgoLogo from "@/components/VassgoLogo";

export default function TenantPaymentsPage() {
  const { user } = useAuth();

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6 max-w-2xl">
      <div>
        <Link
          href="/app/tenant/home"
          className="inline-flex items-center gap-1 text-xs text-[#616D6E] hover:text-[#262A2B] font-bold mb-3 transition"
        >
          <ChevronLeft size={16} /> Back to Account
        </Link>
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B]">Rent & Payments</h1>
            <p className="text-xs sm:text-sm text-[#485051] font-medium">
              100% Direct owner settlement with zero platform commissions.
            </p>
          </div>
          <span className="badge-royal-green text-[10px] font-black uppercase">
            0% Brokerage
          </span>
        </div>
      </div>

      {/* Direct Payment Guide Card */}
      <div className="card-heritage p-6 sm:p-8 bg-white border-2 border-[#CCE2E5] shadow-md rounded-3xl space-y-5">
        <div className="flex items-center gap-3 border-b border-[#D5E7E9] pb-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center border border-[#B8DCE0]/60 shadow-xs">
            <ShieldCheck size={26} />
          </div>
          <div>
            <h2 className="font-black text-base text-[#262A2B]">Direct Landlord Settlement</h2>
            <p className="text-xs text-[#616D6E] font-medium">Zero middlemen, zero brokerage on Property Clinic</p>
          </div>
        </div>

        <div className="space-y-3 text-xs sm:text-sm text-[#485051] leading-relaxed">
          <p className="bg-[#EFF7F8] p-4 rounded-2xl border border-[#CCE2E5] font-medium">
            Property Clinic connects you directly with verified property owners without taking any cut or commission. You pay the rent and security deposit directly to the owner via UPI, NEFT, IMPS, or Bank Cheque as mutually agreed in your tenancy deed.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="p-3.5 rounded-2xl bg-white border border-[#D5E7E9] flex items-start gap-2.5">
              <CheckCircle size={18} className="text-[#343434] flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-xs text-[#262A2B]">No Hidden Fees</p>
                <p className="text-[11px] text-[#616D6E]">Keep 100% of your money without brokerage deductions.</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-[#D5E7E9] flex items-start gap-2.5">
              <Lock size={18} className="text-[#51A7B0] flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-xs text-[#262A2B]">Verified Ownership</p>
                <p className="text-[11px] text-[#616D6E]">Every owner’s electricity bill or registry is audited.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-[#D5E7E9]">
          <Link href="/search" className="btn-terracotta text-xs py-3 px-5 justify-center flex-1 font-black shadow-md rounded-2xl">
            Explore Verified Homes
          </Link>
          <Link href="/app/tenant/enquiries" className="btn-sandstone text-xs py-3 px-5 justify-center flex-1 font-black rounded-2xl">
            My Inquiries
          </Link>
        </div>
      </div>
    </div>
  );
}
