import type { VerificationDocumentRef } from "@/types";
import { validateAreaAndPincode } from "@/lib/jaipur-localities";
import { floorLabel } from "@/lib/property-floors";

export interface UploadingPhotoItem {
  localId: string;
  previewUrl: string;
  progress: number;
  status: "uploading" | "done" | "error";
  uploadedUrl?: string;
  errorMsg?: string;
  file?: File;
}

export interface VideoUploadState {
  status: "idle" | "uploading" | "done" | "error";
  progress: number;
  url: string;
  posterUrl?: string;
  durationSec: number;
  errorMsg?: string;
  previewUrl?: string;
}

export interface ListingFormState {
  // Step 1: Address
  locality: string;
  pincode: string;
  houseNumber: string;
  buildingAddress: string;
  buildingPrefixLinked: boolean;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  locationFromGps: boolean;

  // Step 2: Details
  propertyType: string;
  box3Type: string; // Swapped into Box 3 when picked from More types
  bhk: number | null;
  bathrooms: number | null;
  bathroomsManuallyEdited: boolean;
  balconies: number | null;
  carpetArea: string;
  areaUnit: "sqft" | "sqm";
  furnishing: string;
  amenities: string[];
  totalFloors: string;
  floorSelections: number[]; // [-1 = Basement, 0 = Ground, 1..100] (2-3 adjacent when Duplex)
  facing: string;
  parking: string;
  tenants: string[];

  // Step 3: Rent
  rent: string;
  negotiable: boolean;
  depositType: "" | "No deposit" | "1 month" | "2 months" | "Custom";
  depositAmount: string;
  maintenanceType: "" | "Included in rent" | "Extra";
  maintenanceAmount: string;
  electricityType: string;
  electricityRate: string;
  electricityFixedAmount: string;
  waterType: string;
  waterFixedAmount: string;
  availableFromType: "" | "Immediately" | "Pick a date";
  availableFromDate: string;
  callTimeSlots: string[]; // Multi-select among Morning 9–12, Afternoon 12–4, Evening 4–8:30
  callTimeIsCustom: boolean;
  callTimeCustomStart: string;
  callTimeCustomEnd: string;
  callDaysPreset: "" | "Every day" | "Mon–Sat" | "Weekdays only" | "Custom";
  callDaysList: string[]; // ["Mon", "Tue", ...]
  uniqueHighlights: string[];
  description: string;

  // Step 4: Photos & Video
  images: string[];

  // Step 5: Trust
  idDocType: string;
  idOtherName: string;
  idDocRef: VerificationDocumentRef | null;
  idSkipReason: string;
  addressDocType: string;
  addressOtherName: string;
  addressDocRef: VerificationDocumentRef | null;
  proofSkipReason: string;

  // Step 6: Review
  agreementChecked: boolean;
  termsPolicyChecked: boolean;
}

export const INITIAL_LISTING_FORM: ListingFormState = {
  locality: "",
  pincode: "",
  houseNumber: "",
  buildingAddress: "",
  buildingPrefixLinked: false,
  landmark: "",
  latitude: null,
  longitude: null,
  locationFromGps: false,

  propertyType: "",
  box3Type: "Villa",
  bhk: null,
  bathrooms: null,
  bathroomsManuallyEdited: false,
  balconies: null,
  carpetArea: "",
  areaUnit: "sqft",
  furnishing: "",
  amenities: [],
  totalFloors: "",
  floorSelections: [],
  facing: "",
  parking: "",
  tenants: [],

  rent: "",
  negotiable: false,
  depositType: "",
  depositAmount: "",
  maintenanceType: "",
  maintenanceAmount: "",
  electricityType: "",
  electricityRate: "",
  electricityFixedAmount: "",
  waterType: "",
  waterFixedAmount: "",
  availableFromType: "",
  availableFromDate: "",
  callTimeSlots: [],
  callTimeIsCustom: false,
  callTimeCustomStart: "09:00",
  callTimeCustomEnd: "20:30",
  callDaysPreset: "",
  callDaysList: [],
  uniqueHighlights: [],
  description: "",

  images: [],

  idDocType: "",
  idOtherName: "",
  idDocRef: null,
  idSkipReason: "",
  addressDocType: "",
  addressOtherName: "",
  addressDocRef: null,
  proofSkipReason: "",

  agreementChecked: false,
  termsPolicyChecked: false,
};

