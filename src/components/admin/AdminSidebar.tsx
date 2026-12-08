"use client";

import React from "react";
import Link from "next/link";
import {
  TrendingUp,
  Building,
  ShieldCheck,
  MessageCircle,
  Flag,
  Users,
  ShieldAlert,
  LogOut,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  FileText,
  BadgeCheck,
  PhoneCall,
  Building2,
} from "lucide-react";
import VassgoLogo from "@/components/VassgoLogo";
import type { AdminStaffRole } from "@/types";

export type AdminDeskTab =
  | "overview"
  | "properties"
  | "sale_schemes"
  | "landlords"
  | "users"
  | "staff"
  | "reports"
  | "enquiries"
  | "callbacks"
  | "document_logs";

interface AdminSidebarProps {
  activeTab: AdminDeskTab;
  onSelectTab: (tab: AdminDeskTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  pendingCounts: {
    properties: number;
    kyc: number;
    reports: number;
    enquiries: number;
    callbacks: number;
  };
  adminUser: {
    name: string;
    email: string;
    adminTitle?: string;
    adminStaffRole?: AdminStaffRole;
  } | null;
  onLogout: () => void;
}

export default function AdminSidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  pendingCounts,
  adminUser,
  onLogout,
}: AdminSidebarProps) {
  const isSuperAdmin = !adminUser?.adminStaffRole || adminUser.adminStaffRole === "super_admin";

  const navigationItems: {
    key: AdminDeskTab;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    badge?: number;
    badgeColor?: string;
    superAdminOnly?: boolean;
  }[] = [
    {
      key: "overview",
      label: "Overview Desk",
      icon: TrendingUp,
    },
    {
      key: "properties",
      label: "Rentals & Rooms",
      icon: Building,
      badge: pendingCounts.properties,
      badgeColor: "bg-amber-500 text-slate-950",
    },
    {
      key: "sale_schemes",
      label: "Property & Flat Sell",
      icon: Building2,
    },
    {
      key: "landlords",
      label: "Landlord KYC & JVVNL",
      icon: ShieldCheck,
      badge: pendingCounts.kyc,
      badgeColor: "bg-emerald-500 text-slate-950",
    },
    {
      key: "enquiries",
      label: "Inquiries & Visits",
      icon: MessageCircle,
      badge: pendingCounts.enquiries > 0 ? pendingCounts.enquiries : undefined,
      badgeColor: "bg-blue-500 text-white",
    },
    {
      key: "callbacks",
      label: "Call back requests",
      icon: PhoneCall,
      badge: pendingCounts.callbacks > 0 ? pendingCounts.callbacks : undefined,
      badgeColor: "bg-rose-600 text-white",
    },
    {
      key: "reports",
      label: "Trust & Safety",
      icon: Flag,
      badge: pendingCounts.reports,
      badgeColor: "bg-rose-500 text-white",
    },
    {
      key: "users",
      label: "Users",
      icon: Users,
    },
    {
      key: "staff",
      label: "Staff Clearance",
      icon: ShieldAlert,
      superAdminOnly: true,
    },
    {
      key: "document_logs",
      label: "Document Audit Trail",
      icon: FileText,
      superAdminOnly: true,
    },
  ];

  return (
    <aside
      className={`fixed top-0 left-0 bottom-0 z-30 flex flex-col bg-[#0F172A] text-slate-200 border-r border-slate-800 transition-all duration-300 ease-in-out ${
        collapsed ? "w-20" : "w-64"
      }`}
    >
      {/* ── Brand & Collapse Header ── */}
      <div className="flex items-center justify-between px-4 h-18 border-b border-slate-800">
        {!collapsed ? (
          <div className="flex items-center gap-3">
            <VassgoLogo size="sm" variant="full-white" />
            <div className="flex flex-col">
              <span className="text-xs font-black tracking-widest text-[#B8DCE0] uppercase">
                Command Desk
              </span>
              <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Session
              </span>
            </div>
          </div>
        ) : (
          <div className="mx-auto">
            <VassgoLogo size="sm" variant="white" showText={false} />
          </div>
        )}

        <button
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* ── Navigation Links ── */}
      <div className="flex-1 overflow-y-auto py-4 px-2 space-y-1.5 no-scrollbar">
        {navigationItems.map((item) => {
          if (item.superAdminOnly && !isSuperAdmin) return null;
          const isActive = activeTab === item.key;
          const Icon = item.icon;

          return (
            <button
              key={item.key}
              onClick={() => onSelectTab(item.key)}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all relative ${
                isActive
                  ? "bg-[#51A7B0] text-white shadow-md shadow-[#51A7B0]/20"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/60"
              } ${collapsed ? "justify-center" : "justify-between"}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  size={18}
                  className={`flex-shrink-0 ${isActive ? "text-white" : "text-slate-400"}`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </div>

              {Boolean(item.badge && item.badge > 0) && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-black rounded-full leading-none flex-shrink-0 ${
                    item.badgeColor || "bg-amber-500 text-slate-950"
                  } ${collapsed ? "absolute -top-1 -right-1" : ""}`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Footer / Admin Profile & Logout ── */}
      <div className="p-3 border-t border-slate-800 space-y-2 bg-[#0B1120]">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-900 border border-slate-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#51A7B0] to-[#51A7B0] text-white font-black text-xs flex items-center justify-center flex-shrink-0 shadow-sm">
                {adminUser?.name ? adminUser.name.charAt(0).toUpperCase() : "A"}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-white truncate leading-tight">
                  {adminUser?.name || "Property Clinic Admin"}
                </p>
                <div className="flex items-center gap-1 text-[10px] text-[#B8DCE0] font-bold">
                  <BadgeCheck size={11} className="text-emerald-400" />
                  <span className="truncate">{adminUser?.adminTitle || "Super Admin"}</span>
                </div>
              </div>
            </div>

            <button
              onClick={onLogout}
              title="Sign Out of Admin Console"
              className="p-1.5 rounded-lg text-rose-400 hover:text-white hover:bg-rose-600/30 transition flex-shrink-0"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <button
            onClick={onLogout}
            title="Sign Out"
            className="w-full flex justify-center p-2 rounded-lg text-rose-400 hover:text-white hover:bg-rose-600/30 transition"
          >
            <LogOut size={18} />
          </button>
        )}

        {!collapsed && (
          <Link
            href="/"
            target="_blank"
            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <ExternalLink size={12} /> View Public Portal
          </Link>
        )}
      </div>
    </aside>
  );
}
