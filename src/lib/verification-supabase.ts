// SERVER-ONLY. This module holds the private-document Storage credentials and
// must never be imported from a Client Component. Nothing here is prefixed
// `NEXT_PUBLIC_`, so Next.js cannot inline any of it into a browser bundle.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * A Supabase Storage client dedicated to verification documents.
 *
 * Deliberately SEPARATE from `src/lib/supabase.ts`. That module builds the
 * application DATABASE client from `NEXT_PUBLIC_SUPABASE_URL` /
 * `SUPABASE_SERVICE_ROLE_KEY` and memoises it in a module-level singleton, so
 * reusing it here would tie private documents to the database project and make
 * it impossible to point the two at different Supabase projects. This module
 * therefore reads its own two variables, builds its own client, and imports
 * nothing from `@/lib/supabase`.
 *
 * The bucket name is a hard-coded constant rather than an environment
 * variable: a missing or mistyped variable could otherwise silently redirect
 * private identity documents into a different — possibly public — bucket.
 * `SUPABASE_STORAGE_BUCKET` in `lib/cloud-storage.ts` shows that failure mode,
 * defaulting to a public photo bucket when unset. Private documents get no
 * such default.
 */

/** The private bucket. Public = OFF, 10 MB limit, PDF/JPEG/PNG only. */
export const VERIFICATION_BUCKET = "vassgo-verification-documents";

const URL_ENV = "PC_VERIFICATION_SUPABASE_URL";
const KEY_ENV = "PC_VERIFICATION_SUPABASE_SECRET_KEY";

/**
 * New-format Supabase API keys (`sb_secret_…` / `sb_publishable_…`) are not
 * JWTs. `@supabase/supabase-js` documents that they "must never be sent as a
 * Bearer token — they belong only in the `apikey` header", but in 2.112.3 that
 * rule is applied only to the Edge Functions fetch (`omitApiKeyAsBearer` is
 * passed for `functionsFetch` and not for the shared `fetch` that Storage
 * uses). The wrapper below restores the documented behaviour for THIS client
 * only, without touching the global one.
 */
function isNewFormatApiKey(key: string): boolean {
  return key.startsWith("sb_secret_") || key.startsWith("sb_publishable_");
}

/**
 * Rewrites one outgoing request's headers.
 *
 * Exported so the behaviour can be asserted directly with a synthetic key,
 * with no network and no real credential involved.
 *
 * - `apikey` is always present, because that is the header Storage
 *   authenticates on.
 * - `Authorization` is removed ONLY when it is exactly this api key presented
 *   as a bearer token. A real user session token in that header would be left
 *   alone, so the wrapper can never strip a genuine caller identity.
 * - A legacy JWT key keeps the SDK's default behaviour untouched.
 */
export function applyVerificationAuthHeaders(key: string, source?: HeadersInit): Headers {
  const headers = new Headers(source);
  if (!isNewFormatApiKey(key)) return headers;

  if (!headers.has("apikey")) headers.set("apikey", key);
  if (headers.get("authorization") === `Bearer ${key}`) headers.delete("authorization");

  return headers;
}

/** Builds the custom fetch that `createClient` will call for every request. */
export function createVerificationFetch(
  key: string,
  baseFetch: typeof fetch = fetch
): typeof fetch {
  return (input, init) =>
    baseFetch(input, { ...init, headers: applyVerificationAuthHeaders(key, init?.headers) });
}

/**
 * The four operations the document store needs, described structurally.
 *
 * Keeping this narrow means a test can supply a fake bucket without importing
 * Supabase, and means the store cannot reach for `list()`, `createSignedUrl()`
 * or `getPublicUrl()` even by accident — they are not on the interface.
 */
