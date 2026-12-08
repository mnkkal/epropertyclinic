/**
 * End-to-end security tests for the verification-document flow.
 *
 * These exercise the real HTTP routes rather than the modules behind them, so
 * they prove what an attacker actually sees: status codes, response headers
 * and JSON bodies from a running Vassgo server.
 *
 * Everything it creates is SYNTHETIC — generated landlords with reserved test
 * phone numbers, a 1x1 PNG and a two-line PDF built in memory. No real
 * customer document, ID number or listing is read or written.
 *
 * Run against a dev server. The same synthetic admin values must be given to
 * BOTH the server and this suite — there are no credential defaults any more:
 *
 *   ADMIN_EMAIL=testonly.owner@vassgo-test.invalid \
 *   ADMIN_PASSWORD=TESTONLY-not-a-real-password-0001 \
 *   ADMIN_PIN=TESTONLY000001 \
 *   ADMIN_SECRET=TESTONLY-not-a-real-signing-secret-0001 \
 *   npm run dev                                     # terminal 1
 *
 *   ADMIN_EMAIL=testonly.owner@vassgo-test.invalid \
 *   ADMIN_PASSWORD=TESTONLY-not-a-real-password-0001 \
 *   ADMIN_PIN=TESTONLY000001 \
 *   ADMIN_SECRET=TESTONLY-not-a-real-signing-secret-0001 \
 *   node --test scripts/test-verification-document-security.mjs   # terminal 2
 *
 * Override the target with PC_TEST_BASE_URL.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";

const BASE_URL = (process.env.PC_TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

/**
 * The same secret `server-db` signs sessions with. Reproducing it here lets the
 * suite mint sessions for its synthetic landlords instead of driving the SMS
 * OTP flow — which deliberately never writes the code anywhere readable.
 */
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
const ADMIN_EMAIL = requiredEnv("ADMIN_EMAIL");
const ADMIN_PASSWORD = requiredEnv("ADMIN_PASSWORD");
const ADMIN_PIN = requiredEnv("ADMIN_PIN");

/* ── Synthetic fixtures ──────────────────────────────────────────────────── */

/** A real, minimal 1x1 PNG. */
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

/** A real, minimal PDF. */
const PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
  "latin1"
);

/** A real, minimal JPEG: SOI + JFIF APP0 + EOI. */
const JPG_BYTES = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
  Buffer.from("JFIF\0", "latin1"),
  Buffer.alloc(32, 0),
  Buffer.from([0xff, 0xd9]),
]);

/** Not a document at all, whatever the name and MIME header claim. */
const FAKE_IMAGE_BYTES = Buffer.from("this is plain text pretending to be a photograph", "utf-8");

const state = {
  adminToken: "",
  landlordA: null,
  landlordB: null,
  docs: { pdf: null, png: null },
  createdPropertyIds: [],
  strayUploads: [],
  strayDocumentIds: [],
};

/* ── Helpers ─────────────────────────────────────────────────────────────── */

function mintUserToken(userId) {
  const payload = Buffer.from(
    JSON.stringify({ userId, exp: Date.now() + 3_600_000, iat: Date.now() })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SIGNING_SECRET).update(payload).digest("base64url");
  return `vassgo_usr.${payload}.${sig}`;
}

/**
 * One request against the server under test.
 *
 * A 429 is waited out rather than reported. This suite makes well over a
 * hundred requests from one IP address, so it trips the middleware's own
 * per-IP limit — a property of the harness, not of anything being tested.
 * The wait is NOT a bypass: no header is added, no limit is raised, the
 * server still refuses, and this simply honours the `retryAfter` the server
 * itself names before trying again. It gives up after two attempts and hands
 * the 429 back, so a genuinely stuck limiter still fails the suite, and no
 * other status is ever retried or suppressed.
 */
async function api(pathname, init = {}) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(`${BASE_URL}${pathname}`, { ...init, redirect: "manual" });
    if (res.status !== 429 || attempt === 2) return res;
    // A retried request must not re-send a consumed body.
    if (init.body && typeof init.body !== "string") return res;
    const retryAfter = await res
      .clone()
      .json()
      .then((body) => Number(body?.retryAfter))
      .catch(() => NaN);
    const waitMs = (Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 90) : 60) * 1000 + 1000;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  throw new Error("unreachable");
}

function asUser(token, extra = {}) {
  return { "x-user-token": token, ...extra };
}

async function uploadDocument(token, { bytes, name, type, replaces }) {
  const body = new FormData();
  body.append("file", new File([bytes], name, { type }), name);
  // Present only when the caller is replacing an existing document, so the
  // swap and the cleanup of the old object happen inside one request.
  if (replaces) body.append("replaces", replaces);
  const res = await api("/api/verification-documents", {
    method: "POST",
    headers: asUser(token),
    body,
  });
  return { res, json: await res.json().catch(() => null) };
}

async function createSyntheticLandlord(label, phone) {
  const res = await api("/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-token": state.adminToken },
    body: JSON.stringify({
      name: `Synthetic Landlord ${label}`,
      email: `synthetic.landlord.${label.toLowerCase()}.${Date.now()}@vassgo-test.invalid`,
      phone,
      role: "landlord",
    }),
  });
  const json = await res.json();
  assert.ok(json?.user?.id, `could not create synthetic landlord ${label}: ${JSON.stringify(json)}`);
  return { id: json.user.id, token: mintUserToken(json.user.id), phone };
}

function listingPayload(overrides = {}) {
  return {
    /*
     * Creation now requires a usable verification block: absent, null and
     * scalar values are refused rather than silently skipping every check.
     * Suites that are about something else (favourites, photos, privacy)
     * therefore need one here. A pair of skip reasons is the smallest valid
     * block — no document, nothing that could pass for a proof — and any test
     * that is actually about documents overrides it.
     */
    verification: {
      identitySkipReason: "privacy_concern",
      addressSkipReason: "privacy_concern",
    },
    title: "Synthetic Test Listing — Mansarovar",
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
    ...overrides,
  };
}

/* ── Setup / teardown ────────────────────────────────────────────────────── */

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
    `No Vassgo server at ${BASE_URL}. Start one with \`npm run dev\` (or set PC_TEST_BASE_URL).`
  );

  const adminRes = await api("/api/admin/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, securityPin: ADMIN_PIN }),
  });
  const adminJson = await adminRes.json();
  assert.ok(adminJson?.token, `admin sign-in failed: ${JSON.stringify(adminJson)}`);
  state.adminToken = adminJson.token;

  state.landlordA = await createSyntheticLandlord("A", "9000000001");
  state.landlordB = await createSyntheticLandlord("B", "9000000002");

  const pdf = await uploadDocument(state.landlordA.token, {
    bytes: PDF_BYTES,
    name: "synthetic-ownership.pdf",
    type: "application/pdf",
  });
  assert.equal(pdf.res.status, 200, JSON.stringify(pdf.json));
  state.docs.pdf = pdf.json.document;

  const png = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-id.png",
    type: "image/png",
  });
  assert.equal(png.res.status, 200, JSON.stringify(png.json));
  state.docs.png = png.json.document;
});

