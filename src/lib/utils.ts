import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ── Property Clinic is Exclusively Dedicated to Nagpur, Maharashtra ──
export const CITIES = ["Nagpur"];

export const NAGPUR_LOCALITIES = [
  "South Ambazari Road",
  "Dharampeth",
  "Civil Lines",
  "Ramdaspeth",
  "Bajaj Nagar",
  "Laxmi Nagar",
  "Shankar Nagar",
  "Pratap Nagar",
  "Wardha Road",
  "Besa",
  "Beltarodi",
  "Manish Nagar",
  "MIHAN",
  "Hingna Road",
  "Sadar",
  "Sitabuldi",
  "Trimurti Nagar",
  "Narendra Nagar",
  "Koradi Road",
  "Seminary Hills",
];

// Kept as alias for backwards compatibility with existing imports
export const JAIPUR_LOCALITIES = NAGPUR_LOCALITIES;



export const PROPERTY_TYPES = [
  "Apartment",
  "Independent House",
  "Villa",
  "Single Room",
  "Studio Apartment",
  "Builder Floor",
  "Penthouse",
  "PG / Co-living",
];

export const WATER_BILL_OPTIONS = [
  "Included in Rent (Free)",
  "As per Water Meter",
  "Fixed Monthly Amount",
  "Shared equally among tenants",
  "As per Water Tanker supply",
];

export const ELECTRICITY_BILL_OPTIONS = [
  "As per Sub-Meter (e.g. ₹8 - ₹10/unit)",
  "As per Govt. MSEDCL / Mahavitaran Bill",
  "Included in Rent (Free)",
  "Shared equally among tenants",
  "Fixed Monthly Charge",
];

export const AMENITY_LIST = [
  "Wifi",
  "Air Conditioning",
  "Power Backup",
  "Lift",
  "Covered Parking",
  "24x7 Security",
  "Modular Kitchen",
  "Balcony",
  "Gym",
  "Swimming Pool",
  "Gated Society",
  "Clubhouse",
  "Pet Friendly",
  "Gas Pipeline",
  "Water Purifier",
];

export function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);
}

export function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export function formatTimeAgo(dateStr: string): string {
  try {
    const now = new Date();
    const past = new Date(dateStr);
    const diffMs = now.getTime() - past.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 30) return `${diffDays}d ago`;
    return formatDate(dateStr);
  } catch {
    return "Recently";
  }
}

/**
 * Creates a real WhatsApp click-to-chat URL with pre-filled message
 */
export function createWhatsAppLink(params: {
  phone?: string;
  propertyTitle?: string;
  propertyId?: string;
  city?: string;
  renterName?: string;
  renterPhone?: string;
}): string {
  if (!params.phone) return "#";
  const cleanPhone = params.phone.replace(/\D/g, "").slice(-10);
  const fullPhone = `91${cleanPhone}`;

  let tenantTag = "";
  if (params.renterName) {
    const phoneTag = params.renterPhone ? ` (+91 ${params.renterPhone.replace(/\D/g, "").slice(-10)})` : "";
    tenantTag = `\n👤 I am ${params.renterName}${phoneTag} (Verified Property Clinic Tenant).`;
  }

  const text = encodeURIComponent(
    `Namaste! I found your verified property on Property Clinic Jaipur:${tenantTag}\n\n🏠 "${params.propertyTitle || "Jaipur Rental Property"}"\n📍 Locality: ${params.city || "Jaipur"}\n🆔 Property ID: #${params.propertyId || ""}\n\nIs this home currently available for rent? I would like to discuss and schedule a visit.`
  );

  return `https://wa.me/${fullPhone}?text=${text}`;
}

/**
 * Masks a phone number for privacy protection (e.g. +91 98290 •••••)
 */
export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return "+91 ••••• •••••";
  const digits = phone.replace(/\D/g, "").slice(-10);
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} •••••`;
  }
  return "+91 ••••• •••••";
}

/**
 * Security: Sanitizes user-supplied string inputs to neutralize XSS, HTML injection, and control characters
 */
export function sanitizeInput(input?: string | null): string {
  if (!input) return "";
  return String(input)
    .replace(/[<>]/g, "") // Strip HTML tag angle brackets
    .replace(/javascript:/gi, "") // Neutralize javascript pseudo-protocol
    .replace(/on\w+=/gi, "") // Strip DOM event handlers (onerror=, onclick=)
    .trim();
}

/**
 * Validates Indian 10-digit mobile number format
 */
export function isValidIndianMobile(phone?: string | null): boolean {
  if (!phone) return false;
  const digits = phone.replace(/\D/g, "").slice(-10);
  return /^[6-9]\d{9}$/.test(digits);
}

/**
 * Validates strict email address format
 */
export function isValidEmail(email?: string | null): boolean {
  if (!email) return false;
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email.trim());
}

/**
 * Formats a verified date for property verification badges (e.g. "Verified 12 Aug 2026", "Verified Today", "Verified 2 days ago")
 */
export function formatVerifiedDate(dateStr?: string | null): string {
  if (!dateStr) return "Verified";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "Verified";
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return "Verified Today";
    if (diffDays === 1) return "Verified Yesterday";
    if (diffDays < 7 && diffDays > 1) return `Verified ${diffDays}d ago`;
    return `Verified on ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
  } catch {
    return "Verified";
  }
}

