import type { Metadata } from "next";

/**
 * Metadata-only segment layout for the internal admin console and its login
 * screen. `children` is returned untouched — no admin behaviour is involved.
 *
 * These paths are already disallowed in robots.txt. This adds the belt to that
 * braces: if a URL is ever discovered through a link rather than a crawl of
 * the path, the response itself says not to index it. `nofollow` too, since
 * there is nothing behind the gate worth crediting.
 *
 * `canonical: null` suppresses the inherited root canonical, which would
 * otherwise have the admin console announcing itself as the homepage.
 */
export const metadata: Metadata = {
  alternates: {
    canonical: null,
  },
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
