/**
 * Seeds one SYNTHETIC pre-verification listing into a disposable local database.
 *
 * Records filed before the verification flow existed have no `verification`
 * key at all, and that shape can no longer be produced through the API:
 * creation now requires a usable block. A reasons-only record is not a
 * substitute — it already has the field, so editing it proves nothing about a
 * record that never had one.
 *
 * This script WRITES A REAL FILE, so it is deliberately hard to point at
 * anything but a throwaway test database:
 *
 *   - the target must resolve, after symlink resolution, to
 *     `<this script's worktree>/.vassgo-data/db.json` and nothing else;
 *   - the caller must state, in a flag, that the database is disposable and
 *     the server is stopped;
 *   - a `next` process running out of this worktree is detected and refused,
 *     because the server caches the database in memory and would overwrite
 *     the seed on its next save;
 *   - an existing record under the fixed id is replaced only if it is already
 *     the synthetic fixture, judged by its owner;
 *   - every other record is carried through untouched, and the file is
 *     replaced atomically via a temp file in the same directory.
 *
 * It is NOT byte-identically idempotent: the whole JSON file is re-serialised
 * and the fixture's own `createdAt`/`updatedAt` are regenerated on each run.
 * What is stable is the RESULT — one fixture, same id, same owner, same
 * shape, and no other record altered.
 *
 *   node scripts/seed-legacy-record.mjs --i-know-this-is-a-disposable-test-db
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CONFIRM_FLAG = "--i-know-this-is-a-disposable-test-db";
const LISTING_ID = "prop-synthetic-legacy-no-verification";
const OWNER_ID = "usr-synthetic-legacy-owner";

/** The worktree this script belongs to — the only tree it may write into. */
const WORKTREE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_DB = path.join(WORKTREE, ".vassgo-data", "db.json");

function fail(message) {
  console.error(`seed-legacy-record: ${message}`);
  process.exit(1);
}

/**
 * Resolves the requested target and refuses anything that is not this
 * worktree's own database.
 *
 * Both sides are compared AFTER `realpath`, so a symlink at any level — the
 * file, `.vassgo-data`, or the worktree root — cannot redirect the write
 * somewhere else while still looking like the expected path.
 */
function resolveDatabaseTarget(requested) {
  const candidate = path.resolve(requested ?? EXPECTED_DB);

  if (!fs.existsSync(candidate)) {
    fail(`no database at ${candidate}. Start the dev server once to create it.`);
  }
  if (!fs.existsSync(EXPECTED_DB)) {
    fail(`this worktree has no database at ${EXPECTED_DB}.`);
  }

  let realCandidate;
  let realExpected;
  try {
    realCandidate = fs.realpathSync(candidate);
    realExpected = fs.realpathSync(EXPECTED_DB);
  } catch (err) {
    fail(`could not resolve the database path: ${err.code || "unknown error"}`);
  }

  if (realCandidate !== realExpected) {
    fail(
      `refusing to write outside this worktree.\n` +
        `  requested (resolved): ${realCandidate}\n` +
        `  permitted           : ${realExpected}`
    );
  }

  // The containing directory must also be inside the worktree once resolved,
  // so a symlinked `.vassgo-data` cannot host the file elsewhere.
  const realDir = fs.realpathSync(path.dirname(realCandidate));
  const realWorktree = fs.realpathSync(WORKTREE);
  if (realDir !== path.join(realWorktree, ".vassgo-data")) {
    fail(`refusing: the database directory resolves outside this worktree (${realDir}).`);
  }

  return realCandidate;
}

/**
 * Best-effort check for a dev server running out of this worktree.
 *
 * The server holds the database in memory and rewrites it on its next save,
 * which would silently discard the seed. Reading `/proc` is Linux-only; where
 * it is unavailable this cannot be checked and the confirmation flag is the
 * only guard, which the message below says plainly.
 */
function refuseIfServerRunning(worktree) {
  let entries;
  try {
    entries = fs.readdirSync("/proc").filter((name) => /^\d+$/.test(name));
  } catch {
    console.warn(
      "seed-legacy-record: cannot check for a running server on this platform; " +
        "relying on your confirmation that it is stopped."
    );
    return;
  }

  for (const pid of entries) {
    let cwd;
    let cmdline;
    try {
      cwd = fs.realpathSync(`/proc/${pid}/cwd`);
      cmdline = fs.readFileSync(`/proc/${pid}/cmdline`, "utf-8");
    } catch {
      continue; // The process ended, or is not ours to inspect.
    }
    if (cwd === worktree && /next/.test(cmdline)) {
      fail(
        `a Next.js process (pid ${pid}) is running in this worktree.\n` +
          `  Stop it first: the server caches the database in memory and would ` +
          `overwrite the seeded record on its next save.`
      );
    }
  }
}

