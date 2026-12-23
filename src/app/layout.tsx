import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import NeedHelpFloatingWidget from "@/components/NeedHelpFloatingWidget";
import { AuthProvider } from "@/context/AuthContext";
import ServiceWorkerRegistration from "@/components/ServiceWorkerRegistration";
import {
  SITE_NAME,
  SITE_TAGLINE,
  SITE_URL,
  RENTAL_PORTAL_URL,
  BUSINESS_ADDRESS,
  BUSINESS_AREA,
  BUSINESS_MAPS_URL,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_POSTAL_CODE,
  BUSINESS_STREET_ADDRESS,
  BUSINESS_PHONE_E164,
  SOCIAL_LINKS,
  absoluteUrl,
} from "@/lib/site";

// The homepage's own canonical URL. Google is told one preferred public
// address for this site and this is it, trailing slash included, so the value
// here matches the sitemap entry and the WebSite/Organization `url` byte for
// byte rather than differing from them by a slash.
const HOME_URL = absoluteUrl("/");

// Plus Jakarta Sans is the only web font the site actually rendered in
// production: the other families named in globals.css were pulled in with a
// remote `@import`, which the production CSS pipeline drops, so they never
// reached a browser. Loading this one through next/font self-hosts it from our
// own origin at build time. That removes the render-blocking round trip to
// fonts.googleapis.com (which then had to resolve fonts.gstatic.com before a
// single glyph could paint) from the critical path, and lets Next.js emit a
// size-adjusted local fallback so the swap does not shift layout.
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Property Clinic — Property & Flat Sell, Schemes & Home Rent in Nagpur",
    template: "%s | Property Clinic Nagpur",
  },
  description:
    `Property Clinic Nagpur — trusted real estate advisor for property & flat sell, residential schemes, and verified home rent services in Nagpur. Visit us at ${BUSINESS_ADDRESS} or enquire on WhatsApp ${BUSINESS_PHONE_DISPLAY}.`,
  applicationName: SITE_NAME,
  authors: [{ name: "Property Clinic Nagpur", url: HOME_URL }],
  creator: "Property Clinic",
  publisher: SITE_NAME,
  formatDetection: {
    telephone: true,
    address: true,
    email: true,
  },
  icons: {
    icon: [
      { url: "/brand/pc-icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/brand/pc-icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/brand/pc-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/pc-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [
      { url: "/brand/pc-icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/brand/pc-apple-180.png", sizes: "180x180", type: "image/png" },
      { url: "/brand/pc-icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
  keywords: [
    "Property Clinic",
    "Property Clinic Nagpur",
    "epropertyclinic",
    "Property for sale in Nagpur",
    "Flats for sale in Nagpur",
    "New flat schemes in Nagpur",
    "Home rent service in Nagpur",
    "Flats for rent in Nagpur",
    "South Ambazari Road Nagpur property",
    "Dharampeth flats for sale",
    "Ramdaspeth apartments Nagpur",
    "Wardha Road plots and flats Nagpur",
    "Besa Beltarodi residential schemes Nagpur",
    "MIHAN Nagpur real estate",
    "findhome.epropertyclinic.in",
    SITE_TAGLINE,
  ],
  alternates: {
    canonical: HOME_URL,
  },
  openGraph: {
    title: "Property Clinic — Property & Flat Sell, Schemes & Home Rent in Nagpur",
    description:
      `Healthy property for healthy future... Property & flat sales, residential schemes, and verified rental homes in Nagpur. ${BUSINESS_AREA}, Nagpur.`,
    url: HOME_URL,
    siteName: SITE_NAME,
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "Property Clinic Nagpur — healthy property for healthy future...",
      },
    ],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Property Clinic Nagpur — Property & Flat Sell & Home Rent",
    description:
      "Property & flat sales, residential schemes, and verified home rent service in Nagpur.",
    images: ["/brand/property-clinic-logo.webp"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

// Structured Schema Markup (JSON-LD) for Nagpur Real Estate SEO
const jsonLdOrganization = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "RealEstateAgent",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      alternateName: "Property Clinic Nagpur",
      slogan: SITE_TAGLINE,
      url: HOME_URL,
      logo: absoluteUrl("/brand/property-clinic-logo.webp"),
      image: absoluteUrl("/brand/property-clinic-logo.webp"),
      telephone: BUSINESS_PHONE_E164,
      description:
        "Property Clinic Nagpur — Real estate brokerage for property & flat sell, residential schemes, and verified home rent service in Nagpur, Maharashtra.",
      address: {
        "@type": "PostalAddress",
        streetAddress: BUSINESS_STREET_ADDRESS,
        addressLocality: "Nagpur",
        addressRegion: "Maharashtra",
        postalCode: BUSINESS_POSTAL_CODE,
        addressCountry: "IN",
      },
      hasMap: BUSINESS_MAPS_URL,
      areaServed: {
        "@type": "City",
        name: "Nagpur",
      },
      sameAs: [
        SOCIAL_LINKS.facebook,
        SOCIAL_LINKS.youtube,
        SOCIAL_LINKS.instagram,
        RENTAL_PORTAL_URL,
      ],
      priceRange: "₹₹",
      currenciesAccepted: "INR",
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: HOME_URL,
      name: SITE_NAME,
      alternateName: "epropertyclinic.in",
      description: "Property & Flat Sell, Schemes & Home Rent Service in Nagpur",
      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${RENTAL_PORTAL_URL}/search?locality={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jakarta.className}`}>
      <head>
        {/* Google Structured Data JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdOrganization) }}
        />
      </head>
      <body className={jakarta.className}>
        <ServiceWorkerRegistration />
        <AuthProvider>
          <div className="flex flex-col min-h-screen">
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
            <NeedHelpFloatingWidget />
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
