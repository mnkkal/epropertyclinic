"use client";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Building, RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import VassgoLogo from "@/components/VassgoLogo";
import { publishNeedHelpContext } from "@/lib/need-help-context";
import { compressImage, readVideoDurationSeconds } from "@/lib/image-compression";
import { uploadPropertyPhoto, uploadPropertyVideo } from "@/lib/client-upload";
import ListingStep1Address from "@/components/listing/ListingStep1Address";
import ListingStep2Details from "@/components/listing/ListingStep2Details";
import ListingStep3Rent from "@/components/listing/ListingStep3Rent";
import ListingStep4Photos from "@/components/listing/ListingStep4Photos";
import ListingStep5Trust from "@/components/listing/ListingStep5Trust";
import {
  ListingStep6Review,
  ListingSubmittedScreen,
} from "@/components/listing/ListingStep6ReviewAndSubmitted";
import {
  INITIAL_LISTING_FORM,
  formatEffectiveCallDays,
  formatEffectiveContactRange,
  formatFloorDisplay,
  isBedroomLockedType,
  validateStep1Address,
  validateStep2Details,
  validateStep3Rent,
  type ListingFormState,
  type UploadingPhotoItem,
  type VideoUploadState,
} from "@/components/listing/listing-form-types";

const DRAFT_STORAGE_KEY = "pc_listing_draft_v2";
const MAX_PHOTOS = 15;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 120;

const STEP_META: Record<number, { name: string; nextName: string; ctaLabel: string }> = {
  1: { name: "Address", nextName: "Details", ctaLabel: "Details" },
  2: { name: "Details", nextName: "Rent", ctaLabel: "Rent" },
  3: { name: "Rent", nextName: "Photos", ctaLabel: "Photos" },
  4: { name: "Photos", nextName: "Trust", ctaLabel: "Trust" },
  5: { name: "Trust", nextName: "Review", ctaLabel: "Continue" },
  6: { name: "Review", nextName: "", ctaLabel: "Submit for Review" },
};

