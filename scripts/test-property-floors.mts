/**
 * Behaviour tests for the Property Floor ↔ Total Building Floors rules used by
 * the property-posting form and re-checked by the properties API.
 *
 * Run with:  node --test scripts/test-property-floors.mts
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  FLOOR_EXCEEDS_TOTAL_MESSAGE,
  FLOOR_NEEDS_TOTAL_MESSAGE,
  GROUND_FLOOR_VALUE,
  MAX_SELECTABLE_BUILDING_FLOORS,
  MIN_BUILDING_FLOORS,
  PROPERTY_FLOOR_INVALID_MESSAGE,
  TOTAL_FLOORS_RANGE_MESSAGE,
  buildFloorOptions,
  floorClearedMessage,
  floorHelperText,
  floorLabel,
  isFloorWithinBuilding,
  isValidPropertyFloor,
  isValidTotalFloors,
  ordinalSuffix,
  parseFloorValue,
  parseTotalFloors,
  readTotalFloors,
} from "../src/lib/property-floors.ts";

test("ground floor keeps the existing underlying value 0", () => {
  assert.equal(GROUND_FLOOR_VALUE, 0);
  assert.equal(floorLabel(0), "Ground Floor");
});

test("English ordinal suffixes, including the 11/12/13 exceptions", () => {
  const expected: Record<number, string> = {
    1: "1st",
    2: "2nd",
    3: "3rd",
    4: "4th",
    5: "5th",
    10: "10th",
    11: "11th",
    12: "12th",
    13: "13th",
    21: "21st",
    22: "22nd",
    23: "23rd",
    24: "24th",
    111: "111th",
    112: "112th",
    113: "113th",
    121: "121st",
  };

  for (const [n, label] of Object.entries(expected)) {
    assert.equal(`${n}${ordinalSuffix(Number(n))}`, label);
    assert.equal(floorLabel(Number(n)), `${label} Floor`);
  }
});

test("total 3 generates exactly Ground Floor through 3rd Floor", () => {
  assert.deepEqual(
    buildFloorOptions(parseTotalFloors("3")).map((o) => o.label),
    ["Ground Floor", "1st Floor", "2nd Floor", "3rd Floor"]
  );
  assert.deepEqual(
    buildFloorOptions(parseTotalFloors("3")).map((o) => o.value),
    ["0", "1", "2", "3"]
  );
});

test("4th floor and above are never offered when the total is 3", () => {
  const labels = buildFloorOptions(parseTotalFloors("3")).map((o) => o.label);
  for (const banned of ["4th Floor", "5th Floor", "10th Floor"]) {
    assert.equal(labels.includes(banned), false);
  }
  assert.equal(isFloorWithinBuilding(5, 3), false);
  assert.equal(isFloorWithinBuilding(4, 3), false);
  assert.equal(isFloorWithinBuilding(3, 3), true);
  assert.equal(isFloorWithinBuilding(0, 3), true);
});

test("zero, negative, decimal, NaN and non-numeric totals are all rejected", () => {
  for (const bad of ["", "   ", "abc", "0", "-1", "-200", "2.5", "1e3x", null, undefined, true, NaN]) {
    assert.equal(parseTotalFloors(bad as unknown), null, `expected ${String(bad)} to be invalid`);
    assert.equal(isValidTotalFloors(bad as unknown), false, `expected ${String(bad)} to be invalid`);
    assert.deepEqual(buildFloorOptions(parseTotalFloors(bad as unknown)), []);
  }
});

test("the approved range is 1..200 — 200 is accepted, 201 is rejected", () => {
  assert.equal(MIN_BUILDING_FLOORS, 1);
  assert.equal(MAX_SELECTABLE_BUILDING_FLOORS, 200);

  assert.equal(parseTotalFloors("1"), 1);
  assert.equal(parseTotalFloors("200"), 200);
  assert.equal(isValidTotalFloors("200"), true);
  assert.equal(buildFloorOptions(parseTotalFloors("200")).length, 201); // Ground + 1..200

  assert.equal(parseTotalFloors("201"), null);
  assert.equal(isValidTotalFloors("201"), false);
  assert.equal(parseTotalFloors("0"), null);
  assert.equal(isValidTotalFloors("0"), false);
});

test("an out-of-range total is never reported as an empty field", () => {
  assert.deepEqual(readTotalFloors(""), { status: "empty", value: null });
  assert.deepEqual(readTotalFloors("   "), { status: "empty", value: null });
  assert.deepEqual(readTotalFloors(null), { status: "empty", value: null });
  assert.deepEqual(readTotalFloors(undefined), { status: "empty", value: null });

  for (const entered of ["201", "0", "-3", "2.5", "abc"]) {
    assert.deepEqual(readTotalFloors(entered), { status: "invalid", value: null }, entered);
  }

  assert.deepEqual(readTotalFloors("3"), { status: "valid", value: 3 });

  assert.equal(FLOOR_NEEDS_TOTAL_MESSAGE, "Enter total building floors first.");
  assert.equal(TOTAL_FLOORS_RANGE_MESSAGE, "Total building floors must be between 1 and 200.");
});

test("Property Floor accepts whole floors from Ground up, and nothing else", () => {
  assert.equal(isValidPropertyFloor("0"), true); // Ground Floor keeps value 0
  assert.equal(isValidPropertyFloor(0), true);
  assert.equal(isValidPropertyFloor("3"), true);
  assert.equal(isValidPropertyFloor("200"), true);

  for (const bad of ["", "abc", "-1", "1.5", null, undefined, true, NaN]) {
    assert.equal(isValidPropertyFloor(bad as unknown), false, `expected ${String(bad)} to be invalid`);
  }

  assert.equal(
    PROPERTY_FLOOR_INVALID_MESSAGE,
    "Property Floor must be a whole number, with 0 for Ground Floor."
  );
});

test("Property Floor equal to the total is accepted, above it is rejected", () => {
  assert.equal(isFloorWithinBuilding(3, 3), true);   // equal → allowed
  assert.equal(isFloorWithinBuilding(0, 3), true);   // Ground → allowed
  assert.equal(isFloorWithinBuilding(200, 200), true);
  assert.equal(isFloorWithinBuilding(4, 3), false);  // above → rejected
  assert.equal(isFloorWithinBuilding(5, 3), false);
});

test("floor values parse the same way the form and API read them", () => {
  assert.equal(parseFloorValue("0"), 0);
  assert.equal(parseFloorValue(0), 0);
  assert.equal(parseFloorValue("12"), 12);
  assert.equal(parseFloorValue(""), null);
  assert.equal(parseFloorValue("-2"), null);
  assert.equal(parseFloorValue("1.5"), null);
});

test("helper and clear-selection copy match the approved wording", () => {
  assert.equal(floorHelperText(3), "Choose up to the 3rd floor");
  assert.equal(floorHelperText(1), "Choose up to the 1st floor");
  assert.equal(floorHelperText(11), "Choose up to the 11th floor");
  assert.equal(floorHelperText(200), "Choose up to the 200th floor");

  assert.equal(floorClearedMessage(3), "Please select again. Maximum allowed: 3rd Floor.");
  assert.equal(floorClearedMessage(1), "Please select again. Maximum allowed: 1st Floor.");

  assert.equal(
    FLOOR_EXCEEDS_TOTAL_MESSAGE,
    "Property Floor must be less than or equal to Total Building Floors."
  );
});
