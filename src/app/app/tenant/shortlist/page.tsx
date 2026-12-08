"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { Heart, Search, LogIn, Sparkles } from "lucide-react";
import PropertyCard from "@/components/PropertyCard";
import { Property } from "@/types";
import { useAuth } from "@/context/AuthContext";

export default function ShortlistPage() {
  const { user, favorites } = useAuth();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadFavorites() {
      setLoading(true);
      try {
        const res = await fetch("/api/properties?city=Nagpur");
        const data = await res.json();
        setProperties(data.properties || []);
      } catch (err) {
        console.error("Failed to load favorites:", err);
      } finally {
        setLoading(false);
      }
    }
    loadFavorites();
  }, []);

  // Filter properties in real time matching favorites list
  const savedProperties = useMemo(() => {
    return properties.filter((p) => favorites.includes(p.id));
  }, [properties, favorites]);

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Heart size={22} className="text-[#51A7B0] fill-[#51A7B0]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B]">Saved Nagpur Homes</h1>
          </div>
          <p className="text-xs text-[#485051] mt-1 font-medium">
            Compare your shortlisted verified Pink City homes and chat with landlords directly.
          </p>
        </div>
        <span className="text-xs font-black text-[#222626] bg-[#EAF6F7] px-3.5 py-1.5 rounded-full border border-[#A8D6DB]">
          {savedProperties.length} Shortlisted
        </span>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card-heritage h-80 animate-pulse bg-[#EFF7F8] rounded-3xl" />
          ))}
        </div>
      ) : savedProperties.length === 0 ? (
        <div className="card-heritage p-14 text-center bg-white border-2 border-dashed border-[#CCE2E5] max-w-md mx-auto my-8 rounded-3xl space-y-3 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center mx-auto text-2xl border border-[#B8DCE0]">
            <Heart size={26} className="text-[#51A7B0]" />
          </div>
          <h2 className="font-black text-[#262A2B] text-base">No saved properties yet</h2>
          <p className="text-xs text-[#485051] leading-relaxed max-w-xs mx-auto">
            Click the heart icon on any Nagpur property card while browsing to save your favourite homes.
          </p>
          <div className="pt-2">
            <Link href="/search" className="btn-terracotta text-xs py-2.5 px-5 inline-flex items-center gap-1.5 font-bold shadow">
              <Search size={15} /> Explore Nagpur Homes
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {savedProperties.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      )}
    </div>
  );
}
