/**
 * Dataset + behaviour tests for the Jaipur locality → PIN mapping used by the
 * property-posting location step.
 *
 * Run with:  node --test scripts/test-jaipur-localities.mts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  AMBIGUOUS_JAIPUR_LOCALITIES,
  ENTER_EXACT_PIN_MESSAGE,
  JAIPUR_DATASET_STATS,
  JAIPUR_LOCALITY_CONFLICTS,
  JAIPUR_LOCALITY_RECORDS,
  JAIPUR_LOCALITY_SUGGESTIONS,
  JAIPUR_SERVICE_PINCODES,
  POPULAR_JAIPUR_LOCALITIES,
  isApprovedJaipurPincode,
  matchJaipurLocality,
  normalizeLocalityName,
  syncPincodeWithLocality,
  validateJaipurPincode,
} from "../src/lib/jaipur-localities.ts";

/** Convenience: the PIN a locality auto-fills, or null. */
const pinFor = (name: string) => matchJaipurLocality(name).pincode;

test("popular locality chips fill their verified PIN", () => {
  const expected: Record<string, string | null> = {
    Mansarovar: "302020",
    "Vaishali Nagar": "302021",
    "Malviya Nagar": "302017",
    "Civil Lines": "302006",
    "Raja Park": "302004",
    Jhotwara: "302012",
    "Bani Park": "302016",
    Jagatpura: "302017",
    "C-Scheme": "302001",
    // The five newly added chips
    "Vidhyadhar Nagar": "302039",
    "Pratap Nagar": "302033",
    Durgapura: "302018",
    "Shyam Nagar": "302019",
    Sodala: "302006",
    // Broad corridors: selectable, but never auto-filled
    "Tonk Road": null,
    "Ajmer Road": null,
  };

  for (const [locality, pin] of Object.entries(expected)) {
    assert.equal(pinFor(locality), pin, `${locality} should map to ${pin}`);
  }
});

test("every popular chip is a known dataset name", () => {
  for (const chip of POPULAR_JAIPUR_LOCALITIES) {
    assert.notEqual(
      matchJaipurLocality(chip).status,
      "unknown",
      `${chip} must be a verified or explicitly ambiguous name`
    );
  }
  assert.equal(POPULAR_JAIPUR_LOCALITIES.length, 16);
});

test("the five new chips are present exactly once", () => {
  for (const chip of ["Vidhyadhar Nagar", "Pratap Nagar", "Durgapura", "Shyam Nagar", "Sodala"]) {
    assert.equal(
      POPULAR_JAIPUR_LOCALITIES.filter((c) => c === chip).length,
      1,
      `${chip} should appear once in the popular chips`
    );
  }
});

test("typed exact localities auto-fill", () => {
  assert.equal(pinFor("Harmada"), "302013");
  assert.equal(pinFor("Niwaru"), "302012");
  assert.equal(pinFor("Niwaroo"), "302012");
  assert.equal(pinFor("Niwaro"), "302012");
  assert.equal(pinFor("Niwaru Road"), "302012");
  assert.equal(pinFor("Rajawas"), "302013");
  assert.equal(pinFor("Rajawas, Sikar Road"), "302013");
  assert.equal(pinFor("Mansarovar Extension"), "302020");
  assert.equal(pinFor("Kalwad town"), "303706");
  assert.equal(pinFor("Kalwar town"), "303706");
  assert.equal(pinFor("Kalwad"), "303706");
});

test("matching tolerates case, spacing, punctuation and aliases", () => {
  assert.equal(pinFor("  mansarovar  "), "302020");
  assert.equal(pinFor("MANSAROVAR"), "302020");
  assert.equal(pinFor("Mansarovar, Jaipur"), "302020");
  assert.equal(pinFor("c scheme"), "302001");
  assert.equal(pinFor("C  Scheme"), "302001");
  assert.equal(pinFor("CScheme"), "302001");
  assert.equal(pinFor("M.I. Road"), "302001");
  assert.equal(pinFor("vidyadhar nagar"), "302039");
  assert.equal(pinFor("Jhotwada"), "302012");
  assert.equal(pinFor("Amber"), "302028");
  assert.equal(normalizeLocalityName(" Vaishali   Nagar, Jaipur "), "vaishali nagar");
});

