/**
 * End-to-end admin login against a server configured the way Vercel Preview
 * is: `VERCEL_ENV=preview`, no Supabase variables, no persistent database.
 *
 * This is the suite that reproduces the reported failure and proves Phase 2
 * fixes it. Everything is synthetic — the email, password, PIN and signing
 * secret below are TESTONLY values invented for this file, and no real
 * credential is read, sent or printed.
 *
 * Start the server exactly like this, then run the suite:
 *
 *   VERCEL_ENV=preview \
 *   ADMIN_EMAIL=testonly.owner@vassgo-test.invalid \
 *   ADMIN_PASSWORD=TESTONLY-not-a-real-password-0001 \
 *   ADMIN_PIN=TESTONLY000001 \
 *   ADMIN_SECRET=TESTONLY-not-a-real-signing-secret-0001 \
 *   npm run dev                                              # terminal 1
 *
 *   node --test scripts/test-admin-login-preview.mjs         # terminal 2
 *
 * IMPORTANT — run this against a FRESH server (`rm -rf .vassgo-data` before
 * starting it, and before any suite that creates users). Vercel Preview has no
 * writable disk and no Supabase variables, so nothing is ever persisted there.
 * Locally, once another suite writes `.vassgo-data/db.json`, the seeded admin
 * from the repository becomes a genuine STORED record — and a stored record is
 * authoritative by design, so the legacy address would authenticate again.
 * That difference is real, not a test artefact; see the residual risks note.
 */
import assert from "node:assert/strict";
import test, { before } from "node:test";

