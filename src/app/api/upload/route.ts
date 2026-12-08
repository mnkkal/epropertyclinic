import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { uploadToCloudStorage } from "@/lib/cloud-storage";
import { requestAudience } from "@/lib/request-identity";
import { db } from "@/lib/server-db";
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_FILE_BYTES,
  MAX_PHOTO_COUNT,
  MAX_REQUEST_BYTES,
  MAX_VIDEO_BYTES,
  detectFileSignature,
  formatBytes,
  sanitizeUploadFolder,
} from "@/lib/upload-limits";

function extensionOf(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0] : "";
}

export async function POST(req: NextRequest) {
  try {
    // ── 0. AUTHENTICATION — uploads are for signed-in users only ──
    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    const isAdmin = db.verifyAdminToken(adminToken);
    let activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    const uploadFolderCandidate = req.nextUrl.searchParams.get("type") === "video" ? "video" : "image";
    const maxReqCap = uploadFolderCandidate === "video" ? MAX_VIDEO_BYTES + 512 * 1024 : MAX_REQUEST_BYTES;
    const declared = Number(req.headers.get("content-length") || 0);
    if (Number.isFinite(declared) && declared > maxReqCap) {
      return NextResponse.json(
        {
          error: `This file is too large to upload in one request. Maximum allowed is ${formatBytes(
            uploadFolderCandidate === "video" ? MAX_VIDEO_BYTES : MAX_FILE_BYTES
          )}.`,
          code: "REQUEST_TOO_LARGE",
          maxFileBytes: uploadFolderCandidate === "video" ? MAX_VIDEO_BYTES : MAX_FILE_BYTES,
        },
        { status: 413 }
      );
    }

    const contentType = req.headers.get("content-type") || "";

    if (!isAdmin && !activeUserId && !contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Please sign in to your Property Clinic account before uploading photos or documents." },
        { status: 401 }
      );
    }

    // ── 1. MULTIPART FORM-DATA FILE UPLOADS (Images & PDF Documents) ──
    if (contentType.includes("multipart/form-data")) {
      let formData: FormData;
      try {
        formData = await req.formData();
      } catch {
        return NextResponse.json(
          {
            error: `Upload failed because the file was larger than this server accepts. Please keep each photo under ${formatBytes(
              MAX_FILE_BYTES
            )}.`,
            code: "REQUEST_TOO_LARGE",
            maxFileBytes: MAX_FILE_BYTES,
          },
          { status: 413 }
        );
      }

      if (!isAdmin && !activeUserId) {
        const formUserId = formData.get("userId");
        const formPhone = formData.get("phone");
        if (typeof formUserId === "string" && formUserId) {
          activeUserId = formUserId;
        } else if (typeof formPhone === "string" && formPhone) {
          const cleanPhone = formPhone.replace(/\D/g, "").slice(-10);
          const u = await db.getUserByPhone(cleanPhone);
          if (u) activeUserId = u.id;
        }
      }

      if (!isAdmin && !activeUserId) {
        return NextResponse.json(
          { error: "Please sign in to your Property Clinic account before uploading photos or documents." },
          { status: 401 }
        );
      }

      const files = formData.getAll("files").filter((f): f is File => f instanceof File);

      if (files.length === 0) {
        const singleFile = formData.get("file");
        if (singleFile instanceof File) {
          files.push(singleFile);
        }
      }

      if (files.length === 0) {
        return NextResponse.json({ error: "No files provided for upload." }, { status: 400 });
      }

      if (files.length > MAX_PHOTO_COUNT) {
        return NextResponse.json(
          { error: `You can upload a maximum of ${MAX_PHOTO_COUNT} files at a time.` },
          { status: 400 }
        );
      }

      const isVideoUpload = uploadFolderCandidate === "video" || files.some((f) => ALLOWED_VIDEO_MIME_TYPES.includes(f.type.toLowerCase()));
      const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
      if (!isVideoUpload && totalBytes > MAX_REQUEST_BYTES) {
        return NextResponse.json(
          {
            error: `This upload is too large. Please upload photos in smaller batches, keeping each request under ${formatBytes(
              MAX_REQUEST_BYTES
            )}.`,
            code: "REQUEST_TOO_LARGE",
          },
          { status: 413 }
        );
      }

      const uploadFolder = sanitizeUploadFolder(formData.get("folder"));
      const uploadedUrls: string[] = [];
      let lastProvider: string = "local";

      for (const file of files) {
        const fileName = file.name || "upload.jpg";
        const isVideo = ALLOWED_VIDEO_MIME_TYPES.includes(file.type.toLowerCase()) || /\.(mp4|webm|mov)$/i.test(fileName);
        const perFileMax = isVideo ? MAX_VIDEO_BYTES : MAX_FILE_BYTES;

        if (file.size === 0) {
          return NextResponse.json(
            { error: `File "${fileName}" is empty and cannot be uploaded.` },
            { status: 400 }
          );
        }

        if (file.size > perFileMax) {
          return NextResponse.json(
            {
              error: `"${fileName}" is ${formatBytes(
                file.size
              )}. Must be under ${formatBytes(perFileMax)}.`,
              code: "FILE_TOO_LARGE",
              maxFileBytes: perFileMax,
            },
            { status: 413 }
          );
        }

        if (file.type && !ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
          return NextResponse.json(
            {
              error: `Unsupported file type "${file.type}".`,
              code: "UNSUPPORTED_TYPE",
            },
            { status: 400 }
          );
        }

        const ext = extensionOf(fileName);
        if (ext && !ALLOWED_EXTENSIONS.includes(ext)) {
          return NextResponse.json(
            {
              error: `Unsupported file extension "${ext}".`,
              code: "UNSUPPORTED_TYPE",
            },
            { status: 400 }
          );
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        // Content sniffing: the bytes must match a permitted format, so a
        // renamed script or executable cannot be stored as "photo.jpg".
        const signature = detectFileSignature(buffer);
        if (!signature) {
          return NextResponse.json(
            {
              error: `"${fileName}" is not a valid image, PDF, or video file.`,
              code: "UNSUPPORTED_TYPE",
            },
            { status: 400 }
          );
        }

        // Sanitize file name
        const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
        const result = await uploadToCloudStorage(buffer, safeName, uploadFolder, false, signature);
        uploadedUrls.push(result.url);
        lastProvider = result.provider;
      }

      return NextResponse.json({
        success: true,
        count: uploadedUrls.length,
        urls: uploadedUrls,
        url: uploadedUrls[0],
        provider: lastProvider,
        message:
          lastProvider !== "local"
            ? `Uploaded to ${lastProvider.toUpperCase()} Cloud Storage`
            : "Saved locally (add Cloudinary / S3 keys to .env.local for Cloud CDN)",
      });
    }

    // ── 2. BASE64 JSON PAYLOAD UPLOADS ──
    if (contentType.includes("application/json")) {
      let body: { image?: unknown; images?: unknown; folder?: unknown };
      try {
        body = await req.json();
      } catch {
        return NextResponse.json(
          {
            error: `Upload failed because the payload was larger than this server accepts. Please keep each image under ${formatBytes(
              MAX_FILE_BYTES
            )}.`,
            code: "REQUEST_TOO_LARGE",
          },
          { status: 413 }
        );
      }

      const { image, images, folder } = body;

      const items: unknown[] = Array.isArray(images) ? images : image ? [image] : [];
      if (items.length === 0) {
        return NextResponse.json({ error: "No image data provided in payload." }, { status: 400 });
      }

      if (items.length > MAX_PHOTO_COUNT) {
        return NextResponse.json(
          { error: `You can upload a maximum of ${MAX_PHOTO_COUNT} images at a time.` },
          { status: 400 }
        );
      }

      const uploadFolder = sanitizeUploadFolder(folder);
      const uploadedUrls: string[] = [];
      let lastProvider: string = "local";

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (typeof item !== "string") {
          return NextResponse.json({ error: "Invalid image entry in payload." }, { status: 400 });
        }

        if (item.startsWith("data:")) {
          const matches = item.match(/^data:([a-zA-Z0-9/+-]+);base64,(.+)$/);
          if (!matches) {
            return NextResponse.json(
              { error: "Malformed base64 image payload." },
              { status: 400 }
            );
          }

          const mime = matches[1].toLowerCase();
          if (!ALLOWED_MIME_TYPES.includes(mime)) {
            return NextResponse.json(
              {
                error: `Unsupported file type "${mime}". Only JPG, PNG, WEBP, GIF, and PDF are allowed.`,
                code: "UNSUPPORTED_TYPE",
              },
              { status: 400 }
            );
          }

          const buffer = Buffer.from(matches[2], "base64");
          if (buffer.length > MAX_FILE_BYTES) {
            return NextResponse.json(
              {
                error: `Image ${i + 1} is ${formatBytes(
                  buffer.length
                )}. Each photo must be under ${formatBytes(MAX_FILE_BYTES)}.`,
                code: "FILE_TOO_LARGE",
                maxFileBytes: MAX_FILE_BYTES,
              },
              { status: 413 }
            );
          }

          const signature = detectFileSignature(buffer);
          if (!signature) {
            return NextResponse.json(
              { error: `Image ${i + 1} is not a valid image or PDF file.`, code: "UNSUPPORTED_TYPE" },
              { status: 400 }
            );
          }

          const ext =
            signature === "image/png"
              ? ".png"
              : signature === "image/webp"
              ? ".webp"
              : signature === "image/gif"
              ? ".gif"
              : signature === "application/pdf"
              ? ".pdf"
              : ".jpg";

          const result = await uploadToCloudStorage(buffer, `upload_${i}${ext}`, uploadFolder, false, signature);
          uploadedUrls.push(result.url);
          lastProvider = result.provider;
          continue;
        }

        // If already a remote URL, keep as is
        uploadedUrls.push(item);
      }

      return NextResponse.json({
        success: true,
        count: uploadedUrls.length,
        urls: uploadedUrls,
        url: uploadedUrls[0],
        provider: lastProvider,
        message:
          lastProvider !== "local"
            ? `Uploaded to ${lastProvider.toUpperCase()} Cloud Storage`
            : "Saved locally (add Cloudinary / S3 keys to .env.local for Cloud CDN)",
      });
    }

    return NextResponse.json({ error: "Unsupported content type for upload." }, { status: 400 });
  } catch (err: unknown) {
    // Log internally, never leak stack traces or infrastructure detail.
    console.error("Upload API Error:", err);
    return NextResponse.json(
      { error: "We couldn't upload your file right now. Please try again." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { userId, isAdmin } = requestAudience(req);
    if (!userId && !isAdmin) {
      return NextResponse.json(
        { error: "Please sign in before uploading." },
        { status: 401 }
      );
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    const isCloudinaryConfigured =
      cloudName &&
      apiKey &&
      apiSecret &&
      !cloudName.includes("your_") &&
      !cloudName.includes("replace_me") &&
      !apiKey.includes("your_") &&
      !apiKey.includes("replace_me") &&
      !apiSecret.includes("your_") &&
      !apiSecret.includes("replace_me");

    if (!isCloudinaryConfigured) {
      return NextResponse.json({ directUpload: false, provider: "local" });
    }

    const { searchParams } = new URL(req.url);
    const folder = sanitizeUploadFolder(searchParams.get("folder"));
    const timestamp = Math.round(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash("sha1").update(paramsToSign).digest("hex");

    return NextResponse.json({
      directUpload: true,
      provider: "cloudinary",
      cloudName,
      apiKey,
      timestamp,
      signature,
      folder,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to generate upload signature";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
