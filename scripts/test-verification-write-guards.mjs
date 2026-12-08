/**
 * Regression tests for the verification WRITE path.
 *
 * These cover a confirmed defect: `PUT /api/properties/[id]` spread the whole
 * request body over the stored record, so a landlord could attach ANOTHER
 * landlord's private document id to their own listing, inject a nested or
 * top-level `ownershipDocUrl`, and set trust fields the strip list missed —
 * `propertyVerified` among them, which the moderation desk reads for its own
 * "Verified" badge. The creation route had a narrower version of the same
 * hole: an absent, null or scalar `verification` skipped every check.
 *
 * Everything here is SYNTHETIC: generated landlords on reserved test numbers
 * and documents built by `make-verification-fixtures.mjs`. No real listing,
 * document or account is read or written, and nothing touches Production.
 *
 * Deliberately a separate file from `test-verification-document-security.mjs`:
 * that suite already sits close to the middleware's per-minute request cap, and
 * a single combined run trips it. Run them a minute apart.
 *
 *   ADMIN_EMAIL=… ADMIN_PASSWORD=… ADMIN_PIN=… ADMIN_SECRET=… npm run dev
 *   ADMIN_EMAIL=… ADMIN_PASSWORD=… ADMIN_PIN=… ADMIN_SECRET=… \
 *     node --test scripts/test-verification-write-guards.mjs
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { before } from "node:test";

import { writeVerificationFixtures } from "./make-verification-fixtures.mjs";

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

const BASE = (process.env.PC_TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

// Checked once, at import, so no test body can run against a wider target.
assertLoopbackTarget(BASE);
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const ADMIN_PIN = process.env.ADMIN_PIN;
const ADMIN_SECRET = process.env.ADMIN_SECRET;

const api = (p, options = {}) => {
  const target = `${BASE}${p}`;
  // Re-checked per request: the path is assembled from test data, and a
  // caller-supplied value must not be able to escape the base.
  assertLoopbackTarget(target);
  // `manual` means a redirect is returned, never followed — so a response
  // pointing at a remote host can never cause a request to one. It is spread
  // LAST on purpose: a caller passing `redirect: "follow"` must not be able to
  // re-enable following, which is exactly what `{ redirect, ...options }`
  // would have allowed.
  return fetch(target, { ...options, redirect: "manual" });
};
const asUser = (token, extra = {}) => ({ "x-user-token": token, ...extra });
const asAdmin = (extra = {}) => ({ "x-admin-token": state.adminToken, ...extra });

const state = { adminToken: "", owner: null, stranger: null, ownerToken: "", strangerToken: "" };

/** The seeded pre-verification record. Must match `seed-legacy-record.mjs`. */
const LEGACY_LISTING_ID = "prop-synthetic-legacy-no-verification";
const fixtures = writeVerificationFixtures(fs.mkdtempSync(path.join(os.tmpdir(), "vassgo-wg-")));