test("ambiguous names never auto-fill and explain why", () => {
  for (const name of [
    "Kalwar Road",
    "Ajmer Road",
    "Tonk Road",
    "Sikar Road",
    "Amer Road",
    "Mahapura",
    "Muhana",
    "Mohanpura",
    "Sirsi Road",
    "Sanganer",
  ]) {
    const match = matchJaipurLocality(name);
    assert.equal(match.status, "ambiguous", `${name} must be ambiguous`);
    assert.equal(match.pincode, null, `${name} must not auto-fill a PIN`);
    assert.equal(match.message, ENTER_EXACT_PIN_MESSAGE);
  }
});

test("Kalwar Road and Kalwad town stay distinct", () => {
  assert.equal(matchJaipurLocality("Kalwar Road").pincode, null);
  assert.equal(matchJaipurLocality("Kalwad / Kalwar town").pincode, null); // combined label is not an approved name
  assert.equal(matchJaipurLocality("Kalwar town").pincode, "303706");
});

test("partial and unknown names never guess a PIN", () => {
  for (const name of ["Mans", "Vaishali Nag", "Some Random Colony", "Nirman Nagar", "Gopalpura", "Jaipur"]) {
    const match = matchJaipurLocality(name);
    assert.equal(match.pincode, null, `${name} must not auto-fill`);
    assert.notEqual(match.pincode, "302001");
  }
});

test("no locality falls back to 302001", () => {
  assert.equal(matchJaipurLocality("").pincode, null);
  assert.equal(matchJaipurLocality("   ").pincode, null);
  assert.equal(matchJaipurLocality("Unknown Area 42").pincode, null);
});

test("PIN allowlist rejects random and non-Jaipur PIN codes", () => {
  assert.equal(isApprovedJaipurPincode("126578"), false);
  assert.equal(isApprovedJaipurPincode("110001"), false); // Delhi
  assert.equal(isApprovedJaipurPincode("400001"), false); // Mumbai
  assert.equal(isApprovedJaipurPincode("302099"), false); // 302xxx is not automatically valid
  assert.equal(isApprovedJaipurPincode("30202"), false);
  assert.equal(isApprovedJaipurPincode("3020200"), false);
  assert.equal(isApprovedJaipurPincode("30202a"), false);
  assert.equal(isApprovedJaipurPincode("302020"), true);
  assert.equal(isApprovedJaipurPincode("303706"), true);
});

test("validation rejects a mismatched PIN for a uniquely mapped locality", () => {
  const ok = validateJaipurPincode("Mansarovar", "302020");
  assert.equal(ok.valid, true);
  assert.equal(ok.error, null);

  const mismatch = validateJaipurPincode("Mansarovar", "302021");
  assert.equal(mismatch.valid, false);
  assert.match(String(mismatch.error), /302020/);

  const random = validateJaipurPincode("Mansarovar", "126578");
  assert.equal(random.valid, false);

  const shortPin = validateJaipurPincode("Mansarovar", "3020");
  assert.equal(shortPin.valid, false);
  assert.match(String(shortPin.error), /exactly 6 digits/);

  const blank = validateJaipurPincode("Mansarovar", "");
  assert.equal(blank.valid, false);
});

test("an ambiguous locality accepts a manual PIN only from the allowlist", () => {
  assert.equal(validateJaipurPincode("Tonk Road", "302015").valid, true);
  assert.equal(validateJaipurPincode("Ajmer Road", "302006").valid, true);
  assert.equal(validateJaipurPincode("Kalwar Road", "302012").valid, true);
  assert.equal(validateJaipurPincode("Tonk Road", "126578").valid, false);
  assert.equal(validateJaipurPincode("Tonk Road", "110001").valid, false);
});

