"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Building2,
  MapPin,
  Phone,
  MessageCircle,
  Home,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Landmark,
  Compass,
  ExternalLink,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import VassgoLogo from "@/components/VassgoLogo";
import {
  SITE_NAME,
  SITE_TAGLINE,
  BUSINESS_ADDRESS,
  BUSINESS_AREA,
  BUSINESS_MAPS_URL,
  BUSINESS_POSTAL_CODE,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_E164,
  RENTAL_PORTAL_URL,
  SOCIAL_LINKS,
  buildWhatsAppUrl,
} from "@/lib/site";
import { NAGPUR_LOCALITIES } from "@/lib/utils";
import { useDemoPropertyPhotos } from "@/lib/useDemoPropertyPhotos";

type SchemeCategory = "All" | "Flats & Apartments" | "Plots & Layouts" | "Commercial" | "Independent House";

interface NagpurScheme {
  id: string;
  slug?: string;
  title: string;
  category: Exclude<SchemeCategory, "All">;
  locality: string;
  config: string;
  priceLabel: string;
  status: string;
  highlights: string[];
  image: string;
  images?: string[];
  description?: string;
}

const NAGPUR_SCHEMES: NagpurScheme[] = [
  {
    id: "pc-nag-01",
    title: "Ambazari Crest Residences",
    category: "Flats & Apartments",
    locality: "South Ambazari Road, Nagpur",
    config: "2 & 3 BHK Luxury Flats · 1,180 – 1,680 sq.ft.",
    priceLabel: "₹68 Lakhs onwards",
    status: "Ready Possession",
    highlights: ["RERA Approved", "Covered Parking", "Near Ambazari Lake & Metro"],
    image:
      "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=900&q=80&auto=format&fit=crop",
  },
  {
    id: "pc-nag-02",
    title: "Dharampeth Signature Floors",
    category: "Flats & Apartments",
    locality: "Dharampeth, Nagpur",
    config: "3 & 4 BHK Boutique Apartments · 1,750 – 2,350 sq.ft.",
    priceLabel: "₹1.25 Cr onwards",
    status: "New Scheme",
    highlights: ["Prime West Nagpur", "Lift & Power Backup", "Clear Title"],
    image:
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=900&q=80&auto=format&fit=crop",
  },
  {
    id: "pc-nag-03",
    title: "Wardha Road MIHAN Greens",
    category: "Plots & Layouts",
    locality: "Wardha Road / MIHAN, Nagpur",
    config: "NMRDA Sanctioned Plots · 1,200 – 2,400 sq.ft.",
    priceLabel: "₹32 Lakhs onwards",
    status: "NMRDA + RL",
    highlights: ["RL Sanctioned", "Cement Roads & Drainage", "Near AIIMS & MIHAN"],
    image:
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=900&q=80&auto=format&fit=crop",
  },
  {
    id: "pc-nag-04",
    title: "Besa – Beltarodi Skyview Scheme",
    category: "Flats & Apartments",
    locality: "Besa – Beltarodi, Nagpur",
    config: "2 & 3 BHK Modern Flats · 1,050 – 1,480 sq.ft.",
    priceLabel: "₹46 Lakhs onwards",
    status: "Under Construction",
    highlights: ["Clubhouse & Garden", "Bank Loan Approved", "Growing South Nagpur Hub"],
    image:
      "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=900&q=80&auto=format&fit=crop",
  },
  {
    id: "pc-nag-05",
    title: "Ramdaspeth Medical & Business Square",
    category: "Commercial",
    locality: "Ramdaspeth / Sitabuldi, Nagpur",
    config: "Clinics, Offices & Showrooms · 450 – 1,800 sq.ft.",
    priceLabel: "₹55 Lakhs onwards",
    status: "Ready to Move",
    highlights: ["High Footfall Frontage", "Clinic & Office Ready", "Dedicated Parking"],
    image:
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=900&q=80&auto=format&fit=crop",
  },
  {
    id: "pc-nag-06",
    title: "Bajaj Nagar & Laxmi Nagar Corner Enclave",
    category: "Flats & Apartments",
    locality: "Bajaj Nagar, Nagpur",
    config: "2 & 3 BHK Resale & New Flats · 1,100 – 1,550 sq.ft.",
    priceLabel: "₹62 Lakhs onwards",
    status: "Verified Resale / New",
    highlights: ["Walkable to VNIT & Schools", "Clear Ownership", "Immediate Registry"],
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900&q=80&auto=format&fit=crop",
  },
];

