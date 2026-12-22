"use client";

import { useState, useEffect, use, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { absoluteUrl } from "@/lib/site";
import {
  CheckCircle,
  MapPin,
  Heart,
  MessageCircle,
  Phone,
  Calendar,
  ShieldCheck,
  Home,
  Zap,
  Car,
  Dumbbell,
  Droplets,
  ChevronLeft,
  ChevronRight,
  X,
  Sparkles,
  Share2,
  Flag,
  Clock,
  Compass,
  Users,
  Building,
  Maximize2,
  Check,
  Send,
  Lock,
  ArrowRight,
  CalendarCheck,
  Award,
  AlertCircle,
  Eye,
  Sliders,
  Inbox,
  AlertTriangle,
  Info,
  RefreshCw,
} from "lucide-react";
import { Property, User } from "@/types";
import { formatPrice, formatDate, createWhatsAppLink, formatVerifiedDate, maskPhoneNumber, formatPhoneNumber, isWithinContactHours, formatTime12Hr, cdnImage } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import PropertyCard from "@/components/PropertyCard";
import VerificationBadges from "@/components/VerificationBadges";
import VassgoVerifiedBadge from "@/components/VassgoVerifiedBadge";
import VassgoLogo from "@/components/VassgoLogo";
import QuickVerifyModal from "@/components/QuickVerifyModal";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";

const AMENITY_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  Parking: Car,
  "Covered Parking": Car,
  Gym: Dumbbell,
  "Water 24x7": Droplets,
  "Power Backup": Zap,
  Security: ShieldCheck,
  "24x7 Security": ShieldCheck,
  Lift: Home,
  Balcony: Compass,
  "Modular Kitchen": Home,
  "Swimming Pool": Droplets,
  "Gated Society": ShieldCheck,
  Clubhouse: Building,
  "Pet Friendly": Heart,
  "Air Conditioning": Zap,
};

