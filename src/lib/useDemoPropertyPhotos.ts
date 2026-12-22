"use client";

import { useEffect, useState } from "react";

const homeViews = ["exterior", "living-room", "bedroom", "kitchen", "bathroom"];

function gallery(folder: string, photos: string[]) {
  return photos.map((photo) => `/demo/property-photos/${folder}/${photo}.webp`);
}

const apartments = ["apartment", "premium-apartment", "contemporary-apartment"]
  .map((folder) => gallery(folder, homeViews));
const house = gallery("house", homeViews);
const singleRoom = gallery("room", ["private-bedroom", "lounge", "kitchenette", "bathroom", "exterior"]);
const studio = ["/demo/property-photos/apartment/studio.webp", ...singleRoom.slice(2)];
const coLiving = gallery("room", ["shared-bedroom", "lounge", "kitchenette", "bathroom", "exterior"]);
const plot = gallery("plot", ["access-road", "marked-lot", "entrance"]);
const commercial = gallery("commercial", ["exterior", "reception", "showroom"]);

export function demoPropertyPhotos(category: string, id: string) {
  switch (category) {
    case "Plots & Layouts":
      return plot;
    case "Commercial":
      return commercial;
    case "Independent House":
    case "Villa":
    case "Duplex":
      return house;
    case "Single Room":
      return singleRoom;
    case "Studio Apartment":
    case "1 RK / Studio":
      return studio;
    case "PG / Co-living":
      return coLiving;
    default: {
      const variant = Array.from(id).reduce((sum, character) => sum + character.charCodeAt(0), 0);
      return apartments[variant % apartments.length];
    }
  }
}

export function useDemoPropertyPhotos(category: string, id: string) {
  const [isLocalDemo, setIsLocalDemo] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const host = window.location.hostname;
    const loopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
    setIsLocalDemo(loopback && process.env.NEXT_PUBLIC_PROPERTY_DEMO_PHOTOS === "true");
  }, []);

  return isLocalDemo ? demoPropertyPhotos(category, id) : null;
}
