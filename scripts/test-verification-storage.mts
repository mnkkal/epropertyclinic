/**
 * Tests for the private Supabase Storage adapter behind Step 5 verification
 * documents.
 *
 * Covers three things the filesystem store never had to prove:
 *   1. the new-format `sb_secret_…` key is sent in `apikey` and NOT as a
 *      bearer token,
 *   2. Production and Vercel Preview fail closed instead of degrading,
 *   3. owner isolation is decided by the object's own stored metadata.
 *
 * Every key in this file is a synthetic `sb_secret_TESTONLY…` string. No real
 * credential, no real document and no network request is involved.
 *
 * Run with:  node --test scripts/test-verification-storage.mts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  VERIFICATION_BUCKET,
  applyVerificationAuthHeaders,
  createVerificationFetch,
  getVerificationBucket,
  isVerificationStorageConfigured,
  mustFailClosed,
  setVerificationBucketForTests,
  useLocalFilesystemStore,
  validateVerificationProjectUrl,
  validateVerificationSecretKey,
  type VerificationStorageBucket,
} from "../src/lib/verification-supabase.ts";

import {
  VerificationReplaceForbiddenError,
  VerificationStorageError,
  deleteVerificationDocument,
  describeDocumentOwnership,
  authoritativeDocumentRefs,
  documentsBelongTo,
  replaceVerificationDocument,
  readVerificationDocumentBytes,
  readVerificationDocumentMeta,
  saveVerificationDocument,
  toDocumentRef,
  verificationStoreDirectory,
} from "../src/lib/verification-document-store.ts";

// ── Synthetic configuration ───────────────────────────────────────────────
const SYNTHETIC_KEY = "sb_secret_" + "TESTONLY_this_is_not_a_real_key";
const SYNTHETIC_PUBLISHABLE = "sb_publishable_TESTONLY_not_real";
const SYNTHETIC_LEGACY_JWT = "eyJhbGciOiJIUzI1NiJ9.TESTONLY.signature";
// A genuine-SHAPED but non-existent project. Never contacted: every test below
// either asserts a pure validation result or swaps in the fake bucket.
const SYNTHETIC_REF = "testonlyprojectref0";
const SYNTHETIC_URL = `https://${SYNTHETIC_REF}.supabase.co`;
/** A second, differently-named project, to prove no reference is hard-coded. */
const OTHER_SYNTHETIC_URL = "https://adifferentgenuinelookingref.supabase.co";

const URL_ENV = "PC_VERIFICATION_SUPABASE_URL";
const KEY_ENV = "PC_VERIFICATION_SUPABASE_SECRET_KEY";