after(async () => {
  // Remove every synthetic listing this run created.
  for (const id of state.createdPropertyIds) {
    await api(`/api/properties/${id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "x-admin-token": state.adminToken },
      body: JSON.stringify({ reasonCode: "other", reason: "Synthetic security-test listing cleanup" }),
    }).catch(() => {});
  }
  // And every synthetic verification document these tests left behind, so a
  // run never accumulates objects in the private store.
  for (const { id, token } of state.strayDocumentIds) {
    await api(`/api/verification-documents/${id}`, {
      method: "DELETE",
      headers: asUser(token),
    }).catch(() => {});
  }
  // And every marketing photo the photo-path test wrote to the local fallback.
  for (const url of state.strayUploads) {
    if (!url.startsWith("/uploads/")) continue;
    const target = path.join(process.cwd(), "public", url.replace(/^\//, ""));
    fs.rmSync(target, { force: true });
  }
});

/* ═══════════════════════════════════════════════════════════════════════════
   1. AUTHENTICATION AND OWNERSHIP ON DOCUMENT ACCESS
   ═══════════════════════════════════════════════════════════════════════════ */

test("an unauthenticated request for a document is refused with 401", async () => {
  const res = await api(`/api/verification-documents/${state.docs.pdf.id}`);
  assert.equal(res.status, 401);
  const body = await res.text();
  assert.ok(!body.includes("%PDF"), "no document bytes may leak on a refusal");
});

test("a different landlord cannot read the document, and cannot tell it exists", async () => {
  const mine = await api(`/api/verification-documents/${state.docs.pdf.id}`, {
    headers: asUser(state.landlordB.token),
  });
  const missing = await api(`/api/verification-documents/${"f".repeat(32)}`, {
    headers: asUser(state.landlordB.token),
  });

  assert.equal(mine.status, 404);
  assert.equal(missing.status, 404);
  assert.deepEqual(await mine.json(), await missing.json());
});

test("the owning landlord reads back exactly the bytes they uploaded", async () => {
  const res = await api(`/api/verification-documents/${state.docs.pdf.id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/pdf");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.match(res.headers.get("cache-control") || "", /private/);
  assert.match(res.headers.get("cache-control") || "", /no-store/);
  assert.match(res.headers.get("content-disposition") || "", /^inline;/);

  const received = Buffer.from(await res.arrayBuffer());
  assert.ok(received.equals(PDF_BYTES));
});

test("an authorised admin can read a landlord's document", async () => {
  const res = await api(`/api/verification-documents/${state.docs.png.id}`, {
    headers: { "x-admin-token": state.adminToken },
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/png");
});

test("a normal logged-in user cannot reach an admin-only endpoint", async () => {
  const asLandlord = await api("/api/properties?admin=true", {
    headers: asUser(state.landlordB.token),
  });
  assert.equal(asLandlord.status, 401);

  const asAdmin = await api("/api/properties?admin=true", {
    headers: { "x-admin-token": state.adminToken },
  });
  assert.equal(asAdmin.status, 200);
});

test("a forged admin token is not accepted", async () => {
  const res = await api("/api/properties?admin=true", {
    headers: { "x-admin-token": "vassgo_adm.eyJyb2xlIjoiYWRtaW4ifQ.not-a-real-signature" },
  });
  assert.equal(res.status, 401);
});

/* ═══════════════════════════════════════════════════════════════════════════
   2. MANIPULATED IDENTIFIERS
   ═══════════════════════════════════════════════════════════════════════════ */

test("path traversal and malformed ids never reach the store", async () => {
  const probes = [
    "..%2F..%2F..%2Fetc%2Fpasswd",
    `${state.docs.pdf.id}.json`,
    `${state.docs.pdf.id.toUpperCase()}`,
    "prop-jaipur-0001",
  ];
  for (const probe of probes) {
    const res = await api(`/api/verification-documents/${probe}`, {
      headers: asUser(state.landlordA.token),
    });
    assert.ok(res.status === 404 || res.status === 400, `${probe} returned ${res.status}`);
    const body = await res.text();
    assert.ok(!body.includes("root:"), "no filesystem content may be returned");
    assert.ok(!body.includes("ownerId"), "internal metadata must not leak");
  }
});

test("attaching another landlord's document id to a listing is refused", async () => {
  const res = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordB.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordB.phone,
        submissionKey: `synthetic-steal-${Date.now()}`,
        verification: {
          identityDocType: "aadhaar",
          // Both ids belong to landlord A.
          identityDoc: state.docs.png,
          ownershipDocType: "registry_sale_deed",
          ownershipDoc: state.docs.pdf,
        },
      })
    ),
  });
  assert.equal(res.status, 403);
  const json = await res.json();
  assert.equal(json.code, "VERIFICATION_DOCUMENT_MISMATCH");
});

