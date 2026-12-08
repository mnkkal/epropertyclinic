"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  Building,
  CheckCircle,
  XCircle,
  Eye,
  Trash2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Phone,
  MessageCircle,
  ShieldCheck,
  Clock,
  MapPin,
  ExternalLink,
  Pencil,
} from "lucide-react";
import type { Property, ListingStatus } from "@/types";
import { formatPrice, formatDate } from "@/lib/utils";
import { effectiveListingStatus, STATUS_LABELS } from "@/lib/listing-moderation";

interface PropertyTableViewProps {
  properties: Property[];
  onInspect: (property: Property) => void;
  onEdit?: (property: Property) => void;
  onApproveDirect?: (property: Property) => void;
  onDelete: (property: Property) => void;
  onToggleFeatured: (propertyId: string, current: boolean) => void;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  searchQuery: string;
}

export default function PropertyTableView({
  properties,
  onInspect,
  onEdit,
  onApproveDirect,
  onDelete,
  onToggleFeatured,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
}: PropertyTableViewProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Filter properties
  const filtered = properties.filter((p) => {
    const effStatus = effectiveListingStatus(p);
    if (statusFilter !== "all" && effStatus !== statusFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchId = p.id.toLowerCase().includes(q);
      const matchTitle = p.title.toLowerCase().includes(q);
      const matchLocality = p.locality.toLowerCase().includes(q);
      const matchLandlord =
        p.landlordName.toLowerCase().includes(q) || p.landlordPhone.includes(q);
      if (!matchId && !matchTitle && !matchLocality && !matchLandlord) return false;
    }
    return true;
  });

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const getStatusBadge = (property: Property) => {
    const status = effectiveListingStatus(property);
    switch (status) {
      case "approved":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-950/80 text-emerald-300 border border-emerald-500/40">
            <CheckCircle size={10} /> Live
          </span>
        );
      case "pending":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-950/80 text-amber-300 border border-amber-500/40 animate-pulse">
            <Clock size={10} /> In Review
          </span>
        );
      case "suspended":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-orange-950/80 text-orange-300 border border-orange-500/40">
            <AlertTriangle size={10} /> Suspended
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-950/80 text-rose-300 border border-rose-500/40">
            <XCircle size={10} /> Rejected
          </span>
        );
      case "rented":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-800 text-slate-300 border border-slate-700">
            Rented Out
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-800 text-slate-400">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* ── Status Tabs ── */}
      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-800 pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { key: "all", label: `All (${properties.length})` },
            {
              key: "pending",
              label: `Needs Review (${properties.filter((p) => p.status === "pending").length})`,
              highlight: true,
            },
            {
              key: "approved",
              label: `Live (${properties.filter((p) => p.status === "approved").length})`,
            },
            {
              key: "suspended",
              label: `Suspended (${properties.filter((p) => p.status === "suspended").length})`,
            },
            {
              key: "rejected",
              label: `Rejected (${properties.filter((p) => p.status === "rejected").length})`,
            },
            {
              key: "rented",
              label: `Rented (${properties.filter((p) => p.status === "rented").length})`,
            },
          ].map(({ key, label, highlight }) => (
            <button
              key={key}
              onClick={() => {
                onStatusFilterChange(key);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex-shrink-0 cursor-pointer ${
                statusFilter === key
                  ? "bg-[#51A7B0] text-white shadow-sm"
                  : highlight
                  ? "bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 border border-amber-500/30"
                  : "bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-700/60"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-400 font-medium">
          Showing <span className="text-white font-bold">{filtered.length}</span> matching homes
        </span>
      </div>

      {/* ── High-Density Data Grid ── */}
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-950/80 text-slate-400 font-extrabold uppercase tracking-wider border-b border-slate-800 text-[11px]">
              <th className="py-3.5 px-4">Property / ID</th>
              <th className="py-3.5 px-4">Locality</th>
              <th className="py-3.5 px-4">Pricing</th>
              <th className="py-3.5 px-4">Landlord / Contact</th>
              <th className="py-3.5 px-4">Verifications</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 text-slate-200">
            {paginated.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-12 text-slate-400">
                  <Building size={32} className="mx-auto text-slate-600 mb-2" />
                  <p className="font-bold text-sm text-slate-300">No properties found in this view</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Try clearing filters or search terms.
                  </p>
                </td>
              </tr>
            ) : (
              paginated.map((property) => {
                const coverImage = property.images?.[0] || "/placeholder-property.jpg";
                const isPending = property.status === "pending";

                return (
                  <tr
                    key={property.id}
                    className="hover:bg-slate-800/40 transition group"
                  >
                    {/* 1. Property / ID */}
                    <td className="py-3 px-4 min-w-[240px]">
                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-slate-800 flex-shrink-0 border border-slate-700">
                          <img
                            src={coverImage}
                            alt={property.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-white truncate max-w-[180px] text-xs">
                            {property.title}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400">
                            <span className="font-mono text-[10px] text-slate-500">
                              #{property.id.slice(-6)}
                            </span>
                            <span>•</span>
                            <span>{property.bhk} BHK</span>
                            <span>•</span>
                            <span>{property.carpetArea} sqft</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* 2. Locality */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1 text-slate-300 font-medium">
                        <MapPin size={12} className="text-[#51A7B0] flex-shrink-0" />
                        <span>{property.locality}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 block ml-4">
                        PIN {property.pincode}
                      </span>
                    </td>

                    {/* 3. Pricing */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-black text-white text-xs">
                        ₹{property.rent.toLocaleString("en-IN")}/mo
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Deposit: ₹{property.deposit.toLocaleString("en-IN")}
                      </p>
                    </td>

                    {/* 4. Landlord / Contact */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-bold text-white text-xs truncate max-w-[130px]">
                        {property.landlordName}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <a
                          href={`tel:${property.landlordPhone}`}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 hover:text-emerald-300"
                        >
                          <Phone size={10} /> Call
                        </a>
                        <span className="text-slate-600">•</span>
                        <a
                          href={`https://wa.me/91${property.landlordPhone.replace(/\D/g, "").slice(-10)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 hover:text-emerald-300"
                        >
                          <MessageCircle size={10} /> WhatsApp
                        </a>
                      </div>
                    </td>

                    {/* 5. Verifications */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        {property.verification?.ownershipDoc ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-800">
                            <ShieldCheck size={11} /> JVVNL Bill
                          </span>
                        ) : property.verification?.identityDoc ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-400 bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-800">
                            <ShieldCheck size={11} /> Govt ID
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500 font-medium">
                            Self-Declared
                          </span>
                        )}
                        {property.featured && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black text-amber-300 bg-amber-950/80 px-1.5 py-0.2 rounded border border-amber-600/40">
                            <Sparkles size={9} /> Featured
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 6. Status */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      {getStatusBadge(property)}
                    </td>

                    {/* 7. Actions */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {onEdit && (
                          <button
                            onClick={() => onEdit(property)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#51A7B0]/15 hover:bg-[#51A7B0] text-[#7AC6CE] hover:text-white font-bold text-xs transition flex items-center gap-1 border border-[#51A7B0]/40 cursor-pointer"
                            title="Edit Rental Room / Property Details, Photos & Video"
                          >
                            <Pencil size={12} />
                            <span>Edit</span>
                          </button>
                        )}

                        <button
                          onClick={() => onInspect(property)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-[#51A7B0] text-slate-300 hover:text-white font-bold text-xs transition flex items-center gap-1 border border-slate-700 cursor-pointer"
                          title="Inspect Listing Photos, Documents & Timeline"
                        >
                          <Eye size={13} />
                          <span>Inspect</span>
                        </button>

                        <button
                          onClick={() => onToggleFeatured(property.id, property.featured)}
                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                            property.featured
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30"
                              : "bg-slate-800 text-slate-400 border-slate-700 hover:text-white"
                          }`}
                          title={property.featured ? "Unfeature" : "Feature on Homepage"}
                        >
                          <Sparkles size={14} />
                        </button>

                        <button
                          onClick={() => onDelete(property)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/30 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-500/40 transition cursor-pointer"
                          title="Permanently Delete Listing"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Pagination ── */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-400 pt-2 px-1">
          <span>
            Page <span className="font-bold text-white">{currentPage}</span> of{" "}
            <span className="font-bold text-white">{totalPages}</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold disabled:opacity-40 transition cursor-pointer"
            >
              Previous
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold disabled:opacity-40 transition cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