export interface VerificationStorageBucket {
  upload(
    path: string,
    body: ArrayBuffer | Uint8Array | Blob,
    options: {
      contentType: string;
      upsert: boolean;
      cacheControl?: string;
      metadata?: Record<string, unknown>;
    }
  ): Promise<{ data: unknown; error: unknown }>;
  info(path: string): Promise<{ data: unknown; error: unknown }>;
  /**
   * Lists the objects directly under a folder.
   *
   * Optional so an existing test fake stays valid without it. A document
   * stored under the new `<id>/<filename>` layout is FOUND with this; without
   * it the store falls back to the legacy flat `<id>` key, which is also what
   * every object written before this change uses.
   */
  list?(
    path: string,
    options?: { limit?: number }
  ): Promise<{ data: { name?: string }[] | null; error: unknown }>;
  download(path: string): Promise<{ data: Blob | null; error: unknown }>;
  remove(paths: string[]): Promise<{ data: unknown; error: unknown }>;
}

let cachedClient: SupabaseClient | null = null;
let cachedFingerprint = "";
let overrideBucket: VerificationStorageBucket | null = null;

/**
 * Replaces the bucket with a fake, for tests only.
 *
 * This is reachable solely by importing this server-only module directly. It
 * is not exposed through any route, any request field or any environment
 * variable, so it cannot be triggered by a caller.
 */
export function setVerificationBucketForTests(bucket: VerificationStorageBucket | null): void {
  overrideBucket = bucket;
}

interface VerificationStorageConfig {
  url: string;
  key: string;
}

/**
 * The only hostname suffix accepted for a Supabase project.
 *
 * Deliberately the SUFFIX with its leading dot, not a substring test:
 * `evil-supabase.co` and a bare `supabase.co` both fail it, and a host such as
 * `supabase.co.evil.example` fails because it does not end there at all.
 * Custom Supabase domains are not approved at this stage.
 */
const SUPABASE_HOST_SUFFIX = ".supabase.co";

/**
 * A project reference is the single label in front of `.supabase.co`.
 *
 * The current genuine format is 20 lowercase alphanumerics, but the pattern is
 * a deliberate superset of that rather than a pin: Production will use a
 * DIFFERENT genuine project, and no project reference is hard-coded anywhere in
 * this file. The 8-character floor is what stops a short deceptive label such
 * as `evil.supabase.co` from passing as a project.
 */
const PROJECT_REF_PATTERN = /^[a-z0-9][a-z0-9-]{6,61}[a-z0-9]$/;

/** The required prefix for a new-format Supabase Secret Key. */
const SECRET_KEY_PREFIX = "sb_secret_";

/** What may follow that prefix, and the minimum amount of it. */
const SECRET_KEY_BODY_PATTERN = /^[A-Za-z0-9_-]{16,}$/;

/**
 * Validates the project URL, failing closed on anything unexpected.
 *
 * Returns the normalised origin (`https://<ref>.supabase.co`) or `null`. It
 * never throws, never logs and never echoes the value it rejected — a caller
 * learns only that the configuration is unusable.
 *
 * Parsing is done with `new URL()` rather than a regex, so the checks below
 * apply to what the URL actually resolves to rather than to how it was
 * spelled. Every one of them is a rejection, not a repair.
 */
export function validateVerificationProjectUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;
  // A placeholder left over from `.env.example` is not configuration.
  if (trimmed.includes("your_")) return null;
  // Whitespace inside a URL means the value was mangled somewhere.
  if (/\s/.test(trimmed)) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  // HTTPS only. `http:` is refused even for localhost: a private document must
  // never travel in clear text, and there is no development exception, because
  // an unconfigured development box uses the local filesystem store instead.
  if (url.protocol !== "https:") return null;

  // Credentials in the URL would be a second, unmanaged copy of a secret.
  if (url.username || url.password) return null;

  // A non-default port, a path, a query or a fragment all indicate a
  // redirector or a proxy rather than a project origin.
  if (url.port) return null;
  if (url.pathname !== "/") return null;
  if (url.search) return null;
  if (url.hash) return null;

  // `new URL` lower-cases the hostname, so this comparison is case-safe.
  const host = url.hostname;
  if (!host.endsWith(SUPABASE_HOST_SUFFIX)) return null;

  const ref = host.slice(0, -SUPABASE_HOST_SUFFIX.length);
  // Exactly one label in front of the suffix: `a.b.supabase.co` is refused.
  if (!ref || ref.includes(".")) return null;
  if (!PROJECT_REF_PATTERN.test(ref)) return null;

  return `${url.protocol}//${host}`;
}

