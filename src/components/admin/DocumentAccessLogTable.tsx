"use client";

import React, { useState, useEffect } from "react";
import { FileText, ShieldAlert, Clock, User, Eye, Trash2, X, ExternalLink, AlertTriangle, RefreshCw } from "lucide-react";
import type { DocumentAccessLog } from "@/types";

interface DocumentAccessLogTableProps {
  logs: DocumentAccessLog[];
  loading: boolean;
  onRefresh: () => void;
  adminToken?: string | null;
  showToast?: (message: string, type?: "success" | "error" | "info") => void;
}

export default function DocumentAccessLogTable({
  logs,
  loading,
  onRefresh,
  adminToken,
  showToast,
}: DocumentAccessLogTableProps) {
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState(false);
  const [isPdf, setIsPdf] = useState(true);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!selectedDocId) {
      setDocError(false);
      setDocLoading(false);
      return;
    }
    setDocLoading(true);
    setDocError(false);
    fetch(`/api/verification-documents/${selectedDocId}`)
      .then((res) => {
        if (!res.ok) {
          setDocError(true);
        } else {
          const ct = res.headers.get("content-type") || "";
          setIsPdf(ct.includes("pdf"));
        }
      })
      .catch(() => setDocError(true))
      .finally(() => setDocLoading(false));
  }, [selectedDocId]);

  // Set of document IDs that have been deleted according to logs
  const deletedDocIds = new Set(
    logs.filter((l) => l.action === "delete").map((l) => l.documentId)
  );

  const handleOpenDoc = (documentId: string) => {
    if (deletedDocIds.has(documentId)) {
      if (showToast) {
        showToast("This document was permanently deleted from secure storage.", "info");
      }
      return;
    }
    setSelectedDocId(documentId);
  };

  const handleConfirmDelete = async () => {
    if (!deletingDocId) return;
    setIsDeleting(true);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (adminToken) {
        headers["x-admin-token"] = adminToken;
      }

      const res = await fetch(`/api/verification-documents/${deletingDocId}`, {
        method: "DELETE",
        headers,
      });

      const data = await res.json();
      if (res.ok && data.success) {
        if (showToast) {
          showToast(`Document doc-#${deletingDocId.slice(0, 8)}... permanently removed.`, "success");
        }
        setDeletingDocId(null);
        if (selectedDocId === deletingDocId) setSelectedDocId(null);
        onRefresh();
      } else {
        if (showToast) {
          showToast(data.error || "Failed to delete verification document.", "error");
        }
      }
    } catch {
      if (showToast) {
        showToast("Network error while deleting document.", "error");
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <FileText size={16} className="text-[#51A7B0]" />
            Private Verification Document Access Audit Trail
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Security audit logs tracking who viewed or removed sensitive ownership documents (Aadhaar & JVVNL bills). Handover §18.
          </p>
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
          <span>{loading ? "Refreshing..." : "Refresh Logs"}</span>
        </button>
      </div>

      {/* Audit Log Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-950/80 text-slate-400 font-extrabold uppercase tracking-wider border-b border-slate-800 text-[11px]">
              <th className="py-3 px-4">Timestamp (IST)</th>
              <th className="py-3 px-4">Accessor</th>
              <th className="py-3 px-4">Role Clearance</th>
              <th className="py-3 px-4">Document Handle</th>
              <th className="py-3 px-4">Recorded Event</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 text-slate-200">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-12 text-slate-400">
                  <ShieldAlert size={28} className="mx-auto text-slate-600 mb-2" />
                  <p className="font-bold text-sm text-slate-300">No document access logs recorded yet</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Every view or removal of a verification document is permanently logged here.
                  </p>
                </td>
              </tr>
            ) : (
              logs.map((log) => {
                const isDelete = log.action === "delete";
                const isDocAlreadyDeleted = deletedDocIds.has(log.documentId);

                return (
                  <tr key={log.id} className="hover:bg-slate-800/40 transition">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {new Date(log.accessedAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        dateStyle: "medium",
                        timeStyle: "medium",
                      })}
                    </td>

                    <td className="py-2.5 px-4 font-bold text-white whitespace-nowrap">
                      {log.accessorName}
                      <span className="block text-[10px] text-slate-500 font-mono">
                        {log.accessedBy}
                      </span>
                    </td>

                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          log.accessorRole === "super_admin"
                            ? "bg-purple-950/80 text-purple-300 border border-purple-800"
                            : log.accessorRole === "verification_staff"
                            ? "bg-blue-950/80 text-blue-300 border border-blue-800"
                            : "bg-emerald-950/80 text-emerald-300 border border-emerald-800"
                        }`}
                      >
                        {log.accessorRole}
                      </span>
                    </td>

                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                      doc-#{log.documentId.slice(0, 12)}...
                    </td>

                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                          isDelete
                            ? "bg-rose-950 text-rose-300 border border-rose-800"
                            : "bg-slate-800 text-slate-300 border border-slate-700"
                        }`}
                      >
                        {isDelete ? <Trash2 size={10} /> : <Eye size={10} />}
                        {log.action.toUpperCase()}
                      </span>
                    </td>

                    {/* Action Buttons: View & Delete */}
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenDoc(log.documentId)}
                          disabled={isDocAlreadyDeleted}
                          title={isDocAlreadyDeleted ? "Document deleted from storage" : "Review Document"}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                            isDocAlreadyDeleted
                              ? "bg-slate-800/40 text-slate-600 border border-slate-800 cursor-not-allowed"
                              : "bg-blue-900/40 hover:bg-blue-800/60 text-blue-300 border border-blue-700/60 active:scale-95"
                          }`}
                        >
                          <Eye size={12} />
                          <span>{isDocAlreadyDeleted ? "Deleted" : "View"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeletingDocId(log.documentId)}
                          disabled={isDocAlreadyDeleted}
                          title={isDocAlreadyDeleted ? "Already removed" : "Permanently Delete Document"}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                            isDocAlreadyDeleted
                              ? "bg-slate-800/40 text-slate-600 border border-slate-800 cursor-not-allowed"
                              : "bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 border border-rose-700/60 active:scale-95"
                          }`}
                        >
                          <Trash2 size={12} />
                          <span>Delete</span>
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

      {/* ── Document Preview Modal ── */}
      {selectedDocId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-slate-900 rounded-3xl border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-[#51A7B0]" />
                <span className="font-bold text-sm text-white">
                  Document Preview (doc-#{selectedDocId.slice(0, 16)}...)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/verification-documents/${selectedDocId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold inline-flex items-center gap-1"
                >
                  <ExternalLink size={12} />
                  <span>Full Screen</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedDocId(null)}
                  className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 p-4 bg-slate-950/50 flex items-center justify-center min-h-[400px] overflow-auto">
              {docLoading ? (
                <div className="text-slate-400 text-xs flex items-center gap-2">
                  <RefreshCw size={16} className="animate-spin text-[#51A7B0]" />
                  <span>Loading document...</span>
                </div>
              ) : docError ? (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <AlertTriangle size={24} />
                  </div>
                  <p className="text-sm font-bold text-white">This file could not be found.</p>
                  <p className="text-xs text-slate-400 max-w-sm">
                    The requested private verification file is not present in storage.
                  </p>
                </div>
              ) : isPdf ? (
                <iframe
                  src={`/api/verification-documents/${selectedDocId}`}
                  title="Verification Document"
                  className="w-full h-[550px] rounded-xl border border-slate-800 bg-white"
                />
              ) : (
                <img
                  src={`/api/verification-documents/${selectedDocId}`}
                  alt="Verification Document"
                  className="max-h-[550px] max-w-full object-contain rounded-xl shadow-lg bg-slate-900"
                />
              )}
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>Security Clearance: Super Admin View Mode</span>
              <button
                type="button"
                onClick={() => setSelectedDocId(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Document Delete Confirmation Modal ── */}
      {deletingDocId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 rounded-3xl border border-rose-800/80 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="w-10 h-10 rounded-2xl bg-rose-950/80 border border-rose-800 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-black text-sm text-white">Permanently Delete Document?</h3>
                <p className="text-xs text-rose-300 mt-0.5">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              You are removing verification document <strong className="font-mono text-white">doc-#{deletingDocId.slice(0, 16)}...</strong>. 
              The document bytes will be wiped from secure private storage and the removal will be permanently logged in the audit trail.
            </p>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setDeletingDocId(null)}
                disabled={isDeleting}
                className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-rose-900/40"
              >
                {isDeleting ? <RefreshCw size={12} className="animate-spin" /> : <Trash2 size={12} />}
                <span>{isDeleting ? "Deleting..." : "Confirm Delete"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
