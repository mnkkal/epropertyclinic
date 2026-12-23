/**
 * Single source of truth for Property Clinic brand, Nagpur SEO, and domain/subdomain routing.
 */

const CANONICAL_ORIGIN = "https://epropertyclinic.in";
const RENTAL_SUBDOMAIN_ORIGIN = "https://findhome.epropertyclinic.in";

function normalizeSiteUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return CANONICAL_ORIGIN;
  }

  if (url.hostname === "www.epropertyclinic.in" || url.hostname === "epropertyclinic.in") {
    url.protocol = "https:";
    url.hostname = "epropertyclinic.in";
  }

  return url.toString().replace(/\/+$/, "");
}

/** Main brokerage origin (Property & Flat Sell + Schemes in Nagpur). */
export const SITE_URL = normalizeSiteUrl(
  process.env.NEXT_PUBLIC_BASE_URL || CANONICAL_ORIGIN
);

/** Dedicated rental portal subdomain URL. */
export const RENTAL_PORTAL_URL = RENTAL_SUBDOMAIN_ORIGIN;

export const SITE_NAME = "Property Clinic";
export const SITE_TAGLINE = "healthy property for healthy future...";
export const SITE_CITY = "Nagpur";
export const SITE_STATE = "Maharashtra";

export const BUSINESS_AREA = "Prashant Nagar, Ajni";
export const BUSINESS_STREET_ADDRESS = `79/4, Yashodham Enclave, ${BUSINESS_AREA}`;
export const BUSINESS_POSTAL_CODE = "440015";
export const BUSINESS_ADDRESS = `${BUSINESS_STREET_ADDRESS}, ${SITE_CITY}, ${SITE_STATE} – ${BUSINESS_POSTAL_CODE}`;
export const BUSINESS_PHONE_DISPLAY = "+91 9823005416";
export const BUSINESS_PHONE_E164 = BUSINESS_PHONE_DISPLAY.replace(/\s/g, "");
export const BUSINESS_WHATSAPP_NUMBER = BUSINESS_PHONE_E164.slice(1);
export const BUSINESS_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(BUSINESS_ADDRESS)}`;

export const SOCIAL_LINKS = {
  facebook: "https://www.facebook.com/epropertyclinic/",
  youtube: "https://www.youtube.com/channel/UCsn7o0uL595gKQll9oN05Kw/about",
  instagram: "https://www.instagram.com/lochan_meera/",
} as const;

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${BUSINESS_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function isRentalSubdomainHost(host?: string | null): boolean {
  if (!host) return false;
  const hostname = host.split(":")[0].toLowerCase();
  return hostname.startsWith("findhome.");
}

/** Build an absolute public URL for a path on the main origin. */
export function absoluteUrl(path = "/"): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
