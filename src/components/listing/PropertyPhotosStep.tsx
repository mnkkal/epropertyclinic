"use client";

import { compressImage } from "@/lib/image-compression";
import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Bath,
  BedDouble,
  Camera,
  Check,
  CheckCircle,
  ChevronDown,
  CircleAlert,
  CookingPot,
  EllipsisVertical,
  Fence,
  LoaderCircle,
  Plus,
  Replace,
  Sofa,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_FILE_BYTES,
  MAX_PHOTO_COUNT,
  MAX_TOTAL_PHOTOS_BYTES,
  formatBytes,
} from "@/lib/upload-limits";

/**
 * Step 3 of the "List your property" wizard.
 *
 * Photos are grouped into one card per room so an owner can see, at a glance,
 * which rooms a tenant will and will not be shown. The grouping is presentation
 * only: the listing payload is still the flat `images: string[]` the API has
 * always received, cover photo first (see `usePropertyPhotos`).
 */

export const ROOM_CATEGORIES = [
  { key: "bedroom", label: "Bedroom", Icon: BedDouble, optional: false },
  { key: "kitchen", label: "Kitchen", Icon: CookingPot, optional: false },
  { key: "bathroom", label: "Bathroom", Icon: Bath, optional: false },
  { key: "living-room", label: "Living Room", Icon: Sofa, optional: false },
  { key: "balcony", label: "Balcony / Terrace", Icon: Fence, optional: true },
] as const;

export type RoomKey = (typeof ROOM_CATEGORIES)[number]["key"];

/** `null` means "uploaded straight into the Cover card", so it has no room. */
type PhotoSlot = RoomKey | null;

type PhotoStatus = "uploading" | "uploaded" | "failed";

interface RoomPhoto {
  id: string;
  slot: PhotoSlot;
  status: PhotoStatus;
  /** Local object URL, shown instantly and revoked the moment it is not needed. */
  previewUrl: string | null;
  /** The stored URL, set only once the upload genuinely succeeded. */
  url: string | null;
  bytes: number;
  /** `name|size|lastModified` - lets a repeated tap on the same file be ignored. */
  signature: string;
  error: string | null;
}

/** A file rejected before it was ever queued (wrong type, too big, over a limit). */
interface SlotError {
  message: string;
  hint?: string;
}

/** Key used for the Cover card in the per-slot error map. */
const COVER_SLOT_KEY = "__cover__";

/** Uploads run a few at a time so a full room set never floods the network. */
const MAX_CONCURRENT_UPLOADS = 3;

const UNSUPPORTED_TYPE_MESSAGE =
  "This file type isn’t supported. Choose a JPG, PNG, or WebP photo.";
const TOO_LARGE_MESSAGE = "This photo is too large. Choose a smaller photo.";
const UPLOAD_FAILED_MESSAGE = "Photo upload failed. Check your connection and try again.";

function slotKey(slot: PhotoSlot): string {
  return slot ?? COVER_SLOT_KEY;
}

