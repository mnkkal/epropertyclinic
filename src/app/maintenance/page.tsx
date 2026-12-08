import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import VassgoLogo from "@/components/VassgoLogo";
import { Wrench, Clock, ShieldCheck, Mail, Sparkles, MapPin } from "lucide-react";

export const metadata: Metadata = {
  title: "Website Under Maintenance | Property Clinic Nagpur",
  description:
    "Property Clinic is currently undergoing scheduled platform maintenance and system improvements. We will be back online shortly.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function MaintenancePage() {
  return (
    <div className="min-h-screen bg-[#F5FAFB] text-[#262A2B] flex flex-col justify-between selection:bg-[#51A7B0] selection:text-white relative overflow-hidden">
      {/* Decorative ambient background gradients */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-gradient-to-b from-[#FAD4C0]/40 via-[#FDF3E6]/20 to-transparent blur-3xl pointer-events-none -z-10" />
      <div className="absolute -bottom-20 right-0 w-[450px] h-[350px] bg-[#D5E7E9]/30 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Top Header */}
      <header className="w-full max-w-5xl mx-auto px-6 py-6 sm:py-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <VassgoLogo size="navbar" variant="badge" isFullLockup priority />
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#EFF7F8] text-[#51A7B0] border border-[#E8D6C0]">
            <MapPin className="w-3 h-3 text-[#51A7B0]" />
            Pink City, Nagpur
          </span>
        </div>

        {/* Live Status Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FFF4EB] border border-[#F2CBB8] text-xs font-extrabold text-[#51A7B0] shadow-sm">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#51A7B0] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#51A7B0]" />
          </span>
          Scheduled Maintenance
        </div>
      </header>

      {/* Main Content Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-xl mx-auto text-center">
          {/* Maintenance Icon Badge */}
          <div className="relative inline-flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-br from-[#EFF7F8] to-[#F3DEC9] border-2 border-[#CCE2E5] shadow-lg shadow-[#262A2B]/5 mb-6 sm:mb-8">
            <Wrench className="w-10 h-10 sm:w-12 sm:h-12 text-[#51A7B0] animate-pulse" />
            <div className="absolute -top-1.5 -right-1.5 p-1.5 rounded-full bg-[#51A7B0] text-white shadow-md">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>

          {/* Heading */}
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#262A2B] tracking-tight leading-[1.15] mb-4">
            We’ll Be Back <span className="text-[#51A7B0]">Shortly!</span>
          </h1>

          {/* Subtitle */}
          <p className="text-base sm:text-lg text-[#485051] font-medium leading-relaxed max-w-lg mx-auto mb-8">
            Property Clinic is currently undergoing scheduled platform upgrades to bring you an improved, lightning-fast 0% brokerage rental experience across Nagpur.
          </p>

          {/* Upgrade Highlights Box */}
          <div className="bg-white/80 backdrop-blur-md rounded-2xl border border-[#D5E7E9] p-5 sm:p-6 text-left shadow-sm mb-8 space-y-3.5">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#7A5A4C]">
              What We’re Improving Right Now
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-sm text-[#262A2B]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#51A7B0] flex-shrink-0 mt-0.5" />
                <span>100% verified direct owner flats</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#51A7B0] flex-shrink-0 mt-0.5" />
                <span>Instant owner phone & WhatsApp access</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#51A7B0] flex-shrink-0 mt-0.5" />
                <span>Zero brokerage on all listings</span>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#51A7B0] flex-shrink-0 mt-0.5" />
                <span>Coverage across Vaishali, Mansarovar & more</span>
              </div>
            </div>
          </div>

          {/* Urgent Assistance / Contact */}
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7A5A4C]">
              Need Urgent Help or Have a Property Query?
            </p>

            <div className="flex items-center justify-center">
              <a
                href="mailto:support@epropertyclinic.in"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-[#EFF7F8] text-[#262A2B] font-bold text-sm border border-[#CCE2E5] hover:bg-[#F2DEC9] transition-all shadow-sm"
              >
                <Mail className="w-4 h-4 text-[#51A7B0]" />
                Contact us at support@epropertyclinic.in
              </a>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-5xl mx-auto px-6 py-6 border-t border-[#D5E7E9]/60 text-center text-xs text-[#7A5A4C]">
        <p className="font-semibold">
          © {new Date().getFullYear()} Property Clinic Pink City Rentals · Nagpur, Maharashtra · 0% Brokerage
        </p>
      </footer>
    </div>
  );
}
