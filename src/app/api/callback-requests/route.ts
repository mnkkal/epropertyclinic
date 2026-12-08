import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";
import {
  CALLBACK_CALL_TIMES,
  validateCallbackMobile,
} from "@/lib/callback-validation";
import type { CallbackCallTime, CallbackNotes, CallbackStatus } from "@/types";

export const dynamic = "force-dynamic";

function resolveAdminToken(req: NextRequest): string | undefined {
  return (
    req.headers.get("x-admin-token") ||
    req.cookies.get("pc_admin_token")?.value ||
    undefined
  );
}

function resolveUserToken(req: NextRequest): string | undefined {
  return (
    req.headers.get("x-user-token") ||
    req.cookies.get("pc_user_token")?.value ||
    undefined
  );
}

export async function GET(req: NextRequest) {
  try {
    const adminToken = resolveAdminToken(req);
    if (adminToken && db.verifyAdminToken(adminToken)) {
      const { requests } = await db.getAllCallbackRequests();
      const newCount = requests.filter((r) => r.status === "new").length;
      return NextResponse.json({
        success: true,
        newCount,
        requests,
      });
    }

    // Customer lookup: check if an active callback request is still open
    // Returns ONLY sanitized status fields (never requestCode or admin notes).
    const requestId = req.nextUrl.searchParams.get("id");
    const mobileParam = req.nextUrl.searchParams.get("mobile");

    const userToken = resolveUserToken(req);
    const userId = userToken ? db.verifyUserSession(userToken) : null;
    let userPhone: string | undefined;
    if (userId) {
      const user = await db.getUserById(userId);
      if (user?.phone) {
        userPhone = user.phone;
      }
    }

    const result = await db.getOpenCallbackForClient({
      id: requestId,
      mobile: userPhone || mobileParam,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch call back requests";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const userToken = resolveUserToken(req);
    const sessionUserId = userToken ? db.verifyUserSession(userToken) : null;
    const sessionUser = sessionUserId ? await db.getUserById(sessionUserId) : null;

    // When logged in, number is fetched automatically from the account
    const rawMobile = sessionUser?.phone
      ? String(sessionUser.phone).replace(/\D/g, "").slice(-10)
      : String(body.mobile || "").replace(/\D/g, "").slice(-10);

    const mobileError = validateCallbackMobile(rawMobile);
    if (mobileError) {
      return NextResponse.json({ error: mobileError, field: "mobile" }, { status: 400 });
    }

    const callTime = body.callTime as CallbackCallTime;
    if (!CALLBACK_CALL_TIMES.includes(callTime)) {
      return NextResponse.json(
        { error: "Please choose a time", field: "callTime" },
        { status: 400 }
      );
    }

    const askedFrom =
      typeof body.askedFrom === "string" && body.askedFrom.trim()
        ? body.askedFrom.trim().slice(0, 60)
        : "Home";

    const draftListingSummary =
      typeof body.draftListingSummary === "string" && body.draftListingSummary.trim()
        ? body.draftListingSummary.trim().slice(0, 120)
        : undefined;

    const description =
      typeof body.description === "string"
        ? body.description.trim().slice(0, 200)
        : undefined;

    const userRoleLabel = sessionUser
      ? sessionUser.role === "landlord" || sessionUser.isLandlord
        ? "owner"
        : "renter"
      : undefined;

    const outcome = await db.createCallbackRequest({
      userId: sessionUser?.id,
      customerName: sessionUser?.name,
      loggedIn: Boolean(sessionUser),
      userRoleLabel,
      mobile: rawMobile,
      email: sessionUser?.email || undefined,
      askedFrom,
      draftListingSummary,
      callTime,
      description,
    });

    if (!outcome.ok || !outcome.request) {
      return NextResponse.json(
        { error: outcome.error || "Failed to create callback request", limitReached: outcome.limitReached },
        { status: outcome.status }
      );
    }

    // Never return requestCode (CB-XXXX) to customer
    return NextResponse.json({
      success: true,
      request: {
        id: outcome.request.id,
        mobile: outcome.request.mobile,
        callTime: outcome.request.callTime,
        status: outcome.request.status,
        createdAt: outcome.request.createdAt,
      },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to create call back request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();

    // 1. Customer self-cancellation ("Cancel request")
    if (body.action === "customer_cancel") {
      const id = typeof body.id === "string" ? body.id : "";
      if (!id) {
        return NextResponse.json({ error: "Request ID required" }, { status: 400 });
      }
      const userToken = resolveUserToken(req);
      const sessionUserId = userToken ? db.verifyUserSession(userToken) : null;
      const sessionUser = sessionUserId ? await db.getUserById(sessionUserId) : null;
      const mobile = sessionUser?.phone
        ? sessionUser.phone.replace(/\D/g, "").slice(-10)
        : String(body.mobile || "").replace(/\D/g, "").slice(-10);

      const outcome = await db.cancelCallbackByCustomer(id, mobile);
      if (!outcome.ok || !outcome.request) {
        return NextResponse.json({ error: outcome.error || "Failed to cancel callback request" }, { status: outcome.status });
      }
      return NextResponse.json({
        success: true,
        status: outcome.request.status,
      });
    }

    // 2. Admin staff actions ("take" or "save")
    const adminToken = resolveAdminToken(req);
    if (!db.verifyAdminToken(adminToken)) {
      return NextResponse.json(
        { error: "Access Denied: Admin authorization required." },
        { status: 401 }
      );
    }

    const identity = db.getAdminIdentity(adminToken);
    if (!identity) {
      return NextResponse.json({ error: "Access Denied: Invalid admin session." }, { status: 401 });
    }
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "Request ID is required" }, { status: 400 });
    }

    if (body.action === "take") {
      const updated = await db.takeCallbackRequest(id, identity.name);
      if (!updated) {
        return NextResponse.json({ error: "Call back request not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, request: updated });
    }

    if (body.action === "save") {
      const allowedStatuses: CallbackStatus[] = ["new", "handling", "couldnt_reach", "done"];
      const status =
        typeof body.status === "string" && allowedStatuses.includes(body.status as CallbackStatus)
          ? (body.status as CallbackStatus)
          : undefined;
      const notes = body.notes as Partial<CallbackNotes> | undefined;

      const updated = await db.updateCallbackByAdmin(id, identity.name, { status, notes });
      if (!updated) {
        return NextResponse.json({ error: "Call back request not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, request: updated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update call back request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
