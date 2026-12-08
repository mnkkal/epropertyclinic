import { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

const DISALLOWED_APP_ROUTES = [
  "/admin",
  "/admin/",
  "/api/",
  "/app/",
  "/app/landlord/",
  "/app/tenant/",
];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = SITE_URL;

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/search", "/property/", "/how-it-works", "/privacy", "/terms"],
        disallow: DISALLOWED_APP_ROUTES,
      },
      {
        userAgent: "Googlebot",
        allow: ["/", "/search", "/property/", "/how-it-works", "/privacy", "/terms"],
        disallow: DISALLOWED_APP_ROUTES,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