function SchemeCardPhotos({ scheme, href }: { scheme: NagpurScheme; href: string }) {
  const demoPhotos = useDemoPropertyPhotos(scheme.category, scheme.id);
  const photos = demoPhotos ?? Array.from(new Set([scheme.image, ...(scheme.images ?? [])].filter(Boolean)));
  const [photoIndex, setPhotoIndex] = useState(0);
  const activeIndex = Math.min(photoIndex, photos.length - 1);
  const hasMultiplePhotos = photos.length > 1;
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  function movePhoto(direction: number) {
    setPhotoIndex((index) => (Math.min(index, photos.length - 1) + direction + photos.length) % photos.length);
  }

  return (
    <div
      className={`relative h-52 overflow-hidden bg-[#EAF6F7]${hasMultiplePhotos ? " touch-pan-y" : ""}`}
      onTouchStart={hasMultiplePhotos ? (event) => {
        const touch = event.touches[0];
        touchStart.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      } : undefined}
      onTouchEnd={hasMultiplePhotos ? (event) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start) return;

        const touch = event.changedTouches[0];
        const dx = start.x - touch.clientX;
        const dy = start.y - touch.clientY;
        if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) {
          event.preventDefault();
          movePhoto(dx > 0 ? 1 : -1);
        }
      } : undefined}
      onTouchCancel={() => { touchStart.current = null; }}
    >
      <Link href={href} className="group relative block h-full">
        <img
          src={photos[activeIndex] ?? scheme.image}
          alt={`${scheme.title} in ${scheme.locality}`}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span className="px-2.5 py-1 rounded-full bg-[#343434]/90 text-white text-[10px] font-black uppercase tracking-wider">
            {scheme.category}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#51A7B0] text-white text-[10px] font-black uppercase tracking-wider">
            {scheme.status}
          </span>
        </div>
      </Link>

      {demoPhotos && (
        <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-1 text-[10px] font-bold text-white">
          Demo photos
        </span>
      )}

      {hasMultiplePhotos && (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={() => movePhoto(-1)}
            className="absolute left-2 top-1/2 -translate-y-1/2 grid size-9 place-items-center rounded-full bg-black/50 text-white hover:bg-black/70"
          >
            <ChevronLeft size={17} />
          </button>
          <button
            type="button"
            aria-label="Next photo"
            onClick={() => movePhoto(1)}
            className="absolute right-2 top-1/2 -translate-y-1/2 grid size-9 place-items-center rounded-full bg-black/50 text-white hover:bg-black/70"
          >
            <ChevronRight size={17} />
          </button>
          <div className="absolute inset-x-2 bottom-2 flex justify-center pointer-events-none">
            <div className="pointer-events-auto flex flex-wrap justify-center rounded-2xl bg-black/50 px-1">
              {photos.map((photo, index) => (
                <button
                  key={photo}
                  type="button"
                  aria-label={`Show photo ${index + 1} of ${photos.length}`}
                  aria-current={index === activeIndex ? "true" : undefined}
                  onClick={() => setPhotoIndex(index)}
                  className="grid size-6 place-items-center"
                >
                  <span className={`h-1.5 rounded-full ${index === activeIndex ? "w-3 bg-white" : "w-1.5 bg-white/60"}`} />
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function BrokerHomePage() {
  const [selectedCategory, setSelectedCategory] = useState<SchemeCategory>("All");
  const [schemes, setSchemes] = useState<NagpurScheme[]>(NAGPUR_SCHEMES);
  const [rentalPortalHref, setRentalPortalHref] = useState("/findhome");

  // Quick WhatsApp Enquiry Form State
  const [inqName, setInqName] = useState("");
  const [inqPhone, setInqPhone] = useState("");
  const [inqService, setInqService] = useState("Property / Flat Sell in Nagpur");
  const [inqLocality, setInqLocality] = useState("South Ambazari Road");
  const [inqBudget, setInqBudget] = useState("");

  useEffect(() => {
    const host = window.location.hostname.toLowerCase();
    if (host === "epropertyclinic.in" || host === "www.epropertyclinic.in") {
      setRentalPortalHref(RENTAL_PORTAL_URL);
    } else {
      setRentalPortalHref("/findhome");
    }

    fetch("/api/sale-schemes")
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.schemes) && data.schemes.length > 0) {
          setSchemes(data.schemes);
        }
      })
      .catch(() => {});
  }, []);

  const filteredSchemes =
    selectedCategory === "All"
      ? schemes
      : schemes.filter((s) => s.category === selectedCategory);

  const handleWhatsAppFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = [
      `Hello *Property Clinic Nagpur*,`,
      `I would like to enquire about: *${inqService}*`,
      `• Preferred Locality: ${inqLocality}, Nagpur`,
      inqBudget ? `• Budget: ${inqBudget}` : null,
      inqName ? `• Name: ${inqName}` : null,
      inqPhone ? `• Contact: ${inqPhone}` : null,
    ].filter(Boolean);

    window.open(buildWhatsAppUrl(lines.join("\n")), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="min-h-screen bg-[#F5FAFB] text-[#262A2B]">
      {/* ── 1. HERO SECTION (Property Clinic Brand & Nagpur Real Estate) ── */}
      <section className="hero-pinkcity relative overflow-hidden py-12 sm:py-16 lg:py-20">
        <div className="max-w-content mx-auto px-4 sm:px-6 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Content */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#B8DCE0] shadow-xs text-xs font-extrabold text-[#2B6E76]">
                <MapPin size={14} className="text-[#51A7B0]" />
                <span>{BUSINESS_AREA}, Nagpur · Maharashtra {BUSINESS_POSTAL_CODE}</span>
              </div>

              <div className="bg-white/90 inline-block px-4 py-2.5 rounded-2xl border border-[#CCE2E5] shadow-xs">
                <VassgoLogo size="lg" variant="full" subtitle={SITE_TAGLINE} priority />
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-[#262A2B] leading-[1.15]">
                Nagpur&apos;s Trusted Partner for{" "}
                <span className="text-[#51A7B0]">Property &amp; Flat Sell</span> and{" "}
                <span className="text-[#343434] underline decoration-[#51A7B0] decoration-4 underline-offset-4">
                  Home Rent
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#485051] max-w-2xl leading-relaxed font-medium">
                Explore RERA-approved residential flat schemes, verified resale homes, NMRDA plots,
                and commercial spaces across Nagpur — with instant, transparent consultation on
                WhatsApp. Looking for a rental home? Visit our dedicated{" "}
                <strong className="text-[#2B6E76]">Find Rented Home</strong> portal.
              </p>

              {/* Primary Dual Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={buildWhatsAppUrl(
                    "Hello Property Clinic Nagpur, I want details about Property & Flat Schemes for sale in Nagpur."
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-terracotta text-sm py-3.5 px-6 rounded-2xl shadow-lg"
                >
                  <MessageCircle size={18} />
                  <span>Enquire on WhatsApp</span>
                </a>

                <a
                  href={rentalPortalHref}
                  className="btn-royal-green text-sm py-3.5 px-6 rounded-2xl shadow-md"
                >
                  <Home size={18} className="text-[#7AC6CE]" />
                  <span>Find Rented Home (Nagpur)</span>
                  <ArrowRight size={16} />
                </a>

                <a
                  href={`tel:${BUSINESS_PHONE_E164}`}
                  className="btn-sandstone text-sm py-3.5 px-5 rounded-2xl"
                >
                  <Phone size={16} className="text-[#51A7B0]" />
                  <span>{BUSINESS_PHONE_DISPLAY}</span>
                </a>
              </div>

              {/* Trust Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3">
                <div className="bg-white/85 border border-[#CCE2E5] rounded-2xl px-3.5 py-2.5">
                  <p className="text-xs font-black text-[#2B6E76]">Property &amp; Flat Sell</p>
                  <p className="text-[11px] text-[#485051] font-medium">
                    New Schemes, Resale &amp; Plots
                  </p>
                </div>
                <div className="bg-white/85 border border-[#CCE2E5] rounded-2xl px-3.5 py-2.5">
                  <p className="text-xs font-black text-[#2B6E76]">Home Rent Service</p>
                  <p className="text-[11px] text-[#485051] font-medium">
                    findhome.epropertyclinic.in
                  </p>
                </div>
                <div className="bg-white/85 border border-[#CCE2E5] rounded-2xl px-3.5 py-2.5 col-span-2 sm:col-span-1">
                  <p className="text-xs font-black text-[#2B6E76]">Direct WhatsApp Desk</p>
                  <p className="text-[11px] text-[#485051] font-medium">
                    Instant Site Visit Scheduling
                  </p>
                </div>
              </div>
            </div>

            {/* Right Quick WhatsApp Enquiry Card */}
            <div className="lg:col-span-5">
              <div className="card-heritage p-6 sm:p-7 space-y-4 border-2 border-[#CCE2E5]">
                <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3.5">
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-[#51A7B0]">
                      Instant Nagpur Desk
                    </span>
                    <h2 className="text-lg sm:text-xl font-black text-[#262A2B]">
                      Quick Property Enquiry
                    </h2>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center border border-[#B8DCE0]">
                    <MessageCircle size={20} />
                  </div>
                </div>

                <form onSubmit={handleWhatsAppFormSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#343434] mb-1">
                      I am looking for
                    </label>
                    <select
                      value={inqService}
                      onChange={(e) => setInqService(e.target.value)}
                      className="input-heritage py-2.5 text-xs sm:text-sm font-bold"
                    >
                      <option value="Property / Flat Sell in Nagpur">
                        Buy Flat / Apartment in Nagpur
                      </option>
                      <option value="New Residential Scheme in Nagpur">
                        New Residential Flat Scheme
                      </option>
                      <option value="NMRDA / RERA Plot in Nagpur">
                        Residential Plot (Wardha Rd / MIHAN / Besa)
                      </option>
                      <option value="Commercial Property in Nagpur">
                        Commercial Office / Clinic / Shop
                      </option>
                      <option value="Home Rent Service in Nagpur">
                        Home Rent Service in Nagpur
                      </option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#343434] mb-1">
                        Nagpur Locality
                      </label>
                      <select
                        value={inqLocality}
                        onChange={(e) => setInqLocality(e.target.value)}
                        className="input-heritage py-2.5 text-xs sm:text-sm font-bold"
                      >
                        {NAGPUR_LOCALITIES.map((loc) => (
                          <option key={loc} value={loc}>
                            {loc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#343434] mb-1">
                        Budget Range
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. ₹45L – ₹75L"
                        value={inqBudget}
                        onChange={(e) => setInqBudget(e.target.value)}
                        className="input-heritage py-2.5 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#343434] mb-1">
                        Your Name
                      </label>
                      <input
                        type="text"
                        placeholder="Enter full name"
                        value={inqName}
                        onChange={(e) => setInqName(e.target.value)}
                        className="input-heritage py-2.5 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#343434] mb-1">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        placeholder="+91 98XXX XXXXX"
                        value={inqPhone}
                        onChange={(e) => setInqPhone(e.target.value)}
                        className="input-heritage py-2.5 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn-terracotta w-full py-3.5 text-sm font-black rounded-2xl shadow-md"
                  >
                    <MessageCircle size={17} />
                    <span>Send Enquiry on WhatsApp</span>
                  </button>
                </form>

                <p className="text-[11px] text-[#616D6E] text-center font-medium">
                  Direct office line:{" "}
                  <strong className="text-[#343434]">{BUSINESS_PHONE_DISPLAY}</strong> · Zero
                  obligation advisory
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. TWO PILLARS: PROPERTY & FLAT SELL + FIND RENTED HOME PORTAL ── */}
      <section className="max-w-content mx-auto px-4 sm:px-6 -mt-6 relative z-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white rounded-3xl border-2 border-[#CCE2E5] p-6 shadow-md flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EAF6F7] text-[#2B6E76] text-[11px] font-black uppercase tracking-wider">
                <Building2 size={13} /> Service 01 · Buy &amp; Sell
              </div>
              <h2 className="text-xl font-black text-[#262A2B]">
                Property &amp; Flat Sell / Schemes in Nagpur
              </h2>
              <p className="text-xs sm:text-sm text-[#485051] leading-relaxed">
                Verified 2/3/4 BHK flats, new builder schemes, NMRDA sanctioned plots, and
                commercial spaces across South Ambazari Road, Dharampeth, Ramdaspeth, Wardha Road,
                Besa &amp; MIHAN.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href="#schemes"
                className="btn-terracotta text-xs py-2.5 px-4 rounded-xl"
              >
                Browse Nagpur Schemes
              </a>
              <a
                href={buildWhatsAppUrl(
                  "Hello Property Clinic, I want to sell or buy a property/flat in Nagpur."
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-sandstone text-xs py-2.5 px-4 rounded-xl"
              >
                <MessageCircle size={14} className="text-[#51A7B0]" />
                WhatsApp Advisor
              </a>
            </div>
          </div>

          <div className="bg-[#232728] text-white rounded-3xl border-2 border-[#51A7B0] p-6 shadow-md flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#51A7B0]/20 text-[#8CD5DD] text-[11px] font-black uppercase tracking-wider border border-[#51A7B0]/40">
                <Home size={13} /> Service 02 · Rental Portal
              </div>
              <h2 className="text-xl font-black text-white">
                Home Rent Service in Nagpur
              </h2>
              <p className="text-xs sm:text-sm text-[#C7DCDD] leading-relaxed">
                Dedicated Nagpur rental portal on{" "}
                <strong className="text-white">findhome.epropertyclinic.in</strong> — explore
                verified rental flats &amp; houses, list rental property for free, and access Owner
                &amp; Admin dashboards.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={rentalPortalHref}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white text-xs font-black transition shadow-sm"
              >
                <Search size={14} />
                Open Find Rented Home Portal
                <ArrowRight size={14} />
              </a>
              <Link
                href="/signup?role=landlord"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#343434] hover:bg-[#424748] text-white text-xs font-bold border border-[#4F5657] transition"
              >
                List Rental Property
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. PROPERTY & FLAT SCHEMES LISTINGS (WHATSAPP ENQUIRY) ── */}
      <section id="schemes" className="max-w-content mx-auto px-4 sm:px-6 pt-14 pb-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-black uppercase tracking-wider text-[#51A7B0]">
              Featured Nagpur Inventory
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#262A2B]">
              Property &amp; Flat Schemes in Nagpur
            </h2>
            <p className="text-xs sm:text-sm text-[#485051]">
              Click <strong>Enquire on WhatsApp</strong> on any scheme for floor plans, site visit
              timings, and exact pricing.
            </p>
          </div>

          {/* Category Filter Chips */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              ["All", "Flats & Apartments", "Plots & Layouts", "Commercial", "Independent House"] as SchemeCategory[]
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold transition border ${
                  selectedCategory === cat
                    ? "bg-[#51A7B0] text-white border-[#51A7B0] shadow-sm"
                    : "bg-white text-[#343434] border-[#CCE2E5] hover:bg-[#EAF6F7]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredSchemes.map((scheme) => {
            const detailHref = `/schemes/${encodeURIComponent(scheme.slug || scheme.id)}`;
            const waHref = buildWhatsAppUrl(
              `Hello Property Clinic Nagpur, I would like details, floor plan & price for "${scheme.title}" (${scheme.locality} — ${scheme.config}).`
            );
            return (
              <article
                key={scheme.id}
                className="card-heritage-hover overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <SchemeCardPhotos scheme={scheme} href={detailHref} />

                  <div className="p-5 space-y-3">
                    <div>
                      <p className="text-[11px] font-extrabold text-[#51A7B0] flex items-center gap-1 mb-1">
                        <MapPin size={12} /> {scheme.locality}
                      </p>
                      <Link href={detailHref} className="hover:text-[#51A7B0] transition">
                        <h3 className="text-lg font-black text-[#262A2B] leading-snug">
                          {scheme.title}
                        </h3>
                      </Link>
                      <p className="text-xs font-bold text-[#485051] mt-1">{scheme.config}</p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {scheme.highlights.map((h) => (
                        <span
                          key={h}
                          className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#EFF7F8] text-[#2B6E76] border border-[#CCE2E5]"
                        >
                          <CheckCircle2 size={11} className="text-[#51A7B0]" />
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-[#E2EFF1] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-bold text-[#616D6E]">
                      Starting Price
                    </p>
                    <p className="text-base font-black text-[#262A2B]">{scheme.priceLabel}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={detailHref}
                      className="px-3 py-2.5 rounded-xl bg-[#EFF7F8] hover:bg-[#E2F1F3] text-[#2B6E76] border border-[#CCE2E5] text-xs font-extrabold transition"
                    >
                      Details
                    </Link>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-whatsapp text-xs py-2.5 px-3.5 rounded-xl"
                    >
                      <MessageCircle size={15} />
                      WhatsApp
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ── 4. NAGPUR LOCALITIES COVERAGE ── */}
      <section id="localities" className="max-w-content mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white rounded-3xl border border-[#CCE2E5] p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-[#51A7B0]">
                Hyperlocal Nagpur Expertise
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#262A2B]">
                Buy, Sell &amp; Rent Across Prime Nagpur Localities
              </h2>
            </div>
            <Link
              href="/search"
              className="text-xs font-black text-[#2B6E76] hover:text-[#51A7B0] inline-flex items-center gap-1"
            >
              Explore Rental Search <ArrowRight size={14} />
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            {NAGPUR_LOCALITIES.map((loc) => (
              <a
                key={loc}
                href={buildWhatsAppUrl(
                  `Hello Property Clinic Nagpur, I am looking for property / flat options in ${loc}, Nagpur.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-2xl bg-[#EFF7F8] hover:bg-[#51A7B0] text-[#343434] hover:text-white border border-[#CCE2E5] text-xs font-bold transition inline-flex items-center gap-1.5"
              >
                <MapPin size={12} />
                {loc}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ── 5. WHY PROPERTY CLINIC NAGPUR ── */}
      <section className="max-w-content mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: ShieldCheck,
              title: "Clear-Title & RERA Guidance",
              desc: "Thorough verification of NMRDA, RL, RERA, and property ownership documents before every deal.",
            },
            {
              icon: Landmark,
              title: "New Schemes & Resale",
              desc: "Access curated builder flat schemes, ready-to-move apartments, and high-growth Nagpur plots.",
            },
            {
              icon: Compass,
              title: "Dedicated Rental Portal",
              desc: "Separate findhome.epropertyclinic.in portal for Nagpur home rent, owner listing & tenant matching.",
            },
            {
              icon: Sparkles,
              title: "Healthy Future Advisory",
              desc: "Honest pricing, bank loan assistance, and end-to-end registry & handover support in Nagpur.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-3xl border border-[#CCE2E5] p-5 space-y-2.5 shadow-2xs"
              >
                <div className="w-10 h-10 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center border border-[#B8DCE0]">
                  <Icon size={20} />
                </div>
                <h3 className="font-black text-sm text-[#262A2B]">{item.title}</h3>
                <p className="text-xs text-[#485051] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── 6. NAGPUR OFFICE & SOCIAL CONNECT ── */}
      <section id="contact" className="max-w-content mx-auto px-4 sm:px-6 py-10">
        <div className="bg-[#232728] text-white rounded-3xl border-2 border-[#51A7B0] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-xs font-black uppercase tracking-wider text-[#7AC6CE]">
              Visit Property Clinic Nagpur
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              {SITE_NAME} — {BUSINESS_AREA}, Nagpur
            </h2>
            <a href={BUSINESS_MAPS_URL} target="_blank" rel="noopener noreferrer" className="block text-sm text-[#C7DCDD] leading-relaxed hover:underline">{BUSINESS_ADDRESS}</a>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={`tel:${BUSINESS_PHONE_E164}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#262A2B] font-black text-xs sm:text-sm"
              >
                <Phone size={15} className="text-[#51A7B0]" />
                {BUSINESS_PHONE_DISPLAY}
              </a>
              <a
                href={buildWhatsAppUrl(
                  "Hello Property Clinic Nagpur, I would like to schedule an office visit / property consultation."
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white font-black text-xs sm:text-sm transition"
              >
                <MessageCircle size={15} />
                Chat on WhatsApp
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#2E3335] rounded-2xl p-5 border border-[#444B4D] space-y-3">
            <p className="text-xs font-black uppercase tracking-wider text-[#7AC6CE]">
              Follow Property Clinic
            </p>
            <div className="space-y-2">
              <a
                href={SOCIAL_LINKS.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#232728] hover:bg-[#51A7B0] text-xs font-bold transition"
              >
                <span>Facebook · @epropertyclinic</span>
                <ExternalLink size={14} />
              </a>
              <a
                href={SOCIAL_LINKS.youtube}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#232728] hover:bg-[#51A7B0] text-xs font-bold transition"
              >
                <span>YouTube · Property Clinic Tours</span>
                <ExternalLink size={14} />
              </a>
              <a
                href={SOCIAL_LINKS.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#232728] hover:bg-[#51A7B0] text-xs font-bold transition"
              >
                <span>Instagram · @lochan_meera</span>
                <ExternalLink size={14} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