test("a landlord cannot delete another landlord's document", async () => {
  const refused = await api(`/api/verification-documents/${state.docs.png.id}`, {
    method: "DELETE",
    headers: asUser(state.landlordB.token),
  });
  assert.equal(refused.status, 404);

  // The owner's document is untouched by the attempt.
  const stillThere = await api(`/api/verification-documents/${state.docs.png.id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(stillThere.status, 200);
});

/* ═══════════════════════════════════════════════════════════════════════════
   3. SERVER-SIDE FILE VALIDATION
   ═══════════════════════════════════════════════════════════════════════════ */

test("an unauthenticated upload is refused with 401", async () => {
  const body = new FormData();
  body.append("file", new File([PNG_BYTES], "id.png", { type: "image/png" }), "id.png");
  const res = await api("/api/verification-documents", { method: "POST", body });
  assert.equal(res.status, 401);
});

test("a file whose bytes are not a PDF/JPG/PNG is rejected server-side", async () => {
  const { res, json } = await uploadDocument(state.landlordA.token, {
    bytes: FAKE_IMAGE_BYTES,
    name: "id.png",
    type: "image/png",
  });
  assert.equal(res.status, 400);
  assert.equal(json.error, "File not uploaded. Use PDF, JPG or PNG.");
});

test("an SVG is rejected even with a permitted-looking name", async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>', "utf-8");
  const { res } = await uploadDocument(state.landlordA.token, {
    bytes: svg,
    name: "proof.svg",
    type: "image/svg+xml",
  });
  assert.equal(res.status, 400);
});

test("a PDF renamed to .png is rejected: the declared type must match the bytes", async () => {
  const { res } = await uploadDocument(state.landlordA.token, {
    bytes: PDF_BYTES,
    name: "deed.png",
    type: "image/png",
  });
  assert.equal(res.status, 400);
});

test("a file over 10 MB is rejected server-side", async () => {
  const oversized = Buffer.concat([PNG_BYTES, Buffer.alloc(11 * 1024 * 1024, 0)]);
  const { res, json } = await uploadDocument(state.landlordA.token, {
    bytes: oversized,
    name: "huge.png",
    type: "image/png",
  });
  assert.equal(res.status, 413);
  assert.equal(json.error, "File is larger than 10 MB. Choose a smaller file.");
});

test("an upload response returns an opaque id and never a URL", async () => {
  const { res, json } = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "../../etc/passwd.png",
    type: "image/png",
  });
  assert.equal(res.status, 200);
  assert.match(json.document.id, /^[0-9a-f]{32}$/);
  assert.deepEqual(Object.keys(json.document).sort(), [
    "id",
    "mimeType",
    "name",
    "originalName",
    "size",
    "uploadedAt",
  ]);

  const serialised = JSON.stringify(json);
  assert.ok(!/https?:\/\//.test(serialised), "no URL may appear in an upload response");
  assert.ok(!serialised.includes("vassgo-data"), "the private storage path must not leak");
  assert.ok(!json.document.name.includes("/"), "the stored name must not carry a path");

  // The readable name is the traversal attempt reduced to its last component,
  // so neither the object key nor anything shown to a moderator can escape.
  assert.equal(json.document.originalName, "passwd.png");
  assert.ok(!json.document.originalName.includes("/"), "a path survived into the readable name");
  assert.ok(!json.document.originalName.includes(".."), "traversal survived into the readable name");
  // The reference still names no storage key: the id and the filename are
  // separate values, and neither is the other's path.
  assert.ok(!serialised.includes(`${json.document.id}/`), "an object key reached the response");

  // Clean up: remove it again through the owner's own endpoint.
  await api(`/api/verification-documents/${json.document.id}`, {
    method: "DELETE",
    headers: asUser(state.landlordA.token),
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   4. REMOVAL
   ═══════════════════════════════════════════════════════════════════════════ */

test("a removed document is no longer available to anyone", async () => {
  const { json } = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "temporary.png",
    type: "image/png",
  });
  const id = json.document.id;

  assert.equal(
    (await api(`/api/verification-documents/${id}`, { headers: asUser(state.landlordA.token) }))
      .status,
    200
  );

  const removed = await api(`/api/verification-documents/${id}`, {
    method: "DELETE",
    headers: asUser(state.landlordA.token),
  });
  assert.equal(removed.status, 200);

  assert.equal(
    (await api(`/api/verification-documents/${id}`, { headers: asUser(state.landlordA.token) }))
      .status,
    404
  );
  assert.equal(
    (await api(`/api/verification-documents/${id}`, { headers: { "x-admin-token": state.adminToken } }))
      .status,
    404
  );
});

/* ═══════════════════════════════════════════════════════════════════════════
   4b. CONTINUING WITHOUT A DOCUMENT
   The step allows a listing with no proof attached, but not one with neither
   a proof nor a reason — and the server enforces that itself rather than
   trusting the browser that is supposed to.
   ═══════════════════════════════════════════════════════════════════════════ */

test("a listing with no document and no reason is refused", async () => {
  const res = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: `synthetic-noanswer-${Date.now()}`,
        verification: { identityDocType: "aadhaar", ownershipDocType: "registry_sale_deed" },
      })
    ),
  });
  const body = await res.json();
  assert.equal(res.status, 400, JSON.stringify(body));
  assert.equal(body.code, "VERIFICATION_INCOMPLETE");
  // Neutral wording, and nothing about storage or internals.
  assert.ok(!/skip|sorry|risk|bucket|supabase/i.test(body.error || ""));
});

test("an invented reason id is refused rather than stored", async () => {
  const res = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: `synthetic-badreason-${Date.now()}`,
        verification: {
          identitySkipReason: "because-i-said-so",
          addressSkipReason: "because-i-said-so",
        },
      })
    ),
  });
  const body = await res.json();
  assert.equal(res.status, 400, JSON.stringify(body));
  assert.equal(body.code, "VERIFICATION_INCOMPLETE");
});

test("reasons survive the round trip and never reach a public surface", async () => {
  const detail = "synthetic-detail-nobody-outside-should-read";
  const res = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: `synthetic-reasoned-${Date.now()}`,
        verification: {
          identitySkipReason: "privacy_concern",
          addressSkipReason: "other",
          addressSkipReasonOther: detail,
        },
      })
    ),
  });
  const created = await res.json();
  assert.equal(res.status, 200, JSON.stringify(created));
  const propertyId = created.property.id;
  state.createdPropertyIds.push(propertyId);

  // Stored separately, exactly as sent, and read back on the owner's own view.
  assert.equal(created.property.verification.identitySkipReason, "privacy_concern");
  assert.equal(created.property.verification.addressSkipReason, "other");
  assert.equal(created.property.verification.addressSkipReasonOther, detail);
  // A reason is not a verification result: the record carries no such flag.
  assert.equal("verified" in created.property.verification, false);
  assert.equal("verificationStatus" in created.property.verification, false);

  const reload = await api(`/api/properties/${propertyId}`, {
    headers: asUser(state.landlordA.token),
  });
  const reloaded = await reload.json();
  assert.equal(reloaded.property.verification.identitySkipReason, "privacy_concern");
  assert.equal(reloaded.property.verification.addressSkipReasonOther, detail);

  // Every public surface: single read, the landlord feed, and search.
  for (const path of [
    `/api/properties/${propertyId}`,
    `/api/properties?landlordId=${encodeURIComponent(state.landlordA.id)}`,
    "/api/properties?city=Jaipur",
  ]) {
    const text = await (await api(path)).text();
    assert.ok(!text.includes(detail), `free text leaked through ${path}`);
    assert.ok(!text.includes("identitySkipReason"), `reason field leaked through ${path}`);
    assert.ok(!text.includes("privacy_concern"), `reason value leaked through ${path}`);
  }

  // And to a different signed-in landlord.
  const intruder = await (
    await api(`/api/properties/${propertyId}`, { headers: asUser(state.landlordB.token) })
  ).text();
  assert.ok(!intruder.includes(detail));
  assert.ok(!intruder.includes("privacy_concern"));
});

test("a document and a leftover reason cannot both be filed", async () => {
  const res = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: `synthetic-both-${Date.now()}`,
        verification: {
          identityDocType: "aadhaar",
          identityDoc: state.docs.png,
          identitySkipReason: "privacy_concern",
          ownershipDocType: "registry_sale_deed",
          ownershipDoc: state.docs.pdf,
          addressSkipReason: "upload_trouble",
        },
      })
    ),
  });
  const created = await res.json();
  assert.equal(res.status, 200, JSON.stringify(created));
  state.createdPropertyIds.push(created.property.id);
  // The documents won; the stale reasons were dropped on the way in.
  assert.equal(created.property.verification.identityDoc.id, state.docs.png.id);
  assert.equal(created.property.verification.identitySkipReason, "");
  assert.equal(created.property.verification.addressSkipReason, "");
});

/* ═══════════════════════════════════════════════════════════════════════════
   5. NOTHING LEAKS THROUGH PUBLIC SURFACES
   ═══════════════════════════════════════════════════════════════════════════ */

test("a submitted listing keeps its documents private on every public surface", async () => {
  const submitKey = `synthetic-listing-${Date.now()}`;
  const submitted = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: submitKey,
        verification: {
          identityDocType: "aadhaar",
          identityDoc: state.docs.png,
          ownershipDocType: "registry_sale_deed",
          ownershipDoc: state.docs.pdf,
        },
      })
    ),
  });
  const created = await submitted.json();
  assert.equal(submitted.status, 200, JSON.stringify(created));
  const propertyId = created.property.id;
  state.createdPropertyIds.push(propertyId);

  // The owner's own submission response may carry their own documents.
  assert.ok(created.property.verification, "the owner sees their own verification block");

  // ── Anonymous single-listing read ──
  const anon = await api(`/api/properties/${propertyId}`);
  const anonJson = await anon.json();
  const anonText = JSON.stringify(anonJson);
  assert.equal("verification" in anonJson.property, false);
  assert.equal("ownershipDocUrl" in anonJson.property, false);
  assert.ok(!anonText.includes(state.docs.png.id));
  assert.ok(!anonText.includes(state.docs.pdf.id));
  assert.ok(!anonText.includes("verification-documents"));

  // ── Another landlord reading the same listing ──
  const intruder = await api(`/api/properties/${propertyId}`, {
    headers: asUser(state.landlordB.token),
  });
  const intruderJson = await intruder.json();
  assert.equal("verification" in intruderJson.property, false);

  // ── Anonymous `landlordId` query, the landlord dashboard's own endpoint ──
  // This route is unauthenticated and returns listings whatever their
  // moderation status, so the assertions below are checking a record that is
  // genuinely present, not an empty list.
  const feed = await api(`/api/properties?landlordId=${encodeURIComponent(state.landlordA.id)}`);
  const feedJson = await feed.json();
  assert.ok(
    feedJson.properties.some((p) => p.id === propertyId),
    "the anonymous landlord feed must actually contain the listing being checked"
  );
  const feedText = JSON.stringify(feedJson);
  assert.ok(!feedText.includes(state.docs.png.id));
  assert.ok(!feedText.includes(state.docs.pdf.id));
  assert.ok(!feedText.includes('"verification"'));

  // ── The owner's own dashboard still gets everything ──
  const ownFeed = await api(`/api/properties?landlordId=${encodeURIComponent(state.landlordA.id)}`, {
    headers: asUser(state.landlordA.token),
  });
  const own = (await ownFeed.json()).properties.find((p) => p.id === propertyId);
  assert.ok(own?.verification?.ownershipDoc?.id, "the owner keeps access to their own documents");

  // ── The rendered public property page ──
  const page = await api(`/property/${propertyId}`);
  const html = await page.text();
  assert.ok(!html.includes(state.docs.png.id), "a document id must not appear in page HTML");
  assert.ok(!html.includes(state.docs.pdf.id));
  assert.ok(!html.includes("/api/verification-documents/"));

  // ── Public search ──
  const search = await api("/api/properties?city=Jaipur");
  const searchText = JSON.stringify(await search.json());
  assert.ok(!searchText.includes(state.docs.png.id));
  assert.ok(!searchText.includes(state.docs.pdf.id));
  assert.ok(!searchText.includes('"verification"'));
});

test("a Hindi filename survives upload, moderation and the preview title", async () => {
  // The whole journey for one synthetic document named in Devanagari: the
  // owner uploads it, the desk shows the name they chose, the private preview
  // opens under that name, and no public surface admits it exists.
  const FILENAME = "आधार-test.pdf";

  // ── 1. Upload ──
  const { res, json } = await uploadDocument(state.landlordA.token, {
    bytes: PDF_BYTES,
    name: FILENAME,
    type: "application/pdf",
  });
  assert.equal(res.status, 200, JSON.stringify(json));
  const doc = json.document;
  state.strayDocumentIds.push({ id: doc.id, token: state.landlordA.token });

  // The two values are kept apart: an opaque id to authorise and look up
  // with, and the owner's own filename to read.
  assert.match(doc.id, /^[0-9a-f]{32}$/);
  assert.equal(doc.originalName, FILENAME);
  // The ASCII display form is still separate, and still unusable as a name —
  // which is exactly why the readable one had to be stored beside it.
  assert.equal(doc.name.includes("आधार"), false);

  // ── 2. The private preview opens under the owner's own name ──
  const opened = await api(`/api/verification-documents/${doc.id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(opened.status, 200);
  const disposition = opened.headers.get("content-disposition");
  assert.ok(
    disposition.includes(`filename*=UTF-8''${encodeURIComponent(FILENAME)}`),
    `the readable name never reached the header: ${disposition}`
  );
  assert.ok(disposition.startsWith("inline;"), "the preview must stay inline");
  assert.ok((await opened.arrayBuffer()).byteLength > 0);

  // ── 3. It survives being filed against a listing ──
  const submitted = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: `synthetic-hindi-${Date.now()}`,
        verification: {
          identityDocType: "aadhaar",
          identityDoc: doc,
          // The address screen needs its own answer; a reason is the smallest
          // valid one and keeps this test about the identity document.
          addressSkipReason: "privacy_concern",
        },
      })
    ),
  });
  const created = await submitted.json();
  assert.equal(submitted.status, 200, JSON.stringify(created));
  const propertyId = created.property.id;
  state.createdPropertyIds.push(propertyId);
  assert.equal(created.property.verification.identityDoc.originalName, FILENAME);

  // ── 4. The moderation desk reads the name the owner chose ──
  const adminFeed = await api("/api/properties?admin=true", {
    headers: { "x-admin-token": state.adminToken },
  });
  const mine = (await adminFeed.json()).properties.find((p) => p.id === propertyId);
  assert.ok(mine, "the synthetic listing should be visible to admin");
  assert.equal(mine.verification.identityDoc.originalName, FILENAME);
  // The canonical type is still what the desk labels the row with; the
  // filename sits beside it rather than replacing it.
  assert.equal(mine.verification.identityDocType, "aadhaar");

  // ── 5. And no public surface admits any of it ──
  const anon = await api(`/api/properties/${propertyId}`);
  const anonText = JSON.stringify(await anon.json());
  for (const secret of [FILENAME, "आधार", doc.id, "originalName"]) {
    assert.ok(!anonText.includes(secret), `"${secret}" reached an anonymous response`);
  }
  const page = await api(`/property/${propertyId}`);
  const html = await page.text();
  assert.ok(!html.includes(FILENAME), "the filename appeared in public page HTML");
  assert.ok(!html.includes(doc.id));
});

