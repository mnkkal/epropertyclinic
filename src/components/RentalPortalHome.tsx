"use client";

import { useState, useEffect } from "react";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  ShieldCheck,
  Home,
  ArrowRight,
  Lock,
  FileText,
  Headphones,
  PlusCircle,
  ChevronDown,
  MapPin,
  X,
  KeyRound,
  UserCheck,
  MessageCircle,
} from "lucide-react";
import PropertyCard from "@/components/PropertyCard";
import SearchAutocomplete from "@/components/SearchAutocomplete";
import { Property } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { NAGPUR_LOCALITIES } from "@/lib/utils";
import {
  SITE_NAME,
  SITE_TAGLINE,
  BUSINESS_AREA,
  BUSINESS_PHONE_DISPLAY,
  buildWhatsAppUrl,
} from "@/lib/site";

const QUICK_NAGPUR_LOCALITIES = NAGPUR_LOCALITIES.slice(0, 10);

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Verified Nagpur Listings",
    desc: "Every owner & rental property is document verified for safe family & student stays.",
  },
  {
    icon: Lock,
    title: "Owner & Admin Portal",
    desc: "Owners can list & manage properties directly; admins review & approve every home.",
  },
  {
    icon: FileText,
    title: "Transparent Rental Terms",
    desc: "Clear monthly rent, security deposit, MSEDCL electricity & water details upfront.",
  },
  {
    icon: Headphones,
    title: "Nagpur Local Support",
    desc: `Visit our office in ${BUSINESS_AREA} or reach ${BUSINESS_PHONE_DISPLAY} anytime.`,
  },
];

const NAGPUR_RENTAL_FAQS = [
  {
    q: "How does Property Clinic's Find Rented Home portal work in Nagpur?",
    a: "findhome.epropertyclinic.in is our dedicated Nagpur Home Rent Service portal. Tenants can browse verified flats, independent houses, and rooms across Dharampeth, South Ambazari Road, Bajaj Nagar, Wardha Road, Besa, and Manish Nagar — while property owners can list properties for free.",
  },
  {
    q: "How can property owners list a home for rent in Nagpur?",
    a: "Click 'List Property (FREE)' or sign in via 'Owner Login'. You can upload room photos, set rent/deposit terms, and submit ownership proof for quick verification.",
  },
  {
    q: "Where do Admin and Staff log in to manage rental listings?",
    a: "Admins and verification staff can sign in directly at /admin/login using their Master Admin credentials and 6-digit Security PIN.",
  },
  {
    q: "Can I also buy or sell flats & plots through Property Clinic?",
    a: "Yes! Our main website epropertyclinic.in features Nagpur Property & Flat Sell listings and residential schemes with instant WhatsApp enquiry.",
  },
];

const LISTING_SKELETONS = [
  "",
  "",
  " hidden sm:block",
  " hidden sm:block",
  " hidden lg:block",
  " hidden lg:block",
];