/** Mints a session the same way the server signs one. Synthetic users only. */
const mint = (userId) => {
  const payload = Buffer.from(
    JSON.stringify({ userId, exp: Date.now() + 3600e3, iat: Date.now() })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", ADMIN_SECRET).update(payload).digest("base64url");
  return `vassgo_usr.${payload}.${sig}`;
};

const listingBody = (overrides = {}) => ({
  title: "Synthetic Write-Guard Listing",
  propertyType: "Apartment",
  address: "Plot 1, Synthetic Guard Street",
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
  landlordPhone: state.owner.phone,
  availableFrom: new Date().toISOString().split("T")[0],
  submissionKey: `wg-${Math.random().toString(36).slice(2)}`,
  ...overrides,
});

const createListing = async (verification) => {
  const res = await api("/api/properties", {
    method: "POST",
    headers: asUser(state.ownerToken, { "Content-Type": "application/json" }),
    body: JSON.stringify(listingBody({ verification })),
  });
  const data = await res.json();
  assert.ok(data.property, `listing creation failed: ${JSON.stringify(data)}`);
  return data.property;
};

const readAsAdmin = async (id) => {
  const res = await api("/api/properties?admin=true", { headers: asAdmin() });
  const { properties } = await res.json();
  return properties.find((p) => p.id === id);
};

const put = (id, token, body) =>
  api(`/api/properties/${id}`, {
    method: "PUT",
    headers: asUser(token, { "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });

before(async () => {
  assert.ok(
    ADMIN_EMAIL && ADMIN_PASSWORD && ADMIN_PIN && ADMIN_SECRET,
    "ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_PIN and ADMIN_SECRET must be given to BOTH the server and this suite."
  );

  // The target was validated at import; asserting it here as well keeps the
  // reason visible in the suite's own output.
  assert.doesNotThrow(() => assertLoopbackTarget(BASE), "test target must be loopback");

  const adminRes = await api("/api/admin/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, securityPin: ADMIN_PIN }),
  });
  const adminData = await adminRes.json();
  assert.ok(adminData.token, "admin sign-in failed; check the synthetic credentials");
  state.adminToken = adminData.token;

  const makeUser = async (phone) => {
    const res = await api("/api/users", {
      method: "POST",
      headers: asAdmin({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Synthetic Owner",
        email: `wg.${Date.now()}.${phone}@vassgo-test.invalid`,
        phone,
        role: "landlord",
      }),
    });
    const data = await res.json();
    assert.ok(data.user, `synthetic user creation failed: ${JSON.stringify(data)}`);
    return data.user;
  };

  state.owner = await makeUser("9000000091");
  state.stranger = await makeUser("9000000092");
  state.ownerToken = mint(state.owner.id);
  state.strangerToken = mint(state.stranger.id);

  const upload = async (token, file, name) => {
    const body = new FormData();
    body.append("file", new File([fs.readFileSync(file)], name, { type: "image/png" }), name);
    const res = await api("/api/verification-documents", {
      method: "POST",
      headers: { "x-user-token": token },
      body,
    });
    const data = await res.json();
    assert.ok(data.document, `upload failed: ${JSON.stringify(data)}`);
    return data.document;
  };

  state.ownerDoc = await upload(state.ownerToken, fixtures.identityPng, "owner-id.png");
  state.strangerDoc = await upload(state.strangerToken, fixtures.addressPng, "stranger-id.png");
});

/* ═══════════════════════════════════════════════════════════════════════════
   1. CREATION: the block must be present and usable
   ═══════════════════════════════════════════════════════════════════════════ */

test("a submission with no usable verification block is refused", async () => {
  // Absent, null and scalars all reached the database before this guard: they
  // made `normalise` return null, which the route read as "nothing to check".
  for (const [label, body] of [
    ["omitted", listingBody()],
    ["null", listingBody({ verification: null })],
    ["a string", listingBody({ verification: "nonsense" })],
    ["a number", listingBody({ verification: 42 })],
    ["an array", listingBody({ verification: [] })],
    ["an empty object", listingBody({ verification: {} })],
  ]) {
    const res = await api("/api/properties", {
      method: "POST",
      headers: asUser(state.ownerToken, { "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    });
    const data = await res.json();
    assert.equal(res.status, 400, `${label} must be refused, got ${res.status}`);
    assert.ok(
      ["VERIFICATION_INCOMPLETE", "VERIFICATION_INVALID"].includes(data.code),
      `${label} returned code ${data.code}`
    );
    assert.equal("property" in data, false, `${label} must not create a listing`);
  }
});

test("a submission with valid documents, or with reasons, is accepted", async () => {
  const withDocs = await createListing({
    identityDocType: "voter_id",
    identityDoc: state.ownerDoc,
    ownershipDocType: "property_tax_receipt",
    ownershipDoc: state.ownerDoc,
  });
  assert.equal(withDocs.verification.identityDoc.id, state.ownerDoc.id);

  const withReasons = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "upload_trouble",
  });
  assert.equal(withReasons.verification.identitySkipReason, "privacy_concern");

  // Neither path may publish or verify anything.
  for (const listing of [withDocs, withReasons]) {
    assert.equal(listing.status, "pending");
    assert.equal(listing.verifiedProperty, false);
    assert.equal(listing.propertyVerified, false);
  }
});

/* ═══════════════════════════════════════════════════════════════════════════
   2. UPDATE: a document must belong to the listing's owner
   ═══════════════════════════════════════════════════════════════════════════ */

test("a cross-owner document is refused in BOTH slots, and nothing is written", async () => {
  const listing = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  const before = await readAsAdmin(listing.id);

  for (const [slot, payload] of [
    ["identity", { identityDocType: "voter_id", identityDoc: state.strangerDoc,
                   ownershipDocType: "property_tax_receipt", ownershipDoc: state.ownerDoc }],
    ["address", { identityDocType: "voter_id", identityDoc: state.ownerDoc,
                  ownershipDocType: "property_tax_receipt", ownershipDoc: state.strangerDoc }],
  ]) {
    const res = await put(listing.id, state.ownerToken, { verification: payload });
    const data = await res.json().catch(() => ({}));
    assert.equal(res.status, 403, `${slot}: expected a refusal, got ${res.status}`);
    assert.equal(data.code, "VERIFICATION_DOCUMENT_MISMATCH");

    // The refusal must not have half-applied.
    const after = await readAsAdmin(listing.id);
    assert.deepEqual(after.verification, before.verification, `${slot}: stored block changed`);
  }
});

test("the owner's own documents are still accepted on update", async () => {
  const listing = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  const res = await put(listing.id, state.ownerToken, {
    verification: {
      identityDocType: "voter_id",
      identityDoc: state.ownerDoc,
      ownershipDocType: "property_tax_receipt",
      ownershipDoc: state.ownerDoc,
    },
  });
  assert.equal(res.status, 200);
  const after = await readAsAdmin(listing.id);
  assert.equal(after.verification.identityDoc.id, state.ownerDoc.id);
  // A document supersedes the reason it replaces.
  assert.equal(after.verification.identitySkipReason, "");
});

test("an admin-assisted update cannot launder a third party's document either", async () => {
  // The check is against the LISTING'S owner, not the caller — an admin token
  // must not turn someone else's document into this listing's proof.
  const listing = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  const res = await api(`/api/properties/${listing.id}`, {
    method: "PUT",
    headers: asAdmin({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      verification: { identityDocType: "voter_id", identityDoc: state.strangerDoc },
    }),
  });
  assert.equal(res.status, 403);
  const after = await readAsAdmin(listing.id);
  assert.equal(after.verification.identityDoc, undefined);
});

/* ═══════════════════════════════════════════════════════════════════════════
   3. UPDATE: injection and protected fields
   ═══════════════════════════════════════════════════════════════════════════ */

test("ownershipDocUrl cannot be injected, nested or top-level", async () => {
  const listing = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });

  const res = await put(listing.id, state.ownerToken, {
    // Top-level: the moderation desk renders this as a link a human clicks.
    ownershipDocUrl: "https://attacker.example.invalid/top-level.pdf",
    verification: {
      identitySkipReason: "privacy_concern",
      addressSkipReason: "privacy_concern",
      // Nested: normalisation must drop it rather than store it.
      ownershipDocUrl: "https://attacker.example.invalid/nested.pdf",
      smuggled: "an unknown key must not survive",
    },
  });
  assert.equal(res.status, 200, "the legitimate part of the edit still applies");

  const after = await readAsAdmin(listing.id);
  assert.equal(after.ownershipDocUrl ?? null, null, "top-level URL must not be stored");
  assert.equal(after.verification.ownershipDocUrl, undefined, "nested URL must not be stored");
  assert.equal("smuggled" in after.verification, false, "unknown nested keys must be dropped");
  assert.equal(
    JSON.stringify(after).includes("attacker.example.invalid"),
    false,
    "no attacker-supplied URL may appear anywhere on the record"
  );
});

test("protected fields cannot be set by the listing's owner", async () => {
  const listing = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  const before = await readAsAdmin(listing.id);

  const res = await put(listing.id, state.ownerToken, {
    title: "Synthetic Write-Guard Listing (edited)",
    // Every one of these was writable before: `propertyVerified` is the one
    // the moderation desk reads for its own badge.
    status: "approved",
    verifiedProperty: true,
    propertyVerified: true,
    vassgoVerified: true,
    landlordVerified: true,
    identityVerified: true,
    featured: true,
    verifiedAt: new Date().toISOString(),
    auditHistory: [],
    views: 999999,
    id: "prop-hijacked",
    landlordId: state.stranger.id,
  });
  assert.equal(res.status, 200, "the legitimate title edit still applies");

  const after = await readAsAdmin(listing.id);
  assert.equal(after.title, "Synthetic Write-Guard Listing (edited)", "legitimate edit applied");
  assert.equal(after.id, listing.id, "the record's id is immutable");
  assert.equal(after.landlordId, state.owner.id, "ownership cannot be reassigned");
  assert.equal(after.status, before.status);
  assert.equal(after.verifiedProperty, false);
  assert.equal(after.propertyVerified, false);
  assert.equal(after.vassgoVerified ?? false, false);
  assert.equal(after.featured, false);
  assert.equal(after.verifiedAt ?? null, before.verifiedAt ?? null);
  assert.equal(after.views, before.views);
  assert.deepEqual(after.auditHistory ?? [], before.auditHistory ?? []);
});

test("an admin keeps the permissions they already had", async () => {
  const listing = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  const res = await api(`/api/properties/${listing.id}`, {
    method: "PUT",
    headers: asAdmin({ "Content-Type": "application/json" }),
    body: JSON.stringify({ featured: true, id: "prop-hijacked", landlordId: state.stranger.id }),
  });
  assert.equal(res.status, 200);
  const after = await readAsAdmin(listing.id);
  assert.equal(after.featured, true, "an admin may still set presentation flags");
  // But identity stays immutable even for an admin: this route is an editor,
  // not a tool for moving a listing between accounts.
  assert.equal(after.id, listing.id);
  assert.equal(after.landlordId, state.owner.id);
});

/* ═══════════════════════════════════════════════════════════════════════════
   4. UPDATE: everything else must keep working
   ═══════════════════════════════════════════════════════════════════════════ */

test("an edit that says nothing about verification leaves it untouched", async () => {
  const listing = await createListing({
    identityDocType: "voter_id",
    identityDoc: state.ownerDoc,
    addressSkipReason: "privacy_concern",
  });
  const before = await readAsAdmin(listing.id);

  const res = await put(listing.id, state.ownerToken, { rent: 21000, description: "Updated." });
  assert.equal(res.status, 200);

  const after = await readAsAdmin(listing.id);
  assert.equal(after.rent, 21000, "the ordinary edit applied");
  assert.deepEqual(after.verification, before.verification, "the block must survive verbatim");
  assert.equal(after.verification.identityDoc.id, state.ownerDoc.id);
});

test("a record with NO verification field is still editable, and gains none", async () => {
  // A genuinely legacy record: filed before this flow existed, so its stored
  // object has no `verification` KEY at all. That cannot be created through
  // the API any more — creation now requires a usable block — so it is seeded
  // straight into the local database by `seed-legacy-record.mjs` before the
  // server starts, and identified here by its fixed synthetic id.
  //
  // A reasons-only record does not prove this: it already HAS the field, so
  // an edit that preserves it says nothing about a record that never had one.
  const legacy = await readAsAdmin(LEGACY_LISTING_ID);
  assert.ok(
    legacy,
    `The legacy fixture is missing. Seed it before starting the server:\n` +
      `  node scripts/seed-legacy-record.mjs\n` +
      `(the server caches the database in memory, so it must be seeded first)`
  );
  assert.equal("verification" in legacy, false, "the fixture must have no verification field");

  // The owner of a legacy record is identified by the signed session alone;
  // no user row is needed for an ownership check against `landlordId`.
  const legacyOwnerToken = mint(legacy.landlordId);
  const res = await put(LEGACY_LISTING_ID, legacyOwnerToken, { locality: "Vaishali Nagar" });
  assert.equal(res.status, 200, "an ordinary partial edit must still succeed");

  const after = await readAsAdmin(LEGACY_LISTING_ID);
  assert.equal(after.locality, "Vaishali Nagar", "the edit applied");
  // The guard only touches `verification` when the request carries it, so a
  // record that never had one must not acquire an invented block.
  assert.equal(
    "verification" in after,
    false,
    "an unrelated edit must not invent a verification block"
  );
});

test("an unusable verification value cannot blank a stored block", async () => {
  const listing = await createListing({
    identityDocType: "voter_id",
    identityDoc: state.ownerDoc,
    addressSkipReason: "privacy_concern",
  });
  const before = await readAsAdmin(listing.id);

  for (const bad of [null, "nonsense", 7, []]) {
    const res = await put(listing.id, state.ownerToken, { verification: bad });
    assert.equal(res.status, 400, `${JSON.stringify(bad)} must be refused`);
    const after = await readAsAdmin(listing.id);
    assert.deepEqual(after.verification, before.verification, "the stored block must be unchanged");
  }
});

test("an unrelated landlord and an anonymous caller still cannot update at all", async () => {
  const listing = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  assert.equal((await put(listing.id, state.strangerToken, { rent: 1 })).status, 403);
  const anon = await api(`/api/properties/${listing.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rent: 1 }),
  });
  assert.equal(anon.status, 403);
  const after = await readAsAdmin(listing.id);
  assert.notEqual(after.rent, 1);
});

test("the moderation desk's own actions still work end to end", async () => {
  // The guard drops admin-only fields from a NON-admin body. Moderation runs
  // through its own admin-token route, and this is the check that the guard
  // did not disturb it: approve, reject and suspend must all still land.
  const moderate = async (id, payload) => {
    const res = await api(`/api/properties/${id}/status`, {
      method: "PATCH",
      headers: asAdmin({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };

  const approved = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  const a = await moderate(approved.id, { action: "approve" });
  assert.equal(a.status, 200, `approve failed: ${JSON.stringify(a.body)}`);
  assert.equal((await readAsAdmin(approved.id)).status, "approved");

  const rejected = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  // Reject takes `feedback` (>= 25 characters for a reason that requires
  // detail); suspend takes `description`. Both are the routes' own contracts.
  const r = await moderate(rejected.id, {
    action: "reject",
    reasonCode: "other",
    feedback: "Synthetic rejection written by the write-guard regression suite.",
  });
  assert.equal(r.status, 200, `reject failed: ${JSON.stringify(r.body)}`);
  assert.equal((await readAsAdmin(rejected.id)).status, "rejected");

  const s = await moderate(approved.id, {
    action: "suspend",
    reasonCode: "other",
    description: "Synthetic suspension written by the write-guard regression suite.",
    presetId: "7_days",
  });
  assert.equal(s.status, 200, `suspend failed: ${JSON.stringify(s.body)}`);
  assert.equal((await readAsAdmin(approved.id)).status, "suspended");
});

test("an ordinary landlord edit is untouched by the guard", async () => {
  // Every field a landlord legitimately edits, in one request.
  const listing = await createListing({
    identitySkipReason: "privacy_concern",
    addressSkipReason: "privacy_concern",
  });
  const edits = {
    title: "Synthetic edited title",
    description: "Synthetic edited description.",
    rent: 19500,
    deposit: 39000,
    maintenanceCharges: 1200,
    furnishing: "Semi-Furnished",
    parking: "Covered",
    preferredTenants: "Family",
    locality: "Vaishali Nagar",
    landmark: "Near the synthetic park",
    negotiable: true,
    floor: 3,
    totalFloors: 4,
    amenities: ["Lift", "Power Backup"],
  };
  const res = await put(listing.id, state.ownerToken, edits);
  assert.equal(res.status, 200);

  const after = await readAsAdmin(listing.id);
  for (const [key, value] of Object.entries(edits)) {
    assert.deepEqual(after[key], value, `${key} must have been saved`);
  }
  // And the guard did not disturb what it protects.
  assert.equal(after.status, "pending");
  assert.equal(after.landlordId, state.owner.id);
});

test("none of this reaches a public response", async () => {
  const listing = await createListing({
    identityDocType: "voter_id",
    identityDoc: state.ownerDoc,
    addressSkipReason: "other",
    addressSkipReasonOther: "synthetic detail nobody outside should read",
  });
  const text = await (await api(`/api/properties/${listing.id}`)).text();
  for (const secret of [
    "verification",
    state.ownerDoc.id,
    "voter_id",
    "synthetic detail nobody outside should read",
  ]) {
    assert.equal(text.includes(secret), false, `${secret} leaked to the public response`);
  }
});
