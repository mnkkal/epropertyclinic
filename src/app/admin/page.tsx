"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ShieldCheck,
  Building,
  Users,
  MessageCircle,
  Flag,
  Sparkles,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  Trash2,
  AlertTriangle,
  RotateCcw,
  Search,
  Filter,
  Ban,
  Lock,
  LogOut,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  MapPin,
  FileText,
  ShieldAlert,
  UploadCloud,
  Check,
  Award,
  Sliders,
  Calendar,
  Phone,
  Mail,
  UserCheck,
  PlusCircle,
  Building2,
  Home,
  Pencil,
} from "lucide-react";
import {
  SalePropertyEditor,
  RentalPropertyEditor,
  type SaleSchemeItem,
} from "@/components/admin/AdminPropertyEditors";
import { Property, User, Enquiry, PropertyReport, AdminStats, ListingStatus } from "@/types";
import { formatPrice, formatDate, formatTimeAgo, formatPhoneNumber, formatFullAddress, JAIPUR_LOCALITIES } from "@/lib/utils";
import { effectiveListingStatus, STATUS_LABELS } from "@/lib/listing-moderation";
import { useAuth } from "@/context/AuthContext";
import VerificationBadges from "@/components/VerificationBadges";
import VassgoLogo from "@/components/VassgoLogo";
import InspectAuditModal from "@/components/admin/InspectAuditModal";
import { PermanentDeleteDialog, type DeletePayload } from "@/components/admin/audit/ModerationDialogs";
import AdminSidebar, { type AdminDeskTab } from "@/components/admin/AdminSidebar";
import AdminTopBar from "@/components/admin/AdminTopBar";
import PropertyTableView from "@/components/admin/PropertyTableView";
import DocumentAccessLogTable from "@/components/admin/DocumentAccessLogTable";
import CallbackRequestsPanel, { type CallbackRequestWithCount } from "@/components/admin/CallbackRequestsPanel";
import { formatIndianMobileDisplay } from "@/lib/callback-validation";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import type { DocumentAccessLog, AdminStaffRole } from "@/types";

type AdminTab = "overview" | "properties" | "sale_schemes" | "landlords" | "users" | "staff" | "reports" | "enquiries" | "callbacks" | "document_logs";