function newPhotoId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function fileSignature(file: File): string {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

/**
 * The BHK badge always mirrors what was chosen on the Specifications step.
 * A Single Room listing and an unreadable value both return `null`, so the
 * badge is hidden rather than showing a configuration the owner never picked.
 */
export function bhkBadgeLabel(propertyType: string, bhk: string): string | null {
  if (propertyType === "Single Room") return null;
  const rooms = parseInt(bhk, 10);
  if (!Number.isFinite(rooms) || rooms <= 0) return null;
  return rooms >= 5 ? "5+ BHK" : `${rooms} BHK`;
}

export interface PropertyPhotosController {
  photos: RoomPhoto[];
  coverPhoto: RoomPhoto | null;
  slotErrors: Record<string, SlotError | undefined>;
  /** True while at least one photo is still on the wire. */
  isUploading: boolean;
  /** True when a photo failed and was neither retried nor removed. */
  hasFailures: boolean;
  uploadedCount: number;
  openMenu: string | null;
  /** Accepts a functional updater so a toggle reads the freshest open menu. */
  setOpenMenu: React.Dispatch<React.SetStateAction<string | null>>;
  pickFiles: (slot: PhotoSlot, replaceId?: string) => void;
  retryPhoto: (id: string) => void;
  removePhoto: (id: string) => void;
  setCover: (id: string) => void;
  fileInputProps: {
    ref: React.RefObject<HTMLInputElement | null>;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    accept: string;
  };
}

/**
 * Owns every piece of photo state for step 3.
 *
 * It lives in the wizard page rather than in the step component so that
 * thumbnails, upload progress and the cover choice all survive a trip to
 * Pricing and back - the step itself is unmounted while another step is shown.
 */
export function usePropertyPhotos(options: {
  /**
   * Uploads one file and resolves with its stored URL. On failure it rejects;
   * only a rejection whose error carries `ownerSafe === true` has its message
   * shown to the owner (see `UploadError` in the wizard page).
   */
  uploadPhoto: (file: File) => Promise<string>;
  /** Called whenever the listing's image list changes. Cover photo is first. */
  onImagesChange: (images: string[]) => void;
}): PropertyPhotosController {
  const { uploadPhoto, onImagesChange } = options;

  const [photos, setPhotos] = useState<RoomPhoto[]>([]);
  const [coverId, setCoverId] = useState<string | null>(null);
  const [slotErrors, setSlotErrors] = useState<Record<string, SlotError | undefined>>({});
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  // Latest callbacks, so a queue worker started earlier never calls a stale one.
  const uploadPhotoRef = useRef(uploadPhoto);
  uploadPhotoRef.current = uploadPhoto;
  const onImagesChangeRef = useRef(onImagesChange);
  onImagesChangeRef.current = onImagesChange;

  /**
   * The authoritative photo list.
   *
   * Selecting and uploading have real side effects (object URLs, queue pushes),
   * and React double-invokes a state updater in development to check purity -
   * which would queue every file twice. So every mutation is computed from this
   * ref and committed as a plain value, never from inside an updater.
   */
  const photosRef = useRef<RoomPhoto[]>([]);
  /** Files are kept out of React state - they are only needed to (re)upload. */
  const filesRef = useRef<Map<string, File>>(new Map());
  const queueRef = useRef<string[]>([]);
  const activeUploadsRef = useRef(0);
  /** Every object URL handed to the DOM, so none is leaked on unmount. */
  const previewsRef = useRef<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingPickRef = useRef<{ slot: PhotoSlot; replaceId?: string }>({ slot: null });
  const lastEmittedRef = useRef<string>("");

  function releasePreview(url: string | null) {
    if (!url) return;
    if (previewsRef.current.delete(url)) URL.revokeObjectURL(url);
  }

  function commitPhotos(next: RoomPhoto[]) {
    photosRef.current = next;
    setPhotos(next);
  }

  function patchPhoto(id: string, patch: Partial<RoomPhoto>) {
    commitPhotos(photosRef.current.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  // Drop every outstanding object URL when the wizard goes away.
  useEffect(() => {
    const previews = previewsRef.current;
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
      previews.clear();
    };
  }, []);

  const uploadedPhotos = useMemo(
    () => photos.filter((p) => p.status === "uploaded" && p.url),
    [photos]
  );

  /**
   * The cover is resolved through the uploaded list on every read, so a removed
   * or still-failing cover can never leave a dangling reference behind: the
   * first successfully uploaded photo simply takes over.
   */
  const coverPhoto = uploadedPhotos.find((p) => p.id === coverId) ?? uploadedPhotos[0] ?? null;

  const images = useMemo(() => {
    if (!coverPhoto) return [] as string[];
    return [
      coverPhoto.url as string,
      ...uploadedPhotos.filter((p) => p.id !== coverPhoto.id).map((p) => p.url as string),
    ];
  }, [uploadedPhotos, coverPhoto]);

  // Publish the flat, cover-first list the listing payload has always used.
  useEffect(() => {
    const fingerprint = images.join(" ");
    if (fingerprint === lastEmittedRef.current) return;
    lastEmittedRef.current = fingerprint;
    onImagesChangeRef.current(images);
  }, [images]);

  // -- UPLOAD QUEUE ---------------------------------------------------------
  // `function` declarations (not consts) so `runUpload` can call `pumpQueue`.

  function pumpQueue() {
    while (activeUploadsRef.current < MAX_CONCURRENT_UPLOADS && queueRef.current.length > 0) {
      const id = queueRef.current.shift() as string;
      const file = filesRef.current.get(id);
      if (!file) continue;
      activeUploadsRef.current += 1;
      void runUpload(id, file);
    }
  }

  async function runUpload(id: string, file: File) {
    try {
      const url = await uploadPhotoRef.current(file);
      // The photo may have been removed while its request was in flight; then
      // there is nothing to mark as uploaded.
      const current = photosRef.current.find((p) => p.id === id);
      if (current) {
        releasePreview(current.previewUrl);
        patchPhoto(id, { status: "uploaded", url, previewUrl: null, error: null });
      }
      filesRef.current.delete(id);
    } catch (err) {
      // Only a message the uploader marked owner-safe is shown. Raw runtime
      // text ("Failed to fetch") falls back to the plain connection wording.
      const safe =
        err instanceof Error && (err as { ownerSafe?: boolean }).ownerSafe && err.message
          ? err.message
          : UPLOAD_FAILED_MESSAGE;
      patchPhoto(id, { status: "failed", url: null, error: safe });
    } finally {
      activeUploadsRef.current -= 1;
      pumpQueue();
    }
  }

  function enqueue(id: string, file: File) {
    filesRef.current.set(id, file);
    queueRef.current.push(id);
    pumpQueue();
  }

  // -- SELECTION & VALIDATION -----------------------------------------------

  /** Mirrors the server's own limits so a doomed upload is never even started. */
  function validateFile(file: File, countSoFar: number, bytesSoFar: number): SlotError | null {
    if (file.type && !ALLOWED_IMAGE_MIME_TYPES.includes(file.type.toLowerCase())) {
      return { message: UNSUPPORTED_TYPE_MESSAGE };
    }
    if (file.size > MAX_FILE_BYTES) {
      return {
        message: TOO_LARGE_MESSAGE,
        hint: `Each photo must be under ${formatBytes(MAX_FILE_BYTES)}.`,
      };
    }
    if (countSoFar + 1 > MAX_PHOTO_COUNT) {
      return {
        message: `You can attach up to ${MAX_PHOTO_COUNT} photos on one listing.`,
        hint: "Remove a photo to make room for another.",
      };
    }
    if (bytesSoFar + file.size > MAX_TOTAL_PHOTOS_BYTES) {
      return {
        message: "Adding this photo would go over the total size limit for one listing.",
        hint: `All photos together must stay under ${formatBytes(MAX_TOTAL_PHOTOS_BYTES)}.`,
      };
    }
    return null;
  }

  function pickFiles(slot: PhotoSlot, replaceId?: string) {
    setOpenMenu(null);
    pendingPickRef.current = { slot, replaceId };
    inputRef.current?.click();
  }

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const { slot, replaceId } = pendingPickRef.current;
    const rawSelected = Array.from(input.files || []);
    input.value = "";
    if (rawSelected.length === 0) return;

    // Client-side image compression (Handover §15/§16)
    const selected = await Promise.all(
      rawSelected.map((f) => compressImage(f, { maxDimension: 1600, quality: 0.8, maxSizeBytes: 500 * 1024 }))
    );

    // The Cover card holds exactly one photo, so a multi-select there would
    // leave the extras in the listing with no card to manage them from.
    const files = slot === null ? selected.slice(0, 1) : selected;

    const key = slotKey(slot);
    let rejection: SlotError | null = null;

    // Budgets are measured against everything that is not being replaced.
    const kept = photosRef.current.filter((p) => p.id !== replaceId);
    let count = kept.length;
    let bytes = kept.reduce((sum, p) => sum + p.bytes, 0);

    const next = [...photosRef.current];
    let replaceTarget = replaceId;
    const queued: Array<{ id: string; file: File }> = [];

    for (const file of files) {
      const problem = validateFile(file, count, bytes);
      if (problem) {
        // Keep the first problem - one clear message beats a stack of them.
        if (!rejection) rejection = problem;
        continue;
      }

      const signature = fileSignature(file);
      const duplicate = next.some(
        (p) =>
          p.id !== replaceTarget &&
          p.slot === slot &&
          p.signature === signature &&
          p.status !== "failed"
      );
      // A double tap on the same file must not upload it twice.
      if (duplicate) continue;

      const previewUrl = URL.createObjectURL(file);
      previewsRef.current.add(previewUrl);

      if (replaceTarget) {
        // Replacing in place keeps the photo's identity, so a cover pointing
        // at it stays valid and the new photo lands in the same room card.
        const index = next.findIndex((p) => p.id === replaceTarget);
        if (index !== -1) {
          releasePreview(next[index].previewUrl);
          filesRef.current.delete(next[index].id);
          next[index] = {
            ...next[index],
            slot,
            status: "uploading",
            previewUrl,
            url: null,
            bytes: file.size,
            signature,
            error: null,
          };
          queued.push({ id: next[index].id, file });
        }
        replaceTarget = undefined;
      } else {
        const photo: RoomPhoto = {
          id: newPhotoId(),
          slot,
          status: "uploading",
          previewUrl,
          url: null,
          bytes: file.size,
          signature,
          error: null,
        };
        next.push(photo);
        queued.push({ id: photo.id, file });
        // A photo uploaded from the Cover card is meant to become the cover.
        if (slot === null) setCoverId(photo.id);
      }

      count += 1;
      bytes += file.size;
    }

    setSlotErrors((errs) => ({ ...errs, [key]: rejection ?? undefined }));
    commitPhotos(next);
    queued.forEach(({ id, file }) => enqueue(id, file));
  }

  // -- PHOTO ACTIONS --------------------------------------------------------

  function retryPhoto(id: string) {
    setOpenMenu(null);
    const file = filesRef.current.get(id);
    if (!file) return;
    // Only this photo is re-sent; everything already stored is left alone.
    patchPhoto(id, { status: "uploading", error: null });
    queueRef.current.push(id);
    pumpQueue();
  }

  function removePhoto(id: string) {
    setOpenMenu(null);
    // A queued photo must not start uploading after it has been removed.
    queueRef.current = queueRef.current.filter((queuedId) => queuedId !== id);
    filesRef.current.delete(id);
    const target = photosRef.current.find((p) => p.id === id);
    if (target) releasePreview(target.previewUrl);
    commitPhotos(photosRef.current.filter((p) => p.id !== id));
    // The cover falls back to the first uploaded photo on the next read.
    setCoverId((current) => (current === id ? null : current));
  }

  function setCover(id: string) {
    setOpenMenu(null);
    // Pointing at an existing photo only moves the reference - nothing is
    // re-uploaded and no second copy is ever stored.
    setCoverId(id);
  }

  const isUploading = photos.some((p) => p.status === "uploading");
  const hasFailures = photos.some((p) => p.status === "failed");

  return {
    photos,
    coverPhoto,
    slotErrors,
    isUploading,
    hasFailures,
    uploadedCount: uploadedPhotos.length,
    openMenu,
    setOpenMenu,
    pickFiles,
    retryPhoto,
    removePhoto,
    setCover,
    fileInputProps: {
      ref: inputRef,
      onChange: handleFilesSelected,
      accept: ALLOWED_IMAGE_MIME_TYPES.join(","),
    },
  };
}

// -- PRESENTATION ------------------------------------------------------------

/** The rust already used by the active step chip and the primary owner CTAs. */
const RUST = "#51A7B0";

function menuIdFor(place: "cover" | "room", photoId: string): string {
  return `photo:${place}:${photoId}`;
}

/** Reads back the photo id an open thumbnail menu belongs to, if any. */
function openPhotoIdAt(openMenu: string | null, place: "cover" | "room"): string | null {
  const prefix = `photo:${place}:`;
  return openMenu && openMenu.startsWith(prefix) ? openMenu.slice(prefix.length) : null;
}

/** White-framed thumbnail with its own three-dot action button. */
function PhotoThumb({
  photo,
  label,
  index,
  place,
  controller,
}: {
  photo: RoomPhoto;
  label: string;
  index: number;
  /** Where this thumbnail is drawn. The cover photo is also shown in its room
   *  card, so the menu id carries the place and only the tapped one opens. */
  place: "cover" | "room";
  controller: PropertyPhotosController;
}) {
  const menuId = menuIdFor(place, photo.id);
  const src = photo.url || photo.previewUrl;
  const box = place === "cover" ? "w-[68px] h-[68px]" : "w-11 h-11 sm:w-14 sm:h-14";

  return (
    <div className={`relative flex-none ${box} rounded-2xl bg-white p-[3px] shadow-md`}>
      <div className="relative w-full h-full rounded-xl overflow-hidden bg-[#EFF7F8]">
        {src ? (
          <Image
            src={src}
            alt={`${label} photo ${index + 1}`}
            fill
            unoptimized
            sizes="80px"
            className={`object-cover ${photo.status === "uploaded" ? "" : "opacity-70"}`}
          />
        ) : null}

        {photo.status === "uploading" && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
            <LoaderCircle size={16} className="animate-spin text-white" aria-hidden />
            <span className="sr-only">Uploading</span>
          </span>
        )}
        {photo.status === "failed" && (
          <span className="absolute inset-0 flex items-center justify-center bg-rose-900/55">
            <CircleAlert size={16} className="text-white" aria-hidden />
            <span className="sr-only">Upload failed</span>
          </span>
        )}
      </div>

      {/*
        The visible badge is deliberately small so it hides as little of the
        photo as possible. The button around it is a 36px transparent touch
        target, anchored inside the frame's top-right corner: the room strip
        scrolls, so an overhanging control would be clipped on the right-most
        thumbnail.
      */}
      <button
        type="button"
        // `data-menu-root` marks this button as part of the menu system, so the
        // outside-tap handler leaves it alone. Without it that handler closed
        // the menu on pointerdown and this click promptly reopened it, which
        // read as a button that could not close its own menu.
        data-menu-root
        onClick={() =>
          controller.setOpenMenu((current) => (current === menuId ? null : menuId))
        }
        aria-label={`Actions for ${label} photo ${index + 1}`}
        aria-expanded={controller.openMenu === menuId}
        className="absolute top-0 right-0 w-9 h-9 flex items-start justify-end pt-[3px] pr-[3px] rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#343434] group/menu"
      >
        <span
          className={`flex items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-[1px] group-hover/menu:bg-black/60 ${
            place === "cover" ? "w-[22px] h-[22px]" : "w-5 h-5"
          }`}
        >
          <EllipsisVertical size={place === "cover" ? 14 : 13} aria-hidden />
        </span>
      </button>
    </div>
  );
}

