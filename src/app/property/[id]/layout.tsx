import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/site";
import { db } from "@/lib/server-db";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const property = await db.getPropertyById(id);

  if (!property || property.status !== "approved") {
    return {
      title: "Nagpur Rental Property | Property Clinic",
      description: "Explore verified rental homes in Nagpur, Maharashtra with 0% brokerage.",
      alternates: {
        canonical: absoluteUrl(`/property/${id}`),
      },
    };
  }

  const title = `${property.title} in ${property.locality}, Nagpur | Property Clinic`;
  const description = `Rent ₹${property.rent.toLocaleString("en-IN")}/mo. ${property.bhkLabel || `${property.bhk} BHK`} ${property.propertyType} in ${property.locality}, Nagpur. 0% Brokerage direct owner connection.`;
  const pageUrl = absoluteUrl(`/property/${id}`);
  const imageUrl =
    property.images && property.images.length > 0
      ? property.images[0]
      : absoluteUrl("/opengraph-image.png");

  return {
    title,
    description,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: "Property Clinic Nagpur",
      locale: "en_IN",
      type: "article",
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: property.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default function PropertyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
