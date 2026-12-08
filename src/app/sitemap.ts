import { MetadataRoute } from "next";
import { db } from "@/lib/server-db";
import { listSaleSchemes } from "@/lib/sale-schemes-store";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_URL;

  // 1. Static Core Landing Pages
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/findhome`,
      lastModified: new Date(),
      changeFrequency: "hourly",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/search`,
      lastModified: new Date(),
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/how-it-works`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  // 2. Dynamic Verified Property Detail Pages (Only approved listings)
  let propertyRoutes: MetadataRoute.Sitemap = [];
  try {
    await db.ensureLoaded(true);
    const properties = await db.getProperties(undefined, false);
    propertyRoutes = properties
      .filter((p) => p.status === "approved")
      .map((p) => ({
        url: `${baseUrl}/property/${p.id}`,
        lastModified: new Date(p.updatedAt || p.createdAt || Date.now()),
        changeFrequency: "daily",
        priority: 0.8,
      }));
  } catch (err) {
    console.error("[Sitemap] Failed to load property routes:", err);
  }

  // 3. Sale Property / Flat Scheme Landing Pages
  let schemeRoutes: MetadataRoute.Sitemap = [];
  try {
    const schemes = await listSaleSchemes();
    schemeRoutes = schemes.map((s) => ({
      url: `${baseUrl}/schemes/${s.slug}`,
      lastModified: new Date(s.createdAt || Date.now()),
      changeFrequency: "weekly",
      priority: 0.9,
    }));
  } catch {
    // non-fatal
  }

  return [...staticRoutes, ...schemeRoutes, ...propertyRoutes];
}
