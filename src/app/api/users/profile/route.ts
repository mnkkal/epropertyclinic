import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";
import { User } from "@/types";

/**
 * Resolves the caller's identity from the request.
 *
 * Both a header and a cookie are accepted, matching the pattern already used by
 * /api/users/kyc and the property routes: the browser sends the httpOnly
 * `pc_user_token` cookie automatically on same-origin fetches, while native
 * or cross-context callers can present `x-user-token` explicitly.
 */
function resolveCaller(req: NextRequest): { userId: string | null; isAdmin: boolean } {
  const adminToken =
    req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
  const userToken =
    req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;

  return {
    userId: userToken ? db.verifyUserSession(userToken) : null,
    isAdmin: db.verifyAdminToken(adminToken),
  };
}

/**
 * The exact set of fields this endpoint may return about an account.
 *
 * This is an allow-list, not a blocklist: anything added to the `User` type in
 * future is excluded by default rather than leaked by default. Deliberately
 * absent are `adminPassword`, `adminPin`, and every KYC field
 * (`kycDocuments` — which carries the Aadhaar/ID number and document URLs —
 * plus `kycRejectionReason`). KYC is served only by /api/users/kyc, which
 * applies its own owner-or-admin check.
 */
function toSafeProfile(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    activeRole: user.activeRole,
    isLandlord: user.isLandlord,
    isTenant: user.isTenant,
    avatar: user.avatar,
    kycStatus: user.kycStatus,
    accountStatus: user.accountStatus,
    verifiedLandlord: user.verifiedLandlord,
    phoneVerified: user.phoneVerified,
    identityVerified: user.identityVerified,
    propertyVerified: user.propertyVerified,
    pcVerified: user.pcVerified,
    memberSince: user.memberSince,
    responseTime: user.responseTime,
    createdAt: user.createdAt,
    tenantPreferences: user.tenantPreferences,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    const landlordStats = searchParams.get("landlordStats") === "true";

    if (!userId) {
      return NextResponse.json({ success: false, error: "userId parameter is required" }, { status: 400 });
    }

    const { userId: activeUserId, isAdmin } = resolveCaller(req);

    if (!activeUserId && !isAdmin) {
      return NextResponse.json(
        { success: false, error: "Please sign in to view profile details." },
        { status: 401 }
      );
    }

    if (landlordStats) {
      // Public-facing owner summary shown alongside a listing. Contact details
      // are intentionally omitted: an enquiry or viewing is the route to them,
      // so this cannot be used to harvest owner phone numbers and emails.
      const stats = await db.getLandlordProfileStats(userId);
      const { phone, email, ...publicStats } = stats;
      return NextResponse.json({ success: true, stats: publicStats });
    }

    // A signed-in user may read only their own profile; admins may read any.
    if (!isAdmin && activeUserId !== userId) {
      return NextResponse.json(
        { success: false, error: "Access Denied: You can only view your own profile." },
        { status: 403 }
      );
    }

    const user = await db.getUserById(userId);
    if (!user) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, user: toSafeProfile(user) });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, name, email, role, activeRole, tenantPreferences } = body;

    if (!userId) {
      return NextResponse.json({ success: false, error: "userId is required" }, { status: 400 });
    }

    const { userId: activeUserId, isAdmin } = resolveCaller(req);

    if (!activeUserId && !isAdmin) {
      return NextResponse.json(
        { success: false, error: "Please sign in to update your profile." },
        { status: 401 }
      );
    }

    // A signed-in user may edit only their own profile; admins may edit any.
    if (!isAdmin && activeUserId !== userId) {
      return NextResponse.json(
        { success: false, error: "Access Denied: You can only update your own profile." },
        { status: 403 }
      );
    }

    const user = await db.getUserById(userId);
    if (!user) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    const updates: any = {};
    if (name && name.trim()) updates.name = name.trim();
    if (email !== undefined) {
      updates.email = email && email.trim() ? email.trim().toLowerCase() : "";
    }
    if (role && (role === "customer" || role === "landlord")) {
      updates.role = role;
      updates.activeRole = role;
    }
    if (activeRole) {
      updates.activeRole = activeRole;
    }
    if (tenantPreferences) {
      updates.tenantPreferences = tenantPreferences;
    }

    const updatedUser = await db.updateUser(userId, updates);

    return NextResponse.json({ success: true, user: toSafeProfile(updatedUser || user) });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
