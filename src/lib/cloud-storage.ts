import crypto from 'crypto';
import path from 'path';
import { getServerEnvironment } from './env/server';
import { uploadPublicMediaBuffer } from './media-supabase';
import { uploadStorageFile, StorageUploadResult } from './storage';

export interface UploadResult {
  url: string;
  provider: 'cloudinary' | 's3' | 'supabase' | 'local';
  fileName: string;
  bytes?: number;
}

function isCloudinaryConfigured(): { cloudName: string; apiKey: string; apiSecret: string } | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (
    !cloudName ||
    !apiKey ||
    !apiSecret ||
    cloudName.includes('your_') ||
    cloudName.includes('replace_me') ||
    apiKey.includes('your_') ||
    apiKey.includes('replace_me') ||
    apiSecret.includes('your_') ||
    apiSecret.includes('replace_me')
  ) {
    return null;
  }

  return { cloudName, apiKey, apiSecret };
}

function guessMimeType(ext: string): string {
  const map: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.heic': 'image/heic',
    '.heif': 'image/heif',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.pdf': 'application/pdf',
  };
  return map[ext.toLowerCase()] || 'application/octet-stream';
}

/**
 * Upload a file buffer to configured storage.
 * - Local development (loopback only): delegates strictly to local filesystem storage.
 * - Production / Remote enabled:
 *     1. Cloudinary (if configured)
 *     2. Supabase Public Media Storage (`vassgo-media` bucket)
 *     3. Local fallback (only outside Vercel / production)
 */
export async function uploadToCloudStorage(
  fileBuffer: Buffer,
  originalFilename: string,
  folder: string = 'pc_nagpur',
  isPrivate: boolean = false,
  mimeType?: string
): Promise<UploadResult> {
  const env = getServerEnvironment();
  const ext = path.extname(originalFilename) || '.jpg';
  const resolvedMime = mimeType || guessMimeType(ext);

  if (env.allowRemoteConnections && !isPrivate) {
    // 1. Try Cloudinary first if configured
    const cld = isCloudinaryConfigured();
    if (cld) {
      try {
        const cleanBase = path
          .basename(originalFilename, ext)
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .substring(0, 30);
        const uniqueName = `vsg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${cleanBase}${ext}`;
        const timestamp = Math.round(Date.now() / 1000);
        const paramsToSign = `folder=${folder}&timestamp=${timestamp}${cld.apiSecret}`;
        const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

        const formData = new FormData();
        const blob = new Blob([new Uint8Array(fileBuffer)], { type: resolvedMime });
        formData.append('file', blob, uniqueName);
        formData.append('api_key', cld.apiKey);
        formData.append('timestamp', String(timestamp));
        formData.append('signature', signature);
        formData.append('folder', folder);

        const res = await fetch(`https://api.cloudinary.com/v1_1/${cld.cloudName}/auto/upload`, {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (data?.secure_url) {
          return {
            url: data.secure_url,
            provider: 'cloudinary',
            fileName: uniqueName,
            bytes: fileBuffer.length,
          };
        }
        console.warn('[Cloud Storage] Cloudinary returned error:', data?.error?.message || res.status);
      } catch (err) {
        console.warn('[Cloud Storage] Cloudinary upload failed, trying Supabase Storage:', err);
      }
    }

    // 2. Supabase Storage (`vassgo-media` public bucket)
    const sbResult = await uploadPublicMediaBuffer({
      buffer: fileBuffer,
      originalFilename,
      folder,
      mimeType: resolvedMime,
    });

    if (sbResult) {
      return {
        url: sbResult.url,
        provider: 'supabase',
        fileName: sbResult.path,
        bytes: sbResult.bytes,
      };
    }

    if (process.env.VERCEL === '1' || env.environment === 'production') {
      throw new Error('Cloud media storage is unavailable. Could not upload to Cloudinary or Supabase Storage.');
    }
  }

  // 3. Local filesystem fallback (dev/test only)
  const result: StorageUploadResult = await uploadStorageFile({
    fileBuffer,
    originalFilename,
    mimeType: resolvedMime,
    folder,
    isPrivate,
  });

  return {
    url: result.url,
    provider: result.provider === 'supabase_storage' ? 'supabase' : result.provider,
    fileName: result.storageKey,
    bytes: result.byteSize,
  };
}
