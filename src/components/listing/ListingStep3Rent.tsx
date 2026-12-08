"use client";

import { useState } from "react";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import {
  format12hTime,
  formatEffectiveCallDays,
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

const ELECTRICITY_OPTIONS = [
  { id: "Sub-meter", emoji: "📟", label: "Sub-meter" },
  { id: "JVVNL bill", emoji: "🧾", label: "JVVNL bill" },
  { id: "Included in rent", emoji: "✅", label: "Included in rent" },
  { id: "Shared equally", emoji: "➗", label: "Shared equally" },
  { id: "Fixed monthly", emoji: "🗓️", label: "Fixed monthly" },
];

const WATER_OPTIONS = [
  { id: "Included in rent", emoji: "✅", label: "Included in rent" },
  { id: "Water meter", emoji: "⏲️", label: "Water meter" },
  { id: "Fixed monthly", emoji: "🗓️", label: "Fixed monthly" },
  { id: "Shared equally", emoji: "➗", label: "Shared equally" },
  { id: "Water tanker", emoji: "🚛", label: "Water tanker" },
];

const CALL_SLOTS = [
  { id: "Morning 9–12", emoji: "🌅", label: "Morning 9–12" },
  { id: "Afternoon 12–4", emoji: "☀️", label: "Afternoon 12–4" },
  { id: "Evening 4–8:30", emoji: "🌆", label: "Evening 4–8:30" },
];

const ALL_WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const UNIQUE_CHIPS = [
  { label: "Good sunlight", emoji: "☀️" },
  { label: "Near metro", emoji: "🚇" },
  { label: "Park facing", emoji: "🌳" },
  { label: "Market nearby", emoji: "🛒" },
  { label: "School nearby", emoji: "🏫" },
  { label: "Airy rooms", emoji: "🌬️" },
];

function ErrorLine({ msg }: { msg?: string }) {
  if (!msg) return null;
  return (
    <p className="mt-2 flex items-start gap-1.5 text-[13.5px] font-bold leading-[18px] text-[#B3261E]">
      <img src="/ui-icons/06/icon-error-alert-15.svg" alt="" width={15} height={15} className="mt-[1px] shrink-0" />
      <span>{msg}</span>
    </p>
  );
}

function formatINR(num: number): string {
  return num.toLocaleString("en-IN");
}

function getTodayAndSixMonths(): { min: string; max: string } {
  const now = new Date();
  const future = new Date(now);
  future.setMonth(future.getMonth() + 6);
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { min: toIso(now), max: toIso(future) };
}

export default function ListingStep3Rent({
  form,
  errors,
  onChange,
  onPatch,
  onClearError,
  fieldRefs,
}: Props) {
  const [customDepositOpen, setCustomDepositOpen] = useState(false);
  const [customDepositDraft, setCustomDepositDraft] = useState(form.depositAmount);
  const [customDepositErr, setCustomDepositErr] = useState<string | null>(null);

  const [callKyaOpen, setCallKyaOpen] = useState(false);
  const [customHoursOpen, setCustomHoursOpen] = useState(false);
  const [customStartDraft, setCustomStartDraft] = useState(form.callTimeCustomStart);
  const [customEndDraft, setCustomEndDraft] = useState(form.callTimeCustomEnd);
  const [customHoursErr, setCustomHoursErr] = useState<string | null>(null);

  const [customDaysOpen, setCustomDaysOpen] = useState(false);
  useBodyScrollLock(customDepositOpen || customHoursOpen || customDaysOpen || callKyaOpen);

  const rentNum = parseInt(form.rent || "0", 10);
  const { min: minDate, max: maxDate } = getTodayAndSixMonths();

  const toggleCallSlot = (slotId: string) => {
    onClearError("callTime");
    const exists = form.callTimeSlots.includes(slotId);
    const next = exists
      ? form.callTimeSlots.filter((s) => s !== slotId)
      : [...form.callTimeSlots, slotId];
    onPatch({ callTimeIsCustom: false, callTimeSlots: next });
  };

  const toggleAnytime = () => {
    onClearError("callTime");
    const allThree = CALL_SLOTS.every((s) => form.callTimeSlots.includes(s.id));
    if (allThree && !form.callTimeIsCustom) {
      onPatch({ callTimeSlots: [], callTimeIsCustom: false });
    } else {
      onPatch({
        callTimeIsCustom: false,
        callTimeSlots: CALL_SLOTS.map((s) => s.id),
      });
    }
  };

  const isAnytimeSelected =
    !form.callTimeIsCustom && CALL_SLOTS.every((s) => form.callTimeSlots.includes(s.id));

  const handleOpenCustomDays = () => {
    onClearError("callDays");
    let seedDays = [...form.callDaysList];
    if (form.callDaysPreset === "Every day") seedDays = [...ALL_WEEK_DAYS];
    else if (form.callDaysPreset === "Mon–Sat") seedDays = ALL_WEEK_DAYS.slice(0, 6);
    else if (form.callDaysPreset === "Weekdays only") seedDays = ALL_WEEK_DAYS.slice(0, 5);
    onPatch({
      callDaysPreset: "Custom",
      callDaysList: seedDays,
    });
    setCustomDaysOpen(true);
  };

  const toggleUniqueChip = (chipLabel: string) => {
    const exists = form.uniqueHighlights.includes(chipLabel);
    const currentText = form.description;
    if (exists) {
      const nextChips = form.uniqueHighlights.filter((c) => c !== chipLabel);
      // Remove exact phrase cleanly
      const cleaned = currentText
        .replace(new RegExp(`(^|[,\\s·]+)${chipLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "gi"), "")
        .replace(/^[,\\s·]+|[,\\s·]+$/g, "");
      onPatch({ uniqueHighlights: nextChips, description: cleaned.slice(0, 500) });
    } else {
      const nextChips = [...form.uniqueHighlights, chipLabel];
      const appended = currentText.trim()
        ? `${currentText.trim()}, ${chipLabel}`
        : chipLabel;
      onPatch({ uniqueHighlights: nextChips, description: appended.slice(0, 500) });
    }
  };

  const draftDepNum = parseInt(customDepositDraft || "0", 10);

  return (
    <div className="bg-white rounded-[20px] border border-[#CCE2E5] px-4 py-[18px] shadow-[0_2px_12px_rgba(44,29,24,0.04)] space-y-[28px]">
      {/* 1. Monthly rent * + Rent is negotiable */}
      <div
        ref={(el) => {
          fieldRefs.current.rent = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
          Monthly rent <span className="text-[#51A7B0]">*</span>
        </label>
        <div
          className={`h-[52px] rounded-[14px] px-3.5 bg-white flex items-center gap-2 transition ${
            errors.rent
              ? "border-2 border-[#B3261E]"
              : "border-2 border-[#CCE2E5] focus-within:border-[#51A7B0]"
          }`}
        >
          <span className="text-[16px] font-bold text-[#262A2B] shrink-0">₹</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={7}
            value={form.rent}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 7);
              onClearError("rent");
              onChange("rent", digits);
            }}
            className="flex-1 min-w-0 h-full bg-transparent text-[16px] font-bold text-[#262A2B] outline-none"
          />
          <span className="text-[14px] font-semibold text-[#7A6155] shrink-0">/ month</span>
        </div>
        <ErrorLine msg={errors.rent} />

        <label className="mt-3 inline-flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={form.negotiable}
            onChange={(e) => onChange("negotiable", e.target.checked)}
            className="sr-only"
          />
          <span
            className={`w-[22px] h-[22px] rounded-[6px] border-2 flex items-center justify-center transition shrink-0 ${
              form.negotiable
                ? "bg-[#343434] border-[#343434] text-white"
                : "bg-white border-[#C9B49A]"
            }`}
          >
            {form.negotiable && (
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                <path
                  d="M2.5 7.2L5.6 10.3L11.5 3.8"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </span>
          <span className="text-[14.5px] font-semibold text-[#262A2B]">Rent is negotiable</span>
        </label>
      </div>

      {/* 2. Security deposit * */}
      <div
        ref={(el) => {
          fieldRefs.current.deposit = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          Security deposit <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {(["No deposit", "1 month", "2 months", "Custom"] as const).map((opt) => {
            const selected = form.depositType === opt;
            const customLabel =
              opt === "Custom" && selected && form.depositAmount
                ? `Custom · ₹${formatINR(parseInt(form.depositAmount, 10) || 0)}`
                : opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onClearError("deposit");
                  if (opt === "Custom") {
                    setCustomDepositDraft(form.depositAmount || "");
                    setCustomDepositErr(null);
                    setCustomDepositOpen(true);
                    return;
                  }
                  if (selected) {
                    onPatch({ depositType: "", depositAmount: "" });
                  } else {
                    onPatch({ depositType: opt, depositAmount: "" });
                  }
                }}
                className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] transition cursor-pointer ${
                  selected
                    ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                    : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                }`}
              >
                {customLabel}
              </button>
            );
          })}
        </div>

        {(form.depositType === "1 month" || form.depositType === "2 months") && rentNum > 0 && (
          <div className="mt-2.5 bg-[#F6EADB] rounded-[10px] px-3 py-2 text-[13.5px] text-[#262A2B]">
            Deposit ={" "}
            <strong className="font-extrabold">
              ₹{formatINR(rentNum * (form.depositType === "1 month" ? 1 : 2))}
            </strong>{" "}
            ({form.depositType === "1 month" ? 1 : 2} × ₹{formatINR(rentNum)})
          </div>
        )}
        <ErrorLine msg={errors.deposit} />
      </div>

      {/* 3. Maintenance * */}
      <div
        ref={(el) => {
          fieldRefs.current.maintenance = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          Maintenance <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {(["Included in rent", "Extra"] as const).map((opt) => {
            const selected = form.maintenanceType === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onClearError("maintenance");
                  onClearError("maintenanceAmount");
                  if (selected) {
                    onPatch({ maintenanceType: "", maintenanceAmount: "" });
                  } else if (opt === "Included in rent") {
                    onPatch({ maintenanceType: "Included in rent", maintenanceAmount: "" });
                  } else {
                    onChange("maintenanceType", "Extra");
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
        <ErrorLine msg={errors.maintenance} />

        {form.maintenanceType === "Extra" && (
          <div
            ref={(el) => {
              fieldRefs.current.maintenanceAmount = el;
            }}
            className="mt-3 pl-3 border-l-[3px] border-[#F2C9BB]"
          >
            <label className="block text-[14px] font-bold text-[#262A2B] mb-2">
              Maintenance amount
            </label>
            <div
              className={`w-full h-[52px] rounded-[14px] px-3.5 bg-white flex items-center gap-2 ${
                errors.maintenanceAmount
                  ? "border-2 border-[#B3261E]"
                  : "border-2 border-[#CCE2E5] focus-within:border-[#51A7B0]"
              }`}
            >
              <span className="text-[16px] font-bold text-[#262A2B]">₹</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={form.maintenanceAmount}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "").slice(0, 6);
                  onClearError("maintenanceAmount");
                  onChange("maintenanceAmount", d);
                }}
                className="flex-1 min-w-0 h-full bg-transparent text-[15px] font-bold text-[#262A2B] outline-none"
              />
              <span className="text-[14px] font-semibold text-[#7A6155]">/ month</span>
            </div>
            <ErrorLine msg={errors.maintenanceAmount} />
          </div>
        )}
      </div>

      {/* 4. ⚡ Electricity bill * */}
      <div
        ref={(el) => {
          fieldRefs.current.electricity = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          ⚡ Electricity bill <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {ELECTRICITY_OPTIONS.map((opt) => {
            const selected = form.electricityType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onClearError("electricity");
                  onClearError("electricityRate");
                  onClearError("electricityFixedAmount");
                  if (selected) {
                    onPatch({
                      electricityType: "",
                      electricityRate: "",
                      electricityFixedAmount: "",
                    });
                  } else {
                    onPatch({
                      electricityType: opt.id,
                      electricityRate: opt.id === "Sub-meter" ? form.electricityRate : "",
                      electricityFixedAmount:
                        opt.id === "Fixed monthly" ? form.electricityFixedAmount : "",
                    });
                  }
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
        <ErrorLine msg={errors.electricity} />

        {form.electricityType === "Sub-meter" && (
          <div
            ref={(el) => {
              fieldRefs.current.electricityRate = el;
            }}
            className="mt-3 pl-3 border-l-[3px] border-[#F2C9BB]"
          >
            <label className="block text-[14px] font-bold text-[#262A2B] mb-2">
              Rate per unit
            </label>
            <div
              className={`w-full h-[52px] rounded-[14px] px-3.5 bg-white flex items-center gap-2 ${
                errors.electricityRate
                  ? "border-2 border-[#B3261E]"
                  : "border-2 border-[#CCE2E5] focus-within:border-[#51A7B0]"
              }`}
            >
              <span className="text-[16px] font-bold text-[#262A2B]">₹</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={form.electricityRate}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "").slice(0, 4);
                  onClearError("electricityRate");
                  onChange("electricityRate", d);
                }}
                className="flex-1 min-w-0 h-full bg-transparent text-[15px] font-bold text-[#262A2B] outline-none"
              />
              <span className="text-[14px] font-semibold text-[#7A6155]">/ unit</span>
            </div>
            <ErrorLine msg={errors.electricityRate} />
          </div>
        )}

        {form.electricityType === "Fixed monthly" && (
          <div
            ref={(el) => {
              fieldRefs.current.electricityFixedAmount = el;
            }}
            className="mt-3 pl-3 border-l-[3px] border-[#F2C9BB]"
          >
            <label className="block text-[14px] font-bold text-[#262A2B] mb-2">
              Fixed electricity amount
            </label>
            <div
              className={`w-full h-[52px] rounded-[14px] px-3.5 bg-white flex items-center gap-2 ${
                errors.electricityFixedAmount
                  ? "border-2 border-[#B3261E]"
                  : "border-2 border-[#CCE2E5] focus-within:border-[#51A7B0]"
              }`}
            >
              <span className="text-[16px] font-bold text-[#262A2B]">₹</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={form.electricityFixedAmount}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "").slice(0, 6);
                  onClearError("electricityFixedAmount");
                  onChange("electricityFixedAmount", d);
                }}
                className="flex-1 min-w-0 h-full bg-transparent text-[15px] font-bold text-[#262A2B] outline-none"
              />
              <span className="text-[14px] font-semibold text-[#7A6155]">/ month</span>
            </div>
            <ErrorLine msg={errors.electricityFixedAmount} />
          </div>
        )}
      </div>

      {/* 5. 💧 Water bill * */}
      <div
        ref={(el) => {
          fieldRefs.current.water = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          💧 Water bill <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {WATER_OPTIONS.map((opt) => {
            const selected = form.waterType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onClearError("water");
                  onClearError("waterFixedAmount");
                  if (selected) {
                    onPatch({ waterType: "", waterFixedAmount: "" });
                  } else {
                    onPatch({
                      waterType: opt.id,
                      waterFixedAmount: opt.id === "Fixed monthly" ? form.waterFixedAmount : "",
                    });
                  }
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
        <ErrorLine msg={errors.water} />

        {form.waterType === "Fixed monthly" && (
          <div
            ref={(el) => {
              fieldRefs.current.waterFixedAmount = el;
            }}
            className="mt-3 pl-3 border-l-[3px] border-[#F2C9BB]"
          >
            <label className="block text-[14px] font-bold text-[#262A2B] mb-2">
              Fixed water amount
            </label>
            <div
              className={`w-full h-[52px] rounded-[14px] px-3.5 bg-white flex items-center gap-2 ${
                errors.waterFixedAmount
                  ? "border-2 border-[#B3261E]"
                  : "border-2 border-[#CCE2E5] focus-within:border-[#51A7B0]"
              }`}
            >
              <span className="text-[16px] font-bold text-[#262A2B]">₹</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={form.waterFixedAmount}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "").slice(0, 6);
                  onClearError("waterFixedAmount");
                  onChange("waterFixedAmount", d);
                }}
                className="flex-1 min-w-0 h-full bg-transparent text-[15px] font-bold text-[#262A2B] outline-none"
              />
              <span className="text-[14px] font-semibold text-[#7A6155]">/ month</span>
            </div>
            <ErrorLine msg={errors.waterFixedAmount} />
          </div>
        )}
      </div>

      {/* 6. 📅 Available from * */}
      <div
        ref={(el) => {
          fieldRefs.current.availableFrom = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          📅 Available from <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {(["Immediately", "Pick a date"] as const).map((opt) => {
            const selected = form.availableFromType === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onClearError("availableFrom");
                  onClearError("availableFromDate");
                  if (selected) {
                    onPatch({ availableFromType: "", availableFromDate: "" });
                  } else if (opt === "Immediately") {
                    onPatch({ availableFromType: "Immediately", availableFromDate: "" });
                  } else {
                    onChange("availableFromType", "Pick a date");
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
        <ErrorLine msg={errors.availableFrom} />

        {form.availableFromType === "Pick a date" && (
          <div
            ref={(el) => {
              fieldRefs.current.availableFromDate = el;
            }}
            className="mt-3 pl-3 border-l-[3px] border-[#F2C9BB]"
          >
            <label className="block text-[14px] font-bold text-[#262A2B] mb-2">Date</label>
            <div
              className={`relative h-[52px] rounded-[14px] px-3.5 bg-white flex items-center ${
                errors.availableFromDate
                  ? "border-2 border-[#B3261E]"
                  : "border-2 border-[#CCE2E5] focus-within:border-[#51A7B0]"
              }`}
            >
              <input
                type="date"
                min={minDate}
                max={maxDate}
                value={form.availableFromDate}
                onChange={(e) => {
                  onClearError("availableFromDate");
                  onChange("availableFromDate", e.target.value);
                }}
                className="w-full h-full bg-transparent text-[15px] font-semibold text-[#262A2B] outline-none pr-8"
              />
              <img
                src="/ui-icons/06/icon-calendar-18.svg"
                alt=""
                width={18}
                height={18}
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
              />
            </div>
            <ErrorLine msg={errors.availableFromDate} />
          </div>
        )}
      </div>

      {/* 7. 📞 When can renters contact you? * ⓘ क्या है? */}
      <div
        ref={(el) => {
          fieldRefs.current.callTime = el;
        }}
      >
        <div className="flex items-center gap-2 mb-2.5 flex-wrap">
          <label className="text-[15px] font-bold text-[#262A2B]">
            📞 When can renters contact you? <span className="text-[#51A7B0]">*</span>
          </label>
          <button
            type="button"
            onClick={() => setCallKyaOpen(true)}
            className="inline-flex items-center gap-1 text-[12px] font-extrabold text-[#51A7B0] cursor-pointer"
          >
            <img src="/ui-icons/06/icon-info-kya-14.svg" alt="" width={14} height={14} />
            <span>क्या है?</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {CALL_SLOTS.map((slot) => {
            const selected = !form.callTimeIsCustom && form.callTimeSlots.includes(slot.id);
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => toggleCallSlot(slot.id)}
                className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] inline-flex items-center gap-1.5 transition cursor-pointer ${
                  selected
                    ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0] font-extrabold"
                    : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                }`}
              >
                <span className="text-[17px] leading-none">{slot.emoji}</span>
                <span>{slot.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={toggleAnytime}
            className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] inline-flex items-center gap-1.5 transition cursor-pointer ${
              isAnytimeSelected
                ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0] font-extrabold"
                : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
            }`}
          >
            <span className="text-[17px] leading-none">🕘</span>
            <span>Anytime 9–8:30</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCustomStartDraft(form.callTimeCustomStart);
              setCustomEndDraft(form.callTimeCustomEnd);
              setCustomHoursErr(null);
              setCustomHoursOpen(true);
            }}
            className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] inline-flex items-center gap-1.5 transition cursor-pointer ${
              form.callTimeIsCustom
                ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0] font-extrabold"
                : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
            }`}
          >
            <span className="text-[17px] leading-none">⏰</span>
            <span>
              {form.callTimeIsCustom
                ? `Custom · ${format12hTime(form.callTimeCustomStart)} – ${format12hTime(
                    form.callTimeCustomEnd
                  )}`
                : "Custom"}
            </span>
          </button>
        </div>
        <ErrorLine msg={errors.callTime} />
      </div>

      {/* 8. Which days? * */}
      <div
        ref={(el) => {
          fieldRefs.current.callDays = el;
        }}
      >
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2.5">
          Which days? <span className="text-[#51A7B0]">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {(["Every day", "Mon–Sat", "Weekdays only"] as const).map((preset) => {
            const selected = form.callDaysPreset === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  onClearError("callDays");
                  if (selected) {
                    onPatch({ callDaysPreset: "", callDaysList: [] });
                  } else {
                    onPatch({ callDaysPreset: preset, callDaysList: [] });
                  }
                }}
                className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] transition cursor-pointer ${
                  selected
                    ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                    : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                }`}
              >
                {preset}
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleOpenCustomDays}
            className={`h-[40px] px-4 rounded-[20px] border-[1.5px] text-[14px] transition cursor-pointer ${
              form.callDaysPreset === "Custom"
                ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
            }`}
          >
            {form.callDaysPreset === "Custom" && form.callDaysList.length > 0
              ? `Custom · ${formatEffectiveCallDays(form)}`
              : "Custom"}
          </button>
        </div>
        <ErrorLine msg={errors.callDays} />
      </div>

      {/* 9. ✨ Make your property unique */}
      <div>
        <label className="block text-[15px] font-bold text-[#262A2B] mb-2">
          ✨ Make your property unique
        </label>
        <textarea
          maxLength={500}
          value={form.description}
          onChange={(e) => onChange("description", e.target.value.slice(0, 500))}
          className="w-full min-h-[92px] p-3.5 rounded-[14px] border-2 border-[#CCE2E5] focus:border-[#51A7B0] bg-white text-[14.5px] text-[#262A2B] outline-none resize-y"
        />
        <div className="flex justify-end mt-1 mb-2.5">
          <span className="text-[12px] text-[#7A6155]">{form.description.length}/500</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {UNIQUE_CHIPS.map((chip) => {
            const selected = form.uniqueHighlights.includes(chip.label);
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => toggleUniqueChip(chip.label)}
                className={`h-[40px] px-3.5 rounded-[20px] text-[13.5px] inline-flex items-center gap-1.5 transition cursor-pointer ${
                  selected
                    ? "bg-[#EAF6F7] border-2 border-[#51A7B0] text-[#51A7B0] font-extrabold"
                    : "bg-white border-[1.5px] border-dashed border-[#CCE2E5] text-[#262A2B] font-bold"
                }`}
              >
                <span className="text-[16px] leading-none">{chip.emoji}</span>
                <span>{selected ? chip.label : `+ ${chip.label}`}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Deposit Middle Modal */}
      {customDepositOpen && (
        <div
          onClick={() => setCustomDepositOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] bg-white rounded-[20px] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[18px] font-extrabold text-[#262A2B]">Custom deposit</h3>
                <p className="text-[13px] text-[#485051] mt-0.5">
                  Enter the deposit you want from the renter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomDepositOpen(false)}
                aria-label="Close"
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <img src="/ui-icons/06/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>

            <div>
              <div className="h-[60px] px-4 rounded-[14px] border-2 border-[#CCE2E5] focus-within:border-[#51A7B0] flex items-center gap-2">
                <span className="text-[24px] font-extrabold text-[#262A2B]">₹</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={8}
                  value={customDepositDraft}
                  onChange={(e) => {
                    const d = e.target.value.replace(/\D/g, "").slice(0, 8);
                    setCustomDepositDraft(d);
                    setCustomDepositErr(null);
                  }}
                  className="flex-1 min-w-0 h-full bg-transparent text-[24px] font-extrabold text-[#262A2B] outline-none"
                />
              </div>
              {customDepositErr && <ErrorLine msg={customDepositErr} />}

              {rentNum > 0 && draftDepNum > 0 && (
                <div className="mt-2.5 bg-[#F6EADB] rounded-[10px] px-3 py-2 text-[13px] font-semibold text-[#262A2B]">
                  = {(draftDepNum / rentNum).toFixed(1)} months of rent (₹{formatINR(rentNum)} /
                  month)
                </div>
              )}
            </div>

            {rentNum > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {[3, 6].map((m) => {
                  const val = rentNum * m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onClearError("deposit");
                        onPatch({ depositType: "Custom", depositAmount: String(val) });
                        setCustomDepositOpen(false);
                      }}
                      className="h-[42px] px-2 rounded-[12px] border-[1.5px] border-[#CCE2E5] bg-[#F5FAFB] text-[12.5px] font-extrabold text-[#262A2B] cursor-pointer"
                    >
                      {m} months · ₹{formatINR(val)}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (!draftDepNum || draftDepNum < 1) {
                  setCustomDepositErr("Deposit is too low.");
                  return;
                }
                if (rentNum > 0 && draftDepNum > rentNum * 12) {
                  setCustomDepositErr("Deposit is too high.");
                  return;
                }
                onClearError("deposit");
                onPatch({ depositType: "Custom", depositAmount: String(draftDepNum) });
                setCustomDepositOpen(false);
              }}
              className="w-full h-[50px] rounded-[14px] bg-[#343434] text-white text-[15.5px] font-extrabold cursor-pointer"
            >
              Save deposit
            </button>
          </div>
        </div>
      )}

      {/* Call time क्या है? Visual Bar Modal */}
      {callKyaOpen && (
        <div
          onClick={() => setCallKyaOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] bg-white rounded-[20px] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold text-[#262A2B]">📞 Call time</h3>
              <button
                type="button"
                onClick={() => setCallKyaOpen(false)}
                aria-label="Close"
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
              >
                <img src="/ui-icons/06/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>

            <div>
              <div
                className="relative h-[24px] rounded-[12px] overflow-hidden flex items-center justify-between px-2.5"
                style={{
                  background: "linear-gradient(90deg, #1F1B33 0%, #3E3550 100%)",
                }}
              >
                <span className="text-[10px] font-extrabold text-[#E9E3F5] z-10">🌙 Night</span>
                <div
                  className="absolute top-0 bottom-0 flex items-center justify-center rounded-[12px]"
                  style={{
                    left: "24%",
                    width: "52%",
                    background: "linear-gradient(90deg, #F2A541 0%, #51A7B0 100%)",
                  }}
                >
                  <span className="text-[10.5px] font-extrabold text-white whitespace-nowrap px-1">
                    ☀️ Renters can call you
                  </span>
                </div>
                <span className="text-[10px] font-extrabold text-[#E9E3F5] z-10">Night 🌙</span>
              </div>
              <div className="relative h-5 mt-1 text-[11px] font-bold text-[#7A6155]">
                <span className="absolute left-[24%] -translate-x-1/2">9 AM</span>
                <span className="absolute left-[76%] -translate-x-1/2">8:30 PM</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="rounded-[12px] bg-[#F5FAFB] px-3 py-2.5 text-[13px] text-[#262A2B]">
                ✅ <strong>In your time</strong> — Renters can call you or WhatsApp you
              </div>
              <div className="rounded-[12px] bg-[#F5FAFB] px-3 py-2.5 text-[13px] text-[#262A2B]">
                🌙 <strong>Outside your time</strong> — You show as Offline. Renters cannot call.
                They can ask for a visit.
              </div>
              <div className="rounded-[12px] bg-[#F5FAFB] px-3 py-2.5 text-[13px] text-[#262A2B]">
                ✏️ <strong>Change anytime</strong> — In My Listings → Calling hours
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCallKyaOpen(false)}
              className="w-full h-[48px] rounded-[14px] bg-[#343434] text-white text-[15.5px] font-extrabold cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Custom Calling Hours Modal */}
      {customHoursOpen && (
        <div
          onClick={() => setCustomHoursOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] bg-white rounded-[20px] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold text-[#262A2B]">Custom Calling Hours</h3>
              <button
                type="button"
                onClick={() => setCustomHoursOpen(false)}
                aria-label="Close"
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
              >
                <img src="/ui-icons/06/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-bold text-[#262A2B] mb-1.5">
                  Start Time
                </label>
                <input
                  type="time"
                  value={customStartDraft}
                  onChange={(e) => {
                    setCustomStartDraft(e.target.value);
                    setCustomHoursErr(null);
                  }}
                  className="w-full h-[48px] px-3 rounded-[12px] border-2 border-[#CCE2E5] text-[14px] font-bold text-[#262A2B]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-bold text-[#262A2B] mb-1.5">
                  End Time
                </label>
                <input
                  type="time"
                  value={customEndDraft}
                  onChange={(e) => {
                    setCustomEndDraft(e.target.value);
                    setCustomHoursErr(null);
                  }}
                  className="w-full h-[48px] px-3 rounded-[12px] border-2 border-[#CCE2E5] text-[14px] font-bold text-[#262A2B]"
                />
              </div>
            </div>
            {customHoursErr && <ErrorLine msg={customHoursErr} />}

            <button
              type="button"
              onClick={() => {
                if (!customStartDraft || !customEndDraft || customEndDraft <= customStartDraft) {
                  setCustomHoursErr("End time must be after start time");
                  return;
                }
                onClearError("callTime");
                onPatch({
                  callTimeIsCustom: true,
                  callTimeSlots: [],
                  callTimeCustomStart: customStartDraft,
                  callTimeCustomEnd: customEndDraft,
                });
                setCustomHoursOpen(false);
              }}
              className="w-full h-[48px] rounded-[14px] bg-[#343434] text-white text-[15.5px] font-extrabold cursor-pointer"
            >
              Set Hours
            </button>
          </div>
        </div>
      )}

      {/* Custom Days Middle Modal (no Save button, closes with × or outside tap) */}
      {customDaysOpen && (
        <div
          onClick={() => setCustomDaysOpen(false)}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] bg-white rounded-[20px] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-[18px]">
              <div>
                <h3 className="text-[18px] font-extrabold text-[#262A2B]">Custom days</h3>
                <p className="text-[12.5px] text-[#7A6155]">Tap the days renters can call you.</p>
              </div>
              <button
                type="button"
                onClick={() => setCustomDaysOpen(false)}
                aria-label="Close"
                className="w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center cursor-pointer"
              >
                <img src="/ui-icons/06/icon-close-x-18.svg" alt="" width={18} height={18} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {ALL_WEEK_DAYS.map((day) => {
                const selected = form.callDaysList.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      const next = selected
                        ? form.callDaysList.filter((d) => d !== day)
                        : [...form.callDaysList, day].sort(
                            (a, b) => ALL_WEEK_DAYS.indexOf(a) - ALL_WEEK_DAYS.indexOf(b)
                          );
                      onPatch({ callDaysPreset: "Custom", callDaysList: next });
                    }}
                    className={`h-[42px] rounded-[12px] border-[1.5px] text-[12.5px] transition cursor-pointer ${
                      selected
                        ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                        : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold"
                    }`}
                  >
                    {day}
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
