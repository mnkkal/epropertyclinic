/**
 * Validation & sanitization rules for Flow 02 — Create Account
 * Strictly aligned with Property Clinic-02-Create-Account-Developer.pdf
 */

export const ALLOWED_EMAIL_PROVIDERS = [
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.in",
  "ymail.com",
  "rocketmail.com",
  "outlook.com",
  "outlook.in",
  "hotmail.com",
  "hotmail.co.in",
  "live.com",
  "live.in",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "zoho.com",
  "zohomail.com",
  "zohomail.in",
  "rediffmail.com",
  "rediff.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
  "gmx.com",
  "mail.com",
  "yandex.com",
  "fastmail.com",
  "tutanota.com",
] as const;

const ALLOWED_PROVIDER_SET = new Set<string>(ALLOWED_EMAIL_PROVIDERS);

const POPULAR_TYPO_TARGETS = [
  "gmail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.in",
  "outlook.com",
  "outlook.in",
  "hotmail.com",
  "hotmail.co.in",
  "icloud.com",
  "zoho.com",
  "zohomail.com",
  "zohomail.in",
  "rediffmail.com",
  "rediff.com",
  "protonmail.com",
  "proton.me",
  "live.com",
];

/** Keep English letters, Devanagari/Hindi letters, combining marks, and single spaces; max 50. */
export function sanitizeNameInput(raw: string): string {
  const filtered = raw.replace(/[^a-zA-Z\u0900-\u097F\s]/g, "");
  return filtered.replace(/\s{2,}/g, " ").slice(0, 50);
}

export function validateSignupName(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "Please enter your name";
  const letterCount = trimmed.replace(/\s+/g, "").length;
  if (letterCount < 2) return "Name is too short";
  return null;
}

/**
 * Strip leading +91 / 91 / 0 when pasting, drop all spaces/dashes/symbols, keep max 10 digits.
 */
export function sanitizeMobileInput(raw: string, isPaste = false): string {
  let cleaned = raw.trim();
  if (isPaste || cleaned.startsWith("+91") || (cleaned.replace(/\D/g, "").length > 10)) {
    let digits = cleaned.replace(/\D/g, "");
    if (digits.length >= 12 && digits.startsWith("91")) {
      digits = digits.slice(2);
    } else if (digits.length === 11 && digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    return digits.slice(0, 10);
  }
  return cleaned.replace(/\D/g, "").slice(0, 10);
}

const KNOWN_SEQUENTIAL = new Set([
  "0123456789",
  "1234567890",
  "9876543210",
  "0987654321",
]);

export function validateSignupMobile(digits: string): string | null {
  if (!digits) return "Please enter your mobile number";
  if (digits.length < 10) return "Enter a 10-digit mobile number";
  if (!/^[6-9]\d{9}$/.test(digits)) return "Please enter a real mobile number";
  // All same digit (9999999999, 8888888888, etc.)
  if (/^(\d)\1{9}$/.test(digits)) return "Please enter a real mobile number";
  // Sequential counting up or down
  if (KNOWN_SEQUENTIAL.has(digits)) return "Please enter a real mobile number";
  return null;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export interface EmailValidationResult {
  valid: boolean;
  normalizedEmail: string;
  error: string | null;
  suggestedEmail?: string;
}

export function validateSignupEmail(raw: string): EmailValidationResult {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return { valid: true, normalizedEmail: "", error: null };
  }

  const atIdx = trimmed.indexOf("@");
  const lastAtIdx = trimmed.lastIndexOf("@");
  if (atIdx <= 0 || atIdx !== lastAtIdx || atIdx === trimmed.length - 1) {
    return { valid: false, normalizedEmail: trimmed, error: "Enter a correct email, or leave it empty." };
  }

  const localPart = trimmed.slice(0, atIdx);
  const domainPart = trimmed.slice(atIdx + 1);

  if (/\s/.test(localPart) || /\s/.test(domainPart) || !domainPart.includes(".")) {
    return { valid: false, normalizedEmail: trimmed, error: "Enter a correct email, or leave it empty." };
  }

  if (domainPart.startsWith(".") || domainPart.endsWith(".") || domainPart.includes("..")) {
    return { valid: false, normalizedEmail: trimmed, error: "Enter a correct email, or leave it empty." };
  }

  if (ALLOWED_PROVIDER_SET.has(domainPart)) {
    return { valid: true, normalizedEmail: `${localPart}@${domainPart}`, error: null };
  }

  // Check typo distance (1-2 edits against common providers or exact prefix typos like zoho.co)
  let bestTarget: string | undefined;
  let bestDist = 3;
  for (const target of [...POPULAR_TYPO_TARGETS, ...ALLOWED_EMAIL_PROVIDERS]) {
    if (domainPart === "zoho.co" && target === "zoho.com") {
      bestTarget = target;
      bestDist = 1;
      break;
    }
    const dist = levenshtein(domainPart, target);
    if (dist > 0 && dist <= 2 && dist < bestDist) {
      bestDist = dist;
      bestTarget = target;
    }
  }

  if (bestTarget) {
    const suggested = `${localPart}@${bestTarget}`;
    return {
      valid: false,
      normalizedEmail: trimmed,
      suggestedEmail: suggested,
      error: `Did you mean ${suggested}? Or leave email empty.`,
    };
  }

  return {
    valid: false,
    normalizedEmail: trimmed,
    error: "Use Gmail, Yahoo, Outlook, Zoho, iCloud or Rediff email, or leave it empty.",
  };
}
