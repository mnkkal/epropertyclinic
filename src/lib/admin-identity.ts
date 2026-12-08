/**
 * Which email may authenticate as the environment-defined bootstrap admin.
 *
 * Kept in its own module for two reasons: it has no dependencies, so it can be
 * asserted directly without standing up a database or a server; and admin
 * identity is a rule worth reading in one place rather than inside a
 * 1500-line data layer.
 *
 * Nothing here reads, returns or logs a credential. It compares an email and
 * nothing else.
 */

/**
 * True in Vercel Production, Vercel Preview, and any production build.
 *
 * `VERCEL_ENV` is set by the platform — it is not a variable anyone has to
 * configure. Deliberately a local helper rather than an import from the
 * verification Storage module: admin authentication must not depend on the
 * document store.
 */
export function isManagedEnvironment(): boolean {
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv === "production" || vercelEnv === "preview") return true;
  return process.env.NODE_ENV === "production";
}

export function normaliseAdminEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Shape check only — enough to reject an empty or obviously broken value. */
export function isPlausibleEmail(value: string): boolean {
  return value.length > 0 && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * The configured bootstrap admin identity, read fresh on every call.
 *
 * Read at REQUEST time, never frozen at module initialisation: a value
 * captured when the process started would survive a variable change until the
 * next cold start, which is exactly the trap that made rotation look as though
 * it had no effect. Returns "" when nothing usable is configured.
 */
export function configuredAdminEmail(): string {
  const email = normaliseAdminEmail(process.env.ADMIN_EMAIL);
  return isPlausibleEmail(email) ? email : "";
}

/**
 * Which emails may use the environment-defined bootstrap path, given that no
 * stored admin record matched.
 *
 * Exactly one address in every environment — the configured `ADMIN_EMAIL` — or
 * none at all when it is missing or malformed, which fails closed. There is no
 * longer any environment in which an address compiled into this repository is
 * accepted; local development and the test suites supply their own synthetic
 * value like everywhere else.
 */
export function bootstrapEmailsAllowed(): string[] {
  const configured = configuredAdminEmail();
  return configured ? [configured] : [];
}

/**
 * A required admin variable, read fresh and trimmed.
 *
 * Returns "" when the value is absent, not a string, or whitespace only.
 * There is no fallback of any kind: an unconfigured deployment has no admin
 * credentials, which is the point.
 */
function requiredValue(name: string): string {
  const raw = process.env[name];
  const value = typeof raw === "string" ? raw.trim() : "";
  return value;
}

/**
 * The master admin password, from `ADMIN_PASSWORD` only.
 *
 * The value is compared and never returned, logged or included in an error.
 */
export function configuredAdminPassword(): string {
  return requiredValue("ADMIN_PASSWORD");
}

/** The master admin PIN, from `ADMIN_PIN` only. */
export function configuredAdminPin(): string {
  return requiredValue("ADMIN_PIN");
}

/**
 * The admin token signing secret, from `ADMIN_SECRET` ONLY.
 *
 * Deliberately not `ADMIN_PASSWORD`: chaining them made the password double as
 * the signing key, so rotating one silently invalidated every session while
 * appearing to change nothing else. A deployment with no `ADMIN_SECRET` has no
 * signing key, and therefore cannot mint or verify an admin token at all.
 */
export function configuredAdminSigningSecret(): string {
  return requiredValue("ADMIN_SECRET");
}

/**
 * Whether a session token can be signed at all.
 *
 * `configuredAdminSigningSecret()` trims, so a missing, empty or
 * whitespace-only value all arrive here as "".
 *
 * This matters more than it looks: `crypto.createHmac("sha256", "")` does NOT
 * throw. It produces a perfectly valid signature over an empty key, so a
 * deployment with no signing key would both issue and accept tokens that
 * anyone who can read this repository could forge for any user id. Every
 * signing and verifying path must consult this first.
 */
export function sessionSigningAvailable(): boolean {
  return Boolean(configuredAdminSigningSecret());
}

/**
 * Raised when a session cannot be signed because no signing key is configured.
 *
 * A distinct type so a route can answer with a neutral, retryable message
 * instead of echoing an internal one, and so this is never confused with a bad
 * password or an unknown user.
 *
 * Carries no detail: the message is fixed and names no variable.
 */
export class SessionSigningUnavailableError extends Error {
  readonly code = "SESSION_SIGNING_UNAVAILABLE";

  constructor() {
    super("Sessions are unavailable.");
    this.name = "SessionSigningUnavailableError";
  }
}

/** The four variables an admin login needs, by name. Never their values. */
export const REQUIRED_ADMIN_VARIABLES = [
  "ADMIN_EMAIL",
  "ADMIN_PASSWORD",
  "ADMIN_PIN",
  "ADMIN_SECRET",
] as const;

/**
 * True when every required admin variable is present and usable.
 *
 * Checked on every request rather than at startup, so a variable added or
 * corrected in the platform takes effect without a redeploy — and so a
 * deployment that loses one stops authenticating immediately.
 */
export function adminConfigurationComplete(): boolean {
  return Boolean(
    configuredAdminEmail() &&
      configuredAdminPassword() &&
      configuredAdminSigningSecret()
  );
}

/**
 * Whether an admin login may proceed at all.
 *
 * In Vercel Preview and Production, incomplete configuration fails closed: no
 * token is issued, none is accepted, and no repository literal stands in. In
 * local development the same requirement applies, because the literals are
 * gone everywhere — a developer supplies synthetic values in their own
 * environment, exactly as the test suites do.
 */
export function adminAuthAvailable(): boolean {
  return adminConfigurationComplete();
}