const BASE_URL = (process.env.PC_TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

// These MUST match the values the server under test was started with.
const CONFIGURED_EMAIL = "testonly.owner@vassgo-test.invalid";
const CONFIGURED_PASSWORD = "TESTONLY-not-a-real-password-0001";
const CONFIGURED_PIN = "TESTONLY000001";

const LEGACY_EMAIL = "admin@vassgo.com";
const OTHER_EMAIL = "testonly.someone-else@vassgo-test.invalid";

const NOT_FOUND = "Admin account not found.";
const BAD_PASSWORD = "Invalid master admin password.";
const BAD_PIN = "Invalid 6-digit security PIN.";

async function signIn(email, password, securityPin) {
  const res = await fetch(`${BASE_URL}/api/admin/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, securityPin }),
    redirect: "manual",
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { res, json, text };
}

before(async () => {
  let reachable = false;
  try {
    const ping = await fetch(`${BASE_URL}/api/db-status`);
    reachable = ping.ok || ping.status < 500;
  } catch {
    reachable = false;
  }
  assert.ok(reachable, `No Vassgo server at ${BASE_URL}. See the header of this file.`);
});

test("the configured ADMIN_EMAIL signs in on a Preview-shaped deployment", async () => {
  // The exact scenario that returned "Admin account not found." before Phase 2.
  const { res, json } = await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN);
  assert.equal(res.status, 200, `login failed: ${JSON.stringify(json)}`);
  assert.equal(json.success, true);
  assert.ok(json.token, "no session token was issued");
  assert.match(json.token, /^vassgo_adm\./);

  // The session works against a real admin-gated route.
  const check = await fetch(`${BASE_URL}/api/admin/auth`, {
    headers: { "x-admin-token": json.token },
  });
  assert.equal(check.status, 200);
  assert.equal((await check.json()).authenticated, true);
});

test("the issued session is accepted by an admin-only endpoint", async () => {
  const { json } = await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN);
  const stats = await fetch(`${BASE_URL}/api/admin/stats`, {
    headers: { "x-admin-token": json.token },
  });
  assert.ok(stats.status === 200, `admin route rejected a fresh session: ${stats.status}`);
});

test("the legacy repository email is refused on a Preview deployment", async () => {
  const { res, json } = await signIn(LEGACY_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN);
  assert.equal(
    res.status,
    401,
    "The repository's built-in admin address authenticated. On a real Preview " +
      "deployment this must be impossible. Locally it means a store has been " +
      "persisted (.vassgo-data/db.json or Supabase), which turns the seeded " +
      "admin into a genuine stored record — stop the server, remove " +
      ".vassgo-data, and run this suite before any suite that creates users."
  );
  assert.equal(json.error, NOT_FOUND);
  assert.equal(json.token, undefined);
});

test("an unrelated email is refused before any credential is compared", async () => {
  // Correct credentials, wrong address: the message must still be the
  // not-found one, proving the identity guard runs first.
  const right = await signIn(OTHER_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN);
  assert.equal(right.res.status, 401);
  assert.equal(right.json.error, NOT_FOUND);

  // Wrong credentials with the same wrong address: identical response, so a
  // caller cannot learn which part was wrong.
  const wrong = await signIn(OTHER_EMAIL, "TESTONLY-wrong", "TESTONLY-wrong");
  assert.equal(wrong.res.status, 401);
  assert.equal(wrong.json.error, right.json.error);
});

test("the PIN stays mandatory", async () => {
  // Absent or empty is refused by the route's own required-field check.
  for (const pin of [undefined, "", null]) {
    const { res, json } = await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, pin);
    assert.equal(res.status, 400, `PIN ${JSON.stringify(pin)} was accepted`);
    assert.equal(json.token, undefined);
  }
  // A present-but-wrong PIN reaches the comparison and fails there.
  const wrong = await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, "TESTONLY-wrong");
  assert.equal(wrong.res.status, 401);
  assert.equal(wrong.json.error, BAD_PIN);
  assert.equal(wrong.json.token, undefined);
});

test("a wrong password is refused for the configured identity", async () => {
  const { res, json } = await signIn(CONFIGURED_EMAIL, "TESTONLY-wrong", CONFIGURED_PIN);
  assert.equal(res.status, 401);
  assert.equal(json.error, BAD_PASSWORD);
  assert.equal(json.token, undefined);
});

test("the email match is case-insensitive and trimmed", async () => {
  for (const variant of [
    CONFIGURED_EMAIL.toUpperCase(),
    `  ${CONFIGURED_EMAIL}  `,
  ]) {
    const { res } = await signIn(variant, CONFIGURED_PASSWORD, CONFIGURED_PIN);
    assert.equal(res.status, 200, `variant refused: ${JSON.stringify(variant)}`);
  }
});

test("no response names a variable or carries a credential", async () => {
  const attempts = [
    await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN),
    await signIn(LEGACY_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN),
    await signIn(OTHER_EMAIL, "TESTONLY-wrong", "TESTONLY-wrong"),
    await signIn(CONFIGURED_EMAIL, "TESTONLY-wrong", CONFIGURED_PIN),
  ];

  for (const { res, text } of attempts) {
    const headers = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join("\n");
    const haystack = `${headers}\n${text}`;

    // No credential value, and no admin password/PIN field, ever.
    for (const secret of [CONFIGURED_PASSWORD, CONFIGURED_PIN]) {
      assert.equal(haystack.includes(secret), false, "a credential appeared in a response");
    }
    for (const field of ["adminPassword", "adminPin"]) {
      assert.equal(haystack.includes(field), false, `${field} appeared in a response`);
    }
    // And no variable name, which would tell an attacker how the deployment
    // is configured and which knob to attack.
    for (const name of ["ADMIN_EMAIL", "ADMIN_PASSWORD", "ADMIN_PIN", "ADMIN_SECRET", "VERCEL_ENV"]) {
      assert.equal(haystack.includes(name), false, `${name} appeared in a response`);
    }
  }
});

test("the success payload carries no admin credentials", async () => {
  const { json } = await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN);
  assert.ok(json.admin, "no admin summary returned");
  assert.equal(json.admin.adminPassword, undefined);
  assert.equal(json.admin.adminPin, undefined);
});

/* ── Configuration gate over HTTP ────────────────────────────────────────── */

test("a token signed with the wrong secret is not accepted", async () => {
  const crypto = await import("node:crypto");
  const payload = Buffer.from(
    JSON.stringify({ adminId: "usr-adm-001", role: "admin", exp: Date.now() + 3_600_000 })
  ).toString("base64url");

  for (const secret of [
    "TESTONLY-a-different-signing-secret",
    CONFIGURED_PASSWORD, // the old fallback: the password must NOT sign tokens
    "",
  ]) {
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
    const forged = `vassgo_adm.${payload}.${sig}`;
    const res = await fetch(`${BASE_URL}/api/admin/auth`, {
      headers: { "x-admin-token": forged },
    });
    assert.equal(res.status, 401, `a token signed with ${secret ? "a wrong secret" : "no secret"} was accepted`);
  }
});

test("the admin password does not double as the signing secret", async () => {
  // Mint a token exactly as the old ADMIN_SECRET || ADMIN_PASSWORD chain would
  // have, and confirm the server rejects it.
  const crypto = await import("node:crypto");
  const payload = Buffer.from(
    JSON.stringify({ adminId: "usr-adm-001", role: "admin", exp: Date.now() + 3_600_000 })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", CONFIGURED_PASSWORD).update(payload).digest("base64url");

  const res = await fetch(`${BASE_URL}/api/admin/stats`, {
    headers: { "x-admin-token": `vassgo_adm.${payload}.${sig}` },
  });
  assert.equal(res.status, 401, "a password-signed token reached an admin route");
});

test("creating an admin without explicit credentials is refused", async () => {
  const { json: session } = await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN);
  assert.ok(session.token, "could not obtain an admin session");

  const attempt = async (body) => {
    const res = await fetch(`${BASE_URL}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-token": session.token },
      body: JSON.stringify(body),
    });
    return { status: res.status, text: await res.text() };
  };

  const base = {
    name: "Synthetic Second Admin",
    email: `testonly.second.${Date.now()}@vassgo-test.invalid`,
    phone: "9000000055",
    role: "admin",
    adminTitle: "Property Moderator",
  };

  // No credentials, blank credentials, and only one of the two: all refused.
  for (const extra of [
    {},
    { adminPassword: "", adminPin: "" },
    { adminPassword: "   ", adminPin: "   " },
    { adminPassword: "TESTONLY-pass-0002" },
    { adminPin: "TESTONLY000002" },
  ]) {
    const { status, text } = await attempt({ ...base, ...extra });
    assert.equal(status, 400, `admin creation accepted ${JSON.stringify(extra)}`);
    assert.equal(/"user"\s*:/.test(text), false, "an account was returned despite the refusal");
  }
});

