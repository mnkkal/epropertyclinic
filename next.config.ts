import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  experimental: {
    // `src/middleware.ts` matches /api/*, so Next.js buffers a clone of every
    // API request body and TRUNCATES it at this limit (default 10 MB), which
    // made `req.formData()` fail with an opaque parse error on photo uploads.
    // Property photos are uploaded one file per request (see
    // src/lib/upload-limits.ts), so this only needs to cover a single photo
    // plus multipart framing overhead — not the ~35 MB per-listing budget.
    proxyClientMaxBodySize: "12mb",
  },
  allowedDevOrigins: [
    "192.168.29.242",
    "192.168.29.242:3000",
    "0.0.0.0",
    "localhost",
    "localhost:3000",
    "127.0.0.1",
  ],
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
  // ── APEX → WWW CANONICAL HOST REDIRECT ──
  // `https://www.vassgo.com` is the one preferred public host, so requests that
  // arrive on the bare apex are moved there permanently (308) before anything
  // else runs. `:path*` carries the path through and Next.js forwards the query
  // string automatically, so deep links and tracking parameters survive.
  //
  // This cannot loop: the rule only fires when the Host header is exactly the
  // apex, and the destination is the www host, which never matches again.
  // Preview deployments (*.vercel.app), localhost and LAN hosts are untouched
  // for the same reason. Vercel already upgrades http → https at the edge, so
  // the http apex arrives here as https and takes a single further hop.
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "host", value: "www.epropertyclinic.in" }],
        destination: "https://epropertyclinic.in/",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.epropertyclinic.in" }],
        destination: "https://epropertyclinic.in/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        // Brand artwork is served straight out of /public, where Next.js sets
        // `max-age=0` by default — so every repeat visit re-validated the logo
        // and the verified badge over the network before it could paint them.
        // These filenames are not content-hashed, so this is a day of freshness
        // plus a week of stale-while-revalidate rather than `immutable`:
        // replacing a mark still propagates within a day.
        //
        // Deliberately not matched here: /sw.js (a service worker must be
        // revalidated on every load or an update can never ship) and
        // /manifest.webmanifest.
        source: "/:path(brand/.*|vassgo-verified-badge\\.webp|vassgo-icon-v3-.*|vassgo-maskable-v3-.*|vassgo-apple-v3\\.png|opengraph-image\\.png)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "X-XSS-Protection",
            value: "1; mode=block",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
