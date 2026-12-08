import { Phone, CheckCircle } from "lucide-react";
import VassgoVerifiedBadge from "./VassgoVerifiedBadge";

interface VerificationBadgesProps {
  phoneVerified?: boolean;
  identityVerified?: boolean;
  propertyVerified?: boolean;
  pcVerified?: boolean;
  size?: "sm" | "md" | "lg";
  showAll?: boolean;
}

export default function VerificationBadges({
  phoneVerified = true,
  identityVerified = false,
  propertyVerified = false,
  pcVerified = false,
  size = "md",
  showAll = false,
}: VerificationBadgesProps) {
  const isSm = size === "sm";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* Tier 4: Highest Tier Property Clinic Verified (Crown) */}
      {pcVerified ? (
        <span
          className={`inline-flex items-center gap-1 font-black bg-gradient-to-r from-[#51A7B0] to-[#51A7B0] text-white rounded-full shadow-xs border border-[#B8DCE0] ${
            isSm ? "text-[9px] px-2 py-0.5" : "text-[11px] px-2.5 py-1"
          }`}
          title="Property Clinic Highest Tier: In-person on-ground verified in Nagpur"
        >
          <VassgoVerifiedBadge size={isSm ? 11 : 14} className="brightness-125" />
          <span>★ Property Clinic Verified</span>
        </span>
      ) : propertyVerified ? (
        /* Tier 3: Property Ownership / Deed Verified */
        <span
          className={`inline-flex items-center gap-1.5 font-black bg-[#EAF6F7] text-[#222626] border border-[#A8D6DB] rounded-full shadow-2xs ${
            isSm ? "text-[9px] px-2 py-0.5" : "text-[11px] px-2.5 py-1"
          }`}
          title="Property & Ownership Document verified by Property Clinic Nagpur Moderation"
        >
          <VassgoVerifiedBadge size={isSm ? 11 : 14} />
          <span>Property Verified</span>
        </span>
      ) : identityVerified ? (
        /* Tier 2: Identity / Landlord KYC Verified */
        <span
          className={`inline-flex items-center gap-1 font-bold bg-[#EBF5FB] text-[#1B4F72] border border-[#AED6F1] rounded-full shadow-2xs ${
            isSm ? "text-[9px] px-2 py-0.5" : "text-[11px] px-2.5 py-1"
          }`}
          title="Landlord identity and Aadhaar/Govt ID verified"
        >
          <CheckCircle size={isSm ? 10 : 12} className="text-[#2980B9]" />
          <span>✓ Identity Verified</span>
        </span>
      ) : (
        /* Tier 1: Phone Verified */
        <span
          className={`inline-flex items-center gap-1 font-bold bg-[#EFF7F8] text-[#343434] border border-[#CCE2E5] rounded-full ${
            isSm ? "text-[9px] px-2 py-0.5" : "text-[11px] px-2 py-1"
          }`}
          title="Mobile number verified via OTP"
        >
          <Phone size={isSm ? 9 : 11} className="text-[#51A7B0]" />
          <span>✓ Phone Verified</span>
        </span>
      )}

      {/* If showAll is true, show individual badges breakdown */}
      {showAll && (
        <div className="flex items-center gap-1.5 pt-1 text-[10px] font-semibold text-[#485051]">
          <span className="flex items-center gap-0.5 text-[#343434] bg-[#EAF6F7] px-1.5 py-0.5 rounded border border-[#A8D6DB]">
            <CheckCircle size={10} /> Phone OTP
          </span>
          <span
            className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded border ${
              identityVerified
                ? "text-[#222626] bg-[#EAF6F7] border-[#A8D6DB]"
                : "text-[#616D6E] bg-[#EFF7F8] border-[#CCE2E5]"
            }`}
          >
            <CheckCircle size={10} /> {identityVerified ? "ID KYC" : "ID Pending"}
          </span>
          <span
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded border ${
              propertyVerified
                ? "text-[#222626] bg-[#EAF6F7] border-[#A8D6DB]"
                : "text-[#616D6E] bg-[#EFF7F8] border-[#CCE2E5]"
            }`}
          >
            <VassgoVerifiedBadge size={10} /> {propertyVerified ? "JVVNL/Deed" : "Doc Pending"}
          </span>
        </div>
      )}
    </div>
  );
}
