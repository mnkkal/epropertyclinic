/**
 * Shared, dependency-free rules for the OPTIONAL email address collected on
 * the Property Clinic signup form.
 *
 * This module is imported by both the signup page (client) and the auth route
 * (server), so it deliberately contains no Node-only imports — the DNS side of
 * the check lives in `src/lib/email-domain.ts`, which the client never pulls in.
 *
 * Scope: format and domain SHAPE only. Nothing here (or in email-domain.ts)
 * claims that a specific mailbox exists — no OTP, verification link or SMTP
 * probe is involved anywhere in this flow.
 */

export const EMAIL_MAX_LENGTH = 254; // RFC 5321 path limit
export const EMAIL_LOCAL_MAX_LENGTH = 64;
export const EMAIL_DOMAIN_MAX_LENGTH = 253;

/** Shown when the address cannot be a valid address at all. */
export const EMAIL_FORMAT_ERROR =
  "Enter a valid email address or leave this field blank.";

/** Shown when the domain provably cannot receive mail. */
export const EMAIL_DOMAIN_ERROR =
  "This email domain cannot receive email. Use another email or leave this field blank.";

/** Shown when DNS itself was unreachable — never blames the address. */
export const EMAIL_DOMAIN_UNAVAILABLE_ERROR =
  "We could not validate this email right now. Please try again or leave it blank.";

/**
 * A hostname in its ASCII (punycode) form: dot-separated labels of at most 63
 * characters and an alphabetic TLD. Applied AFTER `new URL()` has done IDNA
 * conversion, so a Unicode domain is judged by the ASCII form DNS will see.
 */
const ASCII_HOSTNAME =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,63}$/;

/** Characters that would let a "domain" smuggle in a port, path or IP literal. */
const DOMAIN_FORBIDDEN = /[\s/\\@:?#[\]%]/;

export type ParsedEmail =
  /** Field left empty — valid, and no domain lookup should run. */
  | { status: "blank" }
  /** Cannot be a valid address; reject without any network activity. */
  | { status: "invalid" }
  /** Well-formed. `domain` is the normalized, lookup-safe hostname. */
  | { status: "ok"; email: string; localPart: string; domain: string };

/**
 * Normalizes a domain to the exact ASCII hostname a DNS query may use, or
 * null if it is not a plausible mail domain.
 *
 * `new URL()` is the runtime's own IDNA/punycode implementation (available in
 * both the browser and Node), which is why no `punycode` dependency is needed.
 * Anything that is not a plain hostname is rejected before it gets there, so a
 * user-supplied string can never widen this into an arbitrary network request.
 */
function normalizeDomain(rawDomain: string): string | null {
  if (!rawDomain || rawDomain.length > EMAIL_DOMAIN_MAX_LENGTH) return null;
  if (DOMAIN_FORBIDDEN.test(rawDomain)) return null;

  let hostname: string;
  try {
    hostname = new URL(`http://${rawDomain}`).hostname;
  } catch {
    return null;
  }

  // `URL` lowercases and punycodes; this only accepts what came back clean.
  if (!ASCII_HOSTNAME.test(hostname)) return null;
  return hostname;
}

/**
 * Parses the optional email field.
 *
 * Surrounding whitespace is trimmed and the domain is normalized to lowercase
 * ASCII. The local part is passed through untouched — case is significant to
 * some mail servers, so folding it could change which mailbox is addressed.
 */
export function parseOptionalEmail(raw: string | null | undefined): ParsedEmail {
  if (typeof raw !== "string") {
    return raw === null || raw === undefined ? { status: "blank" } : { status: "invalid" };
  }

  const trimmed = raw.trim();
  if (!trimmed) return { status: "blank" };
  if (trimmed.length > EMAIL_MAX_LENGTH) return { status: "invalid" };

  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return { status: "invalid" };

  const localPart = trimmed.slice(0, at);
  if (localPart.length > EMAIL_LOCAL_MAX_LENGTH) return { status: "invalid" };
  if (/[\s@]/.test(localPart)) return { status: "invalid" };

  const domain = normalizeDomain(trimmed.slice(at + 1));
  if (!domain) return { status: "invalid" };

  const email = `${localPart}@${domain}`;
  if (email.length > EMAIL_MAX_LENGTH) return { status: "invalid" };

  return { status: "ok", email, localPart, domain };
}

/** Convenience for the form: true only when something was typed and it cannot be valid. */
export function isEmailFormatInvalid(raw: string | null | undefined): boolean {
  return parseOptionalEmail(raw).status === "invalid";
}
