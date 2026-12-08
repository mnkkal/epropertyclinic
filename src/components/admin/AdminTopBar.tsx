"use client";

import React from "react";
import Link from "next/link";
import {
  Search,
  RotateCcw,
  ExternalLink,
  ShieldCheck,
  Building,
  MapPin,
  Sparkles,
} from "lucide-react";
import type { AdminStaffRole } from "@/types";

interface AdminTopBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onRefresh: () => void;
  loading: boolean;
  adminUser: {
    name: string;
    adminTitle?: string;
    adminStaffRole?: AdminStaffRole;
  } | null;
  totalProperties: number;
  soundEnabled?: boolean;
  soundUnlocked?: boolean;
  onToggleSound?: () => void;
}

export default function AdminTopBar({
  searchQuery,
  onSearchChange,
  onRefresh,
  loading,
  adminUser,
  totalProperties,
  soundEnabled = true,
  soundUnlocked = false,
  onToggleSound,
}: AdminTopBarProps) {
  return (
    <header className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-4 sm:px-6 py-3">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* ── Left: Universal Search ── */}
        <div className="relative flex-1 max-w-lg">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by Property ID, Mobile, Locality, or Owner name..."
            className="w-full pl-9 pr-4 py-2 bg-slate-800/80 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#51A7B0] focus:ring-1 focus:ring-[#51A7B0] transition"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs font-bold"
            >
              ✕
            </button>
          )}
        </div>

        {/* ── Right: Operations Badges & Actions ── */}
        <div className="flex items-center gap-2.5 justify-end flex-wrap">
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                !soundUnlocked
                  ? "bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30"
                  : soundEnabled
                  ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30"
                  : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
              }`}
              title={
                !soundUnlocked
                  ? "Click once to turn on call back chime sound"
                  : soundEnabled
                  ? "Call back chime sound is on"
                  : "Call back chime sound is off"
              }
            >
              <img
                src="/icons/need-help/emoji-new-call-back-request@2x.png"
                alt=""
                width={15}
                height={15}
                className="w-[15px] h-[15px] object-contain"
              />
              <span>
                {!soundUnlocked
                  ? "Click once to turn on sound"
                  : soundEnabled
                  ? "Sound on"
                  : "Sound off"}
              </span>
            </button>
          )}

          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-xs font-bold text-slate-300">
            <MapPin size={13} className="text-[#51A7B0]" />
            <span>Nagpur Desk</span>
            <span className="text-slate-500">•</span>
            <span className="text-emerald-400">{totalProperties} Properties</span>
          </div>

          <button
            onClick={onRefresh}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-bold border border-slate-700 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Refresh database records in real-time"
          >
            <RotateCcw size={14} className={loading ? "animate-spin text-[#51A7B0]" : ""} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <Link
            href="/"
            target="_blank"
            className="px-3.5 py-2 rounded-xl bg-[#51A7B0]/20 hover:bg-[#51A7B0] text-[#B8DCE0] hover:text-white text-xs font-bold border border-[#51A7B0]/40 transition flex items-center gap-1.5"
          >
            <ExternalLink size={14} />
            <span className="hidden md:inline">Open Portal</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