test("creating an admin WITH explicit credentials still works", async () => {
  const { json: session } = await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN);
  const res = await fetch(`${BASE_URL}/api/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-token": session.token },
    body: JSON.stringify({
      name: "Synthetic Second Admin",
      email: `testonly.second.${Date.now()}@vassgo-test.invalid`,
      phone: "9000000056",
      role: "admin",
      adminTitle: "Property Moderator",
      adminPassword: "TESTONLY-second-admin-password-0003",
      adminPin: "TESTONLY000003",
    }),
  });
  const json = await res.json();
  assert.equal(res.status, 200, `explicit admin creation failed: ${JSON.stringify(json)}`);
  assert.ok(json.user?.id);
  // And the response never echoes the credentials it was given.
  assert.equal(json.user.adminPassword, undefined);
  assert.equal(json.user.adminPin, undefined);
});

test("a stored admin created with its own credentials can sign in", async () => {
  // Requirement 6: genuine stored admins stay compatible. Create one, then use
  // it — this proves the stored path still authenticates on its own password.
  const { json: session } = await signIn(CONFIGURED_EMAIL, CONFIGURED_PASSWORD, CONFIGURED_PIN);
  const email = `testonly.stored.${Date.now()}@vassgo-test.invalid`;
  const password = "TESTONLY-stored-admin-password-0004";
  const pin = "TESTONLY000004";

  const created = await fetch(`${BASE_URL}/api/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-token": session.token },
    body: JSON.stringify({
      name: "Synthetic Stored Admin",
      email,
      phone: "9000000057",
      role: "admin",
      adminTitle: "Property Moderator",
      adminPassword: password,
      adminPin: pin,
    }),
  });
  assert.equal(created.status, 200);

  const stored = await signIn(email, password, pin);
  assert.equal(stored.res.status, 200, `a stored admin could not sign in: ${stored.text}`);
  assert.ok(stored.json.token);

  // Its own wrong password is still refused.
  const wrong = await signIn(email, "TESTONLY-wrong", pin);
  assert.equal(wrong.res.status, 401);
  assert.equal(wrong.json.error, BAD_PASSWORD);
});