export default function NewListingPage() {
  const { user } = useAuth();
  const [hydrated, setHydrated] = useState(false);

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [trustPage, setTrustPage] = useState<1 | 2>(1);
  const [form, setForm] = useState<ListingFormState>(INITIAL_LISTING_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Media background queue state
  const [photoItems, setPhotoItems] = useState<UploadingPhotoItem[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [videoState, setVideoState] = useState<VideoUploadState>({
    status: "idle",
    progress: 0,
    url: "",
    durationSec: 0,
  });
  const [videoError, setVideoError] = useState<string | null>(null);

  // Cloud auto-save state
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error">("saved");
  const draftLoadedRef = useRef(false);
  const dirtyRef = useRef(false);
  const latestPayloadRef = useRef<{
    step: number;
    trustPage: number;
    form: ListingFormState;
    videoState: VideoUploadState;
    updatedAt: number;
  }>({
    step: 1,
    trustPage: 1,
    form: INITIAL_LISTING_FORM,
    videoState: { status: "idle", progress: 0, url: "", durationSec: 0 },
    updatedAt: 0,
  });

  // Modals / Edit from review / Submission
  const [tellUsWhyOpen, setTellUsWhyOpen] = useState(false);
  const [permissionModalOpen, setPermissionModalOpen] = useState(false);
  useBodyScrollLock(permissionModalOpen || tellUsWhyOpen);

  const [editingFromReview, setEditingFromReview] = useState(false);
  const editSnapshotRef = useRef<{
    form: ListingFormState;
    photoItems: UploadingPhotoItem[];
  } | null>(null);

  const [declarationError, setDeclarationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedPropertyId, setSubmittedPropertyId] = useState<string | null>(null);

  const [darkToast, setDarkToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});
  const declRef = useRef<HTMLDivElement | null>(null);

  const activeUploadsRef = useRef(0);
  const pendingPhotoQueueRef = useRef<string[]>([]);
  const photoItemsRef = useRef<UploadingPhotoItem[]>([]);
  photoItemsRef.current = photoItems;

  const videoStateRef = useRef<VideoUploadState>(videoState);
  videoStateRef.current = videoState;

  const showToast = useCallback((msg: string) => {
    setDarkToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setDarkToast(null), 4000);
  }, []);

  // Keep form.images synced with done photoItems in order
  useEffect(() => {
    const urls = photoItems
      .filter((p) => p.status === "done" && p.uploadedUrl)
      .map((p) => p.uploadedUrl as string);
    setForm((prev) => {
      if (
        prev.images.length === urls.length &&
        prev.images.every((u, i) => u === urls[i])
      ) {
        return prev;
      }
      return { ...prev, images: urls };
    });
  }, [photoItems]);

  useEffect(() => {
    setHydrated(true);
  }, []);

  // Property Clinic Permission Request Modal (approved, Property Clinic-11 page 4)
  useEffect(() => {
    if (!hydrated) return;
    const asked = localStorage.getItem("pc_permissions_asked");
    if (!asked) {
      if (typeof navigator !== "undefined" && navigator.permissions?.query) {
        Promise.all([
          navigator.permissions.query({ name: "geolocation" as PermissionName }).catch(() => null),
          navigator.permissions.query({ name: "camera" as PermissionName }).catch(() => null),
          navigator.permissions.query({ name: "microphone" as PermissionName }).catch(() => null),
        ])
          .then(([geo, cam, mic]) => {
            if (geo?.state === "granted" && cam?.state === "granted" && mic?.state === "granted") {
              localStorage.setItem("pc_permissions_asked", "true");
            } else {
              setPermissionModalOpen(true);
            }
          })
          .catch(() => {
            setPermissionModalOpen(true);
          });
      } else {
        setPermissionModalOpen(true);
      }
    }
  }, [hydrated]);

  const handleAllowPermissions = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch {
      // ignore
    }
    try {
      if (typeof navigator !== "undefined" && navigator.geolocation?.getCurrentPosition) {
        navigator.geolocation.getCurrentPosition(() => {}, () => {}, { timeout: 10000 });
      }
    } catch {
      // ignore
    }
    localStorage.setItem("pc_permissions_asked", "true");
    setPermissionModalOpen(false);
  };

  const handleNotNowPermissions = () => {
    localStorage.setItem("pc_permissions_asked", "true");
    setPermissionModalOpen(false);
  };

  // Publish NeedHelp context
  useEffect(() => {
    const stepNames: Record<number, string> = {
      1: "Address",
      2: "Details",
      3: "Rent",
      4: "Photos",
      5: "Trust",
      6: "Review",
    };
    const draftSummary = form.locality
      ? `Draft · ${form.bhk ? `${form.bhk} BHK ` : ""}${form.propertyType || "Property"} · ${form.locality}`
      : undefined;
    publishNeedHelpContext({
      screen: submittedPropertyId ? "listing_hidden" : "listing_step",
      askedFrom: `${step}/6 · ${stepNames[step] || "Listing"}`,
      draftListingSummary: draftSummary,
    });
    return () => publishNeedHelpContext(null);
  }, [step, form.locality, form.bhk, form.propertyType, submittedPropertyId]);

  // Restore draft on mount (phone localStorage vs server copy; newer wins)
  useEffect(() => {
    if (!hydrated || !user || draftLoadedRef.current) return;
    draftLoadedRef.current = true;

    let localDraft: {
      step?: number;
      trustPage?: number;
      form?: Partial<ListingFormState>;
      videoState?: Partial<VideoUploadState>;
      updatedAt?: number;
    } | null = null;

    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) localDraft = JSON.parse(raw);
    } catch {
      localDraft = null;
    }

    const userToken = typeof window !== "undefined" ? localStorage.getItem("pc_user_token") : null;
    const draftUrl = user?.phone ? `/api/listing-draft?phone=${encodeURIComponent(user.phone)}` : "/api/listing-draft";
    fetch(draftUrl, {
      headers: userToken ? { "x-user-token": userToken } : {},
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((serverRes) => {
        const serverDraft = serverRes?.draft || null;
        const localTs = Number(localDraft?.updatedAt || 0);
        const serverTs = Number(serverDraft?.updatedAt || 0);

        const chosen =
          localTs >= serverTs && localDraft?.form
            ? localDraft
            : serverDraft?.form
            ? serverDraft
            : localDraft;

        if (chosen?.form) {
          const mergedForm: ListingFormState = {
            ...INITIAL_LISTING_FORM,
            ...chosen.form,
          };
          setForm(mergedForm);
          if (chosen.step && chosen.step >= 1 && chosen.step <= 6) {
            setStep(chosen.step as 1 | 2 | 3 | 4 | 5 | 6);
          }
          if (chosen.trustPage === 1 || chosen.trustPage === 2) {
            setTrustPage(chosen.trustPage);
          }
          if (Array.isArray(mergedForm.images) && mergedForm.images.length > 0) {
            setPhotoItems(
              mergedForm.images.map((url, idx) => ({
                localId: `restored_${idx}_${Date.now()}`,
                previewUrl: url,
                uploadedUrl: url,
                progress: 100,
                status: "done",
              }))
            );
          }
          if (chosen.videoState?.url) {
            setVideoState({
              status: "done",
              progress: 100,
              url: chosen.videoState.url,
              posterUrl: chosen.videoState.posterUrl,
              durationSec: chosen.videoState.durationSec || 0,
              previewUrl: chosen.videoState.url,
            });
          }
          // If phone copy is newer than server copy, sync immediately
          if (localTs > serverTs) {
            dirtyRef.current = true;
          }
        }
      })
      .catch(() => {
        if (localDraft?.form) {
          setForm({ ...INITIAL_LISTING_FORM, ...localDraft.form });
        }
      });
  }, [hydrated, user]);

  // Save draft to localStorage immediately & debounce server sync
  const flushServerSave = useCallback(async () => {
    if (!user || !draftLoadedRef.current || submittedPropertyId) return;
    setSaveStatus("saving");
    try {
      const payload = latestPayloadRef.current;
      const userToken = typeof window !== "undefined" ? localStorage.getItem("pc_user_token") : null;
      const res = await fetch("/api/listing-draft", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(userToken ? { "x-user-token": userToken } : {}),
        },
        credentials: "include",
        keepalive: true,
        body: JSON.stringify({ ...payload, phone: user.phone }),
      });
      if (!res.ok) throw new Error("Draft save failed");
      dirtyRef.current = false;
      setSaveStatus("saved");
    } catch {
      dirtyRef.current = true;
      setSaveStatus("error");
    }
  }, [user, submittedPropertyId]);

  useEffect(() => {
    if (!draftLoadedRef.current || !user || submittedPropertyId) return;
    const updatedAt = Date.now();
    const snapshot = {
      step,
      trustPage,
      form,
      videoState: {
        status: videoState.status,
        progress: videoState.progress,
        url: videoState.url,
        posterUrl: videoState.posterUrl,
        durationSec: videoState.durationSec,
      },
      updatedAt,
    };
    latestPayloadRef.current = snapshot;
    dirtyRef.current = true;

    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }

    const timer = setTimeout(() => {
      flushServerSave();
    }, 1000);

    return () => clearTimeout(timer);
  }, [form, step, trustPage, videoState.url, videoState.status, user, submittedPropertyId, flushServerSave]);

  // Retry every 10s if offline/error + flush on pagehide / visibilitychange / online
  useEffect(() => {
    const retryInterval = setInterval(() => {
      if (dirtyRef.current && user && !submittedPropertyId) {
        flushServerSave();
      }
    }, 10_000);

    const handleOnline = () => {
      if (dirtyRef.current && user && !submittedPropertyId) {
        flushServerSave();
      }
    };

    const handleVisibilityOrHide = () => {
      if (document.visibilityState === "hidden" && dirtyRef.current && user && !submittedPropertyId) {
        flushServerSave();
      }
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibilityOrHide);
    window.addEventListener("pagehide", handleVisibilityOrHide);

    return () => {
      clearInterval(retryInterval);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibilityOrHide);
      window.removeEventListener("pagehide", handleVisibilityOrHide);
    };
  }, [user, submittedPropertyId, flushServerSave]);

  const updateField = <K extends keyof ListingFormState>(
    key: K,
    val: ListingFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const patchForm = (patch: Partial<ListingFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  };

  // Concurrent Photo Queue (2 at a time — compresses and uploads asynchronously so UI & scroll stay 60fps)
  const pumpPhotoQueue = useCallback(() => {
    while (activeUploadsRef.current < 2 && pendingPhotoQueueRef.current.length > 0) {
      const nextId = pendingPhotoQueueRef.current.shift();
      if (!nextId) break;
      const target = photoItemsRef.current.find((p) => p.localId === nextId);
      if (!target || !target.file) continue;

      activeUploadsRef.current += 1;
      const rawFile = target.file;

      (async () => {
        const compressed = await compressImage(rawFile, {
          maxDimension: 1600,
          quality: 0.8,
          maxSizeBytes: 450 * 1024,
          format: "auto",
          strictVerify: true,
        });
        return uploadPropertyPhoto(compressed, (pct) => {
          setPhotoItems((prev) =>
            prev.map((p) => (p.localId === nextId ? { ...p, progress: Math.max(5, pct) } : p))
          );
        });
      })()
        .then((url) => {
          setPhotoItems((prev) =>
            prev.map((p) =>
              p.localId === nextId
                ? { ...p, status: "done", progress: 100, uploadedUrl: url, errorMsg: undefined }
                : p
            )
          );
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : "Didn't upload";
          setPhotoItems((prev) =>
            prev.map((p) =>
              p.localId === nextId
                ? {
                    ...p,
                    status: "error",
                    errorMsg: msg,
                  }
                : p
            )
          );
        })
        .finally(() => {
          activeUploadsRef.current = Math.max(0, activeUploadsRef.current - 1);
          pumpPhotoQueue();
        });
    }
  }, []);

  const handlePickPhotos = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setPhotoError(null);

    const remainingSlots = MAX_PHOTOS - photoItemsRef.current.length;
    if (remainingSlots <= 0) {
      setPhotoError("Up to 15 photos allowed.");
      return;
    }

    const picked = Array.from(fileList).slice(0, remainingSlots);
    const newlyAdded: UploadingPhotoItem[] = [];

    for (const raw of picked) {
      const looksLikeImage =
        raw.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(raw.name);
      if (!looksLikeImage || raw.type.includes("svg")) {
        setPhotoError("This file is not a photo.");
        continue;
      }
      const localId = `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const previewUrl = URL.createObjectURL(raw);
      newlyAdded.push({
        localId,
        previewUrl,
        progress: 2,
        status: "uploading",
        file: raw,
      });
    }

    if (newlyAdded.length > 0) {
      setPhotoItems((prev) => [...prev, ...newlyAdded]);
      for (const item of newlyAdded) {
        pendingPhotoQueueRef.current.push(item.localId);
      }
      setTimeout(() => pumpPhotoQueue(), 10);
    }
  };

  const handleRetryPhoto = (localId: string) => {
    setPhotoItems((prev) =>
      prev.map((p) =>
        p.localId === localId ? { ...p, status: "uploading", progress: 5, errorMsg: undefined } : p
      )
    );
    pendingPhotoQueueRef.current.push(localId);
    setTimeout(() => pumpPhotoQueue(), 10);
  };

  const handleDeletePhoto = (localId: string) => {
    setPhotoItems((prev) => prev.filter((p) => p.localId !== localId));
    setPhotoError(null);
  };

  const handleMakeCover = (localId: string) => {
    setPhotoItems((prev) => {
      const idx = prev.findIndex((p) => p.localId === localId);
      if (idx <= 0) return prev;
      const copy = [...prev];
      const [chosen] = copy.splice(idx, 1);
      copy.unshift(chosen);
      return copy;
    });
  };

  const handleMovePhoto = (fromIdx: number, toIdx: number) => {
    setPhotoItems((prev) => {
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length ||
        fromIdx === toIdx
      ) {
        return prev;
      }
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      return copy;
    });
  };

  const handlePickVideo = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setVideoError(null);

    const looksLikeVideo =
      file.type.startsWith("video/") || /\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name);
    if (!looksLikeVideo) {
      setVideoError("Please choose a valid MP4, MOV, or WebM video.");
      return;
    }

    if (file.size > MAX_VIDEO_BYTES) {
      setVideoError("Video is too big. Please keep it under 100 MB.");
      return;
    }

    let durationSec = 0;
    try {
      durationSec = await readVideoDurationSeconds(file);
    } catch {
      // Allow upload even if browser cannot decode video metadata locally (e.g., HEVC .mov on desktop)
      durationSec = 0;
    }

    if (durationSec > MAX_VIDEO_SECONDS) {
      setVideoError("Video is too long. Maximum duration is 2 minutes.");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setVideoState({
      status: "uploading",
      progress: 3,
      url: "",
      durationSec,
      previewUrl,
    });

    uploadPropertyVideo(file, (pct) => {
      setVideoState((prev) => ({ ...prev, progress: pct }));
    })
      .then((res) => {
        setVideoState((prev) => ({
          ...prev,
          status: "done",
          progress: 100,
          url: res.url,
          posterUrl: res.posterUrl,
        }));
      })
      .catch((err) => {
        setVideoError(
          err instanceof Error && err.message ? err.message : "Didn't upload. Please try again."
        );
        setVideoState({
          status: "error",
          progress: 0,
          url: "",
          durationSec: 0,
        });
      });
  };

  const scrollToFirstError = (errMap: Record<string, string>, order: string[]) => {
    for (const key of order) {
      if (errMap[key]) {
        const el = fieldRefs.current[key];
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }
    }
  };

  const validateCurrentStep = (): boolean => {
    if (step === 1) {
      const errs = validateStep1Address(form);
      setErrors(errs);
      if (Object.keys(errs).length > 0) {
        scrollToFirstError(errs, [
          "locality",
          "pincode",
          "houseNumber",
          "buildingAddress",
          "landmark",
        ]);
        return false;
      }
      return true;
    }

    if (step === 2) {
      const errs = validateStep2Details(form);
      setErrors(errs);
      if (Object.keys(errs).length > 0) {
        scrollToFirstError(errs, [
          "propertyType",
          "bhk",
          "bathrooms",
          "carpetArea",
          "furnishing",
          "totalFloors",
          "floorSelections",
          "facing",
          "parking",
          "tenants",
        ]);
        return false;
      }
      return true;
    }

    if (step === 3) {
      const errs = validateStep3Rent(form);
      setErrors(errs);
      if (Object.keys(errs).length > 0) {
        scrollToFirstError(errs, [
          "rent",
          "deposit",
          "maintenance",
          "maintenanceAmount",
          "electricity",
          "electricityRate",
          "electricityFixedAmount",
          "water",
          "waterFixedAmount",
          "availableFrom",
          "availableFromDate",
          "callTime",
          "callDays",
        ]);
        return false;
      }
      return true;
    }

    if (step === 4) {
      const readyOrUploading = photoItems.filter(
        (p) => p.status === "done" || p.status === "uploading"
      );
      if (readyOrUploading.length === 0) {
        setPhotoError("Please upload at least 1 authentic property photo.");
        return false;
      }
      setPhotoError(null);
      return true;
    }

    return true;
  };

  const handleSubmitFinal = async () => {
    if (!form.agreementChecked || !form.termsPolicyChecked) {
      setDeclarationError("Please tick both boxes to submit");
      declRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setDeclarationError(null);
    setSubmitError(null);
    setSubmitting(true);

    // Wait up to 45s if background photo/video uploads are still running
    const waitStart = Date.now();
    while (
      (photoItemsRef.current.some((p) => p.status === "uploading") ||
        videoStateRef.current.status === "uploading") &&
      Date.now() - waitStart < 45_000
    ) {
      await new Promise((r) => setTimeout(r, 350));
    }

    const doneImages = photoItemsRef.current
      .filter((p) => p.status === "done" && p.uploadedUrl)
      .map((p) => p.uploadedUrl as string);

    if (doneImages.length === 0) {
      setSubmitError("Please upload at least 1 authentic property photo.");
      setSubmitting(false);
      return;
    }

    const locked = isBedroomLockedType(form.propertyType);
    const bhkNum = locked ? 1 : form.bhk || 1;
    const bhkLabelText = locked ? form.propertyType : `${bhkNum} BHK`;
    const title = locked
      ? `${form.propertyType} for rent in ${form.locality}`
      : `${bhkNum} BHK ${
          form.propertyType === "Apartment" ? "Flat" : form.propertyType
        } for rent in ${form.locality}`;

    const rentNum = parseInt(form.rent || "0", 10);
    let depositAmountNum = 0;
    if (form.depositType === "1 month") depositAmountNum = rentNum;
    else if (form.depositType === "2 months") depositAmountNum = rentNum * 2;
    else if (form.depositType === "Custom") depositAmountNum = parseInt(form.depositAmount || "0", 10);

    const maintenanceNum =
      form.maintenanceType === "Extra" ? parseInt(form.maintenanceAmount || "0", 10) : 0;

    let electricityString = form.electricityType;
    if (form.electricityType === "Sub-meter" && form.electricityRate) {
      electricityString = `Sub-meter (₹${form.electricityRate}/unit)`;
    } else if (form.electricityType === "Fixed monthly" && form.electricityFixedAmount) {
      electricityString = `Fixed monthly (₹${form.electricityFixedAmount})`;
    }

    let waterString = form.waterType;
    if (form.waterType === "Fixed monthly" && form.waterFixedAmount) {
      waterString = `Fixed monthly (₹${form.waterFixedAmount})`;
    }

    const availableIso =
      form.availableFromType === "Pick a date" && form.availableFromDate
        ? form.availableFromDate
        : new Date().toISOString().split("T")[0];

    const callRange = formatEffectiveContactRange(form);
    const callDaysLabel = formatEffectiveCallDays(form);

    const fullBuildingAddress = form.buildingAddress.trim().startsWith(form.houseNumber.trim())
      ? form.buildingAddress.trim()
      : `${form.houseNumber.trim()}, ${form.buildingAddress.trim()}`;

    const facingVal = form.facing === "Don't know" ? "" : form.facing;
    const floorPrimary = form.floorSelections[0] ?? 0;
    const computedFloorLabel = formatFloorDisplay(form.floorSelections, form.totalFloors);

    const idIsOther = form.idDocType.startsWith("Other ");
    const addrIsOther = form.addressDocType.startsWith("Other ");

    try {
      const userToken = typeof window !== "undefined" ? localStorage.getItem("pc_user_token") : null;
      const res = await fetch("/api/properties", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(userToken ? { "x-user-token": userToken } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          title,
          propertyType: form.propertyType,
          city: "Nagpur",
          locality: form.locality,
          pincode: form.pincode,
          address: fullBuildingAddress,
          landmark: form.landmark.trim(),
          bhk: bhkNum,
          bhkLabel: bhkLabelText,
          bathrooms: form.bathrooms || 1,
          balconies: form.balconies ?? 0,
          carpetArea: parseInt(form.carpetArea || "0", 10),
          areaUnit: form.areaUnit,
          furnishing: form.furnishing,
          amenities: form.amenities,
          floor: floorPrimary,
          floorLabel: computedFloorLabel,
          totalFloors: parseInt(form.totalFloors || "0", 10),
          facing: facingVal,
          parking: form.parking,
          preferredTenants: form.tenants.join(", "),
          rent: rentNum,
          deposit: depositAmountNum,
          negotiable: form.negotiable,
          maintenanceCharges: maintenanceNum,
          waterCharges: waterString,
          electricityCharges: electricityString,
          availableFrom: availableIso,
          contactHoursStart: callRange.start,
          contactHoursEnd: callRange.end,
          contactDays: callDaysLabel,
          description: form.description.trim(),
          images: doneImages,
          videoUrl: videoStateRef.current.status === "done" ? videoStateRef.current.url : undefined,
          videoPoster:
            videoStateRef.current.status === "done" ? videoStateRef.current.posterUrl : undefined,
          videoDuration:
            videoStateRef.current.status === "done" ? videoStateRef.current.durationSec : undefined,
          lat: form.latitude ?? undefined,
          lng: form.longitude ?? undefined,
          landlordName: user?.name || "Owner",
          landlordPhone: user?.phone || "",
          landlordEmail: user?.email || undefined,
          verification: {
            identityDocType: idIsOther ? "other" : form.idDocType || undefined,
            identityDocOtherName: idIsOther ? form.idOtherName.trim() : undefined,
            identityDoc: form.idDocRef || undefined,
            identitySkipReason: form.idDocRef ? undefined : form.idSkipReason,
            ownershipDocType: addrIsOther ? "other" : form.addressDocType || undefined,
            ownershipDocOtherName: addrIsOther ? form.addressOtherName.trim() : undefined,
            ownershipDoc: form.addressDocRef || undefined,
            addressSkipReason: form.addressDocRef ? undefined : form.proofSkipReason,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.property?.id) {
        setSubmitError(data.error || "Could not submit listing. Please try again.");
        setSubmitting(false);
        return;
      }

      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setSubmittedPropertyId(data.property.id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setSubmitError("Network error while submitting. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrimaryNext = () => {
    if (step === 6) {
      handleSubmitFinal();
      return;
    }

    if (editingFromReview) {
      if (step <= 4 && !validateCurrentStep()) return;
      if (step === 5) {
        if (trustPage === 1 && !form.idDocRef) {
          setTellUsWhyOpen(true);
          return;
        }
        if (trustPage === 1 && form.idDocRef) {
          setTrustPage(2);
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        if (trustPage === 2 && !form.addressDocRef) {
          setTellUsWhyOpen(true);
          return;
        }
      }
      setEditingFromReview(false);
      editSnapshotRef.current = null;
      setStep(6);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (step === 5) {
      if (trustPage === 1) {
        if (!form.idDocRef) {
          setTellUsWhyOpen(true);
          return;
        }
        setTrustPage(2);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (!form.addressDocRef) {
        setTellUsWhyOpen(true);
        return;
      }
      setStep(6);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!validateCurrentStep()) return;
    setStep((s) => Math.min(6, s + 1) as 1 | 2 | 3 | 4 | 5 | 6);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBack = () => {
    if (editingFromReview) {
      if (editSnapshotRef.current) {
        setForm(editSnapshotRef.current.form);
        setPhotoItems(editSnapshotRef.current.photoItems);
      }
      setEditingFromReview(false);
      editSnapshotRef.current = null;
      setErrors({});
      setPhotoError(null);
      setStep(6);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (step === 5 && trustPage === 2) {
      setTrustPage(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (step > 1) {
      setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4 | 5 | 6);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleEditSectionFromReview = (targetStep: 1 | 2 | 3 | 4 | 5, subTrustPage: 1 | 2 = 1) => {
    editSnapshotRef.current = {
      form: { ...form },
      photoItems: [...photoItems],
    };
    setErrors({});
    setPhotoError(null);
    setEditingFromReview(true);
    setStep(targetStep);
    if (targetStep === 5) setTrustPage(subTrustPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Submitted Confirmation Screen
  if (submittedPropertyId) {
    const firstName = (user?.name || "Owner").trim().split(/\s+/)[0];
    return <ListingSubmittedScreen firstName={firstName} listingId={submittedPropertyId} />;
  }

  // Unauthenticated gate
  if (hydrated && !user) {
    return (
      <div className="min-h-screen bg-[#F5FAFB] px-4 py-16 flex items-center justify-center vassgo-jakarta font-sans">
        <div className="w-full max-w-[390px] bg-white rounded-[24px] p-7 border border-[#CCE2E5] shadow-xl text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center mx-auto border border-[#B8DCE0]">
            <Building size={32} />
          </div>
          <h1 className="text-[22px] font-extrabold text-[#262A2B]">Sign in to Post Property</h1>
          <p className="text-[14px] text-[#485051]">
            Create an owner account to list your verified home with zero brokerage.
          </p>
          <div className="space-y-2.5 pt-1">
            <Link
              href="/signup?role=landlord"
              className="w-full h-[52px] rounded-[16px] bg-[#51A7B0] text-white text-[15px] font-extrabold flex items-center justify-center"
            >
              Create Free Owner Account
            </Link>
            <Link
              href="/login"
              className="w-full h-[52px] rounded-[16px] bg-white border-2 border-[#CCE2E5] text-[#262A2B] text-[15px] font-bold flex items-center justify-center"
            >
              Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const meta = STEP_META[step];
  const rightStepText = editingFromReview
    ? "Editing from Review"
    : step === 6
    ? "Last step"
    : step === 5
    ? trustPage === 1
      ? "Next: Address proof ›"
      : "Next: Review ›"
    : `Next: ${meta.nextName} ›`;

  return (
    <div className="min-h-screen bg-[#F5FAFB] text-[#262A2B] vassgo-jakarta">
      <div className="max-w-[430px] mx-auto px-4 pt-3 pb-[112px]">
        {/* ── 1. HEADER ── */}
        <header className="grid grid-cols-3 items-center h-[42px]">
          <Link
            href="/"
            onClick={() => {
              if (dirtyRef.current) flushServerSave();
            }}
            className="justify-self-start inline-flex items-center gap-0.5 text-[15px] font-bold text-[#485051]"
          >
            <img src="/ui-icons/04/icon-chevron-left-home-18.svg" alt="" width={18} height={18} />
            <span>Home</span>
          </Link>

          <div className="justify-self-center pointer-events-none select-none">
            <VassgoLogo size="navbar" variant="full" />
          </div>

          <span
            className={`justify-self-end inline-flex items-center gap-1 h-[30px] px-2.5 rounded-[15px] border text-[13px] font-extrabold select-none ${
              saveStatus === "saved"
                ? "bg-[#EAF6F7] border-[#9FD0B4] text-[#343434]"
                : saveStatus === "saving"
                ? "bg-[#FFF4D6] border-[#EDD08F] text-[#6E3F05]"
                : "bg-[#FDECEA] border-[#F2B8B5] text-[#B3261E]"
            }`}
          >
            <img
              src={
                saveStatus === "saved"
                  ? "/ui-icons/04/icon-cloud-saved-15.svg"
                  : saveStatus === "saving"
                  ? "/ui-icons/04/icon-cloud-saving-15.svg"
                  : "/ui-icons/04/icon-cloud-not-saved-15.svg"
              }
              alt=""
              width={15}
              height={15}
            />
            <span>
              {saveStatus === "saved" ? "Saved" : saveStatus === "saving" ? "Saving…" : "Not saved"}
            </span>
          </span>
        </header>

        {/* Continuous Progress Bar */}
        <div className="mt-2.5 w-full h-[5px] rounded-[3px] bg-[#E9DCCB] overflow-hidden">
          <div
            className="h-full rounded-[3px] transition-all duration-300"
            style={{
              width: `${(step / 6) * 100}%`,
              background: "linear-gradient(90deg, #51A7B0 0%, #343434 100%)",
            }}
          />
        </div>

        {/* Step line */}
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[12.5px] font-bold text-[#2B6E76]">
            {step}/6 · {meta.name}
          </span>
          <span className="text-[12.5px] font-semibold text-[#7A6155]">{rightStepText}</span>
        </div>

        {/* ── 2. STEP TITLE ── */}
        <div className="mt-[14px] mb-[14px]">
          {step === 1 && (
            <h1 className="text-[24px] leading-[30px] font-extrabold text-[#262A2B]">
              📍 Where is your property?
            </h1>
          )}
          {step === 2 && (
            <h1 className="text-[24px] leading-[30px] font-extrabold text-[#262A2B]">
              🏠 Tell us about your home
            </h1>
          )}
          {step === 3 && (
            <h1 className="text-[24px] leading-[30px] font-extrabold text-[#262A2B]">
              🏷️ Rent and charges
            </h1>
          )}
          {step === 4 && (
            <h1 className="flex items-center gap-2 text-[26px] leading-[30px] font-extrabold text-[#262A2B]">
              <span className="relative w-[54px] h-[52px] shrink-0 select-none">
                <span className="absolute left-0 top-0 text-[15px] leading-none">✨</span>
                <span className="absolute left-[5px] top-[9px] text-[34px] leading-none">📷</span>
                <span className="absolute left-[31px] top-[29px] text-[17px] leading-none">🏠</span>
              </span>
              <span>Add real photos</span>
            </h1>
          )}
          {step === 5 && (
            <div className="flex items-center justify-between gap-2">
              <h1 className="flex items-center gap-2 text-[26px] leading-[30px] font-extrabold text-[#262A2B]">
                <span className="text-[24px] leading-none">🛡️</span>
                <span>Build trust</span>
              </h1>
              <div className="flex items-center shrink-0">
                <span
                  className={`w-[28px] h-[28px] rounded-full text-[13px] font-extrabold flex items-center justify-center ${
                    trustPage === 2
                      ? "bg-[#343434] text-white"
                      : "bg-[#51A7B0] text-white"
                  }`}
                >
                  {trustPage === 2 ? (
                    <img src="/ui-icons/08/icon-check-white-14.svg" alt="1" width={14} height={14} />
                  ) : (
                    "1"
                  )}
                </span>
                <span
                  className={`w-[18px] h-[2px] mx-[4px] ${
                    trustPage === 2 ? "bg-[#343434]" : "bg-[#CCE2E5]"
                  }`}
                />
                <span
                  className={`w-[28px] h-[28px] rounded-full text-[13px] font-extrabold flex items-center justify-center ${
                    trustPage === 2
                      ? "bg-[#51A7B0] text-white"
                      : "bg-white border-[1.5px] border-[#CCE2E5] text-[#7A6155]"
                  }`}
                >
                  2
                </span>
              </div>
            </div>
          )}
          {step === 6 && (
            <h1 className="flex items-center gap-2 text-[26px] leading-[30px] font-extrabold text-[#262A2B]">
              <span>✅</span>
              <span>Check and submit</span>
            </h1>
          )}
        </div>

        {/* ── 3. STEP CONTENT ── */}
        {step === 1 && (
          <ListingStep1Address
            form={form}
            errors={errors}
            onChange={updateField}
            onPatch={patchForm}
            onClearError={clearFieldError}
            onShowToast={showToast}
            fieldRefs={fieldRefs}
          />
        )}

        {step === 2 && (
          <ListingStep2Details
            form={form}
            errors={errors}
            onChange={updateField}
            onPatch={patchForm}
            onClearError={clearFieldError}
            fieldRefs={fieldRefs}
          />
        )}

        {step === 3 && (
          <ListingStep3Rent
            form={form}
            errors={errors}
            onChange={updateField}
            onPatch={patchForm}
            onClearError={clearFieldError}
            fieldRefs={fieldRefs}
          />
        )}

        {step === 4 && (
          <ListingStep4Photos
            form={form}
            photoItems={photoItems}
            videoState={videoState}
            photoError={photoError}
            videoError={videoError}
            onPickPhotos={handlePickPhotos}
            onRetryPhoto={handleRetryPhoto}
            onDeletePhoto={handleDeletePhoto}
            onMakeCover={handleMakeCover}
            onMovePhoto={handleMovePhoto}
            onPickVideo={handlePickVideo}
            onRemoveVideo={() => {
              setVideoError(null);
              setVideoState({ status: "idle", progress: 0, url: "", durationSec: 0 });
            }}
            onCameraError={(msg) => setPhotoError(msg)}
          />
        )}

        {step === 5 && (
          <ListingStep5Trust
            form={form}
            trustPage={trustPage}
            onPatch={patchForm}
            tellUsWhyOpen={tellUsWhyOpen}
            onCloseTellUsWhy={() => setTellUsWhyOpen(false)}
            onConfirmSkip={() => {
              setTellUsWhyOpen(false);
              if (editingFromReview) {
                if (trustPage === 1 && !form.addressDocRef) {
                  setTrustPage(2);
                } else {
                  setEditingFromReview(false);
                  editSnapshotRef.current = null;
                  setStep(6);
                }
              } else if (trustPage === 1) {
                setTrustPage(2);
              } else {
                setStep(6);
              }
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}

        {step === 6 && (
          <ListingStep6Review
            form={form}
            photoItems={photoItems}
            videoState={videoState}
            declarationError={declarationError}
            onChange={updateField}
            onEditSection={handleEditSectionFromReview}
            onClearDeclError={() => setDeclarationError(null)}
            declRef={declRef}
          />
        )}

        {submitError && (
          <div className="mt-4 rounded-[14px] border-2 border-[#B3261E] bg-[#FFF1EE] p-3 text-[13.5px] font-bold text-[#B3261E]">
            {submitError}
          </div>
        )}
      </div>

      {/* Dark toast above footer (e.g. location fallback) */}
      {darkToast && (
        <div className="fixed bottom-[90px] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[390px] bg-[#262A2B] text-white px-4 py-3 rounded-[14px] shadow-xl flex items-center gap-2.5 text-[13.5px] font-semibold">
          <img
            src="/ui-icons/04/icon-use-location-arrow-16.svg"
            alt=""
            width={16}
            height={16}
            className="brightness-200 shrink-0"
          />
          <span>{darkToast}</span>
        </div>
      )}

      {/* ── 4. FIXED FOOTER BAR ── */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 h-[80px] bg-[#F5FAFB] border-t border-[#D5E7E9] px-4 flex items-center">
        <div className="max-w-[398px] w-full mx-auto flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Previous step"
            disabled={step === 1 && !editingFromReview}
            onClick={handleBack}
            className="w-[54px] h-[54px] rounded-[16px] bg-white border-2 border-[#CCE2E5] disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-default"
          >
            <img src="/ui-icons/04/icon-back-button-chevron-22.svg" alt="" width={22} height={22} />
          </button>

          {step === 6 ? (
            <button
              type="button"
              disabled={submitting}
              onClick={handlePrimaryNext}
              className="flex-1 h-[54px] rounded-[14px] bg-[#51A7B0] text-white text-[17px] font-extrabold shadow-[0_6px_16px_rgba(184,74,42,0.3)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-80"
            >
              {submitting ? (
                <>
                  <RefreshCw size={18} className="animate-spin" />
                  <span>Submitting…</span>
                </>
              ) : (
                <>
                  <span>🚀</span>
                  <span>Submit for Review</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryNext}
              className="flex-1 h-[54px] rounded-[16px] bg-[#343434] text-white text-[18px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>
                {editingFromReview
                  ? "Save and back to review"
                  : step === 5 && trustPage === 2
                  ? "Review"
                  : meta.ctaLabel}
              </span>
              <img src="/ui-icons/04/icon-chevron-right-white-22.svg" alt="" width={22} height={22} />
            </button>
          )}
        </div>
      </footer>

      {/* Property Clinic Permission Request Modal (approved, Property Clinic-11 page 4) */}
      {permissionModalOpen && (
        <div
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-5 select-none"
        >
          <div
            className="w-full max-w-[350px] bg-white rounded-[20px] px-4 py-5 shadow-2xl text-center"
          >
            <div className="flex justify-center items-center gap-2 text-[40px] leading-none mb-2">
              <span>📷</span>
              <span>🎤</span>
              <span>📍</span>
            </div>
            <h2 className="text-[19px] leading-[24px] font-[800] text-[#262A2B] mb-1.5 font-sans">
              Allow camera, microphone and location
            </h2>
            <p className="text-[15px] leading-[21px] text-[#485051] mb-4">
              For photos, videos and your address.<br />
              We ask only once.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleAllowPermissions}
                className="w-full h-[54px] rounded-[16px] bg-[#343434] text-white text-[17px] font-[800] flex items-center justify-center cursor-pointer shadow-sm active:scale-[0.99] transition"
              >
                Allow
              </button>
              <button
                type="button"
                onClick={handleNotNowPermissions}
                className="w-full h-[54px] rounded-[16px] bg-white border-2 border-[#CCE2E5] text-[#262A2B] text-[17px] font-[800] flex items-center justify-center cursor-pointer active:scale-[0.99] transition"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
