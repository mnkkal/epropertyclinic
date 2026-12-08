"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  Search,
  MapPin,
  Home,
  ArrowRight,
  X,
  TrendingUp,
} from "lucide-react";
import { JAIPUR_LOCALITIES, formatPrice } from "@/lib/utils";
import { Property } from "@/types";

interface SearchSuggestion {
  type: "locality" | "property" | "filter";
  title: string;
  subtitle?: string;
  locality?: string;
  bhk?: string;
  price?: number;
  propertyId?: string;
  image?: string;
}

interface SearchAutocompleteProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
}

// One in-flight request per page, shared by every SearchAutocomplete on it.
let allPropertiesPromise: Promise<Property[]> | null = null;

function loadAllProperties(): Promise<Property[]> {
  if (!allPropertiesPromise) {
    allPropertiesPromise = fetch("/api/properties")
      .then((res) => res.json())
      .then((data: { properties?: Property[] }) => data.properties ?? [])
      .catch((err) => {
        console.error("Failed to load properties for suggestions:", err);
        // Let a later focus retry rather than caching the failure forever.
        allPropertiesPromise = null;
        return [];
      });
  }
  return allPropertiesPromise;
}

export default function SearchAutocomplete({
  value,
  onChange,
  onSubmit,
  placeholder = "Search locality, BHK, or landmark in Nagpur...",
  className = "",
  inputClassName = "",
  autoFocus = false,
}: SearchAutocompleteProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [properties, setProperties] = useState<Property[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Suggestions are only ever rendered once the box has focus, so the catalogue
  // is fetched on first focus rather than on mount. It used to load on mount in
  // every instance of this component, which meant the homepage pulled the whole
  // property list twice on load — once here and once for its listing grid — and
  // the search page pulled it again alongside its own query, all before the
  // visitor had typed a character. `loadAllProperties` memoises the request, so
  // several boxes on one page still share a single round trip.
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    loadAllProperties().then((list) => {
      if (!cancelled) setProperties(list);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Compute Suggestions
  const suggestions: SearchSuggestion[] = [];
  const cleanQuery = value.trim().toLowerCase();

  if (cleanQuery.length > 0) {
    // 1. Matching Localities
    const matchedLocalities = JAIPUR_LOCALITIES.filter((loc) =>
      loc.toLowerCase().includes(cleanQuery)
    );

    matchedLocalities.slice(0, 4).forEach((loc) => {
      const count = properties.filter(
        (p) => p.locality.toLowerCase() === loc.toLowerCase()
      ).length;
      suggestions.push({
        type: "locality",
        title: loc,
        subtitle: count > 0 ? `${count} verified listing${count > 1 ? "s" : ""} available` : "Popular Pink City Area",
        locality: loc,
      });
    });

    // 2. Smart BHK & Category Matchers
    if (cleanQuery.includes("1") || cleanQuery.includes("studio")) {
      suggestions.push({
        type: "filter",
        title: "1 BHK / Studio Flats in Nagpur",
        subtitle: "Affordable bachelors & couple friendly homes",
        bhk: "1",
      });
    }
    if (cleanQuery.includes("2")) {
      suggestions.push({
        type: "filter",
        title: "2 BHK Family Apartments in Nagpur",
        subtitle: "Most searched family homes in Pink City",
        bhk: "2",
      });
    }
    if (cleanQuery.includes("3") || cleanQuery.includes("villa")) {
      suggestions.push({
        type: "filter",
        title: "3 BHK & Luxury Villas in Nagpur",
        subtitle: "Spacious homes in Vaishali Nagar, Jagatpura & C-Scheme",
        bhk: "3",
      });
    }

    // 3. Matching Real Listings
    const matchedProps = properties.filter(
      (p) =>
        p.title.toLowerCase().includes(cleanQuery) ||
        p.locality.toLowerCase().includes(cleanQuery) ||
        (p.propertyType && p.propertyType.toLowerCase().includes(cleanQuery))
    );

    matchedProps.slice(0, 4).forEach((p) => {
      suggestions.push({
        type: "property",
        title: p.title,
        subtitle: `${p.bhkLabel || `${p.bhk} BHK`} · ${p.locality}, Nagpur`,
        locality: p.locality,
        price: p.rent,
        propertyId: p.id,
        image: p.images && p.images[0] ? p.images[0] : undefined,
      });
    });
  } else {
    // Default / Trending Suggestions when input is focused with empty query
    const topLocalities = ["Vaishali Nagar", "Mansarovar", "Jagatpura", "C-Scheme", "Malviya Nagar"];
    topLocalities.forEach((loc) => {
      const count = properties.filter((p) => p.locality.toLowerCase() === loc.toLowerCase()).length;
      suggestions.push({
        type: "locality",
        title: loc,
        subtitle: count > 0 ? `${count} active homes` : "Nagpur Prime Hub",
        locality: loc,
      });
    });
  }

  // Handle Suggestion Click
  const handleSelectSuggestion = (s: SearchSuggestion) => {
    setIsOpen(false);
    setSelectedIndex(-1);
    if (s.type === "property" && s.propertyId) {
      router.push(`/property/${s.propertyId}`);
    } else if (s.type === "locality" && s.locality) {
      onChange(s.locality);
    } else if (s.type === "filter" && s.bhk) {
      onChange(s.title);
    } else {
      onChange(s.title);
    }
  };

  // Keyboard navigation (Arrow Up, Arrow Down, Enter, Escape)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) {
      if (e.key === "Enter" && onSubmit) {
        onSubmit();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
        handleSelectSuggestion(suggestions[selectedIndex]);
      } else if (onSubmit) {
        setIsOpen(false);
        onSubmit();
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative flex-1 w-full ${className}`}>
      {/* Search Input Container */}
      <div className="flex items-center gap-2.5 w-full">
        <MapPin size={18} className="text-[#51A7B0] flex-shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={`w-full bg-transparent text-xs sm:text-sm font-bold outline-none placeholder:text-[#616D6E] placeholder:font-normal text-[#262A2B] ${inputClassName}`}
        />
        {value.trim().length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            className="p-1 rounded-full text-[#616D6E] hover:text-[#262A2B] hover:bg-[#EFF7F8] transition flex-shrink-0"
            title="Clear search"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* ── REAL-TIME AUTOCOMPLETE SUGGESTIONS POPUP (Google Search Style) ── */}
      {isOpen && suggestions.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-3 bg-white/95 backdrop-blur-xl border-2 border-[#CCE2E5] rounded-3xl shadow-2xl z-50 overflow-hidden text-left animate-in fade-in slide-in-from-top-2 duration-200 divide-y divide-[#EFF7F8]">
          {/* Header Tag */}
          <div className="px-4 py-2 bg-[#EFF7F8]/90 flex items-center justify-between text-[11px] font-extrabold text-[#616D6E]">
            <span className="flex items-center gap-1">
              {cleanQuery ? (
                <>
                  <Search size={12} className="text-[#51A7B0]" /> Matching in Nagpur
                </>
              ) : (
                <>
                  <TrendingUp size={12} className="text-[#51A7B0]" /> Popular Searches in Nagpur
                </>
              )}
            </span>
            <span className="text-[10px] text-[#A68F83]">Press ↑ ↓ to navigate</span>
          </div>

          {/* Suggestions List */}
          <div className="max-h-72 overflow-y-auto py-1 divide-y divide-[#EFF7F8]/50">
            {suggestions.map((s, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={`${s.type}-${s.title}-${idx}`}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => handleSelectSuggestion(s)}
                  className={`px-4 py-3 cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                    isSelected ? "bg-[#EAF6F7] text-[#2B6E76]" : "hover:bg-[#EFF7F8] text-[#262A2B]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Icon or Thumbnail */}
                    {s.type === "property" && s.image ? (
                      <div className="w-10 h-10 rounded-xl overflow-hidden relative flex-shrink-0 border border-[#CCE2E5] bg-slate-100">
                        <Image src={s.image} alt={s.title} fill className="object-cover" />
                      </div>
                    ) : s.type === "locality" ? (
                      <div className="w-9 h-9 rounded-xl bg-[#EFF7F8] border border-[#CCE2E5] text-[#51A7B0] flex items-center justify-center flex-shrink-0">
                        <MapPin size={16} />
                      </div>
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-[#EAF6F7] border border-[#A8D6DB] text-[#343434] flex items-center justify-center flex-shrink-0">
                        <Home size={16} />
                      </div>
                    )}

                    {/* Text Title & Subtitle */}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold truncate leading-snug">
                        {s.title}
                      </p>
                      {s.subtitle && (
                        <p className="text-[11px] text-[#616D6E] truncate mt-0.5 font-medium">
                          {s.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right Price Tag or Arrow */}
                  {s.price ? (
                    <div className="text-right flex-shrink-0">
                      <span className="text-xs font-black text-[#343434] block">
                        {formatPrice(s.price)}
                      </span>
                      <span className="text-[9px] text-[#616D6E] font-bold">/month</span>
                    </div>
                  ) : (
                    <ArrowRight
                      size={14}
                      className={`text-[#A68F83] flex-shrink-0 transition-transform ${
                        isSelected ? "translate-x-1 text-[#51A7B0]" : ""
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