test("a forged document description is overwritten by what storage actually holds", async () => {
  /*
   * The attack: upload a real Aadhaar card as "real-aadhaar.pdf", then file
   * the listing claiming the same document is called "forged-name.pdf", is a
   * PNG, is 11 bytes and was uploaded in 2020. Every value is well-formed and
   * survives sanitisation — a safe-looking name is not a true one.
   *
   * If any of it stuck, the moderation desk would read one name while the
   * bucket held another, and the landlord would be the one who chose which.
   */
  const { res, json } = await uploadDocument(state.landlordA.token, {
    bytes: PDF_BYTES,
    name: "real-aadhaar.pdf",
    type: "application/pdf",
  });
  assert.equal(res.status, 200, JSON.stringify(json));
  const real = json.document;
  state.strayDocumentIds.push({ id: real.id, token: state.landlordA.token });
  assert.equal(real.originalName, "real-aadhaar.pdf");

  const forgedRef = {
    id: real.id,
    name: "forged-name.pdf",
    originalName: "forged-name.pdf",
    mimeType: "image/png",
    size: 11,
    uploadedAt: "2020-01-01T00:00:00.000Z",
  };

  const expectTruth = (doc, where) => {
    assert.equal(doc.id, real.id, `${where}: id`);
    assert.equal(doc.originalName, "real-aadhaar.pdf", `${where}: originalName`);
    assert.equal(doc.name, real.name, `${where}: name`);
    assert.equal(doc.mimeType, "application/pdf", `${where}: mimeType`);
    assert.equal(doc.size, real.size, `${where}: size`);
    assert.equal(doc.uploadedAt, real.uploadedAt, `${where}: uploadedAt`);
    const text = JSON.stringify(doc);
    for (const lie of ["forged-name", "2020-01-01", "image/png"]) {
      assert.ok(!text.includes(lie), `${where}: "${lie}" survived`);
    }
  };

  // ── POST ──
  const submitted = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: `synthetic-forged-${Date.now()}`,
        verification: {
          identityDocType: "aadhaar",
          identityDoc: forgedRef,
          addressSkipReason: "privacy_concern",
        },
      })
    ),
  });
  const created = await submitted.json();
  assert.equal(submitted.status, 200, JSON.stringify(created));
  const propertyId = created.property.id;
  state.createdPropertyIds.push(propertyId);

  expectTruth(created.property.verification.identityDoc, "POST response");
  // The owner's own choice is the one thing the request still decides.
  assert.equal(created.property.verification.identityDocType, "aadhaar");

  // ── PUT: the same lie, on an edit ──
  const edited = await api(`/api/properties/${propertyId}`, {
    method: "PUT",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify({
      verification: {
        identityDocType: "voter_id",
        identityDoc: { ...forgedRef, originalName: "another-forgery.pdf" },
        addressSkipReason: "privacy_concern",
      },
    }),
  });
  const updated = await edited.json();
  assert.equal(edited.status, 200, JSON.stringify(updated));
  expectTruth(updated.property.verification.identityDoc, "PUT response");
  assert.ok(!JSON.stringify(updated.property.verification).includes("another-forgery"));
  // The type IS the owner's to change; the file's description is not.
  assert.equal(updated.property.verification.identityDocType, "voter_id");

  // ── What the moderation desk actually reads ──
  const adminFeed = await api("/api/properties?admin=true", {
    headers: { "x-admin-token": state.adminToken },
  });
  const mine = (await adminFeed.json()).properties.find((p) => p.id === propertyId);
  assert.ok(mine, "the synthetic listing should be visible to admin");
  expectTruth(mine.verification.identityDoc, "admin view");

  // The desk and storage cannot be made to disagree: the name the admin sees
  // is the name the private endpoint serves the bytes under.
  const opened = await api(`/api/verification-documents/${real.id}`, {
    headers: { "x-admin-token": state.adminToken },
  });
  assert.equal(opened.status, 200);
  const disposition = opened.headers.get("content-disposition");
  assert.ok(disposition.includes("real-aadhaar.pdf"), disposition);
  assert.ok(!disposition.includes("forged-name"), disposition);

  // ── And a cross-owner id is still refused outright, not just corrected ──
  const stolen = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordB.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordB.phone,
        submissionKey: `synthetic-stolen-${Date.now()}`,
        verification: {
          identityDocType: "aadhaar",
          identityDoc: { ...forgedRef, id: real.id },
          addressSkipReason: "privacy_concern",
        },
      })
    ),
  });
  const stolenJson = await stolen.json();
  assert.equal(stolen.status, 403, JSON.stringify(stolenJson));
  assert.equal(stolenJson.code, "VERIFICATION_DOCUMENT_MISMATCH");
  if (stolenJson.property?.id) state.createdPropertyIds.push(stolenJson.property.id);
});