if (!process.argv.includes(CONFIRM_FLAG)) {
  fail(
    `refusing to write without explicit confirmation.\n` +
      `  Re-run with ${CONFIRM_FLAG} to confirm that:\n` +
      `    * ${EXPECTED_DB}\n` +
      `      is a DISPOSABLE test database, not one you care about; and\n` +
      `    * the dev server for this worktree is STOPPED.`
  );
}

const requested = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
const DB = resolveDatabaseTarget(requested);
refuseIfServerRunning(fs.realpathSync(WORKTREE));

let data;
try {
  data = JSON.parse(fs.readFileSync(DB, "utf-8"));
} catch (err) {
  fail(`could not read the database as JSON: ${err.message}`);
}
if (!Array.isArray(data.properties)) {
  fail("unexpected database shape: `properties` is not an array.");
}

const now = new Date().toISOString();

/**
 * Deliberately NO `verification` key — that absence is the whole point of the
 * fixture. Everything else mirrors what the pre-verification creation route
 * wrote, including the server-controlled fields at their safe defaults.
 */
const legacy = {
  id: LISTING_ID,
  title: "Synthetic Legacy Listing (pre-verification)",
  description: "Seeded fixture. Filed before verification documents existed.",
  propertyType: "Apartment",
  bhk: 2,
  bhkLabel: "2 BHK",
  bathrooms: 2,
  balconies: 0,
  carpetArea: 1050,
  floor: 2,
  totalFloors: 4,
  facing: "",
  address: "Plot 1, Synthetic Legacy Street",
  locality: "Mansarovar",
  city: "Jaipur",
  pincode: "302020",
  state: "Rajasthan",
  landmark: "",
  lat: 26.9124,
  lng: 75.7873,
  rent: 18000,
  deposit: 36000,
  maintenanceCharges: 0,
  waterCharges: "Included in Rent (Free)",
  electricityCharges: "As per Sub-Meter (e.g. ₹8 - ₹10/unit)",
  negotiable: false,
  furnishing: "Unfurnished",
  amenities: [],
  parking: "None",
  preferredTenants: "Any",
  availableFrom: now.split("T")[0],
  ageOfPropertyYears: 0,
  images: ["https://cdn.example.invalid/synthetic/legacy-room.jpg"],
  landlordId: OWNER_ID,
  landlordName: "Synthetic Legacy Owner",
  landlordPhone: "9000000100",
  landlordEmail: "",
  landlordVerified: false,
  isOwner: true,
  status: "pending",
  phoneVerified: true,
  identityVerified: false,
  propertyVerified: false,
  vassgoVerified: false,
  verifiedProperty: false,
  featured: false,
  views: 0,
  enquiriesCount: 0,
  rating: 0,
  reviewsCount: 0,
  createdAt: now,
  updatedAt: now,
};

const before = data.properties.length;
const index = data.properties.findIndex((p) => p && p.id === LISTING_ID);

if (index !== -1) {
  // Something already holds this id. Replace it ONLY if it is the fixture
  // this script owns — judged by its recorded owner, not by its id alone.
  const existing = data.properties[index];
  if (existing.landlordId !== OWNER_ID) {
    fail(
      `a record already exists under ${LISTING_ID}, but it is not the synthetic ` +
        `fixture (its owner is not ${OWNER_ID}).\n` +
        `  Refusing to replace a record this script did not create.`
    );
  }
  data.properties[index] = legacy;
} else {
  data.properties.push(legacy);
}

/*
 * Atomic replacement: write a sibling temp file, flush it to disk, then
 * rename over the target. A rename within a directory is atomic, so a reader
 * sees either the old file or the new one — never a half-written database.
 */
const tempPath = path.join(path.dirname(DB), `.db.json.seed-${process.pid}.tmp`);
try {
  const handle = fs.openSync(tempPath, "wx", 0o600);
  try {
    fs.writeFileSync(handle, JSON.stringify(data, null, 2), "utf-8");
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  fs.renameSync(tempPath, DB);
} catch (err) {
  try {
    fs.unlinkSync(tempPath);
  } catch {
    // The temp file was never created, or is already gone.
  }
  fail(`could not write the database atomically: ${err.message}`);
}

console.log(
  JSON.stringify(
    {
      database: DB,
      seeded: LISTING_ID,
      owner: OWNER_ID,
      hasVerificationKey: "verification" in legacy,
      action: index === -1 ? "appended" : "replaced-own-fixture",
      recordsBefore: before,
      recordsAfter: data.properties.length,
    },
    null,
    2
  )
);