/**
 * Formats a phone number cleanly as +91 XXXXXXXXXX without duplicate country codes
 */
export function formatPhoneNumber(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return phone;
  const clean10 = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.slice(-10);
  return `+91 ${clean10}`;
}

/**
 * Formats 24hr time (e.g. "09:00", "20:30") to 12hr format (e.g. "9:00 AM", "8:30 PM")
 */
export function formatTime12Hr(timeStr?: string | null): string {
  if (!timeStr) return "";
  const parts = timeStr.split(":");
  if (parts.length < 2) return timeStr;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1].padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12; // 0 becomes 12
  return `${hours}:${minutes} ${ampm}`;
}

/**
 * Checks if current time in IST is within the landlord's contact hours
 */
export function isWithinContactHours(
  startStr?: string | null,
  endStr?: string | null
): { isWithin: boolean; currentIST: string; startFormatted: string; endFormatted: string } {
  const start = startStr || "09:00";
  const end = endStr || "20:30";

  // Calculate current IST (UTC + 5:30)
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const istTime = new Date(utc + 3600000 * 5.5);
  const currentMinutes = istTime.getHours() * 60 + istTime.getMinutes();

  const [startH, startM] = start.split(":").map((v) => parseInt(v, 10) || 0);
  const [endH, endM] = end.split(":").map((v) => parseInt(v, 10) || 0);

  const startMin = startH * 60 + startM;
  const endMin = endH * 60 + endM;

  let isWithin = true;
  if (startMin <= endMin) {
    isWithin = currentMinutes >= startMin && currentMinutes <= endMin;
  } else {
    // Crosses midnight
    isWithin = currentMinutes >= startMin || currentMinutes <= endMin;
  }

  return {
    isWithin,
    currentIST: istTime.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }),
    startFormatted: formatTime12Hr(start),
    endFormatted: formatTime12Hr(end),
  };
}


/**
 * Rewrite a stored photo URL so the CDN serves a version sized for the slot it
 * is rendered into, in whatever modern format the requesting browser accepts.
 *
 * Property photos are uploaded straight from a phone camera and stored at full
 * resolution, and `next.config.ts` runs with `images.unoptimized`, so a 3–4 MB
 * original was being pushed down to a 390px-wide card. Cloudinary can do the
 * resize and the AVIF/WebP negotiation at the edge from the same URL, so this
 * only has to inject the transformation segment.
 *
 * Anything that is not a Cloudinary delivery URL (Supabase Storage, a local
 * `/uploads/` path, an Unsplash placeholder) is returned untouched, and a URL
 * that already carries a transformation is left alone so an explicit one set
 * elsewhere always wins.
 */
export function cdnImage(url?: string | null, width?: number): string {
  if (!url) return "";
  const marker = "/image/upload/";
  if (!url.startsWith("https://res.cloudinary.com/") || !url.includes(marker)) {
    return url;
  }
  const idx = url.indexOf(marker);
  const prefix = url.slice(0, idx + marker.length);
  const rest = url.slice(idx + marker.length);
  const firstSegment = rest.split("/", 1)[0];
  // A leading `v1234567890` is the asset version, not a transformation, and has
  // to stay where it is. Anything else shaped like `f_auto,q_auto` means a
  // rendition was already requested for this URL, so leave it alone.
  const isVersion = /^v\d+$/.test(firstSegment);
  const hasTransform = !isVersion && /(^|,)[a-z]{1,3}_/.test(firstSegment);
  if (hasTransform) return url;
  const transforms = ["f_auto", "q_auto"];
  if (width) transforms.push(`w_${width}`, "c_limit");
  return `${prefix}${transforms.join(",")}/${rest}`;
}

/**
 * Rebuilds the complete address the owner saved with the listing, from the
 * location fields already captured at submission time.
 *
 * The street line (`address`) holds the flat/building/street detail the owner
 * typed, while locality, city, state and PIN are stored separately, so showing
 * any one of them alone loses most of the address. Blank parts are skipped, and
 * a part the street line already spells out (owners often end it with
 * "..., Mansarovar, Jaipur") is not repeated.
 */
export function formatFullAddress(property: {
  address?: string | null;
  locality?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
}): string {
  const parts: (string | null | undefined)[] = [
    property.address,
    property.locality,
    property.city,
    property.state,
    property.pincode,
  ];

  const out: string[] = [];
  for (const raw of parts) {
    const value = typeof raw === "string" ? raw.trim().replace(/[,\s]+$/, "") : "";
    if (!value) continue;
    const soFar = out.join(", ").toLowerCase();
    if (soFar.includes(value.toLowerCase())) continue;
    out.push(value);
  }

  return out.join(", ");
}
