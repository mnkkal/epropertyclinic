import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server-db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!userId) {
      return NextResponse.json({ success: false, error: "userId query parameter is required" }, { status: 400 });
    }

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    if (!isAdmin && activeUserId !== userId) {
      return NextResponse.json(
        { success: false, error: "Access Denied: You cannot access other users' notifications." },
        { status: 403 }
      );
    }

    const notifications = await db.getUserNotifications(userId);
    const unreadCount = notifications.filter((n) => !n.read).length;

    return NextResponse.json({ success: true, notifications, unreadCount });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, notificationId, markAllRead } = body;

    if (!userId) {
      return NextResponse.json({ success: false, error: "userId is required" }, { status: 400 });
    }

    const adminToken =
      req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;
    const isAdmin = db.verifyAdminToken(adminToken);

    const userToken =
      req.headers.get("x-user-token") || req.cookies.get("pc_user_token")?.value;
    const activeUserId = userToken ? db.verifyUserSession(userToken) : null;

    if (!isAdmin && activeUserId !== userId) {
      return NextResponse.json(
        { success: false, error: "Access Denied: You cannot modify other users' notifications." },
        { status: 403 }
      );
    }

    if (markAllRead) {
      await db.markAllNotificationsRead(userId);
      return NextResponse.json({ success: true, message: "All notifications marked as read" });
    }

    if (notificationId) {
      const ok = await db.markNotificationRead(notificationId, userId);
      return NextResponse.json({ success: ok });
    }

    return NextResponse.json({ success: false, error: "Invalid payload" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
