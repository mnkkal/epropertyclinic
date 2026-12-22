import { Suspense } from "react";
import RelatedPropertyVideos from "@/components/RelatedPropertyVideos";
import { isPropertyPubliclyVisible } from "@/lib/property-privacy";
import { db } from "@/lib/server-db";
import PropertyDetailPage from "./PropertyDetailPage";

async function RentalPropertyVideos({ id }: { id: string }) {
  const property = await db.getPropertyById(id).catch(() => null);
  if (!property || !isPropertyPubliclyVisible(property)) return null;

  return (
    <RelatedPropertyVideos
      category={property.propertyType}
      locality={property.locality}
      city={property.city}
      purpose="rent"
    />
  );
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <PropertyDetailPage
      params={params}
      relatedVideos={
        <Suspense fallback={null}>
          <RentalPropertyVideos id={id} />
        </Suspense>
      }
    />
  );
}