export const LOCKED_BEDROOM_TYPES = ["1 RK / Studio", "Single Room", "PG / Co-living"] as const;

export function isBedroomLockedType(type: string): boolean {
  return (LOCKED_BEDROOM_TYPES as readonly string[]).includes(type);
}

/** Keyboard mash heuristic for Building / Landmark */
export function hasKeyboardMash(text: string): boolean {
  const lettersOnly = text.replace(/[^a-zA-Z]/g, "").toLowerCase();
  if (!lettersOnly) return false;
  // 4+ same letter or 3+ identical chars in a row
  if (/([a-z])\1\1/.test(lettersOnly)) return true;
  // 5+ consonants in a row (common names/abbreviations in India rarely exceed 4, e.g. "kshatriya"=3, "prakash"=2, "rhythm"=6 wait - allow standard words, catch 5+ nonsense consonants like "asdfg", "qwert", "zxcvb", "sdfgh")
  const mashRows = ["asdf", "sdfg", "dfgh", "fghj", "ghjk", "hjkl", "qwer", "wert", "erty", "rtyu", "tyui", "yuio", "uiop", "zxcv", "xcvb", "cvbn", "vbnm", "qazw", "wsx"];
  if (mashRows.some((row) => lettersOnly.includes(row))) return true;
  if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(lettersOnly)) return true;
  return false;
}

export function validateStep1Address(form: ListingFormState): Record<string, string> {
  const errors: Record<string, string> = {};
  const { areaError, pinError } = validateAreaAndPincode(form.locality, form.pincode);
  if (areaError) errors.locality = areaError;
  if (pinError) errors.pincode = pinError;

  if (!form.houseNumber.trim()) {
    errors.houseNumber = "Please enter your house or flat number";
  }

  // Extract part written by owner (excluding optional auto-prefixed "B-204, " if present or inspect whole address letters)
  const rawBuilding = form.buildingAddress.trim();
  const housePrefix = form.houseNumber.trim() ? `${form.houseNumber.trim()}, ` : "";
  const writtenPart =
    housePrefix && rawBuilding.startsWith(housePrefix)
      ? rawBuilding.slice(housePrefix.length).trim()
      : rawBuilding;

  const letterCount = (writtenPart.match(/[a-zA-Z\u0900-\u097F]/g) || []).length;
  if (letterCount < 10 || hasKeyboardMash(writtenPart)) {
    errors.buildingAddress = "Please write at least 10 letters of your building or society name";
  }

  const lm = form.landmark.trim();
  if (lm) {
    const hasPhone = /\d{5,}/.test(lm.replace(/\s+/g, ""));
    const hasLink = /https?:\/\/|www\.|\.com|\.in|\.org/i.test(lm);
    if (hasPhone || hasLink || hasKeyboardMash(lm)) {
      errors.landmark = "Please enter a real landmark, or leave it empty.";
    }
  }

  return errors;
}