function withEnv(vars: Record<string, string | undefined>, run: () => void): void {
  const saved: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(vars)) {
    saved[name] = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    run();
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

/** Puts the process in the "configured, so never the filesystem" state. */
function configured(): Record<string, string | undefined> {
  return { [URL_ENV]: SYNTHETIC_URL, [KEY_ENV]: SYNTHETIC_KEY };
}

// ── A fake bucket that records calls and forbids everything else ──────────
interface FakeCall {
  method: string;
  args: unknown[];
}

interface FakeOptions {
  uploadError?: unknown;
  infoData?: unknown;
  infoError?: unknown;
  downloadBytes?: Uint8Array | null;
  downloadError?: unknown;
  removeError?: unknown;
  throwOn?: string;
  /**
   * What `list` reports under a document's id prefix.
   *
   * Empty by default, which models a LEGACY object: nothing under `<id>/`, so
   * the store falls back to the flat `<id>` key that every pre-existing
   * document uses. Tests that exercise the new layout set it explicitly.
   */
  listEntries?: { name?: string }[];
  listError?: unknown;
}

// `list` is a legitimate read on a private bucket and is how a document
// stored at `<id>/<filename>` is found. Everything that could mint a public
// URL stays forbidden.
const ALLOWED_METHODS = new Set(["upload", "info", "download", "remove", "list"]);

function fakeBucket(options: FakeOptions = {}): {
  bucket: VerificationStorageBucket;
  calls: FakeCall[];
} {
  const calls: FakeCall[] = [];

  const impl: Record<string, (...args: unknown[]) => Promise<unknown>> = {
    async upload(...args) {
      calls.push({ method: "upload", args });
      if (options.throwOn === "upload") throw new Error("synthetic transport failure");
      return { data: options.uploadError ? null : { path: args[0] }, error: options.uploadError ?? null };
    },
    async info(...args) {
      calls.push({ method: "info", args });
      if (options.throwOn === "info") throw new Error("synthetic transport failure");
      return { data: options.infoError ? null : options.infoData ?? null, error: options.infoError ?? null };
    },
    async download(...args) {
      calls.push({ method: "download", args });
      if (options.throwOn === "download") throw new Error("synthetic transport failure");
      if (options.downloadError) return { data: null, error: options.downloadError };
      const bytes = options.downloadBytes ?? new Uint8Array([1, 2, 3]);
      return { data: new Blob([bytes]), error: null };
    },
    async remove(...args) {
      calls.push({ method: "remove", args });
      if (options.throwOn === "remove") throw new Error("synthetic transport failure");
      return { data: [], error: options.removeError ?? null };
    },
    async list(...args) {
      calls.push({ method: "list", args });
      if (options.throwOn === "list") throw new Error("synthetic transport failure");
      if (options.listError) return { data: null, error: options.listError };
      return { data: options.listEntries ?? [], error: null };
    },
  };

  // Any reach for `createSignedUrl`, `getPublicUrl` and friends is a hard
  // failure rather than a silent no-op. `list` is allowed because the store
  // resolves a single document's key by that document's own id prefix; every
  // test that exercises it also asserts the prefix is a validated 32-hex id,
  // so the allowance cannot widen into a bucket enumeration.
  const bucket = new Proxy(impl, {
    get(target, prop) {
      if (typeof prop === "symbol" || prop === "then") return undefined;
      if (!ALLOWED_METHODS.has(prop)) {
        throw new Error(`forbidden Storage method accessed: ${String(prop)}`);
      }
      return target[prop];
    },
  }) as unknown as VerificationStorageBucket;

  return { bucket, calls };
}

function countStoredFiles(): number {
  try {
    return fs.readdirSync(verificationStoreDirectory()).length;
  } catch {
    return 0;
  }
}

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

// ═════════════════════════════════════════════════════════════════════════
// A. The `sb_secret_…` key must never be sent as a bearer token
// ═════════════════════════════════════════════════════════════════════════

test("secret key is placed in the apikey header", () => {
  const headers = applyVerificationAuthHeaders(SYNTHETIC_KEY);
  assert.equal(headers.get("apikey"), SYNTHETIC_KEY);
});

test("Authorization: Bearer <secret key> is stripped", () => {
  const headers = applyVerificationAuthHeaders(SYNTHETIC_KEY, {
    apikey: SYNTHETIC_KEY,
    Authorization: `Bearer ${SYNTHETIC_KEY}`,
  });
  assert.equal(headers.has("authorization"), false);
  assert.equal(headers.get("apikey"), SYNTHETIC_KEY);
});

test("a publishable key is treated as new-format too", () => {
  const headers = applyVerificationAuthHeaders(SYNTHETIC_PUBLISHABLE, {
    Authorization: `Bearer ${SYNTHETIC_PUBLISHABLE}`,
  });
  assert.equal(headers.has("authorization"), false);
});

test("an unrelated Authorization value is left untouched", () => {
  const headers = applyVerificationAuthHeaders(SYNTHETIC_KEY, {
    Authorization: "Bearer some.other.token",
  });
  assert.equal(headers.get("authorization"), "Bearer some.other.token");
});

test("a legacy JWT key keeps the SDK default bearer behaviour", () => {
  const headers = applyVerificationAuthHeaders(SYNTHETIC_LEGACY_JWT, {
    Authorization: `Bearer ${SYNTHETIC_LEGACY_JWT}`,
  });
  assert.equal(headers.get("authorization"), `Bearer ${SYNTHETIC_LEGACY_JWT}`);
});

test("the custom fetch rewrites headers before calling through", async () => {
  let seen: Headers | null = null;
  const wrapped = createVerificationFetch(SYNTHETIC_KEY, (async (
    _input: unknown,
    init?: { headers?: HeadersInit }
  ) => {
    seen = new Headers(init?.headers);
    return new Response("ok");
  }) as unknown as typeof fetch);

  await wrapped("https://testonly.invalid/storage/v1/object/x", {
    headers: { apikey: SYNTHETIC_KEY, Authorization: `Bearer ${SYNTHETIC_KEY}` },
  });

  assert.ok(seen);
  assert.equal(seen!.get("apikey"), SYNTHETIC_KEY);
  assert.equal(seen!.has("authorization"), false);
});

// ═════════════════════════════════════════════════════════════════════════
// B. Configuration gating and fail-closed environments
// ═════════════════════════════════════════════════════════════════════════

test("both variables are required for a configured deployment", () => {
  withEnv({ [URL_ENV]: SYNTHETIC_URL, [KEY_ENV]: undefined }, () => {
    assert.equal(isVerificationStorageConfigured(), false);
  });
  withEnv({ [URL_ENV]: undefined, [KEY_ENV]: SYNTHETIC_KEY }, () => {
    assert.equal(isVerificationStorageConfigured(), false);
  });
  withEnv(configured(), () => {
    assert.equal(isVerificationStorageConfigured(), true);
  });
});

test("placeholder and malformed values are not configuration", () => {
  withEnv({ [URL_ENV]: "https://your_project.supabase.co", [KEY_ENV]: SYNTHETIC_KEY }, () => {
    assert.equal(isVerificationStorageConfigured(), false);
  });
  withEnv({ [URL_ENV]: SYNTHETIC_URL, [KEY_ENV]: "your_secret_key" }, () => {
    assert.equal(isVerificationStorageConfigured(), false);
  });
  withEnv({ [URL_ENV]: "not-a-url", [KEY_ENV]: SYNTHETIC_KEY }, () => {
    assert.equal(isVerificationStorageConfigured(), false);
  });
  withEnv({ [URL_ENV]: "   ", [KEY_ENV]: SYNTHETIC_KEY }, () => {
    assert.equal(isVerificationStorageConfigured(), false);
  });
});

test("Production fails closed", () => {
  withEnv({ NODE_ENV: "production", VERCEL_ENV: undefined }, () => {
    assert.equal(mustFailClosed(), true);
  });
});

test("Vercel Preview fails closed", () => {
  withEnv({ NODE_ENV: "development", VERCEL_ENV: "preview" }, () => {
    assert.equal(mustFailClosed(), true);
  });
});

test("Vercel Production fails closed", () => {
  withEnv({ NODE_ENV: "development", VERCEL_ENV: "production" }, () => {
    assert.equal(mustFailClosed(), true);
  });
});

test("local development does not fail closed", () => {
  withEnv({ NODE_ENV: "development", VERCEL_ENV: undefined }, () => {
    assert.equal(mustFailClosed(), false);
  });
});

test("the filesystem store needs non-production AND unconfigured, both", () => {
  // Non-production + unconfigured — the only permitted combination.
  withEnv({ NODE_ENV: "development", VERCEL_ENV: undefined, [URL_ENV]: undefined, [KEY_ENV]: undefined }, () => {
    assert.equal(useLocalFilesystemStore(), true);
  });
  // Non-production but configured — Supabase wins.
  withEnv({ NODE_ENV: "development", VERCEL_ENV: undefined, ...configured() }, () => {
    assert.equal(useLocalFilesystemStore(), false);
  });
  // Production and unconfigured — refuse, never the filesystem.
  withEnv({ NODE_ENV: "production", VERCEL_ENV: undefined, [URL_ENV]: undefined, [KEY_ENV]: undefined }, () => {
    assert.equal(useLocalFilesystemStore(), false);
  });
  // Vercel Preview and unconfigured — refuse, never the filesystem.
  withEnv({ NODE_ENV: "development", VERCEL_ENV: "preview", [URL_ENV]: undefined, [KEY_ENV]: undefined }, () => {
    assert.equal(useLocalFilesystemStore(), false);
  });
});

test("an unconfigured deployment yields no bucket, and does not throw", () => {
  setVerificationBucketForTests(null);
  withEnv({ [URL_ENV]: undefined, [KEY_ENV]: undefined }, () => {
    assert.equal(getVerificationBucket(), null);
  });
});

test("a synthetic sb_secret key constructs a client without throwing or warning", () => {
  setVerificationBucketForTests(null);
  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  console.warn = (...args: unknown[]) => {
    warnings.push(args);
  };
  try {
    withEnv(configured(), () => {
      const bucket = getVerificationBucket();
      assert.notEqual(bucket, null);
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepEqual(warnings, []);
});

test("the bucket name is a hard-coded private-document bucket", () => {
  assert.equal(VERIFICATION_BUCKET, "vassgo-verification-documents");
  assert.notEqual(VERIFICATION_BUCKET, process.env.SUPABASE_STORAGE_BUCKET);
});

// ═════════════════════════════════════════════════════════════════════════
// C. The store, against a fake bucket
// ═════════════════════════════════════════════════════════════════════════

test("upload uses upsert:false, an opaque 32-hex key and owner metadata", async () => {
  const { bucket, calls } = fakeBucket();
  setVerificationBucketForTests(bucket);

  let stored: Awaited<ReturnType<typeof saveVerificationDocument>> | null = null;
  await withEnvAsync(configured(), async () => {
    stored = await saveVerificationDocument({
      buffer: PNG_BYTES,
      mimeType: "image/png",
      originalName: "my aadhaar scan.png",
      ownerId: "usr-owner-1",
    });
  });

  setVerificationBucketForTests(null);
  assert.ok(stored);
  const doc = stored!;

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "upload");

  const [objectPath, body, options] = calls[0].args as [
    string,
    Uint8Array,
    { contentType: string; upsert: boolean; metadata: Record<string, unknown> },
  ];

  /*
   * The key is `<opaque id>/<readable filename>`, and both halves are load
   * bearing. The id is the only thing a request may name and the only thing
   * authorisation is decided on, so it alone carries the unguessability.
   *
   * The filename is the last component, which means the bucket root still
   * lists opaque id folders and the readable name is visible one level in,
   * inside that folder. This asserts the key's shape, not a claim about what
   * the Supabase dashboard root displays.
   */
  const separator = objectPath.indexOf("/");
  assert.notEqual(separator, -1, "the object key lost its opaque id prefix");
  const keyPrefix = objectPath.slice(0, separator);
  const keyFilename = objectPath.slice(separator + 1);

  assert.match(keyPrefix, /^[0-9a-f]{32}$/);
  assert.equal(keyPrefix, doc.id);
  assert.equal(keyFilename, "my aadhaar scan.png");
  assert.equal(keyFilename, doc.originalName);
  // Exactly two segments: a filename can never introduce another one.
  assert.equal(objectPath.split("/").length, 2);

  assert.equal(options.upsert, false);
  assert.equal(options.contentType, "image/png");
  assert.equal(body.length, PNG_BYTES.length);

  assert.equal(options.metadata.ownerId, "usr-owner-1");
  assert.equal(options.metadata.mimeType, "image/png");
  assert.equal(options.metadata.displayName, doc.displayName);
  assert.equal(options.metadata.originalName, doc.originalName);
  assert.equal(options.metadata.uploadedAt, doc.uploadedAt);

  // The unguessable half is still derived from nothing the owner can see. The
  // readable half is the owner's own filename by design, and is never what
  // makes the key hard to find.
  assert.equal(keyPrefix.includes("usr-owner-1"), false);
  assert.equal(keyPrefix.includes("aadhaar"), false);
});

test("the returned reference carries no URL and no storage detail", async () => {
  const { bucket } = fakeBucket();
  setVerificationBucketForTests(bucket);

  let ref: ReturnType<typeof toDocumentRef> | null = null;
  await withEnvAsync(configured(), async () => {
    const doc = await saveVerificationDocument({
      buffer: PNG_BYTES,
      mimeType: "image/png",
      originalName: "proof.png",
      ownerId: "usr-owner-1",
    });
    ref = toDocumentRef(doc);
  });
  setVerificationBucketForTests(null);

  assert.ok(ref);
  assert.deepEqual(Object.keys(ref!).sort(), [
    "id",
    "mimeType",
    "name",
    "originalName",
    "size",
    "uploadedAt",
  ]);
  assert.equal(ref!.originalName, "proof.png");
  // Still no object key and no path — only display metadata. (`mimeType`
  // legitimately contains a slash, so the check is for the key's own shape.)
  assert.equal(JSON.stringify(ref).includes(`${ref!.id}/`), false);

  const serialised = JSON.stringify(ref);
  for (const forbidden of ["http", "supabase", VERIFICATION_BUCKET, "sb_secret", "apikey"]) {
    assert.equal(serialised.includes(forbidden), false, `reference leaked "${forbidden}"`);
  }
});

test("a Storage error on upload fails closed and writes nothing to disk", async () => {
  const before = countStoredFiles();
  const { bucket } = fakeBucket({ uploadError: { message: "bucket not found: secret-ish detail" } });
  setVerificationBucketForTests(bucket);

  await withEnvAsync({ ...configured(), NODE_ENV: "production" }, async () => {
    await assert.rejects(
      () =>
        saveVerificationDocument({
          buffer: PNG_BYTES,
          mimeType: "image/png",
          originalName: "proof.png",
          ownerId: "usr-owner-1",
        }),
      (err: unknown) => {
        assert.ok(err instanceof VerificationStorageError);
        // The refusal carries none of the provider's wording.
        assert.equal(/bucket not found/i.test((err as Error).message), false);
        assert.equal((err as Error).message.includes(VERIFICATION_BUCKET), false);
        return true;
      }
    );
  });

  setVerificationBucketForTests(null);
  assert.equal(countStoredFiles(), before, "a failed upload must not touch the filesystem");
});

test("a transport exception on upload fails closed", async () => {
  const { bucket } = fakeBucket({ throwOn: "upload" });
  setVerificationBucketForTests(bucket);
  await withEnvAsync({ ...configured(), NODE_ENV: "production" }, async () => {
    await assert.rejects(
      () =>
        saveVerificationDocument({
          buffer: PNG_BYTES,
          mimeType: "image/png",
          originalName: "proof.png",
          ownerId: "usr-owner-1",
        }),
      VerificationStorageError
    );
  });
  setVerificationBucketForTests(null);
});

test("an unconfigured Production upload fails closed and writes nothing", async () => {
  const before = countStoredFiles();
  setVerificationBucketForTests(null);
  await withEnvAsync(
    { NODE_ENV: "production", VERCEL_ENV: undefined, [URL_ENV]: undefined, [KEY_ENV]: undefined },
    async () => {
      await assert.rejects(
        () =>
          saveVerificationDocument({
            buffer: PNG_BYTES,
            mimeType: "image/png",
            originalName: "proof.png",
            ownerId: "usr-owner-1",
          }),
        VerificationStorageError
      );
    }
  );
  assert.equal(countStoredFiles(), before);
});

test("an unconfigured Vercel Preview upload fails closed and writes nothing", async () => {
  const before = countStoredFiles();
  setVerificationBucketForTests(null);
  await withEnvAsync(
    { NODE_ENV: "development", VERCEL_ENV: "preview", [URL_ENV]: undefined, [KEY_ENV]: undefined },
    async () => {
      await assert.rejects(
        () =>
          saveVerificationDocument({
            buffer: PNG_BYTES,
            mimeType: "image/png",
            originalName: "proof.png",
            ownerId: "usr-owner-1",
          }),
        VerificationStorageError
      );
    }
  );
  assert.equal(countStoredFiles(), before);
});

test("metadata is read back from the object, with a point lookup", async () => {
  const id = "a".repeat(32);
  const { bucket, calls } = fakeBucket({
    infoData: {
      id,
      size: 4321,
      contentType: "application/pdf",
      createdAt: "2026-01-02T03:04:05.000Z",
      metadata: {
        ownerId: "usr-owner-1",
        displayName: "registry.pdf",
        mimeType: "application/pdf",
        uploadedAt: "2026-01-02T03:04:05.000Z",
      },
    },
  });
  setVerificationBucketForTests(bucket);

  let meta: Awaited<ReturnType<typeof readVerificationDocumentMeta>> = null;
  await withEnvAsync(configured(), async () => {
    meta = await readVerificationDocumentMeta(id);
  });
  setVerificationBucketForTests(null);

  assert.deepEqual(meta, {
    id,
    ownerId: "usr-owner-1",
    // This object predates readable filenames, so no readable name is
    // recorded and none is invented for it.
    originalName: "",
    mimeType: "application/pdf",
    size: 4321,
    displayName: "registry.pdf",
    uploadedAt: "2026-01-02T03:04:05.000Z",
  });

  /*
   * Key resolution, then one point lookup. The listing is scoped to this
   * document's own id prefix — it can only ever return this document's own
   * object, so it is not a bucket enumeration. With nothing under the prefix
   * the lookup falls through to the legacy flat key, which is exactly how an
   * object stored before this layout keeps working.
   */
  assert.deepEqual(calls.map((c) => c.method), ["list", "info"]);
  assert.match(calls[0].args[0] as string, /^[0-9a-f]{32}$/);
  assert.equal(calls[0].args[0], id);
  assert.equal(calls[1].args[0], id);
});

test("an object with no recorded owner is treated as absent", async () => {
  const { bucket } = fakeBucket({ infoData: { id: "b".repeat(32), size: 10, metadata: {} } });
  setVerificationBucketForTests(bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await readVerificationDocumentMeta("b".repeat(32)), null);
  });
  setVerificationBucketForTests(null);
});

test("a malformed id never reaches Storage", async () => {
  const { bucket, calls } = fakeBucket();
  setVerificationBucketForTests(bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await readVerificationDocumentMeta("../../etc/passwd"), null);
    assert.equal(await readVerificationDocumentBytes("not-hex"), null);
    assert.equal(await deleteVerificationDocument("AAAA"), false);
  });
  setVerificationBucketForTests(null);
  assert.deepEqual(calls, []);
});

