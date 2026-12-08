import type { Metadata } from "next";

/**
 * Metadata-only segment layout covering every authenticated screen under
 * /app/* — both tenant and landlord. `children` is returned untouched, so no
 * dashboard changes in any way.
 *
 * None of these are search landing pages. Signed-out visitors (Googlebot
 * included) get a sign-in gate rather than the real screen, so indexing them
 * would put empty, duplicated shells into results under the brand name. That
 * includes /app/landlord/listings/new, which renders a "Sign In to Post
 * Property" card until a session exists.
 *
 * `follow: true` keeps the outbound links credited.
 *
 * `canonical: null` suppresses the tag rather than declaring one. Without it
 * these pages inherit the root layout's canonical and each announce themselves
 * as the homepage — a noindex page pointing its canonical at an indexable one
 * is a contradictory pair of signals, and it is the exact bug this change set
 * exists to remove.
 */
export const metadata: Metadata = {
  alternates: {
    canonical: null,
  },
  robots: {
    index: false,
    follow: true,
    googleBot: {
      index: false,
      follow: true,
    },
  },
};

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
