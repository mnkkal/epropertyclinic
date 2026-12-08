import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/site";

/**
 * Metadata-only segment layout: `children` is returned untouched, so the sign
 * in screen renders exactly as before. Nothing about the form, the OTP flow or
 * the auth logic is involved here.
 *
 * `index: false` keeps this out of search results — it is a functional step in
 * a flow, not a page anyone should land on from Google, and it was showing up
 * as a separate brand result. `follow: true` is deliberate: the links on the
 * page still pass authority, and the page stays crawlable (see robots.ts) so
 * Googlebot can actually read this instruction.
 */
export const metadata: Metadata = {
  alternates: {
    canonical: absoluteUrl("/login"),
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

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