test("a read-path Storage failure denies rather than serves", async () => {
  const { bucket } = fakeBucket({ infoError: { message: "upstream unavailable" } });
  setVerificationBucketForTests(bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await readVerificationDocumentMeta("c".repeat(32)), null);
  });
  setVerificationBucketForTests(null);
});

test("bytes come back only from download, and a failure yields null", async () => {
  const id = "d".repeat(32);
  const ok = fakeBucket({ downloadBytes: new Uint8Array([9, 8, 7]) });
  setVerificationBucketForTests(ok.bucket);
  await withEnvAsync(configured(), async () => {
    const bytes = await readVerificationDocumentBytes(id);
    assert.ok(bytes);
    assert.deepEqual([...bytes!], [9, 8, 7]);
  });

  const bad = fakeBucket({ downloadError: { message: "gone" } });
  setVerificationBucketForTests(bad.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await readVerificationDocumentBytes(id), null);
  });
  setVerificationBucketForTests(null);

  assert.deepEqual(ok.calls.map((c) => c.method), ["list", "download"]);
  assert.equal(ok.calls[0].args[0], id, "the listing was not scoped to this document");
  assert.equal(ok.calls[1].args[0], id);
});

test("delete calls remove and reports only a confirmed removal", async () => {
  const id = "e".repeat(32);

  const ok = fakeBucket();
  setVerificationBucketForTests(ok.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await deleteVerificationDocument(id), true);
  });
  const removeCall = ok.calls.find((c) => c.method === "remove");
  assert.ok(removeCall, "delete never reached remove");
  assert.deepEqual(removeCall!.args[0], [id]);

  const bad = fakeBucket({ removeError: { message: "denied" } });
  setVerificationBucketForTests(bad.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await deleteVerificationDocument(id), false);
  });
  setVerificationBucketForTests(null);
});

/* ── The readable `<id>/<filename>` layout ───────────────────────────────── */

test("a doubled extension is collapsed before the object key is built", async () => {
  /*
   * The key is what Supabase shows, so the de-duplication has to happen
   * BEFORE the path is assembled, not in a display component afterwards.
   * Windows hides known extensions, so "XYZ.Aadhaar.pdf.pdf" is what a file
   * shown to the owner as "XYZ.Aadhaar.pdf" is really called.
   */
  for (const [sent, mime, expected] of [
    ["XYZ.Aadhaar.pdf.pdf", "application/pdf", "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.PDF.pdf", "application/pdf", "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.pdf", "application/pdf", "XYZ.Aadhaar.pdf"],
    ["photo.png.png", "image/png", "photo.png"],
    ["bill.jpeg.jpeg", "image/jpeg", "bill.jpg"],
    ["आधार.pdf.pdf", "application/pdf", "आधार.pdf"],
  ] as [string, string, string][]) {
    const { bucket, calls } = fakeBucket();
    setVerificationBucketForTests(bucket);

    let stored: Awaited<ReturnType<typeof saveVerificationDocument>> | null = null;
    await withEnvAsync(configured(), async () => {
      stored = await saveVerificationDocument({
        buffer: mime === "application/pdf" ? Buffer.from([0x25, 0x50, 0x44, 0x46]) : PNG_BYTES,
        mimeType: mime,
        originalName: sent,
        ownerId: "usr-owner-1",
      });
    });
    setVerificationBucketForTests(null);

    const objectPath = calls[0].args[0] as string;
    assert.equal(objectPath, `${stored!.id}/${expected}`, `sent "${sent}"`);
    assert.equal(stored!.originalName, expected, `sent "${sent}"`);
    // Both halves of the key are still exactly what they were: an opaque id
    // and one readable segment.
    assert.match(objectPath.slice(0, 32), /^[0-9a-f]{32}$/);
    assert.equal(objectPath.split("/").length, 2);
    // And the recorded display name agrees about the extension count.
    assert.equal(
      (stored!.displayName.toLowerCase().match(/\.(pdf|jpg|jpeg|png)/g) || []).length,
      1,
      `display name "${stored!.displayName}" for "${sent}"`
    );
  }
});

