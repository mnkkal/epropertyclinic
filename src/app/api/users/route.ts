import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function GET(req: NextRequest) {
  try {
    // Strict Admin Authorization Guard: Prevent scraping of user PII
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Admin authorization required to view users list." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const role = searchParams.get("role");

    await db.ensureLoaded(true);
    let users = await db.getUsers();
    if (role) {
      users = users.filter((u) => u.role === role);
    }

    // Strip sensitive fields (admin passwords, PINs) before returning
    const sanitizedUsers = users.map((u) => {
      const { adminPassword, adminPin, ...safeUser } = u;
      return safeUser;
    });

    return NextResponse.json({ success: true, count: sanitizedUsers.length, users: sanitizedUsers });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch users";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    // Admin Authorization Guard
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Master Admin authorization required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { name, email, phone, role, adminTitle, adminStaffRole, adminPassword, adminPin } = body;

    if (!name || !email) {
      return NextResponse.json(
        { error: "Admin Name and Email are required." },
        { status: 400 }
      );
    }

    // An admin account must carry credentials that were supplied on purpose.
    // The client used to substitute fixed values when the fields were left
    // blank; the server now refuses rather than trusting it not to.
    const wantsAdmin = ((role as string) || "admin") === "admin";
    if (
      wantsAdmin &&
      (typeof adminPassword !== "string" ||
        !adminPassword.trim() ||
        typeof adminPin !== "string" ||
        !adminPin.trim())
    ) {
      return NextResponse.json(
        { error: "A password and a security PIN are required for an admin account." },
        { status: 400 }
      );
    }

    // Check if email already exists
    const existing = await db.getUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 400 }
      );
    }

    const cleanStaffRole = adminStaffRole === "super_admin" || adminStaffRole === "verification_staff" || adminStaffRole === "support_staff"
      ? adminStaffRole
      : "verification_staff";

    const cleanTitle = cleanStaffRole === "super_admin"
      ? "Super Admin"
      : cleanStaffRole === "verification_staff"
      ? "Verification staff"
      : "Support staff";

    const newAdmin = await db.createUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: (phone ? phone.replace(/\D/g, "").slice(-10) : "9999900000"),
      role: (role as "admin" | "customer" | "landlord") || "admin",
      adminTitle: cleanTitle,
      adminStaffRole: cleanStaffRole,
      adminPassword: adminPassword ? adminPassword.trim() : undefined,
      adminPin: adminPin ? adminPin.trim() : undefined,
      kycStatus: "verified",
    });

    const { adminPassword: _p, adminPin: _pin, ...safeAdmin } = newAdmin;

    return NextResponse.json({
      success: true,
      message: `Admin account created for ${newAdmin.name}`,
      user: safeAdmin,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create admin user";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    // Admin Authorization Check for User Moderation & Suspension
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Admin authorization token required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { id, accountStatus, verifiedLandlord, kycStatus, adminTitle, adminPassword, adminPin } = body;

    if (!id) {
      return NextResponse.json({ error: "User ID is required" }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (accountStatus) updates.accountStatus = accountStatus;
    if (verifiedLandlord !== undefined) {
      updates.verifiedLandlord = Boolean(verifiedLandlord);
      if (verifiedLandlord) updates.kycStatus = "verified";
    }
    if (kycStatus) updates.kycStatus = kycStatus;
    if (adminTitle) updates.adminTitle = adminTitle;
    if (adminPassword) updates.adminPassword = adminPassword;
    if (adminPin) updates.adminPin = adminPin;

    const updated = await db.updateUser(id, updates);
    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "User status updated successfully",
      user: updated,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update user";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const token =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

    if (!db.verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Access Denied: Admin authorization token required." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "User ID is required for deletion." }, { status: 400 });
    }

    if (id === "usr-adm-001") {
      return NextResponse.json(
        { error: "Cannot delete Master Super Admin account." },
        { status: 403 }
      );
    }

    const deleted = await db.deleteUser(id);
    if (!deleted) {
      return NextResponse.json({ error: "User account not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "Admin/User account removed successfully.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete user";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