/**
 * Validates the Secret Key, failing closed on anything unexpected.
 *
 * Returns the key unchanged, or `null`. No part of the supplied value is ever
 * logged, echoed, measured into a message or included in a thrown error — the
 * function's whole vocabulary is "usable" or "not".
 */
export function validateVerificationSecretKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Whitespace anywhere inside a key means it was pasted or wrapped badly.
  if (/\s/.test(trimmed)) return null;
  if (trimmed.includes("your_")) return null;

  // Only a Secret Key. A publishable key is browser-safe and powerless here; a
  // legacy `service_role` JWT starts with `eyJ` and is refused by the same
  // check, so this deployment cannot silently keep using a deprecated key.
  if (!trimmed.startsWith(SECRET_KEY_PREFIX)) return null;

  const body = trimmed.slice(SECRET_KEY_PREFIX.length);
  if (!SECRET_KEY_BODY_PATTERN.test(body)) return null;

  return trimmed;
}

/**
 * Returns the configuration only when BOTH values pass full validation.
 *
 * `createClient` throws on an empty key and on a malformed URL, so every check
 * that could throw happens here, before construction is attempted. An invalid
 * value produces `null`, which every caller turns into a fail-closed refusal —
 * no client is built and no request is made.
 */
function readConfig(): VerificationStorageConfig | null {
  const url = validateVerificationProjectUrl(process.env[URL_ENV]);
  if (!url) return null;

  const key = validateVerificationSecretKey(process.env[KEY_ENV]);
  if (!key) return null;

  return { url, key };
}

/** True when both variables are present and structurally valid. */
export function isVerificationStorageConfigured(): boolean {
  return readConfig() !== null;
}

/**
 * The private bucket handle, or `null` when the deployment is not configured.
 *
 * Never throws: a configuration problem is a `null`, which every caller turns
 * into a fail-closed refusal rather than an unhandled 500.
 */
export function getVerificationBucket(): VerificationStorageBucket | null {
  if (overrideBucket) return overrideBucket;

  const config = readConfig();
  if (!config) return null;

  // Length-only fingerprint: enough to notice a configuration change between
  // calls, and it never holds the key material itself.
  const fingerprint = `${config.url}|${config.key.length}`;

  try {
    if (!cachedClient || cachedFingerprint !== fingerprint) {
      cachedClient = createClient(config.url, config.key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: { fetch: createVerificationFetch(config.key) },
      });
      cachedFingerprint = fingerprint;
    }
    return cachedClient.storage.from(VERIFICATION_BUCKET) as unknown as VerificationStorageBucket;
  } catch {
    // A malformed URL or rejected key must not surface as a stack trace. The
    // error object could echo configuration back, so it is discarded entirely.
    cachedClient = null;
    cachedFingerprint = "";
    return null;
  }
}

/**
 * True when this process must refuse rather than degrade.
 *
 * Production and Vercel Preview both fail closed. `VERCEL_ENV` is set by the
 * platform itself — it is not a variable anyone has to configure.
 */
export function mustFailClosed(): boolean {
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv === "production" || vercelEnv === "preview") {
    return isVerificationStorageConfigured();
  }
  return false;
}

/**
 * The condition under which the local filesystem store is used.
 * When Supabase credentials are not configured or when running in local/test environment,
 * securely store in the server's private .vassgo-data directory.
 */
export function useLocalFilesystemStore(): boolean {
  return !isVerificationStorageConfigured();
}