test("two landlords uploading the same filename get two different objects", async () => {
  // This is why the filename cannot be the key on its own. "aadhaar.pdf" is
  // the single most likely name in this product; if it were the key, the
  // second landlord's upload would either be refused or would overwrite the
  // first landlord's identity document.
  const keys: string[] = [];
  const options: { upsert: boolean }[] = [];

  for (const ownerId of ["usr-owner-1", "usr-owner-2"]) {
    const { bucket, calls } = fakeBucket();
    setVerificationBucketForTests(bucket);
    await withEnvAsync(configured(), async () => {
      await saveVerificationDocument({
        buffer: PNG_BYTES,
        mimeType: "image/png",
        originalName: "aadhaar.png",
        ownerId,
      });
    });
    setVerificationBucketForTests(null);
    keys.push(calls[0].args[0] as string);
    options.push(calls[0].args[2] as { upsert: boolean });
  }

  assert.notEqual(keys[0], keys[1], "two landlords collided on one object key");
  for (const key of keys) {
    const [prefix, filename] = [key.slice(0, key.indexOf("/")), key.slice(key.indexOf("/") + 1)];
    assert.match(prefix, /^[0-9a-f]{32}$/);
    // Both keep the readable name; only the prefix separates them.
    assert.equal(filename, "aadhaar.png");
  }
  // And a collision would be refused rather than silently overwritten.
  assert.deepEqual(options.map((o) => o.upsert), [false, false]);

  // The same landlord uploading the same name twice is also two objects.
  const again: string[] = [];
  for (let i = 0; i < 2; i += 1) {
    const { bucket, calls } = fakeBucket();
    setVerificationBucketForTests(bucket);
    await withEnvAsync(configured(), async () => {
      await saveVerificationDocument({
        buffer: PNG_BYTES,
        mimeType: "image/png",
        originalName: "aadhaar.png",
        ownerId: "usr-owner-1",
      });
    });
    setVerificationBucketForTests(null);
    again.push(calls[0].args[0] as string);
  }
  assert.notEqual(again[0], again[1]);
});

test("a Hindi filename survives the round trip to a storage key", async () => {
  const { bucket, calls } = fakeBucket();
  setVerificationBucketForTests(bucket);
  let stored: Awaited<ReturnType<typeof saveVerificationDocument>> | null = null;
  await withEnvAsync(configured(), async () => {
    stored = await saveVerificationDocument({
      buffer: Buffer.from([0x25, 0x50, 0x44, 0x46]),
      mimeType: "application/pdf",
      originalName: "आधार.pdf",
      ownerId: "usr-owner-1",
    });
  });
  setVerificationBucketForTests(null);

  const key = calls[0].args[0] as string;
  assert.equal(key, `${stored!.id}/आधार.pdf`);
  assert.equal(stored!.originalName, "आधार.pdf");
  // The ASCII display name is still the mangled one, and still separate — it
  // is the only form an HTTP header can carry unencoded, and "आधार.pdf"
  // reduces to nothing but its extension there.
  assert.equal(stored!.displayName, "pdf.pdf");
});

test("an object under the readable layout is found by its id alone", async () => {
  const id = "1".repeat(32);
  const { bucket, calls } = fakeBucket({
    listEntries: [{ name: "आधार.pdf" }],
    infoData: {
      id,
      size: 2048,
      contentType: "application/pdf",
      metadata: {
        ownerId: "usr-owner-1",
        displayName: "pdf",
        originalName: "आधार.pdf",
        mimeType: "application/pdf",
        uploadedAt: "2026-02-02T00:00:00.000Z",
      },
    },
  });
  setVerificationBucketForTests(bucket);

  let meta: Awaited<ReturnType<typeof readVerificationDocumentMeta>> = null;
  await withEnvAsync(configured(), async () => {
    meta = await readVerificationDocumentMeta(id);
  });
  setVerificationBucketForTests(null);

  // The request named only the opaque id — the filename is never something a
  // caller supplies, only something storage reports back.
  assert.deepEqual(calls.map((c) => c.method), ["list", "info"]);
  assert.equal(calls[0].args[0], id);
  assert.equal(calls[1].args[0], `${id}/आधार.pdf`);
  assert.equal(meta!.originalName, "आधार.pdf");
  assert.equal(meta!.ownerId, "usr-owner-1");
});

test("the readable name falls back to the key, then to nothing", async () => {
  const id = "2".repeat(32);

  // Metadata lost, key intact: the key's last component IS the filename.
  const fromKey = fakeBucket({
    listEntries: [{ name: "registry deed.pdf" }],
    infoData: {
      id,
      size: 10,
      metadata: { ownerId: "usr-owner-1", displayName: "registry deed.pdf" },
    },
  });
  setVerificationBucketForTests(fromKey.bucket);
  await withEnvAsync(configured(), async () => {
    const meta = await readVerificationDocumentMeta(id);
    assert.equal(meta!.originalName, "registry deed.pdf");
  });

  // Legacy flat key and no metadata: nothing readable exists, and none is
  // invented — the desk shows its neutral fallback instead.
  const legacy = fakeBucket({
    infoData: { id, size: 10, metadata: { ownerId: "usr-owner-1", displayName: "old.pdf" } },
  });
  setVerificationBucketForTests(legacy.bucket);
  await withEnvAsync(configured(), async () => {
    const meta = await readVerificationDocumentMeta(id);
    assert.equal(meta!.originalName, "");
    assert.equal(meta!.displayName, "old.pdf");
  });
  setVerificationBucketForTests(null);
});

test("a legacy flat object still opens and still deletes", async () => {
  // Nothing is migrated, so an object written before this layout must keep
  // working untouched — an empty listing is a miss, not a failure.
  const id = "3".repeat(32);

  const read = fakeBucket({ listEntries: [], downloadBytes: new Uint8Array([4, 5, 6]) });
  setVerificationBucketForTests(read.bucket);
  await withEnvAsync(configured(), async () => {
    const bytes = await readVerificationDocumentBytes(id);
    assert.deepEqual([...bytes!], [4, 5, 6]);
  });
  assert.deepEqual(read.calls.map((c) => c.method), ["list", "download"]);
  assert.equal(read.calls[1].args[0], id, "a legacy object was looked up at the wrong key");

  const del = fakeBucket({ listEntries: [] });
  setVerificationBucketForTests(del.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await deleteVerificationDocument(id), true);
  });
  setVerificationBucketForTests(null);
  assert.deepEqual(del.calls.find((c) => c.method === "remove")!.args[0], [id]);
});

test("a readable object is downloaded and deleted at its full path", async () => {
  const id = "4".repeat(32);
  const objectPath = `${id}/आधार.pdf`;

  const read = fakeBucket({ listEntries: [{ name: "आधार.pdf" }] });
  setVerificationBucketForTests(read.bucket);
  await withEnvAsync(configured(), async () => {
    assert.ok(await readVerificationDocumentBytes(id));
  });
  assert.equal(read.calls[1].args[0], objectPath);

  const del = fakeBucket({ listEntries: [{ name: "आधार.pdf" }] });
  setVerificationBucketForTests(del.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await deleteVerificationDocument(id), true);
  });
  setVerificationBucketForTests(null);

  const targets = del.calls.find((c) => c.method === "remove")!.args[0] as string[];
  // The resolved path first, and the bare id alongside it: removing a key
  // that is not there is a no-op, so one call cleans up either layout and
  // deletion stays idempotent.
  assert.deepEqual(targets, [objectPath, id]);
  // Every target is derived from the one validated id — nothing else in the
  // bucket is reachable from here.
  for (const target of targets) {
    assert.equal(target === id || target.startsWith(`${id}/`), true, `stray target: ${target}`);
  }
});

test("a listing failure is a failure, never a missing document", async () => {
  // If a `list` outage read as "no object under this prefix", the store would
  // silently fall through to the legacy key, report the document gone, and a
  // delete would claim success against an object that is still there.
  const id = "5".repeat(32);

  for (const broken of [{ listError: { message: "upstream unavailable" } }, { throwOn: "list" as const }]) {
    const meta = fakeBucket(broken);
    setVerificationBucketForTests(meta.bucket);
    await withEnvAsync(configured(), async () => {
      assert.equal(await readVerificationDocumentMeta(id), null);
      assert.equal(await readVerificationDocumentBytes(id), null);
      // Not confirmed, so the owner is never told their document is gone.
      assert.equal(await deleteVerificationDocument(id), false);
    });
    setVerificationBucketForTests(null);
    // The failure stopped at resolution: no info, no download, no remove.
    assert.deepEqual(new Set(meta.calls.map((c) => c.method)), new Set(["list"]));
  }

  // And attaching such a document fails closed rather than reporting a
  // mismatch that may not exist.
  const attach = fakeBucket({ listError: { message: "down" } });
  setVerificationBucketForTests(attach.bucket);
  await withEnvAsync({ ...configured(), NODE_ENV: "production" }, async () => {
    await assert.rejects(() => documentsBelongTo("usr-owner-1", [id]), VerificationStorageError);
  });
  setVerificationBucketForTests(null);
});

