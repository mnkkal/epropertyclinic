"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  UploadCloud,
  Video,
  Trash2,
  Plus,
  CheckCircle2,
  Globe,
  Sparkles,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { NAGPUR_LOCALITIES } from "@/lib/utils";
import {
  ADDRESS_SKIP_REASON_OPTIONS,
  IDENTITY_DOCUMENT_OPTIONS,
  IDENTITY_SKIP_REASON_OPTIONS,
  OWNERSHIP_DOCUMENT_OPTIONS,
  OTHER_DOCUMENT_OPTION_ID,
  OTHER_SKIP_REASON_ID,
  firstVerificationIssue,
  isVerificationDocumentId,
  normaliseVerificationPayload,
} from "@/lib/verification-documents";
import type { Property } from "@/types";

export interface SaleSchemeFaq {
  q: string;
  a: string;
}

export interface SaleSchemeItem {
  id: string;
  slug?: string;
  title: string;
  category: "Flats & Apartments" | "Plots & Layouts" | "Commercial" | "Independent House";
  locality: string;
  address?: string;
  config: string;
  priceLabel: string;
  status: string;
  reraId?: string;
  highlights: string[];
  image: string;
  images?: string[];
  videoUrl?: string;
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
  aeoFaqs?: SaleSchemeFaq[];
  geoHighlights?: string;
}

async function uploadAdminMediaFile(
  file: File,
  kind: "image" | "video",
  adminToken: string | null
): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`/api/upload?type=${kind}`, {
    method: "POST",
    headers: adminToken ? { "x-admin-token": adminToken } : undefined,
    body: fd,
  });
  const data = await res.json();
  if (!res.ok || !data?.url) {
    throw new Error(data?.error || `Failed to upload ${kind}`);
  }
  return data.url as string;
}

/* ───────────────────────────────────────────────────────────────────────────
 * 1. INLINE FULL-PAGE SALE PROPERTY / SCHEME EDITOR (CREATE & EDIT)
 * ─────────────────────────────────────────────────────────────────────────── */