test("dataset shape matches the verification document", () => {
  assert.equal(JAIPUR_DATASET_STATS.postalRecords, 107);
  assert.equal(JAIPUR_DATASET_STATS.cityPincodes, 34);
  assert.equal(JAIPUR_DATASET_STATS.fringePincodes, 3);
  assert.equal(JAIPUR_DATASET_STATS.servicePincodes, 37);
  assert.equal(JAIPUR_DATASET_STATS.localityRecords, 82);
  assert.ok(JAIPUR_DATASET_STATS.aliases > 0);
  assert.equal(AMBIGUOUS_JAIPUR_LOCALITIES.length > 0, true);
});

test("every mapped locality PIN is inside the service allowlist", () => {
  for (const record of JAIPUR_LOCALITY_RECORDS) {
    assert.ok(
      JAIPUR_SERVICE_PINCODES.includes(record.pincode),
      `${record.name} → ${record.pincode} is outside the allowlist`
    );
    assert.match(record.pincode, /^\d{6}$/);
    assert.ok(record.source, `${record.name} must carry a source`);
  }
});

test("conflicting postal names are auto-flagged, never guessed", () => {
  // Mahapura (302026/302029) and Bhanpur Kalan (302028/302046) collide by name.
  const flagged = JAIPUR_LOCALITY_CONFLICTS.map((c) => c.name);
  assert.ok(flagged.includes("mahapura"), "Mahapura should be flagged as conflicting");
  assert.ok(flagged.includes("bhanpurkalan"), "Bhanpur Kalan should be flagged as conflicting");
  assert.equal(matchJaipurLocality("Bhanpur Kalan").pincode, null);
});


// ── Location-step field behaviour (the exact helper the form calls) ──

/** Minimal stand-in for the form's locality + PIN state. */
function createLocationStep() {
  const state = { locality: "", pincode: "", autoFilled: false, notice: null as string | null };
  return {
    state,
    /** Clicking a popular chip or typing a locality. */
    setLocality(value: string) {
      const sync = syncPincodeWithLocality(value);
      state.locality = value;
      state.pincode = sync.pincode;
      state.autoFilled = sync.autoFilled;
      state.notice = sync.notice;
    },
    /** The owner editing the PIN by hand. */
    typePincode(value: string) {
      state.pincode = value.replace(/\D/g, "").slice(0, 6);
      state.autoFilled = false;
    },
    /** What "Continue" does at the end of step 1. */
    canContinue() {
      return validateJaipurPincode(state.locality, state.pincode).valid;
    },
  };
}

test("the form starts with a blank PIN, not 302001", () => {
  const step = createLocationStep();
  assert.equal(step.state.pincode, "");
  assert.equal(step.canContinue(), false);
});

test("clicking a popular chip selects it and fills the PIN in one step", () => {
  const step = createLocationStep();
  step.setLocality("Mansarovar");
  assert.equal(step.state.locality, "Mansarovar");
  assert.equal(step.state.pincode, "302020");
  assert.equal(step.state.notice, null);
  assert.equal(step.canContinue(), true);

  for (const [chip, pin] of [
    ["Vidhyadhar Nagar", "302039"],
    ["Pratap Nagar", "302033"],
    ["Durgapura", "302018"],
    ["Shyam Nagar", "302019"],
    ["Sodala", "302006"],
  ] as const) {
    step.setLocality(chip);
    assert.equal(step.state.pincode, pin, `${chip} chip should fill ${pin}`);
    assert.equal(step.canContinue(), true);
  }
});

test("typing an exact locality fills the PIN without picking a suggestion", () => {
  for (const [typed, pin] of [
    ["Harmada", "302013"],
    ["Niwaroo", "302012"],
    ["Mansarovar Extension", "302020"],
    ["Rajawas", "302013"],
    ["Kalwad town", "303706"],
    ["  vaishali nagar ", "302021"],
  ] as const) {
    const step = createLocationStep();
    step.setLocality(typed);
    assert.equal(step.state.pincode, pin, `typing "${typed}" should fill ${pin}`);
    assert.equal(step.canContinue(), true);
  }
});