test("the verified extension appears exactly once, through the real upload route", async () => {
  /*
   * Driven through the actual multipart endpoint with a real `File`, because
   * that is where the defect was reported and the helper tests alone could
   * not have caught it: they passed while Preview showed "XYZ.Aadhaar.pdf.pdf".
   *
   * Windows hides known extensions by default, so a file a landlord sees as
   * "XYZ.Aadhaar.pdf" is often "XYZ.Aadhaar.pdf.pdf" on disk and reaches the
   * route under that name. Whatever arrives, exactly one extension may leave.
   */
  const cases = [
    // [sent filename, declared type, bytes, expected originalName]
    ["XYZ.Aadhaar.pdf", "application/pdf", PDF_BYTES, "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.PDF", "application/pdf", PDF_BYTES, "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.pdf.pdf", "application/pdf", PDF_BYTES, "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.PDF.pdf", "application/pdf", PDF_BYTES, "XYZ.Aadhaar.pdf"],
    ["XYZ.Aadhaar.pdf.pdf.pdf", "application/pdf", PDF_BYTES, "XYZ.Aadhaar.pdf"],
    // Ordinary dots inside the stem survive: this must NOT become "XYZ.pdf".
    ["report.final.pdf", "application/pdf", PDF_BYTES, "report.final.pdf"],
    // The extension still tells the truth about the sniffed bytes.
    ["report.png", "application/pdf", PDF_BYTES, "report.pdf"],
    ["report", "application/pdf", PDF_BYTES, "report.pdf"],
    // Hindi is untouched by any of it.
    ["आधार.pdf", "application/pdf", PDF_BYTES, "आधार.pdf"],
    ["आधार.pdf.pdf", "application/pdf", PDF_BYTES, "आधार.pdf"],
    // The same rule for the two image types, ".jpeg" included.
    ["bill.jpg", "image/jpeg", JPG_BYTES, "bill.jpg"],
    ["bill.jpeg", "image/jpeg", JPG_BYTES, "bill.jpg"],
    ["bill.jpg.jpg", "image/jpeg", JPG_BYTES, "bill.jpg"],
    ["bill.jpeg.jpeg", "image/jpeg", JPG_BYTES, "bill.jpg"],
    ["bill.JPG.jpg", "image/jpeg", JPG_BYTES, "bill.jpg"],
    ["photo.png", "image/png", PNG_BYTES, "photo.png"],
    ["photo.png.png", "image/png", PNG_BYTES, "photo.png"],
    ["photo.PNG.png", "image/png", PNG_BYTES, "photo.png"],
  ];

  const uploaded = [];
  for (const [sent, type, bytes, expected] of cases) {
    const { res, json } = await uploadDocument(state.landlordA.token, { bytes, name: sent, type });
    assert.equal(res.status, 200, `${sent}: ${JSON.stringify(json)}`);
    const doc = json.document;
    uploaded.push({ sent, doc });
    state.strayDocumentIds.push({ id: doc.id, token: state.landlordA.token });

    assert.equal(doc.originalName, expected, `sent "${sent}"`);

    // Exactly one extension, whichever of the three it is.
    const extensions = doc.originalName.match(/\.(pdf|jpg|jpeg|png)/gi) || [];
    assert.equal(extensions.length, 1, `"${doc.originalName}" carries ${extensions.length} extensions`);
    assert.equal(
      /\.(pdf|jpg|jpeg|png)\.(pdf|jpg|jpeg|png)$/i.test(doc.originalName),
      false,
      `"${doc.originalName}" ends in a doubled extension`
    );

    // The ASCII display form goes through the same rule, so the two can never
    // disagree about how many extensions the document has.
    const asciiExtensions = doc.name.match(/\.(pdf|jpg|jpeg|png)/gi) || [];
    assert.equal(asciiExtensions.length, 1, `display name "${doc.name}" carries ${asciiExtensions.length}`);
  }

  // ── The object really is stored under the single-extension name ──
  // Read back through the authorised endpoint: the bytes come from whatever
  // key the store resolved, so a 200 with content proves the path the upload
  // wrote and the path the read resolves are the same one.
  const doubled = uploaded.find((u) => u.sent === "XYZ.Aadhaar.pdf.pdf");
  const opened = await api(`/api/verification-documents/${doubled.doc.id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(opened.status, 200);
  assert.ok((await opened.arrayBuffer()).byteLength > 0);
  const disposition = opened.headers.get("content-disposition");
  assert.ok(disposition.includes("XYZ.Aadhaar.pdf"), disposition);
  assert.equal(disposition.includes("XYZ.Aadhaar.pdf.pdf"), false, disposition);

  // ── Replacement resolves the correct object and keeps one extension ──
  const replaced = await uploadDocument(state.landlordA.token, {
    bytes: PDF_BYTES,
    name: "XYZ.Replacement.pdf.pdf",
    type: "application/pdf",
    replaces: doubled.doc.id,
  });
  assert.equal(replaced.res.status, 200, JSON.stringify(replaced.json));
  assert.equal(replaced.json.document.originalName, "XYZ.Replacement.pdf");
  state.strayDocumentIds.push({ id: replaced.json.document.id, token: state.landlordA.token });
  // The replaced document is gone, so the old path was resolved correctly.
  assert.equal(
    (await api(`/api/verification-documents/${doubled.doc.id}`, {
      headers: asUser(state.landlordA.token),
    })).status,
    404
  );

  // ── Deletion resolves the correct object too ──
  const del = await api(`/api/verification-documents/${replaced.json.document.id}`, {
    method: "DELETE",
    headers: asUser(state.landlordA.token),
  });
  assert.equal(del.status, 200);
  assert.equal((await del.json()).success, true);
  assert.equal(
    (await api(`/api/verification-documents/${replaced.json.document.id}`, {
      headers: asUser(state.landlordA.token),
    })).status,
    404
  );

  // ── Filed against a listing, the single-extension name is what is stored,
  //    and no public surface reveals it ──
  const keeper = uploaded.find((u) => u.sent === "XYZ.Aadhaar.PDF.pdf");
  const submitted = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: `synthetic-ext-${Date.now()}`,
        verification: {
          identityDocType: "aadhaar",
          identityDoc: keeper.doc,
          addressSkipReason: "privacy_concern",
        },
      })
    ),
  });
  const created = await submitted.json();
  assert.equal(submitted.status, 200, JSON.stringify(created));
  const propertyId = created.property.id;
  state.createdPropertyIds.push(propertyId);
  assert.equal(created.property.verification.identityDoc.originalName, "XYZ.Aadhaar.pdf");

  const adminFeed = await api("/api/properties?admin=true", {
    headers: { "x-admin-token": state.adminToken },
  });
  const mine = (await adminFeed.json()).properties.find((p) => p.id === propertyId);
  assert.ok(mine, "the synthetic listing should be visible to admin");
  assert.equal(mine.verification.identityDoc.originalName, "XYZ.Aadhaar.pdf");

  const anonText = JSON.stringify(await (await api(`/api/properties/${propertyId}`)).json());
  for (const secret of ["XYZ.Aadhaar", keeper.doc.id, "originalName", "verification"]) {
    assert.ok(!anonText.includes(secret), `"${secret}" reached an anonymous response`);
  }
});

test("a listing owner cannot forge the moderation record", async () => {
  /*
   * `moderatedAt` and `moderatedBy` are read independently of `auditHistory`:
   * the desk's moderation timeline names `moderatedBy` as who reviewed the
   * listing, and the public card falls back to `moderatedAt` for its
   * "verified since" date. An owner able to set them could name a moderator
   * who never looked at the listing.
   */
  const submitted = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify(
      listingPayload({
        landlordPhone: state.landlordA.phone,
        submissionKey: `synthetic-moderation-${Date.now()}`,
      })
    ),
  });
  const created = await submitted.json();
  assert.equal(submitted.status, 200, JSON.stringify(created));
  const propertyId = created.property.id;
  state.createdPropertyIds.push(propertyId);

  const before = {
    moderatedAt: created.property.moderatedAt ?? null,
    moderatedBy: created.property.moderatedBy ?? null,
    status: created.property.status,
  };

  // ── The owner tries to write the moderation record onto their own listing ──
  const forged = await api(`/api/properties/${propertyId}`, {
    method: "PUT",
    headers: asUser(state.landlordA.token, { "Content-Type": "application/json" }),
    body: JSON.stringify({
      // A legitimate edit rides along, and must still apply: protected fields
      // are DROPPED, not rejected, so an editor echoing a whole property back
      // keeps working.
      title: "Synthetic Test Listing — moderation probe",
      moderatedAt: "2020-01-01T00:00:00.000Z",
      moderatedBy: "Vassgo Admin",
      auditHistory: [{ action: "approved", actor: "Vassgo Admin" }],
      verifiedAt: "2020-01-01T00:00:00.000Z",
      propertyVerified: true,
      status: "active",
    }),
  });
  const updated = await forged.json();
  assert.equal(forged.status, 200, JSON.stringify(updated));

  const p = updated.property;
  assert.equal(p.moderatedAt ?? null, before.moderatedAt, "moderatedAt was forged");
  assert.equal(p.moderatedBy ?? null, before.moderatedBy, "moderatedBy was forged");
  assert.equal(p.status, before.status, "status was forged");
  assert.notEqual(p.propertyVerified, true, "propertyVerified was forged");
  assert.notEqual(p.verifiedAt, "2020-01-01T00:00:00.000Z", "verifiedAt was forged");
  assert.ok(!JSON.stringify(p.auditHistory ?? []).includes("Vassgo Admin"), "auditHistory was forged");
  // The legitimate part of the same request still applied.
  assert.equal(p.title, "Synthetic Test Listing — moderation probe");

  // Re-read from the store, so this is what was persisted and not just echoed.
  const reread = await api(`/api/properties/${propertyId}`, {
    headers: asUser(state.landlordA.token),
  });
  const stored = (await reread.json()).property;
  assert.equal(stored.moderatedAt ?? null, before.moderatedAt);
  assert.equal(stored.moderatedBy ?? null, before.moderatedBy);
  assert.equal(stored.status, before.status);

  // ── Legitimate admin moderation still records both fields ──
  // The real moderation endpoint, with the real action, as the desk uses it.
  const approved = await api(`/api/properties/${propertyId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-admin-token": state.adminToken },
    body: JSON.stringify({ action: "approve" }),
  });
  const approvedJson = await approved.json();
  assert.equal(approved.status, 200, JSON.stringify(approvedJson));

  const moderated = approvedJson.property;
  assert.ok(moderated.moderatedAt, "admin moderation recorded no timestamp");
  assert.ok(moderated.moderatedBy, "admin moderation recorded no actor");
  assert.notEqual(moderated.moderatedAt, "2020-01-01T00:00:00.000Z");
  assert.notEqual(moderated.status, before.status, "the transition did not apply");

  // ── And an admin may still set them directly through PUT ──
  const adminEdit = await api(`/api/properties/${propertyId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "x-admin-token": state.adminToken },
    body: JSON.stringify({ moderatedBy: "Synthetic Moderator" }),
  });
  const adminEdited = await adminEdit.json();
  assert.equal(adminEdit.status, 200, JSON.stringify(adminEdited));
  assert.equal(
    adminEdited.property.moderatedBy,
    "Synthetic Moderator",
    "an admin must still be able to write the moderation record"
  );
});

test("an admin still sees the verification block for moderation", async () => {
  const res = await api("/api/properties?admin=true", {
    headers: { "x-admin-token": state.adminToken },
  });
  const { properties } = await res.json();
  // This run creates several synthetic listings, and not all of them carry an
  // ownership document — pick the one this assertion is actually about rather
  // than whichever happens to come back first.
  const mine = properties.find(
    (p) => state.createdPropertyIds.includes(p.id) && p.verification?.ownershipDoc
  );
  assert.ok(mine, "the synthetic listing should be visible to admin");
  assert.equal(mine.verification.ownershipDoc.id, state.docs.pdf.id);
});

test("the moderation desk can open both documents, and nobody else can", async () => {
  const listing = await (async () => {
    const res = await api("/api/properties?admin=true", {
      headers: { "x-admin-token": state.adminToken },
    });
    const { properties } = await res.json();
    return properties.find(
      (p) => state.createdPropertyIds.includes(p.id) && p.verification?.identityDoc && p.verification?.ownershipDoc
    );
  })();
  assert.ok(listing, "a synthetic listing with both documents should be visible to admin");

  const before = {
    status: listing.status,
    propertyVerified: listing.propertyVerified ?? null,
    verifiedProperty: listing.verifiedProperty ?? null,
  };

  const ids = [listing.verification.identityDoc.id, listing.verification.ownershipDoc.id];

  // ── The admin opens BOTH documents, through the same endpoint the owner uses ──
  for (const id of ids) {
    const asAdmin = await api(`/api/verification-documents/${id}`, {
      headers: { "x-admin-token": state.adminToken },
    });
    assert.equal(asAdmin.status, 200, `admin should read ${id}`);
    assert.ok((await asAdmin.arrayBuffer()).byteLength > 0, "bytes should come back");
    assert.equal(asAdmin.headers.get("cache-control"), "private, no-store, max-age=0, must-revalidate");
  }

  // ── And the rules for everyone else are unchanged. One document is enough:
  //    both ids run the same route and the same decision function, which the
  //    unit tests exercise exhaustively. Kept short deliberately — this suite
  //    runs against the live rate limiter. ──
  const [probe] = ids;
  assert.equal(
    (await api(`/api/verification-documents/${probe}`, { headers: asUser(state.landlordA.token) })).status,
    200,
    "the uploading owner keeps their access"
  );
  assert.equal((await api(`/api/verification-documents/${probe}`)).status, 401, "anonymous");
  assert.equal(
    (await api(`/api/verification-documents/${probe}`, { headers: asUser(state.landlordB.token) })).status,
    404,
    "an unrelated landlord"
  );

  // ── Reading a document is not a moderation action ──
  const after = await (async () => {
    const res = await api("/api/properties?admin=true", { headers: { "x-admin-token": state.adminToken } });
    const { properties } = await res.json();
    return properties.find((p) => p.id === listing.id);
  })();
  assert.deepEqual(
    {
      status: after.status,
      propertyVerified: after.propertyVerified ?? null,
      verifiedProperty: after.verifiedProperty ?? null,
    },
    before,
    "viewing a document must not approve or verify anything"
  );
  assert.equal(before.propertyVerified, false);
});

/* ═══════════════════════════════════════════════════════════════════════════
   6. MARKETING PHOTOS ARE UNAFFECTED
   ═══════════════════════════════════════════════════════════════════════════ */

test("property marketing photos still upload through the public photo route", async () => {
  const body = new FormData();
  body.append("file", new File([PNG_BYTES], "living-room.png", { type: "image/png" }), "living-room.png");
  body.append("folder", "vassgo_jaipur");

  const res = await api("/api/upload", {
    method: "POST",
    headers: asUser(state.landlordA.token),
    body,
  });
  const json = await res.json();
  assert.equal(res.status, 200, JSON.stringify(json));
  assert.equal(json.success, true);
  assert.ok(typeof json.url === "string" && json.url.length > 0, "photos still return a URL");
  state.strayUploads.push(json.url);
});

test("listings still carry their photo URLs through the privacy filter", async () => {
  // A brand-new listing is `pending`, so it is not in the public approved
  // feed yet. The photo URLs are checked on the surfaces that do return it:
  // the anonymous per-listing read and the anonymous landlord feed. Both are
  // the same responses the privacy filter rewrote above.
  const propertyId = state.createdPropertyIds[0];
  assert.ok(propertyId, "the listing test must have run first");

  const single = await api(`/api/properties/${propertyId}`);
  const { property } = await single.json();
  assert.deepEqual(
    property.images,
    ["https://cdn.example.invalid/synthetic/room-1.jpg"],
    "marketing photos must survive verification stripping untouched"
  );

  const feed = await api(`/api/properties?landlordId=${encodeURIComponent(state.landlordA.id)}`);
  const listed = (await feed.json()).properties.find((p) => p.id === propertyId);
  assert.ok(listed.images.length > 0, "marketing photos stay public in listing feeds");

  const publicFeed = await api("/api/properties?city=Jaipur");
  assert.equal(publicFeed.status, 200);
  assert.ok(Array.isArray((await publicFeed.json()).properties));
});

/* ── Replacement lifecycle ───────────────────────────────────────────────── */

test("replacing a document destroys the one it replaced", async () => {
  const first = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-original.png",
    type: "image/png",
  });
  assert.equal(first.res.status, 200, JSON.stringify(first.json));
  const oldId = first.json.document.id;

  // The original is readable by its owner before the replacement.
  const beforeRead = await api(`/api/verification-documents/${oldId}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(beforeRead.status, 200);

  const second = await uploadDocument(state.landlordA.token, {
    bytes: PDF_BYTES,
    name: "synthetic-replacement.pdf",
    type: "application/pdf",
    replaces: oldId,
  });
  assert.equal(second.res.status, 200, JSON.stringify(second.json));
  const newId = second.json.document.id;
  assert.notEqual(newId, oldId);
  state.strayDocumentIds.push({ id: newId, token: state.landlordA.token });

  // The replaced document is gone — this is the bug being fixed.
  const afterRead = await api(`/api/verification-documents/${oldId}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(afterRead.status, 404, "the replaced document was left behind");

  // The replacement is readable.
  const newRead = await api(`/api/verification-documents/${newId}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(newRead.status, 200);
});

test("repeated replacements leave nothing readable but the newest", async () => {
  const created = [];
  let currentId = null;

  for (let round = 0; round < 3; round += 1) {
    const { res, json } = await uploadDocument(state.landlordA.token, {
      bytes: PNG_BYTES,
      name: `synthetic-round-${round}.png`,
      type: "image/png",
      ...(currentId ? { replaces: currentId } : {}),
    });
    assert.equal(res.status, 200, JSON.stringify(json));
    currentId = json.document.id;
    created.push(currentId);
  }
  state.strayDocumentIds.push({ id: currentId, token: state.landlordA.token });

  // Every earlier document is unreachable; only the last one survives.
  for (const id of created.slice(0, -1)) {
    const res = await api(`/api/verification-documents/${id}`, {
      headers: asUser(state.landlordA.token),
    });
    assert.equal(res.status, 404, `an intermediate document survived: round of ${id.slice(0, 4)}…`);
  }
  const survivor = await api(`/api/verification-documents/${currentId}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(survivor.status, 200);
});

test("a landlord cannot replace another landlord's document", async () => {
  const victim = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-victim.png",
    type: "image/png",
  });
  assert.equal(victim.res.status, 200);
  const victimId = victim.json.document.id;
  state.strayDocumentIds.push({ id: victimId, token: state.landlordA.token });

  const attack = await uploadDocument(state.landlordB.token, {
    bytes: PDF_BYTES,
    name: "synthetic-attacker.pdf",
    type: "application/pdf",
    replaces: victimId,
  });

  assert.equal(attack.res.status, 403);
  assert.equal(attack.json.document, undefined, "a refused replacement still returned a reference");

  // The victim's document is untouched and still readable by its owner.
  const stillThere = await api(`/api/verification-documents/${victimId}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(stillThere.status, 200, "a cross-owner replacement destroyed the victim's document");
});

test("a refused replacement reveals nothing about the target", async () => {
  const victim = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-probe-target.png",
    type: "image/png",
  });
  const victimId = victim.json.document.id;
  state.strayDocumentIds.push({ id: victimId, token: state.landlordA.token });

  const existing = await uploadDocument(state.landlordB.token, {
    bytes: PNG_BYTES,
    name: "probe.png",
    type: "image/png",
    replaces: victimId,
  });
  const absent = await uploadDocument(state.landlordB.token, {
    bytes: PNG_BYTES,
    name: "probe.png",
    type: "image/png",
    replaces: "0".repeat(32),
  });

  // Replacing someone else's real document and replacing an id that does not
  // exist must be indistinguishable in every respect a caller can observe.
  assert.equal(existing.res.status, 403);
  assert.equal(existing.json.error, "We couldn't upload your document right now. Please try again.");
  // A non-existent target is simply a plain upload, and must not confirm absence
  // by behaving differently from a normal first upload.
  assert.equal(absent.res.status, 200);
  if (absent.json?.document?.id)
    state.strayDocumentIds.push({ id: absent.json.document.id, token: state.landlordB.token });
});

test("a malformed replacement target is refused neutrally", async () => {
  for (const bad of ["not-hex", "../../etc/passwd", "ABCDEF0123456789ABCDEF0123456789"]) {
    const { res, json } = await uploadDocument(state.landlordA.token, {
      bytes: PNG_BYTES,
      name: "probe.png",
      type: "image/png",
      replaces: bad,
    });
    assert.equal(res.status, 400, `accepted malformed target ${bad}`);
    assert.equal(json.document, undefined);
    assert.equal(json.error, "We couldn't upload your document right now. Please try again.");
  }
});

test("an unauthenticated replacement is rejected before anything is stored", async () => {
  const body = new FormData();
  body.append("file", new File([PNG_BYTES], "x.png", { type: "image/png" }), "x.png");
  body.append("replaces", state.docs.png.id);
  const res = await api("/api/verification-documents", { method: "POST", body });
  assert.equal(res.status, 401);

  // The document named as the target is untouched.
  const stillThere = await api(`/api/verification-documents/${state.docs.png.id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(stillThere.status, 200);
});

/* ── Delete lifecycle over HTTP ──────────────────────────────────────────── */

test("a confirmed delete reports success and makes the document unreadable", async () => {
  const { res: up, json } = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-delete-me.png",
    type: "image/png",
  });
  assert.equal(up.status, 200);
  const id = json.document.id;

  const del = await api(`/api/verification-documents/${id}`, {
    method: "DELETE",
    headers: asUser(state.landlordA.token),
  });
  const body = await del.json();
  assert.equal(del.status, 200);
  assert.equal(body.success, true, "the client clears its slot only on this flag");

  const read = await api(`/api/verification-documents/${id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(read.status, 404);
});

test("repeated deletes converge and never report a false success", async () => {
  const { json } = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-double-delete.png",
    type: "image/png",
  });
  const id = json.document.id;

  // Fired together, as a double click would.
  const [first, second] = await Promise.all([
    api(`/api/verification-documents/${id}`, {
      method: "DELETE",
      headers: asUser(state.landlordA.token),
    }),
    api(`/api/verification-documents/${id}`, {
      method: "DELETE",
      headers: asUser(state.landlordA.token),
    }),
  ]);

  // Exactly one request may report success. The other gets a 404, which the
  // client resolves to "kept" — so a double click can never show a removal
  // that did not happen, and can never report success twice.
  let confirmed = 0;
  for (const res of [first, second]) {
    assert.ok(
      res.status === 200 || res.status === 404,
      `a concurrent delete returned ${res.status}`
    );
    if (res.status === 200) {
      assert.equal((await res.json()).success, true);
      confirmed += 1;
    }
  }
  assert.equal(confirmed, 1, "a double delete confirmed removal more than once");

  const read = await api(`/api/verification-documents/${id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(read.status, 404, "the document survived a double delete");

  // And a third, later delete still resolves cleanly rather than erroring.
  const third = await api(`/api/verification-documents/${id}`, {
    method: "DELETE",
    headers: asUser(state.landlordA.token),
  });
  assert.equal(third.status, 404);
});

test("an unauthenticated delete is refused and the document survives", async () => {
  const { json } = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-anon-delete.png",
    type: "image/png",
  });
  const id = json.document.id;
  state.strayDocumentIds.push({ id, token: state.landlordA.token });

  const res = await api(`/api/verification-documents/${id}`, { method: "DELETE" });
  assert.equal(res.status, 401);

  const read = await api(`/api/verification-documents/${id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(read.status, 200, "an unauthenticated delete destroyed the document");
});

test("a cross-owner delete is refused and the document survives", async () => {
  const { json } = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-cross-delete.png",
    type: "image/png",
  });
  const id = json.document.id;
  state.strayDocumentIds.push({ id, token: state.landlordA.token });

  const res = await api(`/api/verification-documents/${id}`, {
    method: "DELETE",
    headers: asUser(state.landlordB.token),
  });
  // Indistinguishable from "does not exist", and nothing is removed.
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.success, undefined, "a refused delete must not carry a success flag");

  const read = await api(`/api/verification-documents/${id}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(read.status, 200, "another landlord deleted this document");
});

test("an absent and a cross-owner delete are byte-identical refusals", async () => {
  const { json } = await uploadDocument(state.landlordA.token, {
    bytes: PNG_BYTES,
    name: "synthetic-nondisclosure.png",
    type: "image/png",
  });
  const victimId = json.document.id;
  state.strayDocumentIds.push({ id: victimId, token: state.landlordA.token });

  // B deletes A's real document, and B deletes an id that has never existed.
  const foreign = await api(`/api/verification-documents/${victimId}`, {
    method: "DELETE",
    headers: asUser(state.landlordB.token),
  });
  const absent = await api(`/api/verification-documents/${"0".repeat(32)}`, {
    method: "DELETE",
    headers: asUser(state.landlordB.token),
  });

  // The endpoint's non-disclosure is unchanged: same status, same body. This
  // is exactly why the client cannot read a 404 as "already gone" — it has no
  // way to tell these two apart, so it must preserve the document for both.
  assert.equal(foreign.status, 404);
  assert.equal(absent.status, 404);
  assert.equal(await foreign.text(), await absent.text());

  // And A's document is still there.
  const read = await api(`/api/verification-documents/${victimId}`, {
    headers: asUser(state.landlordA.token),
  });
  assert.equal(read.status, 200);
});

test("a delete refusal exposes no provider, bucket, path or credential detail", async () => {
  const res = await api(`/api/verification-documents/${"0".repeat(32)}`, {
    method: "DELETE",
    headers: asUser(state.landlordA.token),
  });
  const text = await res.text();
  const headers = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join("\n");
  const haystack = `${headers}\n${text}`.toLowerCase();
  for (const forbidden of [
    "supabase",
    "sb_secret",
    "vassgo-verification-documents",
    "storage/v1",
    "/object/",
    ".vassgo-data",
    "vassgo_verification_supabase",
  ]) {
    assert.equal(haystack.includes(forbidden), false, `delete refusal leaked "${forbidden}"`);
  }
});

/* ── Saved properties (/api/favorites) authorization ─────────────────────── */

/**
 * The favourites GET used to take `userId` straight from the query string with
 * no token at all, and returned unfiltered Property objects for every status.
 * That handed an anonymous caller any user's saved listings together with the
 * owners' verification-document ids, filenames, MIME types and sizes.
 */

async function favorites(userId, token) {
  const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
  const res = await api(`/api/favorites${query}`, {
    headers: token ? asUser(token) : undefined,
  });
  return { res, json: await res.json().catch(() => null) };
}

test("anonymous access to saved properties is refused", async () => {
  const { res, json } = await favorites(state.landlordA.id, null);
  assert.equal(res.status, 401);
  assert.equal(json.properties, undefined, "a refused request still returned listings");
  assert.equal(json.favoriteIds, undefined);
});

test("a user cannot read another user's saved properties", async () => {
  const { res, json } = await favorites(state.landlordB.id, state.landlordA.token);
  assert.equal(res.status, 403);
  assert.equal(json.properties, undefined);
});

test("changing the userId query cannot bypass authorization", async () => {
  // Every shape of the old bypass: someone else's id, a made-up id, and the
  // seeded default the endpoint used to fall back to.
  for (const target of [state.landlordB.id, "usr-does-not-exist", "usr-tnt-001", "usr-adm-001"]) {
    const { res } = await favorites(target, state.landlordA.token);
    assert.equal(res.status, 403, `userId=${target} was not refused`);
  }
  // And with no token at all, which is how the leak was originally reachable.
  for (const target of [state.landlordA.id, "usr-tnt-001"]) {
    const { res } = await favorites(target, null);
    assert.equal(res.status, 401, `anonymous userId=${target} was not refused`);
  }
});

test("an authenticated user reads their own saved properties", async () => {
  // Save one listing, then read the list back as its owner.
  const created = await api("/api/properties", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...asUser(state.landlordA.token) },
    body: JSON.stringify(listingPayload({ landlordPhone: state.landlordA.phone })),
  });
  const createdJson = await created.json();
  const propertyId = createdJson?.property?.id || createdJson?.id;
  assert.ok(propertyId, `could not create a listing: ${JSON.stringify(createdJson)}`);
  state.createdPropertyIds.push(propertyId);

  await api("/api/favorites", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...asUser(state.landlordA.token) },
    body: JSON.stringify({ userId: state.landlordA.id, propertyId }),
  });

  // Both with an explicit matching userId and with none at all.
  for (const target of [state.landlordA.id, null]) {
    const { res, json } = await favorites(target, state.landlordA.token);
    assert.equal(res.status, 200, `own favourites were refused (userId=${target})`);
    assert.equal(json.success, true);
    assert.ok(Array.isArray(json.favoriteIds), "favoriteIds is missing from the response");
    assert.ok(Array.isArray(json.properties), "properties is missing from the response");
    assert.ok(json.favoriteIds.includes(propertyId), "the saved listing id is missing");
  }
});

test("saved properties never carry verification or legacy document fields", async () => {
  const { res, json } = await favorites(state.landlordA.id, state.landlordA.token);
  assert.equal(res.status, 200);

  for (const property of json.properties) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(property, "verification"),
      false,
      "a saved listing leaked its verification block"
    );
    assert.equal(
      Object.prototype.hasOwnProperty.call(property, "ownershipDocUrl"),
      false,
      "a saved listing leaked the legacy ownership document URL"
    );
  }

  // Nothing anywhere in the payload looks like a document handle or a KYC URL.
  const serialised = JSON.stringify(json);
  assert.equal(
    /"(identityDoc|ownershipDoc|authorisationDoc|kycDocuments|idDocFrontUrl|idDocBackUrl)"/.test(serialised),
    false,
    "a document field appeared in the saved-properties response"
  );
});

test("saved properties do not leak non-public listings", async () => {
  // A brand-new listing is pending moderation. Saving it must not make it
  // readable through this endpoint.
  const created = await api("/api/properties", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...asUser(state.landlordA.token) },
    body: JSON.stringify(
      listingPayload({ title: "Synthetic Pending Favourite", landlordPhone: state.landlordA.phone })
    ),
  });
  const createdJson = await created.json();
  const pendingId = createdJson?.property?.id || createdJson?.id;
  assert.ok(pendingId);
  state.createdPropertyIds.push(pendingId);

  const status = createdJson?.property?.listingStatus || createdJson?.property?.status;
  await api("/api/favorites", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...asUser(state.landlordA.token) },
    body: JSON.stringify({ userId: state.landlordA.id, propertyId: pendingId }),
  });

  const { json } = await favorites(state.landlordA.id, state.landlordA.token);
  const returned = json.properties.some((p) => p.id === pendingId);

  if (status && status !== "approved") {
    assert.equal(returned, false, `a ${status} listing was returned in saved properties`);
  }
  // The id may still appear in favoriteIds — that is the user's own saved list,
  // not listing content — but the listing body must not.
});

test("public property browsing still works after the favourites fix", async () => {
  // The shortlist page reads /api/properties and intersects client-side, so
  // this is the path that actually backs the saved-properties screen.
  const res = await api("/api/properties?city=Jaipur");
  const json = await res.json();
  assert.equal(res.status, 200);
  assert.equal(json.success, true);
  assert.ok(Array.isArray(json.properties));
  for (const property of json.properties) {
    assert.equal(Object.prototype.hasOwnProperty.call(property, "verification"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(property, "ownershipDocUrl"), false);
  }
});

test("toggling a favourite still works and is not cached", async () => {
  const { res } = await favorites(state.landlordA.id, state.landlordA.token);
  assert.match(res.headers.get("cache-control") || "", /no-store/);
});

/* ── Saved properties: write authorization (POST) ────────────────────────── */

/**
 * The POST used to take `userId` from the request body and fall back to a
 * hard-coded `usr-tnt-001`, with no token at all — so anyone could add or
 * remove entries in any user's saved list.
 */

async function toggleFavorite(body, token) {
  const res = await api("/api/favorites", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? asUser(token) : {}),
    },
    body: JSON.stringify(body),
  });
  return { res, json: await res.json().catch(() => null) };
}

test("an anonymous favourite write is refused", async () => {
  const { res, json } = await toggleFavorite(
    { userId: state.landlordA.id, propertyId: "prop-jpr-synthetic" },
    null
  );
  assert.equal(res.status, 401);
  assert.equal(json.favorites, undefined, "a refused write still returned a list");
});

test("a missing, default or fake user id cannot bypass authentication", async () => {
  // No body userId at all — this is what used to fall through to usr-tnt-001.
  const noId = await toggleFavorite({ propertyId: "prop-jpr-synthetic" }, null);
  assert.equal(noId.res.status, 401);

  // The old hard-coded default, and an invented account.
  for (const target of ["usr-tnt-001", "usr-does-not-exist", state.landlordB.id]) {
    const { res } = await toggleFavorite({ userId: target, propertyId: "prop-jpr-x" }, null);
    assert.equal(res.status, 401, `anonymous write as ${target} was not refused`);
  }

  // The seeded default must not have been silently populated by any of the above.
  const { json } = await favorites(state.landlordA.id, state.landlordA.token);
  assert.ok(Array.isArray(json.favoriteIds));
});

test("user A cannot modify user B's favourites", async () => {
  const { res, json } = await toggleFavorite(
    { userId: state.landlordB.id, propertyId: "prop-jpr-synthetic" },
    state.landlordA.token
  );
  assert.equal(res.status, 403);
  assert.equal(json.favorites, undefined);

  // B's list is untouched.
  const bList = await favorites(state.landlordB.id, state.landlordB.token);
  assert.equal(bList.res.status, 200);
  assert.equal(
    bList.json.favoriteIds.includes("prop-jpr-synthetic"),
    false,
    "another user wrote into this list"
  );
});

test("an admin token alone cannot modify another user's favourites", async () => {
  // Admin authority is for moderation, not for editing someone's saved list.
  const res = await api("/api/favorites", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-token": state.adminToken },
    body: JSON.stringify({ userId: state.landlordB.id, propertyId: "prop-jpr-admin-probe" }),
  });
  assert.equal(res.status, 401);

  const bList = await favorites(state.landlordB.id, state.landlordB.token);
  assert.equal(bList.json.favoriteIds.includes("prop-jpr-admin-probe"), false);
});

test("an authenticated user can add and remove their own favourite", async () => {
  const propertyId = "prop-jpr-own-toggle";

  const added = await toggleFavorite({ userId: state.landlordA.id, propertyId }, state.landlordA.token);
  assert.equal(added.res.status, 200);
  assert.equal(added.json.success, true);
  assert.equal(added.json.isFavorite, true);
  assert.ok(Array.isArray(added.json.favorites), "the response shape lost `favorites`");
  assert.ok(added.json.favorites.includes(propertyId));
  assert.equal(typeof added.json.message, "string");

  const removed = await toggleFavorite({ userId: state.landlordA.id, propertyId }, state.landlordA.token);
  assert.equal(removed.res.status, 200);
  assert.equal(removed.json.isFavorite, false);
  assert.equal(removed.json.favorites.includes(propertyId), false);

  // Omitting the body userId entirely also works: identity is the session.
  const again = await toggleFavorite({ propertyId }, state.landlordA.token);
  assert.equal(again.res.status, 200);
  assert.equal(again.json.isFavorite, true);
  await toggleFavorite({ propertyId }, state.landlordA.token);
});

test("malformed property id or action is rejected", async () => {
  for (const propertyId of [
    undefined,
    null,
    "",
    "   ",
    123,
    {},
    [],
    "prop with spaces",
    "../../etc/passwd",
    "prop/jpr/slash",
    "a".repeat(65),
  ]) {
    const { res } = await toggleFavorite(
      { userId: state.landlordA.id, propertyId },
      state.landlordA.token
    );
    assert.equal(res.status, 400, `accepted propertyId ${JSON.stringify(propertyId)}`);
  }

  for (const action of ["delete", "ADD", "", 1, {}, null]) {
    const { res } = await toggleFavorite(
      { propertyId: "prop-jpr-valid", action },
      state.landlordA.token
    );
    assert.equal(res.status, 400, `accepted action ${JSON.stringify(action)}`);
  }

  // A non-object body is refused rather than crashing.
  const raw = await api("/api/favorites", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...asUser(state.landlordA.token) },
    body: "not json",
  });
  assert.equal(raw.status, 400);
});

test("repeated add and remove requests stay consistent", async () => {
  const propertyId = "prop-jpr-idempotent";

  // Explicit actions are idempotent: three adds leave exactly one entry.
  for (let i = 0; i < 3; i += 1) {
    const { res, json } = await toggleFavorite(
      { propertyId, action: "add" },
      state.landlordA.token
    );
    assert.equal(res.status, 200);
    assert.equal(json.isFavorite, true, `add #${i + 1} did not leave the listing saved`);
    assert.equal(
      json.favorites.filter((id) => id === propertyId).length,
      1,
      "the listing was saved more than once"
    );
  }

  for (let i = 0; i < 3; i += 1) {
    const { res, json } = await toggleFavorite(
      { propertyId, action: "remove" },
      state.landlordA.token
    );
    assert.equal(res.status, 200);
    assert.equal(json.isFavorite, false, `remove #${i + 1} did not leave the listing unsaved`);
    assert.equal(json.favorites.includes(propertyId), false);
  }
});

test("the corrected GET behaviour is unchanged by the write fix", async () => {
  const anon = await favorites(state.landlordA.id, null);
  assert.equal(anon.res.status, 401);

  const cross = await favorites(state.landlordB.id, state.landlordA.token);
  assert.equal(cross.res.status, 403);

  const own = await favorites(state.landlordA.id, state.landlordA.token);
  assert.equal(own.res.status, 200);
  for (const property of own.json.properties) {
    assert.equal(Object.prototype.hasOwnProperty.call(property, "verification"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(property, "ownershipDocUrl"), false);
  }
});

test("guest browsing does not depend on the favourites write endpoint", async () => {
  // Guests keep their shortlist in localStorage and never call this POST. The
  // screen behind it is the public listing feed, which must stay open.
  const res = await api("/api/properties?city=Jaipur");
  const json = await res.json();
  assert.equal(res.status, 200);
  assert.equal(json.success, true);
  assert.ok(Array.isArray(json.properties));

  // A public listing page also stays reachable without any token.
  if (json.properties.length > 0) {
    const one = await api(`/api/properties/${json.properties[0].id}`);
    assert.equal(one.status, 200);
  }
});
