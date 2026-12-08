"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import VassgoLogo from "@/components/VassgoLogo";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import type { VerificationDocumentRef } from "@/types";
import {
  formatEffectiveCallDays,
  formatEffectiveContactRange,
  formatFloorDisplay,
  isBedroomLockedType,
  type ListingFormState,
  type UploadingPhotoItem,
  type VideoUploadState,
} from "./listing-form-types";

interface ReviewProps {
  form: ListingFormState;
  photoItems: UploadingPhotoItem[];
  videoState: VideoUploadState;
  declarationError: string | null;
  onChange: <K extends keyof ListingFormState>(key: K, val: ListingFormState[K]) => void;
  onEditSection: (stepNum: 1 | 2 | 3 | 4 | 5, subTrustPage?: 1 | 2) => void;
  onClearDeclError: () => void;
  declRef: React.RefObject<HTMLDivElement | null>;
}

function formatINR(numStrOrNum: string | number): string {
  const n = typeof numStrOrNum === "number" ? numStrOrNum : parseInt(numStrOrNum || "0", 10);
  if (!n || Number.isNaN(n)) return "0";
  return n.toLocaleString("en-IN");
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "File";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDurationClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export function ListingStep6Review({
  form,
  photoItems,
  videoState,
  declarationError,
  onChange,
  onEditSection,
  onClearDeclError,
  declRef,
}: ReviewProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [playingVideo, setPlayingVideo] = useState(false);
  const [docsSheetOpen, setDocsSheetOpen] = useState(false);
  const [secureFile, setSecureFile] = useState<{
    kind: string;
    label: string;
    doc: VerificationDocumentRef;
  } | null>(null);

  useBodyScrollLock(Boolean(secureFile || docsSheetOpen));

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const photos = photoItems.filter((p) => p.status === "done" || p.previewUrl);
  const hasVideo = videoState.status === "done" && Boolean(videoState.url);
  const totalSlides = photos.length + (hasVideo ? 1 : 0);
  const safeSlideIdx = Math.min(slideIdx, Math.max(0, totalSlides - 1));
  const isVideoSlide = hasVideo && safeSlideIdx === photos.length;

  const locked = isBedroomLockedType(form.propertyType);
  const layoutText = locked
    ? form.propertyType === "1 RK / Studio"
      ? "1 RK"
      : form.propertyType === "Single Room"
      ? "1 Room"
      : "PG"
    : `${form.bhk || 2} BHK`;

  const displayTypeName =
    form.propertyType === "Apartment" ? "Flat / Apartment" : form.propertyType || "Property";

  const generatedTitle = locked
    ? `${form.propertyType} for rent in ${form.locality}`
    : `${form.bhk || 2} BHK ${
        form.propertyType === "Apartment" ? "Flat" : form.propertyType
      } for rent in ${form.locality}`;

  const rentNum = parseInt(form.rent || "0", 10);
  const rentersSeeAddress = form.landmark.trim()
    ? `${form.landmark.trim()}, ${form.locality}`
    : form.locality;

  // Deposit text
  let depositLine = "No deposit";
  if (form.depositType === "1 month") {
    depositLine = `₹${formatINR(rentNum)} (1 month)`;
  } else if (form.depositType === "2 months") {
    depositLine = `₹${formatINR(rentNum * 2)} (2 months)`;
  } else if (form.depositType === "Custom") {
    depositLine = `₹${formatINR(form.depositAmount)} (Custom)`;
  }

  // Maintenance text
  const maintenanceLine =
    form.maintenanceType === "Extra"
      ? `₹${formatINR(form.maintenanceAmount)} / month extra`
      : form.maintenanceType || "Included in rent";

  // Electricity text
  let elecLine = form.electricityType;
  if (form.electricityType === "Sub-meter" && form.electricityRate) {
    elecLine = `Sub-meter (₹${form.electricityRate}/unit)`;
  } else if (form.electricityType === "Fixed monthly" && form.electricityFixedAmount) {
    elecLine = `Fixed monthly (₹${formatINR(form.electricityFixedAmount)})`;
  }

  // Water text
  let waterLine = form.waterType;
  if (form.waterType === "Fixed monthly" && form.waterFixedAmount) {
    waterLine = `Fixed monthly (₹${formatINR(form.waterFixedAmount)})`;
  }

  // Available text
  let availLine: string = form.availableFromType || "Immediately";
  if (form.availableFromType === "Pick a date" && form.availableFromDate) {
    const dt = new Date(`${form.availableFromDate}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      availLine = dt.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } else {
      availLine = form.availableFromDate;
    }
  }

  const callRange = formatEffectiveContactRange(form);
  const callDaysText = formatEffectiveCallDays(form);

  const idLabel =
    form.idDocType.startsWith("Other ") && form.idOtherName.trim()
      ? form.idOtherName.trim()
      : form.idDocType;
  const addrLabel =
    form.addressDocType.startsWith("Other ") && form.addressOtherName.trim()
      ? form.addressOtherName.trim()
      : form.addressDocType;

  const hasAnyUploadedDoc = Boolean(form.idDocRef || form.addressDocRef);

  return (
    <div className="space-y-3">
      {/* Photo + Video Slider */}
      {totalSlides > 0 && (
        <div>
          <div className="relative h-[210px] rounded-[20px] overflow-hidden bg-[#D5E7E9]">
            {isVideoSlide ? (
              playingVideo ? (
                <video
                  src={videoState.url}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover bg-black"
                />
              ) : (
                <div className="relative w-full h-full bg-[#262A2B]">
                  {videoState.previewUrl && (
                    <video
                      src={videoState.previewUrl}
                      muted
                      playsInline
                      className="w-full h-full object-cover opacity-80"
                    />
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-[12px] bg-[rgba(44,29,24,0.75)] text-white text-[12px] font-extrabold">
                    🎥 Video tour · {formatDurationClock(videoState.durationSec)}
                  </span>
                  <button
                    type="button"
                    aria-label="Play video"
                    onClick={() => setPlayingVideo(true)}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[52px] h-[52px] rounded-full bg-white/95 text-[#262A2B] text-[20px] flex items-center justify-center shadow-lg cursor-pointer"
                  >
                    ▶
                  </button>
                </div>
              )
            ) : (
              <img
                src={photos[safeSlideIdx]?.uploadedUrl || photos[safeSlideIdx]?.previewUrl}
                alt={generatedTitle}
                className="w-full h-full object-cover"
              />
            )}

            {/* Cover tag */}
            {!isVideoSlide && safeSlideIdx === 0 && (
              <span className="absolute top-[10px] left-[10px] px-2.5 py-1 rounded-[14px] bg-[#51A7B0] text-white text-[13px] font-extrabold">
                ☆ Cover
              </span>
            )}

            {/* Top-right Pencil -> opens Photos step */}
            <button
              type="button"
              aria-label="Edit photos"
              onClick={() => onEditSection(4)}
              className="absolute top-[10px] right-[10px] w-[34px] h-[34px] rounded-full bg-white shadow-md flex items-center justify-center cursor-pointer"
            >
              <img src="/ui-icons/09/icon-pencil-18.svg" alt="" width={18} height={18} />
            </button>

            {/* Video tour inside badge on photo slides */}
            {!isVideoSlide && hasVideo && (
              <span className="absolute bottom-[10px] left-[10px] px-2.5 py-1 rounded-[12px] bg-[rgba(44,29,24,0.7)] text-white text-[11.5px] font-extrabold">
                ▶ Video tour inside
              </span>
            )}

            {/* Slide count */}
            <span className="absolute bottom-[10px] right-[10px] px-2.5 py-1 rounded-[12px] bg-[rgba(44,29,24,0.65)] text-white text-[12px] font-extrabold">
              {safeSlideIdx + 1} / {totalSlides}
            </span>

            {/* Arrows */}
            {totalSlides > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => {
                    setPlayingVideo(false);
                    setSlideIdx((i) => (i > 0 ? i - 1 : totalSlides - 1));
                  }}
                  className="absolute left-[10px] top-1/2 -translate-y-1/2 w-[34px] h-[34px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.15)] flex items-center justify-center cursor-pointer"
                >
                  <img src="/ui-icons/09/icon-chevron-left-18.svg" alt="" width={18} height={18} />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => {
                    setPlayingVideo(false);
                    setSlideIdx((i) => (i + 1) % totalSlides);
                  }}
                  className="absolute right-[10px] top-1/2 -translate-y-1/2 w-[34px] h-[34px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.15)] flex items-center justify-center cursor-pointer"
                >
                  <img src="/ui-icons/09/icon-chevron-right-18.svg" alt="" width={18} height={18} />
                </button>
              </>
            )}
          </div>

          {/* Dots */}
          {totalSlides > 1 && (
            <div className="flex items-center justify-center gap-[5px] mt-2">
              {Array.from({ length: totalSlides }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setPlayingVideo(false);
                    setSlideIdx(idx);
                  }}
                  className={`h-[6px] rounded-full transition-all cursor-pointer ${
                    idx === safeSlideIdx ? "w-[18px] bg-[#51A7B0]" : "w-[6px] bg-[#E0D2C2]"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Listing Title & Price */}
      <div className="pt-1">
        <h2 className="text-[19px] font-extrabold leading-[24px] text-[#262A2B]">
          {generatedTitle}
        </h2>
        <p className="mt-1">
          <span className="text-[20px] font-extrabold text-[#51A7B0]">
            ₹{formatINR(rentNum)}
          </span>{" "}
          <span className="text-[13.5px] font-semibold text-[#7A6155]">/ month</span>
        </p>
      </div>

      {/* 1. 📍 Address Card */}
      <div className="bg-white border border-[#D5E7E9] rounded-[16px] px-[14px] py-3">
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="text-[15px] font-extrabold text-[#262A2B]">📍 Address</h3>
          <button
            type="button"
            aria-label="Edit address"
            onClick={() => onEditSection(1)}
            className="p-0.5 cursor-pointer"
          >
            <img src="/ui-icons/09/icon-pencil-18.svg" alt="Edit" width={18} height={18} />
          </button>
        </div>
        <div className="text-[13.5px] leading-[19px] text-[#485051] space-y-0.5">
          <p className="font-extrabold text-[#262A2B]">
            {form.buildingAddress.trim().startsWith(form.houseNumber.trim())
              ? form.buildingAddress
              : `${form.houseNumber}, ${form.buildingAddress}`}
          </p>
          <p>
            {rentersSeeAddress}, Nagpur {form.pincode}
          </p>
          <p>
            <strong className="font-extrabold text-[#262A2B]">Renters see:</strong>{" "}
            {rentersSeeAddress}
          </p>
        </div>
      </div>

      {/* 2. 🏠 Details Card */}
      <div className="bg-white border border-[#D5E7E9] rounded-[16px] px-[14px] py-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-extrabold text-[#262A2B]">🏠 Details</h3>
          <button
            type="button"
            aria-label="Edit details"
            onClick={() => onEditSection(2)}
            className="p-0.5 cursor-pointer"
          >
            <img src="/ui-icons/09/icon-pencil-18.svg" alt="Edit" width={18} height={18} />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: "LAYOUT", value: layoutText },
            { label: "BATHROOMS", value: `${form.bathrooms || 1} Bath` },
            {
              label: "AREA",
              value: `${formatINR(form.carpetArea)} ${form.areaUnit === "sqm" ? "sq m" : "sq ft"}`,
            },
            {
              label: "FURNISHING",
              value: form.furnishing === "Semi-furnished" ? "Semi" : form.furnishing || "–",
            },
          ].map((tile) => (
            <div
              key={tile.label}
              className="bg-[#FAF4E8] border border-[#D5E7E9] rounded-[10px] px-1.5 py-2 text-center"
            >
              <p className="text-[8.5px] font-bold text-[#7A6155] uppercase tracking-wide">
                {tile.label}
              </p>
              <p className="text-[12px] font-extrabold text-[#262A2B] mt-0.5 truncate">
                {tile.value}
              </p>
            </div>
          ))}
        </div>

        <div className="text-[13.5px] leading-[20px] text-[#485051] space-y-0.5">
          <p>
            <strong className="font-extrabold text-[#262A2B]">Type:</strong> {displayTypeName} ·{" "}
            <strong className="font-extrabold text-[#262A2B]">Balcony:</strong>{" "}
            {form.balconies ?? 0}
          </p>
          <p>
            <strong className="font-extrabold text-[#262A2B]">Floor:</strong>{" "}
            {formatFloorDisplay(form.floorSelections, form.totalFloors)} ·{" "}
            <strong className="font-extrabold text-[#262A2B]">Facing:</strong> {form.facing}
          </p>
          <p>
            <strong className="font-extrabold text-[#262A2B]">Parking:</strong> {form.parking}
          </p>
          {form.amenities.length > 0 && (
            <p>
              <strong className="font-extrabold text-[#262A2B]">Includes:</strong>{" "}
              {form.amenities.join(", ")}
            </p>
          )}
          <p>
            <strong className="font-extrabold text-[#262A2B]">Rent to:</strong>{" "}
            {form.tenants.join(", ")}
          </p>
        </div>
      </div>

      {/* 3. 🏷️ Rent Card */}
      <div className="bg-white border border-[#D5E7E9] rounded-[16px] px-[14px] py-3">
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="text-[15px] font-extrabold text-[#262A2B]">🏷️ Rent</h3>
          <button
            type="button"
            aria-label="Edit rent"
            onClick={() => onEditSection(3)}
            className="p-0.5 cursor-pointer"
          >
            <img src="/ui-icons/09/icon-pencil-18.svg" alt="Edit" width={18} height={18} />
          </button>
        </div>
        <div className="text-[13.5px] leading-[20px] text-[#485051] space-y-0.5">
          <p>
            <strong className="font-extrabold text-[#262A2B]">Deposit:</strong> {depositLine}
          </p>
          <p>
            <strong className="font-extrabold text-[#262A2B]">Maintenance:</strong> {maintenanceLine}
          </p>
          <p>
            <strong className="font-extrabold text-[#262A2B]">Electricity:</strong> {elecLine} ·{" "}
            <strong className="font-extrabold text-[#262A2B]">Water:</strong> {waterLine}
          </p>
          <p>
            <strong className="font-extrabold text-[#262A2B]">Available from:</strong> {availLine}
          </p>
          <p>
            <strong className="font-extrabold text-[#262A2B]">Calls:</strong>{" "}
            {callRange.displayLabel} · {callDaysText}
          </p>
        </div>
      </div>

      {/* 4. 🛡️ Trust Card */}
      <div className="bg-white border border-[#D5E7E9] rounded-[16px] px-[14px] py-3">
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="text-[15px] font-extrabold text-[#262A2B]">🛡️ Trust</h3>
          <div className="flex items-center gap-[14px]">
            {hasAnyUploadedDoc && (
              <button
                type="button"
                aria-label="View documents"
                onClick={() => setDocsSheetOpen(true)}
                className="p-0.5 cursor-pointer"
              >
                <img src="/ui-icons/09/icon-eye-18.svg" alt="View" width={18} height={18} />
              </button>
            )}
            <button
              type="button"
              aria-label="Edit trust documents"
              onClick={() => onEditSection(5, 1)}
              className="p-0.5 cursor-pointer"
            >
              <img src="/ui-icons/09/icon-pencil-18.svg" alt="Edit" width={18} height={18} />
            </button>
          </div>
        </div>

        <div className="text-[13.5px] leading-[20px] space-y-1">
          {form.idDocRef ? (
            <p className="font-extrabold text-[#343434]">✓ ID: {idLabel} uploaded</p>
          ) : (
            <p className="text-[#8C7B70]">
              <strong className="font-extrabold text-[#262A2B]">ID:</strong> not uploaded — reason:{" "}
              {form.idSkipReason || "Skipped"}
            </p>
          )}

          {form.addressDocRef ? (
            <p className="font-extrabold text-[#343434]">✓ Address proof: {addrLabel} uploaded</p>
          ) : (
            <p className="text-[#8C7B70]">
              <strong className="font-extrabold text-[#262A2B]">Address proof:</strong> not uploaded
              — reason: {form.proofSkipReason || "Skipped"}
            </p>
          )}
        </div>
      </div>

      {/* Two Declarations */}
      <div ref={declRef} className="pt-[6px] space-y-3">
        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={form.agreementChecked}
            onChange={(e) => {
              onClearDeclError();
              onChange("agreementChecked", e.target.checked);
            }}
            className="sr-only"
          />
          <span
            className={`w-[20px] h-[20px] rounded-[5px] border-2 flex items-center justify-center shrink-0 mt-0.5 transition ${
              form.agreementChecked
                ? "bg-[#343434] border-[#343434]"
                : declarationError
                ? "bg-white border-[#B3261E]"
                : "bg-white border-[#9C8C80]"
            }`}
          >
            {form.agreementChecked && (
              <img src="/ui-icons/09/icon-check-white-14.svg" alt="" width={14} height={14} />
            )}
          </span>
          <span className="text-[13.5px] leading-[19px] text-[#262A2B]">
            This is my property, or I have the owner&apos;s permission. Everything I shared is true.
          </span>
        </label>

        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={form.termsPolicyChecked}
            onChange={(e) => {
              onClearDeclError();
              onChange("termsPolicyChecked", e.target.checked);
            }}
            className="sr-only"
          />
          <span
            className={`w-[20px] h-[20px] rounded-[5px] border-2 flex items-center justify-center shrink-0 mt-0.5 transition ${
              form.termsPolicyChecked
                ? "bg-[#343434] border-[#343434]"
                : declarationError
                ? "bg-white border-[#B3261E]"
                : "bg-white border-[#9C8C80]"
            }`}
          >
            {form.termsPolicyChecked && (
              <img src="/ui-icons/09/icon-check-white-14.svg" alt="" width={14} height={14} />
            )}
          </span>
          <span className="text-[13.5px] leading-[19px] text-[#262A2B]">
            I agree to Property Clinic&apos;s{" "}
            <Link
              href="/terms"
              target="_blank"
              onClick={(e) => e.stopPropagation()}
              className="font-extrabold text-[#51A7B0] underline"
            >
              Terms
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              target="_blank"
              onClick={(e) => e.stopPropagation()}
              className="font-extrabold text-[#51A7B0] underline"
            >
              Verification Policy
            </Link>
            .
          </span>
        </label>

        {declarationError && (
          <p className="flex items-start gap-1.5 text-[13.5px] font-bold text-[#B3261E]">
            <img src="/ui-icons/09/icon-error-alert-15.svg" alt="" width={15} height={15} className="mt-[1px] shrink-0" />
            <span>{declarationError}</span>
          </p>
        )}
      </div>

      {/* Your documents bottom sheet */}
      {docsSheetOpen && mounted && typeof document !== "undefined" && createPortal(
        <div
          onClick={() => setDocsSheetOpen(false)}
          className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] bg-white rounded-t-[24px] sm:rounded-[24px] px-4 pt-3 pb-5 shadow-2xl space-y-3"
          >
            <div className="w-[40px] h-[4px] rounded-[2px] bg-[#CCE2E5] mx-auto" />
            <h3 className="text-[18px] font-extrabold text-[#262A2B]">🛡️ Your documents</h3>

            <div className="space-y-2.5">
              {form.idDocRef && (
                <button
                  type="button"
                  onClick={() =>
                    setSecureFile({
                      kind: "YOUR ID",
                      label: idLabel || "Government ID",
                      doc: form.idDocRef!,
                    })
                  }
                  className="w-full border border-[#D5E7E9] rounded-[14px] p-3 flex items-center gap-3 text-left cursor-pointer"
                >
                  <div className="w-[42px] h-[42px] rounded-[12px] bg-[#EAF4EE] flex items-center justify-center shrink-0">
                    <img
                      src={
                        form.idDocRef.mimeType === "application/pdf"
                          ? "/ui-icons/09/icon-file-pdf-20.svg"
                          : "/ui-icons/09/icon-file-image-20.svg"
                      }
                      alt=""
                      width={20}
                      height={20}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold text-[#7A6155] uppercase">YOUR ID</p>
                    <p className="text-[14.5px] font-extrabold text-[#262A2B] truncate">
                      {idLabel}
                    </p>
                    <p className="text-[11.5px] text-[#7A6155] truncate">
                      {form.idDocRef.originalName || form.idDocRef.name} ·{" "}
                      {formatFileSize(form.idDocRef.size)}
                    </p>
                  </div>
                  <img src="/ui-icons/09/icon-eye-18.svg" alt="View" width={20} height={20} />
                </button>
              )}

              {form.addressDocRef && (
                <button
                  type="button"
                  onClick={() =>
                    setSecureFile({
                      kind: "ADDRESS PROOF",
                      label: addrLabel || "Address proof",
                      doc: form.addressDocRef!,
                    })
                  }
                  className="w-full border border-[#D5E7E9] rounded-[14px] p-3 flex items-center gap-3 text-left cursor-pointer"
                >
                  <div className="w-[42px] h-[42px] rounded-[12px] bg-[#EAF4EE] flex items-center justify-center shrink-0">
                    <img
                      src={
                        form.addressDocRef.mimeType === "application/pdf"
                          ? "/ui-icons/09/icon-file-pdf-20.svg"
                          : "/ui-icons/09/icon-file-image-20.svg"
                      }
                      alt=""
                      width={20}
                      height={20}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold text-[#7A6155] uppercase">
                      ADDRESS PROOF
                    </p>
                    <p className="text-[14.5px] font-extrabold text-[#262A2B] truncate">
                      {addrLabel}
                    </p>
                    <p className="text-[11.5px] text-[#7A6155] truncate">
                      {form.addressDocRef.originalName || form.addressDocRef.name} ·{" "}
                      {formatFileSize(form.addressDocRef.size)}
                    </p>
                  </div>
                  <img src="/ui-icons/09/icon-eye-18.svg" alt="View" width={20} height={20} />
                </button>
              )}
            </div>

            <div className="rounded-[14px] bg-[#EAF4EE] border-[1.5px] border-[#BFDCCB] p-3 text-[12.5px] leading-[18px] text-[#343434]">
              🔒 <strong className="font-extrabold text-[#51A7B0]">Privacy first:</strong> These
              files are used only for verification, never shown publicly.
            </div>

            <button
              type="button"
              onClick={() => setDocsSheetOpen(false)}
              className="w-full h-[50px] rounded-[14px] bg-[#F5FAFB] border border-[#CCE2E5] text-[#262A2B] text-[15px] font-extrabold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Full-screen Secure Watermarked File View */}
      {secureFile && mounted && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[999999] w-screen h-screen min-h-[100dvh] bg-[#1E1714] flex flex-col">
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10 bg-[#171210]">
            <button
              type="button"
              aria-label="Back to Your documents"
              onClick={() => setSecureFile(null)}
              className="w-[36px] h-[36px] rounded-full bg-white/12 flex items-center justify-center shrink-0 cursor-pointer hover:bg-white/20 transition"
            >
              <img src="/ui-icons/09/icon-close-x-white-18.svg" alt="" width={18} height={18} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-extrabold text-white truncate">{secureFile.label}</p>
              <p className="text-[11.5px] text-[#C9BBB0] truncate">
                {secureFile.doc.originalName || secureFile.doc.name} ·{" "}
                {formatFileSize(secureFile.doc.size)}
              </p>
            </div>
            <a
              href={`/api/verification-documents/${secureFile.doc.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 rounded-full bg-[#51A7B0] hover:bg-[#A03D20] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 transition shadow cursor-pointer shrink-0"
            >
              <span>Open in New Tab ↗</span>
            </a>
          </div>

          <div className="relative flex-1 overflow-auto flex flex-col items-center justify-center p-3 sm:p-4 bg-[#140F0D]">
            {secureFile.doc.mimeType === "application/pdf" ? (
              <div className="w-full h-full flex flex-col items-center justify-center">
                <iframe
                  src={`/api/verification-documents/${secureFile.doc.id}#toolbar=1`}
                  title={secureFile.doc.originalName || secureFile.doc.name}
                  className="w-full flex-1 min-h-[60vh] max-h-[75vh] rounded-[12px] bg-white border border-white/10"
                />
                <div className="mt-3 text-center">
                  <a
                    href={`/api/verification-documents/${secureFile.doc.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition border border-white/20 cursor-pointer"
                  >
                    <span>📄 View full PDF directly (Tap to open full screen) ↗</span>
                  </a>
                </div>
              </div>
            ) : (
              <img
                src={`/api/verification-documents/${secureFile.doc.id}`}
                alt={secureFile.doc.originalName || secureFile.doc.name}
                className="max-w-full max-h-[78vh] object-contain rounded-[10px] shadow-2xl"
              />
            )}

            <div className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden opacity-15">
              <span className="-rotate-30 text-white text-[24px] font-black tracking-widest uppercase select-none">
                Property Clinic verification only
              </span>
            </div>
          </div>

          <div className="py-3 text-center text-[12px] text-[#C9BBB0] border-t border-white/10 bg-[#171210]">
            🔒 Secure document · Property Clinic verification only
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

interface SubmittedProps {
  firstName: string;
  listingId: string;
}

export function ListingSubmittedScreen({ firstName, listingId }: SubmittedProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(listingId).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F5FAFB] flex flex-col vassgo-jakarta font-sans">
      {/* Minimal top bar */}
      <header className="h-[44px] bg-[#FDF8F2] border-b border-[#D5E7E9] flex items-center justify-center shrink-0">
        <VassgoLogo size="navbar" variant="full" />
      </header>

      <main className="flex-1 max-w-[390px] w-full mx-auto px-4 pt-6 pb-8 flex flex-col items-center text-center">
        {/* Big green check circle 96x96 */}
        <div className="w-[96px] h-[96px] rounded-full bg-[#EAF4EE] border-2 border-[#BFDCCB] flex items-center justify-center">
          <img src="/ui-icons/09/icon-check-green-36.svg" alt="" width={36} height={36} />
        </div>

        <h1 className="mt-5 text-[25px] font-extrabold text-[#262A2B] leading-tight">
          🎉 Submitted for review!
        </h1>
        <p className="mt-3 text-[14.5px] leading-[21px] text-[#485051] max-w-[300px]">
          Thank you, {firstName}. Our team will now check your listing.
        </p>

        {/* Listing ID box */}
        <div className="mt-4 w-full bg-white border border-[#D5E7E9] rounded-[14px] py-2 pr-2 pl-[14px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[14px] text-[#485051] shrink-0">Listing ID</span>
            <span className="text-[15.5px] font-extrabold text-[#262A2B] truncate">
              {listingId}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="h-[34px] px-3 rounded-[10px] border-[1.5px] border-[#CCE2E5] bg-[#FDF8F2] text-[14px] font-extrabold text-[#262A2B] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <img src="/ui-icons/09/icon-copy-15.svg" alt="" width={15} height={15} />
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>

        {/* Status chip */}
        <div className="mt-[14px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[16px] bg-[#FFF4DC] border border-[#F1D9A8]">
          <span className="w-[14px] h-[14px] rounded-full bg-[#F28C1B] inline-block shrink-0" />
          <span className="text-[13.5px] font-extrabold text-[#7A5A00]">
            In review · not live yet
          </span>
        </div>

        {/* 3-Step Flowchart Card */}
        <div className="mt-5 w-full bg-white border border-[#D5E7E9] rounded-[16px] p-4">
          <div className="flex items-start justify-between">
            {/* Step 1 */}
            <div className="flex flex-col items-center w-[92px]">
              <div className="w-[32px] h-[32px] rounded-full bg-[#343434] flex items-center justify-center">
                <img src="/ui-icons/09/icon-check-white-14.svg" alt="" width={14} height={14} />
              </div>
              <span className="mt-2 text-[13px] font-extrabold text-[#262A2B]">Submitted</span>
              <span className="text-[11.5px] font-bold text-[#343434]">Today</span>
            </div>

            <div className="mt-[15px] w-[16px] h-[3px] rounded-full bg-[#343434] shrink-0" />

            {/* Step 2 */}
            <div className="flex flex-col items-center w-[96px]">
              <div className="w-[32px] h-[32px] rounded-full bg-[#FFF4DC] border-2 border-[#F1C76B] flex items-center justify-center text-[15px]">
                🔍
              </div>
              <span className="mt-2 text-[13px] font-extrabold text-[#262A2B] whitespace-nowrap">
                Property Clinic verifies
              </span>
              <span className="text-[11.5px] font-bold text-[#8A6A00]">In progress</span>
            </div>

            <div className="mt-[15px] w-[16px] h-[3px] rounded-full bg-[#CCE2E5] shrink-0" />

            {/* Step 3 */}
            <div className="flex flex-col items-center w-[88px]">
              <div className="w-[32px] h-[32px] rounded-full bg-[#F3ECE3] flex items-center justify-center text-[15px]">
                🟢
              </div>
              <span className="mt-2 text-[13px] font-extrabold text-[#262A2B]">Goes live</span>
              <span className="text-[11.5px] font-bold text-[#7A6155]">Next</span>
            </div>
          </div>
        </div>

        <p className="mt-3 text-[12.5px] text-[#485051]">
          If something needs a change, you&apos;ll see it in My Listings.
        </p>

        {/* Actions */}
        <div className="mt-6 w-full space-y-[10px]">
          <Link
            href="/app/landlord/listings"
            className="w-full h-[52px] rounded-[14px] bg-[#343434] text-white text-[15.5px] font-extrabold shadow-[0_6px_16px_rgba(27,67,50,0.22)] flex items-center justify-center gap-2"
          >
            <span>📋</span>
            <span>Go to My Listings</span>
          </Link>
          <Link
            href="/"
            className="w-full h-[52px] rounded-[14px] bg-white border-[1.5px] border-[#CCE2E5] text-[#262A2B] text-[15.5px] font-extrabold flex items-center justify-center gap-2"
          >
            <span>🔍</span>
            <span>Explore Property Clinic</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
