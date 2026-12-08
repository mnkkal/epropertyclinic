import React from "react";
import Image from "next/image";

interface VassgoVerifiedBadgeProps {
  size?: number | "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  showText?: boolean;
  text?: string;
  variant?: "pill" | "icon" | "card";
}

export default function VassgoVerifiedBadge({
  size = "md",
  className = "",
  showText = false,
  text = "Property Clinic Verified",
  variant = "icon",
}: VassgoVerifiedBadgeProps) {
  let pixelSize = 18;
  if (typeof size === "number") {
    pixelSize = size;
  } else {
    switch (size) {
      case "xs":
        pixelSize = 12;
        break;
      case "sm":
        pixelSize = 15;
        break;
      case "md":
        pixelSize = 18;
        break;
      case "lg":
        pixelSize = 24;
        break;
      case "xl":
        pixelSize = 32;
        break;
    }
  }

  const iconElement = (
    <Image
      src="/vassgo-verified-badge.webp"
      alt="Property Clinic Verified"
      width={pixelSize}
      height={pixelSize}
      className={`object-contain inline-block flex-shrink-0 select-none ${className}`}
      priority={pixelSize >= 24}
    />
  );

  if (variant === "pill") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-bold bg-[#EAF6F7] text-[#222626] border border-[#A8D6DB] rounded-full shadow-2xs ${
          size === "xs"
            ? "text-[10px] px-2 py-0.5"
            : size === "sm"
            ? "text-[11px] px-2.5 py-0.5"
            : "text-xs px-3 py-1"
        } ${className}`}
      >
        {iconElement}
        <span>{text}</span>
      </span>
    );
  }

  if (showText) {
    return (
      <span className={`inline-flex items-center gap-1.5 font-bold ${className}`}>
        {iconElement}
        <span>{text}</span>
      </span>
    );
  }

  return iconElement;
}
