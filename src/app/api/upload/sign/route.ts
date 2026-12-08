import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createMediaSignedUploadUrl } from "@/lib/media-supabase";
import { requestAudience } from "@/lib/request-identity";
import { db } from "@/lib/server-db";
import { sanitizeUploadFolder } from "@/lib/upload-limits";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let { userId, isAdmin } = requestAudience(req);

  let folder = "pc_nagpur_listings";
  let resourceType: "image" | "video" = "image";
  let fileName: string | undefined;
  let prefer: "cloudinary" | "supabase" | undefined;
  let bodyUserId: string | undefined;
  let bodyPhone: string | undefined;

  try {
    const body = await req.json();
    if (body?.folder) folder = sanitizeUploadFolder(body.folder);
    if (body?.resourceType === "video") resourceType = "video";
    if (typeof body?.fileName === "string") fileName = body.fileName;
    if (body?.prefer === "supabase" || body?.prefer === "cloudinary") prefer = body.prefer;
    if (typeof body?.userId === "string") bodyUserId = body.userId;
    if (typeof body?.phone === "string") bodyPhone = body.phone;
  } catch {
    // defaults
  }

  if (!userId && !isAdmin) {
    if (bodyUserId) {
      const u = await db.getUserById(bodyUserId).catch(() => null);
      if (u && u.accountStatus !== "suspended") userId = u.id;
    } else if (bodyPhone) {
      const cleanPhone = bodyPhone.replace(/\D/g, "").slice(-10);
      if (cleanPhone.length === 10) {
        const u = await db.getUserByPhone(cleanPhone).catch(() => null);
        if (u && u.accountStatus !== "suspended") userId = u.id;
      }
    }
  }

  if (!userId && !isAdmin) {
    return NextResponse.json(
      { error: "Please sign in before uploading." },
      { status: 401 }
    );
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  const isCloudinaryConfigured =
    Boolean(cloudName && apiKey && apiSecret) &&
    !cloudName!.includes("your_") &&
    !cloudName!.includes("replace_me") &&
    !apiKey!.includes("your_") &&
    !apiKey!.includes("replace_me") &&
    !apiSecret!.includes("your_") &&
    !apiSecret!.includes("replace_me");

  if (isCloudinaryConfigured && prefer !== "supabase") {
    const timestamp = Math.round(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash("sha1").update(paramsToSign).digest("hex");

    return NextResponse.json({
      mode: "cloudinary",
      cloudName,
      apiKey,
      timestamp,
      signature,
      folder,
      resourceType,
    });
  }

  // Fallback / Direct Supabase Storage Signed Upload URL (supports up to 100 MB photos & videos)
  const sbSigned = await createMediaSignedUploadUrl({
    folder,
    fileName,
    resourceType,
  }).catch(() => null);

  if (sbSigned) {
    return NextResponse.json({
      mode: "supabase",
      signedUrl: sbSigned.signedUrl,
      token: sbSigned.token,
      path: sbSigned.path,
      publicUrl: sbSigned.publicUrl,
      resourceType,
    });
  }

  return NextResponse.json({ mode: "local" });
}
