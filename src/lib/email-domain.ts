/**
 * SERVER-ONLY domain deliverability check for the optional signup email.
 *
 * This answers exactly one question: can this domain receive mail at all?
 * It never contacts a mail server and never claims that a particular mailbox
 * exists — `owner@gmail.com` passing here means "gmail.com accepts mail",
 * nothing more. No OTP, verification link or third-party validation vendor is
 * involved, and no new dependency: `dns/promises` ships with Node.
 *
 * `/api/auth` already runs on the Node.js runtime (src/lib/server-db.ts imports
 * `fs`), so no runtime flag is changed to make this work. It is kept in its own
 * module so the `dns` import can never reach the client bundle.
 */

import { lookup as dnsLookup, Resolver } from "dns/promises";

export type DomainCheck =
  /** The domain resolves and can accept mail. */
  | { status: "deliverable" }
  /** The domain does not exist, or explicitly refuses mail. Permanent. */
  | { status: "undeliverable" }
  /** DNS was slow, unreachable or broken. Temporary — never blame the address. */
  | { status: "unavailable" };

/** Per-query c-ares timeout. */
const QUERY_TIMEOUT_MS = 2500;
/** Hard ceiling for the whole check, so a signup request can never hang on DNS. */
const TOTAL_BUDGET_MS = 4000;
/** Permanent verdicts only; temporary failures are never cached. */
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;

interface CacheEntry {
  result: DomainCheck;
  expiresAt: number;
}

// Bounded in-memory cache, same shape as the rate-limit map in src/middleware.ts.
// Keeps repeat signups and OTP resends from re-querying the same popular domains.
const domainCache = new Map<string, CacheEntry>();

function readCache(domain: string): DomainCheck | null {
  const entry = domainCache.get(domain);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    domainCache.delete(domain);
    return null;
  }
  return entry.result;
}

function writeCache(domain: string, result: DomainCheck) {
  // A temporary DNS failure says nothing about the domain, so it is not stored.
  if (result.status === "unavailable") return;

  if (domainCache.size >= CACHE_MAX_ENTRIES) {
    const now = Date.now();
    for (const [key, entry] of domainCache.entries()) {
      if (now > entry.expiresAt) domainCache.delete(key);
    }
    // Still full after pruning: drop the oldest insertion to keep this bounded.
    if (domainCache.size >= CACHE_MAX_ENTRIES) {
      const oldest = domainCache.keys().next();
      if (!oldest.done) domainCache.delete(oldest.value);
    }
  }

  domainCache.set(domain, { result, expiresAt: Date.now() + CACHE_TTL_MS });
}

function errorCode(err: unknown): string {
  return (err as NodeJS.ErrnoException | undefined)?.code || "";
}

/** The domain exists in DNS but published no MX record. */
const NO_RECORDS = new Set(["ENODATA", "ENOTFOUND", "NXDOMAIN"]);
/** The domain itself is absent from DNS. */
const DOMAIN_ABSENT = new Set(["ENOTFOUND", "NXDOMAIN"]);

/**
 * RFC 5321 §5.1: when a domain publishes no MX record, its address record is
 * treated as an implicit MX and mail is delivered there. Plenty of small and
 * corporate domains rely on that, so rejecting on "no MX" alone would bounce
 * genuinely deliverable addresses. This is strictly narrower than the MX check:
 * a domain that resolves to nothing at all is still rejected.
 */
async function addressFallback(resolver: Resolver, domain: string): Promise<DomainCheck> {
  const lookups = [() => resolver.resolve4(domain), () => resolver.resolve6(domain)];

  for (const lookup of lookups) {
    try {
      const records = await lookup();
      if (records.length > 0) return { status: "deliverable" };
    } catch (err) {
      const code = errorCode(err);
      if (NO_RECORDS.has(code)) continue;
      return { status: "unavailable" };
    }
  }

  return { status: "undeliverable" };
}

async function lookupDomain(resolver: Resolver, domain: string): Promise<DomainCheck> {
  let mx;
  try {
    mx = await resolver.resolveMx(domain);
  } catch (err) {
    const code = errorCode(err);
    if (DOMAIN_ABSENT.has(code)) return { status: "undeliverable" };
    if (code === "ENODATA") return addressFallback(resolver, domain);
    return { status: "unavailable" };
  }

  // RFC 7505: a single "." exchange is a domain declaring that it accepts no
  // mail. That is an explicit refusal, so the address-record fallback does not
  // apply to it.
  const usable = mx.filter((record) => record.exchange && record.exchange.trim() !== ".");
  if (usable.length > 0) return { status: "deliverable" };
  if (mx.length > 0) return { status: "undeliverable" };

  return addressFallback(resolver, domain);
}

/**
 * Checks whether `domain` can receive email.
 *
 * `domain` must already be the normalized ASCII hostname produced by
 * `parseOptionalEmail` — only that narrow value is ever handed to DNS, and no
 * other network request is made.
 *
 * Worst case this adds TOTAL_BUDGET_MS to the request: the timer cancels the
 * in-flight c-ares queries, so a dead resolver cannot hang signup.
 */
async function resolveWithBudget(resolver: Resolver, domain: string): Promise<DomainCheck> {
  let budgetTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const budget = new Promise<DomainCheck>((resolve) => {
      budgetTimer = setTimeout(() => {
        resolver.cancel();
        resolve({ status: "unavailable" });
      }, TOTAL_BUDGET_MS);
    });
    return await Promise.race([lookupDomain(resolver, domain), budget]);
  } catch {
    return { status: "unavailable" };
  } finally {
    if (budgetTimer) clearTimeout(budgetTimer);
  }
}

export async function checkEmailDomain(domain: string): Promise<DomainCheck> {
  const cached = readCache(domain);
  if (cached) return cached;

  const publicResolver = new Resolver({ timeout: QUERY_TIMEOUT_MS, tries: 1 });
  try {
    // Prefer public DNS servers so Windows c-ares defaults don't hit ECONNREFUSED on ::1/127.0.0.1
    publicResolver.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);
  } catch {
    // Keep defaults if setServers fails
  }

  let result = await resolveWithBudget(publicResolver, domain);

  // If outbound public UDP/53 is blocked or timed out, fall back to system c-ares resolver and OS lookup
  if (result.status === "unavailable") {
    const systemResolver = new Resolver({ timeout: QUERY_TIMEOUT_MS, tries: 1 });
    result = await resolveWithBudget(systemResolver, domain);
  }

  if (result.status === "unavailable") {
    try {
      const addr = await dnsLookup(domain);
      if (addr?.address) result = { status: "deliverable" };
    } catch (err) {
      const code = errorCode(err);
      if (DOMAIN_ABSENT.has(code) || code === "EAI_NONAME") {
        result = { status: "undeliverable" };
      }
    }
  }

  writeCache(domain, result);
  return result;
}
