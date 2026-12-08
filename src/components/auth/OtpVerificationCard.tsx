"use client";

import React, { useState, useEffect, useRef } from "react";
import OtpInput from "@/components/OtpInput";

export type VerifyOtpResult =
  | boolean
  | {
      ok: boolean;
      error?: string;
      lockedUntil?: number;
    };

interface OtpVerificationCardProps {
  phone: string;
  onVerify: (code: string) => Promise<VerifyOtpResult>;
  onResend: () => Promise<void>;
  onBackToEdit: () => void;
  loading?: boolean;
  devOtp?: string;
}

export default function OtpVerificationCard({
  phone,
  onVerify,
  onResend,
  onBackToEdit,
  loading = false,
  devOtp,
}: OtpVerificationCardProps) {
  const [code, setCode] = useState("");
  const [resendTimer, setResendTimer] = useState(30);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const autoSubmittedRef = useRef(false);

  // Resend countdown timer
  useEffect(() => {
    if (resendTimer <= 0) return;
    const interval = setInterval(() => {
      setResendTimer((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendTimer]);

  // 2-minute lock countdown after 3rd wrong try
  useEffect(() => {
    if (!lockedUntil) {
      setLockSeconds(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
      setLockSeconds(rem);
      if (rem <= 0) {
        setLockedUntil(null);
        setWrongCount(0);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [lockedUntil]);

  const isLocked = lockSeconds > 0;

  const triggerVerify = async (otpValue: string) => {
    if (otpValue.length !== 6 || isVerifying || isVerified || isLocked) return;
    autoSubmittedRef.current = true;
    setIsVerifying(true);
    setHasError(false);

    const rawRes = await onVerify(otpValue);
    setIsVerifying(false);

    const ok = typeof rawRes === "boolean" ? rawRes : rawRes.ok;
    const serverLock = typeof rawRes === "object" ? rawRes.lockedUntil : undefined;

    if (ok) {
      setIsVerified(true);
      setHasError(false);
      return;
    }

    const nextWrong = wrongCount + 1;
    setWrongCount(nextWrong);
    setHasError(true);

    if (serverLock && serverLock > Date.now()) {
      setLockedUntil(serverLock);
    } else if (nextWrong >= 3) {
      setLockedUntil(Date.now() + 2 * 60 * 1000);
    }

    setTimeout(() => {
      setCode("");
      autoSubmittedRef.current = false;
    }, 1000);
  };

  useEffect(() => {
    if (code.length === 6 && !autoSubmittedRef.current && !isVerifying && !isVerified && !isLocked) {
      autoSubmittedRef.current = true;
      triggerVerify(code);
    } else if (code.length < 6) {
      autoSubmittedRef.current = false;
    }
  }, [code, isLocked]);

  const handleResendClick = async () => {
    if (resendTimer > 0 || isResending || isLocked) return;
    setIsResending(true);
    setCode("");
    setHasError(false);
    setWrongCount(0);
    autoSubmittedRef.current = false;
    try {
      await onResend();
      setResendTimer(30);
    } finally {
      setIsResending(false);
    }
  };

  const cleanPhone = phone.replace(/\D/g, "").slice(-10);
  const formattedPhone =
    cleanPhone.length === 10 ? `${cleanPhone.slice(0, 5)} ${cleanPhone.slice(5)}` : cleanPhone;

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = String(secs % 60).padStart(2, "0");
    return `${m}:${s}`;
  };

  const canSubmit = code.length === 6 && !isVerifying && !isVerified && !loading && !isLocked;

  return (
    <div className="w-full max-w-[430px] md:max-w-[440px] mx-auto bg-[#F5FAFB] md:bg-[#F5FAFB] text-[#262A2B] font-sans">
      {/* 1. Header artwork with bottom 28px radius + 40x40 back button */}
      <div className="relative w-full h-[300px] overflow-hidden rounded-b-[28px] bg-[#FDF3E6]">
        <img
          src="/ui-icons/03/otp-header-image-v2.svg"
          alt="Property Clinic verified rental"
          className="w-full h-full object-cover object-center select-none block"
        />
        <button
          type="button"
          onClick={onBackToEdit}
          aria-label="Back"
          className="absolute top-[14px] left-[14px] w-[40px] h-[40px] rounded-full shadow-sm cursor-pointer active:scale-95 transition-transform"
        >
          <img
            src="/ui-icons/03/icon-back-button-40.svg"
            alt=""
            width={40}
            height={40}
            className="w-[40px] h-[40px] block"
          />
        </button>
      </div>

      {/* 2. Left-aligned OTP content */}
      <div className="px-[20px] pt-[24px] pb-[32px] space-y-5 text-left">
        <div>
          <h1 className="text-[28px] leading-[34px] font-extrabold text-[#262A2B] font-sans tracking-tight">
            Verify your number
          </h1>
          <div className="flex items-center gap-1.5 mt-2 text-[15px] text-[#485051]">
            <span>
              OTP sent to <strong className="font-bold text-[#262A2B]">+91 {formattedPhone}</strong>
            </span>
            <button
              type="button"
              onClick={onBackToEdit}
              aria-label="Change mobile number"
              className="inline-flex items-center justify-center p-1 rounded-md hover:bg-[#D5E7E9]/60 cursor-pointer"
            >
              <img src="/ui-icons/03/icon-pencil-18.svg" alt="" width={18} height={18} />
            </button>
          </div>

          {/* Dev Mode OTP Helper Banner - Strictly disabled in production */}
          {process.env.NODE_ENV !== "production" && Boolean(devOtp) && (
            <div className="mt-3 p-2.5 bg-[#FFF8EB] border border-[#F0D5A8] rounded-xl flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-[#8A5410] font-medium">
                <span>🔑 Dev Code:</span>
                <span className="font-mono font-bold text-[#51A7B0] text-sm tracking-wider">
                  {devOtp}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (devOtp) {
                    setCode(devOtp);
                    triggerVerify(devOtp);
                  }
                }}
                className="px-2.5 py-1 bg-[#51A7B0] hover:bg-[#3F9099] text-white rounded-lg font-bold text-[11px] shadow-2xs active:scale-95 transition"
              >
                Auto-fill
              </button>
            </div>
          )}
        </div>

        {/* 6 OTP Boxes (44x40 filled / 44x3 empty line) */}
        <div className="pt-1">
          <OtpInput
            value={code}
            onChange={(val) => {
              setCode(val);
              if (hasError) setHasError(false);
            }}
            onComplete={(fullCode) => triggerVerify(fullCode)}
            error={hasError || isLocked}
            disabled={isVerifying || isVerified || loading || isLocked}
            autoFocus
          />
        </div>

        {/* Left-aligned feedback / resend line */}
        <div className="min-h-[24px] flex items-center text-left text-[14px]">
          {isLocked ? (
            <span className="font-bold text-[#B3261E]">
              ✕ Too many wrong tries. Try again in {formatTimer(lockSeconds)}
            </span>
          ) : hasError ? (
            <span className="font-bold text-[#B3261E]">
              ✕ Wrong OTP. Please try again.
            </span>
          ) : isVerifying ? (
            <span className="font-bold text-[#485051]">Verifying…</span>
          ) : isVerified ? (
            <span className="font-extrabold text-[#343434]">✓ Verified</span>
          ) : resendTimer > 0 ? (
            <span className="text-[14.5px] font-semibold text-[#7A5A4C]">
              Resend OTP in {formatTimer(resendTimer)}
            </span>
          ) : (
            <div className="flex items-center gap-1.5 text-[14.5px]">
              <span className="text-[#485051]">Didn&apos;t get it?</span>
              <button
                type="button"
                onClick={handleResendClick}
                disabled={isResending}
                className="font-extrabold text-[#51A7B0] underline cursor-pointer"
              >
                {isResending ? "Sending..." : "Resend OTP"}
              </button>
            </div>
          )}
        </div>

        {/* Primary button: 54px, radius 16 */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => triggerVerify(code)}
            disabled={!canSubmit}
            className={`w-full h-[54px] rounded-[16px] text-[16px] font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
              isVerified
                ? "bg-[#343434] text-white"
                : canSubmit
                ? "text-white shadow-[0_4px_14px_rgba(184,74,42,0.3)]"
                : "bg-[#EBDDCB] text-[#A68B7C] cursor-default shadow-none"
            }`}
            style={
              canSubmit && !isVerified
                ? { background: "linear-gradient(135deg, #51A7B0 0%, #3F9099 100%)" }
                : undefined
            }
          >
            {isVerifying ? (
              "Verifying…"
            ) : isVerified ? (
              "✓ Verified"
            ) : (
              <>
                <span>Verify and continue</span>
                <img src="/ui-icons/03/icon-arrow-right-white-18.svg" alt="" width={18} height={18} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