export function SalePropertyEditor({
  initial,
  adminToken,
  onCancel,
  onSaved,
  showToast,
}: {
  initial?: SaleSchemeItem | null;
  adminToken: string | null;
  onCancel: () => void;
  onSaved: (saved: SaleSchemeItem, isEdit: boolean) => void;
  showToast: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
}) {
  const isEdit = Boolean(initial?.id);
  const [saving, setSaving] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [title, setTitle] = useState(initial?.title || "");
  const [category, setCategory] = useState<SaleSchemeItem["category"]>(
    initial?.category || "Flats & Apartments"
  );
  const [locality, setLocality] = useState(initial?.locality || "South Ambazari Road, Nagpur");
  const [address, setAddress] = useState(initial?.address || "");
  const [config, setConfig] = useState(initial?.config || "");
  const [priceLabel, setPriceLabel] = useState(initial?.priceLabel || "");
  const [status, setStatus] = useState(initial?.status || "Ready Possession");
  const [reraId, setReraId] = useState(initial?.reraId || "");
  const [highlights, setHighlights] = useState(
    initial?.highlights?.length ? initial.highlights.join(", ") : "RERA Approved, Clear Title"
  );
  const [description, setDescription] = useState(initial?.description || "");

  const [images, setImages] = useState<string[]>(
    initial?.images?.length ? initial.images : initial?.image ? [initial.image] : []
  );
  const [photoUrlInput, setPhotoUrlInput] = useState("");
  const [videoUrl, setVideoUrl] = useState(initial?.videoUrl || "");

  // SEO / AEO / GEO
  const [slug, setSlug] = useState(initial?.slug || "");
  const [seoTitle, setSeoTitle] = useState(initial?.seoTitle || "");
  const [seoDescription, setSeoDescription] = useState(initial?.seoDescription || "");
  const [geoHighlights, setGeoHighlights] = useState(initial?.geoHighlights || "");
  const [aeoFaqs, setAeoFaqs] = useState<SaleSchemeFaq[]>(
    initial?.aeoFaqs?.length ? initial.aeoFaqs : []
  );

  const handlePhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const uploaded: string[] = [];
      for (const f of Array.from(files)) {
        const url = await uploadAdminMediaFile(f, "image", adminToken);
        uploaded.push(url);
      }
      setImages((prev) => [...prev, ...uploaded]);
      showToast(`Uploaded ${uploaded.length} photo(s)`, "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Photo upload failed", "error");
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleVideoFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploadingVideo(true);
    try {
      const url = await uploadAdminMediaFile(file, "video", adminToken);
      setVideoUrl(url);
      showToast("Video uploaded cleanly!", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Video upload failed", "error");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !locality.trim() || !config.trim() || !priceLabel.trim()) {
      showToast("Please fill Title, Nagpur Locality, Configuration/Size, and Price.", "error");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/sale-schemes", {
        method: isEdit ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { "x-admin-token": adminToken } : {}),
        },
        body: JSON.stringify({
          ...(isEdit ? { id: initial!.id } : {}),
          title: title.trim(),
          category,
          locality: locality.trim(),
          address: address.trim(),
          config: config.trim(),
          priceLabel: priceLabel.trim(),
          status: status.trim(),
          reraId: reraId.trim(),
          highlights,
          description: description.trim(),
          images,
          image: images[0] || "",
          videoUrl: videoUrl.trim(),
          slug: slug.trim(),
          seoTitle: seoTitle.trim(),
          seoDescription: seoDescription.trim(),
          geoHighlights: geoHighlights.trim(),
          aeoFaqs: aeoFaqs.filter((f) => f.q.trim() && f.a.trim()),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.scheme) {
        showToast(
          isEdit ? "Property / Scheme updated!" : "Property / Scheme published live!",
          "success"
        );
        onSaved(data.scheme, isEdit);
      } else {
        showToast(data.error || "Failed to save property", "error");
      }
    } catch {
      showToast("Network error saving property", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border-2 border-[#CCE2E5] p-5 sm:p-8 space-y-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D5E7E9] pb-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-[#51A7B0]">
            Property &amp; Flat Sell · Dedicated Landing Page
          </span>
          <h2 className="text-xl font-black text-[#262A2B]">
            {isEdit ? `Edit: ${initial?.title}` : "Add New Property / Flat for Sell"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="btn-sandstone text-xs py-2 px-4 rounded-xl self-start"
        >
          <ArrowLeft size={14} />
          Back to List
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Core Essential Details */}
        <div className="space-y-4">
          <h3 className="text-sm font-black text-[#262A2B] border-l-4 border-[#51A7B0] pl-2.5">
            1. Essential Property Details (* Required)
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                Project / Property Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ambazari Crest 3 BHK Residences"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="input-heritage text-xs sm:text-sm font-bold py-2.5"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SaleSchemeItem["category"])}
                className="input-heritage text-xs sm:text-sm font-bold py-2.5 bg-white"
              >
                <option value="Flats & Apartments">Flats &amp; Apartments</option>
                <option value="Plots & Layouts">Plots &amp; Layouts</option>
                <option value="Independent House">Independent House</option>
                <option value="Commercial">Commercial</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                Nagpur Locality *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. South Ambazari Road, Nagpur"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="input-heritage text-xs sm:text-sm font-bold py-2.5"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                Starting Price *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. ₹68 Lakhs onwards"
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                className="input-heritage text-xs sm:text-sm font-bold py-2.5"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                Configuration &amp; Area *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 2 & 3 BHK Flats · 1,180 – 1,680 sq.ft."
                value={config}
                onChange={(e) => setConfig(e.target.value)}
                className="input-heritage text-xs sm:text-sm py-2.5"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                Possession Status
              </label>
              <input
                type="text"
                placeholder="Ready Possession / New Scheme / NMRDA + RL"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="input-heritage text-xs sm:text-sm py-2.5"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                Exact Address / Landmark
              </label>
              <input
                type="text"
                placeholder="Block / Plot / Road, Nagpur"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="input-heritage text-xs sm:text-sm py-2.5"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                RERA / NMRDA Approval ID
              </label>
              <input
                type="text"
                placeholder="e.g. MahaRERA P505000..."
                value={reraId}
                onChange={(e) => setReraId(e.target.value)}
                className="input-heritage text-xs sm:text-sm py-2.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Key Highlights (comma-separated)
            </label>
            <input
              type="text"
              placeholder="RERA Approved, Covered Parking, Near Metro"
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              className="input-heritage text-xs sm:text-sm py-2.5"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Property Description
            </label>
            <textarea
              rows={3}
              placeholder="Clear summary of amenities, floor plans, connectivity, and ownership..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input-heritage text-xs sm:text-sm py-2.5 resize-y"
            />
          </div>
        </div>

        {/* Section 2: Photos & Video Upload */}
        <div className="space-y-4 pt-2 border-t border-[#E2EFF1]">
          <h3 className="text-sm font-black text-[#262A2B] border-l-4 border-[#51A7B0] pl-2.5">
            2. Property Photos &amp; Walkthrough Video
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Photo uploader */}
            <div className="p-4 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#262A2B]">Photos ({images.length})</span>
                <label className="px-3 py-1.5 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                  <UploadCloud size={14} />
                  {uploadingPhotos ? "Uploading..." : "Upload Photos"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingPhotos}
                    onChange={(e) => handlePhotoFiles(e.target.files)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  placeholder="Or paste photo URL..."
                  value={photoUrlInput}
                  onChange={(e) => setPhotoUrlInput(e.target.value)}
                  className="input-heritage text-xs py-2 flex-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (photoUrlInput.trim()) {
                      setImages((prev) => [...prev, photoUrlInput.trim()]);
                      setPhotoUrlInput("");
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-[#343434] text-white text-xs font-bold"
                >
                  Add
                </button>
              </div>

              {images.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {images.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative h-20 rounded-xl overflow-hidden border border-[#CCE2E5] bg-white group"
                    >
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-90 hover:opacity-100"
                        title="Remove photo"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Video uploader */}
            <div className="p-4 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#262A2B] flex items-center gap-1.5">
                  <Video size={14} className="text-[#51A7B0]" /> Video Walkthrough
                </span>
                <label className="px-3 py-1.5 rounded-xl bg-[#343434] hover:bg-[#222626] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                  <UploadCloud size={14} />
                  {uploadingVideo ? "Uploading..." : "Upload Video"}
                  <input
                    type="file"
                    accept="video/*"
                    disabled={uploadingVideo}
                    onChange={(e) => handleVideoFile(e.target.files)}
                    className="hidden"
                  />
                </label>
              </div>

              <input
                type="url"
                placeholder="Or paste MP4 / YouTube video URL..."
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="input-heritage text-xs py-2"
              />

              {videoUrl && (
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#CCE2E5] text-xs">
                  <span className="truncate font-semibold text-[#2B6E76] flex-1 pr-2">
                    {videoUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVideoUrl("")}
                    className="text-rose-600 font-bold text-xs"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section 3: SEO, AEO & GEO Optimization */}
        <div className="space-y-4 pt-2 border-t border-[#E2EFF1]">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-[#262A2B] border-l-4 border-[#51A7B0] pl-2.5 flex items-center gap-2">
              <Globe size={15} className="text-[#51A7B0]" />
              3. SEO, AEO &amp; GEO Landing Page Details (Optional — Auto-filled if blank)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                Custom URL Slug (/schemes/...)
              </label>
              <input
                type="text"
                placeholder="e.g. ambazari-crest-3bhk-nagpur"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="input-heritage text-xs py-2.5 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#262A2B] mb-1">
                SEO Meta Title
              </label>
              <input
                type="text"
                placeholder="Custom <title> for Google Search"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                className="input-heritage text-xs py-2.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              SEO Meta Description
            </label>
            <textarea
              rows={2}
              placeholder="Compelling 140–160 character search snippet mentioning Nagpur locality & price..."
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              className="input-heritage text-xs py-2 resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1 flex items-center gap-1.5">
              <MapPin size={13} className="text-[#51A7B0]" />
              GEO Neighborhood &amp; Landmark Context (for AI Search &amp; Maps)
            </label>
            <textarea
              rows={2}
              placeholder="e.g. 5 mins from Ambazari Lake, VNIT Nagpur, Subhash Nagar Metro, PIN 440022..."
              value={geoHighlights}
              onChange={(e) => setGeoHighlights(e.target.value)}
              className="input-heritage text-xs py-2 resize-y"
            />
          </div>

          {/* AEO FAQs */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#262A2B] flex items-center gap-1.5">
                <Sparkles size={13} className="text-[#51A7B0]" />
                AEO FAQs (JSON-LD FAQPage + On-Page Q&amp;A)
              </span>
              <button
                type="button"
                onClick={() => setAeoFaqs((prev) => [...prev, { q: "", a: "" }])}
                className="px-3 py-1 rounded-xl bg-[#EAF6F7] hover:bg-[#D5ECEF] text-[#2B6E76] text-xs font-extrabold border border-[#B8DCE0] inline-flex items-center gap-1"
              >
                <Plus size={13} /> Add FAQ
              </button>
            </div>

            {aeoFaqs.map((faq, idx) => (
              <div
                key={idx}
                className="p-3 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Question (e.g. What is the RERA status?)"
                    value={faq.q}
                    onChange={(e) => {
                      const next = [...aeoFaqs];
                      next[idx] = { ...next[idx], q: e.target.value };
                      setAeoFaqs(next);
                    }}
                    className="input-heritage text-xs py-2 flex-1 font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setAeoFaqs((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Clear direct answer..."
                  value={faq.a}
                  onChange={(e) => {
                    const next = [...aeoFaqs];
                    next[idx] = { ...next[idx], a: e.target.value };
                    setAeoFaqs(next);
                  }}
                  className="input-heritage text-xs py-2"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#D5E7E9]">
          <button
            type="button"
            onClick={onCancel}
            className="btn-sandstone text-xs py-3 px-5 rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploadingPhotos || uploadingVideo}
            className="btn-terracotta text-xs sm:text-sm py-3 px-6 rounded-xl shadow-md disabled:opacity-50"
          >
            {saving ? (
              <>
                <RefreshCw size={15} className="animate-spin" /> Saving...
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                {isEdit ? "Save Changes" : "Publish Property & Landing Page"}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ───────────────────────────────────────────────────────────────────────────
 * 2. INLINE FULL-PAGE RENTAL ROOM / HOME EDITOR (CREATE & EDIT)
 * ─────────────────────────────────────────────────────────────────────────── */
function RentalVerificationField({ identity }: { identity: boolean }) {
  const [choice, setChoice] = useState("");
  const prefix = identity ? "identity" : "address";
  const types = identity ? IDENTITY_DOCUMENT_OPTIONS : OWNERSHIP_DOCUMENT_OPTIONS;
  const reasons = identity ? IDENTITY_SKIP_REASON_OPTIONS : ADDRESS_SKIP_REASON_OPTIONS;
  const isDocument = choice.startsWith("document:");
  const inputClass = "w-full rounded-xl border border-[#CCE2E5] bg-white px-3 py-2 text-sm";

  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-bold text-[#262A2B]">{identity ? "Identity verification" : "Address verification"}</legend>
      <select required aria-label={identity ? "Identity verification choice" : "Address verification choice"} name={`${prefix}Choice`} value={choice} onChange={(event) => setChoice(event.target.value)} className={inputClass}>
        <option value="">Choose a document type or skip reason</option>
        <optgroup label="Use an existing private document">
          {types.map(({ id, label }) => <option key={id} value={`document:${id}`}>{label}</option>)}
        </optgroup>
        <optgroup label="Skip with a reason">
          {reasons.map(({ id, label }) => <option key={id} value={`skip:${id}`}>{label}</option>)}
        </optgroup>
      </select>
      {isDocument && (
        <label className="block space-y-1 text-xs font-bold">
          <span>Owner’s private document reference</span>
          <input required name={`${prefix}DocumentId`} className={inputClass} autoComplete="off" />
        </label>
      )}
      {choice === `document:${OTHER_DOCUMENT_OPTION_ID}` && (
        <label className="block space-y-1 text-xs font-bold">
          <span>Document name</span>
          <input required name={`${prefix}Other`} maxLength={120} className={inputClass} />
        </label>
      )}
      {choice === `skip:${OTHER_SKIP_REASON_ID}` && (
        <label className="block space-y-1 text-xs font-bold">
          <span>Reason details (optional)</span>
          <input name={`${prefix}Other`} maxLength={200} className={inputClass} />
        </label>
      )}
    </fieldset>
  );
}

export function RentalPropertyEditor({
  initial,
  adminToken,
  onCancel,
  onSaved,
  showToast,
}: {
  initial?: Property | null;
  adminToken: string | null;
  onCancel: () => void;
  onSaved: (saved: Property, isEdit: boolean) => void;
  showToast: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
}) {
  const isEdit = Boolean(initial?.id);
  const [saving, setSaving] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [title, setTitle] = useState(initial?.title || "");
  const [propertyType, setPropertyType] = useState<string>(initial?.propertyType || "Single Room");
  const [bhk, setBhk] = useState<string>(initial ? String(initial.bhk ?? 0) : "0");
  const [rent, setRent] = useState<string>(initial ? String(initial.rent || "") : "");
  const [deposit, setDeposit] = useState<string>(initial ? String(initial.deposit ?? "") : "");
  const [locality, setLocality] = useState(initial?.locality || "South Ambazari Road");
  const [pincode, setPincode] = useState(initial?.pincode || "440022");
  const [address, setAddress] = useState(initial?.address || "");
  const [furnishing, setFurnishing] = useState<string>(initial?.furnishing || "Semi-Furnished");
  const [preferredTenants, setPreferredTenants] = useState<string>(
    initial?.preferredTenants || "Any"
  );
  const [landlordName, setLandlordName] = useState(
    initial?.landlordName || "Property Clinic Nagpur"
  );
  const [landlordPhone, setLandlordPhone] = useState(initial?.landlordPhone || "9325586151");
  const [description, setDescription] = useState(initial?.description || "");
  const [images, setImages] = useState<string[]>(initial?.images || []);
  const [photoUrlInput, setPhotoUrlInput] = useState("");
  const [videoUrl, setVideoUrl] = useState(initial?.videoUrl || "");
  const [publishLive, setPublishLive] = useState(
    initial ? initial.status === "approved" : true
  );

  const handlePhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const uploaded: string[] = [];
      for (const f of Array.from(files)) {
        const url = await uploadAdminMediaFile(f, "image", adminToken);
        uploaded.push(url);
      }
      setImages((prev) => [...prev, ...uploaded]);
      showToast(`Uploaded ${uploaded.length} photo(s)`, "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Photo upload failed", "error");
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleVideoFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploadingVideo(true);
    try {
      const url = await uploadAdminMediaFile(file, "video", adminToken);
      setVideoUrl(url);
      showToast("Video uploaded cleanly!", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Video upload failed", "error");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !address.trim() || !rent) {
      showToast("Title, Address, and Monthly Rent are required.", "error");
      return;
    }

    let verification;
    if (!isEdit) {
      const form = new FormData(e.currentTarget as HTMLFormElement);
      const [identityMode, identityChoice] = String(form.get("identityChoice") || "").split(":");
      const [addressMode, addressChoice] = String(form.get("addressChoice") || "").split(":");
      const identityId = String(form.get("identityDocumentId") || "").trim();
      const addressId = String(form.get("addressDocumentId") || "").trim();
      if ((identityMode === "document" && !isVerificationDocumentId(identityId)) ||
          (addressMode === "document" && !isVerificationDocumentId(addressId))) {
        showToast("Enter a valid private document reference.", "error");
        return;
      }
      verification = normaliseVerificationPayload({
        identityDocType: identityMode === "document" ? identityChoice : undefined,
        identityDoc: identityMode === "document" ? { id: identityId } : undefined,
        identityDocOtherName: form.get("identityOther"),
        identitySkipReason: identityMode === "skip" ? identityChoice : undefined,
        identitySkipReasonOther: form.get("identityOther"),
        ownershipDocType: addressMode === "document" ? addressChoice : undefined,
        ownershipDoc: addressMode === "document" ? { id: addressId } : undefined,
        ownershipDocOtherName: form.get("addressOther"),
        addressSkipReason: addressMode === "skip" ? addressChoice : undefined,
        addressSkipReasonOther: form.get("addressOther"),
      });
      const issue = verification ? firstVerificationIssue(verification) : "Complete rental verification.";
      if (issue) {
        showToast(issue, "error");
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        propertyType,
        bhk: Number(bhk),
        bathrooms: initial?.bathrooms || 1,
        carpetArea: initial?.carpetArea || (propertyType === "Single Room" ? 220 : 850),
        rent: Number(rent),
        deposit: Number(deposit || 0),
        locality,
        address: address.trim(),
        pincode: pincode.trim() || "440022",
        city: "Nagpur",
        state: "Maharashtra",
        furnishing,
        preferredTenants,
        landlordName: landlordName.trim() || "Property Clinic Nagpur",
        landlordPhone: landlordPhone.trim() || "9325586151",
        images,
        videoUrl: videoUrl.trim(),
        description: description.trim(),
        status: publishLive ? "approved" : "pending",
        ...(!isEdit && { verification }),
      };

      const res = await fetch(isEdit ? `/api/properties/${initial!.id}` : "/api/properties", {
        method: isEdit ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { "x-admin-token": adminToken } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success && data.property) {
        showToast(
          isEdit ? "Rental property updated!" : "Room / Property for Rent published!",
          "success"
        );
        onSaved(data.property, isEdit);
      } else {
        showToast(data.error || "Failed to save rental property", "error");
      }
    } catch {
      showToast("Network error saving rental property", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border-2 border-[#CCE2E5] p-5 sm:p-8 space-y-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D5E7E9] pb-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-[#51A7B0]">
            Home Rent Service in Nagpur · findhome.epropertyclinic.in
          </span>
          <h2 className="text-xl font-black text-[#262A2B]">
            {isEdit ? `Edit Rental: ${initial?.title}` : "Add New Room / Home for Rent"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="btn-sandstone text-xs py-2 px-4 rounded-xl self-start"
        >
          <ArrowLeft size={14} />
          Back to Rentals
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Rental Listing Title *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Furnished Single Room / 2 BHK Flat near South Ambazari Road"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input-heritage text-xs sm:text-sm font-bold py-2.5"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Property / Room Type *
            </label>
            <select
              value={propertyType}
              onChange={(e) => {
                const pt = e.target.value;
                setPropertyType(pt);
                if (pt === "Single Room" || pt === "PG / Co-living") setBhk("0");
              }}
              className="input-heritage text-xs sm:text-sm font-bold py-2.5 bg-white"
            >
              <option value="Single Room">Single Room</option>
              <option value="Apartment">Flat / Apartment</option>
              <option value="Independent House">Independent House</option>
              <option value="Builder Floor">Builder Floor</option>
              <option value="Studio Apartment">1 RK / Studio</option>
              <option value="PG / Co-living">PG / Co-living</option>
              <option value="Villa">Villa</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">BHK / Unit</label>
            <select
              value={bhk}
              onChange={(e) => setBhk(e.target.value)}
              className="input-heritage text-xs sm:text-sm font-bold py-2.5 bg-white"
            >
              <option value="0">Single Room / PG</option>
              <option value="1">1 BHK</option>
              <option value="2">2 BHK</option>
              <option value="3">3 BHK</option>
              <option value="4">4+ BHK</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Monthly Rent (₹) *
            </label>
            <input
              type="number"
              required
              min={500}
              placeholder="e.g. 12000"
              value={rent}
              onChange={(e) => setRent(e.target.value)}
              className="input-heritage text-xs sm:text-sm font-bold py-2.5"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Security Deposit (₹)
            </label>
            <input
              type="number"
              min={0}
              placeholder="e.g. 24000"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              className="input-heritage text-xs sm:text-sm font-bold py-2.5"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Nagpur Locality *
            </label>
            <select
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className="input-heritage text-xs sm:text-sm font-bold py-2.5 bg-white"
            >
              {NAGPUR_LOCALITIES.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Nagpur PIN Code *
            </label>
            <input
              type="text"
              required
              maxLength={6}
              placeholder="440022"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              className="input-heritage text-xs sm:text-sm font-mono py-2.5"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Full Address *
            </label>
            <input
              type="text"
              required
              placeholder="House / Block No., Street, Nagpur"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="input-heritage text-xs sm:text-sm py-2.5"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">Furnishing</label>
            <select
              value={furnishing}
              onChange={(e) => setFurnishing(e.target.value)}
              className="input-heritage text-xs sm:text-sm font-bold py-2.5 bg-white"
            >
              <option value="Unfurnished">Unfurnished</option>
              <option value="Semi-Furnished">Semi-Furnished</option>
              <option value="Fully Furnished">Fully Furnished</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Preferred Tenants
            </label>
            <select
              value={preferredTenants}
              onChange={(e) => setPreferredTenants(e.target.value)}
              className="input-heritage text-xs sm:text-sm font-bold py-2.5 bg-white"
            >
              <option value="Any">Family / Bachelors / Students</option>
              <option value="Family">Family Only</option>
              <option value="Bachelors">Bachelors / Working</option>
              <option value="Students">Students</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">
              Owner / Contact Name
            </label>
            <input
              type="text"
              value={landlordName}
              onChange={(e) => setLandlordName(e.target.value)}
              className="input-heritage text-xs sm:text-sm py-2.5"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#262A2B] mb-1">Contact Phone</label>
            <input
              type="text"
              value={landlordPhone}
              onChange={(e) => setLandlordPhone(e.target.value)}
              className="input-heritage text-xs sm:text-sm py-2.5"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#262A2B] mb-1">Description</label>
          <textarea
            rows={2}
            placeholder="Room/flat details, nearby colleges/offices, water/electricity info..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input-heritage text-xs sm:text-sm py-2 resize-y"
          />
        </div>

        {/* Photos & Video Upload */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E2EFF1]">
          <div className="p-4 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#262A2B]">Photos ({images.length})</span>
              <label className="px-3 py-1.5 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                <UploadCloud size={14} />
                {uploadingPhotos ? "Uploading..." : "Upload Photos"}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhotos}
                  onChange={(e) => handlePhotoFiles(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                placeholder="Or paste photo URL..."
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                className="input-heritage text-xs py-2 flex-1"
              />
              <button
                type="button"
                onClick={() => {
                  if (photoUrlInput.trim()) {
                    setImages((prev) => [...prev, photoUrlInput.trim()]);
                    setPhotoUrlInput("");
                  }
                }}
                className="px-3 py-2 rounded-xl bg-[#343434] text-white text-xs font-bold"
              >
                Add
              </button>
            </div>
            {images.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative h-20 rounded-xl overflow-hidden border border-[#CCE2E5] bg-white"
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#262A2B] flex items-center gap-1.5">
                <Video size={14} className="text-[#51A7B0]" /> Video Walkthrough
              </span>
              <label className="px-3 py-1.5 rounded-xl bg-[#343434] hover:bg-[#222626] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                <UploadCloud size={14} />
                {uploadingVideo ? "Uploading..." : "Upload Video"}
                <input
                  type="file"
                  accept="video/*"
                  disabled={uploadingVideo}
                  onChange={(e) => handleVideoFile(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="url"
              placeholder="Or paste MP4 / YouTube URL..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              className="input-heritage text-xs py-2"
            />
            {videoUrl && (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#CCE2E5] text-xs">
                <span className="truncate font-semibold text-[#2B6E76] flex-1 pr-2">
                  {videoUrl}
                </span>
                <button
                  type="button"
                  onClick={() => setVideoUrl("")}
                  className="text-rose-600 font-bold text-xs"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        </div>

        {!isEdit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <RentalVerificationField identity />
            <RentalVerificationField identity={false} />
          </div>
        )}

        <label className="flex items-center gap-2 text-xs font-bold text-[#262A2B] cursor-pointer">
          <input
            type="checkbox"
            checked={publishLive}
            onChange={(e) => setPublishLive(e.target.checked)}
            className="w-4 h-4 accent-[#51A7B0]"
          />
          <span>Publish live immediately on findhome portal</span>
        </label>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#D5E7E9]">
          <button
            type="button"
            onClick={onCancel}
            className="btn-sandstone text-xs py-3 px-5 rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploadingPhotos || uploadingVideo}
            className="btn-royal-green text-xs sm:text-sm py-3 px-6 rounded-xl shadow-md disabled:opacity-50"
          >
            {saving ? (
              <>
                <RefreshCw size={15} className="animate-spin" /> Saving...
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                {isEdit ? "Save Rental Changes" : "Publish Room / Rental"}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
