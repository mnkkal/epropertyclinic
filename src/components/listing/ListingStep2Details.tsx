"use client";

import { useState } from "react";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import { AMENITY_CATEGORIES, AMENITY_EMOJI_MAP } from "@/lib/amenities-data";
import { floorLabel } from "@/lib/property-floors";
import {
  isBedroomLockedType,
  formatFloorDisplay,
  formatFloorDetailsDisplay,
  type ListingFormState,
} from "./listing-form-types";

interface Props {
  form: ListingFormState;
  errors: Record<string, string>;
  onChange: <K extends keyof ListingFormState>(key: K, val: ListingFormState[K]) => void;
  onPatch: (patch: Partial<ListingFormState>) => void;
  onClearError: (field: string) => void;
  fieldRefs: React.MutableRefObject<Record<string, HTMLElement | null>>;
}

const PROPERTY_TYPE_META: Record<string, { label: string; emoji: string }> = {
  Apartment: { label: "Flat / Apartment", emoji: "🏢" },
  "Independent House": { label: "Independent House", emoji: "🏠" },
  Villa: { label: "Villa", emoji: "🏰" },
  "Builder Floor": { label: "Builder Floor", emoji: "🏬" },
  "Single Room": { label: "Single Room", emoji: "🛏️" },
  "1 RK / Studio": { label: "1 RK / Studio", emoji: "🛋️" },
  Duplex: { label: "Duplex", emoji: "🏘️" },
  Penthouse: { label: "Penthouse", emoji: "🏙️" },
  "PG / Co-living": { label: "PG / Co-living", emoji: "👥" },
};

const ALL_SELECTABLE_TYPE_IDS = Object.keys(PROPERTY_TYPE_META);

const PARKING_OPTIONS = [
  { id: "No parking", label: "No parking", emoji: "🚫" },
  { id: "Bike", label: "Bike", emoji: "🏍️" },
  { id: "Car", label: "Car", emoji: "🚗" },
  { id: "Car + bike", label: "Car + bike", emoji: "🚙" },
];

const TENANT_OPTIONS = [
  { id: "Family", emoji: "👨‍👩‍👧" },
  { id: "Single men", emoji: "👨" },
  { id: "Single women", emoji: "👩" },
  { id: "Anyone", emoji: "🤝" },
  { id: "Company lease", emoji: "💼" },
  { id: "Couple", emoji: "💑" },
];

const ALL_INDIVIDUAL_TENANTS = ["Family", "Single men", "Single women", "Company lease", "Couple"];

function ErrorLine({ msg }: { msg?: string }) {
  if (!msg) return null;
  return (
    <p className="mt-2 flex items-start gap-1.5 text-[13.5px] font-bold leading-[18px] text-[#B3261E]">
      <img src="/ui-icons/04/icon-error-alert-15.svg" alt="" width={15} height={15} className="mt-[1px] shrink-0" />
      <span>{msg}</span>
    </p>
  );
}

