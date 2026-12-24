"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShieldCheck,
  MapPin,
  Phone,
  MessageCircle,
  ExternalLink,
  Home,
  Building2,
} from "lucide-react";
import { NAGPUR_LOCALITIES } from "@/lib/utils";
import {
  SITE_NAME,
  SITE_TAGLINE,
  BUSINESS_ADDRESS,
  BUSINESS_MAPS_URL,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_E164,
  SOCIAL_LINKS,
  RENTAL_PORTAL_URL,
  buildWhatsAppUrl,
} from "@/lib/site";
import VassgoLogo from "@/components/VassgoLogo";
import { subscribeNeedHelpContext } from "@/lib/need-help-context";

export default function Footer() {
  const pathname = usePathname();
  const [helpOtpScreen, setHelpOtpScreen] = useState(false);

  useEffect(() => {
    setHelpOtpScreen(window.location.search.includes("step=otp"));
    return subscribeNeedHelpContext((ctx) => {
      setHelpOtpScreen(ctx?.screen === "otp");
    });
  }, [pathname]);

  const isOtpSignup = pathname === "/signup" && helpOtpScreen;

  if (
    pathname?.startsWith("/admin") ||
    pathname === "/maintenance" ||
    pathname?.startsWith("/app/landlord/listings/new") ||
    pathname === "/signup" ||
    isOtpSignup
  ) {
    return null;
  }

  const hasExtraNeedHelpSpace =
    pathname === "/" ||
    pathname === "/findhome" ||
    pathname === "/login" ||
    pathname === "/signup";

  return (
    <footer
      className={`bg-[#232728] text-[#DCEAEB] border-t-2 border-[#51A7B0] mt-20 ${
        hasExtraNeedHelpSpace ? "pb-36 md:pb-12" : "pb-20 md:pb-0"
      }`}
    >
      <div className="max-w-content mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 md:grid-cols-5 gap-10">
        {/* Col 1 & 2: Property Clinic Brand & Nagpur Presence */}
        <div className="md:col-span-2 space-y-5">
          <Link href="/" className="inline-flex flex-col group items-start">
            <VassgoLogo
              size="footer"
              variant="full-white"
              subtitle={SITE_TAGLINE}
              className="items-start text-left"
            />
          </Link>

          <p className="text-xs sm:text-sm text-[#B8CED0] leading-relaxed max-w-sm font-medium">
            {SITE_NAME} — Nagpur&apos;s trusted real estate partner for{" "}
            <strong className="text-white">Property &amp; Flat Sell / Schemes</strong> and{" "}
            <strong className="text-white">Home Rent Services</strong> across prime Nagpur localities.
          </p>

          <div className="space-y-2.5 text-xs text-[#D1E3E5] pt-1">
            <div className="flex items-center gap-2.5">
              <Building2 size={15} className="text-[#51A7B0] flex-shrink-0" />
              <span>Nagpur Property &amp; Flat Sales · New Schemes</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Home size={15} className="text-[#51A7B0] flex-shrink-0" />
              <span>Verified Home Rent Service on findhome.epropertyclinic.in</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck size={15} className="text-[#51A7B0] flex-shrink-0" />
              <span>Direct WhatsApp Consultation · Transparent Deals</span>
            </div>
          </div>

          {/* Social Links */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <a
              href={SOCIAL_LINKS.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-[#343434] hover:bg-[#51A7B0] text-white text-xs font-bold border border-[#495152] transition inline-flex items-center gap-1.5"
            >
              Facebook <ExternalLink size={11} />
            </a>
            <a
              href={SOCIAL_LINKS.youtube}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-[#343434] hover:bg-[#51A7B0] text-white text-xs font-bold border border-[#495152] transition inline-flex items-center gap-1.5"
            >
              YouTube <ExternalLink size={11} />
            </a>
            <a
              href={SOCIAL_LINKS.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-[#343434] hover:bg-[#51A7B0] text-white text-xs font-bold border border-[#495152] transition inline-flex items-center gap-1.5"
            >
              Instagram <ExternalLink size={11} />
            </a>
          </div>
        </div>

        {/* Col 3: Services & Portal Links */}
        <div>
          <h2 className="font-black text-xs tracking-wider uppercase mb-4 text-[#51A7B0]">
            Services &amp; Portals
          </h2>
          <ul className="space-y-2.5 text-xs font-bold text-[#B8CED0]">
            <li>
              <Link href="/#schemes" className="hover:text-white transition">
                Property &amp; Flat Sell (Nagpur)
              </Link>
            </li>
            <li>
              <a
                href={RENTAL_PORTAL_URL}
                className="hover:text-white transition inline-flex items-center gap-1.5"
              >
                Find Rented Home
                <span className="text-[10px] bg-[#51A7B0] text-white px-1.5 py-0.5 rounded font-black">
                  PORTAL
                </span>
              </a>
            </li>
            <li>
              <Link href="/search" className="hover:text-white transition">
                Explore Nagpur Rentals
              </Link>
            </li>
            <li>
              <Link
                href="/signup?role=landlord"
                className="hover:text-white transition flex items-center gap-1.5"
              >
                List Rental Property
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-white transition">
                Owner &amp; Tenant Sign In
              </Link>
            </li>
            <li>
              <Link href="/admin/login" className="hover:text-white transition">
                Admin Login
              </Link>
            </li>
          </ul>
        </div>

        {/* Col 4: Prime Nagpur Localities */}
        <div>
          <h2 className="font-black text-xs tracking-wider uppercase mb-4 text-[#51A7B0]">
            Nagpur Localities
          </h2>
          <ul className="space-y-2.5 text-xs font-bold text-[#B8CED0]">
            {NAGPUR_LOCALITIES.slice(0, 7).map((loc) => (
              <li key={loc}>
                <Link
                  href={`/search?locality=${encodeURIComponent(loc)}`}
                  className="hover:text-white transition"
                >
                  Properties in {loc}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Col 5: Nagpur Office & WhatsApp */}
        <div>
          <h2 className="font-black text-xs tracking-wider uppercase mb-4 text-[#51A7B0]">
            Nagpur Office
          </h2>
          <div className="space-y-3.5 text-xs text-[#B8CED0]">
            <div className="flex items-start gap-2.5">
              <MapPin size={15} className="text-[#51A7B0] flex-shrink-0 mt-0.5" />
              <a href={BUSINESS_MAPS_URL} target="_blank" rel="noopener noreferrer" className="leading-relaxed hover:underline">{BUSINESS_ADDRESS}</a>
            </div>

            <a
              href={`tel:${BUSINESS_PHONE_E164}`}
              className="flex items-center gap-2.5 text-white hover:text-[#7AC6CE] transition font-bold"
            >
              <Phone size={15} className="text-[#51A7B0] flex-shrink-0" />
              {BUSINESS_PHONE_DISPLAY}
            </a>

            <a
              href={buildWhatsAppUrl(
                "Hello Property Clinic Nagpur, I would like to enquire about a property / flat."
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white font-extrabold transition shadow-sm"
            >
              <MessageCircle size={15} />
              Enquire on WhatsApp
            </a>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Strip */}
      <div className="border-t border-[#343434] bg-[#1A1E1F]">
        <div className="max-w-content mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8CA1A3] font-medium">
          <p>
            © {new Date().getFullYear()} {SITE_NAME} · Nagpur, Maharashtra.{" "}
            <span className="italic">{SITE_TAGLINE}</span>
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="hover:text-white transition">
              Privacy Policy
            </Link>
            <span>·</span>
            <Link href="/terms" className="hover:text-white transition">
              Terms of Service
            </Link>
            <span>·</span>
            <Link href="/grievance" className="hover:text-white transition">
              Grievance Officer
            </Link>
            <span>·</span>
            <Link href="/about" className="hover:text-white transition">
              About Us
            </Link>
            <span>·</span>
            <Link href="/how-it-works" className="hover:text-white transition">
              How It Works
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
