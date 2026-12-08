"use client";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isBedroomLockedType, type ListingFormState, type UploadingPhotoItem, type VideoUploadState } from "./listing-form-types";

interface Props {
  form: ListingFormState;
  photoItems: UploadingPhotoItem[];
  videoState: VideoUploadState;
  photoError: string | null;
  videoError: string | null;
  onPickPhotos: (files: FileList | null) => void;
  onRetryPhoto: (localId: string) => void;
  onDeletePhoto: (localId: string) => void;
  onMakeCover: (localId: string) => void;
  onMovePhoto: (fromIdx: number, toIdx: number) => void;
  onPickVideo: (files: FileList | null) => void;
  onRemoveVideo: () => void;
  onCameraError: (msg: string) => void;
}

function formatDurationClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function formatDurationWords(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem} sec`;
  return rem > 0 ? `${m} min ${rem} sec` : `${m} min`;
}

export default function ListingStep4Photos({
  form,
  photoItems,
  videoState,
  photoError,
  videoError,
  onPickPhotos,
  onRetryPhoto,
  onDeletePhoto,
  onMakeCover,
  onMovePhoto,
  onPickVideo,
  onRemoveVideo,
  onCameraError,
}: Props) {
  const [sliderIdx, setSliderIdx] = useState(0);
  const [inspectPhotoId, setInspectPhotoId] = useState<string | null>(null);
  const [addMoreSheetOpen, setAddMoreSheetOpen] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  useBodyScrollLock(addMoreSheetOpen || videoModalOpen || inspectPhotoId !== null);

  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const cameraPhotoRef = useRef<HTMLInputElement | null>(null);
  const galleryPhotoRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoRef = useRef<HTMLInputElement | null>(null);
  const galleryVideoRef = useRef<HTMLInputElement | null>(null);

  const touchStartX = useRef<number | null>(null);

  const uploadedPhotos = photoItems.filter((p) => p.status === "done" && p.uploadedUrl);
  const safeSliderIdx = Math.min(sliderIdx, Math.max(0, photoItems.length - 1));
  const currentSlide = photoItems[safeSliderIdx];
  const inspectedItem = photoItems.find((p) => p.localId === inspectPhotoId) || null;

  const targetBhk = isBedroomLockedType(form.propertyType) ? 1 : form.bhk || 2;
  const cheerTarget = targetBhk + 3;
  const bhkLabelText = isBedroomLockedType(form.propertyType)
    ? form.propertyType === "1 RK / Studio"
      ? "1 RK"
      : form.propertyType === "Single Room"
      ? "1 Room"
      : "PG"
    : `${targetBhk} BHK`;

  const triggerPhotoCamera = () => {
    cameraPhotoRef.current?.click();
  };

  const triggerVideoCamera = () => {
    setVideoModalOpen(false);
    cameraVideoRef.current?.click();
  };

  return (
    <div className="space-y-4">
      {/* Hidden inputs */}
      <input
        ref={cameraPhotoRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          onPickPhotos(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={galleryPhotoRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          onPickPhotos(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraVideoRef}
        type="file"
        accept="video/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          onPickVideo(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={galleryVideoRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/*"
        className="hidden"
        onChange={(e) => {
          onPickVideo(e.target.files);
          e.target.value = "";
        }}
      />

      {/* If 0 photos: Tip box + Empty dashed upload box */}
      {photoItems.length === 0 ? (
        <div className="space-y-4">
          <div className="rounded-[14px] bg-[#FFF8EA] border-[1.5px] border-[#F1D9A8] px-3.5 py-3 flex items-start gap-2.5">
            <span className="text-[18px] leading-none shrink-0 mt-0.5">✨</span>
            <p className="text-[14px] leading-[20px] text-[#485051]">
              <strong className="font-extrabold text-[#262A2B]">Show every room.</strong> Photos
              help renters choose your property first and build trust.
            </p>
          </div>

          <div
            className={`min-h-[251px] bg-white rounded-[20px] px-4 py-6 flex flex-col items-center justify-center text-center transition ${
              photoError ? "border-2 border-solid border-[#B3261E]" : "border-2 border-dashed border-[#E5C9B0]"
            }`}
          >
            <div className="w-[64px] h-[64px] rounded-[16px] bg-[#EAF6F7] flex items-center justify-center mb-3.5">
              <img src="/ui-icons/07/icon-upload-28.svg" alt="" width={28} height={28} />
            </div>
            <h3 className="text-[18px] font-extrabold text-[#262A2B]">Add photos of your home</h3>
            <p className="text-[13.5px] text-[#7A6155] mt-1 mb-5">Up to 15 photos</p>

            <div className="grid grid-cols-2 gap-2 w-full">
              <button
                type="button"
                onClick={triggerPhotoCamera}
                className="h-[56px] rounded-[14px] bg-[#262A2B] text-white text-[16px] font-extrabold inline-flex items-center justify-center gap-[10px] cursor-pointer"
              >
                <span className="text-[20px] leading-none">📷</span>
                <span>Take photo</span>
              </button>
              <button
                type="button"
                onClick={() => galleryPhotoRef.current?.click()}
                className="h-[56px] rounded-[14px] bg-white border-[1.5px] border-[#262A2B] text-[#262A2B] text-[16px] font-extrabold inline-flex items-center justify-center gap-[10px] cursor-pointer"
              >
                <span className="text-[20px] leading-none">🖼️</span>
                <span>Gallery</span>
              </button>
            </div>
          </div>

          {photoError && (
            <p className="flex items-start gap-1.5 text-[13.5px] font-bold leading-[18px] text-[#B3261E]">
              <img src="/ui-icons/07/icon-error-alert-15.svg" alt="" width={15} height={15} className="mt-[1px] shrink-0" />
              <span>{photoError}</span>
            </p>
          )}
        </div>
      ) : (
        /* 1+ Photos: Top Cover Slider + Your photos 3-col grid */
        <div className="space-y-4">
          {/* Slider */}
          <div
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const start = touchStartX.current;
              const end = e.changedTouches[0]?.clientX ?? null;
              if (start !== null && end !== null && Math.abs(end - start) > 36) {
                if (end < start) setSliderIdx((i) => Math.min(photoItems.length - 1, i + 1));
                else setSliderIdx((i) => Math.max(0, i - 1));
              }
              touchStartX.current = null;
            }}
            className="relative h-[222px] rounded-[20px] overflow-hidden bg-[#D5E7E9]"
          >
            {currentSlide && (
              <img
                src={currentSlide.uploadedUrl || currentSlide.previewUrl}
                alt={`Property photo ${safeSliderIdx + 1}`}
                className="w-full h-full object-cover"
              />
            )}

            {safeSliderIdx === 0 && (
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-[12px] bg-[#51A7B0] text-white text-[13px] font-extrabold">
                ☆ Cover photo
              </span>
            )}

            <span className="absolute top-3 right-3 px-2.5 py-1 rounded-[12px] bg-[rgba(44,29,24,0.65)] text-white text-[12px] font-extrabold">
              {safeSliderIdx + 1} / {photoItems.length}
            </span>

            {photoItems.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() => setSliderIdx((i) => (i > 0 ? i - 1 : photoItems.length - 1))}
                  className="absolute left-[10px] top-1/2 -translate-y-1/2 w-[34px] h-[34px] rounded-full bg-white/95 shadow-md flex items-center justify-center cursor-pointer"
                >
                  <img src="/ui-icons/07/icon-chevron-left-18.svg" alt="" width={18} height={18} />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => setSliderIdx((i) => (i + 1) % photoItems.length)}
                  className="absolute right-[10px] top-1/2 -translate-y-1/2 w-[34px] h-[34px] rounded-full bg-white/95 shadow-md flex items-center justify-center cursor-pointer"
                >
                  <img src="/ui-icons/07/icon-chevron-right-18.svg" alt="" width={18} height={18} />
                </button>
              </>
            )}

            {photoItems.length > 1 && (
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-[5px]">
                {photoItems.map((item, idx) => (
                  <button
                    key={item.localId}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setSliderIdx(idx)}
                    className={`h-[6px] rounded-full transition-all cursor-pointer ${
                      idx === safeSliderIdx ? "w-[18px] bg-[#51A7B0]" : "w-[6px] bg-white/80"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Your photos grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[15px] font-bold text-[#262A2B]">Your photos</h3>
              <span className="text-[14px] text-[#7A6155] font-semibold">
                {photoItems.length} of 15
              </span>
            </div>

            <div className="grid grid-cols-3 gap-[9px]">
              {photoItems.map((item, idx) => (
                <div
                  key={item.localId}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null && dragIdx !== idx) {
                      onMovePhoto(dragIdx, idx);
                    }
                    setDragIdx(null);
                  }}
                  onClick={() => {
                    if (item.status === "done") setInspectPhotoId(item.localId);
                  }}
                  className={`relative h-[112px] rounded-[14px] overflow-hidden cursor-pointer bg-[#D5E7E9] ${
                    item.status === "error" ? "border-2 border-[#B3261E]" : ""
                  }`}
                >
                  <img
                    src={item.uploadedUrl || item.previewUrl}
                    alt={`Photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />

                  {idx === 0 && item.status === "done" && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-[8px] bg-[#51A7B0] text-white text-[10.5px] font-extrabold">
                      ★ Cover
                    </span>
                  )}

                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeletePhoto(item.localId);
                    }}
                    className="absolute top-[6px] right-[6px] w-[24px] h-[24px] rounded-full bg-white shadow flex items-center justify-center cursor-pointer"
                  >
                    <img src="/ui-icons/07/icon-close-x-14.svg" alt="" width={14} height={14} />
                  </button>

                  {item.status === "uploading" && (
                    <div className="absolute inset-0 bg-[rgba(44,29,24,0.58)] flex flex-col items-center justify-center px-2">
                      <span className="text-white text-[13px] font-extrabold mb-1.5">
                        {item.progress}%
                      </span>
                      <div className="w-full h-[5px] rounded-full bg-white/30 overflow-hidden">
                        <div
                          className="h-full bg-[#343434] transition-all"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {item.status === "error" && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        onRetryPhoto(item.localId);
                      }}
                      className="absolute inset-0 bg-[rgba(44,29,24,0.72)] flex flex-col items-center justify-center text-center px-1.5 gap-1.5"
                    >
                      <span className="text-[11px] font-bold text-white">Didn&apos;t upload</span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] bg-white text-[#262A2B] text-[11px] font-extrabold">
                        <img src="/ui-icons/07/icon-retry-14.svg" alt="" width={12} height={12} />
                        Retry
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {photoItems.length < 15 && (
                <button
                  type="button"
                  onClick={() => setAddMoreSheetOpen(true)}
                  className="h-[112px] rounded-[14px] border-2 border-dashed border-[#E5C9B0] bg-white flex flex-col items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="text-[22px] font-bold text-[#51A7B0] leading-none">+</span>
                  <span className="text-[13px] font-extrabold text-[#262A2B]">Add more</span>
                </button>
              )}
            </div>

            {photoError && (
              <p className="mt-2 flex items-start gap-1.5 text-[13.5px] font-bold leading-[18px] text-[#B3261E]">
                <img src="/ui-icons/07/icon-error-alert-15.svg" alt="" width={15} height={15} className="mt-[1px] shrink-0" />
                <span>{photoError}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Video Tour Card (21px below upload box / grid) */}
      <div className="pt-1">
        {videoState.status === "idle" || videoState.status === "error" ? (
          <>
            <button
              type="button"
              onClick={() => setVideoModalOpen(true)}
              className="w-full h-[74px] px-3.5 rounded-[16px] bg-[#FFFCF8] border-2 border-dashed border-[#EAD9C6] flex items-center gap-3 text-left cursor-pointer"
            >
              <div className="w-[46px] h-[46px] rounded-[12px] bg-[#EAF6F7] flex items-center justify-center text-[22px] shrink-0">
                🎥
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[16px] font-bold text-[#262A2B]">Add a video tour</p>
                <p className="text-[13.5px] text-[#7A6155]">Optional · up to 2 min</p>
              </div>
              <img src="/ui-icons/07/icon-chevron-right-18.svg" alt="" width={18} height={18} />
            </button>
            {videoError && (
              <p className="mt-2 flex items-start gap-1.5 text-[13.5px] font-bold leading-[18px] text-[#B3261E]">
                <img src="/ui-icons/07/icon-error-alert-15.svg" alt="" width={15} height={15} className="mt-[1px] shrink-0" />
                <span>{videoError}</span>
              </p>
            )}
          </>
        ) : (
          <div className="rounded-[16px] bg-white border border-[#CCE2E5] p-3 flex items-center gap-3">
            <div className="relative w-[110px] h-[64px] rounded-[10px] bg-[#262A2B] overflow-hidden shrink-0 flex items-center justify-center">
              {videoState.previewUrl && (
                <video
                  src={videoState.previewUrl}
                  muted
                  playsInline
                  className="w-full h-full object-cover opacity-80"
                />
              )}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                <span className="text-[18px] leading-none">▶</span>
                {videoState.durationSec > 0 && (
                  <span className="text-[11px] font-extrabold mt-0.5">
                    {formatDurationClock(videoState.durationSec)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-extrabold text-[#262A2B]">🎥 Video tour</p>
              {videoState.status === "uploading" ? (
                <div className="mt-1.5 space-y-1">
                  <p className="text-[12.5px] font-semibold text-[#7A6155]">
                    Uploading {videoState.progress}%
                  </p>
                  <div className="w-full h-[6px] rounded-full bg-[#E9DCCB] overflow-hidden">
                    <div
                      className="h-full bg-[#343434] transition-all"
                      style={{ width: `${videoState.progress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[13px] font-semibold text-[#343434] mt-0.5">
                  Added · {formatDurationWords(videoState.durationSec)}
                </p>
              )}
            </div>

            <button
              type="button"
              aria-label="Remove video"
              onClick={onRemoveVideo}
              className="w-[30px] h-[30px] rounded-full bg-[#F3ECE3] border border-[#CCE2E5] flex items-center justify-center shrink-0 ml-1 cursor-pointer"
            >
              <img src="/ui-icons/07/icon-close-x-14.svg" alt="" width={14} height={14} />
            </button>
          </div>
        )}
      </div>

      {/* Cheer message tip */}
      {uploadedPhotos.length > 0 && (
        <div
          className={`rounded-[14px] border px-3.5 py-3 text-[15px] leading-[21px] ${
            uploadedPhotos.length >= cheerTarget
              ? "bg-[#EAF4EE] border-[#BFDCCB] text-[#343434]"
              : "bg-[#FFF8E6] border-[#F1D9A8] text-[#485051]"
          }`}
        >
          {uploadedPhotos.length >= cheerTarget ? (
            <p>
              <strong className="font-extrabold">🎉 Well done!</strong> Your {bhkLabelText} looks
              complete to renters.
            </p>
          ) : (
            <p>
              <strong className="font-extrabold text-[#262A2B]">👏 Nice work!</strong>{" "}
              {uploadedPhotos.length} photos added. Add {cheerTarget - uploadedPhotos.length} more
              to show your full {bhkLabelText}.
            </p>
          )}
        </div>
      )}

      {/* Inspect / Make cover / Delete Photo Modal */}
      {mounted && inspectedItem && createPortal(
        <div
          onClick={() => setInspectPhotoId(null)}
          className="fixed inset-0 z-[999999] min-h-[100dvh] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] bg-white rounded-[20px] p-4 shadow-2xl space-y-3"
          >
            <div className="flex justify-end">
              <button
                type="button"
                aria-label="Close"
                onClick={() => setInspectPhotoId(null)}
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
              >
                <img src="/ui-icons/07/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>
            <img
              src={inspectedItem.uploadedUrl || inspectedItem.previewUrl}
              alt="Preview"
              className="w-full h-[220px] object-cover rounded-[14px]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onDeletePhoto(inspectedItem.localId);
                  setInspectPhotoId(null);
                }}
                className="h-[48px] rounded-[14px] bg-white border-[1.5px] border-[#CCE2E5] text-[#262A2B] text-[14.5px] font-extrabold cursor-pointer"
              >
                🗑️ Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  onMakeCover(inspectedItem.localId);
                  setSliderIdx(0);
                  setInspectPhotoId(null);
                }}
                className="h-[48px] rounded-[14px] bg-[#343434] text-white text-[14.5px] font-extrabold cursor-pointer"
              >
                ⭐ Make cover
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Add More Photos Modal */}
      {mounted && addMoreSheetOpen && createPortal(
        <div
          onClick={() => setAddMoreSheetOpen(false)}
          className="fixed inset-0 z-[999999] min-h-[100dvh] bg-black/80 backdrop-blur-md flex items-center justify-center p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[350px] bg-white rounded-[20px] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold text-[#262A2B]">Add more photos</h3>
              <button
                type="button"
                onClick={() => setAddMoreSheetOpen(false)}
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
              >
                <img src="/ui-icons/07/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setAddMoreSheetOpen(false);
                  triggerPhotoCamera();
                }}
                className="h-[100px] rounded-[16px] border-[1.5px] border-[#CCE2E5] flex flex-col items-center justify-center gap-2 cursor-pointer"
              >
                <span className="text-[30px] leading-none">📷</span>
                <span className="text-[15px] font-extrabold text-[#262A2B]">Take photo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddMoreSheetOpen(false);
                  galleryPhotoRef.current?.click();
                }}
                className="h-[100px] rounded-[16px] border-[1.5px] border-[#CCE2E5] flex flex-col items-center justify-center gap-2 cursor-pointer"
              >
                <span className="text-[30px] leading-none">🖼️</span>
                <span className="text-[15px] font-extrabold text-[#262A2B]">Gallery</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Add a Video Tour Modal */}
      {mounted && videoModalOpen && createPortal(
        <div
          onClick={() => setVideoModalOpen(false)}
          className="fixed inset-0 z-[999999] min-h-[100dvh] bg-black/80 backdrop-blur-md flex items-center justify-center p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[350px] bg-white rounded-[20px] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold text-[#262A2B]">🎥 Add a video tour</h3>
              <button
                type="button"
                onClick={() => setVideoModalOpen(false)}
                aria-label="Close"
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
              >
                <img src="/ui-icons/07/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={triggerVideoCamera}
                className="h-[100px] rounded-[16px] border-[1.5px] border-[#CCE2E5] flex flex-col items-center justify-center gap-2 cursor-pointer"
              >
                <span className="text-[30px] leading-none">🎥</span>
                <span className="text-[15px] font-extrabold text-[#262A2B]">Record now</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setVideoModalOpen(false);
                  galleryVideoRef.current?.click();
                }}
                className="h-[100px] rounded-[16px] border-[1.5px] border-[#CCE2E5] flex flex-col items-center justify-center gap-2 cursor-pointer"
              >
                <span className="text-[30px] leading-none">🖼️</span>
                <span className="text-[15px] font-extrabold text-[#262A2B]">Gallery</span>
              </button>
            </div>

            <p className="text-[13px] text-[#7A6155] text-center">Up to 2 min · up to 100 MB</p>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
