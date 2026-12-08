/**
 * ── Property floor ↔ building floor rules ──
 *
 * Single source of truth for the "Total Building Floors" / "Property Floor"
 * pair used by the property-posting form and re-checked by the properties API.
 *
 * Two conventions are preserved exactly as they already exist in stored
 * records, because listings created before this file must keep loading:
 *   1. Floors are plain numbers (`Property.floor`, `Property.totalFloors`).
 *   2. Ground Floor is the underlying value `0`.
 *
 * The one rule this module adds is the approved one:
 *   Property Floor must be less than or equal to Total Building Floors.
 */

/** Lowest accepted Total Building Floors: 0 = ground floor only. */
export const MIN_BUILDING_FLOORS = 0;

/**
 * Highest accepted Total Building Floors (0–100 per Property Clinic-05-Details-Developer.pdf).
 */
export const MAX_SELECTABLE_BUILDING_FLOORS = 100;

/** Shown under Property Floor only while Total Building Floors is EMPTY. */
export const FLOOR_NEEDS_TOTAL_MESSAGE = "Add floors in building first";

/** Shown whenever a Total Building Floors value was entered but is out of range. */
export const TOTAL_FLOORS_RANGE_MESSAGE =
  `Floors in building must be between ${MIN_BUILDING_FLOORS} and ${MAX_SELECTABLE_BUILDING_FLOORS}.`;

/** Rejection message used when a supplied Property Floor is invalid. */
export const PROPERTY_FLOOR_INVALID_MESSAGE =
  "Please choose your floor.";

/** Rejection message used by the API when floor > totalFloors. */
export const FLOOR_EXCEEDS_TOTAL_MESSAGE =
  "Property Floor must be less than or equal to Total Building Floors.";

/** The underlying value stored for a ground-floor property. */
export const GROUND_FLOOR_VALUE = 0;

/** An option rendered in the Property Floor dropdown. */
export interface FloorOption {
  /** Submitted/stored value, as a string for `<select value>`. */
  value: string;
  /** Friendly label, e.g. "Ground Floor", "3rd Floor". */
  label: string;
}

/**
 * English ordinal suffix. Handles the 11/12/13 exceptions, so 11 → "11th"
 * rather than "11st", while 21 → "21st".
 */
export function ordinalSuffix(n: number): string {
  const abs = Math.abs(n);
  const lastTwo = abs % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return "th";
  switch (abs % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

/** "Basement", "Ground (0)", "1st Floor", "11th Floor", ... */
export function floorLabel(n: number): string {
  if (n < 0) return "Basement";
  if (n === GROUND_FLOOR_VALUE) return "Ground (0)";
  return `${n}${ordinalSuffix(n)}`;
}

/**
 * Reads a floor-ish value out of form state or a request body.
 * Accepts -1 (Basement), 0 (Ground), and positive integers.
 */
export function parseFloorValue(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "boolean") return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") return null;
    if (trimmed.toLowerCase() === "basement") return -1;
    if (trimmed.toLowerCase().startsWith("ground")) return 0;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < -1) return null;
  return n;
}

/**
 * Total Building Floors is usable only when it is a whole integer inside the
 * approved range. Returns `null` for empty, non-numeric, fractional, negative,
 * zero and out-of-range values alike — callers that must tell "empty" apart
 * from "entered but invalid" use `readTotalFloors` instead.
 */
export function parseTotalFloors(raw: unknown): number | null {
  const n = parseFloorValue(raw);
  if (n === null || n < MIN_BUILDING_FLOORS || n > MAX_SELECTABLE_BUILDING_FLOORS) return null;
  return n;
}

/** Whether a Total Building Floors field is untouched, wrong, or usable. */
export type TotalFloorsStatus = "empty" | "invalid" | "valid";

/**
 * Same rule as `parseTotalFloors`, but it also says WHY a value is unusable so
 * the form never tells someone who typed 201 to "enter total building floors
 * first" — that message belongs to a genuinely empty field.
 */
export function readTotalFloors(raw: unknown): {
  status: TotalFloorsStatus;
  value: number | null;
} {
  const isEmpty =
    raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "");
  if (isEmpty) return { status: "empty", value: null };

  const value = parseTotalFloors(raw);
  return value === null ? { status: "invalid", value: null } : { status: "valid", value };
}

/** A supplied Total Building Floors value is a whole integer within range. */
export function isValidTotalFloors(raw: unknown): boolean {
  return parseTotalFloors(raw) !== null;
}

/** A supplied Property Floor value is a whole, non-negative integer (0 = Ground). */
export function isValidPropertyFloor(raw: unknown): boolean {
  return parseFloorValue(raw) !== null;
}

/** Basement (-1), Ground (0), 1st .. total */
export function buildFloorOptions(total: number | null): FloorOption[] {
  if (total === null) return [];
  const options: FloorOption[] = [{ value: "-1", label: "Basement" }];
  for (let i = GROUND_FLOOR_VALUE; i <= total; i++) {
    options.push({ value: String(i), label: floorLabel(i) });
  }
  return options;
}

/** The approved rule, in one place. */
export function isFloorWithinBuilding(floor: number, total: number): boolean {
  return floor <= total;
}

/** Helper text under the enabled dropdown, e.g. "Choose up to the 3rd floor". */
export function floorHelperText(total: number): string {
  if (total === GROUND_FLOOR_VALUE) return "Choose up to the ground floor";
  return `Choose up to the ${total}${ordinalSuffix(total)} floor`;
}

/**
 * Shown after a Property Floor selection is cleared because Total Building
 * Floors was reduced below it, e.g.
 * "Please select again. Maximum allowed: 3rd Floor."
 */
export function floorClearedMessage(total: number): string {
  return `Please select again. Maximum allowed: ${floorLabel(total)}.`;
}
