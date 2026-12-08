import crypto from 'crypto';
import path from 'path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerEnvironment } from './env/server';
import { applyVerificationAuthHeaders } from './verification-supabase';

export const PUBLIC_MEDIA_BUCKET = process.env.SUPABASE_MEDIA_BUCKET || 'vassgo-media';

interface MediaSupabaseConfig {
  url: string;
  key: string;
}

function readMediaSupabaseConfig(): MediaSupabaseConfig | null {
  const env = getServerEnvironment();
  if (!env.allowRemoteConnections) {
    return null;
  }

  const rawUrl =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.PC_VERIFICATION_SUPABASE_URL ||
    '';

  const rawKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.PC_VERIFICATION_SUPABASE_SECRET_KEY ||
    '';

  const url = rawUrl.trim().replace(/\/$/, '');
  const key = rawKey.trim();

  if (!url || !key || url.includes('your_') || key.includes('your_')) {
    return null;
  }

  // Must be a real https://*.supabase.co project URL
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.supabase.co')) {
      return null;
    }
  } catch {
    return null;
  }

  return { url, key };
}

let cachedMediaClient: SupabaseClient | null = null;
let cachedMediaFingerprint = '';
let bucketEnsured = false;

function getMediaSupabaseClient(): { client: SupabaseClient; config: MediaSupabaseConfig } | null {
  const config = readMediaSupabaseConfig();
  if (!config) return null;

  const fingerprint = `${config.url}|${config.key.length}`;
  if (!cachedMediaClient || cachedMediaFingerprint !== fingerprint) {
    cachedMediaClient = createClient(config.url, config.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, headers: applyVerificationAuthHeaders(config.key, init?.headers) }),
      },
    });
    cachedMediaFingerprint = fingerprint;
    bucketEnsured = false;
  }

  return { client: cachedMediaClient, config };
}

async function ensurePublicMediaBucket(client: SupabaseClient): Promise<void> {
  if (bucketEnsured) return;

  const { data: buckets, error: listError } = await client.storage.listBuckets();
  if (!listError && Array.isArray(buckets)) {
    const existing = buckets.find((b) => b.name === PUBLIC_MEDIA_BUCKET);
    if (existing) {
      if (!existing.public) {
        await client.storage.updateBucket(PUBLIC_MEDIA_BUCKET, {
          public: true,
          fileSizeLimit: 104857600, // 100 MB
        }).catch(() => {});
      }
      bucketEnsured = true;
      return;
    }
  }

  const { error: createError } = await client.storage.createBucket(PUBLIC_MEDIA_BUCKET, {
    public: true,
    fileSizeLimit: 104857600, // 100 MB for videos + photos
    allowedMimeTypes: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/heic',
      'image/heif',
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'application/pdf',
    ],
  });

  if (!createError || /already exists/i.test(createError.message)) {
    bucketEnsured = true;
  }
}

export function isMediaSupabaseConfigured(): boolean {
  return readMediaSupabaseConfig() !== null;
}

export async function createMediaSignedUploadUrl(params: {
  folder: string;
  fileName?: string;
  resourceType?: 'image' | 'video';
}): Promise<{
  signedUrl: string;
  token: string;
  path: string;
  publicUrl: string;
} | null> {
  const conn = getMediaSupabaseClient();
  if (!conn) return null;

  await ensurePublicMediaBucket(conn.client);

  const safeFolder = params.folder.replace(/[^a-zA-Z0-9/_-]/g, '_').replace(/^\/+|\/+$/g, '') || 'listings';
  const rawExt = path.extname(params.fileName || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
  const ext = rawExt || (params.resourceType === 'video' ? '.mp4' : '.webp');
  const uniqueId = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const objectPath = `${safeFolder}/${uniqueId}${ext}`;

  const { data, error } = await conn.client.storage
    .from(PUBLIC_MEDIA_BUCKET)
    .createSignedUploadUrl(objectPath);

  if (error || !data?.signedUrl) {
    console.warn('[Media Supabase] Failed to create signed upload URL:', error?.message);
    return null;
  }

  const { data: pubData } = conn.client.storage.from(PUBLIC_MEDIA_BUCKET).getPublicUrl(objectPath);

  return {
    signedUrl: data.signedUrl,
    token: data.token,
    path: objectPath,
    publicUrl: pubData.publicUrl,
  };
}

export async function uploadPublicMediaBuffer(params: {
  buffer: Buffer;
  originalFilename: string;
  folder: string;
  mimeType: string;
}): Promise<{ url: string; path: string; bytes: number } | null> {
  const conn = getMediaSupabaseClient();
  if (!conn) return null;

  await ensurePublicMediaBucket(conn.client);

  const ext = path.extname(params.originalFilename).toLowerCase() || '.jpg';
  const cleanBase = path
    .basename(params.originalFilename, ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .substring(0, 30);
  const safeFolder = params.folder.replace(/[^a-zA-Z0-9/_-]/g, '_').replace(/^\/+|\/+$/g, '') || 'listings';
  const objectPath = `${safeFolder}/vsg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${cleanBase}${ext}`;

  const { error } = await conn.client.storage
    .from(PUBLIC_MEDIA_BUCKET)
    .upload(objectPath, params.buffer, {
      contentType: params.mimeType || 'application/octet-stream',
      upsert: false,
      cacheControl: '31536000',
    });

  if (error) {
    console.warn('[Media Supabase] Buffer upload error:', error.message);
    return null;
  }

  const { data: pubData } = conn.client.storage.from(PUBLIC_MEDIA_BUCKET).getPublicUrl(objectPath);

  return {
    url: pubData.publicUrl,
    path: objectPath,
    bytes: params.buffer.length,
  };
}
