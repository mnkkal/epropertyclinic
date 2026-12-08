"use client";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";

import { useEffect, useRef, useState } from "react";
import {
  JAIPUR_AREAS_764,
  POPULAR_FIVE_JAIPUR_AREAS,
  TOP_20_JAIPUR_AREAS,
  getAreasForPincode,
  isApprovedJaipurPincode,
  resolveAreaSelection,
  searchJaipurAreas,
  type NormalizedAreaItem,
} from "@/lib/jaipur-localities";
import type { ListingFormState } from "./listing-form-types";

interface Props {
  form: ListingFormState;
  errors: Record<string, string>;
  onChange: <K extends keyof ListingFormState>(key: K, val: ListingFormState[K]) => void;
  onPatch: (patch: Partial<ListingFormState>) => void;
  onClearError: (field: string) => void;
  onShowToast: (msg: string) => void;
  fieldRefs: React.MutableRefObject<Record<string, HTMLElement | null>>;
}

function ErrorLine({ msg }: { msg?: string }) {
  if (!msg) return null;
  return (
    <p className="mt-2 flex items-start gap-1.5 text-[13.5px] font-bold leading-[18px] text-[#B3261E]">
      <img
        src="/ui-icons/04/icon-error-alert-15.svg"
        alt=""
        width={15}
        height={15}
        className="mt-[1px] shrink-0"
      />
      <span>{msg}</span>
    </p>
  );
}

/** Coordinates bounding Nagpur urban + rural region for draggable preview map */
const JPR_BOUNDS = { minLat: 26.75, maxLat: 27.05, minLng: 75.65, maxLng: 75.95 };