export function validateStep2Details(form: ListingFormState): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.propertyType) {
    errors.propertyType = "Please choose property type";
  }

  const locked = isBedroomLockedType(form.propertyType);
  if (!locked && (!form.bhk || form.bhk < 1)) {
    errors.bhk = "Please choose bedrooms";
  }

  const effectiveBhk = locked ? 1 : form.bhk || 1;
  if (form.bathrooms === null || form.bathrooms < 1 || form.bathrooms > effectiveBhk * 2) {
    errors.bathrooms = "Please choose bathrooms";
  }

  const areaNum = parseInt(form.carpetArea, 10);
  const minSqFt = locked ? 80 : 200;
  const maxSqFt = 21000;
  const minSqM = locked ? 8 : 18;
  const maxSqM = 2358;
  const areaOk =
    !Number.isNaN(areaNum) &&
    (form.areaUnit === "sqft"
      ? areaNum >= minSqFt && areaNum <= maxSqFt
      : areaNum >= minSqM && areaNum <= maxSqM);
  if (!areaOk) {
    errors.carpetArea = "Please enter the correct area";
  }

  if (!form.furnishing) {
    errors.furnishing = "Please choose furnishing";
  }

  const totalNum = form.totalFloors === "" ? NaN : Number(form.totalFloors);
  if (
    form.totalFloors === "" ||
    !Number.isInteger(totalNum) ||
    totalNum < 0 ||
    totalNum > 100
  ) {
    errors.totalFloors = "Please enter floors in building";
  }

  if (form.floorSelections.length === 0) {
    errors.floorSelections = "Please choose your floor";
  } else if (form.propertyType === "Duplex" && form.floorSelections.length < 2) {
    errors.floorSelections = "Please pick 2 or 3 floors";
  }

  if (!form.facing) {
    errors.facing = "Please choose facing";
  }

  if (!form.parking) {
    errors.parking = "Please choose parking";
  }

  if (form.tenants.length === 0) {
    errors.tenants = "Please choose who can rent";
  }

  return errors;
}

export function validateStep3Rent(form: ListingFormState): Record<string, string> {
  const errors: Record<string, string> = {};
  const rentNum = parseInt(form.rent, 10);
  if (!form.rent || Number.isNaN(rentNum)) {
    errors.rent = "Please enter a valid monthly rent amount.";
  } else if (rentNum < 1000) {
    errors.rent = "Rent is too low.";
  } else if (rentNum > 1000000) {
    errors.rent = "Rent is too high.";
  }

  if (!form.depositType) {
    errors.deposit = "Please choose security deposit";
  } else if (form.depositType === "Custom") {
    const depNum = parseInt(form.depositAmount, 10);
    if (!form.depositAmount || Number.isNaN(depNum) || depNum < 1) {
      errors.deposit = "Deposit is too low.";
    } else if (rentNum > 0 && depNum > rentNum * 12) {
      errors.deposit = "Deposit is too high.";
    }
  }

  if (!form.maintenanceType) {
    errors.maintenance = "Please choose maintenance";
  } else if (form.maintenanceType === "Extra") {
    const m = parseInt(form.maintenanceAmount, 10);
    if (!form.maintenanceAmount || Number.isNaN(m)) {
      errors.maintenanceAmount = "Please enter a valid maintenance amount.";
    } else if (m < 1) {
      errors.maintenanceAmount = "Maintenance is too low.";
    } else if (m > 500000) {
      errors.maintenanceAmount = "Maintenance is too high.";
    }
  }

  if (!form.electricityType) {
    errors.electricity = "Please choose electricity bill";
  } else if (form.electricityType === "Sub-meter") {
    const r = parseInt(form.electricityRate, 10);
    if (!form.electricityRate || Number.isNaN(r)) {
      errors.electricityRate = "Please enter a valid rate per unit.";
    } else if (r < 1) {
      errors.electricityRate = "Rate per unit is too low.";
    } else if (r > 1000) {
      errors.electricityRate = "Rate per unit is too high.";
    }
  } else if (form.electricityType === "Fixed monthly") {
    const f = parseInt(form.electricityFixedAmount, 10);
    if (!form.electricityFixedAmount || Number.isNaN(f)) {
      errors.electricityFixedAmount = "Please enter a valid fixed electricity amount.";
    } else if (f < 1) {
      errors.electricityFixedAmount = "Fixed electricity amount is too low.";
    } else if (f > 500000) {
      errors.electricityFixedAmount = "Fixed electricity amount is too high.";
    }
  }

  if (!form.waterType) {
    errors.water = "Please choose water bill";
  } else if (form.waterType === "Fixed monthly") {
    const w = parseInt(form.waterFixedAmount, 10);
    if (!form.waterFixedAmount || Number.isNaN(w)) {
      errors.waterFixedAmount = "Please enter a valid fixed water amount.";
    } else if (w < 1) {
      errors.waterFixedAmount = "Fixed water amount is too low.";
    } else if (w > 500000) {
      errors.waterFixedAmount = "Fixed water amount is too high.";
    }
  }

  if (!form.availableFromType) {
    errors.availableFrom = "Please choose available from";
  } else if (form.availableFromType === "Pick a date" && !form.availableFromDate) {
    errors.availableFromDate = "Please pick a date";
  }

  if (!form.callTimeIsCustom && form.callTimeSlots.length === 0) {
    errors.callTime = "Please choose when renters can contact you";
  }

  if (!form.callDaysPreset && form.callDaysList.length === 0) {
    errors.callDays = "Please choose which days";
  }

  return errors;
}

