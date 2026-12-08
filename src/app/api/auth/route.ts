import { NextRequest, NextResponse } from "next/server";
import { db, SessionSigningUnavailableError } from "@/lib/server-db";
import {
  validateSignupEmail,
  validateSignupMobile,
  validateSignupName,
} from "@/lib/signup-validation";
import { setUserPassword, verifyUserPassword } from "@/lib/user-credentials";

type EmailValidation =
  | { ok: true; email: string }
  | { ok: false; error: string; status: number };

async function validateRequiredEmail(rawEmail: unknown): Promise<EmailValidation> {
  const str = typeof rawEmail === "string" ? rawEmail.trim() : "";
  if (!str) {
    return {
      ok: false,
      error: "Please enter your email address.",
      status: 400,
    };
  }
  const result = validateSignupEmail(str);
  if (!result.valid || !result.normalizedEmail) {
    return {
      ok: false,
      error: result.error || "Please enter a valid email address.",
      status: 400,
    };
  }
  return { ok: true, email: result.normalizedEmail };
}

function toSafeUser(user: any) {
  const { adminPassword, adminPin, kycDocuments, ...safeUser } = user;
  return safeUser;
}

function getRedirectUrlForRole(role: string): string {
  if (role === "broker") return "/app/landlord/home?persona=broker";
  if (role === "landlord") return "/app/landlord/home";
  return "/app/tenant/home";
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    const tokenFromHeader = req.headers.get("x-user-token");
    const tokenFromCookie = req.cookies.get("pc_user_token")?.value;
    const token = tokenFromHeader || tokenFromCookie;

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);
    const activeUserId = token ? db.verifyUserSession(token) : null;

    // Lookup specific user profile by ID - restricted to self or admin
    if (userId) {
      if (!isAdmin && activeUserId !== userId) {
        return NextResponse.json(
          { error: "Access Denied: You cannot view another user's profile." },
          { status: 403 }
        );
      }
      const user = await db.getUserById(userId);
      if (!user) {
        return NextResponse.json({ error: "User not found", notFound: true }, { status: 404 });
      }
      return NextResponse.json({
        user: toSafeUser(user),
        authenticated: Boolean(activeUserId === userId || isAdmin),
      });
    }

    // Session Token Validation
    if (activeUserId) {
      const user = await db.getUserById(activeUserId);
      if (user) {
        const res = NextResponse.json({ user: toSafeUser(user), authenticated: true });
        if (token) {
          res.cookies.set({
            name: "pc_user_token",
            value: token,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 60 * 60 * 24 * 90,
            path: "/",
          });
        }
        return res;
      }
    }

    return NextResponse.json({ authenticated: false }, { status: 200 });
  } catch (err: unknown) {
    console.error("[auth] GET error:", err instanceof Error ? err.message.replace(/\d{10}/g, "[PHONE]") : err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, phone, email, password, name, role } = body;

    // ── 1. LOGIN ACTION (Email & Password — no 2FA / OTP) ──
    if (action === "login") {
      const emailCheck = await validateRequiredEmail(email);
      if (!emailCheck.ok) {
        return NextResponse.json({ error: emailCheck.error }, { status: emailCheck.status });
      }
      if (typeof password !== "string" || !password) {
        return NextResponse.json({ error: "Please enter your password." }, { status: 400 });
      }

      const user = await db.getUserByEmail(emailCheck.email);
      if (!user) {
        return NextResponse.json(
          { error: "No account found with this email. Please sign up first.", notRegistered: true },
          { status: 404 }
        );
      }

      if (user.role === "admin") {
        return NextResponse.json(
          { error: "Administrator accounts must sign in through /admin/login." },
          { status: 403 }
        );
      }

      if (user.accountStatus === "suspended") {
        return NextResponse.json(
          { error: "Your account has been suspended. Please contact support.", suspended: true },
          { status: 403 }
        );
      }

      const validPassword = await verifyUserPassword(user.id, password);
      if (!validPassword) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }

      const session = db.createUserSession(user);
      const redirectUrl = getRedirectUrlForRole(user.role);

      const response = NextResponse.json({
        success: true,
        message: "Signed in successfully.",
        user: toSafeUser(user),
        redirectUrl,
        token: session.token,
      });

      response.cookies.set({
        name: "pc_user_token",
        value: session.token,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 90,
        path: "/",
      });

      return response;
    }

    // ── 2. REGISTER / SIGNUP ACTION (Email & Password — admin approves in Admin Panel) ──
    if (action === "register" || action === "signup") {
      if (!name || typeof name !== "string" || !name.trim()) {
        return NextResponse.json({ error: "Please enter your full name." }, { status: 400 });
      }
      const nameErr = validateSignupName(name);
      if (nameErr) {
        return NextResponse.json({ error: nameErr }, { status: 400 });
      }

      const emailCheck = await validateRequiredEmail(email);
      if (!emailCheck.ok) {
        return NextResponse.json({ error: emailCheck.error }, { status: emailCheck.status });
      }
      const cleanEmail = emailCheck.email;

      if (typeof password !== "string" || password.length < 6) {
        return NextResponse.json(
          { error: "Password must be at least 6 characters long." },
          { status: 400 }
        );
      }

      let cleanPhone = "";
      if (typeof phone === "string" && phone.trim()) {
        cleanPhone = phone.replace(/\D/g, "").slice(-10);
        const mobileErr = validateSignupMobile(cleanPhone);
        if (mobileErr) {
          return NextResponse.json({ error: mobileErr }, { status: 400 });
        }
      }

      const existingByEmail = await db.getUserByEmail(cleanEmail);
      const existingByPhone = cleanPhone ? await db.getUserByPhone(cleanPhone) : null;

      if (existingByEmail || existingByPhone) {
        return NextResponse.json(
          {
            success: false,
            alreadyExists: true,
            error: `An account with this ${existingByEmail ? "email address" : "mobile number"} already exists on Property Clinic. Please sign in.`,
          },
          { status: 409 }
        );
      }

      const signupRole = role === "landlord" ? "landlord" : role === "broker" ? "broker" : "customer";
      const redirectUrl = getRedirectUrlForRole(signupRole);

      const newUser = await db.createUser({
        name: name.trim(),
        phone: cleanPhone,
        email: cleanEmail,
        role: signupRole,
        isLandlord: signupRole === "landlord" || signupRole === "broker",
        isBroker: signupRole === "broker",
        brokerAgencyName: typeof body.agencyName === "string" ? body.agencyName.trim() : undefined,
        brokerReraNumber: typeof body.reraNumber === "string" ? body.reraNumber.trim() : undefined,
        kycStatus: "pending",
        verifiedLandlord: signupRole === "landlord" || signupRole === "broker" ? false : undefined,
      });

      await setUserPassword(newUser.id, password);

      const session = db.createUserSession(newUser);

      const response = NextResponse.json({
        success: true,
        message: "Account created successfully on Property Clinic!",
        user: toSafeUser(newUser),
        redirectUrl,
        token: session.token,
      });

      response.cookies.set({
        name: "pc_user_token",
        value: session.token,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 90,
        path: "/",
      });

      return response;
    }

    // ── 3. LOGOUT ACTION ──
    if (action === "logout") {
      const tokenFromHeader = req.headers.get("x-user-token");
      const tokenFromCookie = req.cookies.get("pc_user_token")?.value;
      const token = tokenFromHeader || tokenFromCookie;
      if (token) {
        db.revokeUserSession(token);
      }
      const response = NextResponse.json({ success: true, message: "Logged out successfully." });
      response.cookies.delete("pc_user_token");
      return response;
    }

    return NextResponse.json({ error: "Invalid auth action specified." }, { status: 400 });
  } catch (err: unknown) {
    if (err instanceof SessionSigningUnavailableError) {
      return NextResponse.json(
        { error: "Sign-in is temporarily unavailable. Please try again shortly." },
        { status: 503 }
      );
    }

    console.error("[auth] server error:", err instanceof Error ? err.message.replace(/\d{10}/g, "[PHONE]") : err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const tokenFromHeader = req.headers.get("x-user-token");
    const tokenFromCookie = req.cookies.get("pc_user_token")?.value;
    const token = tokenFromHeader || tokenFromCookie;

    if (token) {
      db.revokeUserSession(token);
    }

    const response = NextResponse.json({ success: true, message: "Logged out successfully." });
    response.cookies.delete("pc_user_token");
    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Logout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