export default function ListingStep1Address({
  form,
  errors,
  onChange,
  onPatch,
  onClearError,
  onShowToast,
  fieldRefs,
}: Props) {
  const [areaQuery, setAreaQuery] = useState(form.locality);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [top20Open, setTop20Open] = useState(false);
  const [pinMultiSheetOpen, setPinMultiSheetOpen] = useState(false);
  const [pinAreasForPicker, setPinAreasForPicker] = useState<string[]>([]);
  const [pinNotInNagpurHint, setPinNotInNagpurHint] = useState<string | null>(null);
  const [allowLocationOpen, setAllowLocationOpen] = useState(false);
  useBodyScrollLock(top20Open || pinMultiSheetOpen || allowLocationOpen);

  const [findingLocation, setFindingLocation] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dragTouchStartY = useRef<number | null>(null);
  const mapCardRef = useRef<HTMLDivElement | null>(null);
  const draggingPinRef = useRef(false);

  useEffect(() => {
    setAreaQuery(form.locality);
  }, [form.locality]);

  const applyAreaPick = (areaName: string, overridePin?: string) => {
    const resolved = resolveAreaSelection(areaName, overridePin);
    const chosenName = resolved.areaItem?.area || areaName;
    setAreaQuery(chosenName);
    setDropdownOpen(false);
    setPinAreasForPicker([]);
    setPinNotInNagpurHint(null);

    let nextPin = "";
    if (overridePin && isApprovedJaipurPincode(overridePin)) {
      nextPin = overridePin;
    } else if (resolved.autoFillPin) {
      nextPin = resolved.autoFillPin;
    }

    onPatch({
      locality: chosenName,
      pincode: nextPin,
    });
    onClearError("locality");
    if (nextPin) onClearError("pincode");
  };

  const handleSearchInputChange = (raw: string) => {
    // Rules: English letters, numbers and space only (plus allow hyphen if matching C-Scheme on display, strip / # @ , . etc.)
    const sanitized = raw.replace(/[^a-zA-Z0-9\s-]/g, "");
    setAreaQuery(sanitized);
    setPinNotInNagpurHint(null);

    // Clear chosen locality if user edits away from exact match
    if (sanitized.trim() !== form.locality.trim()) {
      onChange("locality", "");
    }
    onClearError("locality");

    const trimmed = sanitized.trim();
    if (/^\d+$/.test(trimmed)) {
      if (trimmed.length === 6) {
        if (!isApprovedJaipurPincode(trimmed)) {
          setPinNotInNagpurHint("This PIN is not in Nagpur. Property Clinic is only in Nagpur for now.");
          setDropdownOpen(false);
          setPinAreasForPicker([]);
          return;
        }
        const areas = getAreasForPincode(trimmed);
        if (areas.length === 1) {
          applyAreaPick(areas[0], trimmed);
          return;
        } else if (areas.length > 1) {
          onPatch({ pincode: trimmed, locality: "" });
          setAreaQuery("");
          setPinAreasForPicker(areas);
          setDropdownOpen(false);
          return;
        }
      }
      setDropdownOpen(false);
      return;
    }

    setDropdownOpen(trimmed.length >= 1);
  };

  const handlePincodeInputChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 6);
    onClearError("pincode");
    setPinNotInNagpurHint(null);

    if (digits.length < 6) {
      setPinAreasForPicker([]);
      // Property Clinic-04 rule: Deleting digits from PIN removes chosen Area; digits stay.
      if (form.locality) {
        setAreaQuery("");
        onPatch({ pincode: digits, locality: "" });
      } else {
        onChange("pincode", digits);
      }
      return;
    }

    // Full 6 digits entered
    if (!isApprovedJaipurPincode(digits)) {
      setPinAreasForPicker([]);
      setAreaQuery("");
      onPatch({ pincode: digits, locality: "" });
      return;
    }

    // Valid Nagpur PIN
    const pinAreas = getAreasForPincode(digits);
    // Keep existing area if this PIN belongs to the currently picked area
    if (form.locality) {
      const resolved = resolveAreaSelection(form.locality);
      if (
        resolved.allowedPins.includes(digits) ||
        (resolved.allowedPins.length === 0 && pinAreas.length > 0)
      ) {
        onChange("pincode", digits);
        setPinAreasForPicker([]);
        return;
      }
    }

    if (pinAreas.length === 1) {
      applyAreaPick(pinAreas[0], digits);
    } else if (pinAreas.length > 1) {
      setAreaQuery("");
      setPinAreasForPicker(pinAreas);
      onPatch({ pincode: digits, locality: "" });
    } else {
      onChange("pincode", digits);
    }
  };

  const handleHouseChange = (val: string) => {
    const nextHouse = val.slice(0, 20);
    onClearError("houseNumber");
    const prevPrefix = form.houseNumber.trim() ? `${form.houseNumber.trim()}, ` : "";

    if (form.buildingPrefixLinked && prevPrefix && form.buildingAddress.startsWith(prevPrefix)) {
      const rest = form.buildingAddress.slice(prevPrefix.length);
      const newBuilding = nextHouse.trim() ? `${nextHouse.trim()}, ${rest}` : rest;
      onPatch({ houseNumber: nextHouse, buildingAddress: newBuilding });
      return;
    }
    onChange("houseNumber", nextHouse);
  };

  const handleBuildingFocus = () => {
    const h = form.houseNumber.trim();
    if (h && !form.buildingAddress.trim()) {
      onPatch({
        buildingAddress: `${h}, `,
        buildingPrefixLinked: true,
      });
    }
  };

  const handleBuildingChange = (val: string) => {
    const clipped = val.slice(0, 150);
    onClearError("buildingAddress");
    const h = form.houseNumber.trim();
    const expectedPrefix = h ? `${h}, ` : "";

    // Check if the user broke the auto prefix link
    let stillLinked = form.buildingPrefixLinked;
    if (stillLinked && expectedPrefix && !clipped.startsWith(expectedPrefix)) {
      stillLinked = false;
    }

    onPatch({
      buildingAddress: clipped,
      buildingPrefixLinked: stillLinked,
    });
  };

  const handleLandmarkChange = (val: string) => {
    // English letters, numbers, space and , . - only; max 60
    const cleaned = val.replace(/[^a-zA-Z0-9\s,.-]/g, "").slice(0, 60);
    onClearError("landmark");
    onChange("landmark", cleaned);
  };

  const handleAllowLocation = () => {
    setAllowLocationOpen(false);
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      onShowToast("Couldn’t get your location. Please type your area.");
      setTimeout(() => searchInputRef.current?.focus(), 50);
      return;
    }

    setFindingLocation(true);
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      setFindingLocation(false);
      onShowToast("Couldn’t get your location. Please type your area.");
      searchInputRef.current?.focus();
    }, 10_000);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (settled) return;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;

        // Rough Nagpur district check before geocoding
        if (lat < 26.35 || lat > 27.65 || lng < 74.9 || lng > 76.5) {
          clearTimeout(timeoutId);
          settled = true;
          setFindingLocation(false);
          onShowToast("Couldn’t get your location. Please type your area.");
          searchInputRef.current?.focus();
          return;
        }

        try {
          const controller = new AbortController();
          const fetchTimer = setTimeout(() => controller.abort(), 7000);
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            { signal: controller.signal }
          );
          clearTimeout(fetchTimer);

          if (!resp.ok) throw new Error("Geocode error");
          const data = await resp.json();
          const addr = data?.address || {};
          const rawPin = String(addr.postcode || "").replace(/\D/g, "").slice(0, 6);
          const candidateNames = [
            addr.suburb,
            addr.neighbourhood,
            addr.residential,
            addr.city_district,
            addr.village,
            addr.town,
          ].filter(Boolean) as string[];

          if (settled) return;
          clearTimeout(timeoutId);
          settled = true;
          setFindingLocation(false);

          let matchedArea = "";
          for (const name of candidateNames) {
            const hits = searchJaipurAreas(name, 1);
            if (hits.length > 0) {
              matchedArea = hits[0].area;
              break;
            }
          }

          if (!matchedArea && isApprovedJaipurPincode(rawPin)) {
            const byPin = getAreasForPincode(rawPin);
            if (byPin.length > 0) matchedArea = byPin[0];
          }

          if (!matchedArea && !isApprovedJaipurPincode(rawPin)) {
            onShowToast("Couldn’t get your location. Please type your area.");
            searchInputRef.current?.focus();
            return;
          }

          const finalArea = matchedArea || "Vaishali Nagar";
          const resolved = resolveAreaSelection(finalArea, rawPin);
          const finalPin = isApprovedJaipurPincode(rawPin)
            ? rawPin
            : resolved.autoFillPin || "";

          setAreaQuery(resolved.areaItem?.area || finalArea);
          onPatch({
            locality: resolved.areaItem?.area || finalArea,
            pincode: finalPin,
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lng.toFixed(6)),
            locationFromGps: true,
          });
          onClearError("locality");
          if (finalPin) onClearError("pincode");
        } catch {
          if (settled) return;
          clearTimeout(timeoutId);
          settled = true;
          setFindingLocation(false);
          onShowToast("Couldn’t get your location. Please type your area.");
          searchInputRef.current?.focus();
        }
      },
      () => {
        if (settled) return;
        clearTimeout(timeoutId);
        settled = true;
        setFindingLocation(false);
        onShowToast("Couldn’t get your location. Please type your area.");
        searchInputRef.current?.focus();
      },
      { enableHighAccuracy: true, timeout: 9500, maximumAge: 60_000 }
    );
  };

  const updatePinFromMapPointer = (clientX: number, clientY: number) => {
    const el = mapCardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const xRatio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const yRatio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const newLat = JPR_BOUNDS.maxLat - yRatio * (JPR_BOUNDS.maxLat - JPR_BOUNDS.minLat);
    const newLng = JPR_BOUNDS.minLng + xRatio * (JPR_BOUNDS.maxLng - JPR_BOUNDS.minLng);
    onPatch({
      latitude: Number(newLat.toFixed(6)),
      longitude: Number(newLng.toFixed(6)),
    });
  };

  const FIXED_FIRST_4 = ["Vaishali Nagar", "Mansarovar", "Jagatpura", "Civil Lines"];
  const [place5Area, setPlace5Area] = useState<string>("C-Scheme");

  useEffect(() => {
    if (
      form.locality &&
      !FIXED_FIRST_4.some((f) => f.toLowerCase() === form.locality.trim().toLowerCase())
    ) {
      setPlace5Area(form.locality);
    }
  }, [form.locality]);

  const searchResults: NormalizedAreaItem[] =
    dropdownOpen && areaQuery.trim() ? searchJaipurAreas(areaQuery, 6) : [];

  const popularRowItems = [
    ...FIXED_FIRST_4,
    place5Area,
    "__MORE__",
  ];

  // Live "Renters will see:" text
  const areaChosen = Boolean(form.locality.trim());
  const landmarkTrimmed = form.landmark.trim();
  const rentersWillSee = !areaChosen
    ? "Your area name only"
    : landmarkTrimmed
    ? `${landmarkTrimmed}, ${form.locality}`
    : form.locality;

  return (
    <div className="bg-white rounded-[20px] border border-[#CCE2E5] px-4 py-[18px] shadow-[0_2px_12px_rgba(44,29,24,0.04)] space-y-4">
      {/* 1. Nagpur locality / Area * */}
      <div
        ref={(el) => {
          fieldRefs.current.locality = el;
        }}
        className="relative"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <label className="text-[14px] font-bold text-[#262A2B]">
            Nagpur locality / Area <span className="text-[#51A7B0]">*</span>
          </label>
          <button
            type="button"
            disabled={findingLocation}
            onClick={() => setAllowLocationOpen(true)}
            className="inline-flex items-center gap-1 text-[12.5px] font-extrabold text-[#51A7B0] cursor-pointer disabled:opacity-75"
          >
            {findingLocation ? (
              <>
                <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#51A7B0] border-t-transparent animate-spin" />
                <span>Finding your location…</span>
              </>
            ) : (
              <>
                <img
                  src="/ui-icons/04/icon-use-location-arrow-16.svg"
                  alt=""
                  width={16}
                  height={16}
                />
                <span>Use my current location</span>
              </>
            )}
          </button>
        </div>

        <div className="relative">
          <img
            src="/ui-icons/04/icon-search-18.svg"
            alt=""
            width={18}
            height={18}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={areaQuery}
            onChange={(e) => handleSearchInputChange(e.target.value)}
            onFocus={() => {
              if (areaQuery.trim() && !/^\d+$/.test(areaQuery.trim())) {
                setDropdownOpen(true);
              }
            }}
            onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
            placeholder="Search your area"
            className={`w-full h-[52px] pl-10 pr-4 rounded-[14px] bg-white text-[15px] font-semibold text-[#262A2B] placeholder:text-[#A68B7C] placeholder:font-medium placeholder:text-[16px] outline-none transition ${
              errors.locality
                ? "border-2 border-[#B3261E]"
                : "border-2 border-[#CCE2E5] focus:border-[#51A7B0]"
            }`}
          />

          {/* Search results dropdown (max 6) */}
          {dropdownOpen && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-[56px] z-30 bg-white rounded-[14px] border-2 border-[#CCE2E5] shadow-xl overflow-hidden max-h-[260px] overflow-y-auto">
              {searchResults.map((item) => (
                <button
                  key={`${item.area}-${item.pins.join("-")}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyAreaPick(item.area)}
                  className="w-full text-left px-4 py-3 text-[14px] font-bold text-[#262A2B] hover:bg-[#F5FAFB] border-b last:border-b-0 border-[#D5E7E9] flex items-center justify-between cursor-pointer"
                >
                  <span>{item.area}</span>
                  {item.pins.length > 0 && (
                    <span className="text-[12px] font-semibold text-[#7A6155]">
                      {item.pins[0]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {pinNotInNagpurHint && (
          <p className="mt-2 flex items-start gap-1.5 text-[13.5px] font-bold leading-[18px] text-[#B3261E]">
            <img src="/ui-icons/04/icon-error-alert-15.svg" alt="" width={15} height={15} className="mt-[1px]" />
            <span>{pinNotInNagpurHint}</span>
          </p>
        )}
        <ErrorLine msg={errors.locality} />

        {/* Map card when detected by GPS */}
        {form.locationFromGps && form.latitude !== null && form.longitude !== null && (
          <div className="mt-3 rounded-[16px] border border-[#CCE2E5] bg-[#F5FAFB] overflow-hidden">
            <div
              ref={mapCardRef}
              onPointerDown={(e) => {
                draggingPinRef.current = true;
                updatePinFromMapPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (draggingPinRef.current) {
                  updatePinFromMapPointer(e.clientX, e.clientY);
                }
              }}
              onPointerUp={() => {
                draggingPinRef.current = false;
              }}
              onPointerLeave={() => {
                draggingPinRef.current = false;
              }}
              className="relative h-[120px] w-full bg-[#EFE4D4] cursor-crosshair select-none touch-none overflow-hidden"
            >
              {/* Stylized Nagpur road grid background */}
              <svg className="absolute inset-0 w-full h-full opacity-60" viewBox="0 0 360 120" preserveAspectRatio="none">
                <path d="M0 30 H360 M0 70 H360 M0 100 H360 M60 0 V120 M160 0 V120 M270 0 V120" stroke="#D5C1A5" strokeWidth="4" fill="none" />
                <path d="M20 120 L180 0 L340 120" stroke="#F5FAFB" strokeWidth="6" fill="none" />
              </svg>
              {/* Draggable pin */}
              <div
                className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
                style={{
                  left: `${Math.min(92, Math.max(8, ((form.longitude - JPR_BOUNDS.minLng) / (JPR_BOUNDS.maxLng - JPR_BOUNDS.minLng)) * 100))}%`,
                  top: `${Math.min(88, Math.max(22, ((JPR_BOUNDS.maxLat - form.latitude) / (JPR_BOUNDS.maxLat - JPR_BOUNDS.minLat)) * 100))}%`,
                }}
              >
                <div className="w-8 h-8 rounded-full bg-[#51A7B0] border-2 border-white shadow-md flex items-center justify-center text-[16px]">
                  📍
                </div>
              </div>
            </div>
            <div className="px-3.5 py-2.5 bg-white border-t border-[#CCE2E5]">
              <p className="text-[14px] font-extrabold text-[#262A2B]">
                📍 {form.locality || "Nagpur"}, Nagpur {form.pincode}
              </p>
              <p className="text-[12px] text-[#485051] mt-0.5">
                From your phone&apos;s location (Google Maps). Drag the pin if it&apos;s not exact.
              </p>
            </div>
          </div>
        )}

        {/* Popular in Nagpur */}
        <div className="mt-4">
          <p className="text-[13px] font-extrabold text-[#7A5A4C] mb-2">Popular in Nagpur</p>
          <div className="grid grid-cols-3 gap-2">
            {popularRowItems.map((item) => {
              if (item === "__MORE__") {
                return (
                  <button
                    key="more"
                    type="button"
                    onClick={() => setTop20Open(true)}
                    className="h-[44px] rounded-[12px] bg-white border-[1.5px] border-[#CCE2E5] text-[13.5px] font-bold text-[#51A7B0] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>More</span>
                    <img
                      src="/ui-icons/04/icon-chevron-down-more-14.svg"
                      alt=""
                      width={14}
                      height={14}
                    />
                  </button>
                );
              }
              const isSelected = form.locality.trim().toLowerCase() === item.toLowerCase();
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      setAreaQuery("");
                      onPatch({ locality: "", pincode: "" });
                      onClearError("locality");
                      onClearError("pincode");
                    } else {
                      applyAreaPick(item);
                    }
                  }}
                  className={`h-[44px] px-1 rounded-[12px] border-[1.5px] text-[13.5px] transition truncate cursor-pointer ${
                    isSelected
                      ? "bg-[#51A7B0] border-[#51A7B0] text-white font-[800]"
                      : "bg-white border-[#CCE2E5] text-[#262A2B] font-[700]"
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. PIN code * */}
      <div
        ref={(el) => {
          fieldRefs.current.pincode = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
          PIN code <span className="text-[#51A7B0]">*</span>
        </label>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          value={form.pincode}
          onChange={(e) => handlePincodeInputChange(e.target.value)}
          className={`w-full h-[52px] px-4 rounded-[14px] bg-white text-[15px] font-semibold text-[#262A2B] outline-none transition ${
            errors.pincode
              ? "border-2 border-[#B3261E]"
              : "border-2 border-[#CCE2E5] focus:border-[#51A7B0]"
          }`}
        />
        <ErrorLine msg={errors.pincode} />

        {/* Multi-area PIN picker */}
        {pinAreasForPicker.length > 1 && form.pincode.length === 6 && (
          <div className="mt-2.5">
            <p className="text-[13px] font-bold text-[#485051] mb-2">
              {form.pincode} has more than one area. Pick yours:
            </p>
            <div className="flex flex-wrap gap-2">
              {pinAreasForPicker.slice(0, 5).map((areaName) => {
                const selected = form.locality.toLowerCase() === areaName.toLowerCase();
                return (
                  <button
                    key={areaName}
                    type="button"
                    onClick={() => applyAreaPick(areaName, form.pincode)}
                    className={`h-[44px] px-3.5 rounded-[12px] border-[1.5px] text-[13.5px] transition cursor-pointer ${
                      selected
                        ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                        : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                    }`}
                  >
                    {areaName}
                  </button>
                );
              })}
              {pinAreasForPicker.length > 5 && (
                <button
                  type="button"
                  onClick={() => setPinMultiSheetOpen(true)}
                  className="h-[44px] px-3.5 rounded-[12px] bg-white border-[1.5px] border-[#CCE2E5] text-[13.5px] font-bold text-[#51A7B0] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>More</span>
                  <img src="/ui-icons/04/icon-chevron-down-more-14.svg" alt="" width={14} height={14} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. House / Flat no. * */}
      <div
        ref={(el) => {
          fieldRefs.current.houseNumber = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
          House / Flat no. <span className="text-[#51A7B0]">*</span>
        </label>
        <input
          type="text"
          maxLength={20}
          value={form.houseNumber}
          onChange={(e) => handleHouseChange(e.target.value)}
          className={`w-full h-[52px] px-4 rounded-[14px] bg-white text-[15px] font-semibold text-[#262A2B] outline-none transition ${
            errors.houseNumber
              ? "border-2 border-[#B3261E]"
              : "border-2 border-[#CCE2E5] focus:border-[#51A7B0]"
          }`}
        />
        <ErrorLine msg={errors.houseNumber} />
      </div>

      {/* 4. Building / Society address * */}
      <div
        ref={(el) => {
          fieldRefs.current.buildingAddress = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
          Building / Society address <span className="text-[#51A7B0]">*</span>
        </label>
        <input
          type="text"
          maxLength={150}
          value={form.buildingAddress}
          onFocus={handleBuildingFocus}
          onChange={(e) => handleBuildingChange(e.target.value)}
          className={`w-full h-[52px] px-4 rounded-[14px] bg-white text-[15px] font-semibold text-[#262A2B] outline-none transition ${
            errors.buildingAddress
              ? "border-2 border-[#B3261E]"
              : "border-2 border-[#CCE2E5] focus:border-[#51A7B0]"
          }`}
        />
        <ErrorLine msg={errors.buildingAddress} />
      </div>

      {/* 5. Landmark (optional) */}
      <div
        ref={(el) => {
          fieldRefs.current.landmark = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
          Landmark
        </label>
        <input
          type="text"
          maxLength={60}
          value={form.landmark}
          onChange={(e) => handleLandmarkChange(e.target.value)}
          className={`w-full h-[52px] px-4 rounded-[14px] bg-white text-[15px] font-semibold text-[#262A2B] outline-none transition ${
            errors.landmark
              ? "border-2 border-[#B3261E]"
              : "border-2 border-[#CCE2E5] focus:border-[#51A7B0]"
          }`}
        />
        <ErrorLine msg={errors.landmark} />
      </div>

      {/* 6. Privacy green preview box */}
      <div className="bg-[#EAF6F7] border border-[#9FD0B4] rounded-[14px] px-[14px] py-[12px] flex items-start gap-2.5 text-[#343434]">
        <span className="text-[20px] leading-none shrink-0 mt-0.5">🔒</span>
        <div className="text-[13.5px] leading-[19px]">
          <p>
            <strong className="font-extrabold">Renters will see:</strong> {rentersWillSee}
          </p>
          <p className="mt-0.5">House number and building stay private.</p>
        </div>
      </div>

      {/* Allow location? bottom sheet */}
      {allowLocationOpen && (
        <div
          onClick={() => setAllowLocationOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] bg-white rounded-t-[24px] sm:rounded-[24px] px-5 pt-3 pb-6 border-t sm:border border-[#CCE2E5] shadow-2xl text-center"
          >
            <div className="w-[48px] h-[5px] rounded-[3px] bg-[#CCE2E5] mx-auto mb-4" />
            <div className="text-[44px] leading-none mb-2">📍</div>
            <h3 className="text-[21px] font-extrabold text-[#262A2B]">Allow location?</h3>
            <p className="text-[15px] leading-[22px] text-[#485051] mt-2 mb-5">
              We use it once to fill your area, PIN and map pin. Renters never see your exact location.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleAllowLocation}
                className="w-full h-[54px] rounded-[16px] bg-[#51A7B0] text-white text-[16px] font-extrabold cursor-pointer"
              >
                Allow while using the app
              </button>
              <button
                type="button"
                onClick={() => {
                  setAllowLocationOpen(false);
                  setTimeout(() => searchInputRef.current?.focus(), 60);
                }}
                className="w-full h-[54px] rounded-[16px] bg-white border-2 border-[#CCE2E5] text-[#262A2B] text-[15px] font-bold cursor-pointer"
              >
                Type my address instead
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top 20 areas in Nagpur bottom sheet (NO close/× button, drag bar or tap outside closes) */}
      {top20Open && (
        <div
          onClick={() => setTop20Open(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              dragTouchStartY.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const start = dragTouchStartY.current;
              const end = e.changedTouches[0]?.clientY ?? null;
              if (start !== null && end !== null && end - start > 55) {
                setTop20Open(false);
              }
              dragTouchStartY.current = null;
            }}
            className="w-full max-w-[390px] bg-white rounded-t-[24px] sm:rounded-[24px] px-4 pt-[10px] pb-5 shadow-2xl max-h-[85vh] flex flex-col"
          >
            <div className="w-[48px] h-[5px] rounded-[3px] bg-[#CCE2E5] mx-auto mb-3 shrink-0" />
            <h3 className="text-[20px] font-extrabold text-[#262A2B]">📍 Top 20 areas in Nagpur</h3>
            <p className="text-[14.5px] text-[#485051] mt-1 mb-3">
              Tap your area. PIN code fills by itself.
            </p>
            <div className="overflow-y-auto grid grid-cols-2 gap-2 pr-0.5">
              {TOP_20_JAIPUR_AREAS.map((item) => {
                const selected = form.locality.toLowerCase() === item.area.toLowerCase();
                return (
                  <button
                    key={item.area}
                    type="button"
                    onClick={() => {
                      if (selected) {
                        setAreaQuery("");
                        onPatch({ locality: "", pincode: "" });
                        onClearError("locality");
                        onClearError("pincode");
                      } else {
                        applyAreaPick(item.area);
                        if (!FIXED_FIRST_4.some((f) => f.toLowerCase() === item.area.trim().toLowerCase())) {
                          setPlace5Area(item.area);
                        }
                      }
                      setTop20Open(false);
                    }}
                    className={`h-[44px] px-2.5 rounded-[12px] border-[1.5px] text-[13.5px] truncate cursor-pointer transition ${
                      selected
                        ? "bg-[#51A7B0] border-[#51A7B0] text-white font-[800]"
                        : "bg-white border-[#CCE2E5] text-[#262A2B] font-[700]"
                    }`}
                  >
                    {item.area}
                  </button>
                );
              })}
            </div>
            <p className="text-[13px] text-[#7A6155] text-center mt-3.5">
              Area not here? Type it in the search box.
            </p>
          </div>
        </div>
      )}

      {/* Multi-area PIN picker overflow sheet */}
      {pinMultiSheetOpen && (
        <div
          onClick={() => setPinMultiSheetOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] bg-white rounded-t-[24px] sm:rounded-[24px] px-4 pt-[10px] pb-5 shadow-2xl max-h-[80vh] flex flex-col"
          >
            <div className="w-[48px] h-[5px] rounded-[3px] bg-[#CCE2E5] mx-auto mb-3 shrink-0" />
            <h3 className="text-[18px] font-extrabold text-[#262A2B]">
              Areas in {form.pincode}
            </h3>
            <div className="overflow-y-auto grid grid-cols-2 gap-2 mt-3">
              {pinAreasForPicker.map((name) => {
                const selected = form.locality.toLowerCase() === name.toLowerCase();
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      applyAreaPick(name, form.pincode);
                      setPinMultiSheetOpen(false);
                    }}
                    className={`h-[44px] px-2.5 rounded-[12px] border-[1.5px] text-[13.5px] truncate cursor-pointer ${
                      selected
                        ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                        : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