test("a broad area keeps the PIN blank and asks for an exact one", () => {
  for (const broad of ["Kalwar Road", "Tonk Road", "Ajmer Road", "Sikar Road", "Amer Road", "Mahapura"]) {
    const step = createLocationStep();
    step.setLocality(broad);
    assert.equal(step.state.pincode, "", `${broad} must keep the PIN blank`);
    assert.equal(step.state.notice, ENTER_EXACT_PIN_MESSAGE);
    assert.equal(step.canContinue(), false, `${broad} must not proceed without a PIN`);
  }
});

test("switching from an exact locality to a broad one clears the auto-filled PIN", () => {
  const step = createLocationStep();
  step.setLocality("Mansarovar");
  assert.equal(step.state.pincode, "302020");
  step.setLocality("Tonk Road");
  assert.equal(step.state.pincode, "");
  assert.equal(step.canContinue(), false);
});

test("a locality change never keeps the previous PIN", () => {
  // Every case is "old PIN belongs to the old locality" — auto-filled or typed.
  const cases: { from: string; pin: string; to: string; expected: string }[] = [
    { from: "Ajmer Road", pin: "302006", to: "Mansarovar", expected: "302020" },
    { from: "Ajmer Road", pin: "302006", to: "Kalwar Road", expected: "" },
    { from: "Mansarovar", pin: "302020", to: "Harmada", expected: "302013" },
    { from: "Mansarovar", pin: "302020", to: "Some Unknown Colony", expected: "" },
    { from: "Harmada", pin: "302013", to: "Jagatpura", expected: "302017" },
  ];

  for (const { from, pin, to, expected } of cases) {
    const step = createLocationStep();
    step.setLocality(from);
    step.typePincode(pin); // covers both a manual entry and re-typing an auto-filled one
    assert.equal(step.state.pincode, pin);
    step.setLocality(to);
    assert.equal(
      step.state.pincode,
      expected,
      `${from} (${pin}) → ${to} should give ${expected === "" ? "a blank PIN" : expected}`
    );
  }
});

test("an auto-filled PIN is also dropped on a locality change", () => {
  const step = createLocationStep();
  step.setLocality("Mansarovar");
  assert.equal(step.state.pincode, "302020");
  step.setLocality("Mahapura"); // conflicting name
  assert.equal(step.state.pincode, "");
  step.setLocality("Durgapura");
  assert.equal(step.state.pincode, "302018");
});

test("a manual PIN for a broad area is accepted, then dropped when the locality moves", () => {
  const step = createLocationStep();
  step.setLocality("Tonk Road");
  assert.equal(step.state.pincode, "");
  step.typePincode("302015");
  assert.equal(step.canContinue(), true, "a broad area proceeds on a valid manual Jaipur PIN");
  step.setLocality("Sikar Road");
  assert.equal(step.state.pincode, "", "the old PIN must not follow the locality");
  assert.equal(step.canContinue(), false);
});

test("an ambiguous locality proceeds only with an allowlisted Jaipur PIN", () => {
  const step = createLocationStep();
  step.setLocality("Ajmer Road");
  step.typePincode("126578");
  assert.equal(step.canContinue(), false, "a random 6-digit number must be rejected");
  step.typePincode("110001");
  assert.equal(step.canContinue(), false, "a non-Jaipur PIN must be rejected");
  step.typePincode("302006");
  assert.equal(step.canContinue(), true);
});

test("a mismatched manual PIN on a mapped locality is refused", () => {
  const step = createLocationStep();
  step.setLocality("Mansarovar");
  step.typePincode("302021");
  assert.equal(step.canContinue(), false);
  assert.match(String(validateJaipurPincode("Mansarovar", "302021").error), /302020/);
});

test("an unknown locality never falls back to 302001", () => {
  const step = createLocationStep();
  step.setLocality("Some New Colony");
  assert.equal(step.state.pincode, "");
  assert.notEqual(step.state.pincode, "302001");
  assert.equal(step.state.notice, ENTER_EXACT_PIN_MESSAGE);
  assert.equal(step.canContinue(), false);
});

