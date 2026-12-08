"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User,
  Phone,
  Mail,
  MapPin,
  IndianRupee,
  Calendar,
  CheckCircle,
  ShieldCheck,
  Save,
  Home,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { JAIPUR_LOCALITIES, formatPhoneNumber } from "@/lib/utils";
import { TenantPreferences } from "@/types";

export default function TenantProfilePage() {
  const { user, showToast } = useAuth();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  // Preferences
  const [selectedLocalities, setSelectedLocalities] = useState<string[]>([]);
  const [minBudget, setMinBudget] = useState("10000");
  const [maxBudget, setMaxBudget] = useState("35000");
  const [occupantType, setOccupantType] = useState<"family" | "working_professional" | "student" | "any">("family");
  const [moveInDate, setMoveInDate] = useState("");
  const [foodPreference, setFoodPreference] = useState<"veg_only" | "no_preference">("no_preference");

  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setEmail(user.email || "");
      setPhone(user.phone || "");

      if (user.tenantPreferences) {
        setSelectedLocalities(user.tenantPreferences.preferredLocalities || []);
        setMinBudget(String(user.tenantPreferences.minBudget || 10000));
        setMaxBudget(String(user.tenantPreferences.maxBudget || 35000));
        setOccupantType(user.tenantPreferences.occupantType || "family");
        setMoveInDate(user.tenantPreferences.moveInDate || "");
        setFoodPreference(user.tenantPreferences.foodPreference || "no_preference");
      }
    }
  }, [user]);

  const toggleLocality = (loc: string) => {
    setSelectedLocalities((prev) =>
      prev.includes(loc) ? prev.filter((l) => l !== loc) : [...prev, loc]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const preferences: TenantPreferences = {
        preferredLocalities: selectedLocalities,
        minBudget: parseInt(minBudget) || 5000,
        maxBudget: parseInt(maxBudget) || 50000,
        propertyTypes: ["Apartment", "Builder Floor", "Independent House"],
        bhkOptions: ["1 BHK", "2 BHK", "3 BHK"],
        moveInDate: moveInDate || new Date().toISOString().split("T")[0],
        occupantType,
        foodPreference,
      };

      const res = await fetch("/api/users/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          name,
          email,
          tenantPreferences: preferences,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast("Profile & Nagpur rental preferences saved successfully!", "success");
      } else {
        showToast(data.error || "Failed to update profile", "error");
      }
    } catch {
      showToast("Network error saving profile", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <div className="card-heritage p-8 bg-white border-2 border-[#CCE2E5] shadow-xl space-y-4 rounded-3xl">
          <h1 className="text-xl font-black text-[#262A2B]">Sign in to edit your profile</h1>
          <Link href="/login" className="btn-terracotta text-xs py-3 px-6 justify-center font-bold shadow-md">
            Sign In →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B]">
          Tenant Profile & Rental Preferences
        </h1>
        <p className="text-xs text-[#485051] mt-0.5 font-medium">
          Set your preferred Nagpur localities and budget to get personalized home discovery.
        </p>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-6">
        {/* ── Personal Info Card ── */}
        <div className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-4">
          <h2 className="font-black text-base text-[#262A2B] flex items-center gap-2">
            <User size={18} className="text-[#51A7B0]" /> Personal Information
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-heritage text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">Mobile Phone (India)</label>
              <input
                type="text"
                disabled
                value={formatPhoneNumber(phone)}
                className="input-heritage text-xs font-bold bg-[#EFF7F8] text-[#2B6E76]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#262A2B] mb-1">Email Address (Optional)</label>
              <input
                type="email"
                placeholder="name@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-heritage text-xs"
              />
            </div>
          </div>
        </div>

        {/* ── Rental Preferences Card ── */}
        <div className="card-heritage p-6 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-5">
          <h2 className="font-black text-base text-[#262A2B] flex items-center gap-2">
            <Home size={18} className="text-[#51A7B0]" /> Nagpur Rental Preferences
          </h2>

          {/* Localities Selection */}
          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-2">
              Preferred Nagpur Localities (Select all that apply)
            </label>
            <div className="flex flex-wrap gap-2">
              {JAIPUR_LOCALITIES.map((loc) => {
                const selected = selectedLocalities.includes(loc);
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => toggleLocality(loc)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      selected
                        ? "bg-[#51A7B0] text-white border-[#51A7B0] shadow-2xs"
                        : "bg-[#EFF7F8] text-[#343434] border-[#CCE2E5] hover:bg-[#E2F1F3]"
                    }`}
                  >
                    {selected ? "✓ " : "+ "}
                    {loc}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Budget Range */}
          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-2">
              Target Monthly Budget Range (₹)
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-[#616D6E] font-medium block mb-1">Minimum Budget</span>
                <input
                  type="number"
                  value={minBudget}
                  onChange={(e) => setMinBudget(e.target.value)}
                  className="input-heritage text-xs font-bold"
                />
              </div>
              <div>
                <span className="text-[11px] text-[#616D6E] font-medium block mb-1">Maximum Budget</span>
                <input
                  type="number"
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(e.target.value)}
                  className="input-heritage text-xs font-bold"
                />
              </div>
            </div>
          </div>

          {/* Tenant Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tenant-occupant-type" className="block text-xs font-bold text-[#262A2B] mb-1">I am renting as</label>
              <select
                id="tenant-occupant-type"
                value={occupantType}
                onChange={(e) => setOccupantType(e.target.value as any)}
                className="input-heritage text-xs font-bold text-[#262A2B]"
              >
                <option value="family">Family</option>
                <option value="working_professional">Working Professional</option>
                <option value="student">Student</option>
                <option value="any">Individual / Anyone</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">Target Move-in Date</label>
              <input
                type="date"
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
                className="input-heritage text-xs font-bold"
              />
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex justify-end gap-3">
          <Link href="/app/tenant/home" className="btn-sandstone text-xs py-3 px-6 font-bold">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="btn-terracotta text-xs py-3 px-7 font-black shadow-lg flex items-center gap-2"
          >
            {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
            <span>Save Profile Preferences</span>
          </button>
        </div>
      </form>
    </div>
  );
}
