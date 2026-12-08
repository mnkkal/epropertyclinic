/**
 * HTTP-level fail-closed tests for verification documents.
 *
 * These run against a server started as if it were Vercel Preview or
 * Production with the private Storage variables ABSENT. In that state every
 * document operation must refuse: no reference returned, nothing written to
 * the local filesystem, and no bucket name, project URL, key, object path or
 * provider error text anywhere in the response.
 *
 * Start the server the way this suite expects, then run it:
 *   VERCEL_ENV=preview \
 *   ADMIN_EMAIL=testonly.owner@vassgo-test.invalid \
 *   ADMIN_PASSWORD=TESTONLY-not-a-real-password-0001 \
 *   ADMIN_PIN=TESTONLY000001 \
 *   ADMIN_SECRET=TESTONLY-not-a-real-signing-secret-0001 \
 *   npm run dev                                                # terminal 1
 *
 *   ADMIN_EMAIL=testonly.owner@vassgo-test.invalid \
 *   ADMIN_PASSWORD=TESTONLY-not-a-real-password-0001 \
 *   ADMIN_PIN=TESTONLY000001 \
 *   ADMIN_SECRET=TESTONLY-not-a-real-signing-secret-0001 \
 *   node --test scripts/test-verification-failclosed.mjs       # terminal 2
 *
 * `ADMIN_SECRET` must match on BOTH sides: the suite mints its own session
 * tokens with it, and a mismatch shows up as a 401 rather than the storage
 * refusal the suite is actually testing.
 *
 * The admin variables are required because `VERCEL_ENV=preview` is a managed
 * environment, where the repository's built-in bootstrap email is no longer
 * accepted — `ADMIN_EMAIL` is the only admin identity. The values are
 * synthetic and must match on both sides.
 *
 * Everything here is SYNTHETIC: a minted session for an invented user id and a
 * 1x1 PNG built in memory. No real credential, account or document is used.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { before } from "node:test";

const BASE_URL = (process.env.PC_TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

/**
 * Admin credentials come from the environment, with no fallback.
 *
 * The repository no longer contains any credential literal, so a suite that
 * needs an admin session must be given explicit SYNTHETIC values — the same
 * ones the server under test was started with.
 */
function requiredEnv(name) {
  const value = (process.env[name] || "").trim();
  if (!value) {
    throw new Error(
      `${name} is required to run this suite. Start the server and this suite ` +
        `with the same synthetic ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_PIN and ` +
        `ADMIN_SECRET values; see the header of this file.`
    );
  }
  return value;
}

const SIGNING_SECRET = requiredEnv("ADMIN_SECRET");

const STORE_DIR =
  process.env.PC_VERIFICATION_DOCS_DIR ||
  path.join(process.cwd(), ".vassgo-data", "verification-documents");

/** A real, minimal 1x1 PNG. */
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

/**
 * Anything that must never appear in a customer-facing response.
 *
 * Note these are NAMES and shapes, not values — no real key or URL is present
 * in this file, and none is needed to prove the absence.
 */
const FORBIDDEN_IN_RESPONSES = [
  "vassgo-verification-documents",
  "PC_VERIFICATION_SUPABASE_URL",
  "PC_VERIFICATION_SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "supabase",
  "sb_secret",
  "apikey",
  "storage/v1",
  "Bucket not found",
  "bucket",
  "/object/",
  ".vassgo-data",
];

function mintUserToken(userId) {
  const payload = Buffer.from(
    JSON.stringify({ userId, exp: Date.now() + 3_600_000, iat: Date.now() })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SIGNING_SECRET).update(payload).digest("base64url");
  return `vassgo_usr.${payload}.${sig}`;
}

/**
 * The upload route only needs a validly signed session, so an invented user id
 * is enough for it. The listing route additionally resolves the landlord from
 * the database, so that test uses a real synthetic landlord created in
 * `before`.
 */
const SYNTHETIC_USER_ID = `usr-failclosed-${crypto.randomBytes(4).toString("hex")}`;
const TOKEN = mintUserToken(SYNTHETIC_USER_ID);

const ADMIN_EMAIL = requiredEnv("ADMIN_EMAIL");
const ADMIN_PASSWORD = requiredEnv("ADMIN_PASSWORD");
const ADMIN_PIN = requiredEnv("ADMIN_PIN");

const state = { landlordToken: "" };

function api(pathname, init = {}) {
  return fetch(`${BASE_URL}${pathname}`, { ...init, redirect: "manual" });
}

function countStoredFiles() {
  try {
    return fs.readdirSync(STORE_DIR).length;
  } catch {
    return 0;
  }
}

function assertNoLeak(label, res, bodyText) {
  const headerText = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join("\n");
  const haystack = `${headerText}\n${bodyText}`.toLowerCase();
  for (const needle of FORBIDDEN_IN_RESPONSES) {
    assert.equal(
      haystack.includes(needle.toLowerCase()),
      false,
      `${label} leaked "${needle}"`
    );
  }
}

