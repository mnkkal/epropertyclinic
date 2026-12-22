"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import {
  MapPin,
  Heart,
  Sparkles,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  Sliders,
} from "lucide-react";
import VassgoVerifiedBadge from "./VassgoVerifiedBadge";
import { Property } from "@/types";
import { formatPrice, createWhatsAppLink, formatVerifiedDate, isWithinContactHours, cdnImage } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import VerificationBadges from "@/components/VerificationBadges";
import dynamic from "next/dynamic";
import { useDemoPropertyPhotos } from "@/lib/useDemoPropertyPhotos";

// The verification gate only ever appears after a tenant taps "Connect on
// WhatsApp", so it (and the OTP flow it pulls in) has no business being in the
// bundle that a listing grid needs to paint.
const QuickVerifyModal = dynamic(() => import("@/components/QuickVerifyModal"), {
  ssr: false,
});

export default function PropertyCard({ property }: { property: Property }) {
  const { isFavorite, toggleFavorite, user, showToast } = useAuth();
  const saved = isFavorite(property.id);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [showQuickVerify, setShowQuickVerify] = useState(false);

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

  // A card is at most ~600 CSS px wide, so 1200 still covers a 2x screen while
  // keeping a full-resolution camera upload from being sent down whole.
  const demoPhotos = useDemoPropertyPhotos(property.propertyType, property.id);
  const images = demoPhotos ?? (
    property.images && property.images.length > 0
      ? property.images.map((src) => cdnImage(src, 1200))
      : ["https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800&q=80"]
  );

  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isOwner) {
      toggleFavorite(property.id);
    }
  };

  const handlePrevImage = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleNextImage = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setActiveImageIndex((prev) => (prev + 1) % images.length);
  };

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

    // Detect horizontal swipe (at least 35px delta and more horizontal than vertical)
    if (images.length > 1 && Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 35) {
      e.preventDefault();
      if (diffX > 0) {
        handleNextImage();
      } else {
        handlePrevImage();
      }
    }
    setTouchStartX(null);
    setTouchStartY(null);
  };

  const whatsappUrl = createWhatsAppLink({
    phone: property.landlordPhone,
    propertyTitle: property.title,
    propertyId: property.id,
    city: property.city,
    renterName: user?.name,
  });

  const { isWithin: isWithinHours, startFormatted, endFormatted } = isWithinContactHours(
    property.contactHoursStart,
    property.contactHoursEnd
  );
  const isInquiriesPaused = Boolean(property.inquiriesPaused);

  const verifiedDateText = formatVerifiedDate(
    property.verifiedAt || property.moderatedAt || property.createdAt
  );

  return (
    <div className="card-heritage-hover overflow-hidden group flex flex-col h-full bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm">
      {/* ── Image & Carousel Header (Touch Swipe Enabled on Phone) ── */}
      <div
        className="relative h-56 sm:h-60 w-full overflow-hidden bg-slate-100 touch-pan-y select-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <Link href={`/property/${property.id}`} className="block w-full h-full">
          <Image
            src={images[activeImageIndex] ?? images[0]}
            alt={property.title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-500"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          />
        </Link>

        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent pointer-events-none" />

        {/* Badges Overlay Top-Left */}
        <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start pointer-events-none">
          {isOwner ? (
            <span className="badge-heritage font-extrabold text-[10px]">
              👑 Your Property
            </span>
          ) : isInquiriesPaused ? (
            <span className="bg-amber-600/95 backdrop-blur-xs text-white text-[9px] font-black px-2 py-0.5 rounded-full border border-amber-300 flex items-center gap-1 shadow-xs">
              ⏸️ Inquiries Paused
            </span>
          ) : property.featured ? (
            <span className="badge-gold text-[10px] shadow-sm">
              <Sparkles size={11} /> Featured
            </span>
          ) : null}

          {/* Verification Date Badge */}
          <span className="bg-[#222626]/90 backdrop-blur-xs text-[#EAF6F7] text-[9px] font-bold px-2 py-0.5 rounded-full border border-[#A8D6DB]/40 flex items-center gap-1 shadow-xs">
            <VassgoVerifiedBadge size={11} />
            {verifiedDateText}
          </span>

          <span className="bg-black/60 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-full border border-white/20">
            {property.propertyType}
          </span>
        </div>

        {/* Favorite Heart Button (Hidden for owner) */}
        {!isOwner && (
          <button
            onClick={handleFavoriteClick}
            className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition-all duration-200 shadow-md ${
              saved
                ? "bg-[#EAF6F7] text-[#51A7B0] scale-110 border border-[#B8DCE0]"
                : "bg-black/40 text-white hover:bg-black/60 border border-white/20"
            }`}
            title={saved ? "Saved to Nagpur shortlist" : "Save property"}
            aria-label="Save Property"
          >
            <Heart size={16} fill={saved ? "currentColor" : "none"} />
          </button>
        )}

        {/* Carousel Prev/Next Arrows */}
        {images.length > 1 && (
          <>
            <button
              onClick={handlePrevImage}
              className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/40 text-white hover:bg-black/70 backdrop-blur-xs sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
              aria-label="Previous photo"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={handleNextImage}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/40 text-white hover:bg-black/70 backdrop-blur-xs sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
              aria-label="Next photo"
            >
              <ChevronRight size={16} />
            </button>

            {/* Photo Dots Counter */}
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-black/50 px-2 py-0.5 rounded-full backdrop-blur-xs pointer-events-none">
              {images.map((_, i) => (
                <span
                  key={i}
                  className={`w-1.5 h-1.5 rounded-full transition-all ${
                    i === activeImageIndex ? "bg-white w-3" : "bg-white/50"
                  }`}
                />
              ))}
            </div>
          </>
        )}

        {demoPhotos && (
          <span className="pointer-events-none absolute bottom-2.5 right-2 rounded-full bg-black/60 px-2 py-1 text-[10px] font-bold text-white">
            Demo photos
          </span>
        )}

        {/* Verification Tiers Overlay Bottom-Left */}
        <div className="absolute bottom-2.5 left-3 pointer-events-none">
          <VerificationBadges
            phoneVerified={property.phoneVerified ?? true}
            identityVerified={property.identityVerified ?? property.landlordVerified}
            propertyVerified={property.propertyVerified ?? property.verifiedProperty}
            size="sm"
          />
        </div>
      </div>

      {/* ── Card Content Body ── */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Rent & Deposit Top Row */}
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div>
              <span className="text-xl sm:text-2xl font-black text-[#262A2B] tracking-tight">
                {formatPrice(property.rent)}
              </span>
              <span className="text-xs text-[#616D6E] font-medium ml-1">/mo</span>
            </div>
            <div className="text-right">
              <span className="text-[11px] font-semibold text-[#485051] bg-[#EFF7F8] px-2 py-0.5 rounded-md border border-[#CCE2E5]">
                Dep: {formatPrice(property.deposit)}
              </span>
            </div>
          </div>

          {/* Title */}
          <Link href={`/property/${property.id}`} className="group/title block">
            <h3 className="font-extrabold text-[#262A2B] text-sm sm:text-base line-clamp-2 leading-snug mb-1.5 group-hover/title:text-[#51A7B0] transition">
              {property.title}
            </h3>
          </Link>

          {/* Locality & City */}
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#616D6E] mb-3.5">
            <MapPin size={14} className="text-[#51A7B0] flex-shrink-0" />
            <span className="truncate">{property.locality}, Nagpur</span>
          </div>

          {/* Key Specs Grid */}
          <div className="grid grid-cols-3 gap-2 py-2 px-3 bg-[#EFF7F8]/70 rounded-2xl text-xs font-bold text-[#343434] mb-4 border border-[#CCE2E5]">
            <div className="text-center">
              <span className="block text-[10px] font-semibold text-[#616D6E] uppercase tracking-wider">Layout</span>
              <span className="truncate block font-black">
                {property.propertyType === "Single Room"
                  ? "Single Room"
                  : property.bhkLabel || `${property.bhk} BHK`}
              </span>
            </div>
            <div className="text-center border-x border-[#CCE2E5]">
              <span className="block text-[10px] font-semibold text-[#616D6E] uppercase tracking-wider">Area</span>
              <span className="truncate block">{property.carpetArea} sq.ft</span>
            </div>
            <div className="text-center">
              <span className="block text-[10px] font-semibold text-[#616D6E] uppercase tracking-wider">
                {property.propertyType === "Single Room" ? "Furnish" : "Baths"}
              </span>
              <span className="truncate block">
                {property.propertyType === "Single Room"
                  ? property.furnishing
                  : `${property.bathrooms || 1} Bath`}
              </span>
            </div>
          </div>
        </div>

        {/* ── Footer: Landlord Profile OR Owner Dashboard Action ── */}
        <div className="pt-3 border-t border-[#D5E7E9] flex items-center justify-between gap-2 mt-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#51A7B0] to-[#3F9099] text-white text-xs font-black flex items-center justify-center flex-shrink-0 shadow-xs">
              {property.landlordName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#262A2B] truncate leading-tight">
                {isOwner ? "You (Owner)" : property.landlordName}
              </p>
              <p className="text-[10px] text-[#2B6E76] font-bold flex items-center gap-1">
                {property.landlordVerified ? (
                  <>
                    <VassgoVerifiedBadge size={11} />
                    <span className="text-[#222626]">Verified Owner</span>
                  </>
                ) : (
                  "Nagpur Owner"
                )}
              </p>
            </div>
          </div>

          {isOwner ? (
            <Link
              href="/app/landlord/listings"
              onClick={(e) => e.stopPropagation()}
              className="btn-sandstone text-xs py-2 px-3.5 rounded-xl font-bold flex-shrink-0 flex items-center gap-1"
            >
              <Sliders size={13} />
              <span>Manage</span>
            </Link>
          ) : isInquiriesPaused ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                showToast(
                  `Inquiries for this property are temporarily paused by the owner (${property.inquiriesPausedReason || "On Hold"}).`,
                  "warning"
                );
              }}
              className="bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 text-[11px] py-1.5 px-2.5 rounded-xl font-bold flex-shrink-0 flex items-center gap-1 shadow-2xs cursor-pointer transition"
              title={property.inquiriesPausedReason || "Inquiries temporarily paused by owner"}
            >
              <span>⏸️ On Hold</span>
            </button>
          ) : !isWithinHours ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                showToast(
                  `Landlord is currently offline. Active calling hours: ${startFormatted} – ${endFormatted}.`,
                  "warning"
                );
              }}
              className="bg-amber-50/90 text-amber-900 border border-amber-300 hover:bg-amber-100 text-[11px] py-1.5 px-2.5 rounded-xl font-bold flex-shrink-0 flex items-center gap-1 shadow-2xs cursor-pointer transition"
              title={`Landlord Offline (${startFormatted} – ${endFormatted})`}
            >
              <span>🌙 Offline</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (user) {
                  const url = createWhatsAppLink({
                    phone: property.landlordPhone,
                    propertyTitle: property.title,
                    propertyId: property.id,
                    city: property.city,
                    renterName: user.name,
                    renterPhone: user.phone,
                  });
                  window.open(url, "_blank");
                } else {
                  setShowQuickVerify(true);
                }
              }}
              className="btn-whatsapp text-xs py-2 px-3 rounded-xl font-bold flex-shrink-0 flex items-center gap-1 cursor-pointer"
              title="Chat directly on WhatsApp"
            >
              <MessageCircle size={14} />
              <span className="hidden sm:inline">WhatsApp</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick 1-Click Verification Gate for Unauthenticated Tenants */}
      {showQuickVerify && (
      <QuickVerifyModal
        isOpen={showQuickVerify}
        onClose={() => setShowQuickVerify(false)}
        onSuccess={(verifiedUser) => {
          const url = createWhatsAppLink({
            phone: property.landlordPhone,
            propertyTitle: property.title,
            propertyId: property.id,
            city: property.city,
            renterName: verifiedUser.name,
            renterPhone: verifiedUser.phone,
          });
          window.open(url, "_blank");
        }}
        actionTitle="Connect on WhatsApp"
        landlordName={property.landlordName}
        propertyTitle={property.title}
      />
      )}
    </div>
  );
}
