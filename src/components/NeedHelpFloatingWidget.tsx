"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { BUSINESS_WHATSAPP_NUMBER } from "@/lib/site";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import {
  subscribeNeedHelpContext,
  type VassgoHelpContextState,
} from "@/lib/need-help-context";
import {
  CALLBACK_CALL_TIMES,
  formatIndianMobileDisplay,
  sanitizePhonePaste,
  validateCallbackMobile,
} from "@/lib/callback-validation";
import type { CallbackCallTime } from "@/types";

type SheetView = "closed" | "menu" | "callback" | "requested" | "cancelled";

interface StoredOpenCallback {
  id: string;
  mobile: string;
  callTime: CallbackCallTime;
  status: string;
  createdAt: string;
}

const OPEN_CB_STORAGE_KEY = "pc_open_callback";

export default function NeedHelpFloatingWidget() {
  const pathname = usePathname();
  const { user } = useAuth();

  const [ctxState, setCtxState] = useState<VassgoHelpContextState | null>(null);
  const [sheetView, setSheetView] = useState<SheetView>("closed");

  // Keyboard / keypad open detection (hides floating button while typing)
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Open callback request remembered on this phone / account
  const [openCallback, setOpenCallback] = useState<StoredOpenCallback | null>(null);

  // Request a call back form state
  const [mobileInput, setMobileInput] = useState("");
  const [selectedTime, setSelectedTime] = useState<CallbackCallTime | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [limitError, setLimitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [requestedMobile, setRequestedMobile] = useState<string>("");

  const sheetScrollRef = useRef<HTMLDivElement>(null);
  const mobileErrorRef = useRef<HTMLDivElement>(null);
  const timeErrorRef = useRef<HTMLDivElement>(null);
  const touchStartYRef = useRef<number | null>(null);

  const [urlHasOtp, setUrlHasOtp] = useState(false);
  const [isRentalSubdomain, setIsRentalSubdomain] = useState(false);

  useEffect(() => {
    setIsRentalSubdomain(window.location.hostname.toLowerCase().startsWith("findhome."));
  }, []);

  // Lock background body scroll whenever the Need Help bottom sheet is open
  useBodyScrollLock(sheetView !== "closed");

  // Subscribe to explicit page/step context updates (/login, /signup, /app/landlord/listings/new)
  useEffect(() => {
    setCtxState(null);
    setUrlHasOtp(window.location.search.includes("step=otp"));
    return subscribeNeedHelpContext((next) => {
      setCtxState(next);
    });
  }, [pathname]);

  // Reset modal if route changes
  useEffect(() => {
    setSheetView("closed");
  }, [pathname]);

  // Determine exact visibility & styling from route + context
  const resolved = React.useMemo(() => {
    if (!pathname) {
      return { visible: false, isHome: false, isOtp: false, isListing: false, askedFrom: "" };
    }

    if (pathname === "/findhome" || (pathname === "/" && isRentalSubdomain)) {
      return {
        visible: true,
        isHome: true,
        isOtp: false,
        isListing: false,
        askedFrom: "Home",
      };
    }

    if (pathname === "/") {
      return { visible: false, isHome: false, isOtp: false, isListing: false, askedFrom: "" };
    }

    if (pathname === "/login") {
      const urlOtp = ctxState?.screen === "otp" || urlHasOtp;
      return {
        visible: true,
        isHome: false,
        isOtp: urlOtp,
        isListing: false,
        askedFrom: urlOtp ? "OTP" : "Login",
      };
    }

    if (pathname === "/signup") {
      const urlOtp = ctxState?.screen === "otp" || urlHasOtp;
      return {
        visible: true,
        isHome: false,
        isOtp: urlOtp,
        isListing: false,
        askedFrom: urlOtp ? "OTP" : "Create account",
      };
    }

    if (pathname === "/app/landlord/listings/new") {
      // Only show on the 6 listing steps — not on the login gate or Submitted screen
      if (!user || ctxState?.screen === "listing_hidden") {
        return {
          visible: false,
          isHome: false,
          isOtp: false,
          isListing: false,
          askedFrom: "",
        };
      }
      return {
        visible: true,
        isHome: false,
        isOtp: false,
        isListing: true,
        askedFrom: ctxState?.askedFrom || "1/6 · Address",
      };
    }

    // Strict allow-list: NOT on Explore, Saved, Dashboard, property pages, search, admin, or Submitted
    return { visible: false, isHome: false, isOtp: false, isListing: false, askedFrom: "" };
  }, [pathname, ctxState, user, urlHasOtp]);

  // Load saved open callback from localStorage & reconcile with server (if marked Done/Cancelled by admin -> resets!)
  const syncOpenCallbackStatus = React.useCallback(async () => {
    try {
      let stored: StoredOpenCallback | null = null;
      const raw = localStorage.getItem(OPEN_CB_STORAGE_KEY);
      if (raw) {
        stored = JSON.parse(raw) as StoredOpenCallback;
      }

      const token = localStorage.getItem("pc_user_token");
      const userPhone = user?.phone ? user.phone.replace(/\D/g, "").slice(-10) : "";

      if (!stored && !userPhone) {
        setOpenCallback(null);
        return;
      }

      const qs = new URLSearchParams();
      if (stored?.id) qs.set("id", stored.id);
      if (userPhone) qs.set("mobile", userPhone);
      else if (stored?.mobile) qs.set("mobile", stored.mobile);

      const headers: Record<string, string> = {};
      if (token) headers["x-user-token"] = token;

      const res = await fetch(`/api/callback-requests?${qs.toString()}`, {
        headers,
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.hasOpenRequest && data.activeRequest) {
        const active = data.activeRequest as StoredOpenCallback;
        setOpenCallback(active);
        localStorage.setItem(OPEN_CB_STORAGE_KEY, JSON.stringify(active));
      } else {
        setOpenCallback(null);
        localStorage.removeItem(OPEN_CB_STORAGE_KEY);
      }
    } catch {
      // ignore sync hiccup
    }
  }, [user?.phone]);

  useEffect(() => {
    if (resolved.visible) {
      syncOpenCallbackStatus();
    }
  }, [resolved.visible, syncOpenCallbackStatus]);

  // Detect phone keyboard / number keypad open
  useEffect(() => {
    if (!resolved.visible || typeof window === "undefined") {
      setKeyboardOpen(false);
      return;
    }

    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const evaluateKeyboard = () => {
      const sheetOpen = sheetView !== "closed";
      if (sheetOpen) {
        setKeyboardOpen(false);
        return;
      }

      const vv = window.visualViewport;
      const viewportShrank =
        vv && window.innerHeight > 0 && window.innerHeight - vv.height > 120;

      const activeEl = document.activeElement as HTMLElement | null;
      const isTextControl =
        activeEl &&
        ((activeEl.tagName === "INPUT" &&
          !["checkbox", "radio", "button", "submit", "file", "range", "color"].includes(
            (activeEl as HTMLInputElement).type
          )) ||
          activeEl.tagName === "TEXTAREA");

      const isTouchLike =
        window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 768;

      if (viewportShrank || (isTouchLike && Boolean(isTextControl))) {
        setKeyboardOpen(true);
      } else {
        setKeyboardOpen(false);
      }
    };

    const handleFocusIn = () => {
      if (blurTimer) clearTimeout(blurTimer);
      evaluateKeyboard();
    };
    const handleFocusOut = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(evaluateKeyboard, 120);
    };

    const vv = window.visualViewport;
    vv?.addEventListener("resize", evaluateKeyboard);
    window.addEventListener("resize", evaluateKeyboard);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    evaluateKeyboard();

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      vv?.removeEventListener("resize", evaluateKeyboard);
      window.removeEventListener("resize", evaluateKeyboard);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
    };
  }, [resolved.visible, sheetView]);

  // Background scroll lock is managed by useBodyScrollLock(sheetView !== "closed") above.

  if (!resolved.visible) return null;

  const accountMobile = user?.phone ? user.phone.replace(/\D/g, "").slice(-10) : "";
  const isLoggedInWithPhone = Boolean(user && /^[6-9]\d{9}$/.test(accountMobile));

  const openMenuBox = () => {
    syncOpenCallbackStatus();
    setSheetView("menu");
  };

  const openCallbackForm = () => {
    setMobileError(null);
    setTimeError(null);
    setLimitError(null);
    if (!isLoggedInWithPhone) {
      setMobileInput("");
    }
    setSelectedTime(null);
    setNoteInput("");
    setSheetView("callback");
  };

  const handleCloseSheet = () => {
    setSheetView("closed");
  };

  const handleSubmitCallback = async (e: React.FormEvent) => {
    e.preventDefault();
    setLimitError(null);

    const effectiveDigits = isLoggedInWithPhone ? accountMobile : mobileInput;
    const mErr = isLoggedInWithPhone ? null : validateCallbackMobile(effectiveDigits);
    const tErr = selectedTime ? null : "Please choose a time";

    setMobileError(mErr);
    setTimeError(tErr);

    if (mErr || tErr) {
      // Scroll box to the first message
      requestAnimationFrame(() => {
        if (mErr && mobileErrorRef.current) {
          mobileErrorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        } else if (tErr && timeErrorRef.current) {
          timeErrorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        } else if (sheetScrollRef.current) {
          sheetScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
      return;
    }

    setSubmitting(true);
    try {
      const token = localStorage.getItem("pc_user_token");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers["x-user-token"] = token;
      }

      const res = await fetch("/api/callback-requests", {
        method: "POST",
        headers,
        body: JSON.stringify({
          mobile: effectiveDigits,
          callTime: selectedTime,
          description: noteInput.trim().slice(0, 200),
          askedFrom: resolved.askedFrom,
          draftListingSummary: ctxState?.draftListingSummary,
        }),
      });

      const data = await res.json();

      if (res.status === 429 || data.limitReached) {
        setLimitError(
          data.error || "You’ve asked for 3 call backs today. Please try again tomorrow."
        );
        return;
      }

      if (!res.ok) {
        if (data.field === "mobile") {
          setMobileError(data.error);
        } else if (data.field === "callTime") {
          setTimeError(data.error);
        } else {
          setLimitError(data.error || "Could not send call back request.");
        }
        return;
      }

      const savedReq = data.request as StoredOpenCallback;
      setOpenCallback(savedReq);
      localStorage.setItem(OPEN_CB_STORAGE_KEY, JSON.stringify(savedReq));
      setRequestedMobile(savedReq.mobile);
      setSheetView("requested");
    } catch {
      setLimitError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!openCallback) {
      setSheetView("cancelled");
      return;
    }
    setCancelling(true);
    try {
      const token = localStorage.getItem("pc_user_token");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers["x-user-token"] = token;

      await fetch("/api/callback-requests", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action: "customer_cancel",
          id: openCallback.id,
          mobile: openCallback.mobile,
        }),
      });
    } catch {
      // Clear local open state regardless so user is never stuck
    } finally {
      setCancelling(false);
      setOpenCallback(null);
      localStorage.removeItem(OPEN_CB_STORAGE_KEY);
      setSheetView("cancelled");
    }
  };

  const handleGrabTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleGrabTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    if (endY - touchStartYRef.current > 45) {
      handleCloseSheet();
    }
    touchStartYRef.current = null;
  };

  const bottomOffsetClass = resolved.isOtp ? "bottom-[24px]" : "bottom-[90px]";

  return (
    <>
      {/* ── 1. FLOATING "Need help?" PILL (Under modals & blur at z-[45]; wrapper is pointer-events-none) ── */}
      {!keyboardOpen && (
        <div
          className={`fixed left-[14px] ${bottomOffsetClass} z-[45] pointer-events-none`}
        >
          <button
            type="button"
            onClick={openMenuBox}
            aria-label="Need help?"
            className={`pointer-events-auto inline-flex items-center bg-white active:bg-[#E2F1F3] border-[1.5px] border-[#CCE2E5] rounded-[999px] text-[#262A2B] font-extrabold shadow-[0_8px_20px_rgba(44,29,24,0.14)] transition-colors cursor-pointer select-none touch-manipulation ${
              resolved.isHome
                ? "min-h-[36px] pl-[9px] pr-[12px] gap-[5px] text-[12.5px] leading-none"
                : "min-h-[42px] pl-[10px] pr-[14px] gap-[6px] text-[13.5px] leading-none"
            }`}
          >
            <img
              src="/icons/need-help/emoji-need-help@2x.png"
              alt=""
              width={resolved.isHome ? 15 : 17}
              height={resolved.isHome ? 15 : 17}
              className={`flex-shrink-0 object-contain ${
                resolved.isHome ? "w-[15px] h-[15px]" : "w-[17px] h-[17px]"
              }`}
            />
            <span>Need help?</span>
          </button>
        </div>
      )}

      {/* ── 2. BOTTOM SHEET OVERLAY (z-[60] with 4px blur + rgba(44,29,24,.38)) ── */}
      {sheetView !== "closed" && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseSheet();
          }}
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <div
            ref={sheetScrollRef}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleGrabTouchStart}
            onTouchEnd={handleGrabTouchEnd}
            className="relative w-full max-w-[430px] max-h-[90vh] overflow-y-auto bg-white rounded-t-[22px] rounded-b-none sm:rounded-[22px] pt-[10px] px-[16px] pb-[22px] shadow-2xl text-[#262A2B]"
          >
            {/* Grab bar (40 x 4, #CCE2E5, centred, 14px above title) */}
            <div className="w-[40px] h-[4px] rounded-[2px] bg-[#CCE2E5] mx-auto mb-[14px]" />

            {/* Close x button (32 x 32 circle, top 22, right 14) */}
            <button
              type="button"
              onClick={handleCloseSheet}
              aria-label="Close"
              className="absolute top-[22px] right-[14px] w-[32px] h-[32px] rounded-full bg-white border-[1.5px] border-[#CCE2E5] flex items-center justify-center hover:bg-[#F5FAFB] transition cursor-pointer"
            >
              <img
                src="/icons/need-help/icon-close-x-16.svg"
                alt="Close"
                width={16}
                height={16}
                className="w-[16px] h-[16px]"
              />
            </button>

            {/* ── VIEW 1: NEED HELP? MENU (Page 4 & Page 7) ── */}
            {sheetView === "menu" && (
              <div>
                <h2 className="text-[18px] leading-[24px] font-extrabold text-[#262A2B] pr-10 font-sans">
                  Need help?
                </h2>

                <div className="mt-[10px] space-y-[10px]">
                  {/* Row 1: Chat on WhatsApp */}
                  <a
                    href={`https://wa.me/${BUSINESS_WHATSAPP_NUMBER}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full bg-white border-[1.5px] border-[#CCE2E5] rounded-[14px] px-[12px] py-[11px] flex items-center gap-[12px] hover:bg-[#F5FAFB] active:bg-[#E2F1F3] transition text-left"
                  >
                    <div className="w-[42px] h-[42px] rounded-[12px] bg-[#EAF4EE] flex items-center justify-center flex-shrink-0">
                      <MessageCircle
                        size={24}
                        className="text-[#25D366] fill-[#25D366]/15"
                        strokeWidth={2.2}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] leading-[20px] font-extrabold text-[#262A2B]">
                        Chat on WhatsApp
                      </p>
                      <p className="text-[13px] leading-[18px] font-medium text-[#7A6155]">
                        Property Clinic
                      </p>
                    </div>
                    <img
                      src="/icons/need-help/icon-chevron-right-18.svg"
                      alt=""
                      width={18}
                      height={18}
                      className="w-[18px] h-[18px] flex-shrink-0"
                    />
                  </a>

                  {/* Row 2: Request a call back OR Call back requested (if open request exists) */}
                  {openCallback ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRequestedMobile(openCallback.mobile);
                        setSheetView("requested");
                      }}
                      className="w-full bg-[#F3FAF5] border-[1.5px] border-[#BFDCCB] rounded-[14px] px-[12px] py-[11px] flex items-center gap-[12px] hover:bg-[#EAF4EE] transition text-left cursor-pointer"
                    >
                      <div className="w-[42px] h-[42px] rounded-[12px] bg-[#EAF6F7] flex items-center justify-center flex-shrink-0">
                        <img
                          src="/icons/need-help/emoji-request-a-call-back@2x.png"
                          alt=""
                          width={21}
                          height={21}
                          className="w-[21px] h-[21px] object-contain"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] leading-[20px] font-extrabold text-[#343434]">
                          Call back requested
                        </p>
                        <p className="text-[13px] leading-[18px] font-medium text-[#7A6155] truncate">
                          We’ll call you on {formatIndianMobileDisplay(openCallback.mobile)}
                        </p>
                      </div>
                      <img
                        src="/icons/need-help/icon-chevron-right-18.svg"
                        alt=""
                        width={18}
                        height={18}
                        className="w-[18px] h-[18px] flex-shrink-0"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={openCallbackForm}
                      className="w-full bg-white border-[1.5px] border-[#CCE2E5] rounded-[14px] px-[12px] py-[11px] flex items-center gap-[12px] hover:bg-[#F5FAFB] active:bg-[#E2F1F3] transition text-left cursor-pointer"
                    >
                      <div className="w-[42px] h-[42px] rounded-[12px] bg-[#EAF6F7] flex items-center justify-center flex-shrink-0">
                        <img
                          src="/icons/need-help/emoji-request-a-call-back@2x.png"
                          alt=""
                          width={21}
                          height={21}
                          className="w-[21px] h-[21px] object-contain"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] leading-[20px] font-extrabold text-[#262A2B]">
                          Request a call back
                        </p>
                        <p className="text-[13px] leading-[18px] font-medium text-[#7A6155]">
                          Our team will call you
                        </p>
                      </div>
                      <img
                        src="/icons/need-help/icon-chevron-right-18.svg"
                        alt=""
                        width={18}
                        height={18}
                        className="w-[18px] h-[18px] flex-shrink-0"
                      />
                    </button>
                  )}

                  {/* Row 3: Email us */}
                  <a
                    href="mailto:support@epropertyclinic.in"
                    className="w-full bg-white border-[1.5px] border-[#CCE2E5] rounded-[14px] px-[12px] py-[11px] flex items-center gap-[12px] hover:bg-[#F5FAFB] active:bg-[#E2F1F3] transition text-left"
                  >
                    <div className="w-[42px] h-[42px] rounded-[12px] bg-[#F5FAFB] flex items-center justify-center flex-shrink-0">
                      <img
                        src="/icons/need-help/emoji-email-us@2x.png"
                        alt=""
                        width={21}
                        height={21}
                        className="w-[21px] h-[21px] object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] leading-[20px] font-extrabold text-[#262A2B]">
                        Email us
                      </p>
                      <p className="text-[13px] leading-[18px] font-medium text-[#7A6155]">
                        support@epropertyclinic.in
                      </p>
                    </div>
                    <img
                      src="/icons/need-help/icon-chevron-right-18.svg"
                      alt=""
                      width={18}
                      height={18}
                      className="w-[18px] h-[18px] flex-shrink-0"
                    />
                  </a>
                </div>

                {/* Saved line ONLY on the 6 listing steps */}
                {resolved.isListing && (
                  <p className="mt-[12px] text-[12.5px] leading-[17px] text-[#7A6155] text-center font-medium">
                    Your listing is saved. You can come back to it anytime.
                  </p>
                )}
              </div>
            )}

            {/* ── VIEW 2: REQUEST A CALL BACK FORM (Page 5 & Page 7) ── */}
            {sheetView === "callback" && (
              <form onSubmit={handleSubmitCallback} noValidate>
                <h2 className="text-[18px] leading-[24px] font-extrabold text-[#262A2B] pr-10 font-sans">
                  Request a call back
                </h2>
                <p className="mt-[4px] text-[14px] leading-[20px] text-[#485051]">
                  Our team will call you.
                </p>

                {/* Number section */}
                <div className="mt-[16px]" ref={mobileErrorRef}>
                  {isLoggedInWithPhone ? (
                    <>
                      <label className="block text-[15px] font-bold text-[#262A2B] mb-[6px]">
                        Your number
                      </label>
                      <div className="h-[52px] rounded-[14px] border-2 border-[#D5E7E9] bg-[#EFF7F8] px-3.5 flex items-center justify-between">
                        <span className="text-[16px] font-bold text-[#262A2B]">
                          {formatIndianMobileDisplay(accountMobile)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[13px] font-extrabold text-[#343434]">
                          <img
                            src="/icons/need-help/icon-check-verified-14.svg"
                            alt=""
                            width={14}
                            height={14}
                            className="w-[14px] h-[14px]"
                          />
                          Verified
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <label className="block text-[15px] font-bold text-[#262A2B] mb-[6px]">
                        Your mobile number <span className="text-[#51A7B0]">*</span>
                      </label>
                      <div className="flex gap-[8px]">
                        <div className="w-[74px] h-[52px] rounded-[14px] border-2 border-[#D5E7E9] bg-[#EFF7F8] flex items-center justify-center text-[15px] font-extrabold text-[#262A2B] select-none flex-shrink-0">
                          +91
                        </div>
                        <input
                          type="tel"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={10}
                          value={mobileInput}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/\D/g, "").slice(0, 10);
                            setMobileInput(cleaned);
                            if (mobileError) setMobileError(null);
                            if (limitError) setLimitError(null);
                          }}
                          onPaste={(e) => {
                            e.preventDefault();
                            const pasted = e.clipboardData.getData("text");
                            const cleaned = sanitizePhonePaste(pasted);
                            setMobileInput(cleaned);
                            if (mobileError) setMobileError(null);
                            if (limitError) setLimitError(null);
                          }}
                          aria-label="Your mobile number"
                          className={`flex-1 min-w-0 h-[52px] rounded-[14px] border-2 bg-white px-3.5 text-[16px] font-semibold text-[#262A2B] outline-none transition ${
                            mobileError
                              ? "border-[#B3261E]"
                              : "border-[#CCE2E5] focus:border-[#51A7B0]"
                          }`}
                        />
                      </div>
                      {mobileError && (
                        <div className="mt-[8px] flex items-center gap-1.5 text-[13.5px] font-bold text-[#B3261E]">
                          <img
                            src="/icons/need-help/icon-error-alert-15.svg"
                            alt=""
                            width={15}
                            height={15}
                            className="w-[15px] h-[15px] flex-shrink-0"
                          />
                          <span>{mobileError}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* When should we call? * */}
                <div className="mt-[16px]" ref={timeErrorRef}>
                  <label className="block text-[15px] font-bold text-[#262A2B] mb-[6px]">
                    When should we call? <span className="text-[#51A7B0]">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-[8px]">
                    {CALLBACK_CALL_TIMES.map((slot) => {
                      const isSelected = selectedTime === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            setSelectedTime(isSelected ? null : slot);
                            if (timeError) setTimeError(null);
                          }}
                          className={`h-[44px] rounded-[12px] border-[1.5px] px-2 text-[14px] transition cursor-pointer ${
                            isSelected
                              ? "bg-[#51A7B0] border-[#51A7B0] text-white font-extrabold"
                              : "bg-white border-[#CCE2E5] text-[#262A2B] font-bold hover:bg-[#F5FAFB]"
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                  {timeError && (
                    <div className="mt-[8px] flex items-center gap-1.5 text-[13.5px] font-bold text-[#B3261E]">
                      <img
                        src="/icons/need-help/icon-error-alert-15.svg"
                        alt=""
                        width={15}
                        height={15}
                        className="w-[15px] h-[15px] flex-shrink-0"
                      />
                      <span>{timeError}</span>
                    </div>
                  )}
                </div>

                {/* What do you need help with? (optional) */}
                <div className="mt-[16px]">
                  <label className="block text-[15px] font-bold text-[#262A2B] mb-[6px]">
                    What do you need help with?{" "}
                    <span className="text-[13.5px] font-semibold text-[#7A6155]">
                      (optional)
                    </span>
                  </label>
                  <textarea
                    value={noteInput}
                    maxLength={200}
                    onChange={(e) => setNoteInput(e.target.value.slice(0, 200))}
                    aria-label="What do you need help with"
                    className="w-full h-[72px] rounded-[14px] border-2 border-[#CCE2E5] focus:border-[#51A7B0] bg-white px-3.5 py-2.5 text-[14px] font-medium text-[#262A2B] outline-none resize-none"
                  />
                </div>

                {/* Submit button — NEVER faded */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-[18px] w-full h-[54px] rounded-[16px] bg-[#343434] hover:bg-[#222626] text-white text-[17px] font-extrabold flex items-center justify-center transition cursor-pointer"
                >
                  {submitting ? "Requesting…" : "Request call back"}
                </button>

                {/* 4th request in one day error message (8px under button) */}
                {limitError && (
                  <div className="mt-[8px] flex items-start gap-1.5 text-[13.5px] font-bold text-[#B3261E]">
                    <img
                      src="/icons/need-help/icon-error-alert-15.svg"
                      alt=""
                      width={15}
                      height={15}
                      className="w-[15px] h-[15px] flex-shrink-0 mt-[2px]"
                    />
                    <span>{limitError}</span>
                  </div>
                )}
              </form>
            )}

            {/* ── VIEW 3: CALL BACK REQUESTED (Page 6) ── */}
            {sheetView === "requested" && (
              <div className="pt-[6px] text-center">
                <div className="w-[64px] h-[64px] rounded-full bg-[#EAF4EE] border-2 border-[#BFDCCB] flex items-center justify-center mx-auto">
                  <img
                    src="/icons/need-help/icon-check-green-28.svg"
                    alt=""
                    width={28}
                    height={28}
                    className="w-[28px] h-[28px]"
                  />
                </div>
                <h2 className="mt-[14px] text-[20px] leading-[26px] font-extrabold text-[#262A2B] font-sans">
                  Call back requested
                </h2>
                <p className="mt-[6px] text-[14.5px] leading-[21px] text-[#485051]">
                  Our team will call you on{" "}
                  <strong className="font-extrabold text-[#262A2B] whitespace-nowrap">
                    {formatIndianMobileDisplay(requestedMobile || openCallback?.mobile || accountMobile)}.
                  </strong>
                </p>

                <button
                  type="button"
                  onClick={handleCloseSheet}
                  className="mt-[16px] w-full h-[54px] rounded-[16px] bg-[#343434] hover:bg-[#222626] text-white text-[17px] font-extrabold flex items-center justify-center cursor-pointer transition"
                >
                  OK
                </button>

                <button
                  type="button"
                  onClick={handleCancelRequest}
                  disabled={cancelling}
                  className="mt-[10px] w-full h-[44px] text-[15px] font-extrabold text-[#51A7B0] hover:underline flex items-center justify-center cursor-pointer"
                >
                  {cancelling ? "Cancelling…" : "Cancel request"}
                </button>
              </div>
            )}

            {/* ── VIEW 4: REQUEST CANCELLED (Page 7) ── */}
            {sheetView === "cancelled" && (
              <div className="pt-[6px] text-center">
                <div className="w-[64px] h-[64px] rounded-full bg-[#F4EEE8] border-2 border-[#CCE2E5] flex items-center justify-center mx-auto">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="26"
                    height="26"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#7A6155"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </div>
                <h2 className="mt-[14px] text-[20px] leading-[26px] font-extrabold text-[#262A2B] font-sans">
                  Request cancelled
                </h2>
                <p className="mt-[6px] text-[14.5px] leading-[21px] text-[#485051]">
                  We won’t call you. You can ask again anytime.
                </p>

                <button
                  type="button"
                  onClick={handleCloseSheet}
                  className="mt-[16px] w-full h-[54px] rounded-[16px] bg-[#343434] hover:bg-[#222626] text-white text-[17px] font-extrabold flex items-center justify-center cursor-pointer transition"
                >
                  OK
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