async function uploadSynthetic() {
  const body = new FormData();
  body.append("file", new File([PNG_BYTES], "synthetic-id.png", { type: "image/png" }), "synthetic-id.png");
  const res = await api("/api/verification-documents", {
    method: "POST",
    headers: { "x-user-token": TOKEN },
    body,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { res, text, json };
}

before(async () => {
  let reachable = false;
  try {
    const ping = await api("/api/db-status");
    reachable = ping.ok || ping.status < 500;
  } catch {
    reachable = false;
  }
  assert.ok(
    reachable,
    `No Vassgo server at ${BASE_URL}. Start one with \`VERCEL_ENV=preview npm run dev\`.`
  );

  const adminRes = await api("/api/admin/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, securityPin: ADMIN_PIN }),
  });
  const adminJson = await adminRes.json();
  assert.ok(adminJson?.token, `admin sign-in failed: ${JSON.stringify(adminJson)}`);

  const userRes = await api("/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-token": adminJson.token },
    body: JSON.stringify({
      name: "Synthetic Fail-Closed Landlord",
      email: `synthetic.failclosed.${Date.now()}@vassgo-test.invalid`,
      phone: "9000000009",
      role: "landlord",
    }),
  });
  const userJson = await userRes.json();
  assert.ok(userJson?.user?.id, `could not create synthetic landlord: ${JSON.stringify(userJson)}`);
  state.landlordToken = mintUserToken(userJson.user.id);
});

test("an upload is refused when private Storage is not configured", async () => {
  const { res, json } = await uploadSynthetic();
  assert.equal(res.status, 502);
  assert.equal(json?.error, "We couldn't upload your document right now. Please try again.");
});

test("the refusal returns no document reference of any kind", async () => {
  const { json, text } = await uploadSynthetic();
  assert.equal(json?.document, undefined);
  assert.equal(json?.success, undefined);
  assert.equal(/[0-9a-f]{32}/.test(text), false, "a document id appeared in the refusal");
});

test("the refusal leaks no bucket, URL, key, path or provider detail", async () => {
  const { res, text } = await uploadSynthetic();
  assertNoLeak("upload refusal", res, text);
});

test("a refused upload writes nothing to the local filesystem", async () => {
  const before = countStoredFiles();
  await uploadSynthetic();
  await uploadSynthetic();
  assert.equal(
    countStoredFiles(),
    before,
    "fail-closed must never divert a document to local disk"
  );
});

test("the refusal is not cacheable", async () => {
  const { res } = await uploadSynthetic();
  assert.match(res.headers.get("cache-control") || "", /no-store/);
});

test("authentication is still checked before storage", async () => {
  const body = new FormData();
  body.append("file", new File([PNG_BYTES], "x.png", { type: "image/png" }), "x.png");
  const res = await api("/api/verification-documents", { method: "POST", body });
  assert.equal(res.status, 401);
});

test("reading an arbitrary id refuses without a server error", async () => {
  const id = crypto.randomBytes(16).toString("hex");
  const res = await api(`/api/verification-documents/${id}`, {
    headers: { "x-user-token": TOKEN },
  });
  const text = await res.text();
  assert.equal(res.status, 404);
  assertNoLeak("document read", res, text);
});

test("deleting an arbitrary id refuses without a server error", async () => {
  const id = crypto.randomBytes(16).toString("hex");
  const res = await api(`/api/verification-documents/${id}`, {
    method: "DELETE",
    headers: { "x-user-token": TOKEN },
  });
  const text = await res.text();
  assert.equal(res.status, 404);
  assertNoLeak("document delete", res, text);
});

test("a listing carrying a document id is refused, not silently accepted", async () => {
  const res = await api("/api/properties", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-token": state.landlordToken },
    body: JSON.stringify({
      title: "Synthetic Fail-Closed Listing — Mansarovar",
      propertyType: "Apartment",
      address: "Plot 1, Synthetic Test Street",
      locality: "Mansarovar",
      pincode: "302020",
      bhk: 2,
      bathrooms: 2,
      rent: 18000,
      deposit: 36000,
      floor: 2,
      totalFloors: 4,
      carpetArea: 1050,
      images: ["https://cdn.example.invalid/synthetic/room-1.jpg"],
      landlordName: "Synthetic Landlord",
      landlordPhone: "9000000001",
      availableFrom: new Date().toISOString().split("T")[0],
      verification: {
        identityType: "aadhaar",
        identityDoc: {
          id: crypto.randomBytes(16).toString("hex"),
          name: "synthetic-id.png",
          mimeType: "image/png",
          size: PNG_BYTES.length,
          uploadedAt: new Date().toISOString(),
        },
        ownershipType: "electricity",
        ownershipDoc: {
          id: crypto.randomBytes(16).toString("hex"),
          name: "synthetic-bill.pdf",
          mimeType: "application/pdf",
          size: 1024,
          uploadedAt: new Date().toISOString(),
        },
        familyMemberOwned: false,
      },
    }),
  });

  const text = await res.text();
  const json = JSON.parse(text);

  // 503 when storage could not answer; 403 if it answered "not yours".
  // Either way the listing must not have been created.
  assert.ok(
    res.status === 503 || res.status === 403,
    `expected a refusal, got ${res.status}: ${text}`
  );
  assert.equal(json.id, undefined);
  assert.equal(json.property, undefined);
  assertNoLeak("listing refusal", res, text);
});