export default function ListingStep2Details({
  form,
  errors,
  onChange,
  onPatch,
  onClearError,
  fieldRefs,
}: Props) {
  const [moreTypesOpen, setMoreTypesOpen] = useState(false);
  const [bhkExpanded, setBhkExpanded] = useState(form.bhk !== null && form.bhk >= 5);
  const [kyaOpen, setKyaOpen] = useState(false);
  const [amenitiesOpen, setAmenitiesOpen] = useState(false);
  const [floorModalOpen, setFloorModalOpen] = useState(false);
  const [floorNeedsTotalError, setFloorNeedsTotalError] = useState(false);
  const [facingModalOpen, setFacingModalOpen] = useState(false);
  useBodyScrollLock(kyaOpen || amenitiesOpen || floorModalOpen || facingModalOpen || moreTypesOpen);

  const locked = isBedroomLockedType(form.propertyType);
  const effectiveBhk = locked ? 1 : form.bhk || 1;
  const maxBath = effectiveBhk * 2;
  const maxBalc = effectiveBhk * 4;

  const box1Id = "Apartment";
  const box2Id = "Independent House";
  const box3Id = form.box3Type || "Villa";
  const mainBoxes = [box1Id, box2Id, box3Id];
  const moreTypeIds = ALL_SELECTABLE_TYPE_IDS.filter((id) => !mainBoxes.includes(id));

  const applyPropertyType = (typeId: string, fromMore: boolean) => {
    onClearError("propertyType");
    if (form.propertyType === typeId && !fromMore) {
      // Tap again = unselected
      onPatch({ propertyType: "" });
      return;
    }

    const willLock = isBedroomLockedType(typeId);
    const nextPatch: Partial<ListingFormState> = {
      propertyType: typeId,
    };
    if (fromMore) {
      nextPatch.box3Type = typeId;
    }

    if (willLock) {
      nextPatch.bhk = 1;
      if (form.bathrooms !== null && form.bathrooms > 2) nextPatch.bathrooms = 2;
      if (form.balconies !== null && form.balconies > 4) nextPatch.balconies = 4;
      onClearError("bhk");
    } else if (locked) {
      // Unlock from 1 RK / Single Room / PG -> bedrooms empty again
      nextPatch.bhk = null;
    }

    // Switching away from Duplex trims multi-floor to single floor
    if (typeId !== "Duplex" && form.floorSelections.length > 1) {
      nextPatch.floorSelections = [form.floorSelections[0]];
    }

    onPatch(nextPatch);
  };

  const applyBhk = (val: number) => {
    onClearError("bhk");
    onClearError("bathrooms");
    if (form.bhk === val) {
      onPatch({ bhk: null });
      return;
    }
    const newMaxBath = val * 2;
    const newMaxBalc = val * 4;
    let nextBath = form.bathrooms;
    if (!form.bathroomsManuallyEdited || nextBath === null) {
      nextBath = val;
    } else if (nextBath > newMaxBath) {
      nextBath = newMaxBath;
    }
    let nextBalc = form.balconies;
    if (nextBalc !== null && nextBalc > newMaxBalc) {
      nextBalc = newMaxBalc;
    }
    onPatch({
      bhk: val,
      bathrooms: nextBath,
      balconies: nextBalc,
    });
  };

  const handleBathStep = (delta: -1 | 1) => {
    onClearError("bathrooms");
    if (form.bathrooms === null) {
      if (delta === 1) {
        onPatch({ bathrooms: 1, bathroomsManuallyEdited: true });
      }
      return;
    }
    const next = form.bathrooms + delta;
    if (next < 1 || next > maxBath) return;
    onPatch({ bathrooms: next, bathroomsManuallyEdited: true });
  };

  const handleBalcStep = (delta: -1 | 1) => {
    if (form.balconies === null) {
      if (delta === 1) onChange("balconies", 0);
      return;
    }
    const next = form.balconies + delta;
    if (next < 0 || next > maxBalc) return;
    onChange("balconies", next);
  };

  const handleTotalFloorsChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 3);
    const num = digits === "" ? null : parseInt(digits, 10);
    if (num !== null && num > 100) return;

    onClearError("totalFloors");
    setFloorNeedsTotalError(false);

    let nextFloors = form.floorSelections;
    if (num !== null) {
      nextFloors = form.floorSelections.filter((f) => f <= num);
    }
    onPatch({
      totalFloors: digits,
      floorSelections: nextFloors,
    });
  };

  const toggleFloorOption = (n: number) => {
    onClearError("floorSelections");
    if (form.propertyType !== "Duplex") {
      onChange("floorSelections", [n]);
      setFloorModalOpen(false);
      return;
    }

    // Duplex: 2 or 3 adjacent floors
    const current = [...form.floorSelections];
    const idx = current.indexOf(n);
    if (idx >= 0) {
      current.splice(idx, 1);
      onChange("floorSelections", current.sort((a, b) => a - b));
      return;
    }
    if (current.length === 0) {
      onChange("floorSelections", [n]);
      return;
    }
    const min = Math.min(...current);
    const max = Math.max(...current);
    if ((n === min - 1 || n === max + 1) && current.length < 3) {
      onChange("floorSelections", [...current, n].sort((a, b) => a - b));
    } else {
      // Start fresh from tapped floor if non-adjacent or already 3
      onChange("floorSelections", [n]);
    }
  };

  const toggleTenant = (id: string) => {
    onClearError("tenants");
    if (id === "Anyone") {
      if (form.tenants.includes("Anyone")) {
        onChange("tenants", []);
      } else {
        onChange("tenants", [...ALL_INDIVIDUAL_TENANTS, "Anyone"]);
      }
      return;
    }

    const exists = form.tenants.includes(id);
    let next = exists ? form.tenants.filter((t) => t !== id && t !== "Anyone") : [...form.tenants, id];
    const allIndividualsPicked = ALL_INDIVIDUAL_TENANTS.every((t) => next.includes(t));
    if (allIndividualsPicked && !next.includes("Anyone")) {
      next = [...next, "Anyone"];
    }
    onChange("tenants", next);
  };

  const showAmenitiesSection =
    form.furnishing === "Semi-furnished" || form.furnishing === "Furnished";

  const selectedFloorDisplay = formatFloorDetailsDisplay(form.floorSelections);
  const totalFloorsNum = form.totalFloors === "" ? null : parseInt(form.totalFloors, 10);

  return (
    <div className="bg-white rounded-[20px] border border-[#CCE2E5] px-4 py-[18px] shadow-[0_2px_12px_rgba(44,29,24,0.04)] space-y-[22px]">
      {/* 1. Property type * */}
      <div
        ref={(el) => {
          fieldRefs.current.propertyType = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          Property type <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="grid grid-cols-2 gap-[10px]">
          {mainBoxes.map((id) => {
            const meta = PROPERTY_TYPE_META[id];
            const selected = form.propertyType === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => applyPropertyType(id, false)}
                className={`h-[100px] rounded-[16px] px-2 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer ${
                  selected
                    ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0]"
                    : "bg-white border-[1.5px] border-[#CCE2E5] text-[#262A2B]"
                }`}
              >
                <span className="text-[38px] leading-none">{meta.emoji}</span>
                <span className="text-[14.5px] font-extrabold text-center leading-tight">
                  {meta.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreTypesOpen(true)}
            className="h-[100px] rounded-[16px] px-2 bg-white border-[1.5px] border-[#CCE2E5] flex flex-col items-center justify-center gap-1 cursor-pointer"
          >
            <div className="w-[42px] h-[42px] rounded-[12px] bg-[#F3E7D6] flex items-center justify-center">
              <img src="/ui-icons/05/icon-plus-more-types-24.svg" alt="" width={24} height={24} />
            </div>
            <span className="text-[14.5px] font-extrabold text-[#262A2B] leading-tight">
              More types
            </span>
            <span className="text-[11px] font-medium text-[#7A6155] leading-tight">
              Builder floor, PG, Studio…
            </span>
          </button>
        </div>
        <ErrorLine msg={errors.propertyType} />
      </div>

      {/* 2. How many bedrooms? * */}
      <div
        ref={(el) => {
          fieldRefs.current.bhk = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          How many bedrooms? <span className="text-[#51A7B0]">*</span>
        </label>

        {locked ? (
          <div>
            <div className="inline-flex items-center gap-1.5 h-[40px] px-4 rounded-[20px] bg-[#F3E7D6] text-[#485051] text-[14px] font-extrabold">
              <span>🔒</span>
              <span>
                {form.propertyType === "1 RK / Studio"
                  ? "1 RK"
                  : form.propertyType === "Single Room"
                  ? "1 Room"
                  : "PG"}
              </span>
            </div>
            <p className="text-[12.5px] text-[#7A6155] mt-1.5">
              Set by itself for {form.propertyType}.
            </p>
          </div>
        ) : (
          <div className="-mx-4 px-4 overflow-x-auto no-scrollbar">
            <div className="inline-flex items-center gap-2 pb-0.5">
              {[1, 2, 3, 4].map((num) => {
                const selected = form.bhk === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => applyBhk(num)}
                    className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] shrink-0 transition cursor-pointer ${
                      selected
                        ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                        : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                    }`}
                  >
                    {num} BHK
                  </button>
                );
              })}

              {!bhkExpanded ? (
                <button
                  type="button"
                  onClick={() => setBhkExpanded(true)}
                  className="h-[40px] px-4 rounded-[20px] border-[1.5px] border-[#CCE2E5] bg-white text-[#262A2B] text-[14px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <span>5+ BHK</span>
                  <img src="/ui-icons/05/icon-chevron-right-18.svg" alt="" width={16} height={16} />
                </button>
              ) : (
                [5, 6, 7, 8, 9, 10, 11, 12].map((num) => {
                  const selected = form.bhk === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => applyBhk(num)}
                      className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] shrink-0 transition cursor-pointer ${
                        selected
                          ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                          : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                      }`}
                    >
                      {num} BHK
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
        <ErrorLine msg={errors.bhk} />
      </div>

      {/* 3. Bathrooms * & Balconies */}
      <div
        ref={(el) => {
          fieldRefs.current.bathrooms = el;
        }}
        className="grid grid-cols-2 gap-[10px]"
      >
        <div>
          <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
            Bathrooms <span className="text-[#51A7B0]">*</span>
          </label>
          <div
            className={`h-[52px] rounded-[14px] p-[3px] bg-white flex items-center justify-between ${
              errors.bathrooms ? "border-2 border-[#B3261E]" : "border-2 border-[#CCE2E5]"
            }`}
          >
            <button
              type="button"
              onClick={() => handleBathStep(-1)}
              disabled={form.bathrooms === null || form.bathrooms <= 1}
              className="w-[44px] h-[44px] rounded-[11px] bg-[#F5FAFB] flex items-center justify-center disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <img src="/ui-icons/05/icon-minus-20.svg" alt="Decrease" width={20} height={20} />
            </button>
            <span className="text-[18px] font-extrabold text-[#262A2B]">
              {form.bathrooms === null ? "–" : form.bathrooms}
            </span>
            <button
              type="button"
              onClick={() => handleBathStep(1)}
              disabled={form.bathrooms !== null && form.bathrooms >= maxBath}
              className="w-[44px] h-[44px] rounded-[11px] bg-[#F5FAFB] flex items-center justify-center disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <img src="/ui-icons/05/icon-plus-20.svg" alt="Increase" width={20} height={20} />
            </button>
          </div>
          {form.bathrooms !== null && form.bathrooms >= maxBath && (
            <p className="mt-1.5 text-[12px] font-bold text-[#7A6155]">
              Max {maxBath} for {effectiveBhk} BHK
            </p>
          )}
          <ErrorLine msg={errors.bathrooms} />
        </div>

        <div>
          <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
            Balconies
          </label>
          <div className="h-[52px] rounded-[14px] border-2 border-[#CCE2E5] p-[3px] bg-white flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleBalcStep(-1)}
              disabled={form.balconies === null || form.balconies <= 0}
              className="w-[44px] h-[44px] rounded-[11px] bg-[#F5FAFB] flex items-center justify-center disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <img src="/ui-icons/05/icon-minus-20.svg" alt="Decrease" width={20} height={20} />
            </button>
            <span className="text-[18px] font-extrabold text-[#262A2B]">
              {form.balconies === null ? "–" : form.balconies}
            </span>
            <button
              type="button"
              onClick={() => handleBalcStep(1)}
              disabled={form.balconies !== null && form.balconies >= maxBalc}
              className="w-[44px] h-[44px] rounded-[11px] bg-[#F5FAFB] flex items-center justify-center disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <img src="/ui-icons/05/icon-plus-20.svg" alt="Increase" width={20} height={20} />
            </button>
          </div>
          {form.balconies !== null && form.balconies >= maxBalc && (
            <p className="mt-1.5 text-[12px] font-bold text-[#7A6155]">
              Max {maxBalc} for {effectiveBhk} BHK
            </p>
          )}
        </div>
      </div>

      {/* 4. Area * ⓘ क्या है? */}
      <div
        ref={(el) => {
          fieldRefs.current.carpetArea = el;
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <label className="text-[15px] font-bold text-[#262A2B]">
            Area <span className="text-[#51A7B0]">*</span>
          </label>
          <button
            type="button"
            onClick={() => setKyaOpen(true)}
            className="inline-flex items-center gap-1 text-[13px] font-extrabold text-[#51A7B0] cursor-pointer"
          >
            <img src="/ui-icons/05/icon-info-kya-14.svg" alt="" width={14} height={14} />
            <span>क्या है?</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={5}
            value={form.carpetArea}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 5);
              onClearError("carpetArea");
              onChange("carpetArea", digits);
            }}
            className={`flex-1 min-w-0 h-[52px] px-4 rounded-[14px] bg-white text-[15px] font-semibold text-[#262A2B] outline-none transition ${
              errors.carpetArea
                ? "border-2 border-[#B3261E]"
                : "border-2 border-[#CCE2E5] focus:border-[#51A7B0]"
            }`}
          />

          <div className="w-[132px] h-[52px] rounded-[14px] border-2 border-[#CCE2E5] bg-white overflow-hidden grid grid-cols-2 shrink-0">
            {(
              [
                { id: "sqft", label: "sq ft" },
                { id: "sqm", label: "sq m" },
              ] as const
            ).map((unit) => {
              const active = form.areaUnit === unit.id;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => onChange("areaUnit", unit.id)}
                  className={`h-full text-[13.5px] transition cursor-pointer ${
                    active
                      ? "bg-[#51A7B0] text-white font-extrabold"
                      : "bg-white text-[#262A2B] font-bold"
                  }`}
                >
                  {unit.label}
                </button>
              );
            })}
          </div>
        </div>
        <ErrorLine msg={errors.carpetArea} />
      </div>

      {/* 5. Furnishing * */}
      <div
        ref={(el) => {
          fieldRefs.current.furnishing = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          Furnishing <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {["Unfurnished", "Semi-furnished", "Furnished"].map((opt) => {
            const selected = form.furnishing === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onClearError("furnishing");
                  if (selected) {
                    onPatch({ furnishing: "", amenities: [] });
                  } else if (opt === "Unfurnished") {
                    onPatch({ furnishing: opt, amenities: [] });
                  } else {
                    onChange("furnishing", opt);
                  }
                }}
                className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] transition cursor-pointer ${
                  selected
                    ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                    : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        <ErrorLine msg={errors.furnishing} />

        {/* Amenities block ONLY when Semi-furnished or Furnished */}
        {showAmenitiesSection && (
          <div className="mt-4 pl-3 border-l-[3px] border-[#F2C9BB] space-y-2.5">
            <p className="text-[14px] font-bold text-[#262A2B]">Amenities</p>
            {form.amenities.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {form.amenities.map((am) => (
                  <button
                    key={am}
                    type="button"
                    onClick={() =>
                      onChange(
                        "amenities",
                        form.amenities.filter((x) => x !== am)
                      )
                    }
                    className="h-[40px] px-3.5 rounded-[12px] bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0] text-[13.5px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{AMENITY_EMOJI_MAP[am] || "✨"}</span>
                    <span>{am}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setAmenitiesOpen(true)}
              className="w-full h-[46px] px-3.5 rounded-[12px] border-[1.5px] border-dashed border-[#E5C9A8] bg-[#FFFBF5] flex items-center justify-between text-[13.5px] cursor-pointer"
            >
              <span className="font-extrabold text-[#262A2B]">✏️ Edit amenities</span>
              <span className="font-semibold text-[#7A6155] inline-flex items-center gap-1">
                <span>{form.amenities.length} selected</span>
                <img src="/ui-icons/05/icon-chevron-right-18.svg" alt="" width={16} height={16} />
              </span>
            </button>
          </div>
        )}
      </div>

      {/* 6. Floors in building * & Your floor * */}
      <div className="grid grid-cols-2 gap-[10px]">
        <div
          ref={(el) => {
            fieldRefs.current.totalFloors = el;
          }}
        >
          <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
            Floors in building <span className="text-[#51A7B0]">*</span>
          </label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={3}
            value={form.totalFloors}
            onChange={(e) => handleTotalFloorsChange(e.target.value)}
            className={`w-full h-[52px] px-3.5 rounded-[14px] bg-white text-[15px] font-semibold text-[#262A2B] outline-none transition ${
              errors.totalFloors
                ? "border-2 border-[#B3261E]"
                : "border-2 border-[#CCE2E5] focus:border-[#51A7B0]"
            }`}
          />
          <p className="mt-1.5 text-[12px] font-medium text-[#7A6155]">Ground floor = 0</p>
          <ErrorLine msg={errors.totalFloors} />
        </div>

        <div
          ref={(el) => {
            fieldRefs.current.floorSelections = el;
          }}
        >
          <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
            Your floor <span className="text-[#51A7B0]">*</span>
          </label>
          <button
            type="button"
            onClick={() => {
              if (form.totalFloors === "") {
                setFloorNeedsTotalError(true);
                return;
              }
              setFloorNeedsTotalError(false);
              setFloorModalOpen(true);
            }}
            className={`w-full h-[52px] px-3.5 rounded-[14px] bg-white flex items-center justify-between text-[15px] cursor-pointer ${
              errors.floorSelections
                ? "border-2 border-[#B3261E]"
                : "border-2 border-[#CCE2E5]"
            }`}
          >
            <span
              className={
                selectedFloorDisplay
                  ? "font-semibold text-[#262A2B] truncate"
                  : "font-medium text-[#A68B7C]"
              }
            >
              {selectedFloorDisplay || "Choose"}
            </span>
            <img src="/ui-icons/05/icon-chevron-down-16.svg" alt="" width={16} height={16} />
          </button>
          {floorNeedsTotalError && (
            <p className="mt-1.5 text-[12px] font-bold text-[#B3261E]">
              Add floors in building first
            </p>
          )}
          <ErrorLine msg={errors.floorSelections} />
        </div>
      </div>

      {/* 7. Facing * */}
      <div
        ref={(el) => {
          fieldRefs.current.facing = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
          Facing <span className="text-[#51A7B0]">*</span>
        </label>
        <button
          type="button"
          onClick={() => setFacingModalOpen(true)}
          className={`w-full h-[52px] px-4 rounded-[14px] bg-white flex items-center justify-between text-[15px] cursor-pointer ${
            errors.facing ? "border-2 border-[#B3261E]" : "border-2 border-[#CCE2E5]"
          }`}
        >
          <span
            className={form.facing ? "font-semibold text-[#262A2B]" : "font-medium text-[#A68B7C]"}
          >
            {form.facing || "Choose facing"}
          </span>
          <img src="/ui-icons/05/icon-chevron-down-16.svg" alt="" width={16} height={16} />
        </button>
        <ErrorLine msg={errors.facing} />
      </div>

      {/* 8. Parking * */}
      <div
        ref={(el) => {
          fieldRefs.current.parking = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          Parking <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {PARKING_OPTIONS.map((opt) => {
            const selected = form.parking === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onClearError("parking");
                  onChange("parking", selected ? "" : opt.id);
                }}
                className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] inline-flex items-center gap-1.5 transition cursor-pointer ${
                  selected
                    ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0] font-extrabold"
                    : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                }`}
              >
                <span className="text-[17px] leading-none">{opt.emoji}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
        <ErrorLine msg={errors.parking} />
      </div>

      {/* 9. Rent out to * */}
      <div
        ref={(el) => {
          fieldRefs.current.tenants = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          Rent out to <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {TENANT_OPTIONS.map((opt) => {
            const selected = form.tenants.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleTenant(opt.id)}
                className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] inline-flex items-center gap-1.5 transition cursor-pointer ${
                  selected
                    ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0] font-extrabold"
                    : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                }`}
              >
                <span className="text-[17px] leading-none">{opt.emoji}</span>
                <span>{opt.id}</span>
              </button>
            );
          })}
        </div>
        <ErrorLine msg={errors.tenants} />
      </div>

      {/* More property types bottom sheet */}
      {moreTypesOpen && (
        <div
          onClick={() => setMoreTypesOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] bg-white rounded-t-[24px] sm:rounded-[24px] px-4 pt-[10px] pb-6 shadow-2xl"
          >
            <div className="w-[48px] h-[5px] rounded-[3px] bg-[#CCE2E5] mx-auto mb-3" />
            <h3 className="text-[20px] font-extrabold text-[#262A2B] mb-3.5">
              More property types
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {moreTypeIds.map((id) => {
                const meta = PROPERTY_TYPE_META[id];
                const selected = form.propertyType === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      applyPropertyType(id, true);
                      setMoreTypesOpen(false);
                    }}
                    className={`h-[88px] rounded-[16px] px-2 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer ${
                      selected
                        ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0]"
                        : "bg-white border-[1.5px] border-[#CCE2E5] text-[#262A2B]"
                    }`}
                  >
                    <span className="text-[32px] leading-none">{meta.emoji}</span>
                    <span className="text-[14px] font-extrabold text-center">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Carpet area क्या है? bottom sheet */}
      {kyaOpen && (
        <div
          onClick={() => setKyaOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] bg-white rounded-t-[24px] sm:rounded-[24px] px-4 pt-[10px] pb-5 shadow-2xl space-y-3"
          >
            <div className="w-[48px] h-[5px] rounded-[3px] bg-[#CCE2E5] mx-auto" />
            <h3 className="text-[20px] font-extrabold text-[#262A2B]">📐 Carpet area</h3>

            {/* Approved floor plan diagram */}
            <div className="rounded-[14px] bg-[#F5FAFB] border border-[#CCE2E5] p-3">
              <svg viewBox="0 0 320 135" className="w-full h-auto">
                <rect x="6" y="6" width="308" height="123" rx="6" fill="#F5FAFB" stroke="#5A3A2E" strokeWidth="6" />
                <rect x="14" y="14" width="96" height="54" fill="#C65A34" fillOpacity="0.18" stroke="#5A3A2E" strokeWidth="2.5" />
                <text x="62" y="45" textAnchor="middle" fontSize="11" fontWeight="700" fill="#262A2B">Bedroom</text>
                <rect x="114" y="14" width="110" height="54" fill="#C65A34" fillOpacity="0.28" stroke="#5A3A2E" strokeWidth="2.5" />
                <text x="169" y="45" textAnchor="middle" fontSize="11" fontWeight="700" fill="#262A2B">Hall</text>
                <rect x="228" y="14" width="78" height="54" fill="#C65A34" fillOpacity="0.18" stroke="#5A3A2E" strokeWidth="2.5" />
                <text x="267" y="45" textAnchor="middle" fontSize="11" fontWeight="700" fill="#262A2B">Kitchen</text>
                <rect x="14" y="72" width="110" height="49" fill="#C65A34" fillOpacity="0.15" stroke="#5A3A2E" strokeWidth="2.5" />
                <text x="69" y="101" textAnchor="middle" fontSize="11" fontWeight="700" fill="#262A2B">Bathroom</text>
                <rect x="128" y="72" width="178" height="49" fill="#C65A34" fillOpacity="0.22" stroke="#5A3A2E" strokeWidth="2.5" />
                <text x="217" y="101" textAnchor="middle" fontSize="11" fontWeight="700" fill="#262A2B">Bedroom</text>
              </svg>
              <div className="mt-2 space-y-1 text-[13.5px] text-[#262A2B] font-semibold">
                <p>■ Carpet area = floor inside the walls</p>
                <p>■ Walls are not counted</p>
              </div>
            </div>

            <div className="rounded-[12px] border-[1.5px] border-[#CCE2E5] p-3 space-y-2">
              <p className="text-[15px] font-extrabold text-[#262A2B]">📏 sq ft and sq m</p>
              <div className="flex items-center gap-3">
                <div className="w-[104px] h-[56px] rounded-[8px] bg-[#EAF6F7] border-2 border-[#51A7B0] flex flex-col items-center justify-center shrink-0">
                  <span className="text-[10px] font-bold text-[#7A6155]">12 ft × 10 ft</span>
                  <span className="text-[13px] font-extrabold text-[#51A7B0]">120 sq ft</span>
                </div>
                <div className="text-[12.5px] text-[#485051] space-y-0.5">
                  <p className="font-bold text-[#262A2B]">Length × width</p>
                  <p>12 ft × 10 ft = 120 sq ft</p>
                  <p>1 sq m = about 10.8 sq ft</p>
                </div>
              </div>
            </div>

            <p className="text-[13px] text-[#485051]">
              📄 Not sure? Write the area from your registry or builder papers.
            </p>

            <button
              type="button"
              onClick={() => setKyaOpen(false)}
              className="w-full h-[50px] rounded-[14px] bg-[#343434] text-white text-[16px] font-extrabold cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Full-screen 55-item Amenities modal */}
      {amenitiesOpen && (
        <div className="fixed inset-0 z-[60] bg-white h-[100dvh] flex flex-col overflow-hidden">
          <div className="h-[60px] px-4 flex items-center justify-between bg-white border-b border-[#D5E7E9] shrink-0">
            <div>
              <h2 className="text-[18px] font-extrabold text-[#262A2B]">Amenities</h2>
              <p className="text-[12.5px] font-semibold text-[#7A6155]">Tap everything your home has. <span className="text-[#51A7B0] font-extrabold">{form.amenities.length} selected</span></p>
            </div>
            <button
              type="button"
              onClick={() => setAmenitiesOpen(false)}
              aria-label="Close"
              className="w-[40px] h-[40px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
            >
              <img src="/ui-icons/05/icon-close-x-18.svg" alt="" width={18} height={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 max-w-md mx-auto w-full">
            {AMENITY_CATEGORIES.map((cat) => (
              <div key={cat.category} className="space-y-2.5">
                <h3 className="text-[13px] font-extrabold text-[#7A5A4C] uppercase tracking-wider">
                  {cat.category}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {cat.items.map((item) => {
                    const selected = form.amenities.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          const next = selected
                            ? form.amenities.filter((x) => x !== item)
                            : [...form.amenities, item];
                          onChange("amenities", next);
                        }}
                        className={`h-[40px] px-3.5 rounded-[12px] text-[13.5px] inline-flex items-center gap-1.5 transition cursor-pointer ${
                          selected
                            ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0] font-extrabold"
                            : "bg-white border-[1.5px] border-[#CCE2E5] text-[#262A2B] font-bold"
                        }`}
                      >
                        <span>{AMENITY_EMOJI_MAP[item] || "✨"}</span>
                        <span>{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Your floor middle modal */}
      {floorModalOpen && totalFloorsNum !== null && (
        <div
          onClick={() => setFloorModalOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] bg-white rounded-[20px] p-4 shadow-2xl max-h-[75vh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <h3 className="text-[18px] font-extrabold text-[#262A2B]">🏢 Your floor</h3>
                <p className="text-[12.5px] text-[#7A6155]">
                  {form.propertyType === "Duplex"
                    ? "Pick 2 or 3 floors next to each other."
                    : `Building has ${totalFloorsNum} ${totalFloorsNum === 1 ? "floor" : "floors"}.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFloorModalOpen(false)}
                aria-label="Close"
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <img src="/ui-icons/05/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>

            {totalFloorsNum > 20 && (
              <div className="mb-3">
                <label className="block text-[12px] font-bold text-[#485051] mb-1">
                  Type floor no. (-1 to {totalFloorsNum}):
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={-1}
                    max={totalFloorsNum}
                    placeholder={`e.g. ${Math.min(15, totalFloorsNum)}`}
                    className="flex-1 h-[40px] px-3 rounded-[10px] border-[1.5px] border-[#CCE2E5] text-[14px] font-bold text-[#262A2B] focus:border-[#51A7B0] outline-none"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const val = parseInt((e.target as HTMLInputElement).value, 10);
                        if (!isNaN(val) && val >= -1 && val <= totalFloorsNum) {
                          toggleFloorOption(val);
                        }
                      }
                    }}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val) && val >= -1 && val <= totalFloorsNum) {
                        if (form.propertyType !== "Duplex") {
                          onChange("floorSelections", [val]);
                        }
                      }
                    }}
                  />
                </div>
              </div>
            )}

            <div className="overflow-y-auto grid grid-cols-3 gap-2 pr-0.5">
              {[-1, ...Array.from({ length: totalFloorsNum + 1 }, (_, i) => i)].map((fl) => {
                const selected = form.floorSelections.includes(fl);
                return (
                  <button
                    key={fl}
                    type="button"
                    onClick={() => toggleFloorOption(fl)}
                    className={`h-[44px] px-2 rounded-[12px] border-[1.5px] text-[13.5px] transition cursor-pointer ${
                      selected
                        ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                        : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                    }`}
                  >
                    {floorLabel(fl)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Facing 3x3 compass middle modal */}
      {facingModalOpen && (
        <div
          onClick={() => setFacingModalOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[350px] bg-white rounded-[20px] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[18px] font-extrabold text-[#262A2B]">🧭 Facing</h3>
                <p className="text-[12.5px] text-[#7A6155]">Which way does the main door face?</p>
              </div>
              <button
                type="button"
                onClick={() => setFacingModalOpen(false)}
                aria-label="Close"
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
              >
                <img src="/ui-icons/05/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  "North West",
                  "North",
                  "North East",
                  "West",
                  "__COMPASS__",
                  "East",
                  "South West",
                  "South",
                  "South East",
                ] as const
              ).map((dir) => {
                if (dir === "__COMPASS__") {
                  return (
                    <div
                      key="compass"
                      className="h-[48px] flex items-center justify-center text-[24px]"
                    >
                      🧭
                    </div>
                  );
                }
                const selected = form.facing === dir;
                return (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => {
                      onClearError("facing");
                      onChange("facing", selected ? "" : dir);
                      setFacingModalOpen(false);
                    }}
                    className={`h-[48px] px-1.5 rounded-[12px] border-[1.5px] text-[13px] transition cursor-pointer ${
                      selected
                        ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                        : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                    }`}
                  >
                    {dir}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                onClearError("facing");
                onChange("facing", form.facing === "Don't know" ? "" : "Don't know");
                setFacingModalOpen(false);
              }}
              className={`w-full h-[46px] rounded-[12px] border-[1.5px] text-[14px] transition cursor-pointer ${
                form.facing === "Don't know"
                  ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                  : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
              }`}
            >
              Don&apos;t know
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