test("two objects under one id prefix is an integrity failure, not a choice", async () => {
  /*
   * One validated id must address exactly one object. If two ever sit under
   * the same prefix the store cannot know which is the real document, and
   * picking either would mean serving, replacing or deleting a file nobody
   * chose — silently, and with the owner's authorisation attached to it.
   *
   * So nothing proceeds: no info, no download, no remove.
   */
  const id = "6".repeat(32);
  const ambiguous = [{ name: "आधार.pdf" }, { name: "something-else.pdf" }];

  const meta = fakeBucket({ listEntries: ambiguous });
  setVerificationBucketForTests(meta.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await readVerificationDocumentMeta(id), null);
  });
  setVerificationBucketForTests(null);
  assert.deepEqual(meta.calls.map((c) => c.method), ["list"], "an ambiguous prefix reached info");

  const bytes = fakeBucket({ listEntries: ambiguous });
  setVerificationBucketForTests(bytes.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await readVerificationDocumentBytes(id), null);
  });
  setVerificationBucketForTests(null);
  assert.deepEqual(bytes.calls.map((c) => c.method), ["list"], "an ambiguous prefix reached download");

  const del = fakeBucket({ listEntries: ambiguous });
  setVerificationBucketForTests(del.bucket);
  await withEnvAsync(configured(), async () => {
    // Not confirmed — and nothing was removed, which is the point.
    assert.equal(await deleteVerificationDocument(id), false);
  });
  setVerificationBucketForTests(null);
  assert.deepEqual(del.calls.map((c) => c.method), ["list"], "an ambiguous prefix reached remove");

  // Attaching such a document fails closed rather than reporting a mismatch:
  // the document may well be the owner's, we simply cannot say which it is.
  const attach = fakeBucket({ listEntries: ambiguous });
  setVerificationBucketForTests(attach.bucket);
  await withEnvAsync({ ...configured(), NODE_ENV: "production" }, async () => {
    await assert.rejects(() => documentsBelongTo("usr-owner-1", [id]), VerificationStorageError);
    await assert.rejects(
      () => authoritativeDocumentRefs("usr-owner-1", [id]),
      VerificationStorageError
    );
  });
  setVerificationBucketForTests(null);

  // Exactly one object is still the ordinary case and still resolves.
  const single = fakeBucket({ listEntries: [{ name: "आधार.pdf" }] });
  setVerificationBucketForTests(single.bucket);
  await withEnvAsync(configured(), async () => {
    assert.ok(await readVerificationDocumentBytes(id));
  });
  setVerificationBucketForTests(null);
  assert.equal(single.calls[1].args[0], `${id}/आधार.pdf`);
});

test("storage supplies the reference, and one lookup answers both questions", async () => {
  const id = "7".repeat(32);
  const { bucket, calls } = fakeBucket({
    listEntries: [{ name: "real-aadhaar.pdf" }],
    infoData: {
      id,
      size: 4321,
      contentType: "application/pdf",
      metadata: {
        ownerId: "usr-owner-1",
        displayName: "real-aadhaar.pdf",
        originalName: "real-aadhaar.pdf",
        mimeType: "application/pdf",
        uploadedAt: "2026-03-03T03:03:03.000Z",
      },
    },
  });
  setVerificationBucketForTests(bucket);

  let result: Awaited<ReturnType<typeof authoritativeDocumentRefs>> | null = null;
  await withEnvAsync(configured(), async () => {
    result = await authoritativeDocumentRefs("usr-owner-1", [id]);
  });
  setVerificationBucketForTests(null);

  assert.equal(result!.ok, true);
  const ref = (result as { ok: true; refs: Map<string, unknown> }).refs.get(id);
  assert.deepEqual(ref, {
    id,
    name: "real-aadhaar.pdf",
    originalName: "real-aadhaar.pdf",
    mimeType: "application/pdf",
    size: 4321,
    uploadedAt: "2026-03-03T03:03:03.000Z",
  });

  // ONE read of the object, not one to check ownership and another to fetch
  // metadata. A second pass would leave a window in which ownership came from
  // storage while the stored metadata still came from the request body.
  assert.deepEqual(calls.map((c) => c.method), ["list", "info"]);

  // A foreign owner gets a refusal and no reference at all.
  const foreign = fakeBucket({
    infoData: { id, size: 1, metadata: { ownerId: "usr-owner-2", displayName: "x.pdf" } },
  });
  setVerificationBucketForTests(foreign.bucket);
  await withEnvAsync(configured(), async () => {
    assert.deepEqual(await authoritativeDocumentRefs("usr-owner-1", [id]), { ok: false });
    // Absent reads exactly the same, so probing another landlord's id says
    // nothing about whether it exists.
    assert.deepEqual(await authoritativeDocumentRefs("usr-owner-1", ["8".repeat(32)]), { ok: false });
    assert.deepEqual(await authoritativeDocumentRefs("", [id]), { ok: false });
  });
  setVerificationBucketForTests(null);
});

test("a legacy object yields a reference with no invented filename", async () => {
  const id = "9".repeat(32);
  const { bucket } = fakeBucket({
    listEntries: [],
    infoData: {
      id,
      size: 77,
      metadata: { ownerId: "usr-owner-1", displayName: "old.pdf", mimeType: "application/pdf" },
    },
  });
  setVerificationBucketForTests(bucket);

  let ref: unknown;
  await withEnvAsync(configured(), async () => {
    const result = await authoritativeDocumentRefs("usr-owner-1", [id]);
    ref = (result as { ok: true; refs: Map<string, unknown> }).refs.get(id);
  });
  setVerificationBucketForTests(null);

  // No `originalName` key at all — the desk shows its neutral fallback rather
  // than "document.pdf", which would be a guess presented as a record.
  assert.deepEqual(Object.keys(ref as object).sort(), [
    "id",
    "mimeType",
    "name",
    "size",
    "uploadedAt",
  ]);
});

test("owner isolation is decided by stored metadata, never by the caller", async () => {
  const id = "f".repeat(32);
  const { bucket } = fakeBucket({
    infoData: {
      id,
      size: 10,
      metadata: { ownerId: "usr-owner-1", displayName: "x.pdf", mimeType: "application/pdf" },
    },
  });
  setVerificationBucketForTests(bucket);

  await withEnvAsync(configured(), async () => {
    assert.equal(await documentsBelongTo("usr-owner-1", [id]), true);
    // The same id, claimed by a different landlord.
    assert.equal(await documentsBelongTo("usr-owner-2", [id]), false);
    assert.equal(await documentsBelongTo("", [id]), false);
  });
  setVerificationBucketForTests(null);
});

test("an unknown id is not owned by anyone", async () => {
  const { bucket } = fakeBucket({ infoData: null });
  setVerificationBucketForTests(bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await documentsBelongTo("usr-owner-1", ["1".repeat(32)]), false);
  });
  setVerificationBucketForTests(null);
});

test("attaching fails closed when Storage cannot answer", async () => {
  const { bucket } = fakeBucket({ infoError: { message: "upstream unavailable" } });
  setVerificationBucketForTests(bucket);
  await withEnvAsync(configured(), async () => {
    await assert.rejects(
      () => documentsBelongTo("usr-owner-1", ["2".repeat(32)]),
      VerificationStorageError
    );
  });
  setVerificationBucketForTests(null);
});

test("the storage refusal never carries provider or credential detail", () => {
  const err = new VerificationStorageError();
  const text = `${err.name} ${err.message} ${err.code}`;
  for (const forbidden of [SYNTHETIC_KEY, SYNTHETIC_URL, VERIFICATION_BUCKET, "supabase", "apikey"]) {
    assert.equal(text.toLowerCase().includes(forbidden.toLowerCase()), false);
  }
});

test("no local file is written while Supabase is configured", async () => {
  const before = countStoredFiles();
  const { bucket } = fakeBucket();
  setVerificationBucketForTests(bucket);
  await withEnvAsync({ ...configured(), NODE_ENV: "development" }, async () => {
    await saveVerificationDocument({
      buffer: PNG_BYTES,
      mimeType: "image/png",
      originalName: "proof.png",
      ownerId: "usr-owner-1",
    });
  });
  setVerificationBucketForTests(null);
  assert.equal(countStoredFiles(), before);
});

test("the private store directory is outside the public web root", () => {
  const dir = verificationStoreDirectory();
  assert.equal(dir.includes(`${path.sep}public${path.sep}`), false);
  assert.equal(dir.endsWith(`${path.sep}public`), false);
});

// ═════════════════════════════════════════════════════════════════════════
// D. Project-URL validation — fail closed on anything but a genuine project
// ═════════════════════════════════════════════════════════════════════════

test("a genuine project origin is accepted and normalised", () => {
  assert.equal(validateVerificationProjectUrl(SYNTHETIC_URL), SYNTHETIC_URL);
  assert.equal(validateVerificationProjectUrl(`${SYNTHETIC_URL}/`), SYNTHETIC_URL);
  assert.equal(validateVerificationProjectUrl(`  ${SYNTHETIC_URL}  `), SYNTHETIC_URL);
  // Host case is normalised by the URL parser rather than compared naively.
  assert.equal(
    validateVerificationProjectUrl(`https://${SYNTHETIC_REF.toUpperCase()}.SUPABASE.CO`),
    SYNTHETIC_URL
  );
});

test("no project reference is hard-coded: a different genuine project also passes", () => {
  assert.equal(validateVerificationProjectUrl(OTHER_SYNTHETIC_URL), OTHER_SYNTHETIC_URL);
  assert.notEqual(OTHER_SYNTHETIC_URL, SYNTHETIC_URL);
});

