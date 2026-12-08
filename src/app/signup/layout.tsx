import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/site";

/**
 * Metadata-only segment layout: `children` is returned untouched, so the
 * account creation screen renders exactly as before. Nothing about the form,
 * the OTP flow or the auth logic is involved here.
 *
 * This is the page Google had been surfacing as a separate result for the
 * brand name. `index: false` removes it from results while leaving it fully
 * reachable and fully functional for customers; `follow: true` preserves the
 * link equity flowing through it.
 */
export const metadata: Metadata = {
  alternates: {
    canonical: absoluteUrl("/signup"),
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

export default function SignupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