export function formatFloorDetailsDisplay(selections: number[]): string {
  if (!selections || selections.length === 0) return "";
  const sorted = [...selections].sort((a, b) => a - b);
  return sorted.map((n) => floorLabel(n)).join(" + ");
}

export function formatFloorReviewDisplay(selections: number[], totalFloorsStr: string): string {
  if (!selections || selections.length === 0) return "";
  const sorted = [...selections].sort((a, b) => a - b);
  const parts = sorted.map((n) => {
    const lbl = floorLabel(n);
    if (lbl.includes("Ground")) return "Ground floor";
    if (lbl.includes("Basement")) return "Basement floor";
    return `${lbl} floor`;
  });
  const combined = parts.join(" + ");
  const totalNum = Number(totalFloorsStr);
  if (!totalFloorsStr || Number.isNaN(totalNum)) return combined;
  return `${combined} of ${totalNum}`;
}

export function formatFloorDisplay(selections: number[], totalFloorsStr: string): string {
  return formatFloorReviewDisplay(selections, totalFloorsStr);
}

export function format12hTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = parseInt(hStr || "0", 10);
  const m = parseInt(mStr || "0", 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatEffectiveContactRange(form: ListingFormState): {
  start: string;
  end: string;
  displayLabel: string;
} {
  if (form.callTimeIsCustom) {
    return {
      start: form.callTimeCustomStart,
      end: form.callTimeCustomEnd,
      displayLabel: `${format12hTime(form.callTimeCustomStart)} – ${format12hTime(form.callTimeCustomEnd)}`,
    };
  }
  const hasM = form.callTimeSlots.includes("Morning 9–12");
  const hasA = form.callTimeSlots.includes("Afternoon 12–4");
  const hasE = form.callTimeSlots.includes("Evening 4–8:30");

  if (hasM && hasA && hasE) {
    return { start: "09:00", end: "20:30", displayLabel: "Anytime 9–8:30" };
  }
  let start = "09:00";
  let end = "20:30";
  if (hasM) {
    start = "09:00";
    end = hasE ? "20:30" : hasA ? "16:00" : "12:00";
  } else if (hasA) {
    start = "12:00";
    end = hasE ? "20:30" : "16:00";
  } else if (hasE) {
    start = "16:00";
    end = "20:30";
  }
  return {
    start,
    end,
    displayLabel: form.callTimeSlots.map((s) => s.replace(/\s+\d.*$/, "")).join(" + "),
  };
}

export function formatEffectiveCallDays(form: ListingFormState): string {
  if (form.callDaysPreset === "Custom") {
    return form.callDaysList.length > 0 ? form.callDaysList.join(", ") : "Custom";
  }
  return form.callDaysPreset || "";
}