test("progressive typing never guesses mid-word", () => {
  const step = createLocationStep();
  for (const partial of ["M", "Ma", "Man", "Mansa", "Mansarov"]) {
    step.setLocality(partial);
    assert.equal(step.state.pincode, "", `"${partial}" must not auto-fill`);
  }
  step.setLocality("Mansarovar");
  assert.equal(step.state.pincode, "302020");
});


// ── Suggestion source (Correction 2) ──

test("broad and conflicting names stay visible as suggestions", () => {
  for (const name of [
    "Gopalpura",
    "Gopalpura Bypass",
    "Nirman Nagar",
    "Sanganer",
    "Sirsi Road",
    "Jaipur Airport",
    "Ajmer Road",
    "Tonk Road",
    "Sikar Road",
    "Kalwar Road",
    "Amer Road",
    "Mahapura",
    "Muhana",
    "Mohanpura",
  ]) {
    assert.ok(
      JAIPUR_LOCALITY_SUGGESTIONS.includes(name),
      `${name} must be offered in the locality suggestions`
    );
  }
});

test("auto-fillable localities are still suggested", () => {
  for (const name of ["Mansarovar", "Mansarovar Extension", "Harmada", "Sanganer Bazar", "Sirsi", "Kalwad"]) {
    assert.ok(JAIPUR_LOCALITY_SUGGESTIONS.includes(name), `${name} must be suggested`);
  }
});

test("selecting an ambiguous suggestion keeps the name and blanks the PIN", () => {
  for (const name of ["Gopalpura", "Gopalpura Bypass", "Nirman Nagar", "Sanganer", "Sirsi Road", "Jaipur Airport", "Mohanpura"]) {
    const step = createLocationStep();
    step.setLocality(name);
    assert.equal(step.state.locality, name, `${name} must stay selected`);
    assert.equal(step.state.pincode, "", `${name} must not receive a PIN`);
    assert.equal(step.state.notice, ENTER_EXACT_PIN_MESSAGE);
    assert.equal(step.canContinue(), false);
  }
});

test("qualified exact names still auto-fill alongside their broad siblings", () => {
  const pairs: [string, string | null][] = [
    ["Sanganer Bazar", "302029"],
    ["Sanganer", null],
    ["Airport Sanganer Post Office", "302029"],
    ["Jaipur Airport", null],
    ["Sirsi", "302045"],
    ["Sirsi Road", null],
    ["Mohanpura, Mansarovar Extension", "302029"],
    ["Mohanpura", null],
    ["Kalwar town", "303706"],
    ["Kalwar Road", null],
  ];
  for (const [name, pin] of pairs) {
    assert.equal(matchJaipurLocality(name).pincode, pin, `${name} should map to ${pin ?? "no PIN"}`);
  }
});

test("every suggestion resolves to a verified PIN or an explicit no-guess", () => {
  for (const name of JAIPUR_LOCALITY_SUGGESTIONS) {
    const status = matchJaipurLocality(name).status;
    assert.notEqual(status, "unknown", `${name} must not be an unclassified suggestion`);
  }
});


// ── Property detail page must not invent a PIN (Correction 3) ──

test("the property detail page has no 302001 fallback", () => {
  const source = readFileSync(new URL("../src/app/property/[id]/page.tsx", import.meta.url), "utf8");

  assert.equal(
    source.includes("302001"),
    false,
    "a property with no saved PIN must never be shown or published as 302001"
  );
  assert.ok(
    source.includes('property.pincode ? { postalCode: property.pincode } : {}'),
    "structured data must omit postalCode when the property has no PIN"
  );
  assert.ok(
    source.includes("PIN not provided"),
    "a missing PIN must render a neutral label instead of a made-up code"
  );
});

test("the posting form and API carry no 302001 default", () => {
  for (const file of ["../src/app/app/landlord/listings/new/page.tsx", "../src/app/api/properties/route.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.equal(
      /\|\|\s*"302001"/.test(source),
      false,
      `${file} must not fall back to 302001`
    );
  }
});
