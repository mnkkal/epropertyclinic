import type { NextRequest } from "next/server";
import { db } from "@/lib/server-db";
import type { PropertyAudience } from "@/lib/property-privacy";
import type { AdminStaffRole } from "@/types";

export interface RequestAudienceResult extends PropertyAudience {
  adminIdentity?: { id: string; name: string; role: "admin"; adminStaffRole: AdminStaffRole };
}

/**
 * Resolves who is making an API request, from server-verified tokens only.
 *
 * Both tokens are HMAC-signed and checked by `server-db`; nothing here trusts
 * a header, a body field or a query parameter that merely *claims* an
 * identity. Every verification-document route and every listing read funnels
 * through this so the rule is stated once.
 */
export function requestAudience(req: NextRequest): RequestAudienceResult {
  const adminToken =
    req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
  const userToken =
    req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;

  const isAdmin = db.verifyAdminToken(adminToken);
  const rawAdmin = isAdmin ? db.getAdminIdentity(adminToken) : null;
  return {
    isAdmin,
    adminIdentity: rawAdmin ? {
      id: rawAdmin.id,
      name: rawAdmin.name,
      role: "admin",
      adminStaffRole: rawAdmin.adminStaffRole || "super_admin",
    } : undefined,
    userId: userToken ? db.verifyUserSession(userToken) : null,
  };
}
