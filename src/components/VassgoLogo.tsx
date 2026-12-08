import Image from "next/image";

interface VassgoLogoProps {
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "navbar" | "footer" | "auth" | number;
  variant?: "dark" | "white" | "terracotta" | "badge" | "full" | "full-white";
  showText?: boolean;
  subtitle?: string;
  className?: string;
  isFullLockup?: boolean;
  priority?: boolean;
  eager?: boolean;
}

export default function VassgoLogo({
  size = "md",
  variant = "badge",
  subtitle,
  className = "",
  priority = false,
  eager = false,
}: VassgoLogoProps) {
  let heightPx = 38;
  let widthPx = 160;
  let imgClasses = "object-contain select-none flex-shrink-0";

  if (size === "auth") {
    heightPx = 38;
    widthPx = 158;
    imgClasses = "object-contain w-[140px] sm:w-[162px] h-auto max-h-[42px] select-none flex-shrink-0";
  } else if (size === "navbar") {
    heightPx = 42;
    widthPx = 175;
    imgClasses = "object-contain w-[142px] sm:w-[164px] md:w-[180px] h-auto max-h-[44px] select-none flex-shrink-0";
  } else if (size === "footer") {
    heightPx = 44;
    widthPx = 184;
    imgClasses = "object-contain w-[155px] sm:w-[184px] h-auto max-h-[46px] select-none flex-shrink-0";
  } else if (typeof size === "number") {
    heightPx = size;
    widthPx = Math.round(size * 4.18);
    imgClasses = "object-contain h-auto w-auto select-none flex-shrink-0";
  } else if (size === "xs") {
    heightPx = 22;
    widthPx = 92;
    imgClasses = "object-contain h-5 w-auto select-none flex-shrink-0";
  } else if (size === "sm") {
    heightPx = 28;
    widthPx = 117;
    imgClasses = "object-contain h-7 w-auto select-none flex-shrink-0";
  } else if (size === "md") {
    heightPx = 36;
    widthPx = 150;
    imgClasses = "object-contain h-8 sm:h-9 w-auto select-none flex-shrink-0";
  } else if (size === "lg") {
    heightPx = 44;
    widthPx = 184;
    imgClasses = "object-contain h-10 sm:h-11 w-auto select-none flex-shrink-0";
  } else if (size === "xl") {
    heightPx = 56;
    widthPx = 234;
    imgClasses = "object-contain h-12 sm:h-14 w-auto select-none flex-shrink-0";
  }

  const isOnDark = variant === "white" || variant === "full-white";

  return (
    <div className={`inline-flex flex-col items-start justify-center flex-shrink-0 ${className}`}>
      <div
        className={`flex items-center justify-center flex-shrink-0 ${
          isOnDark
            ? "bg-white/95 rounded-xl px-3 py-1.5 shadow-sm border border-[#51A7B0]/30"
            : ""
        }`}
      >
        <Image
          src="/brand/property-clinic-logo.webp"
          alt="Property Clinic — healthy property for healthy future..."
          width={widthPx}
          height={heightPx}
          className={imgClasses}
          priority={priority}
          loading={priority || eager ? "eager" : "lazy"}
        />
      </div>
      {subtitle && (
        <span
          className={`text-[9px] sm:text-[10px] font-bold tracking-[0.14em] uppercase mt-1 leading-tight ${
            isOnDark ? "text-[#9CD4DA]" : "text-[#2B6E76]"
          }`}
        >
          {subtitle}
        </span>
      )}
    </div>
  );
}