function getLandlordVerificationData(landlord: any, allProperties: any[]) {
  if (!landlord) return { hasFiles: false, idDoc: undefined, addressDoc: undefined, docTypeLabel: "", formattedDate: "", skipReason: undefined, skipReasonOther: undefined };
  const ownerProps = allProperties.filter((p) => p.landlordId === landlord.id || p.landlordId === landlord.legacyId);
  const propWithVerif = ownerProps.find(
    (p) => p.verification?.identityDoc || p.verification?.ownershipDoc || p.verification?.identitySkipReason
  );

  const v = propWithVerif?.verification;
  const idDoc = v?.identityDoc;
  const addressDoc = v?.ownershipDoc;

  const rawType = v?.identityDocType || landlord.kycDocuments?.idType || "";
  let docTypeLabel = "";
  if (rawType === "aadhaar" || rawType === "masked_aadhaar") {
    docTypeLabel = "Aadhaar / Masked Aadhaar";
  } else if (rawType === "voter_id") {
    docTypeLabel = "Voter ID";
  } else if (rawType === "driving_licence") {
    docTypeLabel = "Driving licence";
  } else if (rawType === "other") {
    docTypeLabel = v?.identityDocOtherName || "Other government ID";
  } else if (rawType) {
    docTypeLabel = rawType;
  }

  const rawDate = idDoc?.uploadedAt || landlord.kycSubmittedAt || propWithVerif?.createdAt;
  let formattedDate = "";
  if (rawDate) {
    const d = new Date(rawDate);
    if (!isNaN(d.getTime())) {
      formattedDate = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    }
  }

  return {
    hasFiles: Boolean(idDoc || addressDoc),
    idDoc,
    addressDoc,
    docTypeLabel,
    formattedDate,
    skipReason: v?.identitySkipReason,
    skipReasonOther: v?.identitySkipReasonOther,
  };
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const { adminToken, adminLogout, showToast, user } = useAuth();

  const [authChecking, setAuthChecking] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(true);

  // Platform Data
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [reports, setReports] = useState<PropertyReport[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [callbackRequests, setCallbackRequests] = useState<CallbackRequestWithCount[]>([]);
  const [selectedCallbackId, setSelectedCallbackId] = useState<string | null>(null);
  const [callbackPopup, setCallbackPopup] = useState<CallbackRequestWithCount | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundUnlocked, setSoundUnlocked] = useState(false);
  const seenCallbackIdsRef = useRef<Set<string>>(new Set());
  const callbacksInitializedRef = useRef(false);

  // Filter States
  const [propertyStatusFilter, setPropertyStatusFilter] = useState<string>("all");
  const [propertySearch, setPropertySearch] = useState<string>("");
  const [landlordKycFilter, setLandlordKycFilter] = useState<"all" | "submitted" | "verified" | "unverified" | "rejected">("all");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "customer" | "landlord" | "admin">("all");
  const [userSearch, setUserSearch] = useState<string>("");

  // Property Modals
  const [inspectProperty, setInspectProperty] = useState<Property | null>(null);
  const [deleteDialogProperty, setDeleteDialogProperty] = useState<Property | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [adminUser, setAdminUser] = useState<{ id: string; name: string; email: string; adminTitle?: string; adminStaffRole?: AdminStaffRole } | null>(null);
  const [documentLogs, setDocumentLogs] = useState<DocumentAccessLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  // Landlord KYC Modals
  const [inspectKycLandlord, setInspectKycLandlord] = useState<User | null>(null);
  const [rejectKycModal, setRejectKycModal] = useState<User | null>(null);
  const [kycRejectionReason, setKycRejectionReason] = useState(
    "Uploaded document image was blurry or unreadable. Please re-upload a clear government ID."
  );

  // Staff Management Modal State
  const [showAddAdminModal, setShowAddAdminModal] = useState(false);
  const [newAdminForm, setNewAdminForm] = useState({
    name: "",
    email: "",
    phone: "",
    adminStaffRole: "verification_staff" as "super_admin" | "verification_staff" | "support_staff",
    adminTitle: "Verification staff",
    adminPassword: "",
    adminPin: "",
  });
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [staffRoleFilter, setStaffRoleFilter] = useState<"all" | "super_admin" | "verification_staff" | "support_staff">("all");

  // Inline Full-Page Editors State (No Popup Modals)
  const [saleSchemes, setSaleSchemes] = useState<SaleSchemeItem[]>([]);
  const [saleEditor, setSaleEditor] = useState<{ open: boolean; item: SaleSchemeItem | null }>({
    open: false,
    item: null,
  });
  const [rentalEditor, setRentalEditor] = useState<{ open: boolean; item: Property | null }>({
    open: false,
    item: null,
  });

  // Lock background body scroll whenever any admin modal or slideover is open
  useBodyScrollLock(
    Boolean(
      inspectProperty ||
      deleteDialogProperty ||
      inspectKycLandlord ||
      rejectKycModal ||
      showAddAdminModal
    )
  );

  // Helper for authorized admin fetch.
  // Memoised because it is handed to the Inspect & Audit panel, whose
  // duplicate-check effect depends on it — a new function every render would
  // re-run that request on every keystroke elsewhere on the page.
  const adminFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const token = localStorage.getItem("pc_admin_token") || adminToken || "";
      const headers = {
        ...(options.headers || {}),
        "x-admin-token": token,
      };
      return fetch(url, { ...options, headers });
    },
    [adminToken]
  );

  // 1. Strict Admin Authentication Guard
  useEffect(() => {
    async function verifyAdminSession() {
      setAuthChecking(true);
      const token = localStorage.getItem("pc_admin_token") || adminToken;

      if (!token) {
        setIsAuthorized(false);
        setAuthChecking(false);
        return;
      }

      try {
        const res = await fetch("/api/admin/auth", {
          headers: { "x-admin-token": token },
          cache: "no-store",
        });

        if (res.ok) {
          const data = await res.json();
          if (data.authenticated) {
            setIsAuthorized(true);
            setAdminUser(data.admin || null);
            loadAdminData(true);
            return;
          }
        }
        if (res.status === 401) {
          localStorage.removeItem("pc_admin_token");
          setIsAuthorized(false);
        }
      } catch (err) {
        console.error("Admin session verification network error:", err);
        // Do not force logout on network hiccup if token is present
        setIsAuthorized(true);
        loadAdminData(true);
      } finally {
        setAuthChecking(false);
      }
    }

    verifyAdminSession();
  }, []);

  // Fetch all admin data with resilient independent handlers
  const loadAdminData = async (silent: boolean = false) => {
    if (!silent) setLoading(true);
    const token = localStorage.getItem("pc_admin_token") || adminToken || "";
    if (!token) {
      setIsAuthorized(false);
      return;
    }

    try {
      const [statsRes, propRes, userRes, repRes, enqRes, cbRes, saleRes] = await Promise.all([
        adminFetch("/api/admin/stats"),
        adminFetch("/api/properties?allowAll=true"),
        adminFetch("/api/users"),
        adminFetch("/api/reports"),
        adminFetch("/api/enquiries"),
        adminFetch("/api/callback-requests"),
        adminFetch("/api/sale-schemes"),
      ]);

      // Only de-authorize if primary admin authorization endpoints fail with 401
      if (statsRes.status === 401 && userRes.status === 401) {
        localStorage.removeItem("pc_admin_token");
        setIsAuthorized(false);
        showToast("Admin session expired. Please sign in again.", "warning");
        return;
      }

      let loadedSections = 0;

      if (statsRes.ok) {
        const d = await statsRes.json();
        setStats(d.stats || null);
        loadedSections++;
      }
      if (propRes.ok) {
        const d = await propRes.json();
        setProperties(d.properties || []);
        loadedSections++;
      }
      if (userRes.ok) {
        const d = await userRes.json();
        setUsers(d.users || []);
        loadedSections++;
      }
      if (repRes.ok) {
        const d = await repRes.json();
        setReports(d.reports || []);
        loadedSections++;
      }
      if (enqRes.ok) {
        const d = await enqRes.json();
        setEnquiries(d.enquiries || []);
        loadedSections++;
      }
      if (cbRes.ok) {
        const d = await cbRes.json();
        const incoming: CallbackRequestWithCount[] = d.requests || [];
        setCallbackRequests(incoming);
        for (const reqItem of incoming) {
          seenCallbackIdsRef.current.add(reqItem.id);
        }
        callbacksInitializedRef.current = true;
        loadedSections++;
      }
      if (saleRes.ok) {
        const d = await saleRes.json();
        setSaleSchemes(d.schemes || []);
        loadedSections++;
      }

      if (loadedSections > 0 && !silent) {
        showToast("Admin control data refreshed in real-time!", "success");
      }
    } catch (err) {
      console.error("Admin data load error:", err);
      if (!silent) {
        showToast("Network delay while refreshing data. Please try again.", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  // ── PROPERTY MODERATION ──
  // Approve, reject, suspend, revoke and delete all live inside the Inspect &
  // Audit panel, which owns their dialogs and validation. This screen only has
  // to fold the result back into the list it is showing, which is also what
  // keeps every filter count correct without a refetch.
  const handlePropertyUpdated = (updated: Property) => {
    setProperties((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setInspectProperty((current) => (current && current.id === updated.id ? updated : current));
  };

  const handlePropertyDeleted = (id: string) => {
    setProperties((prev) => prev.filter((p) => p.id !== id));
    setInspectProperty((current) => (current && current.id === id ? null : current));
  };

  // WebAudio 2-tone chime for incoming call back requests
  const playCallbackChime = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration);
      };
      playTone(659.25, now, 0.22); // E5
      playTone(880, now + 0.14, 0.35); // A5
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 800);
    } catch {
      // ignore audio context failures
    }
  }, []);

  // Unlock browser sound on first admin click (matches PDF Page 8 rule)
  useEffect(() => {
    if (!isAuthorized || soundUnlocked) return;
    const unlock = () => {
      setSoundUnlocked(true);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [isAuthorized, soundUnlocked]);

  // Live poll call back requests every 15 seconds while logged into admin
  useEffect(() => {
    if (!isAuthorized) return;
    const pollCallbacks = async () => {
      try {
        const res = await adminFetch("/api/callback-requests", { cache: "no-store" });
        if (!res.ok) return;
        const d = await res.json();
        const incoming: CallbackRequestWithCount[] = d.requests || [];
        setCallbackRequests(incoming);

        if (callbacksInitializedRef.current) {
          const freshNew = incoming.find(
            (item) => item.status === "new" && !seenCallbackIdsRef.current.has(item.id)
          );
          if (freshNew) {
            setCallbackPopup(freshNew);
            if (soundEnabled && soundUnlocked) {
              playCallbackChime();
            }
          }
        }
        for (const item of incoming) {
          seenCallbackIdsRef.current.add(item.id);
        }
        callbacksInitializedRef.current = true;
      } catch {
        // ignore transient poll errors
      }
    };

    const interval = setInterval(pollCallbacks, 15000);
    return () => clearInterval(interval);
  }, [isAuthorized, adminFetch, soundEnabled, soundUnlocked, playCallbackChime]);

  const handleCallbackUpdated = (updated: CallbackRequestWithCount) => {
    setCallbackRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleConfirmDelete = async (payload: DeletePayload) => {
    if (!deleteDialogProperty) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await adminFetch(`/api/properties/${deleteDialogProperty.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const message = data.error || "We couldn't delete this listing. Please try again.";
        setDeleteError(message);
        showToast(message, "error");
        return;
      }
      handlePropertyDeleted(deleteDialogProperty.id);
      showToast(data.message || "Listing permanently deleted", "info");
      setDeleteDialogProperty(null);
    } catch {
      const message = "We couldn't reach Property Clinic. Please check your connection and try again.";
      setDeleteError(message);
      showToast(message, "error");
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleToggleFeatured = async (id: string, current: boolean) => {
    try {
      const res = await adminFetch(`/api/properties/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ featured: !current }),
      });
      const data = await res.json();
      if (data.success && data.property) {
        setProperties((prev) => prev.map((p) => (p.id === id ? data.property : p)));
        showToast(
          !current ? "Listing featured on Homepage & Search!" : "Listing unfeatured",
          "success"
        );
      }
    } catch {
      showToast("Failed to toggle featured status", "error");
    }
  };



  // ── LANDLORD KYC ACTIONS ──
  const handleApproveLandlordKyc = async (landlordId: string, customTiers?: any) => {
    setActionLoading(true);
    try {
      const res = await adminFetch("/api/users/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: landlordId,
          action: "approve",
          tiers: customTiers || { propertyVerified: true, pcVerified: false },
        }),
      });
      const data = await res.json();
      if (data.success && data.user) {
        setUsers((prev) => prev.map((u) => (u.id === landlordId ? data.user : u)));
        setProperties((prev) =>
          prev.map((p) =>
            p.landlordId === landlordId
              ? { ...p, landlordVerified: true, identityVerified: true, propertyVerified: true }
              : p
          )
        );
        showToast(`Landlord ${data.user.name} KYC Verified & Approved!`, "success");
        setInspectKycLandlord(null);
      } else {
        showToast(data.error || "Failed to approve KYC", "error");
      }
    } catch {
      showToast("Network error approving KYC", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectLandlordKyc = async () => {
    if (!rejectKycModal) return;
    setActionLoading(true);
    try {
      const res = await adminFetch("/api/users/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: rejectKycModal.id,
          action: "reject",
          rejectionReason: kycRejectionReason.trim(),
        }),
      });
      const data = await res.json();
      if (data.success && data.user) {
        setUsers((prev) => prev.map((u) => (u.id === rejectKycModal.id ? data.user : u)));
        showToast(`Landlord KYC marked as action required / rejected.`, "info");
        setRejectKycModal(null);
        setInspectKycLandlord(null);
      } else {
        showToast(data.error || "Failed to reject KYC", "error");
      }
    } catch {
      showToast("Network error rejecting KYC", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleVerificationTier = async (
    landlord: User,
    tierKey: "phoneVerified" | "identityVerified" | "propertyVerified" | "pcVerified"
  ) => {
    const nextVal = !landlord[tierKey];
    const tiers = {
      phoneVerified: tierKey === "phoneVerified" ? nextVal : landlord.phoneVerified ?? true,
      identityVerified: tierKey === "identityVerified" ? nextVal : landlord.identityVerified ?? false,
      propertyVerified: tierKey === "propertyVerified" ? nextVal : landlord.propertyVerified ?? false,
      pcVerified: tierKey === "pcVerified" ? nextVal : landlord.pcVerified ?? false,
    };

    try {
      const res = await adminFetch("/api/users/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: landlord.id,
          action: "update_tiers",
          tiers,
        }),
      });
      const data = await res.json();
      if (data.success && data.user) {
        setUsers((prev) => prev.map((u) => (u.id === landlord.id ? data.user : u)));
        showToast(`Verification tier updated for ${landlord.name}!`, "success");
      }
    } catch {
      showToast("Failed to update tier", "error");
    }
  };

  // ── USER MANAGEMENT ACTIONS ──
  const handleToggleUserSuspension = async (userObj: User) => {
    const nextStatus = userObj.accountStatus === "active" ? "suspended" : "active";
    if (
      !confirm(
        `Are you sure you want to ${
          nextStatus === "suspended" ? "SUSPEND" : "REACTIVATE"
        } ${userObj.name}?`
      )
    )
      return;

    try {
      const res = await adminFetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: userObj.id, accountStatus: nextStatus }),
      });
      const data = await res.json();
      if (data.success && data.user) {
        setUsers((prev) => prev.map((u) => (u.id === userObj.id ? data.user : u)));
        showToast(`User account ${nextStatus.toUpperCase()}`, "info");
      }
    } catch {
      showToast("Failed to update user status", "error");
    }
  };

  const handleResolveReport = async (reportId: string, action: "listing_removed" | "dismissed") => {
    try {
      const res = await adminFetch("/api/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: reportId,
          status: action === "dismissed" ? "dismissed" : "resolved",
          actionTaken: action === "listing_removed" ? "listing_removed" : "none",
          removeListing: action === "listing_removed",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? {
                  ...r,
                  status: action === "dismissed" ? "dismissed" : "resolved",
                  actionTaken: action === "listing_removed" ? "listing_removed" : "none",
                }
              : r
          )
        );
        if (action === "listing_removed") {
          loadAdminData();
          showToast("Listing removed and report resolved", "info");
        } else {
          showToast("Report marked as dismissed", "info");
        }
      }
    } catch {
      showToast("Failed to resolve report", "error");
    }
  };

  // ── STAFF ACTIONS ──
  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    // Credentials must be supplied explicitly. This used to fall back to
    // fixed values, so an admin created with these fields left blank shared
    // a password and PIN that are written down in this repository.
    if (!newAdminForm.adminPassword.trim() || !newAdminForm.adminPin.trim()) {
      showToast("Set a password and a 6-digit PIN for the new admin.", "error");
      return;
    }
    setAddingAdmin(true);
    try {
      const res = await adminFetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newAdminForm.name,
          email: newAdminForm.email,
          phone: newAdminForm.phone || "9876500000",
          role: "admin",
          adminStaffRole: newAdminForm.adminStaffRole,
          adminTitle: newAdminForm.adminStaffRole === "super_admin" ? "Super Admin" : newAdminForm.adminStaffRole === "verification_staff" ? "Verification staff" : "Support staff",
          adminPassword: newAdminForm.adminPassword,
          adminPin: newAdminForm.adminPin,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        setUsers((prev) => [data.user, ...prev]);
        showToast(`Admin account created for ${data.user.name}`, "success");
        setShowAddAdminModal(false);
        setNewAdminForm({
          name: "",
          email: "",
          phone: "",
          adminStaffRole: "verification_staff",
          adminTitle: "Verification staff",
          adminPassword: "",
          adminPin: "",
        });
      } else {
        showToast(data.error || "Failed to create admin", "error");
      }
    } catch {
      showToast("Network error creating admin", "error");
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleDeleteSaleScheme = async (id: string, title: string) => {
    if (!confirm(`Remove "${title}" from Property & Flat Sell schemes?`)) return;
    try {
      const res = await adminFetch(`/api/sale-schemes?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSaleSchemes((prev) => prev.filter((s) => s.id !== id));
        showToast("Sale property removed.", "info");
      }
    } catch {
      showToast("Failed to remove sale property.", "error");
    }
  };

  const handleDeleteAdmin = async (adminId: string, adminName: string) => {
    if (adminId === "usr-adm-001") {
      showToast("Cannot delete the Master Super Admin account.", "error");
      return;
    }
    if (!confirm(`Are you sure you want to permanently revoke admin access for ${adminName}?`)) return;
    try {
      const res = await adminFetch(`/api/users?id=${adminId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUsers((prev) => prev.filter((u) => u.id !== adminId));
        showToast(`Admin access revoked for ${adminName}`, "info");
      } else {
        showToast(data.error || "Failed to revoke admin access", "error");
      }
    } catch {
      showToast("Network error deleting admin account", "error");
    }
  };

  const loadDocumentLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await adminFetch("/api/admin/document-logs");
      if (res.ok) {
        const d = await res.json();
        setDocumentLogs(d.logs || []);
      }
    } catch {
      // ignore
    } finally {
      setLogsLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    await adminLogout();
    router.push("/admin/login");
  };

  // ── PROPERTY COUNTS & FILTERS ──
  //
  // Both are derived from `properties` — the very array the rows below are
  // rendered from — rather than from the separately fetched `stats` object.
  // That is what previously produced "Properties (0)" beside a screen full of
  // listings: the tab label was reading the *pending* count from `stats`, so a
  // queue with nothing awaiting review read as though there were no properties
  // at all. One source means the number on the tab, the number on each filter
  // chip and the rows on screen cannot disagree, and they all update the moment
  // an approve, reject, suspend, revoke or delete comes back — no refetch, and
  // no second full download of the catalogue just to count it.
  const propertyStatuses: ReadonlyArray<ListingStatus> = useMemo(
    () => properties.map((p) => effectiveListingStatus(p)),
    [properties]
  );

  const propertyCounts = useMemo(() => {
    const counts: Record<string, number> = { all: properties.length };
    for (const status of propertyStatuses) {
      counts[status] = (counts[status] || 0) + 1;
    }
    return counts;
  }, [properties.length, propertyStatuses]);

  const PROPERTY_FILTERS: ReadonlyArray<{ key: string; label: string }> = [
    { key: "all", label: "All Listings" },
    { key: "pending", label: "Pending" },
    { key: "approved", label: "Approved" },
    { key: "rejected", label: "Rejected" },
    { key: "suspended", label: "Suspended" },
    { key: "rented", label: "Rented" },
  ];

  const filteredProperties = properties.filter((p, index) => {
    if (propertyStatusFilter !== "all" && propertyStatuses[index] !== propertyStatusFilter)
      return false;
    if (
      propertySearch &&
      !p.title.toLowerCase().includes(propertySearch.toLowerCase()) &&
      !p.locality.toLowerCase().includes(propertySearch.toLowerCase()) &&
      !p.landlordName.toLowerCase().includes(propertySearch.toLowerCase())
    )
      return false;
    return true;
  });

  // Helper: check if a user has submitted government ID documents
  const hasUserKycDocs = (u: User) => Boolean(
    u.kycDocuments?.idDocFrontUrl || 
    u.kycDocuments?.idType || 
    properties.some((p) => p.landlordId === u.id && (p.verification?.identityDoc || p.verification?.ownershipDoc))
  );

  // Helper: verified owner requires non-admin/customer, actual submitted docs, and verified KYC status
  const isUserKycVerified = (u: User) => 
    u.role !== "admin" && 
    u.role !== "customer" && 
    hasUserKycDocs(u) && 
    (u.kycStatus === "verified" || u.verifiedLandlord === true);

  // Filtered Landlords (Only genuine landlords, excluding admin staff)
  const landlords = users.filter((u) => 
    u.role !== "admin" &&
    (u.role === "landlord" || 
    u.isLandlord === true || 
    (u.kycStatus && u.kycStatus !== "unverified") || 
    properties.some((p) => p.landlordId === u.id))
  );

  const pendingKycCount = landlords.filter((u) => hasUserKycDocs(u) && u.kycStatus === "submitted").length;
  const verifiedKycCount = landlords.filter((u) => isUserKycVerified(u)).length;

  const filteredLandlords = landlords.filter((l) => {
    if (landlordKycFilter === "all") return true;
    if (landlordKycFilter === "submitted") return hasUserKycDocs(l) && l.kycStatus === "submitted";
    if (landlordKycFilter === "verified") return isUserKycVerified(l);
    if (landlordKycFilter === "unverified") return !isUserKycVerified(l) && l.kycStatus !== "submitted" && l.kycStatus !== "rejected";
    if (landlordKycFilter === "rejected") return l.kycStatus === "rejected";
    return true;
  });

  // Filtered Users
  const filteredUsers = users.filter((u) => {
    if (userRoleFilter !== "all" && u.role !== userRoleFilter) return false;
    if (
      userSearch &&
      !u.name.toLowerCase().includes(userSearch.toLowerCase()) &&
      !u.phone.includes(userSearch) &&
      !(u.email && u.email.toLowerCase().includes(userSearch.toLowerCase()))
    )
      return false;
    return true;
  });

  // ── LOCK SCREEN FOR UNAUTHORIZED USERS ──
  if (authChecking) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <ShieldCheck size={48} className="text-[#51A7B0] animate-pulse mb-4" />
        <h2 className="font-extrabold text-lg text-[#262A2B]">Verifying Security Clearance...</h2>
        <p className="text-xs text-[#485051] mt-1">Validating admin session credentials.</p>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="min-h-[85vh] flex items-center justify-center p-4 bg-slate-950 text-white rounded-3xl my-6 max-w-lg mx-auto border border-slate-800 shadow-2xl">
        <div className="text-center space-y-5 p-8">
          <div className="w-16 h-16 rounded-3xl bg-rose-600/20 text-rose-500 border border-rose-500/40 flex items-center justify-center mx-auto shadow-xl shadow-rose-600/20">
            <Lock size={32} />
          </div>
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1 bg-rose-950/80 border border-rose-800 text-rose-400 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
              <ShieldAlert size={12} /> Restricted Security Clearance
            </div>
            <h1 className="text-2xl font-black text-white">Property Clinic Admin Lockdown</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              This administrative dashboard is strictly reserved for authorized Property Clinic platform moderators. You must authenticate through the high-security gateway with Master Credentials and 2FA PIN.
            </p>
          </div>

          {user && (
            <div className="p-3 bg-slate-900 border border-slate-800 rounded-2xl text-[11px] text-slate-300 text-left space-y-1">
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Active User Session:</p>
              <p className="font-bold text-white truncate">
                {user.name} ({user.role === "landlord" ? "Landlord Account" : "Tenant Account"})
              </p>
              <p className="text-slate-400 text-[10px]">
                Consumer accounts do not have Administrative Moderation privileges.
              </p>
            </div>
          )}

          <div className="pt-2 flex flex-col gap-2">
            <Link
              href="/admin/login"
              className="btn-terracotta justify-center text-xs py-3 font-bold"
            >
              Sign In via Admin Security Gateway →
            </Link>
            <Link
              href="/"
              className="text-xs text-slate-400 hover:text-white transition py-2 font-medium"
            >
              ← Return to Property Clinic Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col md:flex-row font-sans">
      {/* ── 1. MODERN COLLAPSIBLE SIDEBAR ── */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab as AdminTab);
          if (tab === "document_logs") loadDocumentLogs();
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        pendingCounts={{
          properties: propertyCounts.pending || 0,
          kyc: pendingKycCount,
          reports: reports.filter((r) => r.status === "pending").length,
          enquiries: enquiries.length,
          callbacks: callbackRequests.filter((c) => c.status === "new").length,
        }}
        adminUser={adminUser}
        onLogout={handleAdminLogout}
      />

      {/* ── 2. MAIN WORKSPACE CONTAINER ── */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          sidebarCollapsed ? "md:ml-20" : "md:ml-64"
        }`}
      >
        <AdminTopBar
          searchQuery={propertySearch}
          onSearchChange={setPropertySearch}
          onRefresh={() => loadAdminData(false)}
          loading={loading}
          adminUser={adminUser}
          totalProperties={properties.length}
          soundEnabled={soundEnabled}
          soundUnlocked={soundUnlocked}
          onToggleSound={() => {
            if (!soundUnlocked) {
              setSoundUnlocked(true);
              setSoundEnabled(true);
              playCallbackChime();
            } else {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playCallbackChime();
            }
          }}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* ── QUICK ADD BAR: PROPERTY FOR SELL & ROOM FOR RENT ── */}
          <div className="bg-white rounded-2xl border-2 border-[#CCE2E5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-[#51A7B0]">
                Property Clinic Inventory Desk
              </p>
              <p className="text-sm font-extrabold text-[#262A2B]">
                Add Nagpur Properties &amp; Flat Schemes for Sell, or Rooms &amp; Homes for Rent
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setRentalEditor({ open: false, item: null });
                  setSaleEditor({ open: true, item: null });
                  setActiveTab("sale_schemes");
                }}
                className="btn-terracotta text-xs py-2.5 px-4 rounded-xl shadow-sm"
              >
                <Building2 size={15} />
                <span>+ Add Property / Flat for Sell</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSaleEditor({ open: false, item: null });
                  setRentalEditor({ open: true, item: null });
                  setActiveTab("properties");
                }}
                className="btn-royal-green text-xs py-2.5 px-4 rounded-xl shadow-sm"
              >
                <Home size={15} className="text-[#7AC6CE]" />
                <span>+ Add Room / Home for Rent</span>
              </button>
            </div>
          </div>

          {saleEditor.open ? (
            <SalePropertyEditor
              initial={saleEditor.item}
              adminToken={adminToken || localStorage.getItem("pc_admin_token")}
              onCancel={() => setSaleEditor({ open: false, item: null })}
              onSaved={(saved, isEdit) => {
                setSaleSchemes((prev) =>
                  isEdit ? prev.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...prev]
                );
                setSaleEditor({ open: false, item: null });
              }}
              showToast={showToast}
            />
          ) : rentalEditor.open ? (
            <RentalPropertyEditor
              initial={rentalEditor.item}
              adminToken={adminToken || localStorage.getItem("pc_admin_token")}
              onCancel={() => setRentalEditor({ open: false, item: null })}
              onSaved={(saved, isEdit) => {
                setProperties((prev) =>
                  isEdit ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev]
                );
                setRentalEditor({ open: false, item: null });
              }}
              showToast={showToast}
            />
          ) : (
            <>

      {/* ── TAB 1: OVERVIEW & ANALYTICS ── */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          {/* Key Metrics 4-Box Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div
              onClick={() => setActiveTab("properties")}
              className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-2xl shadow-sm cursor-pointer hover:border-[#51A7B0] transition"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-[#616D6E] uppercase tracking-wider">Properties</span>
                <Building size={16} className="text-[#51A7B0]" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-[#262A2B]">{properties.length}</p>
              <p className="text-[11px] text-[#343434] font-bold mt-1">
                {properties.filter((p) => p.status === "approved").length} Live in Nagpur
              </p>
            </div>

            <div
              onClick={() => {
                setPropertyStatusFilter("pending");
                setActiveTab("properties");
              }}
              className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-2xl shadow-sm cursor-pointer hover:border-[#51A7B0] transition"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-[#616D6E] uppercase tracking-wider">Pending Listings</span>
                <Clock size={16} className="text-[#51A7B0]" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-[#925408]">{stats?.pendingProperties || 0}</p>
              <p className="text-[11px] text-[#925408] font-bold mt-1">Needs Moderation</p>
            </div>

            <div
              onClick={() => {
                setLandlordKycFilter("submitted");
                setActiveTab("landlords");
              }}
              className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-2xl shadow-sm cursor-pointer hover:border-[#51A7B0] transition"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-[#616D6E] uppercase tracking-wider">Landlord KYC</span>
                <ShieldCheck size={16} className="text-[#51A7B0]" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-[#51A7B0]">{pendingKycCount}</p>
              <p className="text-[11px] text-[#2B6E76] font-bold mt-1">
                {verifiedKycCount} Verified Owners
              </p>
            </div>

            <div
              onClick={() => setActiveTab("reports")}
              className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-2xl shadow-sm cursor-pointer hover:border-rose-500 transition"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-[#616D6E] uppercase tracking-wider">Flagged Reports</span>
                <Flag size={16} className="text-rose-600" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-rose-600">{reports.length}</p>
              <p className="text-[11px] text-rose-500 font-bold mt-1">Tenant Complaints</p>
            </div>
          </div>

          {/* Quick Action Hub */}
          <div className="card-heritage p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl space-y-4 shadow-sm">
            <h2 className="font-black text-sm sm:text-base text-[#262A2B] flex items-center gap-2">
              <Sparkles size={16} className="text-[#51A7B0]" /> Pending Action Items
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={() => {
                  setPropertyStatusFilter("pending");
                  setActiveTab("properties");
                }}
                className="p-3.5 rounded-2xl bg-[#EFF7F8] hover:bg-[#E2F1F3] border border-[#CCE2E5] text-left transition flex items-center justify-between"
              >
                <div>
                  <p className="font-bold text-xs text-[#262A2B]">Inspect Pending Properties</p>
                  <p className="text-[11px] text-[#616D6E]">{stats?.pendingProperties || 0} listings awaiting review</p>
                </div>
                <ChevronRight size={16} className="text-[#51A7B0]" />
              </button>

              <button
                onClick={() => {
                  setLandlordKycFilter("submitted");
                  setActiveTab("landlords");
                }}
                className="p-3.5 rounded-2xl bg-[#EFF7F8] hover:bg-[#E2F1F3] border border-[#CCE2E5] text-left transition flex items-center justify-between"
              >
                <div>
                  <p className="font-bold text-xs text-[#262A2B]">Verify Landlord KYC Proofs</p>
                  <p className="text-[11px] text-[#616D6E]">{pendingKycCount} Aadhaar/JVVNL submissions</p>
                </div>
                <ChevronRight size={16} className="text-[#51A7B0]" />
              </button>

              <button
                onClick={() => setActiveTab("reports")}
                className="p-3.5 rounded-2xl bg-[#EFF7F8] hover:bg-[#E2F1F3] border border-[#CCE2E5] text-left transition flex items-center justify-between"
              >
                <div>
                  <p className="font-bold text-xs text-[#262A2B]">Review Tenant Complaints</p>
                  <p className="text-[11px] text-[#616D6E]">{reports.filter((r) => r.status === "pending").length} unresolved issues</p>
                </div>
                <ChevronRight size={16} className="text-[#51A7B0]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: PROPERTY MODERATION (HIGH-DENSITY DATA GRID) ── */}
      {activeTab === "properties" && (
        <PropertyTableView
          properties={properties}
          onInspect={(p) => setInspectProperty(p)}
          onEdit={(p) => {
            setSaleEditor({ open: false, item: null });
            setRentalEditor({ open: true, item: p });
          }}
          onDelete={(p) => {
            setDeleteError(null);
            setDeleteDialogProperty(p);
          }}
          onToggleFeatured={handleToggleFeatured}
          statusFilter={propertyStatusFilter}
          onStatusFilterChange={setPropertyStatusFilter}
          searchQuery={propertySearch}
        />
      )}

      {/* ── TAB 2B: PROPERTY & FLAT SELL / SCHEMES MANAGER ── */}
      {activeTab === "sale_schemes" && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border-2 border-[#CCE2E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-black text-base text-[#262A2B]">
                Property &amp; Flat Sell / Schemes ({saleSchemes.length})
              </h2>
              <p className="text-xs text-[#616D6E]">
                Displayed on the main Property Clinic homepage with dedicated SEO/AEO/GEO landing pages &amp; WhatsApp enquiry.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSaleEditor({ open: true, item: null })}
              className="btn-terracotta text-xs py-2.5 px-4 rounded-xl"
            >
              <PlusCircle size={15} />
              <span>Add Property / Flat for Sell</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {saleSchemes.map((scheme) => (
              <div
                key={scheme.id}
                className="bg-white rounded-2xl border-2 border-[#CCE2E5] overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div>
                  <div className="relative h-40 bg-[#EFF7F8]">
                    <img
                      src={scheme.image}
                      alt={scheme.title}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#343434]/90 text-white text-[10px] font-black uppercase">
                      {scheme.category}
                    </span>
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#51A7B0] text-white text-[10px] font-black uppercase">
                      {scheme.status}
                    </span>
                  </div>
                  <div className="p-4 space-y-1.5">
                    <p className="text-[11px] font-bold text-[#51A7B0]">{scheme.locality}</p>
                    <h3 className="font-black text-sm text-[#262A2B]">{scheme.title}</h3>
                    <p className="text-xs text-[#485051] font-semibold">{scheme.config}</p>
                    <p className="text-sm font-black text-[#262A2B] pt-1">{scheme.priceLabel}</p>
                  </div>
                </div>
                <div className="px-4 py-3 border-t border-[#E2EFF1] flex items-center justify-between gap-2">
                  <Link
                    href={`/schemes/${encodeURIComponent(scheme.slug || scheme.id)}`}
                    target="_blank"
                    className="px-2.5 py-1.5 rounded-lg bg-[#EFF7F8] hover:bg-[#E2F1F3] text-[#2B6E76] text-xs font-bold border border-[#CCE2E5] inline-flex items-center gap-1"
                  >
                    <ExternalLink size={12} /> Landing Page
                  </Link>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSaleEditor({ open: true, item: scheme })}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EAF6F7] hover:bg-[#51A7B0] text-[#2B6E76] hover:text-white text-xs font-bold border border-[#B8DCE0] flex items-center gap-1 transition"
                    >
                      <Pencil size={12} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSaleScheme(scheme.id, scheme.title)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200 flex items-center gap-1"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 3: LANDLORD KYC DESK ── */}
      {activeTab === "landlords" && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 bg-white p-3.5 rounded-2xl border-2 border-[#CCE2E5] no-scrollbar">
            {[
              { id: "all", label: `All Owners (${landlords.length})` },
              { id: "submitted", label: `Pending KYC (${pendingKycCount})` },
              { id: "verified", label: `Verified (${verifiedKycCount})` },
              { id: "unverified", label: "Unverified" },
              { id: "rejected", label: "Action Required" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setLandlordKycFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex-shrink-0 ${
                  landlordKycFilter === tab.id
                    ? "bg-[#51A7B0] text-white shadow-2xs"
                    : "bg-[#EFF7F8] text-[#343434] hover:bg-[#E2F1F3]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredLandlords.length === 0 ? (
              <div className="card-heritage p-12 text-center text-xs text-[#616D6E] bg-white border-2 border-dashed border-[#CCE2E5] rounded-3xl">
                No landlords found matching selected KYC filter.
              </div>
            ) : (
              filteredLandlords.map((l) => {
                const ownerProps = properties.filter((p) => p.landlordId === l.id);
                const verifData = getLandlordVerificationData(l, properties);
                const hasKycDocs = verifData.hasFiles;
                const isVerified = isUserKycVerified(l);
                const isSubmitted = !isVerified && hasKycDocs && l.kycStatus === "submitted";
                const isRejected = l.kycStatus === "rejected";

                // Lifetime Free Badge: Only given to landlords whose listings are fully completed, verified, approved, and live
                const liveApprovedListings = ownerProps.filter((p) => p.status === "approved" && p.isAvailable);
                const hasCompletedLiveListing = liveApprovedListings.length > 0;
                const isLifetimeFree = Boolean(
                  (l.isLifetimeFree || (l.role === "landlord" && hasCompletedLiveListing)) &&
                  l.role !== "admin" &&
                  l.role !== "customer" &&
                  hasCompletedLiveListing
                );

                return (
                  <div
                    key={l.id}
                    className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-3xl space-y-4 shadow-sm hover:border-[#51A7B0] transition"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D5E7E9] pb-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {isLifetimeFree && (
                            <img
                              src="/ui-icons/02/badge-lifetime-free-square.svg"
                              alt="Lifetime Free Landlord"
                              title="Lifetime Free (First 200 Approved Landlords with Live Listings)"
                              width={44}
                              height={44}
                              className="w-[44px] h-[44px] flex-shrink-0 rounded-xl"
                            />
                          )}
                          <span className="font-black text-base text-[#262A2B]">{l.name}</span>
                          <span className="text-xs font-mono text-[#616D6E] bg-[#EFF7F8] px-2 py-0.5 rounded border border-[#CCE2E5]">
                            {formatPhoneNumber(l.phone)}
                          </span>
                          {isVerified ? (
                            <span className="badge-jaipur-verified text-[10px]">
                              <CheckCircle size={10} /> Verified Owner
                            </span>
                          ) : isSubmitted ? (
                            <span className="badge-heritage text-[10px] animate-pulse">
                              <Clock size={10} /> KYC Submitted (Review Pending)
                            </span>
                          ) : isRejected ? (
                            <span className="badge-destructive text-[10px]">Action Required</span>
                          ) : (
                            <span className="bg-[#EFF7F8] text-[#616D6E] text-[10px] font-bold px-2 py-0.5 rounded border border-[#CCE2E5]">
                              Unverified
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#485051] mt-1 font-medium">
                          {l.email ? `${l.email} · ` : ""}Listings: <strong>{ownerProps.length} Nagpur Homes</strong> · Member Since: {l.memberSince || "2026"}
                        </p>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {verifData.hasFiles && (
                          <button
                            onClick={() => setInspectKycLandlord(l)}
                            className="btn-sandstone text-xs py-2 px-3.5 rounded-xl font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                          >
                            <FileText size={14} className="text-[#51A7B0]" />
                            <span>Audit Proofs</span>
                          </button>
                        )}

                        {!isVerified && (
                          <button
                            onClick={() => handleApproveLandlordKyc(l.id)}
                            className="btn-royal-green text-xs py-2 px-4 rounded-xl font-black shadow-xs flex items-center gap-1"
                          >
                            <CheckCircle size={14} /> ✓ Approve KYC
                          </button>
                        )}

                        {!isRejected && (
                          <button
                            onClick={() => {
                              setRejectKycModal(l);
                              setKycRejectionReason("Uploaded document image was blurry or unreadable. Please re-upload a clear government ID.");
                            }}
                            className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold border border-rose-200"
                          >
                            ✕ Reject
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Submitted KYC Documents Summary Box */}
                    {verifData.hasFiles ? (
                      <div className="p-3.5 bg-[#EFF7F8]/70 rounded-2xl border border-[#CCE2E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <p className="font-bold text-[#262A2B] flex items-center gap-1.5">
                            <ShieldCheck size={15} className="text-[#51A7B0]" />
                            Document: <span className="font-extrabold text-[#2B6E76]">{verifData.docTypeLabel || "Government ID"}</span>
                          </p>
                          <p className="text-[11px] text-[#616D6E]">
                            Submitted on: {verifData.formattedDate || "13 Nov 2026"}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            onClick={() => setInspectKycLandlord(l)}
                            className="text-[11px] font-bold text-[#51A7B0] bg-white px-2.5 py-1 rounded-lg border border-[#CCE2E5] hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Eye size={12} /> View Files
                          </button>
                        </div>
                      </div>
                    ) : verifData.skipReason ? (
                      <div className="p-3 bg-[#EFF7F8]/70 rounded-2xl border border-[#CCE2E5] text-xs text-[#7A5A4C]">
                        <span className="font-bold">Skipped ID: </span>
                        <span>
                          {verifData.skipReason === "privacy_online"
                            ? "Concerned about privacy online"
                            : verifData.skipReason === "physical_meeting"
                            ? "Prefer physical meeting"
                            : verifData.skipReason}
                        </span>
                      </div>
                    ) : (
                      <div className="p-3 bg-[#EFF7F8]/40 rounded-2xl border border-dashed border-[#CCE2E5] text-xs text-[#616D6E]">
                        No government ID documents submitted yet by this landlord.
                      </div>
                    )}

                    {/* Verification Tier Toggles */}
                    <div className="flex items-center justify-between pt-1 text-xs flex-wrap gap-2">
                      <span className="font-bold text-[#485051]">Verification Tiers:</span>
                      <div className="flex items-center gap-3 flex-wrap">
                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-[#262A2B]">
                          <input
                            type="checkbox"
                            checked={l.phoneVerified ?? true}
                            onChange={() => handleToggleVerificationTier(l, "phoneVerified")}
                            className="rounded text-[#51A7B0]"
                          />
                          <span>Phone OTP</span>
                        </label>

                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-[#262A2B]">
                          <input
                            type="checkbox"
                            checked={l.identityVerified ?? isVerified}
                            onChange={() => handleToggleVerificationTier(l, "identityVerified")}
                            className="rounded text-[#51A7B0]"
                          />
                          <span>Identity KYC</span>
                        </label>

                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-[#262A2B]">
                          <input
                            type="checkbox"
                            checked={l.propertyVerified ?? false}
                            onChange={() => handleToggleVerificationTier(l, "propertyVerified")}
                            className="rounded text-[#51A7B0]"
                          />
                          <span>Property JVVNL</span>
                        </label>

                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-[#262A2B]">
                          <input
                            type="checkbox"
                            checked={l.pcVerified ?? false}
                            onChange={() => handleToggleVerificationTier(l, "pcVerified")}
                            className="rounded text-[#51A7B0]"
                          />
                          <span>★ Property Clinic Certified</span>
                        </label>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: USERS MANAGEMENT (Responsive Cards on Mobile & Table on Desktop) ── */}
      {activeTab === "users" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border-2 border-[#CCE2E5]">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: "all", label: `All Users (${users.length})` },
                { id: "customer", label: `Tenants (${users.filter((u) => u.role === "customer").length})` },
                { id: "landlord", label: `Landlords (${users.filter((u) => u.role === "landlord").length})` },
                { id: "admin", label: `Admins (${users.filter((u) => u.role === "admin").length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setUserRoleFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex-shrink-0 ${
                    userRoleFilter === tab.id
                      ? "bg-[#51A7B0] text-white shadow-2xs"
                      : "bg-[#EFF7F8] text-[#343434] hover:bg-[#E2F1F3]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#616D6E]" />
              <input
                type="text"
                placeholder="Search user name or phone..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="input-heritage !pl-[36px] py-2 text-xs w-full sm:w-60 font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredUsers.map((u) => {
              const userPropsCount = properties.filter((p) => p.landlordId === u.id).length;
              const userEnqCount = enquiries.filter((e) => e.senderId === u.id).length;
              const hasOwnerPersona = u.role === "landlord" || u.isLandlord || userPropsCount > 0;
              const hasTenantPersona = u.role === "customer" || u.isTenant || userEnqCount > 0;

              return (
                <div
                  key={u.id}
                  className="card-heritage p-4 bg-white border-2 border-[#CCE2E5] rounded-2xl space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#51A7B0] to-[#3F9099] text-white font-black text-xs flex items-center justify-center flex-shrink-0">
                        {u.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-black text-xs sm:text-sm text-[#262A2B] truncate">{u.name}</p>
                        <p className="text-[11px] text-[#485051] font-medium">{formatPhoneNumber(u.phone)}</p>
                        {u.email && <p className="text-[10px] text-[#616D6E] truncate">{u.email}</p>}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-[#EFF7F8] text-[#2B6E76] border border-[#CCE2E5] uppercase">
                        {u.role}
                      </span>
                      {u.kycStatus === "verified" || u.verifiedLandlord ? (
                        <span className="text-[9px] font-bold text-[#343434] bg-[#EAF6F7] border border-[#A8D6DB] px-1.5 py-0.5 rounded">
                          ✓ Verified
                        </span>
                      ) : u.kycStatus === "submitted" ? (
                        <span className="text-[9px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                          ⏳ KYC Submitted
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Dual Persona Badges & Platform Activity */}
                  <div className="flex items-center gap-2 text-[11px] pt-2 border-t border-[#D5E7E9] flex-wrap">
                    {hasOwnerPersona && (
                      <span className="inline-flex items-center gap-1 bg-[#EAF6F7] border border-[#B8DCE0] text-[#2B6E76] px-2 py-0.5 rounded-lg font-bold">
                        🏠 Owner ({userPropsCount} listed)
                      </span>
                    )}
                    {hasTenantPersona && (
                      <span className="inline-flex items-center gap-1 bg-[#EFF7F8] border border-[#CCE2E5] text-[#485051] px-2 py-0.5 rounded-lg font-bold">
                        🔍 Tenant ({userEnqCount} inquiries)
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-[#D5E7E9]">
                    <span className="text-[11px] text-[#616D6E]">Status: 
                      <strong className={u.accountStatus === "active" ? " text-[#343434] ml-1" : " text-rose-600 ml-1"}>
                        {u.accountStatus === "active" ? "Active" : "Suspended"}
                      </strong>
                    </span>

                    {u.role !== "admin" && (
                      <button
                        onClick={() => handleToggleUserSuspension(u)}
                        className={`text-xs font-bold py-1 px-3 rounded-lg border transition ${
                          u.accountStatus === "active"
                            ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                            : "bg-[#EAF6F7] text-[#222626] border-[#A8D6DB]"
                        }`}
                      >
                        {u.accountStatus === "active" ? "Suspend" : "Reactivate"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 5: STAFF & ADMINS ── */}
      {activeTab === "staff" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border-2 border-[#CCE2E5]">
            <div>
              <h2 className="font-black text-sm sm:text-base text-[#262A2B]">Administrative Personnel</h2>
              <p className="text-xs text-[#616D6E]">Authorized reviewers & moderators</p>
            </div>
            <button
              onClick={() => setShowAddAdminModal(true)}
              className="btn-terracotta text-xs py-2 px-4 rounded-xl font-bold shadow-xs self-start sm:self-auto cursor-pointer"
            >
              + Add Admin Staff
            </button>
          </div>

          {/* Role Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: "all", label: `All (${users.filter((u) => u.role === "admin").length})` },
              { id: "super_admin", label: `Super Admin (${users.filter((u) => u.role === "admin" && (u.adminStaffRole === "super_admin" || (!u.adminStaffRole && u.adminTitle?.toLowerCase().includes("super")))).length})` },
              { id: "verification_staff", label: `Verification staff (${users.filter((u) => u.role === "admin" && (u.adminStaffRole === "verification_staff" || u.adminTitle?.toLowerCase().includes("verif") || u.adminTitle?.toLowerCase().includes("god"))).length})` },
              { id: "support_staff", label: `Support staff (${users.filter((u) => u.role === "admin" && (u.adminStaffRole === "support_staff" || u.adminTitle?.toLowerCase().includes("support") || u.adminTitle?.toLowerCase().includes("owner"))).length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStaffRoleFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex-shrink-0 cursor-pointer ${
                  staffRoleFilter === tab.id
                    ? "bg-[#51A7B0] text-white shadow-2xs"
                    : "bg-[#EFF7F8] text-[#343434] hover:bg-[#E2F1F3]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {users
              .filter((u) => u.role === "admin")
              .filter((admin) => {
                if (staffRoleFilter === "all") return true;
                const effectiveRole = admin.adminStaffRole || (admin.adminTitle?.toLowerCase().includes("verif") || admin.adminTitle?.toLowerCase().includes("god") ? "verification_staff" : admin.adminTitle?.toLowerCase().includes("support") || admin.adminTitle?.toLowerCase().includes("owner") ? "support_staff" : "super_admin");
                return effectiveRole === staffRoleFilter;
              })
              .map((admin) => {
                const effectiveRole = admin.adminStaffRole || (admin.adminTitle?.toLowerCase().includes("verif") || admin.adminTitle?.toLowerCase().includes("god") ? "verification_staff" : admin.adminTitle?.toLowerCase().includes("support") || admin.adminTitle?.toLowerCase().includes("owner") ? "support_staff" : "super_admin");
                const roleLabel = effectiveRole === "super_admin" ? "Super Admin" : effectiveRole === "verification_staff" ? "Verification staff" : "Support staff";

                return (
                  <div
                    key={admin.id}
                    className="card-heritage p-4 bg-white border-2 border-[#CCE2E5] rounded-2xl flex items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#51A7B0] to-[#3F9099] text-white flex items-center justify-center font-black flex-shrink-0">
                        {admin.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-black text-xs sm:text-sm text-[#262A2B] truncate">{admin.name}</p>
                        <p className="text-xs text-[#485051] truncate">{admin.email}</p>
                        <span className="text-[10px] text-[#2B6E76] font-bold bg-[#EAF6F7] px-2 py-0.5 rounded border border-[#B8DCE0] inline-block mt-0.5">
                          {roleLabel}
                        </span>
                      </div>
                    </div>

                    {admin.id !== "usr-adm-001" && (
                      <button
                        onClick={() => handleDeleteAdmin(admin.id, admin.name)}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition border border-transparent hover:border-rose-200 cursor-pointer"
                        title="Revoke Admin Access"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ── TAB 6: REPORTS & FRAUD MODERATION ── */}
      {activeTab === "reports" && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="card-heritage p-12 text-center text-xs text-[#616D6E] bg-white border-2 border-dashed border-[#CCE2E5] rounded-3xl">
              No reports filed by tenants. Platform is clean!
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="card-heritage p-4 sm:p-5 bg-white border-2 border-[#CCE2E5] rounded-2xl space-y-2.5 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-2 flex-wrap gap-2">
                  <span className="font-black text-sm text-[#262A2B]">{rep.propertyTitle}</span>
                  <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200 uppercase">
                    {rep.reasonCategory}
                  </span>
                </div>
                <p className="text-xs text-[#485051] font-medium leading-relaxed bg-[#EFF7F8]/50 p-2.5 rounded-xl border border-[#CCE2E5]">
                  "{rep.details}"
                </p>
                <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                  <span className="text-[11px] text-[#616D6E]">Reporter: {rep.reporterPhone || "Tenant"}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleResolveReport(rep.id, "dismissed")}
                      className="btn-sandstone text-xs py-1.5 px-3 font-bold"
                    >
                      Dismiss
                    </button>
                    <button
                      onClick={() => handleResolveReport(rep.id, "listing_removed")}
                      className="py-1.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs"
                    >
                      Remove Fake Listing
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── TAB 7: INQUIRIES & VISITS ── */}
      {activeTab === "enquiries" && (
        <div className="space-y-3">
          {enquiries.length === 0 ? (
            <div className="card-heritage p-12 text-center text-xs text-[#616D6E] bg-white border-2 border-dashed border-[#CCE2E5] rounded-3xl">
              No inquiries yet.
            </div>
          ) : (
            enquiries.map((enq) => (
              <div key={enq.id} className="card-heritage p-4 bg-white border-2 border-[#CCE2E5] rounded-2xl text-xs space-y-1.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="font-black text-xs sm:text-sm text-[#262A2B]">
                    {enq.senderName} inquired on <strong>{enq.propertyTitle}</strong>
                  </p>
                  <span className="text-[10px] text-[#616D6E]">{formatTimeAgo(enq.createdAt)}</span>
                </div>
                <p className="text-[#485051] bg-[#EFF7F8]/50 p-2 rounded-xl border border-[#CCE2E5]">"{enq.message}"</p>
                <p className="text-[11px] text-[#616D6E]">Contact: {formatPhoneNumber(enq.senderPhone)} {enq.senderEmail ? `· ${enq.senderEmail}` : ""}</p>
              </div>
            ))
          )}
        </div>
      )}

            {/* ── TAB 8: DOCUMENT ACCESS AUDIT LOGS (HANDOVER §18) ── */}
      {activeTab === "callbacks" && (
        <CallbackRequestsPanel
          requests={callbackRequests}
          selectedId={selectedCallbackId}
          onSelectId={setSelectedCallbackId}
          adminFetch={adminFetch}
          showToast={showToast}
          onRequestUpdated={handleCallbackUpdated}
        />
      )}

      {activeTab === "document_logs" && (
        <DocumentAccessLogTable
          logs={documentLogs}
          loading={logsLoading}
          onRefresh={loadDocumentLogs}
          adminToken={adminToken}
          showToast={showToast}
        />
      )}
            </>
          )}
    </main>
  </div>

      {/* ── 1. INSPECT & AUDIT PANEL ── */}
      {inspectProperty && (
        <InspectAuditModal
          property={inspectProperty}
          landlord={users.find((u) => u.id === inspectProperty.landlordId)}
          adminFetch={adminFetch}
          showToast={showToast}
          onClose={() => setInspectProperty(null)}
          onUpdated={handlePropertyUpdated}
          onDeleted={handlePropertyDeleted}
        />
      )}

      {/* ── 2. PERMANENT DELETE (from the listing row) ── */}
      {deleteDialogProperty && (
        <PermanentDeleteDialog
          title={deleteDialogProperty.title}
          busy={deleteBusy}
          serverError={deleteError}
          onCancel={() => setDeleteDialogProperty(null)}
          onConfirm={handleConfirmDelete}
        />
      )}


      {/* ── 3. INSPECT LANDLORD KYC MODAL ── */}
      {inspectKycLandlord && (
        <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="card-heritage w-full max-w-3xl bg-white shadow-2xl space-y-4 rounded-t-3xl sm:rounded-3xl border-t-2 sm:border-2 border-[#CCE2E5] max-h-[90vh] overflow-y-auto p-5 sm:p-6 animate-in slide-in-from-bottom-4">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <div>
                <h3 className="font-black text-base sm:text-lg text-[#262A2B]">Landlord KYC Verification Desk</h3>
                <p className="text-xs text-[#485051]">Audit Government ID and JVVNL Electricity Bill for <strong>{inspectKycLandlord.name}</strong></p>
              </div>
              <button
                onClick={() => setInspectKycLandlord(null)}
                className="w-7 h-7 rounded-full bg-[#EFF7F8] text-[#616D6E] flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

{(() => {
              const modalVerif = getLandlordVerificationData(inspectKycLandlord, properties);
              return (
                <>
                  {/* Landlord Contact & ID Info */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-[#EFF7F8] rounded-2xl border border-[#CCE2E5] text-xs">
                    <div>
                      <span className="text-[10px] text-[#616D6E] uppercase font-bold block">Landlord Name</span>
                      <span className="font-black text-[#262A2B]">{inspectKycLandlord.name}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#616D6E] uppercase font-bold block">Mobile Phone</span>
                      <span className="font-black text-[#262A2B]">{formatPhoneNumber(inspectKycLandlord.phone)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#616D6E] uppercase font-bold block">Document Type</span>
                      <span className="font-black text-[#2B6E76]">
                        {modalVerif.docTypeLabel || "Government ID"}
                      </span>
                    </div>
                  </div>

                  {/* Documents Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Front Photo */}
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-[#262A2B]">Government ID Proof (Front):</p>
                      {modalVerif.idDoc ? (
                        <div className="space-y-1.5">
                          <div className="relative h-48 rounded-2xl overflow-hidden bg-slate-100 border border-[#CCE2E5] flex items-center justify-center">
                            {modalVerif.idDoc.mimeType?.includes("pdf") ? (
                              <iframe
                                src={`/api/verification-documents/${modalVerif.idDoc.id}`}
                                title="ID Proof PDF"
                                className="w-full h-full border-none"
                              />
                            ) : (
                              <img
                                src={`/api/verification-documents/${modalVerif.idDoc.id}`}
                                alt="Front ID"
                                className="w-full h-full object-contain bg-slate-900 cursor-pointer"
                                onClick={() => window.open(`/api/verification-documents/${modalVerif.idDoc.id}`, "_blank")}
                              />
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[#616D6E] px-1">
                            <span className="font-bold truncate max-w-[180px]">{modalVerif.idDoc.originalName || modalVerif.idDoc.name}</span>
                            <span>{(modalVerif.idDoc.size / 1024).toFixed(1)} KB · {modalVerif.formattedDate}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="h-48 rounded-2xl bg-[#EFF7F8] border border-dashed border-[#CCE2E5] flex items-center justify-center text-xs text-[#616D6E]">
                          No Front Photo
                        </div>
                      )}
                    </div>

                    {/* Back Photo / Electricity Bill */}
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-[#262A2B]">ID Back / Ownership Proof:</p>
                      {modalVerif.addressDoc ? (
                        <div className="space-y-1.5">
                          <div className="relative h-48 rounded-2xl overflow-hidden bg-slate-100 border border-[#CCE2E5] flex items-center justify-center">
                            {modalVerif.addressDoc.mimeType?.includes("pdf") ? (
                              <iframe
                                src={`/api/verification-documents/${modalVerif.addressDoc.id}`}
                                title="Ownership Proof PDF"
                                className="w-full h-full border-none"
                              />
                            ) : (
                              <img
                                src={`/api/verification-documents/${modalVerif.addressDoc.id}`}
                                alt="Address Proof"
                                className="w-full h-full object-contain bg-slate-900 cursor-pointer"
                                onClick={() => window.open(`/api/verification-documents/${modalVerif.addressDoc.id}`, "_blank")}
                              />
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[#616D6E] px-1">
                            <span className="font-bold truncate max-w-[180px]">{modalVerif.addressDoc.originalName || modalVerif.addressDoc.name}</span>
                            <span>{(modalVerif.addressDoc.size / 1024).toFixed(1)} KB</span>
                          </div>
                        </div>
                      ) : (
                        <div className="h-48 rounded-2xl bg-[#EFF7F8] border border-dashed border-[#CCE2E5] flex items-center justify-center text-xs text-[#616D6E]">
                          No Back / Bill Uploaded
                        </div>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}

            {/* Decision Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-[#D5E7E9] sticky bottom-0 bg-white gap-2 flex-wrap">
              <button
                onClick={() => {
                  setRejectKycModal(inspectKycLandlord);
                  setKycRejectionReason("Aadhaar photo was blurry or unreadable. Please re-upload a clear government ID.");
                }}
                className="px-4 py-2.5 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold border border-rose-200"
              >
                ✕ Reject KYC
              </button>

              <button
                onClick={() => handleApproveLandlordKyc(inspectKycLandlord.id)}
                disabled={actionLoading}
                className="btn-royal-green text-xs py-2.5 px-6 font-black shadow-lg flex items-center gap-1.5"
              >
                {actionLoading ? "Approving..." : <><CheckCircle size={16} /> ✓ Approve & Grant Verified Badge</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 4. REJECT LANDLORD KYC MODAL ── */}
      {rejectKycModal && (
        <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="card-heritage w-full max-w-md p-5 sm:p-6 bg-white shadow-2xl space-y-4 rounded-3xl border-2 border-[#CCE2E5]">
            <h3 className="font-black text-base text-rose-700">Reject Landlord KYC Document</h3>
            <p className="text-xs text-[#485051]">
              Select or type feedback for <strong>{rejectKycModal.name}</strong> so they can fix and re-upload:
            </p>

            <div className="space-y-1.5">
              {[
                "Uploaded document image was blurry or unreadable. Please re-upload a clear photo.",
                "Name on government ID does not match registered account name.",
                "Expired document. Please upload a valid government ID.",
                "Ownership proof address does not match property location.",
              ].map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setKycRejectionReason(reason)}
                  className="w-full text-left p-2 rounded-xl text-[11px] bg-[#EFF7F8] text-[#343434] hover:bg-[#E2F1F3] font-medium"
                >
                  • {reason}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={kycRejectionReason}
              onChange={(e) => setKycRejectionReason(e.target.value)}
              className="input-heritage text-xs resize-none font-medium"
            />

            <div className="flex gap-2">
              <button onClick={() => setRejectKycModal(null)} className="btn-sandstone flex-1 text-xs justify-center font-bold">
                Cancel
              </button>
              <button onClick={handleRejectLandlordKyc} className="py-2.5 px-4 rounded-xl bg-rose-600 text-white font-bold text-xs flex-1">
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. ADD STAFF MODAL ── */}
      {showAddAdminModal && (
        <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="card-heritage w-full max-w-lg p-5 sm:p-6 bg-white shadow-2xl space-y-4 rounded-3xl border-2 border-[#CCE2E5]">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <h3 className="font-black text-base text-[#262A2B]">Add New Admin Staff</h3>
              <button onClick={() => setShowAddAdminModal(false)} className="w-7 h-7 rounded-full bg-[#EFF7F8] text-xs font-bold">✕</button>
            </div>
            <form onSubmit={handleCreateAdmin} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rajesh Sharma"
                  value={newAdminForm.name}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, name: e.target.value })}
                  className="input-heritage text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Official Email *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. staff@epropertyclinic.in"
                  value={newAdminForm.email}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, email: e.target.value })}
                  className="input-heritage text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Role *</label>
                <select
                  value={newAdminForm.adminStaffRole}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, adminStaffRole: e.target.value as any })}
                  className="input-heritage text-xs font-bold w-full bg-white cursor-pointer"
                >
                  <option value="super_admin">Super Admin</option>
                  <option value="verification_staff">Verification staff</option>
                  <option value="support_staff">Support staff</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Password</label>
                  <input
                    type="password"
                    required
                    placeholder="Set a password"
                    value={newAdminForm.adminPassword}
                    onChange={(e) => setNewAdminForm({ ...newAdminForm, adminPassword: e.target.value })}
                    className="input-heritage text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">2FA PIN (6 digits)</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="6 digits"
                    value={newAdminForm.adminPin}
                    onChange={(e) => setNewAdminForm({ ...newAdminForm, adminPin: e.target.value })}
                    className="input-heritage text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowAddAdminModal(false)} className="btn-sandstone flex-1 text-xs justify-center font-bold">Cancel</button>
                <button type="submit" disabled={addingAdmin} className="btn-terracotta flex-1 text-xs justify-center font-bold shadow-md">
                  {addingAdmin ? "Creating..." : "Create Staff Clearance"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── FLOATING TOP-RIGHT POP-UP WHEN A NEW CALL BACK REQUEST ARRIVES ── */}
      {callbackPopup && (
        <div className="fixed top-[72px] right-4 sm:right-6 z-50 w-[340px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl border-2 border-[#CCE2E5] shadow-2xl p-4 space-y-2.5 animate-in fade-in slide-in-from-top-3 text-[#262A2B]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <img
                src="/icons/need-help/emoji-new-call-back-request@2x.png"
                alt=""
                width={16}
                height={16}
                className="w-[16px] h-[16px] object-contain flex-shrink-0"
              />
              <span className="text-xs font-extrabold text-[#262A2B] truncate">
                New call back request
              </span>
              <span className="text-[10px] font-semibold text-[#7A6155] whitespace-nowrap">
                · {soundEnabled ? "sound plays" : "muted"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCallbackPopup(null)}
              aria-label="Dismiss notification"
              className="w-6 h-6 rounded-full hover:bg-[#EFF7F8] flex items-center justify-center flex-shrink-0 cursor-pointer"
            >
              <img
                src="/icons/need-help/icon-close-x-16.svg"
                alt="Close"
                width={14}
                height={14}
                className="w-[14px] h-[14px]"
              />
            </button>
          </div>

          <div className="text-xs space-y-0.5">
            <p className="font-extrabold text-[#262A2B]">
              {callbackPopup.customerName || "New customer"}{" "}
              <span className="font-semibold text-[#485051]">
                · {formatIndianMobileDisplay(callbackPopup.mobile)}
              </span>
            </p>
            <p className="text-[11px] text-[#7A6155]">
              Asked from {callbackPopup.askedFrom} · {callbackPopup.callTime}
            </p>
            {callbackPopup.description && (
              <p className="text-[11px] font-medium text-[#262A2B] italic line-clamp-1 pt-0.5">
                “{callbackPopup.description}”
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab("callbacks");
              setSelectedCallbackId(callbackPopup.id);
              setCallbackPopup(null);
            }}
            className="w-full h-10 rounded-xl bg-[#343434] hover:bg-[#222626] text-white text-xs font-extrabold flex items-center justify-center cursor-pointer transition"
          >
            Open request
          </button>
        </div>
      )}
    </div>
  );
}