test("http is rejected, including localhost", () => {
  assert.equal(validateVerificationProjectUrl(`http://${SYNTHETIC_REF}.supabase.co`), null);
  assert.equal(validateVerificationProjectUrl("http://localhost:54321"), null);
  assert.equal(validateVerificationProjectUrl("http://127.0.0.1"), null);
});

test("non-https schemes are rejected", () => {
  for (const value of [
    `ftp://${SYNTHETIC_REF}.supabase.co`,
    `file:///${SYNTHETIC_REF}`,
    `ws://${SYNTHETIC_REF}.supabase.co`,
    "javascript:alert(1)",
    `//${SYNTHETIC_REF}.supabase.co`,
  ]) {
    assert.equal(validateVerificationProjectUrl(value), null, `accepted ${value}`);
  }
});

test("deceptive hostnames are rejected", () => {
  for (const host of [
    "supabase.co.evil.example",
    "evil-supabase.co",
    "supabase.co",
    "www.supabase.co",
    "notsupabase.co",
    "supabase.com",
    "xsupabase.co",
    `${SYNTHETIC_REF}.supabase.co.evil.example`,
    `${SYNTHETIC_REF}.supabase.io`,
    `evil.${SYNTHETIC_REF}.supabase.co`,
  ]) {
    assert.equal(validateVerificationProjectUrl(`https://${host}`), null, `accepted ${host}`);
  }
});

test("a short or malformed project reference is rejected", () => {
  for (const ref of ["evil", "a", "ab", "-leadinghyphen0000", "trailinghyphen0000-"]) {
    assert.equal(validateVerificationProjectUrl(`https://${ref}.supabase.co`), null, `accepted ${ref}`);
  }
});

test("embedded credentials are rejected", () => {
  assert.equal(validateVerificationProjectUrl(`https://user:pass@${SYNTHETIC_REF}.supabase.co`), null);
  assert.equal(validateVerificationProjectUrl(`https://user@${SYNTHETIC_REF}.supabase.co`), null);
});

test("a non-default port, path, query or fragment is rejected", () => {
  for (const suffix of [":8443", ":80", ":54321", "/storage", "/storage/v1", "/?x=1", "/#frag", "/a/b"]) {
    assert.equal(
      validateVerificationProjectUrl(`https://${SYNTHETIC_REF}.supabase.co${suffix}`),
      null,
      `accepted suffix ${suffix}`
    );
  }

  // `:443` is the DEFAULT https port, so it is not a "non-default port" at all:
  // `new URL` erases it and the origin is byte-identical to the plain form.
  assert.equal(
    validateVerificationProjectUrl(`https://${SYNTHETIC_REF}.supabase.co:443`),
    SYNTHETIC_URL
  );
});

test("empty, whitespace, placeholder and non-string URLs are rejected", () => {
  for (const value of [
    "",
    "   ",
    "not-a-url",
    "https://your_project.supabase.co",
    `https://${SYNTHETIC_REF} .supabase.co`,
    `https://${SYNTHETIC_REF}\n.supabase.co`,
    undefined,
    null,
    42,
    {},
  ]) {
    assert.equal(validateVerificationProjectUrl(value as unknown), null, `accepted ${String(value)}`);
  }
});

// ═════════════════════════════════════════════════════════════════════════
// E. Secret-key validation — only a new-format sb_secret_ key
// ═════════════════════════════════════════════════════════════════════════

test("a well-formed sb_secret key is accepted", () => {
  assert.equal(validateVerificationSecretKey(SYNTHETIC_KEY), SYNTHETIC_KEY);
  assert.equal(validateVerificationSecretKey(`  ${SYNTHETIC_KEY}  `), SYNTHETIC_KEY);
});

test("a publishable key is rejected", () => {
  assert.equal(validateVerificationSecretKey(SYNTHETIC_PUBLISHABLE), null);
  assert.equal(validateVerificationSecretKey("sb_publishable_TESTONLY_abcdefghijklmnop"), null);
});

test("a legacy JWT / service_role key is rejected", () => {
  assert.equal(validateVerificationSecretKey(SYNTHETIC_LEGACY_JWT), null);
  assert.equal(
    validateVerificationSecretKey(
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.TESTONLY_payload.TESTONLY_signature"
    ),
    null
  );
});

test("other sb_ subtypes are rejected", () => {
  for (const key of [
    "sb_temp_TESTONLY_abcdefghijklmnop",
    "sb_TESTONLY_abcdefghijklmnop",
    "SB_SECRET_TESTONLY_abcdefghijklmnop",
    "xsb_secret_TESTONLY_abcdefghijklmnop",
    "sb_secret_publishable_TESTONLY".slice(0, 10) + "pub",
  ]) {
    assert.equal(validateVerificationSecretKey(key), null, `accepted ${key.slice(0, 12)}…`);
  }
});

test("a truncated, padded or placeholder key is rejected", () => {
  for (const key of [
    "",
    "   ",
    "sb_secret_",
    "sb_secret_short",
    "sb_secret_your_key_here_placeholder",
    "sb_secret_TESTONLY has a space in it",
    "sb_secret_TESTONLY+illegal/chars=here",
    undefined,
    null,
    123,
    {},
  ]) {
    assert.equal(validateVerificationSecretKey(key as unknown), null, `accepted ${String(key)}`);
  }
});

test("surrounding whitespace is trimmed; internal whitespace is refused", () => {
  // A value pasted with a stray newline or trailing space is still the same
  // credential. A value with whitespace INSIDE it is mangled, and refused.
  assert.equal(validateVerificationSecretKey(`\n${SYNTHETIC_KEY}\t `), SYNTHETIC_KEY);
  assert.equal(validateVerificationProjectUrl(`\n${SYNTHETIC_URL} `), SYNTHETIC_URL);

  assert.equal(validateVerificationSecretKey("sb_secret_TEST ONLY_abcdefghijkl"), null);
  assert.equal(validateVerificationProjectUrl(`https://${SYNTHETIC_REF} .supabase.co`), null);
});

test("validation never echoes any part of the supplied key", () => {
  // The validators return either the exact input or null. They have no other
  // output channel: no throw, no log, no message carrying key material.
  const originalError = console.error;
  const originalWarn = console.warn;
  const captured: string[] = [];
  console.error = (...args: unknown[]) => captured.push(args.join(" "));
  console.warn = (...args: unknown[]) => captured.push(args.join(" "));
  try {
    validateVerificationSecretKey("sb_secret_TESTONLY_SENTINEL_VALUE_abcdefgh");
    validateVerificationSecretKey("sb_publishable_TESTONLY_SENTINEL_REJECTED");
    validateVerificationProjectUrl("https://sentinelhost.evil.example");
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
  const text = captured.join("\n");
  assert.equal(text.includes("SENTINEL"), false);
  assert.equal(text.includes("sentinelhost"), false);
});

// ═════════════════════════════════════════════════════════════════════════
// F. Rejected configuration performs no work at all
// ═════════════════════════════════════════════════════════════════════════

const INVALID_CONFIGS: Array<[string, string, string]> = [
  ["http scheme", `http://${SYNTHETIC_REF}.supabase.co`, SYNTHETIC_KEY],
  ["deceptive host", "https://supabase.co.evil.example", SYNTHETIC_KEY],
  ["look-alike host", "https://evil-supabase.co", SYNTHETIC_KEY],
  ["bare suffix", "https://supabase.co", SYNTHETIC_KEY],
  ["embedded credentials", `https://u:p@${SYNTHETIC_REF}.supabase.co`, SYNTHETIC_KEY],
  ["explicit port", `https://${SYNTHETIC_REF}.supabase.co:8443`, SYNTHETIC_KEY],
  ["path", `https://${SYNTHETIC_REF}.supabase.co/storage`, SYNTHETIC_KEY],
  ["query", `https://${SYNTHETIC_REF}.supabase.co/?x=1`, SYNTHETIC_KEY],
  ["fragment", `https://${SYNTHETIC_REF}.supabase.co/#f`, SYNTHETIC_KEY],
  ["publishable key", SYNTHETIC_URL, SYNTHETIC_PUBLISHABLE],
  ["legacy JWT key", SYNTHETIC_URL, SYNTHETIC_LEGACY_JWT],
  ["truncated key", SYNTHETIC_URL, "sb_secret_"],
  ["placeholder key", SYNTHETIC_URL, "your_secret_key"],
  ["whitespace key", SYNTHETIC_URL, "   "],
];

test("every invalid configuration reads as unconfigured", () => {
  for (const [label, url, key] of INVALID_CONFIGS) {
    withEnv({ [URL_ENV]: url, [KEY_ENV]: key }, () => {
      assert.equal(isVerificationStorageConfigured(), false, `${label} passed as configured`);
    });
  }
});

test("invalid configuration builds no client and issues no request", () => {
  setVerificationBucketForTests(null);
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error("no network call may happen for an invalid configuration");
  }) as unknown as typeof fetch;

  try {
    for (const [label, url, key] of INVALID_CONFIGS) {
      withEnv({ [URL_ENV]: url, [KEY_ENV]: key }, () => {
        assert.equal(getVerificationBucket(), null, `${label} produced a client`);
      });
    }
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(fetchCalls, 0, "an invalid configuration reached the network");
});

