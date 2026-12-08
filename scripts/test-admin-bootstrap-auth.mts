/**
 * Tests for the environment-defined bootstrap admin identity (Phase 2).
 *
 * The question these answer: when no stored admin record matches, WHICH email
 * may authenticate? Before Phase 2 the answer was a literal compiled into the
 * repository. It is now `ADMIN_EMAIL`, read fresh on every request, and in
 * Vercel Preview and Production it is the only answer.
 *
 * Every credential in this file is a synthetic TESTONLY value invented here.
 * No real email, password, PIN or secret is used, read or printed, and the
 * suite makes no network request.
 *
 * Run with:
 *   rm -rf .vassgo-data
 *   node --import ./scripts/register-alias.mjs --test scripts/test-admin-bootstrap-auth.mts
 */
import assert from "node:assert/strict";
import test from "node:test";

// ── Synthetic configuration, set BEFORE the module is imported ────────────
// `INITIAL_USERS` captures ADMIN_PASSWORD / ADMIN_PIN at module load, so the
// seeded record must be built from known synthetic values for the stored-admin
// test below to be meaningful.
const SYNTHETIC_EMAIL = "testonly.owner@vassgo-test.invalid";
const OTHER_EMAIL = "testonly.someone-else@vassgo-test.invalid";
const LEGACY_EMAIL = "admin@vassgo.com";
const SYNTHETIC_PASSWORD = "TESTONLY-not-a-real-password-0001";
const SYNTHETIC_PIN = "TESTONLY000001";

process.env.ADMIN_PASSWORD = SYNTHETIC_PASSWORD;
process.env.ADMIN_PIN = SYNTHETIC_PIN;
process.env.ADMIN_SECRET = "TESTONLY-not-a-real-signing-secret-0001";
process.env.ADMIN_EMAIL = SYNTHETIC_EMAIL;

import {
  REQUIRED_ADMIN_VARIABLES,
  SessionSigningUnavailableError,
  adminAuthAvailable,
  adminConfigurationComplete,
  bootstrapEmailsAllowed,
  configuredAdminEmail,
  configuredAdminPassword,
  configuredAdminPin,
  configuredAdminSigningSecret,
  isManagedEnvironment,
  isPlausibleEmail,
  normaliseAdminEmail,
  sessionSigningAvailable,
} from "../src/lib/admin-identity.ts";

/** The synthetic signing key this suite configures above. */
const SYNTHETIC_SIGNING_SECRET = "TESTONLY-not-a-real-signing-secret-0001";

/**
 * The guard in `authenticateAdmin`, reproduced exactly:
 *
 *   if (!admin && !bootstrapEmailsAllowed().includes(cleanEmail)) → not found
 *
 * `storedAdminExists` models the stored-record lookup that runs first and is
 * unchanged. Asserting the rule here keeps these tests free of a database and
 * a server; the integrated path is covered over HTTP in the security suite.
 */
function bootstrapAccepts(email: string, storedAdminExists = false): boolean {
  if (storedAdminExists) return true;
  return bootstrapEmailsAllowed().includes(normaliseAdminEmail(email));
}