export default function RentalPortalHome() {
  const router = useRouter();
  const { user } = useAuth();
  const [localityQuery, setLocalityQuery] = useState("");
  const [bhk, setBhk] = useState("");
  const [budget, setBudget] = useState("");
  const [freshProperties, setFreshProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [localityModalOpen, setLocalityModalOpen] = useState(false);
  const [modalSearchQuery, setModalSearchQuery] = useState("");

  const filteredModalLocalities = NAGPUR_LOCALITIES.filter((loc) =>
    loc.toLowerCase().includes(modalSearchQuery.toLowerCase().trim())
  );

  useBodyScrollLock(localityModalOpen);

  useEffect(() => {
    if (!localityModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLocalityModalOpen(false);
        setModalSearchQuery("");
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [localityModalOpen]);

  useEffect(() => {
    async function loadFreshListings() {
      try {
        const res = await fetch("/api/properties?limit=9");
        const data = await res.json();
        if (data.properties && data.properties.length > 0) {
          setFreshProperties(data.properties);
        }
      } catch (err) {
        console.error("Error loading Nagpur rental listings:", err);
      } finally {
        setLoading(false);
      }
    }
    loadFreshListings();
  }, []);

  function handleSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const params = new URLSearchParams();
    if (localityQuery.trim()) {
      const matched = NAGPUR_LOCALITIES.find(
        (loc) => loc.toLowerCase() === localityQuery.trim().toLowerCase()
      );
      if (matched) {
        params.set("locality", matched);
      } else {
        params.set("query", localityQuery.trim());
      }
    }
    if (bhk) params.set("bhk", bhk);
    if (budget) {
      if (budget === "10000") params.set("maxPrice", "10000");
      else if (budget === "20000") {
        params.set("minPrice", "10000");
        params.set("maxPrice", "20000");
      } else if (budget === "35000") {
        params.set("minPrice", "20000");
        params.set("maxPrice", "35000");
      } else if (budget === "60000") {
        params.set("minPrice", "35000");
        params.set("maxPrice", "60000");
      } else if (budget === "above60000") {
        params.set("minPrice", "60000");
      }
    }
    router.push(`/search?${params.toString()}`);
  }

  return (
    <div className="space-y-16 pb-20">
      {/* ── 1. FIND RENTED HOME HERO SECTION ── */}
      <section className="relative overflow-hidden hero-pinkcity py-12 sm:py-16 md:py-24 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto relative z-10 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#B8DCE0] text-xs font-extrabold text-[#2B6E76] shadow-2xs">
            <Home size={14} className="text-[#51A7B0]" />
            <span>{SITE_NAME} Rental Portal · findhome.epropertyclinic.in</span>
          </div>

          <h1 className="font-display-hero text-3xl sm:text-5xl md:text-[54px] font-black text-[#262A2B] tracking-tight leading-[1.15] max-w-4xl mx-auto">
            Find Verified Rental Homes in{" "}
            <span className="text-[#51A7B0]">Nagpur</span>
          </h1>

          <p className="text-[#485051] text-sm sm:text-base md:text-lg max-w-2xl mx-auto font-semibold">
            {SITE_TAGLINE} Search verified flats, houses &amp; rooms across Nagpur, list your
            rental property, or sign in to Owner &amp; Admin portals.
          </p>

          {/* Search Card */}
          <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-xl border-2 border-[#CCE2E5] text-[#262A2B] space-y-4">
            <form onSubmit={handleSearch} className="flex flex-col md:flex-row gap-2.5 items-stretch">
              <div className="flex-1 flex items-center px-4 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] focus-within:border-[#51A7B0] focus-within:bg-white transition relative">
                <SearchAutocomplete
                  value={localityQuery}
                  onChange={setLocalityQuery}
                  onSubmit={() => handleSearch()}
                  placeholder="Search Nagpur locality (e.g. Dharampeth, South Ambazari Road, Besa)..."
                  inputClassName="py-3"
                />
              </div>

              <div className="flex items-center gap-2 px-3.5 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] md:w-44 focus-within:border-[#51A7B0] focus-within:bg-white transition">
                <Home size={16} className="text-[#51A7B0] flex-shrink-0" />
                <select
                  aria-label="Home type and BHK"
                  value={bhk}
                  onChange={(e) => setBhk(e.target.value)}
                  className="w-full bg-transparent py-3 text-xs sm:text-sm font-bold outline-none text-[#262A2B] cursor-pointer"
                >
                  <option value="">Any BHK</option>
                  <option value="0">Single Room</option>
                  <option value="1">1 BHK / Studio</option>
                  <option value="2">2 BHK</option>
                  <option value="3">3 BHK</option>
                  <option value="4">4+ BHK / House</option>
                </select>
              </div>

              <div className="flex items-center gap-2 px-3.5 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] md:w-44 focus-within:border-[#51A7B0] focus-within:bg-white transition">
                <span className="text-[#51A7B0] font-bold text-sm">₹</span>
                <select
                  aria-label="Monthly rent budget"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full bg-transparent py-3 text-xs sm:text-sm font-bold outline-none text-[#262A2B] cursor-pointer"
                >
                  <option value="">Any Budget</option>
                  <option value="10000">Under ₹10,000</option>
                  <option value="20000">₹10k - ₹20k</option>
                  <option value="35000">₹20k - ₹35k</option>
                  <option value="60000">₹35k - ₹60k</option>
                  <option value="above60000">₹60,000+</option>
                </select>
              </div>

              <button
                type="submit"
                className="btn-terracotta py-3 px-6 text-sm rounded-2xl font-black shadow-md"
              >
                <Search size={17} />
                <span>Search</span>
              </button>
            </form>

            {/* Quick Localities */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-[#616D6E] mr-1">Nagpur Hotspots:</span>
              {QUICK_NAGPUR_LOCALITIES.slice(0, 6).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocalityQuery(loc)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#EFF7F8] hover:bg-[#51A7B0] text-[#343434] hover:text-white border border-[#CCE2E5] transition"
                >
                  {loc}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setLocalityModalOpen(true)}
                className="px-2.5 py-1 rounded-full text-[11px] font-extrabold text-[#2B6E76] hover:underline"
              >
                All Nagpur Areas →
              </button>
            </div>
          </div>

          {/* Portal Quick Action Strip: List Property, Owner Login, Admin Login */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href={user ? "/app/landlord/listings/new" : "/signup?role=landlord"}
              className="btn-terracotta text-xs sm:text-sm py-3 px-5 rounded-2xl shadow-md"
            >
              <PlusCircle size={17} />
              <span>List Rental Property (FREE)</span>
            </Link>

            <Link
              href="/login"
              className="btn-sandstone text-xs sm:text-sm py-3 px-5 rounded-2xl"
            >
              <UserCheck size={16} className="text-[#51A7B0]" />
              <span>Owner / Tenant Login</span>
            </Link>

            <Link
              href="/admin/login"
              className="btn-royal-green text-xs sm:text-sm py-3 px-5 rounded-2xl"
            >
              <KeyRound size={16} className="text-[#7AC6CE]" />
              <span>Admin Login</span>
            </Link>

            <a
              href={buildWhatsAppUrl(
                "Hello Property Clinic Nagpur, I need help finding a rented home in Nagpur."
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-sandstone text-xs sm:text-sm py-3 px-5 rounded-2xl"
            >
              <MessageCircle size={16} className="text-[#51A7B0]" />
              <span>WhatsApp Support</span>
            </a>
          </div>
        </div>
      </section>

      {/* ── 2. LIVE NAGPUR RENTAL LISTINGS ── */}
      <section className="max-w-content mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-xs font-black uppercase tracking-wider text-[#51A7B0]">
              Verified Nagpur Rentals
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#262A2B]">
              Available Homes for Rent
            </h2>
          </div>
          <Link
            href="/search"
            className="text-xs sm:text-sm font-black text-[#2B6E76] hover:text-[#51A7B0] inline-flex items-center gap-1"
          >
            View All Rentals <ArrowRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {LISTING_SKELETONS.map((extra, i) => (
              <div
                key={i}
                className={`h-80 rounded-3xl bg-white border border-[#CCE2E5] animate-pulse${extra}`}
              />
            ))}
          </div>
        ) : freshProperties.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {freshProperties.map((prop) => (
              <PropertyCard key={prop.id} property={prop} />
            ))}
          </div>
        ) : (
          <div className="card-heritage p-10 text-center space-y-3">
            <Home size={36} className="mx-auto text-[#51A7B0]" />
            <h3 className="font-black text-lg text-[#262A2B]">
              List the First Rental Home in Your Nagpur Locality
            </h3>
            <p className="text-xs sm:text-sm text-[#485051] max-w-md mx-auto">
              Owners can post verified rental flats &amp; rooms for free, or message Property Clinic
              on WhatsApp for instant rental assistance in Nagpur.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href={user ? "/app/landlord/listings/new" : "/signup?role=landlord"}
                className="btn-terracotta text-xs py-2.5 px-5 rounded-xl"
              >
                Post Rental Property
              </Link>
              <a
                href={buildWhatsAppUrl("Hello Property Clinic Nagpur, I am looking for a home on rent.")}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-sandstone text-xs py-2.5 px-5 rounded-xl"
              >
                Enquire on WhatsApp
              </a>
            </div>
          </div>
        )}
      </section>

      {/* ── 3. TRUST PILLARS ── */}
      <section className="max-w-content mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {TRUST_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="bg-white rounded-3xl border border-[#CCE2E5] p-5 space-y-2.5 shadow-2xs"
              >
                <div className="w-10 h-10 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center border border-[#B8DCE0]">
                  <Icon size={20} />
                </div>
                <h3 className="font-black text-sm text-[#262A2B]">{pillar.title}</h3>
                <p className="text-xs text-[#485051] leading-relaxed">{pillar.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── 4. NAGPUR RENTAL FAQS ── */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 space-y-4">
        <div className="text-center space-y-1">
          <span className="text-xs font-black uppercase tracking-wider text-[#51A7B0]">
            Rental Helpdesk
          </span>
          <h2 className="text-2xl font-black text-[#262A2B]">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-2.5">
          {NAGPUR_RENTAL_FAQS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={faq.q}
                className="bg-white rounded-2xl border border-[#CCE2E5] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between text-left font-extrabold text-sm text-[#262A2B] hover:bg-[#F5FAFB] transition"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    size={16}
                    className={`text-[#51A7B0] transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-[#485051] leading-relaxed border-t border-[#E2EFF1] pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ── NAGPUR LOCALITY MODAL ── */}
      {localityModalOpen && (
        <div className="fixed inset-0 z-50 modal-backdrop-blur flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl border-2 border-[#CCE2E5] shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <h3 className="font-black text-base text-[#262A2B] flex items-center gap-2">
                <MapPin size={18} className="text-[#51A7B0]" />
                Select Nagpur Locality
              </h3>
              <button
                type="button"
                onClick={() => {
                  setLocalityModalOpen(false);
                  setModalSearchQuery("");
                }}
                className="w-8 h-8 rounded-full bg-[#EFF7F8] text-[#343434] flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <input
              type="text"
              placeholder="Filter Nagpur localities..."
              value={modalSearchQuery}
              onChange={(e) => setModalSearchQuery(e.target.value)}
              className="input-heritage py-2.5 text-sm"
              autoFocus
            />

            <div className="max-h-72 overflow-y-auto grid grid-cols-2 gap-2 pr-1">
              {filteredModalLocalities.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    setLocalityModalOpen(false);
                    setModalSearchQuery("");
                    router.push(`/search?locality=${encodeURIComponent(loc)}`);
                  }}
                  className="text-left px-3 py-2.5 rounded-xl bg-[#F5FAFB] hover:bg-[#51A7B0] text-[#343434] hover:text-white text-xs font-bold border border-[#CCE2E5] transition"
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
