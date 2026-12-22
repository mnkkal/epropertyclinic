import crypto from "node:crypto";
import { getDb } from "@/lib/db/client";
import { sql } from "drizzle-orm";
import { BUSINESS_PHONE_DISPLAY } from "@/lib/site";

const DEFAULT_SCHEME_IMAGE = "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=900&q=80&auto=format&fit=crop";

const SITE_VISIT_ANSWER = `Click Enquire on WhatsApp or call Property Clinic Nagpur at ${BUSINESS_PHONE_DISPLAY} for an instant site visit.`;

export interface SaleSchemeFaq {
  q: string;
  a: string;
}

export interface SaleSchemeRecord {
  id: string;
  slug: string;
  title: string;
  category: "Flats & Apartments" | "Plots & Layouts" | "Commercial" | "Independent House";
  locality: string;
  address?: string;
  config: string;
  priceLabel: string;
  status: string;
  reraId?: string;
  highlights: string[];
  image: string;
  images: string[];
  videoUrl?: string;
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
  aeoFaqs?: SaleSchemeFaq[];
  geoHighlights?: string;
  createdAt?: string;
}

export function slugifyScheme(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export const DEFAULT_NAGPUR_SCHEMES: SaleSchemeRecord[] = [
  {
    id: "pc-nag-01",
    slug: "ambazari-crest-residences-south-ambazari-road-nagpur",
    title: "Ambazari Crest Residences",
    category: "Flats & Apartments",
    locality: "South Ambazari Road, Nagpur",
    address: "South Ambazari Road, near Ambazari Lake, Nagpur 440022",
    config: "2 & 3 BHK Luxury Flats · 1,180 – 1,680 sq.ft.",
    priceLabel: "₹68 Lakhs onwards",
    status: "Ready Possession",
    reraId: "MahaRERA Registered",
    highlights: ["RERA Approved", "Covered Parking", "Near Ambazari Lake & Metro"],
    image:
      "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=900&q=80&auto=format&fit=crop",
    images: [
      "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=900&q=80&auto=format&fit=crop",
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900&q=80&auto=format&fit=crop",
    ],
    description:
      "Ready-to-move 2 & 3 BHK residential flats on South Ambazari Road, Nagpur with lift, covered parking, and quick connectivity to VNIT, Dharampeth, and Nagpur Metro.",
    geoHighlights:
      "Located on South Ambazari Road (PIN 440022), 5 mins from Ambazari Lake, VNIT Nagpur, Bajaj Nagar, and Subhash Nagar Metro Station.",
    aeoFaqs: [
      {
        q: "What configurations are available at Ambazari Crest Residences, Nagpur?",
        a: "2 & 3 BHK flats ranging from 1,180 to 1,680 sq.ft. are available with ready possession starting at ₹68 Lakhs.",
      },
      {
        q: "How can I schedule a site visit on South Ambazari Road?",
        a: SITE_VISIT_ANSWER,
      },
    ],
  },
  {
    id: "pc-nag-02",
    slug: "dharampeth-signature-floors-nagpur",
    title: "Dharampeth Signature Floors",
    category: "Flats & Apartments",
    locality: "Dharampeth, Nagpur",
    address: "West High Court Road, Dharampeth, Nagpur 440010",
    config: "3 & 4 BHK Boutique Apartments · 1,750 – 2,350 sq.ft.",
    priceLabel: "₹1.25 Cr onwards",
    status: "New Scheme",
    reraId: "MahaRERA Approved",
    highlights: ["Prime West Nagpur", "Lift & Power Backup", "Clear Title"],
    image:
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=900&q=80&auto=format&fit=crop",
    images: [
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=900&q=80&auto=format&fit=crop",
    ],
    description:
      "Low-density 3 & 4 BHK boutique residences in Dharampeth, West Nagpur with premium fittings, automatic lift, power backup, and clear title documentation.",
    geoHighlights:
      "Heart of Dharampeth (PIN 440010), walking distance to Law College Square, Shankar Nagar, top schools, and hospitals.",
  },
  {
    id: "pc-nag-03",
    slug: "wardha-road-mihan-greens-plots-nagpur",
    title: "Wardha Road MIHAN Greens",
    category: "Plots & Layouts",
    locality: "Wardha Road / MIHAN, Nagpur",
    address: "Near Jamtha / MIHAN Flyover, Wardha Road, Nagpur 441108",
    config: "NMRDA Sanctioned Plots · 1,200 – 2,400 sq.ft.",
    priceLabel: "₹32 Lakhs onwards",
    status: "NMRDA + RL",
    reraId: "NMRDA & RL Sanctioned",
    highlights: ["RL Sanctioned", "Cement Roads & Drainage", "Near AIIMS & MIHAN"],
    image:
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=900&q=80&auto=format&fit=crop",
    images: [
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=900&q=80&auto=format&fit=crop",
    ],
    description:
      "NMRDA & RL sanctioned residential plots near MIHAN and AIIMS Nagpur on Wardha Road with concrete internal roads, underground drainage, and bank loan eligibility.",
    geoHighlights:
      "Direct access from Wardha Road NH-44, 10 mins from Dr. Babasaheb Ambedkar International Airport, AIIMS Nagpur, and TCS/Infosys MIHAN SEZ.",
  },
  {
    id: "pc-nag-04",
    slug: "besa-beltarodi-skyview-scheme-nagpur",
    title: "Besa – Beltarodi Skyview Scheme",
    category: "Flats & Apartments",
    locality: "Besa – Beltarodi, Nagpur",
    address: "Besa – Beltarodi Road, South Nagpur 440034",
    config: "2 & 3 BHK Modern Flats · 1,050 – 1,480 sq.ft.",
    priceLabel: "₹46 Lakhs onwards",
    status: "Under Construction",
    highlights: ["Clubhouse & Garden", "Bank Loan Approved", "Growing South Nagpur Hub"],
    image:
      "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=900&q=80&auto=format&fit=crop",
    images: [
      "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=900&q=80&auto=format&fit=crop",
    ],
    description:
      "Modern 2 & 3 BHK gated apartment scheme in Besa–Beltarodi, Nagpur featuring landscaped gardens, clubhouse, children's play area, and major bank loan approvals.",
    geoHighlights:
      "Situated in South Nagpur's Besa–Beltarodi corridor with easy access to Manish Nagar, Wardha Road, and Airport South Metro.",
  },
  {
    id: "pc-nag-05",
    slug: "ramdaspeth-medical-business-square-nagpur",
    title: "Ramdaspeth Medical & Business Square",
    category: "Commercial",
    locality: "Ramdaspeth / Sitabuldi, Nagpur",
    address: "Central Bazar Road, Ramdaspeth, Nagpur 440010",
    config: "Clinics, Offices & Showrooms · 450 – 1,800 sq.ft.",
    priceLabel: "₹55 Lakhs onwards",
    status: "Ready to Move",
    highlights: ["High Footfall Frontage", "Clinic & Office Ready", "Dedicated Parking"],
    image:
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=900&q=80&auto=format&fit=crop",
    images: [
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=900&q=80&auto=format&fit=crop",
    ],
    description:
      "Prime commercial units ideal for clinics, diagnostic centers, corporate offices, and showrooms in Ramdaspeth & Sitabuldi, Central Nagpur.",
    geoHighlights:
      "Located in Ramdaspeth medical hub (PIN 440010), 3 mins from Lokmat Square, Sitabuldi Metro Interchange, and Dhantoli.",
  },
  {
    id: "pc-nag-06",
    slug: "bajaj-nagar-laxmi-nagar-corner-enclave-nagpur",
    title: "Bajaj Nagar & Laxmi Nagar Corner Enclave",
    category: "Flats & Apartments",
    locality: "Bajaj Nagar, Nagpur",
    address: "Near VNIT Main Gate, Bajaj Nagar, Nagpur 440010",
    config: "2 & 3 BHK Resale & New Flats · 1,100 – 1,550 sq.ft.",
    priceLabel: "₹62 Lakhs onwards",
    status: "Verified Resale / New",
    highlights: ["Walkable to VNIT & Schools", "Clear Ownership", "Immediate Registry"],
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900&q=80&auto=format&fit=crop",
    images: [
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900&q=80&auto=format&fit=crop",
    ],
    description:
      "Curated 2 & 3 BHK new and verified resale flats near Bajaj Nagar & Laxmi Nagar, Nagpur with immediate registry and clear title.",
    geoHighlights:
      "Steps from VNIT Campus, Laxmi Nagar Square, South Ambazari Road, and Metro feeder routes.",
  },
];

async function ensureSaleSchemesTable() {
  const db = await getDb();
  await db.execute(sql`CREATE SCHEMA IF NOT EXISTS app`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS app.sale_schemes (
      id TEXT PRIMARY KEY,
      slug TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      locality TEXT NOT NULL,
      address TEXT DEFAULT '',
      config TEXT NOT NULL,
      price_label TEXT NOT NULL,
      status TEXT NOT NULL,
      rera_id TEXT DEFAULT '',
      highlights TEXT NOT NULL DEFAULT '[]',
      image_url TEXT NOT NULL,
      images TEXT NOT NULL DEFAULT '[]',
      video_url TEXT DEFAULT '',
      description TEXT DEFAULT '',
      seo_title TEXT DEFAULT '',
      seo_description TEXT DEFAULT '',
      aeo_faqs TEXT NOT NULL DEFAULT '[]',
      geo_highlights TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Safe column additions if table already existed from earlier schema
  const alterStatements = [
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS slug TEXT`,
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS address TEXT DEFAULT ''`,
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS rera_id TEXT DEFAULT ''`,
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS images TEXT NOT NULL DEFAULT '[]'`,
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS video_url TEXT DEFAULT ''`,
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS seo_title TEXT DEFAULT ''`,
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS seo_description TEXT DEFAULT ''`,
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS aeo_faqs TEXT NOT NULL DEFAULT '[]'`,
    sql`ALTER TABLE app.sale_schemes ADD COLUMN IF NOT EXISTS geo_highlights TEXT DEFAULT ''`,
  ];
  for (const stmt of alterStatements) {
    await db.execute(stmt);
  }

  const countRes = await db.execute(sql`SELECT COUNT(*)::int AS cnt FROM app.sale_schemes`);
  const count = Number(countRes.rows?.[0]?.cnt || 0);
  if (count === 0) {
    for (const s of DEFAULT_NAGPUR_SCHEMES) {
      await db.execute(sql`
        INSERT INTO app.sale_schemes (
          id, slug, title, category, locality, address, config, price_label, status, rera_id,
          highlights, image_url, images, video_url, description, seo_title, seo_description, aeo_faqs, geo_highlights
        )
        VALUES (
          ${s.id},
          ${s.slug},
          ${s.title},
          ${s.category},
          ${s.locality},
          ${s.address || ""},
          ${s.config},
          ${s.priceLabel},
          ${s.status},
          ${s.reraId || ""},
          ${JSON.stringify(s.highlights)},
          ${s.image},
          ${JSON.stringify(s.images)},
          ${s.videoUrl || ""},
          ${s.description || ""},
          ${s.seoTitle || ""},
          ${s.seoDescription || ""},
          ${JSON.stringify(s.aeoFaqs || [])},
          ${s.geoHighlights || ""}
        )
        ON CONFLICT (id) DO NOTHING
      `);
    }
  } else {
    // Backfill slug/media/SEO fields for rows seeded before schema upgrade
    for (const s of DEFAULT_NAGPUR_SCHEMES) {
      await db.execute(sql`
        UPDATE app.sale_schemes
        SET
          slug = COALESCE(NULLIF(slug, ''), ${s.slug}),
          address = COALESCE(NULLIF(address, ''), ${s.address || ""}),
          rera_id = COALESCE(NULLIF(rera_id, ''), ${s.reraId || ""}),
          description = COALESCE(NULLIF(description, ''), ${s.description || ""}),
          geo_highlights = COALESCE(NULLIF(geo_highlights, ''), ${s.geoHighlights || ""})
        WHERE id = ${s.id}
      `);
    }
  }
  return db;
}

function safeJsonArray<T>(raw: unknown): T[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapRow(row: any): SaleSchemeRecord {
  const highlights = safeJsonArray<string>(row.highlights).map(String);
  const images = safeJsonArray<string>(row.images).map(String).filter(Boolean);
  const primaryImage = row.image_url || images[0] || "";
  const mergedImages = images.length > 0 ? images : primaryImage ? [primaryImage] : [];
  const aeoFaqs = safeJsonArray<SaleSchemeFaq>(row.aeo_faqs);
  // Older seeded databases may still contain the original company contact in this FAQ.
  if (row.id === "pc-nag-01") {
    for (const faq of aeoFaqs) {
      if (faq?.a === "Click Enquire on WhatsApp or call Property Clinic Nagpur at +91 93255 86151 for an instant site visit.") {
        faq.a = SITE_VISIT_ANSWER;
      }
    }
  }

  return {
    id: row.id,
    slug: row.slug || slugifyScheme(`${row.title}-${row.locality}`) || row.id,
    title: row.title,
    category: row.category,
    locality: row.locality,
    address: row.address || "",
    config: row.config,
    priceLabel: row.price_label,
    status: row.status,
    reraId: row.rera_id || "",
    highlights,
    image: primaryImage,
    images: mergedImages,
    videoUrl: row.video_url || "",
    description: row.description || "",
    seoTitle: row.seo_title || "",
    seoDescription: row.seo_description || "",
    aeoFaqs,
    geoHighlights: row.geo_highlights || "",
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
  };
}

export async function listSaleSchemes(): Promise<SaleSchemeRecord[]> {
  try {
    const db = await ensureSaleSchemesTable();
    const res = await db.execute(
      sql`SELECT * FROM app.sale_schemes ORDER BY created_at DESC`
    );
    return (res.rows || []).map(mapRow);
  } catch {
    return DEFAULT_NAGPUR_SCHEMES;
  }
}

export async function getSaleSchemeBySlugOrId(slugOrId: string): Promise<SaleSchemeRecord | null> {
  const clean = decodeURIComponent(slugOrId).trim();
  if (!clean) return null;
  try {
    const db = await ensureSaleSchemesTable();
    const res = await db.execute(
      sql`SELECT * FROM app.sale_schemes WHERE slug = ${clean} OR id = ${clean} LIMIT 1`
    );
    if (res.rows && res.rows.length > 0) {
      return mapRow(res.rows[0]);
    }
    const all = await listSaleSchemes();
    const computedMatch = all.find(
      (s) =>
        s.slug === clean ||
        s.id === clean ||
        slugifyScheme(`${s.title}-${s.locality}`) === clean
    );
    if (computedMatch) return computedMatch;
  } catch {
    // fallback below
  }
  return (
    DEFAULT_NAGPUR_SCHEMES.find(
      (s) =>
        s.slug === clean ||
        s.id === clean ||
        slugifyScheme(`${s.title}-${s.locality}`) === clean
    ) || null
  );
}

export async function createSaleScheme(input: Record<string, unknown>): Promise<SaleSchemeRecord> {
  const title = String(input.title || "").trim();
  const category = String(input.category || "Flats & Apartments").trim() as SaleSchemeRecord["category"];
  const locality = String(input.locality || "Nagpur").trim();
  const address = String(input.address || "").trim();
  const config = String(input.config || "").trim();
  const priceLabel = String(input.priceLabel || "").trim();
  const status = String(input.status || "New Scheme").trim();
  const reraId = String(input.reraId || "").trim();
  const videoUrl = String(input.videoUrl || "").trim();
  const description = String(input.description || "").trim();
  const seoTitle = String(input.seoTitle || "").trim();
  const seoDescription = String(input.seoDescription || "").trim();
  const geoHighlights = String(input.geoHighlights || "").trim();

  const rawImages = Array.isArray(input.images)
    ? input.images.map((u) => String(u).trim()).filter(Boolean)
    : [];
  const singleImage = String(input.image || "").trim();
  const images =
    rawImages.length > 0
      ? rawImages
      : [
          singleImage || DEFAULT_SCHEME_IMAGE,
        ];
  const primaryImage = images[0];

  const highlights: string[] = Array.isArray(input.highlights)
    ? input.highlights.map((h) => String(h).trim()).filter(Boolean)
    : String(input.highlights || "")
        .split(",")
        .map((h) => h.trim())
        .filter(Boolean);

  const aeoFaqs: SaleSchemeFaq[] = Array.isArray(input.aeoFaqs)
    ? input.aeoFaqs
        .filter((f: any) => f && String(f.q || "").trim() && String(f.a || "").trim())
        .map((f: any) => ({ q: String(f.q).trim(), a: String(f.a).trim() }))
    : [];

  const id = `pc-nag-${crypto.randomBytes(4).toString("hex")}`;
  const baseSlug = slugifyScheme(String(input.slug || `${title}-${locality}`)) || id;
  const slug = `${baseSlug}-${id.slice(-4)}`;

  const db = await ensureSaleSchemesTable();
  await db.execute(sql`
    INSERT INTO app.sale_schemes (
      id, slug, title, category, locality, address, config, price_label, status, rera_id,
      highlights, image_url, images, video_url, description, seo_title, seo_description, aeo_faqs, geo_highlights
    )
    VALUES (
      ${id},
      ${slug},
      ${title},
      ${category},
      ${locality},
      ${address},
      ${config},
      ${priceLabel},
      ${status},
      ${reraId},
      ${JSON.stringify(highlights)},
      ${primaryImage},
      ${JSON.stringify(images)},
      ${videoUrl},
      ${description},
      ${seoTitle},
      ${seoDescription},
      ${JSON.stringify(aeoFaqs)},
      ${geoHighlights}
    )
  `);

  return {
    id,
    slug,
    title,
    category,
    locality,
    address,
    config,
    priceLabel,
    status,
    reraId,
    highlights,
    image: primaryImage,
    images,
    videoUrl,
    description,
    seoTitle,
    seoDescription,
    aeoFaqs,
    geoHighlights,
    createdAt: new Date().toISOString(),
  };
}

export async function updateSaleScheme(id: string, input: Record<string, unknown>): Promise<SaleSchemeRecord | null> {
  const existing = await getSaleSchemeBySlugOrId(id);
  if (!existing) return null;

  const title = String(input.title ?? existing.title).trim();
  const category = String(input.category ?? existing.category).trim() as SaleSchemeRecord["category"];
  const locality = String(input.locality ?? existing.locality).trim();
  const address = String(input.address ?? existing.address ?? "").trim();
  const config = String(input.config ?? existing.config).trim();
  const priceLabel = String(input.priceLabel ?? existing.priceLabel).trim();
  const status = String(input.status ?? existing.status).trim();
  const reraId = String(input.reraId ?? existing.reraId ?? "").trim();
  const videoUrl = String(input.videoUrl ?? existing.videoUrl ?? "").trim();
  const description = String(input.description ?? existing.description ?? "").trim();
  const seoTitle = String(input.seoTitle ?? existing.seoTitle ?? "").trim();
  const seoDescription = String(input.seoDescription ?? existing.seoDescription ?? "").trim();
  const geoHighlights = String(input.geoHighlights ?? existing.geoHighlights ?? "").trim();
  const slug = slugifyScheme(String(input.slug ?? existing.slug)) || existing.slug;

  const rawImages = Array.isArray(input.images)
    ? input.images.map((u) => String(u).trim()).filter(Boolean)
    : existing.images;
  const singleImage = typeof input.image === "string" && input.image.trim() ? input.image.trim() : "";
  const images = Array.isArray(input.images)
    ? rawImages.length ? rawImages : [singleImage || DEFAULT_SCHEME_IMAGE]
    : singleImage ? [singleImage] : existing.images;
  const primaryImage = images[0] || DEFAULT_SCHEME_IMAGE;

  const highlights: string[] =
    input.highlights !== undefined
      ? Array.isArray(input.highlights)
        ? input.highlights.map((h) => String(h).trim()).filter(Boolean)
        : String(input.highlights || "")
            .split(",")
            .map((h) => h.trim())
            .filter(Boolean)
      : existing.highlights;

  const aeoFaqs: SaleSchemeFaq[] =
    input.aeoFaqs !== undefined && Array.isArray(input.aeoFaqs)
      ? input.aeoFaqs
          .filter((f: any) => f && String(f.q || "").trim() && String(f.a || "").trim())
          .map((f: any) => ({ q: String(f.q).trim(), a: String(f.a).trim() }))
      : existing.aeoFaqs || [];

  const db = await ensureSaleSchemesTable();
  await db.execute(sql`
    UPDATE app.sale_schemes
    SET
      slug = ${slug},
      title = ${title},
      category = ${category},
      locality = ${locality},
      address = ${address},
      config = ${config},
      price_label = ${priceLabel},
      status = ${status},
      rera_id = ${reraId},
      highlights = ${JSON.stringify(highlights)},
      image_url = ${primaryImage},
      images = ${JSON.stringify(images)},
      video_url = ${videoUrl},
      description = ${description},
      seo_title = ${seoTitle},
      seo_description = ${seoDescription},
      aeo_faqs = ${JSON.stringify(aeoFaqs)},
      geo_highlights = ${geoHighlights}
    WHERE id = ${existing.id}
  `);

  return {
    ...existing,
    slug,
    title,
    category,
    locality,
    address,
    config,
    priceLabel,
    status,
    reraId,
    highlights,
    image: primaryImage,
    images,
    videoUrl,
    description,
    seoTitle,
    seoDescription,
    aeoFaqs,
    geoHighlights,
  };
}

export async function deleteSaleScheme(id: string): Promise<void> {
  const db = await ensureSaleSchemesTable();
  await db.execute(sql`DELETE FROM app.sale_schemes WHERE id = ${id}`);
}
