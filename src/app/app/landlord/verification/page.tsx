"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ShieldCheck,
  CheckCircle,
  Clock,
  XCircle,
  UploadCloud,
  FileText,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  Lock,
  Building,
  User,
  RefreshCw,
  Eye,
  Check,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { formatPhoneNumber } from "@/lib/utils";
import VerificationBadges from "@/components/VerificationBadges";

export default function LandlordVerificationPage() {
  const { user, showToast } = useAuth();

  const [loading, setLoading] = useState(true);
  const [kycData, setKycData] = useState<any>(null);

  // Form State
  const [idType, setIdType] = useState<"aadhaar" | "passport" | "voter_id" | "driving_license">("aadhaar");
  const [idNumber, setIdNumber] = useState("");
  const [frontDocUrl, setFrontDocUrl] = useState("");
  const [backDocUrl, setBackDocUrl] = useState("");
  const [ownershipDocUrl, setOwnershipDocUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploadingFront, setUploadingFront] = useState(false);
  const [uploadingBack, setUploadingBack] = useState(false);
  const [uploadingOwnership, setUploadingOwnership] = useState(false);

  useEffect(() => {
    async function loadKyc() {
      if (!user) return;
      setLoading(true);
      try {
        const res = await fetch(`/api/users/kyc?userId=${user.id}`);
        const data = await res.json();
        if (data.success) {
          setKycData(data);
          if (data.kycDocuments) {
            setIdType(data.kycDocuments.idType || "aadhaar");
            setIdNumber(data.kycDocuments.idNumber || "");
            setFrontDocUrl(data.kycDocuments.idDocFrontUrl || "");
            setBackDocUrl(data.kycDocuments.idDocBackUrl || "");
            setOwnershipDocUrl(data.kycDocuments.ownershipDocUrl || "");
          }
        }
      } catch (err) {
        console.error("Failed to load KYC:", err);
      } finally {
        setLoading(false);
      }
    }
    loadKyc();
  }, [user]);

  // Handle File Upload to /api/upload
  const handleFileUpload = async (
    file: File,
    type: "front" | "back" | "ownership"
  ) => {
    const formData = new FormData();
    formData.append("file", file);

    if (type === "front") setUploadingFront(true);
    if (type === "back") setUploadingBack(true);
    if (type === "ownership") setUploadingOwnership(true);

    try {
      // /api/upload now requires a signed-in session. The httpOnly cookie is
      // sent automatically; mirror the localStorage token for older sessions.
      const token = localStorage.getItem("pc_user_token");
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: token ? { "x-user-token": token } : {},
        body: formData,
      });
      const data = await res.json();
      if (data.success && data.url) {
        if (type === "front") setFrontDocUrl(data.url);
        if (type === "back") setBackDocUrl(data.url);
        if (type === "ownership") setOwnershipDocUrl(data.url);
        showToast("Document uploaded successfully!", "success");
      } else {
        showToast(data.error || "Failed to upload document", "error");
      }
    } catch {
      showToast("Network error uploading document", "error");
    } finally {
      if (type === "front") setUploadingFront(false);
      if (type === "back") setUploadingBack(false);
      if (type === "ownership") setUploadingOwnership(false);
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!frontDocUrl) {
      showToast("Please upload the Front image of your Government ID.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/users/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          action: "submit",
          idType,
          idNumber,
          idDocFrontUrl: frontDocUrl,
          idDocBackUrl: backDocUrl,
          ownershipDocUrl,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || "KYC Submitted for Review!", "success");
        setKycData((prev: any) => ({
          ...prev,
          kycStatus: "submitted",
          kycRejectionReason: undefined,
          kycDocuments: {
            idType,
            idNumber,
            idDocFrontUrl: frontDocUrl,
            idDocBackUrl: backDocUrl,
            ownershipDocUrl,
          },
        }));
      } else {
        showToast(data.error || "Submission failed", "error");
      }
    } catch {
      showToast("Network error submitting KYC", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <div className="card-heritage p-8 bg-white border-2 border-[#CCE2E5] shadow-xl space-y-4 rounded-3xl">
          <h1 className="text-xl font-black text-[#262A2B]">Landlord Sign In Required</h1>
          <p className="text-xs text-[#485051]">Sign in as a property owner to verify your identity.</p>
          <Link href="/login" className="btn-terracotta text-xs py-3 px-6 justify-center font-bold">
            Sign In →
          </Link>
        </div>
      </div>
    );
  }

  const kycStatus = kycData?.kycStatus || user.kycStatus || "unverified";
  const isVerified = kycStatus === "verified";
  const isSubmitted = kycStatus === "submitted";
  const isRejected = kycStatus === "rejected";

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#2B6E76] bg-[#EAF6F7] px-2.5 py-0.5 rounded-full border border-[#B8DCE0]">
              Pink City Trust Desk
            </span>
            {isVerified ? (
              <span className="badge-jaipur-verified text-[10px]">
                <CheckCircle size={10} /> Verified Property Owner
              </span>
            ) : isSubmitted ? (
              <span className="badge-heritage text-[10px]">
                <Clock size={10} /> Review In Progress
              </span>
            ) : isRejected ? (
              <span className="badge-destructive text-[10px]">Action Required</span>
            ) : (
              <span className="bg-[#EFF7F8] text-[#616D6E] text-[10px] font-bold px-2 py-0.5 rounded-md border border-[#CCE2E5]">
                Not Verified
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B] mt-1">
            Landlord Identity & Property Verification
          </h1>
          <p className="text-xs text-[#485051] mt-0.5 font-medium">
            Get the exclusive <strong>✓ Property Clinic Pink City Verified</strong> badge to receive 3x more genuine tenant inquiries and build direct trust.
          </p>
        </div>

        <Link
          href="/app/landlord/home"
          className="btn-sandstone text-xs py-2 px-4 rounded-xl font-bold self-start sm:self-auto"
        >
          Back to Dashboard
        </Link>
      </div>

      {/* ── 4-TIER STATUS BREAKDOWN GRID ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Tier 1: Phone */}
        <div className="card-heritage p-4 bg-white border-2 border-[#CCE2E5] rounded-2xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-[#616D6E] tracking-wider">Tier 1</span>
            <span className="text-[10px] font-bold text-[#343434] bg-[#EAF6F7] px-2 py-0.5 rounded-md border border-[#A8D6DB]">
              ✓ Verified
            </span>
          </div>
          <h3 className="font-extrabold text-xs text-[#262A2B]">Phone OTP Verified</h3>
          <p className="text-[11px] text-[#485051]">{formatPhoneNumber(user.phone)}</p>
        </div>

        {/* Tier 2: Identity */}
        <div className={`card-heritage p-4 rounded-2xl space-y-2 border-2 ${
          isVerified
            ? "bg-white border-[#343434]"
            : isSubmitted
            ? "bg-white border-[#51A7B0]"
            : isRejected
            ? "bg-white border-rose-300"
            : "bg-white border-[#CCE2E5]"
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-[#616D6E] tracking-wider">Tier 2</span>
            {isVerified ? (
              <span className="text-[10px] font-bold text-[#343434] bg-[#EAF6F7] px-2 py-0.5 rounded-md border border-[#A8D6DB]">
                ✓ Approved
              </span>
            ) : isSubmitted ? (
              <span className="text-[10px] font-bold text-[#51A7B0] bg-[#EFF7F8] px-2 py-0.5 rounded-md border border-[#CCE2E5]">
                In Review
              </span>
            ) : isRejected ? (
              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                Rejected
              </span>
            ) : (
              <span className="text-[10px] font-bold text-[#616D6E] bg-[#EFF7F8] px-2 py-0.5 rounded-md">
                Pending
              </span>
            )}
          </div>
          <h3 className="font-extrabold text-xs text-[#262A2B]">Identity Proof</h3>
          <p className="text-[11px] text-[#485051]">Aadhaar / Voter ID / Passport</p>
        </div>

        {/* Tier 3: Property Proof */}
        <div className="card-heritage p-4 bg-white border-2 border-[#CCE2E5] rounded-2xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-[#616D6E] tracking-wider">Tier 3</span>
            <span className="text-[10px] font-bold text-[#616D6E] bg-[#EFF7F8] px-2 py-0.5 rounded-md">
              {isVerified ? "✓ Verified" : "Optional"}
            </span>
          </div>
          <h3 className="font-extrabold text-xs text-[#262A2B]">Property Ownership</h3>
          <p className="text-[11px] text-[#485051]">JVVNL Bill / Sale Deed</p>
        </div>

        {/* Tier 4: Property Clinic Physical */}
        <div className="card-heritage p-4 bg-white border-2 border-[#CCE2E5] rounded-2xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-[#616D6E] tracking-wider">Tier 4</span>
            <span className="text-[10px] font-bold text-[#51A7B0] bg-[#EAF6F7] px-2 py-0.5 rounded-md border border-[#B8DCE0]">
              ★ Premium
            </span>
          </div>
          <h3 className="font-extrabold text-xs text-[#262A2B]">Property Clinic In-Person Audit</h3>
          <p className="text-[11px] text-[#485051]">Nagpur physical on-site audit</p>
        </div>
      </div>

      {/* ── ALERTS: REJECTION OR REVIEW IN PROGRESS ── */}
      {isRejected && (
        <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-200 text-xs space-y-1.5 text-rose-900">
          <div className="flex items-center gap-2 font-black text-rose-800">
            <AlertTriangle size={16} /> Action Required: Verification Document Rejected
          </div>
          <p className="font-medium leading-relaxed">
            Feedback from Nagpur Moderation Desk: <strong>"{kycData?.kycRejectionReason || "Please upload a clearer image of your government ID."}"</strong>
          </p>
          <p className="text-[11px] text-rose-700">Please re-upload a clear, readable document below to resubmit.</p>
        </div>
      )}

      {isSubmitted && (
        <div className="p-4 rounded-2xl bg-[#EFF7F8] border-2 border-[#51A7B0] text-xs space-y-1 text-[#262A2B]">
          <div className="flex items-center gap-2 font-black text-[#2B6E76]">
            <Clock size={16} className="text-[#51A7B0]" /> KYC Under Review by Nagpur Moderation Desk
          </div>
          <p className="text-[#485051] font-medium leading-relaxed">
            Your verification documents have been safely submitted. Our team in Nagpur is reviewing your details (usually within 2-4 hours). You will receive an instant notification once approved!
          </p>
        </div>
      )}

      {isVerified && (
        <div className="p-5 rounded-3xl bg-[#EAF6F7] border-2 border-[#343434] text-xs space-y-2 text-[#222626]">
          <div className="flex items-center gap-2 font-black text-base text-[#222626]">
            <CheckCircle size={20} className="text-[#343434]" /> You are a Verified Property Clinic Property Owner!
          </div>
          <p className="font-medium leading-relaxed">
            Your identity has been verified by the Nagpur Trust Desk. All your active properties automatically display the <strong>✓ Verified Owner</strong> badge and rank higher in Nagpur search results.
          </p>
        </div>
      )}

      {/* ── KYC SUBMISSION / EDIT FORM ── */}
      {!isVerified && (
        <form onSubmit={handleSubmitKyc} className="card-heritage p-6 sm:p-8 bg-white border-2 border-[#CCE2E5] rounded-3xl shadow-sm space-y-6">
          <div className="border-b border-[#D5E7E9] pb-4">
            <h2 className="text-lg font-black text-[#262A2B] flex items-center gap-2">
              <ShieldCheck size={20} className="text-[#51A7B0]" />
              {isSubmitted ? "Update / Resubmit KYC Documents" : "Submit Government ID for Verification"}
            </h2>
            <p className="text-xs text-[#485051] mt-1">
              Your documents are encrypted and only accessible by authorized Property Clinic Nagpur verification officers.
            </p>
          </div>

          {/* Document Type Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#262A2B]">Select ID Document Type *</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { id: "aadhaar", label: "Aadhaar Card" },
                { id: "passport", label: "Passport" },
                { id: "voter_id", label: "Voter ID" },
                { id: "driving_license", label: "Driving License" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIdType(item.id as any)}
                  className={`p-3 rounded-2xl text-xs font-bold border transition text-center ${
                    idType === item.id
                      ? "bg-[#51A7B0] text-white border-[#51A7B0] shadow-xs"
                      : "bg-[#EFF7F8] text-[#343434] border-[#CCE2E5] hover:bg-[#E2F1F3]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Document ID Number */}
          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              {idType === "aadhaar" ? "Masked Aadhaar (Last 4 digits) *" : "Document ID Number *"}
            </label>
            <input
              type="text"
              required
              maxLength={idType === "aadhaar" ? 4 : 30}
              placeholder={idType === "aadhaar" ? "•••• •••• 1234" : "e.g. Z1234567"}
              value={idNumber}
              onChange={(e) => {
                const val = idType === "aadhaar" ? e.target.value.replace(/\D/g, "").slice(0, 4) : e.target.value;
                setIdNumber(val);
              }}
              className="input-heritage text-xs font-bold uppercase"
            />
          </div>

          {/* Upload Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Front Image */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#262A2B]">
                ID Proof Front Photo * {uploadingFront && <span className="text-[#51A7B0] animate-pulse">(Uploading...)</span>}
              </label>
              <div className="border-2 border-dashed border-[#CCE2E5] hover:border-[#51A7B0] rounded-2xl p-4 bg-[#EFF7F8]/50 text-center space-y-2 transition relative">
                {frontDocUrl ? (
                  <div className="space-y-2">
                    <div className="relative h-32 w-full rounded-xl overflow-hidden bg-slate-100 border border-[#CCE2E5]">
                      <Image src={frontDocUrl} alt="Front Document" fill className="object-cover" />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#343434] font-bold flex items-center gap-1">
                        <CheckCircle size={12} /> Front Uploaded
                      </span>
                      <label className="text-[#51A7B0] font-bold hover:underline cursor-pointer">
                        Change File
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], "front")}
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <label className="cursor-pointer block py-4 space-y-2">
                    <UploadCloud size={28} className="text-[#51A7B0] mx-auto" />
                    <p className="text-xs font-bold text-[#262A2B]">Click to Upload Front Photo</p>
                    <p className="text-[10px] text-[#616D6E]">PNG, JPG, JPEG up to 10MB</p>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], "front")}
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Back Image (Optional) */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#262A2B]">
                ID Proof Back Photo (Optional) {uploadingBack && <span className="text-[#51A7B0] animate-pulse">(Uploading...)</span>}
              </label>
              <div className="border-2 border-dashed border-[#CCE2E5] hover:border-[#51A7B0] rounded-2xl p-4 bg-[#EFF7F8]/50 text-center space-y-2 transition relative">
                {backDocUrl ? (
                  <div className="space-y-2">
                    <div className="relative h-32 w-full rounded-xl overflow-hidden bg-slate-100 border border-[#CCE2E5]">
                      <Image src={backDocUrl} alt="Back Document" fill className="object-cover" />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#343434] font-bold flex items-center gap-1">
                        <CheckCircle size={12} /> Back Uploaded
                      </span>
                      <label className="text-[#51A7B0] font-bold hover:underline cursor-pointer">
                        Change File
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], "back")}
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <label className="cursor-pointer block py-4 space-y-2">
                    <UploadCloud size={28} className="text-[#616D6E] mx-auto" />
                    <p className="text-xs font-bold text-[#262A2B]">Click to Upload Back Photo</p>
                    <p className="text-[10px] text-[#616D6E]">PNG, JPG, JPEG up to 10MB</p>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], "back")}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Property Ownership Bill (Optional) */}
          <div className="space-y-2 pt-2 border-t border-[#D5E7E9]">
            <label className="block text-xs font-bold text-[#262A2B]">
              JVVNL Electricity Bill / Sale Deed (Optional for Property Verification Tier)
            </label>
            <div className="border-2 border-dashed border-[#CCE2E5] hover:border-[#51A7B0] rounded-2xl p-4 bg-[#EFF7F8]/50 text-center space-y-2 transition">
              {ownershipDocUrl ? (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#343434] font-bold flex items-center gap-1.5">
                    <FileText size={16} className="text-[#343434]" /> Electricity Bill / Ownership Proof Attached
                  </span>
                  <label className="text-[#51A7B0] font-bold hover:underline cursor-pointer text-xs">
                    Change Document
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], "ownership")}
                    />
                  </label>
                </div>
              ) : (
                <label className="cursor-pointer block py-3 space-y-1">
                  <FileText size={24} className="text-[#616D6E] mx-auto" />
                  <p className="text-xs font-bold text-[#262A2B]">Attach JVVNL Nagpur Bill or Registry</p>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], "ownership")}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Submit Action */}
          <div className="flex items-center justify-between pt-3 border-t border-[#D5E7E9]">
            <p className="text-[11px] text-[#616D6E] flex items-center gap-1">
              <Lock size={12} /> 256-bit Encrypted Privacy Guarantee
            </p>

            <button
              type="submit"
              disabled={submitting || !frontDocUrl}
              className="btn-terracotta text-xs py-3 px-8 font-black rounded-2xl shadow-lg flex items-center gap-2"
            >
              {submitting ? <RefreshCw size={15} className="animate-spin" /> : <ShieldCheck size={16} />}
              <span>{isSubmitted ? "Resubmit for Review" : "Submit KYC for Verification"}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
