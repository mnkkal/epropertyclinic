"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js.
 *
 * Chrome only offers "Install app" — the path that mints a WebAPK and uses the
 * manifest icons — once a service worker with a fetch handler is registered.
 * Without this, "Add to Home screen" falls back to "Create shortcut", which
 * ignores the manifest and draws a generated letter tile instead of the Property Clinic
 * mark. See public/sw.js.
 *
 * Registration waits for load so it never competes with the page's own
 * requests, and failures are swallowed: a browser without service worker
 * support, or a blocked registration, must not surface an error to a renter
 * browsing listings.
 */
export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    };

    if (document.readyState === "complete") {
      register();
      return;
    }

    window.addEventListener("load", register);
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