test("invalid configuration in Production refuses, silently and without network", async () => {
  setVerificationBucketForTests(null);
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error("no network call may happen for an invalid configuration");
  }) as unknown as typeof fetch;

  const before = countStoredFiles();
  try {
    for (const [label, url, key] of INVALID_CONFIGS) {
      await withEnvAsync(
        { NODE_ENV: "production", VERCEL_ENV: undefined, [URL_ENV]: url, [KEY_ENV]: key },
        async () => {
          await assert.rejects(
            () =>
              saveVerificationDocument({
                buffer: PNG_BYTES,
                mimeType: "image/png",
                originalName: "proof.png",
                ownerId: "usr-owner-1",
              }),
            (err: unknown) => {
              assert.ok(err instanceof VerificationStorageError, `${label} threw the wrong error`);
              // The same neutral refusal as every other storage failure.
              assert.equal((err as Error).message, "Verification document storage is unavailable.");
              const text = `${(err as Error).name} ${(err as Error).message}`;
              for (const secret of [url, key, VERIFICATION_BUCKET, "supabase", "sb_secret"]) {
                assert.equal(text.toLowerCase().includes(secret.toLowerCase()), false);
              }
              return true;
            }
          );
        }
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(fetchCalls, 0, "a refused upload reached the network");
  assert.equal(countStoredFiles(), before, "a refused upload touched the filesystem");
});

test("invalid configuration in Vercel Preview never reaches the filesystem", () => {
  for (const [label, url, key] of INVALID_CONFIGS) {
    withEnv({ NODE_ENV: "development", VERCEL_ENV: "preview", [URL_ENV]: url, [KEY_ENV]: key }, () => {
      assert.equal(useLocalFilesystemStore(), false, `${label} allowed the filesystem in Preview`);
      assert.equal(mustFailClosed(), true);
    });
  }
});

// ═════════════════════════════════════════════════════════════════════════
// G. Replacement lifecycle — the old object must not be left behind
// ═════════════════════════════════════════════════════════════════════════

const OLD_ID = "1234567890abcdef1234567890abcdef";

/** A bucket whose `info` answers for one known id, with per-op failure hooks. */
function replaceBucket(options: {
  ownerOfOld?: string;
  /** Puts the old object under `<OLD_ID>/<name>` instead of the flat key. */
  oldFilename?: string;
  oldMissing?: boolean;
  uploadError?: unknown;
  infoError?: unknown;
  removeFailsFor?: string[];
  removeError?: unknown;
}) {
  const calls: FakeCall[] = [];
  const removed = new Set<string>();
  /*
   * Objects this fake is holding, keyed by their full path. Recording them
   * lets `list` answer the way a real bucket does, so the replace flow
   * exercises the actual `<id>/<filename>` resolution rather than always
   * falling through to the legacy flat key.
   */
  const stored = new Set<string>();
  const oldPath = options.oldFilename ? `${OLD_ID}/${options.oldFilename}` : OLD_ID;
  if (options.oldFilename && !options.oldMissing) stored.add(oldPath);

  const impl: Record<string, (...args: unknown[]) => Promise<unknown>> = {
    async upload(...args) {
      calls.push({ method: "upload", args });
      if (options.uploadError) return { data: null, error: options.uploadError };
      stored.add(args[0] as string);
      return { data: { path: args[0] }, error: null };
    },
    async list(...args) {
      calls.push({ method: "list", args });
      const prefix = `${args[0] as string}/`;
      const entries = [...stored]
        .filter((key) => key.startsWith(prefix))
        .map((key) => ({ name: key.slice(prefix.length) }));
      return { data: entries, error: null };
    },
    async info(...args) {
      calls.push({ method: "info", args });
      if (options.infoError) return { data: null, error: options.infoError };
      if (options.oldMissing || args[0] !== oldPath) return { data: null, error: null };
      return {
        data: {
          id: OLD_ID,
          size: 12,
          contentType: "image/png",
          metadata: {
            ownerId: options.ownerOfOld ?? "usr-owner-1",
            displayName: "old-id.png",
            mimeType: "image/png",
            uploadedAt: "2026-01-01T00:00:00.000Z",
          },
        },
        error: null,
      };
    },
    async remove(...args) {
      calls.push({ method: "remove", args });
      const targets = args[0] as string[];
      if (options.removeError) return { data: null, error: options.removeError };
      // A removal fails if ANY named key is configured to fail — the store
      // may now pass both the resolved path and the legacy flat id.
      const failing = targets.find((t) =>
        options.removeFailsFor?.some((f) => t === f || t.startsWith(`${f}/`))
      );
      if (failing) return { data: null, error: { message: "remove denied" } };
      for (const target of targets) {
        removed.add(target);
        stored.delete(target);
        // Record the bare id too, so assertions can speak in ids rather than
        // having to know which layout the object happened to use.
        const slash = target.indexOf("/");
        if (slash > 0) removed.add(target.slice(0, slash));
      }
      return { data: [], error: null };
    },
    async download(...args) {
      calls.push({ method: "download", args });
      return { data: new Blob([new Uint8Array([1])]), error: null };
    },
  };

  const bucket = new Proxy(impl, {
    get(target, prop) {
      if (typeof prop === "symbol" || prop === "then") return undefined;
      if (!ALLOWED_METHODS.has(prop)) {
        throw new Error(`forbidden Storage method accessed: ${String(prop)}`);
      }
      return target[prop];
    },
  }) as unknown as VerificationStorageBucket;

  return { bucket, calls, removed };
}

function replaceInput(replacesId: string, ownerId = "usr-owner-1") {
  return {
    buffer: PNG_BYTES,
    mimeType: "image/png",
    originalName: "new-id.png",
    ownerId,
    replacesId,
  };
}

test("a successful replacement deletes the old object", async () => {
  const { bucket, calls, removed } = replaceBucket({});
  setVerificationBucketForTests(bucket);

  let doc: Awaited<ReturnType<typeof replaceVerificationDocument>> | null = null;
  await withEnvAsync(configured(), async () => {
    doc = await replaceVerificationDocument(replaceInput(OLD_ID));
  });
  setVerificationBucketForTests(null);

  assert.ok(doc);
  assert.notEqual(doc!.id, OLD_ID);
  assert.match(doc!.id, /^[0-9a-f]{32}$/);

  // Ownership checked BEFORE the upload, and the old object removed after it.
  // Each `list` is the key resolution for the id that follows it, scoped to
  // that one id's prefix.
  assert.deepEqual(calls.map((c) => c.method), ["list", "info", "upload", "list", "remove"]);
  assert.equal(calls[0].args[0], OLD_ID);
  assert.deepEqual(calls[4].args[0], [OLD_ID]);
  assert.equal(removed.has(OLD_ID), true, "the old object survived the replacement");
  assert.equal(removed.has(doc!.id), false, "the new object was wrongly removed");
});

test("repeated replacements leave no orphan behind", async () => {
  // Each round replaces the previous document; every old id must be removed.
  let currentId = OLD_ID;
  const removedIds: string[] = [];

  for (let round = 0; round < 3; round += 1) {
    const previous = currentId;
    const impl = replaceBucket({});
    // Answer `info` for whatever the current id happens to be.
    const bucket = new Proxy(
      {
        async upload(path: string) {
          return { data: { path }, error: null };
        },
        async info(path: string) {
          if (path !== previous) return { data: null, error: null };
          return {
            data: {
              id: previous,
              size: 12,
              metadata: { ownerId: "usr-owner-1", displayName: "d.png", mimeType: "image/png" },
            },
            error: null,
          };
        },
        async remove(paths: string[]) {
          removedIds.push(paths[0]);
          return { data: [], error: null };
        },
        async download() {
          return { data: new Blob([new Uint8Array([1])]), error: null };
        },
      } as unknown as Record<string, unknown>,
      {
        get(target: Record<string, unknown>, prop) {
          if (typeof prop === "symbol" || prop === "then") return undefined;
          if (!ALLOWED_METHODS.has(prop as string)) {
            throw new Error(`forbidden Storage method accessed: ${String(prop)}`);
          }
          return target[prop as string];
        },
      }
    ) as unknown as VerificationStorageBucket;
    void impl;

    setVerificationBucketForTests(bucket);
    await withEnvAsync(configured(), async () => {
      const next = await replaceVerificationDocument(replaceInput(previous));
      currentId = next.id;
    });
    setVerificationBucketForTests(null);

    assert.equal(removedIds[round], previous, `round ${round} did not remove its predecessor`);
  }

  assert.equal(removedIds.length, 3);
  assert.equal(new Set(removedIds).size, 3, "the same object was removed twice");
});

test("a failed new upload preserves the old object", async () => {
  const { bucket, calls, removed } = replaceBucket({
    uploadError: { message: "bucket full: provider detail" },
  });
  setVerificationBucketForTests(bucket);

  await withEnvAsync({ ...configured(), NODE_ENV: "production" }, async () => {
    await assert.rejects(() => replaceVerificationDocument(replaceInput(OLD_ID)), VerificationStorageError);
  });
  setVerificationBucketForTests(null);

  // No removal was even attempted, so the previous document is untouched.
  assert.deepEqual(calls.map((c) => c.method), ["list", "info", "upload"]);
  assert.equal(removed.size, 0, "a failed upload removed something");
});

test("a failed old-object deletion does not commit the new state", async () => {
  const { bucket, calls, removed } = replaceBucket({ removeFailsFor: [OLD_ID] });
  setVerificationBucketForTests(bucket);

  await withEnvAsync({ ...configured(), NODE_ENV: "production" }, async () => {
    await assert.rejects(
      () => replaceVerificationDocument(replaceInput(OLD_ID)),
      (err: unknown) => {
        assert.ok(err instanceof VerificationStorageError);
        assert.equal((err as Error).message, "Verification document storage is unavailable.");
        const text = `${(err as Error).name} ${(err as Error).message}`;
        for (const forbidden of [OLD_ID, VERIFICATION_BUCKET, "supabase", "remove denied", "sb_secret"]) {
          assert.equal(text.toLowerCase().includes(forbidden.toLowerCase()), false);
        }
        return true;
      }
    );
  });
  setVerificationBucketForTests(null);

  // The old object is still there — the caller keeps what they had.
  assert.equal(removed.has(OLD_ID), false);
  // Rollback: the new object was removed again, at the full path it was
  // actually written to.
  const uploadCall = calls.find((c) => c.method === "upload");
  const newPath = uploadCall!.args[0] as string;
  const newId = newPath.slice(0, newPath.indexOf("/"));
  assert.match(newId, /^[0-9a-f]{32}$/);
  assert.equal(removed.has(newPath), true, "the orphaned new object was not rolled back");
  assert.deepEqual(calls.map((c) => c.method), [
    "list",
    "info",
    "upload",
    "list",
    "remove",
    "list",
    "remove",
  ]);
  // The rollback removed the new object by its resolved `<id>/<filename>`
  // key, not by a bare id that no longer addresses anything.
  const rollback = calls[6].args[0] as string[];
  assert.equal(rollback.includes(newPath), true);
  assert.equal(rollback.includes(OLD_ID), false, "the rollback reached for the old object");
});

test("a failed rollback still refuses, and never touches the old object", async () => {
  // Both removals fail: the refusal must still be the storage error, and the
  // previous document must survive.
  const { bucket, removed } = replaceBucket({ removeError: { message: "denied" } });
  setVerificationBucketForTests(bucket);

  await withEnvAsync({ ...configured(), NODE_ENV: "production" }, async () => {
    await assert.rejects(() => replaceVerificationDocument(replaceInput(OLD_ID)), VerificationStorageError);
  });
  setVerificationBucketForTests(null);

  assert.equal(removed.size, 0);
});

test("replacing another owner's document is refused before any upload", async () => {
  const { bucket, calls, removed } = replaceBucket({ ownerOfOld: "usr-owner-2" });
  setVerificationBucketForTests(bucket);

  await withEnvAsync(configured(), async () => {
    await assert.rejects(
      () => replaceVerificationDocument(replaceInput(OLD_ID, "usr-owner-1")),
      VerificationReplaceForbiddenError
    );
  });
  setVerificationBucketForTests(null);

  // Nothing was uploaded and nothing was removed.
  assert.deepEqual(calls.map((c) => c.method), ["list", "info"]);
  assert.equal(removed.size, 0);
});

test("a replacement target that no longer exists is a plain upload", async () => {
  const { bucket, calls, removed } = replaceBucket({ oldMissing: true });
  setVerificationBucketForTests(bucket);

  await withEnvAsync(configured(), async () => {
    const doc = await replaceVerificationDocument(replaceInput(OLD_ID));
    assert.match(doc.id, /^[0-9a-f]{32}$/);
  });
  setVerificationBucketForTests(null);

  // Nothing to clean up, so no removal is attempted and no orphan results.
  assert.deepEqual(calls.map((c) => c.method), ["list", "info", "upload"]);
  assert.equal(removed.size, 0);
});

test("a replacement deletes the old object at its own path, whatever its layout", async () => {
  for (const oldFilename of [undefined, "पुराना आधार.pdf"]) {
    const expectedOldPath = oldFilename ? `${OLD_ID}/${oldFilename}` : OLD_ID;
    const { bucket, calls, removed } = replaceBucket({ oldFilename });
    setVerificationBucketForTests(bucket);

    let doc: Awaited<ReturnType<typeof replaceVerificationDocument>> | null = null;
    await withEnvAsync(configured(), async () => {
      doc = await replaceVerificationDocument({
        buffer: PNG_BYTES,
        mimeType: "image/png",
        originalName: "नया आधार.png",
        ownerId: "usr-owner-1",
        replacesId: OLD_ID,
      });
    });
    setVerificationBucketForTests(null);

    // The new document keeps its own readable name under its own new id.
    assert.equal(doc!.originalName, "नया आधार.png");
    const uploaded = calls.find((c) => c.method === "upload")!.args[0] as string;
    assert.equal(uploaded, `${doc!.id}/नया आधार.png`);
    assert.notEqual(doc!.id, OLD_ID);

    // The removal named the OLD object's real path, and only that document.
    const targets = calls.filter((c) => c.method === "remove").pop()!.args[0] as string[];
    assert.equal(targets.includes(expectedOldPath), true, `missed ${expectedOldPath}`);
    for (const target of targets) {
      assert.equal(
        target === OLD_ID || target.startsWith(`${OLD_ID}/`),
        true,
        `the replacement reached for ${target}`
      );
    }
    assert.equal(removed.has(expectedOldPath), true, "the old object survived the replacement");
    assert.equal(removed.has(uploaded), false, "the new object was wrongly removed");
  }
});

test("a malformed or empty replacement target is refused", async () => {
  const { bucket, calls } = replaceBucket({});
  setVerificationBucketForTests(bucket);
  await withEnvAsync(configured(), async () => {
    for (const bad of ["", "not-hex", "../../etc/passwd", "ABCDEF", OLD_ID.slice(0, 31)]) {
      await assert.rejects(
        () => replaceVerificationDocument(replaceInput(bad)),
        VerificationReplaceForbiddenError,
        `accepted ${bad}`
      );
    }
  });
  setVerificationBucketForTests(null);
  assert.deepEqual(calls, [], "a malformed target reached Storage");
});

test("a storage outage during the ownership check refuses without uploading", async () => {
  const { bucket, calls } = replaceBucket({ infoError: { message: "upstream unavailable" } });
  setVerificationBucketForTests(bucket);

  await withEnvAsync({ ...configured(), NODE_ENV: "production" }, async () => {
    await assert.rejects(() => replaceVerificationDocument(replaceInput(OLD_ID)), VerificationStorageError);
  });
  setVerificationBucketForTests(null);

  assert.deepEqual(calls.map((c) => c.method), ["list", "info"]);
});

test("ownership is described three ways, not two", async () => {
  const owned = replaceBucket({});
  setVerificationBucketForTests(owned.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await describeDocumentOwnership("usr-owner-1", OLD_ID), "owned");
    assert.equal(await describeDocumentOwnership("usr-owner-2", OLD_ID), "foreign");
    assert.equal(await describeDocumentOwnership("", OLD_ID), "foreign");
    assert.equal(await describeDocumentOwnership("usr-owner-1", "zz"), "foreign");
  });

  const gone = replaceBucket({ oldMissing: true });
  setVerificationBucketForTests(gone.bucket);
  await withEnvAsync(configured(), async () => {
    assert.equal(await describeDocumentOwnership("usr-owner-1", OLD_ID), "absent");
  });

  const down = replaceBucket({ infoError: { message: "down" } });
  setVerificationBucketForTests(down.bucket);
  await withEnvAsync(configured(), async () => {
    await assert.rejects(
      () => describeDocumentOwnership("usr-owner-1", OLD_ID),
      VerificationStorageError
    );
  });
  setVerificationBucketForTests(null);
});

test("the replace refusal carries no identifier or provider detail", () => {
  const err = new VerificationReplaceForbiddenError();
  const text = `${err.name} ${err.message} ${err.code}`;
  for (const forbidden of [OLD_ID, VERIFICATION_BUCKET, SYNTHETIC_KEY, SYNTHETIC_URL, "supabase"]) {
    assert.equal(text.toLowerCase().includes(forbidden.toLowerCase()), false);
  }
});

// ── async env helper, declared last so the tests above read top-down ──────
async function withEnvAsync(
  vars: Record<string, string | undefined>,
  run: () => Promise<void>
): Promise<void> {
  const saved: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(vars)) {
    saved[name] = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    await run();
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}
