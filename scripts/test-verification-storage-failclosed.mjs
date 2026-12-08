/**
 * The storage-unavailable branch of the verification write path.
 *
 * `documentsBelongTo` throws `VerificationStorageError` only when the document
 * store cannot answer, and the route must then refuse (503) WITHOUT writing.
 * That branch is unreachable in an ordinary local run: with the filesystem
 * store, `lookupMeta` treats an unreadable file as "absent" rather than as a
 * failure.
 *
 * So the condition is produced by CONFIGURATION rather than by breaking
 * anything. `useLocalFilesystemStore()` is `!mustFailClosed() &&
 * !isVerificationStorageConfigured()`. Running the local server with
 * VERCEL_ENV=preview makes `mustFailClosed()` true, so the filesystem store is
 * refused; with no storage variables set, `getVerificationBucket()` is null
 * and every lookup reports failure. That is exactly the shape of a real
 * outage, reached through the real code, with no Supabase involved.
 *
 * This proves the ROUTE's handling of an unanswerable store. It proves
 * NOTHING about real Supabase behaviour — a live outage is still untested.
 *
 * Run against a server started as:
 *   VERCEL_ENV=preview ADMIN_EMAIL=… ADMIN_PASSWORD=… ADMIN_PIN=… ADMIN_SECRET=… \
 *     npx next dev -p 3100
 * then:
 *   PC_TEST_BASE_URL=http://localhost:3100 ADMIN_SECRET=… \
 *     PC_FAILCLOSED_LISTING=<id> PC_FAILCLOSED_OWNER=<userId> \
 *     PC_FAILCLOSED_DOC=<documentId> \
 *     node --test scripts/test-verification-storage-failclosed.mjs
 *
 * The listing, owner and document are created by a NORMAL-mode run first,
 * because uploads themselves fail closed in this mode — which is the point.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";

/*
 * ── TEST TARGET GUARD ─────────────────────────────────────────────────────
 * These suites create landlords, upload documents and mutate listings. They
 * must therefore be incapable of reaching anything but a local development
 * server, and "the URL contains the word localhost" is not that check:
 * `http://localhost.example.invalid/` and `http://127.0.0.1@example.invalid/`
 * both satisfy it while resolving somewhere else entirely.
 *
 * So the target is PARSED, and judged on the parsed parts: an exact loopback
 * hostname, no embedded credentials, and an expected protocol. It runs at
 * import time — before any test body, so selecting a single test with
 * `--test-name-pattern` cannot skip it — and again on every request, so a
 * path assembled later cannot widen it.
 */
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function assertLoopbackTarget(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Test target is not a valid absolute URL: ${raw}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Refusing test target with unexpected protocol: ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new Error("Refusing test target that embeds credentials in the URL.");
  }
  if (!LOOPBACK_HOSTNAMES.has(url.hostname)) {
    throw new Error(`Refusing non-loopback test target: ${url.hostname}`);
  }
  return url;
}

const BASE = (process.env.PC_TEST_BASE_URL || "http://localhost:3100").replace(/\/$/, "");

assertLoopbackTarget(BASE);

/** Every request in this file goes through here, and is re-validated. */
const api = (p, options = {}) => {
  const target = `${BASE}${p}`;
  assertLoopbackTarget(target);
  // Spread LAST on purpose: a caller passing `redirect: "follow"` must not be
  // able to re-enable following.
  return fetch(target, { ...options, redirect: "manual" });
};
const LISTING = process.env.PC_FAILCLOSED_LISTING;
const OWNER = process.env.PC_FAILCLOSED_OWNER;
const DOC = process.env.PC_FAILCLOSED_DOC;

const mint = (userId) => {
  const payload = Buffer.from(
    JSON.stringify({ userId, exp: Date.now() + 3600e3, iat: Date.now() })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", process.env.ADMIN_SECRET)
    .update(payload)
    .digest("base64url");
  return `vassgo_usr.${payload}.${sig}`;
};

const readBack = async (token) =>
  (await (await api(`/api/properties/${LISTING}`, { headers: { "x-user-token": token } })).json())
    .property;

test("an unanswerable document store refuses the write and changes nothing", async () => {
  assert.ok(
    LISTING && OWNER && DOC && process.env.ADMIN_SECRET,
    "PC_FAILCLOSED_LISTING, _OWNER, _DOC and ADMIN_SECRET are required"
  );
  assert.doesNotThrow(() => assertLoopbackTarget(BASE), "test target must be loopback");

  const token = mint(OWNER);
  const before = await readBack(token);
  assert.ok(before, "the synthetic listing must be readable before the attempt");

  const res = await api(`/api/properties/${LISTING}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "x-user-token": token },
    body: JSON.stringify({
      title: "Synthetic edit that must not land",
      verification: {
        identityDocType: "voter_id",
        identityDoc: {
          id: DOC,
          name: "synthetic-identity.png",
          mimeType: "image/png",
          size: 3362,
          uploadedAt: new Date().toISOString(),
        },
        addressSkipReason: "privacy_concern",
      },
    }),
  });
  const body = await res.json().catch(() => ({}));

  assert.equal(res.status, 503, `expected a fail-closed refusal, got ${res.status}`);
  assert.equal(body.code, "VERIFICATION_STORAGE_UNAVAILABLE");
  // The refusal must not describe the storage backend to the caller.
  assert.equal(/supabase|bucket|s3|secret|key|token/i.test(body.error || ""), false);

  const after = await readBack(token);
  assert.equal(after.title, before.title, "the title must not have been written");
  assert.deepEqual(after.verification, before.verification, "the block must be untouched");
});

test("an edit that touches no document still succeeds while storage is down", async () => {
  // The refusal must be scoped to the thing that needs the store. An ordinary
  // edit never consults it and must keep working.
  const token = mint(OWNER);
  const res = await api(`/api/properties/${LISTING}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "x-user-token": token },
    body: JSON.stringify({ rent: 20500 }),
  });
  assert.equal(res.status, 200);
  assert.equal((await readBack(token)).rent, 20500);
});
