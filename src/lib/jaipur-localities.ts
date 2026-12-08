/**
 * ── Property Clinic Jaipur Areas (764) & PIN Codes (88) Dataset + Rules ──
 *
 * Strictly implements Property Clinic-04-Address-Developer.pdf and
 * Property Clinic-Assets/04-address/jaipur-areas-data/README.txt (Cases A–K).
 */

import areasRaw from "@/data/vassgo-jaipur-areas.json";
import pinsRaw from "@/data/jaipur-pin-to-areas.json";

export interface AreaRecord {
  area: string;
  pins: string;
  pin_source: string;
  aliases: string;
  zone: string;
  top20_order: string;
}

export interface PinRecord {
  pin: string;
  areas: string[];
  count: number;
}

export interface NormalizedAreaItem {
  area: string;
  pins: string[];
  pinSource: string;
  aliases: string[];
  zone: string;
  top20Order: number | null;
}

const RAW_AREAS = areasRaw as AreaRecord[];
const RAW_PINS = pinsRaw as PinRecord[];

export function normalizeAreaText(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const JAIPUR_AREAS_764: NormalizedAreaItem[] = RAW_AREAS.map((r) => {
  const pins = (r.pins || "")
    .split(/[/,|]/)
    .map((s) => s.trim())
    .filter((s) => /^\d{6}$/.test(s));

  const aliases = (r.aliases || "")
    .split(/[,|;]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const orderNum = r.top20_order ? Number(r.top20_order) : NaN;

  return {
    area: r.area.trim(),
    pins,
    pinSource: r.pin_source || "",
    aliases,
    zone: r.zone || "Jaipur",
    top20Order: Number.isFinite(orderNum) && orderNum > 0 ? orderNum : null,
  };
});

export const TOP_20_JAIPUR_AREAS: NormalizedAreaItem[] = JAIPUR_AREAS_764
  .filter((a) => a.top20Order !== null && a.top20Order >= 1 && a.top20Order <= 20)
  .sort((a, b) => (a.top20Order ?? 999) - (b.top20Order ?? 999));

export const POPULAR_FIVE_JAIPUR_AREAS: NormalizedAreaItem[] = TOP_20_JAIPUR_AREAS.slice(0, 5);

export const PIN_TO_AREAS_MAP: Map<string, string[]> = new Map(
  RAW_PINS.map((p) => [p.pin.trim(), p.areas])
);

export const APPROVED_JAIPUR_PINCODES: Set<string> = new Set(
  RAW_PINS.map((p) => p.pin.trim())
);

/** All valid 6-digit Jaipur PIN codes (88 approved PINs). */
export function isApprovedJaipurPincode(pincode: string | undefined | null): boolean {
  if (!pincode) return false;
  return APPROVED_JAIPUR_PINCODES.has(pincode.trim());
}

/** Find matching area records (for exact pick or dropdown search across area + aliases). */
export function searchJaipurAreas(query: string, limit = 15): NormalizedAreaItem[] {
  const norm = normalizeAreaText(query);
  if (!norm) return TOP_20_JAIPUR_AREAS.slice(0, limit);

  const exactStarts: NormalizedAreaItem[] = [];
  const wordStarts: NormalizedAreaItem[] = [];
  const contains: NormalizedAreaItem[] = [];

  for (const item of JAIPUR_AREAS_764) {
    const areaNorm = normalizeAreaText(item.area);
    const aliasNorms = item.aliases.map(normalizeAreaText);

    if (areaNorm === norm || aliasNorms.includes(norm)) {
      exactStarts.unshift(item);
      continue;
    }
    if (areaNorm.startsWith(norm) || aliasNorms.some((al) => al.startsWith(norm))) {
      exactStarts.push(item);
      continue;
    }
    if (
      areaNorm.split(/[\s-]+/).some((w) => w.startsWith(norm)) ||
      aliasNorms.some((al) => al.split(/[\s-]+/).some((w) => w.startsWith(norm)))
    ) {
      wordStarts.push(item);
      continue;
    }
    if (areaNorm.includes(norm) || aliasNorms.some((al) => al.includes(norm))) {
      contains.push(item);
    }
  }

  return [...exactStarts, ...wordStarts, ...contains].slice(0, limit);
}

/** Find exact match(es) by area name or alias. Supports duplicate names like Gopalpura (302018 vs 303006). */
export function findExactAreas(areaName: string): NormalizedAreaItem[] {
  const norm = normalizeAreaText(areaName);
  if (!norm) return [];
  return JAIPUR_AREAS_764.filter(
    (item) =>
      normalizeAreaText(item.area) === norm ||
      item.aliases.some((al) => normalizeAreaText(al) === norm)
  );
}

export function getAreasForPincode(pin: string): string[] {
  return PIN_TO_AREAS_MAP.get(pin.trim()) || [];
}

/**
 * Resolve area choice -> PIN fill rule (Cases A, B, D, E)
 * - 1 PIN -> autoFillPin = pin
 * - 2+ PINs -> autoFillPin = "" (user must enter one of allowedPins)
 * - 0 PINs ("none - user types PIN") -> autoFillPin = "" (any of 88 Jaipur PINs allowed)
 */
export function resolveAreaSelection(
  areaName: string,
  preferredPin?: string
): {
  matched: boolean;
  areaItem: NormalizedAreaItem | null;
  autoFillPin: string;
  allowedPins: string[];
  multiCandidates: NormalizedAreaItem[];
} {
  const matches = findExactAreas(areaName);
  if (matches.length === 0) {
    return {
      matched: false,
      areaItem: null,
      autoFillPin: "",
      allowedPins: [],
      multiCandidates: [],
    };
  }

  if (preferredPin) {
    const byPin = matches.find((m) => m.pins.includes(preferredPin.trim()));
    if (byPin) {
      return {
        matched: true,
        areaItem: byPin,
        autoFillPin: byPin.pins.length === 1 ? byPin.pins[0] : preferredPin.trim(),
        allowedPins: byPin.pins,
        multiCandidates: matches.length > 1 ? matches : [],
      };
    }
  }

  // Case E: e.g. Gopalpura exists twice (302018 city vs 303006 village) -> prefer lower top20Order / city PIN first or combine allowed
  const sorted = [...matches].sort((a, b) => (a.top20Order ?? 999) - (b.top20Order ?? 999));
  const primary = sorted[0];
  const combinedPins = Array.from(new Set(matches.flatMap((m) => m.pins)));

  if (matches.length > 1 && combinedPins.length > 1) {
    // Let user type or keep primary if unambiguous
    return {
      matched: true,
      areaItem: primary,
      autoFillPin: "",
      allowedPins: combinedPins,
      multiCandidates: sorted,
    };
  }

  return {
    matched: true,
    areaItem: primary,
    autoFillPin: primary.pins.length === 1 ? primary.pins[0] : "",
    allowedPins: primary.pins,
    multiCandidates: [],
  };
}

/** Validate Area + PIN pair per Property Clinic-04-Address-Developer.pdf */
export function validateAreaAndPincode(
  areaInput: string,
  pinInput: string
): {
  areaError: string | null;
  pinError: string | null;
  resolvedArea: NormalizedAreaItem | null;
} {
  const areaTrim = areaInput.trim();
  const pinTrim = pinInput.trim();

  let areaError: string | null = null;
  let pinError: string | null = null;

  const areaMatches = findExactAreas(areaTrim);
  const resolvedArea = areaMatches[0] || null;

  if (!areaTrim || areaMatches.length === 0) {
    areaError = "Please choose your area from Jaipur";
  }

  if (!pinTrim || pinTrim.length < 6) {
    pinError = "Please enter your 6-digit PIN code";
  } else if (!isApprovedJaipurPincode(pinTrim)) {
    pinError = "This PIN is not in Jaipur. Property Clinic is only in Jaipur for now.";
  } else if (areaMatches.length > 0) {
    const allowedPins = Array.from(new Set(areaMatches.flatMap((m) => m.pins)));
    if (allowedPins.length > 0 && !allowedPins.includes(pinTrim)) {
      const pinAreas = getAreasForPincode(pinTrim);
      const areaNorm = normalizeAreaText(areaTrim);
      const inPinAreas = pinAreas.some((pa) => normalizeAreaText(pa) === areaNorm);
      if (!inPinAreas) {
        const displayArea = resolvedArea?.area || areaTrim;
        if (allowedPins.length === 1) {
          pinError = `This PIN is not in ${displayArea}. ${displayArea} PIN is ${allowedPins[0]}.`;
        } else {
          pinError = `This PIN is not in ${displayArea}. ${displayArea} PIN is ${allowedPins.join(" or ")}.`;
        }
      }
    }
  }

  return { areaError, pinError, resolvedArea };
}

/** Legacy backwards-compatible validator used by /api/properties & existing helpers */
export function validateLocalityPincode(
  locality: string | undefined | null,
  pincode: string | undefined | null
): { ok: true; matchedLocality?: string } | { ok: false; code: string; error: string } {
  const pin = (pincode || "").trim();
  if (!isApprovedJaipurPincode(pin)) {
    return {
      ok: false,
      code: "PINCODE_NOT_IN_JAIPUR_SERVICE_AREA",
      error: "This PIN is not in Jaipur. Property Clinic is only in Jaipur for now.",
    };
  }
  const loc = (locality || "").trim();
  if (!loc) return { ok: true };
  const check = validateAreaAndPincode(loc, pin);
  if (check.pinError) {
    return { ok: false, code: "LOCALITY_PINCODE_MISMATCH", error: check.pinError };
  }
  return { ok: true, matchedLocality: check.resolvedArea?.area || loc };
}