/** One row of the thumbnail dropdown. Kept at a 42px mobile tap height. */
const MENU_ROW =
  "w-full min-h-[42px] px-3.5 py-2.5 text-left text-xs font-black flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset";

/**
 * The action dropdown for one thumbnail.
 *
 * It is rendered below its card rather than over the photo, so the horizontally
 * scrolling room strip cannot clip it and it never hides the picture the owner
 * is deciding about.
 */
function PhotoActions({
  photo,
  label,
  controller,
}: {
  photo: RoomPhoto;
  label: string;
  controller: PropertyPhotosController;
}) {
  const isCover = controller.coverPhoto?.id === photo.id;
  // The current cover has nothing to promote, and a photo that has not
  // finished uploading must never become the cover.
  const canSetCover = photo.status === "uploaded" && !isCover;

  return (
    <div className="mt-2 flex justify-end">
      <div
        data-menu-root
        role="menu"
        aria-label={`${label} photo actions`}
        className="w-[196px] max-w-full rounded-xl bg-white border border-[#CCE2E5] shadow-[0_8px_20px_rgba(44,29,24,0.13)] overflow-hidden divide-y divide-[#F2E7D7]"
      >
        {canSetCover && (
          <button
            type="button"
            role="menuitem"
            onClick={() => controller.setCover(photo.id)}
            className={`${MENU_ROW} text-[#262A2B] hover:bg-[#EFF7F8] focus-visible:ring-[#51A7B0]`}
          >
            <Star size={15} className="text-[#51A7B0] flex-none" aria-hidden />
            Set as Cover
          </button>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => controller.pickFiles(photo.slot, photo.id)}
          className={`${MENU_ROW} text-[#262A2B] hover:bg-[#EFF7F8] focus-visible:ring-[#51A7B0]`}
        >
          <Replace size={15} className="text-[#51A7B0] flex-none" aria-hidden />
          Change Photo
        </button>

        <button
          type="button"
          role="menuitem"
          // Same handler as before; only the visible wording is shorter.
          onClick={() => controller.removePhoto(photo.id)}
          aria-label="Delete photo"
          className={`${MENU_ROW} text-[#C7261B] hover:bg-rose-50 focus-visible:ring-[#C7261B]`}
        >
          <Trash2 size={15} className="text-[#C7261B] flex-none" aria-hidden />
          Delete
        </button>
      </div>
    </div>
  );
}

/** Inline, per-room failure notice. Never a page-level banner. */
function PhotoErrorNote({
  message,
  hint,
  onRetry,
  onChoose,
}: {
  message: string;
  hint?: string;
  onRetry?: () => void;
  onChoose: () => void;
}) {
  return (
    <div
      role="alert"
      className="mt-2 rounded-2xl border-2 border-rose-200 bg-rose-50 px-3.5 py-3 space-y-2"
    >
      <div className="flex items-start gap-2">
        <CircleAlert size={16} className="text-rose-600 flex-none mt-0.5" aria-hidden />
        <div className="min-w-0">
          <p className="text-xs font-black text-rose-900 break-words leading-snug">{message}</p>
          {hint && (
            <p className="text-[11px] font-semibold text-rose-700 break-words mt-0.5">{hint}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-2 rounded-xl bg-[#51A7B0] text-white text-[11px] font-black shadow-sm hover:bg-[#3F9099] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2B6E76] focus-visible:ring-offset-1"
          >
            Retry Upload
          </button>
        )}
        <button
          type="button"
          onClick={onChoose}
          className="px-3.5 py-2 rounded-xl bg-white border-2 border-[#CCE2E5] text-[#262A2B] text-[11px] font-black hover:bg-[#EFF7F8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0] focus-visible:ring-offset-1"
        >
          Choose Another Photo
        </button>
      </div>
    </div>
  );
}

export function PropertyPhotosStep({
  controller,
  bhkLabel,
}: {
  controller: PropertyPhotosController;
  bhkLabel: string | null;
}) {
  const { photos, coverPhoto, slotErrors, openMenu, setOpenMenu } = controller;

  // Menus close on a tap anywhere outside a menu, and on Escape - no hover.
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Element | null;
      if (target && target.closest("[data-menu-root]")) return;
      setOpenMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu, setOpenMenu]);

  const uploadedPhotos = photos.filter((p) => p.status === "uploaded" && p.url);
  const coverError = slotErrors[COVER_SLOT_KEY];
  const openCoverPhotoId = openPhotoIdAt(openMenu, "cover");
  const openRoomPhotoId = openPhotoIdAt(openMenu, "room");
  const openRoomPhoto = openRoomPhotoId
    ? photos.find((p) => p.id === openRoomPhotoId) || null
    : null;

  return (
    <div className="space-y-5">
      {/* One hidden input serves every add / change / replace action. */}
      <input
        type="file"
        multiple
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        {...controller.fileInputProps}
      />

      {/* ---- HEADING ---- */}
      <div className="border-b border-[#D5E7E9] pb-3">
        <div className="flex items-center gap-2 text-[#51A7B0] text-xs font-black uppercase tracking-wider mb-1">
          <Camera size={16} /> Step 3 of 6
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-[#262A2B] font-heritage leading-tight">
          Show Your Property Clearly 🏡
        </h2>
        <p className="text-xs sm:text-sm text-[#616D6E] mt-1 leading-relaxed">
          Add clear photos of every room so renters can easily see what your property looks like.
        </p>
      </div>

      {/* ---- COVER PHOTO ---- */}
      <section
        aria-label="Cover photo"
        className="rounded-3xl p-3.5 sm:p-4 shadow-lg"
        style={{ backgroundColor: RUST }}
      >
        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <div className="relative flex-none">
            {coverPhoto ? (
              <PhotoThumb
                photo={coverPhoto}
                label="Cover"
                index={0}
                place="cover"
                controller={controller}
              />
            ) : (
              <div className="w-[68px] h-[68px] rounded-2xl bg-white/95 p-[3px] shadow-md">
                <div className="w-full h-full rounded-xl border-2 border-dashed border-[#B8DCE0] flex items-center justify-center text-[#51A7B0]">
                  <Camera size={22} aria-hidden />
                  <span className="sr-only">No cover photo chosen yet</span>
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="text-white font-black text-base sm:text-lg font-heritage leading-tight">
              Cover Photo
            </h3>
            <p className="text-white/90 text-[10.5px] sm:text-xs font-semibold leading-snug mt-0.5 break-words">
              Choose from your uploaded photos or upload a new one.
            </p>
          </div>

          <div className="relative flex-none" data-menu-root>
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === "cover" ? null : "cover")}
              aria-expanded={openMenu === "cover"}
              aria-haspopup="menu"
              className="bg-white text-[#51A7B0] rounded-2xl px-3 py-3 text-xs sm:text-sm font-black shadow-md inline-flex items-center gap-1 hover:bg-[#EAF6F7] focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#51A7B0]"
            >
              Change
              <ChevronDown size={15} className="text-[#51A7B0]" aria-hidden />
            </button>

            {openMenu === "cover" && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 z-30 w-60 max-w-[75vw] rounded-2xl bg-white border-2 border-[#CCE2E5] shadow-2xl p-2 space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setOpenMenu("cover-picker")}
                  disabled={uploadedPhotos.length === 0}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-black text-[#262A2B] hover:bg-[#EFF7F8] disabled:opacity-45 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0]"
                >
                  Select from Uploaded Photos
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => controller.pickFiles(null)}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-black text-[#262A2B] hover:bg-[#EFF7F8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0]"
                >
                  Upload New Photo
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Choosing an already-uploaded photo only moves the cover reference. */}
        {openMenu === "cover-picker" && (
          <div
            data-menu-root
            className="mt-3 rounded-2xl bg-white border-2 border-[#CCE2E5] p-3 shadow-lg"
          >
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-black text-[#262A2B]">Select from Uploaded Photos</p>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                aria-label="Close cover photo picker"
                className="p-1.5 rounded-lg text-[#616D6E] hover:bg-[#EFF7F8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {uploadedPhotos.map((photo, i) => {
                const isCover = coverPhoto?.id === photo.id;
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => controller.setCover(photo.id)}
                    aria-label={`Use uploaded photo ${i + 1} as cover`}
                    aria-pressed={isCover}
                    className={`relative aspect-square rounded-xl overflow-hidden border-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#51A7B0] focus-visible:ring-offset-1 ${
                      isCover ? "border-[#343434]" : "border-[#CCE2E5]"
                    }`}
                  >
                    <Image
                      src={photo.url as string}
                      alt=""
                      fill
                      unoptimized
                      sizes="80px"
                      className="object-cover"
                    />
                    {isCover && (
                      <span className="absolute inset-0 bg-[#343434]/45 flex items-center justify-center">
                        <Check size={18} className="text-white" aria-hidden />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {coverPhoto && openCoverPhotoId === coverPhoto.id && (
          <PhotoActions photo={coverPhoto} label="Cover" controller={controller} />
        )}

        {coverError && (
          <PhotoErrorNote
            message={coverError.message}
            hint={coverError.hint}
            onChoose={() => controller.pickFiles(null)}
          />
        )}
      </section>

      {/* ---- ROOM PHOTOS ---- */}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg sm:text-xl font-black text-[#262A2B] font-heritage">
            Add Your Property Photos
          </h3>
          {bhkLabel && (
            <span className="px-2.5 py-1 rounded-lg bg-[#EAF6F7] border border-[#A8D6DB] text-[#343434] text-[11px] font-black">
              {bhkLabel}
            </span>
          )}
        </div>
        <p className="text-xs text-[#616D6E] mt-1">Choose a place below and add one or more photos.</p>
      </div>

      <div className="space-y-2.5">
        {ROOM_CATEGORIES.map(({ key, label, Icon, optional }) => {
          const roomPhotos = photos.filter((p) => p.slot === key);
          const uploaded = roomPhotos.filter((p) => p.status === "uploaded").length;
          const uploading = roomPhotos.filter((p) => p.status === "uploading").length;
          const failed = roomPhotos.filter((p) => p.status === "failed");

          let status: string;
          if (uploading > 0) {
            status = `Uploading ${uploading} photo${uploading > 1 ? "s" : ""}...`;
          } else if (failed.length > 0) {
            status =
              uploaded > 0
                ? `${uploaded} uploaded · ${failed.length} failed`
                : `${failed.length} photo${failed.length > 1 ? "s" : ""} failed`;
          } else if (uploaded > 0) {
            status = `${uploaded} photo${uploaded > 1 ? "s" : ""} uploaded`;
          } else {
            status = optional ? "Optional" : "Not added";
          }

          const rejection = slotErrors[key];
          const failedPhoto = failed[0];
          const menuPhoto = openRoomPhoto && openRoomPhoto.slot === key ? openRoomPhoto : null;

          return (
            <div key={key}>
              <div
                className="rounded-2xl px-2.5 sm:px-3 py-2.5 shadow-md flex items-center gap-2 sm:gap-3"
                style={{ backgroundColor: RUST }}
              >
                <Icon
                  size={26}
                  strokeWidth={1.5}
                  className="text-white flex-none sm:w-[30px] sm:h-[30px]"
                  aria-hidden
                />

                <div className="min-w-0 flex-1">
                  <p className="text-white font-black text-sm sm:text-base font-heritage leading-tight break-words">
                    {label}
                  </p>
                  <p className="text-white/85 text-[10.5px] sm:text-[11px] font-semibold leading-snug break-words">
                    {status}
                  </p>
                </div>

                {/* The strip shrinks and scrolls, so more photos never squeeze
                    the room name out of the card. */}
                {roomPhotos.length > 0 && (
                  <div className="flex flex-none max-w-[42%] items-center gap-1.5 sm:gap-2 py-1 pr-0.5 overflow-x-auto no-scrollbar">
                    {roomPhotos.map((photo, i) => (
                      <PhotoThumb
                        key={photo.id}
                        photo={photo}
                        label={label}
                        index={i}
                        place="room"
                        controller={controller}
                      />
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => controller.pickFiles(key)}
                  aria-label={`Add ${label} photo`}
                  className="flex-none w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white text-[#51A7B0] shadow-md flex items-center justify-center hover:bg-[#EAF6F7] active:scale-95 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#51A7B0]"
                >
                  <Plus size={22} strokeWidth={3} aria-hidden />
                </button>
              </div>

              {menuPhoto && <PhotoActions photo={menuPhoto} label={label} controller={controller} />}

              {/* A rejected file is reported first; otherwise a failed upload is. */}
              {rejection ? (
                <PhotoErrorNote
                  message={rejection.message}
                  hint={rejection.hint}
                  onChoose={() => controller.pickFiles(key, failedPhoto?.id)}
                />
              ) : failedPhoto ? (
                <PhotoErrorNote
                  message={failedPhoto.error || UPLOAD_FAILED_MESSAGE}
                  onRetry={() => controller.retryPhoto(failedPhoto.id)}
                  onChoose={() => controller.pickFiles(key, failedPhoto.id)}
                />
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 rounded-2xl bg-[#EFF7F8] border border-[#CCE2E5] px-3.5 py-2.5">
        <CheckCircle size={16} className="text-[#343434] flex-none" aria-hidden />
        <p className="text-[11px] sm:text-xs font-bold text-[#485051]">
          Photos upload and save automatically.
        </p>
      </div>
    </div>
  );
}
