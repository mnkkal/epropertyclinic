import type { CallbackCallTime } from "@/types";

export const CALLBACK_CALL_TIMES: readonly CallbackCallTime[] = [
  "As soon as possible",
  "Morning 9–12",
  "Afternoon 12–4",
  "Evening 4–8:30",
] as const;

/**
 * Strips leading +91 / 91 / 0 country/trunk codes and non-digits on paste,
 * keeping digits 0–9 capped at 10 digits.
 */
export function sanitizePhonePaste(raw: string): string {
  const noSpacesOrDashes = raw.replace(/[\s\-()]/g, "");
  let stripped = noSpacesOrDashes;
  if (stripped.startsWith("+91")) {
    stripped = stripped.slice(3);
  } else if (stripped.startsWith("91") && stripped.replace(/\D/g, "").length > 10) {
    stripped = stripped.slice(2);
  } else if (stripped.startsWith("0") && stripped.replace(/\D/g, "").length > 10) {
    stripped = stripped.slice(1);
  }
  return stripped.replace(/\D/g, "").slice(0, 10);
}

/**
 * Validates Indian mobile number per Property Clinic Need Help developer spec:
 * - Empty -> "Please enter your mobile number"
 * - < 10 digits -> "Enter a 10-digit mobile number"
 * - Starts with 0-5, all same digit, or counting up/down -> "Please enter a real mobile number"
 */
export function validateCallbackMobile(rawDigits: string): string | null {
  const digits = rawDigits.replace(/\D/g, "");
  if (digits.length === 0) {
    return "Please enter your mobile number";
  }
  if (digits.length < 10) {
    return "Enter a 10-digit mobile number";
  }
  const ten = digits.slice(0, 10);
  if (!/^[6-9]/.test(ten)) {
    return "Please enter a real mobile number";
  }
  if (/^(\d)\1{9}$/.test(ten)) {
    return "Please enter a real mobile number";
  }
  let up = true;
  let down = true;
  for (let i = 1; i < ten.length; i++) {
    const prev = Number(ten[i - 1]);
    const curr = Number(ten[i]);
    if ((curr - prev + 10) % 10 !== 1) up = false;
    if ((prev - curr + 10) % 10 !== 1) down = false;
  }
  if (up || down) {
    return "Please enter a real mobile number";
  }
  return null;
}

export function formatIndianMobileDisplay(digits: string): string {
  const ten = digits.replace(/\D/g, "").slice(-10);
  if (ten.length !== 10) return `+91 ${ten}`;
  return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
}
