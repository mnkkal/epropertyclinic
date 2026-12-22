import { isApprovedJaipurPincode } from "@/lib/jaipur-localities";
import { MAX_PHOTO_COUNT } from "@/lib/upload-limits";
import type { FurnishingStatus, PropertyType } from "@/types";

export const ALLOWED_PROPERTY_TYPES: readonly PropertyType[] = [
  "Apartment",
  "Independent House",
  "Villa",
  "Single Room",
  "Studio Apartment",
  "1 RK / Studio",
  "Builder Floor",
  "Duplex",
  "Penthouse",
  "PG / Co-living",
];

export const ALLOWED_FURNISHING_STATUSES: readonly FurnishingStatus[] = [
  "Furnished",
  "Semi-Furnished",
  "Unfurnished",
];

export const ALLOWED_SALE_CATEGORIES = [
  "Flats & Apartments",
  "Plots & Layouts",
  "Commercial",
  "Independent House",
] as const;

export function isValidSaleCategory(value: unknown): value is (typeof ALLOWED_SALE_CATEGORIES)[number] {
  return (
    typeof value === "string" &&
    (ALLOWED_SALE_CATEGORIES as readonly string[]).includes(value.trim())
  );
}

export function isValidPropertyType(value: unknown): value is PropertyType {
  return (
    typeof value === "string" &&
    (ALLOWED_PROPERTY_TYPES as readonly string[]).includes(value.trim())
  );
}

export function normalizeFurnishingStatus(value: unknown): FurnishingStatus | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "Fully Furnished") return "Furnished";
  if ((ALLOWED_FURNISHING_STATUSES as readonly string[]).includes(trimmed)) {
    return trimmed as FurnishingStatus;
  }
  return null;
}

export function isValidServicePincode(pincode: unknown): boolean {
  if (typeof pincode !== "string") return false;
  const trimmed = pincode.trim();
  return /^44[01]\d{3}$/.test(trimmed) || isApprovedJaipurPincode(trimmed);
}

export function isValidNagpurPincode(pincode: unknown): boolean {
  return typeof pincode === "string" && /^44[01]\d{3}$/.test(pincode.trim());
}

export function parseNonNegativeNumber(raw: unknown): number | null {
  if (typeof raw !== "number" && (typeof raw !== "string" || !raw.trim())) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function parsePositiveNumber(raw: unknown): number | null {
  if (typeof raw !== "number" && (typeof raw !== "string" || !raw.trim())) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function parseWholeNumber(raw: unknown, min: number, max?: number): number | null {
  if (typeof raw !== "number" && (typeof raw !== "string" || !raw.trim())) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min) return null;
  if (max !== undefined && n > max) return null;
  return n;
}

export function validatePropertyImages(
  rawImages: unknown
): { ok: true; images: string[] } | { ok: false; code: string; error: string } {
  if (!Array.isArray(rawImages)) {
    return {
      ok: false,
      code: "INVALID_IMAGES",
      error: "Property images must be provided as a list of uploaded URLs.",
    };
  }

  if (rawImages.some((img) => typeof img === "string" && /^data:/i.test(img.trim()))) {
    return {
      ok: false,
      code: "INLINE_IMAGE_REJECTED",
      error:
        "Property photos must be uploaded before submitting. Please go back to the Photos step and re-attach your images.",
    };
  }

  const images = rawImages
    .filter((img): img is string => typeof img === "string" && img.trim().length > 0)
    .map((img) => img.trim());

  if (images.length > MAX_PHOTO_COUNT) {
    return {
      ok: false,
      code: "TOO_MANY_PHOTOS",
      error: `A listing can have at most ${MAX_PHOTO_COUNT} photos.`,
    };
  }

  return { ok: true, images };
}
