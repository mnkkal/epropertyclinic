import { NextRequest, NextResponse } from "next/server";

// ── In-Memory IP Rate Limiting Store (Sliding Window) ──
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();

function cleanStaleRateLimits() {
  if (rateLimitMap.size > 1000) {
    const now = Date.now();
    for (const [key, value] of rateLimitMap.entries()) {
      if (now > value.resetAt) {
        rateLimitMap.delete(key);
      }
    }
  }
}

// Blocked Malicious Bot Scanners & Exploit Tool User-Agents
const BLOCKED_USER_AGENTS = [
  "sqlmap",
  "nikto",
  "masscan",
  "dirbuster",
  "gobuster",
  "wpscan",
  "nmap",
  "acunetix",
  "havij",
  "zgrab",
  "censys",
  "morfeus",
  "netsparker",
];

// Blocked Malicious Probing URL Paths
const BLOCKED_PROBE_PATTERNS = [
  /\/\.env/i,
  /\/\.git/i,
  /\/wp-admin/i,
  /\/wp-login/i,
  /\/xmlrpc\.php/i,
  /\/phpmyadmin/i,
  /\/actuator/i,
  /\/cgi-bin/i,
  /\/etc\/passwd/i,
  /\/win\.ini/i,
  /\/eval-stdin/i,
];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const userAgent = (req.headers.get("user-agent") || "").toLowerCase();

  // ── 0. MAINTENANCE MODE ──
  // Deactivated for production launch. To activate emergency maintenance, set FORCE_MAINTENANCE=true
  const isMaintenanceMode = process.env.FORCE_MAINTENANCE === "true";

  if (isMaintenanceMode) {
    // Assets that must always bypass maintenance mode:
    const isStaticAsset =
      pathname.startsWith("/_next") ||
      pathname.startsWith("/brand") ||
      pathname.startsWith("/vassgo") ||
      pathname.startsWith("/images") ||
      pathname === "/favicon.ico" ||
      pathname === "/manifest.webmanifest" ||
      pathname.match(/\.(png|jpg|jpeg|svg|webp|ico|css|js|woff2?|map)$/i);

    // Maintenance page itself
    const isMaintenancePage = pathname === "/maintenance";

    // Admin portal & Admin APIs (allow administrators/staff to manage system during maintenance)
    const isAdminRoute = pathname.startsWith("/admin") || pathname.startsWith("/api/admin");

    // P0 Item 6: Secret bypass token loaded from environment variable, never written in code
    const bypassSecret = process.env.MAINTENANCE_BYPASS_TOKEN;
    const hasBypassParam = Boolean(bypassSecret && req.nextUrl.searchParams.get("bypass_maintenance") === bypassSecret);
    const hasBypassCookie = req.cookies.get("pc_bypass_maintenance")?.value === "1";
    const hasAdminToken = Boolean(req.cookies.get("pc_admin_token")?.value);

    const isBypassed = isStaticAsset || isMaintenancePage || isAdminRoute || hasBypassParam || hasBypassCookie || hasAdminToken;

    if (!isBypassed) {
      // For APIs: return 503 JSON response
      if (pathname.startsWith("/api/")) {
        return new NextResponse(
          JSON.stringify({
            error: "Website Under Maintenance",
            message: "Property Clinic is currently undergoing scheduled platform upgrades. Please check back shortly.",
          }),
          {
            status: 503,
            headers: {
              "Content-Type": "application/json",
              "Retry-After": "3600",
            },
          }
        );
      }

      // For all public web pages: redirect to /maintenance
      const maintenanceUrl = new URL("/maintenance", req.url);
      return NextResponse.redirect(maintenanceUrl);
    }

    // If accessing with bypass query param, set cookie and redirect to clean URL
    if (hasBypassParam) {
      const cleanUrl = req.nextUrl.clone();
      cleanUrl.searchParams.delete("bypass_maintenance");
      const res = NextResponse.redirect(cleanUrl);
      res.cookies.set("pc_bypass_maintenance", "1", {
        path: "/",
        maxAge: 60 * 60 * 24 * 7, // 7 days
        httpOnly: true,
        sameSite: "lax",
      });
      return res;
    }
  }

  // ── 1. MALICIOUS SCANNER & PROBE BLOCKING ──
  for (const bot of BLOCKED_USER_AGENTS) {
    if (userAgent.includes(bot)) {
      return new NextResponse(
        JSON.stringify({ error: "Access Denied: Automated vulnerability scanner detected." }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  for (const pattern of BLOCKED_PROBE_PATTERNS) {
    if (pattern.test(pathname)) {
      return new NextResponse(
        JSON.stringify({ error: "Access Denied: Restricted system path." }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  // ── 2. SLIDING-WINDOW IP RATE LIMITING (APIs Only) ──
  if (pathname.startsWith("/api/")) {
    const forwardedFor = req.headers.get("x-forwarded-for");
    const realIp = req.headers.get("x-real-ip");
    const clientIp = (forwardedFor ? forwardedFor.split(",")[0] : realIp || "unknown").trim();

    const isAdminRoute = pathname.startsWith("/api/admin") || req.headers.has("x-admin-token");
    const isAuthRoute = pathname.includes("/auth") && !isAdminRoute;
    const limitMax = isAdminRoute ? 300 : isAuthRoute ? 25 : 150; // High allowance for admin control
    const windowMs = 60 * 1000; // 1 minute window

    cleanStaleRateLimits();
    const now = Date.now();
    const rateKey = `${clientIp}:${isAdminRoute ? "admin" : isAuthRoute ? "auth" : "api"}`;
    const entry = rateLimitMap.get(rateKey);

    if (!entry || now > entry.resetAt) {
      rateLimitMap.set(rateKey, { count: 1, resetAt: now + windowMs });
    } else {
      entry.count += 1;
      if (entry.count > limitMax) {
        const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
        return new NextResponse(
          JSON.stringify({
            error: "Too many requests from this IP address. Please wait before retrying.",
            retryAfter,
          }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "Retry-After": String(retryAfter),
            },
          }
        );
      }
    }
  }

  // ── 3. SUBDOMAIN ROUTING (findhome.epropertyclinic.in → Rental Portal) & SECURITY HEADERS ──
  const hostHeader = req.headers.get("host") || "";
  const isFindhomeSubdomain = hostHeader.split(":")[0].toLowerCase().startsWith("findhome.");

  const response =
    isFindhomeSubdomain && pathname === "/"
      ? NextResponse.rewrite(new URL("/findhome", req.url))
      : NextResponse.next();

  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for static files:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public assets
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest).*)",
  ],
};
