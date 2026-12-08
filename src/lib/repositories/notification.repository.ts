import { getDb, schema } from '../db/client';
import { eq, or, desc, and } from 'drizzle-orm';
import { AppNotification } from '@/types';
import { matchUser, deterministicUuid } from './utils';

export class NotificationRepository {
  private mapNotificationDto(row: any, userLegacyId?: string): AppNotification {
    return {
      id: row.id,
      userId: userLegacyId || row.userId,
      title: row.title,
      message: row.message,
      type: row.type as AppNotification['type'],
      linkUrl: row.linkUrl || undefined,
      read: row.isRead,
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    };
  }

  public async createNotification(
    userId: string,
    title: string,
    message: string,
    type: AppNotification['type'] = 'system',
    linkUrl?: string
  ): Promise<AppNotification> {
    const db = await getDb();
    const u = (await db.select({ id: schema.users.id, legacyId: schema.users.legacyId }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    const userUuid = u?.id || userId;

    const notifId = `notif-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const notifUuid = deterministicUuid('vassgo:notif', notifId);

    const inserted = await db.insert(schema.notifications).values({
      id: notifUuid,
      userId: userUuid,
      title,
      message,
      type,
      linkUrl: linkUrl || null,
      isRead: false,
    }).returning();

    return this.mapNotificationDto(inserted[0], u?.legacyId || userId);
  }

  public async getUserNotifications(userId: string): Promise<AppNotification[]> {
    const db = await getDb();
    const u = (await db.select({ id: schema.users.id, legacyId: schema.users.legacyId }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    if (!u) return [];

    const rows = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, u.id))
      .orderBy(desc(schema.notifications.createdAt));

    return rows.map((r: any) => this.mapNotificationDto(r, u.legacyId || userId));
  }

  public async markNotificationRead(id: string, userId: string): Promise<boolean> {
    const db = await getDb();
    const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    if (!u) return false;

    const updated = await db
      .update(schema.notifications)
      .set({ isRead: true })
      .where(and(eq(schema.notifications.id, id), eq(schema.notifications.userId, u.id)))
      .returning();

    return updated.length > 0;
  }

  public async markAllNotificationsRead(userId: string): Promise<void> {
    const db = await getDb();
    const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    if (!u) return;

    await db
      .update(schema.notifications)
      .set({ isRead: true })
      .where(eq(schema.notifications.userId, u.id));
  }
}

export const notificationRepository = new NotificationRepository();
