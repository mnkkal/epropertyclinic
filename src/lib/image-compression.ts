/**
 * Client-side image validation & compression for Property Clinic Jaipur.
 *
 * - Step 4 Photos: long side max 1600 px, WebP quality 0.8 (JPEG fallback) -> ~300-500 KB
 * - Step 5 Trust Docs: long side max 2000 px, JPEG <= 2 MB (keeps ID text sharp)
 * - Rejects damaged or unreadable files so the UI can show "This file is not a photo."
 */

export interface CompressionOptions {
  maxDimension?: number;
  quality?: number;
  maxSizeBytes?: number;
  format?: "auto" | "image/webp" | "image/jpeg";
  strictVerify?: boolean;
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

export async function compressImage(
  file: File,
  options: CompressionOptions = {}
): Promise<File> {
  const {
    maxDimension = 1600,
    quality = 0.8,
    maxSizeBytes = 450 * 1024,
    format = "auto",
    strictVerify = true,
  } = options;

  // PDFs are uploaded unmodified (Step 5 allows PDF up to 10 MB)
  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    return file;
  }

  const looksLikeImage =
    file.type.startsWith("image/") ||
    /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);

  if (!looksLikeImage || file.type.includes("svg")) {
    throw new Error("This file is not a photo.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new window.Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("This file is not a photo."));
      image.src = objectUrl;
    });

    if (!img.width || !img.height) {
      throw new Error("This file is not a photo.");
    }

    // If already within size & dimension bounds and JPEG/WebP, return original cleanly
    if (
      strictVerify &&
      file.size <= maxSizeBytes &&
      img.width <= maxDimension &&
      img.height <= maxDimension &&
      (format === "auto" || file.type === format)
    ) {
      return file;
    }

    let width = img.width;
    let height = img.height;
    if (width > maxDimension || height > maxDimension) {
      if (width > height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("This file is not a photo.");
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);

    const targetTypes =
      format === "image/jpeg"
        ? ["image/jpeg"]
        : format === "image/webp"
        ? ["image/webp", "image/jpeg"]
        : ["image/webp", "image/jpeg"];

    let chosenBlob: Blob | null = null;
    let chosenMime = "image/jpeg";

    for (const mime of targetTypes) {
      let currentQ = quality;
      for (let attempt = 0; attempt < 3; attempt++) {
        const blob = await canvasToBlobAsync(canvas, mime, currentQ);
        if (blob && blob.type === mime) {
          chosenBlob = blob;
          chosenMime = mime;
          if (blob.size <= maxSizeBytes) break;
          currentQ = Math.max(0.55, currentQ - 0.12);
        } else {
          break;
        }
      }
      if (chosenBlob) break;
    }

    if (!chosenBlob) {
      return file;
    }

    const ext = chosenMime === "image/webp" ? ".webp" : ".jpg";
    const baseName = file.name.replace(/\.[^/.]+$/, "") || "photo";
    return new File([chosenBlob], `${baseName}${ext}`, {
      type: chosenMime,
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function readVideoDurationSeconds(file: File): Promise<number> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      const timer = setTimeout(() => {
        reject(new Error("Timed out reading video metadata."));
      }, 5000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        const dur = Number(video.duration);
        if (!Number.isFinite(dur) || dur <= 0) {
          reject(new Error("Could not read video duration."));
        } else {
          resolve(dur);
        }
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("This file is not a valid video."));
      };
      video.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
