/**
 * Minimal service worker — exists so Chrome on Android treats vassgo.com as
 * installable.
 *
 * Without a registered service worker that has a fetch handler, Chrome's
 * "Add to Home screen" offers **Create shortcut** rather than **Install app**.
 * The shortcut path does not mint a WebAPK and does not use the manifest
 * icons — it falls back to a generated letter tile. That is why the Vassgo
 * mark never appeared no matter how the icons were fixed.
 *
 * This is deliberately not a caching layer. The site has no offline mode and
 * this file is not the place to invent one, so the handler:
 *
 *   - ignores every non-GET request, so uploads, auth and OTP posts are
 *     untouched;
 *   - ignores cross-origin requests, so Supabase and Cloudinary are untouched;
 *   - ignores /api/*, so no authenticated response is ever written to a cache;
 *   - ignores sub-resources, so Next.js keeps full control of its own assets.
 *
 * All it really does is keep a copy of the start URL so a navigation still
 * resolves when the device is offline. An empty fetch handler would not do:
 * Chrome detects and skips no-op handlers, and the registration would not
 * count towards installability.
 */

const CACHE = "vassgo-shell-v1";
const START_URL = "/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(START_URL))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (request.mode !== "navigate") return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (url.pathname === START_URL && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(START_URL, copy)).catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match(START_URL).then((cached) => cached || Response.error()))
  );
});
