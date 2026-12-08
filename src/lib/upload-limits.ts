/**
 * Single source of truth for Property Clinic property-photo upload limits.
 *
 * Imported by BOTH the browser upload UI (`app/landlord/listings/new`) and the
 * server route (`/api/upload`) so the two can never drift apart.
 *
 * IMPORTANT — how the total budget is enforced:
 * Photos are uploaded ONE FILE PER HTTP REQUEST. The ~35 MB figure is a budget
 * across the whole photo set, never the size of a single request. This keeps
 * every request comfortably under the hosting platform's per-request body cap
 * (Vercel Serverless Functions: 4.5 MB; self-hosted Next.js: the
 * `experimental.proxyClientMaxBodySize` value set in next.config.ts).
 */

function envBytes(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/** Total bytes allowed across ALL photos on one listing (~35 MB). */
export const MAX_TOTAL_PHOTOS_BYTES = envBytes(
  "NEXT_PUBLIC_MAX_TOTAL_PHOTOS_BYTES",
  35 * 1024 * 1024
);

/**
 * Largest single file accepted, and therefore the largest request body the
 * upload route will ever receive. Lower this to match your platform if it caps
 * request bodies below 10 MB (see README / .env.example).
 */
export const MAX_FILE_BYTES = envBytes(
  "NEXT_PUBLIC_MAX_UPLOAD_FILE_BYTES",
  10 * 1024 * 1024
);

/** Maximum number of photos on a single listing. */
export const MAX_PHOTO_COUNT = 15;

/** Multipart framing overhead allowance on top of the raw file bytes. */
export const REQUEST_OVERHEAD_BYTES = 512 * 1024;

/** Hard ceiling on a single upload request body, checked before parsing. */
export const MAX_REQUEST_BYTES = MAX_FILE_BYTES + REQUEST_OVERHEAD_BYTES;

export const ALLOWED_IMAGE_MIME_TYPES: readonly string[] = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

export const ALLOWED_DOCUMENT_MIME_TYPES: readonly string[] = ["application/pdf"];

export const ALLOWED_VIDEO_MIME_TYPES: readonly string[] = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
];

export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB per Property Clinic-07

export const ALLOWED_MIME_TYPES: readonly string[] = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  ...ALLOWED_DOCUMENT_MIME_TYPES,
  ...ALLOWED_VIDEO_MIME_TYPES,
];

export const ALLOWED_EXTENSIONS: readonly string[] = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".pdf",
  ".mp4",
  ".webm",
  ".mov",
];

/** Human-readable size for user-facing messages, e.g. "35 MB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

/**
 * Content-sniffing guard: verifies the bytes really are the media type the
 * client claims, so a renamed executable cannot be stored as "photo.jpg".
 */
export function detectFileSignature(
  buffer: Buffer
): "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "application/pdf" | "video/mp4" | "video/webm" | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: "GIF87a" / "GIF89a"
  if (buffer.subarray(0, 6).toString("latin1").match(/^GIF8[79]a$/)) return "image/gif";

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("latin1") === "RIFF" &&
    buffer.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return "image/webp";
  }

  // PDF: "%PDF-"
  if (buffer.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";

  // MP4 / MOV: "ftyp" at offset 4
  if (buffer.subarray(4, 8).toString("latin1") === "ftyp") return "video/mp4";

  // WebM / Matroska: 1A 45 DF A3
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return "video/webm";
  }

  return null;
}

/** Rejects path traversal / absolute paths in the client-supplied folder name. */
export function sanitizeUploadFolder(folder: unknown): string {
  if (typeof folder !== "string" || !folder.trim()) return "pc_nagpur";
  const cleaned = folder
    .split("/")
    .map((segment) => segment.replace(/[^a-zA-Z0-9_-]/g, ""))
    .filter(Boolean)
    .slice(0, 2)
    .join("/");
  return cleaned || "pc_nagpur";
}
