"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Search,
  SlidersHorizontal,
  MapPin,
  RotateCcw,
} from "lucide-react";
import PropertyCard from "@/components/PropertyCard";
import SearchAutocomplete from "@/components/SearchAutocomplete";
import VassgoVerifiedBadge from "@/components/VassgoVerifiedBadge";
import { Property } from "@/types";
import { JAIPUR_LOCALITIES, PROPERTY_TYPES, AMENITY_LIST } from "@/lib/utils";

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Helper: parse raw BHK value (e.g. "2", "2 BHK", "0", "Single Room")
  const parseBhk = (val: string | null) => {
    if (!val) return "";
    const clean = val.trim().toLowerCase();
    if (clean === "0" || clean.includes("single") || clean.includes("room")) return "0";
    const m = clean.match(/\d+/);
    return m ? m[0] : "";
  };

  // Helper: parse budget / minPrice / maxPrice
  const parseBudget = (minRaw: string | null, maxRaw: string | null, budgetRaw: string | null) => {
    let min = minRaw?.trim() || "";
    let max = maxRaw?.trim() || "";
    if (!min && !max && budgetRaw) {
      const b = budgetRaw.trim().toLowerCase();
      if (b === "10000" || b.includes("under")) max = "10000";
      else if (b === "20000" || b.includes("10k-20k") || b.includes("10000-20000")) {
        min = "10000";
        max = "20000";
      } else if (b === "35000" || b.includes("20k-35k")) {
        min = "20000";
        max = "35000";
      } else if (b === "60000" || b.includes("35k-60k")) {
        min = "35000";
        max = "60000";
      } else if (b === "above60000" || b.includes("above")) {
        min = "60000";
      }
    }
    return { minPrice: min, maxPrice: max };
  };

  // URL query params initialization
  const initialRawQuery = searchParams.get("query") || "";
  const initialRawLocality = searchParams.get("locality") || "";
  const initialBhk = parseBhk(searchParams.get("bhk"));
  const { minPrice: initialMinPrice, maxPrice: initialMaxPrice } = parseBudget(
    searchParams.get("minPrice"),
    searchParams.get("maxPrice"),
    searchParams.get("budget")
  );

  // If query is an exact locality name, populate locality
  const matchedLocality = JAIPUR_LOCALITIES.find(
    (l) => l.toLowerCase() === initialRawQuery.trim().toLowerCase()
  );
  const resolvedLocality = initialRawLocality || matchedLocality || "";
  const resolvedQuery = matchedLocality ? "" : initialRawQuery;

  // State
  const [query, setQuery] = useState(resolvedQuery);
  const [locality, setLocality] = useState(resolvedLocality);
  const [propertyType, setPropertyType] = useState(searchParams.get("propertyType") || "");
  const [bhk, setBhk] = useState(initialBhk);
  const [bathrooms, setBathrooms] = useState(searchParams.get("bathrooms") || "");
  const [minPrice, setMinPrice] = useState(initialMinPrice);
  const [maxPrice, setMaxPrice] = useState(initialMaxPrice);
  const [furnishing, setFurnishing] = useState(searchParams.get("furnishing") || "");
  const [parking, setParking] = useState(searchParams.get("parking") || "");
  const [verifiedOnly, setVerifiedOnly] = useState(searchParams.get("verifiedOnly") === "true");
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>(
    searchParams.get("amenities") ? searchParams.get("amenities")!.split(",").map((a) => a.trim()) : []
  );
  const [sortBy, setSortBy] = useState(searchParams.get("sortBy") || "newest");
  const [page, setPage] = useState(Number(searchParams.get("page")) || 1);
  const [showFiltersModal, setShowFiltersModal] = useState(false);
  useBodyScrollLock(showFiltersModal);
  const [retryCount, setRetryCount] = useState(0);

  // Data
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Sync state when URL params change from outside (e.g. browser back/forward or new navigation)
  useEffect(() => {
    const qRaw = searchParams.get("query") || "";
    const locRaw = searchParams.get("locality") || "";
    const bRaw = parseBhk(searchParams.get("bhk"));
    const { minPrice: minP, maxPrice: maxP } = parseBudget(
      searchParams.get("minPrice"),
      searchParams.get("maxPrice"),
      searchParams.get("budget")
    );
    const mLoc = JAIPUR_LOCALITIES.find((l) => l.toLowerCase() === qRaw.trim().toLowerCase());
    const finalLoc = locRaw || mLoc || "";
    const finalQ = mLoc ? "" : qRaw;

    setQuery((prev) => (prev !== finalQ ? finalQ : prev));
    setLocality((prev) => (prev !== finalLoc ? finalLoc : prev));
    setBhk((prev) => (prev !== bRaw ? bRaw : prev));
    setMinPrice((prev) => (prev !== minP ? minP : prev));
    setMaxPrice((prev) => (prev !== maxP ? maxP : prev));
  }, [searchParams]);

  // Keep browser address bar in sync with active filters
  useEffect(() => {
    const p = new URLSearchParams();
    if (query.trim()) p.set("query", query.trim());
    if (locality) p.set("locality", locality);
    if (propertyType) p.set("propertyType", propertyType);
    if (bhk) p.set("bhk", bhk);
    if (bathrooms) p.set("bathrooms", bathrooms);
    if (minPrice) p.set("minPrice", minPrice);
    if (maxPrice) p.set("maxPrice", maxPrice);
    if (furnishing) p.set("furnishing", furnishing);
    if (parking) p.set("parking", parking);
    if (verifiedOnly) p.set("verifiedOnly", "true");
    if (selectedAmenities.length > 0) p.set("amenities", selectedAmenities.join(","));
    if (sortBy && sortBy !== "newest") p.set("sortBy", sortBy);
    if (page > 1) p.set("page", String(page));

    const newQueryString = p.toString();
    const newRelativeUrl = newQueryString ? `/search?${newQueryString}` : "/search";
    if (typeof window !== "undefined" && window.location.search !== (newQueryString ? `?${newQueryString}` : "")) {
      window.history.replaceState(null, "", newRelativeUrl);
    }
  }, [
    query,
    locality,
    propertyType,
    bhk,
    bathrooms,
    minPrice,
    maxPrice,
    furnishing,
    parking,
    verifiedOnly,
    selectedAmenities,
    sortBy,
    page,
  ]);

  // Fetch properties for Nagpur with timeout and cancellation
  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, 8000); // 8s sensible timeout so skeletons never hang

    async function fetchProperties() {
      setLoading(true);
      setSearchError(null);
      try {
        const params = new URLSearchParams();
        params.set("limit", "12");
        params.set("page", String(page));
        if (query.trim()) params.set("query", query.trim());
        if (locality) params.set("locality", locality);
        if (propertyType) params.set("propertyType", propertyType);
        if (bhk) params.set("bhk", bhk);
        if (bathrooms) params.set("bathrooms", bathrooms);
        if (minPrice) params.set("minPrice", minPrice);
        if (maxPrice) params.set("maxPrice", maxPrice);
        if (furnishing) params.set("furnishing", furnishing);
        if (parking) params.set("parking", parking);
        if (verifiedOnly) params.set("verifiedOnly", "true");
        if (selectedAmenities.length > 0) params.set("amenities", selectedAmenities.join(","));
        if (sortBy) params.set("sortBy", sortBy);

        const res = await fetch(`/api/properties?${params.toString()}`, {
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error("Unable to load Nagpur listings (server response: " + res.status + ")");
        }
        const data = await res.json();
        if (!isCancelled) {
          setProperties(Array.isArray(data.properties) ? data.properties : []);
          setTotalPages(data.totalPages || 1);
          setTotalCount(data.total ?? (data.properties ? data.properties.length : 0));
        }
      } catch (err: any) {
        if (!isCancelled) {
          if (err.name === "AbortError") {
            setSearchError("Search request timed out. Please check your connection and try again.");
          } else {
            console.error("Failed to load Nagpur properties:", err);
            setSearchError(err?.message || "Failed to load listings");
          }
        }
      } finally {
        clearTimeout(timeoutId);
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    const debounceId = setTimeout(() => {
      fetchProperties();
    }, 150);

    return () => {
      isCancelled = true;
      clearTimeout(debounceId);
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    query,
    locality,
    propertyType,
    bhk,
    bathrooms,
    minPrice,
    maxPrice,
    furnishing,
    parking,
    verifiedOnly,
    selectedAmenities,
    sortBy,
    page,
    retryCount,
  ]);

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const clearAllFilters = () => {
    setQuery("");
    setLocality("");
    setPropertyType("");
    setBhk("");
    setBathrooms("");
    setMinPrice("");
    setMaxPrice("");
    setFurnishing("");
    setParking("");
    setVerifiedOnly(false);
    setSelectedAmenities([]);
    setSortBy("newest");
    setPage(1);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/search");
    }
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (locality) count++;
    if (propertyType) count++;
    if (bhk) count++;
    if (bathrooms) count++;
    if (minPrice || maxPrice) count++;
    if (furnishing) count++;
    if (parking) count++;
    if (verifiedOnly) count++;
    if (selectedAmenities.length > 0) count += selectedAmenities.length;
    return count;
  }, [
    locality,
    propertyType,
    bhk,
    bathrooms,
    minPrice,
    maxPrice,
    furnishing,
    parking,
    verifiedOnly,
    selectedAmenities,
  ]);

  const formatShortPrice = (val: string | number) => {
    const n = typeof val === "string" ? parseInt(val, 10) : val;
    if (isNaN(n)) return val;
    if (n >= 100000) return `${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L`;
    if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
    return `${n}`;
  };

  const getEmptyStateMessage = () => {
    const bhkLabel = bhk ? (bhk === "0" ? "Single Room " : `${bhk} BHK `) : "";
    const typeLabel = propertyType ? `${propertyType.toLowerCase()}s` : "homes";
    let budgetLabel = "";
    if (minPrice && maxPrice) {
      budgetLabel = ` between ₹${formatShortPrice(minPrice)}–₹${formatShortPrice(maxPrice)}`;
    } else if (minPrice) {
      budgetLabel = ` above ₹${formatShortPrice(minPrice)}`;
    } else if (maxPrice) {
      budgetLabel = ` under ₹${formatShortPrice(maxPrice)}`;
    }
    const locLabel = locality ? ` in ${locality}` : " in Nagpur";

    if (!bhk && !propertyType && !minPrice && !maxPrice && !locality) {
      return "No verified homes found in Nagpur";
    }

    return `No verified ${bhkLabel}${typeLabel}${budgetLabel}${locLabel} yet`;
  };

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* ── TOP SEARCH & QUICK JAIPUR FILTERS BAR ── */}
      <div className="bg-white border-2 border-[#CCE2E5] shadow-sm rounded-3xl p-4 sm:p-5 space-y-3.5 relative z-30">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Natural Search Input with Real-Time Google-Style Autocomplete */}
          <div className="flex-1 flex items-center px-4 bg-[#EFF7F8]/70 border border-[#CCE2E5] rounded-2xl focus-within:border-[#51A7B0] focus-within:bg-white transition relative">
            <SearchAutocomplete
              value={query}
              onChange={setQuery}
              placeholder="Search Nagpur area, society, landmark (e.g. Vaishali Nagar, Mansarovar, C-Scheme)..."
              inputClassName="py-3"
            />
          </div>

          {/* Nagpur Locality Dropdown */}
          <div className="flex items-center gap-2 px-3 bg-[#EFF7F8]/70 border border-[#CCE2E5] rounded-2xl md:w-56">
            <MapPin size={16} className="text-[#51A7B0] flex-shrink-0" />
            <select
              aria-label="Nagpur locality"
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className="w-full bg-transparent py-2.5 text-xs sm:text-sm font-bold outline-none text-[#262A2B] cursor-pointer"
            >
              <option value="">All Nagpur Localities</option>
              {JAIPUR_LOCALITIES.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          {/* Mobile/Tablet Filter Button */}
          <button
            type="button"
            onClick={() => setShowFiltersModal(true)}
            className="lg:hidden btn-sandstone py-3 px-4 rounded-2xl font-bold text-xs flex items-center justify-center gap-2"
          >
            <SlidersHorizontal size={16} className="text-[#51A7B0]" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="w-5 h-5 rounded-full bg-[#51A7B0] text-white text-[10px] font-black flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Quick BHK & Furnishing Chips */}
        <div className="flex items-center gap-2 overflow-x-auto md:overflow-visible md:flex-wrap pb-1 text-xs font-bold no-scrollbar">
          <span className="text-[#616D6E] text-[11px] uppercase tracking-wider flex-shrink-0">Quick Layout:</span>
          {[
            { label: "Single Room", val: "0" },
            { label: "1 BHK", val: "1" },
            { label: "2 BHK", val: "2" },
            { label: "3 BHK", val: "3" },
            { label: "4+ BHK", val: "4" },
          ].map((item) => (
            <button
              key={item.val}
              type="button"
              onClick={() => setBhk(bhk === item.val ? "" : item.val)}
              className={`px-3 py-1.5 rounded-full transition flex-shrink-0 ${
                bhk === item.val
                  ? "bg-[#51A7B0] text-white shadow-xs"
                  : "bg-[#EFF7F8] text-[#343434] border border-[#CCE2E5] hover:bg-[#E2F1F3]"
              }`}
            >
              {item.label}
            </button>
          ))}

          <div className="h-4 w-px bg-[#D5E7E9] mx-1 flex-shrink-0" />

          {["Furnished", "Semi-Furnished"].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFurnishing(furnishing === f ? "" : f)}
              className={`px-3 py-1.5 rounded-full transition flex-shrink-0 ${
                furnishing === f
                  ? "bg-[#51A7B0] text-white shadow-xs"
                  : "bg-[#EFF7F8] text-[#343434] border border-[#CCE2E5] hover:bg-[#E2F1F3]"
              }`}
            >
              {f}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setVerifiedOnly(!verifiedOnly)}
            className={`px-3 py-1.5 rounded-full transition flex-shrink-0 flex items-center gap-1.5 ${
              verifiedOnly
                ? "bg-[#222626] text-white shadow-xs"
                : "bg-[#EAF6F7] text-[#222626] border border-[#A8D6DB] hover:bg-[#D4EEDF]"
            }`}
          >
            <VassgoVerifiedBadge size={13} />
            <span>Verified Only</span>
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-[#51A7B0] hover:underline text-[11px] ml-auto flex-shrink-0 font-bold"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* ── MAIN CONTENT GRID: SIDEBAR FILTERS + RESULTS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start relative z-10">
        {/* ── DESKTOP FILTER SIDEBAR ── */}
        <aside className="hidden lg:block lg:col-span-1 sticky top-24 z-10 self-start">
          <div className="bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={16} className="text-[#51A7B0]" />
                <h3 className="font-black text-sm text-[#262A2B]">Filter Nagpur Homes</h3>
              </div>
              {activeFilterCount > 0 && (
                <button
                  onClick={clearAllFilters}
                  className="text-[11px] font-bold text-[#51A7B0] hover:underline flex items-center gap-1"
                >
                  <RotateCcw size={11} /> Reset
                </button>
              )}
            </div>

            {/* Monthly Budget Range */}
            <div>
              <label className="block text-xs font-extrabold text-[#262A2B] mb-2">Monthly Rent (₹)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Min ₹"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="input-heritage text-xs py-2 px-3"
                />
                <input
                  type="number"
                  placeholder="Max ₹"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="input-heritage text-xs py-2 px-3"
                />
              </div>
            </div>

            {/* Property Type */}
            <div>
              <label htmlFor="filter-property-type" className="block text-xs font-extrabold text-[#262A2B] mb-2">Property Type</label>
              <select
                id="filter-property-type"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="input-heritage text-xs font-bold text-[#262A2B]"
              >
                <option value="">All Property Types</option>
                {PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* Bathrooms */}
            <div>
              <label className="block text-xs font-extrabold text-[#262A2B] mb-2">Bathrooms</label>
              <div className="grid grid-cols-4 gap-1.5 text-xs font-bold">
                {["1", "2", "3", "4"].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBathrooms(bathrooms === b ? "" : b)}
                    className={`py-1.5 rounded-xl border transition ${
                      bathrooms === b
                        ? "bg-[#51A7B0] text-white border-[#51A7B0] shadow-xs"
                        : "bg-[#EFF7F8] text-[#343434] border-[#CCE2E5] hover:bg-[#E2F1F3]"
                    }`}
                  >
                    {b}+
                  </button>
                ))}
              </div>
            </div>

            {/* Amenities Checklist */}
            <div>
              <label className="block text-xs font-extrabold text-[#262A2B] mb-2">Verified Amenities</label>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {AMENITY_LIST.map((amenity) => (
                  <label
                    key={amenity}
                    className="flex items-center gap-2 text-xs font-medium text-[#343434] hover:text-[#262A2B] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedAmenities.includes(amenity)}
                      onChange={() => toggleAmenity(amenity)}
                      className="rounded text-[#51A7B0] focus:ring-[#51A7B0]"
                    />
                    <span>{amenity}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* ── PROPERTIES LISTINGS GRID ── */}
        <section aria-label="Search results" className="lg:col-span-3 space-y-4">
          {/* Results Header: Count & Sort */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border-2 border-[#CCE2E5] shadow-sm">
            <div>
              <h1 className="font-black text-base sm:text-lg text-[#262A2B]">
                {locality
                  ? `Verified ${bhk ? (bhk === "0" ? "Single Room " : `${bhk} BHK `) : ""}Homes in ${locality}, Nagpur`
                  : `Verified ${bhk ? (bhk === "0" ? "Single Room " : `${bhk} BHK `) : ""}Rental Homes in Nagpur, Maharashtra`}
              </h1>
              <p className="text-xs text-[#616D6E] mt-0.5">
                {loading
                  ? "Searching Nagpur listings..."
                  : searchError
                  ? "Unable to load Nagpur listings"
                  : properties.length > 0
                  ? totalPages > 1
                    ? `Showing ${properties.length} of ${totalCount} verified Nagpur homes (Page ${page} of ${totalPages})`
                    : `Showing ${properties.length} verified Nagpur homes`
                  : "0 verified Nagpur homes found"}
              </p>
            </div>

            {/* Sort Selector */}
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="text-xs font-bold text-[#616D6E]">Sort:</span>
              <select
                aria-label="Sort properties"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="input-heritage text-xs font-bold text-[#262A2B] py-1.5 px-3 w-40"
              >
                <option value="newest">Newest First</option>
                <option value="price_asc">Rent: Low to High</option>
                <option value="price_desc">Rent: High to Low</option>
                <option value="views">Most Popular</option>
              </select>
            </div>
          </div>

          {/* Listings Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {SEARCH_SKELETONS.map((extraClass, n) => (
                <div key={n} className={`card-heritage h-80 animate-pulse bg-[#EFF7F8] rounded-3xl${extraClass}`} />
              ))}
            </div>
          ) : searchError ? (
            <div className="card-heritage p-12 bg-white text-center border-2 border-dashed border-red-300 rounded-3xl space-y-4 shadow-sm">
              <div className="w-16 h-16 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto text-2xl border border-red-200">
                ⚠️
              </div>
              <div>
                <h2 className="font-black text-base text-[#262A2B]">Unable to fetch Nagpur listings</h2>
                <p className="text-xs text-[#616D6E] mt-1 max-w-md mx-auto leading-relaxed">
                  {searchError}. Please check your connection and try again.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="btn-terracotta text-xs font-bold py-2.5 px-5 rounded-xl shadow-md inline-flex"
              >
                Try again
              </button>
            </div>
          ) : properties.length > 0 ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {properties.map((property) => (
                  <PropertyCard key={property.id} property={property} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-6 border-t border-[#CCE2E5]">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((prev) => Math.max(1, prev - 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="px-4 py-2 text-xs font-bold rounded-xl border border-[#CCE2E5] bg-white text-[#262A2B] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#EFF7F8] transition"
                  >
                    Previous
                  </button>
                  <span className="text-xs font-extrabold text-[#616D6E] px-2">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => {
                      setPage((prev) => Math.min(totalPages, prev + 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="px-4 py-2 text-xs font-bold rounded-xl border border-[#CCE2E5] bg-white text-[#262A2B] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#EFF7F8] transition"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="card-heritage p-10 bg-white text-center border-2 border-dashed border-[#CCE2E5] rounded-3xl space-y-4 shadow-sm">
              <div className="w-16 h-16 rounded-full bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center mx-auto text-2xl border border-[#B8DCE0]">
                🔍
              </div>
              <div>
                <h2 className="font-black text-base sm:text-lg text-[#262A2B]">
                  {getEmptyStateMessage()}
                </h2>
                <p className="text-xs text-[#616D6E] mt-1 max-w-md mx-auto leading-relaxed">
                  {locality
                    ? `Our Nagpur desk is actively auditing new landlord submissions in ${locality}. In the meantime, try nearby popular Nagpur hubs:`
                    : "Try widening your budget, exploring other Nagpur localities, or resetting filters to find available homes."}
                </p>
              </div>

              {/* Suggestions / Quick Actions */}
              <div className="flex flex-wrap justify-center items-center gap-2 pt-2 max-w-lg mx-auto">
                {(minPrice || maxPrice) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMinPrice("");
                      setMaxPrice("");
                    }}
                    className="px-3.5 py-1.5 rounded-xl border border-[#51A7B0] bg-white text-[#51A7B0] hover:bg-[#EFF7F8] text-xs font-bold transition"
                  >
                    Widen budget range
                  </button>
                )}
                {["Vaishali Nagar", "Mansarovar", "C-Scheme", "Malviya Nagar", "Jagatpura"]
                  .filter((l) => l.toLowerCase() !== locality.toLowerCase())
                  .slice(0, 4)
                  .map((altLoc) => (
                    <button
                      key={altLoc}
                      type="button"
                      onClick={() => setLocality(altLoc)}
                      className="px-3.5 py-1.5 rounded-xl border border-[#CCE2E5] bg-[#EFF7F8] text-[#262A2B] hover:bg-[#E2F1F3] text-xs font-bold transition"
                    >
                      {altLoc}
                    </button>
                  ))}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="btn-terracotta text-xs font-bold py-2.5 px-5 rounded-xl shadow-md inline-flex"
                >
                  Reset All Filters
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* ── ADVANCED FILTERS MODAL (Mobile + Desktop) ── */}
      {showFiltersModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card-heritage w-full max-w-md p-6 bg-white shadow-2xl space-y-4 rounded-3xl border-2 border-[#CCE2E5] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <div>
                <h3 className="font-black text-base text-[#262A2B]">All Search Filters</h3>
                <p className="text-xs text-[#616D6E]">Tailor your verified home search in Nagpur</p>
              </div>
              <button
                onClick={() => setShowFiltersModal(false)}
                className="w-7 h-7 rounded-full bg-[#EFF7F8] text-[#616D6E] flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {/* Locality Choice */}
            <div>
              <label htmlFor="mobile-filter-locality" className="block text-xs font-bold text-[#262A2B] mb-1.5">Locality in Nagpur</label>
              <select
                id="mobile-filter-locality"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="input-heritage text-xs font-bold cursor-pointer"
              >
                <option value="">All Nagpur Localities</option>
                {JAIPUR_LOCALITIES.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>

            {/* Property Type */}
            <div>
              <label htmlFor="mobile-filter-property-type" className="block text-xs font-bold text-[#262A2B] mb-1.5">Property Type</label>
              <select
                id="mobile-filter-property-type"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="input-heritage text-xs font-bold cursor-pointer"
              >
                <option value="">All Property Types</option>
                {PROPERTY_TYPES.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            {/* Max Budget */}
            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1.5">Max Monthly Rent</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#51A7B0]">₹</span>
                <input
                  type="number"
                  placeholder="e.g. 25000"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="input-heritage pl-7 text-xs font-bold"
                />
              </div>
            </div>

            {/* BHK Choice */}
            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-2">Layout & Room Configuration</label>
              <div className="grid grid-cols-3 gap-2 text-xs font-bold">
                {[
                  { label: "Single Room", val: "0" },
                  { label: "1 BHK", val: "1" },
                  { label: "2 BHK", val: "2" },
                  { label: "3 BHK", val: "3" },
                  { label: "4+ BHK", val: "4" },
                ].map((item) => (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => setBhk(bhk === item.val ? "" : item.val)}
                    className={`py-2 px-1 rounded-xl border text-center transition ${
                      bhk === item.val
                        ? "bg-[#51A7B0] text-white border-[#51A7B0] shadow-xs"
                        : "bg-[#EFF7F8] text-[#343434] border-[#CCE2E5]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-[#D5E7E9]">
              <button
                type="button"
                onClick={clearAllFilters}
                className="btn-sandstone flex-1 text-xs justify-center py-3 font-bold"
              >
                Reset All
              </button>
              <button
                type="button"
                onClick={() => setShowFiltersModal(false)}
                className="btn-terracotta flex-1 text-xs justify-center py-3 font-bold shadow-lg"
              >
                Apply Filters ({properties.length} Homes)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Two rows of placeholders, matching the grid at each breakpoint: one
// column on a phone, two at sm, three at lg. Rendering all six on every
// viewport reserved a screen and a half of empty space on mobile and
// dropped the footer by that much the moment the real listings arrived.
const SEARCH_SKELETONS = ['', '', ' hidden sm:block', ' hidden sm:block', ' hidden lg:block', ' hidden lg:block'];

/**
 * What the server can render for /search.
 *
 * SearchContent reads `useSearchParams()`, which makes this route's Suspense
 * boundary fall back during the server render — so whatever sits here *is* the
 * HTML a visitor gets first. It used to be a 120px spinner, which meant the
 * page arrived as a bare shell with the footer pulled up near the header, and
 * then hydration dropped the footer by more than a screen height. That single
 * jump was the whole of this page's layout shift.
 *
 * This mirrors the shape of the hydrated loading state instead: same container,
 * same filter bar, same results header, same placeholder grid. Hydration now
 * swaps like for like, and the only movement left is the one when real listings
 * replace the placeholders.
 */
function SearchSkeleton() {
  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Filter bar */}
      <div className="bg-white border-2 border-[#CCE2E5] shadow-sm rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="md:flex-1 h-[46px] rounded-2xl bg-[#EFF7F8]/70 border border-[#CCE2E5] animate-pulse" />
          <div className="h-[42px] md:w-56 rounded-2xl bg-[#EFF7F8]/70 border border-[#CCE2E5] animate-pulse" />
          <div className="h-[44px] lg:hidden rounded-2xl border-[1.5px] border-[#CCE2E5] bg-white animate-pulse" />
        </div>
        <div className="flex items-center gap-2 pb-1">
          <div className="h-[26px] w-[86px] rounded-full bg-[#EFF7F8] animate-pulse flex-shrink-0" />
          <div className="h-[26px] w-[96px] rounded-full bg-[#EFF7F8] border border-[#CCE2E5] animate-pulse flex-shrink-0" />
          <div className="h-[26px] w-[64px] rounded-full bg-[#EFF7F8] border border-[#CCE2E5] animate-pulse flex-shrink-0" />
          <div className="h-[26px] w-[64px] rounded-full bg-[#EFF7F8] border border-[#CCE2E5] animate-pulse flex-shrink-0" />
        </div>
      </div>

      <div className="lg:grid lg:grid-cols-4 lg:gap-6 lg:items-start">
        <div className="hidden lg:block card-heritage bg-white p-5 rounded-3xl h-[520px] animate-pulse" />
        <div className="lg:col-span-3 space-y-4">
          {/* Results header */}
          <div className="card-heritage bg-white rounded-3xl p-4 space-y-2">
            <div className="h-5 w-3/4 rounded-lg bg-[#EFF7F8] animate-pulse" />
            <div className="h-4 w-1/2 rounded-lg bg-[#EFF7F8] animate-pulse" />
            <div className="h-[34px] w-40 rounded-2xl bg-[#EFF7F8] animate-pulse sm:ml-auto" />
          </div>
          {/* Listings placeholder — same two rows the hydrated page renders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {SEARCH_SKELETONS.map((extraClass, n) => (
              <div key={n} className={`card-heritage h-80 animate-pulse bg-[#EFF7F8] rounded-3xl${extraClass}`} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <SearchContent />
    </Suspense>
  );
}
