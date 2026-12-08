"use client";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";

import { useRef, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { compressImage } from "@/lib/image-compression";
import { uploadTrustDocument } from "@/lib/client-upload";
import type { VerificationDocumentRef } from "@/types";
import type { ListingFormState } from "./listing-form-types";

interface Props {
  form: ListingFormState;
  trustPage: 1 | 2;
  onPatch: (patch: Partial<ListingFormState>) => void;
  tellUsWhyOpen: boolean;
  onCloseTellUsWhy: () => void;
  onConfirmSkip: () => void;
}

const ID_DOC_OPTIONS = [
  "Aadhaar / Masked Aadhaar",
  "Voter ID",
  "Driving licence",
  "Other government ID",
];

const ADDRESS_DOC_OPTIONS = [
  "Electricity or water bill",
  "Property tax receipt",
  "Sale deed / registry",
  "Other address proof",
];

const ID_SKIP_REASONS = [
  "Privacy concern",
  "ID not available right now",
  "I don’t have a suitable ID",
  "Having trouble uploading",
  "Other",
];

const ADDRESS_SKIP_REASONS = [
  "Privacy concern",
  "Document not available right now",
  "I don’t have a suitable address proof",
  "Having trouble uploading",
  "Other",
];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "File";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ListingStep5Trust({
  form,
  trustPage,
  onPatch,
  tellUsWhyOpen,
  onCloseTellUsWhy,
  onConfirmSkip,
}: Props) {
  const [uploadFromOpen, setUploadFromOpen] = useState(false);

  const [uploadingFileName, setUploadingFileName] = useState<string>("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [lastPendingFile, setLastPendingFile] = useState<File | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [otherNameError, setOtherNameError] = useState<string | null>(null);
  const [skipReasonError, setSkipReasonError] = useState<string | null>(null);
  const [secureViewerDoc, setSecureViewerDoc] = useState<{
    doc: VerificationDocumentRef;
    label: string;
  } | null>(null);

  // Lock background scrolling completely whenever any popup or viewer is open
  useBodyScrollLock(Boolean(secureViewerDoc || uploadFromOpen || tellUsWhyOpen));

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const isIdPage = trustPage === 1;
  const options = isIdPage ? ID_DOC_OPTIONS : ADDRESS_DOC_OPTIONS;
  const selectedType = isIdPage ? form.idDocType : form.addressDocType;
  const otherName = isIdPage ? form.idOtherName : form.addressOtherName;
  const uploadedDoc = isIdPage ? form.idDocRef : form.addressDocRef;
  const skipReason = isIdPage ? form.idSkipReason : form.proofSkipReason;
  const isOtherSelected = selectedType.startsWith("Other ");
  const lockedByUpload = Boolean(uploadedDoc);

  const displayTypeLabel =
    isOtherSelected && otherName.trim() ? otherName.trim() : selectedType || "Document";

  const validateBeforePicker = (): boolean => {
    setDocError(null);
    setOtherNameError(null);
    if (!selectedType) return false;
    if (isOtherSelected) {
      const cleaned = otherName.trim();
      const letters = (cleaned.match(/[a-zA-Z]/g) || []).length;
      if (!cleaned || letters < 3 || cleaned.length > 40) {
        setOtherNameError("Please enter document name");
        return false;
      }
    }
    return true;
  };

  const handleOpenUploadPicker = () => {
    if (!validateBeforePicker()) return;
    setUploadFromOpen(true);
  };

  const processUploadFile = async (rawFile: File) => {
    setDocError(null);
    setUploadFailed(false);
    const isPdf =
      rawFile.type === "application/pdf" || rawFile.name.toLowerCase().endsWith(".pdf");
    const isImage =
      rawFile.type.startsWith("image/") ||
      /\.(jpe?g|png|webp|heic|heif)$/i.test(rawFile.name);

    if (!isPdf && !isImage) {
      setDocError("This file is not supported.");
      return;
    }

    if (isPdf && rawFile.size > 10 * 1024 * 1024) {
      setDocError("File is too big.");
      return;
    }

    let prepared = rawFile;
    if (isImage) {
      try {
        prepared = await compressImage(rawFile, {
          maxDimension: 2000,
          quality: 0.85,
          maxSizeBytes: 2 * 1024 * 1024,
          format: "image/jpeg",
        });
        if (prepared.size > 2 * 1024 * 1024) {
          setDocError("File is too big.");
          return;
        }
      } catch {
        setDocError("This file is not supported.");
        return;
      }
    }

    setLastPendingFile(prepared);
    setUploadingFileName(prepared.name);
    setUploadProgress(5);

    try {
      const ref = await uploadTrustDocument(
        prepared,
        (pct) => setUploadProgress(pct),
        uploadedDoc?.id
      );
      const savedRef: VerificationDocumentRef = {
        id: ref.id,
        name: ref.name,
        originalName: ref.originalName,
        mimeType: ref.mimeType,
        size: ref.size,
        uploadedAt: ref.uploadedAt || new Date().toISOString(),
      };
      setUploadProgress(null);
      setUploadFailed(false);
      if (isIdPage) {
        onPatch({ idDocRef: savedRef, idSkipReason: "" });
      } else {
        onPatch({ addressDocRef: savedRef, proofSkipReason: "" });
      }
    } catch {
      setUploadProgress(null);
      setUploadFailed(true);
    }
  };

  const handleDeleteDoc = async () => {
    const docId = uploadedDoc?.id;
    if (isIdPage) {
      onPatch({ idDocRef: null });
    } else {
      onPatch({ addressDocRef: null });
    }
    setUploadFailed(false);
    setUploadProgress(null);
    setDocError(null);
    if (docId) {
      fetch(`/api/verification-documents/${docId}`, {
        method: "DELETE",
        credentials: "include",
      }).catch(() => {});
    }
  };

  const triggerTrustCamera = () => {
    setUploadFromOpen(false);
    cameraInputRef.current?.click();
  };

  return (
    <div className="space-y-3">
      {/* Hidden pickers */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) processUploadFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) processUploadFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) processUploadFile(f);
          e.target.value = "";
        }}
      />

      {/* Main White Card */}
      <div className="bg-white rounded-[20px] border border-[#D5E7E9] p-4 shadow-[0_2px_12px_rgba(44,29,24,0.04)]">
        {/* Heading */}
        <div className="flex items-center gap-2.5">
          {isIdPage ? (
            <div className="w-[36px] h-[36px] flex items-center justify-center text-[30px] leading-none shrink-0">
              🪪
            </div>
          ) : (
            <div className="relative w-[36px] h-[36px] shrink-0">
              <span className="absolute left-[10px] top-[7px] text-[22px] leading-none">🧾</span>
              <span className="absolute left-[6px] top-0 text-[21px] leading-none">📍</span>
            </div>
          )}
          <h2 className="text-[19px] font-extrabold text-[#262A2B]">
            {isIdPage ? "Verify your identity" : "Verify property address"}
          </h2>
        </div>

        {/* Why we ask? */}
        <div className="mt-[14px] rounded-[14px] bg-[#EAF4EE] border-[1.5px] border-[#BFDCCB] px-3 py-[11px] flex items-start gap-2">
          <span className="text-[15px] leading-none mt-0.5 shrink-0">🛡️</span>
          <div className="min-w-0">
            <p className="text-[14px] font-extrabold text-[#343434] leading-[19px]">
              Why we ask?
            </p>
            <p className="text-[13.5px] leading-[19px] text-[#3E4A42] mt-0.5">
              {isIdPage
                ? "So renters know a real owner listed this home."
                : "To confirm this home is really at the address you gave."}
            </p>
          </div>
        </div>

        {/* Label */}
        <p className="mt-4 mb-2.5 text-[14.5px] font-bold text-[#262A2B]">
          {isIdPage ? "Choose your ID" : "Choose a document"}
        </p>

        {/* Radio Rows */}
        <div className="space-y-2">
          {options.map((opt) => {
            const selected = selectedType === opt;
            const fadedLock = lockedByUpload && !selected;
            return (
              <div key={opt}>
                <button
                  type="button"
                  disabled={fadedLock || uploadProgress !== null}
                  onClick={() => {
                    if (lockedByUpload) return;
                    setDocError(null);
                    setOtherNameError(null);
                    setUploadFailed(false);
                    const nextVal = selected ? "" : opt;
                    if (isIdPage) {
                      onPatch({ idDocType: nextVal });
                    } else {
                      onPatch({ addressDocType: nextVal });
                    }
                  }}
                  className={`w-full h-[46px] px-3.5 rounded-[12px] flex items-center gap-3 text-left transition ${
                    selected
                      ? "bg-[#EAF6F7] border-2 border-[#51A7B0]"
                      : "bg-white border-[1.5px] border-[#CCE2E5]"
                  } ${fadedLock ? "opacity-40 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <span
                    className={`w-[18px] h-[18px] rounded-full shrink-0 transition ${
                      selected
                        ? "border-[5px] border-[#51A7B0] bg-white"
                        : "border-2 border-[#9C8C80] bg-white"
                    }`}
                  />
                  <span className="text-[15px] font-semibold text-[#262A2B] truncate">
                    {opt}
                  </span>
                </button>

                {/* Aadhaar QR Note */}
                {isIdPage && opt === "Aadhaar / Masked Aadhaar" && selected && !uploadedDoc && (
                  <div className="mt-2 rounded-[12px] bg-[#FFF8EA] border-[1.5px] border-[#F1D9A8] px-3 py-2.5 flex items-start gap-2.5">
                    <img
                      src="/ui-icons/08/icon-qr-18.svg"
                      alt=""
                      width={18}
                      height={18}
                      className="mt-0.5 shrink-0"
                    />
                    <p className="text-[13px] leading-[18px] text-[#485051]">
                      Please upload the side with the{" "}
                      <strong className="font-extrabold text-[#262A2B]">QR code</strong>. Make sure
                      the <strong className="font-extrabold text-[#262A2B]">QR code</strong> is clear
                      and not covered.
                    </p>
                  </div>
                )}

                {/* Other Document Name Input */}
                {selected && opt.startsWith("Other ") && !uploadedDoc && (
                  <div className="mt-2">
                    <label className="block text-[14px] font-bold text-[#262A2B] mb-1.5">
                      Document name <span className="text-[#51A7B0]">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={otherName}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^a-zA-Z0-9\s]/g, "").slice(0, 40);
                        setOtherNameError(null);
                        onPatch(
                          isIdPage ? { idOtherName: clean } : { addressOtherName: clean }
                        );
                      }}
                      className={`w-full h-[52px] px-3.5 rounded-[14px] bg-white text-[15px] font-semibold text-[#262A2B] outline-none ${
                        otherNameError
                          ? "border-2 border-[#B3261E]"
                          : "border-2 border-[#CCE2E5] focus:border-[#51A7B0]"
                      }`}
                    />
                    {otherNameError && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-[13.5px] font-bold text-[#B3261E]">
                        <img src="/ui-icons/08/icon-error-alert-15.svg" alt="" width={15} height={15} />
                        <span>{otherNameError}</span>
                      </p>
                    )}
                  </div>
                )}

                {/* Uploading state under selected row */}
                {selected && uploadProgress !== null && (
                  <div className="mt-2.5 rounded-[14px] bg-[#F5FAFB] border border-[#CCE2E5] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-extrabold text-[#262A2B] truncate">
                        {uploadingFileName}
                      </span>
                      <span className="text-[12.5px] font-semibold text-[#7A6155] shrink-0">
                        Uploading {uploadProgress}%
                      </span>
                    </div>
                    <div className="w-full h-[6px] rounded-full bg-[#E9DCCB] overflow-hidden">
                      <div
                        className="h-full bg-[#343434] transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Failed upload state under selected row */}
                {selected && uploadFailed && uploadProgress === null && !uploadedDoc && (
                  <div className="mt-2.5 rounded-[14px] border-2 border-[#B3261E] bg-[#FFF1EE] p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#B3261E]">
                      <img src="/ui-icons/08/icon-error-alert-15.svg" alt="" width={15} height={15} />
                      <span>Didn&apos;t upload. Please try again.</span>
                    </div>
                    {lastPendingFile && (
                      <button
                        type="button"
                        onClick={() => processUploadFile(lastPendingFile)}
                        className="h-[34px] px-3 rounded-[10px] bg-white border border-[#B3261E] text-[#B3261E] text-[12.5px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <img src="/ui-icons/08/icon-retry-14.svg" alt="" width={14} height={14} />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Uploaded File Card under selected row */}
                {selected && uploadedDoc && (
                  <div className="mt-2.5 rounded-[14px] bg-[#EAF4EE] border-[1.5px] border-[#BFDCCB] p-3 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-[40px] h-[40px] rounded-[10px] bg-white flex items-center justify-center shrink-0">
                        <img src="/ui-icons/08/icon-file-20.svg" alt="" width={20} height={20} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-extrabold text-[#262A2B] truncate">
                          {uploadedDoc.originalName || uploadedDoc.name}
                        </p>
                        <p className="text-[12.5px] font-bold text-[#343434]">
                          ✓ {displayTypeLabel} · {formatFileSize(uploadedDoc.size)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSecureViewerDoc({ doc: uploadedDoc, label: displayTypeLabel })
                        }
                        className="h-[40px] rounded-[12px] bg-white border-[1.5px] border-[#BFDCCB] text-[#343434] text-[13.5px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <img src="/ui-icons/08/icon-view-15.svg" alt="" width={15} height={15} />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteDoc}
                        className="h-[40px] rounded-[12px] bg-white border-[1.5px] border-[#CCE2E5] text-[#B3261E] text-[13.5px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <img src="/ui-icons/08/icon-delete-15.svg" alt="" width={15} height={15} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Upload Button + Tip (hidden while uploaded/uploading) */}
        {!uploadedDoc && uploadProgress === null && (
          <div className="mt-3">
            <button
              type="button"
              disabled={!selectedType}
              onClick={handleOpenUploadPicker}
              className={`w-full h-[50px] rounded-[14px] text-white text-[16px] font-extrabold inline-flex items-center justify-center gap-2 transition ${
                selectedType
                  ? "bg-[#51A7B0] cursor-pointer"
                  : "bg-[#EBD3C6] cursor-not-allowed"
              }`}
            >
              <img src="/ui-icons/08/icon-upload-18.svg" alt="" width={18} height={18} />
              <span>{isIdPage ? "Upload ID" : "Upload document"}</span>
            </button>

            {docError && (
              <p className="mt-2 flex items-start gap-1.5 text-[13.5px] font-bold text-[#B3261E]">
                <img src="/ui-icons/08/icon-error-alert-15.svg" alt="" width={15} height={15} className="mt-[1px] shrink-0" />
                <span>{docError}</span>
              </p>
            )}

            <p className="mt-2 text-center text-[12px] text-[#7A6155]">
              {isIdPage
                ? "Your name must be clearly visible."
                : "The property address must be clearly visible."}
            </p>
          </div>
        )}
      </div>

      {/* Own Privacy Box under the card */}
      <div className="rounded-[16px] bg-[#EAF4EE] border-[1.5px] border-[#BFDCCB] p-[14px] flex items-center gap-3">
        <span className="text-[30px] leading-none shrink-0">🔒</span>
        <div className="text-[13px] leading-[18px] text-[#343434]">
          <span className="text-[15px] font-extrabold text-[#51A7B0]">Privacy first: </span>
          <span>These files are used only for verification, never shown publicly.</span>
        </div>
      </div>

      {/* Upload from modal */}
      {uploadFromOpen && mounted && typeof document !== "undefined" && createPortal(
        <div
          onClick={() => setUploadFromOpen(false)}
          className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-center justify-center p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[350px] bg-white rounded-[20px] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold text-[#262A2B]">Upload from</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setUploadFromOpen(false)}
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
              >
                <img src="/ui-icons/05/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={triggerTrustCamera}
                className="h-[84px] rounded-[14px] border-[1.5px] border-[#CCE2E5] flex flex-col items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="text-[26px] leading-none">📷</span>
                <span className="text-[14px] font-extrabold text-[#262A2B]">Camera</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUploadFromOpen(false);
                  galleryInputRef.current?.click();
                }}
                className="h-[84px] rounded-[14px] border-[1.5px] border-[#CCE2E5] flex flex-col items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="text-[26px] leading-none">🖼️</span>
                <span className="text-[14px] font-extrabold text-[#262A2B]">Gallery</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUploadFromOpen(false);
                  pdfInputRef.current?.click();
                }}
                className="h-[84px] rounded-[14px] border-[1.5px] border-[#CCE2E5] flex flex-col items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="text-[26px] leading-none">📄</span>
                <span className="text-[14px] font-extrabold text-[#262A2B]">PDF file</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Tell us why? Modal (shown on Continue / Review without document) */}
      {tellUsWhyOpen && mounted && typeof document !== "undefined" && createPortal(
        <div
          onClick={() => {
            setSkipReasonError(null);
            onCloseTellUsWhy();
          }}
          className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[358px] bg-white rounded-[20px] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Back"
                onClick={() => {
                  setSkipReasonError(null);
                  onCloseTellUsWhy();
                }}
                className="w-[34px] h-[34px] rounded-full border-[1.5px] border-[#CCE2E5] bg-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <img src="/ui-icons/08/icon-chevron-left-18.svg" alt="" width={18} height={18} />
              </button>
              <h3 className="text-[19px] font-extrabold text-[#262A2B]">Tell us why?</h3>
            </div>

            <div className="space-y-2">
              {(isIdPage ? ID_SKIP_REASONS : ADDRESS_SKIP_REASONS).map((reason) => {
                const active = skipReason === reason;
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      setSkipReasonError(null);
                      const next = active ? "" : reason;
                      onPatch(isIdPage ? { idSkipReason: next } : { proofSkipReason: next });
                    }}
                    className={`w-full h-[46px] px-3.5 rounded-[12px] border-[1.5px] text-left text-[15px] transition cursor-pointer ${
                      active
                        ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                        : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                    }`}
                  >
                    {reason}
                  </button>
                );
              })}
            </div>

            {skipReasonError && (
              <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#B3261E]">
                <img src="/ui-icons/08/icon-error-alert-15.svg" alt="" width={15} height={15} />
                <span>{skipReasonError}</span>
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                if (!skipReason) {
                  setSkipReasonError("Please choose a reason");
                  return;
                }
                setSkipReasonError(null);
                onConfirmSkip();
              }}
              className="w-full h-[54px] rounded-[14px] bg-[#343434] text-white text-[16px] font-extrabold cursor-pointer"
            >
              Continue
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Fullscreen Secure Document Viewer */}
      {secureViewerDoc && mounted && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[999999] w-screen h-screen min-h-[100dvh] bg-[#1E1714] flex flex-col">
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10 bg-[#171210]">
            <button
              type="button"
              aria-label="Close"
              onClick={() => setSecureViewerDoc(null)}
              className="w-[36px] h-[36px] rounded-full bg-white/12 flex items-center justify-center shrink-0 cursor-pointer hover:bg-white/20 transition"
            >
              <img src="/ui-icons/09/icon-close-x-white-18.svg" alt="" width={18} height={18} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-extrabold text-white truncate">
                {secureViewerDoc.label}
              </p>
              <p className="text-[11.5px] text-[#C9BBB0] truncate">
                {secureViewerDoc.doc.originalName || secureViewerDoc.doc.name} ·{" "}
                {formatFileSize(secureViewerDoc.doc.size)}
              </p>
            </div>
            <a
              href={`/api/verification-documents/${secureViewerDoc.doc.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 rounded-full bg-[#51A7B0] hover:bg-[#A03D20] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 transition shadow cursor-pointer shrink-0"
            >
              <span>Open in New Tab ↗</span>
            </a>
          </div>

          <div className="relative flex-1 overflow-auto flex flex-col items-center justify-center p-3 sm:p-4 bg-[#140F0D]">
            {secureViewerDoc.doc.mimeType === "application/pdf" ? (
              <div className="w-full h-full flex flex-col items-center justify-center">
                <iframe
                  src={`/api/verification-documents/${secureViewerDoc.doc.id}#toolbar=1`}
                  title={secureViewerDoc.doc.originalName || secureViewerDoc.doc.name}
                  className="w-full flex-1 min-h-[60vh] max-h-[75vh] rounded-[12px] bg-white border border-white/10"
                />
                <div className="mt-3 text-center">
                  <a
                    href={`/api/verification-documents/${secureViewerDoc.doc.id}`}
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
                src={`/api/verification-documents/${secureViewerDoc.doc.id}`}
                alt={secureViewerDoc.doc.originalName || secureViewerDoc.doc.name}
                className="max-w-full max-h-[78vh] object-contain rounded-[10px] shadow-2xl"
              />
            )}

            {/* Faint repeated watermark overlay */}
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
