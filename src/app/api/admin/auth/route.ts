import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password, securityPin } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Admin email and password are required." },
        { status: 400 }
      );
    }

    const authResult = await db.authenticateAdmin(email, password, securityPin);

    if (!authResult.success || !authResult.token) {
      return NextResponse.json(
        { error: authResult.error || "Authentication failed." },
        { status: 401 }
      );
    }

    const adminUser = authResult.adminUser || {
      id: "usr-adm-001",
      email: email.trim().toLowerCase(),
      name: "Property Clinic Master Admin",
      role: "admin",
      adminTitle: "Super Admin",
      adminStaffRole: "super_admin",
    };

    const response = NextResponse.json({
      success: true,
      token: authResult.token,
      admin: {
        ...adminUser,
        adminStaffRole: adminUser.adminStaffRole || "super_admin",
      },
    });

    // Set secure cookie for server-side verification
    response.cookies.set({
      name: "pc_admin_token",
      value: authResult.token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24, // 24 hours
      path: "/",
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal authentication error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const tokenFromHeader = req.headers.get("x-admin-token");
    const tokenFromCookie = req.cookies.get("pc_admin_token")?.value;
    const token = tokenFromHeader || tokenFromCookie;

    const isValid = db.verifyAdminToken(token);

    if (!isValid) {
      return NextResponse.json(
        { authenticated: false, error: "Unauthorized: Invalid or expired admin session." },
        { status: 401 }
      );
    }

    const identity = db.getAdminIdentity(token);
    if (!identity) {
      return NextResponse.json(
        { authenticated: false, error: "Unauthorized: Invalid or expired admin session." },
        { status: 401 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      admin: {
        id: identity.id,
        email: "admin@epropertyclinic.in",
        name: identity.name,
        role: "admin",
        adminStaffRole: identity.adminStaffRole || "super_admin",
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const tokenFromHeader = req.headers.get("x-admin-token");
    const tokenFromCookie = req.cookies.get("pc_admin_token")?.value;
    const token = tokenFromHeader || tokenFromCookie;

    if (token) {
      db.revokeAdminToken(token);
    }

    const response = NextResponse.json({ success: true, message: "Admin session logged out." });
    response.cookies.delete("pc_admin_token");
    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Logout error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
