"use client";

import React, { useRef, useEffect, useState } from "react";

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (code: string) => void;
  error?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export default function OtpInput({
  value,
  onChange,
  onComplete,
  error = false,
  disabled = false,
  autoFocus = true,
  className = "",
}: OtpInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (autoFocus && inputRef.current && !disabled) {
      inputRef.current.focus();
    }
  }, [autoFocus, disabled]);

  // Shake briefly & clear after 1s on wrong OTP (Property Clinic-03-OTP-Developer.pdf)
  useEffect(() => {
    if (!error) return;
    setIsShaking(true);
    const shakeTimer = setTimeout(() => setIsShaking(false), 350);
    const clearTimer = setTimeout(() => {
      onChange("");
      if (inputRef.current && !disabled) {
        inputRef.current.focus();
      }
    }, 1000);
    return () => {
      clearTimeout(shakeTimer);
      clearTimeout(clearTimer);
    };
  }, [error, disabled, onChange]);

  // WebOTP API for Android SMS auto-read
  useEffect(() => {
    if (typeof window === "undefined" || !("OTPCredential" in window)) return;
    const abortController = new AbortController();
    navigator.credentials
      .get({
        // @ts-expect-error WebOTP API credential type
        otp: { transport: ["sms"] },
        signal: abortController.signal,
      })
      .then((otpCredential) => {
        // @ts-expect-error WebOTP API returns code
        if (otpCredential?.code) {
          // @ts-expect-error WebOTP API returns code
          const code = String(otpCredential.code).replace(/\D/g, "").slice(0, 6);
          onChange(code);
          if (code.length === 6 && onComplete) onComplete(code);
        }
      })
      .catch(() => {});
    return () => abortController.abort();
  }, [onChange, onComplete]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const rawVal = e.target.value.replace(/\D/g, "").slice(0, 6);
    onChange(rawVal);
    if (rawVal.length === 6 && onComplete) {
      onComplete(rawVal);
    }
  };

  const handleContainerClick = () => {
    if (inputRef.current && !disabled) {
      inputRef.current.focus();
    }
  };

  const digits = value.split("");

  return (
    <div
      onClick={handleContainerClick}
      className={`relative cursor-text select-none ${className} ${
        isShaking ? "animate-vassgo-shake" : ""
      }`}
    >
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        onChange={handleInputChange}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        disabled={disabled}
        aria-label="6 digit verification code"
        className="absolute inset-0 w-full h-full opacity-0 pointer-events-auto z-10 cursor-text"
      />

      {/* Property Clinic-03: 6 cells, gap 10px. Empty = 44x3 line (#C8B09A), Filled = 44x40 box (#FFFFFF, border 2px #CCE2E5) */}
      <div className="flex items-end justify-between gap-[10px] max-w-[314px]">
        {[0, 1, 2, 3, 4, 5].map((index) => {
          const char = digits[index] || "";
          const isActive =
            !disabled &&
            isFocused &&
            (index === digits.length || (index === 5 && digits.length === 6));
          const hasVal = Boolean(char);

          if (hasVal) {
            return (
              <div
                key={index}
                className={`w-[44px] h-[40px] rounded-[12px] flex items-center justify-center text-[20px] font-extrabold bg-white border-2 transition-colors ${
                  error
                    ? "border-[#B3261E] text-[#B3261E]"
                    : "border-[#CCE2E5] text-[#262A2B]"
                }`}
              >
                {char}
              </div>
            );
          }

          return (
            <div
              key={index}
              className="w-[44px] h-[40px] flex flex-col justify-end items-center"
            >
              {isActive && (
                <span className="w-[2px] h-[20px] bg-[#51A7B0] mb-[6px] animate-pulse rounded-full" />
              )}
              <span
                className={`block w-[44px] h-[3px] rounded-full transition-colors ${
                  error
                    ? "bg-[#B3261E]"
                    : isActive
                    ? "bg-[#51A7B0]"
                    : "bg-[#C8B09A]"
                }`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