// ── Environment helpers ───────────────────────────────────────────────────
async function withEnv(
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

/** Vercel Preview and Vercel Production, the two managed environments. */
const MANAGED = [
  { label: "Vercel Preview", VERCEL_ENV: "preview", NODE_ENV: "production" },
  { label: "Vercel Production", VERCEL_ENV: "production", NODE_ENV: "production" },
];

const LOCAL_DEV = { VERCEL_ENV: undefined, NODE_ENV: "development" };

// ═════════════════════════════════════════════════════════════════════════
// A. The configured ADMIN_EMAIL is the bootstrap identity
// ═════════════════════════════════════════════════════════════════════════

test("the configured ADMIN_EMAIL is accepted with no persistent database", async () => {
  // Precisely the Preview situation: no Supabase variables and no db.json, so
  // no stored record matches. The environment-defined identity is the only
  // way in, and it must work.
  for (const env of MANAGED) {
    await withEnv({ ...env, ADMIN_EMAIL: SYNTHETIC_EMAIL }, async () => {
      assert.equal(isManagedEnvironment(), true, `${env.label} was not treated as managed`);
      assert.equal(configuredAdminEmail(), SYNTHETIC_EMAIL);
      assert.deepEqual(bootstrapEmailsAllowed(), [SYNTHETIC_EMAIL]);
      assert.equal(bootstrapAccepts(SYNTHETIC_EMAIL), true, `${env.label}: configured email refused`);
    });
  }
});

test("ADMIN_EMAIL is read at request time, not frozen at module load", async () => {
  // The module was imported with one address; changing the variable must take
  // effect on the very next call, with no restart.
  await withEnv({ ...MANAGED[0], ADMIN_EMAIL: OTHER_EMAIL }, async () => {
    assert.equal(bootstrapAccepts(SYNTHETIC_EMAIL), false, "the old address still resolved");
    assert.equal(bootstrapAccepts(OTHER_EMAIL), true, "the new address was not honoured");
  });
});

test("email matching stays case-insensitive and trimmed on both sides", async () => {
  await withEnv({ ...MANAGED[0], ADMIN_EMAIL: SYNTHETIC_EMAIL }, async () => {
    for (const variant of [
      SYNTHETIC_EMAIL.toUpperCase(),
      `  ${SYNTHETIC_EMAIL}  `,
      `\t${SYNTHETIC_EMAIL.toUpperCase()}\n`,
    ]) {
      assert.equal(bootstrapAccepts(variant), true, `variant rejected: ${JSON.stringify(variant)}`);
    }
  });
  // A configured value carrying stray whitespace or capitals is normalised.
  await withEnv({ ...MANAGED[0], ADMIN_EMAIL: `  ${SYNTHETIC_EMAIL.toUpperCase()} ` }, async () => {
    assert.equal(configuredAdminEmail(), SYNTHETIC_EMAIL);
    assert.equal(bootstrapAccepts(SYNTHETIC_EMAIL), true);
  });
});

// ═════════════════════════════════════════════════════════════════════════
// B. Everything else is refused
// ═════════════════════════════════════════════════════════════════════════

test("an unrelated email is rejected in Preview and Production", async () => {
  for (const env of MANAGED) {
    await withEnv({ ...env, ADMIN_EMAIL: SYNTHETIC_EMAIL }, async () => {
      assert.equal(bootstrapAccepts(OTHER_EMAIL), false, `${env.label}`);
      assert.equal(bootstrapAccepts("someone@elsewhere.invalid"), false);
    });
  }
});

test("the legacy repository email is rejected in Preview and Production", async () => {
  for (const env of MANAGED) {
    await withEnv({ ...env, ADMIN_EMAIL: SYNTHETIC_EMAIL }, async () => {
      assert.equal(
        bootstrapAccepts(LEGACY_EMAIL),
        false,
        `${env.label}: the legacy email still resolved`
      );
      assert.equal(bootstrapEmailsAllowed().includes(LEGACY_EMAIL), false);
    });
  }
});

test("the legacy email IS accepted when it is what ADMIN_EMAIL names", async () => {
  // Rejection is about the literal not being authoritative, not about the
  // address itself being banned.
  for (const env of MANAGED) {
    await withEnv({ ...env, ADMIN_EMAIL: LEGACY_EMAIL }, async () => {
      assert.deepEqual(bootstrapEmailsAllowed(), [LEGACY_EMAIL]);
      assert.equal(bootstrapAccepts(LEGACY_EMAIL), true, `${env.label}`);
    });
  }
});

test("missing or malformed ADMIN_EMAIL fails closed in Preview and Production", async () => {
  const bad = [undefined, "", "   ", "not-an-email", "@no-local-part", "no-domain@", "a@b", "x".repeat(300)];
  for (const env of MANAGED) {
    for (const configured of bad) {
      await withEnv({ ...env, ADMIN_EMAIL: configured }, async () => {
        assert.equal(configuredAdminEmail(), "", `accepted ${JSON.stringify(configured)}`);
        // No bootstrap identity at all — not the intended address, not the
        // legacy literal, not anything.
        assert.deepEqual(bootstrapEmailsAllowed(), [], `${env.label}`);
        for (const attempt of [SYNTHETIC_EMAIL, LEGACY_EMAIL, OTHER_EMAIL]) {
          assert.equal(
            bootstrapAccepts(attempt),
            false,
            `${env.label}: ${attempt} resolved with ADMIN_EMAIL=${JSON.stringify(configured)}`
          );
        }
      });
    }
  }
});

test("a plausible-email check accepts ordinary addresses", async () => {
  for (const good of ["a@b.co", "owner.name+tag@example.co.in", "x@y.z"]) {
    assert.equal(isPlausibleEmail(good), true, `rejected ${good}`);
  }
  for (const bad of ["", "   ", "a@b", "@b.co", "a@", "a b@c.co", "a@b .co"]) {
    assert.equal(isPlausibleEmail(normaliseAdminEmail(bad)), false, `accepted ${JSON.stringify(bad)}`);
  }
});

// ═════════════════════════════════════════════════════════════════════════
// C. Local development keeps the legacy path, so local suites still run
// ═════════════════════════════════════════════════════════════════════════

test("the legacy repository email is refused in local development too", async () => {
  // The legacy allowance is gone from every environment. An address compiled
  // into this repository is no longer an identity anywhere.
  await withEnv({ ...LOCAL_DEV, ADMIN_EMAIL: SYNTHETIC_EMAIL }, async () => {
    assert.equal(isManagedEnvironment(), false);
    assert.deepEqual(bootstrapEmailsAllowed(), [SYNTHETIC_EMAIL]);
    assert.equal(bootstrapAccepts(LEGACY_EMAIL), false, "the legacy email still resolved locally");
    assert.equal(bootstrapAccepts(SYNTHETIC_EMAIL), true);
  });
});

test("local development with no ADMIN_EMAIL has no bootstrap identity at all", async () => {
  await withEnv({ ...LOCAL_DEV, ADMIN_EMAIL: undefined }, async () => {
    assert.deepEqual(bootstrapEmailsAllowed(), []);
    for (const attempt of [LEGACY_EMAIL, SYNTHETIC_EMAIL, OTHER_EMAIL]) {
      assert.equal(bootstrapAccepts(attempt), false, `${attempt} resolved with no ADMIN_EMAIL`);
    }
  });
});

test("only NODE_ENV=production or a Vercel environment counts as managed", async () => {
  for (const env of [
    { VERCEL_ENV: "preview", NODE_ENV: "development" },
    { VERCEL_ENV: "production", NODE_ENV: "development" },
    { VERCEL_ENV: undefined, NODE_ENV: "production" },
  ]) {
    await withEnv(env, async () => assert.equal(isManagedEnvironment(), true, JSON.stringify(env)));
  }
  for (const env of [
    { VERCEL_ENV: undefined, NODE_ENV: "development" },
    { VERCEL_ENV: "development", NODE_ENV: "development" },
    { VERCEL_ENV: undefined, NODE_ENV: "test" },
  ]) {
    await withEnv(env, async () => assert.equal(isManagedEnvironment(), false, JSON.stringify(env)));
  }
});

// ═════════════════════════════════════════════════════════════════════════
// D. Stored admin records are unaffected
// ═════════════════════════════════════════════════════════════════════════

test("a stored admin record bypasses the bootstrap rule entirely", async () => {
  // The stored lookup runs first and is unchanged. Even with ADMIN_EMAIL
  // pointed elsewhere, an existing record still authenticates — this is the
  // compatibility guarantee that keeps Production from locking out.
  for (const env of MANAGED) {
    await withEnv({ ...env, ADMIN_EMAIL: OTHER_EMAIL }, async () => {
      assert.equal(
        bootstrapAccepts(LEGACY_EMAIL, true),
        true,
        `${env.label}: an existing stored admin would have been locked out`
      );
      assert.equal(bootstrapAccepts("anything@stored.invalid", true), true);
    });
  }
  // And with no ADMIN_EMAIL configured at all.
  await withEnv({ ...MANAGED[0], ADMIN_EMAIL: undefined }, async () => {
    assert.equal(bootstrapAccepts(LEGACY_EMAIL, true), true);
  });
});

// ═════════════════════════════════════════════════════════════════════════
// E. Nothing leaks
// ═════════════════════════════════════════════════════════════════════════

test("the rule reads only ADMIN_EMAIL and never touches a credential", async () => {
  const captured: string[] = [];
  const originals = { log: console.log, warn: console.warn, error: console.error };
  console.log = (...a: unknown[]) => captured.push(a.join(" "));
  console.warn = (...a: unknown[]) => captured.push(a.join(" "));
  console.error = (...a: unknown[]) => captured.push(a.join(" "));

  try {
    for (const env of [...MANAGED, LOCAL_DEV]) {
      await withEnv({ ...env, ADMIN_EMAIL: SYNTHETIC_EMAIL }, async () => {
        bootstrapEmailsAllowed();
        configuredAdminEmail();
        bootstrapAccepts(OTHER_EMAIL);
      });
      await withEnv({ ...env, ADMIN_EMAIL: undefined }, async () => {
        bootstrapEmailsAllowed();
      });
    }
  } finally {
    console.log = originals.log;
    console.warn = originals.warn;
    console.error = originals.error;
  }

  // The rule is silent, and no credential can appear because it never reads one.
  assert.deepEqual(captured, [], "the identity rule wrote to the console");
  for (const secret of [SYNTHETIC_PASSWORD, SYNTHETIC_PIN, process.env.ADMIN_SECRET as string]) {
    assert.equal(captured.join("\n").includes(secret), false);
  }
  // The returned list carries email addresses only.
  await withEnv({ ...MANAGED[0], ADMIN_EMAIL: SYNTHETIC_EMAIL }, async () => {
    const serialised = JSON.stringify(bootstrapEmailsAllowed());
    for (const secret of [SYNTHETIC_PASSWORD, SYNTHETIC_PIN, process.env.ADMIN_SECRET as string]) {
      assert.equal(serialised.includes(secret), false);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════
// G. The four-variable configuration gate
// ═════════════════════════════════════════════════════════════════════════

const ALL_FOUR = {
  ADMIN_EMAIL: SYNTHETIC_EMAIL,
  ADMIN_PASSWORD: SYNTHETIC_PASSWORD,
  ADMIN_PIN: SYNTHETIC_PIN,
  ADMIN_SECRET: "TESTONLY-not-a-real-signing-secret-0001",
};

test("all four configured variables make admin authentication available", async () => {
  for (const env of [...MANAGED, LOCAL_DEV]) {
    await withEnv({ ...env, ...ALL_FOUR }, async () => {
      assert.equal(adminConfigurationComplete(), true);
      assert.equal(adminAuthAvailable(), true);
      assert.equal(configuredAdminEmail(), SYNTHETIC_EMAIL);
      assert.equal(configuredAdminPassword(), SYNTHETIC_PASSWORD);
      assert.equal(configuredAdminPin(), SYNTHETIC_PIN);
      assert.equal(configuredAdminSigningSecret(), ALL_FOUR.ADMIN_SECRET);
    });
  }
});

test("each missing variable fails closed in Preview and Production", async () => {
  for (const env of MANAGED) {
    for (const missing of REQUIRED_ADMIN_VARIABLES) {
      await withEnv({ ...env, ...ALL_FOUR, [missing]: undefined }, async () => {
        assert.equal(
          adminAuthAvailable(),
          false,
          `${env.label}: authentication stayed available without ${missing}`
        );
      });
      // Present but blank is the same as absent.
      await withEnv({ ...env, ...ALL_FOUR, [missing]: "   " }, async () => {
        assert.equal(adminAuthAvailable(), false, `${env.label}: blank ${missing} was accepted`);
      });
    }
  }
});

test("each missing variable fails closed in local development as well", async () => {
  for (const missing of REQUIRED_ADMIN_VARIABLES) {
    await withEnv({ ...LOCAL_DEV, ...ALL_FOUR, [missing]: undefined }, async () => {
      assert.equal(adminAuthAvailable(), false, `local: missing ${missing} was tolerated`);
    });
  }
});

test("the signing secret comes only from ADMIN_SECRET — never the password", async () => {
  // The old chain was ADMIN_SECRET || ADMIN_PASSWORD || <repository literal>.
  // Both fallbacks are gone: with no ADMIN_SECRET there is no key at all.
  for (const env of [...MANAGED, LOCAL_DEV]) {
    await withEnv({ ...env, ...ALL_FOUR, ADMIN_SECRET: undefined }, async () => {
      assert.equal(configuredAdminSigningSecret(), "", "a signing key appeared from somewhere");
      assert.notEqual(configuredAdminSigningSecret(), SYNTHETIC_PASSWORD);
      assert.equal(adminAuthAvailable(), false);
    });
    // And a set ADMIN_SECRET is never silently replaced by the password.
    await withEnv({ ...env, ...ALL_FOUR }, async () => {
      assert.notEqual(configuredAdminSigningSecret(), configuredAdminPassword());
    });
  }
});

test("credential accessors trim and never invent a value", async () => {
  await withEnv({ ...MANAGED[0], ...ALL_FOUR, ADMIN_PASSWORD: `  ${SYNTHETIC_PASSWORD}  ` }, async () => {
    assert.equal(configuredAdminPassword(), SYNTHETIC_PASSWORD);
  });
  for (const blank of [undefined, "", "   ", "\t\n"]) {
    await withEnv({ ...MANAGED[0], ...ALL_FOUR, ADMIN_PASSWORD: blank }, async () => {
      assert.equal(configuredAdminPassword(), "");
    });
    await withEnv({ ...MANAGED[0], ...ALL_FOUR, ADMIN_PIN: blank }, async () => {
      assert.equal(configuredAdminPin(), "");
    });
    await withEnv({ ...MANAGED[0], ...ALL_FOUR, ADMIN_SECRET: blank }, async () => {
      assert.equal(configuredAdminSigningSecret(), "");
    });
  }
});

test("the required-variable list is exactly the four, by name only", () => {
  assert.deepEqual(
    [...REQUIRED_ADMIN_VARIABLES].sort(),
    ["ADMIN_EMAIL", "ADMIN_PASSWORD", "ADMIN_PIN", "ADMIN_SECRET"]
  );
});

test("no repository credential literal survives in application source", async () => {
  const { readFileSync, readdirSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");

  // The exact literals this codebase used to fall back to.
  const FORBIDDEN = ["VassgoAdmin@2026", "789012", "vassgo-pinkcity-master-secret"];

  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(entry)) continue;
      const text = readFileSync(full, "utf-8");
      for (const literal of FORBIDDEN) {
        if (text.includes(literal)) offenders.push(`${full} → ${literal}`);
      }
    }
  };
  walk("src");

  assert.deepEqual(offenders, [], `credential literals remain:\n${offenders.join("\n")}`);
});

/* ── Session signing key ──────────────────────────────────────────────────── */

test("an empty signing key still produces a valid-looking signature", async () => {
  /*
   * The premise behind the whole guard. `crypto.createHmac("sha256", "")` does
   * NOT throw — it signs happily with an empty key. So without a guard, a
   * deployment missing `ADMIN_SECRET` would issue and accept tokens that
   * anyone who can read this repository could forge for any user id.
   */
  const crypto = await import("node:crypto");
  const sig = crypto.createHmac("sha256", "").update("payload").digest("base64url");
  assert.equal(typeof sig, "string");
  assert.ok(sig.length > 0, "an empty key produced no signature — re-read the guard's premise");
});

test("a missing, empty or whitespace-only signing key is not usable", async () => {
  for (const [label, value] of [
    ["absent", undefined],
    ["empty string", ""],
    ["a single space", " "],
    ["tabs and spaces", "  \t  "],
    ["a newline", "\n"],
    // No "non-string" case: Node coerces every environment value to a string,
    // so `ADMIN_SECRET=42` really is the key "42". The `typeof` check in
    // `requiredValue` guards non-environment callers and cannot be reached
    // from here.
  ] as [string, string | undefined][]) {
    await withEnv({ ADMIN_SECRET: value }, async () => {
      assert.equal(configuredAdminSigningSecret(), "", `${label} yielded a key`);
      assert.equal(sessionSigningAvailable(), false, `${label} was treated as usable`);
      // And it takes the whole admin login down with it, as it must.
      assert.equal(adminConfigurationComplete(), false, `${label} left admin auth available`);
    });
  }
});

test("a configured signing key is usable, and is trimmed", async () => {
  await withEnv({ ADMIN_SECRET: SYNTHETIC_SIGNING_SECRET }, async () => {
    assert.equal(sessionSigningAvailable(), true);
    assert.equal(configuredAdminSigningSecret(), SYNTHETIC_SIGNING_SECRET);
  });

  // Surrounding whitespace is trimmed rather than making the key different
  // from the one an operator thinks they set.
  await withEnv({ ADMIN_SECRET: `  ${SYNTHETIC_SIGNING_SECRET}  ` }, async () => {
    assert.equal(sessionSigningAvailable(), true);
    assert.equal(configuredAdminSigningSecret(), SYNTHETIC_SIGNING_SECRET);
  });
});

test("the signing key is read fresh, so a correction takes effect at once", async () => {
  // Not captured at module load: a value fixed at startup would survive a
  // platform change until the next cold start.
  await withEnv({ ADMIN_SECRET: "" }, async () => {
    assert.equal(sessionSigningAvailable(), false);
  });
  await withEnv({ ADMIN_SECRET: SYNTHETIC_SIGNING_SECRET }, async () => {
    assert.equal(sessionSigningAvailable(), true);
  });
  await withEnv({ ADMIN_SECRET: undefined }, async () => {
    assert.equal(sessionSigningAvailable(), false);
  });
});

test("the signing refusal names no variable and carries no detail", () => {
  const err = new SessionSigningUnavailableError();
  const text = `${err.name} ${err.message} ${err.code}`;
  for (const forbidden of ["ADMIN_SECRET", "ADMIN_PASSWORD", "ADMIN_PIN", "process", "env"]) {
    assert.equal(
      text.toLowerCase().includes(forbidden.toLowerCase()),
      false,
      `the refusal mentions "${forbidden}"`
    );
  }
  assert.equal(err.code, "SESSION_SIGNING_UNAVAILABLE");
  assert.ok(err instanceof Error);
});

test("the signing key is separate from the admin password", async () => {
  // Chaining them made the password double as the signing key, so rotating one
  // silently invalidated every session. Setting only a password must NOT make
  // signing available.
  await withEnv({ ADMIN_SECRET: undefined, ADMIN_PASSWORD: "TESTONLY-not-a-real-password-0001" }, async () => {
    assert.equal(sessionSigningAvailable(), false);
    assert.equal(configuredAdminSigningSecret(), "");
  });
});
