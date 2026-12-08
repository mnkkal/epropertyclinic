"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react";
import {
  GOOD_PHOTO_MIN_HEIGHT,
  GOOD_PHOTO_MIN_WIDTH,
  photoResolutionVerdict,
  type PhotoVerdict,
} from "@/lib/listing-moderation";

interface PhotoMeta {
  width: number;
  height: number;
}

/**
 * The listing's submitted photographs, with a full-screen preview.
 *
 * Photo dimensions are read from the images the browser has already decoded —
 * a measured fact — and only ever turned into a verdict through the fixed
 * thresholds in `listing-moderation`. Nothing here guesses at blur, lighting or
 * subject matter, and no image-analysis service is involved: a moderator is
 * told the resolution and, where it is unambiguous, whether that resolution is
 * good enough. Everything else is their judgement to make.
 */
export default function PhotoGallery({ images }: { images: string[] }) {
  const photos = images.filter((url) => typeof url === "string" && url.trim().length > 0);
  const [meta, setMeta] = useState<Record<number, PhotoMeta>>({});
  const [broken, setBroken] = useState<Record<number, boolean>>({});
  const [loaded, setLoaded] = useState<Record<number, boolean>>({});
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const recordMeta = useCallback((index: number, width: number, height: number) => {
    setLoaded((prev) => (prev[index] ? prev : { ...prev, [index]: true }));
    if (!width || !height) return;
    setMeta((prev) => (prev[index] ? prev : { ...prev, [index]: { width, height } }));
  }, []);

  const markBroken = useCallback((index: number) => {
    setBroken((prev) => ({ ...prev, [index]: true }));
    setLoaded((prev) => ({ ...prev, [index]: true }));
  }, []);

  if (photos.length === 0) {
    return (
      <div className="flex items-center gap-3 p-4 rounded-2xl bg-[#EAF6F7] border border-[#B8DCE0]">
        <ImageOff size={18} className="text-[#2B6E76] shrink-0" aria-hidden="true" />
        <p className="text-[12px] font-bold text-[#2B6E76]">
          No photographs were submitted with this listing.
        </p>
      </div>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 list-none">
        {photos.map((url, index) => {
          const dimensions = meta[index];
          const verdict = photoResolutionVerdict(dimensions?.width, dimensions?.height);
          return (
            <li key={`${url}-${index}`}>
              <button
                type="button"
                onClick={() => setLightboxIndex(index)}
                className="group w-full text-left rounded-2xl overflow-hidden border border-[#CCE2E5] bg-[#EFF7F8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0] focus-visible:ring-offset-2"
                aria-label={`Open photo ${index + 1} of ${photos.length} full screen`}
              >
                <span className="relative block aspect-[4/3] bg-[#E2F1F3]">
                  {broken[index] ? (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[#2B6E76]">
                      <ImageOff size={18} aria-hidden="true" />
                      <span className="text-[10px] font-bold">Image unavailable</span>
                    </span>
                  ) : (
                    <>
                      {!loaded[index] && (
                        <span
                          className="absolute inset-0 animate-pulse bg-[#D5E7E9]"
                          aria-hidden="true"
                        />
                      )}
                      <Image
                        src={url}
                        alt={`Submitted property photograph ${index + 1}`}
                        fill
                        loading="lazy"
                        sizes="(max-width: 640px) 45vw, 220px"
                        className="object-cover transition duration-200 group-hover:scale-[1.03]"
                        onLoad={(event) =>
                          recordMeta(
                            index,
                            event.currentTarget.naturalWidth,
                            event.currentTarget.naturalHeight
                          )
                        }
                        onError={() => markBroken(index)}
                      />
                    </>
                  )}
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-[#262A2B]/75 text-white text-[10px] font-black">
                    {index + 1}
                  </span>
                </span>
                <span className="flex items-center justify-between gap-2 px-2.5 py-2 bg-white">
                  <span className="text-[10px] font-bold text-[#616D6E] tabular-nums">
                    {dimensions ? `${dimensions.width} × ${dimensions.height}` : "—"}
                  </span>
                  <QualityTag verdict={verdict} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-[11px] font-semibold text-[#616D6E] leading-relaxed">
        Resolution is measured from the image itself. &ldquo;Good Quality&rdquo; means at least{" "}
        {GOOD_PHOTO_MIN_WIDTH} × {GOOD_PHOTO_MIN_HEIGHT} pixels — it is not a judgement of
        sharpness, lighting or subject.
      </p>

      {lightboxIndex !== null && (
        <PhotoLightbox
          photos={photos}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </>
  );
}

function QualityTag({ verdict }: { verdict: PhotoVerdict }) {
  if (verdict === "good") {
    return (
      <span className="px-1.5 py-0.5 rounded-md bg-[#EAF6F7] text-[#222626] border border-[#A8D6DB] text-[10px] font-black">
        Good Quality
      </span>
    );
  }
  if (verdict === "low") {
    return (
      <span className="px-1.5 py-0.5 rounded-md bg-[#EFF7F8] text-[#925408] border border-[#B8DCE0] text-[10px] font-black">
        Low Resolution
      </span>
    );
  }
  return null;
}

/**
 * Full-screen photo preview.
 *
 * Rendered above the audit panel, it takes focus on open, keeps Tab inside
 * itself while it is up, and returns focus to the thumbnail on close, so the
 * panel underneath is never silently operable from the keyboard.
 */
function PhotoLightbox({
  photos,
  index,
  onIndexChange,
  onClose,
}: {
  photos: string[];
  index: number;
  onIndexChange: (next: number) => void;
  onClose: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const total = photos.length;
  const goPrev = useCallback(() => onIndexChange((index - 1 + total) % total), [index, total, onIndexChange]);
  const goNext = useCallback(() => onIndexChange((index + 1) % total), [index, total, onIndexChange]);

  useEffect(() => {
    setStatus("loading");
  }, [index]);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => restoreFocusRef.current?.focus?.();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key === "ArrowLeft" && total > 1) {
        event.preventDefault();
        goPrev();
        return;
      }
      if (event.key === "ArrowRight" && total > 1) {
        event.preventDefault();
        goNext();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = containerRef.current?.querySelectorAll<HTMLElement>(
        "button:not([disabled])"
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    // Capture phase so the audit panel's own Escape handler does not also fire
    // and close everything at once.
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [goNext, goPrev, onClose, total]);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Property photograph ${index + 1} of ${total}`}
      className="fixed inset-0 z-[70] bg-[#1A0F0B]/95 flex flex-col"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
        <p className="text-xs font-black tabular-nums">
          Photo {index + 1} of {total}
        </p>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Close photo preview"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2 pb-4">
        {total > 1 && (
          <button
            type="button"
            onClick={goPrev}
            className="absolute left-2 sm:left-5 z-10 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Previous photo"
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
        )}

        <div className="relative w-full h-full max-w-5xl">
          {status === "loading" && (
            <p className="absolute inset-0 flex items-center justify-center text-white/80 text-xs font-bold">
              Loading photo…
            </p>
          )}
          {status === "error" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/85">
              <ImageOff size={30} aria-hidden="true" />
              <p className="text-xs font-bold">This photo could not be loaded.</p>
            </div>
          ) : (
            <Image
              key={photos[index]}
              src={photos[index]}
              alt={`Submitted property photograph ${index + 1}`}
              fill
              sizes="100vw"
              // `contain` keeps the original aspect ratio: a moderator judging a
              // photograph must see it uncropped and unstretched.
              className="object-contain"
              onLoad={() => setStatus("ready")}
              onError={() => setStatus("error")}
            />
          )}
        </div>

        {total > 1 && (
          <button
            type="button"
            onClick={goNext}
            className="absolute right-2 sm:right-5 z-10 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Next photo"
          >
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
