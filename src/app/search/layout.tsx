import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/site";

/**
 * Metadata-only segment layout. It renders `children` untouched — no element,
 * no class, no style — so it adds nothing to the DOM and cannot affect layout.
 * It exists purely because `page.tsx` here is a Client Component, and Client
 * Components cannot export `metadata`.
 *
 * Without this the page would inherit the root layout's canonical and claim to
 * be the homepage.
 */
export const metadata: Metadata = {
  alternates: {
    canonical: absoluteUrl("/search"),
  },
};

export default function SearchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
