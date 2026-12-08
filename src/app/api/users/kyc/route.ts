import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!userId) {
      return NextResponse.json({ success: false, error: "userId is required" }, { status: 400 });
    }

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    // Authorization Guard: Only user themselves or Admin can view KYC docs
    if (!isAdmin && activeUserId !== userId) {
      return NextResponse.json(
        { success: false, error: "Access Denied: You are not authorized to view these KYC documents." },
        { status: 403 }
      );
    }

    let user = await db.getUserById(userId);
    if (!user) {
      return NextResponse.json({ success: false, error: "User account not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      kycStatus: user.kycStatus || "unverified",
      kycRejectionReason: user.kycRejectionReason,
      kycSubmittedAt: user.kycSubmittedAt,
      kycVerifiedAt: user.kycVerifiedAt,
      kycDocuments: user.kycDocuments || null,
      verificationTiers: {
        phoneVerified: user.phoneVerified ?? true,
        identityVerified: user.identityVerified ?? (user.kycStatus === "verified"),
        propertyVerified: user.propertyVerified ?? false,
        pcVerified: user.pcVerified ?? false,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      idType,
      idNumber,
      idDocFrontUrl,
      idDocBackUrl,
      ownershipDocUrl,
      action, // 'submit' | 'approve' | 'reject' | 'update_tiers'
      rejectionReason,
      tiers,
    } = body;

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    if (!userId) {
      return NextResponse.json({ success: false, error: "userId is required" }, { status: 400 });
    }

    // Submit action requires either owner session or admin
    if ((!action || action === "submit") && !isAdmin && activeUserId !== userId) {
      return NextResponse.json(
        { success: false, error: "Access Denied: You can only submit KYC for your own account." },
        { status: 403 }
      );
    }

    let user = await db.getUserById(userId);
    if (!user) {
      return NextResponse.json({ success: false, error: "User not found." }, { status: 404 });
    }

    const now = new Date().toISOString();

    // ── 1. LANDLORD SUBMITS KYC FOR VERIFICATION ──
    if (!action || action === "submit") {
      if (!idType || !idDocFrontUrl) {
        return NextResponse.json(
          { success: false, error: "Document Type and Front Document Image are required." },
          { status: 400 }
        );
      }

      const updatedUser = await db.updateUser(userId, {
        kycStatus: "submitted",
        kycSubmittedAt: now,
        kycRejectionReason: undefined,
        kycDocuments: {
          idType,
          idNumber: idType === "aadhaar" 
            ? (idNumber ? idNumber.replace(/\D/g, "").slice(-4) : "") 
            : (idNumber ? idNumber.trim() : ""),
          idDocFrontUrl,
          idDocBackUrl: idDocBackUrl || undefined,
          ownershipDocUrl: ownershipDocUrl || undefined,
          submittedAt: now,
        },
      });

      // Send In-App Notification to Admin
      const displayPhone = user.phone.startsWith("+91") ? user.phone : `+91 ${user.phone}`;
      await db.createNotification(
        "usr-adm-001",
        "🚨 New Landlord KYC Submitted",
        `${user.name} (${displayPhone}) submitted ${idType.toUpperCase()} for identity verification in Jaipur.`,
        "system",
        "/admin"
      );

      return NextResponse.json({
        success: true,
        message: "KYC documents submitted successfully! Our Jaipur moderation desk will review within 2-4 hours.",
        user: updatedUser,
      });
    }

    // ── 2. ADMIN ACTIONS (Requires Admin Token) ──
    if (!isAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Admin authorization required." },
        { status: 401 }
      );
    }

    // Admin Approves KYC
    if (action === "approve") {
      const updatedUser = await db.updateUser(userId, {
        kycStatus: "verified",
        kycVerifiedAt: now,
        kycRejectionReason: undefined,
        verifiedLandlord: true,
        identityVerified: true,
        propertyVerified: tiers?.propertyVerified ?? user.propertyVerified ?? true,
        pcVerified: tiers?.pcVerified ?? user.pcVerified ?? false,
      });

      // Update all landlord's existing properties to reflect verified status
      const landlordProps = await db.getPropertiesByLandlord(userId);
      for (const p of landlordProps) {
        await db.updateProperty(p.id, {
          landlordVerified: true,
          identityVerified: true,
          propertyVerified: true,
        });
      }

      // Notify Landlord
      await db.createNotification(
        userId,
        "🎉 Landlord KYC Approved!",
        `Congratulations ${user.name}! Your Identity Verification has been approved. Your listings now feature the Verified Owner badge.`,
        "moderation_approved",
        "/app/landlord/home"
      );

      return NextResponse.json({
        success: true,
        message: `Landlord ${user.name} KYC verified successfully!`,
        user: updatedUser,
      });
    }

    // Admin Rejects KYC
    if (action === "reject") {
      const reason = rejectionReason || "Uploaded document was unreadable or invalid. Please re-upload a clear government ID.";
      const updatedUser = await db.updateUser(userId, {
        kycStatus: "rejected",
        kycRejectionReason: reason,
        verifiedLandlord: false,
        identityVerified: false,
      });

      // Notify Landlord
      await db.createNotification(
        userId,
        "⚠️ KYC Verification Action Required",
        `Your verification could not be approved: ${reason}. Please update your documents.`,
        "moderation_rejected",
        "/app/landlord/verification"
      );

      return NextResponse.json({
        success: true,
        message: `Landlord KYC marked as rejected. Landlord has been notified.`,
        user: updatedUser,
      });
    }

    // Admin Updates Granular Verification Tiers
    if (action === "update_tiers" && tiers) {
      const updatedUser = await db.updateUser(userId, {
        phoneVerified: tiers.phoneVerified ?? user.phoneVerified,
        identityVerified: tiers.identityVerified ?? user.identityVerified,
        propertyVerified: tiers.propertyVerified ?? user.propertyVerified,
        pcVerified: tiers.pcVerified ?? user.pcVerified,
        verifiedLandlord: tiers.identityVerified || tiers.pcVerified || user.verifiedLandlord,
      });

      return NextResponse.json({
        success: true,
        message: "Verification tiers updated successfully.",
        user: updatedUser,
      });
    }

    return NextResponse.json({ success: false, error: "Invalid action specified." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