export default function PropertyDetailPage({
  params,
  relatedVideos,
}: {
  params: Promise<{ id: string }>;
  relatedVideos: ReactNode;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { user, isFavorite, toggleFavorite, showToast } = useAuth();

  const [property, setProperty] = useState<Property | null>(null);
  const [similarProperties, setSimilarProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [imgIdx, setImgIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Modals
  const [showViewingModal, setShowViewingModal] = useState(false);
  const [showEnquiryModal, setShowEnquiryModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showQuickVerify, setShowQuickVerify] = useState(false);
  const [pendingAction, setPendingAction] = useState<"whatsapp" | "viewing" | "enquiry" | null>(null);

  // Lock background scroll when any dialog or lightbox is active
  useBodyScrollLock(Boolean(lightboxOpen || showViewingModal || showEnquiryModal || showReportModal || showQuickVerify));

  // Viewing Form State
  const [viewDate, setViewDate] = useState(new Date(Date.now() + 86400000).toISOString().split("T")[0]);
  const [viewTimeSlot, setViewTimeSlot] = useState<"morning" | "afternoon" | "evening">("morning");
  const [viewVisitors, setViewVisitors] = useState("2");
  const [viewNote, setViewNote] = useState("");
  const [viewName, setViewName] = useState(user?.name || "");
  const [viewPhone, setViewPhone] = useState(user?.phone || "");
  const [viewEmail, setViewEmail] = useState(user?.email || "");
  const [submittingViewing, setSubmittingViewing] = useState(false);

  // Enquiry Form State
  const [enqName, setEnqName] = useState(user?.name || "");
  const [enqPhone, setEnqPhone] = useState(user?.phone || "");
  const [enqEmail, setEnqEmail] = useState(user?.email || "");
  const [enqMoveIn, setEnqMoveIn] = useState("");
  const [enqTenants, setEnqTenants] = useState("2");
  const [enqMessage, setEnqMessage] = useState(
    "Hello! I am interested in this verified Nagpur property on Property Clinic. Is it available for rent? I would like to schedule a visit."
  );
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);

  // Report Form State
  const [reportReason, setReportReason] = useState<
    "fraudulent" | "incorrect_pricing" | "already_rented" | "fake_photos" | "advance_demanded" | "duplicate" | "other"
  >("incorrect_pricing");
  const [reportDetails, setReportDetails] = useState("");
  const [reportName, setReportName] = useState(user?.name || "");
  const [reportPhone, setReportPhone] = useState(user?.phone || "");
  const [submittingReport, setSubmittingReport] = useState(false);

  useEffect(() => {
    async function loadProperty() {
      try {
        const res = await fetch(`/api/properties/${id}`);
        const data = await res.json();
        if (data.property) {
          setProperty(data.property);
          // Render the main property immediately without waiting for recommendations
          setLoading(false);

          // Fetch similar properties independently in background
          try {
            const locality = data.property.locality ? `&locality=${encodeURIComponent(data.property.locality)}` : "";
            const city = encodeURIComponent(data.property.city);
            const simRes = await fetch(`/api/properties?city=${city}${locality}`);
            const simData = await simRes.json();
            if (simData.properties) {
              setSimilarProperties(
                simData.properties.filter((p: Property) => p.id !== id).slice(0, 3)
              );
            }
          } catch (simErr) {
            console.error("Failed to load similar properties:", simErr);
          }
        } else {
          setLoading(false);
        }
      } catch (err) {
        console.error("Failed to load property:", err);
        setLoading(false);
      }
    }
    loadProperty();
  }, [id]);

  const isOwner = Boolean(
    user &&
      property &&
      ((user.id && property.landlordId && user.id === property.landlordId) ||
        (user.phone &&
          property.landlordPhone &&
          user.phone.replace(/\D/g, "") === property.landlordPhone.replace(/\D/g, "")) ||
        (user.email &&
          property.landlordEmail &&
          user.email.toLowerCase().trim() === property.landlordEmail.toLowerCase().trim()))
  );

  // The gallery opens into a full-bleed lightbox, so this keeps more headroom
  // than the card grid does.
  const images =
    property?.images && property.images.length > 0
      ? property.images.map((src) => cdnImage(src, 1600))
      : ["https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&q=80"];

  const prevImg = () => setImgIdx((prev) => (prev - 1 + images.length) % images.length);
  const nextImg = () => setImgIdx((prev) => (prev + 1) % images.length);

  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
    setTouchStartY(e.touches[0].clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null || touchStartY === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = touchStartX - touchEndX;
    const diffY = touchStartY - touchEndY;

    // Horizontal swipe detection (> 35px delta and more horizontal than vertical)
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 35) {
      if (diffX > 0) {
        nextImg();
      } else {
        prevImg();
      }
    }
    setTouchStartX(null);
    setTouchStartY(null);
  };
  // Lightbox Keyboard Navigation
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") setImgIdx((i) => (i - 1 + images.length) % images.length);
      else if (e.key === "ArrowRight") setImgIdx((i) => (i + 1) % images.length);
      else if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, images.length]);

  if (loading) {
    return (
      <div className="max-w-content mx-auto px-4 py-24 text-center">
        <div className="w-12 h-12 rounded-full border-4 border-[#51A7B0] border-t-transparent animate-spin mx-auto mb-4" />
        <p className="text-[#616D6E] font-bold text-sm">Loading verified Nagpur property...</p>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="max-w-content mx-auto px-4 py-24 text-center space-y-4">
        <div className="flex justify-center mx-auto">
          <VassgoLogo size="lg" variant="full" />
        </div>
        <h1 className="text-2xl font-black text-[#262A2B]">Property Not Found in Nagpur</h1>
        <p className="text-xs sm:text-sm text-[#616D6E] max-w-sm mx-auto">
          The listing may have been rented out, delisted by the owner, or does not exist.
        </p>
        <Link href="/search" className="btn-terracotta inline-flex text-xs py-2.5 px-6 font-bold shadow">
          Browse Nagpur Properties
        </Link>
      </div>
    );
  }

  const saved = isFavorite(property.id);

  const whatsappUrl = createWhatsAppLink({
    phone: property.landlordPhone,
    propertyTitle: property.title,
    propertyId: property.id,
    city: property.city,
    renterName: user?.name,
  });

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: property.title,
          text: `Check out this verified ${property.bhkLabel || `${property.bhk} BHK`} in ${property.locality}, Nagpur on Property Clinic!`,
          url: window.location.href,
        });
      } catch {
        // Share dismissed
      }
    } else {
      navigator.clipboard.writeText(window.location.href);
      showToast("Nagpur listing link copied to clipboard!", "success");
    }
  };

  // Trigger Action with Verified Gate Protection (No anonymous spam & strict contact hours)
  const handleTriggerAction = (action: "whatsapp" | "viewing" | "enquiry") => {
    if (!property) return;

    // 1. Guard against paused inquiries
    if (property.inquiriesPaused) {
      showToast(
        `Inquiries for this property are temporarily paused by the landlord (${property.inquiriesPausedReason || "On Hold"}).`,
        "warning"
      );
      return;
    }

    // 2. Guard against off-hours real-time WhatsApp contact
    const { isWithin, startFormatted, endFormatted } = isWithinContactHours(
      property.contactHoursStart,
      property.contactHoursEnd
    );
    if (action === "whatsapp" && !isWithin) {
      showToast(
        `Landlord WhatsApp/Calling hours are ${startFormatted} – ${endFormatted}. Direct chat is offline during rest hours. You can schedule a physical viewing visit below!`,
        "warning"
      );
      return;
    }

    if (user) {
      // User is verified & signed in -> Execute directly
      if (action === "whatsapp") {
        // Item 10: Record WhatsApp contact event in database for logged-in users too
        fetch("/api/enquiries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            propertyId: property.id,
            senderName: user.name,
            senderPhone: user.phone,
            senderEmail: user.email || "",
            senderId: user.id,
            message: "Direct WhatsApp Contact initiated",
          }),
        }).catch(() => {});

        const url = createWhatsAppLink({
          phone: property.landlordPhone,
          propertyTitle: property.title,
          propertyId: property.id,
          city: property.city,
          renterName: user.name,
          renterPhone: user.phone,
        });
        window.open(url, "_blank");
      } else if (action === "viewing") {
        setViewName(user.name || "");
        setViewPhone(user.phone || "");
        setViewEmail(user.email || "");
        setShowViewingModal(true);
      } else if (action === "enquiry") {
        setEnqName(user.name || "");
        setEnqPhone(user.phone || "");
        setEnqEmail(user.email || "");
        setShowEnquiryModal(true);
      }
    } else {
      // Prompt 1-Click Mobile OTP Verification
      setPendingAction(action);
      setShowQuickVerify(true);
    }
  };

  const handleQuickVerifySuccess = (verifiedUser: User) => {
    if (!property) return;
    if (pendingAction === "whatsapp") {
      // Item 10: Record WhatsApp contact lead
      fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: property.id,
          senderName: verifiedUser.name,
          senderPhone: verifiedUser.phone,
          senderEmail: verifiedUser.email || "",
          senderId: verifiedUser.id,
          message: "Direct WhatsApp Contact initiated (QuickVerify)",
        }),
      }).catch(() => {});

      const url = createWhatsAppLink({
        phone: property.landlordPhone,
        propertyTitle: property.title,
        propertyId: property.id,
        city: property.city,
        renterName: verifiedUser.name,
        renterPhone: verifiedUser.phone,
      });
      window.open(url, "_blank");
    } else if (pendingAction === "viewing") {
      setViewName(verifiedUser.name || "");
      setViewPhone(verifiedUser.phone || "");
      setViewEmail(verifiedUser.email || "");
      setShowViewingModal(true);
    } else if (pendingAction === "enquiry") {
      setEnqName(verifiedUser.name || "");
      setEnqPhone(verifiedUser.phone || "");
      setEnqEmail(verifiedUser.email || "");
      setShowEnquiryModal(true);
    }
    setPendingAction(null);
  };

  // Submit Physical Viewing Appointment Request
  const handleRequestViewing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewName.trim() || !viewPhone.trim()) {
      showToast("Name and Phone number are required to schedule a viewing", "error");
      return;
    }
    setSubmittingViewing(true);
    try {
      const res = await fetch("/api/viewings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: property.id,
          landlordId: property.landlordId,
          tenantId: user?.id || undefined,
          tenantName: viewName,
          tenantPhone: viewPhone,
          tenantEmail: viewEmail.trim() || undefined,
          preferredDate: viewDate,
          preferredTimeSlot: viewTimeSlot,
          numberOfVisitors: parseInt(viewVisitors) || 1,
          message: viewNote,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast("Physical viewing appointment requested! Landlord has been notified.", "success");
        setShowViewingModal(false);
      } else {
        showToast(data.error || "Failed to schedule viewing visit", "error");
      }
    } catch {
      showToast("Network error submitting viewing visit", "error");
    } finally {
      setSubmittingViewing(false);
    }
  };

  const handleSendEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enqName || !enqPhone) {
      showToast("Name and Phone number are required", "error");
      return;
    }
    setSubmittingEnquiry(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: property.id,
          landlordId: property.landlordId,
          senderId: user?.id || "",
          senderName: enqName,
          senderPhone: enqPhone,
          senderEmail: enqEmail.trim() || undefined,
          message: enqMessage,
          moveInDate: enqMoveIn,
          numberOfTenants: parseInt(enqTenants) || 1,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast("Inquiry sent to Nagpur property owner successfully!", "success");
        setShowEnquiryModal(false);
      } else {
        showToast(data.error || "Failed to send inquiry", "error");
      }
    } catch {
      showToast("Network error submitting inquiry", "error");
    } finally {
      setSubmittingEnquiry(false);
    }
  };

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReport(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: property.id,
          reporterId: user?.id || "",
          reporterName: reportName || "Nagpur Resident",
          reporterPhone: reportPhone || "Not provided",
          reasonCategory: reportReason,
          details: reportDetails,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast("Report submitted to Property Clinic Nagpur Moderation.", "success");
        setShowReportModal(false);
        setReportDetails("");
      } else {
        showToast(data.error || "Failed to submit report", "error");
      }
    } catch {
      showToast("Network error submitting report", "error");
    } finally {
      setSubmittingReport(false);
    }
  };

  // Dynamic Real Estate Listing JSON-LD Schema for Google Rich Snippets
  const listingJsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: property.title,
    description: property.description || `${property.bhkLabel || `${property.bhk} BHK`} ${property.propertyType} for rent in ${property.locality}, Nagpur with 0% brokerage.`,
    url: absoluteUrl(`/property/${property.id}`),
    image: property.images || [],
    offers: {
      "@type": "Offer",
      price: property.rent,
      priceCurrency: "INR",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: property.rent,
        priceCurrency: "INR",
        unitText: "MONTH",
      },
      availability: property.status === "approved" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      validFrom: property.createdAt || new Date().toISOString(),
    },
    address: {
      "@type": "PostalAddress",
      streetAddress: property.address,
      addressLocality: property.locality,
      addressRegion: "Rajasthan",
      // Only publish a real saved PIN. A placeholder here would be false
      // structured data about where the property actually is.
      ...(property.pincode ? { postalCode: property.pincode } : {}),
      addressCountry: "IN",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: property.lat || 26.9124,
      longitude: property.lng || 75.7873,
    },
    numberOfRooms: property.bhk,
    numberOfBedrooms: property.bhk,
    numberOfBathroomsTotal: property.bathrooms,
    floorSize: {
      "@type": "QuantitativeValue",
      value: property.carpetArea,
      unitCode: "FTK",
    },
  };

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Dynamic RealEstate JSON-LD Schema for Google Rich Snippets */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(listingJsonLd) }}
      />

      {/* ── BREADCRUMBS & TOP ACTIONS ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-[#616D6E]">
        <nav className="flex items-center gap-1.5 flex-wrap">
          <Link href="/" className="hover:text-[#51A7B0] transition">Home</Link>
          <span>/</span>
          <Link href="/search" className="hover:text-[#51A7B0] transition">Nagpur</Link>
          <span>/</span>
          <Link href={`/search?locality=${encodeURIComponent(property.locality)}`} className="hover:text-[#51A7B0] transition">
            {property.locality}
          </Link>
          <span>/</span>
          <span className="text-[#262A2B] font-bold truncate max-w-[200px]">{property.title}</span>
        </nav>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CCE2E5] bg-white hover:bg-[#EFF7F8] text-[#343434] transition font-bold shadow-xs"
          >
            <Share2 size={14} /> Share
          </button>
          {isOwner ? (
            <Link
              href="/app/landlord/listings"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#51A7B0] text-white hover:bg-[#A03D20] transition font-bold text-xs shadow-xs"
            >
              <Sliders size={14} /> Manage in Dashboard
            </Link>
          ) : (
            <button
              onClick={() => toggleFavorite(property.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition font-bold shadow-xs ${
                saved
                  ? "bg-[#EAF6F7] border-[#B8DCE0] text-[#51A7B0]"
                  : "bg-white border-[#CCE2E5] hover:bg-[#EFF7F8] text-[#343434]"
              }`}
            >
              <Heart size={14} fill={saved ? "currentColor" : "none"} />
              {saved ? "Saved" : "Save"}
            </button>
          )}
        </div>
      </div>

      {/* ── PHOTO GALLERY (Dynamic Grid based on EXACT uploaded images count) ── */}
      <section className="relative rounded-3xl overflow-hidden shadow-lg border-2 border-[#CCE2E5] bg-slate-900">
        {/* MOBILE VIEW (< md): Touch Swipeable Image Slider with Dot Indicators */}
        <div
          className="relative md:hidden h-[340px] sm:h-[420px] w-full overflow-hidden bg-slate-800 touch-pan-y select-none"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={() => setLightboxOpen(true)}
        >
          <Image
            src={images[imgIdx]}
            alt={`${property.title} photo ${imgIdx + 1}`}
            fill
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30 pointer-events-none" />

          {/* Badges Top-Left */}
          <div className="absolute top-4 left-4 flex flex-col gap-2 items-start z-10 pointer-events-none">
            {property.featured && (
              <span className="badge-gold text-xs py-1 px-3">
                <Sparkles size={13} /> Featured Nagpur Property
              </span>
            )}
            <VerificationBadges
              phoneVerified={property.phoneVerified ?? true}
              identityVerified={property.identityVerified ?? property.landlordVerified}
              propertyVerified={property.propertyVerified ?? property.verifiedProperty}
              pcVerified={property.pcVerified ?? false}
              size="md"
            />
          </div>

          {/* Mobile Swipe Hint & Count Badge */}
          <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1 rounded-full border border-white/20 flex items-center gap-1.5 pointer-events-none">
            <span>📷 {imgIdx + 1} / {images.length}</span>
            {images.length > 1 && <span className="text-[10px] text-[#B8DCE0] font-normal">· Swipe ↔</span>}
          </div>

          {/* Mobile Dot Indicators */}
          {images.length > 1 && (
            <div className="absolute bottom-4 right-4 flex items-center gap-1 bg-black/50 px-2 py-1 rounded-full backdrop-blur-xs pointer-events-none">
              {images.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i === imgIdx ? "bg-white w-3.5" : "bg-white/50 w-1.5"
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* DESKTOP VIEW (>= md): Dynamic Grid showing EXACT count of uploaded images */}
        <div className="hidden md:block w-full h-[440px] lg:h-[480px]">
          {/* CASE 1: Exactly 1 Image -> Single Majestic Full-Width Banner */}
          {images.length === 1 && (
            <div
              onClick={() => {
                setImgIdx(0);
                setLightboxOpen(true);
              }}
              className="relative w-full h-full cursor-pointer group overflow-hidden bg-slate-800"
            >
              <Image
                src={images[0]}
                alt={property.title}
                fill
                className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                priority
              />
              <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
              <div className="absolute top-4 left-4 flex flex-col gap-2 items-start z-10">
                {property.featured && (
                  <span className="badge-gold text-xs py-1 px-3">
                    <Sparkles size={13} /> Featured Nagpur Property
                  </span>
                )}
                <VerificationBadges
                  phoneVerified={property.phoneVerified ?? true}
                  identityVerified={property.identityVerified ?? property.landlordVerified}
                  propertyVerified={property.propertyVerified ?? property.verifiedProperty}
                  pcVerified={property.pcVerified ?? false}
                  size="md"
                />
              </div>
            </div>
          )}

          {/* CASE 2: Exactly 2 Images -> 2 Equal Columns Side-by-Side */}
          {images.length === 2 && (
            <div className="grid grid-cols-2 gap-2 h-full">
              {images.map((img, i) => (
                <div
                  key={i}
                  onClick={() => {
                    setImgIdx(i);
                    setLightboxOpen(true);
                  }}
                  className="relative h-full cursor-pointer group overflow-hidden bg-slate-800"
                >
                  <Image
                    src={img}
                    alt={`${property.title} photo ${i + 1}`}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                    priority={i === 0}
                  />
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                  {i === 0 && (
                    <div className="absolute top-4 left-4 flex flex-col gap-2 items-start z-10">
                      {property.featured && (
                        <span className="badge-gold text-xs py-1 px-3">
                          <Sparkles size={13} /> Featured Nagpur Property
                        </span>
                      )}
                      <VerificationBadges
                        phoneVerified={property.phoneVerified ?? true}
                        identityVerified={property.identityVerified ?? property.landlordVerified}
                        propertyVerified={property.propertyVerified ?? property.verifiedProperty}
                        pcVerified={property.pcVerified ?? false}
                        size="md"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* CASE 3: Exactly 3 Images -> Main Left (2 cols) + 2 Stacked Right (1 col each) */}
          {images.length === 3 && (
            <div className="grid grid-cols-3 gap-2 h-full">
              <div
                onClick={() => {
                  setImgIdx(0);
                  setLightboxOpen(true);
                }}
                className="relative col-span-2 h-full cursor-pointer group overflow-hidden bg-slate-800"
              >
                <Image
                  src={images[0]}
                  alt={property.title}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                  priority
                />
                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                <div className="absolute top-4 left-4 flex flex-col gap-2 items-start z-10">
                  {property.featured && (
                    <span className="badge-gold text-xs py-1 px-3">
                      <Sparkles size={13} /> Featured Nagpur Property
                    </span>
                  )}
                  <VerificationBadges
                    phoneVerified={property.phoneVerified ?? true}
                    identityVerified={property.identityVerified ?? property.landlordVerified}
                    propertyVerified={property.propertyVerified ?? property.verifiedProperty}
                    pcVerified={property.pcVerified ?? false}
                    size="md"
                  />
                </div>
              </div>
              <div className="grid grid-rows-2 gap-2 h-full">
                {[1, 2].map((idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setImgIdx(idx);
                      setLightboxOpen(true);
                    }}
                    className="relative h-full cursor-pointer group overflow-hidden bg-slate-800"
                  >
                    <Image
                      src={images[idx]}
                      alt={`${property.title} photo ${idx + 1}`}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                    />
                    <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CASE 4: Exactly 4 Images -> Main Left (2 cols) + 3 Right Grid */}
          {images.length === 4 && (
            <div className="grid grid-cols-4 gap-2 h-full">
              <div
                onClick={() => {
                  setImgIdx(0);
                  setLightboxOpen(true);
                }}
                className="relative col-span-2 h-full cursor-pointer group overflow-hidden bg-slate-800"
              >
                <Image
                  src={images[0]}
                  alt={property.title}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                  priority
                />
                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                <div className="absolute top-4 left-4 flex flex-col gap-2 items-start z-10">
                  {property.featured && (
                    <span className="badge-gold text-xs py-1 px-3">
                      <Sparkles size={13} /> Featured Nagpur Property
                    </span>
                  )}
                  <VerificationBadges
                    phoneVerified={property.phoneVerified ?? true}
                    identityVerified={property.identityVerified ?? property.landlordVerified}
                    propertyVerified={property.propertyVerified ?? property.verifiedProperty}
                    pcVerified={property.pcVerified ?? false}
                    size="md"
                  />
                </div>
              </div>
              <div className="col-span-2 grid grid-cols-2 grid-rows-2 gap-2 h-full">
                <div
                  onClick={() => {
                    setImgIdx(1);
                    setLightboxOpen(true);
                  }}
                  className="col-span-2 relative h-full cursor-pointer group overflow-hidden bg-slate-800"
                >
                  <Image
                    src={images[1]}
                    alt={`${property.title} photo 2`}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                  />
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                </div>
                {[2, 3].map((idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setImgIdx(idx);
                      setLightboxOpen(true);
                    }}
                    className="relative h-full cursor-pointer group overflow-hidden bg-slate-800"
                  >
                    <Image
                      src={images[idx]}
                      alt={`${property.title} photo ${idx + 1}`}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                    />
                    <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CASE 5: 5 or More Images -> Classic 1 Hero (2 cols) + 4 Thumbnails (2x2 grid) */}
          {images.length >= 5 && (
            <div className="grid grid-cols-4 gap-2 h-full">
              <div
                onClick={() => {
                  setImgIdx(0);
                  setLightboxOpen(true);
                }}
                className="relative col-span-2 h-full cursor-pointer group overflow-hidden bg-slate-800"
              >
                <Image
                  src={images[0]}
                  alt={property.title}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                  priority
                />
                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                <div className="absolute top-4 left-4 flex flex-col gap-2 items-start z-10">
                  {property.featured && (
                    <span className="badge-gold text-xs py-1 px-3">
                      <Sparkles size={13} /> Featured Nagpur Property
                    </span>
                  )}
                  <VerificationBadges
                    phoneVerified={property.phoneVerified ?? true}
                    identityVerified={property.identityVerified ?? property.landlordVerified}
                    propertyVerified={property.propertyVerified ?? property.verifiedProperty}
                    pcVerified={property.pcVerified ?? false}
                    size="md"
                  />
                </div>
              </div>
              <div className="col-span-2 grid grid-cols-2 grid-rows-2 gap-2 h-full">
                {[1, 2, 3, 4].map((idx) => {
                  const isLast = idx === 4;
                  return (
                    <div
                      key={idx}
                      onClick={() => {
                        setImgIdx(idx);
                        setLightboxOpen(true);
                      }}
                      className="relative h-full cursor-pointer group overflow-hidden bg-slate-800"
                    >
                      <Image
                        src={images[idx]}
                        alt={`${property.title} photo ${idx + 1}`}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                      />
                      <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                      {isLast && images.length > 5 && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white font-extrabold text-sm gap-1.5 backdrop-blur-xs">
                          <Maximize2 size={16} />
                          <span>+{images.length - 5} More Photos</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Floating View All Photos Button */}
        <button
          onClick={() => setLightboxOpen(true)}
          className="absolute bottom-4 right-4 bg-white/95 hover:bg-white text-[#262A2B] font-extrabold text-xs py-2 px-3.5 rounded-xl shadow-xl backdrop-blur-md flex items-center gap-1.5 transition border border-[#CCE2E5] cursor-pointer"
        >
          <Maximize2 size={14} />
          <span>View All {images.length} Photos</span>
        </button>
      </section>

      {/* ── MAIN CONTENT: LEFT DETAILS + RIGHT CONTACT SIDEBAR ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* ── LEFT COLUMN (2 Cols) ── */}
        <div className="lg:col-span-2 space-y-8">
          {/* Title, Locality & Pricing Header */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="badge-heritage">
                {property.propertyType}
              </span>
              <span className="bg-[#EFF7F8] text-[#343434] font-bold text-xs px-2.5 py-1 rounded-lg border border-[#CCE2E5]">
                {property.furnishing}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-[#262A2B] tracking-tight leading-tight">
              {property.title}
            </h1>

            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#616D6E]">
              <MapPin size={16} className="text-[#51A7B0] flex-shrink-0" />
              <span>
                {property.landmark ? `${property.landmark}, ` : ""}
                {property.locality}, {property.city}, {property.state}
                {property.pincode ? ` - ${property.pincode}` : " - PIN not provided"}
              </span>
            </div>
          </div>

          {/* Key Specifications Grid Box */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 sm:p-5 bg-white rounded-3xl border-2 border-[#CCE2E5] shadow-sm text-center">
            <div className="p-3 bg-[#EFF7F8]/70 rounded-2xl border border-[#CCE2E5]">
              <span className="block text-[11px] font-bold text-[#616D6E] uppercase tracking-wider mb-0.5">Layout</span>
              <p className="text-sm font-black text-[#262A2B]">
                {property.propertyType === "Single Room"
                  ? "Single Room"
                  : property.bhkLabel || `${property.bhk} BHK`}
              </p>
            </div>
            <div className="p-3 bg-[#EFF7F8]/70 rounded-2xl border border-[#CCE2E5]">
              <span className="block text-[11px] font-bold text-[#616D6E] uppercase tracking-wider mb-0.5">
                {property.propertyType === "Single Room" ? "Room Area" : "Carpet Area"}
              </span>
              <p className="text-sm font-black text-[#262A2B]">{property.carpetArea} sq.ft</p>
            </div>
            <div className="p-3 bg-[#EFF7F8]/70 rounded-2xl border border-[#CCE2E5]">
              <span className="block text-[11px] font-bold text-[#616D6E] uppercase tracking-wider mb-0.5">
                {property.propertyType === "Single Room" ? "Furnishing" : "Bathrooms"}
              </span>
              <p className="text-sm font-black text-[#262A2B]">
                {property.propertyType === "Single Room"
                  ? property.furnishing
                  : `${property.bathrooms || 1} Bath`}
              </p>
            </div>
            <div className="p-3 bg-[#EFF7F8]/70 rounded-2xl border border-[#CCE2E5]">
              <span className="block text-[11px] font-bold text-[#616D6E] uppercase tracking-wider mb-0.5">Available From</span>
              <p className="text-sm font-black text-[#262A2B] truncate">
                {property.availableFrom ? formatDate(property.availableFrom) : "Immediate"}
              </p>
            </div>
          </div>

          {/* 4-Tier Nagpur Verified Clearance Box */}
          <div className="p-5 bg-gradient-to-r from-[#EAF6F7] via-[#EFF7F8] to-[#EFF7F8] border-2 border-[#A8D6DB] rounded-3xl space-y-3">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white border-2 border-[#A8D6DB] flex items-center justify-center flex-shrink-0 shadow-md shadow-[#343434]/10 p-1.5">
                <VassgoVerifiedBadge size={30} />
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-black text-sm text-[#222626] flex items-center gap-1.5">
                    <span>Property Clinic Nagpur 4-Tier Verification Clearance</span>
                  </h2>
                  <span className="bg-[#222626] text-white text-[10px] font-extrabold px-2.5 py-0.5 rounded-full shadow-xs flex items-center gap-1.5">
                    <VassgoVerifiedBadge size={11} />
                    {property.verifiedAt || property.moderatedAt
                      ? formatVerifiedDate(property.verifiedAt || property.moderatedAt)
                      : "Verification Active"}
                  </span>
                </div>
                <p className="text-xs text-[#262A2B]/80 leading-relaxed mt-1 font-medium">
                  {property.propertyVerified || property.verifiedProperty
                    ? "Audited by our Nagpur moderation desk. Ownership proof (JVVNL electricity bill, JDA tax receipt or deed) has been vetted."
                    : property.identityVerified || property.landlordVerified
                    ? "Audited by our Nagpur moderation desk. Landlord government ID verified; ownership documents under review."
                    : "Listing active on Property Clinic. Landlord phone verified; document audit in progress by our Nagpur desk."}
                </p>
                <div className="mt-2.5">
                  <VerificationBadges
                    phoneVerified={property.phoneVerified ?? true}
                    identityVerified={property.identityVerified ?? property.landlordVerified}
                    propertyVerified={property.propertyVerified ?? property.verifiedProperty}
                    pcVerified={property.pcVerified ?? false}
                    showAll={true}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Property Description */}
          <div className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-3">
            <h2 className="font-black text-base text-[#262A2B]">
              About This {property.propertyType === "Single Room" ? "Room" : "Home"} in Nagpur
            </h2>
            <p className="text-xs sm:text-sm text-[#485051] leading-relaxed whitespace-pre-line font-medium">
              {property.description}
            </p>
          </div>

          {/* Verified Amenities */}
          <div className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-4">
            <h2 className="font-black text-base text-[#262A2B]">Verified Amenities & Facilities</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {property.amenities.map((amenity) => {
                const IconComponent = AMENITY_ICONS[amenity] || Check;
                return (
                  <div
                    key={amenity}
                    className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#EFF7F8]/70 border border-[#CCE2E5] text-xs font-bold text-[#262A2B]"
                  >
                    <div className="w-7 h-7 rounded-xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center flex-shrink-0">
                      <IconComponent size={14} />
                    </div>
                    <span className="truncate">{amenity}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Property Terms, Maintenance & Utility Bills Breakdown */}
          <div className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-4">
            <h2 className="font-black text-base text-[#262A2B]">Monthly Charges & Rental Terms</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="flex justify-between py-2 border-b border-[#D5E7E9]">
                <span className="text-[#616D6E] font-medium flex items-center gap-1">
                  <span>🛠️ Maintenance Charges</span>
                </span>
                <span className="font-bold text-[#262A2B]">
                  {property.maintenanceCharges ? `${formatPrice(property.maintenanceCharges)}/mo` : "Included in Rent (₹0)"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#D5E7E9]">
                <span className="text-[#616D6E] font-medium flex items-center gap-1">
                  <span className="text-[#343434]">💧 Water Bill / Supply</span>
                </span>
                <span className="font-bold text-[#343434]">
                  {property.waterCharges || "Included in Rent (Free)"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#D5E7E9]">
                <span className="text-[#616D6E] font-medium flex items-center gap-1">
                  <span className="text-[#51A7B0]">⚡ Electricity Bill</span>
                </span>
                <span className="font-bold text-[#51A7B0]">
                  {property.electricityCharges || "As per Sub-Meter (e.g. ₹8 - ₹10/unit)"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#D5E7E9]">
                <span className="text-[#616D6E] font-medium">Preferred Tenants</span>
                <span className="font-bold text-[#262A2B]">{property.preferredTenants || "Anyone (Family / Working Professionals)"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#D5E7E9]">
                <span className="text-[#616D6E] font-medium">Floor Level</span>
                <span className="font-bold text-[#262A2B]">
                  {property.floorLabel
                    ? property.floorLabel
                    : property.floor === -1
                    ? "Basement"
                    : property.floor > 0
                    ? `${property.floor} Floor (of ${property.totalFloors || 5})`
                    : "Ground Floor"}
                </span>
              </div>
              {property.facing && property.facing !== "Don't know" && (
                <div className="flex justify-between py-2 border-b border-[#D5E7E9]">
                  <span className="text-[#616D6E] font-medium">Facing Direction</span>
                  <span className="font-bold text-[#262A2B]">{property.facing}</span>
                </div>
              )}
              <div className="flex justify-between py-2 border-b border-[#D5E7E9]">
                <span className="text-[#616D6E] font-medium">Brokerage</span>
                <span className="font-bold text-[#343434]">0% (Zero Brokerage Direct Owner)</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#D5E7E9]">
                <span className="text-[#616D6E] font-medium">Security Deposit</span>
                <span className="font-bold text-[#262A2B]">{formatPrice(property.deposit)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── RIGHT COLUMN: STICKY CONTACT & VIEWING CARD ── */}
        <div className="lg:col-span-1 space-y-4 sticky top-24">
          <div className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-lg space-y-5">
            {/* Rent & Deposit Preview */}
            <div className="border-b border-[#D5E7E9] pb-4">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-3xl font-black text-[#262A2B] tracking-tight">
                    {formatPrice(property.rent)}
                  </span>
                  <span className="text-xs text-[#616D6E] font-bold ml-1">/ month</span>
                </div>
                <span className="text-[11px] font-black bg-[#EAF6F7] text-[#222626] px-2 py-0.5 rounded-md border border-[#A8D6DB]">
                  0% Brokerage
                </span>
              </div>
              {property.maintenanceCharges && Number(property.maintenanceCharges) > 0 ? (
                <p className="text-[11px] text-[#616D6E] font-medium mt-1">
                  + {formatPrice(property.maintenanceCharges)} maintenance ={" "}
                  <strong className="text-[#262A2B]">
                    {formatPrice(Number(property.rent) + Number(property.maintenanceCharges))}/mo
                  </strong>{" "}
                  recurring total
                </p>
              ) : null}

              <div className="flex items-center justify-between text-xs text-[#616D6E] mt-2 font-medium">
                <span>Security Deposit:</span>
                <span className="font-bold text-[#262A2B]">{formatPrice(property.deposit)}</span>
              </div>

              {/* Quick Utility Highlights */}
              <div className="mt-2.5 pt-2 border-t border-[#D5E7E9] grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-1.5 bg-[#EFF7F8]/60 rounded-lg border border-[#CCE2E5] truncate">
                  <span className="text-[#616D6E] block text-[9px] uppercase font-black">💧 Water</span>
                  <span className="font-bold text-[#343434] truncate block">{property.waterCharges || "Included"}</span>
                </div>
                <div className="p-1.5 bg-[#EFF7F8]/60 rounded-lg border border-[#CCE2E5] truncate">
                  <span className="text-[#616D6E] block text-[9px] uppercase font-black">⚡ Electricity</span>
                  <span className="font-bold text-[#51A7B0] truncate block">{property.electricityCharges || "Metered"}</span>
                </div>
              </div>
            </div>

            {/* ── CONDITIONAL: OWNER MANAGEMENT CONSOLE vs TENANT ACTIONS ── */}
            {isOwner ? (
              <div className="space-y-4">
                <div className="p-4 bg-gradient-to-r from-[#EFF7F8] to-[#EAF6F7] rounded-2xl border-2 border-[#51A7B0]/20 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="badge-heritage font-extrabold text-[10px] flex items-center gap-1">
                      👑 Your Property Listing
                    </span>
                    {property.status === "approved" ? (
                      <span className="badge-jaipur-verified text-[10px]">✓ Live & Active</span>
                    ) : property.status === "pending" ? (
                      <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        ⏳ In Review
                      </span>
                    ) : property.status === "rented" ? (
                      <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        🔒 Rented Out
                      </span>
                    ) : (
                      <span className="badge-destructive text-[10px]">Action Required</span>
                    )}
                  </div>
                  <p className="text-xs text-[#485051] font-medium leading-relaxed">
                    You are viewing this property as the registered owner. Tenant contact and viewing tools are disabled for you.
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#D5E7E9] text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-[#262A2B]">
                      <Eye size={14} className="text-[#51A7B0]" />
                      <span>{property.views || 0} Views</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-bold text-[#262A2B]">
                      <Inbox size={14} className="text-[#51A7B0]" />
                      <span>{property.enquiriesCount || 0} Inquiries</span>
                    </div>
                  </div>
                </div>

                {/* Owner Actions */}
                <div className="space-y-2.5">
                  <Link
                    href="/app/landlord/listings"
                    className="btn-terracotta w-full justify-center py-3.5 text-sm font-black rounded-2xl shadow flex items-center gap-2"
                  >
                    <Sliders size={16} />
                    <span>Manage Listing & Rent</span>
                  </Link>

                  <Link
                    href="/app/landlord/enquiries"
                    className="btn-sandstone w-full justify-center py-3 text-xs font-bold rounded-2xl shadow flex items-center gap-2"
                  >
                    <Inbox size={15} className="text-[#51A7B0]" />
                    <span>Tenant Visits & Inquiries ({property.enquiriesCount || 0})</span>
                  </Link>
                </div>
              </div>
            ) : (
              /* ── TENANT VIEW: Landlord Profile & Inquiry CTAs ── */
              <>
                {/* Landlord Profile Box with Privacy Shield & Trust Metrics */}
                {(() => {
                  const { isWithin: isWithinHours, startFormatted, endFormatted } = isWithinContactHours(
                    property.contactHoursStart,
                    property.contactHoursEnd
                  );
                  const isInquiriesPaused = Boolean(property.inquiriesPaused);

                  return (
                    <>
                      <div className="p-4 bg-[#EFF7F8]/80 rounded-2xl border border-[#CCE2E5] space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#51A7B0] to-[#3F9099] text-white font-black text-base flex items-center justify-center shadow-xs flex-shrink-0">
                            {property.landlordName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-black text-sm text-[#262A2B] truncate leading-tight">
                              {property.landlordName}
                            </h3>
                            <p className="text-[11px] text-[#616D6E] font-medium mt-0.5 flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 text-[#10B981] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] inline-block animate-pulse" /> Verified Property Owner
                              </span>
                            </p>
                            <div className="mt-1">
                              <VerificationBadges
                                phoneVerified={property.phoneVerified ?? true}
                                identityVerified={property.identityVerified ?? property.landlordVerified}
                                propertyVerified={property.propertyVerified ?? property.verifiedProperty}
                                size="sm"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Calling Hours & Privacy Notice */}
                        {isInquiriesPaused ? (
                          <div className="p-3 bg-amber-100/70 rounded-xl border border-amber-300 text-xs text-amber-900 space-y-1">
                            <div className="flex items-center justify-between font-black">
                              <span className="flex items-center gap-1">
                                ⏸️ Inquiries Paused by Owner
                              </span>
                            </div>
                            <p className="text-[11px] text-amber-800 font-medium leading-relaxed">
                              {property.inquiriesPausedReason || "The owner is currently not accepting new tenant inquiries."}
                            </p>
                          </div>
                        ) : !isWithinHours ? (
                          <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 text-xs text-[#485051] space-y-1">
                            <div className="flex items-center justify-between font-black text-[#262A2B]">
                              <span className="flex items-center gap-1 text-[#51A7B0]">
                                🌙 Landlord Offline:
                              </span>
                              <span className="text-[#51A7B0] font-black">{startFormatted} – {endFormatted}</span>
                            </div>
                            <p className="text-[10px] text-[#616D6E]">
                              Direct contact is active strictly during owner contact hours to ensure privacy.
                            </p>
                          </div>
                        ) : (
                          <div className="p-2.5 bg-white rounded-xl border border-[#D5E7E9] text-[10px] text-[#616D6E] space-y-1">
                            <div className="flex items-center justify-between font-bold text-[#262A2B]">
                              <span className="flex items-center gap-1">
                                <Clock size={11} className="text-[#343434]" /> Contact Hours:
                              </span>
                              <span className="text-[#343434] font-black">{startFormatted} – {endFormatted}</span>
                            </div>
                            <p className="text-[10px] text-[#616D6E]">
                              {user ? "✓ Direct owner contact active now." : "🔒 Verified tenant handshake required to connect."}
                            </p>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#D5E7E9] text-[11px] text-[#485051]">
                          <div className="flex items-center gap-1">
                            <Clock size={12} className="text-[#51A7B0]" />
                            <span>Direct Owner Contact</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Calendar size={12} className="text-[#51A7B0]" />
                            <span>Member since 2026</span>
                          </div>
                        </div>
                      </div>

                      {/* Action CTAs: Direct WhatsApp, Request Viewing & Platform Inquiry */}
                      <div className="space-y-2.5">
                        {isInquiriesPaused ? (
                          <button
                            type="button"
                            disabled
                            className="w-full justify-center py-3.5 text-xs font-bold rounded-2xl bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed flex items-center gap-2"
                          >
                            <span>⏸️ Inquiries Paused by Landlord</span>
                          </button>
                        ) : !isWithinHours ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleTriggerAction("whatsapp")}
                              className="w-full justify-center py-3.5 text-xs font-bold rounded-2xl bg-amber-50 text-amber-900 border border-amber-300 flex items-center gap-2 cursor-pointer hover:bg-amber-100 transition"
                            >
                              <span>🌙 Offline (Available {startFormatted} - {endFormatted})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEnqMessage(
                                  `Hello! I am interested in this verified Nagpur property on Property Clinic. Please contact me tomorrow morning during your active hours (${startFormatted} - ${endFormatted}).`
                                );
                                handleTriggerAction("enquiry");
                              }}
                              className="btn-sandstone w-full justify-center py-3.5 text-xs font-bold rounded-2xl shadow flex items-center gap-2 cursor-pointer"
                            >
                              <Send size={15} className="text-[#51A7B0]" />
                              <span>Leave Callback Request for Tomorrow</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTriggerAction("viewing")}
                              className="btn-terracotta w-full justify-center py-3.5 text-sm font-black rounded-2xl shadow flex items-center gap-2 cursor-pointer"
                            >
                              <CalendarCheck size={17} />
                              <span>Request a Physical Viewing</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleTriggerAction("whatsapp")}
                              className="btn-whatsapp w-full justify-center py-3.5 text-sm font-black rounded-2xl shadow-lg flex items-center gap-2 cursor-pointer"
                            >
                              <MessageCircle size={18} />
                              <span>Chat on WhatsApp Directly</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleTriggerAction("viewing")}
                              className="btn-terracotta w-full justify-center py-3.5 text-sm font-black rounded-2xl shadow flex items-center gap-2 cursor-pointer"
                            >
                              <CalendarCheck size={17} />
                              <span>Request a Physical Viewing</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleTriggerAction("enquiry")}
                              className="btn-royal-green w-full justify-center py-3 text-xs font-bold rounded-2xl shadow flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send size={15} />
                              <span>Send Platform Message</span>
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  );
                })()}

                {/* Safety Notice */}
                <div className="p-3 bg-[#EFF7F8] rounded-xl border border-[#B8DCE0] text-[11px] text-[#925408] space-y-1 font-medium">
                  <p className="font-bold flex items-center gap-1">
                    <ShieldCheck size={13} className="text-[#51A7B0]" /> Property Clinic Nagpur Safety Tip:
                  </p>
                  <p className="text-[#784607] leading-relaxed">
                    Always visit the property in person in Nagpur before transferring any security deposit or token money.
                  </p>
                </div>

                {/* Report Listing Trigger */}
                <div className="text-center pt-1 border-t border-[#D5E7E9]">
                  <button
                    type="button"
                    onClick={() => setShowReportModal(true)}
                    className="text-[11px] font-bold text-[#51A7B0] hover:underline inline-flex items-center gap-1"
                  >
                    <Flag size={12} /> Report inaccurate listing or false pricing
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── STICKY MOBILE ACTION DOCK (Visible only on mobile/tablet) ── */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#F5FAFB]/95 backdrop-blur-xl border-t-2 border-[#CCE2E5] px-4 py-2.5 shadow-2xl flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-black text-[#262A2B]">{formatPrice(property.rent)}</span>
            <span className="text-[10px] text-[#616D6E] font-bold">/mo</span>
          </div>
          <span className="text-[10px] text-[#2B6E76] font-bold block truncate">
            {isOwner ? "👑 Your Property" : `Dep: ${formatPrice(property.deposit)} · 0% Brok.`}
          </span>
        </div>

        {isOwner ? (
          <div className="flex items-center gap-2">
            <Link
              href="/app/landlord/listings"
              className="btn-terracotta text-xs py-2 px-3.5 rounded-xl font-bold flex items-center gap-1 shadow-sm"
            >
              <Sliders size={14} />
              <span>Manage</span>
            </Link>
            <Link
              href="/app/landlord/enquiries"
              className="btn-sandstone text-xs py-2 px-3 rounded-xl font-bold flex items-center gap-1 shadow-sm"
            >
              <Inbox size={14} className="text-[#51A7B0]" />
              <span>Visits ({property.enquiriesCount || 0})</span>
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleTriggerAction("viewing")}
              className="btn-sandstone text-xs py-2 px-3 rounded-xl font-bold flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <CalendarCheck size={14} className="text-[#51A7B0]" />
              <span>Visit</span>
            </button>
            <button
              onClick={() => handleTriggerAction("whatsapp")}
              className="btn-whatsapp text-xs py-2 px-3.5 rounded-xl font-black shadow-md flex items-center gap-1.5 cursor-pointer"
            >
              <MessageCircle size={15} />
              <span>WhatsApp</span>
            </button>
          </div>
        )}
      </div>

      {relatedVideos}

      {/* ── SIMILAR JAIPUR PROPERTIES SECTION ── */}
      {similarProperties.length > 0 && (
        <section className="pt-8 border-t border-[#D5E7E9] space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-[#262A2B]">
                Similar Verified Homes in {property.city}
              </h2>
              <p className="text-xs text-[#616D6E] mt-0.5">Explore more hand-checked options in {property.city}</p>
            </div>
            <Link
              href="/search"
              className="text-xs font-bold text-[#51A7B0] hover:underline flex items-center gap-1"
            >
              <span>View All {property.city} Listings</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {similarProperties.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        </section>
      )}

      {/* ── FULLSCREEN IMAGE LIGHTBOX MODAL (Touch Swipe Enabled on Phone) ── */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col justify-between p-4 sm:p-6 animate-in fade-in touch-pan-y select-none"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="flex items-center justify-between text-white z-10">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <span>📷 Photo {imgIdx + 1} of {images.length}</span>
              {images.length > 1 && <span className="text-[10px] text-[#B8DCE0] opacity-80 sm:hidden">· Swipe ↔</span>}
            </span>
            <button
              onClick={() => setLightboxOpen(false)}
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          <div className="relative flex-1 flex items-center justify-center my-4 overflow-hidden">
            <Image
              src={images[imgIdx]}
              alt={`Photo ${imgIdx + 1}`}
              fill
              className="object-contain"
              sizes="100vw"
              priority
            />

            {images.length > 1 && (
              <>
                <button
                  onClick={prevImg}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/50 hover:bg-black/80 text-white hidden sm:flex items-center justify-center transition"
                  aria-label="Previous image"
                >
                  <ChevronLeft size={24} />
                </button>
                <button
                  onClick={nextImg}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/50 hover:bg-black/80 text-white hidden sm:flex items-center justify-center transition"
                  aria-label="Next image"
                >
                  <ChevronRight size={24} />
                </button>
              </>
            )}
          </div>

          <div className="flex items-center justify-center gap-2 overflow-x-auto py-2">
            {images.map((img, i) => (
              <button
                key={i}
                onClick={() => setImgIdx(i)}
                className={`relative w-16 h-12 rounded-xl overflow-hidden flex-shrink-0 transition border-2 cursor-pointer ${
                  imgIdx === i ? "border-[#51A7B0] scale-105" : "border-transparent opacity-60 hover:opacity-100"
                }`}
              >
                <Image src={img} alt={`Thumb ${i + 1}`} fill className="object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── REQUEST A VIEWING MODAL (Physical Visit Scheduler) ── */}
      {showViewingModal && (
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="card-heritage w-full max-w-lg p-6 bg-white shadow-2xl space-y-4 rounded-3xl border-2 border-[#CCE2E5]">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <div>
                <h3 className="font-black text-base text-[#262A2B]">Schedule Physical Viewing Visit</h3>
                <p className="text-xs text-[#616D6E]">Choose your preferred visit date & time slot in Nagpur</p>
              </div>
              <button
                onClick={() => setShowViewingModal(false)}
                className="w-7 h-7 rounded-full bg-[#EFF7F8] text-[#616D6E] flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRequestViewing} className="space-y-3.5">
              {/* Preferred Date with Quick Selectors */}
              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1.5">Preferred Visit Date *</label>
                <input
                  type="date"
                  required
                  min={new Date().toISOString().split("T")[0]}
                  value={viewDate}
                  onChange={(e) => setViewDate(e.target.value)}
                  className="input-heritage text-xs font-bold"
                />
              </div>

              {/* Time Slot Choice */}
              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1.5">Preferred Time Slot *</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setViewTimeSlot("morning")}
                    className={`p-2.5 rounded-xl border text-center transition ${
                      viewTimeSlot === "morning"
                        ? "bg-[#51A7B0] text-white border-[#51A7B0] shadow-xs"
                        : "bg-[#EFF7F8] text-[#343434] border-[#CCE2E5] hover:bg-[#E2F1F3]"
                    }`}
                  >
                    <p className="font-black text-xs">Morning</p>
                    <p className="text-[10px] opacity-80">10am - 1pm</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewTimeSlot("afternoon")}
                    className={`p-2.5 rounded-xl border text-center transition ${
                      viewTimeSlot === "afternoon"
                        ? "bg-[#51A7B0] text-white border-[#51A7B0] shadow-xs"
                        : "bg-[#EFF7F8] text-[#343434] border-[#CCE2E5] hover:bg-[#E2F1F3]"
                    }`}
                  >
                    <p className="font-black text-xs">Afternoon</p>
                    <p className="text-[10px] opacity-80">1pm - 4pm</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewTimeSlot("evening")}
                    className={`p-2.5 rounded-xl border text-center transition ${
                      viewTimeSlot === "evening"
                        ? "bg-[#51A7B0] text-white border-[#51A7B0] shadow-xs"
                        : "bg-[#EFF7F8] text-[#343434] border-[#CCE2E5] hover:bg-[#E2F1F3]"
                    }`}
                  >
                    <p className="font-black text-xs">Evening</p>
                    <p className="text-[10px] opacity-80">4pm - 7pm</p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rajesh Sharma"
                    value={viewName}
                    onChange={(e) => setViewName(e.target.value)}
                    className="input-heritage text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Mobile Phone (India) *</label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    placeholder="9999999999"
                    value={viewPhone}
                    onChange={(e) => setViewPhone(e.target.value.replace(/\D/g, ""))}
                    className="input-heritage text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Note to Owner (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Planning to visit with my family this weekend..."
                  value={viewNote}
                  onChange={(e) => setViewNote(e.target.value)}
                  className="input-heritage text-xs resize-none"
                />
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={submittingViewing || !viewDate || !viewTimeSlot || !viewName || viewPhone.length < 10}
                  className="btn-terracotta w-full justify-center text-xs py-3 font-bold shadow-md disabled:opacity-50"
                >
                  {submittingViewing ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Clock size={14} />
                  )}
                  {submittingViewing ? "Sending Request..." : "Confirm & Send Viewing Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Direct Landlord Enquiry Modal ── */}
      {showEnquiryModal && (
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border-2 border-[#CCE2E5] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <div>
                <h3 className="font-black text-base text-[#262A2B]">Direct Message to Owner</h3>
                <p className="text-xs text-[#616D6E]">Connect with {property.landlordName} directly</p>
              </div>
              <button
                type="button"
                onClick={() => setShowEnquiryModal(false)}
                className="p-1.5 rounded-xl hover:bg-[#EFF7F8] text-[#616D6E]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSendEnquiry} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Your Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rajesh Sharma"
                  value={enqName}
                  onChange={(e) => setEnqName(e.target.value)}
                  className="input-heritage text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Mobile Phone (India) *</label>
                  <input
                    type="tel"
                    required
                    placeholder="9999999999"
                    value={enqPhone}
                    onChange={(e) => setEnqPhone(e.target.value)}
                    className="input-heritage text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Email Address (Optional)</label>
                  <input
                    type="email"
                    placeholder="e.g. name@gmail.com"
                    value={enqEmail}
                    onChange={(e) => setEnqEmail(e.target.value)}
                    className="input-heritage text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Message to Landlord</label>
                <textarea
                  rows={3}
                  value={enqMessage}
                  onChange={(e) => setEnqMessage(e.target.value)}
                  className="input-heritage text-xs resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-[#D5E7E9]">
                <button
                  type="button"
                  onClick={() => setShowEnquiryModal(false)}
                  className="btn-sandstone flex-1 text-xs justify-center py-2.5 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingEnquiry}
                  className="btn-terracotta flex-1 text-xs justify-center py-2.5 font-bold shadow-md"
                >
                  {submittingEnquiry ? "Sending..." : "✓ Send Message to Owner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── REPORT LISTING MODAL ── */}
      {showReportModal && (
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="card-heritage w-full max-w-lg p-6 bg-white shadow-2xl space-y-4 rounded-3xl border-2 border-[#CCE2E5]">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <div>
                <h3 className="font-black text-base text-[#51A7B0]">Report False Listing</h3>
                <p className="text-xs text-[#616D6E]">Report wrong pricing, scam, or broker impersonation</p>
              </div>
              <button
                onClick={() => setShowReportModal(false)}
                className="w-7 h-7 rounded-full bg-[#EFF7F8] text-[#616D6E] flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendReport} className="space-y-3.5">
              <div>
                <label htmlFor="report-reason" className="block text-xs font-bold text-[#262A2B] mb-1">Reason for Report</label>
                <select
                  id="report-reason"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as any)}
                  className="input-heritage text-xs font-bold text-[#262A2B]"
                >
                  <option value="incorrect_pricing">Incorrect / Misleading Rent Amount</option>
                  <option value="fraudulent">Fraudulent / Advance Money Demanded</option>
                  <option value="already_rented">Property Already Rented Out</option>
                  <option value="fake_photos">Fake / Stock Photos</option>
                  <option value="duplicate">Duplicate Listing</option>
                  <option value="other">Other Violation</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Details (Optional)</label>
                <textarea
                  rows={3}
                  placeholder="Explain what was inaccurate..."
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  className="input-heritage text-xs resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-[#D5E7E9]">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="btn-sandstone flex-1 text-xs justify-center py-2.5 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="py-2.5 px-4 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white font-bold text-xs flex-1 shadow"
                >
                  {submittingReport ? "Submitting..." : "Submit Report to Moderation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── QUICK 1-CLICK VERIFICATION GATE MODAL ── */}
      <QuickVerifyModal
        isOpen={showQuickVerify}
        onClose={() => {
          setShowQuickVerify(false);
          setPendingAction(null);
        }}
        onSuccess={handleQuickVerifySuccess}
        actionTitle={
          pendingAction === "whatsapp"
            ? "Connect on WhatsApp"
            : pendingAction === "viewing"
            ? "Schedule Physical Viewing"
            : "Send Message to Owner"
        }
        landlordName={property?.landlordName}
        propertyTitle={property?.title}
      />
    </div>
  );
}
